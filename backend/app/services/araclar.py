"""Deterministik kişisel veri araçları (FG-09, rapor 5.3).

LLM aritmetik yapmaz: hesaplar burada yapılır, LLM yalnızca sonucu açıklar. Araçlar yalnızca
oturumdaki öğrencinin kaydını okur (çağıran, ogrenci servisinden gelen kaydı verir).

Hesaplar Decimal ile yapılır: kayan noktada (60 − 60 × 0,3) ÷ 0,7 = 60,00000000000001 çıkar
ve tavan 61 olur; doğrusu 60'tır.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import Degerlendirme, Ders, DersKaydi
from app.models.enums import DegerlendirmeTur, DevamDurum, KaynakSistem
from app.schemas import araclar as sema
from app.schemas import ogrenci as ogr_sema
from app.services import akademik
from app.services import ogrenci as ogrenci_servisi

YAKLASAN_GUN = 7


# ---------- Biçimlendirme (istemcideki sayi() ile aynı: Türkçe, sabit basamak) ----------


def _D(x: float | int) -> Decimal:
    return Decimal(str(x))


def sayi(x: Decimal | float, basamak: int = 2) -> str:
    q = _D(x) if not isinstance(x, Decimal) else x
    yuvarlak = q.quantize(Decimal(1).scaleb(-basamak), rounding=ROUND_HALF_UP)
    return f"{yuvarlak:.{basamak}f}".replace(".", ",")


def _sade(x: Decimal | float) -> str:
    """Puan ve eşik: tamsa "48", değilse "64,5"."""
    q = _D(x) if not isinstance(x, Decimal) else x
    return str(int(q)) if q == q.to_integral_value() else f"{q.normalize():f}".replace(".", ",")


# ---------- final_gerekli_puan ----------


def final_gerekli_hesapla(
    ders: Ders, notlar: Sequence[Degerlendirme], son_senkron: datetime
) -> sema.FinalGerekliSonuc:
    """Rapor 5.3 sözde kodu:

    mevcut  = Σ puan · ağırlık  (final hariç, girilmiş notlar)
    gerekli = maks((eşik − mevcut) / a_f, alt)
    gerekli > 100 → ulaşılamaz;  ≤ 0 → zaten geçti;  aksi hâlde tavan(gerekli)
    """
    temel = {"ders_kodu": ders.kod, "kaynak_sistem": KaynakSistem.OBS, "son_senkron": son_senkron}
    final = next((n for n in notlar if n.tur == DegerlendirmeTur.final), None)
    diger = [n for n in notlar if n.tur != DegerlendirmeTur.final]
    # (değerlendirme, puan) — puanı girilmemiş olanlar yok sayılır
    girilen = [(n, _D(n.puan)) for n in diger if n.puan is not None]
    if final is None or not girilen:
        return sema.FinalGerekliSonuc(
            **temel, durum="veri_yok", gerekli=None, adimlar=[], formul=""
        )

    a_f = _D(final.agirlik)
    mevcut = sum((p * _D(n.agirlik) for n, p in girilen), Decimal(0))
    esik = _D(ders.gecme_notu)
    alt = _D(ders.final_alt_siniri or 0)
    ham = (esik - mevcut) / a_f
    gerekli = max(ham, alt)
    tavan = max(math.ceil(gerekli), 0)
    katki = max(esik - mevcut, Decimal(0))

    adimlar = [
        sema.HesapAdimi(
            etiket=f"{n.baslik} katkısı ({_sade(p)} × {sayi(n.agirlik)})",
            deger=sayi(p * _D(n.agirlik), 1),
        )
        for n, p in girilen
    ]
    adimlar += [
        sema.HesapAdimi(etiket="Geçme notu", deger=_sade(esik)),
        sema.HesapAdimi(etiket="Gereken final katkısı", deger=sayi(katki, 1)),
        sema.HesapAdimi(
            etiket=f"Gereken final notu ({sayi(katki, 1)} ÷ {sayi(a_f)})", deger=str(tavan)
        ),
    ]
    if alt > 0 and ham < alt:
        adimlar.append(sema.HesapAdimi(etiket="Yönetmelik final alt sınırı", deger=_sade(alt)))

    carpimlar = " − ".join(f"{_sade(p)} × {sayi(n.agirlik)}" for n, p in girilen)
    formul = f"({_sade(esik)} − {carpimlar}) ÷ {sayi(a_f)} = {tavan}"

    durum: Literal["hesaplandi", "ulasilamaz", "zaten_gecti"]
    if gerekli > 100:
        durum, sonuc = "ulasilamaz", None
    elif gerekli <= 0:
        durum, sonuc = "zaten_gecti", 0
    else:
        durum, sonuc = "hesaplandi", tavan
    return sema.FinalGerekliSonuc(
        **temel, durum=durum, gerekli=sonuc, adimlar=adimlar, formul=formul
    )


def _son_senkron(kayit: DersKaydi) -> datetime:
    return max((n.son_senkron for n in kayit.degerlendirmeler), default=kayit.son_senkron)


async def final_gerekli_puan(
    oturum: AsyncSession, ogrenci_id: int, ders_kodu: str
) -> sema.FinalGerekliSonuc | None:
    """Öğrencinin aktif dönemdeki dersi yoksa None (uç nokta 404 verir)."""
    kayit = await _kayit(oturum, ogrenci_id, ders_kodu)
    if kayit is None:
        return None
    return final_gerekli_hesapla(kayit.ders, kayit.degerlendirmeler, _son_senkron(kayit))


# ---------- ne_olur (varsayımsal puanlarla dönem sonu, harf, GNO) ----------

NE_OLUR_UYARISI = (
    "Tahmindir: harf notu mutlak tabloya göre hesaplandı. Ders bağıl değerlendiriliyorsa "
    "kesin harf notu farklı olabilir."
)
_HARF_SIRASI = ["AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF"]


class SenaryoHatasi(ValueError):
    """İstek bu derse uymuyor (uç nokta 422 verir)."""


def tahmini_harf(puan: Decimal) -> str:
    esik = get_settings().harf_esikleri
    return next(h for h in _HARF_SIRASI if puan >= _D(esik[h]))


def ne_olur_hesapla(
    ders: Ders,
    notlar: Sequence[Degerlendirme],
    istek: sema.NeOlurIstegi,
    gecmis: list[tuple[str | None, int, int | None]],
    son_senkron: datetime,
) -> sema.NeOlurSonuc:
    """dönem sonu = Σ puan · ağırlık; puan = senaryo ?? (final için bütünleme) ?? gerçek puan.

    Geçme: dönem sonu ≥ geçme notu ve (varsa) final alt sınırı sağlanır. Alt sınır sağlanmazsa
    harf FF sayılır. GNO tahmini: kesinleşmiş harfler + bu dersin tahmini harfi.
    """
    gno_simdi = akademik.ortalama(gecmis)
    temel = {
        "ders_kodu": ders.kod, "gno_simdi": gno_simdi, "uyari": NE_OLUR_UYARISI,
        "kaynak_sistem": KaynakSistem.OBS, "son_senkron": son_senkron,
    }  # fmt: skip
    kimlikler = {n.id for n in notlar}
    if yabanci := [
        p.degerlendirme_id for p in istek.puanlar if p.degerlendirme_id not in kimlikler
    ]:
        raise SenaryoHatasi(f"Bu derse ait olmayan değerlendirme: {yabanci[0]}.")
    final = next((n for n in notlar if n.tur == DegerlendirmeTur.final), None)
    if istek.butunleme is not None and final is None:
        raise SenaryoHatasi("Bu derste final olmadığı için bütünleme hesaplanamaz.")
    if not notlar:
        return sema.NeOlurSonuc(
            **temel, durum="veri_yok", donem_sonu_notu=None, harf_notu=None, gecti=None,
            eksik=[], gno_tahmini=None, adimlar=[], formul="",
        )  # fmt: skip

    senaryo = {p.degerlendirme_id: _D(p.puan) for p in istek.puanlar}
    satirlar: list[tuple[Degerlendirme, Decimal | None, str]] = []
    for n in notlar:
        if n.id in senaryo:
            satirlar.append((n, senaryo[n.id], "senaryo"))
        elif n is final and istek.butunleme is not None:
            satirlar.append((n, _D(istek.butunleme), "bütünleme"))
        else:
            satirlar.append((n, _D(n.puan) if n.puan is not None else None, ""))

    def etiket(n: Degerlendirme, p: Decimal, kaynak: str) -> str:
        ad = "Bütünleme" if kaynak == "bütünleme" else n.baslik
        ek = " · senaryo" if kaynak == "senaryo" else ""
        return f"{ad} katkısı ({_sade(p)} × {sayi(n.agirlik)}{ek})"

    adimlar = [
        sema.HesapAdimi(etiket=etiket(n, p, k), deger=sayi(p * _D(n.agirlik), 1))
        for n, p, k in satirlar
        if p is not None
    ]
    eksik = [n.baslik for n, p, _ in satirlar if p is None]
    if eksik:
        return sema.NeOlurSonuc(
            **temel, durum="eksik", donem_sonu_notu=None, harf_notu=None, gecti=None,
            eksik=eksik, gno_tahmini=None, adimlar=adimlar, formul="",
        )  # fmt: skip

    toplam = sum((p * _D(n.agirlik) for n, p, _ in satirlar if p is not None), Decimal(0))
    esik = _D(ders.gecme_notu)
    alt = _D(ders.final_alt_siniri or 0)
    final_puani = next((p for n, p, _ in satirlar if n is final), None)
    alt_saglandi = final_puani is None or alt == 0 or final_puani >= alt
    harf = tahmini_harf(toplam) if alt_saglandi else "FF"
    gecti = alt_saglandi and toplam >= esik

    adimlar.append(sema.HesapAdimi(etiket="Dönem sonu notu", deger=sayi(toplam)))
    adimlar.append(sema.HesapAdimi(etiket="Geçme notu", deger=_sade(esik)))
    if not alt_saglandi:
        adimlar.append(
            sema.HesapAdimi(
                etiket="Final alt sınırı sağlanmadı (harf FF sayılır)", deger=_sade(alt)
            )
        )
    else:
        adimlar.append(
            sema.HesapAdimi(
                etiket=f"Tahmini harf notu (≥ {_sade(_D(get_settings().harf_esikleri[harf]))})",
                deger=harf,
            )
        )
    gno_tahmini = akademik.ortalama([*gecmis, (harf, ders.kredi, ders.akts)])
    if gno_tahmini is not None:
        etiket_ = f"GNO ({sayi(gno_simdi)} →)" if gno_simdi is not None else "Tahmini GNO"
        adimlar.append(sema.HesapAdimi(etiket=etiket_, deger=sayi(gno_tahmini)))

    carpimlar = " + ".join(
        f"{_sade(p)} × {sayi(n.agirlik)}" for n, p, _ in satirlar if p is not None
    )
    return sema.NeOlurSonuc(
        **temel, durum="hesaplandi", donem_sonu_notu=float(toplam.quantize(Decimal("0.01"),
        rounding=ROUND_HALF_UP)), harf_notu=harf, gecti=gecti, eksik=[], gno_tahmini=gno_tahmini,
        adimlar=adimlar, formul=f"{carpimlar} = {sayi(toplam)}",
    )  # fmt: skip


async def ne_olur(
    oturum: AsyncSession, ogrenci_id: int, ders_kodu: str, istek: sema.NeOlurIstegi
) -> sema.NeOlurSonuc | None:
    """Öğrencinin aktif dönemde bu dersi yoksa None (uç nokta 404). Uymayan istek SenaryoHatasi."""
    kayit = await _kayit(oturum, ogrenci_id, ders_kodu)
    if kayit is None:
        return None
    return await _ne_olur_kayitla(oturum, kayit, istek)


async def ne_olur_turle(
    oturum: AsyncSession,
    ogrenci_id: int,
    ders_kodu: str,
    puanlar: dict[DegerlendirmeTur, float],
    butunleme: float | None = None,
) -> sema.NeOlurSonuc | None:
    """Asistan için: "finalden 70 alırsam" → {final: 70}. Türün derste tek bir karşılığı olmalı."""
    kayit = await _kayit(oturum, ogrenci_id, ders_kodu)
    if kayit is None:
        return None
    secilen: list[sema.SenaryoPuani] = []
    for tur, puan in puanlar.items():
        eslesen = [n for n in kayit.degerlendirmeler if n.tur == tur]
        if len(eslesen) != 1:
            neden = "yok" if not eslesen else f"{len(eslesen)} tane var; hangisi olduğu belirsiz"
            raise SenaryoHatasi(f"{ders_kodu} dersinde {tur.value} {neden}.")
        secilen.append(sema.SenaryoPuani(degerlendirme_id=eslesen[0].id, puan=puan))
    istek = sema.NeOlurIstegi(puanlar=secilen, butunleme=butunleme)
    return await _ne_olur_kayitla(oturum, kayit, istek)


async def _ne_olur_kayitla(
    oturum: AsyncSession, kayit: DersKaydi, istek: sema.NeOlurIstegi
) -> sema.NeOlurSonuc:
    gecmis = [
        (h, kr, a)
        for h, kr, a in (
            await oturum.execute(
                sa.select(DersKaydi.harf_notu, Ders.kredi, Ders.akts)
                .join(Ders)
                .where(
                    DersKaydi.ogrenci_id == kayit.ogrenci_id,
                    DersKaydi.harf_notu.is_not(None),
                    DersKaydi.id != kayit.id,
                )
            )
        ).all()
    ]
    return ne_olur_hesapla(kayit.ders, kayit.degerlendirmeler, istek, gecmis, _son_senkron(kayit))


# ---------- kalan_devamsizlik ----------


@dataclass(frozen=True)
class KalanDevamsizlik:
    ders_kodu: str
    sinir: int
    kullanilan: int
    kalan: int
    # guvenli: 2+ hak var · son_hak: 1 hak kaldı · doldu: bir devamsızlık daha finale giremez demek
    durum: Literal["guvenli", "son_hak", "doldu"]
    kaynak_sistem: KaynakSistem
    son_senkron: datetime


def kalan_devamsizlik_hesapla(kayit: DersKaydi) -> KalanDevamsizlik:
    kullanilan = sum(1 for d in kayit.devamsizliklar if d.durum == DevamDurum.katilmadi)
    sinir = kayit.ders.devam_siniri
    kalan = max(sinir - kullanilan, 0)
    durum: Literal["guvenli", "son_hak", "doldu"] = (
        "doldu" if kalan == 0 else "son_hak" if kalan == 1 else "guvenli"
    )
    return KalanDevamsizlik(
        ders_kodu=kayit.ders.kod,
        sinir=sinir,
        kullanilan=kullanilan,
        kalan=kalan,
        durum=durum,
        kaynak_sistem=KaynakSistem.OBS,
        son_senkron=max((d.son_senkron for d in kayit.devamsizliklar), default=kayit.son_senkron),
    )


async def kalan_devamsizlik(
    oturum: AsyncSession, ogrenci_id: int, ders_kodu: str | None = None
) -> list[KalanDevamsizlik]:
    """Ders verilirse yalnızca o ders; verilmezse aktif dönemin tüm dersleri."""
    kayitlar = await ogrenci_servisi.aktif_kayitlar(oturum, ogrenci_id)
    return [
        kalan_devamsizlik_hesapla(k)
        for k in kayitlar
        if ders_kodu is None or k.ders.kod == ders_kodu
    ]


# ---------- yaklasan_etkinlikler ----------


async def yaklasan_etkinlikler(
    oturum: AsyncSession, ogrenci_id: int, simdi: datetime, gun: int = YAKLASAN_GUN
) -> list[ogr_sema.Etkinlik]:
    """Önümüzdeki `gun` gündeki sınav (PSG) ve ödevler (Pusula), tarihe göre."""
    return [
        e
        for e in await ogrenci_servisi.etkinlikler(
            oturum, ogrenci_id, simdi, simdi + timedelta(days=gun)
        )
        if e.tur in {"sinav", "odev"} and e.tarih > simdi
    ]


async def _kayit(oturum: AsyncSession, ogrenci_id: int, ders_kodu: str) -> DersKaydi | None:
    kayitlar = await ogrenci_servisi.aktif_kayitlar(oturum, ogrenci_id)
    return next((k for k in kayitlar if k.ders.kod == ders_kodu), None)
