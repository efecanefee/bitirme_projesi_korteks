import type { SxProps, Theme } from '@mui/material';

/**
 * Schott İTAM'daki `glass-sweep` / `interactive-glass` desenlerinin Korteks uyarlaması.
 * Üzerine gelince öğenin üstünden çapraz bir ışık geçer. Hareket azaltma açıksa (cihaz ayarı ya da
 * Ayarlar > Hareketi azalt) animasyon çalışmaz; tema bunu genel olarak da kapatır.
 */
export const isikSupurme = (sure = '1.1s', isik?: string): SxProps<Theme> => ({
  position: 'relative',
  overflow: 'hidden',
  isolation: 'isolate',
  '&::after': {
    content: '""',
    position: 'absolute',
    top: 0,
    left: '-180%',
    width: '55%',
    height: '100%',
    background: (t: Theme) => `linear-gradient(to right, transparent 0%, ${isik ?? t.palette.cam.isik} 50%, transparent 100%)`,
    transform: 'skewX(-25deg)',
    pointerEvents: 'none',
    zIndex: 1,
  },
  '&:hover::after, &:focus-visible::after': { animation: `korteksIsik ${sure} ease-out` },
  '@keyframes korteksIsik': { from: { left: '-180%' }, to: { left: '250%' } },
  '@media (prefers-reduced-motion: reduce)': { '&:hover::after, &:focus-visible::after': { animation: 'none' } },
  'html.hareket-azalt &:hover::after, html.hareket-azalt &:focus-visible::after': { animation: 'none' },
});

/** Hover'da kartın hafifçe kalkması (gölgeyle birlikte). */
export const kalkma: SxProps<Theme> = {
  transition: 'transform .25s cubic-bezier(.2,.8,.2,1), box-shadow .25s ease',
  '@media (hover: hover)': {
    '&:hover': { transform: 'translateY(-2px)', boxShadow: (t: Theme) => `${t.palette.cam.golge}, inset 0 1px 0 ${t.palette.cam.kenar}` },
  },
  '@media (prefers-reduced-motion: reduce)': { '&:hover': { transform: 'none' } },
  'html.hareket-azalt &:hover': { transform: 'none' },
};

/** Okunmamış bildirim varken zilin aralıklı sallanması (dikkat çeker, sürekli titremez). */
export const zilSallanma: SxProps<Theme> = {
  display: 'inline-flex',
  transformOrigin: '50% 3px',
  animation: 'korteksZil 2.6s ease-in-out infinite',
  '@keyframes korteksZil': {
    '0%, 62%, 100%': { transform: 'rotate(0deg)' },
    '66%': { transform: 'rotate(16deg)' },
    '72%': { transform: 'rotate(-14deg)' },
    '78%': { transform: 'rotate(10deg)' },
    '84%': { transform: 'rotate(-6deg)' },
    '90%': { transform: 'rotate(2deg)' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
  'html.hareket-azalt &': { animation: 'none' },
};
