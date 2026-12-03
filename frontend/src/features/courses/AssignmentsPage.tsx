import { useState } from 'react';
import { useTeslimStore } from './teslimStore';
import { useAuthStore } from '@/features/auth/authStore';
import { Link as RouterLink } from 'react-router';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  Paper,
  Popover,
  Snackbar,
  Tooltip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { CalendarPlus, CheckCircle2, ChevronDown, Clock, Undo2, UserCheck } from 'lucide-react';
import { useDersler, useNotlar } from '@/api/queries';
import { SectionCard } from '@/components/SectionCard';
import { SourceTag } from '@/components/SourceTag';
import { indirIcs } from '@/lib/ics';

type OdevFiltre = 'tumu' | 'bekleyen' | 'teslim_edildi';

interface OdevKaydi {
  id: number;
  dersKodu: string;
  dersAdi: string;
  baslik: string;
  agirlikYuzde: number;
  sonTeslim: string;
  teslimBicimi: string;
  durum: 'bekleyen' | 'teslim_edildi' | 'notlandirildi';
  puan: number | null;
  kalanGun: number;
}

const BOS: number[] = [];

const ODEVLER: OdevKaydi[] = [
  {
    id: 1,
    dersKodu: 'BİL303',
    dersAdi: 'Veritabanı Sistemleri',
    baslik: 'ER Diyagramı ve İlişkisel Şema Tasarımı Ödevi',
    agirlikYuzde: 10,
    sonTeslim: '1 Aralık 2026 · 23:59',
    teslimBicimi: 'PDF + SQL dosyası (Pusula)',
    durum: 'bekleyen',
    puan: null,
    kalanGun: 3,
  },
  {
    id: 2,
    dersKodu: 'MAT301',
    dersAdi: 'Olasılık ve İstatistik',
    baslik: 'Problem Seti 3 (Rastgele Değişkenler)',
    agirlikYuzde: 10,
    sonTeslim: '3 Aralık 2026 · 23:59',
    teslimBicimi: 'Pusula Ödev Alanı (PDF)',
    durum: 'bekleyen',
    puan: null,
    kalanGun: 5,
  },
  {
    id: 3,
    dersKodu: 'BİL305',
    dersAdi: 'İşletim Sistemleri',
    baslik: 'Süreç Zamanlama (CPU Scheduling) Simülasyonu',
    agirlikYuzde: 15,
    sonTeslim: '8 Aralık 2026 · 23:59',
    teslimBicimi: 'Kaynak Kod (.zip) + Rapor',
    durum: 'bekleyen',
    puan: null,
    kalanGun: 10,
  },
  {
    id: 4,
    dersKodu: 'BİL307',
    dersAdi: 'Yazılım Mühendisliği',
    baslik: 'Dönem Projesi (SRS ve Mimari Tasarım Teslimi)',
    agirlikYuzde: 30,
    sonTeslim: '18 Aralık 2026 · 23:59',
    teslimBicimi: 'GitHub Deposu + Rapor',
    durum: 'teslim_edildi',
    puan: null,
    kalanGun: 20,
  },
  {
    id: 5,
    dersKodu: 'BİL301',
    dersAdi: 'Algoritma Analizi',
    baslik: 'Ödev 1: Asimptotik Karmaşıklık ve Rekürans Analizi',
    agirlikYuzde: 20,
    sonTeslim: '16 Kasım 2026 · 23:59',
    teslimBicimi: 'PDF Rapor (Pusula)',
    durum: 'notlandirildi',
    puan: 85,
    kalanGun: -12,
  },
  {
    id: 6,
    dersKodu: 'BİL303',
    dersAdi: 'Veritabanı Sistemleri',
    baslik: 'Ödev 1: Kavramsal Veri Modelleme',
    agirlikYuzde: 10,
    sonTeslim: '13 Kasım 2026 · 23:59',
    teslimBicimi: 'PDF Rapor (Pusula)',
    durum: 'notlandirildi',
    puan: 82,
    kalanGun: -15,
  },
];

export function AssignmentsPage() {
  useDersler();
  useNotlar();
  const [filtre, setFiltre] = useState<OdevFiltre>('tumu');
  // "Teslim ettim" işaretleri: öğrencinin kendi takibi, cihazda saklanır, geri alınabilir (Pusula'ya gönderilmez)
  const kullaniciId = useAuthStore((s) => s.kullanici?.id ?? 0);
  const isaretliler = useTeslimStore((s) => s.isaretler[kullaniciId]) ?? BOS;
  const isaretle = useTeslimStore((s) => s.isaretle);
  const kaldir = useTeslimStore((s) => s.kaldir);
  const [geriAl, setGeriAl] = useState<OdevKaydi | null>(null);
  const [ozetAnchor, setOzetAnchor] = useState<HTMLElement | null>(null);

  const isaretliMi = (o: OdevKaydi) => o.durum === 'bekleyen' && isaretliler.includes(o.id);
  const teslimEt = (o: OdevKaydi) => {
    isaretle(kullaniciId, o.id);
    setGeriAl(o);
  };
  const isaretiKaldir = (o: OdevKaydi) => {
    kaldir(kullaniciId, o.id);
    setGeriAl(null);
  };

  const liste = ODEVLER.filter((o) => {
    const bekliyor = o.durum === 'bekleyen' && !isaretliMi(o);
    if (filtre === 'bekleyen') return bekliyor;
    if (filtre === 'teslim_edildi') return !bekliyor;
    return true;
  });

  const bekleyenler = ODEVLER.filter((o) => o.durum === 'bekleyen' && !isaretliMi(o)).sort((a, b) => a.kalanGun - b.kalanGun);
  const bekleyenSayisi = bekleyenler.length;
  const enYakin = bekleyenler[0];
  // Açılır pencere için derse göre gruplama (en yakın teslimi olan ders önce)
  const dersGruplari = bekleyenler.reduce<{ kod: string; ad: string; odevler: OdevKaydi[] }[]>((g, o) => {
    const grup = g.find((x) => x.kod === o.dersKodu);
    if (grup) grup.odevler.push(o);
    else g.push({ kod: o.dersKodu, ad: o.dersAdi, odevler: [o] });
    return g;
  }, []);

  const takvimeEkle = () => {
    indirIcs(
      'korteks-odev-teslimleri.ics',
      ODEVLER.filter((o) => o.kalanGun > 0).map((o) => ({
        baslik: `${o.dersKodu} Ödev Teslimi: ${o.baslik}`,
        baslangic: new Date(Date.now() + o.kalanGun * 86400000).toISOString(),
        sureDk: 30,
        aciklama: o.teslimBicimi,
      })),
    );
  };

  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', md: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { md: 'flex-end' }, gap: 2, mb: 3 }}>
        <Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant="h1">Ödevler ve Projeler</Typography>
            <SayfaTuruDugmesi tur="odevler" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            Pusula ödev teslim tarihleri, ağırlık oranları ve OBS notlandırma durumu
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={filtre}
            onChange={(_, v: OdevFiltre | null) => v && setFiltre(v)}
            aria-label="Ödev durumu filtresi" data-tur="odev-filtre"
          >
            <ToggleButton value="tumu">Tümü ({ODEVLER.length})</ToggleButton>
            <ToggleButton value="bekleyen">Bekleyen ({bekleyenSayisi})</ToggleButton>
            <ToggleButton value="teslim_edildi">Tamamlanan</ToggleButton>
          </ToggleButtonGroup>
          <Button variant="outlined" startIcon={<CalendarPlus size={18} />} onClick={takvimeEkle} data-tur="teslim-takvim">
            Teslimleri takvime ekle
          </Button>
        </Stack>
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2.5, mb: 3 }}>
        <Paper data-tur="odev-ozet" variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
          <ButtonBase
            onClick={(e) => setOzetAnchor(e.currentTarget)}
            disabled={bekleyenSayisi === 0}
            aria-haspopup="dialog"
            aria-expanded={ozetAnchor !== null}
            sx={{ display: 'block', width: '100%', textAlign: 'left', p: 2.5, '&:hover': { bgcolor: 'action.hover' }, '&.Mui-focusVisible': { outline: 2, outlineColor: 'primary.main', outlineOffset: -2 } }}
          >
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                BEKLEYEN TESLİM
              </Typography>
              {bekleyenSayisi > 0 && <ChevronDown size={16} aria-hidden />}
            </Stack>
            <Typography variant="h2" sx={{ mt: 0.5, color: bekleyenSayisi > 0 ? 'primary.main' : 'text.primary' }}>
              {bekleyenSayisi} ödev
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {enYakin ? `En yakın teslim: ${enYakin.kalanGun} gün içinde (${enYakin.dersKodu})` : 'Bekleyen teslim yok'}
            </Typography>
            {/* Ad görünen metinden oluşur (WCAG 2.5.3); eylem yalnızca ekran okuyucuya eklenir */}
            {bekleyenSayisi > 0 && <span className="sr-only">. Derse göre ayrıntıları göster</span>}
          </ButtonBase>
        </Paper>
        <Popover
          open={ozetAnchor !== null}
          anchorEl={ozetAnchor}
          onClose={() => setOzetAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          slotProps={{ paper: { role: 'dialog', 'aria-label': 'Bekleyen teslimler', sx: { width: 380, maxWidth: 'calc(100vw - 32px)', mt: 1, p: 2 } } as object }}
        >
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Bekleyen teslimler · derse göre
          </Typography>
          <Stack spacing={1.5}>
            {dersGruplari.map((g) => (
              <Box key={g.kod} component="section" aria-label={`${g.kod} ${g.ad}`}>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
                  <Typography sx={{ fontWeight: 700 }}>
                    {g.kod}{' '}
                    <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary', fontSize: '0.875rem' }}>
                      {g.ad}
                    </Box>
                  </Typography>
                  <Button component={RouterLink} to={`/derslerim/${encodeURIComponent(g.kod)}`} size="small" sx={{ flexShrink: 0 }}>
                    Derse git
                  </Button>
                </Stack>
                {g.odevler.map((o) => (
                  <Stack key={o.id} direction="row" sx={{ alignItems: 'center', gap: 1, mt: 0.5, pl: 1.5, borderLeft: 2, borderColor: o.kalanGun <= 3 ? 'warning.main' : 'divider' }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {o.baslik}
                      </Typography>
                      <Typography variant="caption" color={o.kalanGun <= 3 ? 'warning.main' : 'text.secondary'} sx={{ fontWeight: 600 }}>
                        {o.sonTeslim} · {o.kalanGun} gün kaldı
                      </Typography>
                    </Box>
                    <Button size="small" variant="outlined" onClick={() => teslimEt(o)} aria-label={`${o.dersKodu} ${o.baslik}: teslim ettim`} sx={{ flexShrink: 0 }}>
                      Teslim ettim
                    </Button>
                  </Stack>
                ))}
              </Box>
            ))}
            {dersGruplari.length === 0 && <Typography variant="body2">Bekleyen teslim kalmadı.</Typography>}
          </Stack>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5 }}>
            “Teslim ettim” yalnızca senin takibin içindir; Pusula'ya dosya gönderilmez.
          </Typography>
        </Popover>
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            NOTLANDIRILAN ÖDEV ORTALAMASI
          </Typography>
          <Typography variant="h2" sx={{ mt: 0.5 }}>
            83,5 / 100
          </Typography>
          <Typography variant="body2" color="text.secondary">
            BİL301 (85) · BİL303 (82)
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            SENKRONİZE SİSTEMLER
          </Typography>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 1 }}>
            <SourceTag sistem="PUSULA" />
            <SourceTag sistem="OBS" />
          </Stack>
        </Paper>
      </Box>

      <SectionCard title="Ödev ve Proje Listesi" tur="odev-listesi" flush action={<SourceTag sistem="PUSULA" />}>
        <Box tabIndex={0} role="region" aria-label="Kaydırılabilir tablo" sx={{ overflowX: 'auto' }}>
          <Table aria-label="Ödevler tablosu">
            <TableHead>
              <TableRow>
                <TableCell sx={{ pl: 3 }}>Ders</TableCell>
                <TableCell>Ödev / Proje Başlığı</TableCell>
                <TableCell>Ağırlık</TableCell>
                <TableCell>Son Teslim Tarihi</TableCell>
                <TableCell>Durum</TableCell>
                <TableCell align="right">Not</TableCell>
                <TableCell align="right" sx={{ pr: 3 }}>
                  İşlem
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {liste.map((o) => (
                <TableRow key={o.id} hover>
                  <TableCell sx={{ pl: 3 }}>
                    <Typography
                      component={RouterLink}
                      to={`/derslerim/${encodeURIComponent(o.dersKodu)}`}
                      sx={{ fontWeight: 700, color: 'text.primary', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                    >
                      {o.dersKodu}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {o.dersAdi}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography sx={{ fontWeight: 600 }}>{o.baslik}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {o.teslimBicimi}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>%{o.agirlikYuzde}</TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {o.sonTeslim}
                    </Typography>
                    {o.durum === 'bekleyen' && !isaretliMi(o) && (
                      <Typography variant="caption" color={o.kalanGun <= 3 ? 'warning.main' : 'text.secondary'} sx={{ fontWeight: 600 }}>
                        {o.kalanGun} gün kaldı
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {o.durum === 'bekleyen' && !isaretliMi(o) && (
                      <Chip size="small" icon={<Clock size={14} />} label="Teslim Bekliyor" color="warning" variant="outlined" />
                    )}
                    {isaretliMi(o) && (
                      <Tooltip title="Bu işareti sen koydun; Pusula'daki teslim durumu değişmez.">
                        <Chip size="small" icon={<UserCheck size={14} />} label="Teslim ettim · senin işaretin" color="info" variant="outlined" tabIndex={0} />
                      </Tooltip>
                    )}
                    {o.durum === 'teslim_edildi' && (
                      <Chip size="small" icon={<CheckCircle2 size={14} />} label="Teslim Edildi · Pusula" color="info" variant="outlined" />
                    )}
                    {o.durum === 'notlandirildi' && (
                      <Chip size="small" icon={<CheckCircle2 size={14} />} label="Notlandırıldı" color="success" variant="outlined" />
                    )}
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    {o.puan !== null ? o.puan : '–'}
                  </TableCell>
                  <TableCell align="right" sx={{ pr: 3 }}>
                    {isaretliMi(o) ? (
                      <Button size="small" color="inherit" startIcon={<Undo2 size={15} />} onClick={() => isaretiKaldir(o)} aria-label={`${o.dersKodu} ${o.baslik}: işareti kaldır`}>
                        İşareti kaldır
                      </Button>
                    ) : o.durum === 'bekleyen' ? (
                      <Tooltip title="Yalnızca senin takibin için; Pusula'ya dosya gönderilmez.">
                        <Button size="small" variant="outlined" startIcon={<CheckCircle2 size={15} />} onClick={() => teslimEt(o)} aria-label={`${o.dersKodu} ${o.baslik}: teslim ettim`}>
                          Teslim ettim
                        </Button>
                      </Tooltip>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        Tamamlandı
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </SectionCard>
      <Snackbar open={geriAl !== null} autoHideDuration={6000} onClose={(_, neden) => neden !== 'clickaway' && setGeriAl(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setGeriAl(null)}
          action={
            geriAl && (
              <Button color="inherit" size="small" onClick={() => isaretiKaldir(geriAl)}>
                Geri al
              </Button>
            )
          }
        >
          {geriAl && `${geriAl.dersKodu} · ${geriAl.baslik} teslim edildi olarak işaretlendi.`}
        </Alert>
      </Snackbar>
    </Box>
  );
}
