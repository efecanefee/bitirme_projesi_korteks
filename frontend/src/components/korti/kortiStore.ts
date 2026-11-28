import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { SohbetMesaji } from '@/api/types';
import type { KortiState } from './KortiMascot';

interface KortiArayuzState {
  /** Paneldeki Korti kartı küçültüldü mü */
  kartKapali: boolean;
  setKartKapali: (kapali: boolean) => void;
  /** Her sayfada açılan küçük Korti penceresi */
  pencereAcik: boolean;
  /** Pencerede sürmekte olan sohbet; asistan sayfasına taşınınca aynı sohbet açılır */
  pencereSohbetId: number | null;
  /** Pencere açılınca gönderilecek soru (pop-up'lardaki "Korti'ye sor" çipleri) */
  bekleyenSoru: { soru: string; ders_kodu: string | null } | null;
  setPencereAcik: (acik: boolean) => void;
  setPencereSohbetId: (id: number | null) => void;
  korteSor: (soru: string, ders_kodu?: string | null) => void;
  bekleyeniAl: () => { soru: string; ders_kodu: string | null } | null;
}

/**
 * Yalnızca arayüz tercihi tutulur (kişisel veri yok), bu yüzden localStorage'da kalır;
 * sayfa yenilense de kart aynı hâlde açılır.
 */
export const useKortiStore = create<KortiArayuzState>()(
  persist(
    (set, get) => ({
      kartKapali: false,
      setKartKapali: (kartKapali) => set({ kartKapali }),
      pencereAcik: false,
      pencereSohbetId: null,
      bekleyenSoru: null,
      setPencereAcik: (pencereAcik) => set({ pencereAcik }),
      setPencereSohbetId: (pencereSohbetId) => set({ pencereSohbetId }),
      korteSor: (soru, ders_kodu = null) => set({ pencereAcik: true, bekleyenSoru: { soru, ders_kodu } }),
      bekleyeniAl: () => {
        const b = get().bekleyenSoru;
        if (b) set({ bekleyenSoru: null });
        return b;
      },
    }),
    {
      name: 'korteks.korti',
      storage: createJSONStorage(() => localStorage),
      // Yalnızca kart tercihi kalıcıdır; pencere ve sohbet kimliği sayfa yenilenince sıfırlanır
      partialize: (s) => ({ kartKapali: s.kartKapali }),
    },
  ),
);

/**
 * Korti'nin ifadesi asistan yanıtındaki mevcut alanlardan çıkarılır; sözleşmeye yeni alan
 * eklenmez. `niyet=bulunamadi` sınıflandırıcıdan gelir (FG-08), diğer yanıtlar kaynaklıdır.
 */
export function kortiDurumu(mesaj: Pick<SohbetMesaji, 'niyet'> | undefined): KortiState {
  if (!mesaj) return 'idle';
  return mesaj.niyet === 'bulunamadi' ? 'sad' : 'found';
}

/** Asistan sayfasındaki soru kutusuna odaklanma isteği (Korti düğmesinden). */
export const SORU_ODAKLA_OLAYI = 'korteks:soru-odakla';
