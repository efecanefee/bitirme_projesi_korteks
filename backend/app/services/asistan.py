"""Sohbet akışı: soru → asistan (YZ modülü veya yer tutucu) → mesaj kaydı (FG-07..12, FOG-07)."""

import asyncio
import logging
import time
from datetime import UTC, datetime

import sqlalchemy as sa
from pydantic import ValidationError
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.asistan.arayuz import DersBilgisi
from app.asistan.baglam import SunucuBaglami
from app.asistan.fabrika import asistan_al
from app.asistan.kalkan import Kalkan, Kimlik, tr_kucuk
from app.config import get_settings
from app.core.redis import get_redis
from app.models import CevaplanamayanSoru, Kullanici, Sohbet, SohbetMesaji
from app.models.enums import Niyet
from app.schemas import asistan as sema
from app.services import ogrenci

log = logging.getLogger(__name__)

AZAMI_SORU = 1000
BASLIK_UZUNLUGU = 48


class AsistanHatasi(Exception):
    """Kullanıcıya gösterilebilir Türkçe mesaj + HTTP durumu."""

    def __init__(self, durum: int, mesaj: str) -> None:
        super().__init__(mesaj)
        self.durum = durum


def normal_soru(soru: str) -> str:
    """Tekrarları birleştirmek için: Türkçe küçük harf, tek boşluk, sondaki noktalama yok."""
    return " ".join(tr_kucuk(soru).split()).rstrip("?!. ")


def mesaj_semasi(m: SohbetMesaji) -> sema.SohbetMesaji:
    return sema.SohbetMesaji(
        id=m.id, sohbet_id=m.sohbet_id, soru=m.soru, cevap=m.cevap, niyet=m.niyet,
        kaynaklar=sema.KAYNAKLAR.validate_python(m.kaynaklar), onerilen_birim=m.onerilen_birim,
        geri_bildirim=m.geri_bildirim, sure_ms=m.sure_ms, olusturma=m.olusturma,
    )  # fmt: skip


# ---------- Okuma ----------


async def sohbetler(oturum: AsyncSession, kullanici_id: int) -> list[Sohbet]:
    return list(
        (
            await oturum.scalars(
                sa.select(Sohbet)
                .where(Sohbet.kullanici_id == kullanici_id)
                .order_by(Sohbet.son_mesaj.desc(), Sohbet.id.desc())
            )
        ).all()
    )


async def mesajlar(
    oturum: AsyncSession, kullanici_id: int, sohbet_id: int
) -> list[SohbetMesaji] | None:
    """Sohbet başkasınınsa None (uç nokta 404 verir; var olduğu belli edilmez)."""
    sahibi = await oturum.scalar(sa.select(Sohbet.kullanici_id).where(Sohbet.id == sohbet_id))
    if sahibi != kullanici_id:
        return None
    return list(
        (
            await oturum.scalars(
                sa.select(SohbetMesaji)
                .where(SohbetMesaji.sohbet_id == sohbet_id)
                .order_by(SohbetMesaji.id)
            )
        ).all()
    )


# ---------- Soru ----------


def _riza(k: Kullanici) -> bool | None:
    """Geçerli KVKK onayı varsa sohbet değerlendirme izni; yoksa None."""
    son = k.rizalar[0] if k.rizalar else None
    if son is None or son.metin_surumu not in get_settings().kvkk_surumleri:
        return None
    return son.sohbet_degerlendirme


async def _sinir(kullanici_id: int) -> None:
    anahtar = f"korteks:asistan:{kullanici_id}:{int(time.time() // 60)}"
    r = get_redis()
    sayi = await r.incr(anahtar)
    if sayi == 1:
        await r.expire(anahtar, 60)
    if sayi > get_settings().asistan_dakika_siniri:
        raise AsistanHatasi(429, "Çok hızlı soru soruyorsun. Bir dakika sonra tekrar dene.")


async def sor(oturum: AsyncSession, k: Kullanici, istek: sema.SoruIstegi) -> SohbetMesaji:
    soru = " ".join(istek.soru.split())
    if not soru:
        raise AsistanHatasi(422, "Soru boş olamaz.")
    if len(soru) > AZAMI_SORU:
        raise AsistanHatasi(422, f"Soru en fazla {AZAMI_SORU} karakter olabilir.")
    degerlendirme = _riza(k)
    if degerlendirme is None:
        raise AsistanHatasi(
            403, "Asistanı kullanmak için önce aydınlatma metnini onaylaman gerekiyor."
        )
    await _sinir(k.id)

    if istek.sohbet_id is not None:
        sohbet = await oturum.get(Sohbet, istek.sohbet_id)
        if sohbet is None or sohbet.kullanici_id != k.id:
            raise AsistanHatasi(404, "Sohbet bulunamadı.")
    else:
        baslik = soru if len(soru) <= BASLIK_UZUNLUGU else f"{soru[:BASLIK_UZUNLUGU]}…"
        sohbet = Sohbet(kullanici_id=k.id, baslik=baslik)
        oturum.add(sohbet)
        await oturum.flush()

    kayitlar = await ogrenci.aktif_kayitlar(oturum, k.id)
    dersler = [DersBilgisi(x.ders.kod, x.ders.ad) for x in kayitlar]
    ders_kodu = istek.ders_kodu if any(d.kod == istek.ders_kodu for d in dersler) else None
    baglam = SunucuBaglami(oturum, k, dersler, ders_kodu)

    t0 = time.monotonic()
    try:
        async with asyncio.timeout(get_settings().asistan_zaman_asimi_sn):
            taslak = await asistan_al().yanitla(soru, baglam)
        kaynaklar = sema.KAYNAKLAR.validate_python(taslak.kaynaklar)
    except TimeoutError as e:
        await oturum.rollback()
        raise AsistanHatasi(503, "Asistan şu an yanıt veremiyor. Biraz sonra tekrar dene.") from e
    except ValidationError as e:
        await oturum.rollback()
        log.error("Asistan sözleşmeye uymayan kaynak üretti: %s", e)
        raise AsistanHatasi(
            502, "Asistan geçersiz bir yanıt üretti. Biraz sonra tekrar dene."
        ) from e
    sure_ms = round((time.monotonic() - t0) * 1000)

    mesaj = SohbetMesaji(
        sohbet_id=sohbet.id, soru=soru, cevap=taslak.cevap, niyet=taslak.niyet,
        kaynaklar=[x.model_dump(mode="json") for x in kaynaklar],
        onerilen_birim=taslak.onerilen_birim, sure_ms=sure_ms,
        en_yuksek_benzerlik=taslak.en_yuksek_benzerlik, degerlendirmeye_dahil=degerlendirme,
    )  # fmt: skip
    oturum.add(mesaj)
    await oturum.flush()
    for istem in baglam.istemler:
        istem.sohbet_mesaji_id = mesaj.id
    sohbet.son_mesaj = datetime.now(UTC)

    if taslak.niyet == Niyet.bulunamadi:
        await _cevaplanamayan(oturum, k, soru, taslak.en_yuksek_benzerlik or 0.0)
    await oturum.commit()
    return mesaj


async def _cevaplanamayan(oturum: AsyncSession, k: Kullanici, soru: str, benzerlik: float) -> None:
    """FG-12: aynı soru (normalize) tekrar gelince sayaç artar, çözüldü işareti kalkar.
    Yönetici panelinde görüneceği için soru kişisel veri kalkanından geçirilir."""
    temiz, _ = Kalkan([Kimlik(k.ad_soyad, k.ogrenci_no, k.e_posta)]).temizle(soru)
    simdi = datetime.now(UTC)
    ins = insert(CevaplanamayanSoru).values(
        soru=temiz, normal_soru=normal_soru(temiz), ilk_tarih=simdi, tarih=simdi,
        en_yuksek_benzerlik=benzerlik, tekrar=1, cozuldu=False,
    )  # fmt: skip
    await oturum.execute(
        ins.on_conflict_do_update(
            index_elements=["normal_soru"],
            set_={
                "tekrar": CevaplanamayanSoru.tekrar + 1,
                "tarih": simdi,
                "cozuldu": False,
                "en_yuksek_benzerlik": sa.func.greatest(
                    CevaplanamayanSoru.en_yuksek_benzerlik, ins.excluded.en_yuksek_benzerlik
                ),
            },
        )
    )


# ---------- Geri bildirim (FG-11) ----------


async def geri_bildirim(oturum: AsyncSession, kullanici_id: int, mesaj_id: int, deger: int) -> bool:
    sonuc = await oturum.execute(
        sa.update(SohbetMesaji)
        .where(
            SohbetMesaji.id == mesaj_id,
            SohbetMesaji.sohbet_id.in_(
                sa.select(Sohbet.id).where(Sohbet.kullanici_id == kullanici_id)
            ),
        )
        .values(geri_bildirim=deger)
        .returning(SohbetMesaji.id)
    )
    bulundu = sonuc.first() is not None
    await oturum.commit()
    return bulundu
