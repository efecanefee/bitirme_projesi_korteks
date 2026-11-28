"""Akademik dönem ve akademik takvim (FG-02: OBS'den senkronlanır)."""

from datetime import date

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, SenkronKaynagi, enum_sutunu
from app.models.enums import TakvimTur


class AkademikDonem(SenkronKaynagi, Base):
    """Yarıyıl. DERS.donem bu tablonun `ad` alanıyla eşleşir (ör. "2026–2027 Güz")."""

    __tablename__ = "akademik_donem"

    id: Mapped[int] = mapped_column(primary_key=True)
    ad: Mapped[str] = mapped_column(sa.String(40), unique=True)
    kisa_ad: Mapped[str] = mapped_column(sa.String(40))
    baslangic: Mapped[date]
    bitis: Mapped[date]
    toplam_hafta: Mapped[int] = mapped_column(sa.SmallInteger)

    olaylar: Mapped[list["AkademikTakvimOlayi"]] = relationship(
        back_populates="donem",
        order_by="AkademikTakvimOlayi.baslangic",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_akademik_donem_kaynak"),
        sa.CheckConstraint("bitis > baslangic", name="tarih_sirasi"),
    )


class AkademikTakvimOlayi(SenkronKaynagi, Base):
    __tablename__ = "akademik_takvim"

    id: Mapped[int] = mapped_column(primary_key=True)
    donem_id: Mapped[int] = mapped_column(
        sa.ForeignKey("akademik_donem.id", ondelete="CASCADE"), index=True
    )
    tur: Mapped[TakvimTur] = mapped_column(enum_sutunu(TakvimTur, "takvim_tur"))
    baslik: Mapped[str] = mapped_column(sa.String(200))
    baslangic: Mapped[date]
    bitis: Mapped[date]

    donem: Mapped[AkademikDonem] = relationship(back_populates="olaylar")

    __table_args__ = (
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_akademik_takvim_kaynak"),
        sa.CheckConstraint("bitis >= baslangic", name="tarih_sirasi"),
    )
