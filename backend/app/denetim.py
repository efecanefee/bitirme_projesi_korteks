"""FOG-07 denetimi: LLM'e gönderilen istem kayıtlarında ad ve öğrenci numarası var mı?

Rapor Tablo 4: "LLM'e gönderilen istem kayıtlarında ad ve öğrenci numarası bulunmaması
(log denetimi, %100)". Tüm kayıtlar, sistemdeki tüm kullanıcıların ad/soyad, numara ve
e-postasına ve genel kalıplara karşı taranır.

    python -m app.denetim          # ihlal varsa çıkış kodu 1
"""

import asyncio
import sys
from dataclasses import dataclass, field

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.asistan.kalkan import Kalkan, Kimlik
from app.db import get_engine, get_sessionmaker
from app.models import IstemKaydi, Kullanici


@dataclass
class DenetimSonucu:
    toplam: int = 0
    ihlalli: dict[int, list[str]] = field(default_factory=dict)  # istem_kaydi.id → türler

    @property
    def temiz_oran(self) -> float:
        return 1.0 if self.toplam == 0 else (self.toplam - len(self.ihlalli)) / self.toplam


async def denetle(oturum: AsyncSession) -> DenetimSonucu:
    kullanicilar = (
        await oturum.execute(sa.select(Kullanici.ad_soyad, Kullanici.ogrenci_no, Kullanici.e_posta))
    ).all()
    kalkan = Kalkan([Kimlik(a, n, e) for a, n, e in kullanicilar])
    sonuc = DenetimSonucu()
    # Akışla oku: kayıt tablosu büyüse de bellekte tutulmaz
    akis = await oturum.stream(
        sa.select(IstemKaydi.id, IstemKaydi.istem).execution_options(yield_per=500)
    )
    async for kayit_id, istem in akis:
        sonuc.toplam += 1
        if bulunan := kalkan.ihlaller(istem):
            sonuc.ihlalli[kayit_id] = bulunan
    return sonuc


async def _calistir() -> int:
    async with get_sessionmaker()() as oturum:
        s = await denetle(oturum)
    await get_engine().dispose()
    print(f"FOG-07 denetimi: {s.toplam} istem kaydı, temiz oranı %{s.temiz_oran * 100:.1f}")
    for kayit_id, turler in sorted(s.ihlalli.items()):
        print(f"  ihlal: istem_kaydi.id={kayit_id} ({', '.join(turler)})")
    return 0 if not s.ihlalli else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(_calistir()))
