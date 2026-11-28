"""Yüklenen belge dosyalarının saklanması. İçerik adresli: aynı dosya bir kez yazılır."""

import hashlib
from pathlib import Path

from app.config import get_settings


def _kok() -> Path:
    return Path(get_settings().belge_dizini)


def kaydet(icerik: bytes, uzanti: str) -> tuple[str, str]:
    """(depolama_yolu, sha256). Yol köke görelidir (taşınabilir)."""
    ozet = hashlib.sha256(icerik).hexdigest()
    goreli = f"{ozet[:2]}/{ozet}.{uzanti}"
    hedef = _kok() / goreli
    if not hedef.exists():
        hedef.parent.mkdir(parents=True, exist_ok=True)
        gecici = hedef.with_suffix(".gecici")
        gecici.write_bytes(icerik)
        gecici.replace(hedef)  # yarım yazılmış dosya görünmesin
    return goreli, ozet


def oku(goreli: str) -> bytes:
    yol = (_kok() / goreli).resolve()
    if _kok().resolve() not in yol.parents:
        raise ValueError("Geçersiz depolama yolu.")
    return yol.read_bytes()
