"""RAG hibrit arama (anahtar_kelime_ara, vektor_ara, hibrit_ara) ve BgeM3 gömücü testleri."""

import math

import pytest
import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import Belge, BelgeParcasi
from app.models.belge import EMBEDDING_BOYUTU
from app.models.enums import BelgeTur, IndeksDurumu
from app.rag import gomucu
from app.rag.arama import (
    ParcaAramaSonucu,
    anahtar_kelime_ara,
    hibrit_ara,
    rrf_birlestir,
    tsquery_ifadesi,
    vektor_ara,
)
from tests.conftest import entegrasyon

# ---------- Birim testleri (DB gerektirmez) ----------


def test_tsquery_ifadesi_turkce_kucuk_harf_ve_ek_sozcukler() -> None:
    # İ -> i, I -> ı dönüşümü ve ek sözcüklerin (nedir, ve, için, kimler, mi) elenmesi
    ifade = tsquery_ifadesi("İNGİLİZCE ve ISPARTA için Mazeret Sınavı nedir, kimler girebilir mi?")
    kelimeler = ifade.split(" | ")
    assert "ingilizce" in kelimeler
    assert "ısparta" in kelimeler
    assert "mazeret" in kelimeler
    assert "sınavı" in kelimeler
    assert "girebilir" in kelimeler
    for ek in ("ve", "için", "nedir", "kimler", "mi"):
        assert ek not in kelimeler


def test_tsquery_ifadesi_bos_veya_yalnizca_ek_sozcuk() -> None:
    assert tsquery_ifadesi("   ") == ""
    assert tsquery_ifadesi("ve veya ama için nedir mi?") == ""


def test_rrf_birlestir_hesaplama_ve_ilk_5() -> None:
    # 1-tabanlı sıra: 1/(60+1), 1/(60+2) ...
    l1 = [
        ParcaAramaSonucu(10, 1, "Madde 1", "1", "A", 0.9),
        ParcaAramaSonucu(20, 1, "Madde 2", "2", "B", 0.8),
        ParcaAramaSonucu(30, 1, "Madde 3", "3", "C", 0.7),
    ]
    l2 = [
        ParcaAramaSonucu(20, 1, "Madde 2", "2", "B", 0.95),
        ParcaAramaSonucu(40, 2, "Madde 4", "4", "D", 0.85),
        ParcaAramaSonucu(10, 1, "Madde 1", "1", "A", 0.75),
        ParcaAramaSonucu(50, 2, "Madde 5", "5", "E", 0.65),
        ParcaAramaSonucu(60, 2, "Madde 6", "6", "F", 0.55),
    ]
    birlesik = rrf_birlestir(l1, l2, k=5)
    assert len(birlesik) == 5
    # parca 20: 1/62 + 1/61, parca 10: 1/61 + 1/63
    assert birlesik[0].parca_id == 20
    assert math.isclose(birlesik[0].skor, 1 / 62 + 1 / 61)
    assert birlesik[1].parca_id == 10
    assert math.isclose(birlesik[1].skor, 1 / 61 + 1 / 63)


async def test_bge_m3_gomucu_boyut_normalize_ve_16lik_gruplama(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    cagrilar: list[tuple[list[str], int, bool]] = []
    yukleme_sayisi = 0

    class SahteSentenceTransformer:
        def __init__(self, model_adi: str) -> None:
            nonlocal yukleme_sayisi
            yukleme_sayisi += 1
            self.model_adi = model_adi

        def encode(
            self,
            sentences: list[str],
            batch_size: int = 16,
            normalize_embeddings: bool = True,
            show_progress_bar: bool = False,
        ) -> list[list[float]]:
            cagrilar.append((list(sentences), batch_size, normalize_embeddings))
            sonuc: list[list[float]] = []
            for _ in sentences:
                ham = [3.0, 4.0] + [0.0] * (EMBEDDING_BOYUTU - 2)
                norm = math.sqrt(sum(x * x for x in ham)) if normalize_embeddings else 1.0
                sonuc.append([x / norm for x in ham])
            return sonuc

    monkeypatch.setattr(
        gomucu,
        "_bge_m3_modeli_yukle",
        lambda ad=gomucu.BGE_M3_MODEL_ADI: SahteSentenceTransformer(ad),
    )
    monkeypatch.setattr(get_settings(), "gomucu", "app.rag.gomucu:BgeM3")
    gomucu.gomucu_al.cache_clear()

    try:
        g = gomucu.gomucu_al()
        assert g is not None
        assert g.boyut == 1024
        # Model açılışta bir kez yüklenmeli
        assert yukleme_sayisi == 1

        # 35 metin -> 16 + 16 + 3 olarak 3 grup halinde işlenmeli
        metinler = [f"metin {i}" for i in range(35)]
        vektorler = await g.gom(metinler)
        assert len(vektorler) == 35
        assert [len(grup) for grup, _, _ in cagrilar] == [16, 16, 3]
        assert all(bs == 16 and norm is True for _, bs, norm in cagrilar)
        for v in vektorler:
            assert len(v) == 1024
            assert math.isclose(math.sqrt(sum(x * x for x in v)), 1.0, rel_tol=1e-6)

        assert await g.gom([]) == []
    finally:
        gomucu.gomucu_al.cache_clear()


# ---------- Entegrasyon testleri (PostgreSQL + pgvector) ----------


class DeterministikGomucu:
    """Kelime içeriğine göre 1024 boyutlu birim vektör üreten test gömücüsü."""

    boyut = EMBEDDING_BOYUTU

    async def gom(self, metinler: list[str]) -> list[list[float]]:
        sonuc: list[list[float]] = []
        for m in metinler:
            k = m.lower()
            v = [0.0] * self.boyut
            if "mazeret" in k or "sağlık" in k or "rapor" in k:
                v[0] = 1.0
            elif "devam" in k or "yoklama" in k:
                v[1] = 1.0
            elif "staj" in k:
                v[2] = 1.0
            else:
                v[3] = 1.0
            sonuc.append(v)
        return sonuc


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_anahtar_kelime_ara_gercek_db(oturum: AsyncSession) -> None:
    sonuclar = await anahtar_kelime_ara(
        oturum, "İNGİLİZCE ve Mazeret sınavına kimler girebilir?", limit=20
    )
    assert len(sonuclar) > 0
    assert len(sonuclar) <= 20
    ilk = sonuclar[0]
    assert isinstance(ilk, ParcaAramaSonucu)
    assert ilk.parca_id > 0 and ilk.belge_id > 0
    assert ilk.madde_no == "Madde 24"
    assert ilk.skor > 0
    assert "mazeret" in ilk.metin.lower()
    # Skor sırası azalan olmalı
    assert [s.skor for s in sonuclar] == sorted((s.skor for s in sonuclar), reverse=True)


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_vektor_ara_ve_hibrit_ara_gercek_db(
    oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "gomucu", "tests.test_hibrit_arama:DeterministikGomucu")
    gomucu.gomucu_al.cache_clear()
    try:
        g = gomucu.gomucu_al()
        assert g is not None
        # Mevcut parçalara deterministik embedding ata
        parcalar = (await oturum.scalars(sa.select(BelgeParcasi))).all()
        vektorler = await g.gom([p.metin for p in parcalar])
        for p, v in zip(parcalar, vektorler, strict=True):
            p.embedding = v
        await oturum.flush()

        v_sonuclar = await vektor_ara(oturum, "Sağlık raporu ve mazeret hakkı", limit=20)
        assert len(v_sonuclar) > 0
        assert len(v_sonuclar) <= 20
        assert v_sonuclar[0].madde_no == "Madde 24"
        assert math.isclose(v_sonuclar[0].skor, 1.0, rel_tol=1e-5)

        h_sonuclar = await hibrit_ara(oturum, "Mazeret sınavına sağlık raporu ile giriş")
        assert 0 < len(h_sonuclar) <= 5
        assert h_sonuclar[0].madde_no == "Madde 24"
        # Hem kelime hem vektör aramasında 1. sırada olduğu için RRF skoru 2 / 61 olmalı
        assert math.isclose(h_sonuclar[0].skor, 2.0 / 61.0, rel_tol=1e-5)
    finally:
        gomucu.gomucu_al.cache_clear()


@entegrasyon
async def test_pasif_belgeler_aramada_donmez(oturum: AsyncSession) -> None:
    pasif = Belge(
        baslik="Pasif Yönetmelik Testi",
        tur=BelgeTur.yonetmelik,
        surum=1,
        aktif_mi=False,
        indeks_durumu=IndeksDurumu.hazir,
        dosya_adi="pasif.txt",
        mime_turu="text/plain",
        boyut_bayt=10,
        sha256="a" * 64,
        depolama_yolu="pasif.txt",
    )
    oturum.add(pasif)
    await oturum.flush()
    oturum.add(
        BelgeParcasi(
            belge_id=pasif.id,
            sira=1,
            metin="Kuantum ışınlanma laboratuvarı kuralları.",
            madde="Madde 99",
            sayfa="1",
        )
    )
    await oturum.flush()

    sonuclar = await anahtar_kelime_ara(oturum, "kuantum ışınlanma laboratuvarı")
    assert all(s.belge_id != pasif.id for s in sonuclar)
