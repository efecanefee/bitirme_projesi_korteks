import type { DuyuruKategori } from '@/api/types';

/** Duyuru kategorisinin adı ve rengi (API `kategori` alanı). Renk tek başına bilgi taşımaz; çipte ad yazar. */
export const KATEGORI: Record<DuyuruKategori, { ad: string; renk: string }> = {
  sinav: { ad: 'Sınav', renk: '#E5484D' },
  akademik: { ad: 'Akademik', renk: '#3A7BD5' },
  ders: { ad: 'Ders', renk: '#8E4EC6' },
  etkinlik: { ad: 'Etkinlik', renk: '#12A594' },
  genel: { ad: 'Genel', renk: '#8B8D98' },
};
