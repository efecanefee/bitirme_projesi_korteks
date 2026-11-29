import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Box, Button, Chip, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { ArrowRight, MessageSquare, Plus, Search, Sparkles } from 'lucide-react';
import { useSohbetler } from '@/api/queries';
import { SectionCard } from '@/components/SectionCard';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/states';
import { sadelestir } from '@/features/search/arama';
import dayjs from '@/lib/dayjs';
import { GRUPLAR, sohbetGrubu } from './sohbetGruplari';

const ORNEK_SORULAR = ['MAT301 finalden kaç almam gerekiyor?', 'Bütünlemeye kimler girebilir?', 'BİL301 sınavım hangi salonda?', 'Ders kaydı ne zaman?'];

/**
 * Sohbet geçmişi (FG-11). Liste /asistan/sohbetler uç noktasından gelir; asistan sayfasındaki
 * geçmiş paneliyle aynı gruplamayı ve aramayı kullanır. Sohbete gidilince ?sohbet=… ile açılır.
 */
export function ChatHistoryPage() {
  const navigate = useNavigate();
  const { data: sohbetler, isPending, isError, error, refetch } = useSohbetler();
  const [sorgu, setSorgu] = useState('');

  const gruplu = useMemo(() => {
    const s = sadelestir(sorgu);
    const liste = [...(sohbetler ?? [])].filter((x) => !s || sadelestir(x.baslik).includes(s)).sort((a, b) => b.son_mesaj.localeCompare(a.son_mesaj));
    return GRUPLAR.map((g) => ({ g, liste: liste.filter((x) => sohbetGrubu(x.son_mesaj) === g) })).filter((x) => x.liste.length > 0);
  }, [sohbetler, sorgu]);

  return (
    <Box sx={{ maxWidth: 1100, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-end' }, gap: 2, mb: 3 }}>
        <Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant="h1">Sohbet geçmişi</Typography>
            <SayfaTuruDugmesi tur="sohbetGecmisi" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            Korti ile yaptığın önceki görüşmeler.
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => navigate('/asistan')} data-tur="yeni-sohbet">
          Yeni sohbet başlat
        </Button>
      </Stack>

      <Stack spacing={3}>
        <SectionCard
          title="Sohbetlerin" tur="sohbet-listesi"
          flush
          action={
            <TextField
              value={sorgu}
              onChange={(e) => setSorgu(e.target.value)}
              placeholder="Sohbetlerde ara" data-tur="sohbet-ara"
              size="small"
              slotProps={{
                htmlInput: { 'aria-label': 'Sohbetlerde ara' },
                input: { startAdornment: <InputAdornment position="start"><Search size={16} /></InputAdornment> },
              }}
            />
          }
        >
          {isPending ? (
            <CardSkeleton rows={4} />
          ) : isError ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : gruplu.length === 0 ? (
            <EmptyState title={sorgu ? 'Eşleşen sohbet yok' : 'Henüz bir sohbet başlatmadın'}>
              {sorgu ? 'Başka bir kelimeyle ara.' : 'Aşağıdaki örnek sorulardan biriyle başlayabilirsin.'}
            </EmptyState>
          ) : (
            gruplu.map(({ g, liste }) => (
              <Box key={g} component="section" aria-label={g}>
                <Typography variant="overline" color="text.secondary" sx={{ display: 'block', px: 3, pt: 2, pb: 0.5 }}>
                  {g}
                </Typography>
                <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                  {liste.map((s) => (
                    <Box component="li" key={s.id} sx={{ borderTop: 1, borderColor: 'divider' }}>
                      <Box
                        component="button"
                        type="button"
                        onClick={() => navigate(`/asistan?sohbet=${s.id}`)}
                        sx={{ width: '100%', display: 'flex', alignItems: 'center', gap: 1.5, px: 3, py: 1.5, border: 0, bgcolor: 'transparent', font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer', '&:hover': { bgcolor: 'yuzeyIkincil' } }}
                      >
                        <MessageSquare size={18} aria-hidden />
                        <Typography sx={{ fontWeight: 600, flex: 1, minWidth: 0 }} noWrap>
                          {s.baslik}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
                          {dayjs(s.son_mesaj).fromNow()}
                        </Typography>
                        <ArrowRight size={16} aria-hidden />
                      </Box>
                    </Box>
                  ))}
                </Box>
              </Box>
            ))
          )}
        </SectionCard>

        <SectionCard title="Örnek sorular" tur="ornek-sorular">
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {ORNEK_SORULAR.map((q) => (
              <Chip key={q} icon={<Sparkles size={15} />} label={q} variant="outlined" onClick={() => navigate(`/asistan?soru=${encodeURIComponent(q)}`)} />
            ))}
          </Stack>
        </SectionCard>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
          <Typography variant="caption" color="text.secondary">
            <b>Gizlilik (FOG-06, KVKK):</b> Değerlendirme iznin kapalıysa sohbetlerin sistem kalitesi analizlerine dahil edilmez. İznini Gizlilik sayfasından değiştirebilirsin.
          </Typography>
        </Paper>
      </Stack>
    </Box>
  );
}
