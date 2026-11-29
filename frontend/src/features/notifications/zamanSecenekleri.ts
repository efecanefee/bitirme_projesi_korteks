import dayjs from '@/lib/dayjs';

export interface ZamanSecenegi {
  id: string;
  etiket: string;
  /** Seçeneğin işaret ettiği an */
  zaman: dayjs.Dayjs;
}

const saatte = (g: dayjs.Dayjs, s: number, d = 0) => g.hour(s).minute(d).second(0).millisecond(0);

/**
 * "Sonra hatırlat" hazır seçenekleri. Geçmişte kalan ya da etkinlikten sonraya düşen seçenekler
 * gizlenir; sınav ve ödevde etkinliğe göre seçenekler eklenir.
 */
export function erteleSecenekleri(simdi = dayjs(), etkinlik?: dayjs.Dayjs): ZamanSecenegi[] {
  const cmt = simdi.isoWeekday() === 6 && simdi.hour() < 10 ? simdi : simdi.add(((6 - simdi.isoWeekday() + 7) % 7) || 7, 'day');
  const liste: ZamanSecenegi[] = [
    { id: '15dk', etiket: '15 dakika sonra', zaman: simdi.add(15, 'minute') },
    { id: '1s', etiket: '1 saat sonra', zaman: simdi.add(1, 'hour') },
    { id: '3s', etiket: '3 saat sonra', zaman: simdi.add(3, 'hour') },
    { id: 'aksam', etiket: 'Bu akşam 20.00', zaman: saatte(simdi, 20) },
    { id: 'yarin', etiket: 'Yarın 09.00', zaman: saatte(simdi.add(1, 'day'), 9) },
    { id: 'haftasonu', etiket: 'Hafta sonu (Cmt 10.00)', zaman: saatte(cmt, 10) },
    { id: 'gelecekHafta', etiket: 'Gelecek hafta (Pzt 09.00)', zaman: saatte(simdi.add(1, 'week').startOf('isoWeek'), 9) },
  ];
  if (etkinlik) {
    liste.push(
      { id: 'once1g', etiket: 'Etkinlikten 1 gün önce', zaman: etkinlik.subtract(1, 'day') },
      { id: 'once1s', etiket: 'Etkinlikten 1 saat önce', zaman: etkinlik.subtract(1, 'hour') },
    );
  }
  const gorulen = new Set<number>();
  return liste
    .filter((x) => x.zaman.isAfter(simdi.add(1, 'minute')) && (!etkinlik || x.zaman.isBefore(etkinlik)))
    .filter((x) => (gorulen.has(x.zaman.valueOf()) ? false : (gorulen.add(x.zaman.valueOf()), true)))
    .sort((a, b) => a.zaman.valueOf() - b.zaman.valueOf());
}

/** Etkinlik için "Hatırlat" seçenekleri (etkinliğe göre). */
export function etkinlikSecenekleri(etkinlik: dayjs.Dayjs, simdi = dayjs()): ZamanSecenegi[] {
  return [
    { id: 'e1h', etiket: '1 hafta önce, 09.00', zaman: saatte(etkinlik.subtract(1, 'week'), 9) },
    { id: 'e3g', etiket: '3 gün önce, 09.00', zaman: saatte(etkinlik.subtract(3, 'day'), 9) },
    { id: 'e1g', etiket: '1 gün önce, 20.00', zaman: saatte(etkinlik.subtract(1, 'day'), 20) },
    { id: 'esabah', etiket: 'O gün sabah 08.00', zaman: saatte(etkinlik, 8) },
    { id: 'e3s', etiket: '3 saat önce', zaman: etkinlik.subtract(3, 'hour') },
    { id: 'e1s', etiket: '1 saat önce', zaman: etkinlik.subtract(1, 'hour') },
    { id: 'e15', etiket: '15 dakika önce', zaman: etkinlik.subtract(15, 'minute') },
  ].filter((x) => x.zaman.isAfter(simdi) && x.zaman.isBefore(etkinlik));
}

/** Özel seçicideki tarih + saat girişinin doğrulaması (dakika hassasiyeti). */
export function ozelZamanHatasi(tarih: string, saat: string, simdi = dayjs(), etkinlik?: dayjs.Dayjs): string | null {
  if (!tarih || !saat) return 'Tarih ve saat seç.';
  const z = dayjs(`${tarih}T${saat}`);
  if (!z.isValid()) return 'Geçerli bir tarih ve saat gir.';
  if (!z.isAfter(simdi)) return 'Gelecekte bir zaman seç.';
  if (etkinlik && !z.isBefore(etkinlik)) return 'Hatırlatma etkinlikten önce olmalı.';
  return null;
}
