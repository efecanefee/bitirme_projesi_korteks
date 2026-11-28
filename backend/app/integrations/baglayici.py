from typing import Protocol

from app.integrations.kayitlar import SenkronPaketi
from app.models.enums import KaynakSistem


class BaglayiciHatasi(Exception):
    """Kaynak sisteme ulaşılamadı veya yanıt geçersiz. Mesaj yönetici paneline yazılır."""


class Baglayici(Protocol):
    """Bir kaynak sistemin adaptörü. Salt okur: kaynak sisteme hiçbir şey yazmaz (kapsam dışı)."""

    sistem: KaynakSistem

    async def getir(self) -> SenkronPaketi:
        """Sistemin güncel tam görüntüsü. Erişim hatasında BaglayiciHatasi."""
        ...
