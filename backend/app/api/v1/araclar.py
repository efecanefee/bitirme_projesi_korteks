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
