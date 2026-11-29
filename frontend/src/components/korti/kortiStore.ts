import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AkademikTakvimOlayi, KaynakSistem, SohbetMesaji } from '@/api/types';
import type { KortiState } from './KortiMascot';

/** Akademik takvime göre Korti'nin aksesuarı: sınav haftası, dönem sonu, tatil. */
export type KortiAksesuar = 'sinav' | 'mezun' | 'tatil' | null;
/** Günün saatine göre hâl: gece yarı kapalı gözler, sabah ilk açılışta gerinme. */
export type KortiZaman = 'gece' | 'sabah' | 'gunduz';

interface KortiArayuzState {
  /** Takvim ve saate göre hesaplanır (KortiOrtami); kalıcı değildir */
  ortam: { aksesuar: KortiAksesuar; zaman: KortiZaman };
  setOrtam: (o: Partial<KortiArayuzState['ortam']>) => void;
  /** Sabah gerinmesinin en son yapıldığı gün (günde bir kez) */
  gerinmeGunu: string | null;
  setGerinmeGunu: (gun: string) => void;
  /** Sağ alttaki düğmenin sürüklenmiş konumu (varsayılan yerden kayma); çift tıkla sıfırlanır */
  fabKonum: { x: number; y: number } | null;
  setFabKonum: (k: { x: number; y: number } | null) => void;
  /** Paneldeki Korti kartı küçültüldü mü */
  kartKapali: boolean;
  setKartKapali: (kapali: boolean) => void;
  /** Her sayfada açılan küçük Korti penceresi */
  pencereAcik: boolean;
  /** Pencerede sürmekte olan sohbet; asistan sayfasına taşınınca aynı sohbet açılır */
  pencereSohbetId: number | null;
  /** Pencere açılınca gönderilecek soru (pop-up'lardaki "Korti'ye sor" çipleri) */
  bekleyenSoru: { soru: string; ders_kodu: string | null } | null;
  setPencereAcik: (acik: boolean) => void;
  setPencereSohbetId: (id: number | null) => void;
  korteSor: (soru: string, ders_kodu?: string | null) => void;
  bekleyeniAl: () => { soru: string; ders_kodu: string | null } | null;
}

/**
 * Yalnızca arayüz tercihi tutulur (kişisel veri yok), bu yüzden localStorage'da kalır;
 * sayfa yenilense de kart aynı hâlde açılır.
 */
export const useKortiStore = create<KortiArayuzState>()(
  persist(
    (set, get) => ({
      ortam: { aksesuar: null, zaman: zamanSec(new Date()) },
      setOrtam: (o) => set((s) => ({ ortam: { ...s.ortam, ...o } })),
      gerinmeGunu: null,
      setGerinmeGunu: (gerinmeGunu) => set({ gerinmeGunu }),
      fabKonum: null,
      setFabKonum: (fabKonum) => set({ fabKonum }),
      kartKapali: false,
      setKartKapali: (kartKapali) => set({ kartKapali }),
      pencereAcik: false,
      pencereSohbetId: null,
      bekleyenSoru: null,
      setPencereAcik: (pencereAcik) => set({ pencereAcik }),
      setPencereSohbetId: (pencereSohbetId) => set({ pencereSohbetId }),
      korteSor: (soru, ders_kodu = null) => set({ pencereAcik: true, bekleyenSoru: { soru, ders_kodu } }),
      bekleyeniAl: () => {
        const b = get().bekleyenSoru;
        if (b) set({ bekleyenSoru: null });
        return b;
      },
    }),
    {
      name: 'korteks.korti',
      storage: createJSONStorage(() => localStorage),
      // Kart tercihi, düğme konumu ve gerinme günü kalıcıdır; pencere ve sohbet kimliği sayfa yenilenince sıfırlanır
      partialize: (s) => ({ kartKapali: s.kartKapali, gerinmeGunu: s.gerinmeGunu, fabKonum: s.fabKonum }),
    },
  ),
);

/**
 * Korti'nin ifadesi asistan yanıtındaki mevcut alanlardan çıkarılır; sözleşmeye yeni alan
 * eklenmez. `niyet=bulunamadi` sınıflandırıcıdan gelir (FG-08), diğer yanıtlar kaynaklıdır.
 */
export function kortiDurumu(mesaj: Pick<SohbetMesaji, 'niyet'> | undefined): KortiState {
  if (!mesaj) return 'idle';
  return mesaj.niyet === 'bulunamadi' ? 'sad' : 'found';
}

/**
 * Korti'nin elinde tutacağı kaynak kartı: yanıttaki ilk kişisel veri kaynağının sistemi (FG-04).
 * Yalnızca belgeye dayanan yanıtlarda kart çıkmaz; kaynak paneli belgeyi zaten gösterir.
 */
export function kortiKaynagi(mesaj: Pick<SohbetMesaji, 'kaynaklar'> | undefined): KaynakSistem | null {
  const k = mesaj?.kaynaklar.find((x) => x.tip === 'kisisel_veri');
  return k && k.tip === 'kisisel_veri' ? k.kaynak_sistem : null;
}

/** 00–06 gece, 06–11 sabah, gerisi gündüz. */
export function zamanSec(t: Date): KortiZaman {
  const s = t.getHours();
  if (s < 6) return 'gece';
  if (s < 11) return 'sabah';
  return 'gunduz';
}

const SINAV_TURLERI = new Set(['ara_sinav', 'final', 'butunleme', 'mazeret']);
const gunAnahtari = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;

/**
 * Bugünü kapsayan akademik takvim olayına göre aksesuar. Öncelik: sınav > tatil > dönem sonu.
 * Dönem sonu, derslerin bittiği tarihten sonraki 7 günü de kapsar.
 */
export function aksesuarSec(olaylar: AkademikTakvimOlayi[] | undefined, bugun: Date): KortiAksesuar {
  if (!olaylar?.length) return null;
  const g = gunAnahtari(bugun);
  const kapsar = (o: AkademikTakvimOlayi, ekGun = 0) => {
    const bitis = new Date(`${o.bitis}T00:00:00`);
    bitis.setDate(bitis.getDate() + ekGun);
    return o.baslangic <= g && g <= gunAnahtari(bitis);
  };
  if (olaylar.some((o) => SINAV_TURLERI.has(o.tur) && kapsar(o))) return 'sinav';
  if (olaylar.some((o) => o.tur === 'tatil' && kapsar(o))) return 'tatil';
  if (olaylar.some((o) => o.tur === 'ders_bitis' && kapsar(o, 7))) return 'mezun';
  return null;
}

/** Asistan sayfasındaki soru kutusuna odaklanma isteği (Korti düğmesinden). */
export const SORU_ODAKLA_OLAYI = 'korteks:soru-odakla';
