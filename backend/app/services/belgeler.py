"""Belge yönetimi (FG-06): yükleme, sürümleme, etkinleştirme, indeksleme başlatma."""

from datetime import UTC, datetime

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import Belge, BelgeParcasi
from app.models.enums import BelgeTur, IndeksDurumu
from app.rag import depo
from app.rag.indeksleme import indeksle
from app.rag.metin import MIME, dosya_turu
from app.schemas import yonetici as sema
from app.sync.kuyruk import havuz

INDEKS_ISI = "belge_indeksle"


class BelgeCakismasi(Exception):
    pass


def _parca_sayisi() -> sa.ScalarSelect[int]:
    return (
        sa.select(sa.func.count(BelgeParcasi.id))
        .where(BelgeParcasi.belge_id == Belge.id)
        .correlate(Belge)
        .scalar_subquery()
    )


def belge_semasi(b: Belge, parca_sayisi: int) -> sema.Belge:
    return sema.Belge(
        id=b.id, ders_id=b.ders_id, baslik=b.baslik, tur=b.tur, surum=b.surum,
        aktif_mi=b.aktif_mi, yukleme_tarihi=b.yukleme_tarihi, parca_sayisi=parca_sayisi,
        indeks_durumu=b.indeks_durumu, indeks_hatasi=b.indeks_hatasi, dosya_adi=b.dosya_adi,
        boyut_bayt=b.boyut_bayt,
    )  # fmt: skip


async def listele(oturum: AsyncSession) -> list[sema.Belge]:
    """Tüm sürümler, yeniden eskiye."""
    satirlar = await oturum.execute(
        sa.select(Belge, _parca_sayisi()).order_by(Belge.yukleme_tarihi.desc(), Belge.id.desc())
    )
    return [belge_semasi(b, n) for b, n in satirlar.all()]


ONIZLEME_UZUNLUGU = 300


def _onizleme(metin: str) -> str:
    if len(metin) <= ONIZLEME_UZUNLUGU:
        return metin
    return metin[:ONIZLEME_UZUNLUGU].rstrip() + "…"


async def parcalar(oturum: AsyncSession, belge_id: int) -> list[sema.BelgeParcasiOzeti] | None:
    """Belgenin parçaları sırayla; belge yoksa None. Metnin yalnızca başı döner."""
    if await oturum.get(Belge, belge_id) is None:
        return None
    p = BelgeParcasi
    satirlar = await oturum.execute(
        sa.select(p.sira, p.madde, p.sayfa, p.metin, p.embedding.is_not(None))
        .where(p.belge_id == belge_id)
        .order_by(p.sira)
    )
    return [
        sema.BelgeParcasiOzeti(
            sira=sira,
            madde=madde,
            sayfa=sayfa,
            kelime_sayisi=len(metin.split()),
            onizleme=_onizleme(metin),
            gomulu_mu=gomulu,
        )
        for sira, madde, sayfa, metin, gomulu in satirlar.all()
    ]


async def getir(oturum: AsyncSession, belge_id: int) -> sema.Belge:
    b, n = (
        await oturum.execute(sa.select(Belge, _parca_sayisi()).where(Belge.id == belge_id))
    ).one()
    return belge_semasi(b, n)


async def yukle(
    oturum: AsyncSession,
    *,
    icerik: bytes,
    dosya_adi: str,
    baslik: str,
    tur: BelgeTur,
    yukleyen_id: int,
) -> Belge:
    """Yeni sürüm oluşturur; aynı başlığın önceki aktif sürümü pasife alınır.

    DosyaHatasi (geçersiz tür/içerik) ve BelgeCakismasi (aynı dosya zaten aktif) fırlatır.
    """
    tur_ = dosya_turu(icerik, dosya_adi)  # içerik doğrulaması diske yazmadan önce
    yol, ozet = depo.kaydet(icerik, tur_)

    # Aynı başlığın sürümlerini kilitle: eşzamanlı iki yükleme aynı sürüm numarasını almasın
    onceki = (
        await oturum.scalars(sa.select(Belge).where(Belge.baslik == baslik).with_for_update())
    ).all()
    aktif = next((b for b in onceki if b.aktif_mi), None)
    if aktif is not None and aktif.sha256 == ozet:
        raise BelgeCakismasi(f"Bu dosya zaten yüklü ve aktif (v{aktif.surum}).")
    for b in onceki:
        b.aktif_mi = False
    await oturum.flush()  # kısmi tekil dizin (başlık başına tek aktif) için önce pasifleştir

    belge = Belge(
        baslik=baslik, tur=tur, surum=max((b.surum for b in onceki), default=0) + 1,
        aktif_mi=True, yukleme_tarihi=datetime.now(UTC), indeks_durumu=IndeksDurumu.bekliyor,
        dosya_adi=dosya_adi, mime_turu=MIME[tur_], boyut_bayt=len(icerik), sha256=ozet,
        depolama_yolu=yol, yukleyen_id=yukleyen_id,
    )  # fmt: skip
    oturum.add(belge)
    await oturum.commit()
    return belge


async def aktiflik(oturum: AsyncSession, belge_id: int, aktif_mi: bool) -> Belge | None:
    """Bir sürümü etkinleştirmek aynı başlığın diğer sürümlerini pasife alır."""
    belge = await oturum.get(Belge, belge_id, with_for_update=True)
    if belge is None:
        return None
    if aktif_mi:
        await oturum.execute(
            sa.update(Belge)
            .where(Belge.baslik == belge.baslik, Belge.id != belge.id)
            .values(aktif_mi=False)
        )
        await oturum.flush()
    belge.aktif_mi = aktif_mi
    await oturum.commit()
    return belge


async def indekslemeyi_baslat(oturum: AsyncSession, belge_id: int) -> None:
    """Üretimde işçiye bırakılır (yanıt beklemez); geliştirmede aynı istek içinde çalışır."""
    if get_settings().senkron_kipi == "aninda":
        await indeksle(oturum, belge_id)
        return
    await (await havuz()).enqueue_job(INDEKS_ISI, belge_id)


class IndekslemeSuruyor(Exception):
    """Belge zaten işleniyor; ikinci kez sıraya alınmaz."""


async def yeniden_indeksle(oturum: AsyncSession, belge_id: int) -> Belge | None:
    """Ör. gömücü (GOMUCU) sonradan takılınca embedding'siz parçaları yenilemek için.

    Belge yoksa None; zaten işleniyorsa IndekslemeSuruyor. Eski parçalar yeni indeks yazılana
    kadar aramada kullanılmaya devam eder (indeksleyici başarıda değiştirir).
    """
    belge = await oturum.get(Belge, belge_id, with_for_update=True)
    if belge is None:
        return None
    if belge.indeks_durumu == IndeksDurumu.isleniyor:
        raise IndekslemeSuruyor("Bu belge zaten işleniyor.")
    belge.indeks_durumu, belge.indeks_hatasi = IndeksDurumu.bekliyor, None
    await oturum.commit()
    await indekslemeyi_baslat(oturum, belge_id)
    return belge


async def tumunu_yeniden_indeksle(oturum: AsyncSession) -> int:
    """Aktif sürümlerin hepsi (işlenmekte olanlar hariç); sıraya alınan belge sayısı."""
    kimlikler = list(
        await oturum.scalars(
            sa.select(Belge.id).where(
                Belge.aktif_mi.is_(True), Belge.indeks_durumu != IndeksDurumu.isleniyor
            )
        )
    )
    for belge_id in kimlikler:
        try:
            await yeniden_indeksle(oturum, belge_id)
        except IndekslemeSuruyor:
            continue  # bu arada başka istek sıraya almış
    return len(kimlikler)
