import { afterEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Sidebar } from './Sidebar';
import { menuKisayoluMu, useMenuStore } from './menuStore';
import { girisYap, renderRoute } from '@/test/render';

afterEach(() => {
  useMenuStore.setState({ daraltilmis: false });
  localStorage.clear();
});

describe('sol menü daraltma', () => {
  it('ok düğmesiyle simge şeridine küçülür, gruplar açılır menüde listelenir ve seçim hatırlanır', async () => {
    girisYap();
    renderRoute(<Sidebar daraltilabilir />, { path: '*', url: '/' });
    expect(screen.getByRole('link', { name: 'Alınan Dersler' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Menüyü daralt' }));
    expect(useMenuStore.getState().daraltilmis).toBe(true);
    expect(JSON.parse(localStorage.getItem('korteks.menu')!).state.daraltilmis).toBe(true);
    expect(screen.queryByRole('link', { name: 'Alınan Dersler' })).not.toBeInTheDocument();

    // Panel "Genel" grubunda olduğu için o grup etkin görünür
    expect(screen.getByRole('button', { name: 'Genel' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('button', { name: 'Derslerim' }));
    const menu = screen.getByRole('menu', { name: 'Derslerim' });
    expect(within(menu).getByRole('menuitem', { name: /Ders Programı/ })).toHaveAttribute('href', '/ders-programi');

    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Menüyü genişlet' }));
    expect(screen.getByRole('link', { name: 'Alınan Dersler' })).toBeInTheDocument();
  });

  it('mobil çekmecede daraltma düğmesi yok', () => {
    girisYap();
    useMenuStore.setState({ daraltilmis: true });
    renderRoute(<Sidebar />, { path: '*', url: '/' });
    expect(screen.queryByRole('button', { name: /Menüyü (daralt|genişlet)/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Alınan Dersler' })).toBeInTheDocument();
  });

  it('Ctrl+B yazı alanında tetiklenmez', () => {
    const tus = (hedef: EventTarget) => {
      const e = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true });
      Object.defineProperty(e, 'target', { value: hedef });
      return menuKisayoluMu(e);
    };
    expect(tus(document.body)).toBe(true);
    expect(tus(document.createElement('textarea'))).toBe(false);
    expect(tus(document.createElement('input'))).toBe(false);
  });
});
