"""Sözleşme: docs/openapi.yaml → FinalGerekliSonuc, NeOlurIstegi, NeOlurSonuc."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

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


class SenaryoPuani(BaseModel):
    degerlendirme_id: int
    puan: float = Field(ge=0, le=100)


class NeOlurIstegi(BaseModel):
    """Varsayımsal puanlar. Verilmeyen değerlendirme gerçek puanıyla hesaba girer."""

    puanlar: list[SenaryoPuani] = Field(default_factory=list, max_length=20)
    butunleme: float | None = Field(default=None, ge=0, le=100, description="Final yerine geçer")


class NeOlurSonuc(BaseModel):
    ders_kodu: str
    # eksik: en az bir değerlendirmenin puanı ne gerçekte ne senaryoda var
    durum: Literal["hesaplandi", "eksik", "veri_yok"]
    donem_sonu_notu: float | None
    harf_notu: str | None  # mutlak tabloya göre tahmin
    gecti: bool | None
    eksik: list[str]  # puanı bilinmeyen değerlendirmelerin başlıkları
    gno_simdi: float | None
    gno_tahmini: float | None  # bu dersin tahmini harfiyle
    adimlar: list[HesapAdimi]
    formul: str
    uyari: str
    kaynak_sistem: KaynakSistem
    son_senkron: datetime
