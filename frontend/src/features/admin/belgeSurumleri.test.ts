import { describe, expect, it } from 'vitest';
import { guncelSurumler, surumPlani } from './belgeSurumleri';
import type { Belge } from '@/api/types';

const b = (id: number, baslik: string, surum: number, aktif_mi: boolean): Belge => ({
  id, ders_id: null, baslik, tur: 'yonetmelik', surum, aktif_mi,
  yukleme_tarihi: '2026-11-01T10:00:00Z', parca_sayisi: 1, indeks_durumu: 'hazir',
  indeks_hatasi: null, dosya_adi: 'belge.pdf', boyut_bayt: 1024,
});

describe('belge sürümleri (FG-06)', () => {
  const liste = [b(1, 'Yönetmelik', 3, true), b(2, 'Yönetmelik', 2, false), b(3, 'Takvim', 1, false), b(4, 'Takvim', 2, false)];

  it('aynı başlıkta yeni dosyanın kaçıncı sürüm olacağını söyler (boşluklar önemsiz)', () => {
    const p = surumPlani(liste, '  Yönetmelik ');
    expect(p.aktif?.surum).toBe(3);
    expect(p.yeniSurum).toBe(4);
    expect(surumPlani(liste, 'Yeni Belge')).toEqual({ aktif: undefined, yeniSurum: 1 });
  });

  it('başlık başına aktif, yoksa en yeni sürümü gösterir', () => {
    const g = guncelSurumler(liste);
    expect(g.map((x) => x.belge.id).sort()).toEqual([1, 4]);
    expect(g.find((x) => x.belge.id === 1)?.surumSayisi).toBe(2);
  });
});
