from datetime import UTC, datetime, timedelta

import pytest
import sqlalchemy as sa
from fastapi import HTTPException
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app import seed
from app.api.deps import ogrenci, yonetici
from app.core.security import belirtec_olustur
from app.models import Kullanici, Riza
from app.models.enums import Rol
from tests.conftest import entegrasyon, giris_yap

pytestmark = [entegrasyon, pytest.mark.usefixtures("demo")]

API = "/api/v1"
KVKK = "taslak-2026-11"


async def _kullanici(oturum: AsyncSession, hesap: str) -> Kullanici:
    k = await oturum.scalar(
        sa.select(Kullanici).where(Kullanici.e_posta == seed.DEMO_HESAPLARI[hesap][0])
    )
    assert k is not None
    return k


# ---------- Giriş ----------


async def test_giris_sozlesmedeki_yaniti_doner(istemci: AsyncClient) -> None:
    r = await istemci.post(
        f"{API}/auth/login",
        json={"e_posta": "  Deniz.Yilmaz@OGR.beykent.edu.tr ", "sifre": "korteks123"},
    )
    assert r.status_code == 200
    g = r.json()
    assert set(g) == {"access_token", "token_type", "expires_in", "kullanici"}
    assert g["token_type"] == "bearer" and g["expires_in"] == 480 * 60
    assert g["kullanici"] == {
        "id": g["kullanici"]["id"],
        "ogrenci_no": "2303022001",
        "ad_soyad": "Deniz Yılmaz",
        "e_posta": "deniz.yilmaz@ogr.beykent.edu.tr",
        "rol": "ogrenci",
        "bolum": "Bilgisayar Mühendisliği",
        "sinif": 3,
        "riza": None,
    }


@pytest.mark.parametrize(
    ("e_posta", "sifre"),
    [("deniz.yilmaz@ogr.beykent.edu.tr", "yanlis"), ("olmayan@beykent.edu.tr", "korteks123")],
)
async def test_hatali_giris_ayni_mesaji_verir(
    istemci: AsyncClient, e_posta: str, sifre: str
) -> None:
    r = await istemci.post(f"{API}/auth/login", json={"e_posta": e_posta, "sifre": sifre})
    assert r.status_code == 401
    assert r.json() == {"detail": "E-posta veya şifre hatalı."}


async def test_pasif_hesap_giremez(istemci: AsyncClient, oturum: AsyncSession) -> None:
    (await _kullanici(oturum, "ogrenci")).aktif_mi = False
    await oturum.flush()
    r = await istemci.post(
        f"{API}/auth/login",
        json={"e_posta": seed.DEMO_HESAPLARI["ogrenci"][0], "sifre": "korteks123"},
    )
    assert r.status_code == 401


async def test_eksik_alan_metin_hata_doner(istemci: AsyncClient) -> None:
    r = await istemci.post(f"{API}/auth/login", json={"e_posta": "a@b.c"})
    assert r.status_code == 422
    assert r.json() == {"detail": "Gönderilen bilgiler geçersiz (sifre)."}


async def test_cok_fazla_hatali_deneme_engellenir(istemci: AsyncClient) -> None:
    e_posta = seed.DEMO_HESAPLARI["ogrenci"][0]
    for _ in range(5):
        r = await istemci.post(f"{API}/auth/login", json={"e_posta": e_posta, "sifre": "yanlis"})
        assert r.status_code == 401
    # Doğru şifre de pencere dolana kadar reddedilir
    r = await istemci.post(f"{API}/auth/login", json={"e_posta": e_posta, "sifre": "korteks123"})
    assert r.status_code == 429
    # Başka hesap etkilenmez
    await giris_yap(istemci, "yonetici")


async def test_basarili_giris_sayaci_sifirlar(istemci: AsyncClient) -> None:
    e_posta = seed.DEMO_HESAPLARI["ogrenci"][0]
    for _ in range(4):
        await istemci.post(f"{API}/auth/login", json={"e_posta": e_posta, "sifre": "yanlis"})
    await giris_yap(istemci)
    for _ in range(4):
        r = await istemci.post(f"{API}/auth/login", json={"e_posta": e_posta, "sifre": "yanlis"})
        assert r.status_code == 401


# ---------- Oturum ----------


async def test_me(istemci: AsyncClient) -> None:
    r = await istemci.get(f"{API}/auth/me", headers=await giris_yap(istemci, "yonetici"))
    assert r.status_code == 200
    assert r.json()["rol"] == "yonetici" and r.json()["ogrenci_no"] is None


@pytest.mark.parametrize(
    "baslik",
    [{}, {"Authorization": "Bearer bozuk"}, {"Authorization": "Basic eDp5"}],
)
async def test_belirtecsiz_veya_bozuk_istek_401(
    istemci: AsyncClient, baslik: dict[str, str]
) -> None:
    r = await istemci.get(f"{API}/auth/me", headers=baslik)
    assert r.status_code == 401
    assert r.json() == {"detail": "Oturum süresi doldu, tekrar giriş yap."}


async def test_suresi_dolmus_belirtec_401(istemci: AsyncClient, oturum: AsyncSession) -> None:
    k = await _kullanici(oturum, "ogrenci")
    token, _ = belirtec_olustur(k.id, k.rol, simdi=datetime.now(UTC) - timedelta(hours=9))
    r = await istemci.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401


async def test_silinen_veya_pasif_kullanicinin_belirteci_gecmez(
    istemci: AsyncClient, oturum: AsyncSession
) -> None:
    baslik = await giris_yap(istemci)
    (await _kullanici(oturum, "ogrenci")).aktif_mi = False
    await oturum.flush()
    assert (await istemci.get(f"{API}/auth/me", headers=baslik)).status_code == 401


async def test_cikis_belirteci_iptal_eder(istemci: AsyncClient) -> None:
    baslik = await giris_yap(istemci)
    diger = await giris_yap(istemci)  # aynı kullanıcının başka oturumu
    assert (await istemci.post(f"{API}/auth/logout", headers=baslik)).status_code == 204
    assert (await istemci.get(f"{API}/auth/me", headers=baslik)).status_code == 401
    assert (await istemci.get(f"{API}/auth/me", headers=diger)).status_code == 200


async def test_belirtecsiz_cikis_204(istemci: AsyncClient) -> None:
    assert (await istemci.post(f"{API}/auth/logout")).status_code == 204


# ---------- KVKK ----------


async def test_riza_kaydedilir_ve_gecmis_korunur(
    istemci: AsyncClient, oturum: AsyncSession
) -> None:
    baslik = await giris_yap(istemci)
    r = await istemci.put(
        f"{API}/auth/riza",
        headers=baslik,
        json={"metin_surumu": KVKK, "sohbet_degerlendirme": True},
    )
    assert r.status_code == 200
    assert r.json()["riza"]["metin_surumu"] == KVKK
    assert r.json()["riza"]["sohbet_degerlendirme"] is True

    # İzni geri al: yeni satır, güncel olan döner
    r = await istemci.put(
        f"{API}/auth/riza",
        headers=baslik,
        json={"metin_surumu": KVKK, "sohbet_degerlendirme": False},
    )
    assert r.json()["riza"]["sohbet_degerlendirme"] is False
    me = await istemci.get(f"{API}/auth/me", headers=baslik)
    assert me.json()["riza"]["sohbet_degerlendirme"] is False

    k = await _kullanici(oturum, "ogrenci")
    assert await oturum.scalar(sa.select(sa.func.count()).where(Riza.kullanici_id == k.id)) == 2


async def test_bilinmeyen_metin_surumu_reddedilir(istemci: AsyncClient) -> None:
    r = await istemci.put(
        f"{API}/auth/riza",
        headers=await giris_yap(istemci),
        json={"metin_surumu": "taslak-2020-01", "sohbet_degerlendirme": True},
    )
    assert r.status_code == 422
    assert "sürümü geçerli değil" in r.json()["detail"]


async def test_riza_oturum_ister(istemci: AsyncClient) -> None:
    r = await istemci.put(
        f"{API}/auth/riza", json={"metin_surumu": KVKK, "sohbet_degerlendirme": True}
    )
    assert r.status_code == 401


# ---------- Rol bağımlılıkları ----------


async def test_rol_bagimliliklari(oturum: AsyncSession) -> None:
    ogr = await _kullanici(oturum, "ogrenci")
    yon = await _kullanici(oturum, "yonetici")
    assert await ogrenci(ogr) is ogr
    assert await yonetici(yon) is yon
    for fn, k in [(yonetici, ogr), (ogrenci, yon)]:
        with pytest.raises(HTTPException) as hata:
            await fn(k)
        assert hata.value.status_code == 403
    assert yon.rol == Rol.yonetici
