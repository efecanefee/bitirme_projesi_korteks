import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';

/** Yönetim sayfalarının ortak üst bölümü: başlık, açıklama ve sağda sayfa aksiyonları. */
export function YonetimBasligi({ baslik, aciklama, children }: { baslik: string; aciklama: ReactNode; children?: ReactNode }) {
  return (
    <Stack
      direction={{ xs: 'column', md: 'row' }}
      spacing={2}
      sx={{ justifyContent: 'space-between', alignItems: { md: 'flex-end' }, mb: 4 }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h1">{baslik}</Typography>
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
