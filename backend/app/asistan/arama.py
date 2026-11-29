"""Belge araması (yer tutucu hibrit arama; RAG hattı İP-5'te bunu değiştirebilir).

- Anahtar kelime: Türkçe tam metin dizini. Benzerlik = sorudaki kelime köklerinden parçada
  geçenlerin oranı (0–1); anlaşılır ve eşiklenebilir.
- Vektör: gömücü takılıysa kosinüs benzerliği. İkisinden yüksek olan alınır.
Yalnızca aktif ve indeksi hazır belgelerde arar.
"""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import TSQUERY
from sqlalchemy.ext.asyncio import AsyncSession

from app.asistan.arayuz import BelgeSonucu
from app.models import Belge, BelgeParcasi
from app.models.enums import IndeksDurumu
from app.rag.gomucu import gomucu_al

_ADAY = 20


async def _kokler(oturum: AsyncSession, metin: str) -> list[str]:
    sonuc = await oturum.scalar(
        sa.select(sa.func.tsvector_to_array(sa.func.to_tsvector("turkish", metin)))
    )
    return list(sonuc or [])


def _kullanilabilir() -> sa.ColumnElement[bool]:
    return sa.and_(Belge.aktif_mi.is_(True), Belge.indeks_durumu == IndeksDurumu.hazir)


async def ara(oturum: AsyncSession, sorgu: str, k: int = 5) -> list[BelgeSonucu]:
    skor: dict[int, float] = {}
    kokler = await _kokler(oturum, sorgu)
    if kokler:
        # plainto_tsquery kökleri VE ile bağlar ve tırnaklar; VEYA'ya çevrilir
        veya = sa.cast(
            sa.func.replace(sa.cast(sa.func.plainto_tsquery("turkish", sorgu), sa.Text), "&", "|"),
            TSQUERY,
        )
        satirlar = (
            await oturum.execute(
                sa.select(BelgeParcasi.id, sa.func.tsvector_to_array(BelgeParcasi.arama))
                .join(Belge)
                .where(_kullanilabilir(), BelgeParcasi.arama.op("@@")(veya))
                .order_by(sa.func.ts_rank_cd(BelgeParcasi.arama, veya).desc())
                .limit(_ADAY)
            )
        ).all()
        for parca_id, parca_kokleri in satirlar:
            ortak = len(set(kokler) & set(parca_kokleri))
            skor[parca_id] = round(ortak / len(set(kokler)), 2)

    gomucu = gomucu_al()
    if gomucu is not None:
        [vektor] = await gomucu.gom([sorgu])
        uzaklik = BelgeParcasi.embedding.cosine_distance(vektor)
        for parca_id, u in (
            await oturum.execute(
                sa.select(BelgeParcasi.id, uzaklik)
                .join(Belge)
                .where(_kullanilabilir(), BelgeParcasi.embedding.is_not(None))
                .order_by(uzaklik)
                .limit(_ADAY)
            )
        ).all():
            skor[parca_id] = max(skor.get(parca_id, 0.0), round(1 - float(u), 2))

    en_iyiler = sorted(skor.items(), key=lambda x: -x[1])[:k]
    if not en_iyiler:
        return []
    parcalar = {
        p.id: (p, b)
        for p, b in (
            await oturum.execute(
                sa.select(BelgeParcasi, Belge)
                .join(Belge)
                .where(BelgeParcasi.id.in_([i for i, _ in en_iyiler]))
            )
        ).all()
    }
    return [
        BelgeSonucu(
            belge_id=b.id,
            belge_basligi=b.baslik,
            belge_turu=b.tur,
            madde=p.madde,
            sayfa=p.sayfa,
            metin=p.metin,
            benzerlik=s,
        )  # fmt: skip
        for i, s in en_iyiler
        for p, b in [parcalar[i]]
    ]
