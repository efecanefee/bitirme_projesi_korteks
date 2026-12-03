import { delay, http, HttpResponse } from 'msw';
import dayjs from '@/lib/dayjs';
import type {
  Belge,
  BelgeTur,
  DersDetayi,
  DevamOzeti,
  KaynakSistem,
  Mufredat,
  NeOlurIstegi,
  MufredatDurum,
  PanelOzeti,
  Profil,
  SenkronOzeti,
  SohbetMesaji,
  SoruIstegi,
  TokenYaniti,
  Transkript,
  TranskriptDonemi,
  YoneticiIstatistik,
} from '@/api/types';
import { API_PREFIX } from '@/api/client';
import { SenaryoHatasi, finalGerekliHesapla, neOlurHesapla } from './tools';
import { yanitUret } from './assistant';
import {
  AKTIF_HAFTA,
  akademikTakvim,
  DONEM,
  TOPLAM_HAFTA,
  belgeler,
  cevaplanamayanlar,
  dersKayitlari,
  degerlendirmeler,
  devamKayitlari,
  duyurular,
  etkinlikler,
  gecmisDonemler,
  gecmisHarfler,
  kullanicilar,
  mesajlar,
  mufredat,
  profilBilgisi,
  senkronLoglari,
  sohbetler,
  sonSenkron,
} from './data';

const url = (p: string) => `*${API_PREFIX}${p}`;
const gecikme = () => delay(import.meta.env.MODE === 'test' ? 0 : 250 + Math.random() * 250);

// ---------- Oturum (sahte JWT: "mock.<kullanici_id>") ----------

function oturum(request: Request) {
  const token = request.headers.get('Authorization')?.replace('Bearer ', '');
  const id = Number(token?.split('.')[1]);
  return kullanicilar.find((k) => k.id === id);
}

const yetkisiz = () => HttpResponse.json({ detail: 'Oturum süresi doldu, tekrar giriş yap.' }, { status: 401 });
const yasak = () => HttpResponse.json({ detail: 'Bu işlem için yetkin yok.' }, { status: 403 });

function devamOzeti(kayitId: number): DevamOzeti {
  const k = dersKayitlari.find((x) => x.id === kayitId)!;
  return {
    ders_kaydi_id: k.id,
    ders_kodu: k.ders.kod,
    ders_adi: k.ders.ad,
    kullanilan: devamKayitlari.filter((d) => d.ders_kaydi_id === k.id && d.durum === 'katilmadi').length,
    sinir: k.ders.devam_siniri,
    kaynak_sistem: 'OBS',
    son_senkron: sonSenkron.OBS,
  };
}

const HARF_KATSAYILARI: Record<string, number> = {
  AA: 4,
  BA: 3.5,
  BB: 3,
  CB: 2.5,
  CC: 2,
  DC: 1.5,
  DD: 1,
  FD: 0.5,
  FF: 0,
};

/** Sunucudaki `akademik.ortalama` ile aynı: AKTS ağırlıklı, harfi olmayan ders sayılmaz. */
function ortalama(dersler: { harf_notu: string | null; akts: number | null; kredi: number }[]) {
  let toplam = 0;
  let agirlik = 0;
  for (const d of dersler) {
    const k = d.harf_notu ? HARF_KATSAYILARI[d.harf_notu] : undefined;
    if (k === undefined) continue;
    const a = d.akts ?? d.kredi;
    toplam += k * a;
    agirlik += a;
  }
  return agirlik ? Math.round((toplam / agirlik) * 100) / 100 : null;
}

function transkript(): Transkript {
  const donemler: TranskriptDonemi['dersler'][] = [
    ...gecmisDonemler.map((d) =>
      mufredat
        .filter((m) => m.yariyil === d.yariyil && gecmisHarfler[m.kod])
        .map((m) => {
          const harf = gecmisHarfler[m.kod] ?? null;
          const katsayi = harf ? (HARF_KATSAYILARI[harf] ?? null) : null;
          return {
            kod: m.kod,
            ad: m.ad,
            kredi: m.kredi,
            akts: m.akts,
            harf_notu: harf,
            katsayi,
            durum: (katsayi ?? 0) >= 1 ? ('gecti' as const) : ('kaldi' as const),
          };
        }),
    ),
    dersKayitlari.map((k) => ({
      kod: k.ders.kod,
      ad: k.ders.ad,
      kredi: k.ders.kredi,
      akts: mufredat.find((m) => m.kod === k.ders.kod)?.akts ?? null,
      harf_notu: k.harf_notu,
      katsayi: k.harf_notu ? (HARF_KATSAYILARI[k.harf_notu] ?? null) : null,
      durum: k.durum,
    })),
  ];
  const adlar = [...gecmisDonemler.map((d) => d.donem), DONEM];
  const birikmis: TranskriptDonemi['dersler'] = [];
  const sonuc = donemler.map((dersler, i) => {
    birikmis.push(...dersler);
    return {
      donem: adlar[i] ?? DONEM,
      dersler,
      yano: ortalama(dersler),
      agno: ortalama(birikmis),
      tamamlanan_akts: dersler
        .filter((d) => d.durum === 'gecti')
        .reduce((t, d) => t + (d.akts ?? 0), 0),
    };
  });
  return {
    donemler: sonuc,
    agno: ortalama(birikmis),
    toplam_akts: sonuc.reduce((t, d) => t + d.tamamlanan_akts, 0),
    kaynak_sistem: 'OBS',
    son_senkron: sonSenkron.OBS,
  };
}

const MUFREDAT_DURUMU = { gecti: 'tamamlandi', devam: 'aliniyor', kaldi: 'kaldi' } as const;

function mufredatOzeti(): Mufredat {
  const kayit = new Map(transkript().donemler.flatMap((d) => d.dersler.map((x) => [x.kod, x] as const)));
  const yariyillar = [...new Set(mufredat.map((m) => m.yariyil))].map((yariyil) => {
    const dersler = mufredat
      .filter((m) => m.yariyil === yariyil)
      .map(({ yariyil: _y, ...m }) => {
        void _y;
        const k = kayit.get(m.kod);
        const durum: MufredatDurum = k ? MUFREDAT_DURUMU[k.durum] : 'alinmadi';
        return { ...m, durum, harf_notu: durum === 'aliniyor' ? null : (k?.harf_notu ?? null) };
      });
    return { yariyil, akts: dersler.reduce((t, d) => t + d.akts, 0), dersler };
  });
  const tum = yariyillar.flatMap((y) => y.dersler);
  const akts = (d: string) => tum.filter((x) => x.durum === d).reduce((t, x) => t + x.akts, 0);
  const toplam = tum.reduce((t, x) => t + x.akts, 0);
  return {
    bolum: profilBilgisi.bolum?.ad ?? '',
    program: profilBilgisi.bolum?.program ?? null,
    toplam_akts: toplam,
    tamamlanan_akts: akts('tamamlandi'),
    alinan_akts: akts('aliniyor'),
    kalan_akts: Math.max(toplam - akts('tamamlandi') - akts('aliniyor'), 0),
    aktif_yariyil: yariyillar.find((y) => y.dersler.some((d) => d.durum === 'aliniyor'))?.yariyil ?? null,
    yariyillar,
    kaynak_sistem: 'OBS',
    son_senkron: sonSenkron.OBS,
  };
}

function genelOrtalama() {
  return transkript().agno;
}

export const handlers = [
  // ----- Kimlik -----
  http.post(url('/auth/login'), async ({ request }) => {
    await gecikme();
    const { e_posta, sifre } = (await request.json()) as { e_posta: string; sifre: string };
    const k = kullanicilar.find((x) => x.e_posta === e_posta.trim().toLowerCase() && x.sifre === sifre);
    if (!k) return HttpResponse.json({ detail: 'E-posta veya şifre hatalı.' }, { status: 401 });
    const { sifre: _s, ...kullanici } = k;
    void _s;
    return HttpResponse.json<TokenYaniti>({
      access_token: `mock.${k.id}.${Date.now()}`,
      token_type: 'bearer',
      expires_in: 60 * 60 * 8,
      kullanici,
    });
  }),
  http.get(url('/auth/me'), ({ request }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    const { sifre: _s, ...kullanici } = k;
    void _s;
    return HttpResponse.json(kullanici);
  }),
  http.post(url('/auth/logout'), () => new HttpResponse(null, { status: 204 })),
  http.put(url('/auth/riza'), async ({ request }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    const { metin_surumu, sohbet_degerlendirme } = (await request.json()) as { metin_surumu: string; sohbet_degerlendirme: boolean };
    if (!metin_surumu) return HttpResponse.json({ detail: 'Metin sürümü zorunlu.' }, { status: 422 });
    k.riza = { metin_surumu, sohbet_degerlendirme: !!sohbet_degerlendirme, tarih: new Date().toISOString() };
    const { sifre: _s, ...kullanici } = k;
    void _s;
    return HttpResponse.json(kullanici);
  }),

  // ----- Panel -----
  http.get(url('/panel'), async ({ request }) => {
    if (!oturum(request)) return yetkisiz();
    await gecikme();
    const simdi = dayjs();
    const gun = simdi.isoWeekday();
    const bugunku = dersKayitlari
      .flatMap((k) => k.program.filter((p) => p.gun === gun).map((p) => ({ ...p, ders_kodu: k.ders.kod, ders_adi: k.ders.ad })))
      .sort((a, b) => a.baslangic.localeCompare(b.baslangic));
    const yaklasan = etkinlikler
      .filter((e) => (e.tur === 'sinav' || e.tur === 'odev') && dayjs(e.tarih).isAfter(simdi))
      .sort((a, b) => a.tarih.localeCompare(b.tarih))
      .slice(0, 4);
    const sonNotlar = degerlendirmeler
      .filter((d) => d.puan !== null && d.tarih)
      .sort((a, b) => (b.tarih ?? '').localeCompare(a.tarih ?? ''))
      .slice(0, 2)
      .map((d) => {
        const k = dersKayitlari.find((x) => x.id === d.ders_kaydi_id)!;
        return { etiket: `${k.ders.ad.split(' ')[0]} ${d.tur === 'vize' ? 'vize' : d.baslik.toLocaleLowerCase('tr-TR')} notu`, puan: d.puan as number, kaynak_sistem: d.kaynak_sistem };
      });
    const body: PanelOzeti = {
      bugunku_dersler: bugunku,
      yaklasan,
      devam: dersKayitlari.map((k) => devamOzeti(k.id)).sort((a, b) => b.kullanilan - a.kullanilan),
      notlar: { genel_ortalama: genelOrtalama(), son_notlar: sonNotlar, donem: DONEM },
      duyurular: [...duyurular].sort((a, b) => b.tarih.localeCompare(a.tarih)).slice(0, 3),
      okunmamis_duyuru: duyurular.filter((d) => !d.okundu).length,
      akademik_donem: { ad: 'Güz dönemi', hafta: AKTIF_HAFTA, aciklama: AKTIF_HAFTA >= 8 && AKTIF_HAFTA <= 9 ? 'ara sınav haftası' : null },
    };
    return HttpResponse.json(body);
  }),

  http.get(url('/senkron/ozet'), ({ request }) => {
    if (!oturum(request)) return yetkisiz();
    return HttpResponse.json<SenkronOzeti[]>(
      (['OBS', 'PUSULA', 'PSG'] as const).map((s) => ({ kaynak_sistem: s, son_basarili: sonSenkron[s], durum: 'basarili' })),
    );
  }),

  // ----- Dersler -----
  http.get(url('/dersler'), async ({ request }) => {
    if (!oturum(request)) return yetkisiz();
    await gecikme();
    return HttpResponse.json(dersKayitlari);
  }),
  http.get(url('/dersler/:kod'), async ({ request, params }) => {
    if (!oturum(request)) return yetkisiz();
    await gecikme();
    const kod = decodeURIComponent(String(params.kod));
    const kayit = dersKayitlari.find((k) => k.ders.kod === kod);
    if (!kayit) return HttpResponse.json({ detail: `${kod} kodlu ders kayıtlı derslerin arasında yok.` }, { status: 404 });
    const body: DersDetayi = {
      kayit,
      degerlendirmeler: degerlendirmeler.filter((d) => d.ders_kaydi_id === kayit.id),
      devam: devamKayitlari.filter((d) => d.ders_kaydi_id === kayit.id),
      devam_ozeti: devamOzeti(kayit.id),
      toplam_hafta: TOPLAM_HAFTA,
      pusula_etkinlikleri: etkinlikler
        .filter((e) => e.ders_id === kayit.ders.id && e.kaynak_sistem === 'PUSULA')
        .sort((a, b) => b.tarih.localeCompare(a.tarih)),
      duyurular: duyurular.filter((d) => d.ders_kodu === kod),
      gecme_kosulu: { aciklama: `Dönem sonu notu en az ${kayit.ders.gecme_notu}`, kaynak: 'Yönetmelik, Madde 22' },
    };
    return HttpResponse.json(body);
  }),

  http.get(url('/notlar'), ({ request }) => (oturum(request) ? HttpResponse.json(degerlendirmeler) : yetkisiz())),
  http.get(url('/devam'), ({ request }) =>
    oturum(request) ? HttpResponse.json(dersKayitlari.map((k) => devamOzeti(k.id))) : yetkisiz(),
  ),

  http.get(url('/etkinlikler'), async ({ request }) => {
    if (!oturum(request)) return yetkisiz();
    await gecikme();
    const q = new URL(request.url).searchParams;
    const bas = dayjs(q.get('baslangic'));
    const bit = dayjs(q.get('bitis'));
    const tur = q.get('tur');
    return HttpResponse.json(
      etkinlikler
        .filter((e) => dayjs(e.tarih).isBetween(bas, bit, null, '[]') && (!tur || e.tur === tur))
        .sort((a, b) => a.tarih.localeCompare(b.tarih)),
    );
  }),

  http.get(url('/akademik-takvim'), async ({ request }) => {
    if (!oturum(request)) return yetkisiz();
    await gecikme();
    const donem = new URL(request.url).searchParams.get('donem');
    if (donem && donem !== DONEM) {
      const gecmis = gecmisDonemler.some((d) => d.donem === donem);
      return gecmis
        ? HttpResponse.json([])
        : HttpResponse.json({ detail: 'Dönem bulunamadı.' }, { status: 404 });
    }
    return HttpResponse.json(akademikTakvim());
  }),
  http.get(url('/transkript'), async ({ request }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'ogrenci') return yasak();
    await gecikme();
    return HttpResponse.json(transkript());
  }),
  http.get(url('/mufredat'), async ({ request }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'ogrenci') return yasak();
    await gecikme();
    return HttpResponse.json(mufredatOzeti());
  }),
  http.get(url('/profil'), async ({ request }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'ogrenci' || !k.ogrenci_no) return yasak();
    await gecikme();
    return HttpResponse.json<Profil>({
      ...profilBilgisi,
      ad_soyad: k.ad_soyad,
      ogrenci_no: k.ogrenci_no,
      e_posta: k.e_posta,
      sinif: k.sinif,
    });
  }),

  http.get(url('/duyurular'), async ({ request }) => {
    if (!oturum(request)) return yetkisiz();
    await gecikme();
    return HttpResponse.json([...duyurular].sort((a, b) => b.tarih.localeCompare(a.tarih)));
  }),
  http.post(url('/duyurular/:id/okundu'), ({ request, params }) => {
    if (!oturum(request)) return yetkisiz();
    const d = duyurular.find((x) => x.id === Number(params.id));
    if (d) d.okundu = true;
    return new HttpResponse(null, { status: 204 });
  }),

  // ----- Araçlar -----
  http.get(url('/araclar/final-gerekli-puan/:kod'), async ({ request, params }) => {
    if (!oturum(request)) return yetkisiz();
    await gecikme();
    const kayit = dersKayitlari.find((k) => k.ders.kod === decodeURIComponent(String(params.kod)));
    if (!kayit) return HttpResponse.json({ detail: 'Ders bulunamadı.' }, { status: 404 });
    return HttpResponse.json(
      finalGerekliHesapla(kayit.ders, degerlendirmeler.filter((d) => d.ders_kaydi_id === kayit.id), sonSenkron.OBS),
    );
  }),

  http.post(url('/araclar/ne-olur/:kod'), async ({ request, params }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'ogrenci') return yasak();
    await gecikme();
    const kayit = dersKayitlari.find((x) => x.ders.kod === decodeURIComponent(String(params.kod)));
    if (!kayit) return HttpResponse.json({ detail: 'Ders bulunamadı.' }, { status: 404 });
    const istek = (await request.json()) as NeOlurIstegi;
    const gecmis = transkript()
      .donemler.flatMap((d) => d.dersler)
      .filter((d) => d.harf_notu && d.kod !== kayit.ders.kod)
      .map((d) => ({ harf: d.harf_notu as string, akts: d.akts ?? d.kredi }));
    const akts = mufredat.find((m) => m.kod === kayit.ders.kod)?.akts ?? kayit.ders.kredi;
    try {
      return HttpResponse.json(
        neOlurHesapla({ ...kayit.ders, akts }, degerlendirmeler.filter((d) => d.ders_kaydi_id === kayit.id), istek, gecmis, sonSenkron.OBS),
      );
    } catch (e) {
      if (e instanceof SenaryoHatasi) return HttpResponse.json({ detail: e.message }, { status: 422 });
      throw e;
    }
  }),

  // ----- Asistan -----
  http.get(url('/asistan/sohbetler'), ({ request }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    return HttpResponse.json([...sohbetler].sort((a, b) => b.son_mesaj.localeCompare(a.son_mesaj)));
  }),
  http.get(url('/asistan/sohbetler/:id/mesajlar'), ({ request, params }) => {
    if (!oturum(request)) return yetkisiz();
    return HttpResponse.json(mesajlar.filter((m) => m.sohbet_id === Number(params.id)));
  }),
  http.post(url('/asistan/mesajlar'), async ({ request }) => {
    if (!oturum(request)) return yetkisiz();
    const baslangic = performance.now();
    const istek = (await request.json()) as SoruIstegi;
    const soru = istek.soru?.trim();
    if (!soru) return HttpResponse.json({ detail: 'Soru boş olamaz.' }, { status: 422 });
    if (soru.length > 1000) return HttpResponse.json({ detail: 'Soru en fazla 1000 karakter olabilir.' }, { status: 422 });
    await delay(import.meta.env.MODE === 'test' ? 0 : 900 + Math.random() * 900);

    let sohbetId = istek.sohbet_id ?? null;
    if (!sohbetId || !sohbetler.some((s) => s.id === sohbetId)) {
      sohbetId = Date.now();
      sohbetler.push({ id: sohbetId, baslik: soru.length > 48 ? `${soru.slice(0, 48)}…` : soru, son_mesaj: new Date().toISOString() });
    }
    const s = sohbetler.find((x) => x.id === sohbetId)!;
    s.son_mesaj = new Date().toISOString();

    const y = yanitUret(soru, istek.ders_kodu);
    const mesaj: SohbetMesaji = {
      id: Date.now() + 1,
      sohbet_id: sohbetId,
      soru,
      ...y,
      geri_bildirim: 0,
      sure_ms: Math.round(performance.now() - baslangic),
      olusturma: new Date().toISOString(),
    };
    mesajlar.push(mesaj);
    return HttpResponse.json(mesaj);
  }),
  http.post(url('/asistan/mesajlar/:id/geri-bildirim'), async ({ request, params }) => {
    if (!oturum(request)) return yetkisiz();
    const { deger } = (await request.json()) as { deger: -1 | 1 };
    const m = mesajlar.find((x) => x.id === Number(params.id));
    if (!m) return HttpResponse.json({ detail: 'Mesaj bulunamadı.' }, { status: 404 });
    m.geri_bildirim = deger;
    return new HttpResponse(null, { status: 204 });
  }),

  // ----- Yönetici (rol kontrolü) -----
  http.get(url('/yonetici/*'), ({ request }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'yonetici') return yasak();
    return undefined; // sonraki eşleşen handler'a geç
  }),
  http.get(url('/yonetici/belgeler'), async () => {
    await gecikme();
    return HttpResponse.json([...belgeler].sort((a, b) => b.yukleme_tarihi.localeCompare(a.yukleme_tarihi)));
  }),
  http.post(url('/yonetici/belgeler'), async ({ request }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'yonetici') return yasak();
    const form = await request.formData();
    const dosya = form.get('dosya');
    const baslik = String(form.get('baslik') ?? '').trim();
    const tur = String(form.get('tur')) as BelgeTur;
    if (!(dosya instanceof File) || !baslik) return HttpResponse.json({ detail: 'Dosya ve başlık zorunlu.' }, { status: 422 });
    await delay(import.meta.env.MODE === 'test' ? 0 : 800);
    const onceki = belgeler.filter((b) => b.baslik === baslik);
    onceki.forEach((b) => (b.aktif_mi = false));
    const yeni: Belge = {
      id: Math.max(...belgeler.map((b) => b.id)) + 1,
      ders_id: null,
      baslik,
      tur,
      surum: onceki.length ? Math.max(...onceki.map((b) => b.surum)) + 1 : 1,
      aktif_mi: true,
      yukleme_tarihi: new Date().toISOString(),
      parca_sayisi: Math.max(1, Math.round(dosya.size / 2500)),
      indeks_durumu: 'isleniyor',
      indeks_hatasi: null,
      dosya_adi: dosya.name,
      boyut_bayt: dosya.size,
    };
    belgeler.push(yeni);
    setTimeout(() => (yeni.indeks_durumu = 'hazir'), 4000);
    return HttpResponse.json(yeni, { status: 201 });
  }),
  http.patch(url('/yonetici/belgeler/:id'), async ({ request, params }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'yonetici') return yasak();
    const b = belgeler.find((x) => x.id === Number(params.id));
    if (!b) return HttpResponse.json({ detail: 'Belge bulunamadı.' }, { status: 404 });
    const { aktif_mi } = (await request.json()) as { aktif_mi: boolean };
    // Sunucuyla aynı: bir sürümü etkinleştirmek aynı başlığın diğer sürümlerini pasife alır
    if (aktif_mi) belgeler.filter((x) => x.baslik === b.baslik && x.id !== b.id).forEach((x) => (x.aktif_mi = false));
    b.aktif_mi = aktif_mi;
    return HttpResponse.json(b);
  }),
  http.post(url('/yonetici/belgeler/yeniden-indeksle'), ({ request }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'yonetici') return yasak();
    const aktif = belgeler.filter((b) => b.aktif_mi && b.indeks_durumu !== 'isleniyor');
    aktif.forEach((b) => (b.indeks_durumu = 'hazir'));
    return HttpResponse.json({ sirada: aktif.length }, { status: 202 });
  }),
  http.get(url('/yonetici/belgeler/:id/parcalar'), ({ request, params }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'yonetici') return yasak();
    const b = belgeler.find((x) => x.id === Number(params.id));
    if (!b) return HttpResponse.json({ detail: 'Belge bulunamadı.' }, { status: 404 });
    // Sahte serviste parça metni yok; madde numaralı örnek önizleme üretilir
    return HttpResponse.json(
      Array.from({ length: b.parca_sayisi }, (_, i) => ({
        sira: i + 1,
        madde: b.tur === 'duyuru' ? null : `Madde ${i + 1}`,
        sayfa: b.dosya_adi.endsWith('.pdf') ? String(Math.floor(i / 3) + 1) : null,
        kelime_sayisi: 280 + ((i * 37) % 180),
        onizleme: `${b.tur === 'duyuru' ? '' : `MADDE ${i + 1} – `}${b.baslik} kapsamındaki ${i + 1}. bölüm. Bu metin sahte veri servisinin ürettiği örnek bir önizlemedir; gerçek sunucuda parçanın ilk 300 karakteri gösterilir.`,
        gomulu_mu: b.indeks_durumu === 'hazir',
      })),
    );
  }),
  http.post(url('/yonetici/belgeler/:id/yeniden-indeksle'), ({ request, params }) => {
    const k = oturum(request);
    if (!k) return yetkisiz();
    if (k.rol !== 'yonetici') return yasak();
    const b = belgeler.find((x) => x.id === Number(params.id));
    if (!b) return HttpResponse.json({ detail: 'Belge bulunamadı.' }, { status: 404 });
    if (b.indeks_durumu === 'isleniyor') {
      return HttpResponse.json({ detail: 'Bu belge zaten işleniyor.' }, { status: 409 });
    }
    b.indeks_durumu = 'hazir';
    return HttpResponse.json(b, { status: 202 });
  }),
  http.get(url('/yonetici/cevaplanamayan'), () => HttpResponse.json(cevaplanamayanlar)),
  http.patch(url('/yonetici/cevaplanamayan/:id'), async ({ request, params }) => {
    const k = oturum(request);
    if (!k || k.rol !== 'yonetici') return yasak();
    const c = cevaplanamayanlar.find((x) => x.id === Number(params.id));
    if (!c) return HttpResponse.json({ detail: 'Kayıt bulunamadı.' }, { status: 404 });
    const govde = (await request.json().catch(() => ({}))) as { cozuldu?: boolean };
    c.cozuldu = govde.cozuldu ?? true;
    return HttpResponse.json(c);
  }),
  http.get(url('/yonetici/istatistik'), () => {
    const gunluk = Array.from({ length: 14 }, (_, i) => {
      const t = dayjs().subtract(13 - i, 'day');
      const hafta_ici = t.isoWeekday() <= 5;
      return {
        tarih: t.format('YYYY-MM-DD'),
        soru: Math.round((hafta_ici ? 140 : 55) + Math.sin(i) * 25 + i * 4),
        ortalama_sure_ms: Math.round(2900 + Math.cos(i * 1.3) * 500),
      };
    });
    const canli = mesajlar.length;
    const body: YoneticiIstatistik = {
      toplam_soru: gunluk.reduce((t, g) => t + g.soru, 0) + canli,
      ortalama_sure_ms: 3120,
      p95_sure_ms: 6480,
      olumlu_oran: 0.84,
      bulunamadi_oran: 0.07,
      niyet_dagilimi: [
        { niyet: 'belge', sayi: 612 },
        { niyet: 'kisisel', sayi: 744 },
        { niyet: 'karma', sayi: 158 },
        { niyet: 'bulunamadi', sayi: 112 },
      ],
      gunluk,
    };
    return HttpResponse.json(body);
  }),
  http.get(url('/yonetici/senkron-loglari'), () =>
    HttpResponse.json([...senkronLoglari].sort((a, b) => b.baslangic.localeCompare(a.baslangic))),
  ),
  http.post(url('/yonetici/senkron/:sistem'), async ({ request, params }) => {
    const k = oturum(request);
    if (!k || k.rol !== 'yonetici') return yasak();
    const sistem = String(params.sistem) as KaynakSistem;
    await delay(import.meta.env.MODE === 'test' ? 0 : 1200);
    const simdi = new Date().toISOString();
    sonSenkron[sistem] = simdi;
    const log = { id: Date.now(), kaynak_sistem: sistem, baslangic: dayjs().subtract(1, 'second').toISOString(), bitis: simdi, durum: 'basarili' as const, hata: null };
    senkronLoglari.push(log);
    return HttpResponse.json(log);
  }),
];
