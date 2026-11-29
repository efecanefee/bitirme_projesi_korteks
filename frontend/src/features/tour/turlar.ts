import type { KortiState } from '@/components/korti/KortiMascot';

export interface TurAdimi {
  /** Vurgulanacak öğe (data-tur seçicisi); yoksa kart ortada açılır */
  hedef: string | null;
  baslik: string;
  metin: string;
  korti: KortiState;
  /** Hedef ekranda görünmüyorsa (örn. mobilde gizli menü) adım atlanır */
  gorunmezseAtla?: boolean;
  /** Yalnızca mobilde ya da masaüstünde gösterilir */
  cihaz?: 'mobil' | 'masaustu';
}

export interface Tur {
  baslik: string;
  adimlar: TurAdimi[];
}

const t = (
  hedef: string | null,
  baslik: string,
  metin: string,
  korti: KortiState,
  ek: Partial<TurAdimi> = {},
): TurAdimi => ({
  hedef: hedef ? `[data-tur="${hedef}"]` : null,
  baslik,
  metin,
  korti,
  ...ek,
});

/**
 * Tanıtım turları (FOG-08, İP-8). Ana tur ilk girişte bir kez açılır; sayfa turları başlıktaki "?"
 * düğmesiyle başlar. Metinler raporun gereksinim kodlarıyla aynı davranışı anlatır.
 */
export const TURLAR: Record<string, Tur> = {
  ana: {
    baslik: 'Korteks tanıtım turu',
    adimlar: [
      t(
        null,
        'Merhaba, ben Korti',
        "PSG, Pusula ve OBS'yi tek panelde topladım. Bir dakikada neler yapabildiğini göstereyim; istediğin an Esc ile çıkabilirsin.",
        'dance',
      ),
      t(
        'kaynaklar',
        'Her bilginin kaynağı belli',
        'Her kartta verinin geldiği sistem ve son güncelleme saati yazar. Bir sistem güncellenemezse son veri tarihiyle görünmeye devam eder.',
        'found',
      ),
      t(
        'bugun',
        'Her şeye dokunabilirsin',
        'Derse, sınava, devam halkasına ya da duyuruya bas; ayrıntılar küçük bir pencerede açılır, altından ilgili sayfaya geçersin.',
        'listen',
      ),
      t(
        'dikkat',
        'Kaçırmaman gerekenler',
        'Yaklaşan sınav, ödev ve devam uyarıları burada. Başlığa bas ve git, ya da çalar saatle sonra hatırlat.',
        'idle',
        { gorunmezseAtla: true },
      ),
      t(
        'arama',
        'Her şeyi buradan ara',
        "Ders, sınav ya da duyuru yaz; sonuçlar anında gelir. Soru sorarsan Korti'ye yönlendiririm. Kısayol: Ctrl K.",
        'listen',
      ),
      t(
        'bildirimler',
        'Hatırlatmalar senin kuralınla',
        "Zilde bütün uyarılar toplanır. Bildirimler sayfasında Google Takvim'deki gibi kaç gün, kaç saat önce hatırlatılacağını seçebilirsin.",
        'idle',
      ),
      t(
        'menu-daralt',
        'Daha geniş bir ekran',
        'Menüyü bu okla ya da Ctrl B ile simge şeridine küçült; seçimin hatırlanır.',
        'found',
        { gorunmezseAtla: true, cihaz: 'masaustu' },
      ),
      t(
        'korti',
        'Bana her sayfadan sor',
        'Bu düğme sayfadan ayrılmadan küçük bir sohbet penceresi açar. Yönetmelik sorularını kaynağıyla, not ve devam sorularını sunucudaki hesaplama araçlarıyla yanıtlarım.',
        'think',
      ),
      t(
        'hesap',
        'Ayarlar ve gizlilik',
        "Tema, yazı boyutu, hareket ve KVKK tercihlerin burada. Sayfaların başlığındaki ? düğmesi o sayfanın kısa turunu açar; bu turu hesap menüsündeki “Tanıtım turunu başlat” ile istediğin zaman yeniden açabilirsin.",
        'dance',
      ),
    ],
  },
  notlar: {
    baslik: 'Notlar ve devam',
    adimlar: [
      t(
        'notlar-tablo',
        'Notların ve ağırlıkları',
        "OBS'deki değerlendirmeler ağırlıklarıyla. 'Finalden gereken' sütununu sunucudaki hesaplama aracı bulur.",
        'found',
      ),
      t(
        'ne-olur',
        'Ne olur?',
        "Bir derste 'Finalden 70 alırsam?' gibi senaryoları sor; Korti sunucudaki araçlarla hesaplayıp yanıtlar.",
        'think',
        { gorunmezseAtla: true },
      ),
      t(
        'disa-aktar',
        'Dışa aktar',
        'Notlarını ve devam durumunu CSV, PDF ya da Word olarak indir.',
        'idle',
      ),
    ],
  },
  takvim: {
    baslik: 'Takvim',
    adimlar: [
      t(
        'takvim-izgara',
        'Ay görünümü',
        'Bir güne bas, o günün sınav ve ödevleri yanda listelenir. Etkinliğe basınca ayrıntısı açılır.',
        'found',
        { gorunmezseAtla: true },
      ),
      t(
        'takvim-filtre',
        'Sınavlar ve ödevler',
        'Yalnızca sınavları ya da ödevleri göster.',
        'listen',
      ),
      t(
        'disa-aktar',
        'Takvimine ekle',
        "Etkinlikleri .ics ile Google Takvim ya da Outlook'a ekle; tablo olarak CSV, PDF, Word da indirebilirsin.",
        'idle',
      ),
    ],
  },
  bildirimler: {
    baslik: 'Bildirimler',
    adimlar: [
      t(
        'bildirim-liste',
        'Aktif uyarılar',
        'Türüne göre süz; bir uyarıya basınca ilgili sayfa açılır, çalar saatle erteleyebilirsin.',
        'found',
      ),
      t(
        'bildirim-kurallar',
        'Hatırlatma kuralları',
        "Her tür için aç/kapat ve özet. 'Detaylı ayarlar' ile zamanları, devam eşiklerini, derse özel kuralları ve sessiz saatleri düzenle.",
        'think',
      ),
    ],
  },
  asistan: {
    baslik: 'Asistan',
    adimlar: [
      t(
        'asistan-soru',
        'Sorunu yaz',
        'Yönetmelik, takvim ya da kendi notların ve devamın hakkında sor. Kişisel sorular sunucudaki hesaplama araçlarıyla yanıtlanır.',
        'listen',
      ),
      t(
        'asistan-gecmis',
        'Sohbet geçmişi',
        'Önceki sohbetlerine buradan dön, başlıkta ara.',
        'idle',
        { gorunmezseAtla: true },
      ),
      t(
        null,
        'Kaynak her zaman görünür',
        'Her yanıtın altında dayandığı belge maddesi ya da veri kaynağı yazar. Yanıtı yararlı ya da yararsız olarak işaretleyebilirsin.',
        'found',
      ),
    ],
  },
};
