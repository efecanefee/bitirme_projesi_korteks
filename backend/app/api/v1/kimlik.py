from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials

from app.api.deps import AktifKullanici, Oturum, _bearer
from app.config import get_settings
from app.core.security import belirtec_coz, belirtec_olustur
from app.schemas import kimlik as sema
from app.services import kimlik as servis

router = APIRouter(prefix="/auth", tags=["kimlik"])


def _istemci_ip(request: Request) -> str:
    # uvicorn --proxy-headers, nginx'in X-Forwarded-For başlığından gerçek IP'yi koyar
    return request.client.host if request.client else "bilinmiyor"


@router.post("/login", response_model=sema.TokenYaniti, summary="Giriş")
async def giris(istek: sema.GirisIstegi, request: Request, oturum: Oturum) -> sema.TokenYaniti:
    ip = _istemci_ip(request)
    if await servis.giris_engelli_mi(istek.e_posta, ip):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Çok fazla hatalı deneme yaptın. Birkaç dakika sonra tekrar dene.",
        )
    k = await servis.kimlik_dogrula(oturum, istek.e_posta, istek.sifre)
    if k is None:
        await servis.basarisiz_giris(istek.e_posta, ip)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-posta veya şifre hatalı.")
    await servis.denemeleri_sifirla(istek.e_posta, ip)

    token, sure = belirtec_olustur(k.id, k.rol)
    return sema.TokenYaniti(
        access_token=token, expires_in=sure, kullanici=servis.kullanici_semasi(k)
    )


@router.get("/me", response_model=sema.Kullanici, summary="Oturumdaki kullanıcı")
async def ben(k: AktifKullanici) -> sema.Kullanici:
    return servis.kullanici_semasi(k)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, summary="Oturumu kapat")
async def cikis(request: Request) -> Response:
    # Süresi dolmuş/bozuk belirteçle de 204: istemci her durumda oturumu temizler
    kimlik: HTTPAuthorizationCredentials | None = await _bearer(request)
    belirtec = belirtec_coz(kimlik.credentials) if kimlik else None
    if belirtec is not None:
        await servis.iptal_et(belirtec)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put(
    "/riza",
    response_model=sema.Kullanici,
    summary="KVKK onayını kaydet veya sohbet değerlendirme iznini güncelle",
)
async def riza(istek: sema.RizaIstegi, k: AktifKullanici, oturum: Oturum) -> sema.Kullanici:
    if istek.metin_surumu not in get_settings().kvkk_surumleri:
        raise HTTPException(
            422,
            "Aydınlatma metninin bu sürümü geçerli değil. Sayfayı yenileyip tekrar dene.",
        )
    k = await servis.riza_kaydet(oturum, k, istek)
    return servis.kullanici_semasi(k)
