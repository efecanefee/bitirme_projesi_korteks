"""10. adım: akademik takvim (FG-02), sınav türü (FG-03), transkript, profil, müfredat."""

from datetime import UTC, datetime, timedelta

import pytest
import sqlalchemy as sa
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.integrations.kayitlar import SenkronPaketi
from app.integrations.sentetik import SentetikObs
from app.models import Kullanici, MufredatDersi
from app.sync.calistirici import senkronize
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


@pytest.mark.parametrize("yol", ["/transkript", "/profil", "/mufredat"])
async def test_yetki(istemci: AsyncClient, yol: str) -> None:
    assert (
        await istemci.get(f"{API}{yol}", headers=await giris_yap(istemci, "yonetici"))
    ).status_code == 403
    assert (await istemci.get(f"{API}{yol}")).status_code == 401


# ---------- Müfredat (AKTS bilgi paketi) ----------


async def test_mufredat(istemci: AsyncClient) -> None:
    r = await istemci.get(f"{API}/mufredat", headers=await giris_yap(istemci))
    assert r.status_code == 200
    dogrula("/mufredat", "get", 200, r.json())
    m = r.json()
    assert m["bolum"] == "Bilgisayar Mühendisliği"
    assert [y["yariyil"] for y in m["yariyillar"]] == list(range(1, 9))
    assert all(y["akts"] == 30 for y in m["yariyillar"])
    assert (m["toplam_akts"], m["tamamlanan_akts"], m["alinan_akts"], m["kalan_akts"]) == (
        240, 120, 30, 90,
    )  # fmt: skip
    assert m["aktif_yariyil"] == 5
    durum = {d["kod"]: (d["durum"], d["harf_notu"]) for y in m["yariyillar"] for d in y["dersler"]}
    assert durum["BİL101"] == ("tamamlandi", "AA")
    assert durum["BİL301"] == ("aliniyor", None)
    assert durum["BİL402"] == ("alinmadi", None)
    assert {d["tur"] for y in m["yariyillar"] for d in y["dersler"]} == {"zorunlu", "secmeli"}


async def test_mufredat_tamamlanan_akts_transkriptle_ayni(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    m = (await istemci.get(f"{API}/mufredat", headers=b)).json()
    t = (await istemci.get(f"{API}/transkript", headers=b)).json()
    assert m["tamamlanan_akts"] == t["toplam_akts"]


async def test_mufredat_ogrenciye_gore(istemci: AsyncClient) -> None:
    m = (await istemci.get(f"{API}/mufredat", headers=await giris_yap(istemci, "ogrenci2"))).json()
    durum = {d["kod"]: d["durum"] for y in m["yariyillar"] for d in y["dersler"]}
    assert durum.pop("BİL303") == "aliniyor"
    assert set(durum.values()) == {"alinmadi"}
    assert (m["tamamlanan_akts"], m["alinan_akts"], m["aktif_yariyil"]) == (0, 6, 5)


async def test_bolumu_olmayan_ogrenci_404(istemci: AsyncClient, oturum: AsyncSession) -> None:
    await oturum.execute(
        sa.update(Kullanici).where(Kullanici.ogrenci_no == "2303022001").values(bolum_id=None)
    )
    r = await istemci.get(f"{API}/mufredat", headers=await giris_yap(istemci))
    assert r.status_code == 404 and r.json() == {"detail": "Bölüm bilgisi bulunamadı."}


async def test_mufredattan_kalkan_ders_senkronla_silinir(oturum: AsyncSession) -> None:
    class Eksik(SentetikObs):
        def _paket(self, s):  # type: ignore[no-untyped-def]
            p: SenkronPaketi = super()._paket(s)
            p.mufredat = [m for m in p.mufredat if m.kod != "SEÇ404"]
            return p

    kayit = await senkronize(oturum, Eksik())
    assert kayit.silinen == 1
    kodlar = set(await oturum.scalars(sa.select(MufredatDersi.kod)))
    assert "SEÇ404" not in kodlar and len(kodlar) == 43
