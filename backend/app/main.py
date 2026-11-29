from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Receive, Scope, Send

from app.api.v1 import api_router
from app.config import get_settings
from app.core import log

# Sözleşme: hata gövdesi {"detail": "Türkçe, kullanıcıya gösterilebilir mesaj"}
_VARSAYILAN_MESAJLAR = {
    404: "Aradığın kaynak bulunamadı.",
    405: "Bu işlem bu adreste desteklenmiyor.",
}


# Doğrulama hatası konumundaki bölüm adları (alan adı değil)
_KONUMLAR = {"body", "query", "path", "header", "cookie"}


_GECERSIZ_KARAKTER = "İstekte geçersiz karakter var."


class NulReddi:
    """Yol veya sorgu dizesinde NUL (\\x00) olan isteği veritabanına ulaşmadan 422 ile reddeder.

    PostgreSQL metin alanları NUL kabul etmez; kontrolsüz kalırsa 500 döner (OWASP ZAP bulgusu).
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            sorgu = scope.get("query_string", b"").lower()
            if "\x00" in scope.get("path", "") or b"%00" in sorgu or b"\x00" in sorgu:
                yanit = JSONResponse({"detail": _GECERSIZ_KARAKTER}, status_code=422)
                await yanit(scope, receive, send)
                return
        await self.app(scope, receive, send)


def create_app() -> FastAPI:
    settings = get_settings()
    log.kur()
    app = FastAPI(
        title="Korteks API",
        version="0.1.0",
        openapi_url="/api/v1/openapi.json",
        docs_url="/api/v1/docs",
        redoc_url=None,
    )

    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_methods=["*"],
            allow_headers=["Authorization", "Content-Type"],
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_hatasi(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        detail = exc.detail
        # Starlette'in İngilizce varsayılanlarını ("Not Found" vb.) Türkçeleştir
        if not isinstance(detail, str) or detail in {"Not Found", "Method Not Allowed"}:
            detail = _VARSAYILAN_MESAJLAR.get(exc.status_code, "İstek işlenemedi.")
        return JSONResponse({"detail": detail}, status_code=exc.status_code, headers=exc.headers)

    @app.exception_handler(DataError)
    async def veri_hatasi(_: Request, exc: DataError) -> JSONResponse:
        # JSON gövdesinden gelen NUL gibi, doğrulamadan geçip veritabanının reddettiği değerler
        if "NUL" in str(exc.orig):
            return JSONResponse({"detail": _GECERSIZ_KARAKTER}, status_code=422)
        raise exc

    @app.exception_handler(RequestValidationError)
    async def dogrulama_hatasi(_: Request, exc: RequestValidationError) -> JSONResponse:
        # Sözleşme detail'i metin ister; hangi alanın hatalı olduğu da yazılır
        alanlar = sorted(
            {
                str(e["loc"][-1])
                for e in exc.errors()
                if e.get("loc") and e["loc"][-1] not in _KONUMLAR
            }
        )
        ek = f" ({', '.join(alanlar)})" if alanlar else ""
        return JSONResponse({"detail": f"Gönderilen bilgiler geçersiz{ek}."}, status_code=422)

    app.include_router(api_router)
    app.add_middleware(NulReddi)
    return app


app = create_app()
