import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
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
