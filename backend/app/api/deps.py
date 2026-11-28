"""Ortak bağımlılıklar: DB oturumu, oturumdaki kullanıcı, rol kontrolü."""

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import Belirtec, belirtec_coz
from app.db import get_session
from app.models import Kullanici
from app.models.enums import Rol
from app.services import kimlik as kimlik_servisi

Oturum = Annotated[AsyncSession, Depends(get_session)]

_bearer = HTTPBearer(auto_error=False, description="POST /auth/login ile alınan JWT")

OTURUM_YOK = "Oturum süresi doldu, tekrar giriş yap."
YETKI_YOK = "Bu işlem için yetkin yok."


def _yetkisiz() -> HTTPException:
    return HTTPException(
        status.HTTP_401_UNAUTHORIZED, OTURUM_YOK, headers={"WWW-Authenticate": "Bearer"}
    )


async def gecerli_belirtec(
    kimlik: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> Belirtec:
    if kimlik is None:
        raise _yetkisiz()
    belirtec = belirtec_coz(kimlik.credentials)
    if belirtec is None or await kimlik_servisi.iptal_edildi_mi(belirtec.jti):
        raise _yetkisiz()
    return belirtec


GecerliBelirtec = Annotated[Belirtec, Depends(gecerli_belirtec)]


async def aktif_kullanici(belirtec: GecerliBelirtec, oturum: Oturum) -> Kullanici:
    # Her istekte DB'den okunur: pasife alınan hesap belirteci geçerli olsa da giremez
    k = await oturum.get(
        Kullanici, belirtec.kullanici_id, options=[selectinload(Kullanici.rizalar)]
    )
    if k is None or not k.aktif_mi:
        raise _yetkisiz()
    return k


AktifKullanici = Annotated[Kullanici, Depends(aktif_kullanici)]


async def ogrenci(k: AktifKullanici) -> Kullanici:
    if k.rol != Rol.ogrenci:
        raise HTTPException(status.HTTP_403_FORBIDDEN, YETKI_YOK)
    return k


async def yonetici(k: AktifKullanici) -> Kullanici:
    if k.rol != Rol.yonetici:
        raise HTTPException(status.HTTP_403_FORBIDDEN, YETKI_YOK)
    return k


Ogrenci = Annotated[Kullanici, Depends(ogrenci)]
Yonetici = Annotated[Kullanici, Depends(yonetici)]
