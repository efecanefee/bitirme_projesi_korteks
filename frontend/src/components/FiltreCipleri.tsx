import { Box, Chip, Stack, Typography } from '@mui/material';
import { Check } from 'lucide-react';

export interface FiltreSecenegi {
  deger: string;
  etiket: string;
  sayi?: number;
}

/**
 * Çoklu seçimli filtre çipleri (arayüz planı PR #9). Seçili çip dolu görünür ve tik taşır;
 * renk tek başına bilgi taşımaz (WCAG 1.4.1). Hiçbiri seçili değilse filtre uygulanmaz.
 */
export function FiltreCipleri({
  baslik,
  secenekler,
  secili,
  onChange,
}: {
  baslik: string;
  secenekler: FiltreSecenegi[];
  secili: string[];
  onChange: (yeni: string[]) => void;
}) {
  const id = `filtre-${baslik.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9ğüşıöç]+/g, '-')}`;
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }} role="group" aria-labelledby={id}>
      <Typography id={id} variant="body2" color="text.secondary" sx={{ mr: 0.5 }}>
        {baslik}
      </Typography>
      {secenekler.map((s) => {
        const acik = secili.includes(s.deger);
        return (
          <Chip
            key={s.deger}
            size="small"
            variant={acik ? 'filled' : 'outlined'}
            color={acik ? 'primary' : 'default'}
            icon={acik ? <Check size={14} aria-hidden /> : undefined}
            label={
              <>
                {s.etiket}
                {s.sayi !== undefined && (
                  <Box component="span" sx={{ ml: 0.5, opacity: 0.75, fontVariantNumeric: 'tabular-nums' }}>
                    {s.sayi}
                  </Box>
                )}
              </>
            }
            aria-pressed={acik}
            onClick={() => onChange(acik ? secili.filter((d) => d !== s.deger) : [...secili, s.deger])}
          />
        );
      })}
    </Stack>
  );
}
