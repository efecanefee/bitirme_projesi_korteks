"""Yönetici: cevaplanamayan sorular ve istatistik (FG-12). Gerçek DB; geri alınan işlemde."""

from datetime import UTC, datetime, timedelta

import pytest
import sqlalchemy as sa
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Kullanici, Sohbet, SohbetMesaji
from app.models.enums import Niyet
from app.services import istatistik
from tests.conftest import entegrasyon, giris_yap
from tests.sozlesme import dogrula

pytestmark = [entegrasyon, pytest.mark.usefixtures("demo")]
API = "/api/v1"


async def test_cevaplanamayan_listesi_ve_cozuldu(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci, "yonetici")
    liste = (await istemci.get(f"{API}/yonetici/cevaplanamayan", headers=b)).json()
    dogrula("/yonetici/cevaplanamayan", "get", 200, liste)
    assert [x["cozuldu"] for x in liste] == [False, False, False, True]  # çözülmemişler önce
    assert liste[0]["tekrar"] == 7  # en sık tekrarlanan önce
    r = await istemci.patch(
        f"{API}/yonetici/cevaplanamayan/{liste[0]['id']}", headers=b, json={"cozuldu": True}
    )
    assert r.status_code == 200 and r.json()["cozuldu"] is True
    dogrula("/yonetici/cevaplanamayan/{id}", "patch", 200, r.json())
    r = await istemci.patch(
        f"{API}/yonetici/cevaplanamayan/999999", headers=b, json={"cozuldu": True}
    )
    assert r.status_code == 404


async def test_bos_istatistik(istemci: AsyncClient) -> None:
    r = await istemci.get(
        f"{API}/yonetici/istatistik", headers=await giris_yap(istemci, "yonetici")
    )
    assert r.status_code == 200
    dogrula("/yonetici/istatistik", "get", 200, r.json())
    i = r.json()
    assert (i["toplam_soru"], i["p95_sure_ms"], i["olumlu_oran"], i["bulunamadi_oran"]) == (
        0,
        0,
        0,
        0,
    )
    assert len(i["gunluk"]) == 14 and all(g["soru"] == 0 for g in i["gunluk"])
    assert [n["niyet"] for n in i["niyet_dagilimi"]] == ["belge", "kisisel", "karma", "bulunamadi"]


async def test_istatistik_hesabi(oturum: AsyncSession) -> None:
    deniz = await oturum.scalar(sa.select(Kullanici.id).where(Kullanici.ogrenci_no == "2303022001"))
    sohbet = Sohbet(kullanici_id=deniz, baslik="x")
    oturum.add(sohbet)
    await oturum.flush()
    simdi = datetime.now(UTC)
    # (gün önce, süre ms, niyet, geri bildirim)
    for gun, sure, niyet, gb in [
        (0, 1000, Niyet.belge, 1), (0, 3000, Niyet.kisisel, -1), (1, 2000, Niyet.bulunamadi, 0),
        (2, 10000, Niyet.karma, 1), (20, 99999, Niyet.belge, 1),  # pencere dışı
    ]:  # fmt: skip
        oturum.add(
            SohbetMesaji(
                sohbet_id=sohbet.id,
                soru="s",
                cevap="c",
                niyet=niyet,
                sure_ms=sure,
                geri_bildirim=gb,
                olusturma=simdi - timedelta(days=gun),
            )  # fmt: skip
        )
    await oturum.flush()
    i = await istatistik.hesapla(oturum, simdi)
    assert i.toplam_soru == 4
    assert i.ortalama_sure_ms == 4000
    assert i.p95_sure_ms == 8950  # percentile_cont: 3000 + 0,85 × (10000 − 3000)
    assert i.olumlu_oran == 0.67  # 3 değerlendirmeden 2 olumlu
    assert i.bulunamadi_oran == 0.25
    assert {n.niyet: n.sayi for n in i.niyet_dagilimi} == {
        Niyet.belge: 1,
        Niyet.kisisel: 1,
        Niyet.karma: 1,
        Niyet.bulunamadi: 1,
    }
    assert i.gunluk[-1].soru == 2 and i.gunluk[-1].ortalama_sure_ms == 2000
    assert sum(g.soru for g in i.gunluk) == 4


async def test_yetki(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    for yol in ["/yonetici/istatistik", "/yonetici/cevaplanamayan"]:
        assert (await istemci.get(f"{API}{yol}", headers=b)).status_code == 403
        assert (await istemci.get(f"{API}{yol}")).status_code == 401


async def test_demo_soru_gecmisi(istemci: AsyncClient, oturum: AsyncSession) -> None:
    """Docker demosunda istatistik ekranı boş açılmasın (seed.yukle varsayılanı)."""
    from app import seed

    ogrenciler = list(
        await oturum.scalars(sa.select(Kullanici).where(Kullanici.ogrenci_no.is_not(None)))
    )
    await seed._soru_gecmisi(oturum, datetime.now(UTC), ogrenciler)
    r = await istemci.get(
        f"{API}/yonetici/istatistik", headers=await giris_yap(istemci, "yonetici")
    )
    dogrula("/yonetici/istatistik", "get", 200, r.json())
    i = r.json()
    assert i["toplam_soru"] > 50
    assert all(g["soru"] > 0 for g in i["gunluk"])  # 14 günün her biri dolu
    assert all(n["sayi"] > 0 for n in i["niyet_dagilimi"])
    assert 0 < i["olumlu_oran"] <= 1 and 0 < i["bulunamadi_oran"] < 0.5
    assert 0 < i["ortalama_sure_ms"] <= i["p95_sure_ms"] <= 5000
