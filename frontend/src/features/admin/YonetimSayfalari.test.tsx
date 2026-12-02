import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { girisYap, renderRoute } from '@/test/render';
import { server } from '@/test/server';
import { AdminOverviewPage } from './AdminOverviewPage';
import { UnansweredPage } from './UnansweredPage';
import { SyncPage } from './SyncPage';
import { DocumentsPage } from './DocumentsPage';

const hata = (yol: string) =>
  server.use(http.get(`*/api/v1${yol}`, () => HttpResponse.json({ detail: 'Sunucuya ulaşılamıyor.' }, { status: 503 })));

describe('Genel bakış', () => {
  it('hedef göstergelerini ve açık soruları gösterir', async () => {
    girisYap('yonetici');
    renderRoute(<AdminOverviewPage />, { path: '/yonetim', url: '/yonetim' });
    expect(await screen.findByText('Ortalama yanıt süresi')).toBeInTheDocument();
    expect(screen.getAllByText(/Hedef karşılanıyor/).length).toBeGreaterThan(0);
  });

  it('cevaplanamayan sorular yüklenemezse kartta hata gösterir', async () => {
    hata('/yonetici/cevaplanamayan');
    girisYap('yonetici');
    renderRoute(<AdminOverviewPage />, { path: '/yonetim', url: '/yonetim' });
    expect(await screen.findByText('Sunucuya ulaşılamıyor.')).toBeInTheDocument();
  });
});

describe('Cevaplanamayan sorular', () => {
  it('hata varken “açık soru yok” demez', async () => {
    hata('/yonetici/cevaplanamayan');
    girisYap('yonetici');
    renderRoute(<UnansweredPage />, { path: '/yonetim/cevaplanamayan', url: '/yonetim/cevaplanamayan' });
    expect(await screen.findByText('Sunucuya ulaşılamıyor.')).toBeInTheDocument();
    expect(screen.queryByText('Açık soru yok')).not.toBeInTheDocument();
  });

  it('filtre düğmelerinde sayıları gösterir', async () => {
    girisYap('yonetici');
    renderRoute(<UnansweredPage />, { path: '/yonetim/cevaplanamayan', url: '/yonetim/cevaplanamayan' });
    expect(await screen.findByRole('button', { name: /^Hepsi \(\d+\)$/ })).toBeInTheDocument();
  });
});

describe('Senkronizasyon', () => {
  it('onaydan sonra başlatır ve sonucu bildirir', async () => {
    girisYap('yonetici');
    renderRoute(<SyncPage />, { path: '/yonetim/senkronizasyon', url: '/yonetim/senkronizasyon' });
    const kart = await screen.findByRole('region', { name: 'PSG senkronizasyonu' });
    await userEvent.click(within(kart).getByRole('button', { name: 'Şimdi senkronize et' }));
    const pencere = await screen.findByRole('dialog');
    await userEvent.click(within(pencere).getByRole('button', { name: 'Başlat' }));
    expect(await screen.findByText('PSG senkronizasyonu başlatıldı.')).toBeInTheDocument();
  });
});

describe('Belgeler: pasife alma', () => {
  it('pasife almadan önce onay ister', async () => {
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    const anahtarlar = await screen.findAllByRole('switch', { name: / aktif$/ });
    const acik = anahtarlar.find((a) => (a as HTMLInputElement).checked)!;
    await userEvent.click(acik);
    const pencere = await screen.findByRole('dialog', { name: 'Belge pasife alınsın mı?' });
    await userEvent.click(within(pencere).getByRole('button', { name: 'Vazgeç' }));
    expect(acik).toBeChecked();
  });
});

describe('Belgeler: sürümler (FG-06)', () => {
  it('varsayılan görünüm başlık başına tek satır gösterir', async () => {
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    expect(await screen.findByRole('button', { name: /^Güncel sürümler \(\d+\)$/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('· 2 sürüm')).toBeInTheDocument();
  });

  it('yeni sürüm yüklerken hangi sürümün pasife alınacağını söyler', async () => {
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    await userEvent.click(await screen.findByRole('button', { name: 'Sınav Uygulama Yönergesi: yeni sürüm yükle' }));
    const pencere = await screen.findByRole('dialog');
    expect(within(pencere).getByRole('combobox', { name: /Başlık/ })).toHaveValue('Sınav Uygulama Yönergesi');
    expect(within(pencere).getByText(/v2 aktif\. Yüklenen dosya v3 olacak/)).toBeInTheDocument();
  });
});

describe('Menü', () => {
  it('yönetici menüsünde öğrenci sayfaları yok', async () => {
    const { Sidebar } = await import('@/components/layout/Sidebar');
    girisYap('yonetici');
    renderRoute(<Sidebar />, { path: '*', url: '/yonetim' });
    expect(await screen.findByRole('link', { name: /Genel Bakış/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Derslerim/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Korteks Asistan/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Gizlilik ve KVKK/ })).toBeInTheDocument();
  });
});

describe('Genel bakış: sistem durumu (Güz)', () => {
  it('kaynak sistem ve belge özetlerini gösterir', async () => {
    girisYap('yonetici');
    renderRoute(<AdminOverviewPage />, { path: '/yonetim', url: '/yonetim' });
    expect(await screen.findByText(/aktif belge aramaya katılıyor/)).toBeInTheDocument();
    expect(screen.getAllByText(/Son başarılı/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Belgeleri yönet' })).toHaveAttribute('href', '/yonetim/belgeler');
  });
});

describe('Belgeler: yükleme (FG-06)', () => {
  it('dosyayı yükler ve pencereyi kapatır', async () => {
    // jsdom'un File nesnesi XHR gövdesinde sahte servise File olarak ulaşmıyor; arayüz akışı burada sınanır
    server.use(
      http.post('*/api/v1/yonetici/belgeler', () =>
        HttpResponse.json(
          { id: 99, ders_id: null, baslik: 'Kütüphane Yönergesi', tur: 'yonetmelik', surum: 1, aktif_mi: true, yukleme_tarihi: new Date().toISOString(), parca_sayisi: 0, indeks_durumu: 'bekliyor', indeks_hatasi: null, dosya_adi: 'Kütüphane Yönergesi.txt', boyut_bayt: 7 },
          { status: 201 },
        ),
      ),
    );
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    await userEvent.click(await screen.findByRole('button', { name: 'Belge yükle' }));
    const pencere = await screen.findByRole('dialog');
    const girdi = pencere.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(girdi, { target: { files: [new File(['madde 1'], 'Kütüphane Yönergesi.txt', { type: 'text/plain' })] } });
    expect(within(pencere).getByText('Yeni belge: v1 olarak eklenip indekslenecek.')).toBeInTheDocument();
    await userEvent.click(within(pencere).getByRole('button', { name: 'Yükle' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('Belgeler: indeksleme hatası (FG-06)', () => {
  it('hatalı belgenin nedenini ve dosya bilgisini gösterir', async () => {
    server.use(
      http.get('*/api/v1/yonetici/belgeler', () =>
        HttpResponse.json([
          { id: 50, ders_id: null, baslik: 'Taranmış Yönerge', tur: 'yonetmelik', surum: 1, aktif_mi: true, yukleme_tarihi: '2026-12-01T10:00:00Z', parca_sayisi: 0, indeks_durumu: 'hatali', indeks_hatasi: 'PDF metin içermiyor; OCR kapsam dışıdır.', dosya_adi: 'taranmis.pdf', boyut_bayt: 1048576 },
        ]),
      ),
    );
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    expect(await screen.findByText('taranmis.pdf · 1 MB')).toBeInTheDocument();
    await userEvent.hover(screen.getByText('Hata'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('OCR kapsam dışıdır');
  });
});

describe('Senkronizasyon: filtreler (FG-02/03)', () => {
  it('sistem çipi günlüğü süzer ve adres satırına yazar', async () => {
    girisYap('yonetici');
    const { router } = renderRoute(<SyncPage />, { path: '/yonetim/senkronizasyon', url: '/yonetim/senkronizasyon' });
    const grup = await screen.findByRole('group', { name: 'Sistem' });
    await userEvent.click(within(grup).getByRole('button', { name: /^PSG/ }));
    expect(router.state.location.search).toContain('sistem=PSG');
    const tablo = screen.getByRole('table', { name: 'Senkronizasyon geçmişi' });
    const satirlar = within(tablo).getAllByRole('row').slice(1);
    expect(satirlar.length).toBeGreaterThan(0);
    satirlar.forEach((r) => expect(r).toHaveTextContent('PSG'));
    await userEvent.click(screen.getByRole('button', { name: 'Filtreleri temizle' }));
    expect(router.state.location.search).not.toContain('sistem=');
  });
});

describe('Belgeler: arama ve filtreler (FG-06)', () => {
  it('Türkçe karakter duyarsız arar ve tür çipiyle süzer', async () => {
    girisYap('yonetici');
    const { router } = renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Belgelerde ara' }), 'sinav uygulama');
    expect(router.state.location.search).toContain('ara=');
    expect(screen.getByText('Sınav Uygulama Yönergesi')).toBeInTheDocument();
    expect(screen.queryByText('2026–2027 Akademik Takvim')).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('group', { name: 'Tür' })).getByRole('button', { name: /^Duyuru/ }));
    expect(await screen.findByText('Bu filtrelere uyan belge yok')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Filtreleri temizle' })[0]!);
    expect(await screen.findByText('2026–2027 Akademik Takvim')).toBeInTheDocument();
  });
});

describe('Belgeler: parçalar (FG-06)', () => {
  it('belgenin parçalarını madde bilgisiyle yan panelde gösterir', async () => {
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    await userEvent.click(await screen.findByRole('button', { name: 'MAT301 Ders İzlencesi v1: parçaları göster' }));
    const liste = await screen.findByRole('list', { name: 'MAT301 Ders İzlencesi parçaları' });
    expect(within(liste).getAllByRole('listitem')).toHaveLength(6);
    expect(within(liste).getByText('Madde 1')).toBeInTheDocument();
    expect(screen.getByText('6 parça · 6 tanesi vektörlendi')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Paneli kapat' }));
    await waitFor(() => expect(screen.queryByRole('list', { name: 'MAT301 Ders İzlencesi parçaları' })).not.toBeInTheDocument());
  });
});

describe('Belgeler: yükleme penceresi', () => {
  it('belge türü yerel seçim kutusudur ve var olan başlıkta türü kendisi seçer', async () => {
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    await userEvent.click(await screen.findByRole('button', { name: '2026–2027 Akademik Takvim: yeni sürüm yükle' }));
    const pencere = await screen.findByRole('dialog');
    const tur = within(pencere).getByRole('combobox', { name: 'Belge türü' });
    expect(tur.tagName).toBe('SELECT');
    expect(tur).toHaveValue('akademik_takvim');
    await userEvent.selectOptions(tur, 'duyuru');
    expect(tur).toHaveValue('duyuru');
  });
});

describe('Yönetim sayfa turları', () => {
  it('"?" bulunulan yönetim sayfasının adını söyler ve o sayfanın turunu açar', async () => {
    const { TanitimTuru } = await import('@/features/tour/TanitimTuru');
    const { useTurStore } = await import('@/features/tour/turStore');
    girisYap('yonetici');
    useTurStore.setState({ tamamlandi: true, gorulen: {}, acik: false, aktif: null, adim: 0 });
    renderRoute(
      <>
        <SyncPage />
        <TanitimTuru kendiligindenBaslat={false} />
      </>,
      { path: '/yonetim/senkronizasyon', url: '/yonetim/senkronizasyon' },
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Senkronizasyon sayfa turunu başlat' }));
    expect(await screen.findByText(/Senkronizasyon · Adım 1 \//)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(useTurStore.getState().gorulen.yonetimSenkron).toBe(true);
  });

  it('yöneticide öğrenci tanıtım turu kendiliğinden açılmaz', async () => {
    const { TanitimTuru } = await import('@/features/tour/TanitimTuru');
    const { useTurStore } = await import('@/features/tour/turStore');
    girisYap('yonetici');
    useTurStore.setState({ tamamlandi: false, gorulen: {}, acik: false, aktif: null, adim: 0 });
    renderRoute(<TanitimTuru kendiligindenBaslat={false} />, { path: '/', url: '/' });
    await new Promise((r) => setTimeout(r, 1000));
    expect(useTurStore.getState().acik).toBe(false);
  });
});

describe('Belge yükle: serbest başlık', () => {
  it('listede olmayan yeni bir başlık yazılabilir ve korunur', async () => {
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    await userEvent.click(await screen.findByRole('button', { name: 'Belge yükle' }));
    const pencere = await screen.findByRole('dialog');
    const alan = within(pencere).getByRole('combobox', { name: /Başlık/ });
    expect(alan).toHaveAttribute('placeholder', 'Yeni bir başlık yaz ya da var olanı seç');
    await userEvent.type(alan, 'Staj Yönergesi 2026');
    // Listede olmayan başlık "Yeni başlık" seçeneği olarak en üstte görünür
    const ilk = within(await screen.findByRole('listbox')).getAllByRole('option')[0]!;
    expect(ilk).toHaveTextContent('Yeni başlık: Staj Yönergesi 2026');
    await userEvent.click(ilk);
    expect(alan).toHaveValue('Staj Yönergesi 2026');
    expect(within(pencere).getByText('Yeni belge: v1 olarak eklenip indekslenecek.')).toBeInTheDocument();
  });
});

describe('Cevaplanamayan sorular: çözüldü geri alma', () => {
  it('çözüldü işareti bildirimden ve satırdan geri alınır', async () => {
    girisYap('yonetici');
    renderRoute(<UnansweredPage />, { path: '/yonetim/cevaplanamayan', url: '/yonetim/cevaplanamayan?durum=hepsi' });
    const tablo = await screen.findByRole('table', { name: 'Cevaplanamayan sorular' });
    const dugme = within(tablo).getAllByRole('button', { name: 'Çözüldü olarak işaretle' })[0]!;
    const satir = dugme.closest('tr')!;
    await userEvent.click(dugme);
    expect(await within(satir).findByText('Çözüldü')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Geri al' }));
    expect(await within(satir).findByRole('button', { name: 'Çözüldü olarak işaretle' })).toBeInTheDocument();
    await userEvent.click(within(satir).getByRole('button', { name: 'Çözüldü olarak işaretle' }));
    await userEvent.click(await within(satir).findByRole('button', { name: /çözüldü işaretini geri al$/ }));
    expect(await within(satir).findByRole('button', { name: 'Çözüldü olarak işaretle' })).toBeInTheDocument();
  });
});

describe('Genel bakış: etkileşimli özetler (Güz)', () => {
  it('kaynak sistem satırı, sorunlu belge sayısı ve açık soru ilgili sayfaya süzülmüş gider', async () => {
    server.use(
      http.get('*/api/v1/yonetici/belgeler', () =>
        HttpResponse.json([
          { id: 70, ders_id: null, baslik: 'Taranmış', tur: 'yonetmelik', surum: 1, aktif_mi: true, yukleme_tarihi: '2026-12-01T10:00:00Z', parca_sayisi: 0, indeks_durumu: 'hatali', indeks_hatasi: 'OCR kapsam dışıdır.', dosya_adi: 't.pdf', boyut_bayt: 10 },
        ]),
      ),
    );
    girisYap('yonetici');
    renderRoute(<AdminOverviewPage />, { path: '/yonetim', url: '/yonetim' });
    expect(await screen.findByRole('link', { name: /^PSG: senkronizasyon geçmişini aç/ })).toHaveAttribute('href', '/yonetim/senkronizasyon?sistem=PSG');
    expect(await screen.findByRole('link', { name: '1 hatalı belge: sorunlu belgeleri göster' })).toHaveAttribute('href', '/yonetim/belgeler?indeks=sorunlu');
    const sorular = await screen.findAllByRole('link', { name: /kez soruldu/ });
    expect(sorular[0]).toHaveAttribute('href', expect.stringMatching(/^\/yonetim\/cevaplanamayan\?vurgu=\d+$/));
  });

  it('cevaplanamayan sorular sayfası gelinen soruyu vurgular', async () => {
    girisYap('yonetici');
    renderRoute(<UnansweredPage />, { path: '/yonetim/cevaplanamayan', url: '/yonetim/cevaplanamayan?durum=hepsi&vurgu=1' });
    const tablo = await screen.findByRole('table', { name: 'Cevaplanamayan sorular' });
    expect(tablo.querySelector('#soru-1')).toHaveAttribute('aria-current', 'true');
  });
});
