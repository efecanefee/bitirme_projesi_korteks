"""ER diyagramı tabloları. Alembic otomatik üretim için tüm modeller buradan içe aktarılır."""

from app.models.akademik import (
    Degerlendirme,
    Ders,
    DersKaydi,
    DersOturumu,
    Devamsizlik,
    Duyuru,
    DuyuruOkundu,
    Etkinlik,
)
from app.models.asistan import CevaplanamayanSoru, IstemKaydi, Sohbet, SohbetMesaji
from app.models.base import Base
from app.models.belge import Belge, BelgeParcasi
from app.models.kullanici import Kullanici, Riza
from app.models.kurum import Bolum, Danisman, MufredatDersi
from app.models.senkron import SenkronLog
from app.models.takvim import AkademikDonem, AkademikTakvimOlayi

__all__ = [
    "AkademikDonem",
    "AkademikTakvimOlayi",
    "Base",
    "Belge",
    "BelgeParcasi",
    "Bolum",
    "CevaplanamayanSoru",
    "Danisman",
    "Degerlendirme",
    "Ders",
    "DersKaydi",
    "DersOturumu",
    "Devamsizlik",
    "Duyuru",
    "DuyuruOkundu",
    "Etkinlik",
    "IstemKaydi",
    "Kullanici",
    "MufredatDersi",
    "Riza",
    "SenkronLog",
    "Sohbet",
    "SohbetMesaji",
]
