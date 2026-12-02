import { useRef, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { RefreshCw, Upload } from 'lucide-react';
import {
  useBelgeAktiflik,
  useBelgeler,
  useBelgeYenidenIndeksle,
  useBelgeYukle,
  useTumBelgeleriYenidenIndeksle,
} from '@/api/queries';
import { CardSkeleton, ErrorState } from '@/components/states';
import { DataTable } from '@/components/DataTable';
import { BELGE_TURU } from '@/lib/labels';
import { ApiError } from '@/api/client';
import { uzunTarih } from '@/lib/format';
import type { Belge, BelgeTur } from '@/api/types';
import { YonetimBasligi } from './YonetimBasligi';

const IZINLI = [
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAKS_MB = 20;

const DURUM: Record<
  Belge['indeks_durumu'],
  { etiket: string; renk: 'default' | 'success' | 'warning' | 'error' }
> = {
  bekliyor: { etiket: 'Sırada', renk: 'default' },
  isleniyor: { etiket: 'İndeksleniyor', renk: 'warning' },
  hazir: { etiket: 'Hazır', renk: 'success' },
  hatali: { etiket: 'Hata', renk: 'error' },
};

function UploadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const yukle = useBelgeYukle();
  const dosyaRef = useRef<HTMLInputElement>(null);
  const [dosya, setDosya] = useState<File | null>(null);
  const [baslik, setBaslik] = useState('');
  const [tur, setTur] = useState<BelgeTur>('yonetmelik');
  const [hata, setHata] = useState<string | null>(null);

  const kapat = () => {
    setDosya(null);
    setBaslik('');
    setHata(null);
    yukle.reset();
    onClose();
  };

  const sec = (f: File | undefined) => {
    setHata(null);
    if (!f) return;
    if (!IZINLI.includes(f.type))
      return setHata('Yalnızca PDF, DOCX veya TXT dosyası yüklenebilir.');
    if (f.size > MAKS_MB * 1024 * 1024) return setHata(`Dosya en fazla ${MAKS_MB} MB olabilir.`);
    setDosya(f);
    if (!baslik) setBaslik(f.name.replace(/\.[^.]+$/, ''));
  };

  const gonder = (e: FormEvent) => {
    e.preventDefault();
    if (!dosya || !baslik.trim()) return setHata('Dosya ve başlık zorunlu.');
    yukle.mutate({ dosya, baslik: baslik.trim(), tur }, { onSuccess: kapat });
  };

  return (
    <Dialog
      open={open}
      onClose={kapat}
      fullWidth
      maxWidth="sm"
      slotProps={{ paper: { component: 'form', onSubmit: gonder } as object }}
    >
      <DialogTitle>Belge yükle</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Belge madde sınırlarına göre parçalara ayrılıp indekslenir. Aynı başlıkla yüklenen belge
          yeni sürüm olur; eski sürüm pasife alınır.
        </Typography>
        <Stack spacing={2}>
          <Box
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              sec(e.dataTransfer.files[0]);
            }}
            sx={{
              border: '2px dashed',
              borderColor: 'divider',
              borderRadius: 2,
              p: 3,
              textAlign: 'center',
            }}
          >
            <input
              ref={dosyaRef}
              type="file"
              hidden
              accept=".pdf,.docx,.txt"
              onChange={(e) => sec(e.target.files?.[0])}
            />
            <Typography sx={{ mb: 1 }}>{dosya ? dosya.name : 'Dosyayı buraya sürükle'}</Typography>
            <Button variant="outlined" onClick={() => dosyaRef.current?.click()}>
              Dosya seç
            </Button>
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
              PDF, DOCX veya TXT · en fazla {MAKS_MB} MB
            </Typography>
          </Box>
          <TextField
            label="Başlık"
            value={baslik}
            onChange={(e) => setBaslik(e.target.value)}
            required
            fullWidth
          />
          <TextField
            select
            label="Belge türü"
            value={tur}
            onChange={(e) => setTur(e.target.value as BelgeTur)}
            fullWidth
          >
            {(Object.keys(BELGE_TURU) as BelgeTur[]).map((t) => (
              <MenuItem key={t} value={t}>
                {BELGE_TURU[t]}
              </MenuItem>
            ))}
          </TextField>
          {(hata || yukle.isError) && (
            <Alert severity="error">
              {hata ??
                (yukle.error instanceof ApiError ? yukle.error.message : 'Yükleme başarısız.')}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={kapat}>Vazgeç</Button>
        <Button type="submit" variant="contained" loading={yukle.isPending} disabled={!dosya}>
          Yükle
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function DocumentsPage() {
  const { data, isPending, isError, error, refetch } = useBelgeler();
  const aktiflik = useBelgeAktiflik();
  const tekIndeks = useBelgeYenidenIndeksle();
  const tumIndeks = useTumBelgeleriYenidenIndeksle();
  const [dialog, setDialog] = useState(false);
  const [pasifOnay, setPasifOnay] = useState<Belge | null>(null);
  const [mesaj, setMesaj] = useState<{ tur: 'success' | 'info' | 'error'; metin: string } | null>(
    null,
  );
  const hataMetni = (e: unknown) =>
    e instanceof ApiError && e.status === 409
      ? 'Belge zaten işleniyor.'
      : e instanceof ApiError
        ? e.message
        : 'Yeniden indeksleme başlatılamadı.';

  // Pasife alma belgeyi asistanın aramasından çıkarır; bu yüzden önce onay istenir
  const aktiflikDegistir = (b: Belge, aktif_mi: boolean) =>
    aktiflik.mutate(
      { id: b.id, aktif_mi },
      {
        onSuccess: () =>
          setMesaj({
            tur: 'success',
            metin: aktif_mi
              ? `${b.baslik} v${b.surum} etkinleştirildi; aynı başlığın diğer sürümleri pasife alındı.`
              : `${b.baslik} v${b.surum} pasife alındı; asistan bu sürümü kullanmayacak.`,
          }),
        onError: (e) =>
          setMesaj({
            tur: 'error',
            metin: e instanceof ApiError ? e.message : 'Belgenin durumu değiştirilemedi.',
          }),
      },
    );

  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto' }}>
      <YonetimBasligi
        baslik="Belgeler"
        aciklama="Asistanın yanıt verirken dayandığı yönetmelik, takvim ve duyurular. Yalnızca aktif sürümler aramaya katılır."
      >
          {/* Gömücü takılınca ya da parçalama değişince bütün aktif belgeler tek çağrıyla yeniden indekslenir */}
          <Button
            variant="outlined"
            startIcon={<RefreshCw size={18} />}
            loading={tumIndeks.isPending}
            disabled={!data?.some((b) => b.aktif_mi)}
            onClick={() =>
              tumIndeks.mutate(undefined, {
                onSuccess: (r) =>
                  setMesaj({
                    tur: 'success',
                    metin: `${r.sirada} belge yeniden indeksleme sırasına alındı.`,
                  }),
                onError: (e) => setMesaj({ tur: 'error', metin: hataMetni(e) }),
              })
            }
          >
            Tümünü yeniden indeksle
          </Button>
          <Button
            variant="contained"
            startIcon={<Upload size={18} />}
            onClick={() => setDialog(true)}
          >
            Belge yükle
          </Button>
      </YonetimBasligi>
      {mesaj && (
        <Alert severity={mesaj.tur} onClose={() => setMesaj(null)} sx={{ mb: 2 }} role="status">
          {mesaj.metin}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
        {isError && (
          <Box sx={{ pt: 2.5 }}>
            <ErrorState error={error} onRetry={() => void refetch()} />
          </Box>
        )}
        {isPending ? (
          <Box sx={{ pt: 2.5 }}>
            <CardSkeleton rows={5} />
          </Box>
        ) : isError ? null : (
          <DataTable
            satirlar={data ?? []}
            anahtar={(b) => b.id}
            etiket="Belgeler"
            varsayilanSiralama={{ id: 'yukleme', yon: 'desc' }}
            satirSx={(b) => ({ opacity: b.aktif_mi ? 1 : 0.6 })}
            sutunlar={[
              {
                id: 'baslik',
                baslik: 'Belge',
                hucre: (b) => (
                  <Box component="span" sx={{ fontWeight: 600 }}>
                    {b.baslik}
                  </Box>
                ),
                deger: (b) => b.baslik,
              },
              {
                id: 'tur',
                baslik: 'Tür',
                hucre: (b) => BELGE_TURU[b.tur],
                deger: (b) => BELGE_TURU[b.tur],
              },
              {
                id: 'surum',
                baslik: 'Sürüm',
                align: 'right',
                hucre: (b) => `v${b.surum}`,
                deger: (b) => b.surum,
              },
              {
                id: 'parca',
                baslik: 'Parça',
                align: 'right',
                hucre: (b) => b.parca_sayisi,
                deger: (b) => b.parca_sayisi,
              },
              {
                id: 'yukleme',
                baslik: 'Yükleme',
                hucre: (b) => uzunTarih(b.yukleme_tarihi),
                deger: (b) => b.yukleme_tarihi,
              },
              {
                id: 'indeks',
                baslik: 'İndeks',
                hucre: (b) => (
                  <Chip
                    size="small"
                    label={DURUM[b.indeks_durumu].etiket}
                    color={DURUM[b.indeks_durumu].renk}
                    variant="outlined"
                  />
                ),
                deger: (b) => DURUM[b.indeks_durumu].etiket,
              },
              {
                id: 'aktif',
                baslik: 'Aktif',
                hucre: (b) => (
                  <Switch
                    checked={b.aktif_mi}
                    disabled={aktiflik.isPending && aktiflik.variables?.id === b.id}
                    onChange={(_, v) => (v ? aktiflikDegistir(b, true) : setPasifOnay(b))}
                    slotProps={{ input: { 'aria-label': `${b.baslik} v${b.surum} aktif` } }}
                  />
                ),
                deger: (b) => (b.aktif_mi ? 0 : 1),
              },
              {
                id: 'indeksle',
                baslik: 'İşlem',
                align: 'right',
                hucre: (b) => (
                  <Tooltip title="Yeniden indeksle">
                    <span>
                      <IconButton
                        size="small"
                        aria-label={`${b.baslik} v${b.surum}: yeniden indeksle`}
                        disabled={
                          b.indeks_durumu === 'isleniyor' ||
                          (tekIndeks.isPending && tekIndeks.variables === b.id)
                        }
                        onClick={() =>
                          tekIndeks.mutate(b.id, {
                            onSuccess: () =>
                              setMesaj({
                                tur: 'info',
                                metin: `${b.baslik} yeniden indeksleniyor.`,
                              }),
                            onError: (e) => setMesaj({ tur: 'error', metin: hataMetni(e) }),
                          })
                        }
                      >
                        <RefreshCw size={16} />
                      </IconButton>
                    </span>
                  </Tooltip>
                ),
              },
            ]}
          />
        )}
      </Paper>
      <UploadDialog open={dialog} onClose={() => setDialog(false)} />
      <Dialog open={pasifOnay !== null} onClose={() => setPasifOnay(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Belge pasife alınsın mı?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {pasifOnay && `${pasifOnay.baslik} v${pasifOnay.surum}`} aramadan çıkarılır; asistan bu
            sürüme dayanarak yanıt vermez. İstediğin zaman yeniden etkinleştirebilirsin.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setPasifOnay(null)}>Vazgeç</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={() => {
              if (pasifOnay) aktiflikDegistir(pasifOnay, false);
              setPasifOnay(null);
            }}
          >
            Pasife al
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
