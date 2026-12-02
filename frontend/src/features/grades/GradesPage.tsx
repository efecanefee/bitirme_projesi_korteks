import { Link as RouterLink, useLocation } from 'react-router';
import { useQueries } from '@tanstack/react-query';
import { Button, Box, Link, Stack, Typography } from '@mui/material';
import { DataTable } from '@/components/DataTable';
import { useDersler, useDevam, useNotlar } from '@/api/queries';
import { endpoints } from '@/api/endpoints';
import { qk } from '@/api/queries';
import { SectionCard } from '@/components/SectionCard';
import { SourceTag } from '@/components/SourceTag';
import { CardSkeleton, ErrorState } from '@/components/states';
import { AttendanceRow } from '@/features/dashboard/DashboardPage';
import { usePopup } from '@/lib/popup';
import { DevamPopup, NeOlurPopup } from '@/features/popups/Popuplar';
import { DisaAktarDugmesi } from '@/components/DisaAktarDugmesi';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import type { Rapor } from '@/lib/disaAktar';
import { HelpCircle } from 'lucide-react';
import { sayi } from '@/lib/format';
import type { FinalGerekliSonuc } from '@/api/types';

function finalMetni(s: FinalGerekliSonuc | undefined) {
  if (!s) return '…';
  switch (s.durum) {
    case 'hesaplandi':
      return String(s.gerekli);
    case 'ulasilamaz':
      return 'Ulaşılamaz';
    case 'zaten_gecti':
      return 'Gerekmiyor';
    default:
      return '–';
  }
}

/** Sıralama: gerekmeyenler başta, ulaşılamayanlar sonda; hesap sunucudaki araçtan gelir. */
function finalSiraDegeri(s: FinalGerekliSonuc | undefined): number | null {
  if (!s || s.durum === 'veri_yok') return null;
  if (s.durum === 'zaten_gecti') return -1;
  if (s.durum === 'ulasilamaz') return 1000;
  return s.gerekli;
}

export function GradesPage() {
  const location = useLocation();
  const devamsizlikGorunumu = location.pathname === '/devamsizlik';
  const dersler = useDersler();
  const notlar = useNotlar();
  const devam = useDevam();
  const devamPopup = usePopup<string>();
  const neOlur = usePopup<{ kod: string; ad: string }>();
  const finaller = useQueries({
    queries: (dersler.data ?? []).map((k) => ({
      queryKey: qk.finalGerekli(k.ders.kod),
      queryFn: () => endpoints.araclar.finalGerekli(k.ders.kod),
    })),
  });

  const finalByKod = new Map(
    (dersler.data ?? []).map((k, i) => [k.ders.kod, finaller[i]?.data] as const),
  );
  const yukleniyor = dersler.isPending || notlar.isPending;
  const hata = dersler.error ?? notlar.error;

  const dersOrtalamasi = (kayitId: number) => {
    const n = (notlar.data ?? []).filter((x) => x.ders_kaydi_id === kayitId && x.puan !== null);
    const agirlik = n.reduce((t, x) => t + x.agirlik, 0);
    if (agirlik === 0) return null;
    return n.reduce((t, x) => t + (x.puan as number) * x.agirlik, 0) / agirlik;
  };

  // Öğrenci dışa aktarma (madde 3): yalnızca ekrandaki sunucu verisi; hesap eklenmez
  const rapor = (): Rapor => ({
    baslik: devamsizlikGorunumu ? 'Devamsızlık durumu' : 'Notlar ve devam',
    aciklama: 'Kaynak: OBS · Korteks',
    tablolar: [
      ...(devamsizlikGorunumu
        ? []
        : [
            {
              baslik: 'Değerlendirmeler',
              sutunlar: ['Ders kodu', 'Ders', 'Değerlendirme', 'Ağırlık (%)', 'Puan'],
              satirlar: (dersler.data ?? []).flatMap((k) =>
                (notlar.data ?? [])
                  .filter((x) => x.ders_kaydi_id === k.id)
                  .map((x) => [
                    k.ders.kod,
                    k.ders.ad,
                    x.baslik,
                    Math.round(x.agirlik * 100),
                    x.puan,
                  ]),
              ),
            },
            {
              baslik: 'Finalden gereken (sunucu aracı)',
              sutunlar: ['Ders kodu', 'Ders', 'Sonuç'],
              satirlar: (dersler.data ?? []).map((k) => [
                k.ders.kod,
                k.ders.ad,
                finalMetni(finalByKod.get(k.ders.kod)),
              ]),
            },
          ]),
      {
        baslik: 'Devam durumu',
        sutunlar: ['Ders kodu', 'Ders', 'Kullanılan', 'Sınır'],
        satirlar: (devam.data ?? []).map((d) => [d.ders_kodu, d.ders_adi, d.kullanilan, d.sinir]),
      },
    ],
  });

  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto' }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-start' }, gap: 2 }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Typography variant="h1">
            {devamsizlikGorunumu ? 'Devamsızlık Durumu' : 'Not Listesi ve Devam'}
          </Typography>
          <SayfaTuruDugmesi tur={devamsizlikGorunumu ? 'devamsizlik' : 'notlar'} />
        </Stack>
        <DisaAktarDugmesi rapor={rapor} disabled={yukleniyor} />
      </Stack>
      <Typography color="text.secondary" sx={{ mt: 0.75, mb: 4 }}>
        {devamsizlikGorunumu
          ? 'Teorik derslerin en az %70’ine devam zorunludur. Ders başına kullanılan ve kalan devamsızlık hakları OBS verisiyle güncellenir.'
          : "Not ve devam bilgileri OBS'den gelir. 'Finalden gereken' sütunu sunucudaki hesaplama aracıyla bulunur."}
      </Typography>

      {hata && (
        <ErrorState
          error={hata}
          onRetry={() => void Promise.all([dersler.refetch(), notlar.refetch()])}
        />
      )}

      <Stack spacing={3}>
        {devamsizlikGorunumu && (
          <SectionCard
            title="Devam durumu"
            flush
            action={<SourceTag sistem="OBS" sonSenkron={devam.data?.[0]?.son_senkron} />}
          >
            {devam.isPending ? (
              <CardSkeleton rows={5} />
            ) : (
              devam.data?.map((d) => (
                <AttendanceRow
                  key={d.ders_kaydi_id}
                  d={d}
                  onAc={(e) => devamPopup.ac(e, d.ders_kodu)}
                />
              ))
            )}
            <Typography
              variant="caption"
              color="text.secondary"
              component="p"
              sx={{ px: 3, py: 2, borderTop: 1, borderColor: 'divider' }}
            >
              Teorik derslerin en az %70'ine devam zorunludur; sınırı aşan öğrenci final ve
              bütünleme sınavlarına giremez (Yönetmelik, Madde 18).
            </Typography>
          </SectionCard>
        )}

        <SectionCard
          title="Bu dönemin notları"
          tur="notlar-tablo"
          flush
          action={<SourceTag sistem="OBS" sonSenkron={notlar.data?.[0]?.son_senkron} />}
        >
          {yukleniyor ? (
            <CardSkeleton rows={5} />
          ) : (
            <DataTable
              satirlar={dersler.data ?? []}
              anahtar={(k) => k.id}
              etiket="Ders notları"
              sayfaBoyutlari={[25]}
              sutunlar={[
                {
                  id: 'ders',
                  baslik: 'Ders',
                  deger: (k) => k.ders.ad,
                  hucre: (k) => (
                    <>
                      <Link
                        component={RouterLink}
                        to={`/derslerim/${encodeURIComponent(k.ders.kod)}`}
                        underline="hover"
                        sx={{ fontWeight: 600 }}
                      >
                        {k.ders.ad}
                      </Link>
                      <Typography variant="body2" color="text.secondary">
                        {k.ders.kod}
                      </Typography>
                    </>
                  ),
                },
                {
                  id: 'degerlendirme',
                  baslik: 'Değerlendirmeler',
                  hucre: (k) => (
                    <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                      {(notlar.data ?? [])
                        .filter((x) => x.ders_kaydi_id === k.id && x.tur !== 'final')
                        .map((x) => (
                          <Typography key={x.id} variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                            <Box component="span" sx={{ color: 'text.secondary' }}>
                              {x.baslik} (%{Math.round(x.agirlik * 100)}):
                            </Box>{' '}
                            <b>{x.puan ?? '–'}</b>
                          </Typography>
                        ))}
                    </Stack>
                  ),
                },
                {
                  id: 'ortalama',
                  baslik: 'Şu ana kadarki ortalama',
                  align: 'right',
                  deger: (k) => dersOrtalamasi(k.id),
                  hucre: (k) => {
                    const ort = dersOrtalamasi(k.id);
                    return (
                      <Box component="span" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {ort === null ? '–' : sayi(ort, 1)}
                      </Box>
                    );
                  },
                },
                {
                  id: 'final',
                  baslik: 'Finalden gereken',
                  align: 'right',
                  deger: (k) => finalSiraDegeri(finalByKod.get(k.ders.kod)),
                  hucre: (k) => {
                    const f = finalByKod.get(k.ders.kod);
                    return (
                      <Box
                        component="span"
                        sx={{
                          fontWeight: 700,
                          color: f?.durum === 'ulasilamaz' ? 'error.main' : 'vurguMetin',
                        }}
                      >
                        {finalMetni(f)}
                      </Box>
                    );
                  },
                },
                {
                  id: 'neolur',
                  baslik: 'Senaryo',
                  align: 'right',
                  kart: 'islem',
                  hucre: (k) => (
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<HelpCircle size={15} />}
                      aria-haspopup="dialog"
                      aria-label={`${k.ders.ad}: ne olur?`}
                      data-tur="ne-olur"
                      onClick={(e) => neOlur.ac(e, { kod: k.ders.kod, ad: k.ders.ad })}
                      sx={{ whiteSpace: 'nowrap' }}
                    >
                      Ne olur?
                    </Button>
                  ),
                },
              ]}
            />
          )}
        </SectionCard>

        {!devamsizlikGorunumu && (
          <SectionCard
            title="Devam durumu"
            flush
            action={<SourceTag sistem="OBS" sonSenkron={devam.data?.[0]?.son_senkron} />}
          >
            {devam.isPending ? (
              <CardSkeleton rows={5} />
            ) : (
              devam.data?.map((d) => (
                <AttendanceRow
                  key={d.ders_kaydi_id}
                  d={d}
                  onAc={(e) => devamPopup.ac(e, d.ders_kodu)}
                />
              ))
            )}
            <Typography
              variant="caption"
              color="text.secondary"
              component="p"
              sx={{ px: 3, py: 2, borderTop: 1, borderColor: 'divider' }}
            >
              Teorik derslerin en az %70'ine devam zorunludur; sınırı aşan öğrenci final ve
              bütünleme sınavlarına giremez (Yönetmelik, Madde 18).
            </Typography>
          </SectionCard>
        )}
      </Stack>
      <DevamPopup kod={devamPopup.oge} anchor={devamPopup.anchor} onKapat={devamPopup.kapat} />
      <NeOlurPopup
        kod={neOlur.oge?.kod ?? null}
        ad={neOlur.oge?.ad}
        anchor={neOlur.anchor}
        onKapat={neOlur.kapat}
      />
    </Box>
  );
}
