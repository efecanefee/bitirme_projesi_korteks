"""Öğrenci uç noktalarının şemaları. Sözleşme: docs/openapi.yaml (alan adları birebir)."""

from datetime import date, datetime

from pydantic import BaseModel

from app.models.enums import (
    DegerlendirmeTur,
    DersKaydiDurum,
    DevamDurum,
    DuyuruKategori,
    EtkinlikTur,
    KaynakSistem,
    MufredatDurum,
    MufredatTur,
    SenkronDurum,
    SinavTuru,
    TakvimTur,
)


class KaynakBilgisi(BaseModel):
    """FG-04: her öğe geldiği sistemi ve son senkronizasyon zamanını taşır."""

    kaynak_sistem: KaynakSistem
    son_senkron: datetime


class Ders(BaseModel):
    id: int
    kod: str
    ad: str
    kredi: int
    donem: str
    ogretim_elemani: str
    devam_siniri: int
    gecme_notu: float
    final_alt_siniri: float | None


class DersOturumu(BaseModel):
    gun: int
    baslangic: str  # "09:00"
    bitis: str
    yer: str
    kaynak_sistem: KaynakSistem


class BugunkuDers(DersOturumu):
    ders_kodu: str
    ders_adi: str


class DersKaydi(BaseModel):
    id: int
    ders: Ders
    durum: DersKaydiDurum
    harf_notu: str | None
    program: list[DersOturumu]


class Degerlendirme(KaynakBilgisi):
    id: int
    ders_kaydi_id: int
    tur: DegerlendirmeTur
    baslik: str
    agirlik: float
    puan: float | None
    tarih: datetime | None


class Devamsizlik(KaynakBilgisi):
    id: int
    ders_kaydi_id: int
    hafta: int
    tarih: date
    durum: DevamDurum


class DevamOzeti(KaynakBilgisi):
    ders_kaydi_id: int
    ders_kodu: str
    ders_adi: str
    kullanilan: int
    sinir: int


class Etkinlik(KaynakBilgisi):
    id: int
    ders_id: int | None
    ders_kodu: str | None
    tur: EtkinlikTur
    baslik: str
    aciklama: str | None
    tarih: datetime
    yer: str | None
    sure_dk: int | None
    sinav_turu: SinavTuru | None  # FG-03; yalnızca PSG sınavlarında dolu


class Duyuru(KaynakBilgisi):
    id: int
    baslik: str
    ozet: str
    yayinlayan: str
    tarih: datetime
    ders_kodu: str | None
    kategori: DuyuruKategori
    okundu: bool


class GecmeKosulu(BaseModel):
    aciklama: str
    kaynak: str


class DersDetayi(BaseModel):
    kayit: DersKaydi
    degerlendirmeler: list[Degerlendirme]
    devam: list[Devamsizlik]
    devam_ozeti: DevamOzeti
    toplam_hafta: int
    pusula_etkinlikleri: list[Etkinlik]
    duyurular: list[Duyuru]
    gecme_kosulu: GecmeKosulu | None


class SonNot(BaseModel):
    etiket: str
    puan: float
    kaynak_sistem: KaynakSistem


class PanelNotlar(BaseModel):
    genel_ortalama: float | None
    donem: str
    son_notlar: list[SonNot]


class PanelDonem(BaseModel):
    ad: str
    hafta: int
    aciklama: str | None


class PanelOzeti(BaseModel):
    bugunku_dersler: list[BugunkuDers]
    yaklasan: list[Etkinlik]
    devam: list[DevamOzeti]
    notlar: PanelNotlar
    duyurular: list[Duyuru]
    okunmamis_duyuru: int
    akademik_donem: PanelDonem


class SenkronOzeti(BaseModel):
    kaynak_sistem: KaynakSistem
    son_basarili: datetime | None
    durum: SenkronDurum


# ---------- Akademik takvim (FG-02) ----------


class AkademikTakvimOlayi(KaynakBilgisi):
    id: int
    donem: str
    tur: TakvimTur
    baslik: str
    baslangic: date
    bitis: date


# ---------- Transkript ----------


class TranskriptDersi(BaseModel):
    kod: str
    ad: str
    kredi: int
    akts: int | None
    harf_notu: str | None
    katsayi: float | None
    durum: DersKaydiDurum


class TranskriptDonemi(BaseModel):
    donem: str
    dersler: list[TranskriptDersi]
    yano: float | None  # dönem ortalaması (harf notu kesinleşmemişse yok)
    agno: float | None  # o döneme kadarki genel ortalama
    tamamlanan_akts: int


class Transkript(KaynakBilgisi):
    donemler: list[TranskriptDonemi]
    agno: float | None
    toplam_akts: int


# ---------- Profil ----------


class ProfilBolum(BaseModel):
    ad: str
    program: str | None
    fakulte: str
    yerleske: str | None


class ProfilDanisman(BaseModel):
    unvan: str
    ad_soyad: str
    e_posta: str
    ofis: str | None
    gorusme_saatleri: str | None


class Profil(KaynakBilgisi):
    ad_soyad: str
    ogrenci_no: str
    e_posta: str
    sinif: int | None
    bolum: ProfilBolum | None
    danisman: ProfilDanisman | None


# ---------- Müfredat (AKTS bilgi paketi) ----------


class MufredatDersi(BaseModel):
    kod: str
    ad: str
    tur: MufredatTur
    teorik: int
    uygulama: int
    kredi: int
    akts: int
    durum: MufredatDurum
    harf_notu: str | None  # yalnızca tamamlanan/kalınan derslerde


class MufredatYariyili(BaseModel):
    yariyil: int
    akts: int
    dersler: list[MufredatDersi]


class Mufredat(KaynakBilgisi):
    bolum: str
    program: str | None
    toplam_akts: int  # mezuniyet için gereken (ders planının toplamı)
    tamamlanan_akts: int
    alinan_akts: int  # bu dönem alınan
    kalan_akts: int
    aktif_yariyil: int | None  # şu an alınan derslerin en küçük yarıyılı
    yariyillar: list[MufredatYariyili]
