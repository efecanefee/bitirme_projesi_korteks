"""Giriş, çıkış (belirteç iptali), kaba kuvvet sınırı ve KVKK rızası."""

import hashlib
from datetime import UTC, datetime

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.core.redis import get_redis
from app.core.security import SAHTE_OZET, Belirtec, sifre_dogrula
from app.models import Kullanici, Riza
from app.schemas import kimlik as sema

_IPTAL = "korteks:iptal:"
_DENEME = "korteks:giris-deneme:"


def kullanici_semasi(k: Kullanici) -> sema.Kullanici:
    # rizalar tarihe göre azalan sıralı; güncel rıza ilkidir
    son = k.rizalar[0] if k.rizalar else None
    return sema.Kullanici(
        id=k.id,
        ogrenci_no=k.ogrenci_no,
        ad_soyad=k.ad_soyad,
        e_posta=k.e_posta,
        rol=k.rol,
        bolum=k.bolum.ad if k.bolum else None,
        sinif=k.sinif,
        riza=sema.Riza.model_validate(son) if son else None,
    )


async def kimlik_dogrula(oturum: AsyncSession, e_posta: str, sifre: str) -> Kullanici | None:
    k = await oturum.scalar(
        sa.select(Kullanici)
        .where(Kullanici.e_posta == e_posta)
        .options(selectinload(Kullanici.rizalar))
    )
    # bcrypt CPU'yu bloklar; olay döngüsü dışında çalıştır
    dogru = await run_in_threadpool(sifre_dogrula, sifre, k.sifre_ozeti if k else SAHTE_OZET)
    if k is None or not dogru or not k.aktif_mi:
        return None
    return k


# ---------- Kaba kuvvet sınırı ----------


def _deneme_anahtari(e_posta: str, ip: str) -> str:
    # Anahtarda açık e-posta tutulmaz
    return _DENEME + hashlib.sha256(f"{e_posta}|{ip}".encode()).hexdigest()


async def giris_engelli_mi(e_posta: str, ip: str) -> bool:
    deger = await get_redis().get(_deneme_anahtari(e_posta, ip))
    return deger is not None and int(deger) >= get_settings().giris_deneme_siniri


async def basarisiz_giris(e_posta: str, ip: str) -> None:
    anahtar = _deneme_anahtari(e_posta, ip)
    r = get_redis()
    sayi = await r.incr(anahtar)
    if sayi == 1:
        await r.expire(anahtar, get_settings().giris_deneme_penceresi_sn)


async def denemeleri_sifirla(e_posta: str, ip: str) -> None:
    await get_redis().delete(_deneme_anahtari(e_posta, ip))


# ---------- Çıkış ----------


async def iptal_et(belirtec: Belirtec) -> None:
    kalan = int((belirtec.bitis - datetime.now(UTC)).total_seconds())
    if kalan > 0:
        await get_redis().set(_IPTAL + belirtec.jti, "1", ex=kalan)


async def iptal_edildi_mi(jti: str) -> bool:
    return bool(await get_redis().exists(_IPTAL + jti))


# ---------- KVKK ----------


async def riza_kaydet(oturum: AsyncSession, k: Kullanici, istek: sema.RizaIstegi) -> Kullanici:
    """Her değişiklik yeni satır: onay geçmişi denetim için korunur. Tarih sunucuda atanır."""
    yeni = Riza(
        kullanici_id=k.id,
        metin_surumu=istek.metin_surumu,
        sohbet_degerlendirme=istek.sohbet_degerlendirme,
        tarih=datetime.now(UTC),
    )
    oturum.add(yeni)
    await oturum.commit()
    await oturum.refresh(k, ["rizalar"])
    return k
