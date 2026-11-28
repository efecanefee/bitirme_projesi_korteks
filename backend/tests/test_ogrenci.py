from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import quote

import pytest
import sqlalchemy as sa
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import Ders, DersKaydi, Kullanici, SenkronLog
from app.models.enums import DersKaydiDurum, KaynakSistem, SenkronDurum
from app.services import akademik
from app.services import ogrenci as servis
from tests.conftest import entegrasyon, giris_yap
from tests.sozlesme import dogrula

pytestmark = [entegrasyon, pytest.mark.usefixtures("demo")]

API = "/api/v1"


def _aralik(gun: int = 60) -> dict[str, str]:
    simdi = datetime.now(UTC)
    return {
        "baslangic": (simdi - timedelta(days=gun)).isoformat(),
        "bitis": (simdi + timedelta(days=gun)).isoformat(),
    }


async def _get(istemci: AsyncClient, yol: str, baslik: dict[str, str], **params: Any) -> Any:
    r = await istemci.get(f"{API}{yol}", headers=baslik, params=params or None)
    assert r.status_code == 200, r.text
    return r.json()


# ---------- Sözleşme (docs/openapi.yaml) ----------


async def test_tum_ogrenci_yanitlari_sozlesmeye_uyar(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    dogrula("/panel", "get", 200, await _get(istemci, "/panel", b))
    dogrula("/senkron/ozet", "get", 200, await _get(istemci, "/senkron/ozet", b))
    dogrula("/dersler", "get", 200, await _get(istemci, "/dersler", b))
    dogrula("/dersler/{kod}", "get", 200, await _get(istemci, f"/dersler/{quote('BİL303')}", b))
    dogrula("/notlar", "get", 200, await _get(istemci, "/notlar", b))
    dogrula("/devam", "get", 200, await _get(istemci, "/devam", b))
    dogrula("/etkinlikler", "get", 200, await _get(istemci, "/etkinlikler", b, **_aralik()))
    dogrula("/duyurular", "get", 200, await _get(istemci, "/duyurular", b))
    dogrula("/auth/me", "get", 200, await _get(istemci, "/auth/me", b))


async def test_sozlesme_dogrulayicisi_sapmayi_yakalar() -> None:
    with pytest.raises(AssertionError, match="fazla_alan"):
        dogrula("/senkron/ozet", "get", 200, [
            {"kaynak_sistem": "OBS", "son_basarili": None, "durum": "basarili", "fazla_alan": 1}
        ])  # fmt: skip
    with pytest.raises(AssertionError, match="durum"):
        dogrula("/senkron/ozet", "get", 200, [{"kaynak_sistem": "OBS", "son_basarili": None}])


# ---------- Panel ----------


async def test_panel_degerleri(istemci: AsyncClient) -> None:
    p = await _get(istemci, "/panel", await giris_yap(istemci))
    # Devam: en çok kullanılan hak başta (MAT301: 3/4)
    assert [(d["ders_kodu"], d["kullanilan"]) for d in p["devam"]][:2] == [
        ("MAT301", 3),
        ("BİL303", 2),
    ]
    assert p["notlar"]["genel_ortalama"] == 3.18  # AKTS ağırlıklı, 4 geçmiş dönem
    assert p["notlar"]["donem"] == "2026–2027 Güz"
    assert len(p["notlar"]["son_notlar"]) == 2
    assert p["akademik_donem"] == {"ad": "Güz dönemi", "hafta": 9, "aciklama": "ara sınav haftası"}
    # Yaklaşan: yalnızca gelecekteki sınav/ödev, tarihe göre, en fazla 4
    assert len(p["yaklasan"]) == 4
    assert all(e["tur"] in {"sinav", "odev"} for e in p["yaklasan"])
    assert [e["tarih"] for e in p["yaklasan"]] == sorted(e["tarih"] for e in p["yaklasan"])
    assert p["okunmamis_duyuru"] == 4 and len(p["duyurular"]) == 3


async def test_bugunku_dersler_saate_gore(oturum: AsyncSession) -> None:
    deniz = await oturum.scalar(sa.select(Kullanici).where(Kullanici.ogrenci_no == "2303022001"))
    assert deniz is not None
    # Bu haftanın çarşambası, 08:00 İstanbul (05:00 UTC)
    bugun = akademik.bugun()
    carsamba = bugun + timedelta(days=3 - bugun.isoweekday())
    an = datetime(carsamba.year, carsamba.month, carsamba.day, 5, tzinfo=UTC)
    p = await servis.panel(oturum, deniz.id, simdi=an)
    assert [(d.ders_kodu, d.baslangic) for d in p.bugunku_dersler] == [
        ("BİL303", "09:00"),
        ("BİL305", "11:00"),
        ("BİL307", "14:00"),
    ]


# ---------- Dersler, notlar, devam ----------


async def test_dersler_yalnizca_aktif_donem(istemci: AsyncClient) -> None:
    dersler = await _get(istemci, "/dersler", await giris_yap(istemci))
    assert [d["ders"]["kod"] for d in dersler] == ["BİL301", "BİL303", "BİL305", "BİL307", "MAT301"]
    bil307 = next(d for d in dersler if d["ders"]["kod"] == "BİL307")
    assert [(o["gun"], o["baslangic"]) for o in bil307["program"]] == [(3, "14:00"), (4, "09:00")]


async def test_ders_detayi(istemci: AsyncClient) -> None:
    d = await _get(istemci, f"/dersler/{quote('MAT301')}", await giris_yap(istemci))
    assert d["kayit"]["ders"]["kod"] == "MAT301"
    assert d["toplam_hafta"] == 14 and len(d["devam"]) == 8
    assert d["devam_ozeti"]["kullanilan"] == 3
    assert {e["kaynak_sistem"] for e in d["pusula_etkinlikleri"]} == {"PUSULA"}
    assert [x["ders_kodu"] for x in d["duyurular"]] == ["MAT301"]
    assert d["gecme_kosulu"] == {
        "aciklama": "Dönem sonu notu en az 60",
        "kaynak": "Yönetmelik, Madde 22",
    }


async def test_olmayan_veya_gecmis_donem_dersi_404(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    for kod in ["YOK101", "BİL101"]:  # BİL101: geçmiş dönem
        r = await istemci.get(f"{API}/dersler/{quote(kod)}", headers=b)
        assert r.status_code == 404
        assert r.json() == {"detail": f"{kod} kodlu ders kayıtlı derslerin arasında yok."}


async def test_notlar_ve_devam(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    notlar = await _get(istemci, "/notlar", b)
    assert len(notlar) == 14
    assert {n["kaynak_sistem"] for n in notlar} == {"OBS"}
    devam = await _get(istemci, "/devam", b)
    assert sum(d["kullanilan"] for d in devam) == 7


# ---------- Etkinlikler ----------


async def test_etkinlik_filtreleri(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    tumu = await _get(istemci, "/etkinlikler", b, **_aralik())
    assert len(tumu) == 13
    sinavlar = await _get(istemci, "/etkinlikler", b, tur="sinav", **_aralik())
    assert len(sinavlar) == 4 and {e["kaynak_sistem"] for e in sinavlar} == {"PSG"}
    # Sınırlar dahil
    ilk = tumu[0]["tarih"]
    tek = await _get(istemci, "/etkinlikler", b, baslangic=ilk, bitis=ilk)
    assert [e["tarih"] for e in tek] == [ilk]


@pytest.mark.parametrize(
    ("params", "mesaj"),
    [
        ({"baslangic": "2026-12-01T00:00:00Z", "bitis": "2026-11-01T00:00:00Z"}, "önce olamaz"),
        ({"baslangic": "2026-11-01T00:00:00", "bitis": "2026-12-01T00:00:00"}, "saat dilimiyle"),
        ({"baslangic": "2025-01-01T00:00:00Z", "bitis": "2027-01-01T00:00:00Z"}, "400 gün"),
        ({"baslangic": "2026-11-01T00:00:00Z"}, "geçersiz (bitis)"),
        (
            {"baslangic": "2026-11-01T00:00:00Z", "bitis": "2026-12-01T00:00:00Z", "tur": "x"},
            "(tur)",
        ),
    ],
)
async def test_etkinlik_parametre_dogrulama(
    istemci: AsyncClient, params: dict[str, str], mesaj: str
) -> None:
    r = await istemci.get(f"{API}/etkinlikler", headers=await giris_yap(istemci), params=params)
    assert r.status_code == 422
    assert mesaj in r.json()["detail"]


# ---------- Duyurular ----------


async def test_okundu_isaretleme(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci)
    duyurular = await _get(istemci, "/duyurular", b)
    assert [d["tarih"] for d in duyurular] == sorted((d["tarih"] for d in duyurular), reverse=True)
    hedef = next(d for d in duyurular if not d["okundu"])
    for _ in range(2):  # tekrar işaretlemek de 204
        r = await istemci.post(f"{API}/duyurular/{hedef['id']}/okundu", headers=b)
        assert r.status_code == 204
    sonra = await _get(istemci, "/duyurular", b)
    assert next(d for d in sonra if d["id"] == hedef["id"])["okundu"] is True
    assert (await _get(istemci, "/panel", b))["okunmamis_duyuru"] == 3


async def test_olmayan_duyuru_404(istemci: AsyncClient) -> None:
    r = await istemci.post(f"{API}/duyurular/999999/okundu", headers=await giris_yap(istemci))
    assert r.status_code == 404


# ---------- Veri yalıtımı (FG-10) ----------


async def test_ogrenci_baskasinin_verisini_goremez(istemci: AsyncClient) -> None:
    ece = await giris_yap(istemci, "ogrenci2")
    dersler = await _get(istemci, "/dersler", ece)
    assert [d["ders"]["kod"] for d in dersler] == ["BİL303"]
    notlar = await _get(istemci, "/notlar", ece)
    assert [n["puan"] for n in notlar] == [91, None]  # Deniz'in 64'ü değil

    r = await istemci.get(f"{API}/dersler/{quote('BİL301')}", headers=ece)
    assert r.status_code == 404

    etkinlikler = await _get(istemci, "/etkinlikler", ece, **_aralik())
    assert {e["ders_kodu"] for e in etkinlikler} == {"BİL303"}

    duyurular = await _get(istemci, "/duyurular", ece)
    assert {d["ders_kodu"] for d in duyurular} == {None}  # BİL301/MAT301 duyuruları görünmez
    deniz_duyurusu = next(
        d
        for d in await _get(istemci, "/duyurular", await giris_yap(istemci))
        if d["ders_kodu"] == "BİL301"
    )
    r = await istemci.post(f"{API}/duyurular/{deniz_duyurusu['id']}/okundu", headers=ece)
    assert r.status_code == 404

    p = await _get(istemci, "/panel", ece)
    assert {d["ders_kodu"] for d in p["devam"]} == {"BİL303"}
    assert p["notlar"]["genel_ortalama"] is None  # geçmiş dönemi yok


async def test_okundu_bilgisi_ogrenciye_ozel(istemci: AsyncClient) -> None:
    deniz, ece = await giris_yap(istemci), await giris_yap(istemci, "ogrenci2")
    genel = next(d for d in await _get(istemci, "/duyurular", ece) if not d["okundu"])
    await istemci.post(f"{API}/duyurular/{genel['id']}/okundu", headers=ece)
    deniz_gorunumu = next(
        d for d in await _get(istemci, "/duyurular", deniz) if d["id"] == genel["id"]
    )
    assert deniz_gorunumu["okundu"] is False


@pytest.mark.parametrize("yol", ["/panel", "/dersler", "/dersler/MAT301", "/notlar", "/devam"])
async def test_yonetici_ogrenci_verisine_erisemez(istemci: AsyncClient, yol: str) -> None:
    r = await istemci.get(f"{API}{yol}", headers=await giris_yap(istemci, "yonetici"))
    assert r.status_code == 403


async def test_yonetici_genel_duyurulari_ve_senkronu_gorur(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci, "yonetici")
    assert {d["ders_kodu"] for d in await _get(istemci, "/duyurular", b)} == {None}
    assert len(await _get(istemci, "/senkron/ozet", b)) == 3


@pytest.mark.parametrize(
    "yol", ["/panel", "/dersler", "/notlar", "/devam", "/duyurular", "/senkron/ozet"]
)
async def test_oturumsuz_401(istemci: AsyncClient, yol: str) -> None:
    assert (await istemci.get(f"{API}{yol}")).status_code == 401


# ---------- Senkron özeti (FOG-09) ----------


async def test_hatali_senkron_son_basarili_veriyi_korur(
    istemci: AsyncClient, oturum: AsyncSession
) -> None:
    b = await giris_yap(istemci)
    once = {s["kaynak_sistem"]: s for s in await _get(istemci, "/senkron/ozet", b)}
    oturum.add(
        SenkronLog(
            kaynak_sistem=KaynakSistem.OBS,
            baslangic=datetime.now(UTC),
            bitis=datetime.now(UTC),
            durum=SenkronDurum.hatali,
            hata="Zaman aşımı",
        )  # fmt: skip
    )
    await oturum.flush()
    sonra = {s["kaynak_sistem"]: s for s in await _get(istemci, "/senkron/ozet", b)}
    assert sonra["OBS"]["durum"] == "hatali"
    assert sonra["OBS"]["son_basarili"] == once["OBS"]["son_basarili"]
    assert sonra["PSG"] == once["PSG"]


# ---------- GNO ----------


async def test_gno_agirligi_ve_tanimsiz_not(
    oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    deniz = await oturum.scalar(sa.select(Kullanici).where(Kullanici.ogrenci_no == "2303022001"))
    assert deniz is not None
    assert await akademik.genel_ortalama(oturum, deniz.id) == 3.18
    monkeypatch.setattr(get_settings(), "gno_agirligi", "kredi")
    assert await akademik.genel_ortalama(oturum, deniz.id) == 3.2
    # Muaf (MU) gibi katsayısı olmayan notlar hesaba girmez
    d = Ders(
        kod="SEÇ999", ad="Muaf ders", kredi=10, akts=10, donem="2025–2026 Bahar",
        ogretim_elemani="-", devam_siniri=4, gecme_notu=60,
        kaynak_sistem=KaynakSistem.OBS, dis_kimlik="ders:muaf",
    )  # fmt: skip
    oturum.add(
        DersKaydi(
            ders=d,
            ogrenci_id=deniz.id,
            durum=DersKaydiDurum.gecti,
            harf_notu="MU",
            kaynak_sistem=KaynakSistem.OBS,
            dis_kimlik="kayit:muaf",
        )  # fmt: skip
    )
    await oturum.flush()
    assert await akademik.genel_ortalama(oturum, deniz.id) == 3.2
