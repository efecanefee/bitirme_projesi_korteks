import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { useEtkinlikler } from '@/api/queries';
import type { Etkinlik, SinavTuru } from '@/api/types';
import { DataTable } from '@/components/DataTable';
import { DisaAktarDugmesi } from '@/components/DisaAktarDugmesi';
import { SectionCard } from '@/components/SectionCard';
import { SourceTag } from '@/components/SourceTag';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/states';
import { EtkinlikPopup } from '@/features/popups/Popuplar';
import { indirIcs } from '@/lib/ics';
import { kalanGun, saat, saatTr } from '@/lib/format';
import { usePopup } from '@/lib/popup';
import dayjs from '@/lib/dayjs';

const SINAV_TURU: Record<SinavTuru, string> = { vize: 'Vize', final: 'Final', butunleme: 'Bütünleme', mazeret: 'Mazeret', kisa_sinav: 'Kısa sınav' };

const BAS = dayjs().subtract(6, 'month').startOf('day').toISOString();
const BIT = dayjs().add(6, 'month').endOf('day').toISOString();

/** Sınav takvimi (PSG, FG-03): sınav etkinlikleri ve PSG sınav türü; satıra basınca ayrıntı açılır. */
export function ExamSchedulePage() {
  const { data, isPending, isError, error, refetch } = useEtkinlikler(BAS, BIT, 'sinav');
  const popup = usePopup<Etkinlik>();
  const simdi = dayjs();
  const liste = [...(data ?? [])].sort((a, b) => a.tarih.localeCompare(b.tarih));
  const yaklasan = liste.filter((e) => dayjs(e.tarih).isAfter(simdi));
  const gecmis = liste.filter((e) => !dayjs(e.tarih).isAfter(simdi)).reverse();
  const tur = (e: Etkinlik) => (e.sinav_turu ? SINAV_TURU[e.sinav_turu] : 'Sınav');

  const tablo = (satirlar: Etkinlik[], onEk: string, etiket: string) => (
    <DataTable
      etiket={etiket}
      onEk={onEk}
      satirlar={satirlar}
      anahtar={(e) => e.id}
      sutunlar={[
        { id: 'ders', baslik: 'Ders', hucre: (e) => <b>{e.ders_kodu}</b>, deger: (e) => e.ders_kodu },
        { id: 'sinav', baslik: 'Sınav', hucre: (e) => e.baslik, deger: (e) => e.baslik },
        { id: 'tur', baslik: 'Tür', hucre: (e) => <Chip size="small" variant="outlined" label={tur(e)} />, deger: tur },
        { id: 'tarih', baslik: 'Tarih', hucre: (e) => dayjs(e.tarih).format('D MMMM dddd'), deger: (e) => e.tarih },
        { id: 'saat', baslik: 'Saat', hucre: (e) => saatTr(saat(e.tarih)) },
        { id: 'yer', baslik: 'Salon', hucre: (e) => e.yer ?? '–', deger: (e) => e.yer },
        { id: 'kalan', baslik: 'Kalan', align: 'right', hucre: (e) => kalanGun(e.tarih) },
        {
          id: 'ayrinti',
          baslik: 'Ayrıntı',
          align: 'right',
          kart: 'islem',
          hucre: (e) => (
            <Button size="small" aria-haspopup="dialog" onClick={(ev) => popup.ac(ev, e)}>
              Aç<span className="sr-only"> · {e.ders_kodu} {e.baslik}</span>
            </Button>
          ),
        },
      ]}
    />
  );

  return (
    <Box sx={{ maxWidth: 1300, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-end' }, gap: 2, mb: 3 }}>
        <Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant="h1">Sınav takvimi</Typography>
            <SayfaTuruDugmesi tur="sinavTakvimi" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            PSG'deki vize, final, bütünleme ve mazeret sınavların.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          {liste[0] && <SourceTag sistem={liste[0].kaynak_sistem} sonSenkron={liste[0].son_senkron} />}
          <DisaAktarDugmesi
            disabled={!liste.length}
            ics={() => indirIcs('sinav-takvimi.ics', yaklasan.map((e) => ({ baslik: `${e.ders_kodu ?? ''} ${e.baslik}`.trim(), baslangic: e.tarih, sureDk: e.sure_dk ?? 90, aciklama: e.yer ?? undefined })))}
            rapor={() => ({
              baslik: 'Sınav takvimi',
              aciklama: 'Kaynak: PSG · Korteks',
              tablolar: [{ baslik: 'Sınavlar', sutunlar: ['Ders', 'Sınav', 'Tür', 'Tarih', 'Saat', 'Salon', 'Süre (dk)'], satirlar: liste.map((e) => [e.ders_kodu, e.baslik, tur(e), dayjs(e.tarih).format('D MMMM YYYY'), saatTr(saat(e.tarih)), e.yer, e.sure_dk]) }],
            })}
          />
        </Stack>
      </Stack>
      {isPending ? (
        <CardSkeleton rows={5} />
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : liste.length === 0 ? (
        <EmptyState title="Sınav takvimi henüz yayımlanmadı" />
      ) : (
        <Stack spacing={3}>
          <SectionCard title={`Yaklaşan sınavlar (${yaklasan.length})`} tur="yaklasan-sinavlar" flush>
            {yaklasan.length ? tablo(yaklasan, 'y-', 'Yaklaşan sınavlar') : <EmptyState title="Yaklaşan sınav yok" />}
          </SectionCard>
          {gecmis.length > 0 && <SectionCard title="Geçmiş sınavlar" tur="gecmis-sinavlar" flush>{tablo(gecmis, 'g-', 'Geçmiş sınavlar')}</SectionCard>}
        </Stack>
      )}
      <EtkinlikPopup etkinlik={popup.oge} anchor={popup.anchor} onKapat={popup.kapat} />
    </Box>
  );
}
