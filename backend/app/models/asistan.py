from datetime import datetime
from typing import Any

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, enum_sutunu, simdi
from app.models.enums import Niyet


class Sohbet(Base):
    __tablename__ = "sohbet"

    id: Mapped[int] = mapped_column(primary_key=True)
    kullanici_id: Mapped[int] = mapped_column(sa.ForeignKey("kullanici.id", ondelete="CASCADE"))
    baslik: Mapped[str] = mapped_column(sa.String(120))
    olusturma: Mapped[datetime] = mapped_column(default=simdi, server_default=sa.func.now())
    son_mesaj: Mapped[datetime] = mapped_column(default=simdi, server_default=sa.func.now())

    mesajlar: Mapped[list["SohbetMesaji"]] = relationship(
        back_populates="sohbet", order_by="SohbetMesaji.id", cascade="all, delete-orphan"
    )

    __table_args__ = (
        sa.Index("ix_sohbet_kullanici_son_mesaj", "kullanici_id", sa.text("son_mesaj DESC")),
    )


class SohbetMesaji(Base):
    """SOHBET_MESAJI: bir soru ve yanıtı. kaynaklar sözleşmedeki YanitKaynagi dizisidir."""

    __tablename__ = "sohbet_mesaji"

    id: Mapped[int] = mapped_column(primary_key=True)
    sohbet_id: Mapped[int] = mapped_column(
        sa.ForeignKey("sohbet.id", ondelete="CASCADE"), index=True
    )
    soru: Mapped[str] = mapped_column(sa.String(1000))
    cevap: Mapped[str] = mapped_column(sa.Text)
    niyet: Mapped[Niyet] = mapped_column(enum_sutunu(Niyet, "niyet"))
    kaynaklar: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, default=list, server_default=sa.text("'[]'::jsonb")
    )
    onerilen_birim: Mapped[str | None] = mapped_column(sa.String(120))
    geri_bildirim: Mapped[int] = mapped_column(sa.SmallInteger, default=0, server_default="0")
    sure_ms: Mapped[int] = mapped_column(sa.Integer)
    # Belge aramasında bulunan en yüksek benzerlik (istatistik ve FG-12 için)
    en_yuksek_benzerlik: Mapped[float | None]
    # Öğrenci sohbet değerlendirme iznini kapattıysa false (KVKK)
    degerlendirmeye_dahil: Mapped[bool] = mapped_column(default=True, server_default=sa.true())
    olusturma: Mapped[datetime] = mapped_column(
        default=simdi, server_default=sa.func.now(), index=True
    )

    sohbet: Mapped[Sohbet] = relationship(back_populates="mesajlar")

    __table_args__ = (
        sa.CheckConstraint("geri_bildirim IN (-1, 0, 1)", name="geri_bildirim_degeri"),
    )


class CevaplanamayanSoru(Base):
    """Bulunamadı yanıtı verilen sorular (FG-12). Aynı soru tekrar gelirse sayaç artar."""

    __tablename__ = "cevaplanamayan_soru"

    id: Mapped[int] = mapped_column(primary_key=True)
    soru: Mapped[str] = mapped_column(sa.String(1000))
    # Küçük harf + boşluk sadeleştirme; tekrarları birleştirmek için
    normal_soru: Mapped[str] = mapped_column(sa.String(1000), unique=True)
    ilk_tarih: Mapped[datetime] = mapped_column(default=simdi, server_default=sa.func.now())
    tarih: Mapped[datetime] = mapped_column(default=simdi, server_default=sa.func.now())
    en_yuksek_benzerlik: Mapped[float] = mapped_column(default=0.0)
    tekrar: Mapped[int] = mapped_column(default=1, server_default="1")
    cozuldu: Mapped[bool] = mapped_column(default=False, server_default=sa.false())


class IstemKaydi(Base):
    """LLM'e gönderilen her istem (FOG-07 denetimi). İstem, kişisel veri kalkanından geçmiş
    hâliyle saklanır; kalkanın maskelediği öğe sayısı ayrıca tutulur."""

    __tablename__ = "istem_kaydi"

    id: Mapped[int] = mapped_column(primary_key=True)
    sohbet_mesaji_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("sohbet_mesaji.id", ondelete="SET NULL"), index=True
    )
    saglayici: Mapped[str] = mapped_column(sa.String(60))
    istem: Mapped[str] = mapped_column(sa.Text)
    yanit: Mapped[str | None] = mapped_column(sa.Text)
    maskelenen: Mapped[int] = mapped_column(default=0, server_default="0")
    sure_ms: Mapped[int | None]
    tarih: Mapped[datetime] = mapped_column(default=simdi, server_default=sa.func.now(), index=True)
