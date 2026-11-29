import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface TurDurumu {
  /** Ana tur bir kez bitirildi ya da atlandı mı (bir daha kendiliğinden açılmaz) */
  tamamlandi: boolean;
  /** Açık tur: 'ana' ya da sayfa turu kimliği */
  aktif: string | null;
  acik: boolean;
  adim: number;
  /** Bitirilen sayfa turları (başlıktaki "?" düğmesinde işaret için) */
  gorulen: Record<string, boolean>;
  /** KVKK onay ekranından çıkıldı: ana tur bildirim izni penceresinden sonra açılacak */
  bekliyor: boolean;
  onaydanSonraBaslat: () => void;
  baslat: (tur?: string) => void;
  git: (adim: number) => void;
  kapat: () => void;
}

/** Tanıtım turları durumu; yalnızca arayüz tercihi (kişisel veri yok). */
export const useTurStore = create<TurDurumu>()(
  persist(
    (set, get) => ({
      tamamlandi: false,
      aktif: null,
      acik: false,
      adim: 0,
      gorulen: {},
      bekliyor: false,
      onaydanSonraBaslat: () => set({ bekliyor: true }),
      baslat: (tur = 'ana') => set({ aktif: tur, acik: true, adim: 0, bekliyor: false }),
      git: (adim) => set({ adim }),
      kapat: () => {
        const tur = get().aktif ?? 'ana';
        set((s) => ({
          acik: false,
          adim: 0,
          aktif: null,
          tamamlandi: s.tamamlandi || tur === 'ana',
          gorulen: { ...s.gorulen, [tur]: true },
        }));
      },
    }),
    {
      name: 'korteks.tur',
      storage: createJSONStorage(() => localStorage),
      version: 2,
      migrate: (e) => ({ gorulen: {}, ...(e as object) }),
      partialize: (s) => ({ tamamlandi: s.tamamlandi, gorulen: s.gorulen }),
    },
  ),
);
