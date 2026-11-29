# Yük testi sonuçları (FOG-01)

**Gereksinim:** 100 eşzamanlı kullanıcıda panel ilk yükleme p95 ≤ 2 sn.
**Sonuç:** sağlandı. Önbellek açıkken ilk yükleme p95 **200 ms**, kapalıyken **260 ms**; hata oranı %0.

## Ölçüm

| | |
|---|---|
| Tarih | 29.11.2026 |
| Araç | Locust 2.47, `backend/yuk/locustfile.py` (senaryo: `backend/yuk/README.md`) |
| Yük | 100 kullanıcı, saniyede 10 yeni kullanıcı, 2 dk; istek arası 1–3 sn bekleme |
| Sunucu | Tek uvicorn işçisi (Dockerfile'daki gibi), PostgreSQL 16 + pgvector ve Redis 7 Docker'da |
| Makine | 4 vCPU, 15 GB RAM; Locust aynı makinede çalıştı |
| Veri | Demo verisi (`python -m app.seed --sifirla`) |

Koşular: önbellek açık (`PANEL_ONBELLEK_SN=60`) ve kapalı (`PANEL_ONBELLEK_SN=0`). Değerler ms.

### Panel ilk yükleme (gereksinimin ölçtüğü)

| İstek | Önbellek | n | p50 | p95 | p99 | En uzun |
|---|---|---:|---:|---:|---:|---:|
| `ilk: /panel` | açık | 100 | 93 | **200** | 210 | 213 |
| `ilk: /panel` | kapalı | 100 | 180 | **260** | 280 | 276 |
| `ilk: /auth/me` | açık | 100 | 36 | 85 | 91 | 91 |
| `ilk: /senkron/ozet` | açık | 100 | 51 | 120 | 130 | 131 |

Arayüz panel sayfasında bu üç isteği birlikte atar; en yavaşı (`/panel`) sayfanın veri süresini belirler.

### Tüm istekler

| İstek | Önbellek açık: n / p95 | Önbellek kapalı: n / p95 |
|---|---:|---:|
| `/panel` (sonraki açılışlar) | 2317 / 26 | 2216 / 120 |
| `/dersler` | 1160 / 39 | 1085 / 91 |
| `/etkinlikler` | 1099 / 24 | 1173 / 74 |
| `/notlar` | 566 / 36 | 544 / 85 |
| `/duyurular` | 549 / 29 | 596 / 73 |
| **Toplam** | 5991 / 53 (≈50 istek/sn) | 5914 / 120 (≈50 istek/sn) |

Her iki koşuda başarısız istek: 0.

## Yorum ve sınırlar

- Gereksinim önbellek olmadan da sağlanıyor. Önbellek paneli p95'te 120 → 26 ms'ye indiriyor ve
  diğer uçları da rahatlatıyor, çünkü veritabanı yükü azalıyor.
- Demo verisinde iki öğrenci hesabı var; 100 sanal kullanıcı bunları paylaşıyor. Bu yüzden
  önbellek açık koşudaki isabet oranı, 100 farklı öğrencinin olduğu gerçek durumdan yüksek.
  Gerçek durumda ilk açılış her öğrenci için ıskadır (`miss`); bunun en kötü hâli
  **önbellek kapalı koşudur** (ilk yükleme p95 260 ms).
- Ölçüm nginx'siz, doğrudan uvicorn'a (8000) yapıldı. nginx'in ekleyeceği gecikme
  milisaniyeler düzeyindedir.
- Locust ve sunucu aynı 4 çekirdeği paylaştı. Ayrı makinede ölçüm daha iyi sonuç verir.
- Giriş (`/auth/login`) ölçülmedi: token test başında bir kez alınır. Giriş, bcrypt maliyeti
  ve hız sınırı yüzünden kasıtlı olarak yavaştır.

## Yeniden üretmek

```bash
cd backend
python -m app.seed --sifirla
PANEL_ONBELLEK_SN=60 uvicorn app.main:app --port 8000 &
.venv-yuk/bin/locust -f yuk/locustfile.py --headless -u 100 -r 10 -t 2m \
  --host http://127.0.0.1:8000 --csv yuk/sonuc
```
