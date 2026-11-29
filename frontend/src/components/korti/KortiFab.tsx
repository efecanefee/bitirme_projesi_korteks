import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { useLocation } from 'react-router';
import { Box, ButtonBase, Tooltip } from '@mui/material';
import { useBildirimler } from '@/features/notifications/useBildirimler';
import { KortiMascot } from './KortiMascot';
import { useHareketAzaltildi } from './kortiKancalari';
import { KortiPencere } from './KortiPencere';
import { KortiOrtami } from './KortiOrtami';
import { SORU_ODAKLA_OLAYI, useKortiStore } from './kortiStore';

const BOYUT = 68;
const KENAR = 8;
const SURUKLEME_ESIGI = 6;
const KAPANIS_MS = 240;

/** Düğmenin varsayılan yerinden kaydırılmış konumu; ekran dışına taşmaması için sınırlanır. */
function sinirla(x: number, y: number, el: HTMLElement | null) {
  if (!el) return { x, y };
  const r = el.getBoundingClientRect();
  const solX = r.left - x;
  const ustY = r.top - y;
  const minX = KENAR - solX;
  const maxX = window.innerWidth - BOYUT - KENAR - solX;
  const minY = KENAR - ustY;
  const maxY = window.innerHeight - BOYUT - KENAR - ustY;
  return { x: Math.min(maxX, Math.max(minX, x)), y: Math.min(maxY, Math.max(minY, y)) };
}

/**
 * Sağ altta duran yuvarlak Korti düğmesi ve her sayfada açılan küçük Korti penceresi.
 * Panelde Korti kartı açıkken düğme gizlenir (kart zaten oradadır); kapalıyken kartı açar.
 * Asistan sayfasında soru kutusuna odaklar; diğer sayfalarda pencereyi açıp kapatır.
 * Düğme sürüklenip bırakılabilir (yeri hatırlanır, Korti jöle gibi toparlanır); yeni bildirim
 * gelince Korti düğmenin kenarından kafasını çıkarıp bakar.
 */
export function KortiFab() {
  const { pathname } = useLocation();
  const kartKapali = useKortiStore((s) => s.kartKapali);
  const setKartKapali = useKortiStore((s) => s.setKartKapali);
  const pencereAcik = useKortiStore((s) => s.pencereAcik);
  const setPencereAcik = useKortiStore((s) => s.setPencereAcik);
  const fabKonum = useKortiStore((s) => s.fabKonum);
  const setFabKonum = useKortiStore((s) => s.setFabKonum);
  const azalt = useHareketAzaltildi();
  const { okunmamis } = useBildirimler();
  const dugmeRef = useRef<HTMLButtonElement>(null);
  const [kapaniyor, setKapaniyor] = useState(false);
  const [jole, setJole] = useState(0);
  const [bakiyor, setBakiyor] = useState(false);
  const [surukle, setSurukle] = useState<{ x: number; y: number; egim: number } | null>(null);
  const baslangic = useRef<{ px: number; py: number; ox: number; oy: number; sonX: number; sonT: number; tasindi: boolean } | null>(null);
  const tiklamaYut = useRef(false);
  const oncekiOkunmamis = useRef<number | null>(null);
  const zamanlayicilar = useRef<number[]>([]);
  const zamanla = (fn: () => void, ms: number) => {
    zamanlayicilar.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => zamanlayicilar.current.forEach((t) => window.clearTimeout(t)), []);

  const panel = pathname === '/';
  const asistan = pathname.startsWith('/asistan');

  // Asistan sayfasına geçilince pencere kapanır; sohbet orada sürer
  useEffect(() => {
    if (asistan && pencereAcik) setPencereAcik(false);
  }, [asistan, pencereAcik, setPencereAcik]);

  // Yeni bildirim: Korti kenardan bakar (ilk yüklemede değil)
  useEffect(() => {
    const once = oncekiOkunmamis.current;
    oncekiOkunmamis.current = okunmamis;
    if (once === null || okunmamis <= once || azalt) return;
    setBakiyor(true);
    const t = window.setTimeout(() => setBakiyor(false), 2450);
    return () => window.clearTimeout(t);
  }, [okunmamis, azalt]);

  // Pencere boyutu değişince düğme ekranda kalsın
  useEffect(() => {
    if (!fabKonum) return;
    const uydur = () => {
      const s = sinirla(fabKonum.x, fabKonum.y, dugmeRef.current);
      if (s.x !== fabKonum.x || s.y !== fabKonum.y) setFabKonum(s);
    };
    window.addEventListener('resize', uydur);
    return () => window.removeEventListener('resize', uydur);
  }, [fabKonum, setFabKonum]);

  const kapat = () => {
    if (azalt) {
      setPencereAcik(false);
    } else {
      setKapaniyor(true);
      zamanla(() => {
        setKapaniyor(false);
        setPencereAcik(false);
        setJole((n) => n + 1);
      }, KAPANIS_MS);
    }
    zamanla(() => dugmeRef.current?.focus(), azalt ? 0 : KAPANIS_MS);
  };

  const dugmeGizli = panel && !kartKapali && !pencereAcik;
  const tikla = () => {
    if (tiklamaYut.current) {
      tiklamaYut.current = false;
      return;
    }
    if (asistan) window.dispatchEvent(new Event(SORU_ODAKLA_OLAYI));
    else if (panel && kartKapali && !pencereAcik) setKartKapali(false);
    else if (pencereAcik) kapat();
    else setPencereAcik(true);
  };

  const bas = (e: RPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const o = fabKonum ?? { x: 0, y: 0 };
    baslangic.current = { px: e.clientX, py: e.clientY, ox: o.x, oy: o.y, sonX: e.clientX, sonT: performance.now(), tasindi: false };
  };
  const tasi = (e: RPointerEvent<HTMLButtonElement>) => {
    const b = baslangic.current;
    if (!b) return;
    const dx = e.clientX - b.px;
    const dy = e.clientY - b.py;
    if (!b.tasindi) {
      if (Math.hypot(dx, dy) < SURUKLEME_ESIGI) return;
      b.tasindi = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    const t = performance.now();
    const hiz = (e.clientX - b.sonX) / Math.max(t - b.sonT, 1);
    b.sonX = e.clientX;
    b.sonT = t;
    const s = sinirla(b.ox + dx, b.oy + dy, null);
    setSurukle({ x: s.x, y: s.y, egim: azalt ? 0 : Math.max(-1, Math.min(1, hiz)) });
  };
  const birak = () => {
    const b = baslangic.current;
    baslangic.current = null;
    if (!b?.tasindi || !surukle) {
      setSurukle(null);
      return;
    }
    tiklamaYut.current = true;
    setSurukle(null);
    // Önce kaydet, sonra gerçek konuma göre ekranda kalacak şekilde sınırla
    setFabKonum({ x: surukle.x, y: surukle.y });
    window.requestAnimationFrame(() => {
      const st = useKortiStore.getState().fabKonum;
      if (st) setFabKonum(sinirla(st.x, st.y, dugmeRef.current));
    });
    setJole((n) => n + 1);
  };

  const konum = surukle ?? fabKonum;
  const egim = surukle?.egim ?? 0;
  const kortiStil = {
    '--sk': `${(-egim * 14).toFixed(1)}deg`,
    '--sx': (1 + Math.abs(egim) * 0.1).toFixed(3),
    '--sy': (1 - Math.abs(egim) * 0.08).toFixed(3),
  } as CSSProperties;

  const etiket = asistan
    ? "Korti'ye soru yaz"
    : pencereAcik
      ? 'Korti penceresini kapat'
      : panel
        ? "Korti'yi aç"
        : "Korti'ye sor";

  return (
    <>
      <KortiOrtami />
      {pencereAcik && !asistan && <KortiPencere onKapat={kapat} kapaniyor={kapaniyor} />}
      {!dugmeGizli && (
        <Tooltip title={surukle ? '' : etiket} placement="left">
          <ButtonBase
            ref={dugmeRef}
            onClick={tikla}
            onPointerDown={bas}
            onPointerMove={tasi}
            onPointerUp={birak}
            onPointerCancel={birak}
            onDoubleClick={() => setFabKonum(null)}
            aria-label={etiket}
            aria-expanded={asistan ? undefined : pencereAcik}
            data-tur="korti"
            sx={{
              position: 'fixed',
              right: { xs: 16, md: 28 },
              // asistan sayfasında soru kutusunun ve gönder düğmesinin üstünde durur
              bottom: asistan ? { xs: 112, md: 120 } : { xs: 16, md: 24 },
              transform: konum ? `translate(${konum.x}px, ${konum.y}px)` : undefined,
              zIndex: (t) => t.zIndex.speedDial,
              width: BOYUT,
              height: BOYUT,
              borderRadius: '50%',
              border: 3,
              borderColor: 'primary.main',
              bgcolor: 'menu.zemin',
              boxShadow: surukle ? '0 18px 38px rgba(11, 27, 43, 0.35)' : '0 10px 28px rgba(11, 27, 43, 0.28)',
              touchAction: 'none',
              cursor: surukle ? 'grabbing' : 'pointer',
              transition: surukle ? 'box-shadow .2s ease' : 'transform .45s cubic-bezier(.34,1.56,.64,1), box-shadow .2s ease',
              '&:focus-visible': {
                outline: 3,
                outlineStyle: 'solid',
                outlineColor: 'secondary.main',
                outlineOffset: 3,
              },
            }}
          >
            <Box aria-hidden sx={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Box
              sx={{
                display: 'flex',
                ...(bakiyor && {
                  animation: 'kortiBakis 2.4s cubic-bezier(.3,.7,.4,1)',
                  '@keyframes kortiBakis': {
                    '0%': { transform: 'none' },
                    '14%': { transform: 'translateY(70%)' },
                    '36%, 70%': { transform: 'translate(4px, -6%) rotate(-14deg)' },
                    '84%': { transform: 'translateY(4%) rotate(4deg)' },
                    '100%': { transform: 'none' },
                  },
                }),
              }}
            >
              <KortiMascot
                state={bakiyor ? 'wink' : 'idle'}
                size={50}
                mini
                decorative
                joleSayaci={jole}
                className={surukle ? 'k-surukle' : ''}
                style={kortiStil}
              />
            </Box>
            </Box>
            <Box
              aria-hidden
              sx={{
                position: 'absolute',
                top: 2,
                right: 2,
                width: 14,
                height: 14,
                borderRadius: '50%',
                bgcolor: 'success.main',
                border: 2,
                borderColor: 'menu.zemin',
              }}
            />
          </ButtonBase>
        </Tooltip>
      )}
    </>
  );
}
