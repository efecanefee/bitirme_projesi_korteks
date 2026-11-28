"""bolum ve danisman

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-28
"""

from collections.abc import Sequence

import pgvector.sqlalchemy  # noqa: F401  (otomatik üretimde VECTOR için)
import sqlalchemy as sa

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "bolum",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ad", sa.String(length=160), nullable=False),
        sa.Column("program", sa.String(length=200), nullable=True),
        sa.Column("fakulte", sa.String(length=160), nullable=False),
        sa.Column("yerleske", sa.String(length=160), nullable=True),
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
        sa.PrimaryKeyConstraint("id", name=op.f("pk_bolum")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_bolum_kaynak"),
    )
    op.create_table(
        "danisman",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("bolum_id", sa.Integer(), nullable=True),
        sa.Column("unvan", sa.String(length=60), nullable=False),
        sa.Column("ad_soyad", sa.String(length=120), nullable=False),
        sa.Column("e_posta", sa.String(length=254), nullable=False),
        sa.Column("ofis", sa.String(length=160), nullable=True),
        sa.Column("gorusme_saatleri", sa.String(length=200), nullable=True),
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
        sa.ForeignKeyConstraint(
            ["bolum_id"], ["bolum.id"], name=op.f("fk_danisman_bolum_id_bolum"), ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_danisman")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_danisman_kaynak"),
    )
    op.create_index(op.f("ix_danisman_bolum_id"), "danisman", ["bolum_id"], unique=False)
    op.add_column("kullanici", sa.Column("bolum_id", sa.Integer(), nullable=True))
    op.add_column("kullanici", sa.Column("danisman_id", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_kullanici_bolum_id"), "kullanici", ["bolum_id"], unique=False)
    op.create_index(op.f("ix_kullanici_danisman_id"), "kullanici", ["danisman_id"], unique=False)
    op.create_foreign_key(
        op.f("fk_kullanici_danisman_id_danisman"),
        "kullanici",
        "danisman",
        ["danisman_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_foreign_key(
        op.f("fk_kullanici_bolum_id_bolum"),
        "kullanici",
        "bolum",
        ["bolum_id"],
        ["id"],
        ondelete="SET NULL",
    )
    # Veri taşıma: mevcut bölüm adları bolum tablosuna, kullanıcılar yeni anahtara
    op.execute(
        """
        INSERT INTO bolum (ad, fakulte, kaynak_sistem, dis_kimlik, son_senkron)
        SELECT DISTINCT bolum, 'Belirtilmemiş', 'OBS', 'goc:' || bolum, now()
        FROM kullanici WHERE bolum IS NOT NULL
        """
    )
    op.execute(
        """
        UPDATE kullanici k SET bolum_id = b.id
        FROM bolum b WHERE b.dis_kimlik = 'goc:' || k.bolum
        """
    )
    op.drop_column("kullanici", "bolum")


def downgrade() -> None:
    op.add_column(
        "kullanici", sa.Column("bolum", sa.VARCHAR(length=120), autoincrement=False, nullable=True)
    )
    op.execute("UPDATE kullanici k SET bolum = b.ad FROM bolum b WHERE b.id = k.bolum_id")
    op.drop_constraint(op.f("fk_kullanici_bolum_id_bolum"), "kullanici", type_="foreignkey")
    op.drop_constraint(op.f("fk_kullanici_danisman_id_danisman"), "kullanici", type_="foreignkey")
    op.drop_index(op.f("ix_kullanici_danisman_id"), table_name="kullanici")
    op.drop_index(op.f("ix_kullanici_bolum_id"), table_name="kullanici")
    op.drop_column("kullanici", "danisman_id")
    op.drop_column("kullanici", "bolum_id")
    op.drop_index(op.f("ix_danisman_bolum_id"), table_name="danisman")
    op.drop_table("danisman")
    op.drop_table("bolum")
