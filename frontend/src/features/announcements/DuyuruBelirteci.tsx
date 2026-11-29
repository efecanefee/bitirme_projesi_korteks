import { Box, Chip } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { Duyuru } from '@/api/types';

/**
 * Duyuru belirteci: soldaki şerit duyurunun geldiği sistemin rengindedir (OBS mavi, Pusula yeşil,
 * PSG mor); derse özel duyuruda ders kodu, genel duyuruda "Genel" çipi. API'de duyuru türü alanı
 * olmadığı için renk şimdilik kaynağa göre; `kategori` alanı gelince türe göre renklendirilecek.
 */
export function DuyuruSeridi({ d }: { d: Pick<Duyuru, 'kaynak_sistem'> }) {
  return <Box aria-hidden sx={{ width: 4, alignSelf: 'stretch', borderRadius: 2, flexShrink: 0, bgcolor: `sistem.${d.kaynak_sistem}` }} />;
}

export function DuyuruKapsami({ d }: { d: Pick<Duyuru, 'kaynak_sistem' | 'ders_kodu'> }) {
  return (
    <Chip
      size="small"
      label={d.ders_kodu ?? 'Genel'}
      sx={(t) => ({
        height: 22,
        fontSize: 12,
        fontWeight: 600,
        bgcolor: alpha(t.palette.sistem[d.kaynak_sistem], t.palette.mode === 'light' ? 0.12 : 0.22),
        color: 'text.primary',
        border: 0,
      })}
    />
  );
}
