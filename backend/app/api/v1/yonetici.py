"""Yönetici uç noktaları (yalnızca rol=yonetici; aksi hâlde 403)."""

from typing import Annotated

import sqlalchemy as sa
from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status

from app.api.deps import Oturum, Yonetici
from app.config import get_settings
from app.models import CevaplanamayanSoru, SenkronLog
from app.models.enums import BelgeTur, KaynakSistem
from app.rag.metin import DosyaHatasi
from app.schemas import yonetici as sema
from app.services import belgeler as belge_servisi
from app.services import istatistik as istatistik_servisi
from app.sync import kuyruk

router = APIRouter(prefix="/yonetici", tags=["yonetici"])

GUNLUK_SINIRI = 100


@router.get(
    "/senkron-loglari",
    response_model=list[sema.SenkronLog],
    summary="SENKRON_LOG kayıtları (yeniden eskiye)",
)
async def senkron_loglari(_: Yonetici, oturum: Oturum) -> list[SenkronLog]:
    return list(
        (
            await oturum.scalars(
                sa.select(SenkronLog)
                .order_by(SenkronLog.baslangic.desc(), SenkronLog.id.desc())
                .limit(GUNLUK_SINIRI)
            )
        ).all()
    )


@router.post(
    "/senkron/{sistem}",
    response_model=sema.SenkronLog,
    summary="Senkronizasyonu elle başlat (bitmesi en fazla 35 sn beklenir)",
)
async def senkron_baslat(sistem: KaynakSistem, k: Yonetici, oturum: Oturum) -> SenkronLog:
    if await kuyruk.calisan_var_mi(oturum, sistem):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"{sistem.value} için senkronizasyon zaten çalışıyor. Bitince tekrar dene.",
        )
    return await kuyruk.baslat(oturum, sistem, baslatan_id=k.id)


# ---------- Belgeler (FG-06) ----------

_OKUMA_PARCASI = 1024 * 1024


async def _sinirli_oku(dosya: UploadFile) -> bytes:
    """Dosyayı parça parça okur; sınırı aşarsa tamamını belleğe almadan 413 verir."""
    sinir = get_settings().belge_azami_mb * 1024 * 1024
    parcalar, toplam = [], 0
    while parca := await dosya.read(_OKUMA_PARCASI):
        toplam += len(parca)
        if toplam > sinir:
            raise HTTPException(
                status.HTTP_413_CONTENT_TOO_LARGE,
                f"Dosya en fazla {get_settings().belge_azami_mb} MB olabilir.",
            )
        parcalar.append(parca)
    return b"".join(parcalar)


@router.get("/belgeler", response_model=list[sema.Belge], summary="Belgeler (tüm sürümler)")
async def belgeler(_: Yonetici, oturum: Oturum) -> list[sema.Belge]:
    return await belge_servisi.listele(oturum)


@router.post(
    "/belgeler",
    response_model=sema.Belge,
    status_code=status.HTTP_201_CREATED,
    summary="Belge yükle (FG-06). Aynı başlık yeni sürüm olur; indeksleme arka planda.",
)
async def belge_yukle(
    k: Yonetici,
    oturum: Oturum,
    dosya: Annotated[UploadFile, File(description="PDF, DOCX veya TXT; en fazla 20 MB")],
    baslik: Annotated[str, Form(min_length=1, max_length=200)],
    tur: Annotated[BelgeTur, Form()],
) -> sema.Belge:
    baslik = " ".join(baslik.split())
    if not baslik:
        raise HTTPException(422, "Başlık boş olamaz.")
    icerik = await _sinirli_oku(dosya)
    try:
        belge = await belge_servisi.yukle(
            oturum, icerik=icerik, dosya_adi=dosya.filename or "", baslik=baslik, tur=tur,
            yukleyen_id=k.id,
        )  # fmt: skip
    except DosyaHatasi as e:
        raise HTTPException(422, str(e)) from e
    except belge_servisi.BelgeCakismasi as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e)) from e
    await belge_servisi.indekslemeyi_baslat(oturum, belge.id)
    return await belge_servisi.getir(oturum, belge.id)


@router.get(
    "/belgeler/{belge_id}/parcalar",
    response_model=list[sema.BelgeParcasiOzeti],
    summary="Belgenin parçaları (madde, sayfa, önizleme; parçalama denetimi, FG-06)",
    responses={404: {"description": "Belge yok"}},
)
async def belge_parcalari(
    belge_id: int, _: Yonetici, oturum: Oturum
) -> list[sema.BelgeParcasiOzeti]:
    sonuc = await belge_servisi.parcalar(oturum, belge_id)
    if sonuc is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Belge bulunamadı.")
    return sonuc


@router.patch("/belgeler/{belge_id}", response_model=sema.Belge, summary="Sürümü aktif/pasif yap")
async def belge_guncelle(
    belge_id: int, istek: sema.BelgeGuncelleme, _: Yonetici, oturum: Oturum
) -> sema.Belge:
    if await belge_servisi.aktiflik(oturum, belge_id, istek.aktif_mi) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Belge bulunamadı.")
    return await belge_servisi.getir(oturum, belge_id)


@router.post(
    "/belgeler/yeniden-indeksle",
    response_model=sema.YenidenIndekslemeSonucu,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Tüm aktif belgeleri yeniden indeksle (ör. gömücü takılınca)",
)
async def tumunu_yeniden_indeksle(_: Yonetici, oturum: Oturum) -> sema.YenidenIndekslemeSonucu:
    return sema.YenidenIndekslemeSonucu(sirada=await belge_servisi.tumunu_yeniden_indeksle(oturum))


@router.post(
    "/belgeler/{belge_id}/yeniden-indeksle",
    response_model=sema.Belge,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Belgeyi yeniden indeksle",
    responses={404: {"description": "Belge yok"}, 409: {"description": "Zaten işleniyor"}},
)
async def yeniden_indeksle(belge_id: int, _: Yonetici, oturum: Oturum) -> sema.Belge:
    try:
        belge = await belge_servisi.yeniden_indeksle(oturum, belge_id)
    except belge_servisi.IndekslemeSuruyor as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e)) from e
    if belge is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Belge bulunamadı.")
    return await belge_servisi.getir(oturum, belge_id)


# ---------- Cevaplanamayan sorular ve istatistik (FG-12) ----------


@router.get(
    "/cevaplanamayan",
    response_model=list[sema.CevaplanamayanSoru],
    summary="Bulunamadı yanıtı verilen sorular (çözülmemişler ve sık tekrarlananlar önce)",
)
async def cevaplanamayan(_: Yonetici, oturum: Oturum) -> list[CevaplanamayanSoru]:
    return list(
        (
            await oturum.scalars(
                sa.select(CevaplanamayanSoru).order_by(
                    CevaplanamayanSoru.cozuldu,
                    CevaplanamayanSoru.tekrar.desc(),
                    CevaplanamayanSoru.tarih.desc(),
                )
            )
        ).all()
    )


@router.patch(
    "/cevaplanamayan/{soru_id}",
    response_model=sema.CevaplanamayanSoru,
    summary="Çözüldü işaretle",
)
async def cevaplanamayan_guncelle(
    soru_id: int, istek: sema.CevaplanamayanGuncelleme, _: Yonetici, oturum: Oturum
) -> CevaplanamayanSoru:
    kayit = await oturum.get(CevaplanamayanSoru, soru_id)
    if kayit is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kayıt bulunamadı.")
    kayit.cozuldu = istek.cozuldu
    await oturum.commit()
    return kayit


@router.get("/istatistik", response_model=sema.YoneticiIstatistik, summary="Son 14 gün (FG-12)")
async def istatistik(_: Yonetici, oturum: Oturum) -> sema.YoneticiIstatistik:
    return await istatistik_servisi.hesapla(oturum)
