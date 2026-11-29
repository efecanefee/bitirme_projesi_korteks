"""Sentetik kaynak verisi (rapor B2: erişim izni yokken sahte veri servisi).

İçerik istemcinin sahte veri servisiyle (frontend/src/mocks/data.ts) aynıdır; tarihler "bugün"e
göre göreli üretilir, demo her gün canlı görünür. Kişi adları kurgusaldır.
"""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.models.enums import (
    DegerlendirmeTur,
    EtkinlikTur,
    KaynakSistem,
    SinavTuru,
    TakvimTur,
)

TZ = ZoneInfo("Europe/Istanbul")
AKTIF_HAFTA = 9
TOPLAM_HAFTA = 14
DONEM = "2026–2027 Güz"

OBS, PUSULA, PSG = KaynakSistem.OBS, KaynakSistem.PUSULA, KaynakSistem.PSG

# Öğrenci numarası → (sınıf, bölüm, danışman)
OGRENCILER = {
    "2303022001": (3, "bolum:BM", "danisman:EA"),
    "2303022047": (3, "bolum:BM", "danisman:EA"),
}
DENIZ, ECE = "2303022001", "2303022047"


@dataclass(frozen=True)
class Saat:
    """Üretim anı; tüm göreli tarihler buradan türetilir."""

    simdi: datetime

    @property
    def bugun(self) -> date:
        return self.simdi.astimezone(TZ).date()

    def g(self, gun: int, saat: str = "10:00") -> datetime:
        """Bugünden `gun` gün sonra (eksiyse önce), yerel saatle."""
        return datetime.combine(self.bugun + timedelta(days=gun), saat_(saat), tzinfo=TZ)

    def donem_baslangici(self) -> date:
        """Aktif hafta AKTIF_HAFTA olacak şekilde 1. haftanın pazartesisi."""
        pazartesi = self.bugun - timedelta(days=self.bugun.isoweekday() - 1)
        return pazartesi - timedelta(weeks=AKTIF_HAFTA - 1)


def saat_(s: str) -> time:
    h, m = (int(x) for x in s.split(":"))
    return time(h, m)


_AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül",
          "Ekim", "Kasım", "Aralık"]  # fmt: skip


def gun_ay(d: datetime) -> str:
    return f"{d.day} {_AYLAR[d.month - 1]}"


# ---------- OBS ----------

# (kod, ad, kredi, öğretim elemanı, OBS ders programı [(gün, başlangıç, bitiş, yer)])
DERSLER: list[tuple[str, str, int, str, list[tuple[int, str, str, str]]]] = [
    ("BİL301", "Algoritma Analizi", 4, "Prof. Dr. Murat Şen", [(1, "10:00", "11:50", "Ayazağa D-301")]),
    ("BİL303", "Veritabanı Sistemleri", 4, "Dr. Öğr. Üyesi Elif Arslan", [(3, "09:00", "10:50", "Ayazağa B-204")]),
    ("BİL305", "İşletim Sistemleri", 4, "Doç. Dr. Kerem Öz", []),  # sanal sınıf: Pusula
    ("BİL307", "Yazılım Mühendisliği", 3, "Dr. Öğr. Üyesi Can Demir",
     [(3, "14:00", "15:50", "Ayazağa A-112"), (4, "09:00", "09:50", "Ayazağa A-112")]),
    ("MAT301", "Olasılık ve İstatistik", 3, "Dr. Öğr. Üyesi Selin Aydın", [(2, "13:00", "14:50", "Ayazağa C-105")]),
]  # fmt: skip

# Pusula sanal sınıf oturumları: (ders kodu, gün, başlangıç, bitiş)
SANAL_SINIFLAR = [("BİL305", 3, "11:00", "12:50")]

# (ders kodu, tür, başlık, ağırlık, puan, (gün, saat) | None)
DEGERLENDIRMELER: list[tuple[str, DegerlendirmeTur, str, float, float | None, tuple[int, str] | None]] = [
    ("BİL301", DegerlendirmeTur.vize, "Ara sınav", 0.3, None, (1, "10:00")),
    ("BİL301", DegerlendirmeTur.odev, "Ödev 1", 0.2, 85, (-12, "23:59")),
    ("BİL301", DegerlendirmeTur.final, "Final sınavı", 0.5, None, None),
    ("BİL303", DegerlendirmeTur.vize, "Ara sınav", 0.3, 64, (-8, "09:00")),
    ("BİL303", DegerlendirmeTur.odev, "Ödev 1", 0.1, 82, (-15, "23:59")),
    ("BİL303", DegerlendirmeTur.odev, "ER diyagramı ödevi", 0.1, None, (3, "23:59")),
    ("BİL303", DegerlendirmeTur.final, "Final sınavı", 0.5, None, None),
    ("BİL305", DegerlendirmeTur.vize, "Ara sınav", 0.4, 55, (-6, "13:00")),
    ("BİL305", DegerlendirmeTur.final, "Final sınavı", 0.6, None, None),
    ("BİL307", DegerlendirmeTur.vize, "Ara sınav", 0.3, 78, (-9, "14:00")),
    ("BİL307", DegerlendirmeTur.odev, "Dönem projesi", 0.3, None, (20, "23:59")),
    ("BİL307", DegerlendirmeTur.final, "Final sınavı", 0.4, None, None),
    ("MAT301", DegerlendirmeTur.vize, "Ara sınav", 0.4, 48, (-8, "13:00")),
    ("MAT301", DegerlendirmeTur.final, "Final sınavı", 0.6, None, None),
]  # fmt: skip

# İkinci öğrenci (veri yalıtımı testleri): yalnızca BİL303
ECE_NOTLARI: list[tuple[DegerlendirmeTur, str, float, float | None, tuple[int, str] | None]] = [
    (DegerlendirmeTur.vize, "Ara sınav", 0.3, 91, (-8, "09:00")),
    (DegerlendirmeTur.final, "Final sınavı", 0.5, None, None),
]

# Ders başına devamsızlık yapılan haftalar
YOKLAMA_DESENI = {"BİL301": [4], "BİL303": [2, 6], "BİL305": [], "BİL307": [5], "MAT301": [3, 5, 7]}

# Deniz'in geçmiş dönemleri: (dönem, [(kod, ad, kredi, AKTS, harf notu)])
GECMIS_DONEMLER: list[tuple[str, list[tuple[str, str, int, int, str]]]] = [
    ("2024–2025 Güz", [
        ("BİL101", "Bilgisayar Mühendisliğine Giriş", 3, 5, "AA"),
        ("BİL103", "Algoritma ve Programlama I", 4, 6, "BA"),
        ("MAT101", "Matematik I (Calculus I)", 4, 6, "CB"),
        ("FİZ101", "Fizik I", 4, 6, "BB"),
        ("TÜR101", "Türk Dili I", 2, 2, "AA"),
        ("İNG101", "İngilizce I", 3, 5, "CC"),
    ]),
    ("2024–2025 Bahar", [
        ("BİL102", "Algoritma ve Programlama II (OOP)", 4, 6, "AA"),
        ("BİL104", "Ayrık Matematik", 3, 5, "BA"),
        ("MAT102", "Matematik II (Calculus II)", 4, 6, "BB"),
        ("FİZ102", "Fizik II", 4, 6, "CB"),
        ("MAT104", "Lineer Cebir", 3, 5, "BB"),
        ("TÜR102", "Türk Dili II", 2, 2, "AA"),
    ]),
    ("2025–2026 Güz", [
        ("BİL201", "Veri Yapıları", 4, 6, "BA"),
        ("BİL203", "Sayısal Tasarım ve Mantık Devreleri", 4, 6, "BB"),
        ("BİL205", "Nesneye Yönelik Programlama", 3, 6, "AA"),
        ("MAT201", "Diferansiyel Denklemler", 4, 6, "CC"),
        ("ATA201", "Atatürk İlkeleri ve İnkılap Tarihi I", 2, 2, "AA"),
        ("SEÇ201", "Web Teknolojilerine Giriş", 3, 4, "BB"),
    ]),
    ("2025–2026 Bahar", [
        ("BİL202", "Bilgisayar Mimarisi ve Organizasyonu", 4, 6, "BB"),
        ("BİL204", "Biçimsel Diller ve Otomata Teorisi", 3, 6, "BA"),
        ("BİL206", "Programlama Dilleri Prensipleri", 3, 6, "BB"),
        ("BİL208", "Sayısal Yöntemler", 3, 5, "CB"),
        ("ATA202", "Atatürk İlkeleri ve İnkılap Tarihi II", 2, 2, "AA"),
        ("SEÇ202", "Kullanıcı Arayüzü Tasarımı", 3, 5, "AA"),
    ]),
]  # fmt: skip


def takvim_olaylari(s: Saat) -> list[tuple[TakvimTur, str, int, int]]:
    """(tür, başlık, başlangıç günü, bitiş günü) — gün 0: 1. haftanın pazartesisi.

    Dönem 28 Eylül 2026'da başladığında arayüzdeki akademik takvimle aynı tarihleri verir.
    """
    mazeret = (s.g(6).date() - s.donem_baslangici()).days
    return [
        (TakvimTur.ders_kaydi, "Güz Yarıyılı Ders Kayıtları ve Danışman Onayları", -7, -1),
        (TakvimTur.ders_baslangic, "Güz Yarıyılı Derslerinin Başlaması", 0, 0),
        (TakvimTur.ekle_birak, "Ders Ekleme – Bırakma (Ekle/Sil) Haftası", 7, 11),
        (TakvimTur.tatil, "29 Ekim Cumhuriyet Bayramı (Resmî Tatil)", 30, 31),
        (TakvimTur.ara_sinav, "Güz Yarıyılı Ara Sınavları (Vize Haftası)", 8 * 7, 10 * 7 - 3),
        (TakvimTur.mazeret, "Ara Sınav Mazeret Başvuruları Son Tarihi", mazeret, mazeret),
        (TakvimTur.ders_bitis, "Güz Yarıyılı Derslerinin Sona Ermesi", 14 * 7 - 4, 14 * 7 - 4),
        (TakvimTur.final, "Güz Yarıyılı Yarıyıl Sonu (Final) Sınavları", 14 * 7, 16 * 7 - 1),
        (TakvimTur.butunleme, "Güz Yarıyılı Bütünleme Sınavları", 17 * 7, 18 * 7 - 1),
    ]


# ---------- Pusula ----------

# (ders kodu, tür, başlık, (gün, saat), yer, açıklama)
PUSULA_ETKINLIKLERI: list[tuple[str, EtkinlikTur, str, tuple[int, str], str | None, str | None]] = [
    ("BİL303", EtkinlikTur.odev, "ER diyagramı ödevi teslimi", (3, "23:59"), "PDF yükleme", None),
    ("MAT301", EtkinlikTur.odev, "Problem seti 3", (5, "23:59"), "Pusula ödev alanı", None),
    ("BİL305", EtkinlikTur.odev, "Süreç zamanlama simülasyonu", (10, "23:59"), "Kod + rapor", None),
    ("BİL307", EtkinlikTur.odev, "Dönem projesi teslimi", (20, "23:59"), "GitHub bağlantısı", None),
    ("MAT301", EtkinlikTur.materyal, f"Hafta {AKTIF_HAFTA - 1} ders notları.pdf", (-4, "16:20"), None, None),
    ("MAT301", EtkinlikTur.sanal_sinif, f"Sanal sınıf kaydı · Hafta {AKTIF_HAFTA - 2}", (-9, "13:00"), None, "96 dk · İzlenmedi"),
    ("BİL305", EtkinlikTur.sanal_sinif, f"Sanal sınıf kaydı · Hafta {AKTIF_HAFTA - 1}", (-7, "11:00"), None, "104 dk · İzlendi"),
    ("BİL303", EtkinlikTur.materyal, "Normalizasyon sunumu.pdf", (-2, "10:00"), None, None),
    ("BİL301", EtkinlikTur.materyal, "Dinamik programlama örnekleri.pdf", (-3, "12:00"), None, None),
]  # fmt: skip

# ---------- PSG ----------

# (ders kodu, sınav türü, başlık, (gün, saat), salon, süre_dk)
PSG_SINAVLARI: list[tuple[str, SinavTuru, str, tuple[int, str], str, int]] = [
    ("BİL301", SinavTuru.vize, "Algoritma Analizi ara sınavı", (1, "10:00"), "Ayazağa D-301", 75),
    ("BİL307", SinavTuru.kisa_sinav, "Yazılım Mühendisliği kısa sınavı", (6, "14:00"), "Ayazağa A-112", 30),
    ("BİL303", SinavTuru.vize, "Veritabanı Sistemleri ara sınavı", (-8, "09:00"), "Ayazağa B-204", 90),
    ("MAT301", SinavTuru.vize, "Olasılık ve İstatistik ara sınavı", (-8, "13:00"), "Ayazağa C-105", 90),
]  # fmt: skip


# Bilgisayar Mühendisliği 8 yarıyıllık ders planı (OBS AKTS bilgi paketi; 240 AKTS).
# (kod, ad, zorunlu mu, teorik, uygulama, kredi, akts). 1–5. yarıyıllar Deniz'in aldığı
# derslerle aynı kodları kullanır; durum DERS_KAYDI'ndan çıkar.
MUFREDAT: dict[int, list[tuple[str, str, bool, int, int, int, int]]] = {
    1: [
        ("BİL101", "Bilgisayar Mühendisliğine Giriş", True, 3, 0, 3, 5),
        ("BİL103", "Algoritma ve Programlama I", True, 3, 2, 4, 6),
        ("MAT101", "Matematik I (Calculus I)", True, 4, 0, 4, 6),
        ("FİZ101", "Fizik I", True, 3, 2, 4, 6),
        ("TÜR101", "Türk Dili I", True, 2, 0, 2, 2),
        ("İNG101", "İngilizce I", True, 3, 0, 3, 5),
    ],
    2: [
        ("BİL102", "Algoritma ve Programlama II (OOP)", True, 3, 2, 4, 6),
        ("BİL104", "Ayrık Matematik", True, 3, 0, 3, 5),
        ("MAT102", "Matematik II (Calculus II)", True, 4, 0, 4, 6),
        ("FİZ102", "Fizik II", True, 3, 2, 4, 6),
        ("MAT104", "Lineer Cebir", True, 3, 0, 3, 5),
        ("TÜR102", "Türk Dili II", True, 2, 0, 2, 2),
    ],
    3: [
        ("BİL201", "Veri Yapıları", True, 3, 2, 4, 6),
        ("BİL203", "Sayısal Tasarım ve Mantık Devreleri", True, 3, 2, 4, 6),
        ("BİL205", "Nesneye Yönelik Programlama", True, 3, 0, 3, 6),
        ("MAT201", "Diferansiyel Denklemler", True, 4, 0, 4, 6),
        ("ATA201", "Atatürk İlkeleri ve İnkılap Tarihi I", True, 2, 0, 2, 2),
        ("SEÇ201", "Web Teknolojilerine Giriş", False, 3, 0, 3, 4),
    ],
    4: [
        ("BİL202", "Bilgisayar Mimarisi ve Organizasyonu", True, 3, 2, 4, 6),
        ("BİL204", "Biçimsel Diller ve Otomata Teorisi", True, 3, 0, 3, 6),
        ("BİL206", "Programlama Dilleri Prensipleri", True, 3, 0, 3, 6),
        ("BİL208", "Sayısal Yöntemler", True, 3, 0, 3, 5),
        ("ATA202", "Atatürk İlkeleri ve İnkılap Tarihi II", True, 2, 0, 2, 2),
        ("SEÇ202", "Kullanıcı Arayüzü Tasarımı", False, 3, 0, 3, 5),
    ],
    5: [
        ("BİL301", "Algoritma Analizi", True, 3, 2, 4, 6),
        ("BİL303", "Veritabanı Sistemleri", True, 3, 2, 4, 6),
        ("BİL305", "İşletim Sistemleri", True, 3, 2, 4, 6),
        ("BİL307", "Yazılım Mühendisliği", True, 3, 0, 3, 6),
        ("MAT301", "Olasılık ve İstatistik", True, 3, 0, 3, 6),
    ],
    6: [
        ("BİL302", "Bilgisayar Ağları", True, 3, 2, 4, 6),
        ("BİL304", "Yapay Zekâ ve Makine Öğrenmesi", True, 3, 2, 4, 6),
        ("BİL306", "Mikroişlemciler ve Gömülü Sistemler", True, 3, 2, 4, 6),
        ("BİL308", "Bilgi Güvenliği ve Kriptografi", True, 3, 0, 3, 6),
        ("SEÇ302", "Bulut Bilişim Mimarileri", False, 3, 0, 3, 6),
    ],
    7: [
        ("BİL401", "Tasarım Projesi (Bitirme Öncesi)", True, 1, 4, 3, 8),
        ("BİL403", "Derleyici Tasarımı", True, 3, 0, 3, 6),
        ("BİL405", "Yazılım Kalite Güvencesi ve Testi", False, 3, 0, 3, 5),
        ("BİL407", "Doğal Dil İşleme ve Büyük Dil Modelleri", False, 3, 0, 3, 5),
        ("STJ401", "Yaz Stajı I (20 İş Günü)", True, 0, 0, 0, 6),
    ],
    8: [
        ("BİL402", "Bitirme Projesi", True, 1, 6, 4, 10),
        ("BİL404", "Mühendislik Etiği ve Hukuku", True, 2, 0, 2, 4),
        ("SEÇ402", "Dağıtık Sistemler", False, 3, 0, 3, 5),
        ("SEÇ404", "Derin Öğrenme Uygulamaları", False, 3, 0, 3, 5),
        ("STJ402", "Yaz Stajı II (20 İş Günü)", True, 0, 0, 0, 6),
    ],
}  # fmt: skip
