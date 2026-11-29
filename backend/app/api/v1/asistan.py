"""Asistan uç noktaları (FG-07, FG-08, FG-09, FG-11). Yalnızca öğrenci, kendi sohbetleri."""

from fastapi import APIRouter, HTTPException, Response, WebSocket, WebSocketDisconnect, status
from pydantic import ValidationError
from sqlalchemy.orm import selectinload

from app.api.deps import OTURUM_YOK, YETKI_YOK, Ogrenci, Oturum
from app.core.security import belirtec_coz
from app.models import Kullanici, Sohbet
from app.models.enums import Rol
from app.schemas import asistan as sema
from app.services import asistan as servis
from app.services import kimlik as kimlik_servisi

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


async def _ws_ogrenci_dogrula(ws: WebSocket, oturum: Oturum) -> Kullanici | None:
    ham = ws.query_params.get("token")
    if not ham:
        yetki = ws.headers.get("authorization", "")
        if yetki.lower().startswith("bearer "):
            ham = yetki[7:].strip()
    if not ham:
        await ws.send_json({"tip": "hata", "status": 401, "detail": OTURUM_YOK})
        await ws.close(code=status.WS_1008_POLICY_VIOLATION)
        return None
    belirtec = belirtec_coz(ham)
    if belirtec is None or await kimlik_servisi.iptal_edildi_mi(belirtec.jti):
        await ws.send_json({"tip": "hata", "status": 401, "detail": OTURUM_YOK})
        await ws.close(code=status.WS_1008_POLICY_VIOLATION)
        return None
    k = await oturum.get(
        Kullanici, belirtec.kullanici_id, options=[selectinload(Kullanici.rizalar)]
    )
    if k is None or not k.aktif_mi:
        await ws.send_json({"tip": "hata", "status": 401, "detail": OTURUM_YOK})
        await ws.close(code=status.WS_1008_POLICY_VIOLATION)
        return None
    if k.rol != Rol.ogrenci:
        await ws.send_json({"tip": "hata", "status": 403, "detail": YETKI_YOK})
        await ws.close(code=status.WS_1008_POLICY_VIOLATION)
        return None
    return k


@router.websocket("/ws")
async def asistan_ws(ws: WebSocket, oturum: Oturum) -> None:
    """Gerçek zamanlı WebSocket sohbet uç noktası (/api/v1/asistan/ws?token=<JWT>)."""
    await ws.accept()
    k = await _ws_ogrenci_dogrula(ws, oturum)
    if k is None:
        return

    try:
        while True:
            veri = await ws.receive_json()
            istek_id = veri.get("istek_id") if isinstance(veri, dict) else None
            try:
                istek = sema.SoruIstegi.model_validate(veri)
                await ws.send_json({"tip": "yaziyor", "istek_id": istek_id})
                await oturum.refresh(k, attribute_names=["rizalar"])
                mesaj = await servis.sor(oturum, k, istek)
                yanit = servis.mesaj_semasi(mesaj).model_dump(mode="json")
                await ws.send_json({"tip": "yanit", "istek_id": istek_id, "mesaj": yanit})
            except servis.AsistanHatasi as e:
                await ws.send_json(
                    {"tip": "hata", "istek_id": istek_id, "status": e.durum, "detail": str(e)}
                )
            except ValidationError:
                await ws.send_json(
                    {
                        "tip": "hata",
                        "istek_id": istek_id,
                        "status": 422,
                        "detail": "Gönderilen soru bilgisi geçersiz.",
                    }
                )
    except WebSocketDisconnect:
        return

