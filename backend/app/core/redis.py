from functools import lru_cache
from typing import cast

import redis.asyncio as aioredis

from app.config import get_settings


def redis_baglan(url: str, **secenekler: object) -> "aioredis.Redis":
    # redis 5.x (arq bağımlılığı) from_url için tip bilgisi taşımaz
    return cast("aioredis.Redis", aioredis.from_url(url, **secenekler))  # type: ignore[no-untyped-call]


@lru_cache
def get_redis() -> "aioredis.Redis":
    return redis_baglan(get_settings().redis_url, decode_responses=True)
