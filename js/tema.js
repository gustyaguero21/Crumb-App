// Aplica el modo claro u oscuro ANTES de mostrar la página (sin parpadeo).
// Usa la misma elección que Planillas ("sn_tema"), porque están en el mismo sitio.
(function () {
  var t = null;
  try { t = localStorage.getItem('sn_tema'); } catch (e) { /* sin almacenamiento */ }
  var osc = t ? t === 'oscuro' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (osc) {
    document.documentElement.classList.add('osc');
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', '#0b1f4d');
  }
})();

// El navegador avisa UNA sola vez que la app se puede instalar, apenas carga la página.
// Lo guardamos acá (este archivo carga primero) para que el aviso "Instalá Crumb" aparezca enseguida.
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  window.__crumbInstalar = e;
  window.dispatchEvent(new Event('crumb-instalable'));
});

