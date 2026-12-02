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

/** Sayfa turları için ortak kalıp: sayfanın amacı, kaynak etiketi, dışa aktarma, turu yeniden açma. */
const sayfaTuru = (baslik: string, aciklama: string, korti: KortiState, bolumler: TurAdimi[] = []): Tur => ({
  baslik,
  adimlar: [
    t(null, baslik, aciklama, korti),
    ...bolumler,
    t('kaynak', 'Verinin kaynağı', 'Her bilginin hangi sistemden geldiği ve son güncelleme saati bu etikette yazar.', 'found', { gorunmezseAtla: true }),
    t('disa-aktar', 'Dışa aktar', 'Bu sayfadaki bilgiyi CSV, PDF ya da Word olarak indirebilirsin.', 'idle', { gorunmezseAtla: true }),
    t('sayfa-turu', 'Turu yeniden aç', 'Bu sayfanın turunu istediğin zaman bu düğmeyle yeniden açabilirsin.', 'listen'),
  ],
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
        'wink',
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
        'party',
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
  derslerim: sayfaTuru('Derslerim', "Bu dönem kayıtlı olduğun bütün dersler burada. Bilgiler OBS'den gelir; Korteks yalnızca okur, ders kaydını değiştirmez.", 'idle', [
    t('ders-karti', 'Ders kartı', "Her kartta dersin kodu, adı, kredisi ve öğretim elemanı yazar. Karta bastığında dersin genel bakışı, materyalleri, ödevleri, sanal sınıf kayıtları ve duyuruları tek sayfada açılır.", 'listen', { gorunmezseAtla: true }),
    t('ders-programi-dugme', 'Ders programı', "Bu düğme haftalık ders programını açar; hangi gün, hangi saatte, hangi derslikte dersin olduğunu görürsün.", 'found', { gorunmezseAtla: true }),
  ]),
  dersDetay: sayfaTuru('Ders detayı', "Bir dersin bütün bilgileri bu sayfada toplanır: notlar OBS'den, ödev ve materyaller Pusula'dan, sınavlar PSG'den gelir.", 'found', [
    t('konum', 'Konum', "Hangi sayfada olduğunu gösterir; 'Derslerim'e basarak ders listesine dönersin.", 'idle', { gorunmezseAtla: true }),
    t('takvime-ekle', 'Takvime ekle', "Bu dersin ileri tarihli sınavlarını ve Pusula ödevlerini .ics dosyası olarak indirir; dosyayı Google Takvim'e ya da telefonunun takvimine ekleyebilirsin.", 'listen', { gorunmezseAtla: true }),
    t('asistana-sor', 'Bu dersi asistana sor', "Asistan sayfasını bu dersin bağlamıyla açar; sorduğun her soru bu derse göre yanıtlanır.", 'think', { gorunmezseAtla: true }),
    t('ders-bolumleri', 'Sekmeler', "Genel bakış, Materyaller, Ödevler, Sanal sınıf kayıtları ve Duyurular arasında bu sekmelerle geçersin.", 'listen', { gorunmezseAtla: true }),
    t('degerlendirme', 'Değerlendirme', "Vize, ödev ve final gibi bileşenler; her birinin ağırlığı, tarihi ve aldığın not. Notlar OBS'den gelir.", 'found', { gorunmezseAtla: true }),
    t('finalden-gereken', 'Finalden alman gereken', "Dersi geçmek için finalden en az kaç alman gerektiğini sunucudaki hesaplama aracı bulur; bu ekran hesap yapmaz, yalnızca sonucu gösterir.", 'think', { gorunmezseAtla: true }),
    t('devam-cizelgesi', 'Devam çizelgesi', "Her kutu bir haftadır; katıldığın, katılmadığın ve henüz işlenmemiş haftalar farklı renkte. Kalan devamsızlık hakkın da burada yazar.", 'idle', { gorunmezseAtla: true }),
    t('pusula-etkinlikleri', 'Pusula etkinlikleri', "Bu dersin Pusula'daki ödev, kısa sınav ve canlı ders gibi etkinlikleri tarihleriyle listelenir.", 'listen', { gorunmezseAtla: true }),
  ]),
  dersProgrami: sayfaTuru('Ders programı', "Haftalık ders programın OBS'den gelir: her dersin günü, başlangıç ve bitiş saati ve dersliği. Bugünkü dersler panelde de ayrıca gösterilir.", 'idle'),
  dersIcerikleri: sayfaTuru('Ders içerikleri', "Bütün derslerinin Pusula'daki materyalleri tek tabloda toplanır.", 'listen', [
    t('ders-filtre', 'Derse göre filtrele', "Bir ders seçtiğinde tabloda yalnızca o dersin materyalleri kalır; 'Tüm dersler' ile hepsine dönersin.", 'listen', { gorunmezseAtla: true }),
    t('materyaller', 'Haftalık materyaller', "Her satırda materyalin haftası, başlığı, türü (Sunum, Ders Notu, Lab / Uygulama, Ders Kaydı), boyutu ya da süresi ve yüklenme tarihi var. 'İndir' ile dosyayı alırsın; indirdiklerin 'İndirildi' olarak işaretlenir. Ders koduna basınca dersin sayfası açılır.", 'found', { gorunmezseAtla: true }),
  ]),
  odevler: sayfaTuru('Ödevler', "Pusula'daki bütün ödev ve projelerin teslim tarihleriyle bu sayfada.", 'think', [
    t('teslim-takvim', 'Teslimleri takvime ekle', "Teslim tarihi gelmemiş ödevleri .ics dosyası olarak indirir; takvim uygulamana eklersen hatırlatma alırsın.", 'listen', { gorunmezseAtla: true }),
    t('odev-ozet', 'Özet kartları', "Kaç ödevin teslim beklediğini ve kaçını tamamladığını bir bakışta gösterir; teslim bekleyen varsa sayı vurgulanır.", 'found', { gorunmezseAtla: true }),
    t('odev-filtre', 'Ödev durumu', "Teslim bekleyen, teslim edilen ve notlandırılan ödevleri ayırarak gör.", 'listen', { gorunmezseAtla: true }),
    t('odev-listesi', 'Ödev ve proje listesi', "Her satırda ödevin başlığı ve dersi, son teslim tarihi, nota etkisi (ağırlık) ve durumu var. 'Teslim İşaretle' yalnızca bu ekranda işaretler; Pusula'ya teslim göndermez, dosyayı Pusula'dan yüklemen gerekir.", 'think', { gorunmezseAtla: true }),
  ]),
  devamsizlik: sayfaTuru('Devamsızlık', "Her derste kaç saat devamsızlık yaptığın ve kaç hakkın kaldığı OBS'den gelir. Sınıra yaklaşınca panelin Dikkat kartında ve zilde uyarılırsın; uyarı eşiğini Ayarlar'dan değiştirebilirsin.", 'found', [
    t('ne-olur', 'Ne olur?', "Bir derste 'şunu alırsam ne olur?' diye merak ettiğinde sor; hesabı sunucudaki araç yapar, Korti açıklar.", 'think', { gorunmezseAtla: true }),
  ]),
  transkript: sayfaTuru('Transkript', "Geçmiş dönemlerdeki bütün derslerin ve notların OBS'den gelir.", 'idle', [
    t('transkript-ozet', 'Özet', "Genel not ortalaman (AGNO), tamamladığın toplam AKTS ve okuduğun dönem sayısı.", 'found', { gorunmezseAtla: true }),
    t('transkript-donem', 'Dönem tabloları', "Her dönem ayrı tabloda: dersin kodu ve adı, kredisi, AKTS'si, harf notu ve durumu (geçti, kaldı gibi).", 'listen', { gorunmezseAtla: true }),
  ]),
  mufredat: sayfaTuru('Müfredat', "Bölümünün ders planı yarıyıl yarıyıl; hangi dersleri aldığını ve mezuniyete ne kadar kaldığını gösterir.", 'listen', [
    t('mezuniyet', 'Mezuniyet ilerlemesi', "Mezuniyet için gereken toplam AKTS'nin ne kadarını tamamladığını çubuk olarak gösterir.", 'found', { gorunmezseAtla: true }),
    t('mufredat-yariyil', 'Yarıyıl tabloları', "Her yarıyılın dersleri: kod, ad, tür (zorunlu ya da seçmeli), haftalık teori ve uygulama saati (T+U), kredi, AKTS, aldıysan harf notu ve durumu. 'Bu dönem' etiketi şu an aldığın dersleri gösterir.", 'listen', { gorunmezseAtla: true }),
  ]),
  sinavTakvimi: sayfaTuru('Sınav takvimi', "Vize, final, bütünleme ve mazeret sınavların PSG'den gelir.", 'think', [
    t('yaklasan-sinavlar', 'Yaklaşan sınavlar', "Her satırda ders, sınavın adı ve türü, tarihi, saati, salonu ve kaç gün kaldığı var; en yakın sınav en üstte. 'Aç' düğmesi sınavın ayrıntısını küçük bir pencerede gösterir.", 'think', { gorunmezseAtla: true }),
    t('gecmis-sinavlar', 'Geçmiş sınavlar', "Tarihi geçmiş sınavlar ayrı tabloda saklanır.", 'idle', { gorunmezseAtla: true }),
  ]),
  sanalSinif: sayfaTuru('Sanal sınıf', "Pusula'daki çevrim içi sınavların, canlı derslerin ve ders kayıtların bu sayfada.", 'idle', [
    t('canli-ders', 'Yaklaşan etkinlikler', "Üstteki kartlar sıradaki canlı dersi ve çevrim içi kısa sınavı (quiz) dersi ve zamanıyla gösterir.", 'listen', { gorunmezseAtla: true }),
    t('kayitlar', 'Video kayıtları', "Geçmiş derslerin kayıtları hafta hafta: işlenen konu, kayıt tarihi ve izleyip izlemediğin. 'Kaydı İzle' ile açarsın; izlediklerin 'İzlendi', tekrar izlemek için 'Tekrar İzle' olarak görünür.", 'found', { gorunmezseAtla: true }),
  ]),
  akademikTakvim: sayfaTuru('Akademik takvim', "Üniversitenin akademik takvimi: ders kaydı, ekle-bırak, sınav haftaları, tatiller ve dönem sonu.", 'found', [
    t('donem-sec', 'Dönem seçimi', "Güz ve Bahar takvimleri arasında geçiş yaparsın.", 'listen', { gorunmezseAtla: true }),
    t('siradaki-olay', 'Sıradaki olay', "Takvimde bugünden sonraki ilk olay, tarihi ve kaynağıyla burada öne çıkar.", 'think', { gorunmezseAtla: true }),
    t('takvim-cizelgesi', 'Takvim çizelgesi', "Bütün olaylar tablo hâlinde: olayın adı, türü ve başlangıç ile bitiş tarihi.", 'found', { gorunmezseAtla: true }),
  ]),
  duyurular: sayfaTuru('Duyurular', "Pusula, OBS ve PSG'deki duyuruların tek listede toplanır. Bir duyuruya bastığında tam metni açılır.", 'listen', [
    t('duyuru-filtre', 'Duyuru filtresi', "Hepsini, yalnızca okunmamışları ya da yalnızca OBS, Pusula veya PSG'den gelenleri gösterir.", 'listen', { gorunmezseAtla: true }),
    t('duyuru-kategori', 'Kategori', "Akademik, sınav, ders, etkinlik ya da genel duyuruları ayırır. Listedeki renkli şerit de duyurunun kategorisini gösterir.", 'found', { gorunmezseAtla: true }),
  ]),
  sohbetGecmisi: sayfaTuru('Sohbet geçmişi', "Korti ile yaptığın sohbetler saklanır (FG-11). Kayıtlar yalnızca senin hesabında görünür.", 'think', [
    t('yeni-sohbet', 'Yeni sohbet', "Asistan sayfasını boş bir sohbetle açar.", 'listen', { gorunmezseAtla: true }),
    t('sohbet-ara', 'Sohbetlerde ara', "Önceki sohbetlerini başlığına göre ara.", 'listen', { gorunmezseAtla: true }),
    t('sohbet-listesi', 'Sohbetlerin', "Her satır bir sohbet; bastığında asistan sayfasında kaynaklarıyla birlikte açılır ve kaldığın yerden devam edersin.", 'think', { gorunmezseAtla: true }),
    t('ornek-sorular', 'Örnek sorular', "Nereden başlayacağını bilmiyorsan bu sorulardan birine bas; asistan sayfasında doğrudan sorulur.", 'found', { gorunmezseAtla: true }),
  ]),
  profil: sayfaTuru('Profil', "Öğrenci bilgilerin ve danışmanın OBS'den gelir; Korteks bu bilgileri değiştirmez.", 'idle', [
    t('ogrenci-bilgileri', 'Öğrenci bilgileri', "OBS'deki öğrenci bilgilerin: bölüm, sınıf ve iletişim bilgileri.", 'idle', { gorunmezseAtla: true }),
    t('danisman', 'Akademik danışman', "Danışmanının adı ve e-posta adresi; adrese bastığında e-posta uygulaman açılır.", 'found', { gorunmezseAtla: true }),
    t('danisman-sor', 'Korti\'ye sor', "Danışmanınla nasıl görüşeceğini Korti'ye sorar; asistan sayfası bu soruyla açılır.", 'think', { gorunmezseAtla: true }),
  ]),
  veriKaynaklari: sayfaTuru('Veri kaynakları', "Korteks'in verileri hangi sistemden, ne zaman aldığını gösterir.", 'found', [
    t('sistem-karti', 'Sistem kartları', "OBS, Pusula ve PSG için birer kart: bağlantının durumu ve son senkronizasyon zamanı. Bir sistem güncellenemezse son veri tarihiyle görünmeye devam eder (FOG-09).", 'found', { gorunmezseAtla: true }),
    t('veri-guvenligi', 'Veri güvenliği ilkeleri', "Korteks kaynak sistemlere yalnızca okuma amaçlı bağlanır, parolanı saklamaz ve sistemlere veri yazmaz; tablo bu ilkeleri ve hangi gereksinime dayandıklarını açıklar.", 'idle', { gorunmezseAtla: true }),
  ]),
  // ---------- Yönetim paneli ----------
  yonetimGenel: sayfaTuru('Genel bakış', "Yönetim panelinin özeti: kaynak sistemlerin ve belgelerin durumu, asistanın son 14 gündeki kullanımı.", 'idle', [
    t('kaynak-sistemler', 'Kaynak sistemler', "OBS, Pusula ve PSG'nin son başarılı senkronizasyonu ve durumu. Veri, senkron aralığının iki katından eskiyse uyarı çıkar (FOG-09).", 'found', { gorunmezseAtla: true }),
    t('belge-ozeti', 'Belgeler', "Asistanın dayandığı aktif belge sayısı ve indeks durumları: hazır, indeksleniyor, sırada, hatalı (FG-06).", 'listen', { gorunmezseAtla: true }),
    t('asistan-kullanimi', 'Asistan kullanımı', "Yanıt süreleri hedefleriyle (ortalama ≤ 5 sn, p95 ≤ 8 sn), geri bildirim ve günlük soru sayısı (FG-12).", 'think', { gorunmezseAtla: true }),
    t('acik-sorular', 'Açık cevaplanamayan sorular', "Asistanın kaynaklarda bulamadığı en sık sorular; 'Tümü' ile listeye gidersin.", 'worry', { gorunmezseAtla: true }),
  ]),
  yonetimBelgeler: sayfaTuru('Belgeler', "Asistanın yanıt verirken dayandığı yönetmelik, takvim ve duyurular. Yalnızca aktif sürümler aramaya katılır (FG-06).", 'listen', [
    t('belge-yukle', 'Belge yükle', "PDF, DOCX ya da TXT yüklersin. Var olan bir başlığı seçersen belge o başlığın yeni sürümü olur; pencere hangi sürümün pasife alınacağını önceden söyler.", 'found', { gorunmezseAtla: true }),
    t('tumunu-indeksle', 'Tümünü yeniden indeksle', "Bütün aktif belgeleri yeniden parçalayıp indeksler; gömme modeli değişince kullanılır.", 'think', { gorunmezseAtla: true }),
    t('surum-gorunumu', 'Sürümler', "Güncel görünüm her başlık için tek satır gösterir; önceki sürümler 'Tüm sürümler'de.", 'listen', { gorunmezseAtla: true }),
    t('belge-filtreleri', 'Arama ve filtreler', "Başlıkta ya da dosya adında ara (Türkçe karakterler fark etmez), türe göre süz ya da yalnızca sorunlu indeksleri göster.", 'listen', { gorunmezseAtla: true }),
    t('belge-islemleri', 'Satır işlemleri', "Parçaları göster (madde, sayfa ve vektör durumu), yeni sürüm yükle, yeniden indeksle. 'Hata' rozetinin üzerine gelince indeksleme hatasının nedeni görünür.", 'found', { gorunmezseAtla: true }),
    t('belge-aktif', 'Aktif anahtarı', "Pasife alınan sürüm aramadan çıkar; bir sürümü etkinleştirmek aynı başlığın diğer sürümlerini pasife alır.", 'idle', { gorunmezseAtla: true }),
  ]),
  yonetimCevaplanamayan: sayfaTuru('Cevaplanamayan sorular', "Benzerlik eşiğini geçemeyen ve 'bulunamadı' yanıtı verilen sorular (FG-08). Sık sorulanlar eksik belgeyi gösterir.", 'worry', [
    t('soru-filtre', 'Açık ve tüm sorular', "Yalnızca çözülmemiş soruları ya da hepsini gösterir; sayılar düğmelerde yazar.", 'listen', { gorunmezseAtla: true }),
    t('cozuldu-isaretle', 'Çözüldü olarak işaretle', "İlgili belgeyi yükledikten sonra soruyu çözüldü olarak işaretlersin.", 'found', { gorunmezseAtla: true }),
  ]),
  yonetimSenkron: sayfaTuru('Senkronizasyon', "Adaptörler OBS, Pusula ve PSG'den periyodik olarak salt okuma yapar (FG-02, FG-03). Bir sistem erişilemezse öğrenciler son veriyi tarihiyle görür (FOG-09).", 'found', [
    t('senkron-karti', 'Sistem kartları', "Her sistemin durumu, son başarılı senkronu ve son denemesi. Veri eskiyse turuncu uyarı çıkar.", 'found', { gorunmezseAtla: true }),
    t('senkron-baslat', 'Şimdi senkronize et', "Onaydan sonra adaptörü elle çalıştırır; kaynak sistemde hiçbir veri değişmez.", 'listen', { gorunmezseAtla: true }),
    t('gecmis-filtreleri', 'Geçmiş filtreleri', "Çalışma geçmişini sisteme ve duruma göre süzersin; seçimler adres satırında kalır.", 'listen', { gorunmezseAtla: true }),
    t('calisma-gecmisi', 'Çalışma geçmişi', "Her çalışmanın başlangıcı, süresi, durumu ve varsa hatası. Dışa aktarılan rapor sistem başına başarı oranını ve ortalama süreyi de içerir.", 'think', { gorunmezseAtla: true }),
  ]),
  ayarlar: sayfaTuru('Ayarlar', "Görünüm, bildirim, Korti ve gizlilik tercihlerin. Seçimler yalnızca bu cihazda saklanır.", 'idle', [
    t('ayar-bolumleri', 'Ayar bölümleri', "Görünüm, Bildirimler, Korti ve Gizlilik ayarları ayrı sekmelerde.", 'listen', { gorunmezseAtla: true }),
    t('ayar-tema', 'Tema', "Açık, koyu ya da cihazının ayarını izleyen 'Sistem' temasını seç.", 'idle', { gorunmezseAtla: true }),
    t('ayar-yazi', 'Yazı boyutu', "Bütün arayüzü Normal, Büyük ya da Çok büyük yazıyla göster; sayfa düzeni orantılı büyür.", 'listen', { gorunmezseAtla: true }),
    t('ayar-kontrast', 'Yüksek kontrast', "İkincil yazıları ve çizgileri koyulaştırarak okunurluğu artırır.", 'found', { gorunmezseAtla: true }),
    t('ayar-hareket', 'Hareketi azalt', "Animasyonları ve Korti'nin hareketlerini kapatır; yalnızca ifadesi değişir.", 'idle', { gorunmezseAtla: true }),
  ]),
};
