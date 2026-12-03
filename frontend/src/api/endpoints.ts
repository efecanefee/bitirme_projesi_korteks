import { api, apiYukle, asistanWsSor, type YuklemeIlerlemesi } from './client';
import type {
  BelgeParcasiOzeti,
  AkademikTakvimOlayi,
  Mufredat,
  NeOlurIstegi,
  NeOlurSonuc,
  Profil,
  Transkript,
  Belge,
  CevaplanamayanSoru,
  DersDetayi,
  DersKaydi,
  DevamOzeti,
  Degerlendirme,
  Duyuru,
  Etkinlik,
  EtkinlikTur,
  FinalGerekliSonuc,
  GeriBildirimIstegi,
  GirisIstegi,
  Kullanici,
  PanelOzeti,
  SenkronLog,
  SenkronOzeti,
  Sohbet,
  SohbetMesaji,
  SoruIstegi,
  TokenYaniti,
  YoneticiIstatistik,
  RizaIstegi,
  BelgeTur,
  KaynakSistem,
} from './types';

/** Endpoint listesi docs/openapi.yaml ile aynıdır; değişiklikler iki yerde birlikte yapılır. */
export const endpoints = {
  auth: {
    login: (body: GirisIstegi) =>
      api<TokenYaniti>('/auth/login', { method: 'POST', body: { ...body } }),
    me: () => api<Kullanici>('/auth/me'),
    logout: () => api<void>('/auth/logout', { method: 'POST' }),
    riza: (body: RizaIstegi) => api<Kullanici>('/auth/riza', { method: 'PUT', body: { ...body } }),
  },
  panel: () => api<PanelOzeti>('/panel'),
  senkron: {
    ozet: () => api<SenkronOzeti[]>('/senkron/ozet'),
  },
  dersler: {
    liste: () => api<DersKaydi[]>('/dersler'),
    detay: (kod: string) => api<DersDetayi>(`/dersler/${encodeURIComponent(kod)}`),
  },
  notlar: () => api<Degerlendirme[]>('/notlar'),
  devam: () => api<DevamOzeti[]>('/devam'),
  etkinlikler: (q: { baslangic: string; bitis: string; tur?: EtkinlikTur }) =>
    api<Etkinlik[]>('/etkinlikler', { query: q }),
  akademikTakvim: (donem?: string) =>
    api<AkademikTakvimOlayi[]>('/akademik-takvim', { query: { donem } }),
  transkript: () => api<Transkript>('/transkript'),
  profil: () => api<Profil>('/profil'),
  mufredat: () => api<Mufredat>('/mufredat'),
  duyurular: {
    liste: () => api<Duyuru[]>('/duyurular'),
    okundu: (id: number) => api<void>(`/duyurular/${id}/okundu`, { method: 'POST' }),
  },
  araclar: {
    finalGerekli: (kod: string) =>
      api<FinalGerekliSonuc>(`/araclar/final-gerekli-puan/${encodeURIComponent(kod)}`),
    neOlur: (kod: string, body: NeOlurIstegi) =>
      api<NeOlurSonuc>(`/araclar/ne-olur/${encodeURIComponent(kod)}`, {
        method: 'POST',
        body: { ...body },
      }),
  },
  asistan: {
    sohbetler: () => api<Sohbet[]>('/asistan/sohbetler'),
    mesajlar: (sohbetId: number) => api<SohbetMesaji[]>(`/asistan/sohbetler/${sohbetId}/mesajlar`),
    sor: (body: SoruIstegi) =>
      asistanWsSor<SohbetMesaji, SoruIstegi>(body, (b) =>
        api<SohbetMesaji>('/asistan/mesajlar', { method: 'POST', body: { ...b } }),
      ),
    geriBildirim: (mesajId: number, body: GeriBildirimIstegi) =>
      api<void>(`/asistan/mesajlar/${mesajId}/geri-bildirim`, { method: 'POST', body: { ...body } }),
  },
  yonetici: {
    belgeler: () => api<Belge[]>('/yonetici/belgeler'),
    belgeParcalari: (id: number) => api<BelgeParcasiOzeti[]>(`/yonetici/belgeler/${id}/parcalar`),
    belgeYukle: (
      dosya: File,
      baslik: string,
      tur: BelgeTur,
      secenek?: { onIlerleme?: (i: YuklemeIlerlemesi) => void; signal?: AbortSignal },
    ) => {
      const form = new FormData();
      form.append('dosya', dosya);
      form.append('baslik', baslik);
      form.append('tur', tur);
      return apiYukle<Belge>('/yonetici/belgeler', form, secenek);
    },
    belgeGuncelle: (id: number, body: { aktif_mi: boolean }) =>
      api<Belge>(`/yonetici/belgeler/${id}`, { method: 'PATCH', body: { ...body } }),
    /** 202; zaten işleniyorsa 409 */
    belgeYenidenIndeksle: (id: number) =>
      api<Belge>(`/yonetici/belgeler/${id}/yeniden-indeksle`, { method: 'POST' }),
    /** Tüm aktif belgeler (ör. gömücü takılınca); sıraya alınan sayı */
    tumBelgeleriYenidenIndeksle: () =>
      api<{ sirada: number }>('/yonetici/belgeler/yeniden-indeksle', { method: 'POST' }),
    cevaplanamayan: () => api<CevaplanamayanSoru[]>('/yonetici/cevaplanamayan'),
    /** Çözüldü işaretler; cozuldu=false işareti geri alır (sözleşmede zaten var) */
    cozuldu: (id: number, cozuldu = true) =>
      api<CevaplanamayanSoru>(`/yonetici/cevaplanamayan/${id}`, {
        method: 'PATCH',
        body: { cozuldu },
      }),
    istatistik: () => api<YoneticiIstatistik>('/yonetici/istatistik'),
    senkronLoglari: () => api<SenkronLog[]>('/yonetici/senkron-loglari'),
    senkronBaslat: (sistem: KaynakSistem) =>
      api<SenkronLog>(`/yonetici/senkron/${sistem}`, { method: 'POST' }),
  },
};
