import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import { CalendarPlus, CheckCheck } from 'lucide-react';
import { SectionCard } from '@/components/SectionCard';
import { EmptyState } from '@/components/states';
import { indirIcs } from '@/lib/ics';
import { useEtkinlikler } from '@/api/queries';
import dayjs from '@/lib/dayjs';
import { useBildirimler } from '@/features/notifications/useBildirimler';
import { useBildirimStore } from '@/features/notifications/bildirimStore';
import { BildirimSatiri } from '@/features/notifications/BildirimOgesi';
import { BildirimAyarlari } from '@/features/notifications/BildirimAyarlari';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { TUR_ETIKETI } from '@/features/notifications/bildirimEtiketleri';
import type { BildirimTur } from '@/features/notifications/bildirimUret';

/**
 * Bildirimler ve hatırlatmalar (FG-13). Liste, zil menüsüyle aynı kaynaktan (mevcut sorgulardan)
 * türetilir; kurallar Ayarlar'daki eşiklerle aynıdır.
 */
export function NotificationsPage() {
  const navigate = useNavigate();
  const { tumu, okunmamis, yukleniyor } = useBildirimler();
  const hepsiOkundu = useBildirimStore((s) => s.hepsiOkundu);
  const okundu = useBildirimStore((s) => s.okundu);
  const [filtre, setFiltre] = useState<BildirimTur | 'hepsi'>('hepsi');
  const turler = [...new Set(tumu.map((b) => b.tur))];
  const liste = tumu.filter((b) => filtre === 'hepsi' || b.tur === filtre);

  // Takvime aktarma: önümüzdeki 30 günün sınav ve ödevleri
  const bas = dayjs().startOf('day').toISOString();
  const bit = dayjs().add(30, 'day').endOf('day').toISOString();
  const { data: etkinlikler } = useEtkinlikler(bas, bit);
  const takvimeAktar = () =>
    indirIcs(
      'korteks-hatirlatmalar.ics',
      (etkinlikler ?? [])
        .filter((e) => e.tur === 'sinav' || e.tur === 'odev')
        .map((e) => ({
          baslik: `${e.ders_kodu ?? ''} ${e.baslik}`.trim(),
          baslangic: e.tarih,
          sureDk: e.sure_dk ?? 30,
          aciklama: e.yer ?? undefined,
        })),
    );

  return (
    <Box sx={{ maxWidth: 1300, mx: 'auto' }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-end' }, gap: 2, mb: 3 }}
      >
        <Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant="h1">Bildirimler ve hatırlatmalar</Typography>
            <SayfaTuruDugmesi tur="bildirimler" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            Yaklaşan sınav ve ödevler, devamsızlık uyarıları, yeni duyurular ve senkron sorunları.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5}>
          <Button
            variant="outlined"
            startIcon={<CheckCheck size={18} />}
            onClick={() => hepsiOkundu(tumu)}
            disabled={okunmamis === 0}
          >
            Tümünü okundu say
          </Button>
          <Button
            variant="contained"
            startIcon={<CalendarPlus size={18} />}
            onClick={takvimeAktar}
            disabled={!etkinlikler?.length}
          >
            Takvime aktar (.ics)
          </Button>
        </Stack>
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1.25fr 1fr' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        <SectionCard title="Aktif uyarı ve hatırlatmalar" tur="bildirim-liste" flush>
          <Stack
            direction="row"
            spacing={1}
            sx={{ px: 3, py: 1.5, flexWrap: 'wrap', rowGap: 1 }}
            role="group"
            aria-label="Bildirim türü"
          >
            <Chip
              label={`Hepsi (${tumu.length})`}
              color={filtre === 'hepsi' ? 'primary' : 'default'}
              variant={filtre === 'hepsi' ? 'filled' : 'outlined'}
              onClick={() => setFiltre('hepsi')}
              aria-pressed={filtre === 'hepsi'}
            />
            {turler.map((t) => (
              <Chip
                key={t}
                label={`${TUR_ETIKETI[t]} (${tumu.filter((b) => b.tur === t).length})`}
                color={filtre === t ? 'primary' : 'default'}
                variant={filtre === t ? 'filled' : 'outlined'}
                onClick={() => setFiltre(t)}
                aria-pressed={filtre === t}
              />
            ))}
          </Stack>
          {!yukleniyor && liste.length === 0 ? (
            <EmptyState title="Her şey yolunda">
              Yaklaşan sınav, ödev veya devam uyarın yok.
            </EmptyState>
          ) : (
            <Box
              component="ul"
              sx={{ listStyle: 'none', m: 0, p: 0, borderTop: 1, borderColor: 'divider' }}
            >
              {liste.map((b) => (
                <BildirimSatiri
                  key={b.id}
                  b={b}
                  okundu={b.okundu}
                  onAc={(x) => {
                    okundu(x.id, x.imza);
                    navigate(x.hedef);
                  }}
                />
              ))}
            </Box>
          )}
        </SectionCard>

        <Paper variant="outlined" data-tur="bildirim-kurallar" sx={{ p: 3, borderRadius: 3 }}>
          <Typography variant="h2" sx={{ fontSize: '1.125rem', mb: 2 }}>
            Hatırlatma kuralları
          </Typography>
          <BildirimAyarlari />
        </Paper>
      </Box>
    </Box>
  );
}
