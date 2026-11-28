"""docs/openapi.yaml'a karşı katı yanıt doğrulaması.

Katı: şemadaki her nesne alanı yanıtta bulunmalı (OpenAPI'de `required` yazılmamış olsa da),
şemada olmayan alan yanıtta olmamalı. İstemcinin tipleri (frontend/src/api/types.ts) bu şemayla
eş tutulduğu için sapma istemcide hata demektir.
"""

import copy
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml
from openapi_schema_validator import OAS30Validator

SOZLESME = Path(__file__).resolve().parents[2] / "docs" / "openapi.yaml"


@lru_cache
def _belge() -> dict[str, Any]:
    with SOZLESME.open(encoding="utf-8") as f:
        veri: dict[str, Any] = yaml.safe_load(f)
    return veri


def _coz(dugum: Any) -> Any:
    """$ref'leri yerine koy, nesne allOf'larını birleştir, nesneleri katılaştır."""
    if isinstance(dugum, list):
        return [_coz(x) for x in dugum]
    if not isinstance(dugum, dict):
        return dugum
    if "$ref" in dugum:
        ad = dugum["$ref"].split("/")[-1]
        return _coz(copy.deepcopy(_belge()["components"]["schemas"][ad]))
    # Sözleşmedeki YanitKaynagi'nde discriminator'ın mapping'i yok; OpenAPI kuralına göre
    # değerler şema adı sayılır ve çözülemez. tip değerleri ayrık olduğundan oneOf yeterli.
    dugum = {k: _coz(v) for k, v in dugum.items() if k != "discriminator"}
    if "allOf" in dugum and all("properties" in p for p in dugum["allOf"]):
        birlesik: dict[str, Any] = {"type": "object", "properties": {}}
        for parca in dugum.pop("allOf"):
            birlesik["properties"].update(parca["properties"])
        dugum = {**dugum, **birlesik}
    if dugum.get("type") == "object" and "properties" in dugum and "oneOf" not in dugum:
        dugum["required"] = sorted(dugum["properties"])
        dugum["additionalProperties"] = False
    return dugum


def sema(yol: str, yontem: str, durum: int) -> dict[str, Any]:
    yanit = _belge()["paths"][yol][yontem.lower()]["responses"][str(durum)]
    if "$ref" in yanit:
        yanit = _belge()["components"]["responses"][yanit["$ref"].split("/")[-1]]
    return dict(_coz(yanit["content"]["application/json"]["schema"]))


def dogrula(yol: str, yontem: str, durum: int, govde: Any) -> None:
    """Yanıt sözleşmeye uymuyorsa ilk hatayı yol bilgisiyle fırlatır."""
    hatalar = sorted(OAS30Validator(sema(yol, yontem, durum)).iter_errors(govde), key=str)
    if hatalar:
        h = hatalar[0]
        konum = "/".join(str(x) for x in h.absolute_path)
        raise AssertionError(f"{yontem} {yol} {durum}: {konum or '(kök)'}: {h.message}")
