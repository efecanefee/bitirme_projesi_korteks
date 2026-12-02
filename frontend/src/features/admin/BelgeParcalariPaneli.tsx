import { Box, Chip, Drawer, IconButton, Stack, Typography } from '@mui/material';
import { X } from 'lucide-react';
import { useBelgeParcalari } from '@/api/queries';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/states';
import type { Belge } from '@/api/types';

/**
 * Belgenin parçaları (FG-06): madde sınırlarına göre ayrılan parçalar, madde/sayfa bilgisi ve
 * gömülme durumu. Yönetici parçalamanın doğru olup olmadığını buradan denetler; salt okunurdur.
 */
export function BelgeParcalariPaneli({ belge, onClose }: { belge: Belge | null; onClose: () => void }) {
  const { data, isPending, isError, error, refetch } = useBelgeParcalari(belge?.id ?? null);
  const gomulu = data?.filter((p) => p.gomulu_mu).length ?? 0;

  return (
    <Drawer
      anchor="right"
      open={belge !== null}
      onClose={onClose}
      slotProps={{ paper: { sx: { width: { xs: '100%', sm: 480 } }, 'aria-labelledby': 'parca-baslik' } as object }}
    >
      {belge && (
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Stack direction="row" sx={{ px: 3, pt: 2.5, pb: 2, alignItems: 'flex-start', gap: 1, borderBottom: 1, borderColor: 'divider' }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography id="parca-baslik" variant="h2" sx={{ fontSize: '1.125rem' }}>
                Parçalar
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                {belge.baslik} · v{belge.surum}
              </Typography>
              {data && (
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  {data.length} parça · {gomulu} tanesi vektörlendi
                </Typography>
              )}
            </Box>
            <IconButton aria-label="Paneli kapat" onClick={onClose} edge="end">
              <X size={20} />
            </IconButton>
          </Stack>
          <Box sx={{ flex: 1, overflowY: 'auto', pt: 2 }}>
            {isPending && <CardSkeleton rows={6} />}
            {isError && <ErrorState error={error} onRetry={() => void refetch()} />}
            {data && data.length === 0 && (
              <EmptyState title="Bu sürümün parçası yok" korti={false}>
                {belge.indeks_durumu === 'hatali'
                  ? `İndeksleme başarısız oldu${belge.indeks_hatasi ? `: ${belge.indeks_hatasi}` : '.'}`
                  : 'İndeksleme tamamlanınca parçalar burada görünür.'}
              </EmptyState>
            )}
            {data && data.length > 0 && (
              <Box component="ol" aria-label={`${belge.baslik} parçaları`} sx={{ m: 0, p: 0, listStyle: 'none' }}>
                {data.map((p) => (
                  <Box component="li" key={p.sira} sx={{ px: 3, py: 1.75, borderTop: 1, borderColor: 'divider' }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5, mb: 0.75 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                        #{p.sira}
                      </Typography>
                      {p.madde && <Chip size="small" variant="outlined" label={p.madde} />}
                      {p.sayfa && <Chip size="small" variant="outlined" label={`Sayfa ${p.sayfa}`} />}
                      <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {p.kelime_sayisi} kelime
                      </Typography>
                      <Typography variant="caption" sx={{ ml: 'auto !important', color: p.gomulu_mu ? 'success.main' : 'text.secondary', fontWeight: 500 }}>
                        {p.gomulu_mu ? 'Vektörlendi' : 'Vektör yok'}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                      {p.onizleme}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </Box>
      )}
    </Drawer>
  );
}
