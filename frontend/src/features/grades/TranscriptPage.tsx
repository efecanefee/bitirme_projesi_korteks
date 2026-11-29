import { Box, Chip, Paper, Stack, Typography } from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { Award, GraduationCap, TrendingUp } from 'lucide-react';
import { useTranskript } from '@/api/queries';
import type { DersKaydiDurum, Transkript } from '@/api/types';
import { DataTable } from '@/components/DataTable';
import { DisaAktarDugmesi } from '@/components/DisaAktarDugmesi';
import { SectionCard } from '@/components/SectionCard';
import { SourceTag } from '@/components/SourceTag';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/states';
import { sayi } from '@/lib/format';
import type { Rapor } from '@/lib/disaAktar';

const DURUM: Record<DersKaydiDurum, { ad: string; renk: 'success' | 'error' | 'default' }> = {
  gecti: { ad: 'Geçti', renk: 'success' },
  kaldi: { ad: 'Kaldı', renk: 'error' },
  devam: { ad: 'Devam ediyor', renk: 'default' },
};

const ort = (n: number | null) => (n === null ? '–' : sayi(n, 2));

function Ozet({ simge, etiket, deger, tur }: { simge: React.ReactNode; etiket: string; deger: string; tur?: string }) {
  return (
    <Paper data-tur={tur} variant="outlined" sx={{ p: 2.5, borderRadius: 3, display: 'flex', gap: 2, alignItems: 'center' }}>
      <Box sx={{ color: 'vurguMetin' }}>{simge}</Box>
      <Box>
        <Typography variant="body2" color="text.secondary">
          {etiket}
        </Typography>
        <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{deger}</Typography>
      </Box>
    </Paper>
  );
}

/** Transkript (OBS): dönem dönem dersler, YANO/AGNO ve AKTS; veri /transkript uç noktasından. */
export function TranscriptPage() {
  const { data, isPending, isError, error, refetch } = useTranskript();

  const rapor = (t: Transkript): Rapor => ({
    baslik: 'Transkript',
    aciklama: `AGNO ${ort(t.agno)} · ${t.toplam_akts} AKTS · Kaynak: OBS`,
    tablolar: t.donemler.map((d) => ({
      baslik: `${d.donem} (YANO ${ort(d.yano)} · AGNO ${ort(d.agno)})`,
      sutunlar: ['Kod', 'Ders', 'Kredi', 'AKTS', 'Harf', 'Durum'],
      satirlar: d.dersler.map((x) => [x.kod, x.ad, x.kredi, x.akts, x.harf_notu, DURUM[x.durum].ad]),
    })),
  });

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-end' }, gap: 2, mb: 3 }}>
        <Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant="h1">Transkript</Typography>
            <SayfaTuruDugmesi tur="transkript" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            Dönem dönem aldığın dersler, harf notları ve ortalamaların.
          </Typography>
        </Box>
        {data && (
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <SourceTag sistem={data.kaynak_sistem} sonSenkron={data.son_senkron} />
            <DisaAktarDugmesi rapor={() => rapor(data)} />
          </Stack>
        )}
      </Stack>

      {isPending ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : data.donemler.length === 0 ? (
        <EmptyState title="Transkriptte henüz ders yok" />
      ) : (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2, mb: 3 }}>
            <Ozet simge={<TrendingUp size={28} />} tur="transkript-ozet" etiket="Genel not ortalaması (AGNO)" deger={ort(data.agno)} />
            <Ozet simge={<Award size={28} />} etiket="Tamamlanan AKTS" deger={String(data.toplam_akts)} />
            <Ozet simge={<GraduationCap size={28} />} etiket="Dönem sayısı" deger={String(data.donemler.length)} />
          </Box>
          <Stack spacing={3}>
            {[...data.donemler].reverse().map((d, i) => (
              <SectionCard tur="transkript-donem"
                key={d.donem}
                title={d.donem}
                flush
                action={
                  <Stack direction="row" spacing={1}>
                    <Chip size="small" label={`YANO ${ort(d.yano)}`} variant="outlined" />
                    <Chip size="small" label={`AGNO ${ort(d.agno)}`} variant="outlined" />
                    <Chip size="small" label={`${d.tamamlanan_akts} AKTS`} variant="outlined" />
                  </Stack>
                }
              >
                <DataTable
                  etiket={`${d.donem} dersleri`}
                  onEk={`d${i}-`}
                  sayfaBoyutlari={[25, 50]}
                  satirlar={d.dersler}
                  anahtar={(x) => x.kod}
                  sutunlar={[
                    { id: 'kod', baslik: 'Kod', hucre: (x) => <b>{x.kod}</b>, deger: (x) => x.kod },
                    { id: 'ad', baslik: 'Ders', hucre: (x) => x.ad, deger: (x) => x.ad },
                    { id: 'kredi', baslik: 'Kredi', align: 'right', hucre: (x) => x.kredi, deger: (x) => x.kredi },
                    { id: 'akts', baslik: 'AKTS', align: 'right', hucre: (x) => x.akts ?? '–', deger: (x) => x.akts },
                    { id: 'harf', baslik: 'Harf', align: 'right', hucre: (x) => <b>{x.harf_notu ?? '–'}</b>, deger: (x) => x.harf_notu },
                    { id: 'durum', baslik: 'Durum', align: 'right', hucre: (x) => <Chip size="small" label={DURUM[x.durum].ad} color={DURUM[x.durum].renk} variant="outlined" />, deger: (x) => x.durum },
                  ]}
                />
              </SectionCard>
            ))}
          </Stack>
        </>
      )}
    </Box>
  );
}
