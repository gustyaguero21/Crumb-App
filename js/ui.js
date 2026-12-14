// Herramientas de interfaz: crear elementos, íconos, avisos y ventanas.

/** Crea un elemento. h('button', { class: 'pri', onclick }, 'Texto') */
export function h(tag, props, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  agregar(el, hijos);
  return el;
}

export function agregar(el, hijos) {
  for (const c of [hijos].flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function vaciar(el, ...hijos) {
  el.replaceChildren();
  return agregar(el, hijos);
}

// ---------- Íconos (trazos SVG fijos, sin datos del usuario) ----------
const RUTAS = {
  wifi_off: '<path d="M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.5-1.8M1.4 9a15 15 0 0 1 4.4-2.7M22.6 9A15 15 0 0 0 10.7 5.1M12 20h.01"/>',
  bajar: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  menos: '<path d="M5 12h14"/>',
  sangria_mas: '<path d="M3 5h18M11 10h10M11 14h10M3 19h18M3 9l4 3-4 3z"/>',
  sangria_menos: '<path d="M3 5h18M11 10h10M11 14h10M3 19h18M7 9l-4 3 4 3z"/>',
  interlineado: '<path d="M11 6h10M11 12h10M11 18h10M5 4v16M2.5 6.5 5 4l2.5 2.5M2.5 17.5 5 20l2.5-2.5"/>',
  caracter: '<path d="M5 20h4.5a7 7 0 1 1 5 0H19"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  salir: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  clases: '<path d="M4 5h7v14H4zM13 5h7v6h-7zM13 13h7v6h-7z"/>',
  documento: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  presentacion: '<path d="M3 4h18v12H3zM12 16v4M8 20h8"/>',
  archivo: '<path d="M14 3H7v18h10V6z"/><path d="M14 3v3h3"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  tarea: '<path d="M9 5h10M9 12h10M9 19h10M4 5l1 1 2-2M4 12l1 1 2-2M4 19l1 1 2-2"/>',
  usuarios: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .7 3.2 2.6 3.5 5.5"/>',
  escudo: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  enviar: '<path d="M4 12h14M13 6l6 6-6 6"/>',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
  refrescar: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
  papelera: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  candado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  atras: '<path d="M15 5l-7 7 7 7"/>',
  adelante: '<path d="M9 5l7 7-7 7"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  ojo: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  subir: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  chispa: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  planillas: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/>',
  arriba: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  abajo: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  lista: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  listanum: '<path d="M10 6h10M10 12h10M10 18h10M4 5h1v4M4 9h2M4 15h2l-2 3h2"/>',
  cita: '<path d="M6 17c2-1 3-3 3-6V7H5v4h4M15 17c2-1 3-3 3-6V7h-4v4h4"/>',
  deshacer: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  rehacer: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  centro: '<path d="M4 6h16M7 12h10M5 18h14"/>',
  izquierda: '<path d="M4 6h16M4 12h10M4 18h14"/>',
  pantalla: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  // Materias (para la tarjeta de cada clase)
  m_libro: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  m_globo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  m_calculo: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h1M12 12h1M16 12h0M8 16h1M12 16h1M16 15v2"/>',
  m_pluma: '<path d="M20 4c-6 0-11 5-12 12l-3 4M8 16c4-1 7-3 9-6M14 6l4 4"/>',
  m_hoja: '<path d="M5 19c0-9 6-15 15-15 0 9-6 15-15 15z"/><path d="M5 19l8-8"/>',
  m_matraz: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 15h9"/>',
  m_paleta: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7" r="1"/>',
  m_musica: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  m_deporte: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c3.6 3.6 9.2 3.6 12.8 0M5.6 18.4c3.6-3.6 9.2-3.6 12.8 0"/>',
  m_idioma: '<path d="M4 5h9M8.5 3v2M6 5c1 4 4 7 7 8M11 5c-1 4-4 7-7 8"/><path d="M13 21l4-9 4 9M14.5 18h5"/>',
  m_compu: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M9 9l-2 2 2 2M15 9l2 2-2 2"/>',
  m_balanza: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  imprimir: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  resaltador: '<path d="M9 11l-5 5v4h4l5-5"/><path d="M14 4l6 6-7 7-6-6z"/>',
  imagen: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  tabla: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>',
  linea: '<path d="M3 12h18"/>',
  derecha: '<path d="M4 6h16M10 12h10M6 18h14"/>',
  justificar: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  checklist: '<path d="M4 5l1.5 1.5L8 4M4 12l1.5 1.5L8 11M4 19l1.5 1.5L8 18M11 5h9M11 12h9M11 19h9"/>',
  borrador: '<path d="M7 21h10M5 15l9-9 5 5-9 9H5z"/><path d="M10 10l5 5"/>',
  compartir: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  campana: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  casa: '<path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendario: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
};

export function icono(nombre, clase = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', ('i ' + clase).trim());
  s.innerHTML = RUTAS[nombre] || '';
  return s;
}

// ---------- Avisos ----------
let toastTimer;
export function toast(texto, error = false) {
  const t = document.getElementById('toast');
  t.textContent = texto;
  t.className = 'ver' + (error ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, error ? 5000 : 3200);
}

export function avisarError(e) {
  console.error(e);
  toast(e?.message || 'Algo salió mal. Probá de nuevo.', true);
}

// ---------- Ventanas ----------
/** Abre una ventana. contenido: elemento. Devuelve { cerrar, caja }. */
export function abrirModal(titulo, contenido, { ancho } = {}) {
  const caja = h('div', { class: 'modal-caja', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
    h('h2', null, titulo), contenido);
  if (ancho) caja.style.width = `min(${ancho}px, 100%)`;
  const fondo = h('div', { class: 'modal' }, caja);
  const cerrar = () => { fondo.remove(); document.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') cerrar(); };
  fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) cerrar(); });
  document.addEventListener('keydown', esc);
  document.body.append(fondo);
  setTimeout(() => caja.querySelector('input, textarea, select, button')?.focus(), 30);
  return { cerrar, caja };
}

/**
 * Formulario en ventana. campos(form) agrega los campos; alGuardar(datos) puede
 * tirar error (se muestra en la ventana). Devuelve una promesa con el resultado.
 */
export function formularioModal(titulo, campos, alGuardar, { textoBoton = 'Guardar', ancho } = {}) {
  return new Promise((resolver) => {
    const error = h('p', { class: 'err' });
    const boton = h('button', { type: 'submit', class: 'pri' }, textoBoton);
    const form = h('form', null);
    campos(form);
    agregar(form, [error, h('div', { class: 'acciones' },
      h('button', { type: 'button', onclick: () => { m.cerrar(); resolver(null); } }, 'Cancelar'), boton)]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      error.textContent = '';
      boton.disabled = true;
      try {
        const r = await alGuardar(Object.fromEntries(new FormData(form)), form);
        m.cerrar();
        resolver(r ?? true);
      } catch (err) {
        error.textContent = err?.message || 'No se pudo guardar.';
        boton.disabled = false;
      }
    });
    const m = abrirModal(titulo, form, { ancho });
  });
}

export function confirmar(texto, { titulo = 'Confirmar', boton = 'Sí, continuar', peligro = false } = {}) {
  return new Promise((resolver) => {
    const cont = h('div', null,
      h('p', { style: { marginBottom: '16px' } }, texto),
      h('div', { class: 'acciones' },
        h('button', { onclick: () => { m.cerrar(); resolver(false); } }, 'Cancelar'),
        h('button', { class: peligro ? 'peligro' : 'pri', onclick: () => { m.cerrar(); resolver(true); } }, boton)));
    const m = abrirModal(titulo, cont);
  });
}

// ---------- Campos de formulario ----------
export function campo(etiqueta, props = {}, extra) {
  const tag = props.tag || 'input';
  delete props.tag;
  let control;
  if (tag === 'select') {
    const { opciones = [], ...resto } = props;
    control = h('select', resto, opciones.map(([v, t]) => h('option', { value: v, selected: String(props.value) === String(v) }, t)));
  } else {
    control = h(tag, props);
    if (tag === 'textarea' && props.value != null) control.value = props.value;
  }
  return h('label', { class: 'campo' }, etiqueta, control, extra);
}

export function casilla(etiqueta, props = {}) {
  return h('label', { class: 'check' }, h('input', { type: 'checkbox', ...props }), etiqueta);
}

// ---------- Formatos ----------
export function fecha(iso, conHora = false) {
  if (!iso) return '';
  const d = new Date(iso);
  const op = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) op.year = 'numeric';
  if (conHora) { op.hour = '2-digit'; op.minute = '2-digit'; }
  return d.toLocaleString('es-AR', op);
}

export function nombreDe(p) {
  return [p?.nombre, p?.apellido].filter(Boolean).join(' ') || p?.email || 'Sin nombre';
}

const COLORES = ['#003794', '#2c8a26', '#0b4fc0', '#7c3aed', '#b45309', '#0e7490', '#be185d', '#475569'];
export function colorDe(texto = '') {
  let n = 0;
  for (const c of texto) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return COLORES[n % COLORES.length];
}

export function avatar(p, enLinea = false) {
  const nombre = nombreDe(p);
  const ini = nombre.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  return h('span', { class: 'avatar' + (enLinea ? ' en-linea' : ''), title: nombre, style: { background: colorDe(p?.id || nombre) } }, ini);
}

export function codigoLindo(c) {
  if (!c) return '';
  return c.length === 6 ? `${c.slice(0, 3)}-${c.slice(3)}` : c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

export function tamano(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

/** Texto de la IA → HTML seguro (escapa todo y solo agrega negritas, listas y párrafos). */
export function markdownSeguro(texto) {
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const linea = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>');
  const bloques = [];
  let lista = null;
  for (const raw of String(texto || '').split('\n')) {
    const l = raw.trimEnd();
    const mUl = l.match(/^\s*[-*•]\s+(.*)/);
    const mOl = l.match(/^\s*\d+[.)]\s+(.*)/);
    if (mUl || mOl) {
      const tipo = mUl ? 'ul' : 'ol';
      if (!lista || lista.tipo !== tipo) { lista = { tipo, items: [] }; bloques.push(lista); }
      lista.items.push(linea((mUl || mOl)[1]));
    } else if (l.trim() === '') {
      lista = null;
    } else {
      lista = null;
      bloques.push({ tipo: 'p', html: linea(l.replace(/^#+\s*/, '')) });
    }
  }
  return bloques.map((b) => b.tipo === 'p' ? `<p>${b.html}</p>` : `<${b.tipo}>${b.items.map((i) => `<li>${i}</li>`).join('')}</${b.tipo}>`).join('');
}

export function cargando(texto = 'Cargando…') {
  return h('div', { class: 'vacio' }, h('span', { class: 'spinner' }), h('p', { style: { marginTop: '8px' } }, texto));
}

export function vacio(nombreIcono, texto, accion) {
  return h('div', { class: 'vacio' }, icono(nombreIcono), h('p', null, texto), accion ? h('div', { style: { marginTop: '12px' } }, accion) : null);
}

export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    toast('Copiado');
  } catch {
    toast('No se pudo copiar. Seleccioná el texto a mano.', true);
  }
}

// ---------- Modo claro / oscuro (igual que Planillas) ----------
export const esOscuro = () => document.documentElement.classList.contains('osc');

export function aplicarTema(osc) {
  document.documentElement.classList.toggle('osc', osc);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', osc ? '#0b1f4d' : '#003794');
  document.querySelectorAll('button.tema').forEach((b) => {
    b.textContent = osc ? '☀' : '☾';
    b.title = osc ? 'Modo claro' : 'Modo oscuro';
  });
}

export function botonTema(extra = '') {
  const b = h('button', { type: 'button', class: ('tema ' + extra).trim(), 'aria-label': 'Cambiar entre modo claro y oscuro', title: esOscuro() ? 'Modo claro' : 'Modo oscuro' }, esOscuro() ? '☀' : '☾');
  b.addEventListener('click', () => {
    const osc = !esOscuro();
    aplicarTema(osc);
    try { localStorage.setItem('sn_tema', osc ? 'oscuro' : 'claro'); } catch { /* sin almacenamiento */ }
  });
  return b;
}

window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => {
  let elegido = null;
  try { elegido = localStorage.getItem('sn_tema'); } catch { /* nada */ }
  if (!elegido) aplicarTema(e.matches);
});

/** "hace 5 min", "hace 2 h" o la fecha */
export function hace(iso) {
  const seg = (Date.now() - new Date(iso)) / 1000;
  if (seg < 60) return 'recién';
  if (seg < 3600) return `hace ${Math.floor(seg / 60)} min`;
  if (seg < 86400) return `hace ${Math.floor(seg / 3600)} h`;
  return fecha(iso, true);
}

// ---------------------------------------------------------------- Logo de fechas especiales
// Navidad: 8 al 30/12 · Año nuevo: 31/12 al 2/1 · Días patrios de Argentina: el día exacto.
// Para probar otra fecha: agregá ?fiesta=navidad | anio | patria a la dirección.
const PATRIAS = {
  '03-02': 'Fundación de Mendoza', '04-02': 'Día de Malvinas', '05-25': 'Revolución de Mayo', '06-20': 'Día de la Bandera',
  '07-09': 'Día de la Independencia', '08-17': 'Homenaje al General San Martín', '11-20': 'Día de la Soberanía Nacional',
};
export function fiestaDeHoy(fecha = new Date()) {
  const forzada = new URLSearchParams(location.search).get('fiesta');
  if (['navidad', 'anio', 'patria'].includes(forzada)) return { tipo: forzada, nombre: { navidad: '¡Feliz Navidad!', anio: '¡Feliz año nuevo!', patria: 'Día patrio' }[forzada] };
  const md = String(fecha.getMonth() + 1).padStart(2, '0') + '-' + String(fecha.getDate()).padStart(2, '0');
  if (md >= '12-08' && md <= '12-30') return { tipo: 'navidad', nombre: '¡Feliz Navidad!' };
  if (md === '12-31' || md <= '01-02') return { tipo: 'anio', nombre: '¡Feliz año nuevo!' };
  if (PATRIAS[md]) return { tipo: 'patria', nombre: PATRIAS[md] };
  return null;
}
export const FIESTA = fiestaDeHoy();
/** Logo de Crumb del día: el normal o el festivo (gorrito, champán o banderas). */
export const logoCrumb = (grande = false) => (FIESTA ? `assets/fiestas/logo-${FIESTA.tipo}.jpg` : grande ? 'assets/logo-crumb.png' : 'assets/logo-crumb-128.png');
export const claseLogo = FIESTA ? 'logo-festivo' : '';
