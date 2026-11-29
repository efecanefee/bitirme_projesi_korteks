"""müfredat (AKTS bilgi paketi)

Revision ID: 0007
Revises: 0006
Create Date: 2026-11-29
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "mufredat_dersi",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("bolum_id", sa.Integer(), nullable=False),
        sa.Column("yariyil", sa.SmallInteger(), nullable=False),
        sa.Column("kod", sa.String(length=20), nullable=False),
        sa.Column("ad", sa.String(length=200), nullable=False),
        sa.Column(
            "tur",
            sa.Enum(
                "zorunlu", "secmeli", name="mufredat_tur", native_enum=False, create_constraint=True
            ),
            nullable=False,
        ),
        sa.Column("teorik", sa.SmallInteger(), nullable=False),
        sa.Column("uygulama", sa.SmallInteger(), nullable=False),
        sa.Column("kredi", sa.SmallInteger(), nullable=False),
        sa.Column("akts", sa.SmallInteger(), nullable=False),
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
        sa.CheckConstraint(
            "teorik >= 0 AND uygulama >= 0 AND kredi >= 0 AND akts > 0",
            name=op.f("ck_mufredat_dersi_yuk_pozitif"),
        ),
        sa.CheckConstraint(
            "yariyil BETWEEN 1 AND 12", name=op.f("ck_mufredat_dersi_yariyil_araligi")
        ),
        sa.ForeignKeyConstraint(
            ["bolum_id"],
            ["bolum.id"],
            name=op.f("fk_mufredat_dersi_bolum_id_bolum"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_mufredat_dersi")),
        sa.UniqueConstraint("bolum_id", "kod", name="uq_mufredat_dersi_bolum_kod"),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_mufredat_dersi_kaynak"),
    )


def downgrade() -> None:
    op.drop_table("mufredat_dersi")
