import { useState } from 'react';
import { NavLink, matchPath, useLocation, useNavigate } from 'react-router';
import {
  Badge,
  Box,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  BarChart3,
  Bell,
  BellRing,
  BookMarked,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Gauge,
  GraduationCap,
  History,
  Home,
  LogOut,
  MessageSquare,
  MessageSquareWarning,
  MonitorPlay,
  NotebookPen,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/authStore';
import { useDuyurular, useSenkronOzeti } from '@/api/queries';
import { endpoints } from '@/api/endpoints';
import { KorteksLogo } from '@/components/KorteksLogo';
import { SISTEM_ETIKETI, saat } from '@/lib/format';
import { isikSupurme } from '@/app/efektler';
import { useMenuStore } from './menuStore';

/** Koyu menü üstünde geçen ışık */
const MENU_ISIGI = 'rgba(200, 243, 255, 0.16)';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  end?: boolean;
}

interface NavGroup {
  baslik: string;
  /** Daraltılmış menüde grubu temsil eden simge */
  icon: LucideIcon;
  ogeler: NavItem[];
}

const etkinMi = (pathname: string, { to, end }: NavItem) =>
  !!matchPath({ path: to, end: end ?? false }, pathname);

function GroupHeader({ children, id }: { children: string; id: string }) {
  return (
    <ListSubheader
      component="div"
      id={id}
      disableSticky
      sx={{
        bgcolor: 'transparent',
        lineHeight: 1.8,
        px: 1,
        pt: 1.5,
        pb: 0.25,
        color: 'menu.baslik',
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.09em',
        textTransform: 'uppercase',
      }}
    >
      {children}
    </ListSubheader>
  );
}

function NavItems({
  items,
  onNavigate,
  onBeforeNavigate,
}: {
  items: NavItem[];
  onNavigate?: () => void;
  onBeforeNavigate?: (to: string, e: React.MouseEvent) => void;
}) {
  return (
    <>
      {items.map(({ to, label, icon: Icon, badge, end }) => (
        <Box component="li" key={to} sx={{ listStyle: 'none' }}>
          <ListItemButton
            component={NavLink}
            to={to}
            end={end}
            onClick={(e) => {
              onBeforeNavigate?.(to, e);
              onNavigate?.();
            }}
            sx={{
              borderRadius: 2,
              mb: 0.25,
              py: 0.75,
              px: 1.25,
              color: 'menu.metin',
              ...isikSupurme('1s', MENU_ISIGI),
              transition: 'transform .25s cubic-bezier(.2,.8,.2,1), background-color .2s',
              '@media (hover: hover)': { '&:hover': { transform: 'translateX(5px)' } },
              '@media (prefers-reduced-motion: reduce)': { '&:hover': { transform: 'none' } },
              'html.hareket-azalt &:hover': { transform: 'none' },
              '&:hover': { bgcolor: 'menu.kart' },
              '&.active': {
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                '& .MuiListItemText-primary': { fontWeight: 600 },
              },
              '&.active:hover': { bgcolor: 'primary.light' },
              '&:focus-visible': {
                outline: 2,
                outlineColor: 'menu.metin',
                outlineStyle: 'solid',
                outlineOffset: -2,
              },
            }}
          >
            <ListItemIcon sx={{ minWidth: 34, color: 'inherit' }}>
              <Icon size={18} strokeWidth={1.75} aria-hidden />
            </ListItemIcon>
            <ListItemText
              primary={label}
              slotProps={{ primary: { sx: { fontSize: '0.9125rem' } } }}
            />
            {badge ? (
              <Badge
                badgeContent={badge}
                aria-label={`${badge} okunmamış`}
                sx={{
                  '& .MuiBadge-badge': {
                    position: 'static',
                    transform: 'none',
                    bgcolor: 'menu.rozet',
                    color: 'menu.metin',
                    fontWeight: 600,
                  },
                }}
              />
            ) : null}
          </ListItemButton>
        </Box>
      ))}
    </>
  );
}

/**
 * Son senkronizasyon (FG-04): her kaynak sistem bir çip. Üzerine gelince çip büyür ve kendi
 * renginde parlar; ayrıntılar balonda. Basınca veri kaynakları sayfası açılır.
 */
function SyncStatus({
  daraltilmis,
  hedef,
  onNavigate,
}: {
  daraltilmis: boolean;
  hedef: string;
  onNavigate?: () => void;
}) {
  const { data } = useSenkronOzeti();
  const navigate = useNavigate();
  return (
    <Box
      component="section"
      aria-label="Son senkronizasyon"
      sx={{
        mx: 0.5,
        mt: 1.5,
        p: daraltilmis ? 0.75 : 1.25,
        borderRadius: 2.5,
        bgcolor: 'menu.kart',
      }}
    >
      {!daraltilmis && (
        <Typography
          variant="caption"
          sx={{ display: 'block', mb: 0.75, px: 0.5, fontWeight: 600, color: 'menu.metin' }}
        >
          Son senkronizasyon
        </Typography>
      )}
      <Box
        sx={{
          display: 'flex',
          flexDirection: daraltilmis ? 'column' : 'row',
          gap: 0.75,
          alignItems: 'center',
        }}
      >
        {(data ?? []).map((s) => {
          const hatali = s.durum === 'hatali';
          const zaman = s.son_basarili ? saat(s.son_basarili) : '–';
          const etiket = `${SISTEM_ETIKETI[s.kaynak_sistem]}: son başarılı senkron ${zaman}${hatali ? ', son deneme hatalı' : ''}`;
          return (
            <Tooltip key={s.kaynak_sistem} title={etiket} placement={daraltilmis ? 'right' : 'top'} describeChild={!daraltilmis}>
              <Box
                component="button"
                type="button"
                // Genişken görünen metin ("OBS 14:32") düğmenin adıdır (WCAG 2.5.3); dar şeritte metin olmadığı için ad verilir
                aria-label={daraltilmis ? etiket : undefined}
                onClick={() => {
                  onNavigate?.();
                  navigate(hedef);
                }}
                sx={(t) => ({
                  ...(isikSupurme('0.9s', MENU_ISIGI) as object),
                  flex: daraltilmis ? 'none' : 1,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: daraltilmis ? 'row' : 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: daraltilmis ? 0 : 0.25,
                  p: daraltilmis ? 0.75 : '6px 4px',
                  border: 1,
                  borderColor: hatali ? t.palette.primary.light : 'rgba(200, 243, 255, 0.14)',
                  borderRadius: 2,
                  bgcolor: 'rgba(200, 243, 255, 0.05)',
                  color: 'menu.metin',
                  font: 'inherit',
                  cursor: 'pointer',
                  transition:
                    'transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s, border-color .3s',
                  '&:hover, &:focus-visible': {
                    transform: 'scale(1.12) translateY(-2px)',
                    borderColor: t.palette.sistem[s.kaynak_sistem],
                    boxShadow: `0 0 0 3px ${t.palette.sistem[s.kaynak_sistem]}55, 0 6px 16px ${t.palette.sistem[s.kaynak_sistem]}55`,
                    zIndex: 2,
                  },
                  '&:focus-visible': {
                    outline: `2px solid ${t.palette.menu.metin}`,
                    outlineOffset: 2,
                  },
                  '@media (prefers-reduced-motion: reduce)': {
                    '&:hover, &:focus-visible': { transform: 'none' },
                  },
                  'html.hareket-azalt &:hover, html.hareket-azalt &:focus-visible': {
                    transform: 'none',
                  },
                })}
              >
                <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <Box
                    component="span"
                    aria-hidden
                    sx={(t) => ({
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      bgcolor: `sistem.${s.kaynak_sistem}`,
                      boxShadow: `0 0 6px ${t.palette.sistem[s.kaynak_sistem]}`,
                    })}
                  />
                  {!daraltilmis && (
                    <Typography
                      component="span"
                      variant="caption"
                      sx={{ fontWeight: 600, color: 'menu.metin', lineHeight: 1.2 }}
                    >
                      {SISTEM_ETIKETI[s.kaynak_sistem]}
                    </Typography>
                  )}
                </Box>
                {!daraltilmis && (
                  <Typography
                    component="span"
                    variant="caption"
                    sx={{
                      fontSize: 11,
                      fontVariantNumeric: 'tabular-nums',
                      lineHeight: 1.2,
                      color: hatali ? 'primary.light' : 'menu.metinIkincil',
                    }}
                  >
                    {hatali ? `Hatalı · ${zaman}` : zaman}
                  </Typography>
                )}
                {!daraltilmis && (
                  <Box component="span" className="sr-only">
                    , veri kaynakları sayfasını aç
                  </Box>
                )}
              </Box>
            </Tooltip>
          );
        })}
      </Box>
    </Box>
  );
}

/** Daraltılmış menüde bir grup: simgeye basınca grubun sayfaları sağda açılır menüde listelenir. */
function DarGrup({
  grup,
  onBeforeNavigate,
}: {
  grup: NavGroup;
  onBeforeNavigate?: (to: string, e: React.MouseEvent) => void;
}) {
  const { pathname } = useLocation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const etkin = grup.ogeler.some((o) => etkinMi(pathname, o));
  const Icon = grup.icon;
  const rozet = grup.ogeler.reduce((t, o) => t + (o.badge ?? 0), 0);
  const menuId = `dar-menu-${grup.baslik.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9ğüşıöç]+/g, '-')}`;
  return (
    <Box
      component="li"
      sx={{ listStyle: 'none', display: 'flex', justifyContent: 'center', mb: 0.5 }}
    >
      <Tooltip title={grup.baslik} placement="right">
        <IconButton
          aria-label={grup.baslik}
          aria-haspopup="menu"
          aria-expanded={!!anchor}
          aria-controls={anchor ? menuId : undefined}
          aria-current={etkin ? 'page' : undefined}
          onClick={(e) => setAnchor(e.currentTarget)}
          sx={{
            ...(isikSupurme('1s', MENU_ISIGI) as object),
            width: 48,
            height: 44,
            borderRadius: 2,
            color: etkin ? 'primary.contrastText' : 'menu.metin',
            bgcolor: etkin ? 'primary.main' : 'transparent',
            transition: 'transform .25s cubic-bezier(.2,.8,.2,1), background-color .2s',
            '&:hover': { bgcolor: etkin ? 'primary.light' : 'menu.kart', transform: 'scale(1.06)' },
            '&:focus-visible': {
              outline: 2,
              outlineColor: 'menu.metin',
              outlineStyle: 'solid',
              outlineOffset: -2,
            },
          }}
        >
          <Badge variant="dot" invisible={!rozet} color="primary" overlap="circular">
            <Icon size={20} strokeWidth={1.75} aria-hidden />
          </Badge>
        </IconButton>
      </Tooltip>
      <Menu
        id={menuId}
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { ml: 1, minWidth: 230 } }, list: { 'aria-label': grup.baslik } }}
      >
        <ListSubheader
          component="div"
          sx={{
            lineHeight: 2.4,
            fontWeight: 700,
            fontSize: 12,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            bgcolor: 'transparent',
          }}
        >
          {grup.baslik}
        </ListSubheader>
        {grup.ogeler.map((o) => {
          const OIcon = o.icon;
          const secili = etkinMi(pathname, o);
          return (
            <MenuItem
              key={o.to}
              component={NavLink}
              to={o.to}
              end={o.end}
              selected={secili}
              onClick={(e: React.MouseEvent) => {
                onBeforeNavigate?.(o.to, e);
                setAnchor(null);
              }}
              sx={{ gap: 1.25, py: 1 }}
            >
              <OIcon size={18} strokeWidth={1.75} aria-hidden />
              <Box component="span" sx={{ flex: 1 }}>
                {o.label}
              </Box>
              {o.badge ? (
                <Box component="span" sx={{ fontSize: 12, fontWeight: 700, color: 'vurguMetin' }}>
                  {o.badge}
                </Box>
              ) : null}
            </MenuItem>
          );
        })}
      </Menu>
    </Box>
  );
}

/** Daraltılmış menüde doğrudan bağlantı (yönetici sayfaları, çıkış). */
function DarBaglanti({
  item,
  onClick,
}: {
  item: NavItem;
  onClick?: (e: React.MouseEvent) => void;
}) {
  const Icon = item.icon;
  return (
    <Box
      component="li"
      sx={{ listStyle: 'none', display: 'flex', justifyContent: 'center', mb: 0.5 }}
    >
      <Tooltip title={item.label} placement="right">
        <IconButton
          component={NavLink}
          to={item.to}
          end={item.end}
          aria-label={item.label}
          onClick={onClick}
          sx={{
            ...(isikSupurme('1s', MENU_ISIGI) as object),
            width: 48,
            height: 44,
            borderRadius: 2,
            color: 'menu.metin',
            '&:hover': { bgcolor: 'menu.kart', transform: 'scale(1.06)' },
            '&.active': { bgcolor: 'primary.main', color: 'primary.contrastText' },
            '&:focus-visible': {
              outline: 2,
              outlineColor: 'menu.metin',
              outlineStyle: 'solid',
              outlineOffset: -2,
            },
          }}
        >
          <Icon size={20} strokeWidth={1.75} aria-hidden />
        </IconButton>
      </Tooltip>
    </Box>
  );
}

/**
 * Sol menü. Masaüstünde ok düğmesi ya da Ctrl+B ile simge şeridine küçülür (seçim hatırlanır);
 * mobilde açılır kapanır çekmece olarak kalır (`daraltilabilir` false).
 */
export function Sidebar({
  onNavigate,
  daraltilabilir = false,
}: {
  onNavigate?: () => void;
  daraltilabilir?: boolean;
}) {
  const menuDar = useMenuStore((s) => s.daraltilmis);
  const menuDegistir = useMenuStore((s) => s.degistir);
  const daraltilmis = daraltilabilir && menuDar;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const rol = useAuthStore((s) => s.kullanici?.rol);
  const setSession = useAuthStore((s) => s.setSession);
  const logout = useAuthStore((s) => s.logout);
  const { data: duyurular } = useDuyurular();
  const okunmamis = duyurular?.filter((d) => !d.okundu).length;

  const ogrenciSayfasinaGec = async (to: string, e: React.MouseEvent) => {
    if (rol === 'yonetici' && to !== '/gizlilik') {
      e.preventDefault();
      try {
        const t = await endpoints.auth.login({
          e_posta: 'deniz.yilmaz@ogr.beykent.edu.tr',
          sifre: 'korteks123',
        });
        setSession(t.access_token, t.expires_in, t.kullanici);
        qc.clear();
        navigate(to);
      } catch {
        /* demo geçiş hatası */
      }
    }
  };

  const cikisYap = async () => {
    onNavigate?.();
    try {
      await endpoints.auth.logout();
    } catch {
      /* sunucu hatası olsa bile yerel oturum kapatılır */
    }
    logout();
    qc.clear();
    navigate('/giris', { replace: true });
  };

  const ogrenciGruplari: NavGroup[] = [
    {
      baslik: 'Genel',
      icon: Home,
      ogeler: [
        { to: '/', label: 'Ana Panel', icon: Home, end: true },
        { to: '/duyurular', label: 'Duyurular', icon: Bell, badge: okunmamis },
        { to: '/akademik-takvim', label: 'Akademik Takvim', icon: CalendarRange },
      ],
    },
    {
      baslik: 'Derslerim',
      icon: BookOpen,
      ogeler: [
        { to: '/derslerim', label: 'Alınan Dersler', icon: BookOpen },
        { to: '/ders-programi', label: 'Ders Programı', icon: CalendarClock },
        { to: '/ders-icerikleri', label: 'Ders İçerikleri (Pusula)', icon: FolderOpen },
        { to: '/odevler', label: 'Ödevler', icon: NotebookPen },
      ],
    },
    {
      baslik: 'Notlar ve Durum',
      icon: BarChart3,
      ogeler: [
        { to: '/notlar', label: 'Not Listesi', icon: BarChart3 },
        { to: '/devamsizlik', label: 'Devamsızlık Durumu', icon: ClipboardCheck },
        { to: '/transkript', label: 'Transkript (AGNO)', icon: FileSpreadsheet },
        { to: '/mufredat', label: 'Müfredat Bilgi Paketi', icon: BookMarked },
      ],
    },
    {
      baslik: 'Sınavlar',
      icon: GraduationCap,
      ogeler: [
        { to: '/sinav-takvimi', label: 'Sınav Takvimi (PSG)', icon: GraduationCap },
        { to: '/sanal-sinif', label: 'Çevrim İçi Sınav & Sanal Sınıf', icon: MonitorPlay },
        { to: '/takvim', label: 'Aylık Takvim', icon: CalendarDays },
      ],
    },
    {
      baslik: 'Asistan',
      icon: MessageSquare,
      ogeler: [
        { to: '/asistan', label: 'Korteks Asistan', icon: MessageSquare },
        { to: '/sohbet-gecmisi', label: 'Sohbet Geçmişi', icon: History },
      ],
    },
    {
      baslik: 'Hesap',
      icon: UserCheck,
      ogeler: [
        { to: '/profil', label: 'Profil ve Danışman', icon: UserCheck },
        { to: '/bildirimler', label: 'Bildirimler & Hatırlatma', icon: BellRing },
        { to: '/veri-kaynaklari', label: 'Veri Kaynakları & Senkron', icon: Database },
        { to: '/gizlilik', label: 'Gizlilik ve KVKK', icon: ShieldCheck },
      ],
    },
  ];

  const yonetici: NavItem[] = [
    { to: '/yonetim', label: 'İstatistikler (Genel Bakış)', icon: Gauge, end: true },
    { to: '/yonetim/belgeler', label: 'Belge Yönetimi', icon: FileText },
    { to: '/yonetim/cevaplanamayan', label: 'Cevaplanamayan Sorular', icon: MessageSquareWarning },
    { to: '/yonetim/senkronizasyon', label: 'Senkronizasyon Logları', icon: RefreshCw },
  ];

  const kisayol = navigator.platform?.toLowerCase().includes('mac') ? '⌘B' : 'Ctrl+B';
  const okDugmesi = daraltilabilir && (
    <Tooltip
      title={`${daraltilmis ? 'Menüyü genişlet' : 'Menüyü daralt'} (${kisayol})`}
      placement="right"
    >
      <IconButton
        onClick={menuDegistir}
        aria-label={daraltilmis ? 'Menüyü genişlet' : 'Menüyü daralt'}
        aria-expanded={!daraltilmis}
        aria-keyshortcuts="Control+B"
        data-tur="menu-daralt"
        sx={{
          color: 'menu.metinIkincil',
          border: 1,
          borderColor: 'rgba(200, 243, 255, 0.14)',
          borderRadius: 2,
          width: 36,
          height: 36,
          '&:hover': { color: 'menu.metin', bgcolor: 'menu.kart' },
          '&:focus-visible': { outline: 2, outlineColor: 'menu.metin', outlineStyle: 'solid' },
        }}
      >
        {daraltilmis ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
      </IconButton>
    </Tooltip>
  );
  const senkronHedefi = rol === 'yonetici' ? '/yonetim/senkronizasyon' : '/veri-kaynaklari';

  if (daraltilmis) {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          height: '100%',
          py: 2,
          px: 1,
        }}
      >
        <Box
          sx={{ pb: 1.5, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}
        >
          <KorteksLogo theme="dark" variant="mark" size={36} title="Korteks ana sayfa" />
          {okDugmesi}
        </Box>
        <Box
          component="nav"
          aria-label="Ana menü"
          sx={{ flex: 1, overflowY: 'auto', width: '100%', '&::-webkit-scrollbar': { width: 0 } }}
        >
          <List disablePadding>
            {rol === 'yonetici' && (
              <>
                {yonetici.map((o) => (
                  <DarBaglanti key={o.to} item={o} />
                ))}
                <Box component="li" sx={{ listStyle: 'none' }} role="presentation">
                  <Divider sx={{ borderColor: 'menu.kenar', my: 1 }} />
                </Box>
              </>
            )}
            {ogrenciGruplari.map((grup) => (
              <DarGrup key={grup.baslik} grup={grup} onBeforeNavigate={ogrenciSayfasinaGec} />
            ))}
            <Box
              component="li"
              sx={{ listStyle: 'none', display: 'flex', justifyContent: 'center', mt: 0.5 }}
            >
              <Tooltip title="Çıkış" placement="right">
                <IconButton
                  aria-label="Çıkış"
                  onClick={cikisYap}
                  sx={{
                    width: 48,
                    height: 44,
                    borderRadius: 2,
                    color: 'menu.metinIkincil',
                    '&:hover': { bgcolor: 'menu.kart', color: 'menu.metin' },
                  }}
                >
                  <LogOut size={20} strokeWidth={1.75} aria-hidden />
                </IconButton>
              </Tooltip>
            </Box>
          </List>
        </Box>
        <SyncStatus daraltilmis hedef={senkronHedefi} />
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2 }}>
      <Box sx={{ px: 1, pb: 2, pt: 0.5, position: 'relative' }}>
        <Box
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
        >
          <KorteksLogo theme="dark" size={40} title="Korteks ana sayfa" />
          {okDugmesi}
        </Box>
        {rol === 'yonetici' && (
          <Typography
            variant="caption"
            sx={{
              display: 'block',
              mt: 0.5,
              pl: 0.5,
              color: 'menu.metinIkincil',
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}
          >
            Yönetim paneli
          </Typography>
        )}
      </Box>
      <Box
        component="nav"
        aria-label="Ana menü"
        sx={{
          flex: 1,
          overflowY: 'auto',
          pr: 0.5,
          '&::-webkit-scrollbar': { width: 5 },
          '&::-webkit-scrollbar-thumb': { bgcolor: 'menu.kenar', borderRadius: 3 },
        }}
      >
        <List disablePadding>
          {rol === 'yonetici' && (
            <Box component="li" sx={{ listStyle: 'none' }}>
              <GroupHeader id="menu-grup-yonetici">Yönetici Menüsü</GroupHeader>
              <Box component="ul" aria-labelledby="menu-grup-yonetici" sx={{ m: 0, p: 0 }}>
                <NavItems items={yonetici} onNavigate={onNavigate} />
              </Box>
            </Box>
          )}
          {ogrenciGruplari.map((grup, i) => (
            <Box component="li" key={grup.baslik} sx={{ listStyle: 'none' }}>
              <GroupHeader id={`menu-grup-${i}`}>{grup.baslik}</GroupHeader>
              <Box component="ul" aria-labelledby={`menu-grup-${i}`} sx={{ m: 0, p: 0 }}>
                <NavItems
                  items={grup.ogeler}
                  onNavigate={onNavigate}
                  onBeforeNavigate={ogrenciSayfasinaGec}
                />
              </Box>
            </Box>
          ))}
          <Box component="li" sx={{ listStyle: 'none' }}>
            <ListItemButton
              onClick={cikisYap}
              sx={{
                borderRadius: 2,
                mt: 0.5,
                py: 0.75,
                px: 1.25,
                color: 'menu.metinIkincil',
                '&:hover': { bgcolor: 'menu.kart', color: 'menu.metin' },
              }}
            >
              <ListItemIcon sx={{ minWidth: 34, color: 'inherit' }}>
                <LogOut size={18} strokeWidth={1.75} aria-hidden />
              </ListItemIcon>
              <ListItemText
                primary="Çıkış"
                slotProps={{ primary: { sx: { fontSize: '0.9125rem' } } }}
              />
            </ListItemButton>
          </Box>
        </List>
      </Box>
      <SyncStatus daraltilmis={false} hedef={senkronHedefi} onNavigate={onNavigate} />
    </Box>
  );
}
