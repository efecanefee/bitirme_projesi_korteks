# Final rapor — Sunucu, entegrasyon ve veri bölümü

Hazırlayan: Efecan Efe (sunucu, entegrasyon, veri). Durum: 29.11.2026, `main`.
Bu belge final rapora alınacak sunucu tarafı içeriği toplar: mimari, güncel veri modeli (ER),
ara rapordan farklar, gereksinim–uygulama–test eşlemesi ve ölçülebilir hedeflerin sonuçları.

## 1. Mimari

```mermaid
flowchart LR
  T[Tarayıcı / PWA] -->|HTTPS| C[Caddy<br/>TLS, HSTS]
  C --> N[nginx<br/>arayüz + güvenlik başlıkları]
  N -->|/api| A[FastAPI]
  A --> P[(PostgreSQL 16<br/>+ pgvector)]
  A --> R[(Redis<br/>önbellek, kilit, kuyruk)]
  W[arq işçisi<br/>senkron, indeksleme] --> P
  W --> R
  W -->|bağlayıcılar| S[OBS · Pusula · PSG<br/>sentetik]
  A -->|asistan arayüzü| Y[YZ modülü<br/>RAG, LLM]
```

- **Sunucu:** FastAPI (Python 3.12), SQLAlchemy 2 (async), Alembic göçleri, Pydantic v2.
- **Veri:** PostgreSQL 16 + pgvector (1024 boyutlu `vector`, HNSW indeksi) ve Türkçe `tsvector`.
- **Arka plan işleri:** arq + Redis; 30 dakikada bir senkron, belge indeksleme.
- **Entegrasyon:** OBS, Pusula ve PSG için ortak `Baglayici` arayüzü. Gerçek erişim olmadığı için
  sentetik bağlayıcılar kullanılıyor; gerçek bağlayıcı yalnızca `getir()`'i değiştirir.
- **Sözleşme:** `docs/openapi.yaml`; her uç noktanın yanıtı testlerde bu sözleşmeye karşı
  doğrulanıyor.
- **Kurulum:** `docker compose up` (FOG-10); HTTPS için `--profile https`.

## 2. Veri modeli (güncel ER)

`S` ile işaretli tablolar kaynak sistemden senkronlanır ve ortak alanlar taşır:
`kaynak_sistem`, `dis_kimlik` (kaynaktaki kimlik, tekil), `son_senkron` (FG-04, FOG-09).

```mermaid
erDiagram
  BOLUM ||--o{ DANISMAN : ""
  BOLUM ||--o{ MUFREDAT_DERSI : "ders plani"
  BOLUM ||--o{ KULLANICI : ""
  DANISMAN ||--o{ KULLANICI : "danisman"
  KULLANICI ||--o{ RIZA : "KVKK"
  KULLANICI ||--o{ DERS_KAYDI : "ogrenci"
  KULLANICI ||--o{ SOHBET : ""
  KULLANICI ||--o{ DUYURU_OKUNDU : ""
  KULLANICI ||--o{ BELGE : "yukleyen"
  KULLANICI ||--o{ SENKRON_LOG : "baslatan"
  DERS ||--o{ DERS_KAYDI : ""
  DERS ||--o{ DERS_OTURUMU : "program"
  DERS ||--o{ ETKINLIK : ""
  DERS ||--o{ DUYURU : ""
  DERS ||--o{ BELGE : "izlence"
  DERS_KAYDI ||--o{ DEGERLENDIRME : "not"
  DERS_KAYDI ||--o{ DEVAMSIZLIK : "yoklama"
  DUYURU ||--o{ DUYURU_OKUNDU : ""
  AKADEMIK_DONEM ||--o{ AKADEMIK_TAKVIM : ""
  BELGE ||--o{ BELGE_PARCASI : "parca"
  SOHBET ||--o{ SOHBET_MESAJI : ""
  SOHBET_MESAJI ||--o{ ISTEM_KAYDI : "LLM istemi"

  KULLANICI { int id PK  string e_posta  string rol  string ogrenci_no  int sinif }
  BOLUM { int id PK  string ad  string program  string fakulte }
  DANISMAN { int id PK  string unvan  string ad_soyad  string ofis }
  MUFREDAT_DERSI { int id PK  int yariyil  string kod  string tur  int kredi  int akts }
  DERS { int id PK  string kod  string donem  int kredi  int akts  float gecme_notu  float final_alt_siniri  int devam_siniri }
  DERS_KAYDI { int id PK  string durum  string harf_notu }
  DERS_OTURUMU { int id PK  int gun  time baslangic  time bitis  string yer }
  DEGERLENDIRME { int id PK  string tur  float agirlik  float puan }
  DEVAMSIZLIK { int id PK  int hafta  date tarih  string durum }
  ETKINLIK { int id PK  string tur  datetime tarih  string sinav_turu }
  DUYURU { int id PK  string baslik  string kategori  datetime tarih }
  DUYURU_OKUNDU { int kullanici_id PK  int duyuru_id PK }
  AKADEMIK_DONEM { int id PK  string ad  date baslangic  date bitis }
  AKADEMIK_TAKVIM { int id PK  string tur  date baslangic  date bitis }
  BELGE { int id PK  string baslik  string tur  int surum  bool aktif_mi  string indeks_durumu  string sha256 }
  BELGE_PARCASI { int id PK  string metin  string madde  string sayfa  vector embedding  tsvector arama }
  SOHBET { int id PK  string baslik }
  SOHBET_MESAJI { int id PK  string niyet  int geri_bildirim  int sure_ms  bool degerlendirmeye_dahil }
  ISTEM_KAYDI { int id PK  string saglayici  int maskelenen }
  CEVAPLANAMAYAN_SORU { int id PK  string soru  int tekrar  bool cozuldu }
  RIZA { int id PK  string metin_surumu  bool sohbet_degerlendirme }
  SENKRON_LOG { int id PK  string durum  int eklenen  int guncellenen  int silinen  int atlanan }
```

Senkronlanan tablolar (`S`): `bolum`, `danisman`, `mufredat_dersi`, `akademik_donem`,
`akademik_takvim`, `ders`, `ders_oturumu`, `ders_kaydi`, `degerlendirme`, `devamsizlik`,
`etkinlik`, `duyuru`, `senkron_log`.

## 3. Ara rapordaki tasarımdan farklar

| Ara raporda | Uygulamada | Gerekçe |
|---|---|---|
| Duyurular `ETKINLIK` içinde (`tur=duyuru`) | Ayrı `DUYURU` + `DUYURU_OKUNDU`, `kategori` alanı | Yayınlayan, özet, öğrenci başına okundu bilgisi; arayüzde türe göre renk |
| `SOHBET_MESAJI.kullanici_id` | `SOHBET` → `SOHBET_MESAJI` | Sohbet geçmişi ekranı (FG-11) sohbet başlıkları ister |
| — | `RIZA` | KVKK aydınlatma/rıza geçmişi |
| — | `DERS_OTURUMU` | Haftalık ders programı, panelde bugünkü dersler (FG-04) |
| — | `CEVAPLANAMAYAN_SORU` | Yönetici takibi (FG-12) |
| — | `AKADEMIK_DONEM`, `AKADEMIK_TAKVIM` | Akademik takvim (FG-02), panelde dönem/hafta |
| — | `BOLUM`, `DANISMAN` | Profil ve danışman bilgisi |
| — | `MUFREDAT_DERSI` | AKTS bilgi paketi; ders durumu öğrenci kayıtlarından çıkar |
| — | `ISTEM_KAYDI` | LLM'e giden her istemin maskelenmiş kaydı ve denetimi (FOG-07) |
| `DERS` | + `akts`, `gecme_notu`, `final_alt_siniri` | AKTS ağırlıklı GNO; bölüm 5.3'teki ders bazlı parametreler |
| `ETKINLIK` | + `sinav_turu` | PSG sınav türü (FG-03) |
| `SENKRON_LOG` | + `silinen`, `atlanan` | Kaynakta silinen kayıtlar ve eşleşmeyen kayıtların izlenmesi |
| Anahtar kelime araması `rank_bm25` | `BELGE_PARCASI.arama` (Türkçe `tsvector`) + vektör: hibrit arama | RAG hattında birlikte kullanılıyor |

## 4. Gereksinim → uygulama → test

Sunucu tarafında karşılığı olan gereksinimler. Arayüz (Yağız) ve RAG/LLM doğruluğu (Ahmet) kendi
bölümlerinde raporlanır.

| Gereksinim | Sunucuda uygulama | Doğrulama (`backend/tests/`) |
|---|---|---|
| FG-01 Kimlik ve rol | JWT (HS256), bcrypt, rol bağımlılıkları, giriş hız sınırı (15 dk'da 5 hata), çıkışta token iptali | `test_kimlik.py`, `test_guvenlik.py` |
| FG-02 OBS/Pusula senkronu | Ortak bağlayıcı arayüzü, idempotent upsert, kaynakta silineni silme, boş yanıt koruması, Redis kilidi, 30 dk'da bir | `test_senkron.py`, `test_veri_modeli.py` |
| FG-02 Akademik takvim | `GET /akademik-takvim` | `test_sozlesme_genisletme.py` |
| FG-03 PSG sınavları | `Etkinlik.sinav_turu` | `test_sozlesme_genisletme.py`, `test_senkron.py` |
| FG-04 Birleşik panel | `GET /panel`: tek istekte özet; her öğede `kaynak_sistem` ve `son_senkron` | `test_ogrenci.py`, `test_onbellek.py` |
| FG-06 Belge yükleme | Sürümleme, aktif sürümle aynı dosyanın (SHA-256) yeniden yüklenmesini engelleme, madde/sayfa bazlı parçalama, arka planda indeksleme, yeniden indeksleme | `test_belgeler.py`, `test_parcalama.py` |
| FG-07/FG-08 Asistan altyapısı | Takılabilir asistan arayüzü; "bulunamadı" yanıtları `cevaplanamayan_soru`'ya | `test_asistan.py`, `test_hibrit_arama.py` |
| FG-09 Deterministik araçlar | `final_gerekli_puan`, kalan devamsızlık, yaklaşan sınav/ödev, "ne olur?" (tahmini harf, GNO); `Decimal` ile | `test_araclar.py`, `test_ne_olur.py` |
| FG-10 Veri yalıtımı | Öğrenci verisi her zaman `ders_kaydi` üzerinden oturumdaki öğrenciye süzülür | Her uç nokta için ikinci öğrenciyle yalıtım testleri |
| FG-11 Sohbet geçmişi | Sohbetler, mesajlar, olumlu/olumsuz geri bildirim | `test_asistan.py` |
| FG-12 Yönetici istatistikleri | Son 14 gün: soru sayısı, süre (ortalama, p95), geri bildirim, niyet dağılımı, cevaplanamayanlar | `test_istatistik.py` |
| FOG-01 Panel p95 ≤ 2 sn | Redis panel önbelleği, senkron sonrası geçersizleştirme | Locust yük testi (aşağıda), `test_onbellek.py` |
| FOG-06 HTTPS, ZAP | Caddy (HSTS), güvenlik başlıkları, CSP; kaynak sistem parolası saklanmaz | ZAP taraması (aşağıda), `test_girdi.py` |
| FOG-07 İstemde kişisel veri yok | Kişisel veri kalkanı (ad, numara, e-posta maskeleme), `istem_kaydi`, `python -m app.denetim` | `test_kalkan.py` |
| FOG-09 Kesintide son veri | Kaynak hatasında veri silinmez, `son_senkron` ve uyarı gösterilir | `test_senkron.py` |
| FOG-10 Tek komutla kurulum | `docker compose up`; demo verisi senkron hattından yüklenir | CI'da compose ile ZAP iş akışı |

Toplam **242 otomatik sunucu testi** (gerçek PostgreSQL ve Redis ile; her test geri alınan bir
işlem içinde). CI her PR'da ruff, mypy (strict), `alembic check` ve tüm testleri çalıştırır.

## 5. Ölçülebilir hedeflerin sonuçları

| Hedef | Ölçüt | Sonuç | Ayrıntı |
|---|---|---|---|
| FOG-01 | 100 eşzamanlı kullanıcı, panel ilk yükleme p95 ≤ 2 sn | **Sağlandı:** p95 200 ms (önbellek açık), 260 ms (kapalı); hata 0 | `docs/yuk-testi.md` |
| FOG-06 | HTTPS; ZAP'ta yüksek riskli bulgu = 0 | **Sağlandı:** yüksek 0, orta 1 (`style-src 'unsafe-inline'`, gerekçesiyle kabul) | `docs/guvenlik-taramasi.md` |
| FOG-07 | İstem kayıtlarında ad/numara %0 | Denetim aracı hazır: `python -m app.denetim` | Gerçek LLM ile test setinde çalıştırılacak |

## 6. Bilinen sınırlar ve sonraki işler

- Kaynak sistemlere gerçek erişim yok; bağlayıcılar sentetik veriyle çalışıyor. Gerçek
  bağlayıcı aynı arayüzü uygular, senkron hattı değişmez.
- Yük testi tek makinede yapıldı (Locust ile sunucu aynı 4 çekirdeği paylaştı); sonuç gerçek
  sunucuda daha iyi olmalı.
- CSP'de `style-src 'unsafe-inline'` MUI için gerekli; istek başına nonce ile kaldırılabilir.
- "Ne olur?" aracındaki harf notu mutlak tabloya göre bir tahmin; bağıl değerlendirme yapılmıyor
  (eşikler `HARF_ESIKLERI` ile ayarlanabilir).
- FG-13 (hatırlatmalar) arayüzde, sunucudaki etkinlik verisinden üretiliyor (`frontend/src/features/notifications`); ek uç nokta gerekmedi.
