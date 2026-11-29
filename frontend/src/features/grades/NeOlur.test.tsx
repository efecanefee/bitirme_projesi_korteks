import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GradesPage } from './GradesPage';
import { girisYap, renderRoute } from '@/test/render';
import { useKortiStore } from '@/components/korti/kortiStore';

describe('Notlar: Ne olur? ve dışa aktarma', () => {
  it('senaryo paneli kaydırıcılarla sunucudaki ne-olur aracını çağırır', async () => {
    girisYap();
    renderRoute(<GradesPage />, { path: '/notlar', url: '/notlar' });
    await userEvent.click(await screen.findByRole('button', { name: 'Olasılık ve İstatistik: ne olur?' }));
    const pencere = await screen.findByRole('dialog', { name: /Ne olur\? · MAT301/ });
    expect(await within(pencere).findByText(/^(Geçer|Kalır)$/, {}, { timeout: 3000 })).toBeInTheDocument();
    const kaydiricilar = within(pencere).getAllByRole('slider');
    expect(kaydiricilar.length).toBeGreaterThan(0);
    kaydiricilar[kaydiricilar.length - 1]!.focus();
    await userEvent.keyboard('{End}');
    expect(await within(pencere).findByRole('button', { name: 'Gerçek puanlara dön' })).toBeInTheDocument();
    // Korti'ye açıklatma
    useKortiStore.setState({ bekleyenSoru: null, pencereAcik: false });
    await userEvent.click(within(pencere).getByRole('button', { name: "Korti'ye açıklat" }));
    expect(useKortiStore.getState().pencereAcik).toBe(true);
  });

  it('dışa aktar menüsünde CSV, PDF ve Word var', async () => {
    girisYap();
    renderRoute(<GradesPage />, { path: '/notlar', url: '/notlar' });
    await screen.findByRole('button', { name: 'Olasılık ve İstatistik: ne olur?' });
    await userEvent.click(screen.getByRole('button', { name: 'Dışa aktar' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'CSV (Excel)Türkçe karakterlerle açılır',
      'PDFYazdırma penceresinden kaydet',
      'Word (.docx)Tez eklerine konabilir',
    ]);
  });
});
