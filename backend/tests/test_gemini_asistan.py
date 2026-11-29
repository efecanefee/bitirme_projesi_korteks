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
async def test_asistan_websocket_akisi(istemci: AsyncClient) -> None:
    from starlette.testclient import TestClient

    from app.main import app

    basliklar = await giris_yap(istemci, "ogrenci")
    await istemci.put(
        f"{API}/auth/riza",
        headers=basliklar,
        json={"metin_surumu": KVKK, "sohbet_degerlendirme": True},
    )
    token = basliklar["Authorization"].split(" ", 1)[1]

    with TestClient(app) as tc, tc.websocket_connect(f"{API}/asistan/ws?token={token}") as ws:
        ws.send_json({"soru": "Finalden kaç almam gerekiyor?", "ders_kodu": "MAT301", "istek_id": 1})
        ilk = ws.receive_json()
        assert ilk == {"tip": "yaziyor", "istek_id": 1}
        ikinci = ws.receive_json()
        assert ikinci["tip"] == "yanit" and ikinci["istek_id"] == 1
        assert "finalden en az 68" in ikinci["mesaj"]["cevap"]

