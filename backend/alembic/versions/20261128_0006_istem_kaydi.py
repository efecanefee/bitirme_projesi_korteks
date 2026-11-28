"""istem kaydi

Revision ID: 0006
Revises: 0005
Create Date: 2026-11-28
"""

from collections.abc import Sequence

import pgvector.sqlalchemy  # noqa: F401  (otomatik üretimde VECTOR için)
import sqlalchemy as sa

from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "istem_kaydi",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("sohbet_mesaji_id", sa.Integer(), nullable=True),
        sa.Column("saglayici", sa.String(length=60), nullable=False),
        sa.Column("istem", sa.Text(), nullable=False),
        sa.Column("yanit", sa.Text(), nullable=True),
        sa.Column("maskelenen", sa.Integer(), server_default="0", nullable=False),
        sa.Column("sure_ms", sa.Integer(), nullable=True),
        sa.Column(
            "tarih", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["sohbet_mesaji_id"],
            ["sohbet_mesaji.id"],
            name=op.f("fk_istem_kaydi_sohbet_mesaji_id_sohbet_mesaji"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_istem_kaydi")),
    )
    op.create_index(
        op.f("ix_istem_kaydi_sohbet_mesaji_id"), "istem_kaydi", ["sohbet_mesaji_id"], unique=False
    )
    op.create_index(op.f("ix_istem_kaydi_tarih"), "istem_kaydi", ["tarih"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_istem_kaydi_tarih"), table_name="istem_kaydi")
    op.drop_index(op.f("ix_istem_kaydi_sohbet_mesaji_id"), table_name="istem_kaydi")
    op.drop_table("istem_kaydi")
