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
