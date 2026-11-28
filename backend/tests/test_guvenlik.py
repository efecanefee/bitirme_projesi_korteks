"""Belirteç ve şifre birim testleri (DB gerekmez)."""

from datetime import UTC, datetime, timedelta

import jwt

from app.core.security import (
    ALGORITMA,
    belirtec_coz,
    belirtec_olustur,
    sifre_dogrula,
    sifre_ozeti,
)
from app.models.enums import Rol


def test_belirtec_gidis_donus() -> None:
    token, sure = belirtec_olustur(7, Rol.yonetici)
    b = belirtec_coz(token)
    assert b is not None and b.kullanici_id == 7 and b.rol == Rol.yonetici
    assert sure == 480 * 60


def test_suresi_dolmus_belirtec_reddedilir() -> None:
    token, _ = belirtec_olustur(1, Rol.ogrenci, simdi=datetime.now(UTC) - timedelta(days=1))
    assert belirtec_coz(token) is None


def test_baska_anahtarla_imzali_belirtec_reddedilir() -> None:
    sahte = jwt.encode(
        {"sub": "1", "rol": "yonetici", "jti": "x", "exp": datetime.now(UTC) + timedelta(hours=1)},
        "baska-bir-anahtar-ile-imzalanmis-sahte-belirtec",
        algorithm=ALGORITMA,
    )
    assert belirtec_coz(sahte) is None


def test_none_algoritmali_belirtec_reddedilir() -> None:
    sahte = jwt.encode(
        {"sub": "1", "rol": "yonetici", "jti": "x", "exp": datetime.now(UTC) + timedelta(hours=1)},
        None,
        algorithm="none",
    )
    assert belirtec_coz(sahte) is None


def test_eksik_alanli_belirtec_reddedilir() -> None:
    from app.config import get_settings

    eksik = jwt.encode({"sub": "1"}, get_settings().jwt_secret, algorithm=ALGORITMA)
    assert belirtec_coz(eksik) is None
    assert belirtec_coz("bozuk.belirtec") is None


def test_sifre_ozeti() -> None:
    ozet = sifre_ozeti("gizli-şifre")
    assert ozet.startswith("$2b$04$")  # testlerde BCRYPT_TURU=4
    assert sifre_dogrula("gizli-şifre", ozet)
    assert not sifre_dogrula("gizli-sifre", ozet)
    assert not sifre_dogrula("x", "bozuk-ozet")


def test_kisa_veya_uretimde_varsayilan_anahtar_reddedilir() -> None:
    import pytest
    from pydantic import ValidationError

    from app.config import Settings

    with pytest.raises(ValidationError, match="en az 32 bayt"):
        Settings(jwt_secret="kisa")
    with pytest.raises(ValidationError, match="Üretimde JWT_SECRET"):
        Settings(ortam="uretim")
    with pytest.raises(ValidationError, match="BCRYPT_TURU"):
        Settings(ortam="uretim", jwt_secret="x" * 32, bcrypt_turu=4)
    assert Settings(ortam="uretim", jwt_secret="x" * 32, bcrypt_turu=12).ortam == "uretim"
