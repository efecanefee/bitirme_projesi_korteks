"""akademik takvim ve akts

Revision ID: 0004
Revises: 0003
Create Date: 2026-11-28
"""

from collections.abc import Sequence

import pgvector.sqlalchemy  # noqa: F401  (otomatik üretimde VECTOR için)
import sqlalchemy as sa

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "akademik_donem",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ad", sa.String(length=40), nullable=False),
        sa.Column("kisa_ad", sa.String(length=40), nullable=False),
        sa.Column("baslangic", sa.Date(), nullable=False),
        sa.Column("bitis", sa.Date(), nullable=False),
        sa.Column("toplam_hafta", sa.SmallInteger(), nullable=False),
        sa.Column("dis_kimlik", sa.String(length=64), nullable=False),
        sa.Column("son_senkron", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "kaynak_sistem",
            sa.Enum(
                "OBS",
                "PUSULA",
                "PSG",
                name="kaynak_sistem",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.CheckConstraint("bitis > baslangic", name=op.f("ck_akademik_donem_tarih_sirasi")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_akademik_donem")),
        sa.UniqueConstraint("ad", name=op.f("uq_akademik_donem_ad")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_akademik_donem_kaynak"),
    )
    op.create_table(
        "akademik_takvim",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("donem_id", sa.Integer(), nullable=False),
        sa.Column(
            "tur",
            sa.Enum(
                "ders_kaydi",
                "ders_baslangic",
                "ekle_birak",
                "ara_sinav",
                "mazeret",
                "ders_bitis",
                "final",
                "butunleme",
                "tatil",
                "diger",
                name="takvim_tur",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("baslik", sa.String(length=200), nullable=False),
        sa.Column("baslangic", sa.Date(), nullable=False),
        sa.Column("bitis", sa.Date(), nullable=False),
        sa.Column("dis_kimlik", sa.String(length=64), nullable=False),
        sa.Column("son_senkron", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "kaynak_sistem",
            sa.Enum(
                "OBS",
                "PUSULA",
                "PSG",
                name="kaynak_sistem",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.CheckConstraint("bitis >= baslangic", name=op.f("ck_akademik_takvim_tarih_sirasi")),
        sa.ForeignKeyConstraint(
            ["donem_id"],
            ["akademik_donem.id"],
            name=op.f("fk_akademik_takvim_donem_id_akademik_donem"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_akademik_takvim")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_akademik_takvim_kaynak"),
    )
    op.create_index(
        op.f("ix_akademik_takvim_donem_id"), "akademik_takvim", ["donem_id"], unique=False
    )
    op.add_column("ders", sa.Column("akts", sa.SmallInteger(), nullable=True))


def downgrade() -> None:
    op.drop_column("ders", "akts")
    op.drop_index(op.f("ix_akademik_takvim_donem_id"), table_name="akademik_takvim")
    op.drop_table("akademik_takvim")
    op.drop_table("akademik_donem")
