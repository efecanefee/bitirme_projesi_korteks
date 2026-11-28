"""Senkron hattı (İP-3, FG-02, FG-03, FOG-09). Gerçek DB; her test geri alınan işlemde."""

import dataclasses
from collections.abc import Callable
from datetime import UTC, datetime

import pytest
import sqlalchemy as sa
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.redis import get_redis
from app.integrations.kayitlar import EtkinlikBilgisi, SenkronPaketi
from app.integrations.sentetik import SentetikObs, SentetikPsg, SentetikPusula
from app.models import Degerlendirme, Etkinlik, Kullanici, SenkronLog
from app.models.enums import EtkinlikTur, KaynakSistem, SenkronDurum, SinavTuru
from app.sync import kuyruk
from app.sync.calistirici import senkronize
from tests.conftest import entegrasyon, giris_yap
from tests.sozlesme import dogrula

pytestmark = [entegrasyon, pytest.mark.usefixtures("demo")]

API = "/api/v1"


class Degistirilmis:
    """Sentetik paketi verilen fonksiyonla değiştiren bağlayıcı."""

    def __init__(self, temel: SentetikObs | SentetikPusula | SentetikPsg,
                 degistir: Callable[[SenkronPaketi], None]) -> None:  # fmt: skip
        self.sistem = temel.sistem
        self._temel, self._degistir = temel, degistir

    async def getir(self) -> SenkronPaketi:
        p = await self._temel.getir()
        self._degistir(p)
        return p


async def _say(oturum: AsyncSession, model: type, *kosul: sa.ColumnElement[bool]) -> int:
    return int(
        await oturum.scalar(sa.select(sa.func.count()).select_from(model).where(*kosul)) or 0
    )


async def _mat301_vize(oturum: AsyncSession) -> float | None:
    return await oturum.scalar(
        sa.select(Degerlendirme.puan).where(Degerlendirme.dis_kimlik == "not:2303022001:12")
    )


# ---------- Idempotentlik ve değişiklik ----------


async def test_ayni_paket_ikinci_kez_hicbir_seyi_degistirmez(oturum: AsyncSession) -> None:
    once = await oturum.scalar(sa.select(sa.func.max(Degerlendirme.son_senkron)))
    kayit = await senkronize(oturum, SentetikObs())
    assert kayit.durum == SenkronDurum.basarili and kayit.hata is None
    assert (kayit.eklenen, kayit.guncellenen, kayit.silinen, kayit.atlanan) == (0, 0, 0, 0)
    # Doğrulanmış veri: son_senkron ilerler
    sonra = await oturum.scalar(sa.select(sa.func.max(Degerlendirme.son_senkron)))
    assert once is not None and sonra is not None and sonra > once


async def test_degisen_not_guncellenir(oturum: AsyncSession) -> None:
    def not_gir(p: SenkronPaketi) -> None:
        i = next(i for i, n in enumerate(p.notlar) if n.dis_kimlik == "not:2303022001:12")
        p.notlar[i] = dataclasses.replace(p.notlar[i], puan=73)

    kayit = await senkronize(oturum, Degistirilmis(SentetikObs(), not_gir))
    assert (kayit.eklenen, kayit.guncellenen) == (0, 1)
    assert await _mat301_vize(oturum) == 73


async def test_kaynakta_silinen_kayit_silinir(oturum: AsyncSession) -> None:
    pusula = KaynakSistem.PUSULA
    once = await _say(oturum, Etkinlik, Etkinlik.kaynak_sistem == pusula)
    kayit = await senkronize(oturum, Degistirilmis(SentetikPusula(), lambda p: p.etkinlikler.pop()))
    assert kayit.silinen == 1
    assert await _say(oturum, Etkinlik, Etkinlik.kaynak_sistem == pusula) == once - 1


async def test_bos_yanit_veriyi_silmez(oturum: AsyncSession) -> None:
    once = await _say(oturum, Etkinlik)
    kayit = await senkronize(
        oturum, Degistirilmis(SentetikPusula(), lambda p: p.etkinlikler.clear())
    )
    assert kayit.durum == SenkronDurum.basarili and kayit.silinen == 0
    assert await _say(oturum, Etkinlik) == once


async def test_bilinmeyen_derse_ait_kayit_atlanir(oturum: AsyncSession) -> None:
    def yabanci(p: SenkronPaketi) -> None:
        p.etkinlikler.append(
            EtkinlikBilgisi(
                dis_kimlik="pusula:yabanci",
                tur=EtkinlikTur.odev,
                baslik="Kayıtsız ders ödevi",
                tarih=datetime.now(UTC),
                ders_kodu="KİM101",
                donem="2026–2027 Güz",
            )  # fmt: skip
        )

    kayit = await senkronize(oturum, Degistirilmis(SentetikPusula(), yabanci))
    assert kayit.atlanan == 1 and kayit.eklenen == 0
    assert await _say(oturum, Etkinlik, Etkinlik.dis_kimlik == "pusula:yabanci") == 0


async def test_psg_sinav_turu_ve_sistemler_arasi_eslesme(oturum: AsyncSession) -> None:
    satirlar = (
        await oturum.execute(
            sa.select(Etkinlik.baslik, Etkinlik.sinav_turu, Etkinlik.ders_id)
            .where(Etkinlik.kaynak_sistem == KaynakSistem.PSG)
            .order_by(Etkinlik.dis_kimlik)
        )
    ).all()
    assert [t for _, t, _ in satirlar] == [
        SinavTuru.vize, SinavTuru.kisa_sinav, SinavTuru.vize, SinavTuru.vize,
    ]  # fmt: skip
    # PSG kaydı OBS'deki derse (ders kodu + dönem) bağlandı
    assert all(d is not None for _, _, d in satirlar)


async def test_obs_ogrenci_profilini_gunceller(oturum: AsyncSession) -> None:
    deniz = await oturum.scalar(sa.select(Kullanici).where(Kullanici.ogrenci_no == "2303022001"))
    assert deniz is not None and deniz.sinif == 3 and deniz.danisman_id is not None


# ---------- Kesinti ve hata (FOG-09) ----------


async def test_baglayici_hatasi_veriyi_korur(oturum: AsyncSession) -> None:
    once = await _mat301_vize(oturum)
    kayit = await senkronize(oturum, SentetikObs(hata_orani=1.0))
    assert kayit.durum == SenkronDurum.hatali
    assert kayit.hata is not None and "Son başarılı veri gösteriliyor." in kayit.hata
    assert kayit.bitis is not None
    assert await _mat301_vize(oturum) == once


async def test_zaman_asimi(oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "senkron_zaman_asimi_sn", 0.05)
    kayit = await senkronize(oturum, SentetikPsg(gecikme_sn=1))
    assert kayit.durum == SenkronDurum.hatali
    assert kayit.hata == "Kaynak sistem zaman aşımı (0.05 sn). Son başarılı veri gösteriliyor."


async def test_yazma_hatasi_yarim_veri_birakmaz(oturum: AsyncSession) -> None:
    def bozuk(p: SenkronPaketi) -> None:
        # Önce geçerli bir değişiklik, sonra kısıtı çiğneyen bir not (puan 0–100)
        i = next(i for i, n in enumerate(p.notlar) if n.dis_kimlik == "not:2303022001:12")
        p.notlar[i] = dataclasses.replace(p.notlar[i], puan=73)
        p.notlar[0] = dataclasses.replace(p.notlar[0], puan=150)

    once = await _mat301_vize(oturum)
    kayit = await senkronize(oturum, Degistirilmis(SentetikObs(), bozuk))
    assert kayit.durum == SenkronDurum.hatali
    assert kayit.hata == "Veri işlenemedi (IntegrityError). Son başarılı veri gösteriliyor."
    assert await _mat301_vize(oturum) == once


async def test_ayni_sistemde_ikinci_senkron_kilitlenir(oturum: AsyncSession) -> None:
    r = get_redis()
    await r.set("korteks:senkron-kilit:OBS", "baskasi", ex=30)
    try:
        kayit = await senkronize(oturum, SentetikObs())
        assert kayit.durum == SenkronDurum.hatali and "başka bir senkronizasyon" in (
            kayit.hata or ""
        )
        # Başka sistem etkilenmez
        assert (await senkronize(oturum, SentetikPsg())).durum == SenkronDurum.basarili
    finally:
        await r.delete("korteks:senkron-kilit:OBS")


async def test_panel_kesintide_son_veriyi_tarihiyle_gosterir(
    istemci: AsyncClient, oturum: AsyncSession
) -> None:
    b = await giris_yap(istemci)
    once = (await istemci.get(f"{API}/panel", headers=b)).json()
    await senkronize(oturum, SentetikObs(hata_orani=1.0))
    r = await istemci.get(f"{API}/panel", headers=b)
    assert r.status_code == 200
    assert r.json()["devam"] == once["devam"]  # aynı veri, aynı son_senkron
    ozet = {
        x["kaynak_sistem"]: x for x in (await istemci.get(f"{API}/senkron/ozet", headers=b)).json()
    }
    assert ozet["OBS"]["durum"] == "hatali" and ozet["OBS"]["son_basarili"] is not None


# ---------- Yönetici uç noktaları ----------


async def test_senkron_loglari(istemci: AsyncClient) -> None:
    r = await istemci.get(
        f"{API}/yonetici/senkron-loglari", headers=await giris_yap(istemci, "yonetici")
    )
    assert r.status_code == 200
    dogrula("/yonetici/senkron-loglari", "get", 200, r.json())
    loglar = r.json()
    assert loglar[0]["baslangic"] >= loglar[-1]["baslangic"]
    assert any(x["durum"] == "hatali" for x in loglar)


async def test_elle_senkron_baslatma(
    istemci: AsyncClient, oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "senkron_kipi", "aninda")
    b = await giris_yap(istemci, "yonetici")
    r = await istemci.post(f"{API}/yonetici/senkron/PSG", headers=b)
    assert r.status_code == 200, r.text
    dogrula("/yonetici/senkron/{sistem}", "post", 200, r.json())
    assert r.json()["kaynak_sistem"] == "PSG" and r.json()["durum"] == "basarili"
    yonetici = await oturum.scalar(sa.select(Kullanici.id).where(Kullanici.rol == "yonetici"))
    assert (await oturum.get(SenkronLog, r.json()["id"])).baslatan_id == yonetici  # type: ignore[union-attr]


async def test_calisan_senkron_varken_409(istemci: AsyncClient, oturum: AsyncSession) -> None:
    oturum.add(SenkronLog(kaynak_sistem=KaynakSistem.OBS, durum=SenkronDurum.calisiyor))
    await oturum.flush()
    b = await giris_yap(istemci, "yonetici")
    r = await istemci.post(f"{API}/yonetici/senkron/OBS", headers=b)
    assert r.status_code == 409 and "zaten çalışıyor" in r.json()["detail"]


@pytest.mark.parametrize(("yontem", "yol"), [
    ("get", "/yonetici/senkron-loglari"), ("post", "/yonetici/senkron/OBS"),
])  # fmt: skip
async def test_ogrenci_yonetici_senkronuna_erisemez(
    istemci: AsyncClient, yontem: str, yol: str
) -> None:
    r = await istemci.request(yontem, f"{API}{yol}", headers=await giris_yap(istemci))
    assert r.status_code == 403


async def test_bilinmeyen_sistem_422(istemci: AsyncClient) -> None:
    r = await istemci.post(
        f"{API}/yonetici/senkron/AKADEMIK", headers=await giris_yap(istemci, "yonetici")
    )
    assert r.status_code == 422


# ---------- Kuyruk ve işçi ----------


async def test_kuyruk_kipi_isi_kuyruga_koyar(
    oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    eklenen: list[tuple[str, tuple[object, ...]]] = []

    class SahteHavuz:
        async def enqueue_job(self, ad: str, *args: object, **_: object) -> None:
            eklenen.append((ad, args))
            return None

    async def havuz() -> SahteHavuz:
        return SahteHavuz()

    monkeypatch.setattr(get_settings(), "senkron_kipi", "kuyruk")
    monkeypatch.setattr(kuyruk, "havuz", havuz)
    kayit = await kuyruk.baslat(oturum, KaynakSistem.PUSULA, baslatan_id=None)
    assert kayit.durum == SenkronDurum.calisiyor
    assert eklenen == [("senkron_isi", ("PUSULA", kayit.id))]


async def test_isci_verilen_gunluk_satirini_tamamlar(
    oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    from contextlib import asynccontextmanager

    from app import worker

    @asynccontextmanager
    async def ayni_oturum():  # type: ignore[no-untyped-def]
        yield oturum

    monkeypatch.setattr(worker, "get_sessionmaker", lambda: ayni_oturum)
    kayit = SenkronLog(kaynak_sistem=KaynakSistem.PSG, durum=SenkronDurum.calisiyor)
    oturum.add(kayit)
    await oturum.flush()
    assert await worker.senkron_isi({}, "PSG", kayit.id) == kayit.id
    await oturum.refresh(kayit)
    assert kayit.durum == SenkronDurum.basarili
