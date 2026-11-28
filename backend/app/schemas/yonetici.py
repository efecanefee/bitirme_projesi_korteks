"""Yönetici uç noktalarının şemaları. Sözleşme: docs/openapi.yaml."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import BelgeTur, IndeksDurumu, KaynakSistem, SenkronDurum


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


class BelgeGuncelleme(BaseModel):
    aktif_mi: bool
