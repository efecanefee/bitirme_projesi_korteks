"""Senkron koşucusu (FG-02, FG-03, FOG-09).

Bir bağlayıcıdan gelen paketi tek işlemde ortak veri modeline yazar:

- Idempotent: (kaynak_sistem, dis_kimlik) üzerinden upsert. Aynı paket ikinci kez gelince
  hiçbir satır değişmez, yalnızca son_senkron ilerler.
- Silme: paket sistemin tam görüntüsüdür; pakette olmayan kayıt kaynakta silinmiştir.
  Boş liste korunur: bir tür için hiç kayıt gelmediyse o türde silme yapılmaz (kaynağın
  bozuk/eksik yanıtı tüm veriyi silmesin).
- Hata: bağlayıcı hatası veya zaman aşımında hiçbir değişiklik yazılmaz; son başarılı veri
  yerinde kalır, günlüğe Türkçe hata yazılır (FOG-09).
- Aynı sistem için aynı anda tek senkron: Redis kilidi.
"""

import asyncio
import logging
import time
import uuid
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.redis import get_redis
from app.integrations.baglayici import Baglayici, BaglayiciHatasi
from app.integrations.kayitlar import SenkronPaketi
from app.models import (
    AkademikDonem,
    AkademikTakvimOlayi,
    Bolum,
    Danisman,
    Degerlendirme,
    Ders,
    DersKaydi,
    DersOturumu,
    Devamsizlik,
    Duyuru,
    Etkinlik,
    Kullanici,
    MufredatDersi,
    SenkronLog,
)
from app.models.enums import KaynakSistem, SenkronDurum
from app.services import onbellek

log = logging.getLogger(__name__)

_KILIT = "korteks:senkron-kilit:"
_KILIT_SURESI_SN = 300
_PARCA = 500  # tek INSERT'teki satır sayısı (parametre sınırı)

SON_VERI_NOTU = "Son başarılı veri gösteriliyor."


@dataclass
class Sayac:
    eklenen: int = 0
    guncellenen: int = 0
    silinen: int = 0
    atlanan: int = 0


# ---------- Yardımcılar ----------


def _parcala(satirlar: Sequence[dict[str, Any]]) -> Iterable[Sequence[dict[str, Any]]]:
    for i in range(0, len(satirlar), _PARCA):
        yield satirlar[i : i + _PARCA]


async def _upsert(
    oturum: AsyncSession,
    model: Any,
    sistem: KaynakSistem,
    satirlar: list[dict[str, Any]],
    simdi: datetime,
    sayac: Sayac,
) -> None:
    """INSERT … ON CONFLICT (kaynak_sistem, dis_kimlik) DO UPDATE — yalnızca içerik değiştiyse.

    `xmax = 0` yeni eklenen satırı ayırt eder. Değişmeyen satırlarda yalnızca son_senkron
    ilerler: veri doğrulandı ama içeriği aynı.
    """
    if not satirlar:
        return
    alanlar = [a for a in satirlar[0] if a != "dis_kimlik"]
    tablo = model.__table__
    for parca in _parcala(satirlar):
        ins = insert(model).values(
            [{**r, "kaynak_sistem": sistem, "son_senkron": simdi} for r in parca]
        )
        ex = ins.excluded
        sorgu: Any = ins.on_conflict_do_update(
            index_elements=["kaynak_sistem", "dis_kimlik"],
            set_={**{a: ex[a] for a in alanlar}, "son_senkron": ex.son_senkron},
            where=sa.tuple_(*(tablo.c[a] for a in alanlar)).is_distinct_from(
                sa.tuple_(*(ex[a] for a in alanlar))
            ),
        ).returning(sa.literal_column("xmax = 0"))
        yeniler = (await oturum.execute(sorgu)).scalars().all()
        sayac.eklenen += sum(1 for y in yeniler if y)
        sayac.guncellenen += sum(1 for y in yeniler if not y)
        await oturum.execute(
            sa.update(model)
            .where(
                model.kaynak_sistem == sistem,
                model.dis_kimlik.in_([r["dis_kimlik"] for r in parca]),
            )
            .values(son_senkron=simdi)
        )


async def _kaynakta_olmayanlari_sil(
    oturum: AsyncSession, model: Any, sistem: KaynakSistem, gorulen: set[str], sayac: Sayac
) -> None:
    if not gorulen:  # boş yanıt koruması
        return
    sonuc = await oturum.execute(
        sa.delete(model)
        .where(model.kaynak_sistem == sistem, model.dis_kimlik.not_in(gorulen))
        .returning(model.id)
    )
    sayac.silinen += len(sonuc.all())


async def _harita(oturum: AsyncSession, model: Any, sistem: KaynakSistem) -> dict[str, int]:
    satirlar = await oturum.execute(
        sa.select(model.dis_kimlik, model.id).where(model.kaynak_sistem == sistem)
    )
    return {d: i for d, i in satirlar.all()}


async def _ders_haritasi(oturum: AsyncSession) -> dict[tuple[str, str], int]:
    """Sistemler arası eşleme: (ders kodu, dönem) → ders.id (dersin hangi sistemden geldiğinden
    bağımsız)."""
    satirlar = await oturum.execute(sa.select(Ders.kod, Ders.donem, Ders.id))
    return {(k, d): i for k, d, i in satirlar.all()}


# ---------- Paketi yaz ----------


async def paketi_yaz(
    oturum: AsyncSession, sistem: KaynakSistem, p: SenkronPaketi, simdi: datetime
) -> Sayac:
    """Paketi bağımlılık sırasıyla yazar. Commit etmez (çağıran karar verir)."""
    s = Sayac()

    async def yaz(model: Any, satirlar: list[dict[str, Any]]) -> None:
        await _upsert(oturum, model, sistem, satirlar, simdi, s)
        await _kaynakta_olmayanlari_sil(
            oturum, model, sistem, {r["dis_kimlik"] for r in satirlar}, s
        )

    # Kurum
    await yaz(Bolum, [
        {"dis_kimlik": b.dis_kimlik, "ad": b.ad, "program": b.program, "fakulte": b.fakulte,
         "yerleske": b.yerleske}
        for b in p.bolumler
    ])  # fmt: skip
    bolum = await _harita(oturum, Bolum, sistem)
    await yaz(Danisman, [
        {"dis_kimlik": d.dis_kimlik, "bolum_id": bolum.get(d.bolum or ""), "unvan": d.unvan,
         "ad_soyad": d.ad_soyad, "e_posta": d.e_posta, "ofis": d.ofis,
         "gorusme_saatleri": d.gorusme_saatleri}
        for d in p.danismanlar
    ])  # fmt: skip
    danisman = await _harita(oturum, Danisman, sistem)
    mufredat = []
    for m in p.mufredat:
        if m.bolum not in bolum:
            s.atlanan += 1
            continue
        mufredat.append({
            "dis_kimlik": m.dis_kimlik, "bolum_id": bolum[m.bolum], "yariyil": m.yariyil,
            "kod": m.kod, "ad": m.ad, "tur": m.tur, "teorik": m.teorik,
            "uygulama": m.uygulama, "kredi": m.kredi, "akts": m.akts,
        })  # fmt: skip
    await yaz(MufredatDersi, mufredat)

    # Öğrenci profilleri: yalnızca var olan hesaplar güncellenir
    ogrenci = {
        no: i
        for no, i in (
            await oturum.execute(
                sa.select(Kullanici.ogrenci_no, Kullanici.id).where(
                    Kullanici.ogrenci_no.is_not(None)
                )
            )
        ).all()
    }
    for o in p.ogrenciler:
        if o.ogrenci_no not in ogrenci:
            s.atlanan += 1
            continue
        yeni = {
            "sinif": o.sinif,
            "bolum_id": bolum.get(o.bolum or ""),
            "danisman_id": danisman.get(o.danisman or ""),
        }
        sonuc = await oturum.execute(
            sa.update(Kullanici)
            .where(
                Kullanici.id == ogrenci[o.ogrenci_no],
                sa.tuple_(
                    Kullanici.sinif, Kullanici.bolum_id, Kullanici.danisman_id
                ).is_distinct_from(sa.tuple_(*(sa.literal(x) for x in yeni.values()))),
            )
            .values(**yeni)
            .returning(Kullanici.id)
        )
        s.guncellenen += len(sonuc.all())

    # Dönem ve takvim
    await yaz(AkademikDonem, [
        {"dis_kimlik": d.dis_kimlik, "ad": d.ad, "kisa_ad": d.kisa_ad, "baslangic": d.baslangic,
         "bitis": d.bitis, "toplam_hafta": d.toplam_hafta}
        for d in p.donemler
    ])  # fmt: skip
    donem = dict((await oturum.execute(sa.select(AkademikDonem.ad, AkademikDonem.id))).all())
    takvim = []
    for t in p.takvim:
        if t.donem not in donem:
            s.atlanan += 1
            continue
        takvim.append({
            "dis_kimlik": t.dis_kimlik, "donem_id": donem[t.donem], "tur": t.tur,
            "baslik": t.baslik, "baslangic": t.baslangic, "bitis": t.bitis,
        })  # fmt: skip
    await yaz(AkademikTakvimOlayi, takvim)

    # Dersler ve program
    await yaz(Ders, [
        {"dis_kimlik": d.dis_kimlik, "kod": d.kod, "donem": d.donem, "ad": d.ad,
         "kredi": d.kredi, "akts": d.akts, "ogretim_elemani": d.ogretim_elemani,
         "devam_siniri": d.devam_siniri, "gecme_notu": d.gecme_notu,
         "final_alt_siniri": d.final_alt_siniri}
        for d in p.dersler
    ])  # fmt: skip
    ders = await _ders_haritasi(oturum)

    def ders_id(kod: str | None, donem_: str | None) -> int | None | bool:
        """Derse bağlı değilse None; bağlı ama ders bilinmiyorsa False (atla)."""
        if kod is None:
            return None
        return ders.get((kod, donem_ or ""), False)

    oturumlar = []
    for ot in p.oturumlar:
        di = ders_id(ot.ders_kodu, ot.donem)
        if not di:
            s.atlanan += 1
            continue
        oturumlar.append({
            "dis_kimlik": ot.dis_kimlik, "ders_id": di, "gun": ot.gun, "baslangic": ot.baslangic,
            "bitis": ot.bitis, "yer": ot.yer,
        })  # fmt: skip
    await yaz(DersOturumu, oturumlar)

    # Kayıtlar, notlar, yoklama
    kayitlar = []
    for k in p.kayitlar:
        di = ders_id(k.ders_kodu, k.donem)
        if not di or k.ogrenci_no not in ogrenci:
            s.atlanan += 1
            continue
        kayitlar.append({
            "dis_kimlik": k.dis_kimlik, "ogrenci_id": ogrenci[k.ogrenci_no], "ders_id": di,
            "durum": k.durum, "harf_notu": k.harf_notu,
        })  # fmt: skip
    await yaz(DersKaydi, kayitlar)
    kayit = await _harita(oturum, DersKaydi, sistem)

    notlar = []
    for n in p.notlar:
        if n.kayit not in kayit:
            s.atlanan += 1
            continue
        notlar.append({
            "dis_kimlik": n.dis_kimlik, "ders_kaydi_id": kayit[n.kayit], "tur": n.tur,
            "baslik": n.baslik, "agirlik": n.agirlik, "puan": n.puan, "tarih": n.tarih,
        })  # fmt: skip
    await yaz(Degerlendirme, notlar)

    yoklamalar = []
    for y in p.yoklamalar:
        if y.kayit not in kayit:
            s.atlanan += 1
            continue
        yoklamalar.append({
            "dis_kimlik": y.dis_kimlik, "ders_kaydi_id": kayit[y.kayit], "hafta": y.hafta,
            "tarih": y.tarih, "durum": y.durum,
        })  # fmt: skip
    await yaz(Devamsizlik, yoklamalar)

    # Etkinlikler ve duyurular
    etkinlikler = []
    for e in p.etkinlikler:
        di = ders_id(e.ders_kodu, e.donem)
        if di is False:
            s.atlanan += 1
            continue
        etkinlikler.append({
            "dis_kimlik": e.dis_kimlik, "ders_id": di, "tur": e.tur, "baslik": e.baslik,
            "aciklama": e.aciklama, "tarih": e.tarih, "yer": e.yer, "sure_dk": e.sure_dk,
            "sinav_turu": e.sinav_turu,
        })  # fmt: skip
    await yaz(Etkinlik, etkinlikler)

    duyurular = []
    for d in p.duyurular:
        di = ders_id(d.ders_kodu, d.donem)
        if di is False:
            s.atlanan += 1
            continue
        duyurular.append({
            "dis_kimlik": d.dis_kimlik, "ders_id": di, "baslik": d.baslik, "ozet": d.ozet,
            "yayinlayan": d.yayinlayan, "tarih": d.tarih, "kategori": d.kategori,
        })  # fmt: skip
    await yaz(Duyuru, duyurular)
    return s


# ---------- Senkronize et ----------


async def _kilit_al(sistem: KaynakSistem) -> str | None:
    belirtec = uuid.uuid4().hex
    tamam = await get_redis().set(_KILIT + sistem.value, belirtec, nx=True, ex=_KILIT_SURESI_SN)
    return belirtec if tamam else None


async def _kilit_birak(sistem: KaynakSistem, belirtec: str) -> None:
    # Yalnızca kendi kilidini bırak (süresi dolup başkası almışsa dokunma)
    r = get_redis()
    if await r.get(_KILIT + sistem.value) == belirtec:
        await r.delete(_KILIT + sistem.value)


async def senkronize(
    oturum: AsyncSession,
    baglayici: Baglayici,
    *,
    log_id: int | None = None,
    baslatan_id: int | None = None,
    simdi: datetime | None = None,
) -> SenkronLog:
    """Bir sistemi senkronize eder ve SENKRON_LOG satırını döndürür. Hata fırlatmaz."""
    sistem = baglayici.sistem
    an = simdi or datetime.now(UTC)
    t0 = time.monotonic()
    kayit = await oturum.get(SenkronLog, log_id) if log_id else None
    if kayit is None:
        kayit = SenkronLog(kaynak_sistem=sistem, baslatan_id=baslatan_id)
    kayit.baslangic, kayit.bitis = an, None
    kayit.durum, kayit.hata = SenkronDurum.calisiyor, None
    oturum.add(kayit)
    await oturum.commit()  # "çalışıyor" hemen görünsün

    belirtec = await _kilit_al(sistem)
    if belirtec is None:
        return await _bitir(
            oturum, kayit, an, t0, "Bu sistem için başka bir senkronizasyon sürüyor."
        )
    try:
        sure = get_settings().senkron_zaman_asimi_sn
        try:
            async with asyncio.timeout(sure):
                paket = await baglayici.getir()
        except TimeoutError:
            return await _bitir(
                oturum, kayit, an, t0, f"Kaynak sistem zaman aşımı ({sure:g} sn). {SON_VERI_NOTU}"
            )
        except BaglayiciHatasi as e:
            return await _bitir(oturum, kayit, an, t0, f"{e} {SON_VERI_NOTU}")

        try:
            sayac = await paketi_yaz(oturum, sistem, paket, simdi or datetime.now(UTC))
        except Exception as e:
            await oturum.rollback()
            log.exception("%s senkronu yazılamadı", sistem.value)
            return await _bitir(
                oturum, kayit, an, t0, f"Veri işlenemedi ({type(e).__name__}). {SON_VERI_NOTU}"
            )
        kayit.eklenen, kayit.guncellenen = sayac.eklenen, sayac.guncellenen
        kayit.silinen, kayit.atlanan = sayac.silinen, sayac.atlanan
        return await _bitir(oturum, kayit, an, t0, None)
    finally:
        await _kilit_birak(sistem, belirtec)


async def _bitir(
    oturum: AsyncSession, kayit: SenkronLog, an: datetime, t0: float, hata: str | None
) -> SenkronLog:
    kayit = await oturum.merge(kayit)  # geri almadan sonra da güncel satır
    kayit.durum = SenkronDurum.hatali if hata else SenkronDurum.basarili
    kayit.hata = hata
    kayit.bitis = an + timedelta(seconds=time.monotonic() - t0)
    await oturum.commit()
    if hata is None:
        await onbellek.tumunu_gecersiz_kil()  # yeni veri panelde hemen görünsün
    return kayit
