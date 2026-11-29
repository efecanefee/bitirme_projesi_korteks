import { useState, type FormEvent, type ReactNode } from 'react';
import { Alert, Box, Button, Chip, Skeleton, Stack, TextField, Typography } from '@mui/material';
import { CalendarPlus, CheckCheck, Clock, HelpCircle, MapPin, Sparkles, User } from 'lucide-react';
import { useDersDetayi, useDuyuruOkundu, useFinalGerekli } from '@/api/queries';
import type { Duyuru, Etkinlik, PanelOzeti } from '@/api/types';
import { BilgiPopover } from '@/components/BilgiPopover';
import { HatirlatDugmesi } from '@/features/notifications/HatirlatDugmesi';
import { DevamHalkasi, SeviyeEtiketi } from '@/components/DevamHalkasi';
import { SourceTag } from '@/components/SourceTag';
import { useKortiStore } from '@/components/korti/kortiStore';
import { indirIcs } from '@/lib/ics';
import { kalanGun, saat, saatTr, uzunTarih } from '@/lib/format';
import dayjs from '@/lib/dayjs';

const TUR_ADI: Partial<Record<Etkinlik['tur'], string>> = {
  sinav: 'Sınav',
  odev: 'Ödev',
  materyal: 'Materyal',
  sanal_sinif: 'Sanal sınıf',
  duyuru: 'Duyuru',
};
const DEGERLENDIRME_ADI = { vize: 'Vize', final: 'Final', odev: 'Ödev' } as const;

function Satir({
  simge,
  etiket,
  children,
}: {
  simge?: ReactNode;
  etiket: string;
  children: ReactNode;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5 }}>
      <Box
        sx={{
          color: 'text.secondary',
          display: 'flex',
          alignItems: 'center',
          gap: 0.75,
          flex: 1,
          minWidth: 0,
        }}
      >
        {simge}
        <Typography variant="body2" color="text.secondary">
          {etiket}
        </Typography>
      </Box>
      <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>
        {children}
      </Typography>
    </Box>
  );
}

/** Derse özel hazır sorular: basınca Korti penceresinde açılır (İP-7). */
function KortiCipleri({ sorular, ders }: { sorular: string[]; ders: string | null }) {
  const korteSor = useKortiStore((s) => s.korteSor);
  return (
    <Box sx={{ mt: 1.5 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
        Korti&apos;ye sor
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
        {sorular.map((q) => (
          <Chip
            key={q}
            size="small"
            icon={<Sparkles size={14} />}
            label={q}
            variant="outlined"
            onClick={() => korteSor(q, ders)}
            sx={{ borderRadius: 999 }}
          />
        ))}
      </Stack>
    </Box>
  );
}

const icsIndir = (e: Etkinlik) =>
  indirIcs(`${e.ders_kodu ?? 'korteks'}-${dayjs(e.tarih).format('YYYY-MM-DD')}.ics`, [
    {
      baslik: `${e.ders_kodu ?? ''} ${e.baslik}`.trim(),
      baslangic: e.tarih,
      sureDk: e.sure_dk ?? 30,
      aciklama: [e.yer, e.aciklama].filter(Boolean).join(' · ') || undefined,
    },
  ]);

// ---------------------------------------------------------------------------

type BugunkuDers = PanelOzeti['bugunku_dersler'][number];

/** Bugünkü dersler: saat, derslik, öğretim üyesi, devam halkası, sıradaki etkinlik ve son not. */
export function DersPopup({
  ders,
  anchor,
  onKapat,
  yaklasan = [],
}: {
  ders: BugunkuDers | null;
  anchor: HTMLElement | null;
  onKapat: () => void;
  yaklasan?: Etkinlik[];
}) {
  const { data, isPending } = useDersDetayi(ders?.ders_kodu ?? '');
  if (!ders) return null;
  const simdi = dayjs().format('HH:mm');
  const suAn = ders.baslangic <= simdi && simdi <= ders.bitis;
  const dk = dayjs(`${dayjs().format('YYYY-MM-DD')}T${ders.baslangic}`).diff(dayjs(), 'minute');
  const zamanEtiketi = suAn
    ? 'Şu an'
    : simdi > ders.bitis
      ? 'Bitti'
      : dk < 60
        ? `${dk} dk sonra`
        : `${Math.floor(dk / 60)} sa ${dk % 60} dk sonra`;
  const sonraki = [
    ...yaklasan.filter((e) => e.ders_kodu === ders.ders_kodu),
    ...(data?.pusula_etkinlikleri ?? []),
  ]
    .filter((e) => (e.tur === 'sinav' || e.tur === 'odev') && dayjs(e.tarih).isAfter(dayjs()))
    .sort((a, b) => a.tarih.localeCompare(b.tarih))[0];
  const sonNot = (data?.degerlendirmeler ?? [])
    .filter((d) => d.puan !== null)
    .sort((a, b) => (b.tarih ?? '').localeCompare(a.tarih ?? ''))[0];

  return (
    <BilgiPopover
      anchor={anchor}
      onKapat={onKapat}
      baslik={`${ders.ders_kodu} ${ders.ders_adi}`}
      kaynak={<SourceTag sistem={ders.kaynak_sistem} />}
      git={{ etiket: "Derslerim'de aç", to: `/derslerim/${encodeURIComponent(ders.ders_kodu)}` }}
    >
      <Chip
        size="small"
        label={zamanEtiketi}
        color={suAn ? 'primary' : 'default'}
        sx={{ mb: 1, fontWeight: 600 }}
      />
      <Satir simge={<Clock size={15} />} etiket="Saat">
        {saatTr(ders.baslangic)} – {saatTr(ders.bitis)}
      </Satir>
      <Satir simge={<MapPin size={15} />} etiket="Derslik">
        {ders.yer}
      </Satir>
      <Satir simge={<User size={15} />} etiket="Öğretim üyesi">
        {isPending ? <Skeleton width={120} /> : data?.kayit.ders.ogretim_elemani}
      </Satir>
      {data && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            mt: 1.5,
            p: 1.5,
            borderRadius: 2,
            bgcolor: 'yuzeyIkincil',
          }}
        >
          <DevamHalkasi
            kullanilan={data.devam_ozeti.kullanilan}
            sinir={data.devam_ozeti.sinir}
            ders={ders.ders_adi}
            size={44}
          />
          <Box sx={{ flex: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              Devam: {data.devam_ozeti.kullanilan} / {data.devam_ozeti.sinir} hak kullanıldı
            </Typography>
            <SeviyeEtiketi
              kullanilan={data.devam_ozeti.kullanilan}
              sinir={data.devam_ozeti.sinir}
            />
          </Box>
        </Box>
      )}
      {(sonraki || sonNot) && (
        <Box sx={{ mt: 1.5 }}>
          {sonraki && (
            <Satir
              etiket={`Sıradaki ${TUR_ADI[sonraki.tur]?.toLocaleLowerCase('tr-TR') ?? 'etkinlik'}`}
            >
              {sonraki.baslik} · {kalanGun(sonraki.tarih)}
            </Satir>
          )}
          {sonNot && (
            <Satir etiket="Son açıklanan not">
              {sonNot.baslik}: {sonNot.puan}
            </Satir>
          )}
        </Box>
      )}
      <KortiCipleri
        ders={ders.ders_kodu}
        sorular={[
          `${ders.ders_kodu} sınavım ne zaman?`,
          `${ders.ders_kodu} finalden kaç almam gerekiyor?`,
          `${ders.ders_kodu} devam durumum nasıl?`,
        ]}
      />
    </BilgiPopover>
  );
}

/** Sınav veya ödev: tarih, saat, salon, kalan süre; takvime ekleme ve Korti. */
export function EtkinlikPopup({
  etkinlik: e,
  anchor,
  onKapat,
  ekDugmeler,
}: {
  etkinlik: Etkinlik | null;
  anchor: HTMLElement | null;
  onKapat: () => void;
  ekDugmeler?: ReactNode;
}) {
  if (!e) return null;
  const kalan = kalanGun(e.tarih);
  const acil = kalan === 'Bugün' || kalan === 'Yarın';
  return (
    <BilgiPopover
      anchor={anchor}
      onKapat={onKapat}
      baslik={`${e.ders_kodu ? `${e.ders_kodu} ` : ''}${e.baslik}`}
      kaynak={<SourceTag sistem={e.kaynak_sistem} sonSenkron={e.son_senkron} />}
      git={{ etiket: 'Takvimde aç', to: `/takvim?tarih=${dayjs(e.tarih).format('YYYY-MM-DD')}` }}
    >
      <Chip size="small" label={TUR_ADI[e.tur] ?? e.tur} sx={{ mb: 1, fontWeight: 600 }} />
      <Satir simge={<CalendarPlus size={15} />} etiket="Tarih">
        {dayjs(e.tarih).format('D MMMM dddd')} · {saatTr(saat(e.tarih))}
      </Satir>
      {e.yer && (
        <Satir simge={<MapPin size={15} />} etiket={e.tur === 'sinav' ? 'Salon' : 'Teslim'}>
          {e.yer}
        </Satir>
      )}
      {e.sure_dk && (
        <Satir simge={<Clock size={15} />} etiket="Süre">
          {e.sure_dk} dk
        </Satir>
      )}
      <Satir etiket="Kalan">
        <Box component="span" sx={{ color: acil ? 'error.main' : 'text.primary' }}>
          {kalan}
        </Box>
      </Satir>
      {e.aciklama && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {e.aciklama}
        </Typography>
      )}
      <Stack direction="row" sx={{ mt: 1.5, gap: 1, flexWrap: 'wrap' }}>
        <Button
          size="small"
          variant="outlined"
          startIcon={<CalendarPlus size={16} />}
          onClick={() => icsIndir(e)}
        >
          Takvime ekle
        </Button>
        {(e.tur === 'sinav' || e.tur === 'odev') && <HatirlatDugmesi e={e} />}
        {ekDugmeler}
      </Stack>
      <KortiCipleri
        ders={e.ders_kodu}
        sorular={
          e.tur === 'sinav'
            ? [
                `${e.ders_kodu ?? ''} sınavım hangi salonda?`.trim(),
                `${e.ders_kodu ?? ''} finalden kaç almam gerekiyor?`.trim(),
              ]
            : [`${e.baslik} ne zaman teslim?`]
        }
      />
    </BilgiPopover>
  );
}

/** Devam: halka, kullanılan/sınır, haftalık çizelge ve risk metni. */
export function DevamPopup({
  kod,
  anchor,
  onKapat,
}: {
  kod: string | null;
  anchor: HTMLElement | null;
  onKapat: () => void;
}) {
  const { data, isPending } = useDersDetayi(kod ?? '');
  if (!kod) return null;
  const o = data?.devam_ozeti;
  const haftalar = data
    ? Array.from({ length: data.toplam_hafta }, (_, i) => data.devam.find((d) => d.hafta === i + 1))
    : [];
  const RENK = {
    katildi: 'success.main',
    katilmadi: 'error.main',
    izinli: 'warning.main',
  } as const;
  return (
    <BilgiPopover
      anchor={anchor}
      onKapat={onKapat}
      baslik={o ? `${o.ders_kodu} ${o.ders_adi}` : kod}
      kaynak={o && <SourceTag sistem={o.kaynak_sistem} sonSenkron={o.son_senkron} />}
      git={{ etiket: 'Notlar ve devam', to: '/devamsizlik' }}
    >
      {isPending || !o || !data ? (
        <Skeleton variant="rounded" height={120} />
      ) : (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <DevamHalkasi kullanilan={o.kullanilan} sinir={o.sinir} ders={o.ders_adi} size={72} />
            <Box>
              <Typography sx={{ fontWeight: 600 }}>
                {o.kullanilan} / {o.sinir} hak kullanıldı
              </Typography>
              <SeviyeEtiketi kullanilan={o.kullanilan} sinir={o.sinir} />
            </Box>
          </Box>
          <Box
            sx={{ display: 'flex', gap: '3px', mt: 2 }}
            role="img"
            aria-label={`Haftalık devam: ${haftalar.map((h, i) => `${i + 1}. hafta ${h ? (h.durum === 'katildi' ? 'katıldı' : h.durum === 'izinli' ? 'izinli' : 'katılmadı') : 'henüz yok'}`).join(', ')}`}
          >
            {haftalar.map((h, i) => (
              <Box
                key={i}
                sx={{
                  flex: 1,
                  height: 10,
                  borderRadius: 0.5,
                  bgcolor: h ? RENK[h.durum] : 'divider',
                }}
              />
            ))}
          </Box>
          <Typography variant="caption" color="text.secondary">
            Haftalık devam (1–{data.toplam_hafta}. hafta) · yeşil katıldı, kırmızı katılmadı, sarı
            izinli
          </Typography>
          <KortiCipleri
            ders={o.ders_kodu}
            sorular={[`${o.ders_kodu} kaç devamsızlık hakkım kaldı?`]}
          />
        </>
      )}
    </BilgiPopover>
  );
}

/**
 * Not: değerlendirmeler ve ağırlıkları. "Finalden kaç almalıyım?" hesabı arayüzde yapılmaz;
 * mevcut deterministik `final-gerekli-puan` aracının sonucu gösterilir (rapor 5.3, A3).
 */
export function NotPopup({
  kod,
  anchor,
  onKapat,
}: {
  kod: string | null;
  anchor: HTMLElement | null;
  onKapat: () => void;
}) {
  const { data, isPending } = useDersDetayi(kod ?? '');
  const final = useFinalGerekli(kod ?? '');
  if (!kod) return null;
  const ders = data?.kayit.ders;
  return (
    <BilgiPopover
      anchor={anchor}
      onKapat={onKapat}
      baslik={ders ? `${ders.kod} ${ders.ad}` : kod}
      kaynak={<SourceTag sistem="OBS" />}
      git={{ etiket: 'Notlar ve devam', to: '/notlar' }}
    >
      {isPending || !data ? (
        <Skeleton variant="rounded" height={110} />
      ) : (
        <>
          {data.degerlendirmeler.map((d) => (
            <Satir
              key={d.id}
              etiket={`${d.tur === 'odev' ? d.baslik : DEGERLENDIRME_ADI[d.tur]} (%${Math.round(d.agirlik * 100)})`}
            >
              {d.puan ?? (
                <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
                  Açıklanmadı
                </Box>
              )}
            </Satir>
          ))}
          {data.kayit.harf_notu && <Satir etiket="Harf notu">{data.kayit.harf_notu}</Satir>}
          <Box sx={{ mt: 1.5 }}>
            {final.data ? (
              <Alert
                severity={final.data.durum === 'ulasilamaz' ? 'warning' : 'info'}
                variant="outlined"
                icon={<HelpCircle size={18} />}
              >
                {final.data.durum === 'hesaplandi' &&
                  `Geçmek için finalden en az ${final.data.gerekli} alman gerekiyor.`}
                {final.data.durum === 'zaten_gecti' &&
                  'Final notundan bağımsız olarak geçme koşulunu sağlıyorsun.'}
                {final.data.durum === 'ulasilamaz' &&
                  'Mevcut notlarla finalden 100 alsan da geçme notuna ulaşılamıyor.'}
                {final.data.durum === 'veri_yok' && 'Hesap için yeterli not henüz açıklanmadı.'}
                <Typography
                  variant="caption"
                  sx={{ display: 'block', mt: 0.5 }}
                  color="text.secondary"
                >
                  {final.data.formul}
                </Typography>
              </Alert>
            ) : (
              <Button
                size="small"
                variant="outlined"
                startIcon={<HelpCircle size={16} />}
                onClick={() => void final.refetch()}
                disabled={final.isFetching}
              >
                {final.isFetching ? 'Hesaplanıyor…' : 'Finalden kaç almalıyım?'}
              </Button>
            )}
          </Box>
        </>
      )}
    </BilgiPopover>
  );
}

/** Duyuru: özet, yayınlayan ve okundu işaretleme. */
export function DuyuruPopup({
  duyuru: d,
  anchor,
  onKapat,
}: {
  duyuru: Duyuru | null;
  anchor: HTMLElement | null;
  onKapat: () => void;
}) {
  const okundu = useDuyuruOkundu();
  if (!d) return null;
  return (
    <BilgiPopover
      anchor={anchor}
      onKapat={onKapat}
      baslik={d.baslik}
      kaynak={<SourceTag sistem={d.kaynak_sistem} sonSenkron={d.son_senkron} />}
      git={{ etiket: 'Duyurularda aç', to: `/duyurular?duyuru=${d.id}` }}
    >
      <Typography variant="body2" sx={{ lineHeight: 1.6 }}>
        {d.ozet}
      </Typography>
      <Satir etiket={d.yayinlayan}>{uzunTarih(d.tarih)}</Satir>
      {!d.okundu && (
        <Button
          size="small"
          variant="outlined"
          startIcon={<CheckCheck size={16} />}
          sx={{ mt: 1 }}
          onClick={() => okundu.mutate(d.id, { onSuccess: onKapat })}
          disabled={okundu.isPending}
        >
          Okundu işaretle
        </Button>
      )}
    </BilgiPopover>
  );
}

/** Dönem çipi: bu haftanın sınav ve teslimleri, akademik takvime kısayol. */
export function DonemPopup({
  donem,
  haftaninEtkinlikleri,
  anchor,
  onKapat,
}: {
  donem: PanelOzeti['akademik_donem'] | null;
  haftaninEtkinlikleri: Etkinlik[];
  anchor: HTMLElement | null;
  onKapat: () => void;
}) {
  if (!donem) return null;
  return (
    <BilgiPopover
      anchor={anchor}
      onKapat={onKapat}
      baslik={`${donem.ad} · ${donem.hafta}. hafta`}
      git={{ etiket: 'Akademik takvimde aç', to: '/akademik-takvim' }}
    >
      {donem.aciklama && (
        <Chip
          size="small"
          label={donem.aciklama}
          color="primary"
          variant="outlined"
          sx={{ mb: 1.5, fontWeight: 600 }}
        />
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
        Bu hafta
      </Typography>
      {haftaninEtkinlikleri.length === 0 ? (
        <Typography variant="body2">Bu hafta sınav ya da teslim yok.</Typography>
      ) : (
        haftaninEtkinlikleri.map((e) => (
          <Satir key={e.id} etiket={dayjs(e.tarih).format('D MMM ddd')}>
            {e.ders_kodu} {e.baslik}
          </Satir>
        ))
      )}
    </BilgiPopover>
  );
}

/**
 * "Ne olur?" (madde 17): Not senaryoları arayüzde hesaplanmaz (rapor 5.3, A3). Mevcut
 * final-gerekli-puan aracının sonucu adımlarıyla gösterilir; "Finalden 70 alırsam?" gibi
 * varsayımsal sorular Korti'ye, oradan sunucudaki deterministik araçlara gider.
 */
export function NeOlurPopup({ kod, ad, anchor, onKapat }: { kod: string | null; ad?: string; anchor: HTMLElement | null; onKapat: () => void }) {
  const final = useFinalGerekli(kod ?? '');
  const korteSor = useKortiStore((s) => s.korteSor);
  const [soru, setSoru] = useState('');
  if (!kod) return null;
  const sor = (q: string) => {
    korteSor(q, kod);
    onKapat();
  };
  const f = final.data;
  const hazir = [`${kod} finalden 50 alırsam geçer miyim?`, `${kod} finalden 70 alırsam ortalamam ne olur?`, `${kod} bütünlemeden 60 alırsam geçer miyim?`];
  return (
    <BilgiPopover anchor={anchor} onKapat={onKapat} baslik={`Ne olur? · ${kod}${ad ? ` ${ad}` : ''}`} kaynak={f && <SourceTag sistem={f.kaynak_sistem} sonSenkron={f.son_senkron} />} git={{ etiket: 'Ders sayfasında aç', to: `/derslerim/${encodeURIComponent(kod)}` }}>
      {final.isPending ? (
        <Skeleton variant="rounded" height={90} />
      ) : f ? (
        <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'yuzeyIkincil' }}>
          <Typography sx={{ fontWeight: 600 }}>
            {f.durum === 'hesaplandi' && `Geçmek için finalden en az ${f.gerekli}`}
            {f.durum === 'zaten_gecti' && 'Final notundan bağımsız olarak geçiyorsun'}
            {f.durum === 'ulasilamaz' && 'Finalden 100 alsan da geçme notuna ulaşılamıyor'}
            {f.durum === 'veri_yok' && 'Hesap için yeterli not henüz açıklanmadı'}
          </Typography>
          {f.adimlar.length > 0 && (
            <Box component="ol" sx={{ m: 0, mt: 1, pl: 2.5 }}>
              {f.adimlar.map((a, i) => (
                <Typography key={i} component="li" variant="body2" color="text.secondary">
                  {a.etiket}: <b>{a.deger}</b>
                </Typography>
              ))}
            </Box>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75, fontVariantNumeric: 'tabular-nums' }}>
            {f.formul} · Sunucudaki hesaplama aracı
          </Typography>
        </Box>
      ) : null}
      <Typography variant="body2" sx={{ mt: 1.5, mb: 0.75, fontWeight: 600 }}>
        Başka bir senaryo sor
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
        {hazir.map((q) => (
          <Chip key={q} size="small" icon={<Sparkles size={14} />} label={q.replace(`${kod} `, '')} variant="outlined" onClick={() => sor(q)} sx={{ borderRadius: 999 }} />
        ))}
      </Stack>
      <Box
        component="form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (soru.trim()) sor(`${kod} ${soru.trim()}`);
        }}
        sx={{ display: 'flex', gap: 1, mt: 1.25 }}
      >
        <TextField size="small" fullWidth value={soru} onChange={(e) => setSoru(e.target.value)} placeholder="Vizeden 80 alsaydım ortalamam?" slotProps={{ htmlInput: { 'aria-label': 'Senaryonu yaz', maxLength: 300 } }} />
        <Button type="submit" variant="contained" disabled={!soru.trim()}>
          Sor
        </Button>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        Korti senaryoyu sunucudaki araçlarla hesaplar; sonuç Korti penceresinde açılır.
      </Typography>
    </BilgiPopover>
  );
}
