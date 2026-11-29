import { Box, Skeleton, Stack, Typography } from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { useDersler } from '@/api/queries';
import { ErrorState } from '@/components/states';
import { indirIcs } from '@/lib/ics';
import dayjs from '@/lib/dayjs';
import { HaftalikProgram } from './HaftalikProgram';
import { DisaAktarDugmesi } from '@/components/DisaAktarDugmesi';

export function CourseSchedulePage() {
  const { data: dersler, isPending, isError, error, refetch } = useDersler();

  const oturumlar = (dersler ?? []).flatMap((k) =>
    k.program.map((p) => ({
      ...p,
      dersKodu: k.ders.kod,
      dersAdi: k.ders.ad,
      kredi: k.ders.kredi,
      ogretimElemani: k.ders.ogretim_elemani,
    })),
  );

  const takvimeAktar = () => {
    const baslangicHafta = dayjs().startOf('isoWeek');
    const icsKayitlari = oturumlar.map((o) => {
      const [saatS, dkS] = o.baslangic.split(':').map(Number);
      const [bitSaat, bitDk] = o.bitis.split(':').map(Number);
      const bas = baslangicHafta.isoWeekday(o.gun).hour(saatS ?? 9).minute(dkS ?? 0);
      const sure = ((bitSaat ?? 10) * 60 + (bitDk ?? 50)) - ((saatS ?? 9) * 60 + (dkS ?? 0));
      return {
        baslik: `${o.dersKodu} · ${o.dersAdi}`,
        baslangic: bas.toISOString(),
        sureDk: sure > 0 ? sure : 50,
        aciklama: `${o.yer} · ${o.ogretimElemani}`,
      };
    });
    indirIcs('haftalik-ders-programi.ics', icsKayitlari);
  };

  return (
    <Box sx={{ maxWidth: 1500, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-end' }, gap: 2, mb: 3 }}>
        <Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant="h1">Ders programı</Typography>
            <SayfaTuruDugmesi tur="dersProgrami" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            OBS derslik oturumları ve Pusula sanal sınıf saatleri haftalık çizelgede
          </Typography>
        </Box>
        <DisaAktarDugmesi
          disabled={oturumlar.length === 0}
          ics={takvimeAktar}
          rapor={() => ({
            baslik: 'Haftalık ders programı',
            aciklama: 'Kaynak: OBS · Korteks',
            tablolar: [
              {
                baslik: 'Oturumlar',
                sutunlar: ['Gün', 'Başlangıç', 'Bitiş', 'Ders kodu', 'Ders', 'Derslik', 'Öğretim elemanı'],
                satirlar: [...oturumlar]
                  .sort((a, b) => a.gun - b.gun || a.baslangic.localeCompare(b.baslangic))
                  .map((o) => [dayjs().isoWeekday(o.gun).format('dddd'), o.baslangic, o.bitis, o.dersKodu, o.dersAdi, o.yer, o.ogretimElemani]),
              },
            ],
          })}
        />
      </Stack>

      {isError && <ErrorState error={error} onRetry={() => void refetch()} />}

      {isPending ? (
        <Skeleton variant="rounded" height={480} sx={{ borderRadius: 3 }} />
      ) : (
        dersler && <HaftalikProgram dersler={dersler} />
      )}
    </Box>
  );
}
