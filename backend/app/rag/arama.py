"""Belge parçaları üzerinde anahtar kelime (tsquery), vektör (<=>) ve RRF hibrit arama."""

import re
from dataclasses import dataclass

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.asistan.kalkan import tr_kucuk
from app.models import Belge, BelgeParcasi
from app.models.enums import IndeksDurumu
from app.rag.gomucu import gomucu_al

_KELIME = re.compile(r"[a-zçğıöşü0-9]+")

# Türkçe ek sözcükler (edat, bağlaç, soru ekleri, zamirler ve yaygın yardımcı sözcükler)
EK_SOZCUKLER: frozenset[str] = frozenset(
    {
        "acaba",
        "ama",
        "ancak",
        "artık",
        "asla",
        "aslında",
        "az",
        "bana",
        "bazı",
        "belki",
        "ben",
        "benden",
        "beni",
        "benim",
        "beri",
        "bile",
        "bir",
        "biraz",
        "birçok",
        "biri",
        "birkaç",
        "birşey",
        "biz",
        "bizden",
        "bize",
        "bizi",
        "bizim",
        "bu",
        "buna",
        "bunda",
        "bundan",
        "bunlar",
        "bunları",
        "bunların",
        "bunu",
        "bunun",
        "burada",
        "bütün",
        "çoğu",
        "çok",
        "çünkü",
        "da",
        "daha",
        "dahi",
        "de",
        "defa",
        "değil",
        "diğer",
        "diye",
        "dolayı",
        "dolayısıyla",
        "eder",
        "eğer",
        "en",
        "fakat",
        "falan",
        "felan",
        "filan",
        "gene",
        "gereği",
        "gibi",
        "göre",
        "halen",
        "hangi",
        "hangisi",
        "hani",
        "hatta",
        "hem",
        "henüz",
        "hep",
        "hepsi",
        "her",
        "herhangi",
        "herkes",
        "herkese",
        "herkesi",
        "hiç",
        "hiçbir",
        "hiçbiri",
        "için",
        "içinde",
        "ile",
        "ilgili",
        "ise",
        "işte",
        "itibaren",
        "itibariyle",
        "kaç",
        "kadar",
        "karşın",
        "kendi",
        "kendine",
        "kendini",
        "ki",
        "kim",
        "kime",
        "kimi",
        "kimin",
        "kimisi",
        "kimler",
        "kimse",
        "madem",
        "mi",
        "mı",
        "mu",
        "mü",
        "nasıl",
        "ne",
        "neden",
        "nedenle",
        "nedir",
        "nerde",
        "nerede",
        "nereden",
        "nereye",
        "nesi",
        "neyse",
        "niçin",
        "niye",
        "o",
        "olan",
        "olarak",
        "oldu",
        "olduğu",
        "olduğunu",
        "olduklarını",
        "olmadı",
        "olmadığı",
        "olmak",
        "olması",
        "olmayan",
        "olmaz",
        "olsa",
        "olsun",
        "olup",
        "olur",
        "olursa",
        "oluyor",
        "ona",
        "ondan",
        "onlar",
        "onlara",
        "onlardan",
        "onları",
        "onların",
        "onu",
        "onun",
        "orada",
        "oysa",
        "oysaki",
        "öbür",
        "ön",
        "önce",
        "ötürü",
        "öyle",
        "rağmen",
        "sana",
        "sanki",
        "sen",
        "senden",
        "seni",
        "senin",
        "siz",
        "sizden",
        "size",
        "sizi",
        "sizin",
        "sonra",
        "şayet",
        "şey",
        "şeyden",
        "şeye",
        "şeyi",
        "şeyler",
        "şimdi",
        "şöyle",
        "şu",
        "şuna",
        "şunda",
        "şundan",
        "şunlar",
        "şunu",
        "şunun",
        "tabi",
        "tamam",
        "tüm",
        "tümü",
        "üzere",
        "var",
        "vardır",
        "ve",
        "veya",
        "veyahut",
        "ya",
        "ya da",
        "yani",
        "yapacak",
        "yapılan",
        "yapılması",
        "yapıyor",
        "yapmak",
        "yaptı",
        "yaptığı",
        "yaptığını",
        "yaptıkları",
        "yerine",
        "yine",
        "yok",
        "yoksa",
        "zaten",
        "zira",
    }
)

RRF_SABITI = 60


@dataclass(frozen=True)
class ParcaAramaSonucu:
    parca_id: int
    belge_id: int
    madde_no: str | None
    sayfa: str | None
    metin: str
    skor: float

    @property
    def id(self) -> int:
        return self.parca_id

    @property
    def madde(self) -> str | None:
        return self.madde_no


def tsquery_ifadesi(soru: str) -> str:
    """Soruyu Türkçe küçük harfe çevirir, ek sözcükleri atar ve `|` (OR) ile birleştirir."""
    kelimeler = _KELIME.findall(tr_kucuk(soru))
    secilen: list[str] = []
    gorulen: set[str] = set()
    for k in kelimeler:
        if len(k) < 2 or k in EK_SOZCUKLER or k in gorulen:
            continue
        gorulen.add(k)
        secilen.append(k)
    return " | ".join(secilen)


def _kullanilabilir() -> sa.ColumnElement[bool]:
    return sa.and_(Belge.aktif_mi.is_(True), Belge.indeks_durumu == IndeksDurumu.hazir)


async def anahtar_kelime_ara(
    oturum: AsyncSession, soru: str, limit: int = 20
) -> list[ParcaAramaSonucu]:
    """to_tsquery('turkish', ...) ve ts_rank_cd ile en alakalı belge parçalarını döndürür."""
    if limit <= 0:
        return []
    ifade = tsquery_ifadesi(soru)
    if not ifade:
        return []

    sorgu = sa.func.to_tsquery("turkish", ifade)
    skor_sutunu = sa.func.ts_rank_cd(BelgeParcasi.arama, sorgu)

    satirlar = (
        await oturum.execute(
            sa.select(
                BelgeParcasi.id,
                BelgeParcasi.belge_id,
                BelgeParcasi.madde,
                BelgeParcasi.sayfa,
                BelgeParcasi.metin,
                skor_sutunu.label("skor"),
            )
            .join(Belge)
            .where(_kullanilabilir(), BelgeParcasi.arama.op("@@")(sorgu))
            .order_by(skor_sutunu.desc(), BelgeParcasi.id.asc())
            .limit(limit)
        )
    ).all()

    return [
        ParcaAramaSonucu(
            parca_id=parca_id,
            belge_id=belge_id,
            madde_no=madde,
            sayfa=sayfa,
            metin=metin,
            skor=float(skor),
        )
        for parca_id, belge_id, madde, sayfa, metin, skor in satirlar
    ]


async def vektor_ara(oturum: AsyncSession, soru: str, limit: int = 20) -> list[ParcaAramaSonucu]:
    """Sorunun vektörüyle pgvector cosine (<=>) üzerinden en yakın parçaları döndürür."""
    if limit <= 0 or not soru.strip():
        return []
    gomucu = gomucu_al()
    if gomucu is None:
        return []
    vektorler = await gomucu.gom([soru])
    if not vektorler:
        return []
    vektor = vektorler[0]

    uzaklik = BelgeParcasi.embedding.cosine_distance(vektor)
    satirlar = (
        await oturum.execute(
            sa.select(
                BelgeParcasi.id,
                BelgeParcasi.belge_id,
                BelgeParcasi.madde,
                BelgeParcasi.sayfa,
                BelgeParcasi.metin,
                uzaklik.label("uzaklik"),
            )
            .join(Belge)
            .where(_kullanilabilir(), BelgeParcasi.embedding.is_not(None))
            .order_by(uzaklik.asc(), BelgeParcasi.id.asc())
            .limit(limit)
        )
    ).all()

    return [
        ParcaAramaSonucu(
            parca_id=parca_id,
            belge_id=belge_id,
            madde_no=madde,
            sayfa=sayfa,
            metin=metin,
            skor=float(1.0 - float(u)),
        )
        for parca_id, belge_id, madde, sayfa, metin, u in satirlar
    ]


def rrf_birlestir(
    *listeler: list[ParcaAramaSonucu], k: int = 5, rrf_k: int = RRF_SABITI
) -> list[ParcaAramaSonucu]:
    """Sonuç listelerini RRF (1 / (60 + sıra)) ile birleştirir (1-tabanlı sıra)."""
    if k <= 0:
        return []
    puanlar: dict[int, float] = {}
    parcalar: dict[int, ParcaAramaSonucu] = {}
    for liste in listeler:
        for sira, sonuc in enumerate(liste, start=1):
            puanlar[sonuc.parca_id] = puanlar.get(sonuc.parca_id, 0.0) + 1.0 / (rrf_k + sira)
            if sonuc.parca_id not in parcalar:
                parcalar[sonuc.parca_id] = sonuc

    sirali = sorted(puanlar.items(), key=lambda x: (-x[1], x[0]))[:k]
    return [
        ParcaAramaSonucu(
            parca_id=p.parca_id,
            belge_id=p.belge_id,
            madde_no=p.madde_no,
            sayfa=p.sayfa,
            metin=p.metin,
            skor=skor,
        )
        for parca_id, skor in sirali
        for p in [parcalar[parca_id]]
    ]


async def hibrit_ara(
    oturum: AsyncSession, soru: str, limit: int = 5, aday_limiti: int = 20
) -> list[ParcaAramaSonucu]:
    """Anahtar kelime ve vektör aramasını RRF (1/(60+sıra)) ile birleştirip ilk 5'i döndürür."""
    kelime_sonuclari = await anahtar_kelime_ara(oturum, soru, limit=aday_limiti)
    vektor_sonuclari = await vektor_ara(oturum, soru, limit=aday_limiti)
    return rrf_birlestir(kelime_sonuclari, vektor_sonuclari, k=limit)
