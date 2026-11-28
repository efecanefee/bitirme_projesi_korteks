"""Metin çıkarma ve parçalama birim testleri (DB gerekmez)."""

import io
import zipfile

import pytest

from app.rag.metin import DosyaHatasi, Sayfa, dosya_turu, metin_cikar
from app.rag.parcalama import ASGARI, AZAMI, ORTUSME, parcala
from tests import belge_ornekleri as ornek

# ---------- Dosya türü ----------


def test_gecerli_turler() -> None:
    assert dosya_turu(ornek.pdf(["Merhaba"]), "a.PDF") == "pdf"
    assert dosya_turu(ornek.docx(["Merhaba"]), "a.docx") == "docx"
    assert dosya_turu("Türkçe metin".encode(), "a.txt") == "txt"


@pytest.mark.parametrize(
    ("icerik", "ad", "mesaj"),
    [
        (b"%PDF-1.4", "a.exe", "Yalnızca PDF, DOCX veya TXT"),
        (b"", "a.txt", "boş"),
        (b"<html>", "sahte.pdf", "geçerli bir PDF değil"),
        (b"%PDF-1.4", "sahte.docx", "geçerli bir DOCX değil"),
        ("ı".encode("cp1254"), "a.txt", "UTF-8"),
    ],
)
def test_gecersiz_dosyalar(icerik: bytes, ad: str, mesaj: str) -> None:
    with pytest.raises(DosyaHatasi, match=mesaj):
        dosya_turu(icerik, ad)


def test_word_belgesi_olmayan_zip_reddedilir() -> None:
    zip_ = io.BytesIO()
    with zipfile.ZipFile(zip_, "w") as z:
        z.writestr("baska.txt", "x")
    with pytest.raises(DosyaHatasi, match="DOCX"):
        dosya_turu(zip_.getvalue(), "a.docx")


# ---------- Metin çıkarma ----------


def test_pdf_sayfa_numarali_metin() -> None:
    sayfalar = metin_cikar(
        ornek.pdf(["Giris metni"], ["MADDE 5 - Devam zorunludur.", "Ikinci satir."]), "pdf"
    )
    assert [s.no for s in sayfalar] == [1, 2]
    assert "MADDE 5" in sayfalar[1].metin and "Ikinci satir." in sayfalar[1].metin


def test_metinsiz_pdf_anlasilir_hata_verir() -> None:
    with pytest.raises(DosyaHatasi, match="Taranmış"):
        metin_cikar(ornek.pdf([], []), "pdf")


def test_bozuk_pdf() -> None:
    with pytest.raises(DosyaHatasi):
        metin_cikar(b"%PDF-1.4\nbozuk", "pdf")


def test_docx_paragraf_ve_tablo() -> None:
    [s] = metin_cikar(
        ornek.docx(["Madde 3 – Amaç."], tablo=[["Final", "4–17 Ocak"], ["Büt", "25–31 Ocak"]]),
        "docx",
    )
    assert s.no is None
    assert "Madde 3 – Amaç." in s.metin and "Final · 4–17 Ocak" in s.metin


def test_satir_sonu_tireleri_birlesir() -> None:
    [s] = metin_cikar("öğren-\nci  işleri\r\n".encode(), "txt")
    assert s.metin == "öğrenci işleri"


# ---------- Parçalama ----------


def _kelimeler(n: int, cumle: int = 20) -> str:
    """n kelime; her `cumle` kelimede bir nokta."""
    return " ".join(f"k{i}." if (i + 1) % cumle == 0 else f"k{i}" for i in range(n))


def test_her_madde_ayri_parca_ve_sayfa_etiketi() -> None:
    parcalar = parcala([
        Sayfa(1, "YÖNETMELİK\nMADDE 1 – Amaç budur."),
        Sayfa(2, "devamı burada.\nMadde 2 – Kapsam şudur."),
    ])  # fmt: skip
    assert [(p.sira, p.madde, p.sayfa) for p in parcalar] == [
        (1, "Madde 1", "1–2"),
        (2, "Madde 2", "2"),
    ]
    # Kısa giriş (yalnızca belge adı) ilk maddeye eklenir
    assert parcalar[0].metin.startswith("YÖNETMELİK MADDE 1")


def test_uzun_giris_kendi_parcasi() -> None:
    giris = _kelimeler(40)
    parcalar = parcala([Sayfa(None, f"{giris}\nMadde 1 – Kısa.")])
    assert [p.madde for p in parcalar] == [None, "Madde 1"]


def test_madde_kelimesi_satir_icindeyse_bolunmez() -> None:
    parcalar = parcala([Sayfa(None, "Bu konu madde 7 ile düzenlenir.")])
    assert len(parcalar) == 1 and parcalar[0].madde is None


def test_uzun_madde_cumle_sonundan_ortusmeli_bolunur() -> None:
    metin = "Madde 9 – " + _kelimeler(1200)
    parcalar = parcala([Sayfa(None, metin)])
    assert len(parcalar) > 1
    assert all(p.madde == "Madde 9" for p in parcalar)
    for p in parcalar:
        assert len(p.metin.split()) <= AZAMI
    for p in parcalar[:-1]:
        assert len(p.metin.split()) >= ASGARI
        assert p.metin.endswith(".")  # cümle ortasında kesilmez
    # Ardışık parçalar ORTUSME kelime örtüşür
    assert parcalar[0].metin.split()[-ORTUSME:] == parcalar[1].metin.split()[:ORTUSME]


def test_maddesiz_metin_300_500_kelimelik_parcalar() -> None:
    parcalar = parcala([Sayfa(1, _kelimeler(700)), Sayfa(2, _kelimeler(700))])
    assert all(p.madde is None for p in parcalar)
    assert all(ASGARI <= len(p.metin.split()) <= AZAMI for p in parcalar[:-1])
    assert parcalar[0].sayfa == "1" and parcalar[-1].sayfa == "2"


def test_kisa_belge_tek_parca() -> None:
    [p] = parcala([Sayfa(None, "Final sınavları 4–17 Ocak tarihleri arasındadır.")])
    assert (p.sira, p.madde, p.sayfa) == (1, None, None)
