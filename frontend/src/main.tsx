// İlk içe aktarma olmalı: diğer modüller zod şeması tanımlamadan önce çalışır
import '@/lib/zodAyari';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import './index.css';
import '@/lib/dayjs';
import { Providers } from '@/app/Providers';
import { router } from '@/app/routes';
import { sahteServisiCanliTut } from '@/lib/sahteServisCanliTut';

async function sahteServisiBaslat() {
  // Backend hazır olana kadar MSW tarayıcıda API'yi taklit eder (rapor B2).
  if (import.meta.env.VITE_USE_MOCKS !== 'true') return;
  const { worker } = await import('@/mocks/browser');
  await worker.start({ onUnhandledRequest: 'bypass', quiet: true });
  sahteServisiCanliTut();
}

void sahteServisiBaslat().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  );
});
