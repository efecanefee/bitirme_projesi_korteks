"""YZ modülünün uygulayacağı arayüz.

    class BenimAsistanim:
        async def yanitla(self, soru: str, baglam: AsistanBaglami) -> YanitTaslagi: ...

`ASISTAN=paket.modul:Sinif` ile takılır. Asistan öğrencinin adını veya numarasını görmez;
kişisel veriye yalnızca bağlamdaki araçlarla, o da oturumdaki öğrenciyle sınırlı erişir (FG-10).
LLM çağrıları `baglam.llm` üzerinden yapılmalıdır: istem kişisel veri kalkanından geçer ve
kaydedilir (FOG-07).
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Protocol

from app.models.enums import BelgeTur, DegerlendirmeTur, Niyet
from app.schemas.araclar import FinalGerekliSonuc, NeOlurSonuc
from app.schemas.ogrenci import Etkinlik
from app.services.araclar import KalanDevamsizlik


@dataclass(frozen=True)
class DersBilgisi:
    kod: str
    ad: str


@dataclass(frozen=True)
class BelgeSonucu:
    belge_id: int
    belge_basligi: str
    belge_turu: BelgeTur
    madde: str | None
    sayfa: str | None
    metin: str
    benzerlik: float  # 0–1


@dataclass
class YanitTaslagi:
    cevap: str
    niyet: Niyet
    # Sözleşmedeki YanitKaynagi biçiminde (tip: belge | kisisel_veri | arac)
    kaynaklar: list[dict[str, Any]] = field(default_factory=list)
    onerilen_birim: str | None = None
    # Belge aramasındaki en yüksek benzerlik (FG-12 istatistikleri için)
    en_yuksek_benzerlik: float | None = None


class AsistanBaglami(Protocol):
    """Asistanın erişebildiği her şey. Kimlik bilgisi içermez."""

    dersler: list[DersBilgisi]  # aktif dönem dersleri
    ders_kodu: str | None  # soru bir ders sayfasından geldiyse
    simdi: datetime

    async def final_gerekli_puan(self, ders_kodu: str) -> FinalGerekliSonuc | None: ...
    async def kalan_devamsizlik(self, ders_kodu: str | None = None) -> list[KalanDevamsizlik]: ...
    async def ne_olur(
        self,
        ders_kodu: str,
        puanlar: dict[DegerlendirmeTur, float],
        butunleme: float | None = None,
    ) -> NeOlurSonuc | None:
        """Varsayımsal puanlar (ör. {final: 70}) → dönem sonu, tahmini harf, GNO.

        Ders yoksa None; tür derste yoksa veya birden fazlaysa SenaryoHatasi.
        """
        ...

    async def yaklasan_etkinlikler(self, gun: int = 7) -> list[Etkinlik]: ...
    async def sinavlar(self) -> list[Etkinlik]: ...
    async def belge_ara(self, sorgu: str, k: int = 5) -> list[BelgeSonucu]: ...

    async def llm(self, istem: str, cagir: Callable[[str], Awaitable[str]], saglayici: str) -> str:
        """İstemi kalkandan geçirip `cagir` ile gönderir, kaydeder ve yanıtı döndürür."""
        ...


class Asistan(Protocol):
    async def yanitla(self, soru: str, baglam: AsistanBaglami) -> YanitTaslagi: ...
