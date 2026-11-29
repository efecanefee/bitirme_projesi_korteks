import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GradesPage } from '@/features/grades/GradesPage';
import { girisYap, renderRoute } from '@/test/render';
import { TanitimTuru } from './TanitimTuru';
import { useTurStore } from './turStore';

describe('sayfa içi mini tur', () => {
  it('"?" ipucu bulunulan sayfanın adını söyler ve o sayfanın turunu açar', async () => {
    girisYap();
    useTurStore.setState({ tamamlandi: true, gorulen: {}, acik: false, aktif: null, adim: 0 });
    renderRoute(
      <>
        <GradesPage />
        <TanitimTuru />
      </>,
      { path: '/devamsizlik', url: '/devamsizlik' },
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Devamsızlık sayfa turunu başlat' }));
    expect(await screen.findByText(/Devamsızlık · Adım 1 \//)).toBeInTheDocument();
  });

  it('"?" düğmesi sayfa turunu açar; klavyeyle gezilir, Esc kapatır ve görüldü işaretlenir', async () => {
    girisYap();
    useTurStore.setState({ tamamlandi: true, gorulen: {}, acik: false, aktif: null, adim: 0 });
    renderRoute(
      <>
        <GradesPage />
        <TanitimTuru />
      </>,
      { path: '/notlar', url: '/notlar' },
    );
    await screen.findByRole('button', { name: 'Olasılık ve İstatistik: ne olur?' });
    await userEvent.click(screen.getByRole('button', { name: 'Notlar sayfa turunu başlat' }));
    expect(await screen.findByText(/Notlar ve devam · Adım 1 \//)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Notların ve ağırlıkları' })).toBeInTheDocument();
    await userEvent.keyboard('{ArrowRight}');
    // jsdom'da öğeler "görünür" ölçülmediği için görünmezse atlanan adımlar çıkarılır
    expect(await screen.findByText(/Notlar ve devam · Adım 2 \//)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByText(/Notlar ve devam · Adım/)).not.toBeInTheDocument();
    expect(useTurStore.getState().gorulen.notlar).toBe(true);
    // Ana tur durumu değişmez
    expect(useTurStore.getState().tamamlandi).toBe(true);
  });
});
