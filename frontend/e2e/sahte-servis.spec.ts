import { expect, test } from '@playwright/test';

/**
 * Tarayıcı boşta kalan service worker'ı durdurduğunda sahte veri servisi (MSW) istekleri gerçek
 * ağa geçiriyordu ve Vite proxy'si `ECONNREFUSED` veriyordu. Worker'ı elle durdurup sekmeye
 * dönüşü taklit ederek isteklerin yeniden sahte servisten yanıt aldığını doğrular.
 */
test('service worker durunca sahte veri servisi kendini yeniden etkinleştirir', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker CDP ile yalnızca Chromium\'da durdurulabiliyor');
  test.skip(process.env.VITE_USE_MOCKS === 'false', 'Gerçek sunucuyla çalışırken sahte veri servisi yok');
  await page.goto('/giris');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);

  const durum = () => page.evaluate(async () => (await fetch('/api/v1/senkron/ozet')).status);
  expect([200, 401]).toContain(await durum());

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.stopAllWorkers');

  // Sekmeye dönüş: Korteks worker'a etkinleştirme mesajını yeniden gönderir
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(durum, { timeout: 5_000 }).not.toBe(503);
});
