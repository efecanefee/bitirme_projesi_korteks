"""Sözleşme: docs/openapi.yaml → FinalGerekliSonuc."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.models.enums import KaynakSistem


class HesapAdimi(BaseModel):
    etiket: str
    deger: str


class FinalGerekliSonuc(BaseModel):
    ders_kodu: str
    durum: Literal["hesaplandi", "ulasilamaz", "zaten_gecti", "veri_yok"]
    gerekli: int | None
    adimlar: list[HesapAdimi]
    formul: str
    kaynak_sistem: KaynakSistem
    son_senkron: datetime
