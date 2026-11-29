import { Box, Chip } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { Duyuru } from '@/api/types';
import { KATEGORI } from './duyuruKategori';

/** Soldaki şerit duyurunun kategorisinin renginde. */
export function DuyuruSeridi({ d }: { d: Pick<Duyuru, 'kategori'> }) {
  return <Box aria-hidden sx={{ width: 4, alignSelf: 'stretch', borderRadius: 2, flexShrink: 0, bgcolor: (KATEGORI[d.kategori] ?? KATEGORI.genel).renk }} />;
}

/** Kategori çipi; derse özel duyuruda ders kodu da yazar. */
export function DuyuruKapsami({ d }: { d: Pick<Duyuru, 'kategori' | 'ders_kodu'> }) {
  const k = KATEGORI[d.kategori] ?? KATEGORI.genel;
  return (
    <Chip
      size="small"
      label={d.ders_kodu ? `${k.ad} · ${d.ders_kodu}` : k.ad}
      sx={(t) => ({ height: 22, fontSize: 12, fontWeight: 600, bgcolor: alpha(k.renk, t.palette.mode === 'light' ? 0.14 : 0.26), color: 'text.primary', border: 0 })}
    />
  );
}
