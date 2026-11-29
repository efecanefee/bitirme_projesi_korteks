"""Kişisel veri kalkanı (FOG-07) birim testleri."""

from app.asistan.kalkan import AD, EPOSTA, NUMARA, Kalkan, Kimlik

DENIZ = Kimlik("Deniz Yılmaz", "2303022001", "deniz.yilmaz@ogr.beykent.edu.tr")


def test_ad_numara_eposta_maskelenir() -> None:
    metin, n = Kalkan([DENIZ]).temizle(
        "Ben Deniz Yılmaz, numaram 2303022001, e-postam deniz.yilmaz@ogr.beykent.edu.tr."
    )
    assert metin == f"Ben {AD} {AD}, numaram {NUMARA}, e-postam {EPOSTA}."
    assert n == 4


def test_turkce_buyuk_kucuk_harf_ve_ekler() -> None:
    metin, _ = Kalkan([DENIZ]).temizle("DENİZ YILMAZ'ın notu ve deniz yılmaz'a sor")
    assert metin == f"{AD} {AD} notu ve {AD} {AD} sor"


def test_baska_kelimelerin_icindeki_ad_bozulmaz() -> None:
    metin, n = Kalkan([DENIZ]).temizle("Denizli'de Yılmazer ile görüştüm")
    assert metin == "Denizli'de Yılmazer ile görüştüm" and n == 0


def test_genel_kaliplar_kimden_gelirse_gelsin() -> None:
    metin, n = Kalkan().temizle("arkadaşım 2303099999 ve TC 12345678901, ali@ornek.com")
    assert metin == f"arkadaşım {NUMARA} ve TC {NUMARA}, {EPOSTA}"
    assert n == 3


def test_ders_kodu_ve_puanlar_maskelenmez() -> None:
    metin, n = Kalkan([DENIZ]).temizle("MAT301 vize 48, final %60, 2026–2027 Güz")
    assert n == 0 and metin == "MAT301 vize 48, final %60, 2026–2027 Güz"


def test_ihlal_denetimi() -> None:
    k = Kalkan([DENIZ])
    assert k.ihlaller("final için 68 gerekiyor") == []
    assert set(k.ihlaller("Deniz'in numarası 2303022001")) == {"ad", "numara"}
    assert k.ihlaller(k.temizle("Deniz Yılmaz 2303022001")[0]) == []
