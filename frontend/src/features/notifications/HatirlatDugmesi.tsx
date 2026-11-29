import { useState } from 'react';
import { Box, Button, Chip, Stack } from '@mui/material';
import { BellPlus } from 'lucide-react';
import dayjs from '@/lib/dayjs';
import type { Etkinlik } from '@/api/types';
import { useBildirimStore } from './bildirimStore';
import { ZamanSecici } from './ZamanSecici';
import { etkinlikSecenekleri } from './zamanSecenekleri';
import { useSimdi } from './useBildirimler';

/**
 * Sınav ya da ödev için ek hatırlatma: genel kurallara ek olarak seçilen zamanda bildirim gelir
 * (zil ve izinliyse tarayıcı). Yalnızca cihazda tutulur.
 */
export function HatirlatDugmesi({ e }: { e: Etkinlik }) {
  const id = `${e.tur}-${e.id}`;
  const zamanlar = useBildirimStore((s) => s.ozel[id]) ?? [];
  const ekle = useBildirimStore((s) => s.hatirlatmaEkle);
  const sil = useBildirimStore((s) => s.hatirlatmaSil);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const t = dayjs(e.tarih);
  const simdi = useSimdi();
  const gelecek = zamanlar.filter((z) => z > simdi.valueOf());
  return (
    <>
      <Button size="small" variant="outlined" startIcon={<BellPlus size={16} />} aria-haspopup="menu" onClick={(ev) => setAnchor(ev.currentTarget)} disabled={!t.isAfter(simdi)}>
        Hatırlat
      </Button>
      {anchor && <ZamanSecici anchor={anchor} onKapat={() => setAnchor(null)} baslik="Bu etkinliği hatırlat" secenekler={etkinlikSecenekleri(t)} etkinlik={t} onSec={(z) => ekle(id, z.valueOf())} />}
      {gelecek.length > 0 && (
        <Box sx={{ width: '100%' }}>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }} aria-label="Eklediğin hatırlatmalar">
            {gelecek.map((z) => (
              <Chip key={z} size="small" icon={<BellPlus size={14} />} label={dayjs(z).format('D MMM HH.mm')} onDelete={() => sil(id, z)} />
            ))}
          </Stack>
        </Box>
      )}
    </>
  );
}
