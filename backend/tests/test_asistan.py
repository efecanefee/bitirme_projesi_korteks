"""Asistan uç noktaları ve altyapısı (FG-07..12, FOG-07). Gerçek DB; geri alınan işlemde."""

import asyncio
from typing import Any

import pytest
import sqlalchemy as sa
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.asistan import fabrika
from app.asistan.arayuz import AsistanBaglami, YanitTaslagi
from app.config import get_settings
from app.denetim import denetle
from app.models import CevaplanamayanSoru, IstemKaydi, SohbetMesaji
from app.models.enums import Niyet
from tests.conftest import entegrasyon, giris_yap
from tests.sozlesme import dogrula

pytestmark = [entegrasyon, pytest.mark.usefixtures("demo")]

API = "/api/v1"
KVKK = "taslak-2026-11"


async def _hazir(istemci: AsyncClient, hesap: str = "ogrenci", izin: bool = True) -> dict[str, str]:
    b = await giris_yap(istemci, hesap)
    r = await istemci.put(
        f"{API}/auth/riza", headers=b, json={"metin_surumu": KVKK, "sohbet_degerlendirme": izin}
    )
    assert r.status_code == 200
    return b


async def _sor(istemci: AsyncClient, b: dict[str, str], soru: str, **ek: Any) -> Any:
    return await istemci.post(f"{API}/asistan/mesajlar", headers=b, json={"soru": soru, **ek})


@pytest.fixture
def asistan_tak(monkeypatch: pytest.MonkeyPatch):  # type: ignore[no-untyped-def]
    def tak(sinif: str) -> None:
        monkeypatch.setattr(get_settings(), "asistan", f"tests.test_asistan:{sinif}")
        fabrika.asistan_al.cache_clear()

    yield tak
    fabrika.asistan_al.cache_clear()


# ---------- Yer tutucu asistanın yanıtları ----------


async def test_final_sorusu_arac_ile(istemci: AsyncClient) -> None:
    b = await _hazir(istemci)
    r = await _sor(istemci, b, "Finalden kaç almam gerekiyor?", ders_kodu="MAT301")
    assert r.status_code == 200, r.text
    dogrula("/asistan/mesajlar", "post", 200, r.json())
    m = r.json()
    assert m["niyet"] == "kisisel" and "finalden en az 68" in m["cevap"]
    assert {k["tip"] for k in m["kaynaklar"]} == {"kisisel_veri", "arac"}
    assert next(k for k in m["kaynaklar"] if k["tip"] == "arac")["formul"].endswith("= 68")


async def test_belge_sorusu_kaynakli(istemci: AsyncClient) -> None:
    m = (await _sor(istemci, await _hazir(istemci), "Mazeret sınavına kimler girebilir?")).json()
    assert m["niyet"] == "belge"
    belge = m["kaynaklar"][0]
    assert belge["tip"] == "belge" and belge["madde"] == "Madde 24"
    assert "Sağlık raporu" in m["cevap"]


async def test_karma_soru(istemci: AsyncClient) -> None:
    m = (
        await _sor(
            istemci,
            await _hazir(istemci),
            "Final sınavına girme koşulu nedir, devam hakkım kaç?",
        )
    ).json()
    assert m["niyet"] == "karma"
    assert {k["tip"] for k in m["kaynaklar"]} >= {"kisisel_veri", "belge"}
    assert any(k.get("madde") == "Madde 18" for k in m["kaynaklar"])


async def test_bulunamadi_kaydedilir_ve_tekrar_sayilir(
    istemci: AsyncClient, oturum: AsyncSession
) -> None:
    b = await _hazir(istemci)
    for _ in range(2):
        m = (await _sor(istemci, b, "Yemekhanede bugün ne var?")).json()
        assert m["niyet"] == "bulunamadi" and m["kaynaklar"] == []
        assert m["onerilen_birim"] and "Öğrenci İşleri" in m["onerilen_birim"]
    c = await oturum.scalar(
        sa.select(CevaplanamayanSoru).where(
            CevaplanamayanSoru.normal_soru == "yemekhanede bugün ne var"
        )
    )
    assert c is not None and c.tekrar == 2 and c.cozuldu is False


async def test_cozulmus_soru_tekrar_gelince_yeniden_acilir(
    istemci: AsyncClient, oturum: AsyncSession
) -> None:
    b = await _hazir(istemci)
    await _sor(istemci, b, "Kütüphane kartı nasıl alınır?")
    secim = sa.select(CevaplanamayanSoru).where(CevaplanamayanSoru.soru.like("Kütüphane kartı%"))
    c = await oturum.scalar(secim)
    assert c is not None
    c.cozuldu = True
    await oturum.flush()
    await _sor(istemci, b, "kütüphane  kartı nasıl alınır")  # aynı soru, farklı yazım
    await oturum.refresh(c)
    assert c.tekrar == 2 and c.cozuldu is False


async def test_cevaplanamayan_soruda_kisisel_veri_maskelenir(
    istemci: AsyncClient, oturum: AsyncSession
) -> None:
    await _sor(istemci, await _hazir(istemci), "Ben Deniz Yılmaz 2303022001, servis kaçta?")
    sorular = (await oturum.scalars(sa.select(CevaplanamayanSoru.soru))).all()
    assert "Ben [AD] [AD] [NUMARA], servis kaçta?" in sorular
    assert not any("2303022001" in s or "Deniz" in s for s in sorular)


# ---------- Sohbetler ve geri bildirim ----------


async def test_sohbet_akisi(istemci: AsyncClient) -> None:
    b = await _hazir(istemci)
    ilk = (await _sor(istemci, b, "Kaç devamsızlık hakkım kaldı?")).json()
    ikinci = (await _sor(istemci, b, "Bu hafta neyim var?", sohbet_id=ilk["sohbet_id"])).json()
    assert ikinci["sohbet_id"] == ilk["sohbet_id"]

    sohbetler = (await istemci.get(f"{API}/asistan/sohbetler", headers=b)).json()
    dogrula("/asistan/sohbetler", "get", 200, sohbetler)
    assert [s["baslik"] for s in sohbetler] == ["Kaç devamsızlık hakkım kaldı?"]

    yol = f"{API}/asistan/sohbetler/{ilk['sohbet_id']}/mesajlar"
    mesajlar = (await istemci.get(yol, headers=b)).json()
    dogrula("/asistan/sohbetler/{id}/mesajlar", "get", 200, mesajlar)
    assert [m["id"] for m in mesajlar] == [ilk["id"], ikinci["id"]]


async def test_uzun_soru_basligi_kisaltilir(istemci: AsyncClient) -> None:
    soru = "Algoritma Analizi dersinin final sınavı hangi salonda ve kaçta yapılacak acaba"
    m = (await _sor(istemci, await _hazir(istemci), soru)).json()
    [s] = (await istemci.get(f"{API}/asistan/sohbetler", headers=await giris_yap(istemci))).json()
    assert s["id"] == m["sohbet_id"] and s["baslik"] == soru[:48] + "…"


async def test_geri_bildirim(istemci: AsyncClient, oturum: AsyncSession) -> None:
    b = await _hazir(istemci)
    m = (await _sor(istemci, b, "Kaç devamsızlık hakkım kaldı?")).json()
    yol = f"{API}/asistan/mesajlar/{m['id']}/geri-bildirim"
    assert (await istemci.post(yol, headers=b, json={"deger": -1})).status_code == 204
    assert (
        await oturum.scalar(sa.select(SohbetMesaji.geri_bildirim).where(SohbetMesaji.id == m["id"]))
        == -1
    )
    assert (await istemci.post(yol, headers=b, json={"deger": 0})).status_code == 422


async def test_baskasinin_sohbeti_ve_mesaji_gorunmez(istemci: AsyncClient) -> None:
    deniz = await _hazir(istemci)
    m = (await _sor(istemci, deniz, "Kaç devamsızlık hakkım kaldı?")).json()
    ece = await _hazir(istemci, "ogrenci2")
    assert (await istemci.get(f"{API}/asistan/sohbetler", headers=ece)).json() == []
    r = await istemci.get(f"{API}/asistan/sohbetler/{m['sohbet_id']}/mesajlar", headers=ece)
    assert r.status_code == 404
    r = await _sor(istemci, ece, "Merhaba", sohbet_id=m["sohbet_id"])
    assert r.status_code == 404
    r = await istemci.post(
        f"{API}/asistan/mesajlar/{m['id']}/geri-bildirim", headers=ece, json={"deger": 1}
    )
    assert r.status_code == 404


async def test_araclar_baskasinin_verisini_kullanmaz(istemci: AsyncClient) -> None:
    ece = await _hazir(istemci, "ogrenci2")
    m = (await _sor(istemci, ece, "Finalden kaç almam gerekiyor?", ders_kodu="BİL303")).json()
    assert "finalden en az 66" in m["cevap"]  # Ece: 91 × 0,3 → 66 (Deniz'inki 64'ten farklı)
    m = (await _sor(istemci, ece, "MAT301 finalden kaç almam lazım?")).json()
    assert "MAT301" not in m["cevap"]  # kayıtlı değil


# ---------- Doğrulama, KVKK, yetki, sınırlar ----------


@pytest.mark.parametrize(
    ("soru", "mesaj"), [("   ", "Soru boş olamaz."), ("a" * 1001, "Soru en fazla 1000 karakter")]
)
async def test_soru_dogrulama(istemci: AsyncClient, soru: str, mesaj: str) -> None:
    r = await _sor(istemci, await _hazir(istemci), soru)
    assert r.status_code == 422 and mesaj in r.json()["detail"]


async def test_kvkk_onayi_olmadan_403(istemci: AsyncClient) -> None:
    r = await _sor(istemci, await giris_yap(istemci), "Merhaba")
    assert r.status_code == 403 and "aydınlatma metnini" in r.json()["detail"]


async def test_degerlendirme_izni_mesaja_islenir(
    istemci: AsyncClient, oturum: AsyncSession
) -> None:
    m = (
        await _sor(istemci, await _hazir(istemci, izin=False), "Kaç devamsızlık hakkım kaldı?")
    ).json()
    dahil = await oturum.scalar(
        sa.select(SohbetMesaji.degerlendirmeye_dahil).where(SohbetMesaji.id == m["id"])
    )
    assert dahil is False


async def test_yonetici_ve_oturumsuz(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci, "yonetici")
    assert (await _sor(istemci, b, "Merhaba")).status_code == 403
    assert (await istemci.get(f"{API}/asistan/sohbetler", headers=b)).status_code == 403
    assert (await istemci.get(f"{API}/asistan/sohbetler")).status_code == 401


async def test_dakika_siniri(istemci: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core.redis import get_redis

    r = get_redis()
    async for a in r.scan_iter("korteks:asistan:*"):
        await r.delete(a)
    monkeypatch.setattr(get_settings(), "asistan_dakika_siniri", 2)
    b = await _hazir(istemci)
    durumlar = [
        (await _sor(istemci, b, "Kaç devamsızlık hakkım kaldı?")).status_code for _ in range(3)
    ]
    assert durumlar == [200, 200, 429]
    async for a in r.scan_iter("korteks:asistan:*"):
        await r.delete(a)


# ---------- Takılan YZ modülü (ASISTAN ayarı) ----------


class YavasAsistan:
    async def yanitla(self, soru: str, baglam: AsistanBaglami) -> YanitTaslagi:
        await asyncio.sleep(1)
        return YanitTaslagi(cevap="geç", niyet=Niyet.belge)


class BozukAsistan:
    async def yanitla(self, soru: str, baglam: AsistanBaglami) -> YanitTaslagi:
        return YanitTaslagi(cevap="x", niyet=Niyet.belge, kaynaklar=[{"tip": "belge", "eksik": 1}])


class LlmAsistan:
    """LLM kullanan bir modülü taklit eder: istemi baglam.llm üzerinden gönderir."""

    gorulen: list[str] = []

    async def yanitla(self, soru: str, baglam: AsistanBaglami) -> YanitTaslagi:
        # Asistana açık alanlar kimlik içermemeli
        LlmAsistan.gorulen = [repr(baglam.dersler), repr(baglam.ders_kodu)]

        async def sahte_llm(istem: str) -> str:
            LlmAsistan.gorulen.append(istem)
            return "Yanıt"

        await baglam.llm(f"Soru: {soru}", sahte_llm, saglayici="sahte")
        return YanitTaslagi(cevap="Yanıt", niyet=Niyet.belge)


async def test_zaman_asimi_503_ve_kayit_yok(
    istemci: AsyncClient, oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch, asistan_tak: Any
) -> None:
    asistan_tak("YavasAsistan")
    monkeypatch.setattr(get_settings(), "asistan_zaman_asimi_sn", 0.05)
    r = await _sor(istemci, await _hazir(istemci), "Merhaba")
    assert r.status_code == 503 and "yanıt veremiyor" in r.json()["detail"]
    assert await oturum.scalar(sa.select(sa.func.count()).select_from(SohbetMesaji)) == 0


async def test_sozlesmeye_uymayan_kaynak_502(istemci: AsyncClient, asistan_tak: Any) -> None:
    asistan_tak("BozukAsistan")
    r = await _sor(istemci, await _hazir(istemci), "Merhaba")
    assert r.status_code == 502


async def test_llm_istemi_maskelenir_kaydedilir_ve_denetimden_gecer(
    istemci: AsyncClient, oturum: AsyncSession, asistan_tak: Any
) -> None:
    asistan_tak("LlmAsistan")
    m = (
        await _sor(istemci, await _hazir(istemci), "Ben Deniz Yılmaz (2303022001), notum kaç?")
    ).json()
    # LLM'e giden istem ve asistana açık alanlar kimlik içermez
    assert all("Deniz" not in g and "2303022001" not in g for g in LlmAsistan.gorulen)
    assert LlmAsistan.gorulen[-1] == "Soru: Ben [AD] [AD] ([NUMARA]), notum kaç?"

    kayit = await oturum.scalar(sa.select(IstemKaydi).where(IstemKaydi.sohbet_mesaji_id == m["id"]))
    assert kayit is not None and kayit.maskelenen == 3 and kayit.saglayici == "sahte"

    sonuc = await denetle(oturum)
    assert sonuc.toplam == 1 and sonuc.temiz_oran == 1.0


async def test_denetim_kalkansiz_kaydi_yakalar(oturum: AsyncSession) -> None:
    oturum.add(IstemKaydi(saglayici="elle", istem="Ece Kaya'nın notları"))
    await oturum.flush()
    sonuc = await denetle(oturum)
    assert sonuc.temiz_oran == 0.0 and list(sonuc.ihlalli.values()) == [["ad"]]
