import { create } from 'zustand';
import type { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';

/**
 * Korteks sunucusuna ulaşılabiliyor mu (madde 18). İnternet varken sunucu cevap vermiyorsa
 * (ağ hatası ya da 502/503/504) "ulaşılamıyor" sayılır; ilk başarılı yanıtta düzelir.
 * İnternet hiç yoksa bunun yerine "Çevrimdışısın" şeridi gösterilir.
 */
export function ulasilamazHatasiMi(err: unknown): boolean {
  if (err instanceof ApiError) return err.status === 502 || err.status === 503 || err.status === 504;
  // fetch bağlantı kuramayınca TypeError fırlatır
  return err instanceof TypeError;
}

interface SunucuDurumu {
  ulasilamaz: boolean;
  /** Sunucu yeniden yanıt verdiği an (kısa "Tekrar bağlandın" bildirimi için) */
  geriGeldi: number | null;
  setUlasilamaz: (v: boolean) => void;
}

export const useSunucuDurumu = create<SunucuDurumu>()((set, get) => ({
  ulasilamaz: false,
  geriGeldi: null,
  setUlasilamaz: (v) => {
    const once = get().ulasilamaz;
    if (v === once) return;
    set({ ulasilamaz: v, geriGeldi: !v && once ? Date.now() : get().geriGeldi });
  },
}));

/** Sorgu önbelleğini izler: ulaşılamaz hatası gelince işaretler, başarılı yanıtta kaldırır. */
export function sunucuyuIzle(qc: QueryClient) {
  return qc.getQueryCache().subscribe((olay) => {
    if (olay.type !== 'updated') return;
    const { action } = olay;
    if (action.type === 'error' && ulasilamazHatasiMi(action.error) && navigator.onLine) useSunucuDurumu.getState().setUlasilamaz(true);
    if (action.type === 'success') useSunucuDurumu.getState().setUlasilamaz(false);
  });
}
