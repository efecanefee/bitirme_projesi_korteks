"""Şifre özetleme ve erişim belirteci (JWT)."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

from app.config import get_settings
from app.models.enums import Rol

ALGORITMA = "HS256"
# bcrypt 72 bayttan sonrasını yok sayar; açıkça kırpıyoruz
_AZAMI_BAYT = 72


def _bayt(sifre: str) -> bytes:
    return sifre.encode("utf-8")[:_AZAMI_BAYT]


def sifre_ozeti(sifre: str) -> str:
    return bcrypt.hashpw(_bayt(sifre), bcrypt.gensalt(rounds=get_settings().bcrypt_turu)).decode(
        "ascii"
    )


def sifre_dogrula(sifre: str, ozet: str) -> bool:
    try:
        return bcrypt.checkpw(_bayt(sifre), ozet.encode("ascii"))
    except ValueError:
        return False


# Olmayan kullanıcıda da bcrypt çalışsın: yanıt süresinden hesabın varlığı anlaşılmasın
SAHTE_OZET = sifre_ozeti("korteks-olmayan-kullanici")


@dataclass(frozen=True)
class Belirtec:
    kullanici_id: int
    rol: Rol
    jti: str
    bitis: datetime


def belirtec_olustur(kullanici_id: int, rol: Rol, simdi: datetime | None = None) -> tuple[str, int]:
    """(JWT, geçerlilik süresi sn) döndürür."""
    ayar = get_settings()
    simdi = simdi or datetime.now(UTC)
    sure = timedelta(minutes=ayar.jwt_expires_minutes)
    yuk = {
        "sub": str(kullanici_id),
        "rol": rol.value,
        "jti": uuid.uuid4().hex,
        "iat": simdi,
        "exp": simdi + sure,
    }
    return jwt.encode(yuk, ayar.jwt_secret, algorithm=ALGORITMA), int(sure.total_seconds())


def belirtec_coz(token: str) -> Belirtec | None:
    """Geçersiz, süresi dolmuş veya bozuk belirteçte None."""
    try:
        yuk = jwt.decode(
            token,
            get_settings().jwt_secret,
            algorithms=[ALGORITMA],
            options={"require": ["sub", "rol", "jti", "exp"]},
        )
        return Belirtec(
            kullanici_id=int(yuk["sub"]),
            rol=Rol(yuk["rol"]),
            jti=str(yuk["jti"]),
            bitis=datetime.fromtimestamp(yuk["exp"], UTC),
        )
    except (jwt.PyJWTError, ValueError, KeyError):
        return None
