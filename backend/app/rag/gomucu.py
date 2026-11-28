"""Embedding arayüzü. Gerçek uygulama YZ modülündedir (İP-5, rapor: bge-m3, 1024 boyut).

Takmak için: `GOMUCU=paket.modul:SinifAdi` (parametresiz kurulabilen, bu protokolü uygulayan
sınıf). Tanımlı değilse parçalar embedding'siz indekslenir; Türkçe tam metin araması çalışır,
vektör araması ise gömücü takılıp belgeler yeniden indekslenince devreye girer.
"""

import importlib
from functools import lru_cache
from typing import Protocol

from app.config import get_settings
from app.models.belge import EMBEDDING_BOYUTU


class Gomucu(Protocol):
    boyut: int

    async def gom(self, metinler: list[str]) -> list[list[float]]:
        """Her metin için bir vektör (aynı sırayla)."""
        ...


@lru_cache
def gomucu_al() -> Gomucu | None:
    yol = get_settings().gomucu
    if not yol:
        return None
    modul, _, sinif = yol.partition(":")
    gomucu: Gomucu = getattr(importlib.import_module(modul), sinif)()
    if gomucu.boyut != EMBEDDING_BOYUTU:
        raise ValueError(
            f"Gömücü boyutu {gomucu.boyut}, veritabanındaki sütun {EMBEDDING_BOYUTU}: "
            "model değişiyorsa yeni bir göç gerekir."
        )
    return gomucu
