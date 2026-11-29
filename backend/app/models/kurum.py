"""Bölüm ve akademik danışman (ER: KULLANICI.bolum_id, danisman_id). OBS'den gelir."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, SenkronKaynagi, enum_sutunu
from app.models.enums import MufredatTur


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


class MufredatDersi(SenkronKaynagi, Base):
    """Bölümün ders planındaki ders (AKTS bilgi paketi). OBS'den gelir.

    Öğrencinin bu dersi alıp almadığı DERS_KAYDI'ndan ders koduyla çıkarılır.
    """

    __tablename__ = "mufredat_dersi"

    id: Mapped[int] = mapped_column(primary_key=True)
    bolum_id: Mapped[int] = mapped_column(sa.ForeignKey("bolum.id", ondelete="CASCADE"))
    yariyil: Mapped[int] = mapped_column(sa.SmallInteger)
    kod: Mapped[str] = mapped_column(sa.String(20))
    ad: Mapped[str] = mapped_column(sa.String(200))
    tur: Mapped[MufredatTur] = mapped_column(enum_sutunu(MufredatTur, "mufredat_tur"))
    teorik: Mapped[int] = mapped_column(sa.SmallInteger)
    uygulama: Mapped[int] = mapped_column(sa.SmallInteger)
    kredi: Mapped[int] = mapped_column(sa.SmallInteger)
    akts: Mapped[int] = mapped_column(sa.SmallInteger)

    __table_args__ = (
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_mufredat_dersi_kaynak"),
        sa.UniqueConstraint("bolum_id", "kod", name="uq_mufredat_dersi_bolum_kod"),
        sa.CheckConstraint("yariyil BETWEEN 1 AND 12", name="yariyil_araligi"),
        sa.CheckConstraint(
            "teorik >= 0 AND uygulama >= 0 AND kredi >= 0 AND akts > 0", name="yuk_pozitif"
        ),
    )
