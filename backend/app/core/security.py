"""Şifre özetleme. JWT ve yetki bağımlılıkları kimlik adımında eklenecek."""

import bcrypt

# bcrypt 72 bayttan sonrasını yok sayar; uzun şifreleri reddetmek yerine açıkça kırpıyoruz
_AZAMI_BAYT = 72


def _bayt(sifre: str) -> bytes:
    return sifre.encode("utf-8")[:_AZAMI_BAYT]


def sifre_ozeti(sifre: str) -> str:
    return bcrypt.hashpw(_bayt(sifre), bcrypt.gensalt(rounds=12)).decode("ascii")


def sifre_dogrula(sifre: str, ozet: str) -> bool:
    try:
        return bcrypt.checkpw(_bayt(sifre), ozet.encode("ascii"))
    except ValueError:
        return False
