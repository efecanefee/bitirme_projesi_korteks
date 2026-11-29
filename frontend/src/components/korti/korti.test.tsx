import { afterEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { KortiMascot } from './KortiMascot';
import { KortiFab } from './KortiFab';
import { aksesuarSec, kortiDurumu, kortiKaynagi, SORU_ODAKLA_OLAYI, useKortiStore, zamanSec } from './kortiStore';
import { AssistantBubble } from '@/features/assistant/MessageItem';
import { useAyarlar } from '@/app/ayarlar';
import type { AkademikTakvimOlayi, SohbetMesaji } from '@/api/types';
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
  useKortiStore.setState({ kartKapali: false, pencereAcik: false, pencereSohbetId: null, bekleyenSoru: null, fabKonum: null, ortam: { aksesuar: null, zaman: 'gunduz' } });
  useAyarlar.setState({ hareketAzalt: false });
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
    // Pencere kısa bir kapanış animasyonuyla düğmeye küçülür, sonra kalkar
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Korti' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: "Korti'ye sor" })).toHaveFocus());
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

const olay = (tur: AkademikTakvimOlayi['tur'], baslangic: string, bitis: string): AkademikTakvimOlayi => ({
  id: 1,
  donem: '2026-2027 Güz',
  tur,
  baslik: tur,
  baslangic,
  bitis,
  kaynak_sistem: 'OBS',
  son_senkron: '2026-11-29T10:00:00Z',
});

describe('Korti v3: ortam, kaynak ve etkileşimler', () => {
  it('akademik takvime göre aksesuar seçer: sınav > tatil > dönem sonu (+7 gün)', () => {
    const gun = new Date('2026-12-10T12:00:00');
    expect(aksesuarSec(undefined, gun)).toBeNull();
    expect(aksesuarSec([olay('final', '2026-12-08', '2026-12-12'), olay('tatil', '2026-12-01', '2026-12-31')], gun)).toBe('sinav');
    expect(aksesuarSec([olay('tatil', '2026-12-01', '2026-12-31')], gun)).toBe('tatil');
    expect(aksesuarSec([olay('ders_bitis', '2026-12-04', '2026-12-04')], gun)).toBe('mezun');
    expect(aksesuarSec([olay('ders_bitis', '2026-12-01', '2026-12-01')], gun)).toBeNull();
    expect(aksesuarSec([olay('ders_kaydi', '2026-12-01', '2026-12-31')], gun)).toBeNull();
  });

  it('saate göre gece, sabah ve gündüz', () => {
    expect(zamanSec(new Date('2026-12-10T02:30:00'))).toBe('gece');
    expect(zamanSec(new Date('2026-12-10T08:00:00'))).toBe('sabah');
    expect(zamanSec(new Date('2026-12-10T15:00:00'))).toBe('gunduz');
  });

  it('kaynak kartı yanıttaki ilk kişisel veri kaynağından gelir; yalnız belgede kart yok', () => {
    expect(kortiKaynagi(undefined)).toBeNull();
    expect(kortiKaynagi({ kaynaklar: [{ tip: 'belge', belge_id: 1, belge_basligi: 'Yönetmelik', belge_turu: 'yonetmelik', alinti: '', benzerlik: 0.9 }] } as Pick<SohbetMesaji, 'kaynaklar'>)).toBeNull();
    expect(
      kortiKaynagi({
        kaynaklar: [
          { tip: 'arac', arac: 'final_gerekli_puan', formul: 'x' },
          { tip: 'kisisel_veri', baslik: 'MAT301 · notlar', ozet: '', kaynak_sistem: 'OBS', son_senkron: '2026-11-29T10:00:00Z' },
        ],
      } as Pick<SohbetMesaji, 'kaynaklar'>),
    ).toBe('OBS');
  });

  it('kaynak, aksesuar ve gece sınıflarını taşır; ortam kapatılınca aksesuar düşer', () => {
    useKortiStore.setState({ ortam: { aksesuar: 'sinav', zaman: 'gece' } });
    const { container, rerender } = render(<KortiMascot state="found" kaynak="PUSULA" />);
    const k = container.querySelector('.korti')!;
    expect(k).toHaveClass('s-found', 'src-pusula', 'aks-sinav', 'zaman-gece');
    rerender(<KortiMascot state="worry" ortam={false} />);
    expect(container.querySelector('.korti')).not.toHaveClass('aks-sinav');
    expect(screen.getByRole('img', { name: 'Korti endişeli' })).toBeInTheDocument();
  });

  it('etkileşimli Korti 2 saniyede 5 tıklamada dans eder', async () => {
    const { container } = render(<KortiMascot state="idle" etkilesimli />);
    const k = container.querySelector('.korti') as HTMLElement;
    for (let i = 0; i < 4; i++) fireEvent.click(k);
    expect(k).toHaveClass('s-idle');
    fireEvent.click(k);
    expect(k).toHaveClass('s-dance');
  });

  it('hareket azaltılınca yeni yanıt akmadan hemen tam görünür', () => {
    useAyarlar.setState({ hareketAzalt: true });
    const mesaj: SohbetMesaji = {
      id: 9,
      sohbet_id: 1,
      soru: 'Vize ne zaman?',
      cevap: 'MAT301 vizen 12 Aralık 10.00 saatinde.',
      niyet: 'kisisel',
      kaynaklar: [{ tip: 'kisisel_veri', baslik: 'MAT301 · sınav bilgisi', ozet: '', kaynak_sistem: 'PSG', son_senkron: '2026-11-29T10:00:00Z' }],
      onerilen_birim: null,
      geri_bildirim: 0,
      sure_ms: 900,
      olusturma: '2026-11-29T10:00:00Z',
    };
    const client = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AssistantBubble mesaj={mesaj} selected={false} onSelect={() => undefined} canli />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText('MAT301 vizen 12 Aralık 10.00 saatinde.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Yararlı' })).toBeInTheDocument();
    expect(container.querySelector('.korti')).toHaveClass('s-found', 'src-psg');
    // Cevaptan ilgili sayfaya geçiş: kaynaktan gelen düğmeler
    expect(screen.getByRole('link', { name: 'Sınav takvimi' })).toHaveAttribute('href', '/sinav-takvimi');
    expect(screen.getByRole('link', { name: 'MAT301 dersi' })).toHaveAttribute('href', '/derslerim/MAT301');
  });

  it('düğme sürüklenip bırakılınca yeri kaydedilir ve pencere açılmaz; çift tıklama sıfırlar', async () => {
    girisYap();
    kur('/notlar');
    const dugme = screen.getByRole('button', { name: "Korti'ye sor" });
    fireEvent.pointerDown(dugme, { button: 0, clientX: 300, clientY: 300, pointerId: 1 });
    fireEvent.pointerMove(dugme, { clientX: 250, clientY: 240, pointerId: 1 });
    fireEvent.pointerUp(dugme, { clientX: 250, clientY: 240, pointerId: 1 });
    fireEvent.click(dugme);
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(useKortiStore.getState().fabKonum).not.toBeNull();
    expect(useKortiStore.getState().pencereAcik).toBe(false);
    fireEvent.doubleClick(dugme);
    expect(useKortiStore.getState().fabKonum).toBeNull();
  });
});
