"""Embedding arayüzü. Gerçek uygulama YZ modülündedir (İP-5, rapor: bge-m3, 1024 boyut).

Takmak için: `GOMUCU=paket.modul:SinifAdi` (parametresiz kurulabilen, bu protokolü uygulayan
sınıf). Tanımlı değilse parçalar embedding'siz indekslenir; Türkçe tam metin araması çalışır,
vektör araması ise gömücü takılıp belgeler yeniden indekslenince devreye girer.
"""

import asyncio
import importlib
from functools import lru_cache
from typing import Any, Protocol

from app.config import get_settings
from app.models.belge import EMBEDDING_BOYUTU

BGE_M3_MODEL_ADI = "BAAI/bge-m3"
VARSAYILAN_GRUP_BOYUTU = 16


class Gomucu(Protocol):
    boyut: int

    async def gom(self, metinler: list[str]) -> list[list[float]]:
        """Her metin için bir vektör (aynı sırayla)."""
        ...


@lru_cache(maxsize=1)
def _bge_m3_modeli_yukle(model_adi: str = BGE_M3_MODEL_ADI) -> Any:
    """BAAI/bge-m3 modelini tek sefer yükler ve bellekte tutar."""
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(model_adi)


class BgeM3Gomucu:
    """BAAI/bge-m3 kullanan, 1024 boyutlu ve L2 normalize vektör üreten gömücü.

    `GOMUCU=app.rag.gomucu:BgeM3Gomucu` (veya `app.rag.gomucu:BgeM3`) ayarıyla takılır.
    Model açılışta (`__init__`) bir kez yüklenir; `gom()` çağrıları `asyncio.to_thread`
    içinde 16'şar gruplar halinde işlenir.
    """

    boyut: int = EMBEDDING_BOYUTU

    def __init__(
        self,
        model_adi: str = BGE_M3_MODEL_ADI,
        grup_boyutu: int = VARSAYILAN_GRUP_BOYUTU,
        model: Any | None = None,
    ) -> None:
        if grup_boyutu <= 0:
            raise ValueError("grup_boyutu pozitif olmalı.")
        self.model_adi = model_adi
        self.grup_boyutu = grup_boyutu
        self._model: Any = model if model is not None else _bge_m3_modeli_yukle(model_adi)

    def _senkron_gom(self, metinler: list[str]) -> list[list[float]]:
        sonuc: list[list[float]] = []
        for i in range(0, len(metinler), self.grup_boyutu):
            grup = metinler[i : i + self.grup_boyutu]
            cikti = self._model.encode(
                grup,
                batch_size=self.grup_boyutu,
                normalize_embeddings=True,
                show_progress_bar=False,
            )
            if hasattr(cikti, "tolist"):
                vektorler = cikti.tolist()
            else:
                vektorler = [[float(x) for x in v] for v in cikti]
            sonuc.extend([[float(x) for x in v] for v in vektorler])
        return sonuc

    async def gom(self, metinler: list[str]) -> list[list[float]]:
        if not metinler:
            return []
        return await asyncio.to_thread(self._senkron_gom, list(metinler))


BgeM3 = BgeM3Gomucu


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
