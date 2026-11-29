import { createTheme, alpha, type PaletteMode, type Theme } from '@mui/material/styles';
import type { KaynakSistem } from '@/api/types';

/**
 * Korteks tasarım belirteçleri.
 *
 * Marka renkleri seçilen logodan ("01 · Klasik Devre", Atomic renk düzeni) gelir:
 * Atomic Orange vurgu, Ice Cream Blue yüzey, lacivert metin ve menü.
 *
 * Kaynak sistem renkleri tüm uygulamada sabittir: kullanıcı bir rengi gördüğünde
 * verinin hangi sistemden geldiğini öğrenir (FG-04). Pusula eskiden turuncuydu;
 * marka turuncusuyla karışmasın diye teal'e alındı.
 *
 * Erişilebilirlik (WCAG 2.1 AA, rapor Tablo 1): turuncu zemin üstünde metin
 * lacivert yazılır (yaklaşık 5.6:1); beyaz metin turuncu üstünde AA'yı geçmez.
 * Turuncu metin gerektiğinde açık temada `vurguMetin` (#B23A0E, ~6:1) kullanılır.
 */
export const marka = {
  turuncu: '#FF5C23',
  turuncuAcik: '#FF7A45',
  turuncuKoyu: '#E2400C',
  buz: '#C8F3FF',
  lacivert: '#0B1B2B',
} as const;

interface MenuRenkleri {
  zemin: string;
  kenar: string;
  metin: string;
  metinIkincil: string;
  baslik: string;
  rozet: string;
  kart: string;
}

/** Glass yüzeyler (Schott İTAM'daki glass-panel deseninin Korteks uyarlaması) */
export interface CamRenkleri {
  /** Yarı saydam yüzey */
  yuzey: string;
  /** Açılır pencereler için biraz daha opak yüzey */
  acilir: string;
  /** Üstten vuran ince ışık kenarı */
  kenar: string;
  /** Hover'da geçen ışık süpürmesi */
  isik: string;
  /** Sayfanın arkasındaki yumuşak renk alanları */
  zemin: string;
  /** Hover'da kalkan kartın gölgesi */
  golge: string;
}

interface Belirtecler {
  zemin: string;
  yuzey: string;
  yuzeyIkincil: string;
  cizgi: string;
  metin: string;
  metinIkincil: string;
  secili: string;
  vurguZemin: string;
  vurguMetin: string;
  tehlike: string;
  uyari: string;
  basari: string;
  basariZemin: string;
  sistem: Record<KaynakSistem, string>;
  menu: MenuRenkleri;
  cam: CamRenkleri;
}

const acik: Belirtecler = {
  zemin: '#F4FBFD',
  yuzey: '#FFFFFF',
  yuzeyIkincil: '#F4FBFD',
  cizgi: '#D6EAF1',
  metin: marka.lacivert,
  metinIkincil: '#3E5366',
  secili: '#E6F7FC',
  vurguZemin: '#FFF1EB',
  vurguMetin: '#B23A0E',
  tehlike: '#C62828',
  uyari: '#B23A0E',
  basari: '#17794E',
  basariZemin: '#E3F7EE',
  sistem: { OBS: '#3A7BD5', PUSULA: '#14A38B', PSG: '#8B5CF6' },
  menu: {
    zemin: marka.lacivert,
    kenar: marka.lacivert,
    metin: marka.buz,
    metinIkincil: '#9FBFCF',
    baslik: '#6F8FA3',
    rozet: '#1E3A52',
    kart: '#12293F',
  },
  cam: {
    yuzey: 'rgba(255, 255, 255, 0.74)',
    acilir: 'rgba(255, 255, 255, 0.9)',
    kenar: 'rgba(255, 255, 255, 0.9)',
    isik: 'rgba(255, 255, 255, 0.75)',
    zemin:
      'radial-gradient(900px 520px at 100% 0%, rgba(255, 92, 35, 0.10), transparent 60%), radial-gradient(800px 600px at 0% 100%, rgba(200, 243, 255, 0.85), transparent 65%), linear-gradient(160deg, #F4FBFD 0%, #EEF9FC 55%, #FFF6F1 100%)',
    golge: '0 12px 30px rgba(11, 27, 43, 0.10)',
  },
};

const koyu: Belirtecler = {
  zemin: marka.lacivert,
  yuzey: '#0F2234',
  yuzeyIkincil: '#10263A',
  cizgi: '#1E3A52',
  metin: '#EAF8FD',
  metinIkincil: '#9FBFCF',
  secili: '#12324A',
  vurguZemin: '#3A1E14',
  vurguMetin: '#FF9E7A',
  tehlike: '#FF8A80',
  uyari: '#FF9E7A',
  basari: '#5FD8A0',
  basariZemin: '#0E3B2A',
  sistem: { OBS: '#6AA5F0', PUSULA: '#3CCBB0', PSG: '#A98BFA' },
  menu: {
    zemin: '#06111C',
    kenar: '#1E3A52',
    metin: marka.buz,
    metinIkincil: '#9FBFCF',
    baslik: '#6F8FA3',
    rozet: '#1E3A52',
    kart: '#0F2234',
  },
  cam: {
    yuzey: 'rgba(15, 34, 52, 0.72)',
    acilir: 'rgba(15, 34, 52, 0.92)',
    kenar: 'rgba(234, 248, 253, 0.10)',
    isik: 'rgba(200, 243, 255, 0.14)',
    zemin:
      'radial-gradient(900px 520px at 100% 0%, rgba(255, 92, 35, 0.12), transparent 60%), radial-gradient(800px 600px at 0% 100%, rgba(58, 123, 213, 0.16), transparent 65%), linear-gradient(160deg, #0B1B2B 0%, #0A1826 100%)',
    golge: '0 12px 30px rgba(0, 0, 0, 0.35)',
  },
};

export const belirtecler: Record<PaletteMode, Belirtecler> = { light: acik, dark: koyu };

declare module '@mui/material/styles' {
  interface Palette {
    sistem: Record<KaynakSistem, string>;
    cizgi: string;
    secili: string;
    yuzeyIkincil: string;
    vurguZemin: string;
    vurguMetin: string;
    basariZemin: string;
    menu: MenuRenkleri;
    cam: CamRenkleri;
  }
  interface PaletteOptions {
    sistem?: Record<KaynakSistem, string>;
    cizgi?: string;
    secili?: string;
    yuzeyIkincil?: string;
    vurguZemin?: string;
    vurguMetin?: string;
    basariZemin?: string;
    menu?: MenuRenkleri;
    cam?: CamRenkleri;
  }
  interface TypographyVariants {
    sayi: React.CSSProperties;
  }
  interface TypographyVariantsOptions {
    sayi?: React.CSSProperties;
  }
}

declare module '@mui/material/Typography' {
  interface TypographyPropsVariantOverrides {
    sayi: true;
  }
}

const BASLIK_FONTU = '"Space Grotesk", "IBM Plex Sans", system-ui, sans-serif';

export interface TemaSecenekleri {
  /** Yüksek kontrast: ikincil metin birincil metinle aynı, çizgiler belirgin */
  kontrast?: boolean;
}

const KONTRAST_CIZGI: Record<PaletteMode, string> = { light: '#6B8597', dark: '#5C7F99' };

export function createAppTheme(mode: PaletteMode, { kontrast = false }: TemaSecenekleri = {}): Theme {
  const temel = belirtecler[mode];
  // Yüksek kontrastta cam yüzeyler opaklaşır ve arka plan düzleşir (okunurluk önce gelir)
  const t: Belirtecler = kontrast
    ? { ...temel, metinIkincil: temel.metin, cizgi: KONTRAST_CIZGI[mode], cam: { ...temel.cam, yuzey: temel.yuzey, acilir: temel.yuzey, zemin: temel.zemin, isik: 'transparent' } }
    : temel;
  return createTheme({
    palette: {
      mode,
      primary: { main: marka.turuncu, light: marka.turuncuAcik, dark: marka.turuncuKoyu, contrastText: marka.lacivert },
      secondary: { main: mode === 'light' ? marka.lacivert : marka.buz, contrastText: mode === 'light' ? '#FFFFFF' : marka.lacivert },
      error: { main: t.tehlike },
      warning: { main: t.uyari },
      success: { main: t.basari },
      info: { main: t.sistem.OBS },
      background: { default: t.zemin, paper: t.yuzey },
      text: { primary: t.metin, secondary: t.metinIkincil },
      divider: t.cizgi,
      sistem: t.sistem,
      cizgi: t.cizgi,
      secili: t.secili,
      yuzeyIkincil: t.yuzeyIkincil,
      vurguZemin: t.vurguZemin,
      vurguMetin: t.vurguMetin,
      basariZemin: t.basariZemin,
      menu: t.menu,
      cam: t.cam,
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
      h1: { fontFamily: BASLIK_FONTU, fontSize: '1.875rem', fontWeight: 700, lineHeight: 1.2, letterSpacing: '-0.02em' },
      h2: { fontFamily: BASLIK_FONTU, fontSize: '1.25rem', fontWeight: 700, lineHeight: 1.3, letterSpacing: '-0.01em' },
      h3: { fontFamily: BASLIK_FONTU, fontSize: '1.0625rem', fontWeight: 700, lineHeight: 1.35 },
      sayi: { fontFamily: BASLIK_FONTU, fontWeight: 700, fontVariantNumeric: 'tabular-nums' },
      body1: { fontSize: '0.9375rem', lineHeight: 1.55 },
      body2: { fontSize: '0.875rem', lineHeight: 1.5 },
      caption: { fontSize: '0.8125rem', lineHeight: 1.4 },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          html: { colorScheme: mode },
          body: { WebkitFontSmoothing: 'antialiased' },
          ':focus-visible': { outline: `2px solid ${mode === 'light' ? marka.lacivert : marka.buz}`, outlineOffset: 2 },
          '@media (prefers-reduced-motion: reduce)': {
            '*, *::before, *::after': { animationDuration: '0.01ms !important', transitionDuration: '0.01ms !important' },
          },
          // Ayarlar'dan "Hareketi azalt" açılınca cihaz ayarından bağımsız olarak uygulanır
          'html.hareket-azalt *, html.hareket-azalt *::before, html.hareket-azalt *::after': {
            animationDuration: '0.01ms !important',
            animationIterationCount: '1 !important',
            transitionDuration: '0.01ms !important',
            scrollBehavior: 'auto !important',
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: 'none' },
          // Kartlar cam yüzey: yarı saydam zemin + arka planı bulanıklaştırma + üstte ince ışık kenarı
          outlined: {
            borderColor: t.cizgi,
            backgroundColor: t.cam.yuzey,
            backdropFilter: 'blur(16px) saturate(140%)',
            WebkitBackdropFilter: 'blur(16px) saturate(140%)',
            boxShadow: `inset 0 1px 0 ${t.cam.kenar}`,
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: 10, paddingInline: 16, minHeight: 40 },
          outlined: { borderColor: t.cizgi, color: t.metin, backgroundColor: t.yuzey, '&:hover': { borderColor: t.metinIkincil, backgroundColor: t.yuzeyIkincil } },
          text: { color: t.metin },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { color: t.metin } },
      },
      MuiLink: {
        defaultProps: { color: 'inherit' },
        styleOverrides: {
          root: { fontWeight: 600, textDecorationColor: alpha(marka.turuncu, 0.7), '&:hover': { textDecorationColor: marka.turuncu } },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { borderRadius: 8, fontWeight: 500 },
          outlined: { borderColor: t.cizgi, backgroundColor: t.yuzey },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: { textTransform: 'none', fontWeight: 500, fontSize: '0.9375rem', minHeight: 48, '&.Mui-selected': { color: t.metin, fontWeight: 600 } },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: { color: t.metinIkincil, fontWeight: 500, fontSize: '0.8125rem' },
          root: { borderColor: t.cizgi },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: t.yuzey,
            '& fieldset': { borderColor: t.cizgi },
            '&:hover fieldset': { borderColor: t.metinIkincil },
          },
        },
      },
      MuiInputLabel: {
        // Odaktaki etiket turuncu olursa küçük metin AA'yı geçmez; kenarlık turuncu kalır
        styleOverrides: { root: { '&.Mui-focused': { color: t.metin } } },
      },
      MuiFormLabel: {
        styleOverrides: { root: { '&.Mui-focused': { color: t.metin } } },
      },
      MuiLinearProgress: {
        styleOverrides: { root: { height: 6, borderRadius: 3, backgroundColor: alpha(t.metin, 0.08) }, bar: { borderRadius: 3 } },
      },
      MuiAlert: {
        styleOverrides: { outlined: { backgroundColor: t.yuzey } },
      },
      MuiMenu: {
        styleOverrides: { paper: { border: `1px solid ${t.cizgi}` } },
      },
      // Açılır menüler, balonlar ve pencereler daha opak cam: içerik her zaman okunur kalır
      MuiPopover: {
        styleOverrides: {
          paper: { backgroundColor: t.cam.acilir, backdropFilter: 'blur(20px) saturate(150%)', WebkitBackdropFilter: 'blur(20px) saturate(150%)', boxShadow: t.cam.golge },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: { backgroundColor: t.cam.acilir, backdropFilter: 'blur(20px) saturate(150%)', WebkitBackdropFilter: 'blur(20px) saturate(150%)' },
        },
      },
      MuiTooltip: { defaultProps: { arrow: true } },
    },
  });
}

/** Testler ve tema bağlamı dışında kullanılan varsayılan (açık) tema. */
export const theme = createAppTheme('light');
