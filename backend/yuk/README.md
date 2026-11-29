# Yük testi (FOG-01)

Hedef: 100 eşzamanlı kullanıcıda panel ilk yükleme p95 ≤ 2 sn. Sonuçlar: `docs/yuk-testi.md`.

## Kurulum

Locust ağır bağımlılıklar getirir (gevent); backend ortamına değil ayrı bir sanal ortama kurun:

```bash
python3 -m venv .venv-yuk && .venv-yuk/bin/pip install "locust>=2.32"
```

## Çalıştırma

Sistem ayaktayken (`docker compose up -d`; arayüz 8080, API 8000):

```bash
.venv-yuk/bin/locust -f yuk/locustfile.py --headless -u 100 -r 10 -t 2m \
  --host http://localhost:8080 --csv yuk/sonuc
```

- `-u 100 -r 10`: 100 kullanıcı, saniyede 10 yeni kullanıcı; `-t 2m`: 2 dakika.
- Tarayıcıdan izlemek için `--headless` olmadan çalıştırıp http://localhost:8089 açın.
- Önbelleksiz ölçüm: backend'i `PANEL_ONBELLEK_SN=0` ile başlatın.
- Başka hesapla: `KORTEKS_E_POSTA=... KORTEKS_SIFRE=...`.

## Senaryo

Her sanal kullanıcı önce arayüzün panel sayfasını açarken yaptığı üç isteği atar
(`ilk: /auth/me`, `ilk: /panel`, `ilk: /senkron/ozet`), sonra 1–3 sn arayla gezinir
(panel 4, dersler 2, etkinlikler 2, duyurular 1, notlar 1 ağırlığıyla).

Token test başında demo hesaplarıyla bir kez alınır. 100 kullanıcının aynı anda giriş yapması
panel süresini değil giriş hızı sınırını ve bcrypt maliyetini ölçerdi.

`yuk/sonuc*` dosyaları git'e girmez; rapora yalnızca özet tablo yazılır.
