import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Box, Button, IconButton, Tooltip, Typography } from '@mui/material';
import { ChevronDown, ChevronUp, RefreshCw, ServerCrash } from 'lucide-react';
import dayjs from '@/lib/dayjs';
import { useCevrimici } from '@/lib/useCevrimici';
import { useSunucuDurumu } from '@/app/sunucuDurumu';
import { KortiMascot } from '@/components/korti/KortiMascot';

const ARALIK_SN = 15;

/**
 * "Korteks sunucusuna ulaşılamıyor" yüzen kartı (madde 18, FOG-09). Kart içindeki küçük hata
 * yazısı gözden kaçabildiği için sayfanın üst ortasında görünür; sayfayı kapatmaz. Son veri
 * tarihiyle gösterilmeye devam eder, geri sayımla kendiliğinden yeniden dener, küçültülebilir.
 * Bağlantı gelince "Tekrar bağlandın" deyip kaybolur.
 */
export function SunucuUyarisi() {
  const ulasilamaz = useSunucuDurumu((s) => s.ulasilamaz);
  const geriGeldi = useSunucuDurumu((s) => s.geriGeldi);
  const cevrimici = useCevrimici();
  const qc = useQueryClient();
  const [kalan, setKalan] = useState(ARALIK_SN);
  const [kucuk, setKucuk] = useState(false);
  const [deniyor, setDeniyor] = useState(false);
  const [basariGoster, setBasariGoster] = useState(false);
  const goster = ulasilamaz && cevrimici;

  const dene = async () => {
    setDeniyor(true);
    setKalan(ARALIK_SN);
    try {
      await qc.refetchQueries({ type: 'active' });
    } finally {
      setDeniyor(false);
    }
  };

  useEffect(() => {
    if (!goster) return;
    const t = window.setInterval(() => {
      setKalan((k) => {
        if (k <= 1) {
          void qc.refetchQueries({ type: 'active' });
          return ARALIK_SN;
        }
        return k - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [goster, qc]);

  useEffect(() => {
    if (!geriGeldi) return;
    const ac = window.setTimeout(() => setBasariGoster(true), 0);
    const kapat = window.setTimeout(() => setBasariGoster(false), 3500);
    return () => {
      window.clearTimeout(ac);
      window.clearTimeout(kapat);
    };
  }, [geriGeldi]);

  if (!goster && !basariGoster) return null;

  const son = Math.max(0, ...qc.getQueryCache().getAll().map((q) => q.state.dataUpdatedAt));
  const zaman = son ? (dayjs(son).isSame(dayjs(), 'day') ? `bugün ${dayjs(son).format('HH.mm')}` : dayjs(son).format('D MMMM HH.mm')) : null;

  const kapsayici = {
    position: 'fixed' as const,
    top: { xs: 72, md: 88 },
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 1300,
    maxWidth: 'calc(100vw - 24px)',
    bgcolor: 'cam.acilir',
    backdropFilter: 'blur(20px) saturate(150%)',
    WebkitBackdropFilter: 'blur(20px) saturate(150%)',
    border: 1,
    borderRadius: 4,
    boxShadow: (t: { palette: { cam: { golge: string } } }) => t.palette.cam.golge,
    animation: 'korteksIn .25s cubic-bezier(.2,.8,.2,1)',
    '@keyframes korteksIn': { from: { opacity: 0, transform: 'translate(-50%, -8px)' }, to: { opacity: 1, transform: 'translate(-50%, 0)' } },
    '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
  };

  if (!goster) {
    return (
      <Box role="status" sx={{ ...kapsayici, borderColor: 'success.main', display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1 }}>
        <KortiMascot state="found" size={30} mini decorative />
        <Typography sx={{ fontWeight: 600 }}>Tekrar bağlandın, veriler güncel.</Typography>
      </Box>
    );
  }

  if (kucuk) {
    return (
      <Box role="status" sx={{ ...kapsayici, borderColor: 'warning.main', display: 'flex', alignItems: 'center', gap: 1, pl: 1.5, pr: 0.5, py: 0.5 }}>
        <ServerCrash size={16} aria-hidden />
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          Sunucuya ulaşılamıyor · {kalan} sn
        </Typography>
        <Tooltip title="Genişlet">
          <IconButton size="small" aria-label="Sunucu uyarısını genişlet" onClick={() => setKucuk(false)}>
            <ChevronDown size={16} />
          </IconButton>
        </Tooltip>
      </Box>
    );
  }

  return (
    <Box role="alert" sx={{ ...kapsayici, borderColor: 'warning.main', width: 460, display: 'flex', gap: 1.5, alignItems: 'flex-start', p: 2 }}>
      <Box sx={{ flexShrink: 0 }}>
        <KortiMascot state="worry" size={52} mini decorative />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700 }}>Korteks sunucusuna şu an ulaşılamıyor</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
          {zaman ? `Gösterilen veriler ${zaman} itibarıyla.` : 'Veriler bağlantı gelince yüklenecek.'} {kalan} sn sonra kendiliğinden yeniden denenecek.
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, mt: 1.25 }}>
          <Button size="small" variant="contained" startIcon={<RefreshCw size={15} />} onClick={() => void dene()} loading={deniyor}>
            Tekrar dene
          </Button>
          <Button size="small" onClick={() => setKucuk(true)} startIcon={<ChevronUp size={15} />}>
            Küçült
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
