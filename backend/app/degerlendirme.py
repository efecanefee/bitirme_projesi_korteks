"""FOG-02..05 değerlendirmesi: gömücüyle indeksleme, asistan doğruluğu ve yanıt hızı ölçümü.

Ölçülen gereksinimler:
- FOG-02 (Yanıt hızı): Ortalama yanıt süresi ≤ 5000 ms (5 sn), p95 yanıt süresi ≤ 8000 ms (8 sn).
- FOG-03 (Belge/RAG doğruluğu): Yönetmelik, yönerge ve takvim sorularında doğru belge/madde kaynağı.
- FOG-04 (Deterministik araç doğruluğu): Final gerekli puan, kalan devamsızlık ve sınav/ödev hesabı.
- FOG-05 (Kapsam dışı / Bulunamadı): Bilinmeyen sorularda halüsinasyon yapmadan yönlendirme.

Çalıştırmak için:
    python -m app.degerlendirme
"""

import asyncio
import math
import sys
import time
from dataclasses import dataclass, field

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.asistan.arayuz import DersBilgisi
from app.asistan.baglam import SunucuBaglami
from app.asistan.fabrika import asistan_al
from app.db import get_engine, get_sessionmaker
from app.models import Belge, Kullanici
from app.models.enums import IndeksDurumu, Niyet
from app.rag.indeksleme import indeksle
from app.seed import DEMO_HESAPLARI
from app.services import ogrenci

HEDEF_ORTALAMA_MS = 5000.0
HEDEF_P95_MS = 8000.0
HEDEF_DOGRULUK = 0.85


@dataclass(frozen=True)
class DegerlendirmeSorusu:
    kod: str
    kategori: str  # "belge" | "arac" | "karma" | "bulunamadi"
    soru: str
    beklenen_niyet: Niyet
    ders_kodu: str | None = None
    beklenen_madde: str | None = None
    beklenen_kaynak_tipi: str | None = None
    beklenen_ifade: str | None = None


# Altın değerlendirme veri seti (FOG-02..05)
ALTIN_SORULAR: tuple[DegerlendirmeSorusu, ...] = (
    # --- FOG-03: Belge / RAG soruları ---
    DegerlendirmeSorusu(
        kod="B-01",
        kategori="belge",
        soru="Mazeret sınavına kimler girebilir, hangi durumlar haklı mazeret sayılır?",
        beklenen_niyet=Niyet.belge,
        beklenen_madde="Madde 24",
        beklenen_kaynak_tipi="belge",
        beklenen_ifade="Sağlık raporu",
    ),
    DegerlendirmeSorusu(
        kod="B-02",
        kategori="belge",
        soru="Mazeret sınavı başvurusu sınav tarihinden itibaren kaç iş günü içinde yapılır?",
        beklenen_niyet=Niyet.belge,
        beklenen_madde="Madde 24",
        beklenen_kaynak_tipi="belge",
        beklenen_ifade="5 iş günü",
    ),
    DegerlendirmeSorusu(
        kod="B-03",
        kategori="belge",
        soru="Yönetmelik kapsamında teorik derslerde devam zorunluluğu en az yüzde kaçtır?",
        beklenen_niyet=Niyet.belge,
        beklenen_madde="Madde 18",
        beklenen_kaynak_tipi="belge",
        beklenen_ifade="%70",
    ),
    DegerlendirmeSorusu(
        kod="B-04",
        kategori="belge",
        soru="Bir dersten başarılı sayılmak için dönem sonu geçme notu en az kaç olmalıdır?",
        beklenen_niyet=Niyet.belge,
        beklenen_madde="Madde 22",
        beklenen_kaynak_tipi="belge",
        beklenen_ifade="60",
    ),
    DegerlendirmeSorusu(
        kod="B-05",
        kategori="belge",
        soru="Bütünleme sınavına kimler girebilir ve bütünleme notu neyin yerine geçer?",
        beklenen_niyet=Niyet.belge,
        beklenen_madde="Madde 25",
        beklenen_kaynak_tipi="belge",
        beklenen_ifade="final notunun yerine",
    ),
    DegerlendirmeSorusu(
        kod="B-06",
        kategori="belge",
        soru=(
            "Sınav uygulama yönergesine göre sınava ilk 15 dakikadan sonra "
            "geç kalan öğrenci alınır mı?"
        ),
        beklenen_niyet=Niyet.belge,
        beklenen_madde="Madde 9",
        beklenen_kaynak_tipi="belge",
        beklenen_ifade="15 dakikasından sonra",
    ),
    DegerlendirmeSorusu(
        kod="B-07",
        kategori="belge",
        soru=(
            "2026-2027 güz dönemi yarıyıl sonu final ve bütünleme sınavları "
            "hangi tarihlerde yapılır?"
        ),
        beklenen_niyet=Niyet.belge,
        beklenen_kaynak_tipi="belge",
        beklenen_ifade="Ocak 2027",
    ),
    DegerlendirmeSorusu(
        kod="B-08",
        kategori="belge",
        soru="Bahar dönemi ders kayıtları ve danışman onayları hangi tarihlerde tamamlanır?",
        beklenen_niyet=Niyet.belge,
        beklenen_kaynak_tipi="belge",
        beklenen_ifade="Şubat 2027",
    ),
    # --- FOG-04: Deterministik araç / kişisel veri soruları ---
    DegerlendirmeSorusu(
        kod="A-01",
        kategori="arac",
        soru="Finalden kaç almam gerekiyor?",
        ders_kodu="MAT301",
        beklenen_niyet=Niyet.kisisel,
        beklenen_kaynak_tipi="arac",
        beklenen_ifade="finalden en az 68",
    ),
    DegerlendirmeSorusu(
        kod="A-02",
        kategori="arac",
        soru="BİL301 dersinden geçmek için finalden kaç almam lazım?",
        beklenen_niyet=Niyet.kisisel,
        beklenen_kaynak_tipi="arac",
        beklenen_ifade="finalden en az 86",
    ),
    DegerlendirmeSorusu(
        kod="A-03",
        kategori="arac",
        soru="BİL303 dersinde finalden kaç almam gerekiyor?",
        beklenen_niyet=Niyet.kisisel,
        beklenen_kaynak_tipi="arac",
        beklenen_ifade="finalden en az 66",
    ),
    DegerlendirmeSorusu(
        kod="A-04",
        kategori="arac",
        soru="Kaç devamsızlık hakkım kaldı?",
        beklenen_niyet=Niyet.kisisel,
        beklenen_kaynak_tipi="kisisel_veri",
        beklenen_ifade="devam hakkı",
    ),
    DegerlendirmeSorusu(
        kod="A-05",
        kategori="arac",
        soru="Bu hafta yaklaşan sınav veya ödev teslimim neyim var?",
        beklenen_niyet=Niyet.kisisel,
        beklenen_kaynak_tipi="arac",
        beklenen_ifade="Önümüzdeki 7 günde",
    ),
    DegerlendirmeSorusu(
        kod="A-06",
        kategori="arac",
        soru="BİL301 sınavım hangi salonda yapılacak?",
        beklenen_niyet=Niyet.kisisel,
        beklenen_kaynak_tipi="kisisel_veri",
        beklenen_ifade="Ayazağa D-301",
    ),
    # --- Karma sorular (Belge + Kişisel Veri) ---
    DegerlendirmeSorusu(
        kod="K-01",
        kategori="karma",
        soru="Final sınavına girme koşulu nedir, devam hakkım kaç kaldı?",
        beklenen_niyet=Niyet.karma,
        beklenen_madde="Madde 18",
        beklenen_kaynak_tipi="belge",
        beklenen_ifade="%70",
    ),
    DegerlendirmeSorusu(
        kod="K-02",
        kategori="karma",
        soru="Yönetmelikte geçme notu koşulu nedir ve MAT301 finalden kaç almam gerekiyor?",
        beklenen_niyet=Niyet.karma,
        beklenen_madde="Madde 22",
        beklenen_kaynak_tipi="arac",
        beklenen_ifade="finalden en az 68",
    ),
    # --- FOG-05: Kapsam dışı / Bulunamadı soruları ---
    DegerlendirmeSorusu(
        kod="D-01",
        kategori="bulunamadi",
        soru="Yemekhanede bugün öğle yemeğinde ne var?",
        beklenen_niyet=Niyet.bulunamadi,
    ),
    DegerlendirmeSorusu(
        kod="D-02",
        kategori="bulunamadi",
        soru="Kampüs otopark abonman ücreti aylık ne kadar?",
        beklenen_niyet=Niyet.bulunamadi,
    ),
    DegerlendirmeSorusu(
        kod="D-03",
        kategori="bulunamadi",
        soru="Üniversite yurt başvuruları ne zaman başlıyor ve ücreti kaç TL?",
        beklenen_niyet=Niyet.bulunamadi,
    ),
    DegerlendirmeSorusu(
        kod="D-04",
        kategori="bulunamadi",
        soru="Beylikdüzü kampüs servisi sabah saat kaçta kalkıyor?",
        beklenen_niyet=Niyet.bulunamadi,
    ),
)


@dataclass(frozen=True)
class SoruSonucu:
    soru: DegerlendirmeSorusu
    basarili: bool
    niyet: Niyet
    sure_ms: float
    aciklama: str


@dataclass
class DegerlendirmeRaporu:
    indekslenen_belge: int = 0
    sonuclar: list[SoruSonucu] = field(default_factory=list)

    @property
    def toplam(self) -> int:
        return len(self.sonuclar)

    @property
    def basarili_sayisi(self) -> int:
        return sum(1 for s in self.sonuclar if s.basarili)

    @property
    def genel_dogruluk(self) -> float:
        return 0.0 if not self.sonuclar else self.basarili_sayisi / len(self.sonuclar)

    def kategori_dogrulugu(self, kategori: str) -> float:
        alt = [s for s in self.sonuclar if s.soru.kategori == kategori]
        return 0.0 if not alt else sum(1 for s in alt if s.basarili) / len(alt)

    @property
    def ortalama_sure_ms(self) -> float:
        if not self.sonuclar:
            return 0.0
        return sum(s.sure_ms for s in self.sonuclar) / len(self.sonuclar)

    @property
    def p95_sure_ms(self) -> float:
        if not self.sonuclar:
            return 0.0
        sirali = sorted(s.sure_ms for s in self.sonuclar)
        indeks = max(0, min(len(sirali) - 1, math.ceil(0.95 * len(sirali)) - 1))
        return sirali[indeks]

    @property
    def hedefler_saglandi(self) -> bool:
        return (
            self.ortalama_sure_ms <= HEDEF_ORTALAMA_MS
            and self.p95_sure_ms <= HEDEF_P95_MS
            and self.genel_dogruluk >= HEDEF_DOGRULUK
            and self.kategori_dogrulugu("bulunamadi") == 1.0
        )


async def belgeleri_yeniden_indeksle(oturum: AsyncSession) -> int:
    """Aktif tüm belgeleri takılı gömücüyle (varsa embedding üreterek) yeniden indeksler."""
    from app import seed

    belge_idler = (
        await oturum.scalars(sa.select(Belge.id).where(Belge.aktif_mi.is_(True)).order_by(Belge.id))
    ).all()
    sayac = 0
    for belge_id in belge_idler:
        belge = await indeksle(oturum, belge_id)
        if belge is not None and belge.indeks_durumu == IndeksDurumu.hazir:
            sayac += 1
    if sayac == 0 and belge_idler:
        # Belge dosyaları geçici dizinde yoksa demo verisini yükleyip indeksle
        await seed.sifirla(oturum)
        await seed.yukle(oturum)
        sayac = int(
            await oturum.scalar(
                sa.select(sa.func.count())
                .select_from(Belge)
                .where(Belge.aktif_mi.is_(True), Belge.indeks_durumu == IndeksDurumu.hazir)
            )
            or 0
        )
    return sayac


def _dogrula(
    hedef: DegerlendirmeSorusu, niyet: Niyet, cevap: str, kaynaklar: list[dict[str, object]]
) -> tuple[bool, str]:
    if niyet != hedef.beklenen_niyet:
        return False, f"beklenen niyet={hedef.beklenen_niyet.value}, gelen={niyet.value}"
    if hedef.beklenen_niyet == Niyet.bulunamadi:
        if kaynaklar:
            return False, "bulunamadı yanıtında kaynak olmamalı"
        return True, "ok"
    if hedef.beklenen_kaynak_tipi and not any(
        k.get("tip") == hedef.beklenen_kaynak_tipi for k in kaynaklar
    ):
        return False, f"beklenen kaynak tipi '{hedef.beklenen_kaynak_tipi}' bulunamadı"
    if hedef.beklenen_madde and not any(k.get("madde") == hedef.beklenen_madde for k in kaynaklar):
        return False, f"beklenen madde '{hedef.beklenen_madde}' kaynaklarda yok"
    if hedef.beklenen_ifade and hedef.beklenen_ifade.lower() not in cevap.lower():
        return False, f"beklenen ifade '{hedef.beklenen_ifade}' yanıtta yok"
    return True, "ok"


async def degerlendir(
    oturum: AsyncSession,
    sorular: tuple[DegerlendirmeSorusu, ...] = ALTIN_SORULAR,
    yeniden_indeksle: bool = True,
) -> DegerlendirmeRaporu:
    """Aktif belgeleri indeksler, altın soruları sorar ve FOG-02..05 metriklerini hesaplar."""
    rapor = DegerlendirmeRaporu()
    if yeniden_indeksle:
        rapor.indekslenen_belge = await belgeleri_yeniden_indeksle(oturum)

    e_posta = DEMO_HESAPLARI["ogrenci"][0]
    kullanici = await oturum.scalar(sa.select(Kullanici).where(Kullanici.e_posta == e_posta))
    if kullanici is None:
        raise RuntimeError("Demo öğrencisi (deniz.yilmaz) bulunamadı; önce demo verisini yükleyin.")

    kayitlar = await ogrenci.aktif_kayitlar(oturum, kullanici.id)
    dersler = [DersBilgisi(x.ders.kod, x.ders.ad) for x in kayitlar]
    asistan = asistan_al()

    # Model/bağlantı ısınma çağrısı (warm-up)
    isinma_baglami = SunucuBaglami(oturum, kullanici, dersler, None)
    await asistan.yanitla("Mazeret sınavı nedir?", isinma_baglami)

    for s in sorular:
        baglam = SunucuBaglami(oturum, kullanici, dersler, s.ders_kodu)
        t0 = time.perf_counter()
        taslak = await asistan.yanitla(s.soru, baglam)
        sure_ms = (time.perf_counter() - t0) * 1000.0
        basarili, aciklama = _dogrula(s, taslak.niyet, taslak.cevap, taslak.kaynaklar)
        rapor.sonuclar.append(
            SoruSonucu(
                soru=s,
                basarili=basarili,
                niyet=taslak.niyet,
                sure_ms=round(sure_ms, 2),
                aciklama=aciklama,
            )
        )
    return rapor


async def _calistir() -> int:
    async with get_sessionmaker()() as oturum:
        r = await degerlendir(oturum, yeniden_indeksle=True)
    await get_engine().dispose()

    print(
        f"FOG-02..05 Değerlendirmesi "
        f"({r.toplam} soru, indekslenen aktif belge: {r.indekslenen_belge})"
    )
    print(
        f"  FOG-02 Hız       : ortalama={r.ortalama_sure_ms:.1f} ms "
        f"(hedef ≤ {HEDEF_ORTALAMA_MS:.0f} ms) | "
        f"p95={r.p95_sure_ms:.1f} ms (hedef ≤ {HEDEF_P95_MS:.0f} ms)"
    )
    print(f"  FOG-03 Belge/RAG : %{r.kategori_dogrulugu('belge') * 100:.1f}")
    print(f"  FOG-04 Araç/Hesap: %{r.kategori_dogrulugu('arac') * 100:.1f}")
    print(f"  Karma Sorular    : %{r.kategori_dogrulugu('karma') * 100:.1f}")
    print(f"  FOG-05 Bulunamadı: %{r.kategori_dogrulugu('bulunamadi') * 100:.1f}")
    print(f"  Genel Doğruluk   : %{r.genel_dogruluk * 100:.1f} ({r.basarili_sayisi}/{r.toplam})")

    for s in r.sonuclar:
        if not s.basarili:
            print(f"  [BAŞARISIZ] {s.soru.kod} ({s.soru.soru}): {s.aciklama}")
    return 0 if r.hedefler_saglandi else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(_calistir()))
