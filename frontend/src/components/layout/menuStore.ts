import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface MenuDurumu {
  /** Masaüstünde sol menü simge şeridine küçültüldü mü */
  daraltilmis: boolean;
  degistir: () => void;
  setDaraltilmis: (v: boolean) => void;
}

/** Sol menünün daraltma tercihi; cihazda hatırlanır (Ctrl+B ya da menüdeki ok düğmesi). */
export const useMenuStore = create<MenuDurumu>()(
  persist(
    (set) => ({
      daraltilmis: false,
      degistir: () => set((s) => ({ daraltilmis: !s.daraltilmis })),
      setDaraltilmis: (daraltilmis) => set({ daraltilmis }),
    }),
    { name: 'korteks.menu', storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);

/** Ctrl+B / ⌘B: yazı alanındayken tarayıcının ya da metnin kendi kısayolu korunur. */
export function menuKisayoluMu(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'b') return false;
  const hedef = e.target as HTMLElement | null;
  if (hedef && (hedef.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(hedef.tagName))) return false;
  return true;
}
