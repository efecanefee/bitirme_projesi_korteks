import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { girisYap, renderRoute } from '@/test/render';
import { AssignmentsPage } from './AssignmentsPage';

describe('Ödevler', () => {
  it('özet kartı tur hedefini öznitelik olarak taşır, ekrana kod yazısı basılmaz', async () => {
    girisYap();
    const { container } = renderRoute(<AssignmentsPage />, { path: '/odevler', url: '/odevler' });
    expect(await screen.findByText('BEKLEYEN TESLİM')).toBeInTheDocument();
    expect(container.querySelector('[data-tur="odev-ozet"]')).toHaveTextContent('BEKLEYEN TESLİM');
    expect(container).not.toHaveTextContent('data-tur=');
  });
});

describe('Ödevler: teslim işareti ve bekleyen teslim penceresi', () => {
  it('"Teslim ettim" cihazda işaretlenir, bildirimden ve satırdan geri alınır', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const { within } = await import('@testing-library/react');
    const { useTeslimStore } = await import('./teslimStore');
    useTeslimStore.setState({ isaretler: {} });
    girisYap();
    renderRoute(<AssignmentsPage />, { path: '/odevler', url: '/odevler' });
    const tablo = await screen.findByRole('table', { name: 'Ödevler tablosu' });
    const bekleyenOnce = within(tablo).getAllByText('Teslim Bekliyor').length;
    const ilkDugme = within(tablo).getAllByRole('button', { name: /: teslim ettim$/ })[0]!;
    await userEvent.click(ilkDugme);
    expect(within(tablo).getByText('Teslim ettim · senin işaretin')).toBeInTheDocument();
    expect(within(tablo).getAllByText('Teslim Bekliyor')).toHaveLength(bekleyenOnce - 1);
    await userEvent.click(await screen.findByRole('button', { name: 'Geri al' }));
    expect(within(tablo).queryByText('Teslim ettim · senin işaretin')).not.toBeInTheDocument();
    // Satırdaki kalıcı geri alma
    await userEvent.click(within(tablo).getAllByRole('button', { name: /: teslim ettim$/ })[0]!);
    await userEvent.click(within(tablo).getByRole('button', { name: /: işareti kaldır$/ }));
    expect(within(tablo).getAllByText('Teslim Bekliyor')).toHaveLength(bekleyenOnce);
  });

  it('bekleyen teslim kartı derse göre gruplu pencere açar', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const { within } = await import('@testing-library/react');
    const { useTeslimStore } = await import('./teslimStore');
    useTeslimStore.setState({ isaretler: {} });
    girisYap();
    renderRoute(<AssignmentsPage />, { path: '/odevler', url: '/odevler' });
    await userEvent.click(await screen.findByRole('button', { name: /BEKLEYEN TESLİM.*\d+ ödev.*ayrıntıları göster/i }));
    const pencere = await screen.findByRole('dialog', { name: 'Bekleyen teslimler' });
    expect(within(pencere).getByRole('region', { name: /^BİL303/ })).toBeInTheDocument();
    expect(within(pencere).getAllByRole('link', { name: 'Derse git' }).length).toBeGreaterThan(0);
  });
});
