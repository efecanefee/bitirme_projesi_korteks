"""ZAP API taraması için sözleşme kopyası üretir (docs/openapi.yaml değişmez).

- /auth/logout ve /auth/login çıkarılır: biri taramanın token'ını iptal eder, diğeri giriş hız
  sınırını doldurup demo hesabını 15 dk kilitler. İkisi de ayrıca birim testlerle sınanıyor.
- servers mutlak adrese çevrilir (ZAP göreli adresi çözemez).

Kullanım: python deploy/zap/tarama_sozlesmesi.py https://localhost cikti.yaml
"""

import sys
from pathlib import Path

import yaml

KOK = Path(__file__).resolve().parents[2]
HARIC = {"/auth/logout", "/auth/login"}


def main(adres: str, cikti: str) -> None:
    sozlesme = yaml.safe_load((KOK / "docs/openapi.yaml").read_text(encoding="utf-8"))
    sozlesme["servers"] = [{"url": adres.rstrip("/") + "/api/v1"}]
    sozlesme["paths"] = {y: v for y, v in sozlesme["paths"].items() if y not in HARIC}
    Path(cikti).write_text(yaml.safe_dump(sozlesme, allow_unicode=True), encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
