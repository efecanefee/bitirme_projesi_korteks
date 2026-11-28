"""Senkron işini başlatma: arq kuyruğu (üretim) veya aynı istek içinde (geliştirme/test)."""

from datetime import UTC, datetime, timedelta

import sqlalchemy as sa
from arq import create_pool
from arq.connections import ArqRedis, RedisSettings
from arq.jobs import Job
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.integrations.fabrika import baglayici_al
from app.models import SenkronLog
from app.models.enums import KaynakSistem, SenkronDurum
from app.sync.calistirici import senkronize

ISI_ADI = "senkron_isi"
# Bu süreden eski "çalışıyor" kaydı takılmış sayılır (işçi çöktü vb.)
TAKILMA_SURESI = timedelta(minutes=10)

_havuz: ArqRedis | None = None


def redis_ayarlari() -> RedisSettings:
    return RedisSettings.from_dsn(get_settings().redis_url)


async def havuz() -> ArqRedis:
    global _havuz
    if _havuz is None:
        _havuz = await create_pool(redis_ayarlari())
    return _havuz


async def calisan_var_mi(oturum: AsyncSession, sistem: KaynakSistem) -> bool:
    sinir = datetime.now(UTC) - TAKILMA_SURESI
    return (
        await oturum.scalar(
            sa.select(SenkronLog.id).where(
                SenkronLog.kaynak_sistem == sistem,
                SenkronLog.durum == SenkronDurum.calisiyor,
                SenkronLog.baslangic > sinir,
            )
        )
    ) is not None


async def baslat(
    oturum: AsyncSession, sistem: KaynakSistem, baslatan_id: int | None, bekle_sn: float = 35
) -> SenkronLog:
    """Senkronu başlatır; bitmesini en fazla `bekle_sn` bekler ve güncel günlük satırını döndürür.

    Arayüz yanıttan sonra günlüğü bir kez yeniler; çoğu senkron bu sürede biter. Bitmezse
    "çalışıyor" satırı döner, sonuç günlükte görünür.
    """
    if get_settings().senkron_kipi == "aninda":
        return await senkronize(oturum, baglayici_al(sistem), baslatan_id=baslatan_id)

    kayit = SenkronLog(kaynak_sistem=sistem, baslatan_id=baslatan_id, durum=SenkronDurum.calisiyor)
    oturum.add(kayit)
    await oturum.commit()
    is_: Job | None = await (await havuz()).enqueue_job(
        ISI_ADI, sistem.value, kayit.id, _job_id=f"senkron:{kayit.id}"
    )
    if is_ is not None:
        try:
            await is_.result(timeout=bekle_sn)
        except TimeoutError:
            pass
    await oturum.refresh(kayit)
    return kayit
