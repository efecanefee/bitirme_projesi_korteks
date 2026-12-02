import dayjs from '@/lib/dayjs';
import type { KaynakSistem, SenkronLog } from '@/api/types';
import type { Rapor } from '@/lib/disaAktar';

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

const DURUM_METNI = { basarili: 'Başarılı', hatali: 'Hatalı', calisiyor: 'Çalışıyor' } as const;
const SISTEM_METNI: Record<KaynakSistem, string> = { OBS: 'OBS', PUSULA: 'Pusula', PSG: 'PSG' };

/**
 * Senkronizasyon raporu (FG-02/03, İP-3): sistem başına son başarılı çalışma, başarı oranı ve
 * ortalama süre, ardından çalışma geçmişi. Yalnızca verilen (filtrelenmiş) kayıtlar kullanılır.
 */
export function senkronRaporu(loglar: SenkronLog[], sonBasarili: Partial<Record<KaynakSistem, string | null>>, filtre: string): Rapor {
  const sure = (l: SenkronLog) => (l.bitis ? dayjs(l.bitis).diff(l.baslangic, 'second') : null);
  const sistemler = (Object.keys(SISTEM_METNI) as KaynakSistem[]).filter((s) => loglar.some((l) => l.kaynak_sistem === s));
  return {
    baslik: 'Senkronizasyon raporu',
    aciklama: filtre,
    ozet: sistemler.flatMap((s) => {
      const k = loglar.filter((l) => l.kaynak_sistem === s);
      const biten = k.filter((l) => l.durum !== 'calisiyor');
      const basarili = biten.filter((l) => l.durum === 'basarili').length;
      const sureler = k.map(sure).filter((x): x is number => x !== null);
      const son = sonBasarili[s];
      return [
        { etiket: `${SISTEM_METNI[s]} · son başarılı`, deger: son ? dayjs(son).format('D MMMM YYYY HH.mm') : 'Yok' },
        { etiket: `${SISTEM_METNI[s]} · başarı oranı`, deger: biten.length ? `%${Math.round((basarili / biten.length) * 100)} (${basarili}/${biten.length})` : '–' },
        { etiket: `${SISTEM_METNI[s]} · ortalama süre`, deger: sureler.length ? sureMetni(Math.round(sureler.reduce((t, x) => t + x, 0) / sureler.length)) : '–' },
      ];
    }),
    tablolar: [
      {
        baslik: 'Çalışma geçmişi',
        sutunlar: ['Sistem', 'Başlangıç', 'Süre', 'Durum', 'Hata'],
        satirlar: [...loglar]
          .sort((a, b) => dayjs(b.baslangic).valueOf() - dayjs(a.baslangic).valueOf())
          .map((l) => {
            const sn = sure(l);
            return [SISTEM_METNI[l.kaynak_sistem], dayjs(l.baslangic).format('D MMMM YYYY HH.mm'), sn === null ? '–' : sureMetni(sn), DURUM_METNI[l.durum], l.hata ?? ''];
          }),
      },
    ],
  };
}
