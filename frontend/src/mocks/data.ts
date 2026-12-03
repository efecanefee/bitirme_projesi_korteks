/**
 * Sahte veri servisi (rapor B2 yaklaşımı). Gerçek OBS/Pusula/PSG erişimi gelene kadar
 * adaptörlerle aynı şekle sahip, gerçekçi ama tamamen sentetik veri üretir.
 * Tarihler "bugün"e göre göreli üretilir; demo her gün canlı görünür.
 * İçerikteki kişi adları kurgusaldır.
 */
import dayjs from '@/lib/dayjs';
import type {
  AkademikTakvimOlayi,
  MufredatDersi,
  Belge,
  CevaplanamayanSoru,
  DersKaydi,
  Degerlendirme,
  Devamsizlik,
  Duyuru,
  Etkinlik,
  KaynakSistem,
  Kullanici,
  Profil,
  SenkronLog,
  SinavTuru,
  Sohbet,
  SohbetMesaji,
} from '@/api/types';

const bugun = () => dayjs();
export const AKTIF_HAFTA = 9;
export const TOPLAM_HAFTA = 14;
export const DONEM = '2026–2027 Güz';

/** Dönemin 1. haftasının pazartesisi, aktif haftaya göre geriye hesaplanır. */
export const donemBaslangici = () =>
  bugun().startOf('isoWeek').subtract(AKTIF_HAFTA - 1, 'week');

export const sonSenkron: Record<KaynakSistem, string> = {
  OBS: bugun().subtract(23, 'minute').toISOString(),
  PUSULA: bugun().subtract(26, 'minute').toISOString(),
  PSG: bugun().subtract(88, 'minute').toISOString(),
};

// ---------- Kullanıcılar ----------

export const kullanicilar: (Kullanici & { sifre: string })[] = [
  {
    id: 1,
    ogrenci_no: '2303022001',
    ad_soyad: 'Deniz Yılmaz',
    e_posta: 'deniz.yilmaz@ogr.beykent.edu.tr',
    rol: 'ogrenci',
    bolum: 'Bilgisayar Müh.',
    sinif: 3,
    riza: null,
    sifre: 'korteks123',
  },
  {
    id: 2,
    ogrenci_no: null,
    ad_soyad: 'Sistem Yöneticisi',
    e_posta: 'yonetici@beykent.edu.tr',
    rol: 'yonetici',
    bolum: null,
    sinif: null,
    riza: null,
    sifre: 'yonetici123',
  },
];

// ---------- Dersler ----------

const ders = (
  id: number,
  kod: string,
  ad: string,
  kredi: number,
  ogretim_elemani: string,
): DersKaydi['ders'] => ({
  id,
  kod,
  ad,
  kredi,
  donem: DONEM,
  ogretim_elemani,
  devam_siniri: 4,
  gecme_notu: 60,
  final_alt_siniri: null,
});

export const dersKayitlari: DersKaydi[] = [
  {
    id: 11,
    ders: ders(1, 'BİL301', 'Algoritma Analizi', 4, 'Prof. Dr. Murat Şen'),
    durum: 'devam',
    harf_notu: null,
    program: [{ gun: 1, baslangic: '10:00', bitis: '11:50', yer: 'Ayazağa D-301', kaynak_sistem: 'OBS' }],
  },
  {
    id: 12,
    ders: ders(2, 'BİL303', 'Veritabanı Sistemleri', 4, 'Dr. Öğr. Üyesi Elif Arslan'),
    durum: 'devam',
    harf_notu: null,
    program: [{ gun: 3, baslangic: '09:00', bitis: '10:50', yer: 'Ayazağa B-204', kaynak_sistem: 'OBS' }],
  },
  {
    id: 13,
    ders: ders(3, 'BİL305', 'İşletim Sistemleri', 4, 'Doç. Dr. Kerem Öz'),
    durum: 'devam',
    harf_notu: null,
    program: [{ gun: 3, baslangic: '11:00', bitis: '12:50', yer: 'Sanal sınıf', kaynak_sistem: 'PUSULA' }],
  },
  {
    id: 14,
    ders: ders(4, 'BİL307', 'Yazılım Mühendisliği', 3, 'Dr. Öğr. Üyesi Can Demir'),
    durum: 'devam',
    harf_notu: null,
    program: [
      { gun: 3, baslangic: '14:00', bitis: '15:50', yer: 'Ayazağa A-112', kaynak_sistem: 'OBS' },
      { gun: 4, baslangic: '09:00', bitis: '09:50', yer: 'Ayazağa A-112', kaynak_sistem: 'OBS' },
    ],
  },
  {
    id: 15,
    ders: { ...ders(5, 'MAT301', 'Olasılık ve İstatistik', 3, 'Dr. Öğr. Üyesi Selin Aydın') },
    durum: 'devam',
    harf_notu: null,
    program: [{ gun: 2, baslangic: '13:00', bitis: '14:50', yer: 'Ayazağa C-105', kaynak_sistem: 'OBS' }],
  },
];

// ---------- Değerlendirmeler (OBS) ----------

let degId = 100;
const deg = (
  ders_kaydi_id: number,
  tur: Degerlendirme['tur'],
  baslik: string,
  agirlik: number,
  puan: number | null,
  tarih: dayjs.Dayjs | null,
  kaynak: KaynakSistem = 'OBS',
): Degerlendirme => ({
  id: ++degId,
  ders_kaydi_id,
  tur,
  baslik,
  agirlik,
  puan,
  tarih: tarih ? tarih.toISOString() : null,
  kaynak_sistem: kaynak,
  son_senkron: sonSenkron[kaynak],
});

const g = (gun: number, saat = '10:00') => {
  const [h, m] = saat.split(':').map(Number);
  return bugun().startOf('day').add(gun, 'day').hour(h ?? 0).minute(m ?? 0);
};

export const degerlendirmeler: Degerlendirme[] = [
  deg(11, 'vize', 'Ara sınav', 0.3, null, g(1, '10:00')),
  deg(11, 'odev', 'Ödev 1', 0.2, 85, g(-12, '23:59')),
  deg(11, 'final', 'Final sınavı', 0.5, null, null),
  deg(12, 'vize', 'Ara sınav', 0.3, 64, g(-8, '09:00')),
  deg(12, 'odev', 'Ödev 1', 0.1, 82, g(-15, '23:59')),
  deg(12, 'odev', 'ER diyagramı ödevi', 0.1, null, g(3, '23:59')),
  deg(12, 'final', 'Final sınavı', 0.5, null, null),
  deg(13, 'vize', 'Ara sınav', 0.4, 55, g(-6, '13:00')),
  deg(13, 'final', 'Final sınavı', 0.6, null, null),
  deg(14, 'vize', 'Ara sınav', 0.3, 78, g(-9, '14:00')),
  deg(14, 'odev', 'Dönem projesi', 0.3, null, g(20, '23:59')),
  deg(14, 'final', 'Final sınavı', 0.4, null, null),
  deg(15, 'vize', 'Ara sınav', 0.4, 48, g(-8, '13:00')),
  deg(15, 'final', 'Final sınavı', 0.6, null, null),
];

// ---------- Devam (OBS) ----------

const yoklamaDeseni: Record<number, number[]> = {
  11: [4],
  12: [2, 6],
  13: [],
  14: [5],
  15: [3, 5, 7],
};

export const devamKayitlari: Devamsizlik[] = dersKayitlari.flatMap((k) => {
  const gun = k.program[0]?.gun ?? 1;
  return Array.from({ length: AKTIF_HAFTA - 1 }, (_, i) => {
    const hafta = i + 1;
    return {
      id: k.id * 100 + hafta,
      ders_kaydi_id: k.id,
      hafta,
      tarih: donemBaslangici().add(i, 'week').isoWeekday(gun).format('YYYY-MM-DD'),
      durum: (yoklamaDeseni[k.id] ?? []).includes(hafta) ? ('katilmadi' as const) : ('katildi' as const),
      kaynak_sistem: 'OBS' as const,
      son_senkron: sonSenkron.OBS,
    };
  });
});

// ---------- Etkinlikler (PSG sınavları, Pusula ödev/materyal) ----------

let etkId = 500;
const etk = (
  e: Omit<
    Etkinlik,
    'id' | 'son_senkron' | 'tarih' | 'aciklama' | 'yer' | 'sure_dk' | 'sinav_turu'
  > & {
    tarih: dayjs.Dayjs;
    aciklama?: string | null;
    yer?: string | null;
    sure_dk?: number | null;
    sinav_turu?: SinavTuru | null;
  },
): Etkinlik => ({
  aciklama: null,
  yer: null,
  sure_dk: null,
  sinav_turu: null,
  ...e,
  id: ++etkId,
  tarih: e.tarih.toISOString(),
  son_senkron: sonSenkron[e.kaynak_sistem],
});

export const etkinlikler: Etkinlik[] = [
  etk({ ders_id: 1, ders_kodu: 'BİL301', tur: 'sinav', baslik: 'Algoritma Analizi ara sınavı', tarih: g(1, '10:00'), yer: 'Ayazağa D-301', sure_dk: 75, sinav_turu: 'vize', kaynak_sistem: 'PSG' }),
  etk({ ders_id: 2, ders_kodu: 'BİL303', tur: 'odev', baslik: 'ER diyagramı ödevi teslimi', tarih: g(3, '23:59'), yer: 'PDF yükleme', kaynak_sistem: 'PUSULA' }),
  etk({ ders_id: 5, ders_kodu: 'MAT301', tur: 'odev', baslik: 'Problem seti 3', tarih: g(5, '23:59'), yer: 'Pusula ödev alanı', kaynak_sistem: 'PUSULA' }),
  etk({ ders_id: 4, ders_kodu: 'BİL307', tur: 'sinav', baslik: 'Yazılım Mühendisliği kısa sınavı', tarih: g(6, '14:00'), yer: 'Ayazağa A-112', sure_dk: 30, sinav_turu: 'kisa_sinav', kaynak_sistem: 'PSG' }),
  etk({ ders_id: 3, ders_kodu: 'BİL305', tur: 'odev', baslik: 'Süreç zamanlama simülasyonu', tarih: g(10, '23:59'), yer: 'Kod + rapor', kaynak_sistem: 'PUSULA' }),
  etk({ ders_id: 4, ders_kodu: 'BİL307', tur: 'odev', baslik: 'Dönem projesi teslimi', tarih: g(20, '23:59'), yer: 'GitHub bağlantısı', kaynak_sistem: 'PUSULA' }),
  etk({ ders_id: 2, ders_kodu: 'BİL303', tur: 'sinav', baslik: 'Veritabanı Sistemleri ara sınavı', tarih: g(-8, '09:00'), yer: 'Ayazağa B-204', sure_dk: 90, sinav_turu: 'vize', kaynak_sistem: 'PSG' }),
  etk({ ders_id: 5, ders_kodu: 'MAT301', tur: 'sinav', baslik: 'Olasılık ve İstatistik ara sınavı', tarih: g(-8, '13:00'), yer: 'Ayazağa C-105', sure_dk: 90, sinav_turu: 'vize', kaynak_sistem: 'PSG' }),
  etk({ ders_id: 5, ders_kodu: 'MAT301', tur: 'materyal', baslik: `Hafta ${AKTIF_HAFTA - 1} ders notları.pdf`, tarih: g(-4, '16:20'), kaynak_sistem: 'PUSULA' }),
  etk({ ders_id: 5, ders_kodu: 'MAT301', tur: 'sanal_sinif', baslik: `Sanal sınıf kaydı · Hafta ${AKTIF_HAFTA - 2}`, aciklama: '96 dk · İzlenmedi', tarih: g(-9, '13:00'), kaynak_sistem: 'PUSULA' }),
  etk({ ders_id: 3, ders_kodu: 'BİL305', tur: 'sanal_sinif', baslik: `Sanal sınıf kaydı · Hafta ${AKTIF_HAFTA - 1}`, aciklama: '104 dk · İzlendi', tarih: g(-7, '11:00'), kaynak_sistem: 'PUSULA' }),
  etk({ ders_id: 2, ders_kodu: 'BİL303', tur: 'materyal', baslik: 'Normalizasyon sunumu.pdf', tarih: g(-2, '10:00'), kaynak_sistem: 'PUSULA' }),
  etk({ ders_id: 1, ders_kodu: 'BİL301', tur: 'materyal', baslik: 'Dinamik programlama örnekleri.pdf', tarih: g(-3, '12:00'), kaynak_sistem: 'PUSULA' }),
];

// ---------- Müfredat ve transkript (OBS; sunucudaki sentetik veriyle aynı) ----------

/** Bilgisayar Mühendisliği 8 yarıyıllık ders planı (240 AKTS). */
export const mufredat: (Omit<MufredatDersi, 'durum' | 'harf_notu'> & { yariyil: number })[] = [
  { yariyil: 1, kod: 'BİL101', ad: 'Bilgisayar Mühendisliğine Giriş', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 1, kod: 'BİL103', ad: 'Algoritma ve Programlama I', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 1, kod: 'MAT101', ad: 'Matematik I (Calculus I)', tur: 'zorunlu', teorik: 4, uygulama: 0, kredi: 4, akts: 6 },
  { yariyil: 1, kod: 'FİZ101', ad: 'Fizik I', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 1, kod: 'TÜR101', ad: 'Türk Dili I', tur: 'zorunlu', teorik: 2, uygulama: 0, kredi: 2, akts: 2 },
  { yariyil: 1, kod: 'İNG101', ad: 'İngilizce I', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 2, kod: 'BİL102', ad: 'Algoritma ve Programlama II (OOP)', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 2, kod: 'BİL104', ad: 'Ayrık Matematik', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 2, kod: 'MAT102', ad: 'Matematik II (Calculus II)', tur: 'zorunlu', teorik: 4, uygulama: 0, kredi: 4, akts: 6 },
  { yariyil: 2, kod: 'FİZ102', ad: 'Fizik II', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 2, kod: 'MAT104', ad: 'Lineer Cebir', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 2, kod: 'TÜR102', ad: 'Türk Dili II', tur: 'zorunlu', teorik: 2, uygulama: 0, kredi: 2, akts: 2 },
  { yariyil: 3, kod: 'BİL201', ad: 'Veri Yapıları', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 3, kod: 'BİL203', ad: 'Sayısal Tasarım ve Mantık Devreleri', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 3, kod: 'BİL205', ad: 'Nesneye Yönelik Programlama', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 6 },
  { yariyil: 3, kod: 'MAT201', ad: 'Diferansiyel Denklemler', tur: 'zorunlu', teorik: 4, uygulama: 0, kredi: 4, akts: 6 },
  { yariyil: 3, kod: 'ATA201', ad: 'Atatürk İlkeleri ve İnkılap Tarihi I', tur: 'zorunlu', teorik: 2, uygulama: 0, kredi: 2, akts: 2 },
  { yariyil: 3, kod: 'SEÇ201', ad: 'Web Teknolojilerine Giriş', tur: 'secmeli', teorik: 3, uygulama: 0, kredi: 3, akts: 4 },
  { yariyil: 4, kod: 'BİL202', ad: 'Bilgisayar Mimarisi ve Organizasyonu', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 4, kod: 'BİL204', ad: 'Biçimsel Diller ve Otomata Teorisi', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 6 },
  { yariyil: 4, kod: 'BİL206', ad: 'Programlama Dilleri Prensipleri', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 6 },
  { yariyil: 4, kod: 'BİL208', ad: 'Sayısal Yöntemler', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 4, kod: 'ATA202', ad: 'Atatürk İlkeleri ve İnkılap Tarihi II', tur: 'zorunlu', teorik: 2, uygulama: 0, kredi: 2, akts: 2 },
  { yariyil: 4, kod: 'SEÇ202', ad: 'Kullanıcı Arayüzü Tasarımı', tur: 'secmeli', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 5, kod: 'BİL301', ad: 'Algoritma Analizi', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 5, kod: 'BİL303', ad: 'Veritabanı Sistemleri', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 5, kod: 'BİL305', ad: 'İşletim Sistemleri', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 5, kod: 'BİL307', ad: 'Yazılım Mühendisliği', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 6 },
  { yariyil: 5, kod: 'MAT301', ad: 'Olasılık ve İstatistik', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 6 },
  { yariyil: 6, kod: 'BİL302', ad: 'Bilgisayar Ağları', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 6, kod: 'BİL304', ad: 'Yapay Zekâ ve Makine Öğrenmesi', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 6, kod: 'BİL306', ad: 'Mikroişlemciler ve Gömülü Sistemler', tur: 'zorunlu', teorik: 3, uygulama: 2, kredi: 4, akts: 6 },
  { yariyil: 6, kod: 'BİL308', ad: 'Bilgi Güvenliği ve Kriptografi', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 6 },
  { yariyil: 6, kod: 'SEÇ302', ad: 'Bulut Bilişim Mimarileri', tur: 'secmeli', teorik: 3, uygulama: 0, kredi: 3, akts: 6 },
  { yariyil: 7, kod: 'BİL401', ad: 'Tasarım Projesi (Bitirme Öncesi)', tur: 'zorunlu', teorik: 1, uygulama: 4, kredi: 3, akts: 8 },
  { yariyil: 7, kod: 'BİL403', ad: 'Derleyici Tasarımı', tur: 'zorunlu', teorik: 3, uygulama: 0, kredi: 3, akts: 6 },
  { yariyil: 7, kod: 'BİL405', ad: 'Yazılım Kalite Güvencesi ve Testi', tur: 'secmeli', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 7, kod: 'BİL407', ad: 'Doğal Dil İşleme ve Büyük Dil Modelleri', tur: 'secmeli', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 7, kod: 'STJ401', ad: 'Yaz Stajı I (20 İş Günü)', tur: 'zorunlu', teorik: 0, uygulama: 0, kredi: 0, akts: 6 },
  { yariyil: 8, kod: 'BİL402', ad: 'Bitirme Projesi', tur: 'zorunlu', teorik: 1, uygulama: 6, kredi: 4, akts: 10 },
  { yariyil: 8, kod: 'BİL404', ad: 'Mühendislik Etiği ve Hukuku', tur: 'zorunlu', teorik: 2, uygulama: 0, kredi: 2, akts: 4 },
  { yariyil: 8, kod: 'SEÇ402', ad: 'Dağıtık Sistemler', tur: 'secmeli', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 8, kod: 'SEÇ404', ad: 'Derin Öğrenme Uygulamaları', tur: 'secmeli', teorik: 3, uygulama: 0, kredi: 3, akts: 5 },
  { yariyil: 8, kod: 'STJ402', ad: 'Yaz Stajı II (20 İş Günü)', tur: 'zorunlu', teorik: 0, uygulama: 0, kredi: 0, akts: 6 },
];

/** Tamamlanan dönemler (1–4. yarıyıl) ve harf notları; aktif dönem `dersKayitlari`'ndan gelir. */
export const gecmisDonemler: { donem: string; yariyil: number }[] = [
  { donem: '2024–2025 Güz', yariyil: 1 },
  { donem: '2024–2025 Bahar', yariyil: 2 },
  { donem: '2025–2026 Güz', yariyil: 3 },
  { donem: '2025–2026 Bahar', yariyil: 4 },
];

export const gecmisHarfler: Record<string, string> = {
  'BİL101': 'AA',
  'BİL103': 'BA',
  'MAT101': 'CB',
  'FİZ101': 'BB',
  'TÜR101': 'AA',
  'İNG101': 'CC',
  'BİL102': 'AA',
  'BİL104': 'BA',
  'MAT102': 'BB',
  'FİZ102': 'CB',
  'MAT104': 'BB',
  'TÜR102': 'AA',
  'BİL201': 'BA',
  'BİL203': 'BB',
  'BİL205': 'AA',
  'MAT201': 'CC',
  'ATA201': 'AA',
  'SEÇ201': 'BB',
  'BİL202': 'BB',
  'BİL204': 'BA',
  'BİL206': 'BB',
  'BİL208': 'CB',
  'ATA202': 'AA',
  'SEÇ202': 'AA',
};

// ---------- Akademik takvim (OBS, FG-02) ----------

const tg = (tarih: string) => tarih; // ISO tarih (YYYY-MM-DD)
let takvimId = 700;
const takvim = (
  tur: AkademikTakvimOlayi['tur'],
  baslik: string,
  baslangic: string,
  bitis = baslangic,
): AkademikTakvimOlayi => ({
  id: ++takvimId,
  donem: DONEM,
  tur,
  baslik,
  baslangic: tg(baslangic),
  bitis: tg(bitis),
  kaynak_sistem: 'OBS',
  son_senkron: sonSenkron.OBS,
});

/** Tarihler dönem başına göre hesaplanır, böylece demo her zaman "dönem ortası"nda açılır. */
export const akademikTakvim = (): AkademikTakvimOlayi[] => {
  const b = donemBaslangici();
  const t = (hafta: number, gun = 0) =>
    b
      .add(hafta - 1, 'week')
      .add(gun, 'day')
      .format('YYYY-MM-DD');
  takvimId = 700;
  return [
    takvim('ders_kaydi', 'Ders kaydı', t(0, 0), t(0, 4)),
    takvim('ders_baslangic', 'Derslerin başlaması', t(1)),
    takvim('ekle_birak', 'Ekle-bırak', t(2, 0), t(2, 4)),
    takvim('tatil', 'Cumhuriyet Bayramı', t(6, 2)),
    takvim('ara_sinav', 'Ara sınav haftası', t(8, 0), t(9, 4)),
    takvim('mazeret', 'Ara sınav mazeret sınavları', t(11, 0), t(11, 4)),
    takvim('ders_bitis', 'Derslerin sona ermesi', t(14, 4)),
    takvim('final', 'Final sınavları', t(15, 0), t(16, 4)),
    takvim('butunleme', 'Bütünleme sınavları', t(17, 0), t(17, 4)),
  ];
};

// ---------- Profil ve danışman (OBS) ----------

export const profilBilgisi: Omit<Profil, 'ad_soyad' | 'ogrenci_no' | 'e_posta' | 'sinif'> = {
  bolum: {
    ad: 'Bilgisayar Mühendisliği',
    program: 'Bilgisayar Mühendisliği (Türkçe)',
    fakulte: 'Mühendislik-Mimarlık Fakültesi',
    yerleske: 'Ayazağa – Maslak Yerleşkesi',
  },
  danisman: {
    unvan: 'Dr. Öğr. Üyesi',
    ad_soyad: 'Elif Arslan',
    e_posta: 'elif.arslan@beykent.edu.tr',
    ofis: 'Ayazağa Yerleşkesi, B Blok Kat: 3, Oda: B-314',
    gorusme_saatleri: 'Salı 14:00–16:00 · Perşembe 10:00–12:00',
  },
  kaynak_sistem: 'OBS',
  son_senkron: sonSenkron.OBS,
};

// ---------- Duyurular ----------

export const duyurular: Duyuru[] = [
  { id: 901, baslik: 'Mazeret sınavı başvuruları başladı', ozet: `Başvurular ${g(6).format('D MMMM')} tarihine kadar dilekçeyle yapılır.`, yayinlayan: 'Öğrenci İşleri', tarih: g(-1, '09:30').toISOString(), ders_kodu: null, kategori: 'sinav', okundu: false, kaynak_sistem: 'PUSULA', son_senkron: sonSenkron.PUSULA },
  { id: 902, baslik: 'BİL301 sınav salonu değişti', ozet: 'Sınav D-301 salonunda yapılacaktır.', yayinlayan: 'Sınav Koordinatörlüğü', tarih: g(0, '10:12').toISOString(), ders_kodu: 'BİL301', kategori: 'sinav', okundu: false, kaynak_sistem: 'PSG', son_senkron: sonSenkron.PSG },
  { id: 903, baslik: 'Bahar dönemi ders kaydı takvimi', ozet: 'Akademik takvim · Kayıtlar 2–6 Şubat 2027', yayinlayan: 'Öğrenci İşleri', tarih: g(-3, '14:00').toISOString(), ders_kodu: null, kategori: 'akademik', okundu: false, kaynak_sistem: 'OBS', son_senkron: sonSenkron.OBS },
  { id: 904, baslik: 'MAT301 problem seti 3 yayımlandı', ozet: 'Teslim bir hafta içinde Pusula üzerinden yapılır.', yayinlayan: 'Dr. Öğr. Üyesi Selin Aydın', tarih: g(-2, '17:45').toISOString(), ders_kodu: 'MAT301', kategori: 'ders', okundu: false, kaynak_sistem: 'PUSULA', son_senkron: sonSenkron.PUSULA },
  { id: 905, baslik: 'Kütüphane sınav dönemi çalışma saatleri', ozet: 'Ara sınav haftalarında kütüphane 24 saat açıktır.', yayinlayan: 'Kütüphane', tarih: g(-6, '11:00').toISOString(), ders_kodu: null, kategori: 'genel', okundu: true, kaynak_sistem: 'PUSULA', son_senkron: sonSenkron.PUSULA },
];

// ---------- RAG belgeleri (yönetici paneli + asistan) ----------

export const belgeler: Belge[] = [
  { id: 1, ders_id: null, baslik: 'Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği', tur: 'yonetmelik', surum: 3, aktif_mi: true, yukleme_tarihi: g(-40).toISOString(), parca_sayisi: 142, indeks_durumu: 'hazir', indeks_hatasi: null, dosya_adi: 'yonetmelik-v3.pdf', boyut_bayt: 2516582 },
  { id: 2, ders_id: null, baslik: '2026–2027 Akademik Takvim', tur: 'akademik_takvim', surum: 1, aktif_mi: true, yukleme_tarihi: g(-60).toISOString(), parca_sayisi: 18, indeks_durumu: 'hazir', indeks_hatasi: null, dosya_adi: 'akademik-takvim-2026-2027.pdf', boyut_bayt: 412876 },
  { id: 3, ders_id: null, baslik: 'Sınav Uygulama Yönergesi', tur: 'sinav_yonergesi', surum: 2, aktif_mi: true, yukleme_tarihi: g(-35).toISOString(), parca_sayisi: 37, indeks_durumu: 'hazir', indeks_hatasi: null, dosya_adi: 'sinav-uygulama-yonergesi.pdf', boyut_bayt: 880640 },
  { id: 4, ders_id: 5, baslik: 'MAT301 Ders İzlencesi', tur: 'izlence', surum: 1, aktif_mi: true, yukleme_tarihi: g(-55).toISOString(), parca_sayisi: 6, indeks_durumu: 'hazir', indeks_hatasi: null, dosya_adi: 'mat301-izlence.docx', boyut_bayt: 96256 },
  { id: 5, ders_id: null, baslik: 'Mazeret Sınavı Duyurusu', tur: 'duyuru', surum: 1, aktif_mi: true, yukleme_tarihi: g(-1).toISOString(), parca_sayisi: 2, indeks_durumu: 'hazir', indeks_hatasi: null, dosya_adi: 'mazeret-sinavi-duyurusu.txt', boyut_bayt: 3104 },
  { id: 6, ders_id: null, baslik: 'Ön Lisans ve Lisans Eğitim-Öğretim Yönetmeliği', tur: 'yonetmelik', surum: 2, aktif_mi: false, yukleme_tarihi: g(-400).toISOString(), parca_sayisi: 139, indeks_durumu: 'hazir', indeks_hatasi: null, dosya_adi: 'yonetmelik-v2.pdf', boyut_bayt: 2411724 },
];

export interface BelgeParcasi {
  belge_id: number;
  madde: string | null;
  sayfa: string | null;
  metin: string;
  anahtar: string[];
}

export const belgeParcalari: BelgeParcasi[] = [
  { belge_id: 1, madde: 'Madde 24', sayfa: '14', anahtar: ['mazeret', 'rapor', 'vefat', 'giremedi', 'giremez'], metin: 'Madde 24 – Haklı ve geçerli mazeret nedeniyle sınava giremeyen öğrenciye, mazeretinin ilgili yönetim kurulunca kabulü hâlinde mazeret sınavı hakkı verilir. Sağlık raporu, birinci derece yakının vefatı ve üniversiteyi resmî olarak temsil haklı mazeret sayılır. Başvuru sınav tarihinden itibaren 5 iş günü içinde belgeyle birlikte dilekçeyle yapılır.' },
  { belge_id: 1, madde: 'Madde 22', sayfa: '13', anahtar: ['geçme', 'geçmek', 'başarı', 'dönem sonu', 'harf'], metin: 'Madde 22 – Bir dersten başarılı sayılmak için dönem sonu notunun en az 60 olması gerekir. Dönem sonu notu ara sınav, ödev ve final notlarının izlencede belirtilen ağırlıklarla toplanmasıyla bulunur.' },
  { belge_id: 1, madde: 'Madde 25', sayfa: '15', anahtar: ['bütünleme', 'büt'], metin: 'Madde 25 – Final sınavına girme hakkı kazanıp dersten başarısız olan veya final sınavına girmeyen öğrenciler bütünleme sınavına girebilir. Bütünleme notu final notunun yerine geçer.' },
  { belge_id: 1, madde: 'Madde 18', sayfa: '10', anahtar: ['devam', 'devamsızlık', 'yoklama', 'hak'], metin: 'Madde 18 – Öğrenciler teorik derslerin en az %70’ine devam etmek zorundadır. Devam koşulunu sağlamayan öğrenci o dersin final ve bütünleme sınavlarına giremez.' },
  { belge_id: 2, madde: null, sayfa: '2', anahtar: ['ders kaydı', 'kayıt', 'bahar', 'şubat'], metin: 'Bahar dönemi ders kayıtları 2–6 Şubat 2027 tarihleri arasında OBS üzerinden yapılır; danışman onayları 9 Şubat 2027’ye kadar tamamlanır.' },
  { belge_id: 2, madde: null, sayfa: '1', anahtar: ['final', 'yarıyıl sonu', 'ocak', 'final tarihleri'], metin: 'Güz dönemi yarıyıl sonu (final) sınavları 4–17 Ocak 2027, bütünleme sınavları 25–31 Ocak 2027 tarihleri arasında yapılır.' },
  { belge_id: 3, madde: 'Madde 9', sayfa: '4', anahtar: ['kimlik', 'sınava geç', 'geç kalma', 'sınav kuralları'], metin: 'Madde 9 – Öğrenciler sınava öğrenci kimlik kartı ile girer. Sınavın ilk 15 dakikasından sonra sınav salonuna öğrenci alınmaz.' },
  { belge_id: 5, madde: null, sayfa: '1', anahtar: ['mazeret', 'başvuru', 'son tarih', 'dilekçe'], metin: `Güz dönemi ara sınav mazeret başvuruları ${g(6).format('D MMMM')} tarihine kadar Öğrenci İşleri’ne dilekçeyle yapılır.` },
];

// ---------- Asistan geçmişi ----------

export const sohbetler: Sohbet[] = [];
export const mesajlar: SohbetMesaji[] = [];

export const cevaplanamayanlar: CevaplanamayanSoru[] = [
  { id: 1, soru: 'Yaz okulunda başka üniversiteden ders alabilir miyim?', tarih: g(-2).toISOString(), en_yuksek_benzerlik: 0.41, tekrar: 7, cozuldu: false },
  { id: 2, soru: 'Kampüs servis saatleri değişti mi?', tarih: g(-1).toISOString(), en_yuksek_benzerlik: 0.22, tekrar: 4, cozuldu: false },
  { id: 3, soru: 'Çift anadal başvurusu için not ortalaması kaç olmalı?', tarih: g(-5).toISOString(), en_yuksek_benzerlik: 0.53, tekrar: 3, cozuldu: false },
  { id: 4, soru: 'Staj defteri ne zaman teslim edilir?', tarih: g(-9).toISOString(), en_yuksek_benzerlik: 0.48, tekrar: 2, cozuldu: true },
];

export const senkronLoglari: SenkronLog[] = (['OBS', 'PUSULA', 'PSG'] as const).flatMap((s, i) =>
  Array.from({ length: 4 }, (_, j) => {
    const bas = dayjs(sonSenkron[s]).subtract(j * 6, 'hour');
    const hatali = s === 'PSG' && j === 1;
    return {
      id: (i + 1) * 100 + j,
      kaynak_sistem: s,
      baslangic: bas.subtract(40, 'second').toISOString(),
      bitis: bas.toISOString(),
      durum: hatali ? ('hatali' as const) : ('basarili' as const),
      hata: hatali ? 'Kaynak sistem zaman aşımı (30 sn). Son başarılı veri gösteriliyor.' : null,
    };
  }),
);
