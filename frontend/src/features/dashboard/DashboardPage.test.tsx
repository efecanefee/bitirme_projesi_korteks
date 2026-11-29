import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { girisYap, renderRoute } from '@/test/render';
import { server } from '@/test/server';
import { DashboardPage } from './DashboardPage';

describe('Birleşik panel (FG-04)', () => {
  it('kartları ve her kartın kaynak sistemini gösterir', async () => {
    girisYap();
    renderRoute(<DashboardPage />);
    expect((await screen.findAllByText('Algoritma Analizi ara sınavı')).length).toBeGreaterThan(0);
    const devam = screen.getByRole('region', { name: 'Devam durumu' });
    expect(within(devam).getByLabelText(/Kaynak: OBS/)).toBeInTheDocument();
    expect(within(devam).getByText('3 / 4 hak kullanıldı')).toBeInTheDocument();
    // Halka: renk tek başına bilgi taşımaz, ekran okuyucu tam cümleyi okur
    expect(within(devam).getAllByRole('img', { name: /4 devam hakkının 3 tanesi kullanıldı, 1 hak kaldı\. Sınırda/ }).length).toBeGreaterThan(0);
    const yaklasan = screen.getByRole('region', { name: 'Yaklaşan sınav ve ödevler' });
    expect(within(yaklasan).getAllByLabelText(/Kaynak: PSG/).length).toBeGreaterThan(0);
    expect(within(yaklasan).getAllByLabelText(/Kaynak: Pusula/).length).toBeGreaterThan(0);
  });

  it('sunucu hatasında anlaşılır mesaj ve tekrar dene düğmesi gösterir (FOG-09)', async () => {
    girisYap();
    server.use(http.get('*/api/v1/panel', () => HttpResponse.json({ detail: 'Kaynak sistemlere şu an ulaşılamıyor.' }, { status: 503 })));
    renderRoute(<DashboardPage />);
    expect(await screen.findByText('Kaynak sistemlere şu an ulaşılamıyor.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
  });
});

describe('panel pop-up\'ları', () => {
  it('yaklaşan sınava basınca ayrıntı, takvime ekleme ve takvim kısayolu açılır', async () => {
    girisYap();
    renderRoute(<DashboardPage />);
    const yaklasan = await screen.findByRole('region', { name: 'Yaklaşan sınav ve ödevler' });
    await userEvent.click(await within(yaklasan).findByRole('button', { name: /Algoritma Analizi ara sınavı/ }));
    const pencere = await screen.findByRole('dialog', { name: /Algoritma Analizi ara sınavı/ });
    expect(within(pencere).getByRole('button', { name: 'Takvime ekle' })).toBeInTheDocument();
    expect(within(pencere).getByRole('link', { name: /Takvimde aç/ })).toHaveAttribute('href', expect.stringMatching(/^\/takvim\?tarih=\d{4}-\d{2}-\d{2}$/));
  });

  it('devam satırı haftalık çizelgeyi, duyuru okundu işaretlemeyi gösterir', async () => {
    girisYap();
    renderRoute(<DashboardPage />);
    const devam = await screen.findByRole('region', { name: 'Devam durumu' });
    const satirlar = await within(devam).findAllByRole('button');
    await userEvent.click(satirlar[0]!);
    const pencere = await screen.findByRole('dialog');
    expect(await within(pencere).findByRole('img', { name: /Haftalık devam: 1\. hafta/ })).toBeInTheDocument();
    await userEvent.click(within(pencere).getByRole('button', { name: 'Kapat' }));

    const duyurular = screen.getByRole('region', { name: 'Duyurular' });
    await userEvent.click((await within(duyurular).findAllByRole('button'))[0]!);
    expect(await screen.findByRole('link', { name: /Duyurularda aç/ })).toHaveAttribute('href', expect.stringMatching(/^\/duyurular\?duyuru=\d+$/));
  });
});
