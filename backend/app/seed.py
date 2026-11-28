"""Demo verisi: istemcideki sahte veri servisiyle (frontend/src/mocks/data.ts) aynı içerik.

Tarihler "bugün"e göre göreli üretilir; demo her gün canlı görünür. Kişi adları kurgusaldır.

    python -m app.seed             # veritabanı boşsa yükler, doluysa dokunmaz
    python -m app.seed --sifirla   # tüm tabloları boşaltıp yeniden yükler (yalnızca geliştirme!)
"""

import argparse
import asyncio
import hashlib
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import sifre_ozeti
from app.db import get_engine, get_sessionmaker
from app.models import (
    AkademikDonem,
    AkademikTakvimOlayi,
    Base,
    Belge,
    BelgeParcasi,
    Bolum,
    CevaplanamayanSoru,
    Danisman,
    Degerlendirme,
    Ders,
    DersKaydi,
    DersOturumu,
    Devamsizlik,
    Duyuru,
    DuyuruOkundu,
    Etkinlik,
    Kullanici,
    SenkronLog,
)
from app.models.enums import (
    BelgeTur,
    DegerlendirmeTur,
    DersKaydiDurum,
    DevamDurum,
    EtkinlikTur,
    IndeksDurumu,
    KaynakSistem,
    Rol,
    SenkronDurum,
    TakvimTur,
)

TZ = ZoneInfo("Europe/Istanbul")
AKTIF_HAFTA = 9
DONEM = "2026–2027 Güz"

OBS, PUSULA, PSG = KaynakSistem.OBS, KaynakSistem.PUSULA, KaynakSistem.PSG

DEMO_HESAPLARI = {
    "ogrenci": ("deniz.yilmaz@ogr.beykent.edu.tr", "korteks123"),
    "ogrenci2": ("ece.kaya@ogr.beykent.edu.tr", "korteks123"),
    "yonetici": ("yonetici@beykent.edu.tr", "yonetici123"),
}


@dataclass(frozen=True)
class Saat:
    """Tohumlama anı; tüm göreli tarihler buradan türetilir."""

    simdi: datetime

    @property
    def bugun(self) -> date:
        return self.simdi.astimezone(TZ).date()

    def g(self, gun: int, saat: str = "10:00") -> datetime:
        """Bugünden `gun` gün sonra (eksiyse önce), yerel saatle."""
        h, m = (int(x) for x in saat.split(":"))
        return datetime.combine(self.bugun + timedelta(days=gun), time(h, m), tzinfo=TZ)

    def donem_baslangici(self) -> date:
        pazartesi = self.bugun - timedelta(days=self.bugun.isoweekday() - 1)
        return pazartesi - timedelta(weeks=AKTIF_HAFTA - 1)

    def son_senkron(self, sistem: KaynakSistem) -> datetime:
        dakika = {OBS: 23, PUSULA: 26, PSG: 88}[sistem]
        return self.simdi - timedelta(minutes=dakika)


def _t(s: str) -> time:
    h, m = (int(x) for x in s.split(":"))
    return time(h, m)


# (kod, ad, kredi, öğretim elemanı, program[(gün, başlangıç, bitiş, yer, kaynak)])
DERSLER: list[tuple[str, str, int, str, list[tuple[int, str, str, str, KaynakSistem]]]] = [
    ("BİL301", "Algoritma Analizi", 4, "Prof. Dr. Murat Şen",
     [(1, "10:00", "11:50", "Ayazağa D-301", OBS)]),
    ("BİL303", "Veritabanı Sistemleri", 4, "Dr. Öğr. Üyesi Elif Arslan",
     [(3, "09:00", "10:50", "Ayazağa B-204", OBS)]),
    ("BİL305", "İşletim Sistemleri", 4, "Doç. Dr. Kerem Öz",
     [(3, "11:00", "12:50", "Sanal sınıf", PUSULA)]),
    ("BİL307", "Yazılım Mühendisliği", 3, "Dr. Öğr. Üyesi Can Demir",
     [(3, "14:00", "15:50", "Ayazağa A-112", OBS), (4, "09:00", "09:50", "Ayazağa A-112", OBS)]),
    ("MAT301", "Olasılık ve İstatistik", 3, "Dr. Öğr. Üyesi Selin Aydın",
     [(2, "13:00", "14:50", "Ayazağa C-105", OBS)]),
]  # fmt: skip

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

# Ders başına devamsızlık yapılan haftalar
YOKLAMA_DESENI = {"BİL301": [4], "BİL303": [2, 6], "BİL305": [], "BİL307": [5], "MAT301": [3, 5, 7]}

# (ders kodu, tür, başlık, (gün, saat), yer, süre_dk, açıklama, kaynak)
ETKINLIKLER: list[tuple[str, EtkinlikTur, str, tuple[int, str], str | None, int | None, str | None, KaynakSistem]] = [
    ("BİL301", EtkinlikTur.sinav, "Algoritma Analizi ara sınavı", (1, "10:00"), "Ayazağa D-301", 75, None, PSG),
    ("BİL303", EtkinlikTur.odev, "ER diyagramı ödevi teslimi", (3, "23:59"), "PDF yükleme", None, None, PUSULA),
    ("MAT301", EtkinlikTur.odev, "Problem seti 3", (5, "23:59"), "Pusula ödev alanı", None, None, PUSULA),
    ("BİL307", EtkinlikTur.sinav, "Yazılım Mühendisliği kısa sınavı", (6, "14:00"), "Ayazağa A-112", 30, None, PSG),
    ("BİL305", EtkinlikTur.odev, "Süreç zamanlama simülasyonu", (10, "23:59"), "Kod + rapor", None, None, PUSULA),
    ("BİL307", EtkinlikTur.odev, "Dönem projesi teslimi", (20, "23:59"), "GitHub bağlantısı", None, None, PUSULA),
    ("BİL303", EtkinlikTur.sinav, "Veritabanı Sistemleri ara sınavı", (-8, "09:00"), "Ayazağa B-204", 90, None, PSG),
    ("MAT301", EtkinlikTur.sinav, "Olasılık ve İstatistik ara sınavı", (-8, "13:00"), "Ayazağa C-105", 90, None, PSG),
    ("MAT301", EtkinlikTur.materyal, f"Hafta {AKTIF_HAFTA - 1} ders notları.pdf", (-4, "16:20"), None, None, None, PUSULA),
    ("MAT301", EtkinlikTur.sanal_sinif, f"Sanal sınıf kaydı · Hafta {AKTIF_HAFTA - 2}", (-9, "13:00"), None, None, "96 dk · İzlenmedi", PUSULA),
    ("BİL305", EtkinlikTur.sanal_sinif, f"Sanal sınıf kaydı · Hafta {AKTIF_HAFTA - 1}", (-7, "11:00"), None, None, "104 dk · İzlendi", PUSULA),
    ("BİL303", EtkinlikTur.materyal, "Normalizasyon sunumu.pdf", (-2, "10:00"), None, None, None, PUSULA),
    ("BİL301", EtkinlikTur.materyal, "Dinamik programlama örnekleri.pdf", (-3, "12:00"), None, None, None, PUSULA),
]  # fmt: skip

_AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül",
          "Ekim", "Kasım", "Aralık"]  # fmt: skip


def _gun_ay(d: datetime) -> str:
    return f"{d.day} {_AYLAR[d.month - 1]}"


async def bos_mu(session: AsyncSession) -> bool:
    return (await session.scalar(sa.select(sa.func.count()).select_from(Kullanici))) == 0


async def sifirla(session: AsyncSession) -> None:
    tablolar = ", ".join(t.name for t in Base.metadata.sorted_tables)
    await session.execute(sa.text(f"TRUNCATE {tablolar} RESTART IDENTITY CASCADE"))


async def yukle(session: AsyncSession, simdi: datetime | None = None) -> None:
    s = Saat(simdi or datetime.now(UTC))
    son = s.son_senkron

    # ---------- Bölüm ve danışman (OBS) ----------
    bolum = Bolum(
        ad="Bilgisayar Mühendisliği",
        program="Bilgisayar Mühendisliği (Türkçe)",
        fakulte="Mühendislik-Mimarlık Fakültesi",
        yerleske="Ayazağa – Maslak Yerleşkesi",
        kaynak_sistem=OBS,
        dis_kimlik="bolum:BM",
        son_senkron=son(OBS),
    )
    # Kurgusal kişi; gerçek bir öğretim elemanının bilgisi kullanılmaz
    danisman = Danisman(
        bolum=bolum,
        unvan="Dr. Öğr. Üyesi",
        ad_soyad="Elif Arslan",
        e_posta="elif.arslan@beykent.edu.tr",
        ofis="Ayazağa Yerleşkesi, B Blok Kat: 3, Oda: B-314",
        gorusme_saatleri="Salı 14:00–16:00 · Perşembe 10:00–12:00",
        kaynak_sistem=OBS,
        dis_kimlik="danisman:EA",
        son_senkron=son(OBS),
    )
    session.add_all([bolum, danisman])

    # ---------- Kullanıcılar ----------
    deniz = Kullanici(
        e_posta=DEMO_HESAPLARI["ogrenci"][0], sifre_ozeti=sifre_ozeti(DEMO_HESAPLARI["ogrenci"][1]),
        ad_soyad="Deniz Yılmaz", rol=Rol.ogrenci, ogrenci_no="2303022001",
        bolum=bolum, danisman=danisman, sinif=3,
    )  # fmt: skip
    # Veri yalıtımı testleri (FG-10) için ikinci öğrenci
    ece = Kullanici(
        e_posta=DEMO_HESAPLARI["ogrenci2"][0], sifre_ozeti=sifre_ozeti(DEMO_HESAPLARI["ogrenci2"][1]),
        ad_soyad="Ece Kaya", rol=Rol.ogrenci, ogrenci_no="2303022047",
        bolum=bolum, danisman=danisman, sinif=3,
    )  # fmt: skip
    yonetici = Kullanici(
        e_posta=DEMO_HESAPLARI["yonetici"][0],
        sifre_ozeti=sifre_ozeti(DEMO_HESAPLARI["yonetici"][1]),
        ad_soyad="Sistem Yöneticisi", rol=Rol.yonetici,
    )  # fmt: skip
    session.add_all([deniz, ece, yonetici])

    # ---------- Akademik dönemler ve takvim (OBS, FG-02) ----------
    await _akademik_takvim(session, s)

    # ---------- Dersler ve program (OBS) ----------
    dersler: dict[str, Ders] = {}
    for kod, ad, kredi, hoca, program in DERSLER:
        d = Ders(
            kod=kod, ad=ad, kredi=kredi, akts=6, donem=DONEM, ogretim_elemani=hoca,
            devam_siniri=4, gecme_notu=60, final_alt_siniri=None,
            kaynak_sistem=OBS, dis_kimlik=f"ders:{kod}:{DONEM}", son_senkron=son(OBS),
        )  # fmt: skip
        for i, (gun, bas, bit, yer, kaynak) in enumerate(program):
            d.oturumlar.append(
                DersOturumu(
                    gun=gun,
                    baslangic=_t(bas),
                    bitis=_t(bit),
                    yer=yer,
                    kaynak_sistem=kaynak,
                    dis_kimlik=f"oturum:{kod}:{i}",
                    son_senkron=son(kaynak),
                )  # fmt: skip
            )
        dersler[kod] = d
    session.add_all(dersler.values())

    # ---------- Ders kayıtları, notlar, devam ----------
    kayitlar: dict[str, DersKaydi] = {}
    for kod, d in dersler.items():
        k = DersKaydi(
            ders=d, ogrenci_id=0, durum=DersKaydiDurum.devam, harf_notu=None,
            kaynak_sistem=OBS, dis_kimlik=f"kayit:2303022001:{kod}", son_senkron=son(OBS),
        )  # fmt: skip
        kayitlar[kod] = k
    await session.flush()  # kullanıcı kimlikleri
    for k in kayitlar.values():
        k.ogrenci_id = deniz.id
    session.add_all(kayitlar.values())

    for i, (kod, tur, baslik, agirlik, puan, ne_zaman) in enumerate(DEGERLENDIRMELER):
        kayitlar[kod].degerlendirmeler.append(
            Degerlendirme(
                tur=tur,
                baslik=baslik,
                agirlik=agirlik,
                puan=puan,
                tarih=s.g(*ne_zaman) if ne_zaman else None,
                kaynak_sistem=OBS,
                dis_kimlik=f"not:2303022001:{i}",
                son_senkron=son(OBS),
            )  # fmt: skip
        )

    baslangic = s.donem_baslangici()
    for kod, k in kayitlar.items():
        gun = DERSLER[[x[0] for x in DERSLER].index(kod)][4][0][0]
        for hafta in range(1, AKTIF_HAFTA):
            tarih = baslangic + timedelta(weeks=hafta - 1, days=gun - 1)
            katilmadi = hafta in YOKLAMA_DESENI[kod]
            k.devamsizliklar.append(
                Devamsizlik(
                    hafta=hafta,
                    tarih=tarih,
                    durum=DevamDurum.katilmadi if katilmadi else DevamDurum.katildi,
                    kaynak_sistem=OBS,
                    dis_kimlik=f"yoklama:2303022001:{kod}:{hafta}",
                    son_senkron=son(OBS),
                )  # fmt: skip
            )

    # Geçmiş dönemler (transkript, GNO)
    for donem_ad, dersler_ in GECMIS_DONEMLER:
        for kod, ad, kredi, akts, harf in dersler_:
            d = Ders(
                kod=kod,
                ad=ad,
                kredi=kredi,
                akts=akts,
                donem=donem_ad,
                ogretim_elemani="Belirtilmemiş",
                devam_siniri=4,
                gecme_notu=60,
                kaynak_sistem=OBS,
                dis_kimlik=f"ders:{kod}:{donem_ad}",
                son_senkron=son(OBS),
            )
            session.add(
                DersKaydi(
                    ders=d,
                    ogrenci_id=deniz.id,
                    durum=DersKaydiDurum.gecti,
                    harf_notu=harf,
                    kaynak_sistem=OBS,
                    dis_kimlik=f"kayit:2303022001:{kod}",
                    son_senkron=son(OBS),
                )
            )

    # İkinci öğrenci: yalnızca BİL303, farklı notlarla
    ece_kayit = DersKaydi(
        ders=dersler["BİL303"], ogrenci_id=ece.id, durum=DersKaydiDurum.devam,
        kaynak_sistem=OBS, dis_kimlik="kayit:2303022047:BİL303", son_senkron=son(OBS),
    )  # fmt: skip
    ece_kayit.degerlendirmeler.extend(
        [
            Degerlendirme(
                tur=DegerlendirmeTur.vize, baslik="Ara sınav", agirlik=0.3, puan=91,
                tarih=s.g(-8, "09:00"), kaynak_sistem=OBS, dis_kimlik="not:2303022047:0",
                son_senkron=son(OBS),
            ),
            Degerlendirme(
                tur=DegerlendirmeTur.final, baslik="Final sınavı", agirlik=0.5, puan=None,
                tarih=None, kaynak_sistem=OBS, dis_kimlik="not:2303022047:1", son_senkron=son(OBS),
            ),
        ]
    )  # fmt: skip
    session.add(ece_kayit)

    # ---------- Etkinlikler (PSG sınavları, Pusula ödev/materyal) ----------
    for i, (kod, e_tur, e_baslik, e_zaman, e_yer, sure, aciklama, kaynak) in enumerate(ETKINLIKLER):
        session.add(
            Etkinlik(
                ders=dersler[kod],
                tur=e_tur,
                baslik=e_baslik,
                tarih=s.g(*e_zaman),
                yer=e_yer,
                sure_dk=sure,
                aciklama=aciklama,
                kaynak_sistem=kaynak,
                dis_kimlik=f"etkinlik:{i}",
                son_senkron=son(kaynak),
            )  # fmt: skip
        )

    # ---------- Duyurular ----------
    duyurular = [
        Duyuru(baslik="Mazeret sınavı başvuruları başladı",
               ozet=f"Başvurular {_gun_ay(s.g(6))} tarihine kadar dilekçeyle yapılır.",
               yayinlayan="Öğrenci İşleri", tarih=s.g(-1, "09:30"), ders=None,
               kaynak_sistem=PUSULA, dis_kimlik="duyuru:901", son_senkron=son(PUSULA)),
        Duyuru(baslik="BİL301 sınav salonu değişti", ozet="Sınav D-301 salonunda yapılacaktır.",
               yayinlayan="Sınav Koordinatörlüğü", tarih=s.g(0, "10:12"), ders=dersler["BİL301"],
               kaynak_sistem=PSG, dis_kimlik="duyuru:902", son_senkron=son(PSG)),
        Duyuru(baslik="Bahar dönemi ders kaydı takvimi",
               ozet="Akademik takvim · Kayıtlar 2–6 Şubat 2027", yayinlayan="Öğrenci İşleri",
               tarih=s.g(-3, "14:00"), ders=None,
               kaynak_sistem=OBS, dis_kimlik="duyuru:903", son_senkron=son(OBS)),
        Duyuru(baslik="MAT301 problem seti 3 yayımlandı",
               ozet="Teslim bir hafta içinde Pusula üzerinden yapılır.",
               yayinlayan="Dr. Öğr. Üyesi Selin Aydın", tarih=s.g(-2, "17:45"),
               ders=dersler["MAT301"],
               kaynak_sistem=PUSULA, dis_kimlik="duyuru:904", son_senkron=son(PUSULA)),
        Duyuru(baslik="Kütüphane sınav dönemi çalışma saatleri",
               ozet="Ara sınav haftalarında kütüphane 24 saat açıktır.", yayinlayan="Kütüphane",
               tarih=s.g(-6, "11:00"), ders=None,
               kaynak_sistem=PUSULA, dis_kimlik="duyuru:905", son_senkron=son(PUSULA)),
    ]  # fmt: skip
    session.add_all(duyurular)
    await session.flush()
    session.add(DuyuruOkundu(kullanici_id=deniz.id, duyuru_id=duyurular[4].id))

    # ---------- RAG belgeleri ----------
    await _belgeler(session, s, dersler, yonetici)

    # ---------- Cevaplanamayan sorular ----------
    for soru, gun, benzerlik, tekrar, cozuldu in [
        ("Yaz okulunda başka üniversiteden ders alabilir miyim?", -2, 0.41, 7, False),
        ("Kampüs servis saatleri değişti mi?", -1, 0.22, 4, False),
        ("Çift anadal başvurusu için not ortalaması kaç olmalı?", -5, 0.53, 3, False),
        ("Staj defteri ne zaman teslim edilir?", -9, 0.48, 2, True),
    ]:
        session.add(
            CevaplanamayanSoru(
                soru=soru,
                normal_soru=normal_soru(soru),
                ilk_tarih=s.g(gun - 3),
                tarih=s.g(gun),
                en_yuksek_benzerlik=benzerlik,
                tekrar=tekrar,
                cozuldu=cozuldu,
            )  # fmt: skip
        )

    # ---------- Senkron günlüğü ----------
    for sistem in (OBS, PUSULA, PSG):
        for j in range(4):
            bitis = son(sistem) - timedelta(hours=j * 6)
            hatali = sistem == PSG and j == 1
            session.add(
                SenkronLog(
                    kaynak_sistem=sistem,
                    baslangic=bitis - timedelta(seconds=40),
                    bitis=bitis,
                    durum=SenkronDurum.hatali if hatali else SenkronDurum.basarili,
                    hata="Kaynak sistem zaman aşımı (30 sn). Son başarılı veri gösteriliyor."
                    if hatali
                    else None,
                    eklenen=0 if hatali else 3,
                    guncellenen=0 if hatali else 12,
                )  # fmt: skip
            )

    await session.commit()


def normal_soru(soru: str) -> str:
    """Tekrarları birleştirmek için: Türkçe küçük harf, tek boşluk, sondaki noktalama yok."""
    kucuk = soru.replace("I", "ı").replace("İ", "i").lower()
    return " ".join(kucuk.split()).rstrip("?!. ")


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


async def _akademik_takvim(session: AsyncSession, s: Saat) -> None:
    """Güncel dönem bugüne göre göreli (aktif hafta = AKTIF_HAFTA); geçmiş dönemler yaklaşık."""
    b = s.donem_baslangici()
    son = s.son_senkron(OBS)

    def gun(n: int) -> date:
        return b + timedelta(days=n)

    guncel = AkademikDonem(
        ad=DONEM,
        kisa_ad="Güz dönemi",
        baslangic=b,
        bitis=gun(18 * 7 - 1),
        toplam_hafta=14,
        kaynak_sistem=OBS,
        dis_kimlik=f"donem:{DONEM}",
        son_senkron=son,
    )
    # (tür, başlık, başlangıç günü, bitiş günü) — gün 0: 1. haftanın pazartesisi.
    # Dönem 28 Eylül 2026'da başladığında arayüzdeki akademik takvimle aynı tarihleri verir.
    mazeret = (s.g(6).date() - b).days
    olaylar = [
        (TakvimTur.ders_kaydi, "Güz Yarıyılı Ders Kayıtları ve Danışman Onayları", -7, -1),
        (TakvimTur.ders_baslangic, "Güz Yarıyılı Derslerinin Başlaması", 0, 0),
        (TakvimTur.ekle_birak, "Ders Ekleme – Bırakma (Ekle/Sil) Haftası", 7, 11),
        (TakvimTur.tatil, "29 Ekim Cumhuriyet Bayramı (Resmî Tatil)", 30, 31),
        (TakvimTur.ara_sinav, "Güz Yarıyılı Ara Sınavları (Vize Haftası)", 8 * 7, 10 * 7 - 3),
        (TakvimTur.mazeret, "Ara Sınav Mazeret Başvuruları Son Tarihi", mazeret, mazeret),
        (TakvimTur.ders_bitis, "Güz Yarıyılı Derslerinin Sona Ermesi", 14 * 7 - 4, 14 * 7 - 4),
        (TakvimTur.final, "Güz Yarıyılı Yarıyıl Sonu (Final) Sınavları", 14 * 7, 16 * 7 - 1),
        (TakvimTur.butunleme, "Güz Yarıyılı Bütünleme Sınavları", 17 * 7, 18 * 7 - 1),
    ]  # fmt: skip
    for i, (tur, baslik, bas, bit) in enumerate(olaylar):
        guncel.olaylar.append(
            AkademikTakvimOlayi(
                tur=tur,
                baslik=baslik,
                baslangic=gun(bas),
                bitis=gun(bit),
                kaynak_sistem=OBS,
                dis_kimlik=f"takvim:{DONEM}:{i}",
                son_senkron=son,
            )  # fmt: skip
        )
    session.add(guncel)

    # Geçmiş dönemler: güz = bir yıl önce aynı hafta, bahar = güzden 20 hafta sonra
    for i, (ad, _) in enumerate(reversed(GECMIS_DONEMLER)):
        yil_once = i // 2 + 1
        bahar = ad.endswith("Bahar")
        baslangic = b - timedelta(weeks=52 * yil_once) + timedelta(weeks=20 if bahar else 0)
        session.add(
            AkademikDonem(
                ad=ad,
                kisa_ad="Bahar dönemi" if bahar else "Güz dönemi",
                baslangic=baslangic,
                bitis=baslangic + timedelta(weeks=18),
                toplam_hafta=14,
                kaynak_sistem=OBS,
                dis_kimlik=f"donem:{ad}",
                son_senkron=son,
            )  # fmt: skip
        )


# (başlık, tür, sürüm, aktif, gün, parça sayısı, ders kodu)
BELGELER: list[tuple[str, BelgeTur, int, bool, int, str | None]] = [
    ("Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği", BelgeTur.yonetmelik, 2, False, -400, None),
    ("Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği", BelgeTur.yonetmelik, 3, True, -40, None),
    ("2026–2027 Akademik Takvim", BelgeTur.akademik_takvim, 1, True, -60, None),
    ("Sınav Uygulama Yönergesi", BelgeTur.sinav_yonergesi, 2, True, -35, None),
    ("MAT301 Ders İzlencesi", BelgeTur.izlence, 1, True, -55, "MAT301"),
    ("Mazeret Sınavı Duyurusu", BelgeTur.duyuru, 1, True, -1, None),
]  # fmt: skip


async def _belgeler(
    session: AsyncSession, s: Saat, dersler: dict[str, Ders], yonetici: Kullanici
) -> None:
    kayit: dict[str, Belge] = {}
    for baslik, tur, surum, aktif, gun, ders_kodu in BELGELER:
        ozet = hashlib.sha256(f"{baslik}:{surum}".encode()).hexdigest()
        b = Belge(
            baslik=baslik, tur=tur, surum=surum, aktif_mi=aktif, yukleme_tarihi=s.g(gun),
            ders_id=dersler[ders_kodu].id if ders_kodu else None,
            indeks_durumu=IndeksDurumu.hazir, dosya_adi=f"{tur.value}-v{surum}.pdf",
            mime_turu="application/pdf", boyut_bayt=0, sha256=ozet,
            depolama_yolu=f"demo/{ozet}.pdf", yukleyen_id=yonetici.id,
        )  # fmt: skip
        if aktif:
            kayit[baslik] = b
        session.add(b)

    yonetmelik = kayit["Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği"]
    takvim = kayit["2026–2027 Akademik Takvim"]
    yonerge = kayit["Sınav Uygulama Yönergesi"]
    mazeret = kayit["Mazeret Sınavı Duyurusu"]
    # Embedding boş: YZ modülü (Gomucu) hazır olunca yeniden indekslenir
    parcalar: list[tuple[Belge, str | None, str | None, str]] = [
        (yonetmelik, "Madde 24", "14", "Madde 24 – Haklı ve geçerli mazeret nedeniyle sınava giremeyen öğrenciye, mazeretinin ilgili yönetim kurulunca kabulü hâlinde mazeret sınavı hakkı verilir. Sağlık raporu, birinci derece yakının vefatı ve üniversiteyi resmî olarak temsil haklı mazeret sayılır. Başvuru sınav tarihinden itibaren 5 iş günü içinde belgeyle birlikte dilekçeyle yapılır."),
        (yonetmelik, "Madde 22", "13", "Madde 22 – Bir dersten başarılı sayılmak için dönem sonu notunun en az 60 olması gerekir. Dönem sonu notu ara sınav, ödev ve final notlarının izlencede belirtilen ağırlıklarla toplanmasıyla bulunur."),
        (yonetmelik, "Madde 25", "15", "Madde 25 – Final sınavına girme hakkı kazanıp dersten başarısız olan veya final sınavına girmeyen öğrenciler bütünleme sınavına girebilir. Bütünleme notu final notunun yerine geçer."),
        (yonetmelik, "Madde 18", "10", "Madde 18 – Öğrenciler teorik derslerin en az %70’ine devam etmek zorundadır. Devam koşulunu sağlamayan öğrenci o dersin final ve bütünleme sınavlarına giremez."),
        (takvim, None, "2", "Bahar dönemi ders kayıtları 2–6 Şubat 2027 tarihleri arasında OBS üzerinden yapılır; danışman onayları 9 Şubat 2027’ye kadar tamamlanır."),
        (takvim, None, "1", "Güz dönemi yarıyıl sonu (final) sınavları 4–17 Ocak 2027, bütünleme sınavları 25–31 Ocak 2027 tarihleri arasında yapılır."),
        (yonerge, "Madde 9", "4", "Madde 9 – Öğrenciler sınava öğrenci kimlik kartı ile girer. Sınavın ilk 15 dakikasından sonra sınav salonuna öğrenci alınmaz."),
        (mazeret, None, "1", f"Güz dönemi ara sınav mazeret başvuruları {_gun_ay(s.g(6))} tarihine kadar Öğrenci İşleri’ne dilekçeyle yapılır."),
    ]  # fmt: skip
    sira: dict[str, int] = {}
    for belge, madde, sayfa, metin in parcalar:
        sira[belge.baslik] = sira.get(belge.baslik, 0) + 1
        belge.parcalar.append(
            BelgeParcasi(sira=sira[belge.baslik], madde=madde, sayfa=sayfa, metin=metin)
        )


async def calistir(sifirla_mi: bool) -> str:
    async with get_sessionmaker()() as session:
        if sifirla_mi:
            await sifirla(session)
        elif not await bos_mu(session):
            return "Veritabanı dolu; demo verisi yüklenmedi (yeniden yüklemek için --sifirla)."
        await yukle(session)
    await get_engine().dispose()
    return "Demo verisi yüklendi."


def main() -> None:
    parser = argparse.ArgumentParser(description="Korteks demo verisini yükler.")
    parser.add_argument(
        "--sifirla", action="store_true", help="Tüm tabloları boşaltıp yeniden yükle (geliştirme)"
    )
    print(asyncio.run(calistir(parser.parse_args().sifirla)))


if __name__ == "__main__":
    main()
