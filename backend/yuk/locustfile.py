"""Yük testi (FOG-01): 100 eşzamanlı kullanıcıda panel ilk yükleme p95 ≤ 2 sn.

Çalıştırma (yuk/README.md):
    locust -f yuk/locustfile.py --headless -u 100 -r 10 -t 2m \\
        --host http://localhost:8080 --csv yuk/sonuc

Her sanal kullanıcı önce arayüzün açılışta yaptığı istekleri atar ("ilk yükleme"), sonra
gezinir. Token test başında bir kez alınır: 100 kullanıcının aynı anda giriş yapması giriş
hızı sınırını ve bcrypt'i ölçer, panel süresini değil.
"""

import os
from datetime import UTC, datetime, timedelta
from typing import Any

import requests
from locust import HttpUser, between, events, task
from locust.env import Environment

API = "/api/v1"
HESAPLAR = [
    (os.getenv("KORTEKS_E_POSTA", "deniz.yilmaz@ogr.beykent.edu.tr"), "korteks123"),
    ("ece.kaya@ogr.beykent.edu.tr", "korteks123"),
]
SIFRE = os.getenv("KORTEKS_SIFRE")
_tokenler: list[str] = []


@events.test_start.add_listener
def _giris(environment: Environment, **_: Any) -> None:
    for e_posta, sifre in HESAPLAR:
        r = requests.post(
            f"{environment.host}{API}/auth/login",
            json={"e_posta": e_posta, "sifre": SIFRE or sifre},
            timeout=10,
        )
        r.raise_for_status()
        _tokenler.append(r.json()["access_token"])


class Ogrenci(HttpUser):
    wait_time = between(1, 3)

    def on_start(self) -> None:
        sira = id(self) % len(_tokenler)
        self.client.headers["Authorization"] = f"Bearer {_tokenler[sira]}"
        # İlk yükleme: arayüz panel sayfasını açarken bu üçünü birlikte ister
        self.client.get(f"{API}/auth/me", name="ilk: /auth/me")
        self.client.get(f"{API}/panel", name="ilk: /panel")
        self.client.get(f"{API}/senkron/ozet", name="ilk: /senkron/ozet")

    @task(4)
    def panel(self) -> None:
        self.client.get(f"{API}/panel")

    @task(2)
    def dersler(self) -> None:
        self.client.get(f"{API}/dersler")

    @task(2)
    def etkinlikler(self) -> None:
        simdi = datetime.now(UTC)
        self.client.get(
            f"{API}/etkinlikler",
            params={
                "baslangic": (simdi - timedelta(days=7)).isoformat(),
                "bitis": (simdi + timedelta(days=30)).isoformat(),
            },
            name=f"{API}/etkinlikler",
        )

    @task(1)
    def duyurular(self) -> None:
        self.client.get(f"{API}/duyurular")

    @task(1)
    def notlar(self) -> None:
        self.client.get(f"{API}/notlar")
