import os
from collections.abc import AsyncIterator

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_engine

entegrasyon = pytest.mark.skipif(
    not os.getenv("ENTEGRASYON"), reason="ENTEGRASYON=1 ve çalışan Postgres/Redis gerekir"
)


@pytest.fixture
async def oturum() -> AsyncIterator[AsyncSession]:
    """Test sonunda geri alınan bir işlem içinde DB oturumu.

    Kod içindeki commit() yalnızca bir kayıt noktasını (savepoint) kapatır; veritabanı
    test öncesindeki hâline döner.
    """
    async with get_engine().connect() as conn:
        dis = await conn.begin()
        session = AsyncSession(bind=conn, join_transaction_mode="create_savepoint")
        try:
            yield session
        finally:
            await session.close()
            await dis.rollback()
