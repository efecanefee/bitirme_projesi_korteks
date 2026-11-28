from typing import Literal

from fastapi import APIRouter, Response, status
from pydantic import BaseModel
from sqlalchemy import text

from app.config import get_settings
from app.core.redis import redis_baglan
from app.db import get_engine

router = APIRouter(prefix="/saglik", tags=["saglik"])

Durum = Literal["ok", "hatali"]


class Saglik(BaseModel):
    durum: Durum


class Hazirlik(BaseModel):
    durum: Durum
    veritabani: Durum
    redis: Durum


@router.get("", response_model=Saglik, summary="Canlılık: süreç ayakta mı (bağımlılık denetlemez)")
async def canlilik() -> Saglik:
    return Saglik(durum="ok")


@router.get(
    "/hazir", response_model=Hazirlik, summary="Hazırlık: veritabanı ve Redis erişilebilir mi"
)
async def hazirlik(response: Response) -> Hazirlik:
    vt: Durum = "ok"
    rd: Durum = "ok"
    try:
        async with get_engine().connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception:
        vt = "hatali"
    try:
        client = redis_baglan(get_settings().redis_url, socket_connect_timeout=2)
        try:
            await client.ping()
        finally:
            await client.aclose()
    except Exception:
        rd = "hatali"

    genel: Durum = "ok" if vt == rd == "ok" else "hatali"
    if genel != "ok":
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return Hazirlik(durum=genel, veritabani=vt, redis=rd)
