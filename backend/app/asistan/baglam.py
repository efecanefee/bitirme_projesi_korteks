"""AsistanBaglami'nın sunucu uygulaması: araçlar, belge araması ve kalkanlı LLM çağrısı.

Öğrenci kimliği yalnızca bu nesnenin içinde (araçları doğru öğrenciyle çağırmak ve kalkan için)
tutulur; asistana açılan hiçbir alan ad, numara veya e-posta içermez.
"""

import time
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.asistan import arama
from app.asistan.arayuz import BelgeSonucu, DersBilgisi
from app.asistan.kalkan import Kalkan, Kimlik
from app.models import IstemKaydi, Kullanici
from app.models.enums import DegerlendirmeTur, EtkinlikTur
from app.schemas.araclar import FinalGerekliSonuc, NeOlurSonuc
from app.schemas.ogrenci import Etkinlik
from app.services import araclar, ogrenci
from app.services.araclar import KalanDevamsizlik


class SunucuBaglami:
    def __init__(
        self,
        oturum: AsyncSession,
        kullanici: Kullanici,
        dersler: list[DersBilgisi],
        ders_kodu: str | None,
        simdi: datetime | None = None,
    ) -> None:
        self._oturum = oturum
        self._ogrenci_id = kullanici.id
        self._kalkan = Kalkan([Kimlik(kullanici.ad_soyad, kullanici.ogrenci_no, kullanici.e_posta)])
        self.dersler = dersler
        self.ders_kodu = ders_kodu
        self.simdi = simdi or datetime.now(UTC)
        self.istemler: list[IstemKaydi] = []  # mesaj kaydedilince ona bağlanır

    async def final_gerekli_puan(self, ders_kodu: str) -> FinalGerekliSonuc | None:
        return await araclar.final_gerekli_puan(self._oturum, self._ogrenci_id, ders_kodu)

    async def kalan_devamsizlik(self, ders_kodu: str | None = None) -> list[KalanDevamsizlik]:
        return await araclar.kalan_devamsizlik(self._oturum, self._ogrenci_id, ders_kodu)

    async def ne_olur(
        self,
        ders_kodu: str,
        puanlar: dict[DegerlendirmeTur, float],
        butunleme: float | None = None,
    ) -> NeOlurSonuc | None:
        return await araclar.ne_olur_turle(
            self._oturum, self._ogrenci_id, ders_kodu, puanlar, butunleme
        )

    async def yaklasan_etkinlikler(self, gun: int = 7) -> list[Etkinlik]:
        return await araclar.yaklasan_etkinlikler(self._oturum, self._ogrenci_id, self.simdi, gun)

    async def sinavlar(self) -> list[Etkinlik]:
        """Yaklaşan sınavlar (PSG), tarihe göre."""
        return await ogrenci.etkinlikler(
            self._oturum, self._ogrenci_id, self.simdi, self.simdi + timedelta(days=180),
            EtkinlikTur.sinav,
        )  # fmt: skip

    async def belge_ara(self, sorgu: str, k: int = 5) -> list[BelgeSonucu]:
        return await arama.ara(self._oturum, sorgu, k)

    async def llm(self, istem: str, cagir: Callable[[str], Awaitable[str]], saglayici: str) -> str:
        temiz, maskelenen = self._kalkan.temizle(istem)
        t0 = time.monotonic()
        yanit = await cagir(temiz)
        kayit = IstemKaydi(
            saglayici=saglayici, istem=temiz, yanit=yanit, maskelenen=maskelenen,
            sure_ms=round((time.monotonic() - t0) * 1000),
        )  # fmt: skip
        self._oturum.add(kayit)
        self.istemler.append(kayit)
        return yanit
