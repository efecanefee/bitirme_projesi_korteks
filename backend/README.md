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

## Komutlar

| Komut | Ne yapar |
|---|---|
| `pytest -q` | Testler (`ENTEGRASYON=1` ile gerçek DB/Redis testleri de çalışır) |
| `ruff check . && ruff format --check .` | Lint ve biçim |
| `mypy app` | Tip kontrolü (strict) |
| `alembic upgrade head` | Şemayı güncelle |
| `alembic revision --autogenerate -m "aciklama"` | Modellerden yeni göç üret |

## Sağlık uç noktaları

| Yol | Anlamı |
|---|---|
| `GET /api/v1/saglik` | Canlılık: süreç ayakta (Docker HEALTHCHECK bunu kullanır) |
| `GET /api/v1/saglik/hazir` | Hazırlık: veritabanı ve Redis erişilebilir mi; değilse 503 |

## Klasör yapısı

```
app/
  main.py         Uygulama, Türkçe hata gövdesi {"detail": ...}
  config.py       Ortam değişkenleri (bkz. .env.example)
  db.py           Asenkron SQLAlchemy motoru ve oturum bağımlılığı
  models/         ER diyagramı tabloları
  api/v1/         Uç noktalar
alembic/          Şema göçleri
tests/            pytest
```

## Yol haritası

1. İskelet, sağlık uç noktası, compose, CI ← **bu adım**
2. Veri modeli, göçler ve demo verisi (seed)
3. Kimlik doğrulama (JWT, rol, KVKK rızası)
4. Öğrenci uç noktaları (panel, dersler, notlar, devam, etkinlikler, duyurular)
5. `final_gerekli_puan` deterministik aracı
6. OBS / Pusula / PSG sentetik bağlayıcıları ve senkronizasyon
7. Belge yükleme, sürümleme ve indeksleme altyapısı
8. Asistan altyapısı (RAG modülü YZ ekibinden takılır)
9. Yönetici istatistikleri
10. Sözleşme genişletme (transkript, müfredat, sınav takvimi …)
11. Güvenlik ve performans sertleştirme
