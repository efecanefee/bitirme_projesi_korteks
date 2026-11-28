import importlib
from functools import lru_cache

from app.asistan.arayuz import Asistan
from app.asistan.kural_tabanli import KuralTabanliAsistan
from app.config import get_settings


@lru_cache
def asistan_al() -> Asistan:
    """ASISTAN=paket.modul:Sinif ile YZ modülü; tanımlı değilse kural tabanlı yer tutucu."""
    yol = get_settings().asistan
    if not yol:
        return KuralTabanliAsistan()
    modul, _, sinif = yol.partition(":")
    asistan: Asistan = getattr(importlib.import_module(modul), sinif)()
    return asistan
