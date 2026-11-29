"""Öğrenci verisi okuma (FG-04, FG-10).

Yalıtım kuralı: öğrenciye ait her sorgu `DersKaydi.ogrenci_id == ogrenci_id` ile başlar.
Etkinlik ve duyurular derse bağlıysa yalnızca o derse kayıtlı öğrenciye, ders_id boşsa herkese
görünür. Bu dosya dışındaki kod öğrenci verisini doğrudan sorgulamaz.
"""

from collections.abc import Sequence
from datetime import UTC, datetime, time
from typing import Any

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import distinct_on, insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute, selectinload

from app.models import (
    AkademikDonem,
    AkademikTakvimOlayi,
    Degerlendirme,
    Ders,
    DersKaydi,
    DersOturumu,
    Devamsizlik,
    Duyuru,
    DuyuruOkundu,
    Etkinlik,
    Kullanici,
    MufredatDersi,
    SenkronLog,
)
from app.models.enums import (
    DersKaydiDurum,
    DevamDurum,
    EtkinlikTur,
    KaynakSistem,
    MufredatDurum,
    SenkronDurum,
)
from app.schemas import ogrenci as sema
from app.services import akademik

# Yönetmelikte geçme koşulunu tanımlayan madde (demo belgesi: Madde 22)
GECME_KOSULU_KAYNAGI = "Yönetmelik, Madde 22"
PANEL_YAKLASAN = 4
PANEL_DUYURU = 3
PANEL_SON_NOT = 2


# ---------- Dönüştürücüler (model → sözleşme şeması) ----------


def _saat(t: time) -> str:
    return t.strftime("%H:%M")


def oturum_semasi(o: DersOturumu) -> sema.DersOturumu:
    return sema.DersOturumu(
        gun=o.gun,
        baslangic=_saat(o.baslangic),
        bitis=_saat(o.bitis),
        yer=o.yer,
        kaynak_sistem=o.kaynak_sistem,
    )


def ders_semasi(d: Ders) -> sema.Ders:
    return sema.Ders(
        id=d.id,
        kod=d.kod,
        ad=d.ad,
        kredi=d.kredi,
        donem=d.donem,
        ogretim_elemani=d.ogretim_elemani,
        devam_siniri=d.devam_siniri,
        gecme_notu=d.gecme_notu,
        final_alt_siniri=d.final_alt_siniri,
    )


def kayit_semasi(k: DersKaydi) -> sema.DersKaydi:
    return sema.DersKaydi(
        id=k.id,
        ders=ders_semasi(k.ders),
        durum=k.durum,
        harf_notu=k.harf_notu,
        program=[oturum_semasi(o) for o in k.ders.oturumlar],
    )


def degerlendirme_semasi(d: Degerlendirme) -> sema.Degerlendirme:
    return sema.Degerlendirme(
        id=d.id,
        ders_kaydi_id=d.ders_kaydi_id,
        tur=d.tur,
        baslik=d.baslik,
        agirlik=d.agirlik,
        puan=d.puan,
        tarih=d.tarih,
        kaynak_sistem=d.kaynak_sistem,
        son_senkron=d.son_senkron,
    )


def devamsizlik_semasi(d: Devamsizlik) -> sema.Devamsizlik:
    return sema.Devamsizlik(
        id=d.id,
        ders_kaydi_id=d.ders_kaydi_id,
        hafta=d.hafta,
        tarih=d.tarih,
        durum=d.durum,
        kaynak_sistem=d.kaynak_sistem,
        son_senkron=d.son_senkron,
    )


def devam_ozeti(k: DersKaydi) -> sema.DevamOzeti:
    """Kullanılan hak = katılmadı sayısı (izinli sayılmaz)."""
    yoklama = k.devamsizliklar
    return sema.DevamOzeti(
        ders_kaydi_id=k.id,
        ders_kodu=k.ders.kod,
        ders_adi=k.ders.ad,
        kullanilan=sum(1 for d in yoklama if d.durum == DevamDurum.katilmadi),
        sinir=k.ders.devam_siniri,
        kaynak_sistem=KaynakSistem.OBS,
        son_senkron=max((d.son_senkron for d in yoklama), default=k.son_senkron),
    )


def etkinlik_semasi(e: Etkinlik) -> sema.Etkinlik:
    return sema.Etkinlik(
        id=e.id,
        ders_id=e.ders_id,
        ders_kodu=e.ders.kod if e.ders else None,
        tur=e.tur,
        baslik=e.baslik,
        aciklama=e.aciklama,
        tarih=e.tarih,
        yer=e.yer,
        sure_dk=e.sure_dk,
        sinav_turu=e.sinav_turu,
        kaynak_sistem=e.kaynak_sistem,
        son_senkron=e.son_senkron,
    )


def duyuru_semasi(d: Duyuru, okunanlar: set[int]) -> sema.Duyuru:
    return sema.Duyuru(
        id=d.id,
        baslik=d.baslik,
        ozet=d.ozet,
        yayinlayan=d.yayinlayan,
        tarih=d.tarih,
        ders_kodu=d.ders.kod if d.ders else None,
        kategori=d.kategori,
        okundu=d.id in okunanlar,
        kaynak_sistem=d.kaynak_sistem,
        son_senkron=d.son_senkron,
    )


# ---------- Görünürlük ----------


def _kayitli_dersler(ogrenci_id: int) -> sa.Select[Any]:
    return sa.select(DersKaydi.ders_id).where(DersKaydi.ogrenci_id == ogrenci_id)


def _gorunur(sutun: InstrumentedAttribute[int | None], kullanici_id: int) -> sa.ColumnElement[bool]:
    """Derse bağlı değilse herkese, bağlıysa yalnızca o derse kayıtlı öğrenciye."""
    return sa.or_(sutun.is_(None), sutun.in_(_kayitli_dersler(kullanici_id)))


# ---------- Ders kayıtları ----------


def _kayit_yukle() -> list[Any]:
    return [
        selectinload(DersKaydi.ders).selectinload(Ders.oturumlar),
        selectinload(DersKaydi.devamsizliklar),
        selectinload(DersKaydi.degerlendirmeler),
    ]


async def donem_kayitlari(
    oturum: AsyncSession, ogrenci_id: int, donem: AkademikDonem | None
) -> Sequence[DersKaydi]:
    """Aktif dönemin ders kayıtları (dönem tanımsızsa devam eden kayıtlar)."""
    q = (
        sa.select(DersKaydi)
        .join(Ders)
        .where(DersKaydi.ogrenci_id == ogrenci_id)
        .options(*_kayit_yukle())
        .order_by(Ders.kod)
    )
    q = q.where(Ders.donem == donem.ad) if donem else q.where(DersKaydi.durum == "devam")
    return (await oturum.scalars(q)).all()


async def aktif_kayitlar(oturum: AsyncSession, ogrenci_id: int) -> Sequence[DersKaydi]:
    donem = await akademik.aktif_donem(oturum, akademik.bugun())
    return await donem_kayitlari(oturum, ogrenci_id, donem)


async def ders_detayi(oturum: AsyncSession, ogrenci_id: int, kod: str) -> sema.DersDetayi | None:
    kayitlar = await aktif_kayitlar(oturum, ogrenci_id)
    kayit = next((k for k in kayitlar if k.ders.kod == kod), None)
    if kayit is None:
        return None
    ders = kayit.ders
    toplam_hafta = await oturum.scalar(
        sa.select(AkademikDonem.toplam_hafta).where(AkademikDonem.ad == ders.donem)
    )
    pusula = (
        await oturum.scalars(
            sa.select(Etkinlik)
            .where(Etkinlik.ders_id == ders.id, Etkinlik.kaynak_sistem == KaynakSistem.PUSULA)
            .options(selectinload(Etkinlik.ders))
            .order_by(Etkinlik.tarih.desc())
        )
    ).all()
    duyurular = (
        await oturum.scalars(
            sa.select(Duyuru)
            .where(Duyuru.ders_id == ders.id)
            .options(selectinload(Duyuru.ders))
            .order_by(Duyuru.tarih.desc())
        )
    ).all()
    okunanlar = await _okunanlar(oturum, ogrenci_id)
    return sema.DersDetayi(
        kayit=kayit_semasi(kayit),
        degerlendirmeler=[
            degerlendirme_semasi(d) for d in sorted(kayit.degerlendirmeler, key=lambda d: d.id)
        ],
        devam=[devamsizlik_semasi(d) for d in kayit.devamsizliklar],
        devam_ozeti=devam_ozeti(kayit),
        toplam_hafta=toplam_hafta or 14,
        pusula_etkinlikleri=[etkinlik_semasi(e) for e in pusula],
        duyurular=[duyuru_semasi(d, okunanlar) for d in duyurular],
        gecme_kosulu=sema.GecmeKosulu(
            aciklama=f"Dönem sonu notu en az {ders.gecme_notu:g}", kaynak=GECME_KOSULU_KAYNAGI
        ),
    )


# ---------- Etkinlikler ----------


async def etkinlikler(
    oturum: AsyncSession,
    ogrenci_id: int,
    baslangic: datetime,
    bitis: datetime,
    tur: EtkinlikTur | None = None,
) -> list[sema.Etkinlik]:
    q = (
        sa.select(Etkinlik)
        .where(
            _gorunur(Etkinlik.ders_id, ogrenci_id),
            Etkinlik.tarih >= baslangic,
            Etkinlik.tarih <= bitis,
        )
        .options(selectinload(Etkinlik.ders))
        .order_by(Etkinlik.tarih, Etkinlik.id)
    )
    if tur is not None:
        q = q.where(Etkinlik.tur == tur)
    return [etkinlik_semasi(e) for e in (await oturum.scalars(q)).all()]


async def yaklasan(oturum: AsyncSession, ogrenci_id: int, simdi: datetime) -> list[sema.Etkinlik]:
    q = (
        sa.select(Etkinlik)
        .where(
            _gorunur(Etkinlik.ders_id, ogrenci_id),
            Etkinlik.tur.in_([EtkinlikTur.sinav, EtkinlikTur.odev]),
            Etkinlik.tarih > simdi,
        )
        .options(selectinload(Etkinlik.ders))
        .order_by(Etkinlik.tarih, Etkinlik.id)
        .limit(PANEL_YAKLASAN)
    )
    return [etkinlik_semasi(e) for e in (await oturum.scalars(q)).all()]


# ---------- Duyurular ----------


async def _okunanlar(oturum: AsyncSession, kullanici_id: int) -> set[int]:
    return set(
        (
            await oturum.scalars(
                sa.select(DuyuruOkundu.duyuru_id).where(DuyuruOkundu.kullanici_id == kullanici_id)
            )
        ).all()
    )


async def duyurular(
    oturum: AsyncSession, kullanici_id: int, limit: int | None = None
) -> list[sema.Duyuru]:
    q = (
        sa.select(Duyuru)
        .where(_gorunur(Duyuru.ders_id, kullanici_id))
        .options(selectinload(Duyuru.ders))
        .order_by(Duyuru.tarih.desc(), Duyuru.id.desc())
        .limit(limit)
    )
    okunanlar = await _okunanlar(oturum, kullanici_id)
    return [duyuru_semasi(d, okunanlar) for d in (await oturum.scalars(q)).all()]


async def okunmamis_sayisi(oturum: AsyncSession, kullanici_id: int) -> int:
    okundu = sa.select(DuyuruOkundu.duyuru_id).where(DuyuruOkundu.kullanici_id == kullanici_id)
    return int(
        await oturum.scalar(
            sa.select(sa.func.count())
            .select_from(Duyuru)
            .where(_gorunur(Duyuru.ders_id, kullanici_id), Duyuru.id.not_in(okundu))
        )
        or 0
    )


async def okundu_isaretle(oturum: AsyncSession, kullanici_id: int, duyuru_id: int) -> bool:
    """Görünmeyen ya da olmayan duyuruda False. Tekrar işaretlemek sorun değildir."""
    gorunur = await oturum.scalar(
        sa.select(Duyuru.id).where(Duyuru.id == duyuru_id, _gorunur(Duyuru.ders_id, kullanici_id))
    )
    if gorunur is None:
        return False
    await oturum.execute(
        insert(DuyuruOkundu)
        .values(kullanici_id=kullanici_id, duyuru_id=duyuru_id)
        .on_conflict_do_nothing()
    )
    await oturum.commit()
    return True


# ---------- Senkron özeti (FOG-09) ----------


async def senkron_ozeti(oturum: AsyncSession) -> list[sema.SenkronOzeti]:
    """Sistem başına son başarılı senkron zamanı ve son çalışmanın durumu."""
    son_basarili = dict(
        (
            await oturum.execute(
                sa.select(SenkronLog.kaynak_sistem, sa.func.max(SenkronLog.bitis))
                .where(SenkronLog.durum == SenkronDurum.basarili)
                .group_by(SenkronLog.kaynak_sistem)
            )
        ).all()
    )
    son_durum = dict(
        (
            await oturum.execute(
                sa.select(SenkronLog.kaynak_sistem, SenkronLog.durum)
                .ext(distinct_on(SenkronLog.kaynak_sistem))
                .order_by(SenkronLog.kaynak_sistem, SenkronLog.baslangic.desc())
            )
        ).all()
    )
    return [
        sema.SenkronOzeti(
            kaynak_sistem=s,
            son_basarili=son_basarili.get(s),
            # Hiç çalışmamışsa ilk senkron bekleniyor demektir
            durum=son_durum.get(s, SenkronDurum.calisiyor),
        )
        for s in KaynakSistem
    ]


# ---------- Panel (FG-04, FOG-01) ----------


async def panel(
    oturum: AsyncSession, ogrenci_id: int, simdi: datetime | None = None
) -> sema.PanelOzeti:
    simdi = simdi or datetime.now(UTC)
    gun = akademik.bugun(simdi)
    durum = await akademik.donem_durumu(oturum, gun)
    kayitlar = await donem_kayitlari(oturum, ogrenci_id, durum.donem if durum else None)

    bugunku = sorted(
        (
            sema.BugunkuDers(
                **oturum_semasi(o).model_dump(), ders_kodu=k.ders.kod, ders_adi=k.ders.ad
            )
            for k in kayitlar
            for o in k.ders.oturumlar
            if o.gun == gun.isoweekday()
        ),
        key=lambda d: d.baslangic,
    )

    notlu = sorted(
        (
            (d, k)
            for k in kayitlar
            for d in k.degerlendirmeler
            if d.puan is not None and d.tarih is not None
        ),
        key=lambda dk: dk[0].tarih,  # type: ignore[arg-type,return-value]
        reverse=True,
    )[:PANEL_SON_NOT]
    son_notlar = [
        sema.SonNot(
            etiket=f"{k.ders.ad.split(' ')[0]} "
            f"{'vize' if d.tur == 'vize' else akademik.tr_kucuk(d.baslik)} notu",
            puan=d.puan,
            kaynak_sistem=d.kaynak_sistem,
        )
        for d, k in notlu
    ]

    return sema.PanelOzeti(
        bugunku_dersler=bugunku,
        yaklasan=await yaklasan(oturum, ogrenci_id, simdi),
        devam=sorted((devam_ozeti(k) for k in kayitlar), key=lambda o: -o.kullanilan),
        notlar=sema.PanelNotlar(
            genel_ortalama=await akademik.genel_ortalama(oturum, ogrenci_id),
            donem=durum.donem.ad if durum else "",
            son_notlar=son_notlar,
        ),
        duyurular=await duyurular(oturum, ogrenci_id, limit=PANEL_DUYURU),
        okunmamis_duyuru=await okunmamis_sayisi(oturum, ogrenci_id),
        akademik_donem=sema.PanelDonem(
            ad=durum.donem.kisa_ad if durum else "",
            hafta=durum.hafta if durum else 0,
            aciklama=durum.aciklama if durum else None,
        ),
    )


# ---------- Akademik takvim (FG-02) ----------


async def akademik_takvim(
    oturum: AsyncSession, donem_adi: str | None = None
) -> list[sema.AkademikTakvimOlayi] | None:
    """Verilen dönemin (yoksa aktif dönemin) olayları, tarihe göre. Dönem bilinmiyorsa None."""
    if donem_adi:
        donem = await oturum.scalar(sa.select(AkademikDonem).where(AkademikDonem.ad == donem_adi))
    else:
        donem = await akademik.aktif_donem(oturum, akademik.bugun())
    if donem is None:
        return None
    olaylar = (
        await oturum.scalars(
            sa.select(AkademikTakvimOlayi)
            .where(AkademikTakvimOlayi.donem_id == donem.id)
            .order_by(AkademikTakvimOlayi.baslangic, AkademikTakvimOlayi.id)
        )
    ).all()
    return [
        sema.AkademikTakvimOlayi(
            id=o.id,
            donem=donem.ad,
            tur=o.tur,
            baslik=o.baslik,
            baslangic=o.baslangic,
            bitis=o.bitis,
            kaynak_sistem=o.kaynak_sistem,
            son_senkron=o.son_senkron,
        )  # fmt: skip
        for o in olaylar
    ]


# ---------- Transkript ----------


async def transkript(oturum: AsyncSession, ogrenci_id: int) -> sema.Transkript:
    """Dönem başına dersler; YANO dönemin, AGNO o döneme kadarki kesinleşmiş notların ortalaması."""
    satirlar = (
        await oturum.execute(
            sa.select(DersKaydi, Ders, AkademikDonem.baslangic)
            .join(Ders, DersKaydi.ders_id == Ders.id)
            .outerjoin(AkademikDonem, AkademikDonem.ad == Ders.donem)
            .where(DersKaydi.ogrenci_id == ogrenci_id)
            .order_by(AkademikDonem.baslangic.nulls_last(), Ders.donem, Ders.kod)
        )
    ).all()
    donemler: dict[str, list[tuple[DersKaydi, Ders]]] = {}
    for k, d, _ in satirlar:
        donemler.setdefault(d.donem, []).append((k, d))

    sonuc: list[sema.TranskriptDonemi] = []
    birikmis: list[tuple[str | None, int, int | None]] = []
    toplam_akts = 0
    for donem, kayitlar in donemler.items():
        notlar = [(k.harf_notu, d.kredi, d.akts) for k, d in kayitlar]
        birikmis += notlar
        tamamlanan = sum(d.akts or 0 for k, d in kayitlar if k.durum == DersKaydiDurum.gecti)
        toplam_akts += tamamlanan
        sonuc.append(
            sema.TranskriptDonemi(
                donem=donem,
                dersler=[
                    sema.TranskriptDersi(
                        kod=d.kod,
                        ad=d.ad,
                        kredi=d.kredi,
                        akts=d.akts,
                        harf_notu=k.harf_notu,
                        katsayi=akademik.HARF_KATSAYILARI.get(k.harf_notu or ""),
                        durum=k.durum,
                    )  # fmt: skip
                    for k, d in kayitlar
                ],
                yano=akademik.ortalama(notlar),
                agno=akademik.ortalama(birikmis),
                tamamlanan_akts=tamamlanan,
            )
        )
    son = max((k.son_senkron for k, _, _ in satirlar), default=datetime.now(UTC))
    return sema.Transkript(
        donemler=sonuc, agno=akademik.ortalama(birikmis), toplam_akts=toplam_akts,
        kaynak_sistem=KaynakSistem.OBS, son_senkron=son,
    )  # fmt: skip


# ---------- Profil ----------


async def profil(oturum: AsyncSession, ogrenci_id: int) -> sema.Profil:
    k = await oturum.scalar(
        sa.select(Kullanici)
        .where(Kullanici.id == ogrenci_id)
        .options(selectinload(Kullanici.bolum), selectinload(Kullanici.danisman))
    )
    assert k is not None and k.ogrenci_no is not None
    b, d = k.bolum, k.danisman
    son = max((x.son_senkron for x in (b, d) if x is not None), default=k.olusturma)
    return sema.Profil(
        ad_soyad=k.ad_soyad, ogrenci_no=k.ogrenci_no, e_posta=k.e_posta, sinif=k.sinif,
        bolum=sema.ProfilBolum(ad=b.ad, program=b.program, fakulte=b.fakulte, yerleske=b.yerleske)
        if b else None,
        danisman=sema.ProfilDanisman(
            unvan=d.unvan, ad_soyad=d.ad_soyad, e_posta=d.e_posta, ofis=d.ofis,
            gorusme_saatleri=d.gorusme_saatleri,
        ) if d else None,
        kaynak_sistem=KaynakSistem.OBS, son_senkron=son,
    )  # fmt: skip


# ---------- Müfredat ----------

# Aynı ders birden çok kez alındıysa (ör. kalıp tekrar) en ileri durum gösterilir
_MUFREDAT_ONCELIK = {
    DersKaydiDurum.gecti: (MufredatDurum.tamamlandi, 3),
    DersKaydiDurum.devam: (MufredatDurum.aliniyor, 2),
    DersKaydiDurum.kaldi: (MufredatDurum.kaldi, 1),
}


async def mufredat(oturum: AsyncSession, ogrenci_id: int) -> sema.Mufredat | None:
    """Öğrencinin bölümünün ders planı; her dersin durumu öğrencinin kayıtlarından çıkar.

    Bölümü bilinmeyen öğrenci için None. Ders planı dışındaki kayıtlar AKTS'ye katılmaz.
    """
    k = await oturum.scalar(
        sa.select(Kullanici)
        .where(Kullanici.id == ogrenci_id)
        .options(selectinload(Kullanici.bolum))
    )
    if k is None or k.bolum is None:
        return None
    plan = (
        await oturum.scalars(
            sa.select(MufredatDersi)
            .where(MufredatDersi.bolum_id == k.bolum.id)
            .order_by(MufredatDersi.yariyil, MufredatDersi.kod)
        )
    ).all()
    durumlar: dict[str, tuple[MufredatDurum, int, str | None]] = {}
    for kod, kayit_durumu, harf in (
        await oturum.execute(
            sa.select(Ders.kod, DersKaydi.durum, DersKaydi.harf_notu)
            .join(Ders, DersKaydi.ders_id == Ders.id)
            .where(DersKaydi.ogrenci_id == ogrenci_id)
        )
    ).all():
        yeni, oncelik = _MUFREDAT_ONCELIK[kayit_durumu]
        if kod not in durumlar or oncelik > durumlar[kod][1]:
            durumlar[kod] = (yeni, oncelik, harf)

    yariyillar: dict[int, list[sema.MufredatDersi]] = {}
    for m in plan:
        mdurum, _, harf = durumlar.get(m.kod, (MufredatDurum.alinmadi, 0, None))
        yariyillar.setdefault(m.yariyil, []).append(
            sema.MufredatDersi(
                kod=m.kod,
                ad=m.ad,
                tur=m.tur,
                teorik=m.teorik,
                uygulama=m.uygulama,
                kredi=m.kredi,
                akts=m.akts,
                durum=mdurum,
                harf_notu=None if mdurum == MufredatDurum.aliniyor else harf,
            )  # fmt: skip
        )

    def akts(d: MufredatDurum) -> int:
        return sum(x.akts for ds in yariyillar.values() for x in ds if x.durum == d)

    toplam = sum(m.akts for m in plan)
    tamamlanan, alinan = akts(MufredatDurum.tamamlandi), akts(MufredatDurum.aliniyor)
    return sema.Mufredat(
        bolum=k.bolum.ad, program=k.bolum.program, toplam_akts=toplam,
        tamamlanan_akts=tamamlanan, alinan_akts=alinan,
        kalan_akts=max(toplam - tamamlanan - alinan, 0),
        aktif_yariyil=min(
            (y for y, ds in yariyillar.items()
             if any(x.durum == MufredatDurum.aliniyor for x in ds)),
            default=None,
        ),
        yariyillar=[
            sema.MufredatYariyili(yariyil=y, akts=sum(x.akts for x in ds), dersler=ds)
            for y, ds in yariyillar.items()
        ],
        kaynak_sistem=KaynakSistem.OBS,
        son_senkron=max((m.son_senkron for m in plan), default=k.bolum.son_senkron),
    )  # fmt: skip
