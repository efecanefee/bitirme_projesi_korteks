"""Testler için gerçek (küçük) PDF ve DOCX üreticileri."""

import io


def pdf(*sayfalar: list[str]) -> bytes:
    """Her sayfa satır listesi. Yalnızca ASCII (standart Helvetica kodlaması); boş liste = metinsiz
    sayfa (taranmış belge benzetimi)."""
    nesneler: list[bytes] = []
    sayfa_kimlikleri = []
    font = 3 + 2 * len(sayfalar)
    for i, satirlar in enumerate(sayfalar):
        sayfa_no, icerik_no = 3 + 2 * i, 4 + 2 * i
        sayfa_kimlikleri.append(sayfa_no)
        akis = (
            b"BT /F1 11 Tf 14 TL 50 780 Td "
            + b"".join(
                b"("
                + s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)").encode("ascii")
                + b") Tj T* "
                for s in satirlar
            )
            + b"ET"
        )
        nesneler.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents {icerik_no} 0 R "
            f"/Resources << /Font << /F1 {font} 0 R >> >> >>".encode()
        )
        nesneler.append(b"<< /Length %d >>\nstream\n" % len(akis) + akis + b"\nendstream")
    kids = " ".join(f"{k} 0 R" for k in sayfa_kimlikleri)
    tumu = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        f"<< /Type /Pages /Kids [{kids}] /Count {len(sayfalar)} >>".encode(),
        *nesneler,
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    cikti = io.BytesIO()
    cikti.write(b"%PDF-1.4\n")
    konumlar = []
    for no, govde in enumerate(tumu, start=1):
        konumlar.append(cikti.tell())
        cikti.write(f"{no} 0 obj\n".encode() + govde + b"\nendobj\n")
    xref = cikti.tell()
    cikti.write(f"xref\n0 {len(tumu) + 1}\n0000000000 65535 f \n".encode())
    for k in konumlar:
        cikti.write(f"{k:010d} 00000 n \n".encode())
    cikti.write(
        f"trailer\n<< /Size {len(tumu) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    )
    return cikti.getvalue()


def docx(paragraflar: list[str], tablo: list[list[str]] | None = None) -> bytes:
    from docx import Document

    belge = Document()
    for p in paragraflar:
        belge.add_paragraph(p)
    if tablo:
        t = belge.add_table(rows=len(tablo), cols=len(tablo[0]))
        for i, satir in enumerate(tablo):
            for j, hucre in enumerate(satir):
                t.cell(i, j).text = hucre
    cikti = io.BytesIO()
    belge.save(cikti)
    return cikti.getvalue()
