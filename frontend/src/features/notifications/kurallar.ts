import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import dayjs from '@/lib/dayjs';
import { useAyarlar, type Esikler } from '@/app/ayarlar';

/**
 * Google Takvim tarzı hatırlatma kuralları (FG-13). Kurallar yalnızca cihazda tutulur; içinde
 * kişisel veri yoktur (ders kodu dışında). Hesap yapılmaz: sunucudan gelen tarih ve devam
 * sayıları kuralların zamanlarıyla karşılaştırılır.
 */

export type ZamanBirimi = 'dakika' | 'saat' | 'gun' | 'hafta';
export const BIRIM_ETIKETI: Record<ZamanBirimi, string> = { dakika: 'dakika', saat: 'saat', gun: 'gün', hafta: 'hafta' };

export interface Hatirlatma {
  id: string;
  miktar: number;
  birim: ZamanBirimi;
  /** Gün ve hafta biriminde hatırlatmanın saati ("09:00"); dakika/saatte kullanılmaz */
  saat?: string;
}

export interface Kanal {
  /** Uygulama içi zil ve Bildirimler sayfası */
  zil: boolean;
  /** Tarayıcı bildirimi (izin verilmişse) */
  tarayici: boolean;
}

export interface TurKurali {
  acik: boolean;
  hatirlatmalar: Hatirlatma[];
  kanal: Kanal;
}

export type DevamTekrari = 'yok' | 'gunde' | 'dersGunu';

export interface DevamKurali {
  acik: boolean;
  /** Kaç hak kalınca uyarılsın; birden fazla eşik olabilir. 0 = hak doldu */
  esikler: number[];
  /** Eşiğin altındayken uyarının yinelenmesi */
  tekrar: DevamTekrari;
  /** tekrar = 'gunde' iken günde kaç kez (09.00, 13.00, 18.00) */
  gundeKac: 1 | 2 | 3;
  kanal: Kanal;
}

export interface DersOzelKurali {
  id: string;
  ders_kodu: string;
  tur: 'sinav' | 'odev';
  /** Bu dersin bu türündeki etkinliklerde genel hatırlatmaların yerine geçer */
  hatirlatmalar: Hatirlatma[];
}

export interface SessizSaatler {
  acik: boolean;
  bas: string;
  bit: string;
}

export interface Kurallar {
  sinav: TurKurali;
  odev: TurKurali;
  devam: DevamKurali;
  duyuru: { acik: boolean; kanal: Kanal };
  dersOzel: DersOzelKurali[];
  sessiz: SessizSaatler;
}

const h = (id: string, miktar: number, birim: ZamanBirimi, saat?: string): Hatirlatma => ({ id, miktar, birim, ...(saat ? { saat } : {}) });

/** Varsayılanlar 26.11.2026 eşiklerini korur (sınav 14 gün, ödev 5 gün, devam 2 hak). */
export const VARSAYILAN_KURALLAR: Kurallar = {
  sinav: { acik: true, hatirlatmalar: [h('s1', 14, 'gun', '09:00'), h('s2', 1, 'gun', '20:00'), h('s3', 1, 'saat')], kanal: { zil: true, tarayici: true } },
  odev: { acik: true, hatirlatmalar: [h('o1', 5, 'gun', '09:00'), h('o2', 1, 'gun', '20:00'), h('o3', 3, 'saat')], kanal: { zil: true, tarayici: true } },
  devam: { acik: true, esikler: [2, 0], tekrar: 'dersGunu', gundeKac: 1, kanal: { zil: true, tarayici: true } },
  duyuru: { acik: true, kanal: { zil: true, tarayici: false } },
  dersOzel: [],
  sessiz: { acik: true, bas: '23:00', bit: '08:00' },
};

/** Hatırlatmanın etkinliğe göre zamanı. Gün/hafta biriminde o günün belirtilen saatidir. */
export function hatirlatmaZamani(etkinlik: dayjs.Dayjs, x: Hatirlatma): dayjs.Dayjs {
  if (x.birim === 'dakika' || x.birim === 'saat') return etkinlik.subtract(x.miktar, x.birim === 'dakika' ? 'minute' : 'hour');
  const gun = etkinlik.subtract(x.birim === 'hafta' ? x.miktar * 7 : x.miktar, 'day');
  const [s, d] = (x.saat ?? '09:00').split(':').map(Number);
  return gun.hour(s ?? 9).minute(d ?? 0).second(0).millisecond(0);
}

export function hatirlatmaMetni(x: Hatirlatma): string {
  const temel = `${x.miktar} ${BIRIM_ETIKETI[x.birim]} önce`;
  return (x.birim === 'gun' || x.birim === 'hafta') && x.saat ? `${temel}, ${x.saat.replace(':', '.')}` : temel;
}

/** Bir etkinliğin geçerli hatırlatma listesi: varsa derse özel kural, yoksa genel kural. */
export function etkinlikHatirlatmalari(k: Kurallar, tur: 'sinav' | 'odev', dersKodu: string | null): Hatirlatma[] {
  const ozel = dersKodu ? k.dersOzel.find((o) => o.ders_kodu === dersKodu && o.tur === tur) : undefined;
  return ozel ? ozel.hatirlatmalar : k[tur].hatirlatmalar;
}

/** Sorgu ufku: en erken hatırlatma kaç gün önce (etkinlikler bu aralıkta istenir). */
export function ufukGun(k: Kurallar): number {
  const tumu = [...k.sinav.hatirlatmalar, ...k.odev.hatirlatmalar, ...k.dersOzel.flatMap((o) => o.hatirlatmalar)];
  const gun = tumu.map((x) => (x.birim === 'hafta' ? x.miktar * 7 : x.birim === 'gun' ? x.miktar : x.birim === 'saat' ? Math.ceil(x.miktar / 24) : 1));
  return Math.max(1, ...gun);
}

/** Eski eşik alanları (panel halkası ve izin penceresi) kurallardan türetilir. */
export function esikleriTuret(k: Kurallar): Esikler {
  const enUzun = (l: Hatirlatma[]) => Math.max(0, ...l.map((x) => (x.birim === 'hafta' ? x.miktar * 7 : x.birim === 'gun' ? x.miktar : 0)));
  return {
    sinavGun: enUzun(k.sinav.hatirlatmalar) || 1,
    odevGun: enUzun(k.odev.hatirlatmalar) || 1,
    devamHak: Math.max(0, ...k.devam.esikler),
  };
}

/** Şu an sessiz saatlerde mi (gece yarısını aşan aralık desteklenir). */
export function sessizMi(s: SessizSaatler, simdi = dayjs()): boolean {
  if (!s.acik) return false;
  const t = simdi.format('HH:mm');
  return s.bas <= s.bit ? t >= s.bas && t < s.bit : t >= s.bas || t < s.bit;
}

const TEKRAR_SAATLERI: Record<1 | 2 | 3, string[]> = { 1: ['09:00'], 2: ['09:00', '18:00'], 3: ['09:00', '13:00', '18:00'] };

/**
 * Devam uyarısının yineleme dilimi: aynı dilimde aynı anahtar döner, dilim değişince bildirim
 * yeniden okunmamış olur. `dersGunu` yalnızca dersin olduğu günlerin sabahında yineler.
 */
export function devamDilimi(k: DevamKurali, simdi: dayjs.Dayjs, dersGunleri: number[] = []): string {
  if (k.tekrar === 'yok') return '';
  const t = simdi.format('HH:mm');
  if (k.tekrar === 'dersGunu') {
    // Bugün ders varsa ve 08.00 geçtiyse bugünün dilimi; değilse en son ders gününün dilimi
    for (let i = 0; i < 8; i++) {
      const g = simdi.subtract(i, 'day');
      if (dersGunleri.includes(g.isoWeekday()) && (i > 0 || t >= '08:00')) return g.format('YYYY-MM-DD');
    }
    return '';
  }
  const saatler = TEKRAR_SAATLERI[k.gundeKac];
  const bugunku = [...saatler].reverse().find((s) => t >= s);
  return bugunku ? `${simdi.format('YYYY-MM-DD')} ${bugunku}` : `${simdi.subtract(1, 'day').format('YYYY-MM-DD')} ${saatler[saatler.length - 1]}`;
}

let sayac = 0;
export const yeniId = () => `${Date.now().toString(36)}${(sayac++).toString(36)}`;

interface KuralDurumu {
  kurallar: Kurallar;
  guncelle: (f: (k: Kurallar) => Kurallar) => void;
  sifirla: () => void;
}

export const useKurallar = create<KuralDurumu>()(
  persist(
    (set) => ({
      kurallar: VARSAYILAN_KURALLAR,
      guncelle: (f) =>
        set((s) => {
          const kurallar = f(s.kurallar);
          useAyarlar.getState().setEsikler(esikleriTuret(kurallar));
          return { kurallar };
        }),
      sifirla: () => {
        useAyarlar.getState().setEsikler(esikleriTuret(VARSAYILAN_KURALLAR));
        set({ kurallar: VARSAYILAN_KURALLAR });
      },
    }),
    { name: 'korteks.bildirimKurallari', storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);
