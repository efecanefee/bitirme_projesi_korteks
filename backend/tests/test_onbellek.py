"""Panel önbelleği (FOG-01): isabet, senkron ve okundu sonrası geçersizleşme, veri yalıtımı."""

import dataclasses

import pytest
from httpx import AsyncClient
from redis.exceptions import ConnectionError as RedisBaglantiHatasi
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.integrations.kayitlar import SenkronPaketi
from app.integrations.sentetik import SentetikObs
from app.services import onbellek
from app.sync.calistirici import senkronize
from tests.conftest import entegrasyon, giris_yap

pytestmark = [entegrasyon, pytest.mark.usefixtures("demo")]
API = "/api/v1"


async def _panel(istemci: AsyncClient, b: dict[str, str]) -> tuple[str, dict]:  # type: ignore[type-arg]
    r = await istemci.get(f"{API}/panel", headers=b)
    assert r.status_code == 200
    return r.headers["X-Onbellek"], r.json()


async def test_ikinci_istek_onbellekten(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    durum1, p1 = await _panel(istemci, b)
    durum2, p2 = await _panel(istemci, b)
    assert (durum1, durum2) == ("miss", "hit")
    assert p1 == p2


async def test_senkron_sonrasi_yeni_veri(istemci: AsyncClient, oturum: AsyncSession) -> None:
    b = await giris_yap(istemci)
    _, once = await _panel(istemci, b)
    assert (await _panel(istemci, b))[0] == "hit"

    yeni_baslik = "Ders kaydı takvimi güncellendi"

    class Degisen(SentetikObs):
        def _paket(self, s):  # type: ignore[no-untyped-def]
            p: SenkronPaketi = super()._paket(s)
            yeni = {"baslik": yeni_baslik, "tarih": s.g(0, "11:00")}
            p.duyurular = [dataclasses.replace(d, **yeni) for d in p.duyurular]
            return p

    await senkronize(oturum, Degisen())
    durum, sonra = await _panel(istemci, b)
    assert durum == "miss"
    assert yeni_baslik in {d["baslik"] for d in sonra["duyurular"]}
    assert yeni_baslik not in {d["baslik"] for d in once["duyurular"]}


async def test_hatali_senkron_onbellegi_bozmaz(istemci: AsyncClient, oturum: AsyncSession) -> None:
    b = await giris_yap(istemci)
    await _panel(istemci, b)
    await senkronize(oturum, SentetikObs(hata_orani=1.0))
    assert (await _panel(istemci, b))[0] == "hit"  # veri değişmedi, önbellek geçerli


async def test_okundu_okunmamis_sayisini_gunceller(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    _, once = await _panel(istemci, b)
    okunmamis = next(d for d in once["duyurular"] if not d["okundu"])
    r = await istemci.post(f"{API}/duyurular/{okunmamis['id']}/okundu", headers=b)
    assert r.status_code == 204
    durum, sonra = await _panel(istemci, b)
    assert durum == "miss"
    assert sonra["okunmamis_duyuru"] == once["okunmamis_duyuru"] - 1


async def test_ogrenciler_birbirinin_onbellegini_gormez(istemci: AsyncClient) -> None:
    deniz, ece = await giris_yap(istemci), await giris_yap(istemci, "ogrenci2")
    _, p_deniz = await _panel(istemci, deniz)
    durum, p_ece = await _panel(istemci, ece)
    assert durum == "miss" and p_ece != p_deniz
    # Ece'nin okundu işareti Deniz'in önbelleğine dokunmaz
    duyuru = next(d for d in p_ece["duyurular"] if not d["okundu"])
    await istemci.post(f"{API}/duyurular/{duyuru['id']}/okundu", headers=ece)
    assert (await _panel(istemci, deniz))[0] == "hit"


async def test_kapaliyken_her_istek_hesaplanir(
    istemci: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "panel_onbellek_sn", 0)
    b = await giris_yap(istemci)
    assert [(await _panel(istemci, b))[0] for _ in range(2)] == ["kapali", "kapali"]


async def test_redis_yoksa_panel_yine_acilir(
    istemci: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    b = await giris_yap(istemci)  # giriş Redis'i kullanır; ondan sonra Redis'i "düşür"

    class Bozuk:
        async def get(self, *_: object) -> None:
            raise RedisBaglantiHatasi("bağlantı yok")

        set = delete = incr = get

    monkeypatch.setattr(onbellek, "get_redis", lambda: Bozuk())
    durum, p = await _panel(istemci, b)
    assert durum == "kapali" and p["akademik_donem"]
    await onbellek.tumunu_gecersiz_kil()  # hata fırlatmaz
    await onbellek.ogrenciyi_gecersiz_kil(1)
