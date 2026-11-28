"""FG-09 araçları. Birim vakaları istemcideki başvuru testleriyle birebir aynı
(frontend/src/mocks/tools.test.ts); üstüne kayan nokta ve uç durumlar."""

from datetime import UTC, datetime, timedelta
from urllib.parse import quote

import pytest
import sqlalchemy as sa
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Degerlendirme, Ders, DersKaydi, Devamsizlik, Kullanici
from app.models.enums import DegerlendirmeTur, DevamDurum, KaynakSistem
from app.services import araclar
from tests.conftest import entegrasyon, giris_yap
from tests.sozlesme import dogrula

AN = datetime(2026, 11, 25, 10, tzinfo=UTC)


def _ders(gecme: float = 60, alt: float | None = None) -> Ders:
    return Ders(kod="MAT301", gecme_notu=gecme, final_alt_siniri=alt)


def _n(tur: str, agirlik: float, puan: float | None, baslik: str | None = None) -> Degerlendirme:
    return Degerlendirme(
        tur=DegerlendirmeTur(tur), agirlik=agirlik, puan=puan, baslik=baslik or tur
    )


def _hesap(notlar: list[Degerlendirme], **ders: float | None):  # type: ignore[no-untyped-def]
    return araclar.final_gerekli_hesapla(_ders(**ders), notlar, AN)  # type: ignore[arg-type]


# ---------- final_gerekli_puan: başvuru vakaları ----------


def test_rapordaki_ornek() -> None:
    s = _hesap([_n("vize", 0.4, 48, "Ara sınav"), _n("final", 0.6, None)])
    assert s.durum == "hesaplandi" and s.gerekli == 68
    assert s.formul == "(60 − 48 × 0,40) ÷ 0,60 = 68"
    assert [(a.etiket, a.deger) for a in s.adimlar] == [
        ("Ara sınav katkısı (48 × 0,40)", "19,2"),
        ("Geçme notu", "60"),
        ("Gereken final katkısı", "40,8"),
        ("Gereken final notu (40,8 ÷ 0,60)", "68"),
    ]
    assert s.kaynak_sistem == KaynakSistem.OBS and s.son_senkron == AN


def test_odev_gibi_ek_degerlendirmeler() -> None:
    # 72·0,3 + 85·0,2 = 38,6 → (60 − 38,6) / 0,5 = 42,8 → 43
    s = _hesap([_n("vize", 0.3, 72), _n("odev", 0.2, 85), _n("final", 0.5, None)])
    assert s.gerekli == 43


def test_girilmemis_notlar_yok_sayilir() -> None:
    # 19,2 + 8,2 = 27,4 → 65,2 → 66
    s = _hesap(
        [_n("vize", 0.3, 64), _n("odev", 0.1, 82), _n("odev", 0.1, None), _n("final", 0.5, None)]
    )
    assert s.gerekli == 66


def test_ulasilamaz() -> None:
    s = _hesap([_n("vize", 0.7, 5), _n("final", 0.3, None)])
    assert s.durum == "ulasilamaz" and s.gerekli is None
    assert s.formul.endswith("= 189")  # adımlar yine gösterilir


def test_final_alt_siniri() -> None:
    s = _hesap([_n("vize", 0.4, 100), _n("final", 0.6, None)], alt=50)
    assert s.gerekli == 50
    assert s.adimlar[-1].etiket == "Yönetmelik final alt sınırı" and s.adimlar[-1].deger == "50"


@pytest.mark.parametrize(
    "notlar",
    [
        [_n("vize", 0.4, None), _n("final", 0.6, None)],  # final öncesi not yok
        [_n("vize", 0.4, 70)],  # final değerlendirmesi tanımsız
        [_n("final", 1.0, None)],  # yalnızca final
    ],
)
def test_veri_yok(notlar: list[Degerlendirme]) -> None:
    s = _hesap(notlar)
    assert s.durum == "veri_yok" and s.gerekli is None and s.adimlar == [] and s.formul == ""


# ---------- final_gerekli_puan: başvuru uygulamasından farklar ----------


def test_kayan_nokta_tavani_yukari_kaydirmaz() -> None:
    # (60 − 60·0,3) / 0,7 tam 60'tır; kayan noktada 60,00000000000001 → tavan 61 olurdu
    s = _hesap([_n("vize", 0.3, 60), _n("final", 0.7, None)])
    assert s.gerekli == 60


def test_zaten_gecti() -> None:
    s = _hesap([_n("vize", 0.5, 100), _n("odev", 0.2, 100), _n("final", 0.3, None)])
    assert s.durum == "zaten_gecti" and s.gerekli == 0


def test_tam_100_ulasilabilir() -> None:
    s = _hesap([_n("vize", 0.5, 20), _n("final", 0.5, None)])  # (60 − 10) / 0,5 = 100
    assert s.durum == "hesaplandi" and s.gerekli == 100


def test_kesirli_puan_turkce_yazilir() -> None:
    s = _hesap([_n("vize", 0.4, 64.5, "Ara sınav"), _n("final", 0.6, None)])
    assert s.adimlar[0].etiket == "Ara sınav katkısı (64,5 × 0,40)"
    assert s.formul == "(60 − 64,5 × 0,40) ÷ 0,60 = 57"  # 34,2 / 0,6 = 57


# ---------- Uç nokta ve diğer araçlar (gerçek DB) ----------

API = "/api/v1"


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_uc_nokta_sozlesme_ve_deger(istemci: AsyncClient) -> None:
    r = await istemci.get(
        f"{API}/araclar/final-gerekli-puan/MAT301", headers=await giris_yap(istemci)
    )
    assert r.status_code == 200
    dogrula("/araclar/final-gerekli-puan/{kod}", "get", 200, r.json())
    assert r.json()["gerekli"] == 68
    assert r.json()["formul"] == "(60 − 48 × 0,40) ÷ 0,60 = 68"


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_uc_nokta_yalitim_ve_rol(istemci: AsyncClient) -> None:
    ece = await giris_yap(istemci, "ogrenci2")
    # Ece'nin kendi notu: 91 × 0,3 = 27,3 → (60 − 27,3) / 0,5 = 65,4 → 66
    r = await istemci.get(f"{API}/araclar/final-gerekli-puan/{quote('BİL303')}", headers=ece)
    assert r.json()["gerekli"] == 66
    # Kayıtlı olmadığı ders: Deniz'in verisi sızmaz
    r = await istemci.get(f"{API}/araclar/final-gerekli-puan/MAT301", headers=ece)
    assert r.status_code == 404 and r.json() == {"detail": "Ders bulunamadı."}
    r = await istemci.get(
        f"{API}/araclar/final-gerekli-puan/MAT301", headers=await giris_yap(istemci, "yonetici")
    )
    assert r.status_code == 403
    assert (await istemci.get(f"{API}/araclar/final-gerekli-puan/MAT301")).status_code == 401


async def _deniz(oturum: AsyncSession) -> Kullanici:
    k = await oturum.scalar(sa.select(Kullanici).where(Kullanici.ogrenci_no == "2303022001"))
    assert k is not None
    return k


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_kalan_devamsizlik(oturum: AsyncSession) -> None:
    deniz_id = (await _deniz(oturum)).id
    tumu = {x.ders_kodu: x for x in await araclar.kalan_devamsizlik(oturum, deniz_id)}
    assert {k: (v.kullanilan, v.kalan, v.durum) for k, v in tumu.items()} == {
        "BİL301": (1, 3, "guvenli"),
        "BİL303": (2, 2, "guvenli"),
        "BİL305": (0, 4, "guvenli"),
        "BİL307": (1, 3, "guvenli"),
        "MAT301": (3, 1, "son_hak"),
    }
    # Bir devamsızlık daha: hak doldu. İzinli devamsızlık hakkı yemez.
    kayit = await oturum.scalar(
        sa.select(DersKaydi)
        .join(Ders)
        .where(DersKaydi.ogrenci_id == deniz_id, Ders.kod == "MAT301")
    )
    assert kayit is not None
    for hafta, durum in [(9, DevamDurum.izinli), (10, DevamDurum.katilmadi)]:
        oturum.add(
            Devamsizlik(
                ders_kaydi_id=kayit.id,
                hafta=hafta,
                tarih=AN.date(),
                durum=durum,
                kaynak_sistem=KaynakSistem.OBS,
                dis_kimlik=f"test:{hafta}",
            )  # fmt: skip
        )
    await oturum.flush()
    oturum.expire_all()
    [mat] = await araclar.kalan_devamsizlik(oturum, deniz_id, "MAT301")
    assert (mat.kullanilan, mat.kalan, mat.durum) == (4, 0, "doldu")


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_yaklasan_etkinlikler(oturum: AsyncSession) -> None:
    deniz = await _deniz(oturum)
    simdi = datetime.now(UTC)
    liste = await araclar.yaklasan_etkinlikler(oturum, deniz.id, simdi)
    # Demo: 1, 3, 5 ve 6 gün sonra; 10 ve 20 gün sonrakiler pencere dışında
    assert [e.ders_kodu for e in liste] == ["BİL301", "BİL303", "MAT301", "BİL307"]
    assert all(e.tur in {"sinav", "odev"} for e in liste)
    assert all(simdi < e.tarih <= simdi + timedelta(days=7) for e in liste)
