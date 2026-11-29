FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app

# Önce bağımlılıklar (katman önbelleği için; CPU-only torch ile imaj boyutu küçük tutulur)
COPY pyproject.toml ./
RUN mkdir app && touch app/__init__.py \
    && pip install --extra-index-url https://download.pytorch.org/whl/cpu . \
    && rm -rf app

COPY . .
RUN pip install --no-deps . && useradd --system --uid 1000 korteks \
    && mkdir -p /app/veri/belgeler /app/veri/hf && chown -R korteks /app/veri
ENV HF_HOME=/app/veri/hf
USER korteks

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/v1/saglik')" || exit 1

# Açılışta şema güncellenir, istenirse demo verisi yüklenir, ardından sunucu başlar
CMD ["./docker-entrypoint.sh"]
