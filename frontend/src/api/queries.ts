import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { endpoints } from './endpoints';
import type { YuklemeIlerlemesi } from './client';
import type {
  BelgeTur,
  EtkinlikTur,
  KaynakSistem,
  NeOlurIstegi,
  SohbetMesaji,
  SoruIstegi,
} from './types';

/** Sorgu anahtarları tek yerde: geçersiz kılma (invalidate) hatalarını önler. */
export const qk = {
  me: ['me'] as const,
  panel: ['panel'] as const,
  senkron: ['senkron'] as const,
  dersler: ['dersler'] as const,
  ders: (kod: string) => ['dersler', kod] as const,
  notlar: ['notlar'] as const,
  devam: ['devam'] as const,
  etkinlikler: (b: string, e: string, t?: EtkinlikTur) => ['etkinlikler', b, e, t] as const,
  duyurular: ['duyurular'] as const,
  akademikTakvim: (donem?: string) => ['akademik-takvim', donem] as const,
  transkript: ['transkript'] as const,
  profil: ['profil'] as const,
  mufredat: ['mufredat'] as const,
  finalGerekli: (kod: string) => ['araclar', 'final', kod] as const,
  sohbetler: ['asistan', 'sohbetler'] as const,
  mesajlar: (id: number) => ['asistan', 'mesajlar', id] as const,
  yonetici: {
    belgeler: ['yonetici', 'belgeler'] as const,
    belgeParcalari: (id: number) => ['yonetici', 'belgeler', id, 'parcalar'] as const,
    cevaplanamayan: ['yonetici', 'cevaplanamayan'] as const,
    istatistik: ['yonetici', 'istatistik'] as const,
    senkron: ['yonetici', 'senkron'] as const,
  },
};

export const useAkademikTakvim = (donem?: string) =>
  useQuery({ queryKey: qk.akademikTakvim(donem), queryFn: () => endpoints.akademikTakvim(donem) });

export const useTranskript = () =>
  useQuery({ queryKey: qk.transkript, queryFn: endpoints.transkript });

export const useProfil = () => useQuery({ queryKey: qk.profil, queryFn: endpoints.profil });

export const useMufredat = () =>
  useQuery({ queryKey: qk.mufredat, queryFn: endpoints.mufredat });

export const usePanel = () => useQuery({ queryKey: qk.panel, queryFn: endpoints.panel });

export const useSenkronOzeti = () =>
  useQuery({ queryKey: qk.senkron, queryFn: endpoints.senkron.ozet, refetchInterval: 60_000 });

export const useDersler = () => useQuery({ queryKey: qk.dersler, queryFn: endpoints.dersler.liste });

export const useDersDetayi = (kod: string) =>
  useQuery({ queryKey: qk.ders(kod), queryFn: () => endpoints.dersler.detay(kod), enabled: !!kod });

export const useNotlar = () => useQuery({ queryKey: qk.notlar, queryFn: endpoints.notlar });
export const useDevam = () => useQuery({ queryKey: qk.devam, queryFn: endpoints.devam });

export const useEtkinlikler = (baslangic: string, bitis: string, tur?: EtkinlikTur) =>
  useQuery({
    queryKey: qk.etkinlikler(baslangic, bitis, tur),
    queryFn: () => endpoints.etkinlikler({ baslangic, bitis, tur }),
    placeholderData: keepPreviousData,
  });

export const useDuyurular = () =>
  useQuery({ queryKey: qk.duyurular, queryFn: endpoints.duyurular.liste });

export const useDuyuruOkundu = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: endpoints.duyurular.okundu,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.duyurular });
      void qc.invalidateQueries({ queryKey: qk.panel });
    },
  });
};

/** "Ne olur?" senaryosu: sonuç saklanmaz, her hesap ayrı istektir. */
export const useNeOlur = (kod: string) =>
  useMutation({ mutationFn: (body: NeOlurIstegi) => endpoints.araclar.neOlur(kod, body) });

export const useFinalGerekli = (kod: string) =>
  useQuery({
    queryKey: qk.finalGerekli(kod),
    queryFn: () => endpoints.araclar.finalGerekli(kod),
    enabled: !!kod,
  });

export const useSohbetler = () =>
  useQuery({ queryKey: qk.sohbetler, queryFn: endpoints.asistan.sohbetler });

export const useMesajlar = (sohbetId: number | null) =>
  useQuery({
    queryKey: qk.mesajlar(sohbetId ?? -1),
    queryFn: () => endpoints.asistan.mesajlar(sohbetId as number),
    enabled: sohbetId !== null,
  });

export const useSoruSor = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SoruIstegi) => endpoints.asistan.sor(body),
    onSuccess: (mesaj) => {
      qc.setQueryData<SohbetMesaji[]>(qk.mesajlar(mesaj.sohbet_id), (eski) => [
        ...(eski ?? []),
        mesaj,
      ]);
      void qc.invalidateQueries({ queryKey: qk.sohbetler });
    },
  });
};

export const useGeriBildirim = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ mesaj, deger }: { mesaj: SohbetMesaji; deger: -1 | 1 }) =>
      endpoints.asistan.geriBildirim(mesaj.id, { deger }),
    onMutate: ({ mesaj, deger }) => {
      qc.setQueryData<SohbetMesaji[]>(qk.mesajlar(mesaj.sohbet_id), (eski) =>
        eski?.map((m) => (m.id === mesaj.id ? { ...m, geri_bildirim: deger } : m)),
      );
    },
  });
};

// ---------- Yönetici ----------

/** Sırada ya da indekslenmekte olan belge varken liste kendini yeniler (FG-06 durumu canlı görünür). */
export const useBelgeler = () =>
  useQuery({
    queryKey: qk.yonetici.belgeler,
    queryFn: endpoints.yonetici.belgeler,
    refetchInterval: (q) =>
      q.state.data?.some((b) => b.indeks_durumu === 'bekliyor' || b.indeks_durumu === 'isleniyor') ? 3000 : false,
  });

/** Belgenin parçaları (FG-06); yalnızca panel açıkken istenir. */
export const useBelgeParcalari = (id: number | null) =>
  useQuery({
    queryKey: qk.yonetici.belgeParcalari(id ?? 0),
    queryFn: () => endpoints.yonetici.belgeParcalari(id!),
    enabled: id !== null,
  });

export const useBelgeYukle = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      dosya: File;
      baslik: string;
      tur: BelgeTur;
      onIlerleme?: (i: YuklemeIlerlemesi) => void;
      signal?: AbortSignal;
    }) => endpoints.yonetici.belgeYukle(v.dosya, v.baslik, v.tur, { onIlerleme: v.onIlerleme, signal: v.signal }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.yonetici.belgeler }),
  });
};

/** Tek belgeyi yeniden indeksler (zaten işleniyorsa 409). */
export const useBelgeYenidenIndeksle = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => endpoints.yonetici.belgeYenidenIndeksle(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.yonetici.belgeler }),
  });
};

/** Tüm aktif belgeleri yeniden indeksler (ör. gömücü takılınca). */
export const useTumBelgeleriYenidenIndeksle = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => endpoints.yonetici.tumBelgeleriYenidenIndeksle(),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.yonetici.belgeler }),
  });
};

export const useBelgeAktiflik = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; aktif_mi: boolean }) =>
      endpoints.yonetici.belgeGuncelle(v.id, { aktif_mi: v.aktif_mi }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.yonetici.belgeler }),
  });
};

export const useCevaplanamayan = () =>
  useQuery({ queryKey: qk.yonetici.cevaplanamayan, queryFn: endpoints.yonetici.cevaplanamayan });

export const useCozulduIsaretle = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; cozuldu: boolean }) => endpoints.yonetici.cozuldu(v.id, v.cozuldu),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.yonetici.cevaplanamayan }),
  });
};

export const useIstatistik = () =>
  useQuery({ queryKey: qk.yonetici.istatistik, queryFn: endpoints.yonetici.istatistik });

/** Çalışan bir senkronizasyon varken günlük kendini yeniler. */
export const useSenkronLoglari = () =>
  useQuery({
    queryKey: qk.yonetici.senkron,
    queryFn: endpoints.yonetici.senkronLoglari,
    refetchInterval: (q) => (q.state.data?.some((l) => l.durum === 'calisiyor') ? 3000 : false),
  });

export const useSenkronBaslat = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: KaynakSistem) => endpoints.yonetici.senkronBaslat(s),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.yonetici.senkron });
      void qc.invalidateQueries({ queryKey: qk.senkron });
    },
  });
};
