import os
import tempfile

# Uygulama içe aktarılmadan önce: testlerde bcrypt hızlı olsun, belgeler geçici dizine yazılsın
os.environ.setdefault("BCRYPT_TURU", "4")
os.environ.setdefault("BELGE_DIZINI", tempfile.mkdtemp(prefix="korteks-belge-"))
os.environ["ASISTAN"] = ""
os.environ["GOMUCU"] = ""
from collections.abc import AsyncIterator

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import get_redis
from app.db import get_engine
from app.main import app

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
        session = AsyncSession(
            bind=conn, join_transaction_mode="create_savepoint", expire_on_commit=False
        )
        try:
            yield session
        finally:
            await session.close()
            await dis.rollback()


@pytest.fixture
async def istemci(oturum: AsyncSession) -> AsyncIterator[AsyncClient]:
    """Uygulamaya, geri alınan test oturumunu kullanan HTTP istemcisi."""
    from app.db import get_session

    async def _oturum() -> AsyncIterator[AsyncSession]:
        yield oturum

    app.dependency_overrides[get_session] = _oturum
    # Önceki testlerden kalan giriş denemesi sayaçları
    r = get_redis()
    for kalip in ("korteks:giris-deneme:*", "korteks:panel:*"):
        async for anahtar in r.scan_iter(kalip):
            await r.delete(anahtar)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            yield c
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
async def demo(oturum: AsyncSession) -> None:
    """Demo verisini geri alınan işlem içinde yükler."""
    from app import seed

    await seed.sifirla(oturum)
    await seed.yukle(oturum, soru_gecmisi=False)


async def giris_yap(istemci: AsyncClient, hesap: str = "ogrenci") -> dict[str, str]:
    from app import seed

    e_posta, sifre = seed.DEMO_HESAPLARI[hesap]
    r = await istemci.post("/api/v1/auth/login", json={"e_posta": e_posta, "sifre": sifre})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
