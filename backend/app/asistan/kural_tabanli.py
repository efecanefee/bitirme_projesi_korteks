"""Kural tabanlı YER TUTUCU asistan.

YZ modülü (ASISTAN ayarı) takılana kadar çalışır; istemcideki sahte asistanla
(frontend/src/mocks/assistant.ts) aynı akışı izler: niyet kuralları → araçlar | belge araması →
eşik altıysa "bulunamadı". LLM kullanmaz; yanıtlar araç sonuçlarından ve belge metninden kurulur.
"""

import re
from datetime import datetime
from zoneinfo import ZoneInfo

from app.asistan.arayuz import AsistanBaglami, BelgeSonucu, DersBilgisi, YanitTaslagi
from app.asistan.kalkan import tr_kucuk
from app.config import get_settings
from app.models.enums import KaynakSistem, Niyet
from app.services.araclar import KalanDevamsizlik

ONERILEN_BIRIM = "Öğrenci İşleri Daire Başkanlığı · ogrenciisleri@beykent.edu.tr"
BULUNAMADI = (
    "Bu sorunun yanıtını erişebildiğim belgelerde ve senin verilerinde bulamadım. "
    "Tahmin yürütmek yerine ilgili birime sormanı öneririm."
)
_GUNLER = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]
_AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül",
          "Ekim", "Kasım", "Aralık"]  # fmt: skip


# Hesap adımındaki "Ara sınav katkısı (48 × 0,40)" → ("Ara sınav", "48")
_KATKI = re.compile(r"^(?P<baslik>.+) katkısı \((?P<puan>[\d,]+) × ")


def _tarih(t: datetime) -> str:
    y = t.astimezone(ZoneInfo(get_settings().saat_dilimi))
    return f"{y.day} {_AYLAR[y.month - 1]} {_GUNLER[y.weekday()]} {y:%H.%M}"


def _ders_bul(soru: str, baglam: AsistanBaglami) -> DersBilgisi | None:
    if baglam.ders_kodu:
        return next((d for d in baglam.dersler if d.kod == baglam.ders_kodu), None)
    q = tr_kucuk(soru)
    for d in baglam.dersler:
        ad = tr_kucuk(d.ad)
        ilk = ad.split()[0]
        if tr_kucuk(d.kod) in q or ad in q or ilk[: max(5, len(ilk) - 2)] in q:
            return d
    return None


class KuralTabanliAsistan:
    async def yanitla(self, soru: str, baglam: AsistanBaglami) -> YanitTaslagi:
        q = tr_kucuk(soru)
        ders = _ders_bul(soru, baglam)
        parcalar: list[tuple[str, list[dict[str, object]]]] = []
        kisisel = False

        if re.search(r"final|geçmek|geçebil|kaç alma", q) and re.search(r"kaç|gerek|lazım|geç", q):
            kisisel = True
            hedef = [ders] if ders else baglam.dersler
            for d in hedef[: 1 if ders else 3]:
                if (p := await self._final(d, baglam)) is not None:
                    parcalar.append(p)
        if re.search(r"devam|devamsızlık|hakkım", q) and "yönetmelik" not in q:
            kisisel = True
            for k in await baglam.kalan_devamsizlik(ders.kod if ders else None):
                if ders or k.kullanilan > 0:
                    parcalar.append(self._devam(k))
        if re.search(r"bu hafta|yaklaşan|neyim var|teslim", q):
            kisisel = True
            parcalar.append(await self._yaklasan(baglam))
        if re.search(r"salon|nerede|hangi sınıf", q):
            sinav = next(
                (s for s in await baglam.sinavlar() if not ders or s.ders_kodu == ders.kod), None
            )
            if sinav is not None:
                kisisel = True
                parcalar.append((
                    f"{sinav.baslik} {_tarih(sinav.tarih)}'da **{sinav.yer}** salonunda, "
                    f"süresi {sinav.sure_dk} dakika.",
                    [{"tip": "kisisel_veri", "baslik": f"{sinav.ders_kodu} · sınav bilgisi",
                      "ozet": f"{sinav.yer} · {sinav.sure_dk} dk",
                      "kaynak_sistem": KaynakSistem.PSG.value,
                      "son_senkron": sinav.son_senkron.isoformat()}],
                ))  # fmt: skip

        sonuclar = await baglam.belge_ara(soru)
        en_iyi = sonuclar[0].benzerlik if sonuclar else 0.0
        esik = get_settings().benzerlik_esigi
        kural = re.search(
            r"yönetmelik|kural|hangi durum|kimler|ne zaman|nasıl başvur|şart|koşul", q
        )
        belge_kullanildi = False
        if sonuclar and en_iyi >= esik and (not kisisel or kural):
            belge_kullanildi = True
            parcalar.append(self._belge([s for s in sonuclar if s.benzerlik >= esik][:2]))

        if not parcalar:
            return YanitTaslagi(
                cevap=BULUNAMADI, niyet=Niyet.bulunamadi, onerilen_birim=ONERILEN_BIRIM,
                en_yuksek_benzerlik=en_iyi,
            )  # fmt: skip
        niyet = (
            Niyet.karma
            if kisisel and belge_kullanildi
            else Niyet.kisisel
            if kisisel
            else Niyet.belge
        )
        return YanitTaslagi(
            cevap="\n\n".join(m for m, _ in parcalar),
            niyet=niyet,
            kaynaklar=[k for _, ks in parcalar for k in ks],
            en_yuksek_benzerlik=en_iyi if sonuclar else None,
        )

    async def _final(
        self, d: DersBilgisi, baglam: AsistanBaglami
    ) -> tuple[str, list[dict[str, object]]] | None:
        s = await baglam.final_gerekli_puan(d.kod)
        if s is None:
            return None
        girilen = [f"{m['baslik']} {m['puan']}" for a in s.adimlar if (m := _KATKI.match(a.etiket))]
        ozet = " · ".join(girilen) or "Henüz not girilmedi"
        kaynaklar: list[dict[str, object]] = [
            {"tip": "kisisel_veri", "baslik": f"{d.kod} · notlar", "ozet": ozet,
             "kaynak_sistem": s.kaynak_sistem.value, "son_senkron": s.son_senkron.isoformat()}
        ]  # fmt: skip
        if s.formul:
            kaynaklar.append({"tip": "arac", "arac": "final_gerekli_puan", "formul": s.formul})
        metin = {
            "veri_yok": f"{d.kod} için henüz final öncesi notun girilmemiş, bu yüzden hesap "
            "yapamıyorum. Ara sınav notun OBS'ye girildiğinde tekrar sorabilirsin.",
            "ulasilamaz": f"{d.kod}'de mevcut notlarınla finalden 100 alsan bile geçme notuna "
            "ulaşılamıyor. Bütünleme koşulları için yönetmeliğin 25. maddesine bakabilirsin.",
            "zaten_gecti": f"{d.kod}'de mevcut notların geçme notunu zaten karşılıyor; finalde "
            "yönetmelikteki alt sınır dışında ek puan gerekmiyor.",
            "hesaplandi": f"{d.kod}'de {tr_kucuk(ozet)}. Geçmek için **finalden en az "
            f"{s.gerekli}** alman gerekiyor.",
        }[s.durum]
        return metin, kaynaklar

    def _devam(self, k: KalanDevamsizlik) -> tuple[str, list[dict[str, object]]]:
        if k.durum == "doldu":
            metin = (
                f"{k.ders_kodu}'de devam hakkının tamamını ({k.sinir}) kullandın. Bir devamsızlık "
                "daha olursa final sınavına giremezsin; danışmanınla görüşmeni öneririm."
            )
        elif k.durum == "son_hak":
            metin = (
                f"{k.ders_kodu}'de {k.sinir} devam hakkından {k.kullanilan} tanesini kullandın. "
                "Bir devamsızlık daha yaparsan devam hakkın dolacak ve final sınavına giremezsin."
            )
        else:
            metin = (
                f"{k.ders_kodu}'de {k.sinir} devam hakkının {k.kullanilan} tanesini kullandın, "
                f"{k.kalan} hakkın kaldı."
            )
        return metin, [
            {"tip": "kisisel_veri", "baslik": f"{k.ders_kodu} · devam",
             "ozet": f"Devamsızlık {k.kullanilan} / {k.sinir}",
             "kaynak_sistem": k.kaynak_sistem.value, "son_senkron": k.son_senkron.isoformat()}
        ]  # fmt: skip

    async def _yaklasan(self, baglam: AsistanBaglami) -> tuple[str, list[dict[str, object]]]:
        liste = await baglam.yaklasan_etkinlikler(7)
        if not liste:
            return "Önümüzdeki 7 günde sınav veya ödev teslimin görünmüyor.", []
        satirlar = [f"- {_tarih(e.tarih)}: {e.baslik}" + (f" ({e.yer})" if e.yer else "")
                    for e in liste]  # fmt: skip
        return f"Önümüzdeki 7 günde {len(liste)} işin var:\n" + "\n".join(satirlar), [
            {"tip": "kisisel_veri", "baslik": "Yaklaşan sınav ve ödevler",
             "ozet": f"{len(liste)} etkinlik · PSG ve Pusula", "kaynak_sistem": "PSG",
             "son_senkron": max(e.son_senkron for e in liste).isoformat()},
            {"tip": "arac", "arac": "yaklasan_etkinlikler",
             "formul": "tarih ∈ [bugün, bugün + 7 gün], tür ∈ {sınav, ödev}"},
        ]  # fmt: skip

    def _belge(self, sonuclar: list[BelgeSonucu]) -> tuple[str, list[dict[str, object]]]:
        metin = "\n\n".join(re.sub(r"^Madde \d+ – ", "", s.metin) for s in sonuclar)
        return metin, [
            {"tip": "belge", "belge_id": s.belge_id, "belge_basligi": s.belge_basligi,
             "belge_turu": s.belge_turu.value, "madde": s.madde, "sayfa": s.sayfa,
             "alinti": s.metin[:160], "benzerlik": s.benzerlik}
            for s in sonuclar
        ]  # fmt: skip
