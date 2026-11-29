// index.html'den yüklenir: tema React yüklenmeden uygulansın; açılışta yanlış renkte parlama olmasın.
// Ayrı dosyada çünkü CSP (script-src 'self') satır içi betiğe izin vermez.
(function () {
  try {
    var t = localStorage.getItem('korteks.tema');
    // İlk açılış açık temadır; 'sistem' yalnızca kullanıcı seçerse cihaz ayarını izler (colorMode.ts ile aynı)
    var koyu = t === 'dark' || (t === 'sistem' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var zemin = koyu ? '#0B1B2B' : '#F4FBFD';
    document.documentElement.style.colorScheme = koyu ? 'dark' : 'light';
    document.documentElement.style.backgroundColor = zemin;
    document.querySelector('meta[name="theme-color"]').setAttribute('content', zemin);
  } catch (e) {}
})();
