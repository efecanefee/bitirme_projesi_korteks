import { Fragment, useMemo, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Link } from '@mui/material';
import type { SohbetMesaji } from '@/api/types';
import { useDersler } from '@/api/queries';

/**
 * Asistan yanıtından uygulama içi yönlendirme (İP-7). Sözleşmeye yeni alan eklenmez:
 * hedefler yanıt metninden ve mevcut kaynak alanlarından (kisisel_veri başlığı, araç adı,
 * belge türü) arayüzde çıkarılır. Sunucu ileride resmî bir hedef alanı eklerse buradan ona geçilir.
 */
export interface Hedef {
  etiket: string;
  yol: string;
}

/** Metinde geçen sayfa adları ve gittikleri yer. */
const SAYFA_ADLARI: { desen: string; yol: string }[] = [
  { desen: 'sınav takvim\\p{L}*', yol: '/sinav-takvimi' },
  { desen: 'akademik takvim\\p{L}*', yol: '/akademik-takvim' },
  { desen: 'ders programı\\p{L}*', yol: '/ders-programi' },
  { desen: 'devamsızl\\p{L}*', yol: '/devamsizlik' },
  { desen: 'transkript\\p{L}*', yol: '/transkript' },
  { desen: 'müfredat\\p{L}*', yol: '/mufredat' },
  { desen: 'duyuru\\p{L}*', yol: '/duyurular' },
  { desen: 'ödev\\p{L}*', yol: '/odevler' },
];

const kacis = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Öğrencinin ders kodlarıyla birlikte metindeki bağlantı adaylarını bulan desen. */
export function useMetinBaglantilari() {
  const dersler = useDersler();
  return useMemo(() => {
    const kodlar = (dersler.data ?? []).map((k) => k.ders.kod).sort((a, b) => b.length - a.length);
    const parcalar = [...kodlar.map((k) => `(?<![\\p{L}\\p{N}])${kacis(k)}(?![\\p{L}\\p{N}])`), ...SAYFA_ADLARI.map((s) => `(?<!\\p{L})${s.desen}`)];
    const desen = new RegExp(`(${parcalar.join('|')})`, 'giu');
    const yolBul = (eslesme: string): string | null => {
      const kod = kodlar.find((k) => k.toLocaleLowerCase('tr') === eslesme.toLocaleLowerCase('tr'));
      if (kod) return `/derslerim/${encodeURIComponent(kod)}`;
      const sayfa = SAYFA_ADLARI.find((s) => new RegExp(`^${s.desen}$`, 'iu').test(eslesme));
      return sayfa?.yol ?? null;
    };
    /** Düz metni bağlantılı parçalara böler; bağlantıya basmak yanıt seçimini tetiklemez. */
    return (metin: string): ReactNode[] =>
      metin.split(desen).map((parca, i) => {
        const yol = i % 2 === 1 ? yolBul(parca) : null;
        if (!yol) return <Fragment key={i}>{parca}</Fragment>;
        return (
          <Link
            key={i}
            component={RouterLink}
            to={yol}
            onClick={(e) => e.stopPropagation()}
            sx={{ fontWeight: 600, textDecorationStyle: 'dotted', textUnderlineOffset: 3, '&:hover': { textDecorationStyle: 'solid' } }}
          >
            {parca}
          </Link>
        );
      });
  }, [dersler.data]);
}

/** Yanıtın kaynaklarından "İlgili sayfalar" düğmeleri; aynı yere giden ikinciler atlanır. */
export function kaynakHedefleri(mesaj: Pick<SohbetMesaji, 'kaynaklar'>): Hedef[] {
  const hedefler: Hedef[] = [];
  const ekle = (h: Hedef) => {
    if (!hedefler.some((x) => x.yol === h.yol)) hedefler.push(h);
  };
  for (const k of mesaj.kaynaklar) {
    if (k.tip === 'kisisel_veri') {
      const [kod, konu = ''] = k.baslik.split(' · ');
      const konuK = konu.toLocaleLowerCase('tr');
      if (konuK.startsWith('devam')) ekle({ etiket: 'Devamsızlık', yol: '/devamsizlik' });
      else if (konuK.startsWith('sınav')) ekle({ etiket: 'Sınav takvimi', yol: '/sinav-takvimi' });
      else if (konuK.startsWith('not')) ekle({ etiket: 'Notlar', yol: '/notlar' });
      else if (/yaklaşan/i.test(k.baslik)) ekle({ etiket: 'Takvim', yol: '/takvim' });
      if (konu && kod) ekle({ etiket: `${kod} dersi`, yol: `/derslerim/${encodeURIComponent(kod)}` });
    } else if (k.tip === 'arac') {
      if (k.arac === 'final_gerekli_puan' || k.arac === 'ne_olur') ekle({ etiket: '"Ne olur?" hesabı', yol: '/notlar' });
    } else if (k.belge_turu === 'duyuru') {
      ekle({ etiket: 'Duyurular', yol: '/duyurular' });
    } else if (k.belge_turu === 'akademik_takvim') {
      ekle({ etiket: 'Akademik takvim', yol: '/akademik-takvim' });
    }
  }
  return hedefler;
}
