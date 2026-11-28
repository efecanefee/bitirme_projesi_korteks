from datetime import UTC, datetime
from enum import StrEnum

import sqlalchemy as sa
from sqlalchemy.orm import DeclarativeBase, Mapped, declared_attr, mapped_column

from app.models.enums import KaynakSistem

# Kısıt adları sabit olsun ki Alembic göçleri her ortamda aynı adları üretsin
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


def simdi() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    metadata = sa.MetaData(naming_convention=NAMING_CONVENTION)
    type_annotation_map = {datetime: sa.DateTime(timezone=True)}


def enum_sutunu(enum: type[StrEnum], ad: str) -> sa.Enum:
    """VARCHAR + CHECK. Yerel PG enum yerine: yeni değer eklemek tek satırlık göç olur."""
    return sa.Enum(
        enum,
        name=ad,
        native_enum=False,
        create_constraint=True,
        length=max(len(e.value) for e in enum),
        values_callable=lambda e: [x.value for x in e],
        validate_strings=True,
    )


class SenkronKaynagi:
    """OBS/Pusula/PSG'den gelen kayıtların ortak alanları (FG-04, FOG-09).

    (kaynak_sistem, dis_kimlik) çifti kaynak sistemdeki kaydı tekil belirtir;
    senkronizasyon bu çift üzerinden idempotent upsert yapar.
    """

    @declared_attr
    def kaynak_sistem(cls) -> Mapped[KaynakSistem]:
        return mapped_column(enum_sutunu(KaynakSistem, "kaynak_sistem"))

    dis_kimlik: Mapped[str] = mapped_column(sa.String(64))
    son_senkron: Mapped[datetime] = mapped_column(default=simdi)
