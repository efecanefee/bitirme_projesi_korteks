import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { KortiMascot } from './KortiMascot';
import { KortiFab } from './KortiFab';
import { kortiDurumu, SORU_ODAKLA_OLAYI, useKortiStore } from './kortiStore';
import { KortiCard } from '@/features/dashboard/KortiCard';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ColorModeProvider } from '@/app/Providers';
import { girisYap } from '@/test/render';

function Konum() {
  const { pathname, search } = useLocation();
  return <span data-testid="konum">{pathname + search}</span>;
}

function kur(url: string, icerik: React.ReactNode = null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ColorModeProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="*" element={<>{icerik}<KortiFab /><Konum /></>} />
          </Routes>
        </MemoryRouter>
      </ColorModeProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  useKortiStore.setState({ kartKapali: false, pencereAcik: false, pencereSohbetId: null, bekleyenSoru: null });
  localStorage.clear();
});

describe('Korti maskotu', () => {
  it('ifade asistan yanıtının mevcut niyet alanından gelir', () => {
    expect(kortiDurumu(undefined)).toBe('idle');
    expect(kortiDurumu({ niyet: 'bulunamadi' })).toBe('sad');
    expect(kortiDurumu({ niyet: 'belge' })).toBe('found');
  });

  it('erişilebilir durum etiketi taşır; süs olarak kullanılınca gizlenir', () => {
    const { container, rerender } = render(<KortiMascot state="think" />);
    expect(screen.getByRole('img', { name: 'Korti düşünüyor' })).toBeInTheDocument();
    rerender(<KortiMascot state="think" decorative mini />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.querySelector('.korti')).toHaveClass('k-mini');
  });
});

describe('paneldeki Korti kartı ve sağ alttaki düğme', () => {
  it('kart açıkken panelde düğme yok; küçültünce düğme çıkar, düğme kartı geri açar', async () => {
    kur('/', <KortiCard yaklasan={[]} />);
    expect(screen.queryByRole('button', { name: "Korti'yi aç" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Korti kartını küçült' }));
    expect(useKortiStore.getState().kartKapali).toBe(true);
    expect(JSON.parse(localStorage.getItem('korteks.korti')!).state.kartKapali).toBe(true);

    await userEvent.click(screen.getByRole('button', { name: "Korti'yi aç" }));
    expect(useKortiStore.getState().kartKapali).toBe(false);
  });

  it('diğer sayfalarda düğme Korti penceresini açar; sohbet asistan sayfasına taşınır', async () => {
    girisYap();
    kur('/takvim');
    await userEvent.click(screen.getByRole('button', { name: "Korti'ye sor" }));
    const pencere = screen.getByRole('dialog', { name: 'Korti' });
    expect(screen.getByTestId('konum')).toHaveTextContent('/takvim');
    expect(within(pencere).getByRole('textbox', { name: "Korti'ye sorunu yaz" })).toHaveFocus();

    await userEvent.type(within(pencere).getByRole('textbox', { name: "Korti'ye sorunu yaz" }), 'Bütünlemeye kimler girebilir?{Enter}');
    expect(await within(pencere).findByText('Korti yanıtı:')).toBeInTheDocument();
    const id = useKortiStore.getState().pencereSohbetId;
    expect(id).not.toBeNull();

    await userEvent.click(within(pencere).getByRole('button', { name: 'Asistan sayfasında aç' }));
    expect(screen.getByTestId('konum')).toHaveTextContent(`/asistan?sohbet=${id}`);
    expect(screen.queryByRole('dialog', { name: 'Korti' })).not.toBeInTheDocument();
  });

  it('pencere Esc ile kapanır ve odak düğmeye döner', async () => {
    girisYap();
    kur('/derslerim/MAT301');
    await userEvent.click(screen.getByRole('button', { name: "Korti'ye sor" }));
    expect(screen.getByText('Çevrim içi · MAT301 bağlamı')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Korti' })).not.toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.getByRole('button', { name: "Korti'ye sor" })).toHaveFocus();
  });

  it('başka bir yerden gelen soru pencereyi açıp gönderir', async () => {
    girisYap();
    kur('/notlar');
    useKortiStore.getState().korteSor('MAT301 finalden kaç almam gerekiyor?', 'MAT301');
    const pencere = await screen.findByRole('dialog', { name: 'Korti' });
    await within(pencere).findByText('Korti yanıtı:');
    expect(within(pencere).getByText('MAT301 finalden kaç almam gerekiyor?')).toBeInTheDocument();
  });

  it('asistan sayfasında düğme soru kutusuna odaklanma isteği gönderir', async () => {
    let istek = 0;
    const dinle = () => istek++;
    window.addEventListener(SORU_ODAKLA_OLAYI, dinle);
    kur('/asistan');
    await userEvent.click(screen.getByRole('button', { name: "Korti'ye soru yaz" }));
    expect(istek).toBe(1);
    window.removeEventListener(SORU_ODAKLA_OLAYI, dinle);
  });

  it('karttaki hazır soru asistana soruyla birlikte gider', async () => {
    kur('/', <KortiCard yaklasan={[]} />);
    await userEvent.click(screen.getByRole('button', { name: /Kaç devamsızlık hakkım kaldı/ }));
    expect(screen.getByTestId('konum')).toHaveTextContent('/asistan?soru=');
  });
});
