import { Link as RouterLink } from 'react-router';
import { Box, Chip, Link, Stack, Typography } from '@mui/material';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { eskilikMetni } from './yonetimYardimci';
import { useBelgeler, useSenkronOzeti } from '@/api/queries';
import { SectionCard } from '@/components/SectionCard';
import { SourceTag } from '@/components/SourceTag';
import { CardSkeleton, ErrorState } from '@/components/states';
import dayjs from '@/lib/dayjs';
import type { Belge, KaynakSistem, SenkronDurum } from '@/api/types';

const SISTEMLER: KaynakSistem[] = ['OBS', 'PUSULA', 'PSG'];
const SISTEM_ADI: Record<KaynakSistem, string> = { OBS: 'OBS', PUSULA: 'Pusula', PSG: 'PSG' };

const DURUM: Record<SenkronDurum, { etiket: string; renk: 'success' | 'error' | 'warning' }> = {
  basarili: { etiket: 'Başarılı', renk: 'success' },
  hatali: { etiket: 'Hatalı', renk: 'error' },
  calisiyor: { etiket: 'Çalışıyor', renk: 'warning' },
};

/** filtre: Belgeler sayfasında karşılığı olan süzgeç (sorunlu = hatalı + sırada) */
const INDEKS: { durum: Belge['indeks_durumu']; etiket: string; renk: string; filtre?: string }[] = [
  { durum: 'hazir', etiket: 'Hazır', renk: 'success.main' },
  { durum: 'isleniyor', etiket: 'İndeksleniyor', renk: 'warning.main' },
  { durum: 'bekliyor', etiket: 'Sırada', renk: 'text.secondary', filtre: 'indeks=sorunlu' },
  { durum: 'hatali', etiket: 'Hatalı', renk: 'error.main', filtre: 'indeks=sorunlu' },
];

/** Kaynak sistemlerin son başarılı senkronizasyonu (FOG-09, FG-02/03). */
export function KaynakSistemOzeti() {
  const { data, isPending, isError, error, refetch } = useSenkronOzeti();
  return (
    <SectionCard
      title="Kaynak sistemler"
      tur="kaynak-sistemler"
      flush
      action={
        <Link component={RouterLink} to="/yonetim/senkronizasyon" underline="hover" variant="body2">
          Senkronizasyon
        </Link>
      }
    >
      {isPending && <CardSkeleton rows={3} />}
      {isError && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && (
        <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {SISTEMLER.map((s) => {
            const o = data.find((x) => x.kaynak_sistem === s);
            const eski = eskilikMetni(o?.son_basarili);
            return (
              <Box component="li" key={s} sx={{ borderTop: 1, borderColor: 'divider' }}>
                {/* Satır, senkronizasyon geçmişini bu sistemle süzülmüş açar (FG-02/03, FOG-09) */}
                <Box
                  component={RouterLink}
                  to={`/yonetim/senkronizasyon?sistem=${s}`}
                  aria-label={`${SISTEM_ADI[s]}: senkronizasyon geçmişini aç${o?.son_basarili ? `, son başarılı ${dayjs(o.son_basarili).format('D MMMM HH.mm')}` : ''}${eski ? `, ${eski}` : ''}`}
                  sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', px: 3, py: 1.5, color: 'inherit', textDecoration: 'none', '&:hover': { bgcolor: 'action.hover' }, '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: -2 } }}
                >
                <Box sx={{ minWidth: 84 }}>
                  <SourceTag sistem={s} size="md" />
                </Box>
                <Typography variant="body2" sx={{ flex: 1, minWidth: 160, fontVariantNumeric: 'tabular-nums' }}>
                  {o?.son_basarili ? (
                    <>
                      Son başarılı {dayjs(o.son_basarili).format('D MMMM HH.mm')}{' '}
                      <Box component="span" sx={{ color: 'text.secondary' }}>
                        ({dayjs(o.son_basarili).fromNow()})
                      </Box>
                    </>
                  ) : (
                    <Box component="span" sx={{ color: 'text.secondary' }}>
                      Henüz başarılı senkronizasyon yok
                    </Box>
                  )}
                </Typography>
                {o && <Chip size="small" variant="outlined" label={DURUM[o.durum].etiket} color={DURUM[o.durum].renk} />}
                {eski && (
                  <Typography variant="body2" color="warning.main" sx={{ width: '100%', display: 'flex', alignItems: 'center', gap: 0.75, fontWeight: 500 }}>
                    <AlertTriangle size={15} aria-hidden /> {eski}
                  </Typography>
                )}
                <Box component="span" aria-hidden sx={{ display: 'flex', color: 'text.secondary', ml: { xs: 'auto', sm: 0 } }}>
                  <ChevronRight size={16} />
                </Box>
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </SectionCard>
  );
}

/** Asistanın dayandığı belgelerin indeks durumu (FG-06). */
export function BelgeOzeti() {
  const { data, isPending, isError, error, refetch } = useBelgeler();
  const aktif = data?.filter((b) => b.aktif_mi) ?? [];
  return (
    <SectionCard
      title="Belgeler"
      tur="belge-ozeti"
      action={
        <Link component={RouterLink} to="/yonetim/belgeler" underline="hover" variant="body2">
          Belgeleri yönet
        </Link>
      }
    >
      {isPending && <CardSkeleton rows={3} />}
      {isError && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && (
        <Stack spacing={2}>
          <Box>
            <Link component={RouterLink} to="/yonetim/belgeler" underline="hover" color="inherit" aria-label={`${aktif.length} aktif belge: belgeleri aç`} sx={{ fontSize: '2rem', fontWeight: 600, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>
              {aktif.length}
            </Link>
            <Typography variant="body2" color="text.secondary">
              aktif belge aramaya katılıyor · toplam {data.length} sürüm
            </Typography>
          </Box>
          <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 1 }}>
            {INDEKS.map((d) => {
              const n = aktif.filter((b) => b.indeks_durumu === d.durum).length;
              return (
                <Box key={d.durum} sx={{ minWidth: 0 }}>
                  <Typography component="dt" variant="caption" color="text.secondary" noWrap>
                    {d.etiket}
                  </Typography>
                  <Typography component="dd" sx={{ m: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: n > 0 ? d.renk : 'text.primary' }}>
                    {/* Sorunlu durumlar Belgeler sayfasını süzülmüş açar (FG-06) */}
                    {d.filtre && n > 0 ? (
                      <Link component={RouterLink} to={`/yonetim/belgeler?${d.filtre}`} color="inherit" underline="always" aria-label={`${n} ${d.etiket.toLocaleLowerCase('tr-TR')} belge: sorunlu belgeleri göster`}>
                        {n}
                      </Link>
                    ) : (
                      n
                    )}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        </Stack>
      )}
    </SectionCard>
  );
}
