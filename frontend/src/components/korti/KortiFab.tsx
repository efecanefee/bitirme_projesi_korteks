import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { Box, ButtonBase, Tooltip } from '@mui/material';
import { KortiMascot } from './KortiMascot';
import { KortiPencere } from './KortiPencere';
import { SORU_ODAKLA_OLAYI, useKortiStore } from './kortiStore';

/**
 * Sağ altta duran yuvarlak Korti düğmesi ve her sayfada açılan küçük Korti penceresi.
 * Panelde Korti kartı açıkken düğme gizlenir (kart zaten oradadır); kapalıyken kartı açar.
 * Asistan sayfasında soru kutusuna odaklar; diğer sayfalarda pencereyi açıp kapatır.
 */
export function KortiFab() {
  const { pathname } = useLocation();
  const kartKapali = useKortiStore((s) => s.kartKapali);
  const setKartKapali = useKortiStore((s) => s.setKartKapali);
  const pencereAcik = useKortiStore((s) => s.pencereAcik);
  const setPencereAcik = useKortiStore((s) => s.setPencereAcik);
  const dugmeRef = useRef<HTMLButtonElement>(null);

  const panel = pathname === '/';
  const asistan = pathname.startsWith('/asistan');

  // Asistan sayfasına geçilince pencere kapanır; sohbet orada sürer
  useEffect(() => {
    if (asistan && pencereAcik) setPencereAcik(false);
  }, [asistan, pencereAcik, setPencereAcik]);

  const kapat = () => {
    setPencereAcik(false);
    window.setTimeout(() => dugmeRef.current?.focus(), 0);
  };

  const dugmeGizli = panel && !kartKapali && !pencereAcik;
  const tikla = () => {
    if (asistan) window.dispatchEvent(new Event(SORU_ODAKLA_OLAYI));
    else if (panel && kartKapali && !pencereAcik) setKartKapali(false);
    else setPencereAcik(!pencereAcik);
  };
  const etiket = asistan
    ? "Korti'ye soru yaz"
    : pencereAcik
      ? 'Korti penceresini kapat'
      : panel
        ? "Korti'yi aç"
        : "Korti'ye sor";

  return (
    <>
      {pencereAcik && !asistan && <KortiPencere onKapat={kapat} />}
      {!dugmeGizli && (
        <Tooltip title={etiket} placement="left">
          <ButtonBase
            ref={dugmeRef}
            onClick={tikla}
            aria-label={etiket}
            aria-expanded={asistan ? undefined : pencereAcik}
            data-tur="korti"
            sx={{
              position: 'fixed',
              right: { xs: 16, md: 28 },
              // asistan sayfasında soru kutusunun ve gönder düğmesinin üstünde durur
              bottom: asistan ? { xs: 112, md: 120 } : { xs: 16, md: 24 },
              zIndex: (t) => t.zIndex.speedDial,
              width: 68,
              height: 68,
              borderRadius: '50%',
              border: 3,
              borderColor: 'primary.main',
              bgcolor: 'menu.zemin',
              boxShadow: '0 10px 28px rgba(11, 27, 43, 0.28)',
              transition: 'transform .2s ease',
              '&:hover': { transform: 'translateY(-2px)' },
              '&:focus-visible': {
                outline: 3,
                outlineStyle: 'solid',
                outlineColor: 'secondary.main',
                outlineOffset: 3,
              },
            }}
          >
            <KortiMascot state="idle" size={50} mini decorative />
            <Box
              aria-hidden
              sx={{
                position: 'absolute',
                top: 2,
                right: 2,
                width: 14,
                height: 14,
                borderRadius: '50%',
                bgcolor: 'success.main',
                border: 2,
                borderColor: 'menu.zemin',
              }}
            />
          </ButtonBase>
        </Tooltip>
      )}
    </>
  );
}
