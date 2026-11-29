import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import type { KaynakSistem } from '@/api/types';
import { KortiCizim } from './KortiCizim';
import { useKortiStore } from './kortiStore';
import { useHareketAzaltildi } from './kortiKancalari';
import './KortiMascot.css';

/** Korti'nin ruh halleri: uygulamadaki akışa göre değiştir. */
export type KortiState =
  | 'idle'
  | 'listen'
  | 'think'
  | 'talk'
  | 'found'
  | 'sad'
  | 'dance'
  | 'wink'
  | 'sleep'
  | 'party'
  | 'worry';

const LABELS: Record<KortiState, string> = {
  idle: 'Korti bekliyor',
  listen: 'Korti dinliyor',
  think: 'Korti düşünüyor',
  talk: 'Korti yanıtı yazıyor',
  found: 'Korti cevabı buldu',
  sad: 'Korti cevabı bulamadı',
  dance: 'Korti dans ediyor',
  wink: 'Korti el sallıyor',
  sleep: 'Korti uyuyor',
  party: 'Korti kutluyor',
  worry: 'Korti endişeli',
};

interface KortiMascotProps {
  state?: KortiState;
  /** Piksel cinsinden genişlik; yükseklik oranla ayarlanır. */
  size?: number;
  className?: string;
  style?: CSSProperties;
  /**
   * Küçük boyut (avatar, düğme): kep, balon, el-ayak ve gövde aksesuarları gizlenir, yüz kalır.
   * Tasarım kılavuzu: "Küçük boyutlarda kep ve balon düşer, yüz kalır."
   */
  mini?: boolean;
  /** Yanında zaten metin olan yerlerde ekran okuyucudan gizler (canlı bölge oluşturmaz). */
  decorative?: boolean;
  /** Buldu / yazıyor hâllerinde elinde tuttuğu kaynak kartı (OBS, Pusula, PSG). */
  kaynak?: KaynakSistem | null;
  /** Üzerine gelince büyür, tıklayınca zıplar, 5 tıklamada dans eder, uzun bekleyince utanır. */
  etkilesimli?: boolean;
  /** Yüz imleci izler. Varsayılan: büyük Korti'lerde açık, küçüklerde kapalı. */
  takip?: boolean;
  /** Uzun süre işlem olmayınca uyur; hareketle göz kırparak uyanır. */
  uyku?: boolean;
  /** Başını yana eğip "?" balonu çıkarır (yazmayı bırakınca). */
  merakli?: boolean;
  /** Akademik takvim aksesuarı ve gece/sabah hâli uygulansın mı. */
  ortam?: boolean;
  /** Her artışta kısa bir tuş tepkisi (klavyeye tepki). */
  tusSayaci?: number;
  /** Her artışta jöle gibi esneyip toparlanır (sürükle-bırak, pencere kapanışı). */
  joleSayaci?: number;
}

const UYKU_MS = 60_000;
const DANS_TIKLAMA = 5;

/* Göz takibi: sayfada tek bir dinleyici; yüz, CSS değişkenleriyle imlece doğru kayar (yeniden çizim yok). */
const izlenenler = new Set<HTMLElement>();
let takipBagli = false;
function imlecHareketi(e: PointerEvent) {
  for (const el of izlenenler) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height * 0.55);
    const mesafe = Math.hypot(dx, dy) || 1;
    const guc = Math.min(mesafe / 160, 1);
    el.style.setProperty('--lx', `${((dx / mesafe) * guc * 5).toFixed(2)}px`);
    el.style.setProperty('--ly', `${((dy / mesafe) * guc * 4).toFixed(2)}px`);
  }
}
function takibeEkle(el: HTMLElement) {
  izlenenler.add(el);
  if (!takipBagli) {
    window.addEventListener('pointermove', imlecHareketi, { passive: true });
    takipBagli = true;
  }
}
function takiptenCikar(el: HTMLElement) {
  izlenenler.delete(el);
  el.style.removeProperty('--lx');
  el.style.removeProperty('--ly');
  if (takipBagli && izlenenler.size === 0) {
    window.removeEventListener('pointermove', imlecHareketi);
    takipBagli = false;
  }
}

/** Animasyon sınıfını baştan oynatır. */
function yenidenOynat(el: HTMLElement | null, sinif: string, ms: number) {
  if (!el) return;
  el.classList.remove(sinif);
  void el.offsetWidth;
  el.classList.add(sinif);
  window.setTimeout(() => el.classList.remove(sinif), ms);
}

/**
 * Korteks yapay zekâ maskotu (C+ hacimli jöle tarzı).
 * - idle: el ve ayaklar içeri girer, havada süzülür, göz kırpar
 * - diğer hâller: el ve ayaklar çıkar, duruma özel ifade ve animasyon
 * Ayarlarda ya da cihazda "hareketi azalt" açıksa animasyon ve takip kapanır, yalnızca ifade değişir.
 */
export default function KortiMascot({
  state = 'idle',
  size = 160,
  className = '',
  style,
  mini = false,
  decorative = false,
  kaynak = null,
  etkilesimli = false,
  takip,
  uyku = false,
  merakli = false,
  ortam = true,
  tusSayaci = 0,
  joleSayaci = 0,
}: KortiMascotProps) {
  const g = `k${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const ref = useRef<HTMLDivElement>(null);
  const azalt = useHareketAzaltildi();
  const aksesuar = useKortiStore((s) => s.ortam.aksesuar);
  const zaman = useKortiStore((s) => s.ortam.zaman);
  const [gecici, setGecici] = useState<KortiState | null>(null);
  const [utangac, setUtangac] = useState(false);
  const tiklamalar = useRef<number[]>([]);
  const zamanlayicilar = useRef<number[]>([]);
  const ilkCizim = useRef(true);

  const etkin = gecici ?? state;
  const izle = (takip ?? (!mini && size >= 80)) && !azalt;

  const zamanla = (fn: () => void, ms: number) => {
    zamanlayicilar.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => zamanlayicilar.current.forEach((t) => window.clearTimeout(t)), []);

  // Göz takibi
  useEffect(() => {
    const el = ref.current;
    if (!el || !izle) return;
    takibeEkle(el);
    return () => takiptenCikar(el);
  }, [izle]);

  // Ruh hali değişince kısa sıkışma-zıplama geçişi
  useEffect(() => {
    if (ilkCizim.current) {
      ilkCizim.current = false;
      return;
    }
    if (!azalt) yenidenOynat(ref.current, 'k-swap', 460);
  }, [etkin, azalt]);

  useEffect(() => {
    if (tusSayaci && !azalt) yenidenOynat(ref.current, 'k-tus', 210);
  }, [tusSayaci, azalt]);

  useEffect(() => {
    if (joleSayaci && !azalt) yenidenOynat(ref.current, 'k-jole', 860);
  }, [joleSayaci, azalt]);

  // Uyku: uzun süre hareket yoksa uyur, hareketle göz kırparak uyanır
  useEffect(() => {
    if (!uyku) return;
    let sayac = 0;
    let uyudu = false;
    const kur = () => {
      window.clearTimeout(sayac);
      if (uyudu) {
        uyudu = false;
        setGecici('wink');
        zamanla(() => setGecici((s) => (s === 'wink' ? null : s)), 1700);
      }
      sayac = window.setTimeout(() => {
        uyudu = true;
        setGecici('sleep');
      }, UYKU_MS);
    };
    const olaylar = ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    olaylar.forEach((o) => window.addEventListener(o, kur, { passive: true }));
    kur();
    return () => {
      window.clearTimeout(sayac);
      olaylar.forEach((o) => window.removeEventListener(o, kur));
      setGecici((s) => (s === 'sleep' ? null : s));
    };
  }, [uyku]);

  // Sabah ilk açılışta (06–11) günde bir kez gerinir
  useEffect(() => {
    if (mini || !ortam || azalt || zaman !== 'sabah') return;
    const st = useKortiStore.getState();
    const bugun = new Date().toDateString();
    if (st.gerinmeGunu === bugun) return;
    st.setGerinmeGunu(bugun);
    zamanla(() => yenidenOynat(ref.current, 'k-gerin', 1850), 600);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zaman]);

  const tikla = () => {
    if (!etkilesimli) return;
    if (tikYut.current) {
      tikYut.current = false;
      return;
    }
    setUtangac(false);
    const simdi = Date.now();
    tiklamalar.current = [...tiklamalar.current.filter((t) => simdi - t < 2000), simdi];
    if (tiklamalar.current.length >= DANS_TIKLAMA) {
      tiklamalar.current = [];
      setGecici('dance');
      zamanla(() => setGecici((s) => (s === 'dance' ? null : s)), 2800);
    } else if (!azalt) {
      yenidenOynat(ref.current, 'k-tap', 620);
    }
  };
  // Jöle gibi esnetme: basılı tutunca ezilir, sürükleyince o yöne uzar, bırakınca titreyerek toparlanır
  const cekme = useRef<{ x: number; y: number; esnedi: boolean } | null>(null);
  const tikYut = useRef(false);
  const bas = (e: RPointerEvent<HTMLDivElement>) => {
    if (!etkilesimli || azalt || e.button !== 0) return;
    cekme.current = { x: e.clientX, y: e.clientY, esnedi: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.classList.add('k-basili');
    setUtangac(false);
    window.clearTimeout(utanmaRef.current);
  };
  const esnet = (e: RPointerEvent<HTMLDivElement>) => {
    const c = cekme.current;
    if (!c) return;
    const sinir = (v: number) => Math.max(-160, Math.min(160, v));
    const dx = sinir(e.clientX - c.x);
    const dy = sinir(e.clientY - c.y);
    if (!c.esnedi && Math.hypot(dx, dy) < 4) return;
    c.esnedi = true;
    const el = e.currentTarget;
    el.classList.add('k-cekiliyor');
    el.style.setProperty('--cx', `${(dx * 0.5).toFixed(1)}px`);
    el.style.setProperty('--cy', `${(dy * 0.5).toFixed(1)}px`);
    el.style.setProperty('--csk', `${Math.max(-38, Math.min(38, dx / 3)).toFixed(1)}deg`);
    el.style.setProperty('--csx', Math.max(0.55, 1 + Math.abs(dx) / 110 - Math.abs(dy) / 260).toFixed(3));
    el.style.setProperty('--csy', Math.max(0.55, 1 + Math.abs(dy) / 110 - Math.abs(dx) / 260).toFixed(3));
  };
  const birak = (e: RPointerEvent<HTMLDivElement>) => {
    const c = cekme.current;
    if (!c) return;
    cekme.current = null;
    const el = e.currentTarget;
    el.classList.remove('k-basili', 'k-cekiliyor');
    ['--cx', '--cy', '--csk', '--csx', '--csy'].forEach((d) => el.style.removeProperty(d));
    if (c.esnedi) {
      tikYut.current = true;
      yenidenOynat(el, 'k-jole-guclu', 1100);
    }
  };
  const utanmaRef = useRef(0);
  const ustune = () => {
    if (!etkilesimli || azalt) return;
    window.clearTimeout(utanmaRef.current);
    utanmaRef.current = window.setTimeout(() => setUtangac(true), 1000);
  };
  const ayril = () => {
    window.clearTimeout(utanmaRef.current);
    setUtangac(false);
  };
  useEffect(() => () => window.clearTimeout(utanmaRef.current), []);

  const siniflar = [
    'korti',
    `s-${etkin}`,
    mini && 'k-mini',
    etkilesimli && 'k-etkin',
    kaynak && `src-${kaynak.toLowerCase()}`,
    ortam && aksesuar && `aks-${aksesuar}`,
    ortam && zaman === 'gece' && 'zaman-gece',
    merakli && 'k-merakli',
    utangac && 'k-utangac',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={ref}
      className={siniflar}
      style={{ width: size, ...style }}
      onClick={etkilesimli ? tikla : undefined}
      onPointerEnter={etkilesimli ? ustune : undefined}
      onPointerLeave={etkilesimli ? ayril : undefined}
      onPointerDown={etkilesimli ? bas : undefined}
      onPointerMove={etkilesimli ? esnet : undefined}
      onPointerUp={etkilesimli ? birak : undefined}
      onPointerCancel={etkilesimli ? birak : undefined}
      {...(decorative ? { 'aria-hidden': true } : { role: 'status', 'aria-live': 'polite' as const })}
    >
      <svg className="k-svg" viewBox={mini ? '8 24 184 146' : '-12 -6 234 206'} {...(decorative ? {} : { role: 'img', 'aria-label': LABELS[etkin] })}>
        <KortiCizim g={g} />
      </svg>
    </div>
  );
}

export { KortiMascot };
