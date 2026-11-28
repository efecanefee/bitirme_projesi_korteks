"""arq işçisi: zamanlanmış ve elle başlatılan senkronlar.

arq app.worker.WorkerAyarlari
"""

from typing import Any

from arq import cron

from app.config import get_settings
from app.db import get_sessionmaker
from app.integrations.fabrika import baglayici_al
from app.models.enums import KaynakSistem
from app.rag.indeksleme import indeksle
from app.services.belgeler import INDEKS_ISI
from app.sync.calistirici import senkronize
from app.sync.kuyruk import ISI_ADI, redis_ayarlari


async def senkron_isi(ctx: dict[str, Any], sistem: str, log_id: int | None = None) -> int:
    async with get_sessionmaker()() as oturum:
        kayit = await senkronize(oturum, baglayici_al(KaynakSistem(sistem)), log_id=log_id)
        return kayit.id


async def zamanli_senkron(ctx: dict[str, Any]) -> None:
    # Sıra önemli: Pusula ve PSG kayıtları OBS'deki derslere bağlanır
    for sistem in (KaynakSistem.OBS, KaynakSistem.PUSULA, KaynakSistem.PSG):
        await senkron_isi(ctx, sistem.value)


async def belge_indeksle(ctx: dict[str, Any], belge_id: int) -> str | None:
    async with get_sessionmaker()() as oturum:
        belge = await indeksle(oturum, belge_id)
        return belge.indeks_durumu.value if belge else None


senkron_isi.__name__ = ISI_ADI
belge_indeksle.__name__ = INDEKS_ISI
_aralik = get_settings().senkron_araligi_dk


class WorkerAyarlari:
    functions = [senkron_isi, belge_indeksle]
    cron_jobs = [
        cron(
            zamanli_senkron,
            minute=set(range(0, 60, _aralik)) if _aralik < 60 else {0},
            run_at_startup=True,
        )
    ]
    redis_settings = redis_ayarlari()
    job_timeout = 120
