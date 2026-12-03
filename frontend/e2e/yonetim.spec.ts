import { expect, test } from '@playwright/test';
import { yoneticiGirisi } from './yardimci';

/** Yönetim paneli akışları (FG-06 belge yükleme ve sürümleme, FOG-09 senkronizasyon). Sahte servisle çalışır. */

test('yönetici dört yönetim sayfasını açar', async ({ page }) => {
  // Geliştirme sunucusu sayfa parçalarını ilk ziyarette derler; dört sayfa art arda açıldığı için süre uzun tutulur
  test.slow();
  await yoneticiGirisi(page);
  for (const [yol, baslik] of [
    ['/yonetim', 'Genel bakış'],
    ['/yonetim/belgeler', 'Belgeler'],
    ['/yonetim/cevaplanamayan', 'Cevaplanamayan sorular'],
    ['/yonetim/senkronizasyon', 'Senkronizasyon'],
  ] as const) {
    await page.goto(yol);
    await expect(page.getByRole('heading', { level: 1, name: baslik })).toBeVisible({ timeout: 15_000 });
  }
  await page.goto('/yonetim');
  await expect(page.getByText(/aktif belge aramaya katılıyor/)).toBeVisible();
});

test('yönetici menüsünde öğrenci sayfaları yok', async ({ page, isMobile }) => {
  await yoneticiGirisi(page);
  if (isMobile) await page.getByRole('button', { name: 'Menüyü aç' }).click();
  const menu = page.getByRole('navigation', { name: 'Ana menü' });
  await expect(menu.getByRole('link', { name: /Belgeler/ })).toBeVisible();
  await expect(menu.getByRole('link', { name: /Derslerim/ })).toHaveCount(0);
  await expect(menu.getByRole('link', { name: /Korteks Asistan/ })).toHaveCount(0);
});

test('yönetici var olan belgenin yeni sürümünü yükler', async ({ page, isMobile }) => {
  await yoneticiGirisi(page);
  await page.goto('/yonetim/belgeler');
  await page.getByRole('button', { name: 'Sınav Uygulama Yönergesi: yeni sürüm yükle' }).click();
  const pencere = page.getByRole('dialog', { name: 'Belge yükle' });
  await expect(pencere.getByText(/v2 aktif\. Yüklenen dosya v3 olacak/)).toBeVisible();
  await pencere.locator('input[type="file"]').setInputFiles({ name: 'yonerge.txt', mimeType: 'text/plain', buffer: Buffer.from('Madde 1. Sınavlar...') });
  await pencere.getByRole('button', { name: 'Yükle' }).click();
  await expect(pencere).toBeHidden();
  // Masaüstünde tablo satırı, telefonda kart (FG-05)
  const kayit = isMobile ? page.getByRole('listitem').filter({ hasText: 'Sınav Uygulama Yönergesi' }) : page.getByRole('row', { name: /Sınav Uygulama Yönergesi/ });
  await expect(kayit.getByText(/v3/)).toBeVisible();
});

test('yönetici onaydan sonra senkronizasyon başlatır', async ({ page }) => {
  await yoneticiGirisi(page);
  await page.goto('/yonetim/senkronizasyon');
  await page.getByRole('region', { name: 'OBS senkronizasyonu' }).getByRole('button', { name: 'Şimdi senkronize et' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Başlat' }).click();
  await expect(page.getByText('OBS senkronizasyonu başlatıldı.')).toBeVisible();
});
