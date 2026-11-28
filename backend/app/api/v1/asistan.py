"""Asistan uç noktaları (FG-07, FG-08, FG-09, FG-11). Yalnızca öğrenci, kendi sohbetleri."""

from fastapi import APIRouter, HTTPException, Response, status

from app.api.deps import Ogrenci, Oturum
from app.models import Sohbet
from app.schemas import asistan as sema
from app.services import asistan as servis

router = APIRouter(prefix="/asistan", tags=["asistan"])


@router.get("/sohbetler", response_model=list[sema.Sohbet], summary="Sohbet listesi")
async def sohbetler(k: Ogrenci, oturum: Oturum) -> list[Sohbet]:
    return await servis.sohbetler(oturum, k.id)


@router.get(
    "/sohbetler/{sohbet_id}/mesajlar",
    response_model=list[sema.SohbetMesaji],
    summary="Sohbetin mesajları",
)
async def mesajlar(sohbet_id: int, k: Ogrenci, oturum: Oturum) -> list[sema.SohbetMesaji]:
    liste = await servis.mesajlar(oturum, k.id, sohbet_id)
    if liste is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sohbet bulunamadı.")
    return [servis.mesaj_semasi(m) for m in liste]


@router.post(
    "/mesajlar",
    response_model=sema.SohbetMesaji,
    summary="Soru sor. sohbet_id yoksa yeni sohbet açılır.",
)
async def sor(istek: sema.SoruIstegi, k: Ogrenci, oturum: Oturum) -> sema.SohbetMesaji:
    try:
        mesaj = await servis.sor(oturum, k, istek)
    except servis.AsistanHatasi as e:
        raise HTTPException(e.durum, str(e)) from e
    return servis.mesaj_semasi(mesaj)


@router.post(
    "/mesajlar/{mesaj_id}/geri-bildirim",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Yanıtı olumlu/olumsuz değerlendir",
)
async def geri_bildirim(
    mesaj_id: int, istek: sema.GeriBildirimIstegi, k: Ogrenci, oturum: Oturum
) -> Response:
    if not await servis.geri_bildirim(oturum, k.id, mesaj_id, istek.deger):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mesaj bulunamadı.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
