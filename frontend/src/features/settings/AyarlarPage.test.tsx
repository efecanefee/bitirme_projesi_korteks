import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { girisYap, renderRoute } from '@/test/render';
import { AyarlarPage } from './AyarlarPage';
import { VARSAYILAN_KURALLAR, useKurallar } from '@/features/notifications/kurallar';
import { useAyarlar, VARSAYILAN_ESIKLER } from '@/app/ayarlar';
import { sayfaBasligi } from '@/components/layout/sayfaBasligi';

beforeEach(() => {
  localStorage.clear();
  useAyarlar.setState({ esikler: VARSAYILAN_ESIKLER, yaziBoyutu: 100, hareketAzalt: false, yuksekKontrast: false });
});

describe('Ayarlar sayfası', () => {
  it('yazı boyutunu ve hareket azaltmayı değiştirir', async () => {
    girisYap();
    renderRoute(<AyarlarPage />, { path: '/ayarlar', url: '/ayarlar' });
    await userEvent.click(screen.getByRole('button', { name: 'Çok büyük' }));
    expect(useAyarlar.getState().yaziBoyutu).toBe(125);
    await userEvent.click(screen.getByRole('switch', { name: 'Hareketi azalt' }));
    expect(useAyarlar.getState().hareketAzalt).toBe(true);
    await userEvent.click(screen.getByRole('switch', { name: 'Yüksek kontrast' }));
    expect(useAyarlar.getState().yuksekKontrast).toBe(true);
  });

  it('hatırlatma kuralları değiştirilip varsayılana döndürülebilir', async () => {
    girisYap();
    useKurallar.getState().sifirla();
    renderRoute(<AyarlarPage />, { path: '/ayarlar', url: '/ayarlar?sekme=bildirimler' });
    expect(screen.getByRole('tab', { name: 'Bildirimler' })).toHaveAttribute('aria-selected', 'true');
    // İlk görünüm sade: özet satırı var, düzenleyici yok
    expect(screen.getByText('14 gün önce, 09.00 · 1 gün önce, 20.00 · 1 saat önce (zil + tarayıcı)')).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Miktar' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Detaylı ayarlar' }));
    // İlk sınav hatırlatması 14 gün önce 09.00 → 7 gün önce
    const ilk = screen.getByRole('group', { name: 'Sınav: 14 gün önce, 09.00' });
    const miktar = within(ilk).getByRole('spinbutton', { name: 'Miktar' });
    await userEvent.clear(miktar);
    await userEvent.type(miktar, '7');
    expect(useKurallar.getState().kurallar.sinav.hatirlatmalar[0]!.miktar).toBe(7);
    // Panel halkası ve izin penceresi için eşik kurallardan türetilir
    expect(useAyarlar.getState().esikler.sinavGun).toBe(7);

    await userEvent.click(within(screen.getByRole('region', { name: 'Sınav hatırlatmaları' })).getByRole('button', { name: 'Hatırlatma ekle' }));
    expect(useKurallar.getState().kurallar.sinav.hatirlatmalar).toHaveLength(4);

    await userEvent.click(screen.getByRole('button', { name: 'Varsayılanlara dön' }));
    expect(useKurallar.getState().kurallar).toEqual(VARSAYILAN_KURALLAR);
    expect(useAyarlar.getState().esikler).toEqual(VARSAYILAN_ESIKLER);
  });

  it('yönetici yalnızca Görünüm sekmesini görür', () => {
    girisYap('yonetici');
    renderRoute(<AyarlarPage />, { path: '/ayarlar', url: '/ayarlar?sekme=bildirimler' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Görünüm']);
  });
});

describe('sayfaBasligi', () => {
  it('her sayfaya Korteks ekli başlık verir', () => {
    expect(sayfaBasligi('/')).toBe('Panel · Korteks');
    expect(sayfaBasligi('/derslerim/MAT301')).toBe('MAT301 · Korteks');
    expect(sayfaBasligi('/yonetim/belgeler')).toBe('Belgeler · Korteks');
    expect(sayfaBasligi('/bilinmeyen')).toBe('Korteks');
  });
});
