"""Sözleşme: docs/openapi.yaml → GirisIstegi, Kullanici, Riza, RizaIstegi, TokenYaniti."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import Rol


class GirisIstegi(BaseModel):
    e_posta: str = Field(min_length=3, max_length=254)
    sifre: str = Field(min_length=1, max_length=200)

    @field_validator("e_posta")
    @classmethod
    def _sadele(cls, v: str) -> str:
        return v.strip().lower()


class Riza(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    metin_surumu: str
    tarih: datetime
    sohbet_degerlendirme: bool


class RizaIstegi(BaseModel):
    metin_surumu: str = Field(min_length=1, max_length=40)
    sohbet_degerlendirme: bool


class Kullanici(BaseModel):
    id: int
    ogrenci_no: str | None
    ad_soyad: str
    e_posta: str
    rol: Rol
    bolum: str | None
    sinif: int | None
    riza: Riza | None


class TokenYaniti(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    kullanici: Kullanici
