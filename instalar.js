// Aviso para instalar Crumb como app.
// Android/PC (Chrome, Edge…): botón "Instalar" que abre la instalación del sistema.
// iPhone/iPad (Safari): instrucciones cortas para "Agregar a inicio".
import { h, icono } from './ui.js';

const CLAVE = 'crumb_instalar_cerrado';
const DIAS_SIN_MOSTRAR = 14;

const yaInstalada = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const cerradoHace = () => {
  try { return (Date.now() - Number(localStorage.getItem(CLAVE) || 0)) / 86400000; } catch { return Infinity; }
};
const recordarCerrado = () => { try { localStorage.setItem(CLAVE, String(Date.now())); } catch { /* sin almacenamiento */ } };

let pedido = null;   // evento de instalación que da el navegador
let barra = null;

function cerrar(recordar = true) {
  if (recordar) recordarCerrado();
  barra?.classList.remove('visible');
  setTimeout(() => { barra?.remove(); barra = null; }, 300);
}

function mostrar(contenido) {
  if (barra || yaInstalada() || cerradoHace() < DIAS_SIN_MOSTRAR) return;
  barra = h('div', { class: 'aviso-instalar', role: 'dialog', 'aria-label': 'Instalar Crumb' },
    h('img', { src: 'assets/iconos/icono-192.png', alt: '', class: 'aviso-instalar-icono' }),
    contenido,
    h('button', { type: 'button', class: 'icono-btn aviso-instalar-cerrar', 'aria-label': 'Ahora no', title: 'Ahora no', onclick: () => cerrar() }, icono('x')));
  document.body.append(barra);
  requestAnimationFrame(() => requestAnimationFrame(() => barra?.classList.add('visible')));
}

function avisoAndroid() {
  mostrar(h('div', { class: 'aviso-instalar-texto' },
    h('b', null, 'Instalá Crumb'),
    h('small', null, 'Se abre como una app, más rápido y desde tu pantalla de inicio.'),
    h('button', { type: 'button', class: 'pri aviso-instalar-btn', onclick: async () => {
      if (!pedido) return cerrar(false);
      pedido.prompt();
      const { outcome } = await pedido.userChoice.catch(() => ({}));
      pedido = null;
      cerrar(outcome !== 'accepted');
    } }, icono('bajar'), 'Instalar')));
}

function avisoIOS() {
  const compartir = h('span', { class: 'ios-compartir', 'aria-label': 'Compartir' });
  compartir.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 3v12M8 7l4-4 4 4M5 11v9h14v-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  mostrar(h('div', { class: 'aviso-instalar-texto' },
    h('b', null, 'Instalá Crumb en tu iPhone'),
    h('ol', { class: 'aviso-instalar-pasos' },
      h('li', null, 'Tocá ', compartir, ' (Compartir) en la barra del navegador.'),
      h('li', null, 'Elegí ', h('b', null, '"Agregar a inicio"'), '.'),
      h('li', null, 'Tocá ', h('b', null, '"Agregar"'), '. ¡Listo!'))));
}

export function iniciarAvisoInstalar() {
  if (yaInstalada()) return;
  // Solo celulares y tablets: en PC no se ofrece instalar
  if (!matchMedia('(pointer: coarse)').matches) return;
  // El pedido de instalación lo atrapa tema.js apenas abre la página (si no, se pierde)
  const tomar = () => { if (window.__crumbInstalar) { pedido = window.__crumbInstalar; avisoAndroid(); } };
  window.addEventListener('crumb-instalable', tomar);
  tomar();
  window.addEventListener('appinstalled', () => cerrar(true));
  if (esIOS()) setTimeout(avisoIOS, 800);
}
