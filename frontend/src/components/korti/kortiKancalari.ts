import { useEffect, useState } from 'react';
import { useAyarlar } from '@/app/ayarlar';
import type { KortiState } from './KortiMascot';

/** Ayarlardaki ya da cihazdaki "hareketi azalt" tercihi. */
export function useHareketAzaltildi() {
  const ayar = useAyarlar((s) => s.hareketAzalt);
  const [cihaz, setCihaz] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const degis = () => setCihaz(mq.matches);
    mq.addEventListener?.('change', degis);
    return () => mq.removeEventListener?.('change', degis);
  }, []);
  return ayar || cihaz;
}


const MERAK_MS = 2500;
const SELAM_MS = 2400;

/**
 * Klavyeye tepki: metin her değiştiğinde sayaç artar (Korti başını sallar); yazmaya
 * 2,5 sn ara verilince `merakli` olur (başını eğip "?" balonu çıkarır). Metin boşalınca sıfırlanır.
 */
export function useKlavyeTepkisi(metin: string) {
  const [onceki, setOnceki] = useState(metin);
  const [tusSayaci, setTusSayaci] = useState(0);
  const [merakli, setMerakli] = useState(false);
  // Metin değişince (render sırasında, türetilmiş durum) sayaç artar ve merak sıfırlanır
  if (metin !== onceki) {
    setOnceki(metin);
    setMerakli(false);
    if (metin.trim()) setTusSayaci((n) => n + 1);
  }
  useEffect(() => {
    if (!metin.trim()) return;
    const t = window.setTimeout(() => setMerakli(true), MERAK_MS);
    return () => window.clearTimeout(t);
  }, [metin]);
  return { tusSayaci, merakli };
}

/** Ekran açılınca Korti kısa bir süre el sallar, sonra verilen hâle geçer. */
export function useSelam(sonra: KortiState = 'idle'): KortiState {
  const [selam, setSelam] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setSelam(false), SELAM_MS);
    return () => window.clearTimeout(t);
  }, []);
  return selam ? 'wink' : sonra;
}

/**
 * Yeni gelen yanıtın metni yazılır gibi akar (en fazla ~1,6 sn). Sunucu yanıtı tek parça
 * gönderir (WebSocket "yaziyor" + "yanit"); akış yalnızca arayüzdeki gösterimdir.
 * `aktif` değilse ya da hareket azaltılmışsa metin hemen tamamdır.
 */
export function useYaziAkisi(metin: string, aktif: boolean, azalt: boolean) {
  const akacak = aktif && !azalt;
  const anahtar = `${akacak ? 1 : 0}|${metin}`;
  const [onceki, setOnceki] = useState(anahtar);
  const [uzunluk, setUzunluk] = useState(akacak ? 0 : metin.length);
  if (anahtar !== onceki) {
    setOnceki(anahtar);
    setUzunluk(akacak ? 0 : metin.length);
  }
  useEffect(() => {
    if (!akacak) return;
    const adim = Math.max(1, Math.ceil(metin.length / 64));
    const t = window.setInterval(() => {
      setUzunluk((u) => {
        const yeni = Math.min(metin.length, u + adim);
        if (yeni >= metin.length) window.clearInterval(t);
        return yeni;
      });
    }, 25);
    return () => window.clearInterval(t);
  }, [metin, akacak]);
  return { gosterilen: metin.slice(0, uzunluk), bitti: uzunluk >= metin.length };
}
