import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Avatar,
  Box,
  Divider,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  ArrowLeftRight,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Compass,
} from 'lucide-react';
import { useAuthStore } from '@/features/auth/authStore';
import { useTurStore } from '@/features/tour/turStore';
import { GlobalArama } from '@/features/search/GlobalArama';
import { BildirimZili } from '@/features/notifications/BildirimZili';
import { onbellegiTemizle } from '@/app/onbellek';
import { useBildirimStore } from '@/features/notifications/bildirimStore';
import { basHarfler } from '@/lib/format';
import { endpoints } from '@/api/endpoints';
import { useQueryClient } from '@tanstack/react-query';
import { useColorMode } from '@/app/colorMode';

/** Açık/koyu tema düğmesi; seçim tarayıcıda hatırlanır. */
export function ThemeToggle() {
  const { mode, toggle } = useColorMode();
  const koyu = mode === 'dark';
  return (
    <Tooltip title={koyu ? 'Açık tema' : 'Koyu tema'}>
      <IconButton
        onClick={toggle}
        aria-label={koyu ? 'Açık temaya geç' : 'Koyu temaya geç'}
        aria-pressed={koyu}
        sx={{ border: 1, borderColor: 'divider', width: 44, height: 44 }}
      >
        {koyu ? (
          <Sun size={20} strokeWidth={1.75} aria-hidden />
        ) : (
          <Moon size={20} strokeWidth={1.75} aria-hidden />
        )}
      </IconButton>
    </Tooltip>
  );
}

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const theme = useTheme();
  const masaustu = useMediaQuery(theme.breakpoints.up('md'));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const kullanici = useAuthStore((s) => s.kullanici);
  const setSession = useAuthStore((s) => s.setSession);
  const logout = useAuthStore((s) => s.logout);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const cikis = async () => {
    setAnchor(null);
    try {
      await endpoints.auth.logout();
    } catch {
      /* sunucu yanıt vermese de yerel oturum kapatılır */
    }
    logout();
    useBildirimStore.getState().temizle();
    qc.clear();
    void onbellegiTemizle();
    navigate('/giris', { replace: true });
  };

  const rolDegistir = async () => {
    const hedefEposta =
      kullanici?.rol === 'yonetici' ? 'deniz.yilmaz@ogr.beykent.edu.tr' : 'yonetici@beykent.edu.tr';
    const hedefSifre = kullanici?.rol === 'yonetici' ? 'korteks123' : 'yonetici123';
    try {
      const t = await endpoints.auth.login({ e_posta: hedefEposta, sifre: hedefSifre });
      setSession(t.access_token, t.expires_in, t.kullanici);
      qc.clear();
      navigate(t.kullanici.rol === 'yonetici' ? '/yonetim' : '/', { replace: true });
    } catch {
      /* demo geçiş hatası */
    }
  };

  if (!kullanici) return null;
  const alt =
    kullanici.rol === 'yonetici' ? 'Yönetici' : `${kullanici.bolum} · ${kullanici.sinif}. sınıf`;

  return (
    <Box
      component="header"
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        px: { xs: 2, md: 5 },
        height: { xs: 64, md: 76 },
        // Cam üst bar: içerik altından kayarken bulanık görünür
        bgcolor: 'cam.acilir',
        backdropFilter: 'blur(18px) saturate(150%)',
        WebkitBackdropFilter: 'blur(18px) saturate(150%)',
        borderBottom: 1,
        borderColor: 'divider',
      }}
    >
      {!masaustu && (
        <IconButton onClick={onMenu} aria-label="Menüyü aç" edge="start">
          <MenuIcon size={22} />
        </IconButton>
      )}
      {kullanici.rol === 'ogrenci' ? <GlobalArama /> : <Box sx={{ flex: 1 }} />}
      <Box sx={{ ml: 'auto !important', display: 'flex', alignItems: 'center', gap: 1 }}>
        {import.meta.env.VITE_USE_MOCKS === 'true' && (
          <Tooltip
            title={
              kullanici.rol === 'yonetici'
                ? 'Öğrenci paneline hızlı geç'
                : 'Admin paneline hızlı geç'
            }
          >
            <IconButton
              onClick={rolDegistir}
              aria-label={
                kullanici.rol === 'yonetici' ? 'Öğrenci paneline geç' : 'Admin paneline geç'
              }
              sx={{
                border: 1,
                borderColor: 'divider',
                borderRadius: 2,
                px: 1.25,
                height: 44,
                gap: 0.75,
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: 'text.primary',
              }}
            >
              <ArrowLeftRight size={16} />
              <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                {kullanici.rol === 'yonetici' ? 'Öğrenci' : 'Admin'}
              </Box>
            </IconButton>
          </Tooltip>
        )}
        <ThemeToggle />
      </Box>
      {kullanici.rol === 'ogrenci' && <BildirimZili />}
      <Box
        component="button"
        type="button"
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        data-tur="hesap"
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          border: 0,
          bgcolor: 'transparent',
          cursor: 'pointer',
          p: 0.5,
          borderRadius: 2,
          font: 'inherit',
          color: 'inherit',
          textAlign: 'left',
        }}
      >
        <Avatar
          sx={{
            width: 44,
            height: 44,
            bgcolor: 'secondary.main',
            color: 'secondary.contrastText',
            fontWeight: 700,
            fontSize: '1rem',
          }}
        >
          {basHarfler(kullanici.ad_soyad)}
        </Avatar>
        {!masaustu && <span className="sr-only"> Hesap menüsü, {kullanici.ad_soyad}</span>}
        {masaustu && (
          <Box>
            <Typography sx={{ fontWeight: 600, lineHeight: 1.2 }}>{kullanici.ad_soyad}</Typography>
            <Typography variant="body2" color="text.secondary">
              {alt}
            </Typography>
          </Box>
        )}
      </Box>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Box sx={{ px: 2, py: 1 }}>
          <Typography sx={{ fontWeight: 600 }}>{kullanici.ad_soyad}</Typography>
          <Typography variant="body2" color="text.secondary">
            {kullanici.e_posta}
          </Typography>
        </Box>
        <Divider />
        <MenuItem
          onClick={() => {
            setAnchor(null);
            navigate('/ayarlar');
          }}
        >
          <ListItemIcon>
            <Settings size={18} />
          </ListItemIcon>
          Ayarlar
        </MenuItem>
        <MenuItem
          onClick={() => {
            setAnchor(null);
            navigate('/gizlilik');
          }}
        >
          <ListItemIcon>
            <ShieldCheck size={18} />
          </ListItemIcon>
          Gizlilik ve KVKK
        </MenuItem>
        {/* Tur ilk girişte bir kez kendiliğinden açılır; sonra buradan istenince başlar */}
        {kullanici.rol === 'ogrenci' && (
          <MenuItem
            onClick={() => {
              setAnchor(null);
              navigate('/');
              window.setTimeout(() => useTurStore.getState().baslat('ana'), 400);
            }}
          >
            <ListItemIcon>
              <Compass size={18} />
            </ListItemIcon>
            Tanıtım turunu başlat
          </MenuItem>
        )}
        <MenuItem onClick={cikis}>
          <ListItemIcon>
            <LogOut size={18} />
          </ListItemIcon>
          Çıkış yap
        </MenuItem>
      </Menu>
    </Box>
  );
}
