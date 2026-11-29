# Güvenlik taraması sonuçları (FOG-06)

**Gereksinim:** HTTPS üzerinden çalışma; OWASP ZAP taramasında yüksek riskli bulgu = 0.
**Sonuç:** sağlandı. Yüksek riskli bulgu **0**, orta riskli **1** (gerekçesiyle kabul edildi).

## Ölçüm

| | |
|---|---|
| Tarih | 29.11.2026 |
| Araç | OWASP ZAP 2.17.0 (`zaproxy/zap-stable`) |
| Hedef | `docker compose --profile https up` → https://localhost (Caddy → nginx → FastAPI) |
| Arayüz taraması | `zap-baseline.py` (örümcek + pasif kurallar), 23 adres |
| API taraması | `zap-api-scan.py`, `docs/openapi.yaml` sözleşmesinden 42 adres, demo öğrenci token'ıyla, aktif saldırı kuralları dahil |
| Yeniden üretmek | GitHub → Actions → **zap** → Run workflow (`.github/workflows/zap.yml`); raporlar iş çıktısında. 29.11.2026'da GitHub'da da çalıştırıldı: yüksek risk 0, orta 1 (yereldeki ile aynı) |

API taramasında `/auth/login` ve `/auth/logout` hariç tutuldu: biri taramanın token'ını iptal
eder, diğeri giriş hız sınırını doldurup demo hesabı 15 dk kilitler. İkisi de testlerle
sınanıyor (`backend/tests/test_kimlik.py`).

## Bulgular

| Risk | Bulgu | Yer | Karar |
|---|---|---|---|
| Yüksek | — | — | Yok |
| Orta | CSP: `style-src 'unsafe-inline'` [10055] | Arayüz | **Kabul.** MUI (emotion) stilleri çalışma anında `<style>` olarak ekler. Betikler için CSP katı (`script-src 'self'`, satır içi betik ve eval yok), bu yüzden XSS ile betik çalıştırma engelli. Kalıcı çözüm: emotion'a nonce verip Caddy'de istek başına nonce üretmek (ileri iş). |
| Düşük | Cross-Origin-Embedder-Policy eksik [90004] | Arayüz | **Kabul.** COEP yalnızca `SharedArrayBuffer` gibi izole bağlam gerektiren özellikler için gerekli; uygulama bunları kullanmıyor. COOP ve CORP zaten `same-origin`. (Yalnızca GitHub Actions'taki taramada raporlandı.) |
| Düşük | Timestamp Disclosure - Unix [10096] | `assets/mui-*.js` | **Yanlış alarm.** Kütüphane kodundaki bir sayı sabiti; zaman bilgisi sızmıyor. |
| Düşük | Unexpected Content-Type [100001] | Var olmayan adresler | **Beklenen.** Tek sayfa uygulama, bilinmeyen adreslere `index.html` döner (istemci tarafı yönlendirme). |
| Bilgi | Re-examine Cache-control [10015] | `index.html` | `index.html` bilerek `no-cache`: yeni sürüm yayınlanınca eski dosyaya bağlı kalınmaz. Hash'li dosyalar bir yıl önbelleklenir. |
| Bilgi | Suspicious Comments [10027], Modern Web App [10109] | Arayüz | Kütüphane yorumları; bilgi amaçlı. |
| Bilgi | Client Error response [100000] | API | Saldırı girdilerine 4xx dönülmesi (doğrulama 422, yetki 403, olmayan kayıt 404). Beklenen davranış. |

### Taramada bulunup düzeltilen

- **NUL karakteri 500 döndürüyordu** (ilk tarama: `GET /akademik-takvim?donem=%00` → 500).
  PostgreSQL metinlerde NUL kabul etmiyor. Yol ve sorgudaki NUL artık veritabanına ulaşmadan,
  gövdeden gelen ise veritabanı hatası yakalanarak **422** ile reddediliyor
  (`backend/app/main.py`, test: `backend/tests/test_girdi.py`). İkinci taramada 500 yok.

## Uygulanan önlemler

- **HTTPS:** Caddy (`deploy/Caddyfile`); HTTP → HTTPS 308, HSTS `max-age=31536000; includeSubDomains`.
  Yerelde Caddy'nin kendi sertifika otoritesi, gerçek sunucuda Let's Encrypt (`DOMAIN`, `TLS`).
- **Başlıklar** (`frontend/guvenlik-basliklari.conf`, her nginx bloğunda): Content-Security-Policy,
  `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`;
  `server_tokens off`. Tarayıcıyla 8 sayfa gezilerek CSP ihlali olmadığı doğrulandı.
- **Kimlik:** JWT, bcrypt, giriş hız sınırı (15 dk'da 5 hata), çıkışta token iptali; öğrenci
  yalnızca kendi verisini görür (FG-10), yönetici uçları rol denetimli (taramada 403'ler).
- **Loglar (KVKK):** erişim loglarında IP'nin son kısmı maskelenir (uvicorn ve Caddy, hata
  logları dahil); Authorization başlığı ve istek gövdesi loglanmaz.
