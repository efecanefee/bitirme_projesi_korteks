"""10. adım: akademik takvim (FG-02), sınav türü (FG-03), transkript, profil."""

from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient

from tests.conftest import entegrasyon, giris_yap
from tests.sozlesme import dogrula

pytestmark = [entegrasyon, pytest.mark.usefixtures("demo")]
API = "/api/v1"


async def test_akademik_takvim(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    r = await istemci.get(f"{API}/akademik-takvim", headers=b)
    assert r.status_code == 200
    dogrula("/akademik-takvim", "get", 200, r.json())
    olaylar = r.json()
    assert len(olaylar) == 9 and {o["donem"] for o in olaylar} == {"2026–2027 Güz"}
    assert [o["baslangic"] for o in olaylar] == sorted(o["baslangic"] for o in olaylar)
    assert "ara_sinav" in {o["tur"] for o in olaylar}
    # Geçmiş dönem adıyla da sorulabilir (olayı yok); bilinmeyen dönem 404
    r = await istemci.get(f"{API}/akademik-takvim", headers=b, params={"donem": "2025–2026 Bahar"})
    assert r.status_code == 200 and r.json() == []
    r = await istemci.get(f"{API}/akademik-takvim", headers=b, params={"donem": "1990 Güz"})
    assert r.status_code == 404 and r.json() == {"detail": "Dönem bulunamadı."}


async def test_takvimi_yonetici_de_gorur(istemci: AsyncClient) -> None:
    r = await istemci.get(f"{API}/akademik-takvim", headers=await giris_yap(istemci, "yonetici"))
    assert r.status_code == 200


async def test_sinav_turu(istemci: AsyncClient) -> None:
    simdi = datetime.now(UTC)
    r = await istemci.get(
        f"{API}/etkinlikler",
        headers=await giris_yap(istemci),
        params={
            "baslangic": (simdi - timedelta(days=60)).isoformat(),
            "bitis": (simdi + timedelta(days=60)).isoformat(),
        },
    )
    dogrula("/etkinlikler", "get", 200, r.json())
    turler = {e["tur"]: set() for e in r.json()}
    for e in r.json():
        turler[e["tur"]].add(e["sinav_turu"])
    assert turler["sinav"] == {"vize", "kisa_sinav"}
    assert all(v == {None} for t, v in turler.items() if t != "sinav")


async def test_transkript(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    r = await istemci.get(f"{API}/transkript", headers=b)
    assert r.status_code == 200
    dogrula("/transkript", "get", 200, r.json())
    t = r.json()
    assert [d["donem"] for d in t["donemler"]] == [
        "2024–2025 Güz", "2024–2025 Bahar", "2025–2026 Güz", "2025–2026 Bahar", "2026–2027 Güz",
    ]  # fmt: skip
    ilk, aktif = t["donemler"][0], t["donemler"][-1]
    assert (ilk["yano"], ilk["agno"], ilk["tamamlanan_akts"]) == (3.07, 3.07, 30)
    assert aktif["yano"] is None and aktif["tamamlanan_akts"] == 0  # notlar kesinleşmedi
    assert all(d["harf_notu"] is None and d["durum"] == "devam" for d in aktif["dersler"])
    assert t["toplam_akts"] == 120
    # Transkriptteki AGNO ile paneldeki GNO aynı hesaptan gelir
    panel = (await istemci.get(f"{API}/panel", headers=b)).json()
    assert t["agno"] == panel["notlar"]["genel_ortalama"] == 3.18


async def test_transkript_yalnizca_kendi_dersleri(istemci: AsyncClient) -> None:
    t = (
        await istemci.get(f"{API}/transkript", headers=await giris_yap(istemci, "ogrenci2"))
    ).json()
    assert [[d["kod"] for d in x["dersler"]] for x in t["donemler"]] == [["BİL303"]]
    assert t["agno"] is None and t["toplam_akts"] == 0


async def test_profil(istemci: AsyncClient) -> None:
    r = await istemci.get(f"{API}/profil", headers=await giris_yap(istemci))
    assert r.status_code == 200
    dogrula("/profil", "get", 200, r.json())
    p = r.json()
    assert (p["ogrenci_no"], p["sinif"]) == ("2303022001", 3)
    assert p["bolum"]["fakulte"] == "Mühendislik-Mimarlık Fakültesi"
    assert p["danisman"]["ad_soyad"] == "Elif Arslan"


@pytest.mark.parametrize("yol", ["/transkript", "/profil"])
async def test_yetki(istemci: AsyncClient, yol: str) -> None:
    assert (
        await istemci.get(f"{API}{yol}", headers=await giris_yap(istemci, "yonetici"))
    ).status_code == 403
    assert (await istemci.get(f"{API}{yol}")).status_code == 401
