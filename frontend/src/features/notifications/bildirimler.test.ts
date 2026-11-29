import dayjs from '@/lib/dayjs';
import { describe, expect, it } from 'vitest';
import { bildirimleriUret } from './bildirimUret';
import { erteleSecenekleri, etkinlikSecenekleri, ozelZamanHatasi } from './zamanSecenekleri';
import { VARSAYILAN_KURALLAR, devamDilimi, esikleriTuret, hatirlatmaZamani, sessizMi, ufukGun, type Kurallar } from './kurallar';import { VARSAYILAN_ESIKLER, devamSeviyesi } from '@/app/ayarlar';
import type { DevamOzeti, Duyuru, Etkinlik } from '@/api/types';

const simdi = dayjs('2026-11-26T10:00:00');
const senkron = '2026-11-26T09:30:00.000Z';

const etk = (id: number, tur: Etkinlik['tur'], gun: number, baslik = `Etkinlik ${id}`): Etkinlik => ({
  id,
  ders_id: 1,
  ders_kodu: 'MAT301',
  tur,
  baslik,
  aciklama: null,
  tarih: simdi.add(gun, 'day').hour(14).toISOString(),
  yer: 'C-105',
  sure_dk: 90,
  sinav_turu: tur === 'sinav' ? 'vize' : null,
  kaynak_sistem: tur === 'sinav' ? 'PSG' : 'PUSULA',
  son_senkron: senkron,
});

const devam = (id: number, kullanilan: number, sinir = 4): DevamOzeti => ({
  ders_kaydi_id: id,
  ders_kodu: `BİL30${id}`,
  ders_adi: `Ders ${id}`,
  kullanilan,
  sinir,
  kaynak_sistem: 'OBS',
  son_senkron: senkron,
});

describe('bildirimleriUret (eşikler: sınav 14 gün, ödev 5 gün, devam 2 hak)', () => {
  it('sınavı 14 gün, ödevi 5 gün önceden uyarır; daha uzaktakileri ve geçmişi atlar', () => {
    const liste = bildirimleriUret({
      etkinlikler: [etk(1, 'sinav', 14), etk(2, 'sinav', 15), etk(3, 'odev', 5), etk(4, 'odev', 6), etk(5, 'sinav', -1), etk(6, 'materyal', 1)],
      esikler: VARSAYILAN_ESIKLER,
      simdi,
    });
    expect(liste.map((b) => b.id)).toEqual(['odev-3', 'sinav-1']);
  });

  it('önem kalan güne göre belirlenir ve kritik olanlar önce gelir', () => {
    const liste = bildirimleriUret({ etkinlikler: [etk(1, 'sinav', 10), etk(2, 'sinav', 1), etk(3, 'odev', 3)], esikler: VARSAYILAN_ESIKLER, simdi });
    expect(liste.map((b) => [b.id, b.onem])).toEqual([
      ['sinav-2', 'kritik'],
      ['odev-3', 'uyari'],
      ['sinav-1', 'bilgi'],
    ]);
    expect(liste[0]!.aciklama).toContain('Sınav yarın');
    expect(liste[0]!.hedef).toBe('/derslerim/MAT301');
  });

  it('devamda 2 hak kalınca uyarı, 0 kalınca kritik verir; hesap sunucudan gelen sayılarla yapılır', () => {
    const liste = bildirimleriUret({ devam: [devam(1, 1), devam(2, 2), devam(3, 3), devam(4, 4)], esikler: VARSAYILAN_ESIKLER, simdi });
    expect(liste.map((b) => [b.id, b.onem])).toEqual([
      ['devam-4', 'kritik'],
      ['devam-2', 'uyari'],
      ['devam-3', 'uyari'],
    ]);
    expect(liste[0]!.baslik).toContain('devam hakkın doldu');
    expect(liste[1]!.baslik).toContain('2 devam hakkın kaldı');
  });

  it('imza değişince kapatılan bildirim yeniden görünebilir', () => {
    const once = bildirimleriUret({ devam: [devam(1, 2)], esikler: VARSAYILAN_ESIKLER, simdi })[0]!;
    const sonra = bildirimleriUret({ devam: [devam(1, 3)], esikler: VARSAYILAN_ESIKLER, simdi })[0]!;
    expect(once.id).toBe(sonra.id);
    expect(once.imza).not.toBe(sonra.imza);
  });

  it('okunmamış duyuruları ve hatalı senkronu bildirir', () => {
    const duyuru: Duyuru = { id: 9, baslik: 'Salon değişti', ozet: '', yayinlayan: 'PSG', tarih: senkron, ders_kodu: null, kategori: 'sinav', okundu: false, kaynak_sistem: 'PSG', son_senkron: senkron };
    const liste = bildirimleriUret({
      duyurular: [duyuru, { ...duyuru, id: 10, okundu: true }],
      senkron: [{ kaynak_sistem: 'PUSULA', son_basarili: senkron, durum: 'hatali' }, { kaynak_sistem: 'OBS', son_basarili: senkron, durum: 'basarili' }],
      esikler: VARSAYILAN_ESIKLER,
      simdi,
    });
    expect(liste.map((b) => b.id)).toEqual(['senkron-PUSULA', 'duyuru-9']);
  });
});

describe('devamSeviyesi', () => {
  it('eşik 2 iken: 3 yolunda, 2 ve 1 sınırda, 0 doldu', () => {
    expect([3, 2, 1, 0, -1].map((k) => devamSeviyesi(k, 2))).toEqual(['yolunda', 'sinirda', 'sinirda', 'doldu', 'doldu']);
  });
});

describe('Sonra hatırlat seçenekleri', () => {
  it('hazır seçenekler: geçmişte kalanlar gizlenir, sıralıdır', () => {
    const l = erteleSecenekleri(simdi); // Perşembe 10.00
    const z = Object.fromEntries(l.map((x) => [x.id, x.zaman.format('YYYY-MM-DD HH:mm')]));
    expect(z['15dk']).toBe('2026-11-26 10:15');
    expect(z['aksam']).toBe('2026-11-26 20:00');
    expect(z['yarin']).toBe('2026-11-27 09:00');
    expect(z['haftasonu']).toBe('2026-11-28 10:00');
    expect(z['gelecekHafta']).toBe('2026-11-30 09:00');
    expect(l.map((x) => x.zaman.valueOf())).toEqual([...l.map((x) => x.zaman.valueOf())].sort((a, b) => a - b));
    // Akşam 21.00'de "bu akşam" seçeneği çıkmaz
    expect(erteleSecenekleri(dayjs('2026-11-26T21:00:00')).some((x) => x.id === 'aksam')).toBe(false);
  });

  it('sınav/ödevde etkinlikten sonraya düşen seçenekler gizlenir, etkinliğe göre seçenekler eklenir', () => {
    const sinav = dayjs('2026-11-28T10:00:00');
    const ids = erteleSecenekleri(simdi, sinav).map((x) => x.id);
    expect(ids).toContain('once1g');
    expect(ids).toContain('once1s');
    expect(ids).not.toContain('haftasonu');
    expect(ids).not.toContain('gelecekHafta');
    expect(etkinlikSecenekleri(sinav, simdi).every((x) => x.zaman.isBefore(sinav) && x.zaman.isAfter(simdi))).toBe(true);
  });

  it('özel zaman dakikaya kadar seçilir; geçmiş ve etkinlik sonrası reddedilir', () => {
    expect(ozelZamanHatasi('2026-11-27', '08:45', simdi)).toBeNull();
    expect(ozelZamanHatasi('2026-11-26', '09:59', simdi)).toBe('Gelecekte bir zaman seç.');
    expect(ozelZamanHatasi('2026-11-28', '09:00', simdi, dayjs('2026-11-27T10:00:00'))).toBe('Hatırlatma etkinlikten önce olmalı.');
  });
});

describe('hatırlatma kuralları (Google Takvim tarzı)', () => {
  const k: Kurallar = VARSAYILAN_KURALLAR;

  it('gün biriminde saat uygulanır; dakika/saat doğrudan çıkarılır', () => {
    const e = dayjs('2026-12-03T10:00:00');
    expect(hatirlatmaZamani(e, { id: 'a', miktar: 1, birim: 'gun', saat: '20:00' }).format('YYYY-MM-DD HH:mm')).toBe('2026-12-02 20:00');
    expect(hatirlatmaZamani(e, { id: 'b', miktar: 2, birim: 'hafta', saat: '09:00' }).format('YYYY-MM-DD HH:mm')).toBe('2026-11-19 09:00');
    expect(hatirlatmaZamani(e, { id: 'c', miktar: 90, birim: 'dakika' }).format('HH:mm')).toBe('08:30');
  });

  it('bildirim ilk hatırlatma zamanı gelince başlar; her yeni hatırlatmada imza değişir', () => {
    const sinav = etk(1, 'sinav', 1); // yarın
    const liste = (an: string) => bildirimleriUret({ etkinlikler: [sinav], esikler: VARSAYILAN_ESIKLER, kurallar: k, simdi: dayjs(an) });
    const sabah = liste('2026-11-26T10:00:00')[0]!;
    const aksam = liste('2026-11-26T20:30:00')[0]!;
    expect(sabah.imza).not.toBe(aksam.imza);
    // Kural kapalıysa bildirim yok
    expect(bildirimleriUret({ etkinlikler: [sinav], esikler: VARSAYILAN_ESIKLER, kurallar: { ...k, sinav: { ...k.sinav, acik: false } }, simdi })).toHaveLength(0);
  });

  it('derse özel kural genel kuralın yerine geçer; kullanıcının eklediği hatırlatma da sayılır', () => {
    const uzak = etk(2, 'sinav', 20); // 20 gün sonra: genel kuralda (14 gün) henüz yok
    expect(bildirimleriUret({ etkinlikler: [uzak], esikler: VARSAYILAN_ESIKLER, kurallar: k, simdi })).toHaveLength(0);
    const ozel: Kurallar = { ...k, dersOzel: [{ id: 'x', ders_kodu: uzak.ders_kodu!, tur: 'sinav', hatirlatmalar: [{ id: 'y', miktar: 3, birim: 'hafta', saat: '09:00' }] }] };
    expect(bildirimleriUret({ etkinlikler: [uzak], esikler: VARSAYILAN_ESIKLER, kurallar: ozel, simdi })).toHaveLength(1);
    expect(bildirimleriUret({ etkinlikler: [uzak], esikler: VARSAYILAN_ESIKLER, kurallar: k, simdi, ozelHatirlatmalar: { 'sinav-2': [simdi.subtract(1, 'minute').valueOf()] } })).toHaveLength(1);
  });

  it('devam: birden fazla eşik ve yineleme dilimi imzayı değiştirir', () => {
    const d = devam(1, 3); // 1 hak kaldı
    const gunluk: Kurallar = { ...k, devam: { ...k.devam, tekrar: 'gunde', gundeKac: 2 } };
    const sabah = bildirimleriUret({ devam: [d], esikler: VARSAYILAN_ESIKLER, kurallar: gunluk, simdi: dayjs('2026-11-26T10:00:00') })[0]!;
    const aksam = bildirimleriUret({ devam: [d], esikler: VARSAYILAN_ESIKLER, kurallar: gunluk, simdi: dayjs('2026-11-26T18:30:00') })[0]!;
    expect(sabah.imza).not.toBe(aksam.imza);
    expect(devamDilimi({ ...k.devam, tekrar: 'dersGunu' }, dayjs('2026-11-26T07:00:00'), [4])).toBe('2026-11-19');
    expect(devamDilimi({ ...k.devam, tekrar: 'dersGunu' }, dayjs('2026-11-26T08:30:00'), [4])).toBe('2026-11-26');
  });

  it('sessiz saatler gece yarısını aşar; eşikler ve sorgu ufku kurallardan türetilir', () => {
    expect(sessizMi(k.sessiz, dayjs('2026-11-26T23:30:00'))).toBe(true);
    expect(sessizMi(k.sessiz, dayjs('2026-11-26T07:59:00'))).toBe(true);
    expect(sessizMi(k.sessiz, dayjs('2026-11-26T08:00:00'))).toBe(false);
    expect(esikleriTuret(k)).toEqual(VARSAYILAN_ESIKLER);
    expect(ufukGun(k)).toBe(14);
  });
});
