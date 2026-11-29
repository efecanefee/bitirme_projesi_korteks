import type { Degerlendirme, Ders, FinalGerekliSonuc, NeOlurIstegi, NeOlurSonuc } from '@/api/types';
import { sayi } from '@/lib/format';

/**
 * Raporun 5.3 bölümündeki final_gerekli_puan sözde kodunun birebir uygulaması.
 * Gerçek sistemde bu hesap SUNUCUDA yapılır (deterministik araç); burada sahte veri
 * servisi ve sunucu ekibi için başvuru uygulaması olarak durur.
 *
 *   mevcut  = Σ (puan · ağırlık), final hariç
 *   gerekli = maks((eşik − mevcut) / a_f, alt)
 *   gerekli > 100 ise "ulaşılamaz"
 */
export function finalGerekliHesapla(
  ders: Pick<Ders, 'kod' | 'gecme_notu' | 'final_alt_siniri'>,
  notlar: Degerlendirme[],
  sonSenkron: string,
): FinalGerekliSonuc {
  const final = notlar.find((n) => n.tur === 'final');
  const diger = notlar.filter((n) => n.tur !== 'final');
  const temel = { ders_kodu: ders.kod, kaynak_sistem: 'OBS' as const, son_senkron: sonSenkron };

  if (!final || diger.length === 0 || diger.every((n) => n.puan === null)) {
    return { ...temel, durum: 'veri_yok', gerekli: null, adimlar: [], formul: '' };
  }

  const aF = final.agirlik;
  const girilen = diger.filter((n) => n.puan !== null);
  const mevcut = girilen.reduce((t, n) => t + (n.puan as number) * n.agirlik, 0);
  const esik = ders.gecme_notu;
  const alt = ders.final_alt_siniri ?? 0;
  const ham = (esik - mevcut) / aF;
  const gerekli = Math.max(ham, alt);
  const yuvarla = (x: number) => Math.round(x * 100) / 100;

  const adimlar = [
    ...girilen.map((n) => ({
      etiket: `${n.baslik} katkısı (${n.puan} × ${sayi(n.agirlik)})`,
      deger: sayi(yuvarla((n.puan as number) * n.agirlik), 1),
    })),
    { etiket: 'Geçme notu', deger: String(esik) },
    { etiket: 'Gereken final katkısı', deger: sayi(yuvarla(Math.max(esik - mevcut, 0)), 1) },
    {
      etiket: `Gereken final notu (${sayi(yuvarla(Math.max(esik - mevcut, 0)), 1)} ÷ ${sayi(aF)})`,
      deger: String(Math.max(Math.ceil(gerekli), 0)),
    },
  ];
  if (alt > 0 && ham < alt) adimlar.push({ etiket: 'Yönetmelik final alt sınırı', deger: String(alt) });

  const formul = `(${esik} − ${girilen.map((n) => `${n.puan} × ${sayi(n.agirlik)}`).join(' − ')}) ÷ ${sayi(aF)} = ${Math.max(Math.ceil(gerekli), 0)}`;

  if (gerekli > 100) return { ...temel, durum: 'ulasilamaz', gerekli: null, adimlar, formul };
  if (gerekli <= 0) return { ...temel, durum: 'zaten_gecti', gerekli: 0, adimlar, formul };
  return { ...temel, durum: 'hesaplandi', gerekli: Math.ceil(gerekli), adimlar, formul };
}

// ---------- ne_olur (sunucudaki app/services/araclar.py ile aynı kurallar) ----------

export const HARF_ESIKLERI: [harf: string, esik: number][] = [
  ['AA', 90], ['BA', 85], ['BB', 80], ['CB', 75], ['CC', 70], ['DC', 65], ['DD', 60], ['FD', 50], ['FF', 0],
];
const KATSAYI: Record<string, number> = { AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FD: 0.5, FF: 0 };
export const NE_OLUR_UYARISI =
  'Tahmindir: harf notu mutlak tabloya göre hesaplandı. Ders bağıl değerlendiriliyorsa kesin harf notu farklı olabilir.';

/** Kayan nokta hatasız: puan × ağırlık yüzde birlik tam sayılarla toplanır. */
const yuzdelik = (x: number) => Math.round(x * 100);

function gno(dersler: { harf: string; akts: number }[]) {
  const a = dersler.reduce((t, d) => t + d.akts, 0);
  return a ? Math.round((dersler.reduce((t, d) => t + (KATSAYI[d.harf] ?? 0) * d.akts, 0) / a) * 100) / 100 : null;
}

export class SenaryoHatasi extends Error {}

export function neOlurHesapla(
  ders: Pick<Ders, 'kod' | 'gecme_notu' | 'final_alt_siniri'> & { akts: number },
  notlar: Degerlendirme[],
  istek: NeOlurIstegi,
  gecmis: { harf: string; akts: number }[],
  sonSenkron: string,
): NeOlurSonuc {
  const gnoSimdi = gno(gecmis);
  const temel = { ders_kodu: ders.kod, gno_simdi: gnoSimdi, uyari: NE_OLUR_UYARISI, kaynak_sistem: 'OBS' as const, son_senkron: sonSenkron };
  const senaryo = new Map((istek.puanlar ?? []).map((p) => [p.degerlendirme_id, p.puan]));
  const yabanci = [...senaryo.keys()].find((id) => !notlar.some((n) => n.id === id));
  if (yabanci !== undefined) throw new SenaryoHatasi(`Bu derse ait olmayan değerlendirme: ${yabanci}.`);
  const final = notlar.find((n) => n.tur === 'final');
  const but = istek.butunleme ?? null;
  if (but !== null && !final) throw new SenaryoHatasi('Bu derste final olmadığı için bütünleme hesaplanamaz.');
  const bos = { donem_sonu_notu: null, harf_notu: null, gecti: null, gno_tahmini: null, formul: '' };
  if (notlar.length === 0) return { ...temel, ...bos, durum: 'veri_yok', eksik: [], adimlar: [] };

  const satirlar = notlar.map((n) => {
    if (senaryo.has(n.id)) return { n, p: senaryo.get(n.id) as number, k: 'senaryo' };
    if (n === final && but !== null) return { n, p: but, k: 'butunleme' };
    return { n, p: n.puan, k: '' };
  });
  const adimlar = satirlar
    .filter((s) => s.p !== null)
    .map(({ n, p, k }) => ({
      etiket: `${k === 'butunleme' ? 'Bütünleme' : n.baslik} katkısı (${p} × ${sayi(n.agirlik)}${k === 'senaryo' ? ' · senaryo' : ''})`,
      deger: sayi(yuzdelik((p as number) * n.agirlik) / 100, 1),
    }));
  const eksik = satirlar.filter((s) => s.p === null).map((s) => s.n.baslik);
  if (eksik.length) return { ...temel, ...bos, durum: 'eksik', eksik, adimlar };

  const toplam = satirlar.reduce((t, s) => t + yuzdelik((s.p as number) * s.n.agirlik), 0) / 100;
  const alt = ders.final_alt_siniri ?? 0;
  const finalPuani = satirlar.find((s) => s.n === final)?.p ?? null;
  const altTamam = finalPuani === null || alt === 0 || finalPuani >= alt;
  const [harf, esik] = altTamam ? (HARF_ESIKLERI.find(([, e]) => toplam >= e) ?? ['FF', 0]) : ['FF', 0];
  const gecti = altTamam && toplam >= ders.gecme_notu;
  adimlar.push({ etiket: 'Dönem sonu notu', deger: sayi(toplam) });
  adimlar.push({ etiket: 'Geçme notu', deger: String(ders.gecme_notu) });
  adimlar.push(
    altTamam
      ? { etiket: `Tahmini harf notu (≥ ${esik})`, deger: harf }
      : { etiket: 'Final alt sınırı sağlanmadı (harf FF sayılır)', deger: String(alt) },
  );
  const gnoTahmini = gno([...gecmis, { harf, akts: ders.akts }]);
  if (gnoTahmini !== null) {
    adimlar.push({ etiket: gnoSimdi !== null ? `GNO (${sayi(gnoSimdi)} →)` : 'Tahmini GNO', deger: sayi(gnoTahmini) });
  }
  return {
    ...temel,
    durum: 'hesaplandi',
    donem_sonu_notu: toplam,
    harf_notu: harf,
    gecti,
    eksik: [],
    gno_tahmini: gnoTahmini,
    adimlar,
    formul: `${satirlar.map((s) => `${s.p} × ${sayi(s.n.agirlik)}`).join(' + ')} = ${sayi(toplam)}`,
  };
}
