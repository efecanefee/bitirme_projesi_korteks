"""Belge indeksleme işi: dosya → metin → parçalar → (embedding) → BELGE_PARCASI."""

import logging

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Belge, BelgeParcasi
from app.models.enums import IndeksDurumu
from app.rag import depo
from app.rag.gomucu import gomucu_al
from app.rag.metin import DosyaHatasi, dosya_turu, metin_cikar
from app.rag.parcalama import parcala

log = logging.getLogger(__name__)

_GOMME_PARTISI = 32


async def indeksle(oturum: AsyncSession, belge_id: int) -> Belge | None:
    """Belgeyi (yeniden) indeksler; eski parçaların yerine yenilerini yazar. Hata fırlatmaz."""
    belge = await oturum.get(Belge, belge_id)
    if belge is None:
        return None
    belge.indeks_durumu, belge.indeks_hatasi = IndeksDurumu.isleniyor, None
    await oturum.commit()

    try:
        icerik = depo.oku(belge.depolama_yolu)
        parcalar = parcala(metin_cikar(icerik, dosya_turu(icerik, belge.dosya_adi)))
        vektorler: list[list[float] | None] = [None] * len(parcalar)
        gomucu = gomucu_al()
        if gomucu is not None:
            for i in range(0, len(parcalar), _GOMME_PARTISI):
                parti = parcalar[i : i + _GOMME_PARTISI]
                vektorler[i : i + len(parti)] = await gomucu.gom([p.metin for p in parti])
    except DosyaHatasi as e:
        return await _hata(oturum, belge_id, str(e))
    except FileNotFoundError:
        return await _hata(oturum, belge_id, "Belge dosyası depoda bulunamadı.")
    except Exception as e:
        log.exception("Belge %s indekslenemedi", belge_id)
        return await _hata(oturum, belge_id, f"İndeksleme başarısız ({type(e).__name__}).")

    await oturum.execute(sa.delete(BelgeParcasi).where(BelgeParcasi.belge_id == belge_id))
    oturum.add_all(
        BelgeParcasi(
            belge_id=belge_id,
            sira=p.sira,
            metin=p.metin,
            madde=p.madde,
            sayfa=p.sayfa,
            embedding=v,
        )  # fmt: skip
        for p, v in zip(parcalar, vektorler, strict=True)
    )
    belge = await oturum.merge(belge)
    belge.indeks_durumu = IndeksDurumu.hazir
    await oturum.commit()
    return belge


async def _hata(oturum: AsyncSession, belge_id: int, mesaj: str) -> Belge | None:
    await oturum.rollback()
    belge = await oturum.get(Belge, belge_id)
    if belge is not None:
        belge.indeks_durumu, belge.indeks_hatasi = IndeksDurumu.hatali, mesaj
        await oturum.commit()
    return belge
