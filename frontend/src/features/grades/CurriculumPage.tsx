import { Box, Chip, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { useMufredat } from '@/api/queries';
import type { MufredatDurum } from '@/api/types';
import { DataTable } from '@/components/DataTable';
import { SectionCard } from '@/components/SectionCard';
import { SourceTag } from '@/components/SourceTag';
import { CardSkeleton, ErrorState } from '@/components/states';

const DURUM: Record<MufredatDurum, { ad: string; renk: 'success' | 'primary' | 'error' | 'default' }> = {
  tamamlandi: { ad: 'Tamamlandı', renk: 'success' },
  aliniyor: { ad: 'Alınıyor', renk: 'primary' },
  kaldi: { ad: 'Kaldı', renk: 'error' },
  alinmadi: { ad: 'Alınmadı', renk: 'default' },
};

/** Müfredat ve AKTS bilgi paketi (OBS): yarıyıl yarıyıl ders planı ve mezuniyet ilerlemesi; /mufredat. */
export function CurriculumPage() {
  const { data, isPending, isError, error, refetch } = useMufredat();

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-end' }, gap: 2, mb: 3 }}>
        <Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant="h1">Müfredat</Typography>
            <SayfaTuruDugmesi tur="mufredat" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            {data ? `${data.bolum}${data.program ? ` · ${data.program}` : ''}` : 'Ders planı ve AKTS bilgi paketi'}
          </Typography>
        </Box>
        {data && <SourceTag sistem={data.kaynak_sistem} sonSenkron={data.son_senkron} />}
      </Stack>

      {isPending ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <Paper variant="outlined" sx={{ p: 3, borderRadius: 3, mb: 3 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 1 }}>
              <Typography sx={{ fontWeight: 600 }}>Mezuniyet ilerlemesi</Typography>
              <Typography variant="body2" color="text.secondary">
                {data.tamamlanan_akts} tamamlandı · {data.alinan_akts} bu dönem · {data.kalan_akts} kaldı · toplam {data.toplam_akts} AKTS
              </Typography>
            </Stack>
            <LinearProgress
              variant="buffer"
              value={data.toplam_akts ? (data.tamamlanan_akts / data.toplam_akts) * 100 : 0}
              valueBuffer={data.toplam_akts ? ((data.tamamlanan_akts + data.alinan_akts) / data.toplam_akts) * 100 : 0}
              aria-label="Mezuniyet ilerlemesi" data-tur="mezuniyet"
              sx={{ height: 10, borderRadius: 5, mt: 1.5 }}
            />
          </Paper>
          <Stack spacing={3}>
            {data.yariyillar.map((y) => (
              <SectionCard tur="mufredat-yariyil"
                key={y.yariyil}
                title={`${y.yariyil}. yarıyıl`}
                flush
                action={
                  <Stack direction="row" spacing={1}>
                    {data.aktif_yariyil === y.yariyil && <Chip size="small" color="primary" label="Bu dönem" />}
                    <Chip size="small" variant="outlined" label={`${y.akts} AKTS`} />
                  </Stack>
                }
              >
                <DataTable
                  etiket={`${y.yariyil}. yarıyıl dersleri`}
                  onEk={`y${y.yariyil}-`}
                  sayfaBoyutlari={[25, 50]}
                  satirlar={y.dersler}
                  anahtar={(x) => x.kod}
                  sutunlar={[
                    { id: 'kod', baslik: 'Kod', hucre: (x) => <b>{x.kod}</b>, deger: (x) => x.kod },
                    { id: 'ad', baslik: 'Ders', hucre: (x) => x.ad, deger: (x) => x.ad },
                    { id: 'tur', baslik: 'Tür', hucre: (x) => (x.tur === 'zorunlu' ? 'Zorunlu' : 'Seçmeli'), deger: (x) => x.tur },
                    { id: 'tu', baslik: 'T+U', align: 'right', hucre: (x) => `${x.teorik}+${x.uygulama}` },
                    { id: 'kredi', baslik: 'Kredi', align: 'right', hucre: (x) => x.kredi, deger: (x) => x.kredi },
                    { id: 'akts', baslik: 'AKTS', align: 'right', hucre: (x) => x.akts, deger: (x) => x.akts },
                    { id: 'harf', baslik: 'Harf', align: 'right', hucre: (x) => x.harf_notu ?? '–', deger: (x) => x.harf_notu },
                    { id: 'durum', baslik: 'Durum', align: 'right', hucre: (x) => <Chip size="small" variant="outlined" color={DURUM[x.durum].renk} label={DURUM[x.durum].ad} />, deger: (x) => x.durum },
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
