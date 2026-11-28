"""Öğrenci uç noktalarının şemaları. Sözleşme: docs/openapi.yaml (alan adları birebir)."""

from datetime import date, datetime

from pydantic import BaseModel

from app.models.enums import (
    DegerlendirmeTur,
    DersKaydiDurum,
    DevamDurum,
    EtkinlikTur,
    KaynakSistem,
    SenkronDurum,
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


class Duyuru(KaynakBilgisi):
    id: int
    baslik: str
    ozet: str
    yayinlayan: str
    tarih: datetime
    ders_kodu: str | None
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
