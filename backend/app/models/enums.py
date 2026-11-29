"""Sözleşmedeki (docs/openapi.yaml) enum değerleri. Şemalar ve modeller burayı kullanır."""

from enum import StrEnum


class KaynakSistem(StrEnum):
    OBS = "OBS"
    PUSULA = "PUSULA"
    PSG = "PSG"


class Rol(StrEnum):
    ogrenci = "ogrenci"
    yonetici = "yonetici"


class DersKaydiDurum(StrEnum):
    devam = "devam"
    gecti = "gecti"
    kaldi = "kaldi"


class DegerlendirmeTur(StrEnum):
    vize = "vize"
    final = "final"
    odev = "odev"


class DevamDurum(StrEnum):
    katildi = "katildi"
    katilmadi = "katilmadi"
    izinli = "izinli"


class EtkinlikTur(StrEnum):
    sinav = "sinav"
    odev = "odev"
    duyuru = "duyuru"
    materyal = "materyal"
    sanal_sinif = "sanal_sinif"


class SenkronDurum(StrEnum):
    basarili = "basarili"
    hatali = "hatali"
    calisiyor = "calisiyor"


class BelgeTur(StrEnum):
    yonetmelik = "yonetmelik"
    akademik_takvim = "akademik_takvim"
    duyuru = "duyuru"
    sinav_yonergesi = "sinav_yonergesi"
    izlence = "izlence"


class IndeksDurumu(StrEnum):
    bekliyor = "bekliyor"
    isleniyor = "isleniyor"
    hazir = "hazir"
    hatali = "hatali"


class Niyet(StrEnum):
    belge = "belge"
    kisisel = "kisisel"
    karma = "karma"
    bulunamadi = "bulunamadi"


class TakvimTur(StrEnum):
    ders_kaydi = "ders_kaydi"
    ders_baslangic = "ders_baslangic"
    ekle_birak = "ekle_birak"
    ara_sinav = "ara_sinav"
    mazeret = "mazeret"
    ders_bitis = "ders_bitis"
    final = "final"
    butunleme = "butunleme"
    tatil = "tatil"
    diger = "diger"


class DuyuruKategori(StrEnum):
    akademik = "akademik"  # öğrenci işleri, akademik takvim
    sinav = "sinav"
    ders = "ders"  # ödev, materyal, derse özel
    etkinlik = "etkinlik"
    genel = "genel"


class MufredatTur(StrEnum):
    zorunlu = "zorunlu"
    secmeli = "secmeli"


class MufredatDurum(StrEnum):
    """Öğrencinin ders planındaki bir dersle ilişkisi (DERS_KAYDI'ndan çıkar)."""

    tamamlandi = "tamamlandi"
    aliniyor = "aliniyor"
    kaldi = "kaldi"
    alinmadi = "alinmadi"


class SinavTuru(StrEnum):
    """PSG sınav türü (FG-03)."""

    vize = "vize"
    final = "final"
    butunleme = "butunleme"
    mazeret = "mazeret"
    kisa_sinav = "kisa_sinav"
