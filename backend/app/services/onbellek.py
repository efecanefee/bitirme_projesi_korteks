"""Panel önbelleği (FOG-01: 100 eşzamanlı kullanıcıda panel ilk yükleme p95 ≤ 2 sn).

Anahtar `korteks:panel:{surum}:{ogrenci_id}:{gun}`:
- `surum` başarılı her senkronda artar → tüm öğrencilerin paneli tek işlemle geçersiz olur.
- `gun` üniversitenin saat dilimindeki tarih → "bugünkü dersler" gece yarısı yenilenir.
- Öğrenciye özel değişiklikte (duyuru okundu) yalnızca o öğrencinin anahtarı silinir.

Redis'e ulaşılamazsa panel doğrudan veritabanından hesaplanır; önbellek hiçbir isteği düşürmez.
"""

import logging
from typing import Literal

from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.redis import get_redis
from app.schemas.ogrenci import PanelOzeti
from app.services import akademik
from app.services import ogrenci as ogrenci_servisi

log = logging.getLogger(__name__)

ONEK = "korteks:panel:"
_SURUM = ONEK + "surum"

Durum = Literal["hit", "miss", "kapali"]


async def _anahtar(ogrenci_id: int) -> str:
    surum = await get_redis().get(_SURUM) or "0"
    return f"{ONEK}{surum}:{ogrenci_id}:{akademik.bugun().isoformat()}"


async def panel(oturum: AsyncSession, ogrenci_id: int) -> tuple[PanelOzeti, Durum]:
    sure = get_settings().panel_onbellek_sn
    if sure <= 0:
        return await ogrenci_servisi.panel(oturum, ogrenci_id), "kapali"
    try:
        anahtar = await _anahtar(ogrenci_id)
        if (kayitli := await get_redis().get(anahtar)) is not None:
            return PanelOzeti.model_validate_json(kayitli), "hit"
    except RedisError as e:
        log.warning("Panel önbelleği okunamadı (%s); veritabanından hesaplanıyor.", e)
        return await ogrenci_servisi.panel(oturum, ogrenci_id), "kapali"

    ozet = await ogrenci_servisi.panel(oturum, ogrenci_id)
    try:
        await get_redis().set(anahtar, ozet.model_dump_json(), ex=sure)
    except RedisError as e:
        log.warning("Panel önbelleğe yazılamadı: %s", e)
    return ozet, "miss"


async def ogrenciyi_gecersiz_kil(ogrenci_id: int) -> None:
    try:
        await get_redis().delete(await _anahtar(ogrenci_id))
    except RedisError as e:
        # Yazılamazsa eski panel en fazla TTL kadar görünür
        log.warning("Panel önbelleği temizlenemedi: %s", e)


async def tumunu_gecersiz_kil() -> None:
    try:
        await get_redis().incr(_SURUM)
    except RedisError as e:
        log.warning("Panel önbellek sürümü artırılamadı: %s", e)
