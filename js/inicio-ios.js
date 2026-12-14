// iPhone/iPad: igual que Planillas. Fija la escala en 1 para que Safari no agrande la pantalla
// (al tocar un campo, al girar o al abrir la app instalada) y el logo y los botones se vean nítidos.
(function () {
  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios) return;
  var m = document.querySelector('meta[name=viewport]');
  if (m) m.content = 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover';
})();
