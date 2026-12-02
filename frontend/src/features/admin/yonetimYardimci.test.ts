import { describe, expect, it } from 'vitest';
import dayjs from '@/lib/dayjs';
import { eksenTavani, eskilikMetni, sistemOzeti, sureMetni } from './yonetimYardimci';
import type { SenkronLog } from '@/api/types';

describe('eksenTavani', () => {
  it('az veride ölçeği küçük tutar (çubuklar görünür kalır)', () => {
    expect(eksenTavani(7)).toBe(8);
    expect(eksenTavani(3)).toBe(3);
  });
  it('sıfır ve büyük değerlerde düzgün yuvarlar', () => {
    expect(eksenTavani(0)).toBe(1);
    expect(eksenTavani(180)).toBe(200);
  });
});

describe('sureMetni', () => {
  it('dakikayı ayrı yazar', () => {
    expect(sureMetni(42)).toBe('42 sn');
    expect(sureMetni(185)).toBe('3 dk 5 sn');
    expect(sureMetni(120)).toBe('2 dk');
  });
});

describe('sistemOzeti', () => {
  const log = (id: number, baslangic: string, durum: SenkronLog['durum']): SenkronLog => ({ id, kaynak_sistem: 'OBS', baslangic, bitis: null, durum, hata: null });
  it('API sırasından bağımsız olarak en yeni ve son başarılı kaydı bulur', () => {
    const loglar = [log(1, '2026-12-01T08:00:00Z', 'basarili'), log(3, '2026-12-02T08:00:00Z', 'hatali'), log(2, '2026-12-01T20:00:00Z', 'basarili')];
    const { son, sonBasarili } = sistemOzeti(loglar, 'OBS');
    expect(son?.id).toBe(3);
    expect(sonBasarili?.id).toBe(2);
  });
});

describe('eskilikMetni (FOG-09)', () => {
  const simdi = dayjs('2026-12-02T12:00:00Z');
  it('aralığın iki katına kadar uyarı vermez', () => {
    expect(eskilikMetni('2026-12-02T11:05:00Z', simdi)).toBeNull();
    expect(eskilikMetni(null, simdi)).toBeNull();
  });
  it('eski veride süreyi okunur yazar', () => {
    expect(eskilikMetni('2026-12-02T09:00:00Z', simdi)).toBe('Veri 3 saattir güncellenmedi');
    expect(eskilikMetni('2026-11-28T12:00:00Z', simdi)).toBe('Veri 4 gündür güncellenmedi');
  });
});
