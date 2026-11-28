"""RAG belgeleri (FG-06). Parçalama altyapısı sunucuda; embedding YZ modülünden gelir."""

from datetime import datetime

import sqlalchemy as sa
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects.postgresql import TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, enum_sutunu, simdi
from app.models.enums import BelgeTur, IndeksDurumu

# Embedding boyutu sütun tipinin parçası; değişirse yeni göç gerekir.
# 1024: çok dilli modellerin (ör. bge-m3, multilingual-e5-large) ortak boyutu.
EMBEDDING_BOYUTU = 1024


class Belge(Base):
    __tablename__ = "belge"

    id: Mapped[int] = mapped_column(primary_key=True)
    ders_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("ders.id", ondelete="SET NULL"), index=True
    )
    baslik: Mapped[str] = mapped_column(sa.String(200))
    tur: Mapped[BelgeTur] = mapped_column(enum_sutunu(BelgeTur, "belge_tur"))
    surum: Mapped[int] = mapped_column(sa.SmallInteger, default=1)
    aktif_mi: Mapped[bool] = mapped_column(default=True, server_default=sa.true())
    yukleme_tarihi: Mapped[datetime] = mapped_column(default=simdi, server_default=sa.func.now())
    indeks_durumu: Mapped[IndeksDurumu] = mapped_column(
        enum_sutunu(IndeksDurumu, "indeks_durumu"), default=IndeksDurumu.bekliyor
    )
    indeks_hatasi: Mapped[str | None] = mapped_column(sa.Text)
    # Dosya bilgisi: içerik diskte/nesne deposunda, burada yalnızca üst veri
    dosya_adi: Mapped[str] = mapped_column(sa.String(255))
    mime_turu: Mapped[str] = mapped_column(sa.String(100))
    boyut_bayt: Mapped[int] = mapped_column(sa.Integer)
    sha256: Mapped[str] = mapped_column(sa.String(64))
    depolama_yolu: Mapped[str] = mapped_column(sa.String(500))
    yukleyen_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("kullanici.id", ondelete="SET NULL")
    )

    parcalar: Mapped[list["BelgeParcasi"]] = relationship(
        back_populates="belge", order_by="BelgeParcasi.sira", cascade="all, delete-orphan"
    )

    __table_args__ = (
        sa.UniqueConstraint("baslik", "surum", name="uq_belge_baslik_surum"),
        # Aynı başlığın en fazla bir aktif sürümü olur
        sa.Index(
            "uq_belge_aktif_baslik",
            "baslik",
            unique=True,
            postgresql_where=sa.text("aktif_mi"),
        ),
    )


class BelgeParcasi(Base):
    __tablename__ = "belge_parcasi"

    id: Mapped[int] = mapped_column(primary_key=True)
    belge_id: Mapped[int] = mapped_column(sa.ForeignKey("belge.id", ondelete="CASCADE"))
    sira: Mapped[int] = mapped_column(sa.Integer)
    metin: Mapped[str] = mapped_column(sa.Text)
    madde: Mapped[str | None] = mapped_column(sa.String(40))
    sayfa: Mapped[str | None] = mapped_column(sa.String(20))
    embedding: Mapped[list[float] | None] = mapped_column(Vector(EMBEDDING_BOYUTU))
    # Hibrit arama için anahtar kelime tarafı (Türkçe kök bulma)
    arama: Mapped[str] = mapped_column(
        TSVECTOR, sa.Computed("to_tsvector('turkish', metin)", persisted=True)
    )

    belge: Mapped[Belge] = relationship(back_populates="parcalar")

    __table_args__ = (
        sa.UniqueConstraint("belge_id", "sira", name="uq_belge_parcasi_sira"),
        sa.Index(
            "ix_belge_parcasi_embedding",
            "embedding",
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
        sa.Index("ix_belge_parcasi_arama", "arama", postgresql_using="gin"),
    )
