import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import { useTurStore } from '@/features/tour/turStore';
import {
  Box,
  Button,
  FormControlLabel,
  Link,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  Tab,
  Tabs,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { useColorMode, type TemaTercihi } from '@/app/colorMode';
import { useAyarlar, type YaziBoyutu } from '@/app/ayarlar';
import { useAuthStore } from '@/features/auth/authStore';
import { useKortiStore } from '@/components/korti/kortiStore';
import { BildirimAyarlari } from '@/features/notifications/BildirimAyarlari';
import { AyarSatiri as Satir } from '@/components/AyarSatiri';

type Sekme = 'gorunum' | 'bildirimler' | 'korti' | 'gizlilik';


function Gorunum() {
  const { tercih, setTercih } = useColorMode();
  const { yaziBoyutu, hareketAzalt, yuksekKontrast, setGorunum } = useAyarlar();
  return (
    <>
      <Satir id="ayar-tema" baslik="Tema" aciklama="Korteks açık temayla açılır. Sistem seçeneği cihazının açık/koyu ayarını izler.">
        <RadioGroup row aria-labelledby="ayar-tema" data-tur="ayar-tema" value={tercih} onChange={(_, v) => setTercih(v as TemaTercihi)}>
          <FormControlLabel value="sistem" control={<Radio />} label="Sistem" />
          <FormControlLabel value="light" control={<Radio />} label="Açık" />
          <FormControlLabel value="dark" control={<Radio />} label="Koyu" />
        </RadioGroup>
      </Satir>
      <Satir id="ayar-yazi" baslik="Yazı boyutu" aciklama="Bütün metinler ve aralıklar orantılı büyür.">
        <ToggleButtonGroup exclusive size="small" value={yaziBoyutu} data-tur="ayar-yazi" onChange={(_, v: YaziBoyutu | null) => v && setGorunum({ yaziBoyutu: v })} aria-labelledby="ayar-yazi">
          <ToggleButton value={100} aria-label="Normal">
            <Box component="span" sx={{ fontSize: 14, px: 1 }}>
              Aa
            </Box>
          </ToggleButton>
          <ToggleButton value={112} aria-label="Büyük">
            <Box component="span" sx={{ fontSize: 17, px: 1 }}>
              Aa
            </Box>
          </ToggleButton>
          <ToggleButton value={125} aria-label="Çok büyük">
            <Box component="span" sx={{ fontSize: 20, px: 1 }}>
              Aa
            </Box>
          </ToggleButton>
        </ToggleButtonGroup>
      </Satir>
      <Satir id="ayar-kontrast" baslik="Yüksek kontrast" aciklama="İkincil metinler ve çizgiler daha koyu gösterilir.">
        <Switch checked={yuksekKontrast} data-tur="ayar-kontrast" onChange={(_, v) => setGorunum({ yuksekKontrast: v })} slotProps={{ input: { 'aria-labelledby': 'ayar-kontrast' } }} />
      </Satir>
      <Satir id="ayar-hareket" baslik="Hareketi azalt" aciklama="Animasyonlar ve Korti'nin hareketleri kapanır. Kapalıyken cihazının ayarı izlenir.">
        <Switch checked={hareketAzalt} data-tur="ayar-hareket" onChange={(_, v) => setGorunum({ hareketAzalt: v })} slotProps={{ input: { 'aria-labelledby': 'ayar-hareket' } }} />
      </Satir>
    </>
  );
}

function KortiAyarlari() {
  const { kartKapali, setKartKapali } = useKortiStore();
  const turBaslat = useTurStore((s) => s.baslat);
  const navigate = useNavigate();
  return (
    <>
      <Satir id="ayar-korti-kart" baslik="Paneldeki Korti kartı" aciklama="Kapalıyken Korti sağ alttaki düğmeden açılır.">
        <Switch checked={!kartKapali} onChange={(_, v) => setKartKapali(!v)} slotProps={{ input: { 'aria-labelledby': 'ayar-korti-kart' } }} />
      </Satir>
      <Satir id="ayar-tur" baslik="Tanıtım turu" aciklama="Korti panelin temel bölümlerini 5 adımda yeniden gösterir.">
        <Button
          variant="outlined"
          onClick={() => {
            setKartKapali(false);
            navigate('/');
            window.setTimeout(turBaslat, 400);
          }}
        >
          Turu yeniden başlat
        </Button>
      </Satir>
    </>
  );
}

/** Ayarlar sayfası (WCAG 2.1 AA, FG-13). İTAM'daki sekmeli ayar düzeni; tercihler yalnızca bu cihazda tutulur. */
export function AyarlarPage() {
  const ogrenci = useAuthStore((s) => s.kullanici?.rol === 'ogrenci');
  const [params, setParams] = useSearchParams();
  const sekmeler: { id: Sekme; etiket: string }[] = ogrenci
    ? [
        { id: 'gorunum', etiket: 'Görünüm' },
        { id: 'bildirimler', etiket: 'Bildirimler' },
        { id: 'korti', etiket: 'Korti' },
        { id: 'gizlilik', etiket: 'Gizlilik' },
      ]
    : [{ id: 'gorunum', etiket: 'Görünüm' }];
  const istenen = params.get('sekme') as Sekme | null;
  const sekme: Sekme = sekmeler.some((s) => s.id === istenen) ? (istenen as Sekme) : 'gorunum';

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto' }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Typography variant="h1">Ayarlar</Typography>
        <SayfaTuruDugmesi tur="ayarlar" />
      </Stack>
      <Typography color="text.secondary" sx={{ mt: 0.75, mb: 3 }}>
        Tercihlerin yalnızca bu cihazda tutulur.
      </Typography>
      <Tabs value={sekme} data-tur="ayar-bolumleri" onChange={(_, v: Sekme) => setParams({ sekme: v }, { replace: true })} aria-label="Ayar bölümleri" variant="scrollable" sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        {sekmeler.map((s) => (
          <Tab key={s.id} value={s.id} label={s.etiket} id={`sekme-${s.id}`} aria-controls={`panel-${s.id}`} />
        ))}
      </Tabs>
      <Paper variant="outlined" role="tabpanel" id={`panel-${sekme}`} aria-labelledby={`sekme-${sekme}`} sx={{ p: 3, borderRadius: 3 }}>
        {sekme === 'gorunum' && <Gorunum />}
        {sekme === 'bildirimler' && (
          <>
            <BildirimAyarlari />
            <Link component={RouterLink} to="/bildirimler" underline="hover" sx={{ display: 'inline-block', mt: 2 }}>
              Bütün bildirimleri gör
            </Link>
          </>
        )}
        {sekme === 'korti' && <KortiAyarlari />}
        {sekme === 'gizlilik' && (
          <Stack spacing={1.5}>
            <Typography>KVKK onayın, sohbet değerlendirme iznin ve cihazdaki veriler Gizlilik sayfasında yönetilir.</Typography>
            <Link component={RouterLink} to="/gizlilik" underline="hover">
              Gizlilik ve KVKK sayfasına git
            </Link>
          </Stack>
        )}
      </Paper>
    </Box>
  );
}
