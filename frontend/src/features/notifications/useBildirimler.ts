import { useEffect, useMemo, useState } from 'react';
import dayjs from '@/lib/dayjs';
import { useDersler, useDevam, useDuyurular, useEtkinlikler, useSenkronOzeti } from '@/api/queries';
import { useAyarlar } from '@/app/ayarlar';
import { useAuthStore } from '@/features/auth/authStore';
import { bildirimleriUret, type Bildirim } from './bildirimUret';
import { useBildirimStore } from './bildirimStore';
import { ufukGun, useKurallar } from './kurallar';

/** Dakikada bir yenilenen "şimdi": ertelemelerin süresi dolunca bildirim geri gelir. */
export function useSimdi(aralikMs = 60_000) {
  const [simdi, setSimdi] = useState(() => dayjs());
  useEffect(() => {
    const t = window.setInterval(() => setSimdi(dayjs()), aralikMs);
    return () => window.clearInterval(t);
  }, [aralikMs]);
  return simdi;
}

export interface BildirimDurumuSonucu {
  /** Ertelenmemiş tüm bildirimler (zil menüsü) */
  tumu: (Bildirim & { okundu: boolean })[];
  /** Kapatılmamış ve ertelenmemiş sınav, ödev, devam ve senkron uyarıları (Dikkat kartı) */
  dikkat: Bildirim[];
  okunmamis: number;
  yukleniyor: boolean;
  /** Ertelenmemiş tüm bildirimler, kanal süzgeci olmadan (tarayıcı bildirimi için) */
  aktif: Bildirim[];
}

/**
 * Bildirimleri mevcut sorgulardan türetir. Etkinlikler için yalnızca bugünden en uzak eşiğe
 * kadar olan aralık istenir; diğer sorgular panelle aynı önbelleği paylaşır.
 */
export function useBildirimler(): BildirimDurumuSonucu {
  const ogrenci = useAuthStore((s) => s.kullanici?.rol === 'ogrenci');
  const esikler = useAyarlar((s) => s.esikler);
  const simdi = useSimdi();
  const gun = simdi.format('YYYY-MM-DD');
  const kurallar = useKurallar((s) => s.kurallar);
  const ufuk = ufukGun(kurallar);
  // Sorgu anahtarı gün içinde sabit kalsın diye aralık gün başına yuvarlanır
  const bas = useMemo(() => dayjs(gun).startOf('day').toISOString(), [gun]);
  const bit = useMemo(() => dayjs(gun).add(ufuk, 'day').endOf('day').toISOString(), [gun, ufuk]);

  const etkinlikler = useEtkinlikler(bas, bit);
  const devam = useDevam();
  const duyurular = useDuyurular();
  const senkron = useSenkronOzeti();
  const dersler = useDersler();
  const { okunan, kapatilan, ertelenen, ozel } = useBildirimStore();
  // Devamda "her ders günü" yinelemesi için dersin olduğu günler (ders programından)
  const dersGunleri = useMemo(
    () => Object.fromEntries((dersler.data ?? []).map((k) => [k.ders.kod, [...new Set(k.program.map((p) => p.gun))]])),
    [dersler.data],
  );

  return useMemo(() => {
    if (!ogrenci) return { tumu: [], dikkat: [], okunmamis: 0, yukleniyor: false, aktif: [] };
    const liste = bildirimleriUret({
      etkinlikler: etkinlikler.data,
      devam: devam.data,
      duyurular: duyurular.data,
      senkron: senkron.data,
      esikler,
      simdi,
      kurallar,
      dersGunleri,
      ozelHatirlatmalar: ozel,
    });
    const simdiMs = simdi.valueOf();
    const aktif = liste.filter((b) => (ertelenen[b.id] ?? 0) <= simdiMs);
    // Kuralda zil kanalı kapatılan türler zilde ve Bildirimler sayfasında görünmez (panel kartında kalır)
    const tumu = aktif.filter((b) => b.kanal?.zil !== false).map((b) => ({ ...b, okundu: okunan[b.id] === b.imza }));
    // Duyurular zaten paneldeki Duyurular kartında; Dikkat kartı tarih ve devam uyarılarına odaklanır
    const dikkat = aktif.filter((b) => kapatilan[b.id] !== b.imza && b.tur !== 'duyuru');
    return {
      tumu,
      dikkat,
      okunmamis: tumu.filter((b) => !b.okundu).length,
      aktif,
      yukleniyor: etkinlikler.isPending || devam.isPending,
    };
  }, [ogrenci, etkinlikler.data, etkinlikler.isPending, devam.data, devam.isPending, duyurular.data, senkron.data, esikler, simdi, okunan, kapatilan, ertelenen, kurallar, dersGunleri, ozel]);
}
