from fastapi import APIRouter

from app.api.v1 import araclar, asistan, kimlik, ogrenci, saglik, yonetici

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(saglik.router)
api_router.include_router(kimlik.router)
api_router.include_router(ogrenci.router)
api_router.include_router(araclar.router)
api_router.include_router(yonetici.router)
api_router.include_router(asistan.router)
