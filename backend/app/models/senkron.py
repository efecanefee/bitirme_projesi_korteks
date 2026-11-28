from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, enum_sutunu, simdi
from app.models.enums import KaynakSistem, SenkronDurum


class SenkronLog(Base):
    """SENKRON_LOG: her senkronizasyon çalışması bir satır (FOG-09)."""

    __tablename__ = "senkron_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    kaynak_sistem: Mapped[KaynakSistem] = mapped_column(enum_sutunu(KaynakSistem, "kaynak_sistem"))
    baslangic: Mapped[datetime] = mapped_column(default=simdi)
    bitis: Mapped[datetime | None]
    durum: Mapped[SenkronDurum] = mapped_column(enum_sutunu(SenkronDurum, "senkron_durum"))
    hata: Mapped[str | None] = mapped_column(sa.Text)
    # Ayrıntı (yönetici paneli): eklenen, içeriği değişen, kaynakta silinen ve eşleşemediği
    # için atlanan kayıt sayıları (ör. henüz senkronlanmamış bir derse ait etkinlik)
    eklenen: Mapped[int] = mapped_column(default=0, server_default="0")
    guncellenen: Mapped[int] = mapped_column(default=0, server_default="0")
    silinen: Mapped[int] = mapped_column(default=0, server_default="0")
    atlanan: Mapped[int] = mapped_column(default=0, server_default="0")
    # Elle tetiklendiyse yöneticinin kimliği
    baslatan_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("kullanici.id", ondelete="SET NULL")
    )

    __table_args__ = (
        sa.Index("ix_senkron_log_sistem_baslangic", "kaynak_sistem", sa.text("baslangic DESC")),
    )
