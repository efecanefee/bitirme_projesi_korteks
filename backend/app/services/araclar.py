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

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Degerlendirme, Ders, DersKaydi
from app.models.enums import DegerlendirmeTur, DevamDurum, KaynakSistem
from app.schemas import araclar as sema
from app.schemas import ogrenci as ogr_sema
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
