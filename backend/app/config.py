from functools import lru_cache
from typing import Annotated, Literal, Self

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

# Yalnızca geliştirme içindir; ORTAM=uretim iken kabul edilmez
GELISTIRME_ANAHTARI = "gelistirme-icin-degistir-bu-anahtar-gizli-degil"


class Settings(BaseSettings):
    """Ortam değişkenlerinden okunan ayarlar (bkz. .env.example)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # uretim: güvensiz varsayılanlarla açılmayı reddeder
    ortam: Literal["gelistirme", "uretim"] = "gelistirme"
    database_url: str = "postgresql+psycopg://korteks:korteks@localhost:5432/korteks"
    redis_url: str = "redis://localhost:6379/0"
    jwt_secret: str = GELISTIRME_ANAHTARI
    jwt_expires_minutes: int = 480
    # bcrypt maliyeti; testlerde hız için düşürülür, üretimde en az 12
    bcrypt_turu: int = Field(default=12, ge=4, le=16)
    # Kabul edilen KVKK aydınlatma metni sürümleri; ilki günceldir
    # (istemci: frontend/src/features/legal/kvkkMetni.ts → KVKK_SURUM)
    kvkk_surumleri: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["taslak-2026-11"]
    )
    # Üniversitenin saat dilimi: "bugünkü dersler", dönem haftası
    saat_dilimi: str = "Europe/Istanbul"
    # GNO ağırlığı: akts (YÖK'te yaygın) veya kredi
    gno_agirligi: Literal["akts", "kredi"] = "akts"
    # Panel önbelleği süresi (sn, FOG-01); 0 = kapalı. Senkron sonrası kendiliğinden geçersizleşir.
    panel_onbellek_sn: int = Field(default=60, ge=0, le=3600)
    # "Ne olur?" aracında dönem sonu puanından tahmini harf (mutlak değerlendirme, alt sınırlar).
    # Ortamdan JSON: HARF_ESIKLERI='{"AA": 90, "BA": 85, ...}'. Bağıl değerlendirme yapılmaz.
    harf_esikleri: dict[str, float] = Field(
        default_factory=lambda: {
            "AA": 90.0,
            "BA": 85.0,
            "BB": 80.0,
            "CB": 75.0,
            "CC": 70.0,
            "DC": 65.0,
            "DD": 60.0,
            "FD": 50.0,
            "FF": 0.0,
        }  # fmt: skip
    )
    # Senkronizasyon (İP-3)
    baglayici_turu: Literal["sentetik"] = "sentetik"  # gerçek erişim gelince: "gercek"
    senkron_araligi_dk: int = Field(default=30, ge=5, le=1440)
    senkron_zaman_asimi_sn: float = Field(default=30, gt=0)
    # kuyruk: arq işçisi çalıştırır (üretim) · aninda: istek içinde çalışır (geliştirme/test)
    senkron_kipi: Literal["kuyruk", "aninda"] = "kuyruk"
    # Sentetik bağlayıcıda kesinti benzetimi (FOG-09 demosu): 0–1 arası hata olasılığı
    sentetik_hata_orani: float = Field(default=0.0, ge=0, le=1)
    # Belgeler (FG-06)
    # Göreli yol çalışma dizinine göredir (Docker'da /app → /app/veri/belgeler, volume)
    belge_dizini: str = "veri/belgeler"
    belge_azami_mb: int = Field(default=20, ge=1, le=100)
    # Embedding modülü (YZ ekibi): "paket.modul:Sinif"; boşsa embedding'siz indeksleme
    gomucu: str | None = None
    # Asistan (FG-07..09): YZ modülü "paket.modul:Sinif"; boşsa kural tabanlı yer tutucu
    asistan: str | None = None
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    asistan_zaman_asimi_sn: float = Field(default=25, gt=0)
    # Yer tutucu belge aramasında "bulunamadı" eşiği (sorudaki köklerin parçada geçen oranı)
    benzerlik_esigi: float = Field(default=0.4, ge=0, le=1)
    # Maliyet sınırı (rapor Tablo 1, ekonomik): öğrenci başına dakikada soru
    asistan_dakika_siniri: int = Field(default=20, ge=1)
    # Kaba kuvvet koruması: pencere içinde e-posta+IP başına başarısız giriş sınırı
    giris_deneme_siniri: int = 5
    giris_deneme_penceresi_sn: int = 900
    # Virgülle ayrılmış liste: "http://localhost:5173,http://127.0.0.1:5173"
    cors_origins: Annotated[list[str], NoDecode] = Field(default_factory=list)

    @field_validator("cors_origins", "kvkk_surumleri", mode="before")
    @classmethod
    def _virgulle_ayir(cls, value: object) -> object:
        if isinstance(value, str):
            return [o.strip() for o in value.split(",") if o.strip()]
        return value

    @field_validator("harf_esikleri")
    @classmethod
    def _harf_esikleri(cls, value: dict[str, float]) -> dict[str, float]:
        sira = ["AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF"]
        if sorted(value) != sorted(sira):
            raise ValueError(f"HARF_ESIKLERI tam olarak şu harfleri içermeli: {', '.join(sira)}.")
        esikler = [value[h] for h in sira]
        if esikler != sorted(esikler, reverse=True) or len(set(esikler)) != len(esikler):
            raise ValueError("HARF_ESIKLERI AA'dan FF'ye kesin azalan olmalı.")
        if esikler[-1] != 0 or esikler[0] > 100:
            raise ValueError("HARF_ESIKLERI'nde FF 0 olmalı, AA 100'ü geçmemeli.")
        return value

    @model_validator(mode="after")
    def _uretim_denetimi(self) -> Self:
        # HS256 için en az 32 bayt (RFC 7518 §3.2)
        if len(self.jwt_secret.encode()) < 32:
            raise ValueError("JWT_SECRET en az 32 bayt olmalı.")
        if self.ortam == "uretim" and self.jwt_secret == GELISTIRME_ANAHTARI:
            raise ValueError("Üretimde JWT_SECRET ayarlanmalı (varsayılan anahtar kullanılamaz).")
        if self.ortam == "uretim" and self.bcrypt_turu < 12:
            raise ValueError("Üretimde BCRYPT_TURU en az 12 olmalı.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
