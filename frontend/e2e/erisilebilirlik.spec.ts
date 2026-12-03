import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { ilkGirisPencereleriniKapat, yoneticiGirisi } from './yardimci';

/**
 * WCAG 2.1 AA otomatik taraması (rapor Tablo 1, Sağlık/Toplumsal satırı). axe-core ciddi ve kritik
 * bulgu bulmamalıdır. Otomatik tarama sorunların bir kısmını yakalar; klavye ve ekran okuyucu
 * denetimleri İP-8 kullanıcı çalışmasında elle yapılır.
 */
async function ogrenciGirisi(page: Page) {
  await page.goto('/giris');
  await page.getByLabel('E-posta').fill('deniz.yilmaz@ogr.beykent.edu.tr');
  await page.getByLabel('Şifre', { exact: true }).fill('korteks123');
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  // Sahte serviste her test ilk giriştir; gerçek sunucuda onay bir kez verilince kalıcıdır
  const onay = page.getByRole('checkbox', { name: /Aydınlatma metnini okudum/ });
  await expect(onay.or(page.locator('main#icerik'))).toBeVisible();
  if (await onay.isVisible()) {
    await onay.check();
    await page.getByRole('button', { name: 'Onayla ve devam et' }).click();
  }
  await ilkGirisPencereleriniKapat(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

async function tara(page: Page) {
  const sonuc = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const ciddi = sonuc.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(ciddi.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
}

test('giriş sayfası WCAG 2.1 AA', async ({ page }) => {
  await page.goto('/giris');
  await tara(page);
});

const SAYFALAR = [
  '/',
  '/derslerim',
  '/derslerim/MAT301',
  '/ders-programi',
  '/ders-icerikleri',
  '/odevler',
  '/takvim',
  '/akademik-takvim',
  '/sinav-takvimi',
  '/sanal-sinif',
  '/notlar',
  '/transkript',
  '/mufredat',
  '/asistan',
  '/sohbet-gecmisi',
  '/duyurular',
  '/bildirimler',
  '/profil',
  '/veri-kaynaklari',
  '/ayarlar',
  '/gizlilik',
];

for (const yol of SAYFALAR) {
  test(`öğrenci ${yol} WCAG 2.1 AA`, async ({ page }) => {
    await ogrenciGirisi(page);
    await page.goto(yol);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await tara(page);
  });
}

// Yönetim paneli (FG-06, FG-12, FOG-09)
for (const yol of ['/yonetim', '/yonetim/belgeler', '/yonetim/cevaplanamayan', '/yonetim/senkronizasyon']) {
  test(`yönetici ${yol} WCAG 2.1 AA`, async ({ page }) => {
    await yoneticiGirisi(page);
    await page.goto(yol);
    // İlk ziyarette geliştirme sunucusu sayfa parçasını derler (özellikle WebKit/Firefox'ta yavaş)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    await tara(page);
  });
}

test('belge yükleme penceresi WCAG 2.1 AA', async ({ page }) => {
  await yoneticiGirisi(page);
  await page.goto('/yonetim/belgeler');
  await page.getByRole('button', { name: 'Belge yükle' }).click();
  await expect(page.getByRole('dialog', { name: 'Belge yükle' })).toBeVisible();
  // Açılış animasyonu bitmeden ölçülen kontrast yanlış çıkar; pencere tam opak olunca taranır
  await expect(page.locator('.MuiDialog-container')).toHaveCSS('opacity', '1');
  await tara(page);
});

test('koyu tema panel WCAG 2.1 AA', async ({ page }) => {
  // Varsayılan tema açık; koyu tema kullanıcının seçimiyle gelir
  await page.addInitScript(() => localStorage.setItem('korteks.tema', 'dark'));
  await ogrenciGirisi(page);
  await page.waitForLoadState('networkidle');
  await tara(page);
});

test('daraltılmış menü WCAG 2.1 AA ve Ctrl+B', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Menü daraltma yalnızca masaüstünde');
  await ogrenciGirisi(page);
  await page.keyboard.press('Control+b');
  await expect(page.getByRole('button', { name: 'Menüyü genişlet' })).toBeVisible();
  await page.getByRole('button', { name: 'Derslerim' }).click();
  await expect(page.getByRole('menu', { name: 'Derslerim' })).toBeVisible();
  await tara(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+b');
  await expect(page.getByRole('button', { name: 'Menüyü daralt' })).toBeVisible();
});

test('Korti penceresi WCAG 2.1 AA', async ({ page }) => {
  await ogrenciGirisi(page);
  await page.goto('/takvim');
  await page.getByRole('button', { name: "Korti'ye sor" }).click();
  const pencere = page.getByRole('dialog', { name: 'Korti' });
  await pencere.getByRole('textbox', { name: "Korti'ye sorunu yaz" }).fill('Bu hafta neyim var?');
  await pencere.getByRole('button', { name: 'Gönder' }).click();
  await expect(pencere.getByText('Korti yanıtı:')).toBeAttached();
  await tara(page);
});

test('panel ve takvim pop-up\'ları WCAG 2.1 AA', async ({ page }) => {
  await ogrenciGirisi(page);
  await page.getByRole('region', { name: 'Yaklaşan sınav ve ödevler' }).getByRole('button').first().click();
  await expect(page.getByRole('link', { name: /Takvimde aç/ })).toBeVisible();
  await tara(page);
  await page.getByRole('link', { name: /Takvimde aç/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Takvim' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await tara(page);
});
