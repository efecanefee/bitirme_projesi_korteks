from fastapi import APIRouter

from app.api.v1 import kimlik, saglik

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(saglik.router)
api_router.include_router(kimlik.router)
