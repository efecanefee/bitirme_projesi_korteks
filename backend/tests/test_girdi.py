"""Sorunlu girdiler (OWASP ZAP bulguları): 500 yerine anlaşılır 4xx."""

import pytest
from httpx import AsyncClient

from app.config import get_settings
from tests.conftest import entegrasyon, giris_yap

pytestmark = [entegrasyon, pytest.mark.usefixtures("demo")]
KVKK = get_settings().kvkk_surumleri[0]


# ---------- NUL karakteri (OWASP ZAP bulgusu: 500 dönüyordu) ----------


@pytest.mark.parametrize(
    ("yontem", "yol", "secenek"),
    [
        ("get", "/api/v1/akademik-takvim", {"params": {"donem": "\x00"}}),
        ("get", "/api/v1/akademik-takvim?donem=%00", {}),
        ("get", "/api/v1/dersler/B%00", {}),
        ("post", "/api/v1/asistan/mesajlar", {"json": {"soru": "merhaba\x00"}}),
        ("post", "/api/v1/auth/login", {"json": {"e_posta": "a\x00@b.c", "sifre": "x"}}),
    ],
)
async def test_nul_karakteri_500_degil_422(
    istemci: AsyncClient,
    yontem: str,
    yol: str,
    secenek: dict,  # type: ignore[type-arg]
) -> None:
    b = await giris_yap(istemci)
    await istemci.put(  # asistan önce KVKK onayı ister
        "/api/v1/auth/riza", headers=b, json={"metin_surumu": KVKK, "sohbet_degerlendirme": False}
    )
    r = await getattr(istemci, yontem)(yol, headers=b, **secenek)
    assert r.status_code == 422, r.text
    assert "geçersiz" in r.json()["detail"]
