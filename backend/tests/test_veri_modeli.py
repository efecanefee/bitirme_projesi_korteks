from datetime import UTC, datetime

import pytest
import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app import seed
from app.core.security import sifre_dogrula, sifre_ozeti
from app.models import (
    Belge,
    BelgeParcasi,
    Degerlendirme,
    Ders,
    DersKaydi,
    Devamsizlik,
    Etkinlik,
    Kullanici,
)
from app.models.belge import EMBEDDING_BOYUTU
from app.models.enums import BelgeTur, KaynakSistem, Rol
from tests.conftest import entegrasyon

pytestmark = entegrasyon

SABIT_AN = datetime(2026, 11, 25, 9, 0, tzinfo=UTC)  # Çarşamba


async def _bos_demo(oturum: AsyncSession) -> None:
    await seed.sifirla(oturum)
    await seed.yukle(oturum, simdi=SABIT_AN)


async def _say(oturum: AsyncSession, model: type) -> int:
    return int(await oturum.scalar(sa.select(sa.func.count()).select_from(model)) or 0)


async def test_demo_verisi_sahte_servisle_ayni(oturum: AsyncSession) -> None:
    await _bos_demo(oturum)
    assert await _say(oturum, Kullanici) == 3
    aktif_dersler = await oturum.scalar(
        sa.select(sa.func.count()).select_from(Ders).where(Ders.donem == seed.DONEM)
    )
    assert aktif_dersler == 5
    assert await _say(oturum, Ders) == 5 + 24  # + 4 geçmiş dönem × 6 ders
    assert await _say(oturum, Etkinlik) == 13
    # ER: KULLANICI.bolum_id, danisman_id
    deniz_k = await oturum.scalar(sa.select(Kullanici).where(Kullanici.ogrenci_no == "2303022001"))
    assert (
        deniz_k is not None
        and deniz_k.bolum is not None
        and deniz_k.bolum.ad == "Bilgisayar Mühendisliği"
    )
    assert deniz_k.danisman_id is not None
    # Deniz: 14 değerlendirme, 5 ders × 8 hafta yoklama
    deniz = await oturum.scalar(sa.select(Kullanici).where(Kullanici.ogrenci_no == "2303022001"))
    assert deniz is not None
    kayit_alt = sa.select(DersKaydi.id).where(DersKaydi.ogrenci_id == deniz.id)
    notlar = await oturum.scalar(
        sa.select(sa.func.count()).where(Degerlendirme.ders_kaydi_id.in_(kayit_alt))
    )
    assert notlar == 14
    katilmadi = await oturum.scalar(
        sa.select(sa.func.count()).where(
            Devamsizlik.ders_kaydi_id.in_(kayit_alt), Devamsizlik.durum == "katilmadi"
        )
    )
    assert katilmadi == 7  # 1 + 2 + 0 + 1 + 3


async def test_demo_sifreleri_dogrulanir(oturum: AsyncSession) -> None:
    await _bos_demo(oturum)
    for e_posta, sifre in seed.DEMO_HESAPLARI.values():
        k = await oturum.scalar(sa.select(Kullanici).where(Kullanici.e_posta == e_posta))
        assert k is not None and sifre_dogrula(sifre, k.sifre_ozeti)
        assert not sifre_dogrula("yanlis", k.sifre_ozeti)


async def test_seed_dolu_veritabanina_dokunmaz(oturum: AsyncSession) -> None:
    await _bos_demo(oturum)
    assert not await seed.bos_mu(oturum)


async def test_ayni_kaynak_kaydi_iki_kez_eklenemez(oturum: AsyncSession) -> None:
    await _bos_demo(oturum)
    oturum.add(
        Ders(
            kod="BİL999",
            ad="Kopya",
            kredi=3,
            donem=seed.DONEM,
            ogretim_elemani="X",
            devam_siniri=4,
            gecme_notu=60,
            kaynak_sistem=KaynakSistem.OBS,
            dis_kimlik=f"ders:BİL301:{seed.DONEM}",
        )  # fmt: skip
    )
    with pytest.raises(IntegrityError, match="uq_ders_kaynak"):
        await oturum.flush()


async def test_ayni_baslikta_iki_aktif_belge_olamaz(oturum: AsyncSession) -> None:
    await _bos_demo(oturum)
    oturum.add(
        Belge(
            baslik="Sınav Uygulama Yönergesi",
            tur=BelgeTur.sinav_yonergesi,
            surum=3,
            aktif_mi=True,
            dosya_adi="a.pdf",
            mime_turu="application/pdf",
            boyut_bayt=1,
            sha256="0" * 64,
            depolama_yolu="x",
        )  # fmt: skip
    )
    with pytest.raises(IntegrityError, match="uq_belge_aktif_baslik"):
        await oturum.flush()


@pytest.mark.parametrize(
    ("alanlar", "kisit"),
    [
        ({"rol": Rol.ogrenci, "ogrenci_no": None}, "ck_kullanici_ogrenci_no_rol"),
        ({"rol": Rol.yonetici, "ogrenci_no": "123"}, "ck_kullanici_ogrenci_no_rol"),
    ],
)
async def test_ogrenci_numarasi_rol_ile_uyumlu(
    oturum: AsyncSession, alanlar: dict[str, object], kisit: str
) -> None:
    oturum.add(Kullanici(e_posta="x@y.z", sifre_ozeti=sifre_ozeti("x"), ad_soyad="X", **alanlar))
    with pytest.raises(IntegrityError, match=kisit):
        await oturum.flush()


async def test_puan_araligi_denetlenir(oturum: AsyncSession) -> None:
    await _bos_demo(oturum)
    kayit = await oturum.scalar(sa.select(DersKaydi).limit(1))
    assert kayit is not None
    oturum.add(
        Degerlendirme(
            ders_kaydi_id=kayit.id,
            tur="odev",
            baslik="Hatalı",
            agirlik=0.1,
            puan=120,
            kaynak_sistem=KaynakSistem.OBS,
            dis_kimlik="not:hatali",
        )  # fmt: skip
    )
    with pytest.raises(IntegrityError, match="ck_degerlendirme_puan_araligi"):
        await oturum.flush()


async def test_turkce_tam_metin_aramasi(oturum: AsyncSession) -> None:
    await _bos_demo(oturum)
    # "mazeretimi" → kök "mazeret"; Türkçe kök bulma çekimli sorguyu da eşler
    sorgu = sa.func.plainto_tsquery("turkish", "mazeretimi")
    maddeler = (
        await oturum.scalars(
            sa.select(BelgeParcasi.madde).where(BelgeParcasi.arama.op("@@")(sorgu))
        )
    ).all()
    assert "Madde 24" in maddeler


async def test_vektor_benzerlik_aramasi(oturum: AsyncSession) -> None:
    await _bos_demo(oturum)
    parcalar = (await oturum.scalars(sa.select(BelgeParcasi).order_by(BelgeParcasi.id))).all()
    for i, p in enumerate(parcalar):
        v = [0.0] * EMBEDDING_BOYUTU
        v[i] = 1.0
        p.embedding = v
    await oturum.flush()

    hedef = [0.0] * EMBEDDING_BOYUTU
    hedef[2] = 1.0
    en_yakin = await oturum.scalar(
        sa.select(BelgeParcasi.id).order_by(BelgeParcasi.embedding.cosine_distance(hedef)).limit(1)
    )
    assert en_yakin == parcalar[2].id
