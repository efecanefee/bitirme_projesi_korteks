import { Box, Paper, Skeleton, Tooltip, Typography } from '@mui/material';
import { eksenTavani } from './yonetimYardimci';

/** Hedefe göre durum gösteren gösterge kutusu (FOG-02, FOG-05, FG-12). */
export function StatTile({ etiket, deger, hedef, tamam }: { etiket: string; deger: string; hedef?: string; tamam?: boolean }) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
      <Typography variant="body2" color="text.secondary">
        {etiket}
      </Typography>
      <Typography sx={{ fontSize: '2rem', fontWeight: 600, lineHeight: 1.2, mt: 0.5, fontVariantNumeric: 'tabular-nums' }}>{deger}</Typography>
      {hedef && (
        <Typography variant="body2" sx={{ mt: 0.5, color: tamam ? 'success.main' : 'warning.main', fontWeight: 500 }}>
          {tamam ? '✓ Hedef karşılanıyor' : '! Hedefin dışında'} · {hedef}
        </Typography>
      )}
    </Paper>
  );
}

/** Veri gelirken gösterge kutusunun yerini tutar; sayfa sonradan kaymaz. */
export function StatTileSkeleton() {
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }} aria-hidden>
      <Skeleton width="60%" />
      <Skeleton width="45%" height={44} />
      <Skeleton width="70%" />
    </Paper>
  );
}


interface Nokta {
  etiket: string;
  deger: number;
  ipucu: string;
}

/** Tek serili dikey çubuk grafik: tek renk, yuvarlatılmış uç, hover ipucu, ekran okuyucu tablosu. */
export function BarChart({ veri, baslik, yukseklik = 200 }: { veri: Nokta[]; baslik: string; yukseklik?: number }) {
  const maks = Math.max(...veri.map((v) => v.deger), 1);
  const tavan = eksenTavani(maks);
  const cizgiler = [...new Set([0, 0.5, 1].map((o) => Math.round(tavan * o)))];
  return (
    <Box sx={{ position: 'relative' }}>
      <Box sx={{ position: 'relative', height: yukseklik, display: 'flex', gap: '2px', alignItems: 'flex-end', pl: 5 }} aria-hidden>
        {cizgiler.map((c) => (
          <Box key={c} sx={{ position: 'absolute', left: 40, right: 0, bottom: `${(c / tavan) * 100}%`, borderTop: 1, borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary" sx={{ position: 'absolute', left: -40, top: -9, width: 34, textAlign: 'right' }}>
              {c}
            </Typography>
          </Box>
        ))}
        {veri.map((v) => (
          <Tooltip key={v.etiket} title={v.ipucu} placement="top">
            <Box sx={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', cursor: 'default', zIndex: 1, '&:hover > div': { bgcolor: 'primary.dark' } }}>
              <Box sx={{ width: '100%', maxWidth: 28, mx: 'auto', height: `${(v.deger / tavan) * 100}%`, bgcolor: 'primary.main', borderRadius: '4px 4px 0 0' }} />
            </Box>
          </Tooltip>
        ))}
      </Box>
      <Box sx={{ display: 'flex', gap: '2px', pl: 5, mt: 0.75 }} aria-hidden>
        {veri.map((v, i) => (
          <Typography key={v.etiket} variant="caption" color="text.secondary" sx={{ flex: 1, textAlign: 'center', whiteSpace: 'nowrap', visibility: i % 2 === 0 ? 'visible' : 'hidden' }}>
            {v.etiket}
          </Typography>
        ))}
      </Box>
      <table className="sr-only">
        <caption>{baslik}</caption>
        <tbody>
          {veri.map((v) => (
            <tr key={v.etiket}>
              <th scope="row">{v.etiket}</th>
              <td>{v.ipucu}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Box>
  );
}

/** Yatay çubuklarla oran dağılımı (tek renk; büyüklük kodlar, kimlik değil). */
export function HBarList({ veri }: { veri: { etiket: string; deger: number }[] }) {
  const toplam = veri.reduce((t, v) => t + v.deger, 0) || 1;
  const maks = Math.max(...veri.map((v) => v.deger), 1);
  return (
    <Box component="dl" sx={{ m: 0 }}>
      {veri.map((v) => (
        <Box
          key={v.etiket}
          sx={{
            display: 'grid',
            // Dar ekranda çubuk alt satıra iner, etiket taşmaz
            gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: '150px minmax(0, 1fr) 88px' },
            gridTemplateAreas: { xs: '"e d" "b b"', sm: '"e b d"' },
            columnGap: 2,
            rowGap: 0.75,
            alignItems: 'center',
            py: 1,
          }}
        >
          <Typography component="dt" sx={{ gridArea: 'e', minWidth: 0, overflowWrap: 'anywhere' }}>
            {v.etiket}
          </Typography>
          <Box aria-hidden sx={{ gridArea: 'b', height: 10, borderRadius: '0 4px 4px 0', bgcolor: 'primary.main', width: `${(v.deger / maks) * 100}%`, minWidth: 2 }} />
          <Typography component="dd" sx={{ gridArea: 'd', m: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            {v.deger} <Box component="span" sx={{ color: 'text.secondary' }}>(%{Math.round((v.deger / toplam) * 100)})</Box>
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
