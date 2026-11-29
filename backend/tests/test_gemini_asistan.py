"""GeminiAsistan birim ve FOG-07 kişisel veri kalkanı entegrasyon testleri."""

import pytest
import sqlalchemy as sa
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.asistan import fabrika
from app.asistan.gemini import GeminiAsistan
from app.config import get_settings
from app.denetim import denetle
from app.models import IstemKaydi
from tests.conftest import entegrasyon, giris_yap

API = "/api/v1"
KVKK = "taslak-2026-11"


@pytest.fixture(autouse=True)
def varsayilan_asistan_ve_gomucu(monkeypatch: pytest.MonkeyPatch) -> None:
    """Yerel .env dosyasındaki ASISTAN/GOMUCU ayarları mevcut testleri etkilemesin."""
    ayarlar = get_settings()
    monkeypatch.setattr(ayarlar, "asistan", None)
    monkeypatch.setattr(ayarlar, "gomucu", None)
    fabrika.asistan_al.cache_clear()


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_gemini_asistan_kalkan_ve_istem_kaydi(
    istemci: AsyncClient, oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    yakalanan_istemler: list[str] = []

    async def sahte_gemini_cagir(self: GeminiAsistan, istem: str) -> str:
        yakalanan_istemler.append(istem)
        return "Gemini: MAT301 dersinden geçmek için **finalden en az 68** alman gerekiyor."

    monkeypatch.setattr(GeminiAsistan, "_gemini_cagir", sahte_gemini_cagir)
    monkeypatch.setattr(get_settings(), "asistan", "app.asistan.gemini:GeminiAsistan")
    monkeypatch.setattr(get_settings(), "gemini_api_key", "sahte-anahtar")
    fabrika.asistan_al.cache_clear()

    try:
        basliklar = await giris_yap(istemci, "ogrenci")
        await istemci.put(
            f"{API}/auth/riza",
            headers=basliklar,
            json={"metin_surumu": KVKK, "sohbet_degerlendirme": True},
        )
        r = await istemci.post(
            f"{API}/asistan/mesajlar",
            headers=basliklar,
            json={
                "soru": "Ben Deniz Yılmaz (2303022001), MAT301 finalden kaç almam gerekiyor?",
                "ders_kodu": "MAT301",
            },
        )
        assert r.status_code == 200, r.text
        veri = r.json()
        assert veri["niyet"] == "kisisel"
        assert "Gemini:" in veri["cevap"] and "finalden en az 68" in veri["cevap"]

        # Gemini'ye giden istemde ad ve öğrenci numarası maskelenmiş olmalı (FOG-07)
        assert len(yakalanan_istemler) == 1
        assert "Deniz" not in yakalanan_istemler[0]
        assert "2303022001" not in yakalanan_istemler[0]
        assert "[AD] [AD] ([NUMARA])" in yakalanan_istemler[0]

        kayit = await oturum.scalar(
            sa.select(IstemKaydi).where(IstemKaydi.sohbet_mesaji_id == veri["id"])
        )
        assert kayit is not None
        assert kayit.saglayici == "gemini"
        assert kayit.maskelenen >= 3
        assert (await denetle(oturum)).temiz_oran == 1.0
    finally:
        fabrika.asistan_al.cache_clear()


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_gemini_asistan_hata_durumunda_deterministik_yanita_doner(
    istemci: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def hatali_gemini(self: GeminiAsistan, istem: str) -> str:
        raise RuntimeError("API bağlantı hatası")

    monkeypatch.setattr(GeminiAsistan, "_gemini_cagir", hatali_gemini)
    monkeypatch.setattr(get_settings(), "asistan", "app.asistan.gemini:GeminiAsistan")
    monkeypatch.setattr(get_settings(), "gemini_api_key", "sahte-anahtar")
    fabrika.asistan_al.cache_clear()

    try:
        basliklar = await giris_yap(istemci, "ogrenci")
        await istemci.put(
            f"{API}/auth/riza",
            headers=basliklar,
            json={"metin_surumu": KVKK, "sohbet_degerlendirme": True},
        )
        r = await istemci.post(
            f"{API}/asistan/mesajlar",
            headers=basliklar,
            json={"soru": "Finalden kaç almam gerekiyor?", "ders_kodu": "MAT301"},
        )
        assert r.status_code == 200
        assert "finalden en az 68" in r.json()["cevap"]
    finally:
        fabrika.asistan_al.cache_clear()


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_asistan_websocket_akisi(istemci: AsyncClient, oturum: AsyncSession) -> None:
    from typing import Any

    from fastapi import WebSocketDisconnect

    from app.api.v1.asistan import asistan_ws

    basliklar = await giris_yap(istemci, "ogrenci")
    await istemci.put(
        f"{API}/auth/riza",
        headers=basliklar,
        json={"metin_surumu": KVKK, "sohbet_degerlendirme": True},
    )
    token = basliklar["Authorization"].split(" ", 1)[1]

    class SahteWebSocket:
        def __init__(self, belirtec: str) -> None:
            self.query_params = {"token": belirtec}
            self.headers: dict[str, str] = {}
            self.gonderilen: list[dict[str, Any]] = []
            self._kuyruk: list[dict[str, Any]] = [
                {
                    "soru": "Finalden kaç almam gerekiyor?",
                    "ders_kodu": "MAT301",
                    "istek_id": 1,
                }
            ]

        async def accept(self) -> None:
            pass

        async def receive_json(self) -> dict[str, Any]:
            if not self._kuyruk:
                raise WebSocketDisconnect()
            return self._kuyruk.pop(0)

        async def send_json(self, veri: dict[str, Any]) -> None:
            self.gonderilen.append(veri)

        async def close(self, code: int = 1000) -> None:
            pass

    ws = SahteWebSocket(token)
    await asistan_ws(ws, oturum)  # type: ignore[arg-type]
    assert len(ws.gonderilen) == 2
    assert ws.gonderilen[0] == {"tip": "yaziyor", "istek_id": 1}
    assert ws.gonderilen[1]["tip"] == "yanit" and ws.gonderilen[1]["istek_id"] == 1
    assert "finalden en az 68" in ws.gonderilen[1]["mesaj"]["cevap"]
