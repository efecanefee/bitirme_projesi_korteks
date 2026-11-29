"""OBS, Pusula ve PSG'nin sentetik bağlayıcıları.

Gerçek bağlayıcı aynı `Baglayici` arayüzünü uygular; yalnızca `getir()` içi değişir.
Kesinti senaryosu (FOG-09) için hata oranı ve gecikme ayarlanabilir.
"""

import asyncio
import random
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta

from app.integrations.baglayici import BaglayiciHatasi
from app.integrations.kayitlar import (
    BolumBilgisi,
    DanismanBilgisi,
    DersBilgisi,
    DonemBilgisi,
    DuyuruBilgisi,
    EtkinlikBilgisi,
    KayitBilgisi,
    MufredatBilgisi,
    NotBilgisi,
    OgrenciProfili,
    OturumBilgisi,
    SenkronPaketi,
    TakvimBilgisi,
    YoklamaBilgisi,
)
from app.integrations.sentetik import veri as v
from app.models.enums import (
    DersKaydiDurum,
    DevamDurum,
    DuyuruKategori,
    EtkinlikTur,
    KaynakSistem,
    MufredatTur,
)


class _Sentetik:
    sistem: KaynakSistem

    def __init__(
        self,
        saat: Callable[[], datetime] | None = None,
        hata_orani: float = 0.0,
        gecikme_sn: float = 0.0,
        rastgele: random.Random | None = None,
    ) -> None:
        self._saat = saat or (lambda: datetime.now(UTC))
        self.hata_orani = hata_orani
        self.gecikme_sn = gecikme_sn
        self._rastgele = rastgele or random.Random()

    async def getir(self) -> SenkronPaketi:
        if self.gecikme_sn:
            await asyncio.sleep(self.gecikme_sn)
        if self.hata_orani and self._rastgele.random() < self.hata_orani:
            raise BaglayiciHatasi(
                f"{self.sistem.value} geçici olarak yanıt vermiyor (sentetik hata)."
            )
        return self._paket(v.Saat(self._saat()))

    def _paket(self, s: v.Saat) -> SenkronPaketi:
        raise NotImplementedError


def _ders_kimligi(kod: str, donem: str) -> str:
    return f"ders:{kod}:{donem}"


def _kayit_kimligi(ogrenci_no: str, kod: str) -> str:
    return f"kayit:{ogrenci_no}:{kod}"


class SentetikObs(_Sentetik):
    sistem = KaynakSistem.OBS

    def _paket(self, s: v.Saat) -> SenkronPaketi:
        p = SenkronPaketi()
        p.bolumler.append(
            BolumBilgisi(
                dis_kimlik="bolum:BM",
                ad="Bilgisayar Mühendisliği",
                program="Bilgisayar Mühendisliği (Türkçe)",
                fakulte="Mühendislik-Mimarlık Fakültesi",
                yerleske="Ayazağa – Maslak Yerleşkesi",
            )  # fmt: skip
        )
        # Kurgusal kişi; gerçek bir öğretim elemanının bilgisi kullanılmaz
        p.danismanlar.append(
            DanismanBilgisi(
                dis_kimlik="danisman:EA",
                bolum="bolum:BM",
                unvan="Dr. Öğr. Üyesi",
                ad_soyad="Elif Arslan",
                e_posta="elif.arslan@beykent.edu.tr",
                ofis="Ayazağa Yerleşkesi, B Blok Kat: 3, Oda: B-314",
                gorusme_saatleri="Salı 14:00–16:00 · Perşembe 10:00–12:00",
            )  # fmt: skip
        )
        for yariyil, plan in v.MUFREDAT.items():
            for kod, ad, zorunlu, teorik, uygulama, kredi, akts in plan:
                p.mufredat.append(
                    MufredatBilgisi(
                        dis_kimlik=f"mufredat:BM:{kod}",
                        bolum="bolum:BM",
                        yariyil=yariyil,
                        kod=kod,
                        ad=ad,
                        tur=MufredatTur.zorunlu if zorunlu else MufredatTur.secmeli,
                        teorik=teorik,
                        uygulama=uygulama,
                        kredi=kredi,
                        akts=akts,
                    )  # fmt: skip
                )
        for no, (sinif, bolum, danisman) in v.OGRENCILER.items():
            p.ogrenciler.append(OgrenciProfili(no, sinif=sinif, bolum=bolum, danisman=danisman))

        self._donemler(p, s)

        # Aktif dönem dersleri, programı, Deniz'in kayıtları, notları, yoklaması
        b = s.donem_baslangici()
        for kod, ad, kredi, hoca, program in v.DERSLER:
            p.dersler.append(
                DersBilgisi(
                    dis_kimlik=_ders_kimligi(kod, v.DONEM),
                    kod=kod,
                    donem=v.DONEM,
                    ad=ad,
                    kredi=kredi,
                    akts=6,
                    ogretim_elemani=hoca,
                )  # fmt: skip
            )
            for i, (gun, bas, bit, yer) in enumerate(program):
                p.oturumlar.append(
                    OturumBilgisi(
                        dis_kimlik=f"oturum:{kod}:{i}",
                        ders_kodu=kod,
                        donem=v.DONEM,
                        gun=gun,
                        baslangic=v.saat_(bas),
                        bitis=v.saat_(bit),
                        yer=yer,
                    )  # fmt: skip
                )
            kayit = _kayit_kimligi(v.DENIZ, kod)
            p.kayitlar.append(KayitBilgisi(kayit, v.DENIZ, kod, v.DONEM, DersKaydiDurum.devam))
            # Yoklama günü: dersin ilk program günü (sanal sınıf dahil)
            gun = program[0][0] if program else next(g for k, g, *_ in v.SANAL_SINIFLAR if k == kod)
            for hafta in range(1, v.AKTIF_HAFTA):
                p.yoklamalar.append(
                    YoklamaBilgisi(
                        dis_kimlik=f"yoklama:{v.DENIZ}:{kod}:{hafta}",
                        kayit=kayit,
                        hafta=hafta,
                        tarih=b + timedelta(weeks=hafta - 1, days=gun - 1),
                        durum=DevamDurum.katilmadi
                        if hafta in v.YOKLAMA_DESENI[kod]
                        else DevamDurum.katildi,
                    )  # fmt: skip
                )

        for i, (kod, tur, baslik, agirlik, puan, ne_zaman) in enumerate(v.DEGERLENDIRMELER):
            p.notlar.append(
                NotBilgisi(
                    dis_kimlik=f"not:{v.DENIZ}:{i}",
                    kayit=_kayit_kimligi(v.DENIZ, kod),
                    tur=tur,
                    baslik=baslik,
                    agirlik=agirlik,
                    puan=puan,
                    tarih=s.g(*ne_zaman) if ne_zaman else None,
                )  # fmt: skip
            )

        # Geçmiş dönemler (transkript, GNO)
        for donem, dersler in v.GECMIS_DONEMLER:
            for kod, ad, kredi, akts, harf in dersler:
                p.dersler.append(
                    DersBilgisi(
                        dis_kimlik=_ders_kimligi(kod, donem),
                        kod=kod,
                        donem=donem,
                        ad=ad,
                        kredi=kredi,
                        akts=akts,
                        ogretim_elemani="Belirtilmemiş",
                    )  # fmt: skip
                )
                p.kayitlar.append(
                    KayitBilgisi(
                        _kayit_kimligi(v.DENIZ, kod),
                        v.DENIZ,
                        kod,
                        donem,
                        DersKaydiDurum.gecti,
                        harf,
                    )  # fmt: skip
                )

        # İkinci öğrenci
        ece_kayit = _kayit_kimligi(v.ECE, "BİL303")
        p.kayitlar.append(KayitBilgisi(ece_kayit, v.ECE, "BİL303", v.DONEM, DersKaydiDurum.devam))
        for i, (tur, baslik, agirlik, puan, ne_zaman) in enumerate(v.ECE_NOTLARI):
            p.notlar.append(
                NotBilgisi(
                    dis_kimlik=f"not:{v.ECE}:{i}",
                    kayit=ece_kayit,
                    tur=tur,
                    baslik=baslik,
                    agirlik=agirlik,
                    puan=puan,
                    tarih=s.g(*ne_zaman) if ne_zaman else None,
                )  # fmt: skip
            )

        p.duyurular.append(
            DuyuruBilgisi(
                dis_kimlik="duyuru:903",
                baslik="Bahar dönemi ders kaydı takvimi",
                ozet="Akademik takvim · Kayıtlar 2–6 Şubat 2027",
                yayinlayan="Öğrenci İşleri",
                tarih=s.g(-3, "14:00"),
                kategori=DuyuruKategori.akademik,
            )  # fmt: skip
        )
        return p

    def _donemler(self, p: SenkronPaketi, s: v.Saat) -> None:
        b = s.donem_baslangici()

        def gun(n: int) -> date:
            return b + timedelta(days=n)

        p.donemler.append(
            DonemBilgisi(
                dis_kimlik=f"donem:{v.DONEM}",
                ad=v.DONEM,
                kisa_ad="Güz dönemi",
                baslangic=b,
                bitis=gun(18 * 7 - 1),
                toplam_hafta=v.TOPLAM_HAFTA,
            )  # fmt: skip
        )
        for i, (tur, baslik, bas, bit) in enumerate(v.takvim_olaylari(s)):
            p.takvim.append(
                TakvimBilgisi(
                    dis_kimlik=f"takvim:{v.DONEM}:{i}",
                    donem=v.DONEM,
                    tur=tur,
                    baslik=baslik,
                    baslangic=gun(bas),
                    bitis=gun(bit),
                )  # fmt: skip
            )
        # Geçmiş dönemler: güz = bir yıl önce aynı hafta, bahar = güzden 20 hafta sonra
        for i, (ad, _) in enumerate(reversed(v.GECMIS_DONEMLER)):
            bahar = ad.endswith("Bahar")
            bas_ = b - timedelta(weeks=52 * (i // 2 + 1)) + timedelta(weeks=20 if bahar else 0)
            p.donemler.append(
                DonemBilgisi(
                    dis_kimlik=f"donem:{ad}",
                    ad=ad,
                    kisa_ad="Bahar dönemi" if bahar else "Güz dönemi",
                    baslangic=bas_,
                    bitis=bas_ + timedelta(weeks=18),
                    toplam_hafta=v.TOPLAM_HAFTA,
                )  # fmt: skip
            )


class SentetikPusula(_Sentetik):
    sistem = KaynakSistem.PUSULA

    def _paket(self, s: v.Saat) -> SenkronPaketi:
        p = SenkronPaketi()
        for kod, gun, bas, bit in v.SANAL_SINIFLAR:
            p.oturumlar.append(
                OturumBilgisi(
                    dis_kimlik=f"sanal-sinif:{kod}",
                    ders_kodu=kod,
                    donem=v.DONEM,
                    gun=gun,
                    baslangic=v.saat_(bas),
                    bitis=v.saat_(bit),
                    yer="Sanal sınıf",
                )  # fmt: skip
            )
        for i, (kod, tur, baslik, ne_zaman, yer, aciklama) in enumerate(v.PUSULA_ETKINLIKLERI):
            p.etkinlikler.append(
                EtkinlikBilgisi(
                    dis_kimlik=f"pusula:{i}",
                    tur=tur,
                    baslik=baslik,
                    tarih=s.g(*ne_zaman),
                    ders_kodu=kod,
                    donem=v.DONEM,
                    yer=yer,
                    aciklama=aciklama,
                )  # fmt: skip
            )
        p.duyurular += [
            DuyuruBilgisi(
                dis_kimlik="duyuru:901", baslik="Mazeret sınavı başvuruları başladı",
                ozet=f"Başvurular {v.gun_ay(s.g(6))} tarihine kadar dilekçeyle yapılır.",
                yayinlayan="Öğrenci İşleri", tarih=s.g(-1, "09:30"),
                kategori=DuyuruKategori.sinav,
            ),
            DuyuruBilgisi(
                dis_kimlik="duyuru:904", baslik="MAT301 problem seti 3 yayımlandı",
                ozet="Teslim bir hafta içinde Pusula üzerinden yapılır.",
                yayinlayan="Dr. Öğr. Üyesi Selin Aydın", tarih=s.g(-2, "17:45"),
                ders_kodu="MAT301", donem=v.DONEM, kategori=DuyuruKategori.ders,
            ),
            DuyuruBilgisi(
                dis_kimlik="duyuru:905", baslik="Kütüphane sınav dönemi çalışma saatleri",
                ozet="Ara sınav haftalarında kütüphane 24 saat açıktır.", yayinlayan="Kütüphane",
                tarih=s.g(-6, "11:00"),
            ),
        ]  # fmt: skip
        return p


class SentetikPsg(_Sentetik):
    sistem = KaynakSistem.PSG

    def _paket(self, s: v.Saat) -> SenkronPaketi:
        p = SenkronPaketi()
        for i, (kod, tur, baslik, ne_zaman, salon, sure) in enumerate(v.PSG_SINAVLARI):
            p.etkinlikler.append(
                EtkinlikBilgisi(
                    dis_kimlik=f"psg:{i}",
                    tur=EtkinlikTur.sinav,
                    baslik=baslik,
                    tarih=s.g(*ne_zaman),
                    ders_kodu=kod,
                    donem=v.DONEM,
                    yer=salon,
                    sure_dk=sure,
                    sinav_turu=tur,
                )  # fmt: skip
            )
        p.duyurular.append(
            DuyuruBilgisi(
                dis_kimlik="duyuru:902",
                baslik="BİL301 sınav salonu değişti",
                ozet="Sınav D-301 salonunda yapılacaktır.",
                yayinlayan="Sınav Koordinatörlüğü",
                tarih=s.g(0, "10:12"),
                ders_kodu="BİL301",
                donem=v.DONEM,
                kategori=DuyuruKategori.sinav,
            )  # fmt: skip
        )
        return p
