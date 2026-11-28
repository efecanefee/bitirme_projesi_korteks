"""Yönetici istatistikleri (FG-12): son 14 gün, üniversitenin saat dilimine göre."""

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import SohbetMesaji
from app.models.enums import Niyet
from app.schemas import yonetici as sema

GUN = 14


async def hesapla(oturum: AsyncSession, simdi: datetime | None = None) -> sema.YoneticiIstatistik:
    tz = ZoneInfo(get_settings().saat_dilimi)
    bugun = (simdi or datetime.now(UTC)).astimezone(tz).date()
    ilk = bugun - timedelta(days=GUN - 1)
    baslangic = datetime.combine(ilk, time(0), tzinfo=tz)
    pencere = SohbetMesaji.olusturma >= baslangic
    m = SohbetMesaji

    toplam, ort, p95, olumlu, degerlendirilen, bulunamadi = (
        await oturum.execute(
            sa.select(
                sa.func.count(),
                sa.func.coalesce(sa.func.avg(m.sure_ms), 0),
                sa.func.coalesce(sa.func.percentile_cont(0.95).within_group(m.sure_ms), 0),
                sa.func.count().filter(m.geri_bildirim == 1),
                sa.func.count().filter(m.geri_bildirim != 0),
                sa.func.count().filter(m.niyet == Niyet.bulunamadi),
            ).where(pencere)
        )
    ).one()

    niyetler = dict(
        (
            await oturum.execute(
                sa.select(m.niyet, sa.func.count()).where(pencere).group_by(m.niyet)
            )
        ).all()
    )
    yerel_gun = sa.func.date(sa.func.timezone(get_settings().saat_dilimi, m.olusturma))
    gunluk = {
        g: (n, o)
        for g, n, o in (
            await oturum.execute(
                sa.select(yerel_gun, sa.func.count(), sa.func.avg(m.sure_ms))
                .where(pencere)
                .group_by(yerel_gun)
            )
        ).all()
    }
    return sema.YoneticiIstatistik(
        toplam_soru=toplam,
        ortalama_sure_ms=round(ort),
        p95_sure_ms=round(p95),
        olumlu_oran=round(olumlu / degerlendirilen, 2) if degerlendirilen else 0.0,
        bulunamadi_oran=round(bulunamadi / toplam, 2) if toplam else 0.0,
        niyet_dagilimi=[sema.NiyetSayisi(niyet=n, sayi=niyetler.get(n, 0)) for n in Niyet],
        gunluk=[
            sema.GunlukIstatistik(
                tarih=g,
                soru=gunluk.get(g, (0, 0))[0],
                ortalama_sure_ms=round(gunluk.get(g, (0, 0))[1] or 0),
            )
            for g in (ilk + timedelta(days=i) for i in range(GUN))
        ],
    )
