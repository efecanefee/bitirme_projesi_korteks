import { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, ListItemIcon, Menu, MenuItem, TextField, Typography } from '@mui/material';
import { AlarmClock, CalendarClock } from 'lucide-react';
import dayjs from '@/lib/dayjs';
import { ozelZamanHatasi, type ZamanSecenegi } from './zamanSecenekleri';

interface Props {
  anchor: HTMLElement | null;
  onKapat: () => void;
  baslik: string;
  secenekler: ZamanSecenegi[];
  /** Seçilen an */
  onSec: (zaman: dayjs.Dayjs) => void;
  /** Sınav/ödevde özel zaman etkinlikten önce olmalı */
  etkinlik?: dayjs.Dayjs;
}

/**
 * Hazır zaman seçenekleri + "Tarih ve saat seç…" (ay, gün, saat, dakika). "Sonra hatırlat" ve
 * etkinlik "Hatırlat" düğmeleri aynı seçiciyi kullanır.
 */
export function ZamanSecici({ anchor, onKapat, baslik, secenekler, onSec, etkinlik }: Props) {
  const [ozelAcik, setOzelAcik] = useState(false);
  const yarin = dayjs().add(1, 'day');
  const [tarih, setTarih] = useState(yarin.format('YYYY-MM-DD'));
  const [saat, setSaat] = useState('09:00');
  const [denendi, setDenendi] = useState(false);
  const hata = ozelZamanHatasi(tarih, saat, dayjs(), etkinlik);

  const sec = (z: dayjs.Dayjs) => {
    onSec(z);
    onKapat();
  };

  return (
    <>
      <Menu anchorEl={anchor} open={!!anchor && !ozelAcik} onClose={onKapat} onClick={(e) => e.stopPropagation()} slotProps={{ list: { 'aria-label': baslik } }}>
        <Typography variant="caption" color="text.secondary" sx={{ px: 2, display: 'block', pb: 0.5 }}>
          {baslik}
        </Typography>
        {secenekler.map((s) => (
          <MenuItem key={s.id} onClick={() => sec(s.zaman)}>
            <ListItemIcon>
              <AlarmClock size={16} aria-hidden />
            </ListItemIcon>
            <Box component="span" sx={{ flex: 1 }}>
              {s.etiket}
            </Box>
            <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 2 }}>
              {s.zaman.format('D MMM HH.mm')}
            </Typography>
          </MenuItem>
        ))}
        {secenekler.length > 0 && <Divider />}
        <MenuItem
          onClick={() => {
            setDenendi(false);
            setOzelAcik(true);
          }}
        >
          <ListItemIcon>
            <CalendarClock size={16} aria-hidden />
          </ListItemIcon>
          Tarih ve saat seç…
        </MenuItem>
      </Menu>
      <Dialog
        open={ozelAcik}
        onClose={() => {
          setOzelAcik(false);
          onKapat();
        }}
        onClick={(e) => e.stopPropagation()}
        aria-labelledby="ozel-zaman-baslik"
      >
        <DialogTitle id="ozel-zaman-baslik">{baslik}</DialogTitle>
        <DialogContent sx={{ display: 'flex', gap: 2, pt: '8px !important', flexWrap: 'wrap' }}>
          <TextField
            type="date"
            label="Tarih"
            value={tarih}
            onChange={(e) => setTarih(e.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: dayjs().format('YYYY-MM-DD'), max: etkinlik?.format('YYYY-MM-DD') } }}
          />
          <TextField
            type="time"
            label="Saat"
            value={saat}
            onChange={(e) => setSaat(e.target.value)}
            error={denendi && !!hata}
            helperText={denendi && hata ? hata : ' '}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 60 } }}
          />
          {etkinlik && (
            <Typography variant="body2" color="text.secondary" sx={{ width: '100%' }}>
              Etkinlik: {etkinlik.format('D MMMM dddd HH.mm')}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              setOzelAcik(false);
              onKapat();
            }}
          >
            Vazgeç
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              setDenendi(true);
              if (hata) return;
              setOzelAcik(false);
              sec(dayjs(`${tarih}T${saat}`));
            }}
          >
            Kaydet
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
