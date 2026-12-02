import type { Page } from '@playwright/test';

/** İlk girişte açılan pencereleri (bildirim izni, tanıtım turu) kapatır; yoksa sessizce geçer. */
export async function ilkGirisPencereleriniKapat(page: Page) {
  for (const ad of ['Şimdi değil', 'Turu atla']) {
    await page
      .getByRole('button', { name: ad })
      .click({ timeout: 3000 })
      .catch(() => undefined);
  }
}

/** Sahte servisteki yönetici hesabıyla girer ve yönetim paneline düşer. */
export async function yoneticiGirisi(page: Page) {
  await page.goto('/giris');
  await page.getByLabel('E-posta').fill('yonetici@beykent.edu.tr');
  await page.getByLabel('Şifre', { exact: true }).fill('yonetici123');
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await page.waitForURL(/\/yonetim$/);
  await ilkGirisPencereleriniKapat(page);
}
