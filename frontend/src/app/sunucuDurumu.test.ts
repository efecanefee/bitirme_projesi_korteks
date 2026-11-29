import { afterEach, describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { sunucuyuIzle, ulasilamazHatasiMi, useSunucuDurumu } from './sunucuDurumu';

afterEach(() => useSunucuDurumu.setState({ ulasilamaz: false, geriGeldi: null }));

describe('sunucu durumu (FOG-09)', () => {
  it('yalnızca ağ hatası ve 502/503/504 "ulaşılamıyor" sayılır', () => {
    expect(ulasilamazHatasiMi(new TypeError('Failed to fetch'))).toBe(true);
    expect(ulasilamazHatasiMi(new ApiError(503, 'x'))).toBe(true);
    expect(ulasilamazHatasiMi(new ApiError(500, 'x'))).toBe(false);
    expect(ulasilamazHatasiMi(new ApiError(404, 'x'))).toBe(false);
  });

  it('hata gelince işaretlenir, ilk başarılı yanıtta kalkar ve "geri geldi" zamanı yazılır', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const birak = sunucuyuIzle(qc);
    await qc.fetchQuery({ queryKey: ['a'], queryFn: () => Promise.reject(new ApiError(503, 'kapalı')) }).catch(() => undefined);
    expect(useSunucuDurumu.getState().ulasilamaz).toBe(true);
    await qc.fetchQuery({ queryKey: ['b'], queryFn: () => Promise.resolve(1) });
    expect(useSunucuDurumu.getState().ulasilamaz).toBe(false);
    expect(useSunucuDurumu.getState().geriGeldi).not.toBeNull();
    birak();
  });
});
