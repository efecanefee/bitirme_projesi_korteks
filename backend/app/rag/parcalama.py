"""Belgeyi RAG parçalarına böler (rapor 5.2: madde sınırlarına göre 300–500 kelime).

- Her madde ayrı parça başlar: asistan kaynağı "Madde 24" diye gösterebilsin diye kısa
  maddeler birleştirilmez.
- 500 kelimeyi aşan madde, cümle sonlarından ~400 kelimelik parçalara bölünür; ardışık
  parçalar 50 kelime örtüşür (bağlam kopmasın).
- Maddesiz metin (takvim, duyuru) 300–500 kelimelik parçalara toplanır.
- Maddeden önceki çok kısa giriş (ör. yalnızca yönetmelik adı) ayrı parça olmaz; sonraki
  maddenin başına eklenir (aramada gürültü olmasın, belge adı bağlam olarak kalsın).
- Her parça geldiği sayfayı ("14" ya da "14–15") taşır.
"""

import re
from dataclasses import dataclass

from app.rag.metin import Sayfa

ASGARI = 300
HEDEF = 400
AZAMI = 500
ORTUSME = 50
KISA_GIRIS = 20

# "MADDE 24 –", "Madde 24-", "MADDE 24 :" (yönetmeliklerdeki yazımlar)
_MADDE = re.compile(r"^\s*MADDE\s+(\d+)\b", re.IGNORECASE)
_CUMLE_SONU = re.compile(r"[.!?:;]$")


@dataclass(frozen=True)
class Parca:
    sira: int
    metin: str
    madde: str | None
    sayfa: str | None


@dataclass
class _Blok:
    madde: str | None
    kelimeler: list[tuple[str, int | None]]  # (kelime, sayfa)


def _bloklar(sayfalar: list[Sayfa]) -> list[_Blok]:
    bloklar: list[_Blok] = [_Blok(None, [])]
    for s in sayfalar:
        for satir in s.metin.split("\n"):
            eslesme = _MADDE.match(satir)
            if eslesme:
                bloklar.append(_Blok(f"Madde {eslesme.group(1)}", []))
            bloklar[-1].kelimeler += [(k, s.no) for k in satir.split()]
    return [b for b in bloklar if b.kelimeler]


def _sayfa_etiketi(kelimeler: list[tuple[str, int | None]]) -> str | None:
    nolar = [n for _, n in kelimeler if n is not None]
    if not nolar:
        return None
    ilk, son = min(nolar), max(nolar)
    return str(ilk) if ilk == son else f"{ilk}–{son}"


def _kes(kelimeler: list[tuple[str, int | None]], alt: int, ust: int) -> int:
    """[alt, ust] aralığında son cümle sonunu; yoksa ust'u döndürür (kesim noktası)."""
    for i in range(min(ust, len(kelimeler)), alt - 1, -1):
        if _CUMLE_SONU.search(kelimeler[i - 1][0]):
            return i
    return min(ust, len(kelimeler))


def _bol(kelimeler: list[tuple[str, int | None]]) -> list[list[tuple[str, int | None]]]:
    """Uzun metni cümle sonlarından ~HEDEF kelimelik, ORTUSME örtüşmeli parçalara böler."""
    if len(kelimeler) <= AZAMI:
        return [kelimeler]
    parcalar = []
    bas = 0
    while bas < len(kelimeler):
        kalan = len(kelimeler) - bas
        if kalan <= AZAMI:
            parcalar.append(kelimeler[bas:])
            break
        son = bas + _kes(kelimeler[bas:], ASGARI, HEDEF + (AZAMI - HEDEF) // 2)
        parcalar.append(kelimeler[bas:son])
        bas = son - ORTUSME
    return parcalar


def parcala(sayfalar: list[Sayfa]) -> list[Parca]:
    sonuc: list[Parca] = []
    maddesiz: list[tuple[str, int | None]] = []

    def ekle(kelimeler: list[tuple[str, int | None]], madde: str | None) -> None:
        for p in _bol(kelimeler):
            sonuc.append(
                Parca(
                    sira=len(sonuc) + 1,
                    metin=" ".join(k for k, _ in p),
                    madde=madde,
                    sayfa=_sayfa_etiketi(p),
                )
            )

    for blok in _bloklar(sayfalar):
        if blok.madde is None:
            maddesiz += blok.kelimeler
            continue
        if len(maddesiz) >= KISA_GIRIS:  # anlamlı giriş metni (amaç, kapsam) kendi parçası
            ekle(maddesiz, None)
            maddesiz = []
        ekle(maddesiz + blok.kelimeler, blok.madde)
        maddesiz = []
    if maddesiz:
        ekle(maddesiz, None)
    return sonuc
