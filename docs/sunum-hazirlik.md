# Sunum hazırlığı: Korteks'i kendi bilgisayarında açmak

Sunumdan **bir gün önce** bu adımları baştan sona bir kez dene. İlk kurulum internet ister ve
10–15 dakika sürebilir; sunum günü yalnızca `docker compose up` yeterli olur.

## 1. Gerekenler

- **Docker Desktop**, açık ve "Engine running" durumunda.
- **Git**.
- Boş portlar: **8080** (arayüz), **8000** (API), **5432** (PostgreSQL), **6379** (Redis).
  Bilgisayarda kurulu bir PostgreSQL servisi varsa 5432'yi tutuyor olabilir; sunumdan önce durdur.

## 2. Projeyi indir

> **Windows'ta önemli:** Git satır sonlarını CRLF'ye çevirirse `backend/docker-entrypoint.sh`
> konteynerde çalışmaz ve backend açılmaz. Klonlarken çeviriyi kapat:

```bash
git clone -c core.autocrlf=false https://github.com/efecanefee/bitirme_projesi_korteks.git
```

Proje zaten bilgisayarındaysa en güncel hâli çek:

```bash
git checkout main
```

```bash
git pull
```

Daha önce `core.autocrlf=true` ile klonladıysan betiği LF olarak yeniden yazdır:

```bash
git config core.autocrlf false
```

```bash
git rm --cached -r . -q && git reset --hard
```

## 3. Çalıştır

```bash
cd bitirme_projesi_korteks
```

```bash
docker compose up --build
```

`backend-1 ... Application startup complete` ve `frontend-1` satırlarını görünce hazırdır.

| Adres | Ne |
|---|---|
| http://localhost:8080 | Arayüz |
| http://localhost:8000/api/v1/docs | API belgesi (Swagger) |

Sunum günü yeniden derlemeye gerek yok: `docker compose up -d`. Kapatmak için `docker compose down`.

## 4. Demo hesapları

| Rol | E-posta | Şifre |
|---|---|---|
| Öğrenci | `deniz.yilmaz@ogr.beykent.edu.tr` | `korteks123` |
| Yönetici | `yonetici@beykent.edu.tr` | `yonetici123` |

Öğrenci ilk girişte **KVKK onay ekranını** görür. Bu bilinçli bir adım (aydınlatma metni ve rıza);
sunumda göstermeye değer. Onaylayınca panel açılır.

## 5. Önerilen sunum akışı (~10 dk)

**Öğrenci (Deniz Yılmaz)**
1. KVKK onay ekranı: zorunlu onay ve isteğe bağlı sohbet değerlendirme izni.
2. **Ana panel:** bugünkü dersler, yaklaşan sınav/ödevler, devam durumu, son senkron saatleri (OBS · Pusula · PSG).
3. **Ödevler:** "Teslim ettim" işareti (yalnızca cihazda saklanır, geri alınabilir), bekleyen teslim kartı.
4. **Not listesi** ve **"Ne olur?" simülatörü:** varsayımsal puanla dönem sonu notu ve GNO.
5. **Korti asistanı.** Denenmiş sorular:
   - *"BİL303 finalinden kaç almam gerekiyor?"* → sunucuda deterministik hesap, kaynak OBS.
   - *"Devamsızlık hakkım ne kadar kaldı?"* → ders ders kalan hak.
   - *"Yaklaşan sınavlarım neler?"* → PSG/Pusula'dan 7 günlük liste.
   - *"Mazeret sınavına nasıl başvurulur?"* → yönetmelikten, kaynak göstererek.
   - *"Kampüste otopark ücretli mi?"* → **tahmin yürütmez**, ilgili birimi önerir.
6. Ctrl+K birleşik arama, koyu tema, telefon görünümü (tarayıcıda F12 → cihaz modu; tablolar karta döner).

**Yönetici**
1. **Genel bakış:** kaynak sistem durumu, belge sayıları, asistanın 14 günlük istatistikleri.
   Özet satırlarına tıklayınca ilgili sayfa süzülmüş açılır.
2. **Belgeler:** Türkçe karakter duyarsız arama, tür filtreleri, bir belgenin **parça önizlemesi** (madde, sayfa, vektör durumu).
3. **Senkronizasyon:** sistem/durum filtreleri, **CSV/PDF/Word rapor**.
4. **Cevaplanamayan sorular:** az önce sorulan "otopark" sorusu burada görünür; "çözüldü" işaretlenip geri alınabilir.
   Bu, asistanın bilmediğini kabul edip yöneticiye geri bildirim döngüsü kurduğunu gösterir.

## 6. Asistan: Gemini mi, kural tabanlı mı?

Anahtar verilmezse asistan **kural tabanlı** çalışır. Kişisel hesaplar ve belgeden yanıtlar yine
çalışır; yukarıdaki soruların hepsi bu modda denendi. Gemini ile göstermek istersen kök dizinde
`.env` oluştur ve `docker compose up -d` ile yeniden başlat:

```
ASISTAN=app.asistan.gemini:GeminiAsistan
GEMINI_API_KEY=...
```

Sunum ortamında internet güvenilir değilse kural tabanlı mod daha güvenli seçimdir.

## 7. Bir şey ters giderse

| Belirti | Çözüm |
|---|---|
| `backend` sürekli yeniden başlıyor, logda `no such file or directory` | Satır sonu sorunu. 2. adımdaki `autocrlf` komutlarını uygula, `docker compose up --build`. |
| `port is already allocated` | O portu kullanan programı kapat (çoğunlukla yerel PostgreSQL). |
| `429 Too Many Requests` (Docker Hub) | Biraz bekleyip tekrar dene ya da Docker Desktop'ta Docker Hub hesabıyla giriş yap. |
| Arayüz açılıyor ama veri yok | `docker compose logs backend` ile bak; sıfırdan başlamak için `docker compose down -v` sonra `up --build` (demo verisi yeniden yüklenir). |

**B planı: Docker hiç çalışmazsa** arayüz sunucusuz, sahte veriyle de açılır (Node.js 22 gerekir):

```bash
cd frontend
```

```bash
npm install
```

```bash
npm run dev
```

http://localhost:5173 adresinde aynı ekranlar örnek veriyle gelir. Giriş için 4. adımdaki hesapları kullan.
