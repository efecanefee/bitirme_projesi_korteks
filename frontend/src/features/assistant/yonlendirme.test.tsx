import { describe, expect, it } from 'vitest';
import { kaynakHedefleri } from './yonlendirme';
import type { SohbetMesaji } from '@/api/types';

const k = (kaynaklar: SohbetMesaji['kaynaklar']) => ({ kaynaklar });

describe('asistan yanıtından ilgili sayfalar (FOG-08)', () => {
  it('kişisel veri başlığından sayfa ve ders hedefi çıkarır, tekrarları atlar', () => {
    const veri = (baslik: string) => ({ tip: 'kisisel_veri' as const, baslik, ozet: '', kaynak_sistem: 'OBS' as const, son_senkron: '2026-11-29T10:00:00Z' });
    expect(kaynakHedefleri(k([veri('MAT301 · devam'), veri('MAT301 · notlar')]))).toEqual([
      { etiket: 'Devamsızlık', yol: '/devamsizlik' },
      { etiket: 'MAT301 dersi', yol: '/derslerim/MAT301' },
      { etiket: 'Notlar', yol: '/notlar' },
    ]);
    expect(kaynakHedefleri(k([veri('BİL301 · sınav bilgisi')]))[0]).toEqual({ etiket: 'Sınav takvimi', yol: '/sinav-takvimi' });
    expect(kaynakHedefleri(k([veri('Yaklaşan sınav ve ödevler')]))).toEqual([{ etiket: 'Takvim', yol: '/takvim' }]);
  });

  it('araç ve belge türlerine göre hedef verir; yönetmelikte düğme çıkmaz', () => {
    expect(kaynakHedefleri(k([{ tip: 'arac', arac: 'final_gerekli_puan', formul: 'x' }]))).toEqual([{ etiket: '"Ne olur?" hesabı', yol: '/notlar' }]);
    const belge = (belge_turu: 'duyuru' | 'yonetmelik') => ({ tip: 'belge' as const, belge_id: 1, belge_basligi: 'B', belge_turu, madde: null, sayfa: null, alinti: '', benzerlik: 0.9 });
    expect(kaynakHedefleri(k([belge('duyuru')]))).toEqual([{ etiket: 'Duyurular', yol: '/duyurular' }]);
    expect(kaynakHedefleri(k([belge('yonetmelik')]))).toEqual([]);
  });
});
