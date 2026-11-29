import { useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  BellRing,
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  Megaphone,
  MoonStar,
  NotebookPen,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAyarlar } from '@/app/ayarlar';
import { useDersler } from '@/api/queries';
import { AyarSatiri as Satir } from '@/components/AyarSatiri';
import { izinDurumu, izinIste, tarayiciDestekliyor } from './tarayiciBildirimi';
import {
  BIRIM_ETIKETI,
  VARSAYILAN_KURALLAR,
  hatirlatmaMetni,
  useKurallar,
  yeniId,
  type DersOzelKurali,
  type Hatirlatma,
  type Kanal,
  type ZamanBirimi,
} from './kurallar';

const EN_FAZLA = 5;

function Bolum({
  simge,
  baslik,
  aciklama,
  acik,
  onAcik,
  ozet,
  children,
  detayli = true,
}: {
  simge: ReactNode;
  baslik: string;
  aciklama: string;
  acik?: boolean;
  onAcik?: (v: boolean) => void;
  ozet?: string;
  children?: ReactNode;
  detayli?: boolean;
}) {
  const id = `kural-${baslik.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9ğüşıöç]+/g, '-')}`;
  return (
    <Box
      component="section"
      aria-labelledby={id}
      sx={{
        py: 2.5,
        borderTop: 1,
        borderColor: 'divider',
        '&:first-of-type': { borderTop: 0, pt: 0 },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
        <Box sx={{ color: 'vurguMetin', mt: 0.25 }}>{simge}</Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id={id} sx={{ fontWeight: 600 }}>
            {baslik}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {ozet && (acik ?? true) && !detayli ? ozet : aciklama}
          </Typography>
        </Box>
        {onAcik && (
          <Switch
            checked={!!acik}
            onChange={(_, v) => onAcik(v)}
            slotProps={{ input: { 'aria-labelledby': id } }}
          />
        )}
      </Box>
      {detayli && (acik ?? true) && children && (
        <Box sx={{ mt: 1.5, pl: { sm: 4.5 } }}>{children}</Box>
      )}
    </Box>
  );
}

/** Tek hatırlatma satırı: [miktar] [birim] önce [saat] [sil] */
function HatirlatmaSatiri({
  x,
  onDegis,
  onSil,
  etiket,
}: {
  x: Hatirlatma;
  onDegis: (x: Hatirlatma) => void;
  onSil: () => void;
  etiket: string;
}) {
  const gunlu = x.birim === 'gun' || x.birim === 'hafta';
  // Yazarken alan boş kalabilsin diye metin ayrı tutulur; geçerli sayı girilince kurala yazılır
  const [metin, setMetin] = useState(String(x.miktar));
  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}
      role="group"
      aria-label={`${etiket}: ${hatirlatmaMetni(x)}`}
    >
      <TextField
        type="number"
        size="small"
        value={metin}
        onChange={(e) => {
          setMetin(e.target.value);
          const n = Math.floor(Number(e.target.value));
          if (n >= 1) onDegis({ ...x, miktar: Math.min(999, n) });
        }}
        onBlur={() => setMetin(String(x.miktar))}
        slotProps={{ htmlInput: { min: 1, max: 999, 'aria-label': 'Miktar' } }}
        sx={{ width: 84 }}
      />
      <TextField
        select
        size="small"
        value={x.birim}
        onChange={(e) => {
          const birim = e.target.value as ZamanBirimi;
          onDegis({
            ...x,
            birim,
            saat: birim === 'gun' || birim === 'hafta' ? (x.saat ?? '09:00') : undefined,
          });
        }}
        slotProps={{ htmlInput: { 'aria-label': 'Birim' } }}
        sx={{ width: 110 }}
      >
        {(Object.keys(BIRIM_ETIKETI) as ZamanBirimi[]).map((b) => (
          <MenuItem key={b} value={b}>
            {BIRIM_ETIKETI[b]}
          </MenuItem>
        ))}
      </TextField>
      <Typography variant="body2">önce</Typography>
      {gunlu && (
        <TextField
          type="time"
          size="small"
          value={x.saat ?? '09:00'}
          onChange={(e) => onDegis({ ...x, saat: e.target.value })}
          slotProps={{ htmlInput: { step: 60, 'aria-label': 'Saat' } }}
          sx={{ width: 136 }}
        />
      )}
      <Tooltip title="Hatırlatmayı sil">
        <IconButton
          aria-label={`${hatirlatmaMetni(x)} hatırlatmasını sil`}
          onClick={onSil}
          size="small"
        >
          <Trash2 size={16} />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}

function HatirlatmaListesi({
  liste,
  onDegis,
  etiket,
}: {
  liste: Hatirlatma[];
  onDegis: (l: Hatirlatma[]) => void;
  etiket: string;
}) {
  return (
    <Stack spacing={1}>
      {liste.map((x, i) => (
        <HatirlatmaSatiri
          key={x.id}
          x={x}
          etiket={etiket}
          onDegis={(y) => onDegis(liste.map((z, j) => (j === i ? y : z)))}
          onSil={() => onDegis(liste.filter((_, j) => j !== i))}
        />
      ))}
      {liste.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          Hatırlatma yok; bu tür için bildirim gelmez.
        </Typography>
      )}
      <Box>
        <Button
          size="small"
          startIcon={<Plus size={16} />}
          disabled={liste.length >= EN_FAZLA}
          onClick={() =>
            onDegis([...liste, { id: yeniId(), miktar: 1, birim: 'gun', saat: '09:00' }])
          }
        >
          Hatırlatma ekle
        </Button>
      </Box>
    </Stack>
  );
}

function KanalSecimi({ kanal, onDegis }: { kanal: Kanal; onDegis: (k: Kanal) => void }) {
  return (
    <Stack direction="row" spacing={2} sx={{ mt: 1 }} role="group" aria-label="Bildirim kanalı">
      <FormControlLabel
        control={
          <Checkbox
            size="small"
            checked={kanal.zil}
            onChange={(_, v) => onDegis({ ...kanal, zil: v })}
          />
        }
        label="Zil"
      />
      <FormControlLabel
        control={
          <Checkbox
            size="small"
            checked={kanal.tarayici}
            onChange={(_, v) => onDegis({ ...kanal, tarayici: v })}
          />
        }
        label="Tarayıcı bildirimi"
      />
    </Stack>
  );
}

/**
 * Hatırlatma kuralları (FG-13): tür başına birden fazla hatırlatma, devamsızlık eşikleri ve
 * yinelemesi, derse özel kurallar, kanal ve sessiz saatler. Bildirimler sayfasında ve
 * Ayarlar > Bildirimler'de aynı bileşen. Varsayılanlar hazır gelir.
 */
export function BildirimAyarlari() {
  const { kurallar: k, guncelle, sifirla } = useKurallar();
  const { tarayiciBildirimi, setTarayiciBildirimi } = useAyarlar();
  const [izin, setIzin] = useState(izinDurumu);
  const dersler = useDersler();
  const varsayilan = JSON.stringify(k) === JSON.stringify(VARSAYILAN_KURALLAR);
  // İlk görünüm sade: her tür için açma/kapama ve tek satırlık özet; düzenleyiciler "Detaylı ayarlar"da
  const [detayli, setDetayli] = useState(false);
  const liste = (l: Hatirlatma[]) =>
    l.length ? l.map(hatirlatmaMetni).join(' · ') : 'Hatırlatma yok';
  const kanalMetni = (c: Kanal) =>
    [c.zil && 'zil', c.tarayici && 'tarayıcı'].filter(Boolean).join(' + ') || 'kanal kapalı';
  const tekrarMetni = {
    yok: 'bir kez',
    dersGunu: 'her ders günü sabahı',
    gunde: `günde ${k.devam.gundeKac} kez`,
  }[k.devam.tekrar];
  const esikMetni = k.devam.esikler
    .map((e) => (e === 0 ? 'hak dolunca' : `${e} hak kalınca`))
    .join(', ');

  const ozelDegis = (id: string, f: (o: DersOzelKurali) => DersOzelKurali) =>
    guncelle((x) => ({ ...x, dersOzel: x.dersOzel.map((o) => (o.id === id ? f(o) : o)) }));

  return (
    <>
      <Bolum
        simge={<CalendarClock size={20} />}
        baslik="Sınav hatırlatmaları"
        detayli={detayli}
        ozet={`${liste(k.sinav.hatirlatmalar)} (${kanalMetni(k.sinav.kanal)})`}
        aciklama="PSG sınav tarihlerinden; her hatırlatma zamanında bildirim yeniden gelir."
        acik={k.sinav.acik}
        onAcik={(v) => guncelle((x) => ({ ...x, sinav: { ...x.sinav, acik: v } }))}
      >
        <HatirlatmaListesi
          etiket="Sınav"
          liste={k.sinav.hatirlatmalar}
          onDegis={(l) => guncelle((x) => ({ ...x, sinav: { ...x.sinav, hatirlatmalar: l } }))}
        />
        <KanalSecimi
          kanal={k.sinav.kanal}
          onDegis={(kanal) => guncelle((x) => ({ ...x, sinav: { ...x.sinav, kanal } }))}
        />
      </Bolum>

      <Bolum
        simge={<NotebookPen size={20} />}
        baslik="Ödev hatırlatmaları"
        detayli={detayli}
        ozet={`${liste(k.odev.hatirlatmalar)} (${kanalMetni(k.odev.kanal)})`}
        aciklama="Pusula teslim tarihlerinden."
        acik={k.odev.acik}
        onAcik={(v) => guncelle((x) => ({ ...x, odev: { ...x.odev, acik: v } }))}
      >
        <HatirlatmaListesi
          etiket="Ödev"
          liste={k.odev.hatirlatmalar}
          onDegis={(l) => guncelle((x) => ({ ...x, odev: { ...x.odev, hatirlatmalar: l } }))}
        />
        <KanalSecimi
          kanal={k.odev.kanal}
          onDegis={(kanal) => guncelle((x) => ({ ...x, odev: { ...x.odev, kanal } }))}
        />
      </Bolum>

      <Bolum
        simge={<ClipboardCheck size={20} />}
        baslik="Devamsızlık uyarısı"
        detayli={detayli}
        ozet={`${esikMetni}; ${tekrarMetni} (${kanalMetni(k.devam.kanal)})`}
        aciklama="OBS'den gelen kullanılan hak ve sınıra göre. Hak dolduğunda her zaman uyarılırsın."
        acik={k.devam.acik}
        onAcik={(v) => guncelle((x) => ({ ...x, devam: { ...x.devam, acik: v } }))}
      >
        <Typography variant="body2" sx={{ mb: 0.75 }}>
          Kaç hak kalınca uyarılsın
        </Typography>
        <Stack
          direction="row"
          spacing={1}
          role="group"
          aria-label="Devam eşikleri"
          sx={{ mb: 1.5 }}
        >
          {[3, 2, 1, 0].map((n) => {
            const secili = k.devam.esikler.includes(n);
            return (
              <Chip
                key={n}
                label={n === 0 ? 'Hak dolunca' : `${n} hak`}
                color={secili ? 'primary' : 'default'}
                variant={secili ? 'filled' : 'outlined'}
                aria-pressed={secili}
                onClick={() =>
                  guncelle((x) => {
                    const esikler = secili
                      ? x.devam.esikler.filter((e) => e !== n)
                      : [...x.devam.esikler, n];
                    return {
                      ...x,
                      devam: {
                        ...x.devam,
                        esikler: [...new Set([0, ...esikler])].sort((a, b) => b - a),
                      },
                    };
                  })
                }
                disabled={n === 0}
              />
            );
          })}
        </Stack>
        <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', rowGap: 1.5 }}>
          <TextField
            select
            size="small"
            label="Eşiğin altındayken"
            value={k.devam.tekrar}
            onChange={(e) =>
              guncelle((x) => ({
                ...x,
                devam: { ...x.devam, tekrar: e.target.value as typeof x.devam.tekrar },
              }))
            }
            sx={{ minWidth: 220 }}
          >
            <MenuItem value="yok">Bir kez uyar</MenuItem>
            <MenuItem value="dersGunu">Her ders günü sabahı</MenuItem>
            <MenuItem value="gunde">Her gün</MenuItem>
          </TextField>
          {k.devam.tekrar === 'gunde' && (
            <TextField
              select
              size="small"
              label="Günde kaç kez"
              value={k.devam.gundeKac}
              onChange={(e) =>
                guncelle((x) => ({
                  ...x,
                  devam: { ...x.devam, gundeKac: Number(e.target.value) as 1 | 2 | 3 },
                }))
              }
              sx={{ minWidth: 200 }}
            >
              <MenuItem value={1}>1 kez (09.00)</MenuItem>
              <MenuItem value={2}>2 kez (09.00, 18.00)</MenuItem>
              <MenuItem value={3}>3 kez (09.00, 13.00, 18.00)</MenuItem>
            </TextField>
          )}
        </Stack>
        <KanalSecimi
          kanal={k.devam.kanal}
          onDegis={(kanal) => guncelle((x) => ({ ...x, devam: { ...x.devam, kanal } }))}
        />
      </Bolum>

      <Bolum
        simge={<Megaphone size={20} />}
        baslik="Yeni duyurular"
        detayli={detayli}
        ozet={`Okunmamış duyurular (${kanalMetni(k.duyuru.kanal)})`}
        aciklama="Okunmamış Pusula, OBS ve PSG duyuruları."
        acik={k.duyuru.acik}
        onAcik={(v) => guncelle((x) => ({ ...x, duyuru: { ...x.duyuru, acik: v } }))}
      >
        <KanalSecimi
          kanal={k.duyuru.kanal}
          onDegis={(kanal) => guncelle((x) => ({ ...x, duyuru: { ...x.duyuru, kanal } }))}
        />
      </Bolum>

      <Box sx={{ py: 1.5, borderTop: 1, borderColor: 'divider' }}>
        <Button
          size="small"
          onClick={() => setDetayli((d) => !d)}
          aria-expanded={detayli}
          aria-controls="kural-detay"
          endIcon={
            <ChevronDown
              size={16}
              style={{
                transform: detayli ? 'rotate(180deg)' : 'none',
                transition: 'transform .2s',
              }}
            />
          }
        >
          {detayli ? 'Sade görünüme dön' : 'Detaylı ayarlar'}
        </Button>
        {!detayli && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            Hatırlatma zamanları, devam yinelemesi, derse özel kurallar ve sessiz saatler
          </Typography>
        )}
      </Box>
      {detayli && (
        <Box id="kural-detay">
          <Bolum
            simge={<BellRing size={20} />}
            baslik="Derse özel kurallar"
            aciklama="Bir dersin sınav ya da ödevlerinde genel hatırlatmaların yerine geçer."
          >
            <Stack spacing={2}>
              {k.dersOzel.map((o) => (
                <Box key={o.id} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2 }}>
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ mb: 1.5, alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}
                  >
                    <TextField
                      select
                      size="small"
                      label="Ders"
                      value={o.ders_kodu}
                      onChange={(e) =>
                        ozelDegis(o.id, (y) => ({ ...y, ders_kodu: e.target.value }))
                      }
                      sx={{ minWidth: 200 }}
                    >
                      {(dersler.data ?? []).map((d) => (
                        <MenuItem key={d.ders.kod} value={d.ders.kod}>
                          {d.ders.kod} · {d.ders.ad}
                        </MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      select
                      size="small"
                      label="Tür"
                      value={o.tur}
                      onChange={(e) =>
                        ozelDegis(o.id, (y) => ({ ...y, tur: e.target.value as 'sinav' | 'odev' }))
                      }
                      sx={{ minWidth: 120 }}
                    >
                      <MenuItem value="sinav">Sınav</MenuItem>
                      <MenuItem value="odev">Ödev</MenuItem>
                    </TextField>
                    <Box sx={{ flex: 1 }} />
                    <Button
                      size="small"
                      color="inherit"
                      startIcon={<Trash2 size={16} />}
                      onClick={() =>
                        guncelle((x) => ({
                          ...x,
                          dersOzel: x.dersOzel.filter((y) => y.id !== o.id),
                        }))
                      }
                    >
                      Kuralı sil
                    </Button>
                  </Stack>
                  <HatirlatmaListesi
                    etiket={`${o.ders_kodu} ${o.tur === 'sinav' ? 'sınav' : 'ödev'}`}
                    liste={o.hatirlatmalar}
                    onDegis={(l) => ozelDegis(o.id, (y) => ({ ...y, hatirlatmalar: l }))}
                  />
                </Box>
              ))}
              <Box>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Plus size={16} />}
                  disabled={!dersler.data?.length}
                  onClick={() =>
                    guncelle((x) => ({
                      ...x,
                      dersOzel: [
                        ...x.dersOzel,
                        {
                          id: yeniId(),
                          ders_kodu: dersler.data![0]!.ders.kod,
                          tur: 'sinav',
                          hatirlatmalar: [
                            ...x.sinav.hatirlatmalar.map((h) => ({ ...h, id: yeniId() })),
                          ],
                        },
                      ],
                    }))
                  }
                >
                  Derse özel kural ekle
                </Button>
              </Box>
            </Stack>
          </Bolum>

          <Bolum
            simge={<MoonStar size={20} />}
            baslik="Sessiz saatler"
            aciklama="Bu aralıkta tarayıcı bildirimi gönderilmez; düşenler aralık bitince gelir. Zil her zaman güncel kalır."
            acik={k.sessiz.acik}
            onAcik={(v) => guncelle((x) => ({ ...x, sessiz: { ...x.sessiz, acik: v } }))}
          >
            <Stack direction="row" spacing={1.5}>
              <TextField
                type="time"
                size="small"
                label="Başlangıç"
                value={k.sessiz.bas}
                onChange={(e) =>
                  guncelle((x) => ({ ...x, sessiz: { ...x.sessiz, bas: e.target.value } }))
                }
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 60 } }}
              />
              <TextField
                type="time"
                size="small"
                label="Bitiş"
                value={k.sessiz.bit}
                onChange={(e) =>
                  guncelle((x) => ({ ...x, sessiz: { ...x.sessiz, bit: e.target.value } }))
                }
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 60 } }}
              />
            </Stack>
          </Bolum>
        </Box>
      )}
      <Satir
        id="ayar-tarayici"
        baslik="Tarayıcı bildirimleri"
        aciklama={
          tarayiciDestekliyor()
            ? 'Sunucuda bildirim servisi olmadığı için yalnızca Korteks açıkken gelir.'
            : 'Bu tarayıcı bildirimleri desteklemiyor.'
        }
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
          Tarayıcı bildirimleri engellenmiş. Açmak için tarayıcının site ayarlarından Korteks&apos;e
          izin ver.
        </Alert>
      )}
      <Button variant="outlined" onClick={sifirla} disabled={varsayilan}>
        Varsayılanlara dön
      </Button>
    </>
  );
}
