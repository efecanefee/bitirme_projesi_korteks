from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, enum_sutunu, simdi
from app.models.enums import Rol
from app.models.kurum import Bolum, Danisman


class Kullanici(Base):
    __tablename__ = "kullanici"

    id: Mapped[int] = mapped_column(primary_key=True)
    e_posta: Mapped[str] = mapped_column(sa.String(254), unique=True)
    sifre_ozeti: Mapped[str] = mapped_column(sa.String(255))
    ad_soyad: Mapped[str] = mapped_column(sa.String(120))
    rol: Mapped[Rol] = mapped_column(enum_sutunu(Rol, "rol"))
    ogrenci_no: Mapped[str | None] = mapped_column(sa.String(20), unique=True)
    bolum_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("bolum.id", ondelete="SET NULL"), index=True
    )
    danisman_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("danisman.id", ondelete="SET NULL"), index=True
    )
    sinif: Mapped[int | None] = mapped_column(sa.SmallInteger)
    aktif_mi: Mapped[bool] = mapped_column(default=True, server_default=sa.true())
    olusturma: Mapped[datetime] = mapped_column(default=simdi, server_default=sa.func.now())

    # Kullanıcı yanıtında bölüm adı her zaman gerekir: birlikte yüklenir
    bolum: Mapped[Bolum | None] = relationship(lazy="joined")
    danisman: Mapped[Danisman | None] = relationship()
    rizalar: Mapped[list["Riza"]] = relationship(
        back_populates="kullanici",
        order_by="(Riza.tarih.desc(), Riza.id.desc())",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        # Öğrencinin numarası olur, yöneticinin olmaz
        sa.CheckConstraint("(rol = 'ogrenci') = (ogrenci_no IS NOT NULL)", name="ogrenci_no_rol"),
    )


class Riza(Base):
    """KVKK onay geçmişi. Her onay/izin değişikliği yeni satırdır; güncel olan en sonuncusudur."""

    __tablename__ = "riza"

    id: Mapped[int] = mapped_column(primary_key=True)
    kullanici_id: Mapped[int] = mapped_column(
        sa.ForeignKey("kullanici.id", ondelete="CASCADE"), index=True
    )
    metin_surumu: Mapped[str] = mapped_column(sa.String(40))
    sohbet_degerlendirme: Mapped[bool]
    tarih: Mapped[datetime] = mapped_column(default=simdi, server_default=sa.func.now())

    kullanici: Mapped[Kullanici] = relationship(back_populates="rizalar")
