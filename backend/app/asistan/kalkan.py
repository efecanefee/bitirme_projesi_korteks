"""Kişisel veri kalkanı (FOG-07): LLM'e giden metinden ad, öğrenci numarası ve e-postayı çıkarır.

Rapor: "LLM'e gönderilen istem kayıtlarında ad ve öğrenci numarası bulunmaması (%100)".
Kalkan iki katmanlıdır: (1) oturumdaki öğrencinin kendi adı, soyadı, numarası ve e-postası;
(2) kimden gelirse gelsin genel kalıplar (10–11 haneli numara, e-posta adresi).
"""

import re
from dataclasses import dataclass, field

_EPOSTA = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
# Öğrenci numarası (10 hane) ve T.C. kimlik numarası (11 hane)
_NUMARA = re.compile(r"(?<!\d)\d{10,11}(?!\d)")

AD = "[AD]"
NUMARA = "[NUMARA]"
EPOSTA = "[E_POSTA]"


def tr_kucuk(metin: str) -> str:
    return metin.replace("I", "ı").replace("İ", "i").lower()


@dataclass(frozen=True)
class Kimlik:
    ad_soyad: str
    ogrenci_no: str | None = None
    e_posta: str | None = None


@dataclass
class Kalkan:
    kimlikler: list[Kimlik] = field(default_factory=list)

    def _ad_kaliplari(self) -> list[re.Pattern[str]]:
        kelimeler = {
            k
            for kimlik in self.kimlikler
            for k in kimlik.ad_soyad.split()
            if len(k) >= 3  # "Ay" gibi çok kısa parçalar sıradan kelimeleri bozmasın
        }
        # Uzun olan önce: "Yılmazer" içindeki "Yılmaz" ayrı yakalanmasın
        return [
            re.compile(rf"(?<!\w){re.escape(tr_kucuk(k))}(?:'\w+)?(?!\w)")
            for k in sorted(kelimeler, key=len, reverse=True)
        ]

    def temizle(self, metin: str) -> tuple[str, int]:
        """(maskelenmiş metin, maskelenen öğe sayısı)."""
        sayac = 0

        def degistir(kalip: re.Pattern[str], yerine: str, m: str) -> str:
            nonlocal sayac
            m, n = kalip.subn(yerine, m)
            sayac += n
            return m

        metin = degistir(_EPOSTA, EPOSTA, metin)
        for kimlik in self.kimlikler:
            if kimlik.ogrenci_no:
                metin = degistir(re.compile(re.escape(kimlik.ogrenci_no)), NUMARA, metin)
        metin = degistir(_NUMARA, NUMARA, metin)

        # Ad: Türkçe büyük/küçük harf duyarsız; konumları küçük harfli kopyada bulup asılda değiştir
        for kalip in self._ad_kaliplari():
            kucuk = tr_kucuk(metin)
            parcalar, son = [], 0
            for m in kalip.finditer(kucuk):
                parcalar += [metin[son : m.start()], AD]
                son = m.end()
                sayac += 1
            metin = "".join(parcalar) + metin[son:]
        return metin, sayac

    def ihlaller(self, metin: str) -> list[str]:
        """Denetim için: metinde kalan kişisel veri türleri (boşsa temiz)."""
        bulunan = []
        if _EPOSTA.search(metin):
            bulunan.append("e_posta")
        if _NUMARA.search(metin) or any(
            k.ogrenci_no and k.ogrenci_no in metin for k in self.kimlikler
        ):
            bulunan.append("numara")
        kucuk = tr_kucuk(metin)
        if any(k.search(kucuk) for k in self._ad_kaliplari()):
            bulunan.append("ad")
        return bulunan
