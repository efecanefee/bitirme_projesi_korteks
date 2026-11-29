"""FOG-02..05 (asistan doğruluğu ve yanıt hızı) değerlendirme testleri."""

import pytest
import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.degerlendirme import (
    ALTIN_SORULAR,
    HEDEF_ORTALAMA_MS,
    HEDEF_P95_MS,
    degerlendir,
)
from app.models import Belge, BelgeParcasi
from app.models.belge import EMBEDDING_BOYUTU
from app.rag import gomucu
from tests.conftest import entegrasyon


class SemantikTestGomucu:
    """Soruları ve belge parçalarını Türkçe kavramlarına göre 1024 boyutlu birim vektöre gömer."""

    boyut = EMBEDDING_BOYUTU

    _KAVRAMLAR: tuple[tuple[str, ...], ...] = (
        ("mazeret", "sağlık", "rapor", "vefat", "dilekçe", "5 iş günü"),
        ("devam", "%70", "yoklama"),
        ("geçme", "başarılı", "60", "ağırlık", "dönem sonu"),
        ("bütünleme", "yerine geçer"),
        ("15 dakika", "kimlik kartı", "salonuna öğrenci alınmaz"),
        ("ocak 2027", "4–17 ocak", "25–31 ocak", "yarıyıl sonu"),
        ("şubat 2027", "ders kayıtları", "danışman onayları"),
        ("mat301", "olasılık", "hipotez"),
    )

    async def gom(self, metinler: list[str]) -> list[list[float]]:
        sonuc: list[list[float]] = []
        for m in metinler:
            k = m.replace("I", "ı").replace("İ", "i").lower()
            v = [0.0] * self.boyut
            for i, kelimeler in enumerate(self._KAVRAMLAR):
                eslesme = sum(1 for kelime in kelimeler if kelime in k)
                if eslesme > 0:
                    v[i] = float(eslesme)
            norm = sum(x * x for x in v) ** 0.5
            if norm > 0:
                v = [x / norm for x in v]
            else:
                v[len(self._KAVRAMLAR)] = 1.0
            sonuc.append(v)
        return sonuc


@entegrasyon
@pytest.mark.usefixtures("demo")
async def test_gomucu_takilip_fog_02_05_dogruluk_ve_hiz_testi(
    oturum: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "gomucu", "tests.test_degerlendirme:SemantikTestGomucu")
    gomucu.gomucu_al.cache_clear()
    try:
        rapor = await degerlendir(oturum, sorular=ALTIN_SORULAR, yeniden_indeksle=True)

        # Aktif 5 demo belgesi yeniden indekslenmiş ve 1024 boyutlu vektör yazılmış olmalı
        assert rapor.indekslenen_belge == 5
        eksik_vektor = await oturum.scalar(
            sa.select(sa.func.count())
            .select_from(BelgeParcasi)
            .join(Belge)
            .where(Belge.aktif_mi.is_(True), BelgeParcasi.embedding.is_(None))
        )
        assert eksik_vektor == 0

        # FOG-02: Yanıt hızı hedefleri (ortalama ≤ 5000 ms, p95 ≤ 8000 ms)
        assert rapor.ortalama_sure_ms <= HEDEF_ORTALAMA_MS
        assert rapor.p95_sure_ms <= HEDEF_P95_MS

        # FOG-03..05: Belge, deterministik araç, karma ve bulunamadı doğruluğu
        basarisizlar = [f"{s.soru.kod}: {s.aciklama}" for s in rapor.sonuclar if not s.basarili]
        assert not basarisizlar, f"Başarısız sorular: {basarisizlar}"
        assert rapor.kategori_dogrulugu("belge") == 1.0
        assert rapor.kategori_dogrulugu("arac") == 1.0
        assert rapor.kategori_dogrulugu("karma") == 1.0
        assert rapor.kategori_dogrulugu("bulunamadi") == 1.0
        assert rapor.genel_dogruluk == 1.0
        assert rapor.hedefler_saglandi is True
    finally:
        gomucu.gomucu_al.cache_clear()
