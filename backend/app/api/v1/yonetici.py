"""Yönetici uç noktaları (yalnızca rol=yonetici; aksi hâlde 403)."""

import sqlalchemy as sa
from fastapi import APIRouter, HTTPException, status

from app.api.deps import Oturum, Yonetici
from app.models import SenkronLog
from app.models.enums import KaynakSistem
from app.schemas import yonetici as sema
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
