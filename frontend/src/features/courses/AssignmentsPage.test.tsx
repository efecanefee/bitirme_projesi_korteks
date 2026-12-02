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
