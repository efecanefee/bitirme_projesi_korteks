import { useSearchParams } from 'react-router';

/**
 * Adres satırında virgülle tutulan çoklu seçim (ör. ?sistem=OBS,PSG). Bağlantı paylaşılınca aynı
 * görünüm açılır; değişince tablonun sayfa numarası sıfırlanır.
 */
export function useCokluParam(ad: string, sayfaParam = 'sayfa'): [string[], (yeni: string[]) => void] {
  const [params, setParams] = useSearchParams();
  const degerler = (params.get(ad) ?? '').split(',').filter(Boolean);
  const ayarla = (yeni: string[]) => {
    const p = new URLSearchParams(params);
    if (yeni.length) p.set(ad, yeni.join(','));
    else p.delete(ad);
    p.delete(sayfaParam);
    setParams(p, { replace: true });
  };
  return [degerler, ayarla];
}
