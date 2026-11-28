#!/bin/sh
set -e

# Şema her açılışta güncellenir (idempotent)
alembic upgrade head

# Demo verisi: yalnızca DEMO_VERISI=1 ise ve veritabanı boşsa yüklenir
if [ "${DEMO_VERISI:-0}" = "1" ]; then
  python -m app.seed
fi

exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips='*'
