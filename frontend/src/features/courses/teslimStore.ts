import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Öğrencinin kendi "teslim ettim" işaretleri. Yalnızca cihazda ve kullanıcıya göre ayrı tutulur;
 * Pusula'ya hiçbir şey gönderilmez (rapor 1.4: kaynak sistemlere veri yazma kapsam dışı).
 */
interface TeslimIsaretleri {
  /** kullanıcı kimliği → işaretlenen ödev kimlikleri */
  isaretler: Record<string, number[]>;
  isaretle: (kullaniciId: number, odevId: number) => void;
  kaldir: (kullaniciId: number, odevId: number) => void;
}

export const useTeslimStore = create<TeslimIsaretleri>()(
  persist(
    (set) => ({
      isaretler: {},
      isaretle: (k, o) =>
        set((s) => {
          const mevcut = s.isaretler[k] ?? [];
          return mevcut.includes(o) ? s : { isaretler: { ...s.isaretler, [k]: [...mevcut, o] } };
        }),
      kaldir: (k, o) =>
        set((s) => ({ isaretler: { ...s.isaretler, [k]: (s.isaretler[k] ?? []).filter((x) => x !== o) } })),
    }),
    { name: 'korteks.teslim-isaretleri', storage: createJSONStorage(() => localStorage) },
  ),
);
