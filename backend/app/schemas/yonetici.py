"""Yönetici uç noktalarının şemaları. Sözleşme: docs/openapi.yaml."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import KaynakSistem, SenkronDurum


class SenkronLog(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kaynak_sistem: KaynakSistem
    baslangic: datetime
    bitis: datetime | None
    durum: SenkronDurum
    hata: str | None
