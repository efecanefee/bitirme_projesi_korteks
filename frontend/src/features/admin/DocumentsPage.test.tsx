import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DocumentsPage } from './DocumentsPage';
import { girisYap, renderRoute } from '@/test/render';

describe('Belgeler: yeniden indeksleme', () => {
  it('tümünü yeniden indeksle sıraya alınan belge sayısını bildirir', async () => {
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    await screen.findAllByRole('button', { name: /: yeniden indeksle$/ });
    await userEvent.click(screen.getByRole('button', { name: 'Tümünü yeniden indeksle' }));
    expect(await screen.findByText(/belge yeniden indeksleme sırasına alındı/)).toBeInTheDocument();
  });

  it('tek belge yeniden indekslenir', async () => {
    girisYap('yonetici');
    renderRoute(<DocumentsPage />, { path: '/yonetim/belgeler', url: '/yonetim/belgeler' });
    const dugmeler = await screen.findAllByRole('button', { name: /: yeniden indeksle$/ });
    const etkin = dugmeler.find((d) => !(d as HTMLButtonElement).disabled)!;
    await userEvent.click(etkin);
    expect(await screen.findByRole('status')).toBeInTheDocument();
  });
});
