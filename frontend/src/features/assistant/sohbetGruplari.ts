import dayjs from '@/lib/dayjs';

/** Sohbetleri son mesaj tarihine göre gruplar (FG-11). Asistan paneli ve Sohbet geçmişi sayfasında ortak. */
export type Grup = 'Bugün' | 'Dün' | 'Bu hafta' | 'Bu ay' | 'Daha eski';
export const GRUPLAR: Grup[] = ['Bugün', 'Dün', 'Bu hafta', 'Bu ay', 'Daha eski'];

export function sohbetGrubu(iso: string, simdi = dayjs()): Grup {
  const t = dayjs(iso);
  if (t.isSame(simdi, 'day')) return 'Bugün';
  if (t.isSame(simdi.subtract(1, 'day'), 'day')) return 'Dün';
  if (t.isAfter(simdi.subtract(7, 'day'))) return 'Bu hafta';
  if (t.isAfter(simdi.subtract(30, 'day'))) return 'Bu ay';
  return 'Daha eski';
}
