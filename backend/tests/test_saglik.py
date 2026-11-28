import os

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


async def _client() -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


async def test_canlilik() -> None:
    async with await _client() as c:
        r = await c.get("/api/v1/saglik")
    assert r.status_code == 200
    assert r.json() == {"durum": "ok"}


async def test_bilinmeyen_yol_turkce_hata() -> None:
    async with await _client() as c:
        r = await c.get("/api/v1/yok-boyle-bir-yer")
    assert r.status_code == 404
    assert r.json() == {"detail": "Aradığın kaynak bulunamadı."}


async def test_hazirlik_bagimlilik_yoksa_503(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    from app.api.v1 import saglik

    class Patlayan:
        def connect(self) -> None:
            raise OSError("bağlantı yok")

    monkeypatch.setattr(saglik, "get_engine", lambda: Patlayan())
    monkeypatch.setattr(saglik.get_settings(), "redis_url", "redis://127.0.0.1:1/0")
    async with await _client() as c:
        r = await c.get("/api/v1/saglik/hazir")
    assert r.status_code == 503
    assert r.json() == {"durum": "hatali", "veritabani": "hatali", "redis": "hatali"}


@pytest.mark.skipif(not os.getenv("ENTEGRASYON"), reason="ENTEGRASYON=1 gerekir")
async def test_hazirlik_gercek_servisler() -> None:
    async with await _client() as c:
        r = await c.get("/api/v1/saglik/hazir")
    assert r.status_code == 200, r.text
    assert r.json() == {"durum": "ok", "veritabani": "ok", "redis": "ok"}
