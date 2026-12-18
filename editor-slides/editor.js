/* Editor de presentaciones de Crumb (estilo Presentaciones). Vive en un iframe del mismo origen:
   la configuración y el guardado vienen de window.parent.CRUMB_SLIDES (ver js/editor-slides2.js). */
'use strict';

const CFG = (() => { try { return window.parent.CRUMB_SLIDES || {}; } catch (_) { return {}; } })();
const EDITABLE = CFG.editable !== false;
const W = 960, H = 540;

const FONTS = [
  ['Arial, sans-serif', 'Arial'], ["'Roboto', sans-serif", 'Roboto'], ["'Inter', sans-serif", 'Inter'],
  ['Georgia, serif', 'Georgia'], ["'Times New Roman', serif", 'Times New Roman'], ['Verdana, sans-serif', 'Verdana'],
  ["'Trebuchet MS', sans-serif", 'Trebuchet MS'], ["'Courier New', monospace", 'Courier New'], ["'Comic Sans MS', cursive", 'Comic Sans MS'],
];
const THEMES = [
  { id: 'simple-light', name: 'Sencillo claro', bg: '#FFFFFF', titleColor: '#1F1F1F', bodyColor: '#5F6368', accent: '#1A73E8', font: 'Arial, sans-serif' },
  { id: 'simple-dark', name: 'Sencillo oscuro', bg: '#1E1E1E', titleColor: '#FFFFFF', bodyColor: '#BDC1C6', accent: '#FBBC04', font: "'Roboto', sans-serif" },
  { id: 'azul-colegio', name: 'Azul colegio', bg: 'linear-gradient(135deg, #002a73, #0b4fc0)', titleColor: '#FFFFFF', bodyColor: '#E3EBFA', accent: '#7EE07A', font: "'Inter', sans-serif" },
  { id: 'verde-colegio', name: 'Verde colegio', bg: 'linear-gradient(135deg, #1d6b18, #38aa30)', titleColor: '#FFFFFF', bodyColor: '#EAF7E8', accent: '#FFE082', font: "'Inter', sans-serif" },
  { id: 'claro-colegio', name: 'Claro con azul', bg: '#FFFFFF', titleColor: '#003794', bodyColor: '#1F2937', accent: '#2E9E3E', font: 'Arial, sans-serif' },
  { id: 'coral', name: 'Coral', bg: '#FFF5F3', titleColor: '#C5221F', bodyColor: '#5F6368', accent: '#EA4335', font: "'Trebuchet MS', sans-serif" },
  { id: 'emerald', name: 'Esmeralda', bg: '#F0FDF4', titleColor: '#14532D', bodyColor: '#374151', accent: '#16A34A', font: 'Georgia, serif' },
  { id: 'midnight', name: 'Medianoche', bg: '#0F172A', titleColor: '#F8FAFC', bodyColor: '#94A3B8', accent: '#38BDF8', font: "'Inter', sans-serif" },
  { id: 'amber', name: 'Ámbar', bg: '#FFFBEB', titleColor: '#78350F', bodyColor: '#92400E', accent: '#F59E0B', font: 'Georgia, serif' },
  { id: 'pizarra', name: 'Pizarra', bg: '#263238', titleColor: '#FFD54F', bodyColor: '#ECEFF1', accent: '#FFD54F', font: "'Comic Sans MS', cursive" },
];
const LAYOUTS = [
  { id: 'title', name: 'Título', boxes: [[80, 170, 800, 120], [160, 305, 640, 70]] },
  { id: 'section', name: 'Encabezado', boxes: [[80, 220, 800, 90]] },
  { id: 'title_and_body', name: 'Título y cuerpo', boxes: [[60, 40, 840, 72], [60, 130, 840, 360]] },
  { id: 'two_cols', name: 'Dos columnas', boxes: [[60, 40, 840, 72], [60, 130, 405, 360], [495, 130, 405, 360]] },
  { id: 'title_only', name: 'Solo título', boxes: [[60, 40, 840, 72]] },
  { id: 'blank', name: 'En blanco', boxes: [] },
  { id: 'big_number', name: 'Número grande', boxes: [[80, 160, 360, 200], [470, 210, 410, 120]] },
  { id: 'main_point', name: 'Idea principal', boxes: [[80, 190, 800, 150]] },
];
const BG_COLORS = ['#FFFFFF', '#F1F3F4', '#202124', '#000000', '#E8F0FE', '#FCE8E6', '#FEF7E0', '#E6F4EA', '#F3E8FD', '#003794', '#2E9E3E', '#D93025', '#F9AB00', '#1E8E3E', '#9334E6', '#FF6D01'];
const SHAPES = ['rect', 'roundRect', 'ellipse', 'triangle', 'arrow', 'star', 'diamond', 'callout', 'line'];
const TRANSITIONS = ['none', 'dissolve', 'fade', 'slide-right', 'slide-left', 'flip', 'gallery'];

/* ===================================================================== Datos seguros
   Lo que viene de la base lo pudo escribir otro alumno: se limpia todo antes de dibujarlo. */
const esColor = (v) => typeof v === 'string' && (/^#[0-9a-f]{3,8}$/i.test(v) || v === 'transparent' || /^rgba?\(\s*[\d.\s,%]+\)$/i.test(v));
const esFondo = (v) => esColor(v) || (typeof v === 'string' && /^linear-gradient\(\s*\d{1,3}deg\s*(,\s*#[0-9a-f]{3,8}(\s+\d{1,3}%)?\s*){2,4}\)$/i.test(v));
const color = (v, d) => (esColor(v) ? v : d);
const num = (v, d, min = -5000, max = 5000) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const fuente = (v) => (FONTS.some(([f]) => f === v) ? v : 'Arial, sans-serif');
const srcOk = (v) => typeof v === 'string' && (/^crumb:\/\/[\w\-./]+$/.test(v) || /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(v)) ? v : '';
const uno = (v, lista, d) => (lista.includes(v) ? v : d);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'id_' + Math.random().toString(36).slice(2, 10);

function limpiarHtml(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(`<body>${String(html)}</body>`, 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,meta,style,base,form,input,textarea,select,button,svg,math,video,audio,img').forEach((n) => n.remove());
  doc.body.querySelectorAll('*').forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on') || n.startsWith('data-') || n === 'id' || n === 'class' || n === 'contenteditable') el.removeAttribute(a.name);
      else if (n === 'href' && !/^(https?:|mailto:)/i.test(a.value.trim())) el.removeAttribute(a.name);
      else if (n === 'style' && /url\(|expression|javascript:/i.test(a.value)) el.removeAttribute(a.name);
      else if (!['href', 'style', 'color', 'face', 'size', 'target', 'rel'].includes(n)) el.removeAttribute(a.name);
    }
    if (el.tagName === 'A') { el.setAttribute('rel', 'noopener noreferrer'); el.setAttribute('target', '_blank'); }
  });
  return doc.body.innerHTML;
}

function limpiarElemento(e) {
  if (!e || typeof e !== 'object') return null;
  const type = uno(e.type, ['text', 'shape', 'image', 'table'], null);
  if (!type) return null;
  const base = {
    id: typeof e.id === 'string' && /^[\w-]{1,40}$/.test(e.id) ? e.id : uid(), type,
    x: num(e.x, 100), y: num(e.y, 100), w: num(e.w, 200, 10, 4000), h: num(e.h, 100, 6, 4000), rotation: num(e.rotation, 0, -720, 720),
  };
  if (type === 'image') return { ...base, src: srcOk(e.src), stroke: color(e.stroke, 'transparent'), strokeWidth: num(e.strokeWidth, 0, 0, 20) };
  if (type === 'table') {
    const cells = Array.isArray(e.cells) ? e.cells.slice(0, 20).map((r) => (Array.isArray(r) ? r.slice(0, 10).map(limpiarHtml) : [])) : [['', '', '']];
    return { ...base, cells: cells.length ? cells : [['', '', '']], fontSize: num(e.fontSize, 14, 6, 96), color: color(e.color, '#1F1F1F'), headFill: color(e.headFill, '#E8F0FE') };
  }
  const texto = {
    html: limpiarHtml(e.html), fill: color(e.fill, type === 'shape' ? '#E8F0FE' : 'transparent'),
    stroke: color(e.stroke, type === 'shape' ? '#1A73E8' : 'transparent'), strokeWidth: num(e.strokeWidth, type === 'shape' ? 2 : 0, 0, 20),
    strokeDash: uno(e.strokeDash, ['solid', 'dashed', 'dotted'], 'solid'),
    fontFamily: fuente(e.fontFamily), fontSize: num(e.fontSize, 18, 6, 200), bold: !!e.bold, italic: !!e.italic, underline: !!e.underline, strike: !!e.strike,
    color: color(e.color, '#1F1F1F'), highlight: color(e.highlight, 'transparent'),
    align: uno(e.align, ['left', 'center', 'right', 'justify'], type === 'shape' ? 'center' : 'left'),
    vAlign: uno(e.vAlign, ['flex-start', 'center', 'flex-end'], type === 'shape' ? 'center' : 'flex-start'),
  };
  if (type === 'shape') return { ...base, ...texto, shape: uno(e.shape, SHAPES, 'rect') };
  return { ...base, ...texto, placeholder: typeof e.placeholder === 'string' ? e.placeholder.slice(0, 80) : '' };
}
function limpiarDiapo(s) {
  if (!s || typeof s !== 'object') return null;
  return {
    id: typeof s.id === 'string' && /^[\w-]{1,40}$/.test(s.id) ? s.id : uid(),
    bgColor: esFondo(s.bgColor) ? s.bgColor : '#FFFFFF',
    bgImage: srcOk(s.bgImage),
    notes: typeof s.notes === 'string' ? s.notes.slice(0, 20000) : '',
    transition: { type: uno(s.transition?.type, TRANSITIONS, 'fade'), duration: num(s.transition?.duration, 0.5, 0.2, 2) },
    elements: (Array.isArray(s.elements) ? s.elements : []).slice(0, 300).map(limpiarElemento).filter(Boolean),
  };
}
function limpiarDatos(d) {
  const slides = (Array.isArray(d?.slides) ? d.slides : []).slice(0, 300).map(limpiarDiapo).filter(Boolean);
  if (!slides.length) return null;
  return { themeId: THEMES.some((t) => t.id === d.themeId) ? d.themeId : 'simple-light', slides };
}

/* ===================================================================== Estado */
const getTheme = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

function createElementsForLayout(layoutId, th) {
  const t = (x, y, w, h, ph, fontSize, align, bold, col, vAlign = 'flex-start', html = '') => ({
    id: uid(), type: 'text', x, y, w, h, rotation: 0, html, placeholder: ph,
    fill: 'transparent', stroke: 'transparent', strokeWidth: 0, strokeDash: 'solid',
    fontFamily: th.font, fontSize, bold, italic: false, underline: false, strike: false,
    color: col, highlight: 'transparent', align, vAlign,
  });
  switch (layoutId) {
    case 'title': return [t(80, 175, 800, 115, 'Hacé clic para agregar un título', 52, 'center', true, th.titleColor, 'center'), t(160, 300, 640, 65, 'Hacé clic para agregar un subtítulo', 24, 'center', false, th.bodyColor)];
    case 'section': return [t(80, 210, 800, 110, 'Encabezado de sección', 42, 'center', true, th.titleColor, 'center')];
    case 'title_and_body': return [t(55, 38, 850, 72, 'Hacé clic para agregar un título', 34, 'left', true, th.titleColor), t(55, 126, 850, 365, 'Hacé clic para agregar texto', 20, 'left', false, th.bodyColor)];
    case 'two_cols': return [t(55, 38, 850, 72, 'Hacé clic para agregar un título', 34, 'left', true, th.titleColor), t(55, 126, 415, 365, 'Columna izquierda', 18, 'left', false, th.bodyColor), t(490, 126, 415, 365, 'Columna derecha', 18, 'left', false, th.bodyColor)];
    case 'title_only': return [t(55, 38, 850, 72, 'Hacé clic para agregar un título', 34, 'left', true, th.titleColor)];
    case 'big_number': return [t(60, 150, 360, 220, '100%', 84, 'center', true, th.accent, 'center', '100%'), t(450, 200, 440, 140, 'Describí el dato clave', 26, 'left', false, th.titleColor, 'center')];
    case 'main_point': return [t(80, 160, 800, 200, 'Idea principal', 44, 'center', true, th.titleColor, 'center')];
    default: return [];
  }
}
const nuevaDiapo = (layoutId, th) => ({ id: uid(), bgColor: th.bg, bgImage: '', notes: '', transition: { type: 'fade', duration: 0.5 }, elements: createElementsForLayout(layoutId, th) });

let state = limpiarDatos(CFG.datos) || (() => { const th = THEMES[0]; return { themeId: th.id, slides: [nuevaDiapo('title', th)] }; })();
const ui = { active: 0, zoom: 'fit', grid: false, notes: window.innerWidth > 760, silencio: true, ultimoTecleo: 0, bloqueado: false };
let selectedElId = null;
let editingId = null;
let clipboardEl = null;
let historyStack = [];
let redoStack = [];
let presenterIndex = 0;
let currentScale = 1;

const activeSlide = () => state.slides[ui.active] || state.slides[0];
const activeEl = () => activeSlide().elements.find((e) => e.id === selectedElId) || null;
const puedeEditar = () => EDITABLE && !ui.bloqueado;

/* ===================================================================== Guardado */
let saveTimer = null;
function guardar() {
  if (ui.silencio || !EDITABLE) return;
  estado('Guardando…', false);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(guardarAhora, 400);
}
function guardarAhora() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!EDITABLE || !CFG.alCambiar) return;
  try { CFG.alCambiar({ ...state, autor: CFG.yoId || '' }); } catch (e) { console.error(e); }
}
function estado(texto, ok) {
  const i = document.querySelector('#save-status .ms');
  const t = document.getElementById('save-status-text');
  if (i) i.textContent = ok ? 'cloud_done' : (/sin conexión|no se puede/i.test(texto) ? 'cloud_off' : 'sync');
  if (t) t.textContent = texto;
}
function pushHistory() {
  historyStack.push(JSON.stringify(state));
  if (historyStack.length > 60) historyStack.shift();
  redoStack = [];
  updateUndoButtons();
}
let histTimer = null;
function pushHistoryUnaVez() { if (!histTimer) pushHistory(); clearTimeout(histTimer); histTimer = setTimeout(() => { histTimer = null; }, 800); }
function undo() {
  if (!puedeEditar() || !historyStack.length) return;
  salirEdicion();
  redoStack.push(JSON.stringify(state));
  state = JSON.parse(historyStack.pop());
  ui.active = Math.min(ui.active, state.slides.length - 1);
  selectedElId = null; renderAll(); guardar(); updateUndoButtons();
}
function redo() {
  if (!puedeEditar() || !redoStack.length) return;
  salirEdicion();
  historyStack.push(JSON.stringify(state));
  state = JSON.parse(redoStack.pop());
  ui.active = Math.min(ui.active, state.slides.length - 1);
  selectedElId = null; renderAll(); guardar(); updateUndoButtons();
}
function updateUndoButtons() {
  document.getElementById('btn-undo').disabled = historyStack.length === 0;
  document.getElementById('btn-redo').disabled = redoStack.length === 0;
}

/* ===================================================================== Imágenes privadas (crumb://) */
const urls = new Map();
function urlDe(src) {
  if (!src) return '';
  if (src.startsWith('data:image/')) return src;
  const u = urls.get(src);
  return typeof u === 'string' ? u : '';
}
function resolver(src) {
  if (urls.has(src)) { const v = urls.get(src); return typeof v === 'string' ? Promise.resolve(v) : v; }
  if (!src || src.startsWith('data:') || !CFG.urlImagen) return Promise.resolve(urlDe(src));
  const p = Promise.resolve(CFG.urlImagen(src)).then((u) => { u = /^(https:|blob:|data:image\/)/.test(u || '') ? u : ''; urls.set(src, u); return u; }).catch(() => { urls.delete(src); return ''; });
  urls.set(src, p);
  return p;
}
function resolverImagenes(root) {
  root.querySelectorAll('img[data-src]').forEach((img) => {
    if (img.getAttribute('src')) return;
    resolver(img.dataset.src).then((u) => { if (u) img.src = u; });
  });
  root.querySelectorAll('[data-bg-src]').forEach((d) => {
    resolver(d.dataset.bgSrc).then((u) => { if (u) d.style.backgroundImage = `url("${u}")`; });
  });
}

/* ===================================================================== Dibujo */
function textStyle(el) {
  return `font-family:${el.fontFamily};font-size:${el.fontSize}px;font-weight:${el.bold ? 700 : 400};font-style:${el.italic ? 'italic' : 'normal'};`
    + `text-decoration:${[el.underline ? 'underline' : '', el.strike ? 'line-through' : ''].filter(Boolean).join(' ') || 'none'};`
    + `color:${el.color};background:${el.highlight !== 'transparent' ? el.highlight : 'transparent'};text-align:${el.align};justify-content:${el.vAlign};`;
}
function renderElementInnerHTML(el) {
  if (el.type === 'text') return `<div class="el-text-content" data-placeholder="${esc(el.placeholder)}" style="${textStyle(el)}">${el.html || ''}</div>`;
  if (el.type === 'image') {
    const u = urlDe(el.src);
    const borde = el.strokeWidth ? `outline:${el.strokeWidth}px solid ${el.stroke};outline-offset:-${el.strokeWidth}px;` : '';
    return el.src ? `<img class="el-img" alt="" draggable="false" data-src="${esc(el.src)}"${u ? ` src="${esc(u)}"` : ''} style="${borde}">` : '<div class="el-img-vacia"></div>';
  }
  if (el.type === 'table') {
    const filas = el.cells.map((r, ri) => '<tr>' + r.map((c, ci) => `<td data-r="${ri}" data-c="${ci}" style="background:${ri === 0 ? el.headFill : '#FFFFFF'};font-weight:${ri === 0 ? 700 : 400};color:${el.color};font-size:${el.fontSize}px">${c}</td>`).join('') + '</tr>').join('');
    return `<table class="el-table">${filas}</table>`;
  }
  if (el.type === 'shape') {
    const sw = el.strokeWidth;
    const stroke = sw ? el.stroke : 'transparent';
    const dash = el.strokeDash === 'dashed' ? ' stroke-dasharray="8,5"' : el.strokeDash === 'dotted' ? ' stroke-dasharray="2,4"' : '';
    const a = `fill="${el.fill}" stroke="${stroke}" stroke-width="${sw}"${dash} vector-effect="non-scaling-stroke" stroke-linejoin="round"`;
    let s;
    switch (el.shape) {
      case 'roundRect': s = `<rect x="1" y="1" width="98" height="98" rx="14" ry="14" ${a}/>`; break;
      case 'ellipse': s = `<ellipse cx="50" cy="50" rx="49" ry="49" ${a}/>`; break;
      case 'triangle': s = `<polygon points="50,1 99,99 1,99" ${a}/>`; break;
      case 'diamond': s = `<polygon points="50,1 99,50 50,99 1,50" ${a}/>`; break;
      case 'arrow': s = `<polygon points="1,28 60,28 60,6 99,50 60,94 60,72 1,72" ${a}/>`; break;
      case 'star': s = `<polygon points="50,2 62,36 98,36 69,58 80,94 50,72 20,94 31,58 2,36 38,36" ${a}/>`; break;
      case 'callout': s = `<path d="M3,3 H97 V75 H45 L25,97 V75 H3 Z" ${a}/>`; break;
      case 'line': s = `<line x1="0" y1="50" x2="100" y2="50" stroke="${el.stroke === 'transparent' ? '#1F1F1F' : el.stroke}" stroke-width="${Math.max(1, sw)}"${dash} vector-effect="non-scaling-stroke" stroke-linecap="round"/>`; break;
      default: s = `<rect x="1" y="1" width="98" height="98" ${a}/>`;
    }
    const txt = el.shape !== 'line' ? `<div class="el-shape-text" style="${textStyle(el)}background:transparent;">${el.html || ''}</div>` : '';
    return `<div class="el-shape-wrap"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${s}</svg>${txt}</div>`;
  }
  return '';
}
const cajaTexto = (el) => (el.type === 'text' && (el.fill !== 'transparent' || el.strokeWidth > 0))
  ? `background:${el.fill};border:${el.strokeWidth}px ${el.strokeDash} ${el.strokeWidth ? el.stroke : 'transparent'};` : '';
function slideStaticHTML(s) {
  return s.elements.map((el, i) => `<div style="position:absolute;left:${el.x}px;top:${el.y}px;width:${el.w}px;height:${el.h}px;z-index:${i + 1};transform:rotate(${el.rotation}deg);overflow:hidden;box-sizing:border-box;${cajaTexto(el)}">${renderElementInnerHTML(el)}</div>`).join('');
}
function bgHTML(s) {
  return s.bgImage ? `<div style="position:absolute;inset:0;background-size:cover;background-position:center;${urlDe(s.bgImage) ? `background-image:url('${esc(urlDe(s.bgImage))}')` : ''}" data-bg-src="${esc(s.bgImage)}"></div>` : '';
}

function renderAll() {
  ui.active = Math.max(0, Math.min(ui.active, state.slides.length - 1));
  document.getElementById('slide-canvas').classList.toggle('show-grid', ui.grid);
  document.getElementById('notes-panel').classList.toggle('hidden', !ui.notes);
  document.getElementById('notes-resizer').classList.toggle('hidden', !ui.notes);
  const notas = document.getElementById('speaker-notes');
  if (document.activeElement !== notas) notas.value = activeSlide().notes || '';
  renderFilmstrip();
  renderCanvas();
  updateToolbarContext();
  applyZoom();
}

function renderCanvas() {
  const slide = activeSlide();
  const bg = document.getElementById('canvas-bg');
  bg.style.background = slide.bgColor || '#FFFFFF';
  const bgi = document.getElementById('canvas-bg-img');
  bgi.style.backgroundImage = '';
  if (slide.bgImage) { const u = urlDe(slide.bgImage); if (u) bgi.style.backgroundImage = `url("${u}")`; else resolver(slide.bgImage).then((x) => { if (x && activeSlide() === slide) bgi.style.backgroundImage = `url("${x}")`; }); }
  const canvas = document.getElementById('slide-canvas');
  canvas.querySelectorAll('.slide-el').forEach((n) => n.remove());
  slide.elements.forEach((el, idx) => {
    const div = document.createElement('div');
    div.className = 'slide-el' + (el.id === selectedElId ? ' selected' : '') + ((el.type === 'text') && !el.html ? ' placeholder-empty' : '');
    div.dataset.id = el.id;
    div.style.cssText = `left:${el.x}px;top:${el.y}px;width:${el.w}px;height:${el.h}px;z-index:${idx + 1};transform:rotate(${el.rotation}deg);${cajaTexto(el)}`;
    div.innerHTML = renderElementInnerHTML(el) + (puedeEditar() ? '<div class="rotate-stem"></div><div class="rotate-handle" data-handle="rot"></div>'
      + ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<div class="resize-handle rh-${p}" data-handle="${p}"></div>`).join('') : '');
    attachElementInteractions(div, el);
    canvas.appendChild(div);
  });
  resolverImagenes(canvas);
}

let filmTimer = null;
function renderFilmstripPronto() { clearTimeout(filmTimer); filmTimer = setTimeout(renderFilmstrip, 500); }
function renderFilmstrip() {
  clearTimeout(filmTimer);
  const strip = document.getElementById('filmstrip');
  const scroll = [strip.scrollTop, strip.scrollLeft];
  strip.innerHTML = '';
  state.slides.forEach((s, idx) => {
    const row = document.createElement('div');
    row.className = 'thumb-row' + (idx === ui.active ? ' active' : '');
    row.draggable = puedeEditar();
    row.dataset.index = idx;
    row.setAttribute('role', 'button');
    row.setAttribute('aria-label', `Diapositiva ${idx + 1}`);
    row.innerHTML = `<span class="thumb-num">${idx + 1}</span><div class="thumb-card"><div class="thumb-inner" style="background:${s.bgColor}">${bgHTML(s)}${slideStaticHTML(s)}</div></div>`;
    row.addEventListener('click', () => { if (ui.active === idx) return; salirEdicion(); ui.active = idx; selectedElId = null; renderAll(); });
    row.addEventListener('contextmenu', (e) => {
      if (!puedeEditar()) return;
      e.preventDefault(); salirEdicion();
      ui.active = idx; renderAll();
      openMenuAt('menu-thumb-ctx', e.clientX, e.clientY);
    });
    row.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-diapo', String(idx)); e.dataTransfer.effectAllowed = 'move'; });
    row.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-diapo')) { e.preventDefault(); row.classList.add('drag-over'); } });
    row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
    row.addEventListener('drop', (e) => {
      row.classList.remove('drag-over');
      const raw = e.dataTransfer.getData('text/x-diapo');
      if (raw === '') return;
      e.preventDefault();
      const from = Number(raw);
      if (from === idx || Number.isNaN(from)) return;
      pushHistory();
      const [moved] = state.slides.splice(from, 1);
      state.slides.splice(idx, 0, moved);
      ui.active = idx; renderAll(); guardar();
    });
    strip.appendChild(row);
  });
  if (puedeEditar()) {
    const add = document.createElement('button');
    add.className = 'thumb-add';
    add.innerHTML = '<span class="ms">add</span><span>Nueva</span>';
    add.title = 'Nueva diapositiva';
    add.addEventListener('click', () => addSlide('title_and_body'));
    strip.appendChild(add);
  }
  [strip.scrollTop, strip.scrollLeft] = scroll;
  resolverImagenes(strip);
  const act = strip.querySelector('.thumb-row.active');
  if (act) {
    const r = act.getBoundingClientRect(), sr = strip.getBoundingClientRect();
    if (r.top < sr.top || r.bottom > sr.bottom || r.left < sr.left || r.right > sr.right) act.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function updateToolbarContext() {
  const el = activeEl();
  const shapeTools = document.getElementById('ctx-shape-tools');
  const textTools = document.getElementById('ctx-text-tools');
  if (!el || !puedeEditar()) { shapeTools.classList.add('hidden-ctx'); textTools.classList.add('hidden-ctx'); return; }
  shapeTools.classList.toggle('hidden-ctx', el.type === 'table');
  textTools.classList.toggle('hidden-ctx', !((el.type === 'text') || (el.type === 'shape' && el.shape !== 'line')));
  const fill = el.fill && el.fill !== 'transparent' ? el.fill : null;
  document.getElementById('ind-fill').style.background = fill || 'linear-gradient(135deg,#fff 45%,#d93025 47%,#d93025 53%,#fff 55%)';
  document.getElementById('ind-border').style.background = el.stroke && el.stroke !== 'transparent' && el.strokeWidth ? el.stroke : '#cccccc';
  document.getElementById('border-width').value = String(el.strokeWidth ?? 0);
  document.getElementById('border-dash').value = el.strokeDash || 'solid';
  if (el.type === 'text' || el.type === 'shape') {
    document.getElementById('font-family').value = el.fontFamily;
    document.getElementById('font-size').value = el.fontSize;
    document.getElementById('btn-bold').classList.toggle('active', !!el.bold);
    document.getElementById('btn-italic').classList.toggle('active', !!el.italic);
    document.getElementById('btn-underline').classList.toggle('active', !!el.underline);
    document.getElementById('ind-color').style.background = el.color;
    document.getElementById('ind-hl').style.background = el.highlight !== 'transparent' ? el.highlight : 'transparent';
    document.getElementById('icon-align').textContent = { left: 'format_align_left', center: 'format_align_center', right: 'format_align_right', justify: 'format_align_justify' }[el.align] || 'format_align_left';
    document.getElementById('icon-valign').textContent = { 'flex-start': 'vertical_align_top', center: 'vertical_align_center', 'flex-end': 'vertical_align_bottom' }[el.vAlign] || 'vertical_align_top';
  }
}

/* ===================================================================== Zoom */
function setZoom(val) { ui.zoom = val; document.getElementById('zoom-select').value = val; applyZoom(); closeAllMenus(); }
function applyZoom() {
  const vp = document.getElementById('canvas-viewport');
  const wrap = document.getElementById('canvas-scale-wrapper');
  const canvas = document.getElementById('slide-canvas');
  if (ui.zoom === 'fit') {
    const pad = window.innerWidth <= 760 ? 16 : 56;
    currentScale = Math.max(0.1, Math.min((vp.clientWidth - pad) / W, (vp.clientHeight - pad) / H, 1.35));
  } else currentScale = parseFloat(ui.zoom) || 1;
  canvas.style.transform = `scale(${currentScale})`;
  wrap.style.width = (W * currentScale) + 'px';
  wrap.style.height = (H * currentScale) + 'px';
}

/* ===================================================================== Elegir, mover, agrandar, rotar, escribir */
function selectEl(id) {
  if (selectedElId === id) return;
  if (editingId && editingId !== id) salirEdicion();
  selectedElId = id;
  document.querySelectorAll('#slide-canvas .slide-el').forEach((n) => n.classList.toggle('selected', n.dataset.id === id));
  updateToolbarContext();
}
function attachElementInteractions(div, el) {
  div.addEventListener('pointerdown', (e) => {
    if (!puedeEditar()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const handle = e.target.dataset?.handle;
    if (div.classList.contains('editing') && !handle) return;   // escribiendo: el texto se selecciona normal
    if (el.type === 'table' && e.target.closest('td[contenteditable="true"]')) return;
    e.stopPropagation();
    const yaElegido = selectedElId === el.id;
    selectEl(el.id);
    if (handle === 'rot') startRotate(e, el, div);
    else if (handle) startResize(e, el, div, handle);
    else startDrag(e, el, div, yaElegido);
  });
  div.addEventListener('dblclick', (e) => { if (!puedeEditar()) return; e.stopPropagation(); entrarAEscribir(div, el, e); });
}
function entrarAEscribir(div, el, e) {
  if (el.type === 'text' || (el.type === 'shape' && el.shape !== 'line')) enterEditMode(div, el, e);
  else if (el.type === 'table') {
    const td = e?.target?.closest?.('td') || div.querySelector('td');
    if (td) editarCelda(div, el, td);
  }
}
function editarCelda(div, el, td) {
  pushHistory();
  td.contentEditable = 'true';
  td.spellcheck = true;
  div.classList.add('editing');
  editingId = el.id;
  td.focus();
  ponerCursorAlFinal(td);
  td.oninput = () => { el.cells[td.dataset.r][td.dataset.c] = td.innerHTML; guardar(); renderFilmstripPronto(); };
  td.onblur = (ev) => {
    if (ev.relatedTarget && ev.relatedTarget.closest('td') && div.contains(ev.relatedTarget)) return;
    td.contentEditable = 'false';
    div.classList.remove('editing');
    if (editingId === el.id) editingId = null;
    el.cells[td.dataset.r][td.dataset.c] = td.innerHTML;
    renderFilmstrip(); guardar();
  };
}
function ponerCursorAlFinal(n) {
  const r = document.createRange(); r.selectNodeContents(n); r.collapse(false);
  const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
}
function enterEditMode(div, el, ev) {
  const target = div.querySelector(el.type === 'text' ? '.el-text-content' : '.el-shape-text');
  if (!target || editingId === el.id) return;
  pushHistory();
  editingId = el.id;
  div.classList.add('editing');
  target.contentEditable = 'true';
  target.spellcheck = true;
  target.focus({ preventScroll: true });
  // El cursor va donde se hizo clic (o al final)
  let puesto = false;
  if (ev && document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(ev.clientX, ev.clientY);
    if (r && target.contains(r.startContainer)) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); puesto = true; }
  }
  if (!puesto) ponerCursorAlFinal(target);
  target.oninput = () => {
    el.html = target.innerHTML;
    if (el.html === '<br>') { el.html = ''; }
    div.classList.toggle('placeholder-empty', el.type === 'text' && !el.html);
    ui.ultimoTecleo = Date.now();
    guardar(); renderFilmstripPronto();
  };
  target.onblur = (e) => {
    const rt = e.relatedTarget;
    if (rt && rt.closest && rt.closest('#main-toolbar, .dropdown-menu')) return;   // sigue escribiendo
    salirEdicion();
  };
}
function salirEdicion() {
  if (!editingId) return;
  const div = document.querySelector(`#slide-canvas .slide-el[data-id="${editingId}"]`);
  const el = activeSlide().elements.find((x) => x.id === editingId);
  editingId = null;
  if (!div) return;
  div.classList.remove('editing');
  div.querySelectorAll('[contenteditable="true"]').forEach((n) => { n.contentEditable = 'false'; });
  if (el && el.type !== 'table') {
    const target = div.querySelector('.el-text-content, .el-shape-text');
    if (target) { el.html = target.innerHTML === '<br>' ? '' : target.innerHTML; div.classList.toggle('placeholder-empty', el.type === 'text' && !el.html); }
  }
  renderFilmstrip(); guardar();
}

function startDrag(e, el, div, yaElegido) {
  const startX = e.clientX, startY = e.clientY;
  const origX = el.x, origY = el.y;
  let moved = false;
  const gh = document.getElementById('guide-h'), gv = document.getElementById('guide-v');
  try { div.setPointerCapture(e.pointerId); } catch (_) {}
  function onMove(ev) {
    const dx = (ev.clientX - startX) / currentScale, dy = (ev.clientY - startY) / currentScale;
    if (!moved && Math.hypot(dx, dy) * currentScale < (ev.pointerType === 'mouse' ? 3 : 8)) return;
    if (!moved) { pushHistory(); moved = true; }
    let nx = origX + dx, ny = origY + dy;
    const cx = nx + el.w / 2, cy = ny + el.h / 2;
    if (Math.abs(cx - W / 2) < 6) { nx = W / 2 - el.w / 2; gv.style.left = (W / 2) + 'px'; gv.style.display = 'block'; } else gv.style.display = 'none';
    if (Math.abs(cy - H / 2) < 6) { ny = H / 2 - el.h / 2; gh.style.top = (H / 2) + 'px'; gh.style.display = 'block'; } else gh.style.display = 'none';
    el.x = Math.round(nx); el.y = Math.round(ny);
    div.style.left = el.x + 'px'; div.style.top = el.y + 'px';
  }
  function onUp(ev) {
    div.removeEventListener('pointermove', onMove);
    div.removeEventListener('pointerup', onUp);
    div.removeEventListener('pointercancel', onUp);
    gh.style.display = 'none'; gv.style.display = 'none';
    if (moved) { renderFilmstrip(); guardar(); }
    else if (yaElegido && ev.type === 'pointerup' && ev.pointerType !== 'mouse') entrarAEscribir(div, el, ev);   // tocar de nuevo = escribir
  }
  div.addEventListener('pointermove', onMove);
  div.addEventListener('pointerup', onUp);
  div.addEventListener('pointercancel', onUp);
}
function startResize(e, el, div, handle) {
  pushHistory();
  const startX = e.clientX, startY = e.clientY;
  const { x, y, w, h } = el;
  const rad = (el.rotation || 0) * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
  const tgt = e.target;
  try { tgt.setPointerCapture(e.pointerId); } catch (_) {}
  const ratio = w / h;
  function onMove(ev) {
    const rx = (ev.clientX - startX) / currentScale, ry = (ev.clientY - startY) / currentScale;
    const dx = rx * cos + ry * sin, dy = -rx * sin + ry * cos;   // en el sentido de la caja rotada
    let nw = w, nh = h;
    if (handle.includes('e')) nw = w + dx;
    if (handle.includes('w')) nw = w - dx;
    if (handle.includes('s')) nh = h + dy;
    if (handle.includes('n')) nh = h - dy;
    nw = Math.max(20, nw); nh = Math.max(el.type === 'shape' && el.shape === 'line' ? 6 : 20, nh);
    if ((ev.shiftKey || el.type === 'image') && handle.length === 2) { if (nw / nh > ratio) nh = nw / ratio; else nw = nh * ratio; }
    // mantiene fijo el lado opuesto
    const ddw = nw - w, ddh = nh - h;
    const ox = handle.includes('w') ? -ddw : 0, oy = handle.includes('n') ? -ddh : 0;
    const cxShift = ox + ddw / 2, cyShift = oy + ddh / 2;
    const ncx = x + w / 2 + cxShift * cos - cyShift * sin, ncy = y + h / 2 + cxShift * sin + cyShift * cos;
    el.w = Math.round(nw); el.h = Math.round(nh);
    el.x = Math.round(ncx - nw / 2); el.y = Math.round(ncy - nh / 2);
    div.style.left = el.x + 'px'; div.style.top = el.y + 'px'; div.style.width = el.w + 'px'; div.style.height = el.h + 'px';
  }
  function onUp() {
    tgt.removeEventListener('pointermove', onMove); tgt.removeEventListener('pointerup', onUp); tgt.removeEventListener('pointercancel', onUp);
    renderFilmstrip(); guardar();
  }
  tgt.addEventListener('pointermove', onMove); tgt.addEventListener('pointerup', onUp); tgt.addEventListener('pointercancel', onUp);
}
function startRotate(e, el, div) {
  pushHistory();
  const rect = div.getBoundingClientRect();
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  const tgt = e.target;
  try { tgt.setPointerCapture(e.pointerId); } catch (_) {}
  function onMove(ev) {
    let a = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI) + 90;
    if (ev.shiftKey) a = Math.round(a / 15) * 15;
    else { const r = ((Math.round(a) % 90) + 90) % 90; if (r < 4 || r > 86) a = Math.round(a / 90) * 90; }   // se pega a 0°, 90°…
    el.rotation = Math.round(((a % 360) + 360) % 360);
    if (el.rotation > 180) el.rotation -= 360;
    div.style.transform = `rotate(${el.rotation}deg)`;
  }
  function onUp() {
    tgt.removeEventListener('pointermove', onMove); tgt.removeEventListener('pointerup', onUp); tgt.removeEventListener('pointercancel', onUp);
    renderFilmstrip(); guardar();
  }
  tgt.addEventListener('pointermove', onMove); tgt.addEventListener('pointerup', onUp); tgt.addEventListener('pointercancel', onUp);
}

/* ===================================================================== Insertar */
function agregarElemento(el) {
  pushHistory();
  activeSlide().elements.push(el);
  selectedElId = el.id;
  renderAll(); guardar();
  return document.querySelector(`#slide-canvas .slide-el[data-id="${el.id}"]`);
}
function insertTextBox() {
  closeAllMenus();
  if (!puedeEditar()) return;
  salirEdicion();
  const th = getTheme(state.themeId);
  const el = { id: uid(), type: 'text', x: 300, y: 220, w: 360, h: 80, rotation: 0, html: '', placeholder: 'Escribí acá…',
    fill: 'transparent', stroke: 'transparent', strokeWidth: 0, strokeDash: 'solid', fontFamily: th.font, fontSize: 22,
    bold: false, italic: false, underline: false, strike: false, color: th.titleColor, highlight: 'transparent', align: 'left', vAlign: 'flex-start' };
  const div = agregarElemento(el);
  if (div) enterEditMode(div, el);
}
function insertShape(shape) {
  closeAllMenus();
  if (!puedeEditar()) return;
  salirEdicion();
  const line = shape === 'line';
  const th = getTheme(state.themeId);
  agregarElemento({ id: uid(), type: 'shape', shape, x: line ? 340 : 390, y: line ? 260 : 205, w: line ? 280 : 180, h: line ? 20 : 130, rotation: 0,
    html: '', fill: line ? 'transparent' : '#E8F0FE', stroke: line ? th.titleColor : '#1A73E8', strokeWidth: 2, strokeDash: 'solid',
    fontFamily: th.font, fontSize: 16, bold: false, italic: false, underline: false, strike: false, color: '#1F1F1F', highlight: 'transparent', align: 'center', vAlign: 'center' });
}
function insertTable() {
  closeAllMenus();
  if (!puedeEditar()) return;
  salirEdicion();
  agregarElemento({ id: uid(), type: 'table', x: 230, y: 170, w: 500, h: 190, rotation: 0, fontSize: 14, color: '#1F1F1F', headFill: '#E8F0FE',
    cells: [['Columna 1', 'Columna 2', 'Columna 3'], ['', '', ''], ['', '', '']] });
}
function pedirImagen() { closeAllMenus(); if (!puedeEditar()) return; document.getElementById('img-file-input').click(); }
async function subir(file) {
  if (!CFG.subirImagen) throw new Error('No se pueden subir imágenes acá.');
  const c = document.getElementById('cargando-img');
  c.classList.add('ver');
  try { return await CFG.subirImagen(file); } finally { c.classList.remove('ver'); }
}
function medidas(file) {
  return new Promise((res) => {
    const u = URL.createObjectURL(file);
    const i = new Image();
    i.onload = () => { res([i.naturalWidth || 400, i.naturalHeight || 300, u]); };
    i.onerror = () => res([400, 300, u]);
    i.src = u;
  });
}
async function insertarImagenes(files, punto) {
  if (!puedeEditar()) return;
  salirEdicion();
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue;
    try {
      const [nw, nh, local] = await medidas(f);
      const src = await subir(f);
      urls.set(src, local);   // se ve al instante, sin esperar el enlace
      const esc2 = Math.min(1, 520 / nw, 360 / nh);
      const w = Math.round(nw * esc2), h = Math.round(nh * esc2);
      const x = punto ? Math.round(punto.x - w / 2) : Math.round((W - w) / 2);
      const y = punto ? Math.round(punto.y - h / 2) : Math.round((H - h) / 2);
      agregarElemento({ id: uid(), type: 'image', src, x, y, w, h, rotation: 0, stroke: 'transparent', strokeWidth: 0 });
    } catch (e) { showToast(e.message || 'No se pudo subir la imagen'); }
  }
}

/* ===================================================================== Formato */
function updateSelectedStyle(prop, val) {
  const el = activeEl();
  if (!el || !puedeEditar()) return;
  if (prop === 'fontSize') val = Math.max(6, Math.min(200, Math.round(Number(val) || el.fontSize || 18)));
  if (prop === 'strokeWidth') { val = Math.max(0, Math.min(20, Number(val) || 0)); if (val && (!el.stroke || el.stroke === 'transparent')) el.stroke = '#1F1F1F'; }
  if (prop === 'fontFamily') val = fuente(val);
  pushHistoryUnaVez();
  el[prop] = val;
  refrescarElegido();
}
function refrescarElegido() {
  const mantener = editingId;
  if (mantener) salirEdicion();
  renderCanvas(); renderFilmstrip(); updateToolbarContext(); guardar();
  if (mantener) { const el = activeEl(); const div = document.querySelector(`#slide-canvas .slide-el[data-id="${mantener}"]`); if (el && div && el.id === mantener) enterEditModeSinHistorial(div, el); }
}
function enterEditModeSinHistorial(div, el) {
  const largo = historyStack.length;
  enterEditMode(div, el);
  if (historyStack.length > largo) historyStack.pop();
  updateUndoButtons();
}
function colorElemento(prop, val) { if (esColor(val)) updateSelectedStyle(prop, val); }
function stepFontSize(d) { const el = activeEl(); if (el) updateSelectedStyle('fontSize', (el.fontSize || 18) + d); }

// Con texto marcado mientras se escribe, el formato va solo a lo marcado
let rangoGuardado = null;
document.addEventListener('selectionchange', () => {
  if (!editingId) return;
  const s = window.getSelection();
  if (!s.rangeCount) return;
  const r = s.getRangeAt(0);
  const div = document.querySelector(`#slide-canvas .slide-el[data-id="${editingId}"]`);
  if (div && div.contains(r.commonAncestorContainer)) rangoGuardado = r.cloneRange();
});
function conSeleccion() {
  if (!editingId || editingId !== selectedElId || !rangoGuardado || rangoGuardado.collapsed) return null;
  const div = document.querySelector(`#slide-canvas .slide-el[data-id="${editingId}"]`);
  const target = div && div.querySelector('.el-text-content, .el-shape-text');
  if (!target || !target.contains(rangoGuardado.commonAncestorContainer)) return null;
  return target;
}
function aplicarComando(target, cmd, val) {
  target.contentEditable = 'true';
  target.focus({ preventScroll: true });
  const s = window.getSelection(); s.removeAllRanges(); s.addRange(rangoGuardado);
  document.execCommand('styleWithCSS', false, true);
  document.execCommand(cmd, false, val);
  const el = activeEl();
  if (el) { el.html = target.innerHTML; guardar(); renderFilmstripPronto(); }
}
function toggleTextFlag(flag) {
  closeAllMenus();
  const el = activeEl();
  if (!el || !puedeEditar() || (el.type !== 'text' && el.type !== 'shape')) return;
  const t = conSeleccion();
  if (t) { aplicarComando(t, { bold: 'bold', italic: 'italic', underline: 'underline', strike: 'strikeThrough' }[flag]); return; }
  pushHistory();
  el[flag] = !el[flag];
  refrescarElegido();
}
function colorTexto(prop, val) {
  if (!esColor(val)) return;
  const t = conSeleccion();
  if (t) { aplicarComando(t, prop === 'color' ? 'foreColor' : 'hiliteColor', val); return; }
  updateSelectedStyle(prop, val);
}
function setAlign(a) { closeAllMenus(); const el = activeEl(); if (el && (el.type === 'text' || el.type === 'shape')) { pushHistory(); el.align = a; refrescarElegido(); } }
function cycleAlign() { const el = activeEl(); if (!el) return; const o = ['left', 'center', 'right', 'justify']; setAlign(o[(o.indexOf(el.align) + 1) % o.length]); }
function cycleVAlign() { const el = activeEl(); if (!el) return; const o = ['flex-start', 'center', 'flex-end']; pushHistory(); el.vAlign = o[(o.indexOf(el.vAlign) + 1) % o.length]; refrescarElegido(); }
function insertList(tipo) {
  const el = activeEl();
  if (!el || !puedeEditar() || (el.type !== 'text' && el.type !== 'shape')) return;
  const div = document.querySelector(`#slide-canvas .slide-el[data-id="${el.id}"]`);
  if (!div) return;
  if (editingId !== el.id) enterEditMode(div, el);
  const target = div.querySelector('.el-text-content, .el-shape-text');
  target.focus({ preventScroll: true });
  if (rangoGuardado && target.contains(rangoGuardado.commonAncestorContainer)) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(rangoGuardado); }
  document.execCommand(tipo === 'ol' ? 'insertOrderedList' : 'insertUnorderedList');
  el.html = target.innerHTML; guardar(); renderFilmstripPronto();
}
let linkPara = null;
function addLinkToSelected() {
  const el = activeEl();
  if (!el || !puedeEditar() || (el.type !== 'text' && el.type !== 'shape')) return;
  linkPara = { id: el.id, target: conSeleccion(), rango: rangoGuardado && rangoGuardado.cloneRange() };
  document.getElementById('link-url').value = 'https://';
  openModal('modal-link');
  setTimeout(() => document.getElementById('link-url').focus(), 30);
}
function confirmLink() {
  const u = (document.getElementById('link-url').value || '').trim();
  closeModal('modal-link');
  if (!linkPara || !u || u === 'https://') return;
  if (!/^(https?:\/\/|mailto:)/i.test(u)) { showToast('El enlace tiene que empezar con https://'); return; }
  const el = activeSlide().elements.find((x) => x.id === linkPara.id);
  if (!el) return;
  if (linkPara.target && linkPara.target.isConnected && linkPara.rango) {
    rangoGuardado = linkPara.rango;
    aplicarComando(linkPara.target, 'createLink', u);
    linkPara.target.querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
    el.html = linkPara.target.innerHTML;
  } else {
    pushHistory();
    el.html = `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${el.html || esc(u)}</a>`;
    renderAll();
  }
  guardar(); renderFilmstripPronto();
  linkPara = null;
}

/* ===================================================================== Ordenar, copiar, borrar */
function reorderElement(dir) {
  closeAllMenus();
  const el = activeEl();
  if (!el || !puedeEditar()) return;
  const arr = activeSlide().elements;
  const i = arr.indexOf(el);
  pushHistory();
  if (dir === 'front') { arr.splice(i, 1); arr.push(el); }
  if (dir === 'back') { arr.splice(i, 1); arr.unshift(el); }
  if (dir === 'forward' && i < arr.length - 1) [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
  if (dir === 'backward' && i > 0) [arr[i], arr[i - 1]] = [arr[i - 1], arr[i]];
  salirEdicion(); renderAll(); guardar();
}
function centerElement(axis) {
  closeAllMenus();
  const el = activeEl();
  if (!el || !puedeEditar()) return;
  pushHistory();
  if (axis === 'h') el.x = Math.round((W - el.w) / 2);
  if (axis === 'v') el.y = Math.round((H - el.h) / 2);
  renderAll(); guardar();
}
function copySelected() { closeAllMenus(); const el = activeEl(); if (!el) return; clipboardEl = JSON.parse(JSON.stringify(el)); showToast('Elemento copiado'); }
function pasteClipboard() {
  closeAllMenus();
  if (!clipboardEl || !puedeEditar()) return;
  salirEdicion();
  const copy = JSON.parse(JSON.stringify(clipboardEl));
  copy.id = uid(); copy.x += 20; copy.y += 20;
  clipboardEl = JSON.parse(JSON.stringify(copy));
  agregarElemento(copy);
}
function duplicateSelected() { closeAllMenus(); const el = activeEl(); if (!el) return; const g = clipboardEl; clipboardEl = JSON.parse(JSON.stringify(el)); pasteClipboard(); clipboardEl = g; }
function deleteSelected() {
  closeAllMenus();
  const el = activeEl();
  if (!el || !puedeEditar()) return;
  editingId = null;
  pushHistory();
  activeSlide().elements = activeSlide().elements.filter((x) => x.id !== el.id);
  selectedElId = null; renderAll(); guardar();
}

/* ===================================================================== Diapositivas */
function addSlide(layoutId) {
  closeAllMenus();
  if (!puedeEditar()) return;
  salirEdicion();
  pushHistory();
  state.slides.splice(ui.active + 1, 0, nuevaDiapo(layoutId || 'title_and_body', getTheme(state.themeId)));
  ui.active++; selectedElId = null; renderAll(); guardar();
}
function applyLayoutToCurrent(layoutId) {
  closeAllMenus();
  if (!puedeEditar()) return;
  salirEdicion();
  const s = activeSlide();
  const conContenido = s.elements.filter((e) => e.type !== 'text' || e.html);
  pushHistory();
  s.elements = [...conContenido, ...createElementsForLayout(layoutId, getTheme(state.themeId))];   // no se pierde lo escrito
  selectedElId = null; renderAll(); guardar();
}
function duplicateSlide() {
  closeAllMenus();
  if (!puedeEditar()) return;
  salirEdicion();
  pushHistory();
  const copy = JSON.parse(JSON.stringify(activeSlide()));
  copy.id = uid(); copy.elements.forEach((e) => { e.id = uid(); });
  state.slides.splice(ui.active + 1, 0, copy);
  ui.active++; selectedElId = null; renderAll(); guardar();
}
function deleteSlide() {
  closeAllMenus();
  if (!puedeEditar()) return;
  if (state.slides.length <= 1) { showToast('Tiene que quedar al menos una diapositiva'); return; }
  editingId = null;
  pushHistory();
  state.slides.splice(ui.active, 1);
  ui.active = Math.max(0, ui.active - 1); selectedElId = null; renderAll(); guardar();
}
function moveSlide(dir) {
  closeAllMenus();
  if (!puedeEditar()) return;
  const i = ui.active, ni = i + dir;
  if (ni < 0 || ni >= state.slides.length) return;
  pushHistory();
  [state.slides[i], state.slides[ni]] = [state.slides[ni], state.slides[i]];
  ui.active = ni; renderAll(); guardar();
}

/* Fondo */
function openBgModal() {
  closeAllMenus();
  if (!puedeEditar()) return;
  pushHistory();
  const c = activeSlide().bgColor;
  document.getElementById('bg-color-input').value = /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff';
  openModal('modal-bg');
}
function fondoColor(c) { if (!esColor(c)) return; activeSlide().bgColor = c; renderAll(); guardar(); }
function pedirFondo() { document.getElementById('bg-file-input').click(); }
function quitarFondoImagen() { activeSlide().bgImage = ''; renderAll(); guardar(); }
function restablecerFondo() { const s = activeSlide(); s.bgColor = getTheme(state.themeId).bg; s.bgImage = ''; renderAll(); guardar(); }
function fondoATodas() { const s = activeSlide(); state.slides.forEach((x) => { x.bgColor = s.bgColor; x.bgImage = s.bgImage; }); renderAll(); guardar(); showToast('Fondo aplicado a todas las diapositivas'); }

/* Tema y transiciones */
function applyTheme(themeId) {
  if (!puedeEditar()) return;
  salirEdicion();
  pushHistory();
  const viejo = getTheme(state.themeId);
  const th = getTheme(themeId);
  state.themeId = th.id;
  state.slides.forEach((s) => {
    if (s.bgColor === viejo.bg || !s.bgImage) s.bgColor = th.bg;
    s.elements.forEach((el) => {
      if (el.type !== 'text') return;
      el.fontFamily = th.font;
      el.color = el.color === viejo.accent ? th.accent : (el.bold ? th.titleColor : th.bodyColor);
    });
  });
  renderRightPanelContent('themes'); renderAll(); guardar();
}
let currentRP = null;
function toggleRightPanel(mode) {
  closeAllMenus();
  const rp = document.getElementById('right-panel');
  if (currentRP === mode && rp.classList.contains('open')) { closeRightPanel(); return; }
  currentRP = mode;
  rp.classList.add('open');
  renderRightPanelContent(mode);
  setTimeout(applyZoom, 20);
}
function closeRightPanel() { document.getElementById('right-panel').classList.remove('open'); currentRP = null; setTimeout(applyZoom, 20); }
function renderRightPanelContent(mode) {
  const title = document.getElementById('rp-title'), body = document.getElementById('rp-body');
  if (mode === 'themes') {
    title.textContent = 'Temas';
    body.innerHTML = THEMES.map((th) => `<div class="theme-card ${state.themeId === th.id ? 'active' : ''}" role="button" tabindex="0" data-on-click="applyTheme('${th.id}')">
      <div class="theme-swatch" style="background:${th.bg};font-family:${th.font};"><div class="theme-swatch-title" style="color:${th.titleColor};">Título</div><div class="theme-swatch-sub" style="color:${th.bodyColor};">Texto de muestra</div></div>
      <div class="theme-name">${esc(th.name)}</div></div>`).join('');
  } else if (mode === 'transitions') {
    title.textContent = 'Transiciones';
    const tr = activeSlide().transition;
    const nombres = { none: 'Ninguna', dissolve: 'Disolver', fade: 'Fundido', 'slide-right': 'Deslizar desde la derecha', 'slide-left': 'Deslizar desde la izquierda', flip: 'Voltear', gallery: 'Galería' };
    body.innerHTML = `<div class="form-field"><label for="tr-type-sel">Transición de esta diapositiva</label>
        <select id="tr-type-sel" data-on-change="setTransition(this.value)">${TRANSITIONS.map((t) => `<option value="${t}" ${tr.type === t ? 'selected' : ''}>${nombres[t]}</option>`).join('')}</select></div>
      <div class="form-field"><label for="tr-dur">Velocidad: <span id="tr-dur-lbl">${tr.duration}s</span></label>
        <input type="range" id="tr-dur" min="0.2" max="2" step="0.1" value="${tr.duration}" data-on-input="setTransitionDur(this.value)"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn-primary" data-on-click="previewTransition()">Reproducir</button>
        <button class="btn-secondary" data-on-click="transicionATodas()">Aplicar a todas</button></div>`;
  }
}
function setTransition(v) { if (!puedeEditar()) return; activeSlide().transition.type = uno(v, TRANSITIONS, 'fade'); guardar(); }
function setTransitionDur(v) { if (!puedeEditar()) return; activeSlide().transition.duration = num(v, 0.5, 0.2, 2); document.getElementById('tr-dur-lbl').textContent = activeSlide().transition.duration + 's'; guardar(); }
function transicionATodas() { const t = activeSlide().transition; state.slides.forEach((s) => { s.transition = { ...t }; }); guardar(); showToast('Transición aplicada a todas'); }
function previewTransition() {
  const canvas = document.getElementById('slide-canvas');
  const tr = activeSlide().transition;
  TRANSITIONS.forEach((t) => canvas.classList.remove('anim-' + t));
  void canvas.offsetWidth;
  if (tr.type !== 'none') { canvas.style.setProperty('--tr-dur', tr.duration + 's'); canvas.classList.add('anim-' + tr.type); }
}
function toggleGrid() { closeAllMenus(); ui.grid = !ui.grid; renderAll(); }
function toggleNotes() { closeAllMenus(); ui.notes = !ui.notes; renderAll(); }

/* ===================================================================== Presentar */
function presentarActual() { startPresentation(ui.active); }
function startPresentation(idx) {
  closeAllMenus(); salirEdicion();
  presenterIndex = Math.max(0, Math.min(state.slides.length - 1, idx || 0));
  const ov = document.getElementById('presenter-overlay');
  ov.classList.add('active');
  renderPresenterSlide();
  if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});
}
function stopPresentation() {
  document.getElementById('presenter-overlay').classList.remove('active');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
function presenterStep(d) {
  const next = presenterIndex + d;
  if (next < 0) return;
  if (next >= state.slides.length) { showToast('Fin de la presentación · Esc para salir'); return; }
  presenterIndex = next; renderPresenterSlide();
}
function escalaPresentador() {
  const stage = document.getElementById('presenter-stage');
  const ov = document.getElementById('presenter-overlay');
  stage.style.transform = `scale(${Math.min(ov.clientWidth / W, ov.clientHeight / H)})`;
}
function renderPresenterSlide() {
  const s = state.slides[presenterIndex];
  const stage = document.getElementById('presenter-stage');
  escalaPresentador();
  stage.style.background = s.bgColor;
  stage.innerHTML = `<div class="slide-wrap">${bgHTML(s)}${slideStaticHTML(s)}</div>`;
  const wrap = stage.firstChild;
  if (s.transition.type !== 'none') { wrap.style.setProperty('--tr-dur', s.transition.duration + 's'); wrap.classList.add('anim-' + s.transition.type); }
  resolverImagenes(stage);
  document.getElementById('presenter-counter').textContent = `${presenterIndex + 1} / ${state.slides.length}`;
}
(function () {
  const ov = document.getElementById('presenter-overlay');
  let x0 = null;
  ov.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  ov.addEventListener('pointerup', (e) => {
    if (e.target.closest('.presenter-controls') || e.target.closest('a')) { x0 = null; return; }
    const dx = x0 == null ? 0 : e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 50) presenterStep(dx < 0 ? 1 : -1);
    else presenterStep(e.clientX < ov.clientWidth * 0.25 ? -1 : 1);
  });
  window.addEventListener('resize', () => { if (ov.classList.contains('active')) escalaPresentador(); });
  document.addEventListener('fullscreenchange', () => { if (ov.classList.contains('active')) setTimeout(escalaPresentador, 60); });
})();

/* ===================================================================== Imprimir (solo el profe) */
function renderPrintContainer() {
  const pc = document.getElementById('print-container');
  pc.innerHTML = state.slides.map((s) => `<div class="print-slide-page"><div class="print-slide-canvas" style="background:${s.bgColor}">${bgHTML(s)}${slideStaticHTML(s)}</div></div>`).join('');
  resolverImagenes(pc);
  return pc;
}
function esperarImagenes(root) {
  const imgs = Array.from(root.querySelectorAll('img[data-src]'));
  const fondos = Array.from(root.querySelectorAll('[data-bg-src]')).map((d) => resolver(d.dataset.bgSrc));
  const pend = imgs.map((img) => resolver(img.dataset.src).then((u) => new Promise((ok) => {
    if (!u) return ok();
    if (img.complete && img.getAttribute('src')) return ok();
    img.addEventListener('load', ok, { once: true }); img.addEventListener('error', ok, { once: true });
    if (!img.getAttribute('src')) img.src = u;
  })));
  return Promise.race([Promise.all([...pend, ...fondos]), new Promise((ok) => setTimeout(ok, 6000))]);
}
function prepareAndPrintSlides() {
  closeAllMenus();
  if (!CFG.puedeImprimir) { showToast('Imprimir lo hace tu profe.'); return; }
  salirEdicion();
  const pc = renderPrintContainer();
  esperarImagenes(pc).then(() => setTimeout(() => window.print(), 150));
}
function openPrintPreview() {
  closeAllMenus();
  if (!CFG.puedeImprimir) return;
  const grid = document.getElementById('print-preview-grid');
  document.getElementById('pp-count').textContent = state.slides.length === 1 ? '1 diapositiva' : `${state.slides.length} diapositivas`;
  grid.innerHTML = state.slides.map((s) => `<div class="pp-slide-wrap"><div class="pp-slide-inner" style="background:${s.bgColor}">${bgHTML(s)}${slideStaticHTML(s)}</div></div>`).join('');
  resolverImagenes(grid);
  openModal('modal-print-preview');
  requestAnimationFrame(() => grid.querySelectorAll('.pp-slide-wrap').forEach((w) => { w.firstChild.style.transform = `scale(${w.clientWidth / W})`; }));
}
function imprimirDesdeVista() { closeModal('modal-print-preview'); prepareAndPrintSlides(); }
window.addEventListener('afterprint', () => { document.getElementById('print-container').innerHTML = ''; });

/* ===================================================================== Menús y ventanas */
function closeAllMenus() {
  document.querySelectorAll('.dropdown-menu.show').forEach((m) => m.classList.remove('show'));
  document.querySelectorAll('.menu-trigger.open').forEach((b) => b.classList.remove('open'));
}
function openMenuAt(menuId, x, y) {
  closeAllMenus();
  const menu = document.getElementById(menuId);
  if (!menu) return;
  menu.style.left = '0px'; menu.style.top = '0px';
  menu.classList.add('show');
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) + 'px';
}
document.querySelectorAll('[data-menu]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const menu = document.getElementById(btn.dataset.menu);
    const yaAbierto = menu.classList.contains('show');
    closeAllMenus();
    if (!yaAbierto) { const r = btn.getBoundingClientRect(); openMenuAt(btn.dataset.menu, r.left, r.bottom + 4); btn.classList.add('open'); }
  });
});
document.addEventListener('click', (e) => { if (!e.target.closest('.dropdown-menu .layout-grid-popup') || e.target.closest('.layout-card')) { if (!e.target.closest('[data-menu]')) closeAllMenus(); } });
// Los botones de la barra no le sacan el cursor al texto que se está escribiendo
document.addEventListener('mousedown', (e) => {
  if (e.target.closest('#main-toolbar button, .dropdown-menu, .menu-trigger')) e.preventDefault();
}, true);

function openModal(id) { closeAllMenus(); document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
document.querySelectorAll('.modal-backdrop').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModal(m.id); }));
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}
function compartir() { if (CFG.alCompartir) CFG.alCompartir(); }

function buildLayoutGrid(containerId, handler) {
  document.getElementById(containerId).innerHTML = LAYOUTS.map((l) => `<div class="layout-card" role="button" tabindex="0" data-on-click="${handler}('${l.id}')">
    <div class="layout-preview">${l.boxes.map((b) => `<div class="lp-box" style="left:${b[0] / W * 100}%;top:${b[1] / H * 100}%;width:${b[2] / W * 100}%;height:${b[3] / H * 100}%;"></div>`).join('')}</div>
    <span>${esc(l.name)}</span></div>`).join('');
}

/* ===================================================================== Copiar y pegar
   Los alumnos no pueden copiar ni pegar texto salvo que el profe lo permita. Las imágenes sí. */
const puedePegarTexto = () => !!CFG.permitePegar;
function avisarBloqueo(tipo, caracteres) {
  showToast(tipo === 'copiar' ? 'En este trabajo no se puede copiar texto.' : 'En este trabajo no se puede pegar texto: escribilo con tus palabras.');
  if (CFG.alBloqueo) CFG.alBloqueo(tipo, caracteres || 0);
}
const enTexto = (t) => t && t.closest && t.closest('[contenteditable="true"], #speaker-notes');
document.addEventListener('paste', (e) => {
  const imgs = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'));
  if (e.target.closest && e.target.closest('.modal, #doc-title')) {
    if (!puedePegarTexto() && !e.target.closest('#doc-title, #link-url')) { e.preventDefault(); avisarBloqueo('pegar'); }
    return;
  }
  if (imgs.length) { e.preventDefault(); insertarImagenes(imgs); return; }
  if (enTexto(e.target)) {
    const txt = e.clipboardData?.getData('text/plain') || '';
    e.preventDefault();
    if (!puedePegarTexto()) { avisarBloqueo('pegar', txt.length); return; }
    document.execCommand('insertText', false, txt);   // se pega como texto simple
    return;
  }
  if (clipboardEl && puedeEditar()) { e.preventDefault(); pasteClipboard(); }
}, true);
['copy', 'cut'].forEach((tipo) => document.addEventListener(tipo, (e) => {
  if (puedePegarTexto() || e.target.closest?.('#doc-title, #link-url')) return;
  const sel = String(window.getSelection() || '');
  if (!enTexto(e.target) && !sel) return;
  e.preventDefault(); e.stopImmediatePropagation();
  avisarBloqueo('copiar', sel.length);
}, true));
document.addEventListener('drop', (e) => {
  if (e.dataTransfer?.types?.includes('text/x-diapo')) return;
  const files = Array.from(e.dataTransfer?.files || []);
  e.preventDefault();
  if (files.length && puedeEditar()) {
    const r = document.getElementById('slide-canvas').getBoundingClientRect();
    const dentro = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    insertarImagenes(files.filter((f) => f.type.startsWith('image/')), dentro ? { x: (e.clientX - r.left) / currentScale, y: (e.clientY - r.top) / currentScale } : null);
  } else if (!files.length && !puedePegarTexto()) avisarBloqueo('pegar', (e.dataTransfer?.getData('text/plain') || '').length);
}, true);
document.addEventListener('dragover', (e) => { if (!e.dataTransfer?.types?.includes('text/x-diapo')) e.preventDefault(); });
document.addEventListener('beforeinput', (e) => {
  ui.ultimoTecleo = Date.now();
  if (puedePegarTexto() || !enTexto(e.target)) return;
  if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop' || e.inputType === 'insertFromYank'
    || (e.inputType === 'insertReplacementText' && (e.data || '').length > 40)) { e.preventDefault(); avisarBloqueo('pegar', (e.data || '').length); }
}, true);

/* ===================================================================== Teclado */
document.addEventListener('keydown', (e) => {
  const ov = document.getElementById('presenter-overlay');
  if (ov.classList.contains('active')) {
    if (e.key === 'Escape') stopPresentation();
    else if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); presenterStep(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); presenterStep(-1); }
    else if (e.key === 'Home') { presenterIndex = 0; renderPresenterSlide(); }
    else if (e.key === 'End') { presenterIndex = state.slides.length - 1; renderPresenterSlide(); }
    return;
  }
  const ae = document.activeElement;
  const enCampo = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable);
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (e.key === 'Escape') {
    if (document.querySelector('.modal-backdrop.open')) { document.querySelectorAll('.modal-backdrop.open').forEach((m) => closeModal(m.id)); return; }
    closeAllMenus();
    if (editingId) { salirEdicion(); return; }
    if (selectedElId && !enCampo) { selectedElId = null; renderCanvas(); updateToolbarContext(); }
    return;
  }
  if (mod && k === 'p') { e.preventDefault(); prepareAndPrintSlides(); return; }
  if (mod && e.key === 'Enter') { e.preventDefault(); presentarActual(); return; }
  if (!puedeEditar()) return;
  if (mod && k === 'm') { e.preventDefault(); addSlide('title_and_body'); return; }
  if (enCampo) return;   // escribiendo: deshacer y formato los maneja el navegador
  if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); redo(); return; }
  const el = activeEl();
  if (!el) return;
  if (mod && k === 'c') { e.preventDefault(); copySelected(); return; }
  if (mod && k === 'x') { e.preventDefault(); copySelected(); deleteSelected(); return; }
  if (mod && k === 'd') { e.preventDefault(); duplicateSelected(); return; }
  if (mod && k === 'b') { e.preventDefault(); toggleTextFlag('bold'); return; }
  if (mod && k === 'i') { e.preventDefault(); toggleTextFlag('italic'); return; }
  if (mod && k === 'u') { e.preventDefault(); toggleTextFlag('underline'); return; }
  if (mod && e.key === 'ArrowUp') { e.preventDefault(); reorderElement(e.shiftKey ? 'front' : 'forward'); return; }
  if (mod && e.key === 'ArrowDown') { e.preventDefault(); reorderElement(e.shiftKey ? 'back' : 'backward'); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
  if (e.key === 'Enter' || e.key === 'F2') {
    const div = document.querySelector(`#slide-canvas .slide-el[data-id="${el.id}"]`);
    if (div) { e.preventDefault(); entrarAEscribir(div, el); }
    return;
  }
  const paso = e.shiftKey ? 10 : 1;
  const mov = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
  if (mov) {
    e.preventDefault();
    pushHistoryUnaVez();
    el.x += mov[0]; el.y += mov[1];
    const div = document.querySelector(`#slide-canvas .slide-el[data-id="${el.id}"]`);
    if (div) { div.style.left = el.x + 'px'; div.style.top = el.y + 'px'; }
    guardar(); renderFilmstripPronto();
  }
});

/* ===================================================================== Mini intérprete de data-on-* (sin eval, permitido por la seguridad del sitio) */
(function () {
  function args(src, el, ev) {
    const out = []; let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === ' ' || c === ',') { i++; continue; }
      if (c === "'" || c === '"') {
        let j = i + 1, v = '';
        while (j < src.length && src[j] !== c) { if (src[j] === '\\') { v += src[j + 1]; j += 2; } else v += src[j++]; }
        out.push(v); i = j + 1; continue;
      }
      const m = /^[^,]+/.exec(src.slice(i)); const tok = m[0].trim(); i += m[0].length;
      if (tok === 'this') out.push(el);
      else if (tok === 'this.value') out.push(el.value);
      else if (tok === 'event') out.push(ev);
      else if (tok === 'true' || tok === 'false') out.push(tok === 'true');
      else out.push(Number(tok));
    }
    return out;
  }
  const PERMITIDAS = new Set(['showToast', 'presentarActual', 'compartir', 'addSlide', 'undo', 'redo', 'prepareAndPrintSlides', 'setZoom', 'insertTextBox', 'pedirImagen',
    'insertShape', 'colorElemento', 'updateSelectedStyle', 'stepFontSize', 'toggleTextFlag', 'colorTexto', 'cycleAlign', 'cycleVAlign', 'insertList', 'addLinkToSelected',
    'openBgModal', 'toggleRightPanel', 'closeRightPanel', 'duplicateSlide', 'startPresentation', 'exportHTML', 'openPrintPreview', 'copySelected', 'pasteClipboard',
    'duplicateSelected', 'deleteSelected', 'toggleGrid', 'toggleNotes', 'insertTable', 'setAlign', 'reorderElement', 'deleteSlide', 'moveSlide', 'centerElement',
    'openModal', 'closeModal', 'fondoColor', 'pedirFondo', 'quitarFondoImagen', 'restablecerFondo', 'fondoATodas', 'confirmLink', 'imprimirDesdeVista',
    'presenterStep', 'stopPresentation', 'applyTheme', 'applyLayoutToCurrent', 'setTransition', 'setTransitionDur', 'previewTransition', 'transicionATodas']);
  function correr(code, el, ev) {
    for (const st of code.split(/;\s*(?=(?:[^'"]|'[^']*'|"[^"]*")*$)/)) {
      const m = /^\s*(\w+)\((.*)\)\s*$/s.exec(st);
      if (!m || !PERMITIDAS.has(m[1])) continue;
      const fn = window[m[1]];
      if (typeof fn === 'function') fn.apply(el, args(m[2], el, ev));
    }
  }
  ['click', 'change', 'input'].forEach((tipo) => window.addEventListener(tipo, (ev) => {
    const el = ev.target && ev.target.closest && ev.target.closest(`[data-on-${tipo}]`);
    if (el) correr(el.getAttribute(`data-on-${tipo}`), el, ev);
  }));
  window.addEventListener('keydown', (ev) => {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('[role="button"][data-on-click]')) { ev.preventDefault(); ev.target.click(); }
  });
})();

/* ===================================================================== Otros eventos */
document.getElementById('canvas-viewport').addEventListener('pointerdown', (e) => {
  if (e.target.closest('.slide-el')) return;
  if (editingId) salirEdicion();
  if (selectedElId) { selectedElId = null; document.querySelectorAll('#slide-canvas .slide-el.selected').forEach((n) => n.classList.remove('selected')); updateToolbarContext(); }
});
document.getElementById('img-file-input').addEventListener('change', (e) => { const f = Array.from(e.target.files || []); e.target.value = ''; insertarImagenes(f); });
document.getElementById('bg-file-input').addEventListener('change', async (e) => {
  const f = e.target.files?.[0]; e.target.value = '';
  if (!f || !f.type.startsWith('image/')) return;
  try { const [, , local] = await medidas(f); const src = await subir(f); urls.set(src, local); activeSlide().bgImage = src; renderAll(); guardar(); }
  catch (err) { showToast(err.message || 'No se pudo subir la imagen'); }
});
document.getElementById('doc-title').addEventListener('input', (e) => { if (CFG.alTitulo) CFG.alTitulo(e.target.value); document.title = `${e.target.value} - Crumb`; });
document.getElementById('speaker-notes').addEventListener('focus', () => { if (puedeEditar()) pushHistory(); });
document.getElementById('speaker-notes').addEventListener('input', (e) => { activeSlide().notes = e.target.value; guardar(); });
document.getElementById('notes-resizer').addEventListener('pointerdown', (e) => {
  const panel = document.getElementById('notes-panel');
  const y0 = e.clientY, h0 = panel.offsetHeight;
  const t = e.target; t.setPointerCapture(e.pointerId);
  const mv = (ev) => { panel.style.height = Math.max(48, Math.min(280, h0 - (ev.clientY - y0))) + 'px'; applyZoom(); };
  const up = () => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', up); };
  t.addEventListener('pointermove', mv); t.addEventListener('pointerup', up);
});
window.addEventListener('resize', applyZoom);
new ResizeObserver(() => applyZoom()).observe(document.getElementById('canvas-viewport'));

/* ===================================================================== Otro integrante cambió la presentación */
let timerOtro = null;
function aplicarRemoto(datos, nombre) {
  const d = limpiarDatos(datos);
  if (!d) return;
  const tecleando = Date.now() - ui.ultimoTecleo < 1500;
  if (EDITABLE && (tecleando || editingId) && (CFG.yoId || '') < (datos.autor || '')) { guardarAhora(); return; }   // gana uno solo, siempre el mismo
  const idActual = activeSlide()?.id;
  const elegido = selectedElId;
  if (editingId) { editingId = null; }
  ui.silencio = true;
  state = d;
  const i = state.slides.findIndex((s) => s.id === idActual);
  ui.active = i >= 0 ? i : Math.min(ui.active, state.slides.length - 1);
  selectedElId = activeSlide().elements.some((x) => x.id === elegido) ? elegido : null;
  historyStack = []; redoStack = []; updateUndoButtons();
  renderAll();
  if (document.getElementById('right-panel').classList.contains('open') && currentRP) renderRightPanelContent(currentRP);
  if (document.getElementById('presenter-overlay').classList.contains('active')) { presenterIndex = Math.min(presenterIndex, state.slides.length - 1); renderPresenterSlide(); }
  setTimeout(() => { ui.silencio = false; }, 600);
  if (EDITABLE) {
    ui.bloqueado = true;
    document.body.classList.add('bloqueado');
    const av = document.getElementById('aviso-otro');
    av.textContent = `${nombre || 'Un compañero'} está editando…`;
    av.classList.add('ver');
    renderCanvas(); updateToolbarContext();
    clearTimeout(timerOtro);
    timerOtro = setTimeout(() => { ui.bloqueado = false; document.body.classList.remove('bloqueado'); av.classList.remove('ver'); renderAll(); }, 3500);
  }
}

window.CrumbSlides = {
  aplicarRemoto,
  guardarYa() { if (!ui.silencio && EDITABLE && saveTimer) guardarAhora(); },
  estado,
  presentar: () => presentarActual(),
  diapositivas: () => state.slides.length,
};

/* ===================================================================== Inicio */
(function iniciar() {
  const sel = document.getElementById('font-family');
  sel.innerHTML = FONTS.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');
  document.getElementById('bg-muestras').innerHTML = BG_COLORS.map((c) => `<button class="muestra" style="background:${c}" title="${c}" aria-label="Fondo ${c}" data-on-click="fondoColor('${c}')"></button>`).join('');
  buildLayoutGrid('layouts-new-grid', 'addSlide');
  buildLayoutGrid('layouts-apply-grid', 'applyLayoutToCurrent');
  const t = document.getElementById('doc-title');
  t.value = CFG.titulo || 'Presentación sin título';
  document.title = `${t.value} - Crumb`;
  if (!CFG.puedeRenombrar) { t.readOnly = true; t.title = CFG.editable === false ? '' : 'El nombre lo pone la tarea'; }
  const av = document.getElementById('avatar');
  av.textContent = CFG.iniciales || '?'; av.title = CFG.miNombre || '';
  if (!CFG.alCompartir) document.getElementById('btn-share').remove();
  if (!CFG.puedeImprimir) {
    document.body.classList.add('sin-imprimir');
    document.querySelectorAll('.solo-profe').forEach((n) => n.remove());
  }
  if (!EDITABLE) {
    document.body.classList.add('solo-lectura');
    document.getElementById('speaker-notes').readOnly = true;
    document.getElementById('speaker-notes').placeholder = '';
  }
  estado(EDITABLE ? 'Guardado en Crumb' : 'Solo lectura', true);
  renderAll();
  updateUndoButtons();
  setTimeout(() => { ui.silencio = false; }, 800);
  if (CFG.listo) CFG.listo(window.CrumbSlides);
})();
