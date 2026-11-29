import { useState, type MouseEvent } from 'react';

/** Pop-up durumu: hangi öğe ve neyin yanında açık. */
export function usePopup<T>() {
  const [durum, setDurum] = useState<{ oge: T; anchor: HTMLElement } | null>(null);
  return {
    oge: durum?.oge ?? null,
    anchor: durum?.anchor ?? null,
    ac: (e: MouseEvent<HTMLElement>, oge: T) => setDurum({ oge, anchor: e.currentTarget }),
    kapat: () => setDurum(null),
  };
}

/** Tıklanabilir satır görünümü: düğme, hover'da hafif zemin; içerik aynen kalır. */
export const tiklanabilirSatir = {
  width: '100%',
  border: 0,
  bgcolor: 'transparent',
  font: 'inherit',
  color: 'inherit',
  textAlign: 'left' as const,
  cursor: 'pointer',
  transition: 'background-color .15s',
  '&:hover': { bgcolor: 'yuzeyIkincil' },
  '&:focus-visible': { outline: 2, outlineStyle: 'solid', outlineColor: 'secondary.main', outlineOffset: -2 },
};
