"""Gemini API (Google Generative Language) tabanlı YZ Asistanı (FG-07..12, FOG-07).

- Deterministik hesaplama araçlarını (FG-09) ve RAG belge araması sonuçlarını (FG-07) toplar.
- Bulunamadı durumunda (FG-08) tahmin yürütmez; doğrudan ilgili birime yönlendirir.
- Tüm LLM çağrılarını `baglam.llm(istem, cagir, saglayici="gemini")` üzerinden geçirir;
  böylece öğrenci adı, numarası ve e-postası %100 maskelenir ve `istem_kaydi`'na yazılır (FOG-07).
- API hatası veya anahtar eksikliğinde güvenli biçimde kural tabanlı yanıta geri düşer (fallback).

Takmak için:
    ASISTAN=app.asistan.gemini:GeminiAsistan
    GEMINI_API_KEY=...
"""

import asyncio
import json
import logging
import re
import urllib.parse
import urllib.request
from typing import Any

from app.asistan.arayuz import AsistanBaglami, YanitTaslagi
from app.asistan.kalkan import tr_kucuk
from app.asistan.kural_tabanli import ONERILEN_BIRIM, KuralTabanliAsistan
from app.config import get_settings
from app.models.enums import Niyet

log = logging.getLogger(__name__)

GEMINI_API_TABANI = "https://generativelanguage.googleapis.com/v1beta/models"

_SELAM_KALIBI = re.compile(
    r"\b(merhaba|selam|selamlar|günaydın|iyi günler|iyi akşamlar|nasılsın|naber|"
    r"kimsin|sen kimsin|korti|ne işe yararsın|ne yapabilirsin|teşekkür|teşekkürler|sağ ol)\b"
)

SISTEM_TALIMATI = (
    "Sen İstanbul Beykent Üniversitesi öğrencilerine yardımcı olan Korteks akademik asistanısın. "
    "Yalnızca verilen [KAYNAK VERİLER] bölümündeki yönetmelik maddelerine ve deterministik araç "
    "sonuçlarına dayanarak Türkçe, açık, doğru ve kısa yanıt ver. "
    "Sayısal hesaplamaları (finalden alınması gereken puan, kalan devamsızlık hakkı, sınav "
    "tarihi/salonu) kesinlikle değiştirme; olduğu gibi aktar ve önemli sayıları **kalın** yaz. "
    "Kaynaklarda yer almayan hiçbir bilgiyi uydurma."
)


class GeminiAsistan:
    """Kural tabanlı araç/RAG sonuçlarını Gemini API ile doğal dile dönüştüren asistan."""

    def __init__(
        self,
        api_key: str | None = None,
        model: str | None = None,
    ) -> None:
        ayarlar = get_settings()
        self.api_key = api_key if api_key is not None else ayarlar.gemini_api_key
        self.model = model if model is not None else ayarlar.gemini_model
        self._temel = KuralTabanliAsistan()

    def _senkron_istek(self, url: str, govde: dict[str, Any]) -> dict[str, Any]:
        veri_bayt = json.dumps(govde).encode("utf-8")
        istek = urllib.request.Request(
            url,
            data=veri_bayt,
            headers={"Content-Type": "application/json; charset=utf-8"},
            method="POST",
        )
        with urllib.request.urlopen(istek, timeout=15.0) as yanit:
            sonuc: dict[str, Any] = json.loads(yanit.read().decode("utf-8"))
            return sonuc

    async def _gemini_cagir(self, istem: str) -> str:
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY tanımlı değil.")
        sorgu = urllib.parse.urlencode({"key": self.api_key})
        url = f"{GEMINI_API_TABANI}/{self.model}:generateContent?{sorgu}"
        govde: dict[str, Any] = {
            "system_instruction": {"parts": [{"text": SISTEM_TALIMATI}]},
            "contents": [{"role": "user", "parts": [{"text": istem}]}],
            "generationConfig": {
                "temperature": 0.1,
                "maxOutputTokens": 512,
            },
        }
        veri = await asyncio.to_thread(self._senkron_istek, url, govde)

        adaylar = veri.get("candidates") or []
        if not adaylar:
            raise ValueError("Gemini yanıtında aday (candidate) bulunamadı.")
        parcalar = adaylar[0].get("content", {}).get("parts") or []
        metin = "".join(str(p.get("text", "")) for p in parcalar).strip()
        if not metin:
            raise ValueError("Gemini boş metin döndürdü.")
        return metin

    def _istem_olustur(self, soru: str, taslak: YanitTaslagi) -> str:
        kaynak_satirlari: list[str] = []
        for k in taslak.kaynaklar:
            tip = k.get("tip")
            if tip == "belge":
                baslik = k.get("belge_basligi", "")
                madde = f" ({k['madde']})" if k.get("madde") else ""
                kaynak_satirlari.append(f"- [Belge: {baslik}{madde}] {k.get('alinti', '')}")
            elif tip == "kisisel_veri":
                sistem = k.get("kaynak_sistem")
                kaynak_satirlari.append(
                    f"- [Kişisel Veri ({sistem}): {k.get('baslik')}] {k.get('ozet')}"
                )
            elif tip == "arac":
                kaynak_satirlari.append(
                    f"- [Hesaplama Aracı ({k.get('arac')})] Formül: {k.get('formul')}"
                )
        kaynak_metni = "\n".join(kaynak_satirlari)
        return (
            f"[ÖĞRENCİ SORUSU]\n{soru}\n\n"
            f"[KAYNAK VERİLER VE DOĞRULANMIŞ SONUÇ]\n{taslak.cevap}\n{kaynak_metni}\n\n"
            "Yukarıdaki doğrulanmış bilgileri ve sayısal değerleri değiştirmeden öğrenciye yanıtla:"
        )

    def _selamlama_istemi(self, soru: str, baglam: AsistanBaglami) -> str:
        ders_listesi = ", ".join(f"{d.kod} ({d.ad})" for d in baglam.dersler) or "Yok"
        return (
            f"[ÖĞRENCİ MESAJI]\n{soru}\n\n"
            f"[ÖĞRENCİNİN AKTİF DÖNEM DERSLERİ]\n{ders_listesi}\n\n"
            "Öğrenci seni selamlıyor veya seninle sohbet ediyor. Kendini İstanbul Beykent "
            "Üniversitesi'nin yapay zekâ asistanı Korti (Korteks) olarak samimi bir dille tanıt; "
            "yönetmelik, akademik takvim, ders notları (OBS), devamsızlık, ödev (Pusula) ve "
            "sınav takvimi (PSG) konularında yardımcı olabileceğini kısaca belirt:"
        )

    def _bulunamadi_istemi(self, soru: str) -> str:
        return (
            f"[ÖĞRENCİ SORUSU]\n{soru}\n\n"
            "[DURUM]\nBu sorunun yanıtı erişilen resmi yönetmelik belgelerinde ve öğrencinin "
            "OBS/Pusula/PSG kayıtlarında yer almıyor.\n\n"
            "Hiçbir kural, tarih veya sayı uydurmadan; bu bilginin mevcut belgelerde ve öğrenci "
            f"verilerinde bulunmadığını nazikçe açıkla ve öğrenciyi '{ONERILEN_BIRIM}' "
            "birimine yönlendir:"
        )

    async def yanitla(self, soru: str, baglam: AsistanBaglami) -> YanitTaslagi:
        # 1. Deterministik araçları ve RAG aramasını çalıştır
        taslak = await self._temel.yanitla(soru, baglam)
        if not self.api_key:
            return taslak

        q = tr_kucuk(soru)
        if taslak.niyet == Niyet.bulunamadi:
            if _SELAM_KALIBI.search(q):
                istem = self._selamlama_istemi(soru, baglam)
                varsayilan_cevap = (
                    "Merhaba! Ben Korti, Korteks yapay zekâ asistanın. Yönetmelik, akademik "
                    "takvim, notların, devamsızlık durumun ve yaklaşan sınavların hakkında "
                    "bana soru sorabilirsin."
                )
                try:
                    llm_cevabi = await baglam.llm(istem, self._gemini_cagir, saglayici="gemini")
                    cevap = llm_cevabi.strip() or varsayilan_cevap
                except Exception as e:
                    log.warning("Gemini selamlama çağrısı başarısız oldu: %s", e)
                    cevap = varsayilan_cevap
                return YanitTaslagi(
                    cevap=cevap,
                    niyet=Niyet.kisisel,
                    kaynaklar=[],
                    onerilen_birim=None,
                )

            # Kapsam dışı sorularda da Gemini ile nazik bir "bulunamadı" yanıtı üret
            istem = self._bulunamadi_istemi(soru)
            try:
                llm_cevabi = await baglam.llm(istem, self._gemini_cagir, saglayici="gemini")
                if llm_cevabi.strip():
                    taslak.cevap = llm_cevabi.strip()
            except Exception as e:
                log.warning("Gemini bulunamadı çağrısı başarısız oldu: %s", e)
            return taslak

        istem = self._istem_olustur(soru, taslak)
        try:
            # FOG-07: baglam.llm istemi kişisel veri kalkanından geçirir ve istem_kaydi'na yazar
            llm_cevabi = await baglam.llm(istem, self._gemini_cagir, saglayici="gemini")
            if llm_cevabi.strip():
                taslak.cevap = llm_cevabi.strip()
        except Exception as e:
            log.warning("Gemini çağrısı başarısız oldu, deterministik yanıta dönülüyor: %s", e)

        return taslak
