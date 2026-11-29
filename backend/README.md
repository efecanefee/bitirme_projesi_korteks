# Korteks – Sunucu (Backend)

FastAPI + PostgreSQL (pgvector) + Redis. İstemciyle sözleşme: [`../docs/openapi.yaml`](../docs/openapi.yaml).
Tüm uç noktalar `/api/v1` altındadır; canlı belge: `http://localhost:8000/api/v1/docs`.

## Hızlı başlangıç

Tüm yığın (önerilen):

```bash
docker compose up --build        # depo kökünde
```

Yalnızca sunucuyu yerelde geliştirmek için (DB ve Redis compose'dan):

```bash
docker compose up -d db redis
cd backend
python3.12 -m venv .venv && . .venv/bin/activate
pip install -e '.[dev]'
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload    # http://localhost:8000
```

İstemciyi bu sunucuya bağlamak için `frontend/.env.development` içinde `VITE_USE_MOCKS=false`.

## Demo verisi

`python -m app.seed` boş veritabanına istemcideki sahte veri servisiyle (`frontend/src/mocks/data.ts`)
aynı içeriği yükler; tarihler bugüne göre göreli üretilir. Doluysa dokunmaz; `--sifirla` tüm
tabloları boşaltıp yeniden yükler. Compose'da `DEMO_VERISI=1` (varsayılan) ile açılışta kendiliğinden
çalışır.

| Hesap | E-posta | Şifre |
|---|---|---|
| Öğrenci | deniz.yilmaz@ogr.beykent.edu.tr | korteks123 |
| Öğrenci (veri yalıtımı testi) | ece.kaya@ogr.beykent.edu.tr | korteks123 |
| Yönetici | yonetici@beykent.edu.tr | yonetici123 |

## Komutlar

| Komut | Ne yapar |
|---|---|
| `pytest -q` | Testler (`ENTEGRASYON=1` ile gerçek DB/Redis testleri de çalışır) |
| `ruff check . && ruff format --check .` | Lint ve biçim |
| `mypy app` | Tip kontrolü (strict) |
| `alembic upgrade head` | Şemayı güncelle |
| `alembic revision --autogenerate -m "aciklama"` | Modellerden yeni göç üret |
| `alembic check` | Modeller ile göçler arasında fark var mı (CI'da da çalışır) |
| `python -m app.seed [--sifirla]` | Demo verisini yükle |

## Sağlık uç noktaları

| Yol | Anlamı |
|---|---|
| `GET /api/v1/saglik` | Canlılık: süreç ayakta (Docker HEALTHCHECK bunu kullanır) |
| `GET /api/v1/saglik/hazir` | Hazırlık: veritabanı ve Redis erişilebilir mi; değilse 503 |

## Kimlik doğrulama

| Uç nokta | Not |
|---|---|
| `POST /auth/login` | E-posta büyük/küçük harf ve boşluk duyarsız. Yanlış şifre ile olmayan hesap aynı yanıtı verir (ve aynı sürede). E-posta+IP başına 15 dk'da 5 hatalı denemeden sonra 429 |
| `GET /auth/me` | Oturumdaki kullanıcı + güncel KVKK rızası |
| `POST /auth/logout` | Belirteç süresi dolana kadar Redis'te iptal listesine alınır; her durumda 204 |
| `PUT /auth/riza` | Yalnızca `KVKK_SURUMLERI` içindeki metin sürümleri kabul edilir; her değişiklik yeni satır (geçmiş korunur) |

- JWT (HS256), 8 saat; içinde `sub`, `rol`, `jti`, `exp`. Her istekte kullanıcı DB'den okunur:
  pasife alınan hesabın belirteci hemen geçersizleşir.
- Uç noktalarda yetki: `AktifKullanici`, `Ogrenci`, `Yonetici` bağımlılıkları (`app/api/deps.py`).
  Yanıtlar: 401 `"Oturum süresi doldu, tekrar giriş yap."`, 403 `"Bu işlem için yetkin yok."`
- `ORTAM=uretim` iken varsayılan/kısa `JWT_SECRET` veya `BCRYPT_TURU < 12` ile sunucu açılmaz.

## Öğrenci uç noktaları

| Uç nokta | Erişim | Not |
|---|---|---|
| `GET /panel` | öğrenci | Bugünkü dersler (İstanbul saatine göre), en yakın 4 sınav/ödev, devam (en çok kullanılan önce), GNO + son 2 not, son 3 duyuru, dönem/hafta/açıklama |
| `GET /dersler`, `/notlar`, `/devam` | öğrenci | Yalnızca aktif dönem |
| `GET /dersler/{kod}` | öğrenci | Aktif dönemde kayıtlı değilse 404 |
| `GET /etkinlikler?baslangic&bitis[&tur]` | öğrenci | Sınırlar dahil; saat dilimli tarih zorunlu; en fazla 400 gün |
| `GET /akademik-takvim[?donem]` | herkes | OBS akademik takvimi; dönem verilmezse aktif dönem; bilinmeyen dönem 404 |
| `GET /transkript` | öğrenci | Dönem başına dersler, YANO ve o döneme kadarki AGNO (paneldeki GNO ile aynı hesap); harfi kesinleşmemiş dönemin YANO'su `null` |
| `GET /mufredat` | öğrenci | Bölümün yarıyıllara göre ders planı (AKTS bilgi paketi); her dersin durumu (tamamlandı / alınıyor / kaldı / alınmadı) öğrencinin kayıtlarından. Bölümü yoksa 404 |
| `GET /profil` | öğrenci | Kimlik, bölüm/program ve danışman bilgisi |
| `GET /duyurular`, `POST /duyurular/{id}/okundu` | herkes | Derse bağlı duyuru yalnızca o derse kayıtlıya; yönetici genel duyuruları görür. Okundu öğrenci başına. `kategori`: akademik, sinav, ders, etkinlik, genel |
| `GET /senkron/ozet` | herkes | Sistem başına son başarılı senkron ve son çalışmanın durumu (FOG-09) |

- **Veri yalıtımı (FG-10):** tüm öğrenci sorguları `app/services/ogrenci.py` içinde ve
  `DersKaydi.ogrenci_id` ile başlar; testler ikinci öğrenciyle (Ece) doğrular.
- **Aktif dönem ve hafta** `akademik_donem` / `akademik_takvim` tablolarından hesaplanır.
- **GNO:** harf notu kesinleşmiş derslerin AKTS ağırlıklı ortalaması (`GNO_AGIRLIGI=kredi` ile
  kredi ağırlıklı). Katsayısı olmayan notlar (ör. MU) dışarıda kalır.
- **Sözleşme testi:** `tests/sozlesme.py` yanıtları `docs/openapi.yaml`'a karşı katı doğrular:
  şemadaki her alan yanıtta olmalı, fazlası olmamalı.

## Panel önbelleği ve yük testi (FOG-01)

- `/panel` Redis'te en fazla `PANEL_ONBELLEK_SN` saniye (varsayılan 60, `0` = kapalı) tutulur.
  Anahtar `korteks:panel:{sürüm}:{öğrenci}:{gün}`; yanıttaki `X-Onbellek` başlığı `hit`, `miss`
  veya `kapali` der.
- Başarılı her senkron sürümü artırır: tüm paneller tek işlemle yenilenir. Duyuru okundu
  işareti yalnızca o öğrencinin panelini siler. Hatalı senkron önbelleğe dokunmaz.
- Redis'e ulaşılamazsa panel doğrudan veritabanından hesaplanır; istek düşmez.
- Yük testi: `yuk/README.md` (Locust, 100 eşzamanlı kullanıcı). Sonuçlar `docs/yuk-testi.md`.

## HTTPS ve güvenlik (FOG-06)

- **HTTPS:** `docker compose --profile https up -d` → https://localhost (Caddy, `deploy/Caddyfile`).
  HTTP 308 ile HTTPS'e yönlenir; HSTS bir yıl. Yerelde Caddy'nin kendi sertifikası kullanılır
  (`docker compose exec caddy caddy trust` ile tarayıcıya güvenilir yapılır). Gerçek sunucuda
  `DOMAIN=<alan adı> TLS=<yönetici e-postası>` verilince sertifika Let's Encrypt'ten alınır.
- **Başlıklar** (`frontend/guvenlik-basliklari.conf`, her nginx bloğuna eklenir): CSP
  (`script-src 'self'`, satır içi betik ve eval yok), `X-Frame-Options: DENY`, `nosniff`,
  `Referrer-Policy`, `Permissions-Policy`, COOP/CORP. `style-src 'unsafe-inline'` MUI için gerekli.
- **OWASP ZAP:** `.github/workflows/zap.yml` (elle ve haftalık): arayüz taraması + OpenAPI'den
  token'lı API taraması; yüksek riskli bulgu varsa iş kırmızı. Sonuçlar `docs/guvenlik-taramasi.md`.
- **Girdi:** yol, sorgu ya da gövdede NUL karakteri 500 yerine 422 döner.
- **Loglar:** erişim logunda IP'nin son kısmı maskelenir (`app/core/log.py`, Caddy'de `ip_mask`);
  Authorization başlığı ve istek gövdesi loglanmaz.

## Deterministik araçlar (FG-09)

LLM aritmetik yapmaz; hesap `app/services/araclar.py` içinde yapılır, LLM yalnızca sonucu açıklar.

| Araç | Erişim | Not |
|---|---|---|
| `final_gerekli_puan` | `GET /araclar/final-gerekli-puan/{kod}` | Rapor 5.3 sözde kodu: `maks((eşik − mevcut) / a_f, alt)`, tavan; >100 ulaşılamaz, ≤0 zaten geçti, final öncesi not yoksa veri_yok. Adımlar ve formül Türkçe biçimli |
| `ne_olur` | `POST /araclar/ne-olur/{kod}` (asistanda `baglam.ne_olur(kod, {final: 70})`) | Varsayımsal puanlarla dönem sonu = Σ puan · ağırlık; bütünleme finalin yerine geçer. Tahmini harf mutlak tablodan (`HARF_ESIKLERI`, varsayılan AA 90 … DD 60, FD 50); final alt sınırı sağlanmazsa FF. GNO'nun bu harfle nasıl değişeceği. Puanı bilinmeyen değerlendirme varsa `eksik`. Sonuçta "tahmindir" uyarısı |
| `kalan_devamsizlik` | servis (asistan) | Katılmadı sayısı; izinli hak yemez. `guvenli` / `son_hak` / `doldu` |
| `yaklasan_etkinlikler` | servis (asistan) | Önümüzdeki 7 gündeki sınav (PSG) ve ödevler (Pusula) |

- Hesap `Decimal` iledir: kayan noktada `(60 − 60 × 0,3) ÷ 0,7` = 60,00000000000001 çıkar ve
  tavan 61 olurdu (istemcideki başvuru uygulamasında bu hata vardır); doğrusu 60.
- Birim testleri istemcideki başvuru testleriyle (`frontend/src/mocks/tools.test.ts`) birebir aynıdır.

## Senkronizasyon (İP-3)

```
OBS / Pusula / PSG ──► bağlayıcı ──► SenkronPaketi ──► senkron koşucusu ──► ortak veri modeli
                      (app/integrations)  (ortak tipler)    (app/sync/calistirici.py)
```

- **Bağlayıcılar** (`app/integrations/`): her sistem `Baglayici` arayüzünü uygular ve kendi
  biçimini ortak kayıt tiplerine (`kayitlar.py`) çevirir. Salt okur. Şimdilik sentetik
  bağlayıcılar (rapor B2); gerçek erişim gelince yalnızca `getir()` yazılır ve
  `BAGLAYICI_TURU` değiştirilir.
- **Sistemler arası eşleme:** dersler her yerde **ders kodu + dönem**, öğrenciler **öğrenci
  numarası** ile anılır; Pusula ve PSG kayıtları OBS'deki derslere böyle bağlanır.
- **Koşucu:** paketi tek işlemde yazar. `(kaynak_sistem, dis_kimlik)` üzerinden upsert; yalnızca
  içeriği değişen satır güncellenir, aynı paket ikinci kez gelince hiçbir şey değişmez
  (`son_senkron` ilerler). Pakette olmayan kayıt silinir; bir tür için hiç kayıt gelmediyse
  silme yapılmaz (boş yanıt koruması). Eşleşmeyen kayıt (bilinmeyen ders/öğrenci) atlanır.
- **FOG-09:** bağlayıcı hatası, 30 sn zaman aşımı veya yazma hatasında hiçbir değişiklik
  kalmaz; son başarılı veri tarihiyle gösterilmeye devam eder, günlüğe Türkçe hata yazılır.
- **Eşzamanlılık:** aynı sistem için aynı anda tek senkron (Redis kilidi; uç nokta 409).
- **Günlük** (`senkron_log`): eklenen, güncellenen, silinen, atlanan sayıları ve başlatan yönetici.
- **İşçi** (`app/worker.py`, compose'da `worker`): açılışta ve `SENKRON_ARALIGI_DK`'da bir
  OBS → Pusula → PSG sırasıyla senkronlar. `POST /yonetici/senkron/{sistem}` işi kuyruğa koyar,
  bitmesini en fazla 35 sn bekleyip sonucu döndürür. İşçisiz geliştirmede `SENKRON_KIPI=aninda`.
- **Demo verisi** de bu hattan yüklenir: `app.seed` hesapları açar, sonra üç sentetik
  bağlayıcıyla senkron çalıştırır.
- **Kesinti demosu:** `SENTETIK_HATA_ORANI=0.5 docker compose up` ile senkronların yarısı
  hata verir; panel son başarılı veriyi göstermeye devam eder.

## Belgeler (FG-06)

| Uç nokta | Not |
|---|---|
| `GET /yonetici/belgeler` | Tüm sürümler, yeniden eskiye; `parca_sayisi` gerçek parça sayısı |
| `POST /yonetici/belgeler` | `multipart`: `dosya`, `baslik`, `tur`. 201 döner, indeksleme arka planda |
| `PATCH /yonetici/belgeler/{id}` | `aktif_mi`. Bir sürümü etkinleştirmek aynı başlığın diğerlerini pasife alır |
| `POST /yonetici/belgeler/{id}/yeniden-indeksle` | 202; ör. gömücü (`GOMUCU`) sonradan takılınca. Eski parçalar yeni indeks yazılana kadar aramada kalır. Zaten işleniyorsa 409 |
| `POST /yonetici/belgeler/yeniden-indeksle` | 202 `{sirada}`: tüm aktif sürümler (işlenmekte olanlar hariç) |

- **Doğrulama:** tür uzantıyla değil içerikle denetlenir (PDF imzası, DOCX içinde
  `word/document.xml`, TXT için UTF-8). En fazla 20 MB (`BELGE_AZAMI_MB`); dosya okunurken
  sınır aşılırsa 413. Aynı dosya zaten aktif sürümse 409.
- **Sürümleme:** aynı başlık yeni sürüm olur, öncekiler pasife alınır; eşzamanlı yüklemelerde
  sürüm numarası çakışmasın diye aynı başlığın satırları kilitlenir.
- **Saklama:** dosyalar içerik özetiyle (sha256) `BELGE_DIZINI` altına yazılır; Docker'da
  `belgeler` volume'u backend ve işçi arasında paylaşılır.
- **İndeksleme** (`app/rag/`, işçide `belge_indeksle`): metin çıkarma (pypdf, python-docx) →
  parçalama → embedding → `belge_parcasi`. Durum: `bekliyor → isleniyor → hazir | hatali`
  (hata mesajı `indeks_hatasi`'nda; ör. taranmış PDF: OCR kapsam dışı).
- **Parçalama** (rapor 5.2): her madde ayrı parça (kaynak "Madde 24" diye gösterilebilsin);
  500 kelimeyi aşan madde cümle sonlarından ~400 kelimelik, 50 kelime örtüşmeli parçalara
  bölünür; maddesiz metin 300–500 kelimelik parçalara toplanır; parça sayfa bilgisini taşır.
- **YZ ekibi için takma noktası:** `app/rag/gomucu.py` içindeki `Gomucu` protokolü
  (`boyut`, `async gom(metinler)`). `GOMUCU=paket.modul:Sinif` ile takılır; boyut
  `EMBEDDING_BOYUTU` (1024) ile uyuşmazsa indeksleme açık bir hatayla durur. Takılı değilse
  parçalar embedding'siz yazılır, Türkçe tam metin araması yine çalışır.
- **Demo belgeleri** de bu hattan geçer: metin depoya TXT olarak yazılıp indekslenir.

## Asistan (FG-07..12, FOG-07)

| Uç nokta | Not |
|---|---|
| `POST /asistan/mesajlar` | `soru` (≤1000), `sohbet_id?`, `ders_kodu?`. Geçerli KVKK onayı gerekir (403); öğrenci başına dakikada 20 soru (429); asistan 25 sn'de yanıt vermezse 503 |
| `GET /asistan/sohbetler`, `GET /asistan/sohbetler/{id}/mesajlar` | Yalnızca kendi sohbetleri; başkasınınki 404 |
| `POST /asistan/mesajlar/{id}/geri-bildirim` | `deger`: -1 / 1 (FG-11) |

**YZ modülünü takmak (Ahmet):** `app/asistan/arayuz.py`

```python
class BenimAsistanim:
    async def yanitla(self, soru: str, baglam: AsistanBaglami) -> YanitTaslagi: ...
```

`ASISTAN=paket.modul:Sinif` ile takılır; tanımlı değilse **kural tabanlı yer tutucu**
(`app/asistan/kural_tabanli.py`, istemcideki sahte asistanla aynı akış, LLM yok) çalışır.
`baglam` öğrencinin adını/numarasını içermez; sunduğu her şey oturumdaki öğrenciyle sınırlıdır:

| Bağlam | Ne verir |
|---|---|
| `dersler`, `ders_kodu`, `simdi` | Aktif dönem dersleri (kod, ad); soru bir ders sayfasından geldiyse kodu |
| `final_gerekli_puan(kod)` | FG-09 aracı (adımlar ve formülle) |
| `kalan_devamsizlik(kod?)` | Kullanılan/kalan hak, `guvenli` / `son_hak` / `doldu` |
| `yaklasan_etkinlikler(gun=7)`, `sinavlar()` | PSG sınavları ve Pusula ödevleri |
| `belge_ara(sorgu, k=5)` | Aktif, indeksi hazır belgelerde arama; benzerlik 0–1 (yer tutucu: Türkçe tam metin + gömücü takılıysa vektör) |
| `llm(istem, cagir, saglayici)` | LLM çağrısı **buradan** yapılır: istem kişisel veri kalkanından geçer ve `istem_kaydi`'na yazılır |

`YanitTaslagi.kaynaklar` sözleşmedeki `YanitKaynagi` biçiminde olmalı (`belge`,
`kisisel_veri`, `arac`); uymazsa yanıt kaydedilmez, öğrenciye 502 döner.

- **Bulunamadı (FG-08, FG-12):** `niyet=bulunamadi` yanıtlar `cevaplanamayan_soru`'ya yazılır;
  aynı soru (normalize) tekrar gelince sayaç artar, çözüldü işareti kalkar. Yönetici paneline
  gideceği için soru kişisel veri kalkanından geçirilerek saklanır.
- **KVKK:** sohbet değerlendirme izni kapalıysa mesaj `degerlendirmeye_dahil=false` işaretlenir.
- **FOG-07:** kalkan (`app/asistan/kalkan.py`) öğrencinin adını/soyadını (Türkçe büyük-küçük
  harf ve eklerle), numarasını, e-postasını ve genel 10–11 haneli numara/e-posta kalıplarını
  maskeler. `python -m app.denetim` tüm istem kayıtlarını tüm kullanıcıların kimliklerine karşı
  tarar ve temiz oranını yazar; ihlal varsa çıkış kodu 1 (CI'da çalışır).

## Veri modeli

| Tablo | Not |
|---|---|
| `bolum`, `danisman` | ER'deki `KULLANICI.bolum_id`, `danisman_id`. OBS'den gelir; danışman sisteme giriş yapmaz |
| `kullanici`, `riza` | Rol (`ogrenci`/`yonetici`), bcrypt şifre özeti. KVKK onayları geçmişiyle tutulur; güncel olan en sonuncusudur |
| `ders`, `ders_oturumu` | Ders ortaktır; haftalık program derse bağlıdır |
| `ders_kaydi` | Öğrenci ↔ ders. Öğrenci verisi her zaman bunun üzerinden süzülür (FG-10) |
| `degerlendirme`, `devamsizlik` | Ders kaydına bağlı (OBS) |
| `etkinlik`, `duyuru`, `duyuru_okundu` | PSG sınavlarında `sinav_turu` (FG-03). Sınav/ödev/materyal/sanal sınıf ve duyurular; `ders_id` boşsa herkese açık. Okundu bilgisi öğrenci başına |
| `senkron_log` | Her senkronizasyon çalışması: durum, hata, eklenen/güncellenen/silinen/atlanan (FOG-09) |
| `belge`, `belge_parcasi` | Sürümlü RAG belgeleri; aynı başlığın tek aktif sürümü olur. Parçada `embedding vector(1024)` (HNSW, kosinüs) ve Türkçe tam metin `arama tsvector` (GIN) |
| `sohbet`, `sohbet_mesaji` | Asistan geçmişi; `kaynaklar` JSONB (sözleşmedeki `YanitKaynagi[]`) |
| `istem_kaydi` | LLM'e giden her istem (kalkandan geçmiş hâli, maskelenen öğe sayısı) — FOG-07 denetimi |
| `akademik_donem`, `akademik_takvim` | Dönem başlangıcı/hafta sayısı ve takvim olayları (kayıt, ara sınav, final, tatil…) (FG-02) |
| `cevaplanamayan_soru` | FG-12; aynı soru (normalize edilmiş) tekrar gelirse `tekrar` artar |

- Senkronlanan her tabloda `kaynak_sistem`, `dis_kimlik`, `son_senkron` vardır; `(kaynak_sistem, dis_kimlik)`
  benzersizdir ve senkronizasyon bu çift üzerinden idempotent upsert yapar.
- Enum'lar yerel PG enum değil `VARCHAR + CHECK`'tir; yeni değer eklemek tek satırlık göçtür.
- **YZ ekibi için:** embedding boyutu `app/models/belge.py` içindeki `EMBEDDING_BOYUTU` (1024). Farklı
  boyutlu bir model seçilirse yeni göç gerekir; demo parçalarının `embedding` alanı boştur.

## Ara rapora uyum

Ara rapordaki (11.11.2026) ön tasarımdan bilinçli farklar. Final raporunda ER diyagramı (Şekil 3)
bunlara göre güncellenmeli (İP-9):

| Raporda | Uygulamada | Gerekçe |
|---|---|---|
| Duyurular `ETKINLIK` içinde (`tur=duyuru`) | Ayrı `DUYURU` + `DUYURU_OKUNDU` | API sözleşmesinde yayınlayan, özet ve öğrenci başına okundu bilgisi var |
| `SOHBET_MESAJI.kullanici_id` | `SOHBET` → `SOHBET_MESAJI` | Sohbet geçmişi ekranı (FG-11) sohbet başlıkları ister |
| — | `RIZA` | KVKK aydınlatma/rıza geçmişi (Tablo 1, R4) |
| — | `DERS_OTURUMU` | Haftalık ders programı, bugünkü dersler (FG-04) |
| — | `CEVAPLANAMAYAN_SORU` | FG-12 yönetici takibi |
| — | `AKADEMIK_DONEM`, `AKADEMIK_TAKVIM` | FG-02 akademik takvim; panelde dönem/hafta |
| `DERS` | + `akts` | Transkript ve AKTS ağırlıklı GNO |
| `DERS` | + `gecme_notu`, `final_alt_siniri` | Bölüm 5.3: ders bazında parametre |
| Anahtar kelime araması `rank_bm25` | `BELGE_PARCASI.arama` (Türkçe `tsvector`) da hazır | Hangisinin kullanılacağına RAG hattında (İP-5) karar verilir |

Rapordan sunucu tarafına düşen ve sonraki adımlarda yapılacak işler:
FOG-01 Locust yük testi (100 kullanıcı, p95 ≤ 2 sn) · FOG-06 HTTPS ve OWASP ZAP taraması ·
FG-13 hatırlatmalar (isteğe bağlı).

## Klasör yapısı

```
app/
  main.py         Uygulama, Türkçe hata gövdesi {"detail": ...}
  config.py       Ortam değişkenleri (bkz. .env.example)
  db.py           Asenkron SQLAlchemy motoru ve oturum bağımlılığı
  models/         ER diyagramı tabloları (enums.py: sözleşmedeki enum değerleri)
  core/           Güvenlik (bcrypt, JWT), Redis istemcisi
  schemas/        Pydantic şemaları (sözleşmedeki adlarla)
  services/       İş mantığı (uç noktalardan bağımsız)
  integrations/   Bağlayıcı arayüzü, ortak kayıt tipleri, sentetik OBS/Pusula/PSG
  asistan/        Asistan arayüzü, bağlam, kişisel veri kalkanı, arama, kural tabanlı yer tutucu
  denetim.py      FOG-07 istem kaydı denetimi
  rag/            Belge saklama, metin çıkarma, parçalama, indeksleme, Gomucu arayüzü
  sync/           Senkron koşucusu ve kuyruk
  worker.py       arq işçisi (zamanlanmış/elle senkron)
  seed.py         Demo verisi
  api/deps.py     Ortak bağımlılıklar (oturum, rol)
  api/v1/         Uç noktalar
alembic/          Şema göçleri
tests/            pytest
```

## Yol haritası

1. İskelet, sağlık uç noktası, compose, CI ✓
2. Veri modeli, göçler ve demo verisi (seed) ✓
3. Kimlik doğrulama (JWT, rol, KVKK rızası) ✓
4. Öğrenci uç noktaları (panel, dersler, notlar, devam, etkinlikler, duyurular) ✓
5. Deterministik araçlar (FG-09): `final_gerekli_puan`, kalan devamsızlık, yaklaşan sınav/ödev ✓
6. OBS / Pusula / PSG sentetik bağlayıcıları ve senkronizasyon (İP-3; akademik takvim, PSG sınav türü) ✓
7. Belge yükleme, sürümleme ve indeksleme altyapısı ✓
8. Asistan altyapısı (RAG modülü YZ ekibinden takılır; FOG-07 istem kaydı ve denetimi) ✓
9. Yönetici istatistikleri ✓
10. Sözleşme genişletme: akademik takvim (FG-02), PSG sınav türü (FG-03), transkript (YANO/AGNO), profil ve danışman, müfredat / AKTS bilgi paketi,
    duyuru kategorisi, "ne olur?" aracı ✓
11. Performans: Redis panel önbelleği, Locust yük testi (FOG-01; panel ilk yükleme p95 200 ms) ✓
12. Güvenlik: HTTPS (Caddy), CSP/HSTS, OWASP ZAP taraması (FOG-06), loglarda IP maskeleme ✓
