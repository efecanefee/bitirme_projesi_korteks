import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Badge, Box, Button, IconButton, Popover, Tooltip, Typography } from '@mui/material';
import { Bell, BellRing, CheckCheck } from 'lucide-react';
import { useBildirimler } from './useBildirimler';
import { useBildirimStore } from './bildirimStore';
import { BildirimSatiri } from './BildirimOgesi';
import type { Bildirim } from './bildirimUret';
import { izinDurumu, izinIste, tarayiciDestekliyor } from './tarayiciBildirimi';
import { useAyarlar } from '@/app/ayarlar';
import { EmptyState } from '@/components/states';
import { zilSallanma } from '@/app/efektler';

const MENUDE_EN_FAZLA = 6;

function TarayiciBildirimiSatiri() {
  const acik = useAyarlar((s) => s.tarayiciBildirimi);
  const setAcik = useAyarlar((s) => s.setTarayiciBildirimi);
  const [durum, setDurum] = useState(izinDurumu);
  if (!tarayiciDestekliyor() || (acik && durum === 'granted')) return null;
  if (durum === 'denied') {
    return (
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, py: 1.25, borderTop: 1, borderColor: 'divider' }}>
        Tarayıcı bildirimleri engellenmiş. Açmak için tarayıcının site ayarlarından Korteks'e izin ver.
      </Typography>
    );
  }
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.25, borderTop: 1, borderColor: 'divider', bgcolor: 'yuzeyIkincil' }}>
      <BellRing size={18} aria-hidden />
      <Typography variant="body2" sx={{ flex: 1 }}>
        Sınav ve ödevleri tarayıcı bildirimiyle de hatırlatayım mı?
      </Typography>
      <Button
        size="small"
        variant="outlined"
        onClick={async () => {
          const sonuc = await izinIste();
          setDurum(sonuc);
          setAcik(sonuc === 'granted');
        }}
      >
        Aç
      </Button>
    </Box>
  );
}

/** Üst bardaki zil (FG-13). İTAM'daki zil + rozet + "Tümünü gör" deseninin Korteks uyarlaması. */
export function BildirimZili() {
  const navigate = useNavigate();
  const { tumu, okunmamis } = useBildirimler();
  const okundu = useBildirimStore((s) => s.okundu);
  const hepsiOkundu = useBildirimStore((s) => s.hepsiOkundu);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [duyuru, setDuyuru] = useState('');
  const onceki = useRef(okunmamis);

  // Yeni bildirim gelince ekran okuyucuya bir kez duyurulur
  useEffect(() => {
    if (okunmamis > onceki.current) setDuyuru(`${okunmamis} okunmamış bildirimin var`);
    onceki.current = okunmamis;
  }, [okunmamis]);

  const ac = (b: Bildirim) => {
    okundu(b.id, b.imza);
    setAnchor(null);
    navigate(b.hedef);
  };

  return (
    <>
      <Tooltip title="Bildirimler">
        <IconButton
          aria-label={okunmamis ? `Bildirimler, ${okunmamis} okunmamış` : 'Bildirimler'}
          aria-haspopup="dialog"
          aria-expanded={!!anchor}
          onClick={(e) => setAnchor(e.currentTarget)}
          data-tur="bildirimler"
          sx={{ border: 1, borderColor: 'divider', width: 44, height: 44 }}
        >
          <Badge
            badgeContent={okunmamis}
            max={99}
            color="primary"
            overlap="circular"
            sx={{
              '& .MuiBadge-badge': {
                fontWeight: 700,
                animation: okunmamis ? 'korteksRozet 2.4s ease-in-out 3' : 'none',
                '@keyframes korteksRozet': { '0%, 100%': { boxShadow: '0 0 0 0 rgba(255, 92, 35, 0.55)' }, '50%': { boxShadow: '0 0 0 6px rgba(255, 92, 35, 0)' } },
                '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
              },
            }}
          >
            {/* Okunmamış bildirim varken zil aralıklı sallanır */}
            <Box component="span" data-testid="zil-simgesi" data-sallaniyor={okunmamis > 0 || undefined} sx={okunmamis > 0 ? zilSallanma : { display: 'inline-flex' }}>
              <Bell size={20} strokeWidth={1.75} />
            </Box>
          </Badge>
        </IconButton>
      </Tooltip>
      <Box className="sr-only" role="status" aria-live="polite">
        {duyuru}
      </Box>

      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 'min(420px, calc(100vw - 24px))', mt: 1, borderRadius: 3, overflow: 'hidden' }, role: 'dialog', 'aria-label': 'Bildirimler' } as object }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', px: 2, py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
          <Typography variant="h2" component="h2" sx={{ fontSize: '1rem', flex: 1 }}>
            Bildirimler
          </Typography>
          {okunmamis > 0 && (
            <Button size="small" startIcon={<CheckCheck size={16} />} onClick={() => hepsiOkundu(tumu)}>
              Tümünü okundu say
            </Button>
          )}
        </Box>
        {tumu.length === 0 ? (
          <EmptyState title="Her şey yolunda">Yaklaşan sınav, ödev veya devam uyarın yok.</EmptyState>
        ) : (
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, maxHeight: 420, overflowY: 'auto' }}>
            {tumu.slice(0, MENUDE_EN_FAZLA).map((b) => (
              <BildirimSatiri key={b.id} b={b} okundu={b.okundu} onAc={ac} />
            ))}
          </Box>
        )}
        <TarayiciBildirimiSatiri />
        {tumu.length > 0 && (
          <Button
            fullWidth
            onClick={() => {
              setAnchor(null);
              navigate('/bildirimler');
            }}
            sx={{ borderRadius: 0, borderTop: 1, borderColor: 'divider', py: 1.25 }}
          >
            Tümünü gör ({tumu.length})
          </Button>
        )}
      </Popover>
    </>
  );
}
