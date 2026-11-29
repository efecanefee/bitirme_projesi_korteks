import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, Collapse, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { Check, Copy, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { SohbetMesaji, YanitKaynagi } from '@/api/types';
import { KortiMascot } from '@/components/korti/KortiMascot';
import { kortiDurumu, kortiKaynagi } from '@/components/korti/kortiStore';
import { useHareketAzaltildi, useYaziAkisi } from '@/components/korti/kortiKancalari';
import { SISTEM_ETIKETI, saat, uzunTarih } from '@/lib/format';
import { useGeriBildirim } from '@/api/queries';
import { RichText } from './RichText';
import { kaynakHedefleri, useMetinBaglantilari } from './yonlendirme';
import { Link as RouterLink } from 'react-router';
import { ArrowUpRight } from 'lucide-react';

export function UserBubble({ text }: { text: string }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
      <Box sx={{ maxWidth: '78%', bgcolor: 'secondary.main', color: 'secondary.contrastText', px: 2.5, py: 1.5, borderRadius: '18px 18px 4px 18px' }}>
        <Typography sx={{ fontSize: '1rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{text}</Typography>
      </Box>
    </Box>
  );
}

function kaynakEtiketi(k: YanitKaynagi): string | null {
  if (k.tip === 'belge') {
    if (k.belge_turu === 'duyuru') return `Duyuru, ${k.belge_basligi}`;
    return [k.belge_basligi.replace(' Eğitim-Öğretim', ''), k.madde].filter(Boolean).join(', ');
  }
  if (k.tip === 'kisisel_veri') return `${SISTEM_ETIKETI[k.kaynak_sistem]} · ${k.baslik.split(' · ')[1] ?? k.baslik}, ${saat(k.son_senkron)}`;
  return null;
}

/** Yanıtı kaynaklarıyla birlikte panoya kopyalar; kopyalanan metinde de yapay zekâ notu bulunur. */
function kopyaMetni(mesaj: SohbetMesaji, etiketler: string[]) {
  const satirlar = [mesaj.cevap.replace(/\*\*/g, '')];
  if (etiketler.length) satirlar.push('', `Kaynak: ${etiketler.join('; ')}`);
  satirlar.push('', 'Korteks asistanı (yapay zekâ) tarafından üretildi. Resmî bilgi kaynak sistemdedir.');
  return satirlar.join('\n');
}

function KopyalaDugmesi({ metin }: { metin: string }) {
  const [tamam, setTamam] = useState(false);
  useEffect(() => {
    if (!tamam) return;
    const t = window.setTimeout(() => setTamam(false), 2000);
    return () => window.clearTimeout(t);
  }, [tamam]);
  return (
    <Tooltip title={tamam ? 'Kopyalandı' : 'Yanıtı kopyala'}>
      <IconButton
        size="small"
        aria-label={tamam ? 'Kopyalandı' : 'Yanıtı kopyala'}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(metin);
            setTamam(true);
          } catch {
            /* pano izni yoksa sessizce geçilir */
          }
        }}
        sx={{ border: 1, borderColor: 'divider', width: 32, height: 32 }}
      >
        {tamam ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
      </IconButton>
    </Tooltip>
  );
}

/**
 * `kompakt`: Korti penceresinde maskot gizlenir, iç boşluk küçülür.
 * `canli`: az önce gelen yanıt; metin yazılır gibi akar, Korti konuşur, sonra elinde kaynak
 * kartıyla "buldu" hâline geçer. Ekran okuyucu tam metni bir kez okur (akan metin gizlidir).
 */
export function AssistantBubble({
  mesaj,
  onSelect,
  selected,
  kompakt = false,
  canli = false,
  onYaziBitti,
}: {
  mesaj: SohbetMesaji;
  onSelect: () => void;
  selected: boolean;
  kompakt?: boolean;
  canli?: boolean;
  onYaziBitti?: () => void;
}) {
  const geriBildirim = useGeriBildirim();
  const azalt = useHareketAzaltildi();
  const { gosterilen, bitti } = useYaziAkisi(mesaj.cevap, canli, azalt);
  const bagla = useMetinBaglantilari();
  const hedefler = kaynakHedefleri(mesaj);
  useEffect(() => {
    if (canli && bitti) onYaziBitti?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canli, bitti]);
  const [hesap, setHesap] = useState(false);
  const arac = mesaj.kaynaklar.find((k) => k.tip === 'arac');
  const belgeVar = mesaj.kaynaklar.some((k) => k.tip === 'belge');
  const etiketler = mesaj.kaynaklar.map(kaynakEtiketi).filter((e): e is string => !!e);
  const tekil = [...new Set(etiketler)];

  return (
    <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
      <Box sx={{ mt: 0.25, display: kompakt ? 'none' : { xs: 'none', sm: 'flex' }, justifyContent: 'center', width: 104, flexShrink: 0 }}>
        {canli ? (
          <KortiMascot state={bitti ? kortiDurumu(mesaj) : 'talk'} size={104} kaynak={kortiKaynagi(mesaj)} decorative etkilesimli />
        ) : (
          <KortiMascot state={kortiDurumu(mesaj)} size={64} mini decorative />
        )}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, maxWidth: 820 }}>
        <Box
          onClick={onSelect}
          sx={{
            border: 1,
            borderColor: selected ? 'primary.light' : 'divider',
            borderRadius: 3,
            bgcolor: 'background.paper',
            px: kompakt ? 2 : 3,
            py: kompakt ? 1.5 : 2.25,
            cursor: 'pointer',
          }}
        >
          <Typography className="sr-only">Korti yanıtı:</Typography>
          {bitti ? (
            <RichText text={mesaj.cevap} bagla={bagla} />
          ) : (
            <>
              <Box aria-hidden>
                <RichText text={gosterilen} />
              </Box>
              <Typography className="sr-only">{mesaj.cevap}</Typography>
            </>
          )}
          {bitti && mesaj.niyet === 'bulunamadi' && mesaj.onerilen_birim && (
            <Alert severity="info" variant="outlined" sx={{ mt: 2, bgcolor: 'yuzeyIkincil' }}>
              İlgili birim: {mesaj.onerilen_birim}
            </Alert>
          )}
          {bitti && hedefler.length > 0 && (
            <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap', alignItems: 'center', rowGap: 1 }} aria-label="İlgili sayfalar">
              <Typography variant="body2" color="text.secondary">
                İlgili sayfalar
              </Typography>
              {hedefler.map((h) => (
                <Chip
                  key={h.yol}
                  component={RouterLink}
                  to={h.yol}
                  clickable
                  onClick={(e: React.MouseEvent) => e.stopPropagation()}
                  label={h.etiket}
                  icon={<ArrowUpRight size={15} aria-hidden />}
                  color="primary"
                  variant="outlined"
                  sx={{ fontWeight: 600 }}
                />
              ))}
            </Stack>
          )}
          {bitti && tekil.length > 0 && (
            <Stack direction="row" spacing={1} sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider', flexWrap: 'wrap', alignItems: 'center', rowGap: 1 }}>
              <Typography variant="body2" color="text.secondary">
                {belgeVar ? 'Kaynaklar' : 'Veri kaynağı'}
              </Typography>
              {tekil.map((e) => (
                <Chip key={e} label={e} variant="outlined" size="medium" sx={{ fontSize: '0.875rem' }} />
              ))}
            </Stack>
          )}
          <Collapse in={hesap} unmountOnExit>
            {arac?.tip === 'arac' && (
              <Box sx={{ mt: 2, p: 2, bgcolor: 'yuzeyIkincil', borderRadius: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  {arac.arac}
                </Typography>
                <Typography sx={{ fontVariantNumeric: 'tabular-nums', mt: 0.5 }}>{arac.formul}</Typography>
              </Box>
            )}
          </Collapse>
        </Box>
        <Stack direction="row" spacing={1} sx={{ mt: 1.25, alignItems: 'center', flexWrap: 'wrap', rowGap: 1, visibility: bitti ? 'visible' : 'hidden' }}>
          <Button
            size="small"
            variant="outlined"
            aria-pressed={mesaj.geri_bildirim === 1}
            startIcon={mesaj.geri_bildirim === 1 ? <ThumbsUp size={14} /> : undefined}
            onClick={() => geriBildirim.mutate({ mesaj, deger: 1 })}
            sx={{ minHeight: 32, fontWeight: 500, color: mesaj.geri_bildirim === 1 ? 'success.main' : 'text.secondary', borderColor: mesaj.geri_bildirim === 1 ? 'success.main' : undefined }}
          >
            Yararlı
          </Button>
          <Button
            size="small"
            variant="outlined"
            aria-pressed={mesaj.geri_bildirim === -1}
            startIcon={mesaj.geri_bildirim === -1 ? <ThumbsDown size={14} /> : undefined}
            onClick={() => geriBildirim.mutate({ mesaj, deger: -1 })}
            sx={{ minHeight: 32, fontWeight: 500, color: mesaj.geri_bildirim === -1 ? 'error.main' : 'text.secondary', borderColor: mesaj.geri_bildirim === -1 ? 'error.main' : undefined }}
          >
            Yararlı değil
          </Button>
          <KopyalaDugmesi metin={kopyaMetni(mesaj, tekil)} />
          {arac && (
            <Button size="small" variant="outlined" aria-expanded={hesap} onClick={() => setHesap((h) => !h)} sx={{ minHeight: 32, fontWeight: 500, color: 'text.secondary' }}>
              {hesap ? 'Hesabı gizle' : 'Hesabı göster'}
            </Button>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto !important' }} title={uzunTarih(mesaj.olusturma)}>
            {(mesaj.sure_ms / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} sn
          </Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>
          Yapay zekâ tarafından üretildi · Resmî bilgi kaynak sistemdedir
        </Typography>
      </Box>
    </Box>
  );
}

export function TypingBubble({ kompakt = false }: { kompakt?: boolean }) {
  const [saniye, setSaniye] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setSaniye((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }} role="status">
      <Box sx={{ display: kompakt ? 'none' : { xs: 'none', sm: 'flex' }, justifyContent: 'center', width: 104, flexShrink: 0 }}>
        <KortiMascot state="think" size={104} decorative />
      </Box>
      <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 3, bgcolor: 'background.paper', px: kompakt ? 2 : 3, py: kompakt ? 1.5 : 2, display: 'flex', gap: 0.75, alignItems: 'center' }}>
        {[0, 1, 2].map((i) => (
          <Box
            key={i}
            aria-hidden
            sx={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              bgcolor: 'text.secondary',
              animation: 'korteksNokta 1.2s infinite ease-in-out',
              animationDelay: `${i * 0.15}s`,
              '@keyframes korteksNokta': { '0%, 80%, 100%': { opacity: 0.25 }, '40%': { opacity: 1 } },
            }}
          />
        ))}
        <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>
          Korti düşünüyor, kaynaklar taranıyor
          {saniye > 0 && (
            <Box component="span" sx={{ fontVariantNumeric: 'tabular-nums' }} aria-hidden>
              {' '}
              · {saniye} sn
            </Box>
          )}
        </Typography>
      </Box>
    </Box>
  );
}
