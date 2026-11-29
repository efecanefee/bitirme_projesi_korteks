"""Loglarda kişisel veri (KVKK, FOG-06): erişim logundaki istemci IP'si maskelenir.

uvicorn erişim kaydı `args = (istemci "ip:port", yöntem, yol, http sürümü, durum)` taşır.
IPv4'ün son okteti, IPv6'nın ilk üç grubundan sonrası gizlenir; port atılır.
İstek gövdesi (şifre dahil) ve Authorization başlığı uvicorn tarafından zaten loglanmaz.
"""

import ipaddress
import logging


def ip_maskele(adres: str) -> str:
    """ "192.168.1.23:5000" → "192.168.1.x"; "[2001:db8:1:2::5]:443" → "2001:db8:1::x"."""
    ip = adres
    if ip.startswith("["):  # [IPv6]:port
        ip = ip[1 : ip.find("]")]
    elif ip.count(":") == 1:  # IPv4:port
        ip = ip.split(":", 1)[0]
    try:
        nesne = ipaddress.ip_address(ip)
    except ValueError:
        return "x"  # tanınmayan biçimde hiçbir şey sızdırma
    if nesne.version == 4:
        return ".".join(str(nesne).split(".")[:3] + ["x"])
    gruplar = nesne.exploded.split(":")[:3]
    return ":".join(g.lstrip("0") or "0" for g in gruplar) + "::x"


class IpMaskeleyici(logging.Filter):
    def filter(self, kayit: logging.LogRecord) -> bool:
        if isinstance(kayit.args, tuple) and kayit.args and isinstance(kayit.args[0], str):
            kayit.args = (ip_maskele(kayit.args[0]), *kayit.args[1:])
        return True


def kur() -> None:
    """Erişim loguna maskeleyiciyi bir kez ekler (uvicorn yapılandırmasından sonra da çalışır)."""
    erisim = logging.getLogger("uvicorn.access")
    if not any(isinstance(f, IpMaskeleyici) for f in erisim.filters):
        erisim.addFilter(IpMaskeleyici())
