"""Yönetici uç noktalarının şemaları. Sözleşme: docs/openapi.yaml."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import BelgeTur, IndeksDurumu, KaynakSistem, Niyet, SenkronDurum


class SenkronLog(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kaynak_sistem: KaynakSistem
    baslangic: datetime
    bitis: datetime | None
    durum: SenkronDurum
    hata: str | None


class Belge(BaseModel):
    id: int
    ders_id: int | None
    baslik: str
    tur: BelgeTur
    surum: int
    aktif_mi: bool
    yukleme_tarihi: datetime
    parca_sayisi: int
    indeks_durumu: IndeksDurumu
    # FG-06: yönetici neden "hatalı" olduğunu ve hangi dosyanın yüklendiğini görebilsin
    indeks_hatasi: str | None
    dosya_adi: str
    boyut_bayt: int


class BelgeParcasiOzeti(BaseModel):
    """Parçalamanın denetimi için salt okunur görünüm (FG-06); embedding vektörü dönmez."""

    sira: int
    madde: str | None
    sayfa: str | None
    kelime_sayisi: int
    onizleme: str
    gomulu_mu: bool


class BelgeGuncelleme(BaseModel):
    aktif_mi: bool


class CevaplanamayanSoru(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    soru: str
    tarih: datetime
    en_yuksek_benzerlik: float
    tekrar: int
    cozuldu: bool


class CevaplanamayanGuncelleme(BaseModel):
    cozuldu: bool


class NiyetSayisi(BaseModel):
    niyet: Niyet
    sayi: int


class GunlukIstatistik(BaseModel):
    tarih: date
    soru: int
    ortalama_sure_ms: int


class YoneticiIstatistik(BaseModel):
    toplam_soru: int
    ortalama_sure_ms: int
    p95_sure_ms: int
    olumlu_oran: float
    bulunamadi_oran: float
    niyet_dagilimi: list[NiyetSayisi]
    gunluk: list[GunlukIstatistik]


class YenidenIndekslemeSonucu(BaseModel):
    sirada: int  # sıraya alınan belge sayısı
