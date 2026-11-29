"""Bağlayıcıların döndürdüğü ortak kayıt tipleri.

Bağlayıcı, kaynak sistemin kendi biçimini bu tiplere çevirir; senkron koşucusu yalnızca bu
tipleri bilir. Kaynak sistem değişirse yalnızca bağlayıcısı değişir (rapor 5.1).

Sistemler arası eşleme: Pusula ve PSG'deki ders kimlikleri OBS'dekinden farklıdır. Bu yüzden
dersler her yerde (ders_kodu, donem) doğal anahtarıyla anılır. Öğrenci öğrenci numarasıyla anılır.
`dis_kimlik` yalnızca kendi sistemi içinde tekildir.
"""

from dataclasses import dataclass, field
from datetime import date, datetime, time

from app.models.enums import (
    DegerlendirmeTur,
    DersKaydiDurum,
    DevamDurum,
    DuyuruKategori,
    EtkinlikTur,
    MufredatTur,
    SinavTuru,
    TakvimTur,
)


@dataclass(frozen=True)
class BolumBilgisi:
    dis_kimlik: str
    ad: str
    fakulte: str
    program: str | None = None
    yerleske: str | None = None


@dataclass(frozen=True)
class DanismanBilgisi:
    dis_kimlik: str
    unvan: str
    ad_soyad: str
    e_posta: str
    bolum: str | None = None  # BolumBilgisi.dis_kimlik
    ofis: str | None = None
    gorusme_saatleri: str | None = None


@dataclass(frozen=True)
class MufredatBilgisi:
    """Ders planındaki bir ders. Öğrenci kaydıyla ders koduyla eşleşir."""

    dis_kimlik: str
    bolum: str  # BolumBilgisi.dis_kimlik
    yariyil: int
    kod: str
    ad: str
    tur: MufredatTur
    teorik: int
    uygulama: int
    kredi: int
    akts: int


@dataclass(frozen=True)
class OgrenciProfili:
    """Yalnızca var olan hesapları günceller; hesap açmaz (kimlik doğrulama kapsamı ayrı)."""

    ogrenci_no: str
    sinif: int | None = None
    bolum: str | None = None  # BolumBilgisi.dis_kimlik
    danisman: str | None = None  # DanismanBilgisi.dis_kimlik


@dataclass(frozen=True)
class DonemBilgisi:
    dis_kimlik: str
    ad: str
    kisa_ad: str
    baslangic: date
    bitis: date
    toplam_hafta: int


@dataclass(frozen=True)
class TakvimBilgisi:
    dis_kimlik: str
    donem: str  # DonemBilgisi.ad
    tur: TakvimTur
    baslik: str
    baslangic: date
    bitis: date


@dataclass(frozen=True)
class DersBilgisi:
    dis_kimlik: str
    kod: str
    donem: str
    ad: str
    kredi: int
    ogretim_elemani: str
    akts: int | None = None
    devam_siniri: int = 4
    gecme_notu: float = 60
    final_alt_siniri: float | None = None


@dataclass(frozen=True)
class OturumBilgisi:
    dis_kimlik: str
    ders_kodu: str
    donem: str
    gun: int
    baslangic: time
    bitis: time
    yer: str


@dataclass(frozen=True)
class KayitBilgisi:
    dis_kimlik: str
    ogrenci_no: str
    ders_kodu: str
    donem: str
    durum: DersKaydiDurum
    harf_notu: str | None = None


@dataclass(frozen=True)
class NotBilgisi:
    dis_kimlik: str
    kayit: str  # KayitBilgisi.dis_kimlik (aynı sistem)
    tur: DegerlendirmeTur
    baslik: str
    agirlik: float
    puan: float | None
    tarih: datetime | None


@dataclass(frozen=True)
class YoklamaBilgisi:
    dis_kimlik: str
    kayit: str
    hafta: int
    tarih: date
    durum: DevamDurum


@dataclass(frozen=True)
class EtkinlikBilgisi:
    dis_kimlik: str
    tur: EtkinlikTur
    baslik: str
    tarih: datetime
    ders_kodu: str | None = None
    donem: str | None = None
    aciklama: str | None = None
    yer: str | None = None
    sure_dk: int | None = None
    sinav_turu: SinavTuru | None = None  # FG-03 (PSG)


@dataclass(frozen=True)
class DuyuruBilgisi:
    dis_kimlik: str
    baslik: str
    ozet: str
    yayinlayan: str
    tarih: datetime
    ders_kodu: str | None = None
    donem: str | None = None
    kategori: DuyuruKategori = DuyuruKategori.genel


@dataclass
class SenkronPaketi:
    """Bir sistemin o anki tam görüntüsü. Pakette olmayan kayıt, kaynakta silinmiş sayılır."""

    bolumler: list[BolumBilgisi] = field(default_factory=list)
    danismanlar: list[DanismanBilgisi] = field(default_factory=list)
    mufredat: list[MufredatBilgisi] = field(default_factory=list)
    ogrenciler: list[OgrenciProfili] = field(default_factory=list)
    donemler: list[DonemBilgisi] = field(default_factory=list)
    takvim: list[TakvimBilgisi] = field(default_factory=list)
    dersler: list[DersBilgisi] = field(default_factory=list)
    oturumlar: list[OturumBilgisi] = field(default_factory=list)
    kayitlar: list[KayitBilgisi] = field(default_factory=list)
    notlar: list[NotBilgisi] = field(default_factory=list)
    yoklamalar: list[YoklamaBilgisi] = field(default_factory=list)
    etkinlikler: list[EtkinlikBilgisi] = field(default_factory=list)
    duyurular: list[DuyuruBilgisi] = field(default_factory=list)
