"""Öğrenci uç noktaları (FG-04, FG-10). Yanıtlar yalnızca oturumdaki öğrencinin verisidir."""

from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status

from app.api.deps import AktifKullanici, Ogrenci, Oturum
from app.models.enums import EtkinlikTur
from app.schemas import ogrenci as sema
from app.services import ogrenci as servis
from app.services import onbellek

router = APIRouter(tags=["ogrenci"])

AZAMI_ARALIK = timedelta(days=400)


@router.get(
    "/panel",
    response_model=sema.PanelOzeti,
    summary="Birleşik panel özeti (FG-04)",
    description="En fazla PANEL_ONBELLEK_SN saniye önbelleklenir; `X-Onbellek` başlığı: "
    "hit, miss veya kapali.",
)
async def panel(k: Ogrenci, oturum: Oturum, yanit: Response) -> sema.PanelOzeti:
    ozet, durum = await onbellek.panel(oturum, k.id)
    yanit.headers["X-Onbellek"] = durum
    return ozet


@router.get(
    "/senkron/ozet",
    response_model=list[sema.SenkronOzeti],
    summary="Sistem başına son başarılı senkronizasyon (FOG-09)",
)
async def senkron_ozeti(_: AktifKullanici, oturum: Oturum) -> list[sema.SenkronOzeti]:
    return await servis.senkron_ozeti(oturum)


@router.get("/dersler", response_model=list[sema.DersKaydi], summary="Aktif dönemin ders kayıtları")
async def dersler(k: Ogrenci, oturum: Oturum) -> list[sema.DersKaydi]:
    return [servis.kayit_semasi(x) for x in await servis.aktif_kayitlar(oturum, k.id)]


@router.get("/dersler/{kod}", response_model=sema.DersDetayi, summary="Ders detayı")
async def ders_detayi(kod: str, k: Ogrenci, oturum: Oturum) -> sema.DersDetayi:
    detay = await servis.ders_detayi(oturum, k.id, kod)
    if detay is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, f"{kod} kodlu ders kayıtlı derslerin arasında yok."
        )
    return detay


@router.get("/notlar", response_model=list[sema.Degerlendirme], summary="Dönemin değerlendirmeleri")
async def notlar(k: Ogrenci, oturum: Oturum) -> list[sema.Degerlendirme]:
    kayitlar = await servis.aktif_kayitlar(oturum, k.id)
    return [
        servis.degerlendirme_semasi(d)
        for x in kayitlar
        for d in sorted(x.degerlendirmeler, key=lambda d: d.id)
    ]


@router.get("/devam", response_model=list[sema.DevamOzeti], summary="Ders başına devam özeti")
async def devam(k: Ogrenci, oturum: Oturum) -> list[sema.DevamOzeti]:
    return [servis.devam_ozeti(x) for x in await servis.aktif_kayitlar(oturum, k.id)]


@router.get(
    "/etkinlikler", response_model=list[sema.Etkinlik], summary="Tarih aralığındaki etkinlikler"
)
async def etkinlikler(
    k: Ogrenci,
    oturum: Oturum,
    baslangic: Annotated[datetime, Query()],
    bitis: Annotated[datetime, Query()],
    tur: Annotated[EtkinlikTur | None, Query()] = None,
) -> list[sema.Etkinlik]:
    if baslangic.tzinfo is None or bitis.tzinfo is None:
        raise HTTPException(422, "Tarihler saat dilimiyle (ör. 2026-11-28T00:00:00Z) gönderilmeli.")
    if bitis < baslangic:
        raise HTTPException(422, "Bitiş tarihi başlangıçtan önce olamaz.")
    if bitis - baslangic > AZAMI_ARALIK:
        raise HTTPException(422, "Tarih aralığı en fazla 400 gün olabilir.")
    return await servis.etkinlikler(oturum, k.id, baslangic, bitis, tur)


@router.get("/duyurular", response_model=list[sema.Duyuru], summary="Yeniden eskiye duyurular")
async def duyurular(k: AktifKullanici, oturum: Oturum) -> list[sema.Duyuru]:
    # Yönetici de çağırır (üst bar): derse bağlı olmayan genel duyuruları görür
    return await servis.duyurular(oturum, k.id)


@router.post(
    "/duyurular/{duyuru_id}/okundu",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Duyuruyu okundu işaretle",
)
async def okundu(duyuru_id: int, k: AktifKullanici, oturum: Oturum) -> Response:
    if not await servis.okundu_isaretle(oturum, k.id, duyuru_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Duyuru bulunamadı.")
    await onbellek.ogrenciyi_gecersiz_kil(k.id)  # paneldeki okunmamış sayısı
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/akademik-takvim",
    response_model=list[sema.AkademikTakvimOlayi],
    summary="Akademik takvim (FG-02): verilen ya da aktif dönem",
)
async def akademik_takvim(
    _: AktifKullanici, oturum: Oturum, donem: Annotated[str | None, Query()] = None
) -> list[sema.AkademikTakvimOlayi]:
    olaylar = await servis.akademik_takvim(oturum, donem)
    if olaylar is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dönem bulunamadı.")
    return olaylar


@router.get("/transkript", response_model=sema.Transkript, summary="Transkript (YANO/AGNO)")
async def transkript(k: Ogrenci, oturum: Oturum) -> sema.Transkript:
    return await servis.transkript(oturum, k.id)


@router.get(
    "/mufredat",
    response_model=sema.Mufredat,
    summary="Müfredat / AKTS bilgi paketi",
    responses={404: {"description": "Öğrencinin bölüm bilgisi yok"}},
)
async def mufredat(k: Ogrenci, oturum: Oturum) -> sema.Mufredat:
    sonuc = await servis.mufredat(oturum, k.id)
    if sonuc is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bölüm bilgisi bulunamadı.")
    return sonuc


@router.get("/profil", response_model=sema.Profil, summary="Öğrenci, bölüm ve danışman bilgisi")
async def profil(k: Ogrenci, oturum: Oturum) -> sema.Profil:
    return await servis.profil(oturum, k.id)
