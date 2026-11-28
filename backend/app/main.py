from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1 import api_router
from app.config import get_settings

# Sözleşme: hata gövdesi {"detail": "Türkçe, kullanıcıya gösterilebilir mesaj"}
_VARSAYILAN_MESAJLAR = {
    404: "Aradığın kaynak bulunamadı.",
    405: "Bu işlem bu adreste desteklenmiyor.",
}


def create_app() -> FastAPI:
    settings = get_settings()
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

    app.include_router(api_router)
    return app


app = create_app()
