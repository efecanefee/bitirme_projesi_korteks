import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import {
  Alert,
  Autocomplete,
  createFilterOptions,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  InputAdornment,
  LinearProgress,
  Paper,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { FilePlus2, ListTree, RefreshCw, Search, Upload } from 'lucide-react';
import { BelgeParcalariPaneli } from './BelgeParcalariPaneli';
import { FiltreCipleri } from '@/components/FiltreCipleri';
import { useCokluParam } from '@/lib/cokluParam';
import { sadelestir } from '@/features/search/arama';
import {
  useBelgeAktiflik,
  useBelgeler,
  useBelgeYenidenIndeksle,
  useBelgeYukle,
  useTumBelgeleriYenidenIndeksle,
} from '@/api/queries';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/states';
import { DataTable } from '@/components/DataTable';
import { BELGE_TURU } from '@/lib/labels';
import { ApiError } from '@/api/client';
import { uzunTarih } from '@/lib/format';
import type { Belge, BelgeTur } from '@/api/types';
import type { YuklemeIlerlemesi } from '@/api/client';
import { YonetimBasligi } from './YonetimBasligi';
import { baslikAnahtari, guncelSurumler, surumPlani } from './belgeSurumleri';

const IZINLI = [
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAKS_MB = 20;
const YENI_BASLIK = '\u0000yeni:';
const baslikSuzgeci = createFilterOptions<string>();
const mb = (bayt: number) => (bayt / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 });

const DURUM: Record<
  Belge['indeks_durumu'],
  { etiket: string; renk: 'default' | 'success' | 'warning' | 'error' }
> = {
  bekliyor: { etiket: 'Sırada', renk: 'default' },
  isleniyor: { etiket: 'İndeksleniyor', renk: 'warning' },
  hazir: { etiket: 'Hazır', renk: 'success' },
  hatali: { etiket: 'Hata', renk: 'error' },
};

interface YuklemeOnDegeri {
  baslik: string;
  tur: BelgeTur;
}

function UploadDialog({
  open,
  onClose,
  belgeler,
  onDeger,
}: {
  open: boolean;
  onClose: () => void;
  belgeler: Belge[];
  /** "Yeni sürüm yükle" ile açılınca başlık ve tür hazır gelir */
  onDeger: YuklemeOnDegeri | null;
}) {
  const yukle = useBelgeYukle();
  const dosyaRef = useRef<HTMLInputElement>(null);
  const [dosya, setDosya] = useState<File | null>(null);
  const [baslik, setBaslik] = useState(onDeger?.baslik ?? '');
  const [tur, setTur] = useState<BelgeTur>(onDeger?.tur ?? 'yonetmelik');
  const [hata, setHata] = useState<string | null>(null);
  const [ilerleme, setIlerleme] = useState<YuklemeIlerlemesi | null>(null);
  const iptalRef = useRef<AbortController | null>(null);
  const yukleniyor = yukle.isPending;
  // Yükleme sürerken sayfadan yanlışlıkla çıkılmasın
  useEffect(() => {
    if (!yukleniyor) return;
    const uyar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', uyar);
    return () => window.removeEventListener('beforeunload', uyar);
  }, [yukleniyor]);
  const basliklar = useMemo(
    () => [...new Set(belgeler.map((b) => b.baslik))].sort((a, b) => a.localeCompare(b, 'tr')),
    [belgeler],
  );
  // FG-06: aynı başlık yeni sürüm olur; yöneticiye yüklemeden önce ne olacağı söylenir
  const plan = baslik.trim() ? surumPlani(belgeler, baslik) : null;

  const kapat = () => {
    if (yukleniyor) return; // yükleme sürerken pencere yalnızca "İptal" ile kapanır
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
    const iptal = new AbortController();
    iptalRef.current = iptal;
    setIlerleme({ yuklenen: 0, toplam: dosya.size });
    yukle.mutate(
      { dosya, baslik: baslik.trim(), tur, onIlerleme: setIlerleme, signal: iptal.signal },
      {
        onSuccess: () => {
          setIlerleme(null);
          onClose();
        },
        onError: () => setIlerleme(null),
      },
    );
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
          {/* Serbest yazım: liste yalnızca öneridir; listede olmayan başlık "Yeni başlık" olarak en üstte durur */}
          <Autocomplete
            freeSolo
            options={basliklar}
            inputValue={baslik}
            onInputChange={(_, v, neden) => {
              // Yeni başlık seçeneği seçilince ön ek alana yazılmasın
              const metin = neden === 'reset' && v.startsWith(YENI_BASLIK) ? v.slice(YENI_BASLIK.length) : v;
              setBaslik(metin);
              const mevcut = belgeler.find((b) => baslikAnahtari(b.baslik) === baslikAnahtari(metin));
              if (mevcut) setTur(mevcut.tur);
            }}
            filterOptions={(secenekler, durum) => {
              const suzulen = baslikSuzgeci(secenekler, durum);
              const yazilan = baslikAnahtari(durum.inputValue);
              if (!yazilan || secenekler.some((o) => baslikAnahtari(o) === yazilan)) return suzulen;
              return [YENI_BASLIK + yazilan, ...suzulen];
            }}
            getOptionLabel={(o) => (o.startsWith(YENI_BASLIK) ? o.slice(YENI_BASLIK.length) : o)}
            renderOption={({ key, ...p }, o) => (
              <li key={key} {...p}>
                {o.startsWith(YENI_BASLIK) ? (
                  <span>
                    <Box component="span" sx={{ color: 'text.secondary' }}>
                      Yeni başlık:{' '}
                    </Box>
                    <Box component="span" sx={{ fontWeight: 600 }}>
                      {o.slice(YENI_BASLIK.length)}
                    </Box>
                  </span>
                ) : (
                  <>
                    {o}
                    <Box component="span" sx={{ ml: 'auto', pl: 2, color: 'text.secondary', fontSize: '0.8125rem' }}>
                      yeni sürüm
                    </Box>
                  </>
                )}
              </li>
            )}
            renderInput={(p) => (
              <TextField
                {...p}
                label="Başlık"
                required
                placeholder="Yeni bir başlık yaz ya da var olanı seç"
                helperText="İstediğin başlığı yazabilirsin. Listeden var olan bir başlığı seçersen belge o başlığın yeni sürümü olur."
              />
            )}
          />
          {plan && (
            <Alert severity={plan.aktif ? 'warning' : 'info'} role="status">
              {plan.aktif
                ? `Bu başlıkta v${plan.aktif.surum} aktif. Yüklenen dosya v${plan.yeniSurum} olacak; v${plan.aktif.surum} pasife alınır ve aramadan çıkar.`
                : plan.yeniSurum > 1
                  ? `Bu başlığın aktif sürümü yok. Yüklenen dosya v${plan.yeniSurum} olarak eklenip aktif olacak.`
                  : 'Yeni belge: v1 olarak eklenip indekslenecek.'}
            </Alert>
          )}
          {/* Yerel seçim kutusu: telefonda sistemin seçicisi açılır (FG-05), ekran okuyucularda en sağlam davranış */}
          <TextField
            select
            label="Belge türü"
            value={tur}
            onChange={(e) => setTur(e.target.value as BelgeTur)}
            fullWidth
            slotProps={{ select: { native: true } }}
          >
            {(Object.keys(BELGE_TURU) as BelgeTur[]).map((t) => (
              <option key={t} value={t}>
                {BELGE_TURU[t]}
              </option>
            ))}
          </TextField>
          {ilerleme && (
            <Box role="status" aria-live="polite">
              <LinearProgress
                variant="determinate"
                value={ilerleme.toplam ? (ilerleme.yuklenen / ilerleme.toplam) * 100 : 0}
                aria-label="Yükleme ilerlemesi"
                sx={{ height: 8, borderRadius: 4 }}
              />
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, fontVariantNumeric: 'tabular-nums' }}>
                {ilerleme.yuklenen >= ilerleme.toplam
                  ? 'Yüklendi, sunucu dosyayı kaydediyor…'
                  : `%${Math.round((ilerleme.yuklenen / (ilerleme.toplam || 1)) * 100)} · ${mb(ilerleme.yuklenen)} / ${mb(ilerleme.toplam)} MB`}
              </Typography>
            </Box>
          )}
          {(hata || yukle.isError) && (
            <Alert severity={yukle.error instanceof DOMException && yukle.error.name === 'AbortError' ? 'info' : 'error'}>
              {hata ??
                (yukle.error instanceof DOMException && yukle.error.name === 'AbortError'
                  ? 'Yükleme iptal edildi; belge eklenmedi.'
                  : yukle.error instanceof ApiError
                    ? yukle.error.message
                    : 'Yükleme başarısız.')}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {yukleniyor ? (
          <Button color="error" onClick={() => iptalRef.current?.abort()}>
            İptal
          </Button>
        ) : (
          <Button onClick={kapat}>Vazgeç</Button>
        )}
        <Button type="submit" variant="contained" loading={yukleniyor} disabled={!dosya}>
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
  const [dialog, setDialog] = useState<{ onDeger: YuklemeOnDegeri | null } | null>(null);
  const [params, setParams] = useSearchParams();
  // Varsayılan görünüm başlık başına güncel sürüm; geçmiş "Tüm sürümler"de (filtre adres satırında)
  const gorunum: 'guncel' | 'tum' = params.get('surum') === 'tum' ? 'tum' : 'guncel';
  const setGorunum = (g: 'guncel' | 'tum') => {
    const yeni = new URLSearchParams(params);
    if (g === 'guncel') yeni.delete('surum');
    else yeni.set('surum', g);
    yeni.delete('sayfa');
    setParams(yeni, { replace: true });
  };
  const guncel = useMemo(() => guncelSurumler(data ?? []), [data]);
  const tumSatirlar = gorunum === 'guncel' ? guncel.map((g) => g.belge) : (data ?? []);
  // FG-06 filtreleri: başlık/dosya adında Türkçe karakter duyarsız arama, tür ve sorunlu indeks
  const arama = params.get('ara') ?? '';
  const setArama = (v: string) => {
    const yeni = new URLSearchParams(params);
    if (v) yeni.set('ara', v);
    else yeni.delete('ara');
    yeni.delete('sayfa');
    setParams(yeni, { replace: true });
  };
  const [turSecili, setTurSecili] = useCokluParam('tur');
  const [sorunSecili, setSorunSecili] = useCokluParam('indeks');
  const sorunluMu = (b: Belge) => b.indeks_durumu === 'hatali' || b.indeks_durumu === 'bekliyor';
  const aranan = sadelestir(arama.trim());
  const satirlar = tumSatirlar.filter(
    (b) =>
      (!aranan || sadelestir(`${b.baslik} ${b.dosya_adi}`).includes(aranan)) &&
      (!turSecili.length || turSecili.includes(b.tur)) &&
      (!sorunSecili.length || sorunluMu(b)),
  );
  const filtreVar = !!aranan || turSecili.length > 0 || sorunSecili.length > 0;
  const filtreleriTemizle = () => {
    const yeni = new URLSearchParams(params);
    ['ara', 'tur', 'indeks', 'sayfa'].forEach((k) => yeni.delete(k));
    setParams(yeni, { replace: true });
  };
  const surumSayisi = new Map(guncel.map((g) => [baslikAnahtari(g.belge.baslik), g.surumSayisi]));
  const [pasifOnay, setPasifOnay] = useState<Belge | null>(null);
  const [parcaBelgesi, setParcaBelgesi] = useState<Belge | null>(null);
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
        tur="yonetimBelgeler"
        aciklama="Asistanın yanıt verirken dayandığı yönetmelik, takvim ve duyurular. Yalnızca aktif sürümler aramaya katılır."
      >
          {/* Gömücü takılınca ya da parçalama değişince bütün aktif belgeler tek çağrıyla yeniden indekslenir */}
          <Button
            data-tur="tumunu-indeksle"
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
            data-tur="belge-yukle"
            variant="contained"
            startIcon={<Upload size={18} />}
            onClick={() => setDialog({ onDeger: null })}
          >
            Belge yükle
          </Button>
      </YonetimBasligi>
      {mesaj && (
        <Alert severity={mesaj.tur} onClose={() => setMesaj(null)} sx={{ mb: 2 }} role="status">
          {mesaj.metin}
        </Alert>
      )}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 1.5, alignItems: { sm: 'center' } }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={gorunum}
          onChange={(_, v: 'guncel' | 'tum' | null) => v && setGorunum(v)}
          aria-label="Sürüm görünümü"
          data-tur="surum-gorunumu"
        >
          <ToggleButton value="guncel">Güncel sürümler{data ? ` (${guncel.length})` : ''}</ToggleButton>
          <ToggleButton value="tum">Tüm sürümler{data ? ` (${data.length})` : ''}</ToggleButton>
        </ToggleButtonGroup>
        <TextField
          size="small"
          type="search"
          placeholder="Başlık ya da dosya adı ara"
          value={arama}
          onChange={(e) => setArama(e.target.value)}
          slotProps={{
            htmlInput: { 'aria-label': 'Belgelerde ara' },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={16} aria-hidden />
                </InputAdornment>
              ),
            },
          }}
          sx={{ flex: 1, maxWidth: { sm: 360 } }}
        />
      </Stack>
      {data && (
        <Stack data-tur="belge-filtreleri" direction="row" spacing={2} sx={{ mb: 2, alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
          <FiltreCipleri
            baslik="Tür"
            secili={turSecili}
            onChange={setTurSecili}
            secenekler={(Object.keys(BELGE_TURU) as BelgeTur[]).map((t) => ({ deger: t, etiket: BELGE_TURU[t], sayi: tumSatirlar.filter((b) => b.tur === t).length }))}
          />
          <FiltreCipleri
            baslik="İndeks"
            secili={sorunSecili}
            onChange={setSorunSecili}
            secenekler={[{ deger: 'sorunlu', etiket: 'Yalnızca sorunlular', sayi: tumSatirlar.filter(sorunluMu).length }]}
          />
          {filtreVar && (
            <Button size="small" onClick={filtreleriTemizle}>
              Filtreleri temizle
            </Button>
          )}
        </Stack>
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
        ) : isError ? null : satirlar.length === 0 && filtreVar ? (
          <EmptyState title="Bu filtrelere uyan belge yok" korti={false} action={<Button onClick={filtreleriTemizle}>Filtreleri temizle</Button>} />
        ) : (
          <DataTable
            satirlar={satirlar}
            anahtar={(b) => b.id}
            etiket="Belgeler"
            varsayilanSiralama={{ id: 'yukleme', yon: 'desc' }}
            satirSx={(b) => ({ opacity: b.aktif_mi ? 1 : 0.6 })}
            sutunlar={[
              {
                id: 'baslik',
                baslik: 'Belge',
                hucre: (b) => (
                  <Box sx={{ minWidth: 0 }}>
                    <Box component="span" sx={{ fontWeight: 600 }}>
                      {b.baslik}
                    </Box>
                    {/* Sunucu bu alanları sözleşme genişlemesiyle verir; eski sürümde satır gösterilmez */}
                    {typeof b.dosya_adi === 'string' && (
                      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                        {b.dosya_adi} · {mb(b.boyut_bayt)} MB
                      </Typography>
                    )}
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
                hucre: (b) => {
                  const n = surumSayisi.get(baslikAnahtari(b.baslik)) ?? 1;
                  return gorunum === 'guncel' && n > 1 ? (
                    <Tooltip title="Önceki sürümler için “Tüm sürümler”">
                      <span>
                        v{b.surum}{' '}
                        <Box component="span" sx={{ color: 'text.secondary' }}>
                          · {n} sürüm
                        </Box>
                      </span>
                    </Tooltip>
                  ) : (
                    `v${b.surum}`
                  );
                },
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
                hucre: (b) => {
                  const rozet = (
                    <Chip
                      size="small"
                      label={DURUM[b.indeks_durumu].etiket}
                      color={DURUM[b.indeks_durumu].renk}
                      variant="outlined"
                      tabIndex={b.indeks_hatasi ? 0 : undefined}
                      aria-description={b.indeks_hatasi ? `Neden: ${b.indeks_hatasi}` : undefined}
                    />
                  );
                  // FG-06: hatalı belgede neden, rozetin üzerine gelince ya da odaklanınca görünür
                  return b.indeks_durumu === 'hatali' && b.indeks_hatasi ? (
                    <Tooltip title={`Neden: ${b.indeks_hatasi}`}>{rozet}</Tooltip>
                  ) : (
                    rozet
                  );
                },
                deger: (b) => DURUM[b.indeks_durumu].etiket,
              },
              {
                id: 'aktif',
                baslik: 'Aktif',
                hucre: (b) => (
                  <Switch
                    data-tur="belge-aktif"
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
                kart: 'islem',
                hucre: (b) => (
                  <Stack data-tur="belge-islemleri" direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
                  <Tooltip title="Parçaları göster">
                    <IconButton size="small" aria-label={`${b.baslik} v${b.surum}: parçaları göster`} onClick={() => setParcaBelgesi(b)}>
                      <ListTree size={16} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Yeni sürüm yükle">
                    <IconButton
                      size="small"
                      aria-label={`${b.baslik}: yeni sürüm yükle`}
                      onClick={() => setDialog({ onDeger: { baslik: b.baslik, tur: b.tur } })}
                    >
                      <FilePlus2 size={16} />
                    </IconButton>
                  </Tooltip>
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
                  </Stack>
                ),
              },
            ]}
          />
        )}
      </Paper>
      <BelgeParcalariPaneli belge={parcaBelgesi} onClose={() => setParcaBelgesi(null)} />
      {dialog && (
        <UploadDialog
          // Her açılışta form, ön değerlerle sıfırdan kurulur
          key={dialog.onDeger?.baslik ?? 'yeni'}
          open
          onClose={() => setDialog(null)}
          belgeler={data ?? []}
          onDeger={dialog.onDeger}
        />
      )}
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
