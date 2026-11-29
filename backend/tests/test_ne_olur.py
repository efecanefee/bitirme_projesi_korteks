"""'Ne olur?' aracı (varsayımsal puanlarla dönem sonu, tahmini harf, GNO) ve duyuru kategorisi."""

from datetime import UTC, datetime
from decimal import Decimal
from urllib.parse import quote

import pytest
import sqlalchemy as sa
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.models import Degerlendirme, Ders, Kullanici
from app.models.enums import DegerlendirmeTur
from app.schemas.araclar import NeOlurIstegi, SenaryoPuani
from app.services import araclar
from tests.conftest import entegrasyon, giris_yap
from tests.sozlesme import dogrula

API = "/api/v1"
AN = datetime(2026, 11, 25, 10, tzinfo=UTC)


def _ders(alt: float | None = None) -> Ders:
    return Ders(kod="MAT301", gecme_notu=60, final_alt_siniri=alt, kredi=3, akts=6)


def _n(i: int, tur: str, agirlik: float, puan: float | None) -> Degerlendirme:
    return Degerlendirme(
        id=i, tur=DegerlendirmeTur(tur), agirlik=agirlik, puan=puan, baslik=tur.capitalize()
    )


VIZE, FINAL = _n(1, "vize", 0.4, 48), _n(2, "final", 0.6, None)


def _hesap(istek: NeOlurIstegi, notlar: list[Degerlendirme] | None = None, alt: float | None = None,
           gecmis: list[tuple[str | None, int, int | None]] | None = None):  # type: ignore[no-untyped-def]  # fmt: skip
    return araclar.ne_olur_hesapla(
        _ders(alt), notlar if notlar is not None else [VIZE, FINAL], istek, gecmis or [], AN
    )


def _final(puan: float) -> NeOlurIstegi:
    return NeOlurIstegi(puanlar=[SenaryoPuani(degerlendirme_id=2, puan=puan)])


# ---------- Birim: hesap ----------


def test_final_senaryosu() -> None:
    s = _hesap(_final(70), gecmis=[("AA", 4, 6)])
    assert (s.durum, s.donem_sonu_notu, s.harf_notu, s.gecti) == ("hesaplandi", 61.2, "DD", True)
    assert s.formul == "48 × 0,40 + 70 × 0,60 = 61,20"
    assert (s.gno_simdi, s.gno_tahmini) == (4.0, 2.5)
    assert [a.deger for a in s.adimlar] == ["19,2", "42,0", "61,20", "60", "DD", "2,50"]
    assert "senaryo" in s.adimlar[1].etiket and "Tahmin" in s.uyari


@pytest.mark.parametrize(
    ("final", "harf", "gecti"),
    # dönem sonu = 19,2 + 0,6 · final
    [(100, "CB", True), (85, "CC", True), (77, "DC", True), (76, "DD", True), (68, "DD", True),
     (67.9, "FD", False), (51.4, "FD", False), (50, "FF", False), (0, "FF", False)],
)  # fmt: skip
def test_harf_esikleri_sinirda(final: float, harf: str, gecti: bool) -> None:
    s = _hesap(_final(final))
    assert (s.harf_notu, s.gecti) == (harf, gecti)


def test_esik_tam_degerde_ust_harf() -> None:
    # 48·0,4 + 85,5·0,6 = 70,5 → CC; 50·0,4 + 100·0,6 = 80,0 tam BB (kayan noktada 79,999… olmaz)
    assert _hesap(_final(85.5)).harf_notu == "CC"
    s = _hesap(_final(100), notlar=[_n(1, "vize", 0.4, 50), FINAL])
    assert (s.donem_sonu_notu, s.harf_notu) == (80.0, "BB")


def test_butunleme_finalin_yerine_gecer() -> None:
    s = _hesap(NeOlurIstegi(butunleme=80))
    assert (s.donem_sonu_notu, s.harf_notu) == (67.2, "DC")
    assert s.adimlar[1].etiket.startswith("Bütünleme katkısı")
    # Senaryoda finale puan verilmişse o kullanılır
    s = _hesap(NeOlurIstegi(puanlar=[SenaryoPuani(degerlendirme_id=2, puan=90)], butunleme=10))
    assert s.donem_sonu_notu == 73.2


def test_final_alt_siniri() -> None:
    s = _hesap(_final(40), notlar=[_n(1, "vize", 0.4, 100), FINAL], alt=50)
    assert s.donem_sonu_notu == 64.0  # ortalama geçer ama final alt sınırın altında
    assert (s.harf_notu, s.gecti) == ("FF", False)
    assert any("alt sınırı" in a.etiket for a in s.adimlar)
    assert s.adimlar[-1].etiket == "Tahmini GNO"  # geçmiş not yoksa


def test_eksik_puan() -> None:
    odev = _n(3, "odev", 0.1, None)
    s = _hesap(_final(70), notlar=[_n(1, "vize", 0.3, 48), odev, _n(2, "final", 0.6, None)])
    assert (s.durum, s.donem_sonu_notu, s.harf_notu, s.eksik) == ("eksik", None, None, ["Odev"])
    assert len(s.adimlar) == 2  # bilinen katkılar yine gösterilir


def test_gercek_puan_senaryoyla_degistirilebilir() -> None:
    s = _hesap(NeOlurIstegi(puanlar=[SenaryoPuani(degerlendirme_id=1, puan=80),
                                     SenaryoPuani(degerlendirme_id=2, puan=80)]))  # fmt: skip
    assert (s.donem_sonu_notu, s.harf_notu) == (80.0, "BB")


def test_derse_uymayan_istek() -> None:
    with pytest.raises(araclar.SenaryoHatasi, match="ait olmayan"):
        _hesap(NeOlurIstegi(puanlar=[SenaryoPuani(degerlendirme_id=99, puan=50)]))
    with pytest.raises(araclar.SenaryoHatasi, match="final olmadığı"):
        _hesap(NeOlurIstegi(butunleme=50), notlar=[VIZE])


def test_veri_yok() -> None:
    assert _hesap(NeOlurIstegi(), notlar=[]).durum == "veri_yok"


def test_harf_tablosu_ayari() -> None:
    varsayilan = Settings().harf_esikleri
    assert varsayilan["AA"] == 90 and varsayilan["FF"] == 0
    assert araclar.tahmini_harf(Decimal("89.99")) == "BA"
    for bozuk in (
        {**varsayilan, "BA": 95},  # azalan değil
        {k: v for k, v in varsayilan.items() if k != "DC"},  # eksik harf
        {**varsayilan, "FF": 10},
    ):
        with pytest.raises(ValidationError):
            Settings(harf_esikleri=bozuk)


# ---------- Uç nokta ----------


async def _degerlendirmeler(istemci: AsyncClient, b: dict[str, str], kod: str) -> dict[str, int]:
    r = await istemci.get(f"{API}/dersler/{quote(kod)}", headers=b)
    return {d["baslik"]: d["id"] for d in r.json()["degerlendirmeler"]}


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_uc_nokta_mat301(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    ids = await _degerlendirmeler(istemci, b, "MAT301")
    r = await istemci.post(
        f"{API}/araclar/ne-olur/MAT301", headers=b,
        json={"puanlar": [{"degerlendirme_id": ids["Final sınavı"], "puan": 70}]},
    )  # fmt: skip
    assert r.status_code == 200
    dogrula("/araclar/ne-olur/{kod}", "post", 200, r.json())
    s = r.json()
    assert (s["donem_sonu_notu"], s["harf_notu"], s["gecti"]) == (61.2, "DD", True)
    # GNO: 4 dönemin kesinleşmiş notları (3,18) + MAT301 DD (6 AKTS)
    assert (s["gno_simdi"], s["gno_tahmini"]) == (3.18, 3.08)


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_uc_nokta_eksik_ve_hatalar(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    ids = await _degerlendirmeler(istemci, b, "BİL303")
    yol = f"{API}/araclar/ne-olur/{quote('BİL303')}"
    s = (await istemci.post(yol, headers=b, json={"butunleme": 70})).json()
    assert (s["durum"], s["eksik"]) == ("eksik", ["ER diyagramı ödevi"])
    # Başka dersin değerlendirmesi, aralık dışı puan, olmayan ders
    mat = await _degerlendirmeler(istemci, b, "MAT301")
    yabanci = {"puanlar": [{"degerlendirme_id": mat["Ara sınav"], "puan": 50}]}
    r = await istemci.post(yol, headers=b, json=yabanci)
    assert r.status_code == 422 and "ait olmayan" in r.json()["detail"]
    aralik_disi = {"puanlar": [{"degerlendirme_id": ids["Ara sınav"], "puan": 101}]}
    r = await istemci.post(yol, headers=b, json=aralik_disi)
    assert r.status_code == 422
    r = await istemci.post(f"{API}/araclar/ne-olur/XYZ999", headers=b, json={})
    assert r.status_code == 404


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_uc_nokta_yalnizca_kendi_dersi(istemci: AsyncClient) -> None:
    # Ece BİL303 alıyor ama MAT301 almıyor
    r = await istemci.post(
        f"{API}/araclar/ne-olur/MAT301", headers=await giris_yap(istemci, "ogrenci2"), json={}
    )
    assert r.status_code == 404
    y = await giris_yap(istemci, "yonetici")
    assert (
        await istemci.post(f"{API}/araclar/ne-olur/MAT301", headers=y, json={})
    ).status_code == 403
    assert (await istemci.post(f"{API}/araclar/ne-olur/MAT301", json={})).status_code == 401


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_asistan_turle_cagirir(oturum: AsyncSession) -> None:
    deniz = await oturum.scalar(sa.select(Kullanici.id).where(Kullanici.ogrenci_no == "2303022001"))
    assert deniz is not None
    s = await araclar.ne_olur_turle(oturum, deniz, "MAT301", {DegerlendirmeTur.final: 70})
    assert s is not None and (s.harf_notu, s.gno_tahmini) == ("DD", 3.08)
    with pytest.raises(araclar.SenaryoHatasi, match="ödev yok|odev yok"):
        await araclar.ne_olur_turle(oturum, deniz, "MAT301", {DegerlendirmeTur.odev: 70})
    with pytest.raises(araclar.SenaryoHatasi, match="2 tane"):
        await araclar.ne_olur_turle(oturum, deniz, "BİL303", {DegerlendirmeTur.odev: 70})
    assert await araclar.ne_olur_turle(oturum, deniz, "XYZ999", {}) is None


# ---------- Duyuru kategorisi ----------


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_duyuru_kategorisi(istemci: AsyncClient) -> None:
    r = await istemci.get(f"{API}/duyurular", headers=await giris_yap(istemci))
    dogrula("/duyurular", "get", 200, r.json())
    kategori = {d["baslik"]: d["kategori"] for d in r.json()}
    assert kategori["Bahar dönemi ders kaydı takvimi"] == "akademik"
    assert kategori["Mazeret sınavı başvuruları başladı"] == "sinav"
    assert kategori["BİL301 sınav salonu değişti"] == "sinav"
    assert kategori["MAT301 problem seti 3 yayımlandı"] == "ders"
    assert kategori["Kütüphane sınav dönemi çalışma saatleri"] == "genel"
