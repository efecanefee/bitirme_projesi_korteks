<div align="center">

<img src="frontend/public/favicon.svg" alt="Korteks logosu" width="96" height="96">

# Korteks

**PSG, Pusula ve OBS'yi tek panelde birleştiren öğrenci platformu ve yapay zekâ asistanı**

[![backend](https://github.com/efecanefee/bitirme_projesi_korteks/actions/workflows/backend.yml/badge.svg)](https://github.com/efecanefee/bitirme_projesi_korteks/actions/workflows/backend.yml)
[![frontend](https://github.com/efecanefee/bitirme_projesi_korteks/actions/workflows/frontend.yml/badge.svg)](https://github.com/efecanefee/bitirme_projesi_korteks/actions/workflows/frontend.yml)
[![OWASP ZAP](https://github.com/efecanefee/bitirme_projesi_korteks/actions/workflows/zap.yml/badge.svg)](https://github.com/efecanefee/bitirme_projesi_korteks/actions/workflows/zap.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20%2B%20pgvector-4169E1?logo=postgresql&logoColor=white)

İstanbul Beykent Üniversitesi · Bilgisayar Mühendisliği · Tasarım Projesi 2026–2027

</div>

<p align="center">
  <img src="docs/gorseller/panel.png" alt="Korteks birleşik öğrenci paneli" width="49%">
  <img src="docs/gorseller/asistan.png" alt="Korti asistanı, kaynak gösteren yanıtlar" width="49%">
</p>
<p align="center"><sub>Birleşik panel ve asistan (demo verisiyle)</sub></p>

## Neden Korteks?

Öğrenciler ders, not, devamsızlık, duyuru ve sınav bilgilerine üç ayrı sistemden (OBS, Pusula, PSG)
ulaşıyor; aynı soruyu cevaplamak için çoğu zaman üçüne de girmek gerekiyor. Korteks:

- üç sistemin verisini **tek panelde** toplar ve her bilginin hangi sistemden, ne zaman geldiğini gösterir,
- öğrencinin sorularını doğal dille yanıtlayan **Korti** asistanını sunar,
- kaynak sistemlerden biri erişilemezse **son senkronize veriyi tarihiyle** göstermeye devam eder.

## Özellikler

**Öğrenci**
- Birleşik panel: bugünkü dersler, yaklaşan sınav/ödevler, devam durumu, son notlar, duyurular, dikkat kartı
- Dersler, haftalık program, notlar, devamsızlık, Pusula içerikleri ve ödevler
- Akademik takvim, PSG sınav takvimi (vize, final, bütünleme, mazeret, kısa sınav)
- Transkript (YANO/AGNO) ve müfredat / AKTS bilgi paketi
- "Ne olur?" simülatörü: varsayımsal puanlarla dönem sonu notu, tahmini harf ve GNO
- Bildirim merkezi, birleşik arama (Ctrl+K), açık/koyu tema, çevrimdışı kullanım (PWA), sayfa turları

**Asistan (Korti)**
- Belgeye dayalı sorular: yönetmelik, takvim ve duyurulardan **hibrit arama** (vektör + Türkçe tam metin)
  ile, madde ve sayfa göstererek yanıt
- Kişisel sorular: final için gereken puan, kalan devamsızlık hakkı, yaklaşan sınavlar gibi hesaplar
  **deterministik araçlarla** sunucuda yapılır; LLM aritmetik yapmaz
- Kaynakta yanıt yoksa tahmin yürütmez, ilgili birimi önerir
- Gemini ile çalışır; sohbet WebSocket üzerinden ("yazıyor" göstergesiyle) yürür. LLM'e giden her
  istemden ad, öğrenci numarası ve e-posta maskelenir ve istem kaydedilir (KVKK)

**Yönetici**
- Belge yükleme, sürümleme ve yeniden indeksleme
- Son 14 günün asistan istatistikleri ve cevaplanamayan sorular
- OBS / Pusula / PSG senkronizasyon geçmişi ve elle senkron başlatma

## Mimari

```mermaid
flowchart LR
  T[Tarayıcı / PWA] -->|HTTPS| C[Caddy]
  C --> N[nginx<br/>arayüz]
  N -->|/api| A[FastAPI]
  A --> P[(PostgreSQL<br/>+ pgvector)]
  A --> R[(Redis)]
  A --> G[Gemini]
  W[arq işçisi<br/>senkron, indeksleme] --> P
  W --> S[OBS · Pusula · PSG]
```

| Katman | Teknoloji |
|---|---|
| İstemci | React 19, TypeScript, Vite, MUI, TanStack Query, PWA |
| Sunucu | Python 3.12, FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic v2 |
| Veri | PostgreSQL 16 + pgvector, Türkçe `tsvector`, Redis |
| Yapay zekâ | RAG (BAAI/bge-m3 gömücü, hibrit arama), Gemini API |
| Arka plan | arq (30 dakikada bir senkron, belge indeksleme) |
| Dağıtım | Docker Compose, Caddy (HTTPS), nginx |

Kaynak sistemlere gerçek erişim olmadığı için OBS, Pusula ve PSG şimdilik **sentetik bağlayıcılarla**
çalışır; gerçek bağlayıcı aynı arayüzü uygular.

## Hızlı başlangıç

Gereksinim: Docker ve Docker Compose.

```bash
docker compose up --build
```

| Adres | Ne |
|---|---|
| http://localhost:8080 | Arayüz |
| http://localhost:8000/api/v1/docs | API belgesi (Swagger) |

Demo verisi otomatik yüklenir:

| Rol | E-posta | Şifre |
|---|---|---|
| Öğrenci | `deniz.yilmaz@ogr.beykent.edu.tr` | `korteks123` |
| Yönetici | `yonetici@beykent.edu.tr` | `yonetici123` |

**Asistanı Gemini ile çalıştırmak için** kök dizinde bir `.env` dosyası oluşturun:

```bash
ASISTAN=app.asistan.gemini:GeminiAsistan
GEMINI_API_KEY=...
```

Anahtar verilmezse asistan kural tabanlı yanıtlara geri düşer.

**HTTPS ile:**

```bash
docker compose --profile https up -d
```

Arayüz https://localhost adresinde açılır. Gerçek sunucuda `DOMAIN=<alan adı>` ve `TLS=<e-posta>`
verildiğinde sertifika Let's Encrypt'ten otomatik alınır.

**Yalnızca arayüz** (sunucusuz, sahte veriyle): `cd frontend && npm install && npm run dev` →
http://localhost:5173

## Ölçülebilir hedefler

| Hedef | Ölçüt | Durum |
|---|---|---|
| FOG-01 Performans | 100 eşzamanlı kullanıcıda panel ilk yükleme p95 ≤ 2 sn | ✅ p95 200 ms — [yük testi](docs/yuk-testi.md) |
| FOG-06 Güvenlik | HTTPS; OWASP ZAP'ta yüksek riskli bulgu = 0 | ✅ 0 — [tarama raporu](docs/guvenlik-taramasi.md) |
| FOG-02…05 Asistan | Yanıt süresi, doğruluk, kaynak bulma, "bulunamadı" davranışı | Ölçüm aracı hazır: `python -m app.degerlendirme` |
| FOG-07 Gizlilik | LLM istemlerinde ad ve öğrenci numarası bulunmaması | Denetim aracı hazır: `python -m app.denetim` |

## Kalite

Her PR'da GitHub Actions şunları çalıştırır:

- **Sunucu:** ruff, mypy (strict), `alembic check`, göç ileri/geri ve gerçek PostgreSQL ile Redis
  üzerinde **249 test**; uç nokta yanıtları API sözleşmesine (`docs/openapi.yaml`) karşı doğrulanır.
- **İstemci:** ESLint, TypeScript, **122 Vitest testi**, Playwright uçtan uca testleri ve axe ile
  WCAG 2.1 AA erişilebilirlik taraması.
- **Güvenlik:** OWASP ZAP taraması her hafta ve elle çalıştırılabilir.

## Depo yapısı

| Klasör | İçerik |
|---|---|
| [`backend/`](backend/README.md) | FastAPI sunucu, veri modeli, senkronizasyon, RAG ve asistan |
| [`frontend/`](frontend/README.md) | React + TypeScript istemci |
| [`docs/`](docs/) | API sözleşmesi ve raporlar |
| [`deploy/`](deploy/) | Caddy (HTTPS) ve OWASP ZAP yardımcıları |
| [`.github/workflows/`](.github/workflows/) | CI ve güvenlik taraması |

## Belgeler

- [Sunucu README'si](backend/README.md): kurulum, uç noktalar, senkronizasyon, asistan, yol haritası
- [İstemci README'si](frontend/README.md): komutlar, tema, Korti, gereksinim karşılıkları
- [API sözleşmesi](docs/openapi.yaml) (OpenAPI 3)
- [Yük testi sonuçları (FOG-01)](docs/yuk-testi.md)
- [Güvenlik taraması sonuçları (FOG-06)](docs/guvenlik-taramasi.md)
- [Final rapor: sunucu bölümü](docs/final-rapor-sunucu.md): ER diyagramı, gereksinim–test eşlemesi

## Ekip

| Üye | Rol |
|---|---|
| Yağız Türkmen | Arayüz (Frontend) Geliştirici |
| Efecan Efe | Sunucu, Entegrasyon ve Veri Geliştirici |
| Ahmet Kahraman | Yapay Zekâ Geliştirici |

**Danışman:** Dr. Öğr. Üyesi Ayşe Kale
