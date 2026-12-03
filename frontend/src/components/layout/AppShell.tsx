import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { sayfaBasligi } from './sayfaBasligi';
import { Box, Drawer, useMediaQuery, useTheme } from '@mui/material';
import { Sidebar } from './Sidebar';
import { menuKisayoluMu, useMenuStore } from './menuStore';
import { Topbar } from './Topbar';
import { CevrimdisiSeridi } from './CevrimdisiSeridi';
import { SunucuUyarisi } from './SunucuUyarisi';
import { sunucuyuIzle } from '@/app/sunucuDurumu';
import { useQueryClient } from '@tanstack/react-query';
import { KortiFab } from '@/components/korti/KortiFab';
import { useAuthStore } from '@/features/auth/authStore';
import { TanitimTuru } from '@/features/tour/TanitimTuru';
import { CalismaPaneli } from '@/features/study/CalismaPaneli';
import { BildirimIzniPenceresi } from '@/features/notifications/BildirimIzniPenceresi';
import { useBildirimler } from '@/features/notifications/useBildirimler';
import { useTarayiciBildirimleri } from '@/features/notifications/tarayiciBildirimi';

/** Öğrenci oturumunda bildirimleri izler ve izinliyse tarayıcı bildirimi gönderir (FG-13). */
function OgrenciBildirimleri() {
  const { aktif } = useBildirimler();
  useTarayiciBildirimleri(aktif);
  return <BildirimIzniPenceresi />;
}

export const SIDEBAR_WIDTH = 288;
export const SIDEBAR_DAR = 80;

export function AppShell() {
  const theme = useTheme();
  const masaustu = useMediaQuery(theme.breakpoints.up('md'));
  const [acik, setAcik] = useState(false);
  const ogrenci = useAuthStore((s) => s.kullanici?.rol === 'ogrenci');
  const { pathname } = useLocation();
  const ilk = useRef(true);
  const daraltilmis = useMenuStore((s) => s.daraltilmis);
  const qc = useQueryClient();
  // Sunucu yanıt vermezse (internet varken) üst ortada yüzen uyarı (FOG-09)
  useEffect(() => sunucuyuIzle(qc), [qc]);
  const menuDegistir = useMenuStore((s) => s.degistir);

  // Ctrl+B / ⌘B: masaüstünde sol menüyü daraltır ya da genişletir
  useEffect(() => {
    if (!masaustu) return;
    const tus = (e: KeyboardEvent) => {
      if (!menuKisayoluMu(e)) return;
      e.preventDefault();
      menuDegistir();
    };
    window.addEventListener('keydown', tus);
    return () => window.removeEventListener('keydown', tus);
  }, [masaustu, menuDegistir]);

  // Sayfa değişince başlık güncellenir ve odak yeni sayfanın başlığına taşınır (WCAG 2.4.2, 2.4.3).
  // İlk açılışta odak taşınmaz; tarayıcı varsayılanı korunur.
  useEffect(() => {
    document.title = sayfaBasligi(pathname);
    if (ilk.current) {
      ilk.current = false;
      return;
    }
    const t = window.setTimeout(() => {
      const h1 = document.querySelector<HTMLElement>('#icerik h1');
      const hedef = h1 ?? document.getElementById('icerik');
      if (!hedef) return;
      if (h1 && !h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
      hedef.focus({ preventScroll: true });
    }, 50);
    return () => window.clearTimeout(t);
  }, [pathname]);

  return (
    // Arka plandaki yumuşak renk alanları sabit kalır, içerik üstünden kayar; cam kartlar bunu bulanık gösterir
    <Box
      sx={{
        display: 'flex',
        height: '100dvh',
        overflow: 'hidden',
        bgcolor: 'background.default',
        background: (t) => t.palette.cam.zemin,
      }}
    >
      <Box
        component="a"
        href="#icerik"
        sx={{
          position: 'absolute',
          left: -9999,
          '&:focus': {
            left: 16,
            top: 16,
            zIndex: 2000,
            bgcolor: 'background.paper',
            color: 'text.primary',
            p: 1.5,
            borderRadius: 1,
          },
        }}
      >
        İçeriğe geç
      </Box>
      {masaustu ? (
        <Box
          component="aside"
          sx={{
            width: daraltilmis ? SIDEBAR_DAR : SIDEBAR_WIDTH,
            flexShrink: 0,
            borderRight: 1,
            borderColor: 'menu.kenar',
            bgcolor: 'menu.zemin',
            height: '100dvh',
            overflow: 'hidden',
            transition: 'width .28s cubic-bezier(.2,.8,.2,1)',
          }}
        >
          <Sidebar daraltilabilir />
        </Box>
      ) : (
        <Drawer
          open={acik}
          onClose={() => setAcik(false)}
          slotProps={{ paper: { sx: { width: SIDEBAR_WIDTH, bgcolor: 'menu.zemin' } } }}
        >
          <Sidebar onNavigate={() => setAcik(false)} />
        </Drawer>
      )}
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          height: '100dvh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Topbar onMenu={() => setAcik(true)} />
        <CevrimdisiSeridi />
        <SunucuUyarisi />
        <Box
          component="main"
          id="icerik"
          tabIndex={-1}
          sx={{ flex: 1, px: { xs: 2, sm: 3, md: 5 }, py: { xs: 3, md: 4 }, outline: 'none' }}
        >
          <Outlet />
        </Box>
      </Box>
      {ogrenci && <KortiFab />}
      {ogrenci && <OgrenciBildirimleri />}
      {/* Yöneticide öğrenci tanıtım turu kendiliğinden açılmaz; yönetim sayfalarının "?" turları çalışır */}
      <TanitimTuru kendiligindenBaslat={ogrenci} />
      {ogrenci && <CalismaPaneli />}
    </Box>
  );
}
