import { useLocation } from 'react-router';
import { Badge, IconButton, Tooltip } from '@mui/material';
import { HelpCircle } from 'lucide-react';
import { useTurStore } from './turStore';
import { TURLAR } from './turlar';

/** Adrese göre sayfa adı; ipucu turun değil bulunulan sayfanın adını söyler. */
const SAYFA_ADLARI: Record<string, string> = {
  '/': 'Panel',
  '/derslerim': 'Derslerim',
  '/ders-programi': 'Ders programı',
  '/ders-icerikleri': 'Ders içerikleri',
  '/odevler': 'Ödevler',
  '/notlar': 'Notlar',
  '/devamsizlik': 'Devamsızlık',
  '/transkript': 'Transkript',
  '/mufredat': 'Müfredat',
  '/sinav-takvimi': 'Sınav takvimi',
  '/sanal-sinif': 'Sanal sınıf',
  '/takvim': 'Takvim',
  '/akademik-takvim': 'Akademik takvim',
  '/duyurular': 'Duyurular',
  '/asistan': 'Asistan',
  '/sohbet-gecmisi': 'Sohbet geçmişi',
  '/profil': 'Profil',
  '/bildirimler': 'Bildirimler',
  '/veri-kaynaklari': 'Veri kaynakları',
  '/ayarlar': 'Ayarlar',
  '/yonetim': 'Genel bakış',
  '/yonetim/belgeler': 'Belgeler',
  '/yonetim/cevaplanamayan': 'Cevaplanamayan sorular',
  '/yonetim/senkronizasyon': 'Senkronizasyon',
};

function sayfaAdi(pathname: string): string | undefined {
  if (pathname.startsWith('/derslerim/')) return 'Ders detayı';
  return SAYFA_ADLARI[pathname.replace(/\/+$/, '') || '/'];
}

/** Sayfa başlığındaki "?" : o sayfanın kısa turunu başlatır; görülmemişse küçük nokta taşır. */
export function SayfaTuruDugmesi({ tur }: { tur: keyof typeof TURLAR }) {
  const { pathname } = useLocation();
  const baslat = useTurStore((s) => s.baslat);
  const goruldu = useTurStore((s) => !!s.gorulen[tur]);
  const ad = sayfaAdi(pathname) ?? TURLAR[tur]?.baslik ?? '';
  return (
    <Tooltip title={`${ad} sayfasını tanı`}>
      <IconButton
        data-tur="sayfa-turu"
        aria-label={`${ad} sayfa turunu başlat`}
        onClick={() => baslat(tur)}
        size="small"
        sx={{ border: 1, borderColor: 'divider', color: 'text.secondary', verticalAlign: 'middle' }}
      >
        <Badge variant="dot" color="primary" invisible={goruldu} overlap="circular">
          <HelpCircle size={18} />
        </Badge>
      </IconButton>
    </Tooltip>
  );
}
