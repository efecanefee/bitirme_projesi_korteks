"""Dosya türü doğrulama ve metin çıkarma (PDF, DOCX, TXT)."""

import io
import re
import zipfile
from dataclasses import dataclass
from typing import Literal

DosyaTuru = Literal["pdf", "docx", "txt"]

MIME = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "txt": "text/plain; charset=utf-8",
}


class DosyaHatasi(ValueError):
    """Kullanıcıya gösterilebilir Türkçe mesaj taşır."""


@dataclass(frozen=True)
class Sayfa:
    no: int | None  # PDF'te sayfa numarası; DOCX/TXT'de yok
    metin: str


def dosya_turu(icerik: bytes, dosya_adi: str) -> DosyaTuru:
    """Türü uzantıya değil içeriğe göre belirler; uzantı ile içerik uyuşmalı."""
    uzanti = dosya_adi.rsplit(".", 1)[-1].lower() if "." in dosya_adi else ""
    if uzanti not in {"pdf", "docx", "txt"}:
        raise DosyaHatasi("Yalnızca PDF, DOCX veya TXT dosyası yüklenebilir.")
    if not icerik:
        raise DosyaHatasi("Dosya boş.")
    if uzanti == "pdf":
        if not icerik.startswith(b"%PDF-"):
            raise DosyaHatasi("Dosya geçerli bir PDF değil.")
        return "pdf"
    if uzanti == "docx":
        try:
            with zipfile.ZipFile(io.BytesIO(icerik)) as z:
                if "word/document.xml" not in z.namelist():
                    raise DosyaHatasi("Dosya geçerli bir DOCX değil.")
        except zipfile.BadZipFile as e:
            raise DosyaHatasi("Dosya geçerli bir DOCX değil.") from e
        return "docx"
    try:
        icerik.decode("utf-8")
    except UnicodeDecodeError as e:
        raise DosyaHatasi("TXT dosyası UTF-8 kodlamalı olmalı.") from e
    return "txt"


def _temizle(metin: str) -> str:
    metin = metin.replace("\r\n", "\n").replace("\r", "\n").replace("­", "")
    # Satır sonunda tireyle bölünmüş kelimeler: "öğren-\nci" → "öğrenci"
    metin = re.sub(r"(\w)-\n(\w)", r"\1\2", metin)
    metin = re.sub(r"[ \t ]+", " ", metin)
    return re.sub(r"\n{3,}", "\n\n", metin).strip()


def metin_cikar(icerik: bytes, tur: DosyaTuru) -> list[Sayfa]:
    if tur == "pdf":
        from pypdf import PdfReader
        from pypdf.errors import PdfReadError

        try:
            okuyucu = PdfReader(io.BytesIO(icerik))
            if okuyucu.is_encrypted:
                raise DosyaHatasi("Şifreli PDF okunamaz; şifresiz sürümü yükleyin.")
            sayfalar = [
                Sayfa(i + 1, _temizle(s.extract_text() or "")) for i, s in enumerate(okuyucu.pages)
            ]
        except PdfReadError as e:
            raise DosyaHatasi("PDF okunamadı; dosya bozuk olabilir.") from e
    elif tur == "docx":
        from docx import Document

        belge = Document(io.BytesIO(icerik))
        satirlar = [p.text for p in belge.paragraphs]
        # Tablolardaki metin de (ör. akademik takvim) alınır
        for tablo in belge.tables:
            for satir in tablo.rows:
                satirlar.append(" · ".join(h.text.strip() for h in satir.cells if h.text.strip()))
        sayfalar = [Sayfa(None, _temizle("\n".join(satirlar)))]
    else:
        sayfalar = [Sayfa(None, _temizle(icerik.decode("utf-8")))]

    if not any(s.metin for s in sayfalar):
        raise DosyaHatasi(
            "Belgeden metin çıkarılamadı. Taranmış (görüntü) PDF olabilir; OCR kapsam dışıdır, "
            "metin içeren sürümü yükleyin."
        )
    return [s for s in sayfalar if s.metin]
