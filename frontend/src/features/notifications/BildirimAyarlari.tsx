import { useState } from 'react';
import { Alert, Button, MenuItem, Switch, TextField } from '@mui/material';
import { useAyarlar, VARSAYILAN_ESIKLER } from '@/app/ayarlar';
import { AyarSatiri as Satir } from '@/components/AyarSatiri';
import { izinDurumu, izinIste, tarayiciDestekliyor } from './tarayiciBildirimi';

const SINAV_GUNLERI = [1, 3, 7, 10, 14, 21, 30];
const ODEV_GUNLERI = [1, 2, 3, 5, 7, 10];
const DEVAM_HAKLARI = [0, 1, 2, 3];

/** Hatırlatma eşikleri ve tarayıcı bildirimi (FG-13). Bildirimler sayfasında ve Ayarlar'da aynı bileşen. */
export function BildirimAyarlari() {
  const { esikler, setEsikler, sifirla, tarayiciBildirimi, setTarayiciBildirimi } = useAyarlar();
  const [izin, setIzin] = useState(izinDurumu);
  const secim = (etiket: string, deger: number, secenekler: number[], birim: string, degis: (n: number) => void) => (
    <TextField select size="small" label={etiket} value={deger} onChange={(e) => degis(Number(e.target.value))} sx={{ minWidth: 160 }}>
      {secenekler.map((n) => (
        <MenuItem key={n} value={n}>
          {n === 0 && birim === 'hak' ? 'Hak dolunca' : `${n} ${birim}`}
        </MenuItem>
      ))}
    </TextField>
  );
  return (
    <>
      <Satir id="ayar-sinav" baslik="Sınav hatırlatması" aciklama="Sınavdan kaç gün önce zilde ve panelde uyarı gösterilsin.">
        {secim('Sınavdan önce', esikler.sinavGun, SINAV_GUNLERI, 'gün', (n) => setEsikler({ sinavGun: n }))}
      </Satir>
      <Satir id="ayar-odev" baslik="Ödev hatırlatması" aciklama="Teslim tarihinden kaç gün önce uyarılsın.">
        {secim('Teslimden önce', esikler.odevGun, ODEV_GUNLERI, 'gün', (n) => setEsikler({ odevGun: n }))}
      </Satir>
      <Satir id="ayar-devam" baslik="Devamsızlık uyarısı" aciklama="Kaç devam hakkı kalınca uyarılsın. Hak dolduğunda her zaman uyarılırsın.">
        {secim('Kalan hak', esikler.devamHak, DEVAM_HAKLARI, 'hak', (n) => setEsikler({ devamHak: n }))}
      </Satir>
      <Satir
        id="ayar-tarayici"
        baslik="Tarayıcı bildirimleri"
        aciklama={tarayiciDestekliyor() ? 'Sunucuda bildirim servisi olmadığı için yalnızca Korteks açıkken gelir.' : 'Bu tarayıcı bildirimleri desteklemiyor.'}
      >
        <Switch
          checked={tarayiciBildirimi && izin === 'granted'}
          disabled={!tarayiciDestekliyor() || izin === 'denied'}
          onChange={async (_, v) => {
            if (!v) return setTarayiciBildirimi(false);
            const sonuc = await izinIste();
            setIzin(sonuc);
            setTarayiciBildirimi(sonuc === 'granted');
          }}
          slotProps={{ input: { 'aria-labelledby': 'ayar-tarayici' } }}
        />
      </Satir>
      {izin === 'denied' && tarayiciDestekliyor() && (
        <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
          Tarayıcı bildirimleri engellenmiş. Açmak için tarayıcının site ayarlarından Korteks&apos;e izin ver.
        </Alert>
      )}
      <Button variant="outlined" onClick={sifirla} disabled={JSON.stringify(esikler) === JSON.stringify(VARSAYILAN_ESIKLER)}>
        Varsayılanlara dön (sınav {VARSAYILAN_ESIKLER.sinavGun} gün, ödev {VARSAYILAN_ESIKLER.odevGun} gün, {VARSAYILAN_ESIKLER.devamHak} hak)
      </Button>
    </>
  );
}

