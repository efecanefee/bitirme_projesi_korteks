import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router';
import { Alert, Box, Button, Chip, IconButton, Stack, TextField, Tooltip, Typography, useMediaQuery, useTheme } from '@mui/material';
import { ArrowUp, Maximize2, Plus, X } from 'lucide-react';
import { useMesajlar, useSoruSor } from '@/api/queries';
import { ApiError } from '@/api/client';
import { useCevrimici } from '@/lib/useCevrimici';
import { AssistantBubble, TypingBubble, UserBubble } from '@/features/assistant/MessageItem';
import { KortiMascot } from './KortiMascot';
import { kortiDurumu, useKortiStore } from './kortiStore';
import { useKlavyeTepkisi, useSelam } from './kortiKancalari';

const GENEL_ONERILER = ['Bu hafta neyim var?', 'Kaç devamsızlık hakkım kaldı?', 'Bütünlemeye kimler girebilir?'];
const dersOnerileri = (kod: string) => [`${kod} sınavım ne zaman?`, `${kod} finalden kaç almam gerekiyor?`, `${kod} devam durumum nasıl?`];

/**
 * Her öğrenci sayfasında sağ altta açılan küçük Korti penceresi (İP-7). Sayfa kullanılmaya devam
 * eder; mobilde tam ekran açılır. Sohbet aynı uç noktalarla yürür ve "Asistan sayfasında aç" ile
 * kaynak paneliyle birlikte asistan sayfasına taşınır. Ders sayfasındayken sorulara o dersin
 * kodu bağlam olarak eklenir (mevcut `ders_kodu` alanı).
 */
export function KortiPencere({ onKapat, kapaniyor = false }: { onKapat: () => void; kapaniyor?: boolean }) {
  const theme = useTheme();
  const mobil = useMediaQuery(theme.breakpoints.down('sm'));
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const cevrimici = useCevrimici();
  const sohbetId = useKortiStore((s) => s.pencereSohbetId);
  const setSohbetId = useKortiStore((s) => s.setPencereSohbetId);
  const bekleyenSoru = useKortiStore((s) => s.bekleyenSoru);
  const bekleyeniAl = useKortiStore((s) => s.bekleyeniAl);
  const [deger, setDeger] = useState('');
  /** Az önce gelen yanıt: metni akar; başlıktaki Korti o sırada konuşur */
  const [canliId, setCanliId] = useState<number | null>(null);
  const [yaziyor, setYaziyor] = useState(false);
  const klavye = useKlavyeTepkisi(deger);
  const selam = useSelam('idle');
  const girdiRef = useRef<HTMLTextAreaElement>(null);
  const listeRef = useRef<HTMLDivElement>(null);

  const dersKodu = useMemo(() => {
    const m = matchPath('/derslerim/:kod', pathname);
    return m?.params.kod ? decodeURIComponent(m.params.kod) : null;
  }, [pathname]);
  const oneriler = dersKodu ? dersOnerileri(dersKodu) : GENEL_ONERILER;

  const mesajlar = useMesajlar(sohbetId);
  const sor = useSoruSor();
  const liste = mesajlar.data ?? [];

  const istekGonder = (soru: string, ders: string | null) => {
    const temiz = soru.trim();
    if (!temiz || sor.isPending || !navigator.onLine) return false;
    sor.mutate(
      { soru: temiz, sohbet_id: useKortiStore.getState().pencereSohbetId, ders_kodu: ders },
      {
        onSuccess: (m) => {
          setSohbetId(m.sohbet_id);
          setCanliId(m.id);
          setYaziyor(true);
        },
      },
    );
    return true;
  };
  const gonder = (soru: string, ders: string | null = dersKodu) => {
    if (istekGonder(soru, ders)) setDeger('');
  };

  // Pop-up'lardaki "Korti'ye sor" çipinden gelen soru pencere açılınca bir kez gönderilir
  useEffect(() => {
    if (!bekleyenSoru) return;
    const b = bekleyeniAl();
    if (b) istekGonder(b.soru, b.ders_kodu);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bekleyenSoru]);

  useEffect(() => {
    girdiRef.current?.focus();
  }, []);

  useEffect(() => {
    listeRef.current?.scrollTo({ top: listeRef.current.scrollHeight, behavior: 'smooth' });
  }, [liste.length, sor.isPending]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    gonder(deger);
  };
  const tus = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      gonder(deger);
    }
  };

  const sayfadaAc = () => {
    onKapat();
    navigate(sohbetId ? `/asistan?sohbet=${sohbetId}` : '/asistan');
  };
  const yeniSohbet = () => {
    setSohbetId(null);
    setCanliId(null);
    setYaziyor(false);
    sor.reset();
    girdiRef.current?.focus();
  };

  const bos = liste.length === 0 && !sor.isPending;
  const sonMesaj = liste[liste.length - 1];
  const baslikDurumu = sor.isPending ? 'think' : yaziyor ? 'talk' : sonMesaj && sonMesaj.id === canliId ? kortiDurumu(sonMesaj) : 'idle';
  const bekleyen = sor.isPending ? sor.variables?.soru : undefined;

  return (
    <Box
      role="dialog"
      aria-modal={mobil ? 'true' : 'false'}
      aria-labelledby="korti-pencere-baslik"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onKapat();
        }
      }}
      sx={{
        position: 'fixed',
        zIndex: (t) => t.zIndex.speedDial + 1,
        ...(mobil
          ? { inset: 0, borderRadius: 0 }
          : { right: { sm: 16, md: 28 }, bottom: { sm: 96, md: 104 }, width: 384, height: 'min(580px, calc(100dvh - 140px))', borderRadius: 4 }),
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        bgcolor: 'cam.acilir',
        backdropFilter: 'blur(22px) saturate(150%)',
        WebkitBackdropFilter: 'blur(22px) saturate(150%)',
        border: mobil ? 0 : 1,
        borderColor: 'divider',
        boxShadow: (t) => t.palette.cam.golge,
        // Düğmeden büyüyerek açılır, kapanırken düğmeye geri küçülür
        transformOrigin: mobil ? 'bottom center' : 'calc(100% - 34px) calc(100% + 70px)',
        animation: kapaniyor
          ? 'korteksPencereKapan .24s cubic-bezier(.55,0,.8,.4) forwards'
          : mobil
            ? 'korteksPencereMobil .28s cubic-bezier(.2,.8,.2,1)'
            : 'korteksPencere .45s cubic-bezier(.34,1.56,.64,1)',
        '@keyframes korteksPencere': { from: { opacity: 0, transform: 'scale(.12)' }, '40%': { opacity: 1 }, to: { opacity: 1, transform: 'none' } },
        '@keyframes korteksPencereMobil': { from: { opacity: 0, transform: 'translateY(24px)' }, to: { opacity: 1, transform: 'none' } },
        '@keyframes korteksPencereKapan': { from: { opacity: 1, transform: 'none' }, to: { opacity: 0, transform: mobil ? 'translateY(24px)' : 'scale(.12)' } },
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        'html.hareket-azalt &': { animation: 'none' },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 2, py: 1.25, bgcolor: 'menu.zemin', color: 'menu.metin' }}>
        <KortiMascot state={baslikDurumu} size={40} mini decorative />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id="korti-pencere-baslik" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
            Korti
          </Typography>
          <Typography variant="caption" sx={{ color: 'menu.metinIkincil', display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box component="span" aria-hidden sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: cevrimici ? 'success.main' : 'text.disabled' }} />
            {cevrimici ? (dersKodu ? `Çevrim içi · ${dersKodu} bağlamı` : 'Çevrim içi') : 'Çevrimdışı'}
          </Typography>
        </Box>
        <Tooltip title="Yeni sohbet">
          <IconButton aria-label="Yeni sohbet" onClick={yeniSohbet} sx={{ color: 'menu.metin' }} size="small">
            <Plus size={18} />
          </IconButton>
        </Tooltip>
        <Tooltip title="Asistan sayfasında aç">
          <IconButton aria-label="Asistan sayfasında aç" onClick={sayfadaAc} sx={{ color: 'menu.metin' }} size="small">
            <Maximize2 size={17} />
          </IconButton>
        </Tooltip>
        <Tooltip title="Kapat (Esc)">
          <IconButton aria-label="Korti penceresini kapat" onClick={onKapat} sx={{ color: 'menu.metin' }} size="small">
            <X size={19} />
          </IconButton>
        </Tooltip>
      </Box>

      <Box ref={listeRef} role="log" aria-live="polite" aria-label="Korti ile sohbet" sx={{ flex: 1, overflowY: 'auto', px: 2, py: 2 }}>
        {bos ? (
          <Box sx={{ textAlign: 'center', pt: 2, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <KortiMascot
              state={deger.trim() ? 'listen' : selam}
              size={110}
              decorative
              etkilesimli
              tusSayaci={klavye.tusSayaci}
              merakli={klavye.merakli}
              className="korti-pencere-giris"
            />
            <Typography sx={{ fontWeight: 700, mt: 1 }}>Merhaba, ben Korti</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 280 }}>
              Sayfadan ayrılmadan sorabilirsin. Uzun bir sohbette büyüt düğmesiyle asistan sayfasına geç.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={2}>
            {liste.map((m) => (
              <Stack key={m.id} spacing={2}>
                <UserBubble text={m.soru} />
                <AssistantBubble
                  mesaj={m}
                  selected={false}
                  onSelect={() => undefined}
                  kompakt
                  canli={m.id === canliId}
                  onYaziBitti={() => setYaziyor(false)}
                />
              </Stack>
            ))}
            {bekleyen && (
              <>
                <UserBubble text={bekleyen} />
                <TypingBubble kompakt />
              </>
            )}
            {sor.isError && (
              <Alert
                severity="error"
                action={
                  <Button color="inherit" size="small" onClick={() => sor.variables && gonder(sor.variables.soru, sor.variables.ders_kodu ?? null)}>
                    Tekrar dene
                  </Button>
                }
              >
                {sor.error instanceof ApiError ? sor.error.message : 'Yanıt alınamadı.'}
              </Alert>
            )}
          </Stack>
        )}
      </Box>

      {bos && (
        <Stack direction="row" spacing={1} sx={{ px: 2, pb: 1, overflowX: 'auto' }} aria-label="Önerilen sorular">
          {oneriler.map((o) => (
            <Chip key={o} label={o} variant="outlined" size="small" onClick={() => gonder(o)} disabled={!cevrimici} sx={{ borderRadius: 999, flexShrink: 0 }} />
          ))}
        </Stack>
      )}
      {!cevrimici && (
        <Alert severity="info" variant="outlined" sx={{ mx: 2, mb: 1, py: 0 }}>
          Çevrimdışısın; Korti bağlantı gelince yanıt verir.
        </Alert>
      )}
      <Box component="form" onSubmit={submit} sx={{ display: 'flex', gap: 1, alignItems: 'flex-end', px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
        <TextField
          inputRef={girdiRef}
          value={deger}
          onChange={(e) => setDeger(e.target.value)}
          onKeyDown={tus}
          placeholder="Korti'ye sor"
          multiline
          maxRows={4}
          fullWidth
          size="small"
          slotProps={{ htmlInput: { 'aria-label': "Korti'ye sorunu yaz", maxLength: 1000 } }}
        />
        <IconButton
          type="submit"
          aria-label="Gönder"
          disabled={!deger.trim() || sor.isPending || !cevrimici}
          sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', width: 40, height: 40, '&:hover': { bgcolor: 'primary.light' }, '&.Mui-disabled': { bgcolor: 'action.disabledBackground' } }}
        >
          <ArrowUp size={18} />
        </IconButton>
      </Box>
    </Box>
  );
}
