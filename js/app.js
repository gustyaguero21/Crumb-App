// Arranque de Crumb: sesión, barra superior y rutas.
import { sb, configurado, configCargado, config, estado, ok, esSuperadmin, esAlumno, esDirectivo, puedeGestionar } from './sb.js';
import { h, vaciar, icono, avisarError, nombreDe, botonTema, logoCrumb, claseLogo, FIESTA } from './ui.js';
import { activarIntegridad, fijarContexto } from './integridad.js';
import { debeCerrarSesion, marcarSesion, olvidarMarca } from './sesion-pestana.js';
import { iniciarNotificaciones, detenerNotificaciones, crearCampana } from './notificaciones.js';

const app = document.getElementById('app');
let limpieza = null;
let recuperando = false;

// El enlace del mail de recuperación trae "type=recovery" en la dirección
const hashInicial = location.hash;
if (/type=recovery/.test(hashInicial)) recuperando = true;
const errorEnlace = (() => {
  const m = hashInicial.match(/error_description=([^&]+)/);
  return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
})();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

const RUTAS = [
  [/^\/?$/, () => import('./vistas/inicio.js')],
  [/^\/clase\/([\w-]+)(?:\/(\w+))?$/, () => import('./vistas/clase.js')],
  [/^\/tarea\/([\w-]+)$/, () => import('./vistas/tarea.js')],
  [/^\/trabajo\/([\w-]+)$/, () => import('./vistas/trabajo.js')],
  [/^\/admin(?:\/(\w+))?$/, () => import('./vistas/admin.js')],
  [/^\/material\/([\w-]+)$/, () => import('./vistas/material.js')],
  [/^\/corregir$/, () => import('./vistas/corregir.js')],
];

export function ir(ruta) {
  if (location.hash === '#' + ruta) mostrarRuta();
  else location.hash = ruta;
}

function rutaActual() {
  const r = location.hash.replace(/^#/, '');
  return r.startsWith('/') || r === '' ? r : '/';
}

// Menú lateral (PC): marca, accesos y la lista de clases
let clasesMenu = null;
let repintarMenu = () => {};
let clasesMenuDe = null;
let porCorregir = 0;
async function cargarClasesMenu() {
  try {
    if (!esAlumno() && !esSuperadmin() && !esDirectivo()) {
      const { count } = await sb.from('crumb_trabajos').select('id', { count: 'exact', head: true }).eq('estado', 'entregado');
      porCorregir = count || 0;
    }
    const todas = esSuperadmin() || esDirectivo();
    const filas = todas
      ? ok(await sb.from('crumb_clases').select('id, nombre, curso, color, archivada')).map((c) => ({ clase: c }))
      : ok(await sb.from('crumb_miembros').select('clase:crumb_clases(id, nombre, curso, color, archivada)').eq('usuario_id', estado.perfil.id));
    clasesMenu = filas.map((f) => f.clase).filter((c) => c && !c.archivada).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  } catch { clasesMenu = []; }
}
function menuLateral() {
  const p = estado.perfil;
  const ruta = rutaActual();
  const rolTexto = { superadmin: 'Superadmin', docente: 'Docente', alumno: 'Alumno' }[p.rol];
  const lista = h('div', { class: 'lat-clases' });
  const insignia = h('span', { class: 'lat-insignia oculto' });
  const pintar = () => {
    vaciar(lista, (clasesMenu || []).map((c) => h('a', {
      href: `#/clase/${c.id}`, class: ruta.startsWith(`/clase/${c.id}`) ? 'act' : null,
    }, h('span', { class: 'lat-punto', style: { background: c.color || '#1D4ED8' } }), h('span', { class: 'lat-nombre' }, `${c.nombre}${c.curso ? ' ' + c.curso : ''}`))));
    insignia.textContent = porCorregir > 99 ? '99+' : String(porCorregir || '');
    insignia.classList.toggle('oculto', !porCorregir);
  };
  // Se muestra enseguida la lista que ya había y se actualiza por detrás (cambios de nombre, clases borradas…)
  if (clasesMenu) pintar();
  cargarClasesMenu().then(() => { if (lista.isConnected) pintar(); });
  repintarMenu = () => cargarClasesMenu().then(() => { if (lista.isConnected) pintar(); });
  const enlace = (href, ic, texto, activo, extra) => h('a', { href: '#' + href, class: 'lat-link' + (activo ? ' act' : '') }, icono(ic), texto, extra || null);
  const planillas = config.PLANILLAS_URL && !esAlumno()
    ? h('a', { class: 'lat-cruzado', href: config.PLANILLAS_URL, ...(matchMedia('(display-mode: standalone)').matches && matchMedia('(pointer: fine)').matches ? { target: '_blank', rel: 'noopener' } : {}) }, icono('planillas'), 'Ir a Planillas')
    : null;
  return h('aside', { class: 'lateral', 'aria-label': 'Menú' },
    h('div', { class: 'lat-cabeza' },
      h('a', { class: 'lat-marca', href: '#/' }, h('span', { class: 'lat-escudo' }, h('img', { src: logoCrumb(), alt: '', class: claseLogo || null })),
        h('span', { class: 'lat-marca-txt' }, h('b', null, 'Crumb'), h('small', null, config.COLEGIO || 'Colegio San Nicolás'))),
      h('span', { class: 'lat-campana-movil' }, crearCampana())),
    h('div', { class: 'lat-titulo' }, 'Aula'),
    h('nav', { class: 'lat-nav' },
      enlace('/', 'casa', 'Inicio', ruta === '/' || ruta === ''),
      !esAlumno() && !esSuperadmin() && !esDirectivo() ? enlace('/corregir', 'check', 'Para corregir', ruta === '/corregir', insignia) : null,
      esSuperadmin() ? enlace('/admin', 'ajustes', 'Administración', ruta.startsWith('/admin'))
        : puedeGestionar() ? enlace('/admin/clases', 'ajustes', 'Gestión de clases', ruta.startsWith('/admin')) : null),
    h('div', { class: 'lat-titulo' }, esAlumno() ? 'Mis materias' : esSuperadmin() || esDirectivo() ? 'Clases' : 'Mis clases'),
    lista,
    h('span', { class: 'lat-esp' }),
    planillas,
    h('div', { class: 'lat-yo' },
      h('span', { class: 'lat-ini' }, nombreDe(p).split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase()),
      h('div', { class: 'lat-yo-txt' }, h('b', { title: nombreDe(p) }, (p.nombre || nombreDe(p)).trim().split(/\s+/)[0]), h('small', null, rolTexto)),
      botonTema('lat-tema'),
      h('button', { class: 'lat-salir', onclick: salir, title: 'Cerrar sesión', 'aria-label': 'Salir' }, icono('salir'))));
}

function barraSuperior() {
  const p = estado.perfil;
  const ruta = rutaActual();
  const enlace = (href, texto, activo) => h('a', { href: '#' + href, class: activo ? 'act' : null }, texto);
  const rolTexto = { superadmin: 'Superadmin', docente: 'Docente', alumno: 'Alumno' }[p.rol];
  const migas = h('div', { class: 'sup-migas' }, h('b', null, ruta === '/' || ruta === '' ? 'Inicio' : ruta === '/corregir' ? 'Para corregir' : ruta.startsWith('/admin') ? 'Administración' : ruta.startsWith('/tarea') ? 'Tarea' : ''));
  const mc = ruta.match(/^\/clase\/([\w-]+)/);
  if (mc) {
    const poner = () => { const c = (clasesMenu || []).find((x) => x.id === mc[1]); vaciar(migas, h('a', { href: '#/' }, esAlumno() ? 'Mis materias' : 'Mis clases'), h('span', null, '/'), h('b', null, c ? `${c.nombre}${c.curso ? ' · ' + c.curso : ''}` : 'Clase')); };
    poner(); if (!clasesMenu) setTimeout(function esperar() { if (clasesMenu) poner(); else setTimeout(esperar, 300); }, 300);
  }
  const buscador = ruta === '/' || ruta === '' ? h('label', { class: 'sup-buscar' }, icono('buscar'),
    h('input', { type: 'search', placeholder: esAlumno() ? 'Buscar materia…' : 'Buscar clase…', 'aria-label': 'Buscar clase', oninput: (e) => {
      const q = e.target.value.trim().toLowerCase();
      document.querySelectorAll('[data-buscar]').forEach((c) => { c.style.display = !q || c.dataset.buscar.includes(q) ? '' : 'none'; });
    } })) : null;
  return h('header', { class: 'top' },
    migas, buscador,
    h('a', { class: 'marca', href: '#/' },
      h('img', { src: logoCrumb(), alt: '', class: claseLogo || null }),
      h('span', null, 'crumb', h('small', null, config.COLEGIO || 'Colegio San Nicolás'))),
    h('nav', { 'aria-label': 'Principal' },
      enlace('/', esSuperadmin() || esDirectivo() ? 'Clases' : 'Mis clases', !ruta.startsWith('/admin')),
      esSuperadmin() ? enlace('/admin', 'Administración', ruta.startsWith('/admin')) : null),
    h('span', { class: 'sp' }),
    config.PLANILLAS_URL && !esAlumno()
      ? h('a', { class: 'btn btn-top', href: config.PLANILLAS_URL, title: 'Planillas', ...(matchMedia('(display-mode: standalone)').matches && matchMedia('(pointer: fine)').matches ? { target: '_blank', rel: 'noopener' } : {}) }, icono('planillas'), h('span', { class: 'txt' }, 'Planillas'))
      : null,
    h('div', { class: 'usuario' }, nombreDe(p), h('small', null, rolTexto)),
    h('span', { class: 'usuario-ini', title: `${nombreDe(p)} · ${rolTexto}`, 'aria-label': `${nombreDe(p)}, ${rolTexto}` },
      nombreDe(p).split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase()),
    crearCampana(),
    botonTema(),
    h('button', { class: 'btn-top salir', onclick: salir, title: 'Cerrar sesión', 'aria-label': 'Salir' }, icono('salir'), h('span', { class: 'txt' }, 'Salir')),
    h('button', { class: 'btn-menu', 'aria-label': 'Abrir menú', title: 'Menú', onclick: () => document.body.classList.add('menu-abierto') }, icono('menu')));
}

async function salir() {
  clasesMenu = null;
  // Cierra la sesión en este equipo aunque no haya internet
  olvidarMarca();
  try { await sb.auth.signOut({ scope: 'local' }); } catch { /* sin conexión: igual se limpia abajo */ }
  try { Object.keys(localStorage).filter((k) => /^sb-.*-auth-token/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch { /* nada */ }
  estado.usuario = null;
  estado.perfil = null;
  detenerNotificaciones();
  location.hash = '#/';
  mostrarRuta();
}

let roBarra = null;
function medirBarra(barra) {
  roBarra?.disconnect();
  const fijar = () => document.documentElement.style.setProperty('--alto-top', barra.offsetHeight + 'px');
  fijar();
  roBarra = new ResizeObserver(fijar);
  roBarra.observe(barra);
}

let sinConexion = false;
const esErrorDeRed = (e) => !navigator.onLine || /failed to fetch|networkerror|network request failed|load failed|fetch/i.test(String(e?.message || e));
function pantallaSinConexion() {
  return h('div', { class: 'fondo-ingreso' }, h('div', { class: 'caja-ingreso', style: { textAlign: 'center' } },
    h('div', { class: 'logos' }, h('img', { src: logoCrumb(), alt: 'Crumb', class: claseLogo || null })),
    h('div', { class: 'sin-conexion-icono', 'aria-hidden': 'true' }, icono('wifi_off')),
    h('h1', null, 'Sin conexión'),
    h('p', { class: 'muted', style: { margin: '10px 0 16px' } }, 'No pudimos conectarnos a internet. Revisá el wifi o los datos móviles y probá de nuevo.'),
    h('button', { class: 'pri', style: { width: '100%' }, onclick: reintentarConexion }, icono('refrescar'), 'Reintentar')));
}
async function reintentarConexion() {
  vaciar(app, h('div', { class: 'fondo-ingreso' }, h('div', { class: 'caja-ingreso', style: { textAlign: 'center' } }, h('span', { class: 'spinner' }), h('p', { class: 'muted' }, 'Conectando…'))));
  try {
    const { data } = await sb.auth.getSession();
    estado.usuario = data.session?.user || null;
    await cargarPerfil();
    sinConexion = false;
    activarIntegridad(esAlumno()); if (estado.perfil) marcarSesion(esAlumno());
    if (estado.perfil?.activo) iniciarNotificaciones();
  } catch (e) {
    sinConexion = esErrorDeRed(e);
    if (!sinConexion) avisarError(e);
  }
  mostrarRuta();
}
window.addEventListener('online', () => { if (sinConexion) reintentarConexion(); });

// Pantalla de carga: se muestra al menos 2 segundos al abrir (como Planillas), así no aparece y desaparece de golpe
let splashPendiente = true;
async function esperarSplash() {
  if (!splashPendiente) return;
  splashPendiente = false;
  const txt = document.querySelector('.splash-txt');
  if (txt && estado.usuario) txt.textContent = 'Cargando tus datos…';
  const resto = 2000 - performance.now();
  if (resto > 0) await new Promise((r) => setTimeout(r, resto));
}

async function mostrarRuta() {
  await esperarSplash();
  if (limpieza) { try { limpieza(); } catch (e) { console.warn(e); } limpieza = null; }
  fijarContexto(null, null);
  document.body.classList.remove('menu-abierto');
  window.scrollTo(0, 0);

  if (recuperando) {
    const { mostrarNuevaContrasena } = await import('./vistas/ingreso.js');
    mostrarNuevaContrasena(app, () => { recuperando = false; history.replaceState(null, '', location.pathname + '#/'); mostrarRuta(); });
    return;
  }
  if (sinConexion) { vaciar(app, pantallaSinConexion()); return; }
  if (!estado.usuario) {
    const { mostrarIngreso } = await import('./vistas/ingreso.js');
    mostrarIngreso(app, { error: errorEnlace });
    return;
  }
  if (!estado.perfil) {
    vaciar(app, pantallaMensaje('No encontramos tu perfil',
      'Tu cuenta existe pero no tiene perfil en Crumb. Avisale al administrador.'));
    return;
  }
  if (!estado.perfil.activo) {
    const { data: prof } = await sb.from('profesores').select('rol').eq('id', estado.usuario.id).maybeSingle();
    if (prof?.rol === 'preceptor') {
      vaciar(app, pantallaMensaje('Crumb es para profesores y alumnos', 'Tu cuenta de preceptor se usa solo en Planillas.'));
      return;
    }
    vaciar(app, pantallaMensaje('Tu cuenta está pausada', 'Hablá con el administrador del colegio para reactivarla.'));
    return;
  }

  const ruta = rutaActual();
  const encontrada = RUTAS.find(([re]) => re.test(ruta));
  if (!encontrada) { location.hash = '#/'; return; }
  const params = ruta.match(encontrada[0]).slice(1);
  if (estado.perfil.id !== clasesMenuDe) { clasesMenu = null; clasesMenuDe = estado.perfil.id; }
  const main = h('main', { class: 'pagina' });
  const barra = barraSuperior();
  // En PC, menú lateral (salvo en el editor y el visor, que usan todo el ancho)
  if (/^\/(trabajo|material)\//.test(ruta)) vaciar(app, barra, main);
  else vaciar(app, h('div', { class: 'marco' }, menuLateral(),
    h('div', { class: 'velo-menu', onclick: () => document.body.classList.remove('menu-abierto') }),
    h('div', { class: 'marco-der' }, barra, main)));
  // Alto real de la barra de arriba: lo usan las barras de herramientas que quedan pegadas debajo
  medirBarra(barra);
  try {
    const modulo = await encontrada[1]();
    limpieza = (await modulo.render(main, params)) || null;
  } catch (e) {
    avisarError(e);
    vaciar(main, h('div', { class: 'card' }, h('h2', null, 'No se pudo abrir esta página'),
      h('p', { class: 'muted', style: { margin: '8px 0 14px' } }, e.message || ''), h('a', { class: 'btn', href: '#/' }, 'Volver al inicio')));
  }
}

function pantallaMensaje(titulo, texto) {
  return h('div', { class: 'fondo-ingreso' }, botonTema('tema-flot'), h('div', { class: 'caja-ingreso' },
    h('div', { class: 'logos' }, h('img', { src: logoCrumb(), alt: 'Crumb', class: claseLogo || null })),
    h('h1', null, titulo), h('p', { class: 'muted', style: { textAlign: 'center', margin: '10px 0 16px' } }, texto),
    h('button', { class: 'pri', style: { width: '100%' }, onclick: salir }, 'Salir')));
}

async function cargarPerfil() {
  if (!estado.usuario) { estado.perfil = null; return; }
  estado.perfil = ok(await sb.from('crumb_perfiles').select('*').eq('id', estado.usuario.id).maybeSingle());
  estado.gestor = false;
  if (estado.perfil && estado.perfil.rol !== 'alumno') {
    try { const { data } = await sb.rpc('crumb_puede_gestionar'); estado.gestor = data === true; } catch { /* sin la función: nada */ }
  }
}

async function iniciar() {
  if (!configurado) {
    vaciar(app, configCargado
      ? pantallaMensaje('Falta configurar Crumb',
        'El archivo config.js que está publicado todavía tiene los datos de ejemplo. Completá SUPABASE_URL y SUPABASE_KEY (entre comillas) y subilo de nuevo.')
      : pantallaMensaje('No se pudo leer config.js',
        'El archivo config.js no se encontró o tiene un error de escritura. Revisá que la URL y la clave estén entre comillas "…" y que cada línea termine con una coma.'));
    app.querySelector('button')?.remove();
    return;
  }
  if (!navigator.onLine) sinConexion = true;
  // Alumno en PC que había cerrado la pestaña: arranca sin sesión
  if (await debeCerrarSesion()) {
    try { await sb.auth.signOut({ scope: 'local' }); } catch { /* sin conexión */ }
    try { Object.keys(localStorage).filter((k) => /^sb-.*-auth-token/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch { /* nada */ }
    olvidarMarca();
  }
  const { data } = await sb.auth.getSession();
  estado.usuario = data.session?.user || null;
  if (estado.usuario) { const t = document.querySelector('.splash-txt'); if (t) t.textContent = 'Cargando tus datos…'; }
  try { await cargarPerfil(); } catch (e) { if (esErrorDeRed(e)) sinConexion = true; else avisarError(e); }
  activarIntegridad(esAlumno()); if (estado.perfil) marcarSesion(esAlumno());
  if (estado.perfil?.activo) iniciarNotificaciones();
  if (/access_token|error_description/.test(location.hash) && !recuperando) {
    history.replaceState(null, '', location.pathname + '#/');
  }

  sb.auth.onAuthStateChange(async (evento, sesion) => {
    if (evento === 'PASSWORD_RECOVERY') { recuperando = true; estado.usuario = sesion?.user || null; mostrarRuta(); return; }
    if (evento === 'TOKEN_REFRESHED' || evento === 'INITIAL_SESSION') return;
    const antes = estado.usuario?.id;
    estado.usuario = sesion?.user || null;
    if (antes === estado.usuario?.id && evento !== 'USER_UPDATED') return;
    setTimeout(async () => {   // fuera del callback, como recomienda Supabase
      try { await cargarPerfil(); } catch (e) { avisarError(e); }
      activarIntegridad(esAlumno()); if (estado.perfil) marcarSesion(esAlumno());
      if (estado.perfil?.activo) iniciarNotificaciones(); else detenerNotificaciones();
      mostrarRuta();
    }, 0);
  });

  window.addEventListener('hashchange', () => {
    if (/access_token|error_description/.test(location.hash)) return;
    mostrarRuta();
  });
  mostrarRuta();
}

// ---------------------------------------------------------------- Actualización silenciosa
// Cada X segundos, si nadie está usando la pantalla, se vuelve a armar la página "por detrás"
// y se reemplaza de golpe solo si cambió algo: no parpadea ni se mueve la posición.
let ultimaActividad = Date.now();
for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'input', 'scroll']) {
  window.addEventListener(ev, () => { ultimaActividad = Date.now(); }, { passive: true, capture: true });
}
let refrescando = false;
async function refrescarSilencioso(forzado = false) {
  const seg = Number(window.CRUMB_CONFIG?.REFRESCO_SEGUNDOS) || 0;
  if ((!seg && !forzado) || refrescando || document.hidden || !estado.perfil?.activo) return false;
  if (!forzado && Date.now() - ultimaActividad < seg * 1000) return false;
  const ruta = rutaActual();
  // No se toca: el editor de trabajos, el muro y el chat (ya son en tiempo real) ni nada abierto o con foco
  if (/^\/(trabajo|material)\//.test(ruta) || (forzado ? /\/crumb$/ : /^\/clase\/[\w-]+(\/(muro|crumb))?$/).test(ruta)) return true;
  if (document.querySelector('.modal, .menu-lista, .presentando, .paleta:not(.oculto)')) return;
  const foco = document.activeElement;
  if (foco && foco !== document.body && foco.matches('input, textarea, select, [contenteditable="true"]')) return;
  const encontrada = RUTAS.find(([re]) => re.test(ruta));
  const viejo = app.querySelector('main.pagina');
  if (!encontrada || !viejo) return;
  // Si escribiste un filtro o elegiste algo en la pantalla, no se actualiza (se perdería lo que hiciste)
  const tocado = [...viejo.querySelectorAll('input, textarea, select')].some((el) => {
    if (el.type === 'checkbox' || el.type === 'radio') return el.checked !== el.defaultChecked;
    if (el.tagName === 'SELECT') return [...el.options].some((o) => o.selected !== o.defaultSelected);
    if (el.type === 'file') return el.files?.length > 0;
    return el.value !== el.defaultValue;
  });
  if (tocado) return;

  refrescando = true;
  const inicio = ultimaActividad;
  const oculto = h('div', { 'aria-hidden': 'true', style: { position: 'fixed', left: '-10000px', top: '0', width: app.clientWidth + 'px', visibility: 'hidden', pointerEvents: 'none' } });
  const nuevo = h('main', { class: 'pagina' });
  oculto.append(nuevo);
  document.body.append(oculto);
  let limpiezaNueva = null;
  const descartar = () => { try { limpiezaNueva?.(); } catch { /* nada */ } oculto.remove(); };
  try {
    const modulo = await encontrada[1]();
    limpiezaNueva = (await modulo.render(nuevo, ruta.match(encontrada[0]).slice(1))) || null;
    // Espera a que termine de cargar (sin ruedita) hasta 4 segundos
    for (let i = 0; i < 40 && nuevo.querySelector('.spinner'); i++) await new Promise((r) => setTimeout(r, 100));
    // …y a que deje de cambiar (partes que cargan después, como el material de una tarea)
    let antes = '';
    for (let i = 0; i < 20 && antes !== nuevo.innerHTML; i++) { antes = nuevo.innerHTML; await new Promise((r) => setTimeout(r, 250)); }
    const cambio = nuevo.innerHTML !== viejo.innerHTML;
    if (nuevo.querySelector('.spinner') || (!forzado && ultimaActividad !== inicio) || rutaActual() !== ruta || !viejo.isConnected || !cambio) { descartar(); return !cambio; }
    const y = window.scrollY;
    const anterior = limpieza;
    viejo.replaceWith(nuevo);
    oculto.remove();
    limpieza = limpiezaNueva;
    try { anterior?.(); } catch (e) { console.warn(e); }
    window.scrollTo(0, y);
    return true;
  } catch {
    descartar();
    return false;
  } finally {
    refrescando = false;
  }
}

// Después de guardar, editar o borrar algo: el menú y la pantalla se ponen al día solos.
// Si en ese momento hay una ventana abierta o estás escribiendo, espera a que termines (hasta 15 s).
let cambioPendiente = null;
window.addEventListener('crumb:cambio', () => {
  repintarMenu();
  clearTimeout(cambioPendiente?.t);
  const hasta = Date.now() + 15000;
  const intentar = async () => {
    const listo = await refrescarSilencioso(true);
    if (!listo && Date.now() < hasta) cambioPendiente = { t: setTimeout(intentar, 700) };
  };
  cambioPendiente = { t: setTimeout(intentar, 350) };
});
// Al volver para atrás a una página, también se actualiza el menú
window.addEventListener('hashchange', () => setTimeout(repintarMenu, 50));
setInterval(() => refrescarSilencioso(), 1000 * Math.max(3, Number(window.CRUMB_CONFIG?.REFRESCO_SEGUNDOS) || 5));

// Logo festivo también en la pantalla de carga
{
  const spl = document.querySelector('.splash-logo img');
  if (spl && FIESTA) {
    spl.src = logoCrumb();
    spl.parentElement.classList.add('festivo');
    spl.closest('.splash')?.querySelector('.splash-nombre')?.insertAdjacentElement('afterend', h('p', { class: 'splash-fiesta' }, FIESTA.nombre));
  }
}

// El aviso de instalación se carga aparte: si falla, la app igual arranca
import('./instalar.js').then((m) => m.iniciarAvisoInstalar()).catch((e) => console.warn('Aviso de instalación:', e));
iniciar().catch(avisarError);
