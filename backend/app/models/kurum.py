"""Bölüm ve akademik danışman (ER: KULLANICI.bolum_id, danisman_id). OBS'den gelir."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, SenkronKaynagi


class Bolum(SenkronKaynagi, Base):
    __tablename__ = "bolum"

    id: Mapped[int] = mapped_column(primary_key=True)
    ad: Mapped[str] = mapped_column(sa.String(160))
    program: Mapped[str | None] = mapped_column(sa.String(200))
    fakulte: Mapped[str] = mapped_column(sa.String(160))
    yerleske: Mapped[str | None] = mapped_column(sa.String(160))

    __table_args__ = (sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_bolum_kaynak"),)


class Danisman(SenkronKaynagi, Base):
    """Akademik danışman. Öğretim elemanı paneli kapsam dışı: danışman sisteme giriş yapmaz."""

    __tablename__ = "danisman"

    id: Mapped[int] = mapped_column(primary_key=True)
    bolum_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("bolum.id", ondelete="SET NULL"), index=True
    )
    unvan: Mapped[str] = mapped_column(sa.String(60))
    ad_soyad: Mapped[str] = mapped_column(sa.String(120))
    e_posta: Mapped[str] = mapped_column(sa.String(254))
    ofis: Mapped[str | None] = mapped_column(sa.String(160))
    gorusme_saatleri: Mapped[str | None] = mapped_column(sa.String(200))

    bolum: Mapped[Bolum | None] = relationship()

    __table_args__ = (
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_danisman_kaynak"),
    )
