import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import type { TURLAR } from '@/features/tour/turlar';

/** Yönetim sayfalarının ortak üst bölümü: başlık, açıklama ve sağda sayfa aksiyonları. */
export function YonetimBasligi({
  baslik,
  aciklama,
  tur,
  children,
}: {
  baslik: string;
  aciklama: ReactNode;
  /** Başlığın yanındaki "?" düğmesinin başlattığı sayfa turu */
  tur: keyof typeof TURLAR;
  children?: ReactNode;
}) {
  return (
    <Stack
      direction={{ xs: 'column', md: 'row' }}
      spacing={2}
      sx={{ justifyContent: 'space-between', alignItems: { md: 'flex-end' }, mb: 4 }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Typography variant="h1">{baslik}</Typography>
          <SayfaTuruDugmesi tur={tur} />
        </Stack>
        <Typography color="text.secondary" sx={{ mt: 0.75, maxWidth: 760 }}>
          {aciklama}
        </Typography>
      </Box>
      {children && (
        <Stack direction="row" spacing={1.5} sx={{ flexShrink: 0, flexWrap: 'wrap', rowGap: 1 }}>
          {children}
        </Stack>
      )}
    </Stack>
  );
}
