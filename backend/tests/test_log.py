"""Erişim logunda IP maskeleme (KVKK)."""

import logging

import pytest

from app.core.log import IpMaskeleyici, ip_maskele, kur


@pytest.mark.parametrize(
    ("adres", "maskeli"),
    [
        ("192.168.1.23:51234", "192.168.1.x"),
        ("10.0.0.7", "10.0.0.x"),
        ("[2001:db8:85a3::8a2e:370:7334]:443", "2001:db8:85a3::x"),
        ("2001:0db8:0000:0042::1", "2001:db8:0::x"),
        ("testclient", "x"),
        ("", "x"),
    ],
)
def test_ip_maskele(adres: str, maskeli: str) -> None:
    assert ip_maskele(adres) == maskeli


def test_erisim_kaydi_maskelenir() -> None:
    kayit = logging.LogRecord(
        "uvicorn.access", logging.INFO, __file__, 1, '%s - "%s %s HTTP/%s" %d',
        ("203.0.113.9:40000", "GET", "/api/v1/panel", "1.1", 200), None,
    )  # fmt: skip
    assert IpMaskeleyici().filter(kayit)
    assert kayit.getMessage() == '203.0.113.x - "GET /api/v1/panel HTTP/1.1" 200'


def test_kur_bir_kez_ekler() -> None:
    kur()
    kur()
    filtreler = logging.getLogger("uvicorn.access").filters
    assert sum(isinstance(f, IpMaskeleyici) for f in filtreler) == 1
