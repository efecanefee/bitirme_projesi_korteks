import { useMemo, useState } from 'react';
import { Box, Chip, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { CalendarRange } from 'lucide-react';
import { useAkademikTakvim } from '@/api/queries';
import type { AkademikTakvimOlayi, TakvimTur } from '@/api/types';
import { DataTable } from '@/components/DataTable';
import { DisaAktarDugmesi } from '@/components/DisaAktarDugmesi';
import { SectionCard } from '@/components/SectionCard';
import { SourceTag } from '@/components/SourceTag';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/states';
import { indirIcs } from '@/lib/ics';
import dayjs from '@/lib/dayjs';

const TUR: Record<TakvimTur, { ad: string; renk: 'primary' | 'secondary' | 'warning' | 'info' | 'success' | 'default' }> = {
  ders_kaydi: { ad: 'Ders kaydı', renk: 'info' },
  ders_baslangic: { ad: 'Dersler başlıyor', renk: 'secondary' },
  ekle_birak: { ad: 'Ekle-bırak', renk: 'info' },
  ara_sinav: { ad: 'Ara sınav', renk: 'warning' },
  mazeret: { ad: 'Mazeret', renk: 'warning' },
  ders_bitis: { ad: 'Dersler bitiyor', renk: 'secondary' },
  final: { ad: 'Final', renk: 'primary' },
  butunleme: { ad: 'Bütünleme', renk: 'primary' },
  tatil: { ad: 'Tatil', renk: 'success' },
  diger: { ad: 'Diğer', renk: 'default' },
};

const aralik = (o: AkademikTakvimOlayi) =>
  o.baslangic === o.bitis ? dayjs(o.baslangic).format('D MMMM YYYY') : `${dayjs(o.baslangic).format('D MMMM')} – ${dayjs(o.bitis).format('D MMMM YYYY')}`;

/** Akademik takvim (OBS, FG-02): kayıt, sınav dönemleri ve tatiller; veri /akademik-takvim uç noktasından. */
export function AcademicCalendarPage() {
  const { data, isPending, isError, error, refetch } = useAkademikTakvim();
  const donemler = useMemo(() => [...new Set((data ?? []).map((o) => o.donem))], [data]);
  const [donem, setDonem] = useState<string | 'tumu'>('tumu');
  const liste = (data ?? []).filter((o) => donem === 'tumu' || o.donem === donem).sort((a, b) => a.baslangic.localeCompare(b.baslangic));
  const bugun = dayjs().format('YYYY-MM-DD');
  const siradaki = liste.find((o) => o.bitis >= bugun);

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-end' }, gap: 2, mb: 3 }}>
        <Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant="h1">Akademik takvim</Typography>
            <SayfaTuruDugmesi tur="akademikTakvim" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            Kayıt, sınav dönemleri ve tatiller.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
          {donemler.length > 1 && (
            <ToggleButtonGroup size="small" exclusive value={donem} onChange={(_, v) => v && setDonem(v)} aria-label="Dönem" data-tur="donem-sec">
              <ToggleButton value="tumu">Tümü</ToggleButton>
              {donemler.map((d) => (
                <ToggleButton key={d} value={d}>
                  {d}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          )}
          <DisaAktarDugmesi
            disabled={!liste.length}
            ics={() => indirIcs('akademik-takvim.ics', liste.map((o) => ({ baslik: o.baslik, baslangic: `${o.baslangic}T09:00:00`, sureDk: (dayjs(o.bitis).diff(o.baslangic, 'day') + 1) * 24 * 60 - 9 * 60 })))}
            rapor={() => ({
              baslik: 'Akademik takvim',
              aciklama: 'Kaynak: OBS · Korteks',
              tablolar: [{ baslik: 'Olaylar', sutunlar: ['Dönem', 'Olay', 'Tür', 'Tarih'], satirlar: liste.map((o) => [o.donem, o.baslik, TUR[o.tur].ad, aralik(o)]) }],
            })}
          />
        </Stack>
      </Stack>

      {isPending ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : liste.length === 0 ? (
        <EmptyState title="Akademik takvim henüz yayımlanmadı" />
      ) : (
        <>
          {siradaki && (
            <Paper data-tur="siradaki-olay" variant="outlined" sx={{ p: 2.5, borderRadius: 3, mb: 3, display: 'flex', gap: 2, alignItems: 'center' }}>
              <Box sx={{ color: 'vurguMetin' }}>
                <CalendarRange size={28} />
              </Box>
              <Box sx={{ flex: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  {siradaki.baslangic <= bugun ? 'Şu an' : 'Sıradaki'}
                </Typography>
                <Typography sx={{ fontWeight: 700 }}>{siradaki.baslik}</Typography>
                <Typography variant="body2" sx={{ color: 'vurguMetin', fontWeight: 600 }}>
                  {aralik(siradaki)}
                </Typography>
              </Box>
              <SourceTag sistem={siradaki.kaynak_sistem} sonSenkron={siradaki.son_senkron} />
            </Paper>
          )}
          <SectionCard title="Akademik takvim çizelgesi" tur="takvim-cizelgesi" flush>
            <DataTable
              etiket="Akademik takvim"
              sayfaBoyutlari={[25, 50]}
              satirlar={liste}
              anahtar={(o) => o.id}
              satirSx={(o) => ({ '& td': { color: o.bitis < bugun ? 'text.secondary' : 'text.primary' } })}
              sutunlar={[
                { id: 'donem', baslik: 'Dönem', hucre: (o) => o.donem, deger: (o) => o.donem },
                { id: 'olay', baslik: 'Olay', hucre: (o) => <b>{o.baslik}</b>, deger: (o) => o.baslik },
                { id: 'tur', baslik: 'Tür', hucre: (o) => <Chip size="small" variant="outlined" color={TUR[o.tur].renk} label={TUR[o.tur].ad} sx={{ '& .MuiChip-label': { color: 'text.primary' } }} />, deger: (o) => o.tur },
                { id: 'tarih', baslik: 'Tarih', hucre: (o) => aralik(o), deger: (o) => o.baslangic },
              ]}
            />
          </SectionCard>
        </>
      )}
    </Box>
  );
}
