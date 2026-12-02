import dayjs from '@/lib/dayjs';
import type { KaynakSistem, SenkronLog } from '@/api/types';

/** Süreyi okunur biçimde yazar: 42 sn, 3 dk 5 sn. */
export function sureMetni(saniye: number): string {
  if (saniye < 60) return `${saniye} sn`;
  const dk = Math.floor(saniye / 60);
  const sn = saniye % 60;
  return sn ? `${dk} dk ${sn} sn` : `${dk} dk`;
}

/** Sistemin en son çalışmasını ve en son başarılı çalışmasını tarihe göre bulur (API sırasına güvenmez). */
export function sistemOzeti(loglar: SenkronLog[], sistem: KaynakSistem) {
  const kayitlar = loglar.filter((l) => l.kaynak_sistem === sistem).sort((a, b) => dayjs(b.baslangic).valueOf() - dayjs(a.baslangic).valueOf());
  return { son: kayitlar[0], sonBasarili: kayitlar.find((l) => l.durum === 'basarili') };
}

/** Eksen üst sınırını 1-2-5 adımlarına yuvarlar: az veride de çubuklar okunur kalır. */
export function eksenTavani(maks: number): number {
  const ham = Math.max(maks, 1) / 4;
  const us = 10 ** Math.floor(Math.log10(ham));
  const adim = Math.max(1, [1, 2, 5, 10].map((c) => c * us).find((a) => a >= ham) ?? 10 * us);
  return Math.ceil(Math.max(maks, 1) / adim) * adim;
}

/**
 * Senkron aralığı: sunucudaki SENKRON_ARALIGI_DK ile aynı olmalı (varsayılan 30 dk, worker.py).
 * Son başarılı senkron bu aralığın iki katından eskiyse veri "eski" sayılır (FOG-09): bir çalışma kaçmış demektir.
 */
export const SENKRON_ARALIGI_DK = Number(import.meta.env.VITE_SENKRON_ARALIGI_DK) || 30;

/** Veri eskiyse "3 saattir güncellenmedi" gibi bir metin, güncelse null döner. */
export function eskilikMetni(sonBasarili: string | null | undefined, simdi: dayjs.Dayjs = dayjs()): string | null {
  if (!sonBasarili) return null;
  const dk = simdi.diff(dayjs(sonBasarili), 'minute');
  if (dk <= SENKRON_ARALIGI_DK * 2) return null;
  if (dk < 60) return `Veri ${dk} dakikadır güncellenmedi`;
  if (dk < 48 * 60) return `Veri ${Math.floor(dk / 60)} saattir güncellenmedi`;
  return `Veri ${Math.floor(dk / 1440)} gündür güncellenmedi`;
}
