// Avisos: campanita con los no leídos, cartel al instante y aviso del navegador.
import { sb, ok, estado } from './sb.js';
import { h, vaciar, icono, hace } from './ui.js';

const ICONOS = { tarea: 'tarea', muro: 'chat', respuesta: 'chat', entrega: 'check', devolucion: 'documento' };
let canal = null;
let usuario = null;
let lista = [];
const campanas = new Set();   // botones dibujados (la barra se vuelve a dibujar al cambiar de página)

const noLeidas = () => lista.filter((n) => !n.leida).length;

export async function iniciarNotificaciones() {
  const uid = estado.perfil?.id;
  if (!uid || uid === usuario) return;
  detenerNotificaciones();
  usuario = uid;
  try {
    lista = ok(await sb.from('crumb_notificaciones').select('*').eq('usuario_id', uid).order('id', { ascending: false }).limit(40));
  } catch (e) { console.warn('Sin notificaciones', e.message); lista = []; }
  actualizar();
  canal = sb.channel(`notif-${uid}-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crumb_notificaciones', filter: `usuario_id=eq.${uid}` }, (p) => {
      const n = p.new;
      if (!n?.id || lista.some((x) => x.id === n.id)) return;
      lista = [n, ...lista].slice(0, 60);
      actualizar();
      avisar(n);
    })
    .subscribe();
}

export function detenerNotificaciones() {
  if (canal) sb.removeChannel(canal);
  canal = null;
  usuario = null;
  lista = [];
  actualizar();
}

function actualizar() {
  const n = noLeidas();
  for (const c of campanas) {
    if (!c.boton.isConnected) { campanas.delete(c); continue; }
    c.contador.textContent = n > 9 ? '9+' : String(n);
    c.contador.classList.toggle('oculto', n === 0);
    c.boton.setAttribute('aria-label', n ? `Avisos: ${n} sin leer` : 'Avisos');
    if (c.panel.isConnected && !c.panel.classList.contains('oculto')) dibujarPanel(c);
  }
  try { n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.(); } catch { /* no soportado */ }
}

async function marcarLeida(n) {
  if (n.leida) return;
  n.leida = true;
  actualizar();
  await sb.from('crumb_notificaciones').update({ leida: true }).eq('id', n.id);
}

async function marcarTodas() {
  lista.forEach((n) => { n.leida = true; });
  actualizar();
  await sb.from('crumb_notificaciones').update({ leida: true }).eq('usuario_id', usuario).eq('leida', false);
}

async function borrarLeidas() {
  const ids = lista.filter((n) => n.leida).map((n) => n.id);
  if (!ids.length) return;
  const antes = lista;
  lista = lista.filter((n) => !n.leida);
  actualizar();
  const { error } = await sb.from('crumb_notificaciones').delete().eq('usuario_id', usuario).in('id', ids);
  if (error) { lista = antes; actualizar(); console.warn('No se pudieron borrar los avisos', error.message); }
}

function abrir(n) {
  marcarLeida(n);
  for (const c of campanas) c.panel.classList.add('oculto');
  location.hash = n.enlace.replace(/^#/, '');
}

// ---------- Cartel en pantalla + aviso del sistema ----------
export function avisar(n) {
  const cartel = h('button', { type: 'button', class: 'aviso-notif', onclick: () => { cartel.remove(); abrir(n); } },
    h('span', { class: 'tipo-icono' }, icono(ICONOS[n.tipo] || 'campana')),
    h('span', { class: 'aviso-notif-texto' }, h('b', null, n.titulo), n.texto ? h('small', null, n.texto) : null),
    h('span', { class: 'aviso-notif-x', 'aria-hidden': 'true' }, icono('x')));
  document.body.append(cartel);
  setTimeout(() => cartel.classList.add('ver'), 20);
  setTimeout(() => { cartel.classList.remove('ver'); setTimeout(() => cartel.remove(), 300); }, 7000);

  if (document.visibilityState === 'hidden' && 'Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then((reg) => reg.showNotification(n.titulo, {
      body: n.texto, icon: 'assets/iconos/icono-192.png', badge: 'assets/iconos/favicon.png', tag: `crumb-${n.id}`, data: { enlace: n.enlace },
    })).catch(() => {});
  }
}

// ---------- Campanita y lista ----------
function dibujarPanel(c) {
  const permiso = 'Notification' in window ? Notification.permission : 'no';
  vaciar(c.panel,
    h('div', { class: 'panel-notif-cabeza' },
      h('b', null, 'Avisos'),
      h('span', { class: 'panel-notif-acc' },
        noLeidas() ? h('button', { class: 'link', onclick: marcarTodas }, 'Marcar todo como leído') : null,
        lista.some((n) => n.leida) ? h('button', { class: 'link peligro', onclick: borrarLeidas }, 'Borrar leídos') : null)),
    lista.length ? h('div', { class: 'panel-notif-lista' }, lista.map((n) =>
      h('button', { type: 'button', class: 'notif-item' + (n.leida ? '' : ' nueva'), onclick: () => abrir(n) },
        h('span', { class: 'tipo-icono' }, icono(ICONOS[n.tipo] || 'campana')),
        h('span', { class: 'notif-texto' }, h('b', null, n.titulo), n.texto ? h('span', null, n.texto) : null, h('small', null, hace(n.creado_at))),
        n.leida ? null : h('span', { class: 'punto', 'aria-label': 'sin leer' }))))
      : h('p', { class: 'muted', style: { padding: '24px 16px', textAlign: 'center' } }, 'No tenés avisos todavía.'),
    permiso === 'default' ? h('div', { class: 'panel-notif-pie' },
      h('button', { class: 'chico', onclick: async () => { await Notification.requestPermission(); dibujarPanel(c); } },
        icono('campana'), 'Avisarme también con Crumb en segundo plano')) : null,
    permiso === 'denied' ? h('p', { class: 'panel-notif-pie muted' }, 'Los avisos del navegador están bloqueados para Crumb (se cambia desde el candado de la barra de direcciones).') : null);
}

export function crearCampana() {
  const contador = h('span', { class: 'contador oculto' });
  const boton = h('button', { type: 'button', class: 'campana', title: 'Avisos', 'aria-label': 'Avisos', 'aria-haspopup': 'true' }, icono('campana'), contador);
  const panel = h('div', { class: 'panel-notif oculto', role: 'dialog', 'aria-label': 'Avisos' });
  const c = { boton, contador, panel };
  campanas.add(c);
  boton.addEventListener('click', (e) => {
    e.stopPropagation();
    const cerrado = panel.classList.toggle('oculto');
    if (!cerrado) dibujarPanel(c);
  });
  panel.addEventListener('click', (e) => e.stopPropagation());
  setTimeout(actualizar, 0);
  return h('span', { class: 'campana-wrap' }, boton, panel);
}

// Cerrar la lista al tocar afuera o con Escape (una sola vez para toda la app)
const cerrarTodas = () => { for (const c of campanas) c.panel.classList.add('oculto'); };
document.addEventListener('click', cerrarTodas);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarTodas(); });
