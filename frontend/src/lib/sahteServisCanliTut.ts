/**
 * Sahte veri servisi (MSW) açıkken service worker'ı etkin tutar.
 *
 * Tarayıcı boşta kalan service worker'ı yaklaşık 30 sn sonra durdurur. MSW'nin worker'ı yeniden
 * başladığında hangi sekmenin sahte veri istediğini unutur ve istekleri gerçek ağa geçirir;
 * istek Vite proxy'sine düşer, sunucu kapalı olduğu için `ECONNREFUSED` hatası çıkar (özellikle
 * sekme arka planda bekledikten sonra). Burada sekme görünürken düzenli aralıkla, sekmeye
 * dönüldüğünde ve bağlantı geri geldiğinde worker'a etkinleştirme mesajı yeniden gönderilir.
 * Mesaj worker'ı da uyanık tutar. Sorgular 5xx'te yeniden denendiği için arada kaçan istek de
 * bir sonraki denemede sahte servisten yanıt alır.
 */
export function sahteServisiCanliTut(aralikMs = 15_000) {
  if (!('serviceWorker' in navigator)) return () => {};
  const etkinlestir = () => navigator.serviceWorker.controller?.postMessage('MOCK_ACTIVATE');
  const gorununce = () => {
    if (document.visibilityState === 'visible') etkinlestir();
  };
  const zamanlayici = window.setInterval(gorununce, aralikMs);
  document.addEventListener('visibilitychange', gorununce);
  window.addEventListener('focus', etkinlestir);
  window.addEventListener('online', etkinlestir);
  navigator.serviceWorker.addEventListener('controllerchange', etkinlestir);
  return () => {
    window.clearInterval(zamanlayici);
    document.removeEventListener('visibilitychange', gorununce);
    window.removeEventListener('focus', etkinlestir);
    window.removeEventListener('online', etkinlestir);
    navigator.serviceWorker.removeEventListener('controllerchange', etkinlestir);
  };
}
