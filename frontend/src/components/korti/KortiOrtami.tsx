import { useEffect } from 'react';
import { useAkademikTakvim } from '@/api/queries';
import { aksesuarSec, useKortiStore, zamanSec } from './kortiStore';

const DENETIM_MS = 10 * 60_000;

/**
 * Korti'nin ortamını günceller: akademik takvimden aksesuar (sınav haftası, dönem sonu, tatil)
 * ve saatten gece/sabah hâli. Görünmez; öğrenci oturumunda bir kez yerleştirilir.
 * Takvim verisi mevcut uç noktadan gelir; sözleşmeye yeni alan eklenmez.
 */
export function KortiOrtami() {
  const takvim = useAkademikTakvim();
  const setOrtam = useKortiStore((s) => s.setOrtam);

  useEffect(() => {
    const guncelle = () => {
      const simdi = new Date();
      setOrtam({ aksesuar: aksesuarSec(takvim.data, simdi), zaman: zamanSec(simdi) });
    };
    guncelle();
    const t = window.setInterval(guncelle, DENETIM_MS);
    return () => window.clearInterval(t);
  }, [takvim.data, setOrtam]);

  return null;
}
