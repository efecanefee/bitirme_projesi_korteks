import { useId, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Dialog, IconButton, Link, Popover, Typography, useMediaQuery, useTheme } from '@mui/material';
import { ArrowRight, X } from 'lucide-react';

interface Props {
  anchor: HTMLElement | null;
  onKapat: () => void;
  baslik: string;
  /** Başlığın sağındaki kaynak etiketi */
  kaynak?: ReactNode;
  /** Altta ilgili sayfaya kısayol */
  git?: { etiket: string; to: string };
  children: ReactNode;
}

/**
 * Paneldeki ve takvimdeki öğelere basınca açılan küçük bilgi penceresi. Masaüstünde öğenin
 * yanında açılır balon, mobilde alttan açılan pencere. Altta ilgili sayfaya kısayol bulunur.
 */
export function BilgiPopover({ anchor, onKapat, baslik, kaynak, git, children }: Props) {
  const theme = useTheme();
  const mobil = useMediaQuery(theme.breakpoints.down('sm'));
  const id = useId();
  const acik = !!anchor;

  const icerik = (
    <Box sx={{ width: mobil ? '100%' : 360, maxWidth: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, px: 2.5, pt: 2, pb: 1 }}>
        <Typography id={id} variant="h3" component="h2" sx={{ flex: 1, minWidth: 0, fontSize: '1rem', lineHeight: 1.35 }}>
          {baslik}
        </Typography>
        {kaynak && <Box sx={{ flexShrink: 0, mt: 0.25 }}>{kaynak}</Box>}
        <IconButton aria-label="Kapat" size="small" onClick={onKapat} sx={{ mt: -0.5, mr: -1 }}>
          <X size={18} />
        </IconButton>
      </Box>
      <Box sx={{ px: 2.5, pb: git ? 1.5 : 2.5 }}>{children}</Box>
      {git && (
        <Link
          component={RouterLink}
          to={git.to}
          onClick={onKapat}
          underline="none"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            px: 2.5,
            py: 1.5,
            borderTop: 1,
            borderColor: 'divider',
            color: 'vurguMetin',
            fontWeight: 600,
            fontSize: '0.875rem',
            '&:hover': { bgcolor: 'vurguZemin' },
            '&:hover svg': { transform: 'translateX(3px)' },
            '& svg': { transition: 'transform .2s' },
          }}
        >
          {git.etiket} <ArrowRight size={16} aria-hidden />
        </Link>
      )}
    </Box>
  );

  if (mobil) {
    return (
      <Dialog
        open={acik}
        onClose={onKapat}
        fullWidth
        aria-labelledby={id}
        slotProps={{ paper: { sx: { m: 0, position: 'fixed', bottom: 0, left: 0, right: 0, width: '100%', maxWidth: '100%', borderRadius: '20px 20px 0 0' } } }}
      >
        {icerik}
      </Dialog>
    );
  }
  return (
    <Popover
      open={acik}
      anchorEl={anchor}
      onClose={onKapat}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{ paper: { role: 'dialog', 'aria-labelledby': id, sx: { mt: 1, borderRadius: 3, border: 1, borderColor: 'divider' } } as object }}
    >
      {icerik}
    </Popover>
  );
}
