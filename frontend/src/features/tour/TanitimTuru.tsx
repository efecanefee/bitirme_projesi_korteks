import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  Box,
  Button,
  IconButton,
  LinearProgress,
  Paper,
  Portal,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { X } from 'lucide-react';
import { KortiMascot } from '@/components/korti/KortiMascot';
import { useBildirimStore } from '@/features/notifications/bildirimStore';
import { izinPenceresiGerekli } from '@/features/notifications/tarayiciBildirimi';
import { useCalismaStore } from '@/features/study/calismaStore';
import { useTurStore } from './turStore';
import { TURLAR, type TurAdimi } from './turlar';

const KART_GENISLIK = 360;
const BOSLUK = 12;

interface Konum {
  hedef: DOMRect | null;
  /** Kartın ölçülen yüksekliği (yerleşim için) */
  yukseklik: number;
}

function gorunurHedef(secici: string | null): HTMLElement | null {
  if (!secici) return null;
  const el = Array.from(document.querySelectorAll<HTMLElement>(secici)).find(
    (e) => e.getClientRects().length > 0 && e.offsetParent !== null,
  );
  return el ?? null;
}

/**
 * Spot ışıklı tanıtım turu (FOG-08). Ana tur ilk girişte bir kez açılır; sayfa turları başlıktaki "?"
 * ile. Hedef öğe oyulur, gerisi kararır; Korti balonu öğeyi anlatır ve vurgu adımdan adıma kayar.
 * Klavye: ← → ve Esc. Görünmeyen hedefin adımı atlanır (örn. mobilde menü), cihaza özel adımlar
 * yalnızca o cihazda gösterilir. Hareket azaltma açıksa geçişler animasyonsuzdur.
 */
/** kendiligindenBaslat=false: yalnızca "?" ile başlatılan sayfa turları (yönetim paneli). */
export function TanitimTuru({ kendiligindenBaslat = true }: { kendiligindenBaslat?: boolean } = {}) {
  const { pathname } = useLocation();
  const theme = useTheme();
  const mobil = useMediaQuery(theme.breakpoints.down('md'));
  const { acik, adim, tamamlandi, aktif, baslat, git, kapat } = useTurStore();
  const tur = TURLAR[aktif ?? 'ana'] ?? TURLAR.ana!;
  // Cihaza uymayan ve hedefi görünmeyen adımlar çıkarılır (tur açıldığında bir kez hesaplanır)
  const [ADIMLAR, setAdimlar] = useState<TurAdimi[]>(tur.adimlar);
  useLayoutEffect(() => {
    if (!acik) return;
    const t = window.setTimeout(
      () =>
        setAdimlar(
          tur.adimlar.filter(
            (x) =>
              (!x.cihaz || (x.cihaz === 'mobil') === mobil) &&
              (!x.gorunmezseAtla || gorunurHedef(x.hedef)),
          ),
        ),
      0,
    );
    return () => window.clearTimeout(t);
  }, [acik, tur, mobil]);
  const izinSoruldu = useBildirimStore((s) => s.izinSoruldu);
  const calisma = useCalismaStore((s) => s.aktif);
  const kartRef = useRef<HTMLDivElement>(null);
  const [konum, setKonum] = useState<Konum>({ hedef: null, yukseklik: 260 });

  // Her KVKK onayından sonra (ve hiç görülmediyse ilk girişte) bildirim izni penceresinden sonra
  // kendiliğinden başlar; ana tur panelde gezdiği için önce panele geçilir. Kullanıcı çalışmasında açılmaz.
  const bekliyor = useTurStore((s) => s.bekliyor);
  const navigate = useNavigate();
  useEffect(() => {
    if (!kendiligindenBaslat) return;
    if ((bekliyor || !tamamlandi) && !acik && !calisma && !izinPenceresiGerekli(izinSoruldu)) {
      if (pathname !== '/') {
        if (bekliyor) navigate('/');
        return;
      }
      const t = window.setTimeout(() => baslat('ana'), 800);
      return () => window.clearTimeout(t);
    }
  }, [kendiligindenBaslat, bekliyor, tamamlandi, acik, calisma, pathname, izinSoruldu, baslat, navigate]);

  const olc = useCallback(() => {
    const el = gorunurHedef(ADIMLAR[adim]?.hedef ?? null);
    setKonum({ hedef: el ? el.getBoundingClientRect() : null, yukseklik: kartRef.current?.offsetHeight ?? 260 });
  }, [adim, ADIMLAR]);

  useLayoutEffect(() => {
    if (!acik) return;
    const el = gorunurHedef(ADIMLAR[adim]?.hedef ?? null);
    el?.scrollIntoView({ block: 'center', behavior: 'auto' });
    const t = window.setTimeout(olc, 60);
    window.addEventListener('resize', olc);
    window.addEventListener('scroll', olc, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', olc);
      window.removeEventListener('scroll', olc, true);
    };
  }, [acik, adim, olc, ADIMLAR]);

  useEffect(() => {
    if (acik) kartRef.current?.focus();
  }, [acik, adim]);

  // Klavye: ← → adımlar, Esc çıkış (odak nerede olursa olsun)
  useEffect(() => {
    if (!acik) return;
    const tus = (e: KeyboardEvent) => {
      const { adim: n } = useTurStore.getState();
      if (e.key === 'Escape') kapat();
      else if (e.key === 'ArrowRight') {
        if (n < ADIMLAR.length - 1) git(n + 1);
        else kapat();
      }
      else if (e.key === 'ArrowLeft' && n > 0) git(n - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', tus);
    return () => window.removeEventListener('keydown', tus);
  }, [acik, ADIMLAR.length, git, kapat]);

  if (!acik) return null;
  const a = ADIMLAR[Math.min(adim, ADIMLAR.length - 1)];
  if (!a) return null;
  const son = adim === ADIMLAR.length - 1;
  const r = konum.hedef;

  // Kart hedefin altına, sığmazsa üstüne yerleşir; yatayda ekranda kalır
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const genislik = Math.min(KART_GENISLIK, vw - 24);
  let kartStil: React.CSSProperties;
  if (r) {
    const sol = Math.min(Math.max(12, r.left + r.width / 2 - genislik / 2), vw - genislik - 12);
    const { yukseklik } = konum;
    if (r.bottom + BOSLUK + yukseklik < vh) kartStil = { top: r.bottom + BOSLUK, left: sol };
    else if (r.top - BOSLUK - yukseklik > 0) kartStil = { bottom: vh - r.top + BOSLUK, left: sol };
    // Hedef ekranı kaplıyorsa kart hedefin üstünde, ekranın altında durur
    else kartStil = { bottom: 24, left: sol };
  } else {
    kartStil = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  }

  return (
    <Portal>
      <Box sx={{ position: 'fixed', inset: 0, zIndex: 1500 }}>
        {/* Karartma: hedef varsa çevresi boş bırakılır */}
        {r ? (
          <Box
            aria-hidden
            sx={{
              position: 'fixed',
              top: r.top - 6,
              left: r.left - 6,
              width: r.width + 12,
              height: r.height + 12,
              borderRadius: 3,
              boxShadow: '0 0 0 9999px rgba(11, 27, 43, 0.62)',
              outline: '3px solid',
              outlineColor: 'primary.main',
              transition:
                'top .45s cubic-bezier(.2,.8,.2,1), left .45s cubic-bezier(.2,.8,.2,1), width .45s cubic-bezier(.2,.8,.2,1), height .45s cubic-bezier(.2,.8,.2,1)',
              pointerEvents: 'none',
              animation: 'korteksSpot 2s ease-in-out infinite',
              '@keyframes korteksSpot': {
                '0%, 100%': { outlineOffset: 0 },
                '50%': { outlineOffset: 4 },
              },
              '@media (prefers-reduced-motion: reduce)': { transition: 'none', animation: 'none' },
            }}
          />
        ) : (
          <Box
            aria-hidden
            sx={{ position: 'fixed', inset: 0, bgcolor: 'rgba(11, 27, 43, 0.62)' }}
          />
        )}
        <Paper
          ref={kartRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tur-baslik"
          aria-describedby="tur-metin"
          elevation={12}
          sx={{
            position: 'fixed',
            width: genislik,
            borderRadius: 3,
            p: 2.5,
            pt: 3,
            outline: 'none',
            overflow: 'hidden',
            transition:
              'top .45s cubic-bezier(.2,.8,.2,1), left .45s cubic-bezier(.2,.8,.2,1), bottom .45s cubic-bezier(.2,.8,.2,1)',
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            ...kartStil,
          }}
        >
          <LinearProgress
            variant="determinate"
            value={((adim + 1) / ADIMLAR.length) * 100}
            aria-hidden
            sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4 }}
          />
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
            <Box sx={{ flexShrink: 0, mt: -0.5 }}>
              <KortiMascot state={a.korti} size={64} decorative />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {aktif && aktif !== 'ana' ? `${tur.baslik} · ` : ''}Adım {adim + 1} /{' '}
                {ADIMLAR.length}
              </Typography>
              <Typography id="tur-baslik" variant="h2" sx={{ fontSize: '1.0625rem', mt: 0.25 }}>
                {a.baslik}
              </Typography>
            </Box>
            <IconButton
              aria-label="Turu kapat"
              size="small"
              onClick={kapat}
              sx={{ mt: -0.5, mr: -0.5 }}
            >
              <X size={18} />
            </IconButton>
          </Stack>
          <Typography id="tur-metin" variant="body2" sx={{ mt: 1.5 }}>
            {a.metin}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: { xs: 'none', md: 'block' }, mt: 1 }}
          >
            ← → ile gez, Esc ile çık
          </Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 2, alignItems: 'center' }}>
            <Box sx={{ display: 'flex', gap: 0.5, flex: 1, minWidth: 0, flexWrap: 'wrap' }} aria-hidden>
              {ADIMLAR.map((_, i) => (
                <Box
                  key={i}
                  sx={{
                    width: i === adim ? 18 : 7,
                    height: 7,
                    borderRadius: 4,
                    bgcolor: i === adim ? 'primary.main' : 'divider',
                    transition: 'width .2s',
                  }}
                />
              ))}
            </Box>
            <Button size="small" color="inherit" onClick={kapat} sx={{ whiteSpace: 'nowrap', minWidth: 0 }}>
              Turu atla
            </Button>
            {adim > 0 && (
              <Button size="small" variant="outlined" onClick={() => git(adim - 1)}>
                Geri
              </Button>
            )}
            <Button
              size="small"
              variant="contained"
              onClick={() => (son ? kapat() : git(adim + 1))}
            >
              {son ? 'Bitir' : 'İleri'}
            </Button>
          </Stack>
        </Paper>
      </Box>
    </Portal>
  );
}
