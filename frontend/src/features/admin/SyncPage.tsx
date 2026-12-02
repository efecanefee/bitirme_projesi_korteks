import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { DataTable } from '@/components/DataTable';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import dayjs from '@/lib/dayjs';
import { useSenkronBaslat, useSenkronLoglari, useSenkronOzeti } from '@/api/queries';
import { ApiError } from '@/api/client';
import { SourceTag } from '@/components/SourceTag';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/states';
import { FiltreCipleri } from '@/components/FiltreCipleri';
import { useCokluParam } from '@/lib/cokluParam';
import { SISTEM_ETIKETI } from '@/lib/format';
import type { KaynakSistem, SenkronDurum } from '@/api/types';
import { YonetimBasligi } from './YonetimBasligi';
import { eskilikMetni, senkronRaporu, sistemOzeti, sureMetni } from './yonetimYardimci';
import { DisaAktarDugmesi } from '@/components/DisaAktarDugmesi';

const SISTEMLER: { s: KaynakSistem; aciklama: string }[] = [
  { s: 'OBS', aciklama: 'Ders, not, devamsızlık, akademik takvim' },
  { s: 'PUSULA', aciklama: 'Ders etkinlikleri, ödevler, duyurular' },
  { s: 'PSG', aciklama: 'Sınav tarihleri ve salonları' },
];

const DURUM: Record<SenkronDurum, { etiket: string; renk: 'success' | 'error' | 'warning' }> = {
  basarili: { etiket: 'Başarılı', renk: 'success' },
  hatali: { etiket: 'Hatalı', renk: 'error' },
  calisiyor: { etiket: 'Çalışıyor', renk: 'warning' },
};

const tarihSaat = (iso: string) => dayjs(iso).format('D MMMM HH.mm');

export function SyncPage() {
  const { data, isPending, isError, error, refetch } = useSenkronLoglari();
  const baslat = useSenkronBaslat();
  // Son başarılı zaman sunucunun özetinden gelir (FOG-09); günlük 100 kayıtla sınırlı olduğu için tek başına yetmez
  const ozet = useSenkronOzeti();
  const [onay, setOnay] = useState<KaynakSistem | null>(null);
  const [mesaj, setMesaj] = useState<{ tur: 'success' | 'error'; metin: string } | null>(null);
  // Çalışma geçmişi filtreleri (FG-02/03); seçimler adres satırında
  const [params, setParams] = useSearchParams();
  const [sistemSecili, setSistemSecili] = useCokluParam('sistem', 'log_sayfa');
  const [durumSecili, setDurumSecili] = useCokluParam('durum', 'log_sayfa');
  const loglar = data ?? [];
  const filtreli = loglar.filter(
    (l) => (!sistemSecili.length || sistemSecili.includes(l.kaynak_sistem)) && (!durumSecili.length || durumSecili.includes(l.durum)),
  );
  const filtreVar = sistemSecili.length > 0 || durumSecili.length > 0;
  const filtreleriTemizle = () => {
    const p = new URLSearchParams(params);
    ['sistem', 'durum', 'log_sayfa'].forEach((k) => p.delete(k));
    setParams(p, { replace: true });
  };

  const calistir = (s: KaynakSistem) => {
    setOnay(null);
    baslat.mutate(s, {
      onSuccess: () => setMesaj({ tur: 'success', metin: `${SISTEM_ETIKETI[s]} senkronizasyonu başlatıldı.` }),
      onError: (e) => setMesaj({ tur: 'error', metin: e instanceof ApiError ? e.message : `${SISTEM_ETIKETI[s]} senkronizasyonu başlatılamadı.` }),
    });
  };

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      <YonetimBasligi
        baslik="Senkronizasyon"
        tur="yonetimSenkron"
        aciklama="Adaptörler kaynak sistemlerden periyodik olarak salt okuma yapar. Bir sistem erişilemezse öğrenciler son başarılı veriyi tarihiyle görür."
      >
        <DisaAktarDugmesi
          disabled={!data || filtreli.length === 0}
          rapor={() =>
            senkronRaporu(
              filtreli,
              Object.fromEntries((ozet.data ?? []).map((o) => [o.kaynak_sistem, o.son_basarili])),
              filtreVar
                ? `Filtre: ${[sistemSecili.length ? `sistem ${sistemSecili.map((x) => SISTEM_ETIKETI[x as KaynakSistem]).join(', ')}` : '', durumSecili.length ? `durum ${durumSecili.map((x) => DURUM[x as SenkronDurum].etiket).join(', ')}` : ''].filter(Boolean).join(' · ')}`
                : 'Tüm kayıtlar (son 100 çalışma)',
            )
          }
        />
      </YonetimBasligi>

      {mesaj && (
        <Alert severity={mesaj.tur} onClose={() => setMesaj(null)} sx={{ mb: 2 }} role="status">
          {mesaj.metin}
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(3, 1fr)' }, gap: 2, mb: 3 }}>
        {SISTEMLER.map(({ s, aciklama }) => {
          const { son, sonBasarili } = sistemOzeti(data ?? [], s);
          const sonBasariliZaman = ozet.data?.find((o) => o.kaynak_sistem === s)?.son_basarili ?? (sonBasarili ? (sonBasarili.bitis ?? sonBasarili.baslangic) : null);
          const calisiyor = (baslat.isPending && baslat.variables === s) || son?.durum === 'calisiyor';
          return (
            <Paper key={s} data-tur="senkron-karti" variant="outlined" component="section" aria-label={`${SISTEM_ETIKETI[s]} senkronizasyonu`} sx={{ p: 2.5, borderRadius: 3, display: 'flex', flexDirection: 'column' }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                <SourceTag sistem={s} size="md" />
                {son && <Chip size="small" variant="outlined" label={DURUM[son.durum].etiket} color={DURUM[son.durum].renk} />}
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                {aciklama}
              </Typography>
              {isPending ? (
                <Typography sx={{ mt: 1.5 }} color="text.secondary">
                  Yükleniyor…
                </Typography>
              ) : (
                <Box component="dl" sx={{ mt: 1.5, mb: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 1.5, rowGap: 0.5, '& dd': { m: 0, fontVariantNumeric: 'tabular-nums' } }}>
                  <Typography component="dt" variant="body2" color="text.secondary">
                    Son başarılı
                  </Typography>
                  <Typography component="dd" variant="body2" sx={{ fontWeight: 500 }}>
                    {sonBasariliZaman ? tarihSaat(sonBasariliZaman) : 'Henüz yok'}
                  </Typography>
                  <Typography component="dt" variant="body2" color="text.secondary">
                    Son deneme
                  </Typography>
                  <Typography component="dd" variant="body2">
                    {son ? tarihSaat(son.baslangic) : '–'}
                  </Typography>
                </Box>
              )}
              {eskilikMetni(sonBasariliZaman) && (
                <Typography variant="body2" color="warning.main" sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 0.75, fontWeight: 500 }}>
                  <AlertTriangle size={15} aria-hidden /> {eskilikMetni(sonBasariliZaman)}
                </Typography>
              )}
              {son?.durum === 'hatali' && son.hata && (
                <Typography variant="body2" color="error.main" sx={{ mt: 1 }}>
                  {son.hata}
                </Typography>
              )}
              <Box sx={{ mt: 'auto', pt: 2 }}>
                <Button data-tur="senkron-baslat" variant="outlined" size="small" startIcon={<RefreshCw size={16} />} loading={calisiyor} onClick={() => setOnay(s)}>
                  Şimdi senkronize et
                </Button>
              </Box>
            </Paper>
          );
        })}
      </Box>

      <Paper data-tur="calisma-gecmisi" variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
        <Typography variant="h2" sx={{ px: 3, pt: 2.5, pb: 2, fontSize: '1.125rem' }}>
          Çalışma geçmişi
        </Typography>
        {isError && <ErrorState error={error} onRetry={() => void refetch()} />}
        {!isPending && !isError && (
          <Stack data-tur="gecmis-filtreleri" spacing={1.25} sx={{ px: 3, pb: 2 }}>
            <FiltreCipleri
              baslik="Sistem"
              secili={sistemSecili}
              onChange={setSistemSecili}
              secenekler={SISTEMLER.map(({ s }) => ({ deger: s, etiket: SISTEM_ETIKETI[s], sayi: loglar.filter((l) => l.kaynak_sistem === s).length }))}
            />
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 1 }}>
              <FiltreCipleri
                baslik="Durum"
                secili={durumSecili}
                onChange={setDurumSecili}
                secenekler={(Object.keys(DURUM) as SenkronDurum[]).map((d) => ({ deger: d, etiket: DURUM[d].etiket, sayi: loglar.filter((l) => l.durum === d).length }))}
              />
              {filtreVar && (
                <Button size="small" onClick={filtreleriTemizle}>
                  Filtreleri temizle
                </Button>
              )}
            </Stack>
          </Stack>
        )}
        {isPending ? (
          <CardSkeleton rows={5} />
        ) : isError ? null : filtreli.length === 0 && filtreVar ? (
          <EmptyState title="Bu filtrelere uyan kayıt yok" korti={false} action={<Button onClick={filtreleriTemizle}>Filtreleri temizle</Button>} />
        ) : (
            <DataTable
              satirlar={filtreli}
              anahtar={(l) => l.id}
              etiket="Senkronizasyon geçmişi"
              onEk="log_"
              varsayilanSiralama={{ id: 'baslangic', yon: 'desc' }}
              sutunlar={[
                { id: 'sistem', baslik: 'Sistem', hucre: (l) => <SourceTag sistem={l.kaynak_sistem} size="md" />, deger: (l) => l.kaynak_sistem },
                { id: 'baslangic', baslik: 'Başlangıç', hucre: (l) => tarihSaat(l.baslangic), deger: (l) => l.baslangic },
                {
                  id: 'sure',
                  baslik: 'Süre',
                  align: 'right',
                  hucre: (l) => (l.bitis ? sureMetni(dayjs(l.bitis).diff(l.baslangic, 'second')) : '–'),
                  deger: (l) => (l.bitis ? dayjs(l.bitis).diff(l.baslangic, 'second') : null),
                },
                {
                  id: 'durum',
                  baslik: 'Durum',
                  hucre: (l) => <Chip size="small" variant="outlined" label={DURUM[l.durum].etiket} color={DURUM[l.durum].renk} />,
                  deger: (l) => DURUM[l.durum].etiket,
                },
                {
                  id: 'hata',
                  baslik: 'Hata',
                  hucre: (l) =>
                    l.hata ? (
                      <Tooltip title={l.hata}>
                        <Box component="span" sx={{ display: 'block', maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'text.secondary' }}>
                          {l.hata}
                        </Box>
                      </Tooltip>
                    ) : (
                      <Box component="span" sx={{ color: 'text.secondary' }}>
                        –
                      </Box>
                    ),
                  deger: (l) => l.hata,
                },
              ]}
            />
        )}
      </Paper>

      <Dialog open={onay !== null} onClose={() => setOnay(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{onay && `${SISTEM_ETIKETI[onay]} şimdi senkronize edilsin mi?`}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Adaptör kaynak sistemden salt okuma yapar; kaynakta hiçbir veri değişmez. İşlem birkaç dakika sürebilir, durum bu sayfada kendiliğinden güncellenir.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setOnay(null)}>Vazgeç</Button>
          <Button variant="contained" onClick={() => onay && calistir(onay)}>
            Başlat
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
