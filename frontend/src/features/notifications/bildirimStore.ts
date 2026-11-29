import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface BildirimDurumu {
  /** Bildirim kimliği → okunduğu andaki imza */
  okunan: Record<string, string>;
  /** Bildirim kimliği → kapatıldığı andaki imza; imza değişirse yeniden görünür */
  kapatilan: Record<string, string>;
  /** Bildirim kimliği → erteleme bitişi (ms) */
  ertelenen: Record<string, number>;
  /** Tarayıcı bildirimi olarak gösterilenler (aynı bildirim iki kez gönderilmez) */
  gonderilen: Record<string, string>;
  /** İlk girişteki bildirim izni penceresi gösterildi mi */
  izinSoruldu: boolean;
  okundu: (id: string, imza: string) => void;
  hepsiOkundu: (liste: { id: string; imza: string }[]) => void;
  kapat: (id: string, imza: string) => void;
  /** Bildirimi verilen zamana (ms) kadar gizler */
  ertele: (id: string, bitisMs: number) => void;
  /** Bildirim kimliği → kullanıcının bu etkinlik için eklediği ek hatırlatma zamanları (ms) */
  ozel: Record<string, number[]>;
  hatirlatmaEkle: (id: string, zamanMs: number) => void;
  hatirlatmaSil: (id: string, zamanMs: number) => void;
  gonderildi: (id: string, imza: string) => void;
  setIzinSoruldu: (v: boolean) => void;
  temizle: () => void;
}

const BOS = { okunan: {}, kapatilan: {}, ertelenen: {}, gonderilen: {}, ozel: {} };

/**
 * Yalnızca bildirim kimlikleri ve zamanlar tutulur (içerik yok). Çıkışta silinir.
 */
export const useBildirimStore = create<BildirimDurumu>()(
  persist(
    (set) => ({
      ...BOS,
      izinSoruldu: false,
      okundu: (id, imza) => set((s) => ({ okunan: { ...s.okunan, [id]: imza } })),
      hepsiOkundu: (liste) => set((s) => ({ okunan: { ...s.okunan, ...Object.fromEntries(liste.map((b) => [b.id, b.imza])) } })),
      kapat: (id, imza) => set((s) => ({ kapatilan: { ...s.kapatilan, [id]: imza } })),
      ertele: (id, bitisMs) => set((s) => ({ ertelenen: { ...s.ertelenen, [id]: bitisMs } })),
      hatirlatmaEkle: (id, zamanMs) => set((s) => ({ ozel: { ...s.ozel, [id]: [...new Set([...(s.ozel[id] ?? []), zamanMs])].sort((a, b) => a - b) } })),
      hatirlatmaSil: (id, zamanMs) => set((s) => ({ ozel: { ...s.ozel, [id]: (s.ozel[id] ?? []).filter((z) => z !== zamanMs) } })),
      gonderildi: (id, imza) => set((s) => ({ gonderilen: { ...s.gonderilen, [id]: imza } })),
      setIzinSoruldu: (izinSoruldu) => set({ izinSoruldu }),
      temizle: () => set(BOS),
    }),
    { name: 'korteks.bildirimler', storage: createJSONStorage(() => localStorage), version: 2, migrate: (eski) => ({ ...BOS, ...(eski as object) }) },
  ),
);
