from fastapi import APIRouter, HTTPException, status

from app.api.deps import Ogrenci, Oturum
from app.schemas import araclar as sema
from app.services import araclar as servis

router = APIRouter(prefix="/araclar", tags=["araclar"])


@router.get(
    "/final-gerekli-puan/{kod}",
    response_model=sema.FinalGerekliSonuc,
    summary="Deterministik final_gerekli_puan aracı (rapor 5.3)",
)
async def final_gerekli_puan(kod: str, k: Ogrenci, oturum: Oturum) -> sema.FinalGerekliSonuc:
    sonuc = await servis.final_gerekli_puan(oturum, k.id, kod)
    if sonuc is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ders bulunamadı.")
    return sonuc


@router.post(
    "/ne-olur/{kod}",
    response_model=sema.NeOlurSonuc,
    summary='Varsayımsal puanlarla dönem sonu notu, tahmini harf ve GNO ("ne olur?")',
    responses={
        404: {"description": "Ders bulunamadı"},
        422: {"description": "İstek derse uymuyor"},
    },
)
async def ne_olur(
    kod: str, istek: sema.NeOlurIstegi, k: Ogrenci, oturum: Oturum
) -> sema.NeOlurSonuc:
    try:
        sonuc = await servis.ne_olur(oturum, k.id, kod, istek)
    except servis.SenaryoHatasi as e:
        raise HTTPException(422, str(e)) from e
    if sonuc is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ders bulunamadı.")
    return sonuc
