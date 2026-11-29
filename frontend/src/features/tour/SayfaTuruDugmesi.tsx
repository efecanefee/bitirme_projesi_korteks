import { Badge, IconButton, Tooltip } from '@mui/material';
import { HelpCircle } from 'lucide-react';
import { useTurStore } from './turStore';
import { TURLAR } from './turlar';

/** Sayfa başlığındaki "?" : o sayfanın 2–3 adımlık turunu başlatır; görülmemişse küçük nokta taşır. */
export function SayfaTuruDugmesi({ tur }: { tur: keyof typeof TURLAR }) {
  const baslat = useTurStore((s) => s.baslat);
  const goruldu = useTurStore((s) => !!s.gorulen[tur]);
  const baslik = TURLAR[tur]?.baslik ?? '';
  return (
    <Tooltip title={`${baslik} sayfasını tanı`}>
      <IconButton
        aria-label={`${baslik} sayfa turunu başlat`}
        onClick={() => baslat(tur)}
        size="small"
        sx={{ border: 1, borderColor: 'divider', color: 'text.secondary', verticalAlign: 'middle' }}
      >
        <Badge variant="dot" color="primary" invisible={goruldu} overlap="circular">
          <HelpCircle size={18} />
        </Badge>
      </IconButton>
    </Tooltip>
  );
}
