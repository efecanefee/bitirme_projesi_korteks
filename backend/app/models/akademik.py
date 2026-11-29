"""OBS/Pusula/PSG'den senkronlanan akademik veriler."""

from datetime import date, datetime, time

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, SenkronKaynagi, enum_sutunu, simdi
from app.models.enums import (
    DegerlendirmeTur,
    DersKaydiDurum,
    DevamDurum,
    DuyuruKategori,
    EtkinlikTur,
    SinavTuru,
)


def _tekil_kaynak(tablo: str) -> sa.UniqueConstraint:
    return sa.UniqueConstraint("kaynak_sistem", "dis_kimlik", name=f"uq_{tablo}_kaynak")


class Ders(SenkronKaynagi, Base):
    __tablename__ = "ders"

    id: Mapped[int] = mapped_column(primary_key=True)
    kod: Mapped[str] = mapped_column(sa.String(20))
    ad: Mapped[str] = mapped_column(sa.String(160))
    kredi: Mapped[int] = mapped_column(sa.SmallInteger)
    akts: Mapped[int | None] = mapped_column(sa.SmallInteger)
    donem: Mapped[str] = mapped_column(sa.String(40))
    ogretim_elemani: Mapped[str] = mapped_column(sa.String(120))
    devam_siniri: Mapped[int] = mapped_column(sa.SmallInteger)
    gecme_notu: Mapped[float] = mapped_column(sa.Numeric(5, 2, asdecimal=False))
    final_alt_siniri: Mapped[float | None] = mapped_column(sa.Numeric(5, 2, asdecimal=False))

    oturumlar: Mapped[list["DersOturumu"]] = relationship(
        back_populates="ders",
        order_by="(DersOturumu.gun, DersOturumu.baslangic)",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        _tekil_kaynak("ders"),
        sa.UniqueConstraint("kod", "donem", name="uq_ders_kod_donem"),
    )


class DersOturumu(SenkronKaynagi, Base):
    """Haftalık ders programı satırı (ISO gün, 1=Pazartesi)."""

    __tablename__ = "ders_oturumu"

    id: Mapped[int] = mapped_column(primary_key=True)
    ders_id: Mapped[int] = mapped_column(sa.ForeignKey("ders.id", ondelete="CASCADE"), index=True)
    gun: Mapped[int] = mapped_column(sa.SmallInteger)
    baslangic: Mapped[time]
    bitis: Mapped[time]
    yer: Mapped[str] = mapped_column(sa.String(120))

    ders: Mapped[Ders] = relationship(back_populates="oturumlar")

    __table_args__ = (
        _tekil_kaynak("ders_oturumu"),
        sa.CheckConstraint("gun BETWEEN 1 AND 7", name="gun_araligi"),
        sa.CheckConstraint("bitis > baslangic", name="saat_sirasi"),
    )


class DersKaydi(SenkronKaynagi, Base):
    """Öğrencinin bir derse kaydı. Öğrenci verisi her zaman bu tablo üzerinden süzülür (FG-10)."""

    __tablename__ = "ders_kaydi"

    id: Mapped[int] = mapped_column(primary_key=True)
    ogrenci_id: Mapped[int] = mapped_column(
        sa.ForeignKey("kullanici.id", ondelete="CASCADE"), index=True
    )
    ders_id: Mapped[int] = mapped_column(sa.ForeignKey("ders.id", ondelete="CASCADE"), index=True)
    durum: Mapped[DersKaydiDurum] = mapped_column(enum_sutunu(DersKaydiDurum, "ders_kaydi_durum"))
    harf_notu: Mapped[str | None] = mapped_column(sa.String(4))

    ders: Mapped[Ders] = relationship()
    degerlendirmeler: Mapped[list["Degerlendirme"]] = relationship(
        back_populates="ders_kaydi", cascade="all, delete-orphan"
    )
    devamsizliklar: Mapped[list["Devamsizlik"]] = relationship(
        back_populates="ders_kaydi", order_by="Devamsizlik.hafta", cascade="all, delete-orphan"
    )

    __table_args__ = (
        _tekil_kaynak("ders_kaydi"),
        sa.UniqueConstraint("ogrenci_id", "ders_id", name="uq_ders_kaydi_ogrenci_ders"),
    )


class Degerlendirme(SenkronKaynagi, Base):
    __tablename__ = "degerlendirme"

    id: Mapped[int] = mapped_column(primary_key=True)
    ders_kaydi_id: Mapped[int] = mapped_column(
        sa.ForeignKey("ders_kaydi.id", ondelete="CASCADE"), index=True
    )
    tur: Mapped[DegerlendirmeTur] = mapped_column(
        enum_sutunu(DegerlendirmeTur, "degerlendirme_tur")
    )
    baslik: Mapped[str] = mapped_column(sa.String(160))
    agirlik: Mapped[float] = mapped_column(sa.Numeric(4, 3, asdecimal=False))
    puan: Mapped[float | None] = mapped_column(sa.Numeric(5, 2, asdecimal=False))
    tarih: Mapped[datetime | None]

    ders_kaydi: Mapped[DersKaydi] = relationship(back_populates="degerlendirmeler")

    __table_args__ = (
        _tekil_kaynak("degerlendirme"),
        sa.CheckConstraint("agirlik > 0 AND agirlik <= 1", name="agirlik_araligi"),
        sa.CheckConstraint("puan IS NULL OR (puan >= 0 AND puan <= 100)", name="puan_araligi"),
    )


class Devamsizlik(SenkronKaynagi, Base):
    __tablename__ = "devamsizlik"

    id: Mapped[int] = mapped_column(primary_key=True)
    ders_kaydi_id: Mapped[int] = mapped_column(
        sa.ForeignKey("ders_kaydi.id", ondelete="CASCADE"), index=True
    )
    hafta: Mapped[int] = mapped_column(sa.SmallInteger)
    tarih: Mapped[date]
    durum: Mapped[DevamDurum] = mapped_column(enum_sutunu(DevamDurum, "devam_durum"))

    ders_kaydi: Mapped[DersKaydi] = relationship(back_populates="devamsizliklar")

    __table_args__ = (
        _tekil_kaynak("devamsizlik"),
        sa.UniqueConstraint("ders_kaydi_id", "hafta", "tarih", name="uq_devamsizlik_hafta"),
    )


class Etkinlik(SenkronKaynagi, Base):
    """Sınav (PSG), ödev/materyal/sanal sınıf (Pusula) vb. takvim öğeleri.

    ders_id doluysa o derse kayıtlı öğrenciler görür; boşsa herkese açıktır.
    """

    __tablename__ = "etkinlik"

    id: Mapped[int] = mapped_column(primary_key=True)
    ders_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("ders.id", ondelete="CASCADE"), index=True
    )
    tur: Mapped[EtkinlikTur] = mapped_column(enum_sutunu(EtkinlikTur, "etkinlik_tur"))
    baslik: Mapped[str] = mapped_column(sa.String(200))
    aciklama: Mapped[str | None] = mapped_column(sa.Text)
    tarih: Mapped[datetime] = mapped_column(index=True)
    yer: Mapped[str | None] = mapped_column(sa.String(160))
    sure_dk: Mapped[int | None] = mapped_column(sa.SmallInteger)
    # FG-03: PSG sınavlarında sınav türü; diğer etkinliklerde boş
    sinav_turu: Mapped[SinavTuru | None] = mapped_column(enum_sutunu(SinavTuru, "sinav_turu"))

    ders: Mapped[Ders | None] = relationship()

    __table_args__ = (_tekil_kaynak("etkinlik"),)


class Duyuru(SenkronKaynagi, Base):
    __tablename__ = "duyuru"

    id: Mapped[int] = mapped_column(primary_key=True)
    ders_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("ders.id", ondelete="CASCADE"), index=True
    )
    baslik: Mapped[str] = mapped_column(sa.String(200))
    ozet: Mapped[str] = mapped_column(sa.Text)
    yayinlayan: Mapped[str] = mapped_column(sa.String(120))
    tarih: Mapped[datetime] = mapped_column(index=True)
    kategori: Mapped[DuyuruKategori] = mapped_column(
        enum_sutunu(DuyuruKategori, "duyuru_kategori"), server_default=DuyuruKategori.genel.value
    )

    ders: Mapped[Ders | None] = relationship()

    __table_args__ = (_tekil_kaynak("duyuru"),)


class DuyuruOkundu(Base):
    """Öğrenci başına okundu işareti (duyurunun kendisi ortaktır)."""

    __tablename__ = "duyuru_okundu"

    kullanici_id: Mapped[int] = mapped_column(
        sa.ForeignKey("kullanici.id", ondelete="CASCADE"), primary_key=True
    )
    duyuru_id: Mapped[int] = mapped_column(
        sa.ForeignKey("duyuru.id", ondelete="CASCADE"), primary_key=True
    )
    tarih: Mapped[datetime] = mapped_column(default=simdi, server_default=sa.func.now())
