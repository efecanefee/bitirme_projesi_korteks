# Korteks – Sunucu (Backend)

FastAPI + PostgreSQL (pgvector) + Redis. İstemciyle sözleşme: [`../docs/openapi.yaml`](../docs/openapi.yaml).
Tüm uç noktalar `/api/v1` altındadır; canlı belge: `http://localhost:8000/api/v1/docs`.

## Hızlı başlangıç

Tüm yığın (önerilen):

```bash
docker compose up --build        # depo kökünde
```

Yalnızca sunucuyu yerelde geliştirmek için (DB ve Redis compose'dan):

```bash
docker compose up -d db redis
cd backend
python3.12 -m venv .venv && . .venv/bin/activate
pip install -e '.[dev]'
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload    # http://localhost:8000
```

İstemciyi bu sunucuya bağlamak için `frontend/.env.development` içinde `VITE_USE_MOCKS=false`.

## Demo verisi

`python -m app.seed` boş veritabanına istemcideki sahte veri servisiyle (`frontend/src/mocks/data.ts`)
aynı içeriği yükler; tarihler bugüne göre göreli üretilir. Doluysa dokunmaz; `--sifirla` tüm
tabloları boşaltıp yeniden yükler. Compose'da `DEMO_VERISI=1` (varsayılan) ile açılışta kendiliğinden
çalışır.

| Hesap | E-posta | Şifre |
|---|---|---|
| Öğrenci | deniz.yilmaz@ogr.beykent.edu.tr | korteks123 |
| Öğrenci (veri yalıtımı testi) | ece.kaya@ogr.beykent.edu.tr | korteks123 |
| Yönetici | yonetici@beykent.edu.tr | yonetici123 |

## Komutlar

| Komut | Ne yapar |
|---|---|
| `pytest -q` | Testler (`ENTEGRASYON=1` ile gerçek DB/Redis testleri de çalışır) |
| `ruff check . && ruff format --check .` | Lint ve biçim |
| `mypy app` | Tip kontrolü (strict) |
| `alembic upgrade head` | Şemayı güncelle |
| `alembic revision --autogenerate -m "aciklama"` | Modellerden yeni göç üret |
| `alembic check` | Modeller ile göçler arasında fark var mı (CI'da da çalışır) |
| `python -m app.seed [--sifirla]` | Demo verisini yükle |

## Sağlık uç noktaları

| Yol | Anlamı |
|---|---|
| `GET /api/v1/saglik` | Canlılık: süreç ayakta (Docker HEALTHCHECK bunu kullanır) |
| `GET /api/v1/saglik/hazir` | Hazırlık: veritabanı ve Redis erişilebilir mi; değilse 503 |

## Veri modeli

| Tablo | Not |
|---|---|
| `kullanici`, `riza` | Rol (`ogrenci`/`yonetici`), bcrypt şifre özeti. KVKK onayları geçmişiyle tutulur; güncel olan en sonuncusudur |
| `ders`, `ders_oturumu` | Ders ortaktır; haftalık program derse bağlıdır |
| `ders_kaydi` | Öğrenci ↔ ders. Öğrenci verisi her zaman bunun üzerinden süzülür (FG-10) |
| `degerlendirme`, `devamsizlik` | Ders kaydına bağlı (OBS) |
| `etkinlik`, `duyuru`, `duyuru_okundu` | Sınav/ödev/materyal/sanal sınıf ve duyurular; `ders_id` boşsa herkese açık. Okundu bilgisi öğrenci başına |
| `senkron_log` | Her senkronizasyon çalışması (FOG-09) |
| `belge`, `belge_parcasi` | Sürümlü RAG belgeleri; aynı başlığın tek aktif sürümü olur. Parçada `embedding vector(1024)` (HNSW, kosinüs) ve Türkçe tam metin `arama tsvector` (GIN) |
| `sohbet`, `sohbet_mesaji` | Asistan geçmişi; `kaynaklar` JSONB (sözleşmedeki `YanitKaynagi[]`) |
| `cevaplanamayan_soru` | FG-12; aynı soru (normalize edilmiş) tekrar gelirse `tekrar` artar |

- Senkronlanan her tabloda `kaynak_sistem`, `dis_kimlik`, `son_senkron` vardır; `(kaynak_sistem, dis_kimlik)`
  benzersizdir ve senkronizasyon bu çift üzerinden idempotent upsert yapar.
- Enum'lar yerel PG enum değil `VARCHAR + CHECK`'tir; yeni değer eklemek tek satırlık göçtür.
- **YZ ekibi için:** embedding boyutu `app/models/belge.py` içindeki `EMBEDDING_BOYUTU` (1024). Farklı
  boyutlu bir model seçilirse yeni göç gerekir; demo parçalarının `embedding` alanı boştur.

## Klasör yapısı

```
app/
  main.py         Uygulama, Türkçe hata gövdesi {"detail": ...}
  config.py       Ortam değişkenleri (bkz. .env.example)
  db.py           Asenkron SQLAlchemy motoru ve oturum bağımlılığı
  models/         ER diyagramı tabloları (enums.py: sözleşmedeki enum değerleri)
  core/           Güvenlik (şifre özeti; JWT kimlik adımında)
  seed.py         Demo verisi
  api/v1/         Uç noktalar
alembic/          Şema göçleri
tests/            pytest
```

## Yol haritası

1. İskelet, sağlık uç noktası, compose, CI ✓
2. Veri modeli, göçler ve demo verisi (seed) ✓
3. Kimlik doğrulama (JWT, rol, KVKK rızası)
4. Öğrenci uç noktaları (panel, dersler, notlar, devam, etkinlikler, duyurular)
5. `final_gerekli_puan` deterministik aracı
6. OBS / Pusula / PSG sentetik bağlayıcıları ve senkronizasyon
7. Belge yükleme, sürümleme ve indeksleme altyapısı
8. Asistan altyapısı (RAG modülü YZ ekibinden takılır)
9. Yönetici istatistikleri
10. Sözleşme genişletme (transkript, müfredat, sınav takvimi …)
11. Güvenlik ve performans sertleştirme
