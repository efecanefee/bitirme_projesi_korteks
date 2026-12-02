"""Belge yönetimi uç noktaları ve indeksleme (FG-06). Gerçek DB; geri alınan işlemde."""

from typing import Any

import pytest
import sqlalchemy as sa
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import Belge, BelgeParcasi
from app.models.belge import EMBEDDING_BOYUTU
from app.models.enums import IndeksDurumu
from app.rag import depo, gomucu
from app.services import belgeler as servis
from tests import belge_ornekleri as ornek
from tests.conftest import entegrasyon, giris_yap
from tests.sozlesme import dogrula

pytestmark = [entegrasyon, pytest.mark.usefixtures("demo")]

API = "/api/v1"
YONETMELIK = """YÖNETMELİK
MADDE 1 – Bu yönetmeliğin amacı ders kayıt esaslarını belirlemektir.
MADDE 2 – Ders kayıtları akademik takvimde belirtilen tarihlerde yapılır."""


@pytest.fixture(autouse=True)
def aninda(monkeypatch: pytest.MonkeyPatch) -> None:
    """İndeksleme istek içinde çalışsın (işçi yok)."""
    monkeypatch.setattr(get_settings(), "senkron_kipi", "aninda")


async def _yukle(
    istemci: AsyncClient,
    baslik: str = "Kayıt Yönergesi",
    icerik: bytes = YONETMELIK.encode(),
    ad: str = "yonerge.txt",
    tur: str = "yonetmelik",
    hesap: str = "yonetici",
) -> Any:
    return await istemci.post(
        f"{API}/yonetici/belgeler",
        headers=await giris_yap(istemci, hesap),
        files={"dosya": (ad, icerik, "application/octet-stream")},
        data={"baslik": baslik, "tur": tur},
    )


# ---------- Yükleme ----------


async def test_yukleme_ve_indeksleme(istemci: AsyncClient, oturum: AsyncSession) -> None:
    r = await _yukle(istemci, baslik="  Kayıt   Yönergesi ")
    assert r.status_code == 201, r.text
    dogrula("/yonetici/belgeler", "post", 201, r.json())
    b = r.json()
    assert (b["baslik"], b["surum"], b["aktif_mi"]) == ("Kayıt Yönergesi", 1, True)
    assert b["indeks_durumu"] == "hazir" and b["parca_sayisi"] == 2
    assert (b["indeks_hatasi"], b["dosya_adi"], b["boyut_bayt"]) == (
        None, "yonerge.txt", len(YONETMELIK.encode()),
    )  # fmt: skip

    parcalar = (
        await oturum.execute(
            sa.select(BelgeParcasi.madde, BelgeParcasi.embedding)
            .where(BelgeParcasi.belge_id == b["id"])
            .order_by(BelgeParcasi.sira)
        )
    ).all()
    assert [m for m, _ in parcalar] == ["Madde 1", "Madde 2"]
    assert all(e is None for _, e in parcalar)  # gömücü takılı değil
    kayit = await oturum.get(Belge, b["id"])
    assert kayit is not None and depo.oku(kayit.depolama_yolu) == YONETMELIK.encode()
    assert kayit.mime_turu.startswith("text/plain") and kayit.boyut_bayt == len(YONETMELIK.encode())


async def test_pdf_ve_docx_yukleme(istemci: AsyncClient) -> None:
    r = await _yukle(
        istemci, baslik="PDF", ad="a.pdf",
        icerik=ornek.pdf(["MADDE 1 - Amac."], ["MADDE 2 - Kapsam."]),
    )  # fmt: skip
    assert r.status_code == 201 and r.json()["parca_sayisi"] == 2
    r = await _yukle(istemci, baslik="DOCX", ad="b.docx", icerik=ornek.docx(["Madde 1 – Amaç."]))
    assert r.status_code == 201 and r.json()["parca_sayisi"] == 1


async def test_ayni_baslik_yeni_surum_eskisi_pasif(istemci: AsyncClient) -> None:
    ilk = (await _yukle(istemci)).json()
    ikinci = (await _yukle(istemci, icerik=(YONETMELIK + "\nMADDE 3 – Yeni.").encode())).json()
    assert ikinci["surum"] == 2 and ikinci["parca_sayisi"] == 3
    liste = (
        await istemci.get(f"{API}/yonetici/belgeler", headers=await giris_yap(istemci, "yonetici"))
    ).json()
    dogrula("/yonetici/belgeler", "get", 200, liste)
    surumler = {b["surum"]: b["aktif_mi"] for b in liste if b["baslik"] == "Kayıt Yönergesi"}
    assert surumler == {1: False, 2: True}
    assert liste[0]["id"] == ikinci["id"]  # yeniden eskiye
    assert ilk["id"] != ikinci["id"]


async def test_ayni_dosya_tekrar_yuklenemez(istemci: AsyncClient) -> None:
    await _yukle(istemci)
    r = await _yukle(istemci)
    assert r.status_code == 409 and r.json() == {"detail": "Bu dosya zaten yüklü ve aktif (v1)."}


async def test_demo_belgesine_yeni_surum(istemci: AsyncClient) -> None:
    r = await _yukle(istemci, baslik="Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği")
    assert r.json()["surum"] == 4  # demo: v2 (pasif), v3 (aktif)


@pytest.mark.parametrize(
    ("ad", "icerik", "mesaj"),
    [
        ("virus.exe", b"MZ", "Yalnızca PDF, DOCX veya TXT"),
        ("sahte.pdf", b"<html>", "geçerli bir PDF değil"),
        ("bos.txt", b"", "boş"),
    ],
)
async def test_gecersiz_dosya_422(istemci: AsyncClient, ad: str, icerik: bytes, mesaj: str) -> None:
    r = await _yukle(istemci, ad=ad, icerik=icerik)
    assert r.status_code == 422 and mesaj in r.json()["detail"]


async def test_boyut_siniri_413(istemci: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "belge_azami_mb", 1)
    r = await _yukle(istemci, icerik=b"a" * (1024 * 1024 + 1))
    assert r.status_code == 413 and r.json() == {"detail": "Dosya en fazla 1 MB olabilir."}


@pytest.mark.parametrize(
    ("data", "mesaj"),
    [({"tur": "yonetmelik"}, "baslik"), ({"baslik": "X", "tur": "roman"}, "tur"),
     ({"baslik": "   ", "tur": "yonetmelik"}, "Başlık boş")],
)  # fmt: skip
async def test_form_dogrulama(istemci: AsyncClient, data: dict[str, str], mesaj: str) -> None:
    r = await istemci.post(
        f"{API}/yonetici/belgeler", headers=await giris_yap(istemci, "yonetici"),
        files={"dosya": ("a.txt", b"metin", "text/plain")}, data=data,
    )  # fmt: skip
    assert r.status_code == 422 and mesaj in r.json()["detail"]


async def test_metinsiz_pdf_hatali_durumuna_duser(
    istemci: AsyncClient, oturum: AsyncSession
) -> None:
    r = await _yukle(istemci, baslik="Taranmış", ad="t.pdf", icerik=ornek.pdf([]))
    assert r.status_code == 201  # dosya geçerli; sorun indekslemede
    assert r.json()["indeks_durumu"] == "hatali" and r.json()["parca_sayisi"] == 0
    kayit = await oturum.get(Belge, r.json()["id"])
    assert kayit is not None and "OCR kapsam dışıdır" in (kayit.indeks_hatasi or "")
    # FG-06: neden yönetici yanıtında da görünür
    assert "OCR kapsam dışıdır" in (r.json()["indeks_hatasi"] or "")
    dogrula("/yonetici/belgeler", "post", 201, r.json())


# ---------- Aktiflik ----------


async def test_eski_surumu_etkinlestirmek_digerini_pasife_alir(istemci: AsyncClient) -> None:
    b = await giris_yap(istemci, "yonetici")
    ilk = (await _yukle(istemci)).json()
    ikinci = (await _yukle(istemci, icerik=b"MADDE 1 - Degisti.")).json()
    r = await istemci.patch(
        f"{API}/yonetici/belgeler/{ilk['id']}", headers=b, json={"aktif_mi": True}
    )
    assert r.status_code == 200
    dogrula("/yonetici/belgeler/{id}", "patch", 200, r.json())
    liste = {
        x["id"]: x["aktif_mi"]
        for x in (await istemci.get(f"{API}/yonetici/belgeler", headers=b)).json()
    }
    assert liste[ilk["id"]] is True and liste[ikinci["id"]] is False
    # Pasife almak diğerlerine dokunmaz
    r = await istemci.patch(
        f"{API}/yonetici/belgeler/{ilk['id']}", headers=b, json={"aktif_mi": False}
    )
    assert r.json()["aktif_mi"] is False


async def test_olmayan_belge_404(istemci: AsyncClient) -> None:
    r = await istemci.patch(
        f"{API}/yonetici/belgeler/999999", headers=await giris_yap(istemci, "yonetici"),
        json={"aktif_mi": True},
    )  # fmt: skip
    assert r.status_code == 404 and r.json() == {"detail": "Belge bulunamadı."}


async def test_belge_parcalari(istemci: AsyncClient) -> None:
    b = (await _yukle(istemci, baslik="Parça Denetimi")).json()
    r = await istemci.get(
        f"{API}/yonetici/belgeler/{b['id']}/parcalar", headers=await giris_yap(istemci, "yonetici")
    )
    assert r.status_code == 200, r.text
    dogrula("/yonetici/belgeler/{id}/parcalar", "get", 200, r.json())
    assert [(p["sira"], p["madde"], p["gomulu_mu"]) for p in r.json()] == [
        (1, "Madde 1", False), (2, "Madde 2", False),
    ]  # fmt: skip
    assert "ders kayıt esaslarını" in r.json()[0]["onizleme"]
    assert all(p["kelime_sayisi"] > 0 for p in r.json())


async def test_olmayan_belgenin_parcalari_404(istemci: AsyncClient) -> None:
    r = await istemci.get(
        f"{API}/yonetici/belgeler/999999/parcalar", headers=await giris_yap(istemci, "yonetici")
    )
    assert r.status_code == 404 and r.json() == {"detail": "Belge bulunamadı."}


# ---------- Yetki ----------


async def test_ogrenci_belge_yonetemez(istemci: AsyncClient) -> None:
    assert (await _yukle(istemci, hesap="ogrenci")).status_code == 403
    b = await giris_yap(istemci)
    assert (await istemci.get(f"{API}/yonetici/belgeler", headers=b)).status_code == 403
    r = await istemci.patch(f"{API}/yonetici/belgeler/1", headers=b, json={"aktif_mi": False})
    assert r.status_code == 403
    assert (await istemci.get(f"{API}/yonetici/belgeler/1/parcalar", headers=b)).status_code == 403


# ---------- Gömücü (YZ modülü takma noktası) ----------


class SahteGomucu:
    boyut = EMBEDDING_BOYUTU

    async def gom(self, metinler: list[str]) -> list[list[float]]:
        return [[float(len(m))] + [0.0] * (self.boyut - 1) for m in metinler]


class YanlisBoyut:
    boyut = 768

    async def gom(self, metinler: list[str]) -> list[list[float]]:
        return []


@pytest.fixture
def gomucu_tak(monkeypatch: pytest.MonkeyPatch):  # type: ignore[no-untyped-def]
    def tak(sinif: str) -> None:
        monkeypatch.setattr(get_settings(), "gomucu", f"tests.test_belgeler:{sinif}")
        gomucu.gomucu_al.cache_clear()

    yield tak
    gomucu.gomucu_al.cache_clear()


async def test_gomucu_takilinca_embedding_yazilir(
    istemci: AsyncClient, oturum: AsyncSession, gomucu_tak: Any
) -> None:
    gomucu_tak("SahteGomucu")
    b = (await _yukle(istemci)).json()
    embeddingler = (
        await oturum.scalars(
            sa.select(BelgeParcasi.embedding).where(BelgeParcasi.belge_id == b["id"])
        )
    ).all()
    assert len(embeddingler) == 2 and all(len(e) == EMBEDDING_BOYUTU for e in embeddingler)


async def test_yanlis_boyutlu_gomucu_hatali_indeks(
    istemci: AsyncClient, oturum: AsyncSession, gomucu_tak: Any
) -> None:
    gomucu_tak("YanlisBoyut")
    b = (await _yukle(istemci)).json()
    assert b["indeks_durumu"] == "hatali"
    kayit = await oturum.get(Belge, b["id"])
    assert kayit is not None and "İndeksleme başarısız" in (kayit.indeks_hatasi or "")


# ---------- Kuyruk ve işçi ----------


async def test_kuyruk_kipinde_indeksleme_ise_birakilir(
    istemci: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    eklenen: list[tuple[str, tuple[object, ...]]] = []

    class SahteHavuz:
        async def enqueue_job(self, ad: str, *args: object) -> None:
            eklenen.append((ad, args))

    async def havuz() -> SahteHavuz:
        return SahteHavuz()

    monkeypatch.setattr(get_settings(), "senkron_kipi", "kuyruk")
    monkeypatch.setattr(servis, "havuz", havuz)
    b = (await _yukle(istemci)).json()
    assert b["indeks_durumu"] == "bekliyor" and b["parca_sayisi"] == 0
    assert eklenen == [("belge_indeksle", (b["id"],))]


async def test_isci_belgeyi_indeksler(
    istemci: AsyncClient, oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    from contextlib import asynccontextmanager

    from app import worker

    async def havuz() -> Any:
        class Bos:
            async def enqueue_job(self, *_: object) -> None: ...

        return Bos()

    monkeypatch.setattr(get_settings(), "senkron_kipi", "kuyruk")
    monkeypatch.setattr(servis, "havuz", havuz)
    b = (await _yukle(istemci)).json()

    @asynccontextmanager
    async def ayni_oturum():  # type: ignore[no-untyped-def]
        yield oturum

    monkeypatch.setattr(worker, "get_sessionmaker", lambda: ayni_oturum)
    assert await worker.belge_indeksle({}, b["id"]) == "hazir"


# ---------- Yeniden indeksleme ----------


async def test_gomucu_sonradan_takilinca_yeniden_indeksle(
    istemci: AsyncClient, oturum: AsyncSession, gomucu_tak: Any
) -> None:
    b = (await _yukle(istemci)).json()  # gömücü yok: embedding'siz
    gomucu_tak("SahteGomucu")
    y = await giris_yap(istemci, "yonetici")
    r = await istemci.post(f"{API}/yonetici/belgeler/{b['id']}/yeniden-indeksle", headers=y)
    assert r.status_code == 202, r.text
    dogrula("/yonetici/belgeler/{id}/yeniden-indeksle", "post", 202, r.json())
    assert (r.json()["indeks_durumu"], r.json()["parca_sayisi"]) == ("hazir", 2)
    embeddingler = (
        await oturum.scalars(
            sa.select(BelgeParcasi.embedding).where(BelgeParcasi.belge_id == b["id"])
        )
    ).all()
    assert len(embeddingler) == 2 and all(e is not None for e in embeddingler)


async def test_yeniden_indeksle_hatalar(istemci: AsyncClient, oturum: AsyncSession) -> None:
    b = (await _yukle(istemci)).json()
    y = await giris_yap(istemci, "yonetici")
    r = await istemci.post(f"{API}/yonetici/belgeler/999999/yeniden-indeksle", headers=y)
    assert r.status_code == 404
    kayit = await oturum.get(Belge, b["id"])
    assert kayit is not None
    kayit.indeks_durumu = IndeksDurumu.isleniyor
    await oturum.commit()
    r = await istemci.post(f"{API}/yonetici/belgeler/{b['id']}/yeniden-indeksle", headers=y)
    assert r.status_code == 409 and "zaten işleniyor" in r.json()["detail"]
    ogrenci = await giris_yap(istemci)
    for yol in (
        f"/yonetici/belgeler/{b['id']}/yeniden-indeksle",
        "/yonetici/belgeler/yeniden-indeksle",
    ):
        assert (await istemci.post(f"{API}{yol}", headers=ogrenci)).status_code == 403


async def test_tumunu_yeniden_indeksle(
    istemci: AsyncClient, oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    eklenen: list[object] = []

    class SahteHavuz:
        async def enqueue_job(self, _ad: str, belge_id: object) -> None:
            eklenen.append(belge_id)

    async def havuz() -> SahteHavuz:
        return SahteHavuz()

    monkeypatch.setattr(get_settings(), "senkron_kipi", "kuyruk")
    monkeypatch.setattr(servis, "havuz", havuz)
    aktifler = set(await oturum.scalars(sa.select(Belge.id).where(Belge.aktif_mi.is_(True))))
    r = await istemci.post(
        f"{API}/yonetici/belgeler/yeniden-indeksle", headers=await giris_yap(istemci, "yonetici")
    )
    assert r.status_code == 202
    dogrula("/yonetici/belgeler/yeniden-indeksle", "post", 202, r.json())
    assert r.json() == {"sirada": len(aktifler)} and set(eklenen) == aktifler
    durumlar = set(
        await oturum.scalars(sa.select(Belge.indeks_durumu).where(Belge.id.in_(aktifler)))
    )
    assert durumlar == {IndeksDurumu.bekliyor}
