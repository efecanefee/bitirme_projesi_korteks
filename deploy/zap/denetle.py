"""ZAP JSON raporlarını özetler; yüksek riskli bulgu varsa 1 ile çıkar (FOG-06: yüksek risk = 0).

Kullanım: python deploy/zap/denetle.py baseline.json api.json
Orta riskliler listelenir ama işi düşürmez; kabul edilenlerin gerekçesi docs/guvenlik-taramasi.md'de.
"""

import json
import sys
from pathlib import Path

RISK = {"3": "Yüksek", "2": "Orta", "1": "Düşük", "0": "Bilgi"}


def main(raporlar: list[str]) -> int:
    yuksek = 0
    for rapor in raporlar:
        print(f"== {rapor}")
        for site in json.loads(Path(rapor).read_text(encoding="utf-8"))["site"]:
            for uyari in sorted(site["alerts"], key=lambda u: -int(u["riskcode"])):
                print(f"  {RISK[uyari['riskcode']]:<6} {uyari['name']} [{uyari['pluginid']}] ×{uyari['count']}")
                yuksek += uyari["riskcode"] == "3"
    print(f"Yüksek riskli bulgu: {yuksek}")
    return 1 if yuksek else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
