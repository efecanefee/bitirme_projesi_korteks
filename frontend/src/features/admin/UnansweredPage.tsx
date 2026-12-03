import { useSearchParams } from 'react-router';
import { Alert, Box, Button, Paper, Snackbar, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { YonetimBasligi } from './YonetimBasligi';
import { useCevaplanamayan, useCozulduIsaretle } from '@/api/queries';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/states';
import { DataTable, type Sutun } from '@/components/DataTable';
import { DisaAktarDugmesi } from '@/components/DisaAktarDugmesi';
import { sayi } from '@/lib/format';
import dayjs from '@/lib/dayjs';
import type { CevaplanamayanSoru } from '@/api/types';
import type { Rapor } from '@/lib/disaAktar';

type Filtre = 'acik' | 'hepsi';

export function UnansweredPage() {
  const { data, isPending, isError, error, refetch } = useCevaplanamayan();
  const cozuldu = useCozulduIsaretle();
  // Son işlem: "Geri al" bildirimi için (işaretleme de geri alma da bildirilir)
  const [sonIslem, setSonIslem] = useState<{ soru: CevaplanamayanSoru; cozuldu: boolean } | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const degistir = (c: CevaplanamayanSoru, deger: boolean) =>
    cozuldu.mutate(
      { id: c.id, cozuldu: deger },
      {
        onSuccess: () => setSonIslem({ soru: c, cozuldu: deger }),
        onError: () => setHata('İşlem kaydedilemedi. Bağlantını kontrol edip tekrar dene.'),
      },
    );
  const [params, setParams] = useSearchParams();
  // Filtre adres satırında tutulur: bağlantı paylaşılınca aynı görünüm açılır
  const filtre: Filtre = params.get('durum') === 'hepsi' ? 'hepsi' : 'acik';
  const setFiltre = (f: Filtre) => {
    const yeni = new URLSearchParams(params);
    if (f === 'acik') yeni.delete('durum');
    else yeni.set('durum', f);
    yeni.delete('sayfa');
    setParams(yeni, { replace: true });
  };
  const liste = (data ?? []).filter((c) => filtre === 'hepsi' || !c.cozuldu);
  // Genel bakıştan gelinen soru vurgulanır ve görünür alana kaydırılır
  const vurgu = Number(params.get('vurgu')) || null;
  useEffect(() => {
    if (!vurgu || !data) return;
    document.getElementById(`soru-${vurgu}`)?.scrollIntoView?.({ block: 'center' });
  }, [vurgu, data]);
  const acikSayisi = (data ?? []).filter((c) => !c.cozuldu).length;

  const sutunlar: Sutun<CevaplanamayanSoru>[] = [
    {
      id: 'soru',
      baslik: 'Soru',
      hucre: (c) => (
        <Box component="span" id={`soru-${c.id}`} aria-current={c.id === vurgu ? 'true' : undefined}>
          {c.soru}
        </Box>
      ),
      deger: (c) => c.soru,
    },
    { id: 'tekrar', baslik: 'Tekrar', align: 'right', hucre: (c) => c.tekrar, deger: (c) => c.tekrar },
    { id: 'benzerlik', baslik: 'En yüksek benzerlik', align: 'right', hucre: (c) => sayi(c.en_yuksek_benzerlik), deger: (c) => c.en_yuksek_benzerlik },
    { id: 'tarih', baslik: 'Son soruluş', hucre: (c) => dayjs(c.tarih).fromNow(), deger: (c) => c.tarih },
    {
      id: 'islem',
      baslik: 'Durum',
      align: 'right',
      kart: 'islem',
      hucre: (c) => {
        const bekliyor = cozuldu.isPending && cozuldu.variables?.id === c.id;
        return c.cozuldu ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
            <Typography variant="body2" color="success.main" sx={{ fontWeight: 500 }}>
              Çözüldü
            </Typography>
            <Tooltip title="Soruyu yeniden açık listeye alır">
              <Button size="small" color="inherit" startIcon={<Undo2 size={15} />} loading={bekliyor} onClick={() => degistir(c, false)} aria-label={`${c.soru}: çözüldü işaretini geri al`}>
                Geri al
              </Button>
            </Tooltip>
          </Stack>
        ) : (
          <Button data-tur="cozuldu-isaretle" size="small" variant="outlined" onClick={() => degistir(c, true)} loading={bekliyor}>
            Çözüldü olarak işaretle
          </Button>
        );
      },
    },
  ];

  const rapor = (): Rapor => ({
    baslik: 'Cevaplanamayan sorular',
    aciklama: filtre === 'acik' ? 'Yalnızca açık sorular' : 'Tüm sorular',
    ozet: [
      { etiket: 'Soru sayısı', deger: String(liste.length) },
      { etiket: 'Toplam tekrar', deger: String(liste.reduce((t, c) => t + c.tekrar, 0)) },
    ],
    tablolar: [
      {
        baslik: 'Sorular',
        sutunlar: ['Soru', 'Tekrar', 'En yüksek benzerlik', 'Son soruluş', 'Durum'],
        satirlar: [...liste]
          .sort((a, b) => b.tekrar - a.tekrar)
          .map((c) => [c.soru, c.tekrar, c.en_yuksek_benzerlik, dayjs(c.tarih).format('D MMMM YYYY HH.mm'), c.cozuldu ? 'Çözüldü' : 'Açık']),
      },
    ],
  });

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      <YonetimBasligi
        baslik="Cevaplanamayan sorular"
        tur="yonetimCevaplanamayan"
        aciklama="Benzerlik eşiğini (0,60) geçemeyen ve “bulunamadı” yanıtı verilen sorular. Sık sorulanlar için ilgili belgeyi yükleyip çözüldü olarak işaretle."
      >
        <DisaAktarDugmesi rapor={rapor} disabled={!data || liste.length === 0} />
      </YonetimBasligi>
      <Stack direction="row" spacing={2} sx={{ mb: 2, alignItems: 'center' }}>
        <ToggleButtonGroup size="small" exclusive value={filtre} onChange={(_, v: Filtre | null) => v && setFiltre(v)} aria-label="Durum filtresi" data-tur="soru-filtre">
          <ToggleButton value="acik">Açık{data ? ` (${acikSayisi})` : ''}</ToggleButton>
          <ToggleButton value="hepsi">Hepsi{data ? ` (${data.length})` : ''}</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
        {isError && (
          <Box sx={{ pt: 2.5 }}>
            <ErrorState error={error} onRetry={() => void refetch()} />
          </Box>
        )}
        {isPending ? (
          <Box sx={{ pt: 2.5 }}>
            <CardSkeleton rows={4} />
          </Box>
        ) : isError ? null : liste.length === 0 ? (
          filtre === 'acik' ? (
            <EmptyState title="Açık soru yok">Asistan son dönemde sorulan tüm soruları kaynaklarda buldu.</EmptyState>
          ) : (
            <EmptyState title="Henüz kayıt yok">Asistanın “bulunamadı” yanıtı verdiği bir soru olmadı.</EmptyState>
          )
        ) : (
          <DataTable satirSx={(c) => (c.id === vurgu ? { bgcolor: 'action.selected' } : {})} satirlar={liste} sutunlar={sutunlar} anahtar={(c) => c.id} etiket="Cevaplanamayan sorular" varsayilanSiralama={{ id: 'tekrar', yon: 'desc' }} />
        )}
      </Paper>
      <Snackbar open={sonIslem !== null} autoHideDuration={6000} onClose={(_, neden) => neden !== 'clickaway' && setSonIslem(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setSonIslem(null)}
          action={
            sonIslem && (
              <Button color="inherit" size="small" onClick={() => { degistir(sonIslem.soru, !sonIslem.cozuldu); setSonIslem(null); }}>
                Geri al
              </Button>
            )
          }
        >
          {sonIslem && (sonIslem.cozuldu ? 'Soru çözüldü olarak işaretlendi.' : 'Soru yeniden açık listeye alındı.')}
        </Alert>
      </Snackbar>
      <Snackbar open={hata !== null} autoHideDuration={6000} onClose={() => setHata(null)}>
        <Alert severity="error" variant="filled" onClose={() => setHata(null)}>
          {hata}
        </Alert>
      </Snackbar>
    </Box>
  );
}
