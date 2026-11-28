"""psg sinav turu ve senkron sayaclari

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-28
"""

from collections.abc import Sequence

import pgvector.sqlalchemy  # noqa: F401  (otomatik üretimde VECTOR için)
import sqlalchemy as sa

from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "etkinlik",
        sa.Column(
            "sinav_turu",
            sa.Enum(
                "vize",
                "final",
                "butunleme",
                "mazeret",
                "kisa_sinav",
                name="sinav_turu",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=True,
        ),
    )
    op.add_column(
        "senkron_log", sa.Column("silinen", sa.Integer(), server_default="0", nullable=False)
    )
    op.add_column(
        "senkron_log", sa.Column("atlanan", sa.Integer(), server_default="0", nullable=False)
    )


def downgrade() -> None:
    op.drop_column("senkron_log", "atlanan")
    op.drop_column("senkron_log", "silinen")
    op.drop_column("etkinlik", "sinav_turu")
