import type { Belge } from '@/api/types';

/** Sunucuyla aynı karşılaştırma: boşluklar sadeleştirilmiş başlık (yonetici.py belge_yukle). */
export const baslikAnahtari = (baslik: string) => baslik.split(/\s+/).filter(Boolean).join(' ');

/** Yüklemeden önce: bu başlıkta aktif sürüm var mı, yeni dosya kaçıncı sürüm olur (FG-06). */
export function surumPlani(belgeler: Belge[], baslik: string) {
  const anahtar = baslikAnahtari(baslik);
  const ayni = belgeler.filter((b) => baslikAnahtari(b.baslik) === anahtar);
  return {
    aktif: ayni.find((b) => b.aktif_mi),
    yeniSurum: ayni.reduce((m, b) => Math.max(m, b.surum), 0) + 1,
  };
}

/** Başlık başına tek satır: aktif sürüm, yoksa en yeni sürüm; yanında toplam sürüm sayısı. */
export function guncelSurumler(belgeler: Belge[]): { belge: Belge; surumSayisi: number }[] {
  const gruplar = new Map<string, Belge[]>();
  for (const b of belgeler) {
    const k = baslikAnahtari(b.baslik);
    gruplar.set(k, [...(gruplar.get(k) ?? []), b]);
  }
  return [...gruplar.values()].map((g) => ({
    belge: g.find((b) => b.aktif_mi) ?? g.reduce((a, b) => (b.surum > a.surum ? b : a)),
    surumSayisi: g.length,
  }));
}
