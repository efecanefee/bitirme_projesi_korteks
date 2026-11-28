"""Demo verisi.

Akademik veri (dersler, notlar, yoklama, etkinlik, duyuru, takvim…) gerçek senkron hattından,
OBS/Pusula/PSG sentetik bağlayıcılarıyla yüklenir; böylece senkron kodu her kurulumda çalışır.
Bu dosya yalnızca hesapları, RAG belgelerini, cevaplanamayan soruları ve geçmiş senkron
günlüğünü doğrudan yazar. İçerik istemcinin sahte veri servisiyle aynıdır.

    python -m app.seed             # veritabanı boşsa yükler, doluysa dokunmaz
    python -m app.seed --sifirla   # tüm tabloları boşaltıp yeniden yükler (yalnızca geliştirme!)
"""

import argparse
import asyncio
from datetime import UTC, datetime, timedelta

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import sifre_ozeti
from app.db import get_engine, get_sessionmaker
from app.integrations.sentetik import SentetikObs, SentetikPsg, SentetikPusula
from app.integrations.sentetik import veri as v
from app.models import (
    Base,
    Belge,
    CevaplanamayanSoru,
    Ders,
    Duyuru,
    DuyuruOkundu,
    Kullanici,
    SenkronLog,
)
from app.models.enums import BelgeTur, IndeksDurumu, KaynakSistem, Rol, SenkronDurum
from app.rag import depo
from app.rag.indeksleme import indeksle
from app.rag.metin import MIME
from app.sync.calistirici import senkronize

DONEM = v.DONEM
OBS, PUSULA, PSG = KaynakSistem.OBS, KaynakSistem.PUSULA, KaynakSistem.PSG

DEMO_HESAPLARI = {
    "ogrenci": ("deniz.yilmaz@ogr.beykent.edu.tr", "korteks123"),
    "ogrenci2": ("ece.kaya@ogr.beykent.edu.tr", "korteks123"),
    "yonetici": ("yonetici@beykent.edu.tr", "yonetici123"),
}

# Panelde "son senkron" farklı görünsün diye sistem başına kaç dakika önce senkronlandığı
SON_SENKRON_DK = {OBS: 23, PUSULA: 26, PSG: 88}


async def bos_mu(session: AsyncSession) -> bool:
    return (await session.scalar(sa.select(sa.func.count()).select_from(Kullanici))) == 0


async def sifirla(session: AsyncSession) -> None:
    tablolar = ", ".join(t.name for t in Base.metadata.sorted_tables)
    await session.execute(sa.text(f"TRUNCATE {tablolar} RESTART IDENTITY CASCADE"))


async def yukle(session: AsyncSession, simdi: datetime | None = None) -> None:
    simdi = simdi or datetime.now(UTC)
    s = v.Saat(simdi)

    # ---------- Hesaplar (bölüm, danışman, sınıf OBS senkronundan gelir) ----------
    deniz = Kullanici(
        e_posta=DEMO_HESAPLARI["ogrenci"][0],
        sifre_ozeti=sifre_ozeti(DEMO_HESAPLARI["ogrenci"][1]),
        ad_soyad="Deniz Yılmaz",
        rol=Rol.ogrenci,
        ogrenci_no=v.DENIZ,
    )
    ece = Kullanici(
        e_posta=DEMO_HESAPLARI["ogrenci2"][0],
        sifre_ozeti=sifre_ozeti(DEMO_HESAPLARI["ogrenci2"][1]),
        ad_soyad="Ece Kaya",
        rol=Rol.ogrenci,
        ogrenci_no=v.ECE,
    )
    yonetici = Kullanici(
        e_posta=DEMO_HESAPLARI["yonetici"][0], sifre_ozeti=sifre_ozeti(DEMO_HESAPLARI["yonetici"][1]),
        ad_soyad="Sistem Yöneticisi", rol=Rol.yonetici,
    )  # fmt: skip
    session.add_all([deniz, ece, yonetici])

    # ---------- Geçmiş senkron günlüğü (yönetici paneli; biri hatalı) ----------
    for sistem, dk in SON_SENKRON_DK.items():
        for j in range(3, 0, -1):
            bitis = simdi - timedelta(minutes=dk, hours=j * 6)
            hatali = sistem == PSG and j == 1
            session.add(
                SenkronLog(
                    kaynak_sistem=sistem,
                    baslangic=bitis - timedelta(seconds=40),
                    bitis=bitis,
                    durum=SenkronDurum.hatali if hatali else SenkronDurum.basarili,
                    hata="Kaynak sistem zaman aşımı (30 sn). Son başarılı veri gösteriliyor."
                    if hatali
                    else None,
                )  # fmt: skip
            )
    await session.commit()

    # ---------- Akademik veri: gerçek senkron hattı (sıra: OBS dersleri önce) ----------
    for baglayici in (
        SentetikObs(lambda: simdi),
        SentetikPusula(lambda: simdi),
        SentetikPsg(lambda: simdi),
    ):
        kayit = await senkronize(
            session, baglayici, simdi=simdi - timedelta(minutes=SON_SENKRON_DK[baglayici.sistem])
        )
        if kayit.durum != SenkronDurum.basarili:
            raise RuntimeError(f"{baglayici.sistem.value} demo senkronu başarısız: {kayit.hata}")

    # Deniz kütüphane duyurusunu okumuş
    kutuphane = await session.scalar(sa.select(Duyuru.id).where(Duyuru.dis_kimlik == "duyuru:905"))
    session.add(DuyuruOkundu(kullanici_id=deniz.id, duyuru_id=kutuphane))

    # ---------- RAG belgeleri ----------
    await _belgeler(session, s, yonetici)

    # ---------- Cevaplanamayan sorular ----------
    for soru, gun, benzerlik, tekrar, cozuldu in [
        ("Yaz okulunda başka üniversiteden ders alabilir miyim?", -2, 0.41, 7, False),
        ("Kampüs servis saatleri değişti mi?", -1, 0.22, 4, False),
        ("Çift anadal başvurusu için not ortalaması kaç olmalı?", -5, 0.53, 3, False),
        ("Staj defteri ne zaman teslim edilir?", -9, 0.48, 2, True),
    ]:
        session.add(
            CevaplanamayanSoru(
                soru=soru,
                normal_soru=normal_soru(soru),
                ilk_tarih=s.g(gun - 3),
                tarih=s.g(gun),
                en_yuksek_benzerlik=benzerlik,
                tekrar=tekrar,
                cozuldu=cozuldu,
            )  # fmt: skip
        )
    await session.commit()


def normal_soru(soru: str) -> str:
    """Tekrarları birleştirmek için: Türkçe küçük harf, tek boşluk, sondaki noktalama yok."""
    kucuk = soru.replace("I", "ı").replace("İ", "i").lower()
    return " ".join(kucuk.split()).rstrip("?!. ")


# (başlık, tür, sürüm, aktif, gün, ders kodu)
BELGELER: list[tuple[str, BelgeTur, int, bool, int, str | None]] = [
    ("Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği", BelgeTur.yonetmelik, 2, False, -400, None),
    ("Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği", BelgeTur.yonetmelik, 3, True, -40, None),
    ("2026–2027 Akademik Takvim", BelgeTur.akademik_takvim, 1, True, -60, None),
    ("Sınav Uygulama Yönergesi", BelgeTur.sinav_yonergesi, 2, True, -35, None),
    ("MAT301 Ders İzlencesi", BelgeTur.izlence, 1, True, -55, "MAT301"),
    ("Mazeret Sınavı Duyurusu", BelgeTur.duyuru, 1, True, -1, None),
]  # fmt: skip


_YONETMELIK = [
    "ÖN LİSANS VE LİSANS EĞİTİM-ÖĞRETİM YÖNETMELİĞİ",
    "Madde 18 – Öğrenciler teorik derslerin en az %70’ine devam etmek zorundadır. Devam koşulunu sağlamayan öğrenci o dersin final ve bütünleme sınavlarına giremez.",
    "Madde 22 – Bir dersten başarılı sayılmak için dönem sonu notunun en az 60 olması gerekir. Dönem sonu notu ara sınav, ödev ve final notlarının izlencede belirtilen ağırlıklarla toplanmasıyla bulunur.",
    "Madde 24 – Haklı ve geçerli mazeret nedeniyle sınava giremeyen öğrenciye, mazeretinin ilgili yönetim kurulunca kabulü hâlinde mazeret sınavı hakkı verilir. Sağlık raporu, birinci derece yakının vefatı ve üniversiteyi resmî olarak temsil haklı mazeret sayılır. Başvuru sınav tarihinden itibaren 5 iş günü içinde belgeyle birlikte dilekçeyle yapılır.",
    "Madde 25 – Final sınavına girme hakkı kazanıp dersten başarısız olan veya final sınavına girmeyen öğrenciler bütünleme sınavına girebilir. Bütünleme notu final notunun yerine geçer.",
]


def _belge_metinleri(s: v.Saat) -> dict[tuple[str, int], str]:
    """(başlık, sürüm) → TXT içeriği. Madde başlıkları satır başında: parçalayıcı maddeyi tanır."""
    return {
        ("Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği", 2): "\n".join(_YONETMELIK[:4]),
        ("Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği", 3): "\n".join(_YONETMELIK),
        ("2026–2027 Akademik Takvim", 1): (
            "Güz dönemi yarıyıl sonu (final) sınavları 4–17 Ocak 2027, bütünleme sınavları 25–31 Ocak 2027 tarihleri arasında yapılır.\n"
            "Bahar dönemi ders kayıtları 2–6 Şubat 2027 tarihleri arasında OBS üzerinden yapılır; danışman onayları 9 Şubat 2027’ye kadar tamamlanır."
        ),
        ("Sınav Uygulama Yönergesi", 2): (
            "Madde 9 – Öğrenciler sınava öğrenci kimlik kartı ile girer. Sınavın ilk 15 dakikasından sonra sınav salonuna öğrenci alınmaz."
        ),
        ("MAT301 Ders İzlencesi", 1): (
            "MAT301 Olasılık ve İstatistik ders izlencesi. Değerlendirme: ara sınav %40, final sınavı %60. "
            "Teorik derslere en az %70 devam zorunludur. Haftalık konular: olasılık aksiyomları, koşullu olasılık, "
            "rastgele değişkenler, beklenen değer, temel dağılımlar, merkezi limit teoremi, tahmin ve hipotez testi."
        ),
        ("Mazeret Sınavı Duyurusu", 1): (
            f"Güz dönemi ara sınav mazeret başvuruları {v.gun_ay(s.g(6))} tarihine kadar Öğrenci İşleri’ne dilekçeyle yapılır."
        ),
    }


async def _belgeler(session: AsyncSession, s: v.Saat, yonetici: Kullanici) -> None:
    """Demo belgeleri gerçek yükleme hattından geçer: dosya depoya yazılır, sonra indekslenir.

    Embedding boştur; YZ modülü (GOMUCU) takılınca belgeler yeniden indekslenir.
    """
    dersler = {
        kod: i
        for kod, i in (
            await session.execute(sa.select(Ders.kod, Ders.id).where(Ders.donem == DONEM))
        ).all()
    }
    metinler = _belge_metinleri(s)
    kimlikler = []
    for baslik, tur, surum, aktif, gun, ders_kodu in BELGELER:
        icerik = metinler[(baslik, surum)].encode()
        yol, ozet = depo.kaydet(icerik, "txt")
        b = Belge(
            baslik=baslik, tur=tur, surum=surum, aktif_mi=aktif, yukleme_tarihi=s.g(gun),
            ders_id=dersler[ders_kodu] if ders_kodu else None,
            indeks_durumu=IndeksDurumu.bekliyor, dosya_adi=f"{tur.value}-v{surum}.txt",
            mime_turu=MIME["txt"], boyut_bayt=len(icerik), sha256=ozet, depolama_yolu=yol,
            yukleyen_id=yonetici.id,
        )  # fmt: skip
        session.add(b)
        await session.flush()
        kimlikler.append(b.id)
    await session.commit()
    for belge_id in kimlikler:
        belge = await indeksle(session, belge_id)
        if belge is None or belge.indeks_durumu != IndeksDurumu.hazir:
            raise RuntimeError(f"Demo belgesi indekslenemedi: {belge and belge.indeks_hatasi}")


async def calistir(sifirla_mi: bool) -> str:
    async with get_sessionmaker()() as session:
        if sifirla_mi:
            await sifirla(session)
        elif not await bos_mu(session):
            return "Veritabanı dolu; demo verisi yüklenmedi (yeniden yüklemek için --sifirla)."
        await yukle(session)
    await get_engine().dispose()
    return "Demo verisi yüklendi."


def main() -> None:
    parser = argparse.ArgumentParser(description="Korteks demo verisini yükler.")
    parser.add_argument(
        "--sifirla", action="store_true", help="Tüm tabloları boşaltıp yeniden yükle (geliştirme)"
    )
    print(asyncio.run(calistir(parser.parse_args().sifirla)))


if __name__ == "__main__":
    main()
