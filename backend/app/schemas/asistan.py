"""Sözleşme: docs/openapi.yaml → Sohbet, SohbetMesaji, SoruIstegi, YanitKaynagi."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter

from app.models.enums import BelgeTur, KaynakSistem, Niyet


class _Kati(BaseModel):
    model_config = ConfigDict(extra="forbid")


class BelgeKaynagi(_Kati):
    tip: Literal["belge"]
    belge_id: int
    belge_basligi: str
    belge_turu: BelgeTur
    madde: str | None = None
    sayfa: str | None = None
    alinti: str
    benzerlik: float


class KisiselVeriKaynagi(_Kati):
    tip: Literal["kisisel_veri"]
    baslik: str
    ozet: str
    kaynak_sistem: KaynakSistem
    son_senkron: datetime


class AracKaynagi(_Kati):
    tip: Literal["arac"]
    arac: str
    formul: str


YanitKaynagi = Annotated[
    BelgeKaynagi | KisiselVeriKaynagi | AracKaynagi, Field(discriminator="tip")
]
KAYNAKLAR = TypeAdapter(list[YanitKaynagi])


class SoruIstegi(BaseModel):
    soru: str
    sohbet_id: int | None = None
    ders_kodu: str | None = Field(default=None, max_length=20)


class SohbetMesaji(BaseModel):
    id: int
    sohbet_id: int
    soru: str
    cevap: str
    niyet: Niyet
    kaynaklar: list[YanitKaynagi]
    onerilen_birim: str | None
    geri_bildirim: Literal[-1, 0, 1]
    sure_ms: int
    olusturma: datetime


class Sohbet(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    baslik: str
    son_mesaj: datetime


class GeriBildirimIstegi(BaseModel):
    deger: Literal[-1, 1]
