"""veri modeli

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-28
"""

from collections.abc import Sequence

import pgvector.sqlalchemy
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "cevaplanamayan_soru",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("soru", sa.String(length=1000), nullable=False),
        sa.Column("normal_soru", sa.String(length=1000), nullable=False),
        sa.Column(
            "ilk_tarih", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "tarih", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column("en_yuksek_benzerlik", sa.Double(), nullable=False),
        sa.Column("tekrar", sa.Integer(), server_default="1", nullable=False),
        sa.Column("cozuldu", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_cevaplanamayan_soru")),
        sa.UniqueConstraint("normal_soru", name=op.f("uq_cevaplanamayan_soru_normal_soru")),
    )
    op.create_table(
        "ders",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("kod", sa.String(length=20), nullable=False),
        sa.Column("ad", sa.String(length=160), nullable=False),
        sa.Column("kredi", sa.SmallInteger(), nullable=False),
        sa.Column("donem", sa.String(length=40), nullable=False),
        sa.Column("ogretim_elemani", sa.String(length=120), nullable=False),
        sa.Column("devam_siniri", sa.SmallInteger(), nullable=False),
        sa.Column("gecme_notu", sa.Numeric(precision=5, scale=2, asdecimal=False), nullable=False),
        sa.Column(
            "final_alt_siniri", sa.Numeric(precision=5, scale=2, asdecimal=False), nullable=True
        ),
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
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ders")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_ders_kaynak"),
        sa.UniqueConstraint("kod", "donem", name="uq_ders_kod_donem"),
    )
    op.create_table(
        "kullanici",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("e_posta", sa.String(length=254), nullable=False),
        sa.Column("sifre_ozeti", sa.String(length=255), nullable=False),
        sa.Column("ad_soyad", sa.String(length=120), nullable=False),
        sa.Column(
            "rol",
            sa.Enum("ogrenci", "yonetici", name="rol", native_enum=False, create_constraint=True),
            nullable=False,
        ),
        sa.Column("ogrenci_no", sa.String(length=20), nullable=True),
        sa.Column("bolum", sa.String(length=120), nullable=True),
        sa.Column("sinif", sa.SmallInteger(), nullable=True),
        sa.Column("aktif_mi", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column(
            "olusturma", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "(rol = 'ogrenci') = (ogrenci_no IS NOT NULL)", name=op.f("ck_kullanici_ogrenci_no_rol")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_kullanici")),
        sa.UniqueConstraint("e_posta", name=op.f("uq_kullanici_e_posta")),
        sa.UniqueConstraint("ogrenci_no", name=op.f("uq_kullanici_ogrenci_no")),
    )
    op.create_table(
        "belge",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ders_id", sa.Integer(), nullable=True),
        sa.Column("baslik", sa.String(length=200), nullable=False),
        sa.Column(
            "tur",
            sa.Enum(
                "yonetmelik",
                "akademik_takvim",
                "duyuru",
                "sinav_yonergesi",
                "izlence",
                name="belge_tur",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("surum", sa.SmallInteger(), nullable=False),
        sa.Column("aktif_mi", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column(
            "yukleme_tarihi",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "indeks_durumu",
            sa.Enum(
                "bekliyor",
                "isleniyor",
                "hazir",
                "hatali",
                name="indeks_durumu",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("indeks_hatasi", sa.Text(), nullable=True),
        sa.Column("dosya_adi", sa.String(length=255), nullable=False),
        sa.Column("mime_turu", sa.String(length=100), nullable=False),
        sa.Column("boyut_bayt", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("depolama_yolu", sa.String(length=500), nullable=False),
        sa.Column("yukleyen_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(
            ["ders_id"], ["ders.id"], name=op.f("fk_belge_ders_id_ders"), ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["yukleyen_id"],
            ["kullanici.id"],
            name=op.f("fk_belge_yukleyen_id_kullanici"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_belge")),
        sa.UniqueConstraint("baslik", "surum", name="uq_belge_baslik_surum"),
    )
    op.create_index(op.f("ix_belge_ders_id"), "belge", ["ders_id"], unique=False)
    op.create_index(
        "uq_belge_aktif_baslik",
        "belge",
        ["baslik"],
        unique=True,
        postgresql_where=sa.text("aktif_mi"),
    )
    op.create_table(
        "ders_kaydi",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ogrenci_id", sa.Integer(), nullable=False),
        sa.Column("ders_id", sa.Integer(), nullable=False),
        sa.Column(
            "durum",
            sa.Enum(
                "devam",
                "gecti",
                "kaldi",
                name="ders_kaydi_durum",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("harf_notu", sa.String(length=4), nullable=True),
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
            ["ders_id"], ["ders.id"], name=op.f("fk_ders_kaydi_ders_id_ders"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["ogrenci_id"],
            ["kullanici.id"],
            name=op.f("fk_ders_kaydi_ogrenci_id_kullanici"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ders_kaydi")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_ders_kaydi_kaynak"),
        sa.UniqueConstraint("ogrenci_id", "ders_id", name="uq_ders_kaydi_ogrenci_ders"),
    )
    op.create_index(op.f("ix_ders_kaydi_ders_id"), "ders_kaydi", ["ders_id"], unique=False)
    op.create_index(op.f("ix_ders_kaydi_ogrenci_id"), "ders_kaydi", ["ogrenci_id"], unique=False)
    op.create_table(
        "ders_oturumu",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ders_id", sa.Integer(), nullable=False),
        sa.Column("gun", sa.SmallInteger(), nullable=False),
        sa.Column("baslangic", sa.Time(), nullable=False),
        sa.Column("bitis", sa.Time(), nullable=False),
        sa.Column("yer", sa.String(length=120), nullable=False),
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
        sa.CheckConstraint("bitis > baslangic", name=op.f("ck_ders_oturumu_saat_sirasi")),
        sa.CheckConstraint("gun BETWEEN 1 AND 7", name=op.f("ck_ders_oturumu_gun_araligi")),
        sa.ForeignKeyConstraint(
            ["ders_id"], ["ders.id"], name=op.f("fk_ders_oturumu_ders_id_ders"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ders_oturumu")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_ders_oturumu_kaynak"),
    )
    op.create_index(op.f("ix_ders_oturumu_ders_id"), "ders_oturumu", ["ders_id"], unique=False)
    op.create_table(
        "duyuru",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ders_id", sa.Integer(), nullable=True),
        sa.Column("baslik", sa.String(length=200), nullable=False),
        sa.Column("ozet", sa.Text(), nullable=False),
        sa.Column("yayinlayan", sa.String(length=120), nullable=False),
        sa.Column("tarih", sa.DateTime(timezone=True), nullable=False),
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
            ["ders_id"], ["ders.id"], name=op.f("fk_duyuru_ders_id_ders"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_duyuru")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_duyuru_kaynak"),
    )
    op.create_index(op.f("ix_duyuru_ders_id"), "duyuru", ["ders_id"], unique=False)
    op.create_index(op.f("ix_duyuru_tarih"), "duyuru", ["tarih"], unique=False)
    op.create_table(
        "etkinlik",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ders_id", sa.Integer(), nullable=True),
        sa.Column(
            "tur",
            sa.Enum(
                "sinav",
                "odev",
                "duyuru",
                "materyal",
                "sanal_sinif",
                name="etkinlik_tur",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("baslik", sa.String(length=200), nullable=False),
        sa.Column("aciklama", sa.Text(), nullable=True),
        sa.Column("tarih", sa.DateTime(timezone=True), nullable=False),
        sa.Column("yer", sa.String(length=160), nullable=True),
        sa.Column("sure_dk", sa.SmallInteger(), nullable=True),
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
            ["ders_id"], ["ders.id"], name=op.f("fk_etkinlik_ders_id_ders"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_etkinlik")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_etkinlik_kaynak"),
    )
    op.create_index(op.f("ix_etkinlik_ders_id"), "etkinlik", ["ders_id"], unique=False)
    op.create_index(op.f("ix_etkinlik_tarih"), "etkinlik", ["tarih"], unique=False)
    op.create_table(
        "riza",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("kullanici_id", sa.Integer(), nullable=False),
        sa.Column("metin_surumu", sa.String(length=40), nullable=False),
        sa.Column("sohbet_degerlendirme", sa.Boolean(), nullable=False),
        sa.Column(
            "tarih", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["kullanici_id"],
            ["kullanici.id"],
            name=op.f("fk_riza_kullanici_id_kullanici"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_riza")),
    )
    op.create_index(op.f("ix_riza_kullanici_id"), "riza", ["kullanici_id"], unique=False)
    op.create_table(
        "senkron_log",
        sa.Column("id", sa.Integer(), nullable=False),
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
        sa.Column("baslangic", sa.DateTime(timezone=True), nullable=False),
        sa.Column("bitis", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "durum",
            sa.Enum(
                "basarili",
                "hatali",
                "calisiyor",
                name="senkron_durum",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("hata", sa.Text(), nullable=True),
        sa.Column("eklenen", sa.Integer(), server_default="0", nullable=False),
        sa.Column("guncellenen", sa.Integer(), server_default="0", nullable=False),
        sa.Column("baslatan_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(
            ["baslatan_id"],
            ["kullanici.id"],
            name=op.f("fk_senkron_log_baslatan_id_kullanici"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_senkron_log")),
    )
    op.create_index(
        "ix_senkron_log_sistem_baslangic",
        "senkron_log",
        ["kaynak_sistem", sa.literal_column("baslangic DESC")],
        unique=False,
    )
    op.create_table(
        "sohbet",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("kullanici_id", sa.Integer(), nullable=False),
        sa.Column("baslik", sa.String(length=120), nullable=False),
        sa.Column(
            "olusturma", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "son_mesaj", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["kullanici_id"],
            ["kullanici.id"],
            name=op.f("fk_sohbet_kullanici_id_kullanici"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_sohbet")),
    )
    op.create_index(
        "ix_sohbet_kullanici_son_mesaj",
        "sohbet",
        ["kullanici_id", sa.literal_column("son_mesaj DESC")],
        unique=False,
    )
    op.create_table(
        "belge_parcasi",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("belge_id", sa.Integer(), nullable=False),
        sa.Column("sira", sa.Integer(), nullable=False),
        sa.Column("metin", sa.Text(), nullable=False),
        sa.Column("madde", sa.String(length=40), nullable=True),
        sa.Column("sayfa", sa.String(length=20), nullable=True),
        sa.Column("embedding", pgvector.sqlalchemy.vector.VECTOR(dim=1024), nullable=True),
        sa.Column(
            "arama",
            postgresql.TSVECTOR(),
            sa.Computed("to_tsvector('turkish', metin)", persisted=True),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["belge_id"],
            ["belge.id"],
            name=op.f("fk_belge_parcasi_belge_id_belge"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_belge_parcasi")),
        sa.UniqueConstraint("belge_id", "sira", name="uq_belge_parcasi_sira"),
    )
    op.create_index(
        "ix_belge_parcasi_arama", "belge_parcasi", ["arama"], unique=False, postgresql_using="gin"
    )
    op.create_index(
        "ix_belge_parcasi_embedding",
        "belge_parcasi",
        ["embedding"],
        unique=False,
        postgresql_using="hnsw",
        postgresql_ops={"embedding": "vector_cosine_ops"},
    )
    op.create_table(
        "degerlendirme",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ders_kaydi_id", sa.Integer(), nullable=False),
        sa.Column(
            "tur",
            sa.Enum(
                "vize",
                "final",
                "odev",
                name="degerlendirme_tur",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("baslik", sa.String(length=160), nullable=False),
        sa.Column("agirlik", sa.Numeric(precision=4, scale=3, asdecimal=False), nullable=False),
        sa.Column("puan", sa.Numeric(precision=5, scale=2, asdecimal=False), nullable=True),
        sa.Column("tarih", sa.DateTime(timezone=True), nullable=True),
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
            "agirlik > 0 AND agirlik <= 1", name=op.f("ck_degerlendirme_agirlik_araligi")
        ),
        sa.CheckConstraint(
            "puan IS NULL OR (puan >= 0 AND puan <= 100)",
            name=op.f("ck_degerlendirme_puan_araligi"),
        ),
        sa.ForeignKeyConstraint(
            ["ders_kaydi_id"],
            ["ders_kaydi.id"],
            name=op.f("fk_degerlendirme_ders_kaydi_id_ders_kaydi"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_degerlendirme")),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_degerlendirme_kaynak"),
    )
    op.create_index(
        op.f("ix_degerlendirme_ders_kaydi_id"), "degerlendirme", ["ders_kaydi_id"], unique=False
    )
    op.create_table(
        "devamsizlik",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ders_kaydi_id", sa.Integer(), nullable=False),
        sa.Column("hafta", sa.SmallInteger(), nullable=False),
        sa.Column("tarih", sa.Date(), nullable=False),
        sa.Column(
            "durum",
            sa.Enum(
                "katildi",
                "katilmadi",
                "izinli",
                name="devam_durum",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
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
            ["ders_kaydi_id"],
            ["ders_kaydi.id"],
            name=op.f("fk_devamsizlik_ders_kaydi_id_ders_kaydi"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_devamsizlik")),
        sa.UniqueConstraint("ders_kaydi_id", "hafta", "tarih", name="uq_devamsizlik_hafta"),
        sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name="uq_devamsizlik_kaynak"),
    )
    op.create_index(
        op.f("ix_devamsizlik_ders_kaydi_id"), "devamsizlik", ["ders_kaydi_id"], unique=False
    )
    op.create_table(
        "duyuru_okundu",
        sa.Column("kullanici_id", sa.Integer(), nullable=False),
        sa.Column("duyuru_id", sa.Integer(), nullable=False),
        sa.Column(
            "tarih", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["duyuru_id"],
            ["duyuru.id"],
            name=op.f("fk_duyuru_okundu_duyuru_id_duyuru"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["kullanici_id"],
            ["kullanici.id"],
            name=op.f("fk_duyuru_okundu_kullanici_id_kullanici"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("kullanici_id", "duyuru_id", name=op.f("pk_duyuru_okundu")),
    )
    op.create_table(
        "sohbet_mesaji",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("sohbet_id", sa.Integer(), nullable=False),
        sa.Column("soru", sa.String(length=1000), nullable=False),
        sa.Column("cevap", sa.Text(), nullable=False),
        sa.Column(
            "niyet",
            sa.Enum(
                "belge",
                "kisisel",
                "karma",
                "bulunamadi",
                name="niyet",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column(
            "kaynaklar",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("onerilen_birim", sa.String(length=120), nullable=True),
        sa.Column("geri_bildirim", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("sure_ms", sa.Integer(), nullable=False),
        sa.Column("en_yuksek_benzerlik", sa.Double(), nullable=True),
        sa.Column(
            "degerlendirmeye_dahil", sa.Boolean(), server_default=sa.text("true"), nullable=False
        ),
        sa.Column(
            "olusturma", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "geri_bildirim IN (-1, 0, 1)", name=op.f("ck_sohbet_mesaji_geri_bildirim_degeri")
        ),
        sa.ForeignKeyConstraint(
            ["sohbet_id"],
            ["sohbet.id"],
            name=op.f("fk_sohbet_mesaji_sohbet_id_sohbet"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_sohbet_mesaji")),
    )
    op.create_index(
        op.f("ix_sohbet_mesaji_olusturma"), "sohbet_mesaji", ["olusturma"], unique=False
    )
    op.create_index(
        op.f("ix_sohbet_mesaji_sohbet_id"), "sohbet_mesaji", ["sohbet_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_sohbet_mesaji_sohbet_id"), table_name="sohbet_mesaji")
    op.drop_index(op.f("ix_sohbet_mesaji_olusturma"), table_name="sohbet_mesaji")
    op.drop_table("sohbet_mesaji")
    op.drop_table("duyuru_okundu")
    op.drop_index(op.f("ix_devamsizlik_ders_kaydi_id"), table_name="devamsizlik")
    op.drop_table("devamsizlik")
    op.drop_index(op.f("ix_degerlendirme_ders_kaydi_id"), table_name="degerlendirme")
    op.drop_table("degerlendirme")
    op.drop_index(
        "ix_belge_parcasi_embedding",
        table_name="belge_parcasi",
        postgresql_using="hnsw",
        postgresql_ops={"embedding": "vector_cosine_ops"},
    )
    op.drop_index("ix_belge_parcasi_arama", table_name="belge_parcasi", postgresql_using="gin")
    op.drop_table("belge_parcasi")
    op.drop_index("ix_sohbet_kullanici_son_mesaj", table_name="sohbet")
    op.drop_table("sohbet")
    op.drop_index("ix_senkron_log_sistem_baslangic", table_name="senkron_log")
    op.drop_table("senkron_log")
    op.drop_index(op.f("ix_riza_kullanici_id"), table_name="riza")
    op.drop_table("riza")
    op.drop_index(op.f("ix_etkinlik_tarih"), table_name="etkinlik")
    op.drop_index(op.f("ix_etkinlik_ders_id"), table_name="etkinlik")
    op.drop_table("etkinlik")
    op.drop_index(op.f("ix_duyuru_tarih"), table_name="duyuru")
    op.drop_index(op.f("ix_duyuru_ders_id"), table_name="duyuru")
    op.drop_table("duyuru")
    op.drop_index(op.f("ix_ders_oturumu_ders_id"), table_name="ders_oturumu")
    op.drop_table("ders_oturumu")
    op.drop_index(op.f("ix_ders_kaydi_ogrenci_id"), table_name="ders_kaydi")
    op.drop_index(op.f("ix_ders_kaydi_ders_id"), table_name="ders_kaydi")
    op.drop_table("ders_kaydi")
    op.drop_index("uq_belge_aktif_baslik", table_name="belge", postgresql_where=sa.text("aktif_mi"))
    op.drop_index(op.f("ix_belge_ders_id"), table_name="belge")
    op.drop_table("belge")
    op.drop_table("kullanici")
    op.drop_table("ders")
    op.drop_table("cevaplanamayan_soru")
