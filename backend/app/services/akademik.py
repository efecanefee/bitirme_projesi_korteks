"""Akademik dönem, hafta ve genel not ortalaması (GNO) hesapları."""

from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import AkademikDonem, AkademikTakvimOlayi, Ders, DersKaydi
from app.models.enums import TakvimTur

# Yükseköğretimde yaygın 4'lük sistem katsayıları
HARF_KATSAYILARI: dict[str, float] = {
    "AA": 4.0, "BA": 3.5, "BB": 3.0, "CB": 2.5, "CC": 2.0,
    "DC": 1.5, "DD": 1.0, "FD": 0.5, "FF": 0.0,
}  # fmt: skip

# Panelde dönem satırına yazılan açıklama (ör. "Güz dönemi · 9. hafta · ara sınav haftası")
_TAKVIM_ACIKLAMASI = {
    TakvimTur.ara_sinav: "ara sınav haftası",
    TakvimTur.final: "final haftası",
    TakvimTur.butunleme: "bütünleme haftası",
    TakvimTur.ekle_birak: "ekle-bırak haftası",
}


def bugun(simdi: datetime | None = None) -> date:
    """Üniversitenin saat dilimine göre bugünün tarihi (ders programı ve hafta için)."""
    tz = ZoneInfo(get_settings().saat_dilimi)
    return (simdi.astimezone(tz) if simdi else datetime.now(tz)).date()


def tr_kucuk(metin: str) -> str:
    return metin.replace("I", "ı").replace("İ", "i").lower()


@dataclass(frozen=True)
class DonemDurumu:
    donem: AkademikDonem
    hafta: int
    aciklama: str | None


async def aktif_donem(oturum: AsyncSession, gun: date) -> AkademikDonem | None:
    """İçinde bulunulan dönem; dönem arasıysa en son başlamış olan."""
    return await oturum.scalar(
        sa.select(AkademikDonem)
        .where(AkademikDonem.baslangic <= gun)
        .order_by(AkademikDonem.baslangic.desc())
        .limit(1)
    )


async def donem_durumu(oturum: AsyncSession, gun: date) -> DonemDurumu | None:
    donem = await aktif_donem(oturum, gun)
    if donem is None:
        return None
    hafta = min(max((gun - donem.baslangic).days // 7 + 1, 1), donem.toplam_hafta)
    olay_turu = await oturum.scalar(
        sa.select(AkademikTakvimOlayi.tur)
        .where(
            AkademikTakvimOlayi.donem_id == donem.id,
            AkademikTakvimOlayi.tur.in_(list(_TAKVIM_ACIKLAMASI)),
            AkademikTakvimOlayi.baslangic <= gun,
            AkademikTakvimOlayi.bitis >= gun,
        )
        .limit(1)
    )
    return DonemDurumu(donem, hafta, _TAKVIM_ACIKLAMASI.get(olay_turu) if olay_turu else None)


async def genel_ortalama(oturum: AsyncSession, ogrenci_id: int) -> float | None:
    """GNO: harf notu kesinleşmiş derslerin ağırlıklı ortalaması (2 basamak).

    Ağırlık ayarla seçilir (GNO_AGIRLIGI=akts|kredi); AKTS'si olmayan derste krediye düşülür.
    Katsayısı tanımsız notlar (ör. muaf "MU") hesaba katılmaz.
    """
    satirlar = (
        await oturum.execute(
            sa.select(DersKaydi.harf_notu, Ders.kredi, Ders.akts)
            .join(Ders)
            .where(DersKaydi.ogrenci_id == ogrenci_id, DersKaydi.harf_notu.is_not(None))
        )
    ).all()
    return ortalama([(h, k, a) for h, k, a in satirlar])


def ortalama(dersler: list[tuple[str | None, int, int | None]]) -> float | None:
    """(harf, kredi, akts) listesinin ağırlıklı ortalaması; GNO, YANO ve AGNO bunu kullanır."""
    akts_ile = get_settings().gno_agirligi == "akts"
    toplam = agirlik = 0.0
    for harf, kredi, akts in dersler:
        katsayi = HARF_KATSAYILARI.get(harf or "")
        if katsayi is None:
            continue
        a = float(akts if akts_ile and akts else kredi)
        toplam += katsayi * a
        agirlik += a
    return round(toplam / agirlik, 2) if agirlik else None
