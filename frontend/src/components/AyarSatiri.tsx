import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';

/** Ayar satırı: solda başlık ve açıklama, sağda denetim. Ayarlar ve Bildirimler sayfalarında ortak. */
export function AyarSatiri({ baslik, aciklama, id, children }: { baslik: string; aciklama?: string; id: string; children: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', gap: 3, alignItems: { sm: 'center' }, flexDirection: { xs: 'column', sm: 'row' }, py: 2.5, borderTop: 1, borderColor: 'divider', '&:first-of-type': { borderTop: 0, pt: 0 } }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography id={id} sx={{ fontWeight: 600 }}>
          {baslik}
        </Typography>
        {aciklama && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, maxWidth: '60ch' }}>
            {aciklama}
          </Typography>
        )}
      </Box>
      <Box sx={{ flexShrink: 0 }}>{children}</Box>
    </Box>
  );
}
