"""ER diyagramı tabloları. Alembic otomatik üretim için tüm modeller buradan içe aktarılır."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


__all__ = ["Base"]
