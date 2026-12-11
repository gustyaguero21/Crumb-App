// Editor de presentaciones de Crumb, al estilo Google Slides:
// diapositivas de 16:9 con cuadros de texto, imágenes y formas que se mueven, se agrandan y se rotan;
// fondo, diseños, temas, colores, fuentes y tamaños; pegar imágenes; notas del orador; modo presentación.
// Todo se guarda en el documento colaborativo (Yjs), así varios editan a la vez.
import { Editor, Collaboration, Placeholder, generateHTML, yXmlFragmentToProsemirrorJSON, Y } from '../vendor/editor.js';
import { extensionesBase, subirImagen, urlImagen, resolverImagenesEn, paleta, FUENTES } from './editor.js';
import { h, vaciar, icono, abrirModal, toast, confirmar } from './ui.js';

const W = 960;
const H = 540;
const YO = 'yo';   // origen de los cambios propios (para deshacer)

export const TEMAS = {
  simple: { nombre: 'Simple claro', fondo: '#ffffff', texto: '#202124', titulo: '#202124', fuente: 'Arial, Helvetica, sans-serif' },
  oscuro: { nombre: 'Simple oscuro', fondo: '#202124', texto: '#e8eaed', titulo: '#ffffff', fuente: 'Arial, Helvetica, sans-serif' },
  azul: { nombre: 'Azul colegio', fondo: 'linear-gradient(135deg, #002a73, #0b4fc0)', texto: '#ffffff', titulo: '#ffffff', fuente: 'Arial, Helvetica, sans-serif' },
  verde: { nombre: 'Verde colegio', fondo: 'linear-gradient(135deg, #1d6b18, #38aa30)', texto: '#ffffff', titulo: '#ffffff', fuente: 'Arial, Helvetica, sans-serif' },
  claro: { nombre: 'Claro', fondo: '#ffffff', texto: '#1f2937', titulo: '#003794', fuente: 'Arial, Helvetica, sans-serif' },
  noche: { nombre: 'Noche', fondo: '#0c1830', texto: '#e7eefc', titulo: '#8fb0ff', fuente: 'Arial, Helvetica, sans-serif' },
  coral: { nombre: 'Coral', fondo: '#fff4ef', texto: '#3b2a25', titulo: '#e0603c', fuente: 'Georgia, serif' },
  menta: { nombre: 'Menta', fondo: '#eefaf4', texto: '#1d3b2f', titulo: '#1f8a5b', fuente: 'Verdana, Geneva, sans-serif' },
  lila: { nombre: 'Lila', fondo: '#f4f0ff', texto: '#2e2547', titulo: '#6d4fd1', fuente: '"Trebuchet MS", sans-serif' },
  pizarra: { nombre: 'Pizarra', fondo: '#263238', texto: '#eceff1', titulo: '#ffd54f', fuente: '"Comic Sans MS", cursive' },
  papel: { nombre: 'Papel', fondo: '#fbf7ee', texto: '#3e3a32', titulo: '#8a5a12', fuente: '"Times New Roman", Times, serif' },
  atardecer: { nombre: 'Atardecer', fondo: 'linear-gradient(135deg, #ff7e5f, #feb47b)', texto: '#ffffff', titulo: '#ffffff', fuente: 'Arial, Helvetica, sans-serif' },
};

const TAM_BASE = { titulo: 36, subtitulo: 20, cuerpo: 18 };
const PUNTOS = [8, 9, 10, 11, 12, 14, 18, 20, 24, 28, 32, 36, 40, 48, 60, 72, 96];
const COLORES_FONDO = ['#ffffff', '#f1f3f4', '#202124', '#000000', '#e8f0fe', '#fce8e6', '#fef7e0', '#e6f4ea', '#f3e8fd', '#003794', '#38aa30', '#d93025', '#f9ab00', '#1e8e3e', '#9334e6', '#ff6d01'];

const textoBox = (x, y, w, hh, estilo, ph, extra = {}) => ({ tipo: 'texto', x, y, w, h: hh, estilo, ph, ...extra });
export const DISENOS = {
  titulo: { nombre: 'Diapositiva de título', els: () => [textoBox(60, 160, 840, 120, 'titulo', 'Hacé clic para agregar un título', { alinear: 'center', alinearV: 'abajo' }), textoBox(60, 290, 840, 70, 'subtitulo', 'Hacé clic para agregar un subtítulo', { alinear: 'center' })] },
  seccion: { nombre: 'Encabezado de sección', els: () => [textoBox(60, 200, 840, 140, 'titulo', 'Título de la sección', { alinearV: 'medio' })] },
  tituloCuerpo: { nombre: 'Título y cuerpo', els: () => [textoBox(50, 30, 860, 90, 'titulo', 'Hacé clic para agregar un título', { alinearV: 'abajo' }), textoBox(50, 135, 860, 370, 'cuerpo', 'Hacé clic para agregar texto')] },
  dosColumnas: { nombre: 'Título y dos columnas', els: () => [textoBox(50, 30, 860, 90, 'titulo', 'Hacé clic para agregar un título', { alinearV: 'abajo' }), textoBox(50, 135, 420, 370, 'cuerpo', 'Hacé clic para agregar texto'), textoBox(490, 135, 420, 370, 'cuerpo', 'Hacé clic para agregar texto')] },
  soloTitulo: { nombre: 'Solo el título', els: () => [textoBox(50, 30, 860, 90, 'titulo', 'Hacé clic para agregar un título', { alinearV: 'abajo' })] },
  idea: { nombre: 'Una idea principal', els: () => [textoBox(80, 120, 800, 300, 'titulo', 'Escribí una idea', { alinear: 'center', alinearV: 'medio' })] },
  blanco: { nombre: 'En blanco', els: () => [] },
};

const FORMAS = [['rect', 'Rectángulo'], ['redondeado', 'Rectángulo redondeado'], ['elipse', 'Elipse'], ['triangulo', 'Triángulo'], ['rombo', 'Rombo'],
  ['flecha', 'Flecha'], ['estrella', 'Estrella'], ['globo', 'Globo de diálogo'], ['linea', 'Línea'], ['lineaFlecha', 'Flecha (línea)']];

const nuevoId = () => Math.random().toString(36).slice(2, 10);
const aPuntos = (v, base) => { if (!v) return base; const n = parseFloat(v); return /pt$/.test(v) ? n : Math.round(n * 0.75); };

// ------------------------------------------------------------------ Dibujo de formas (SVG)
function svgForma(forma, w, hh, relleno, borde, ancho) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${hh}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'el-svg');
  const b = Math.max(0, ancho || 0);
  const m = b / 2;
  const nodo = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const estilo = { fill: relleno || 'none', stroke: b ? (borde || 'none') : 'none', 'stroke-width': b, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' };
  const poli = (pts) => nodo('polygon', { points: pts.map((p) => p.join(',')).join(' '), ...estilo });
  let n;
  switch (forma) {
    case 'redondeado': n = nodo('rect', { x: m, y: m, width: Math.max(0, w - b), height: Math.max(0, hh - b), rx: Math.min(w, hh) * 0.16, ...estilo }); break;
    case 'elipse': n = nodo('ellipse', { cx: w / 2, cy: hh / 2, rx: Math.max(0, w / 2 - m), ry: Math.max(0, hh / 2 - m), ...estilo }); break;
    case 'triangulo': n = poli([[w / 2, m], [w - m, hh - m], [m, hh - m]]); break;
    case 'rombo': n = poli([[w / 2, m], [w - m, hh / 2], [w / 2, hh - m], [m, hh / 2]]); break;
    case 'flecha': n = poli([[m, hh * 0.3], [w * 0.62, hh * 0.3], [w * 0.62, m], [w - m, hh / 2], [w * 0.62, hh - m], [w * 0.62, hh * 0.7], [m, hh * 0.7]]); break;
    case 'estrella': {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.4 : 1;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        pts.push([w / 2 + Math.cos(a) * (w / 2 - m) * r, hh / 2 + 0.05 * hh + Math.sin(a) * (hh / 2 - m) * r]);
      }
      n = poli(pts); break;
    }
    case 'globo': n = nodo('path', { d: `M${m},${m} H${w - m} V${hh * 0.75} H${w * 0.35} L${w * 0.18},${hh - m} L${w * 0.2},${hh * 0.75} H${m} Z`, ...estilo }); break;
    case 'linea':
    case 'lineaFlecha': {
      const g = nodo('g', {});
      g.append(nodo('line', { x1: 0, y1: hh / 2, x2: forma === 'lineaFlecha' ? w - 12 : w, y2: hh / 2, stroke: borde || '#202124', 'stroke-width': Math.max(1, b || 2), 'vector-effect': 'non-scaling-stroke' }));
      if (forma === 'lineaFlecha') g.append(nodo('polygon', { points: `${w},${hh / 2} ${w - 14},${hh / 2 - 7} ${w - 14},${hh / 2 + 7}`, fill: borde || '#202124' }));
      n = g; break;
    }
    default: n = nodo('rect', { x: m, y: m, width: Math.max(0, w - b), height: Math.max(0, hh - b), ...estilo });
  }
  svg.append(n);
  return svg;
}

// ------------------------------------------------------------------ Editor
export function crearEditorPresentacion({ ydoc, editable, alumno, trabajoId, puedeImprimir = !alumno }) {
  const it = (t, accion, extra = {}) => ({ t, accion, ...extra });
  const SEP = { sep: true };
  const diapos = ydoc.getArray('diapos');
  const ajustes = ydoc.getMap('ajustes');
  const datosDe = (id) => ydoc.getMap('s-' + id);
  const elsDe = (id) => ydoc.getMap('e-' + id);
  const um = new Y.UndoManager([diapos, ajustes], { trackedOrigins: new Set([YO]), captureTimeout: 400 });
  const cambiar = (f) => ydoc.transact(f, YO);
  const tema = () => TEMAS[ajustes.get('tema')] || TEMAS.azul;
  const lista = () => diapos.toArray();
  const puedeImagen = editable && !!trabajoId;

  let actual = null;
  let elegido = null;       // id del elemento elegido
  let editando = null;      // id del elemento cuyo texto se está editando
  const editores = new Map(); // id → { editor, dom }
  let notasEd = null;

  // ---------------- Lectura de elementos (con compatibilidad para presentaciones viejas)
  function elementosDe(id) {
    const m = elsDe(id);
    const arr = [];
    m.forEach((v, k) => { if (v instanceof Y.Map) arr.push({ id: k, ...v.toJSON() }); });
    if (!arr.length && !datosDe(id).get('migrada')) {
      const frag = ydoc.getXmlFragment('d-' + id);
      if (frag.length) arr.push({ id: '__viejo', tipo: 'texto', x: 60, y: 40, w: 840, h: 460, estilo: 'cuerpo', campo: 'd-' + id, alinearV: 'medio' });
    }
    return arr.sort((a, b) => (a.z || 0) - (b.z || 0));
  }
  function migrar(id) {
    if (!editable || datosDe(id).get('migrada')) return;
    const viejo = elementosDe(id).find((e) => e.id === '__viejo');
    cambiar(() => {
      if (viejo) { const { id: _, ...props } = viejo; agregarMapa(id, props); }
      datosDe(id).set('migrada', true);
    });
  }
  function agregarMapa(sid, props) {
    const eid = nuevoId();
    const m = new Y.Map();
    const zMax = Math.max(0, ...elementosDe(sid).map((e) => e.z || 0));
    for (const [k, v] of Object.entries({ z: zMax + 1, rot: 0, ...props })) if (v !== undefined) m.set(k, v);
    if ((props.tipo === 'texto' || props.tipo === 'forma') && !props.campo) m.set('campo', 't-' + eid);
    elsDe(sid).set(eid, m);
    return eid;
  }
  const mapaEl = (eid) => elsDe(actual).get(eid);
  const fondoDe = (id) => datosDe(id).get('fondo') || tema().fondo;

  // ---------------- Contenido estático (miniaturas, presentar, imprimir)
  const htmlDe = (campo) => {
    try { return generateHTML(yXmlFragmentToProsemirrorJSON(ydoc.getXmlFragment(campo)), extensionesBase()); } catch { return ''; }
  };
  function cajaEl(e) {
    const d = h('div', { class: `el el-${e.tipo}` + (e.tipo === 'texto' || e.tipo === 'forma' ? ` estilo-${e.estilo || 'cuerpo'}` : ''), 'data-id': e.id });
    Object.assign(d.style, { left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px', transform: e.rot ? `rotate(${e.rot}deg)` : '', zIndex: e.z || 0 });
    return d;
  }
  function decorar(d, e) {
    d.querySelector(':scope > .el-svg')?.remove();
    d.querySelector(':scope > img')?.remove();
    if (e.tipo === 'forma') d.prepend(svgForma(e.forma, e.w, e.h, e.relleno ?? '#cfe2ff', e.borde ?? '#4a86e8', e.bordeAncho ?? 2));
    if (e.tipo === 'texto') {
      d.style.background = e.relleno || '';
      d.style.outline = e.bordeAncho && e.borde ? `${e.bordeAncho}px solid ${e.borde}` : '';
    }
    if (e.tipo === 'imagen') {
      const img = h('img', { alt: '', draggable: 'false' });
      urlImagen(e.src).then((u) => { img.src = u; });
      if (e.bordeAncho && e.borde) img.style.outline = `${e.bordeAncho}px solid ${e.borde}`;
      d.prepend(img);
    }
    d.dataset.alinearV = e.alinearV || (e.tipo === 'forma' ? 'medio' : 'arriba');
    d.style.textAlign = e.alinear || '';
  }
  function diapoEstatica(id) {
    const t = tema();
    const lienzo = h('div', { class: 'lienzo-diapo estatico' });
    Object.assign(lienzo.style, { background: fondoDe(id), color: t.texto, fontFamily: t.fuente });
    lienzo.style.setProperty('--titulo', t.titulo);
    const fondoImg = datosDe(id).get('fondoImg');
    if (fondoImg) { lienzo.style.backgroundSize = 'cover'; lienzo.style.backgroundPosition = 'center'; urlImagen(fondoImg).then((u) => { lienzo.style.backgroundImage = `url("${u}")`; }); }
    for (const e of elementosDe(id)) {
      const d = cajaEl(e);
      decorar(d, e);
      if (e.campo) { const tx = h('div', { class: 'el-texto' }); tx.innerHTML = htmlDe(e.campo); d.append(tx); }   // HTML generado por el editor
      lienzo.append(d);
    }
    resolverImagenesEn(lienzo);
    return lienzo;
  }

  // ---------------- Estructura de la pantalla
  const miniaturas = h('div', { class: 'sl-miniaturas' });
  const lienzo = h('div', { class: 'lienzo-diapo' });
  const capaSel = h('div', { class: 'sl-capa-sel' });
  const guiaV = h('div', { class: 'sl-guia v oculto' });
  const guiaH = h('div', { class: 'sl-guia h oculto' });
  lienzo.append(capaSel, guiaV, guiaH);
  const marco = h('div', { class: 'sl-marco' }, lienzo);
  const escenario = h('div', { class: 'sl-escenario', 'data-pegar-imagenes': '', tabindex: '-1' }, marco);
  const notas = h('div', { class: 'sl-notas' });
  const archivo = h('input', { type: 'file', accept: 'image/*', class: 'oculto' });
  const archivoFondo = h('input', { type: 'file', accept: 'image/*', class: 'oculto' });
  let escala = 1;
  function ajustarEscala() {
    const ancho = escenario.clientWidth - (window.matchMedia('(max-width: 720px)').matches ? 8 : 48);
    escala = Math.max(0.2, Math.min(1.4, ancho / W));
    lienzo.style.transform = `scale(${escala})`;
    marco.style.width = W * escala + 'px';
    marco.style.height = H * escala + 'px';
    dibujarSeleccion();
  }
  const ro = new ResizeObserver(ajustarEscala);
  ro.observe(escenario);

  // ---------------- Diapositiva actual: elementos con editores en vivo
  function aplicarFondo() {
    const t = tema();
    Object.assign(lienzo.style, { background: fondoDe(actual), color: t.texto, fontFamily: t.fuente });
    lienzo.style.setProperty('--titulo', t.titulo);
    const fondoImg = datosDe(actual).get('fondoImg');
    if (fondoImg) { lienzo.style.backgroundSize = 'cover'; lienzo.style.backgroundPosition = 'center'; urlImagen(fondoImg).then((u) => { lienzo.style.backgroundImage = `url("${u}")`; }); }
  }
  function crearEditorTexto(e, dom) {
    const cont = h('div', { class: 'el-texto' });
    dom.append(cont);
    const ed = new Editor({
      element: cont,
      editable,
      extensions: [...extensionesBase(),
        Placeholder.configure({ placeholder: e.ph || (e.tipo === 'forma' ? '' : 'Hacé clic para agregar texto') }),
        Collaboration.configure({ document: ydoc, field: e.campo })],
      editorProps: {
        attributes: { spellcheck: 'true', lang: 'es' },
        handlePaste: (view, event) => {
          const imgs = imagenesDe(event.clipboardData);
          if (imgs.length) { event.preventDefault(); agregarImagenes(imgs); return true; }
          return !!alumno;
        },
        handleDrop: (view, event) => {
          const imgs = imagenesDe(event.dataTransfer);
          if (imgs.length) { event.preventDefault(); agregarImagenes(imgs); return true; }
          return !!alumno;
        },
      },
    });
    ed.on('transaction', () => { if (editando === e.id) actualizarBarra(); });
    ed.on('blur', () => setTimeout(() => { if (editando === e.id && !dom.contains(document.activeElement) && !document.activeElement?.closest('.sl-barra, .menu-lista, .paleta, .modal')) salirEdicion(); }, 120));
    return ed;
  }
  function dibujarElementos() {
    if (!actual) return;
    const lista = elementosDe(actual);
    const vistos = new Set();
    for (const e of lista) {
      vistos.add(e.id);
      let reg = editores.get(e.id);
      if (!reg) {
        const dom = cajaEl(e);
        reg = { dom, editor: null, firma: '' };
        if (e.campo) reg.editor = crearEditorTexto(e, dom);
        editores.set(e.id, reg);
        lienzo.insertBefore(dom, capaSel);
      }
      const firma = JSON.stringify([e.tipo, e.forma, e.src, e.relleno, e.borde, e.bordeAncho, e.w, e.h, e.alinearV, e.alinear]);
      if (firma !== reg.firma) { decorar(reg.dom, e); reg.firma = firma; }
      if (!reg.arrastrando) Object.assign(reg.dom.style, { left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px', transform: e.rot ? `rotate(${e.rot}deg)` : '', zIndex: e.z || 0 });
      reg.dom.className = `el el-${e.tipo}` + (e.campo ? ` estilo-${e.estilo || 'cuerpo'}` : '') + (e.id === editando ? ' editando' : '') + (e.id === elegido ? ' elegido' : '');
      reg.dom.dataset.alinearV = e.alinearV || (e.tipo === 'forma' ? 'medio' : 'arriba');
    }
    for (const [id, reg] of editores) if (!vistos.has(id)) { reg.editor?.destroy(); reg.dom.remove(); editores.delete(id); if (elegido === id) elegido = null; if (editando === id) editando = null; }
    dibujarSeleccion();
    actualizarBarra();
  }

  let observados = [];
  function seleccionar(id) {
    if (actual === id && editores.size) return;
    for (const [, reg] of editores) { reg.editor?.destroy(); reg.dom.remove(); }
    editores.clear();
    notasEd?.destroy();
    observados.forEach(([m, f]) => m.unobserveDeep(f));
    actual = id;
    elegido = null;
    editando = null;
    if (!id) return;
    migrar(id);
    um.addToScope([datosDe(id), elsDe(id)]);
    aplicarFondo();
    dibujarElementos();
    const alCambiarEls = () => dibujarElementos();
    const alCambiarDatos = () => aplicarFondo();
    elsDe(id).observeDeep(alCambiarEls);
    datosDe(id).observeDeep(alCambiarDatos);
    observados = [[elsDe(id), alCambiarEls], [datosDe(id), alCambiarDatos]];
    // Notas del orador
    const contNotas = h('div', { class: 'sl-notas-ed' });
    vaciar(notas, contNotas);
    notasEd = new Editor({
      element: contNotas,
      editable,
      extensions: [...extensionesBase(), Placeholder.configure({ placeholder: editable ? 'Hacé clic para agregar notas del orador' : '' }), Collaboration.configure({ document: ydoc, field: 'n-' + id })],
      editorProps: { handlePaste: () => !!alumno, handleDrop: () => !!alumno },
    });
    dibujarMiniaturas();
  }

  // ---------------- Selección y manipulación
  function dibujarSeleccion() {
    vaciar(capaSel);
    const e = elegido && elementosDe(actual).find((x) => x.id === elegido);
    if (!e || !editable) return;
    const reg = editores.get(e.id);
    const x = reg?.arrastrando ? parseFloat(reg.dom.style.left) : e.x;
    const y = reg?.arrastrando ? parseFloat(reg.dom.style.top) : e.y;
    const w = reg?.arrastrando ? parseFloat(reg.dom.style.width) : e.w;
    const hh = reg?.arrastrando ? parseFloat(reg.dom.style.height) : e.h;
    const rot = reg?.arrastrando ? reg.rotTmp ?? e.rot : e.rot;
    const caja = h('div', { class: 'sl-sel' + (editando === e.id ? ' editando' : '') });
    const inv = 1 / escala;
    Object.assign(caja.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px', transform: rot ? `rotate(${rot}deg)` : '' });
    caja.style.setProperty('--inv', inv);
    const esLinea = e.tipo === 'forma' && /^linea/.test(e.forma);
    const tiradores = esLinea ? ['e', 'w'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    for (const t of tiradores) {
      const th = h('span', { class: 'sl-tir ' + t });
      th.addEventListener('pointerdown', (ev) => empezarResize(ev, e, t));
      caja.append(th);
    }
    const rotar = h('span', { class: 'sl-rotar', title: 'Rotar' });
    rotar.addEventListener('pointerdown', (ev) => empezarRotar(ev, e));
    caja.append(rotar);
    capaSel.append(caja);
  }
  function aCanvas(ev) {
    const r = lienzo.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / escala, y: (ev.clientY - r.top) / escala };
  }
  function elegir(id) {
    if (editando && editando !== id) salirEdicion();
    elegido = id;
    dibujarElementos();
  }
  function entrarEdicion(id, ev) {
    const reg = editores.get(id);
    if (!reg?.editor || !editable) return;
    elegido = id;
    editando = id;
    dibujarElementos();
    const ed = reg.editor;
    let pos = null;
    if (ev) pos = ed.view.posAtCoords({ left: ev.clientX, top: ev.clientY })?.pos;
    ed.view.focus();
    if (pos != null) ed.chain().focus().setTextSelection(pos).run(); else ed.commands.focus('end');
  }
  function salirEdicion() {
    if (!editando) return;
    const ed = editores.get(editando)?.editor;
    editando = null;
    if (ed) { ed.commands.setTextSelection(0); ed.view.dom.blur(); window.getSelection()?.removeAllRanges(); }
    dibujarElementos();
  }
  function commitProps(id, props) {
    cambiar(() => { const m = mapaEl(id); if (m) for (const [k, v] of Object.entries(props)) m.set(k, v); });
  }

  // Mover
  lienzo.addEventListener('pointerdown', (ev) => {
    if (!editable || ev.button > 0) return;
    const domEl = ev.target.closest('.el');
    if (ev.target.closest('.sl-tir, .sl-rotar')) return;
    if (!domEl) { escenario.focus({ preventScroll: true }); if (ev.target === lienzo || ev.target.closest('.sl-capa-sel') === capaSel) { salirEdicion(); elegido = null; dibujarElementos(); } return; }
    const id = domEl.dataset.id;
    if (id === editando && ev.target.closest('.ProseMirror')) return;   // seleccionando texto
    ev.preventDefault();
    escenario.focus({ preventScroll: true });   // así Ctrl+V de una imagen llega acá
    const e = elementosDe(actual).find((x) => x.id === id);
    if (!e) return;
    if (editando && editando !== id) salirEdicion();
    const yaElegido = elegido === id;
    elegido = id;
    const reg = editores.get(id);
    const inicio = aCanvas(ev);
    let movido = false;
    domEl.setPointerCapture(ev.pointerId);
    dibujarElementos();
    const mover = (m) => {
      const p = aCanvas(m);
      let dx = p.x - inicio.x;
      let dy = p.y - inicio.y;
      if (!movido && Math.hypot(dx, dy) < 3) return;
      movido = true;
      reg.arrastrando = true;
      let nx = e.x + dx;
      let ny = e.y + dy;
      // Guías al centro de la diapositiva
      const cx = nx + e.w / 2;
      const cy = ny + e.h / 2;
      const snapX = Math.abs(cx - W / 2) < 6;
      const snapY = Math.abs(cy - H / 2) < 6;
      if (snapX) nx = W / 2 - e.w / 2;
      if (snapY) ny = H / 2 - e.h / 2;
      guiaV.classList.toggle('oculto', !snapX);
      guiaH.classList.toggle('oculto', !snapY);
      reg.dom.style.left = nx + 'px';
      reg.dom.style.top = ny + 'px';
      dibujarSeleccion();
    };
    const soltar = (u) => {
      domEl.removeEventListener('pointermove', mover);
      domEl.removeEventListener('pointerup', soltar);
      domEl.removeEventListener('pointercancel', soltar);
      guiaV.classList.add('oculto');
      guiaH.classList.add('oculto');
      if (movido) {
        reg.arrastrando = false;
        commitProps(id, { x: Math.round(parseFloat(reg.dom.style.left)), y: Math.round(parseFloat(reg.dom.style.top)) });
      } else if (e.campo && (yaElegido || e.tipo === 'texto')) entrarEdicion(id, u);
    };
    domEl.addEventListener('pointermove', mover);
    domEl.addEventListener('pointerup', soltar);
    domEl.addEventListener('pointercancel', soltar);
  });
  lienzo.addEventListener('dblclick', (ev) => {
    const domEl = ev.target.closest('.el');
    if (domEl && editable && domEl.dataset.id !== editando) entrarEdicion(domEl.dataset.id, ev);
  });

  // Agrandar / achicar
  function empezarResize(ev, e, t) {
    ev.preventDefault();
    ev.stopPropagation();
    const reg = editores.get(e.id);
    const inicio = aCanvas(ev);
    const rad = (e.rot || 0) * Math.PI / 180;
    const proporcion = e.tipo === 'imagen' && t.length === 2;
    const aspecto = e.w / e.h;
    reg.arrastrando = true;
    const mover = (m) => {
      const p = aCanvas(m);
      const gx = p.x - inicio.x;
      const gy = p.y - inicio.y;
      const dx = gx * Math.cos(-rad) - gy * Math.sin(-rad);   // movimiento en el sistema de la forma
      const dy = gx * Math.sin(-rad) + gy * Math.cos(-rad);
      let { x, y, w, h: hh } = e;
      if (t.includes('e')) w = e.w + dx;
      if (t.includes('w')) { w = e.w - dx; x = e.x + dx; }
      if (t.includes('s')) hh = e.h + dy;
      if (t.includes('n')) { hh = e.h - dy; y = e.y + dy; }
      if (proporcion || (m.shiftKey && t.length === 2)) {
        const nh = w / aspecto;
        if (t.includes('n')) y = e.y + (e.h - nh);
        hh = nh;
      }
      if (w < 12) { if (t.includes('w')) x = e.x + e.w - 12; w = 12; }
      if (hh < 12) { if (t.includes('n')) y = e.y + e.h - 12; hh = 12; }
      Object.assign(reg.dom.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px' });
      if (e.tipo === 'forma') { reg.dom.querySelector(':scope > .el-svg')?.remove(); reg.dom.prepend(svgForma(e.forma, w, hh, e.relleno ?? '#cfe2ff', e.borde ?? '#4a86e8', e.bordeAncho ?? 2)); }
      dibujarSeleccion();
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      reg.arrastrando = false;
      const s = reg.dom.style;
      commitProps(e.id, { x: Math.round(parseFloat(s.left)), y: Math.round(parseFloat(s.top)), w: Math.round(parseFloat(s.width)), h: Math.round(parseFloat(s.height)) });
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  }
  function empezarRotar(ev, e) {
    ev.preventDefault();
    ev.stopPropagation();
    const reg = editores.get(e.id);
    const c = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
    reg.arrastrando = true;
    const mover = (m) => {
      const p = aCanvas(m);
      let a = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI + 90;
      a = m.shiftKey ? Math.round(a / 15) * 15 : Math.round(a);
      for (const s of [0, 90, 180, 270, 360, -90]) if (Math.abs(a - s) < 4) a = s;
      a = ((a % 360) + 360) % 360;
      reg.rotTmp = a;
      reg.dom.style.transform = a ? `rotate(${a}deg)` : '';
      dibujarSeleccion();
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      reg.arrastrando = false;
      if (reg.rotTmp != null) commitProps(e.id, { rot: reg.rotTmp });
      reg.rotTmp = null;
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  }

  // ---------------- Acciones sobre elementos
  function insertarTexto() {
    const id = (cambiar(() => { nuevo = agregarMapa(actual, { tipo: 'texto', x: 280, y: 220, w: 400, h: 80, estilo: 'cuerpo', ph: 'Escribí acá' }); }), nuevo);
    setTimeout(() => entrarEdicion(id), 30);
  }
  let nuevo = null;
  function insertarForma(forma) {
    const linea = /^linea/.test(forma);
    cambiar(() => { nuevo = agregarMapa(actual, { tipo: 'forma', forma, x: 330, y: linea ? 255 : 170, w: 300, h: linea ? 30 : 200, relleno: linea ? null : '#cfe2ff', borde: linea ? '#202124' : '#4a86e8', bordeAncho: 2, estilo: 'cuerpo' }); });
    elegir(nuevo);
  }
  const imagenesDe = (dt) => [...(dt?.files || [])].filter((f) => f.type.startsWith('image/'));
  async function agregarImagenes(archivos) {
    if (!puedeImagen) { toast('Acá no se pueden agregar imágenes.', true); return; }
    for (const f of archivos) {
      toast('Subiendo imagen…');
      try {
        const bmp = await createImageBitmap(f);
        const esc = Math.min(1, 560 / bmp.width, 400 / bmp.height);
        const w = Math.round(bmp.width * esc);
        const hh = Math.round(bmp.height * esc);
        const src = await subirImagen(trabajoId, f);
        cambiar(() => { nuevo = agregarMapa(actual, { tipo: 'imagen', src, x: Math.round((W - w) / 2), y: Math.round((H - hh) / 2), w, h: hh }); });
        elegir(nuevo);
      } catch (e) { toast(e.message, true); }
    }
  }
  archivo.addEventListener('change', () => { const f = [...archivo.files]; archivo.value = ''; if (f.length) agregarImagenes(f); });
  archivoFondo.addEventListener('change', async () => {
    const f = archivoFondo.files[0];
    archivoFondo.value = '';
    if (!f) return;
    toast('Subiendo imagen…');
    try { const src = await subirImagen(trabajoId, f); cambiar(() => datosDe(actual).set('fondoImg', src)); } catch (e) { toast(e.message, true); }
  });
  function borrarElegido() {
    if (!elegido) return;
    const id = elegido;
    elegido = null; editando = null;
    cambiar(() => elsDe(actual).delete(id));
  }
  function duplicarElegido() {
    const e = elegido && elementosDe(actual).find((x) => x.id === elegido);
    if (!e) return;
    const { id, campo, ...props } = e;
    cambiar(() => {
      nuevo = agregarMapa(actual, { ...props, x: e.x + 20, y: e.y + 20 });
      if (campo) {   // copia el texto
        const json = yXmlFragmentToProsemirrorJSON(ydoc.getXmlFragment(campo));
        setTimeout(() => editores.get(nuevo)?.editor?.commands.setContent(json), 60);
      }
    });
    elegir(nuevo);
  }
  function ordenar(modo) {
    if (!elegido) return;
    const els = elementosDe(actual);
    const zs = els.map((e) => e.z || 0);
    const e = els.find((x) => x.id === elegido);
    const z = { frente: Math.max(...zs) + 1, fondo: Math.min(...zs) - 1, adelante: (e.z || 0) + 1.5, atras: (e.z || 0) - 1.5 }[modo];
    commitProps(elegido, { z });
  }
  function alinearEnDiapo(modo) {
    const e = elegido && elementosDe(actual).find((x) => x.id === elegido);
    if (!e) return;
    const p = { izq: { x: 0 }, centroH: { x: Math.round((W - e.w) / 2) }, der: { x: W - e.w }, arriba: { y: 0 }, medio: { y: Math.round((H - e.h) / 2) }, abajo: { y: H - e.h } }[modo];
    commitProps(e.id, p);
  }

  // ---------------- Diapositivas
  function nuevaDiapo(diseno = 'tituloCuerpo', despues = true) {
    const id = nuevoId();
    cambiar(() => {
      const pos = despues && actual ? lista().indexOf(actual) + 1 : lista().length;
      diapos.insert(pos, [id]);
      datosDe(id).set('migrada', true);
      datosDe(id).set('diseno', diseno);
      for (const props of DISENOS[diseno].els()) agregarMapa(id, props);
    });
    seleccionar(id);
  }
  function duplicarDiapo() {
    if (!actual) return;
    const id = nuevoId();
    const origen = elementosDe(actual).filter((e) => e.id !== '__viejo');
    const textos = [];
    cambiar(() => {
      diapos.insert(lista().indexOf(actual) + 1, [id]);
      datosDe(id).set('migrada', true);
      for (const k of ['fondo', 'fondoImg']) if (datosDe(actual).get(k)) datosDe(id).set(k, datosDe(actual).get(k));
      for (const e of origen) {
        const { id: _, campo, ...props } = e;
        const nid = agregarMapa(id, props);
        if (campo) textos.push([nid, yXmlFragmentToProsemirrorJSON(ydoc.getXmlFragment(campo))]);
      }
    });
    seleccionar(id);
    setTimeout(() => { for (const [nid, json] of textos) editores.get(nid)?.editor?.commands.setContent(json); }, 80);
  }
  async function borrarDiapo() {
    const arr = lista();
    if (arr.length <= 1) { toast('La presentación necesita al menos una diapositiva.', true); return; }
    if (!await confirmar('¿Borrar esta diapositiva?', { peligro: true, boton: 'Borrar' })) return;
    const i = arr.indexOf(actual);
    cambiar(() => diapos.delete(i, 1));
    seleccionar(lista()[Math.max(0, i - 1)]);
  }
  function moverDiapo(delta) {
    const arr = lista();
    const i = arr.indexOf(actual);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= arr.length) return;
    cambiar(() => { diapos.delete(i, 1); diapos.insert(j, [actual]); });
  }
  function aplicarDiseno(diseno) {
    if (!actual) return;
    const tieneTexto = elementosDe(actual).some((e) => e.campo && ydoc.getXmlFragment(e.campo).toString().replace(/<[^>]+>/g, '').trim());
    cambiar(() => {
      if (!tieneTexto) elsDe(actual).forEach((_, k) => elsDe(actual).delete(k));
      for (const props of DISENOS[diseno].els()) agregarMapa(actual, props);
      datosDe(actual).set('diseno', diseno);
    });
  }

  function dibujarMiniaturas() {
    const arr = lista();
    vaciar(miniaturas, arr.map((id, i) => {
      const est = diapoEstatica(id);
      est.style.transform = 'scale(var(--esc-mini))';
      const b = h('button', { type: 'button', class: 'sl-mini' + (id === actual ? ' act' : ''), 'aria-label': `Diapositiva ${i + 1}`, onclick: () => seleccionar(id) },
        h('span', { class: 'num' }, String(i + 1)), h('span', { class: 'sl-mini-caja' }, est));
      return b;
    }));
    if (editable) miniaturas.append(h('button', { type: 'button', class: 'sl-mini-nueva', title: 'Nueva diapositiva', onclick: () => nuevaDiapo() }, icono('mas')));
  }
  let pendienteMini = null;
  const alCambiarDoc = () => {
    if (actual && !lista().includes(actual)) seleccionar(lista()[0] || null);
    clearTimeout(pendienteMini);
    pendienteMini = setTimeout(dibujarMiniaturas, 400);
  };
  ydoc.on('update', alCambiarDoc);
  const alCambiarTema = () => { aplicarFondo(); dibujarMiniaturas(); };
  ajustes.observe(alCambiarTema);

  // ---------------- Fondo y tema
  function dialogoFondo() {
    const muestras = h('div', { class: 'sl-fondos' }, COLORES_FONDO.map((c) => h('button', { type: 'button', class: 'muestra', style: { background: c }, title: c, onclick: () => cambiar(() => { datosDe(actual).set('fondo', c); datosDe(actual).delete('fondoImg'); }) })));
    const color = h('input', { type: 'color', value: '#ffffff', 'aria-label': 'Otro color' });
    color.addEventListener('input', () => cambiar(() => { datosDe(actual).set('fondo', color.value); datosDe(actual).delete('fondoImg'); }));
    const m = abrirModal('Fondo de la diapositiva', h('div', null,
      h('p', { class: 'muted' }, 'Color'), muestras,
      h('div', { class: 'acciones', style: { justifyContent: 'flex-start', marginTop: '10px' } },
        h('label', { class: 'muted', style: { display: 'inline-flex', gap: '8px', alignItems: 'center' } }, 'Otro color', color),
        puedeImagen ? h('button', { type: 'button', onclick: () => archivoFondo.click() }, icono('imagen'), 'Elegir imagen') : null,
        h('button', { type: 'button', onclick: () => cambiar(() => { datosDe(actual).delete('fondo'); datosDe(actual).delete('fondoImg'); }) }, 'Restablecer tema')),
      h('div', { class: 'acciones' },
        h('button', { type: 'button', onclick: () => { const f = datosDe(actual).get('fondo'); const fi = datosDe(actual).get('fondoImg'); cambiar(() => lista().forEach((id) => { if (f) datosDe(id).set('fondo', f); else datosDe(id).delete('fondo'); if (fi) datosDe(id).set('fondoImg', fi); else datosDe(id).delete('fondoImg'); })); toast('Fondo aplicado a todas'); } }, 'Aplicar a todas'),
        h('button', { type: 'button', class: 'pri', onclick: () => m.cerrar() }, 'Listo'))), { ancho: 460 });
  }
  function dialogoTema() {
    const m = abrirModal('Temas', h('div', { class: 'sl-temas' }, Object.entries(TEMAS).map(([k, t]) => {
      const b = h('button', { type: 'button', class: 'sl-tema' + ((ajustes.get('tema') || 'azul') === k ? ' act' : ''), onclick: () => { cambiar(() => ajustes.set('tema', k)); m.cerrar(); } },
        h('span', { class: 'sl-tema-prev', style: { background: t.fondo, color: t.texto, fontFamily: t.fuente } }, h('b', { style: { color: t.titulo } }, 'Título'), h('small', null, 'Texto')),
        h('span', null, t.nombre));
      return b;
    })), { ancho: 620 });
  }

  // ---------------- Imprimir / PDF (docentes)
  function imprimir() {
    const area = h('div', { class: 'area-impresion sl-imprimir' }, lista().map((id) => h('div', { class: 'sl-hoja' }, diapoEstatica(id))));
    const estilo = h('style', null, '@page { size: 25.4cm 14.29cm; margin: 0; }');
    document.head.append(estilo);
    document.body.append(area);
    document.body.classList.add('imprimiendo');
    setTimeout(() => { window.print(); document.body.classList.remove('imprimiendo'); area.remove(); estilo.remove(); }, 900);
  }

  // ---------------- Presentar
  function presentar(desde = Math.max(0, lista().indexOf(actual))) {
    const arr = lista();
    if (!arr.length) return;
    let i = desde;
    const lienzoP = h('div', { class: 'sl-pres-caja' });
    const contador = h('span', { class: 'sl-pres-num' });
    const capa = h('div', { class: 'presentando sl-presentando', tabindex: '-1' }, lienzoP,
      h('div', { class: 'controles' },
        h('button', { 'aria-label': 'Anterior', onclick: (e) => { e.stopPropagation(); ver(i - 1); } }, icono('atras')), contador,
        h('button', { 'aria-label': 'Siguiente', onclick: (e) => { e.stopPropagation(); ver(i + 1); } }, icono('adelante')),
        h('button', { 'aria-label': 'Salir', onclick: (e) => { e.stopPropagation(); salir(); } }, icono('x'))));
    function ajustar() {
      const est = lienzoP.firstChild;
      if (!est) return;
      const s = Math.min(window.innerWidth / W, window.innerHeight / H);
      est.style.transform = `scale(${s})`;
      lienzoP.style.width = W * s + 'px';
      lienzoP.style.height = H * s + 'px';
    }
    function ver(n) {
      i = Math.max(0, Math.min(arr.length - 1, n));
      vaciar(lienzoP, diapoEstatica(arr[i]));
      contador.textContent = `${i + 1} / ${arr.length}`;
      ajustar();
    }
    const tecla = (e) => {
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); ver(i + 1); }
      else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); ver(i - 1); }
      else if (e.key === 'Home') ver(0);
      else if (e.key === 'End') ver(arr.length - 1);
      else if (e.key === 'Escape') salir();
    };
    capa.addEventListener('click', () => ver(i + 1));
    window.addEventListener('resize', ajustar);
    function salir() {
      document.removeEventListener('keydown', tecla, true);
      window.removeEventListener('resize', ajustar);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      capa.remove();
    }
    document.addEventListener('keydown', tecla, true);
    document.body.append(capa);
    capa.requestFullscreen?.().catch(() => {});
    capa.focus();
    ver(i);
  }

  // ---------------- Barra de herramientas
  const edTexto = () => (editando ? editores.get(editando)?.editor : null);
  const elElegido = () => elegido && elementosDe(actual).find((x) => x.id === elegido);
  // Formato de texto: si se está editando, sobre la selección; si solo está elegido el cuadro, sobre todo el texto
  function enTexto(f) {
    let ed = edTexto();
    if (!ed) {
      const e = elElegido();
      ed = e?.campo && editores.get(e.id)?.editor;
      if (!ed) return;
      editando = e.id;
      dibujarElementos();
      f(ed.chain().focus().selectAll()).run();
      return;
    }
    f(ed.chain().focus()).run();
  }
  const botones = [];
  const btn = (titulo, contenido, accion, activo) => {
    const b = h('button', { type: 'button', title: titulo, 'aria-label': titulo, onmousedown: (e) => e.preventDefault(), onclick: accion }, contenido);
    if (activo) botones.push([b, activo]);
    return b;
  };
  const bt = (titulo, contenido, f, activo) => btn(titulo, contenido, () => enTexto(f), activo ? () => edTexto()?.isActive(...activo) : null);
  const sep = () => h('span', { class: 'sep' });
  const desplegable = (titulo, contenido, items) => {
    const b = h('button', { type: 'button', title: titulo, 'aria-label': titulo, class: 'con-flecha', onmousedown: (e) => e.preventDefault() }, contenido, h('span', { class: 'flechita' }, '▾'));
    b.addEventListener('click', (ev) => { ev.stopPropagation(); const r = b.getBoundingClientRect(); abrirMenu(typeof items === 'function' ? items() : items, r.left, r.bottom + 2); });
    return b;
  };

  const selFuente = h('select', { 'aria-label': 'Fuente', title: 'Fuente', style: { width: '118px' } }, FUENTES.map(([v, t]) => h('option', { value: v }, v ? t : 'Del tema')));
  selFuente.addEventListener('change', () => enTexto((c) => (selFuente.value ? c.setFontFamily(selFuente.value) : c.unsetFontFamily())));
  const inTam = h('input', { type: 'text', inputmode: 'numeric', class: 'tam-letra', 'aria-label': 'Tamaño de fuente', title: 'Tamaño de fuente', value: '18' });
  const tamBase = () => TAM_BASE[elElegido()?.estilo || 'cuerpo'] || 18;
  const tamActual = () => aPuntos(edTexto()?.getAttributes('textStyle').fontSize, tamBase());
  const fijarTam = (pt) => enTexto((c) => c.setFontSize(Math.max(1, Math.min(400, Math.round(pt))) + 'pt'));
  inTam.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const n = parseFloat(inTam.value.replace(',', '.')); if (n) fijarTam(n); } });
  inTam.addEventListener('change', () => { const n = parseFloat(inTam.value.replace(',', '.')); if (n) fijarTam(n); });
  const pasoTam = (d) => () => {
    const act = tamActual();
    fijarTam(d > 0 ? PUNTOS.find((p) => p > act) ?? act + 2 : [...PUNTOS].reverse().find((p) => p < act) ?? Math.max(1, act - 1));
  };
  const colorTexto = paleta((c) => enTexto((x) => (c ? x.setColor(c) : x.unsetColor())), true);
  const colorResalte = paleta((c) => enTexto((x) => (c ? x.setHighlight({ color: c }) : x.unsetHighlight())), true);
  const colorRelleno = paleta((c) => { if (elegido) commitProps(elegido, { relleno: c }); }, true);
  const colorBorde = paleta((c) => { if (elegido) commitProps(elegido, { borde: c, bordeAncho: c ? (elElegido()?.bordeAncho || 2) : 0 }); }, true);
  const barraColor = h('span', { class: 'barra-color' });
  const abrirPaleta = (p) => (e) => { e.stopPropagation(); document.querySelectorAll('.paleta').forEach((x) => x !== p && x.classList.add('oculto')); p.classList.toggle('oculto'); };
  const conPaleta = (titulo, contenido, p) => h('span', { class: 'con-paleta' }, h('button', { type: 'button', title: titulo, 'aria-label': titulo, onmousedown: (e) => e.preventDefault(), onclick: abrirPaleta(p) }, contenido), p);
  const cerrarPaletas = () => [colorTexto, colorResalte, colorRelleno, colorBorde].forEach((p) => p.classList.add('oculto'));
  document.addEventListener('click', cerrarPaletas);

  const grupoTexto = h('span', { class: 'sl-grupo' },
    selFuente, sep(),
    btn('Reducir tamaño de fuente', icono('menos'), pasoTam(-1)), inTam, btn('Aumentar tamaño de fuente', icono('mas'), pasoTam(1)), sep(),
    bt('Negrita (Ctrl+B)', h('b', null, 'B'), (c) => c.toggleBold(), ['bold']),
    bt('Cursiva (Ctrl+I)', h('i', { style: { fontFamily: 'Georgia, serif' } }, 'I'), (c) => c.toggleItalic(), ['italic']),
    bt('Subrayado (Ctrl+U)', h('u', null, 'U'), (c) => c.toggleUnderline(), ['underline']),
    conPaleta('Color del texto', h('span', { class: 'letra-color' }, 'A', barraColor), colorTexto),
    conPaleta('Color de resaltado', icono('resaltador'), colorResalte), sep(),
    desplegable('Alinear', icono('izquierda'), () => [
      it('Izquierda', () => enTexto((c) => c.setTextAlign('left')), { icono: 'izquierda' }),
      it('Centro', () => enTexto((c) => c.setTextAlign('center')), { icono: 'centro' }),
      it('Derecha', () => enTexto((c) => c.setTextAlign('right')), { icono: 'derecha' }),
      it('Justificado', () => enTexto((c) => c.setTextAlign('justify')), { icono: 'justificar' }),
      SEP,
      it('Arriba', () => elegido && commitProps(elegido, { alinearV: 'arriba' })),
      it('En el medio', () => elegido && commitProps(elegido, { alinearV: 'medio' })),
      it('Abajo', () => elegido && commitProps(elegido, { alinearV: 'abajo' })),
    ]),
    desplegable('Interlineado', icono('interlineado'), () => [['1', 'Sencillo'], ['1.15', '1,15'], ['1.5', '1,5'], ['2', 'Doble']].map(([v, t]) => it(t, () => enTexto((c) => c.setInterlineado(v))))),
    bt('Lista con viñetas', icono('lista'), (c) => c.toggleBulletList(), ['bulletList']),
    bt('Lista numerada', icono('listanum'), (c) => c.toggleOrderedList(), ['orderedList']),
    bt('Disminuir sangría', icono('sangria_menos'), (c) => c.disminuirSangria()),
    bt('Aumentar sangría', icono('sangria_mas'), (c) => c.aumentarSangria()),
    bt('Borrar formato', icono('borrador'), (c) => c.unsetAllMarks()));
  const selGrosor = h('select', { 'aria-label': 'Grosor del borde', title: 'Grosor del borde', style: { width: '64px' } }, [0, 1, 2, 3, 4, 6, 8, 12].map((n) => h('option', { value: n }, n ? n + ' px' : 'Sin')));
  selGrosor.addEventListener('change', () => elegido && commitProps(elegido, { bordeAncho: Number(selGrosor.value), borde: elElegido()?.borde || '#202124' }));
  const grupoForma = h('span', { class: 'sl-grupo' },
    conPaleta('Color de relleno', icono('m_paleta'), colorRelleno),
    conPaleta('Color del borde', h('span', { class: 'icono-borde' }), colorBorde),
    selGrosor, sep(),
    desplegable('Organizar', icono('arriba'), () => organizarItems()),
    btn('Borrar', icono('papelera'), borrarElegido));
  const grupoGeneral = h('span', { class: 'sl-grupo' },
    btn('Fondo', h('span', { class: 'txt-btn' }, 'Fondo'), dialogoFondo),
    desplegable('Diseño', h('span', { class: 'txt-btn' }, 'Diseño'), () => Object.entries(DISENOS).map(([k, d]) => it(d.nombre, () => aplicarDiseno(k)))),
    btn('Tema', h('span', { class: 'txt-btn' }, 'Tema'), dialogoTema));

  const barra = h('div', { class: 'herramientas sl-barra', role: 'toolbar', 'aria-label': 'Herramientas' },
    desplegable('Nueva diapositiva', icono('mas'), () => Object.entries(DISENOS).map(([k, d]) => it(d.nombre, () => nuevaDiapo(k)))),
    btn('Deshacer (Ctrl+Z)', icono('deshacer'), () => deshacer()),
    btn('Rehacer (Ctrl+Y)', icono('rehacer'), () => rehacer()),
    puedeImprimir ? btn('Imprimir (Ctrl+P)', icono('imprimir'), imprimir) : null, sep(),
    btn('Cuadro de texto', h('span', { class: 'icono-texto' }, 'T'), insertarTexto),
    puedeImagen ? btn('Insertar imagen', icono('imagen'), () => archivo.click()) : null,
    desplegable('Forma', h('span', { class: 'icono-forma' }), () => FORMAS.map(([k, t]) => it(t, () => insertarForma(k)))),
    btn('Línea', icono('linea'), () => insertarForma('linea')), sep(),
    grupoGeneral, grupoTexto, grupoForma, archivo, archivoFondo);

  function deshacer() { const ed = edTexto(); if (ed) ed.commands.undo(); else um.undo(); }
  function rehacer() { const ed = edTexto(); if (ed) ed.commands.redo(); else um.redo(); }

  function actualizarBarra() {
    if (!editable) return;
    const e = elElegido();
    const hayTexto = !!e?.campo;
    grupoTexto.classList.toggle('oculto', !hayTexto);
    grupoForma.classList.toggle('oculto', !e);
    grupoGeneral.classList.toggle('oculto', !!e);
    if (!e) return;
    const ed = edTexto();
    for (const [b, activo] of botones) b.classList.toggle('act', !!activo());
    if (hayTexto) {
      const ts = ed?.getAttributes('textStyle') || {};
      selFuente.value = FUENTES.some(([v]) => v === ts.fontFamily) ? ts.fontFamily : '';
      if (document.activeElement !== inTam) inTam.value = String(tamActual());
      barraColor.style.background = ts.color || 'currentColor';
    }
    selGrosor.value = String(e.bordeAncho ?? (e.tipo === 'forma' ? 2 : 0));
  }

  // ---------------- Menús (Archivo, Editar, Ver, Insertar, Formato, Diapositiva, Organizar)
  const conEl = () => !!elegido;
  const organizarItems = () => [
    it('Traer al frente', () => ordenar('frente'), { atajo: 'Ctrl+Shift+↑', habilitado: conEl }),
    it('Traer adelante', () => ordenar('adelante'), { atajo: 'Ctrl+↑', habilitado: conEl }),
    it('Enviar atrás', () => ordenar('atras'), { atajo: 'Ctrl+↓', habilitado: conEl }),
    it('Enviar al fondo', () => ordenar('fondo'), { atajo: 'Ctrl+Shift+↓', habilitado: conEl }),
    SEP,
    { t: 'Alinear en la diapositiva', sub: [
      it('Izquierda', () => alinearEnDiapo('izq'), { habilitado: conEl }), it('Centro', () => alinearEnDiapo('centroH'), { habilitado: conEl }), it('Derecha', () => alinearEnDiapo('der'), { habilitado: conEl }),
      SEP, it('Arriba', () => alinearEnDiapo('arriba'), { habilitado: conEl }), it('Medio', () => alinearEnDiapo('medio'), { habilitado: conEl }), it('Abajo', () => alinearEnDiapo('abajo'), { habilitado: conEl }),
    ] },
    { t: 'Rotar', sub: [
      it('Rotar 90° a la derecha', () => { const e = elElegido(); if (e) commitProps(e.id, { rot: ((e.rot || 0) + 90) % 360 }); }, { habilitado: conEl }),
      it('Rotar 90° a la izquierda', () => { const e = elElegido(); if (e) commitProps(e.id, { rot: ((e.rot || 0) + 270) % 360 }); }, { habilitado: conEl }),
      it('Quitar rotación', () => elegido && commitProps(elegido, { rot: 0 }), { habilitado: conEl }),
    ] },
  ];
  const menus = () => [
    ['Archivo', [
      it('Presentar', () => presentar(), { atajo: 'Ctrl+Enter', icono: 'play' }),
      it('Presentar desde el principio', () => presentar(0)),
      puedeImprimir && SEP,
      puedeImprimir && it('Imprimir o guardar como PDF', imprimir, { atajo: 'Ctrl+P', icono: 'imprimir' }),
    ]],
    editable && ['Editar', [
      it('Deshacer', deshacer, { atajo: 'Ctrl+Z', icono: 'deshacer' }),
      it('Rehacer', rehacer, { atajo: 'Ctrl+Y', icono: 'rehacer' }),
      SEP,
      it('Duplicar', duplicarElegido, { atajo: 'Ctrl+D', habilitado: conEl }),
      it('Borrar', borrarElegido, { atajo: 'Supr', habilitado: conEl }),
    ]],
    ['Ver', [
      it('Presentar', () => presentar(), { icono: 'play' }),
      it('Notas del orador', () => notas.classList.toggle('oculto'), { marcado: () => !notas.classList.contains('oculto') }),
    ]],
    editable && ['Insertar', [
      puedeImagen && it('Imagen', () => archivo.click(), { icono: 'imagen' }),
      it('Cuadro de texto', insertarTexto),
      { t: 'Forma', sub: FORMAS.map(([k, t]) => it(t, () => insertarForma(k))) },
      it('Línea', () => insertarForma('linea'), { icono: 'linea' }),
      SEP,
      { t: 'Diapositiva nueva', sub: Object.entries(DISENOS).map(([k, d]) => it(d.nombre, () => nuevaDiapo(k))) },
    ]],
    editable && ['Formato', [
      { t: 'Texto', sub: [
        it('Negrita', () => enTexto((c) => c.toggleBold()), { atajo: 'Ctrl+B' }),
        it('Cursiva', () => enTexto((c) => c.toggleItalic()), { atajo: 'Ctrl+I' }),
        it('Subrayado', () => enTexto((c) => c.toggleUnderline()), { atajo: 'Ctrl+U' }),
        it('Tachado', () => enTexto((c) => c.toggleStrike())),
        it('Superíndice', () => enTexto((c) => c.toggleSuperscript())),
        it('Subíndice', () => enTexto((c) => c.toggleSubscript())),
        SEP,
        it('Tamaño: más grande', pasoTam(1), { atajo: 'Ctrl+Shift+>' }),
        it('Tamaño: más chico', pasoTam(-1), { atajo: 'Ctrl+Shift+<' }),
      ] },
      { t: 'Alinear y aplicar sangría', sub: [
        it('Izquierda', () => enTexto((c) => c.setTextAlign('left')), { icono: 'izquierda' }),
        it('Centro', () => enTexto((c) => c.setTextAlign('center')), { icono: 'centro' }),
        it('Derecha', () => enTexto((c) => c.setTextAlign('right')), { icono: 'derecha' }),
        it('Justificado', () => enTexto((c) => c.setTextAlign('justify')), { icono: 'justificar' }),
      ] },
      { t: 'Viñetas y numeración', sub: [
        it('Lista con viñetas', () => enTexto((c) => c.toggleBulletList()), { icono: 'lista' }),
        it('Lista numerada', () => enTexto((c) => c.toggleOrderedList()), { icono: 'listanum' }),
      ] },
      SEP,
      it('Borrar formato', () => enTexto((c) => c.unsetAllMarks()), { icono: 'borrador' }),
    ]],
    editable && ['Diapositiva', [
      { t: 'Diapositiva nueva', sub: Object.entries(DISENOS).map(([k, d]) => it(d.nombre, () => nuevaDiapo(k))) },
      it('Duplicar diapositiva', duplicarDiapo),
      it('Borrar diapositiva', borrarDiapo, { icono: 'papelera' }),
      SEP,
      it('Mover hacia arriba', () => moverDiapo(-1), { icono: 'arriba' }),
      it('Mover hacia abajo', () => moverDiapo(1), { icono: 'abajo' }),
      SEP,
      it('Cambiar fondo', dialogoFondo),
      { t: 'Aplicar diseño', sub: Object.entries(DISENOS).map(([k, d]) => it(d.nombre, () => aplicarDiseno(k))) },
      it('Cambiar tema', dialogoTema),
    ]],
    editable && ['Organizar', organizarItems()],
  ].filter(Boolean);

  const barraMenu = h('div', { class: 'barra-menu', role: 'menubar' });
  let menuAbierto = null;
  function cerrarMenus() { menuAbierto?.remove(); menuAbierto = null; barraMenu.querySelectorAll('.act').forEach((b) => b.classList.remove('act')); }
  function listaMenu(items, x, y, padre) {
    const l = h('div', { class: 'menu-lista', role: 'menu' });
    for (const item of items.filter(Boolean)) {
      if (item.sep) { l.append(h('div', { class: 'menu-sep' })); continue; }
      const b = h('button', { type: 'button', role: 'menuitem', class: 'menu-item', disabled: !!(item.habilitado && !item.habilitado()), onmousedown: (e) => e.preventDefault() },
        h('span', { class: 'menu-ico' }, item.marcado?.() ? icono('check') : item.icono ? icono(item.icono) : null),
        h('span', { class: 'menu-texto' }, item.t),
        h('span', { class: 'menu-atajo' }, item.sub ? '▸' : item.atajo || ''));
      if (item.sub) {
        const abrir = () => { l.querySelectorAll(':scope > .menu-lista').forEach((x2) => x2.remove()); const r = b.getBoundingClientRect(); listaMenu(item.sub, r.right - 4, r.top - 6, l); };
        b.addEventListener('mouseenter', abrir);
        b.addEventListener('click', (e) => { e.stopPropagation(); abrir(); });
      } else {
        b.addEventListener('mouseenter', () => l.querySelectorAll(':scope > .menu-lista').forEach((x2) => x2.remove()));
        b.addEventListener('click', () => { cerrarMenus(); item.accion(); });
      }
      l.append(b);
    }
    (padre || document.body).append(l);
    l.style.left = Math.max(4, Math.min(x, window.innerWidth - l.offsetWidth - 4)) + 'px';
    l.style.top = Math.max(4, Math.min(y, window.innerHeight - l.offsetHeight - 4)) + 'px';
    return l;
  }
  function abrirMenu(items, x, y) { cerrarMenus(); menuAbierto = listaMenu(items, x, y); }
  for (const [titulo] of menus()) {
    const b = h('button', { type: 'button', class: 'menu-titulo', onmousedown: (e) => e.preventDefault() }, titulo);
    const abrir = () => { cerrarMenus(); b.classList.add('act'); const r = b.getBoundingClientRect(); menuAbierto = listaMenu(menus().find(([t]) => t === titulo)[1], r.left, r.bottom + 2); };
    b.addEventListener('click', (e) => { e.stopPropagation(); b.classList.contains('act') ? cerrarMenus() : abrir(); });
    b.addEventListener('mouseenter', () => { if (menuAbierto && barraMenu.querySelector('.act')) abrir(); });
    barraMenu.append(b);
  }
  const cerrarAfuera = (e) => { if (menuAbierto && !e.target.closest('.menu-lista, .menu-titulo')) cerrarMenus(); };
  document.addEventListener('mousedown', cerrarAfuera);

  // ---------------- Teclado y pegar
  const tecla = (e) => {
    if (!el.isConnected || document.querySelector('.sl-presentando, .modal')) return;
    if (e.target.closest?.('input, textarea, select, .sl-notas')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') { if (menuAbierto) cerrarMenus(); else if (editando) { salirEdicion(); } else if (elegido) { elegido = null; dibujarElementos(); } return; }
    if (mod && e.key === 'Enter') { e.preventDefault(); presentar(); return; }
    if (mod && e.key.toLowerCase() === 'p' && puedeImprimir) { e.preventDefault(); imprimir(); return; }
    if (!editable) {
      if (['ArrowDown', 'PageDown'].includes(e.key)) { const a = lista(); seleccionar(a[Math.min(a.length - 1, a.indexOf(actual) + 1)]); }
      if (['ArrowUp', 'PageUp'].includes(e.key)) { const a = lista(); seleccionar(a[Math.max(0, a.indexOf(actual) - 1)]); }
      return;
    }
    if (editando) {
      if (mod && e.shiftKey && (e.key === '>' || e.key === '.')) { e.preventDefault(); pasoTam(1)(); }
      if (mod && e.shiftKey && (e.key === '<' || e.key === ',')) { e.preventDefault(); pasoTam(-1)(); }
      return;
    }
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? rehacer() : deshacer(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); rehacer(); return; }
    if (mod && e.key.toLowerCase() === 'm') { e.preventDefault(); nuevaDiapo(); return; }
    if (!elegido) return;
    const e0 = elElegido();
    if (!e0) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); borrarElegido(); }
    else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicarElegido(); }
    else if (mod && e.key === 'ArrowUp') { e.preventDefault(); ordenar(e.shiftKey ? 'frente' : 'adelante'); }
    else if (mod && e.key === 'ArrowDown') { e.preventDefault(); ordenar(e.shiftKey ? 'fondo' : 'atras'); }
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const p = e.shiftKey ? 10 : 1;
      const d = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[e.key];
      commitProps(e0.id, { x: e0.x + d[0], y: e0.y + d[1] });
    } else if (e.key === 'Enter' && e0.campo) { e.preventDefault(); entrarEdicion(e0.id); }
  };
  document.addEventListener('keydown', tecla);
  const alPegar = (e) => {
    if (!el.isConnected || !editable || editando) return;
    if (e.target.closest?.('input, textarea, .ProseMirror')) return;
    const imgs = imagenesDe(e.clipboardData);
    if (imgs.length) { e.preventDefault(); agregarImagenes(imgs); return; }
    if (alumno) return;
    const texto = e.clipboardData?.getData('text/plain');
    if (texto && actual) {
      e.preventDefault();
      cambiar(() => { nuevo = agregarMapa(actual, { tipo: 'texto', x: 180, y: 200, w: 600, h: 140, estilo: 'cuerpo' }); });
      setTimeout(() => { editores.get(nuevo)?.editor?.commands.setContent(`<p>${texto.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])).replace(/\n/g, '</p><p>')}</p>`); elegir(nuevo); }, 60);
    }
  };
  document.addEventListener('paste', alPegar);
  escenario.addEventListener('dragover', (e) => { if (editable && [...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) e.preventDefault(); });
  escenario.addEventListener('drop', (e) => {
    const imgs = imagenesDe(e.dataTransfer);
    if (imgs.length && editable && !e.target.closest('.editando')) { e.preventDefault(); agregarImagenes(imgs); }
  });

  // ---------------- Armado
  const herramientasDiapo = editable ? h('div', { class: 'sl-acciones-diapo' },
    btn('Subir diapositiva', icono('arriba'), () => moverDiapo(-1)),
    btn('Bajar diapositiva', icono('abajo'), () => moverDiapo(1)),
    btn('Duplicar diapositiva', icono('copiar'), duplicarDiapo),
    btn('Borrar diapositiva', icono('papelera'), borrarDiapo)) : null;
  const el = h('div', { class: 'editor-slides' },
    h('div', { class: 'herramientas-wrap' }, barraMenu, editable ? barra : null),
    h('div', { class: 'sl-cuerpo' },
      h('div', { class: 'sl-lateral' }, herramientasDiapo, miniaturas),
      h('div', { class: 'sl-centro' }, escenario, notas)));

  if (lista().length === 0 && editable) {
    cambiar(() => { if (!ajustes.get('tema')) ajustes.set('tema', 'simple'); });
    nuevaDiapo('titulo', false);
    um.clear();
  } else if (lista().length) seleccionar(lista()[0]);
  else vaciar(escenario, h('div', { class: 'muted', style: { padding: '40px', textAlign: 'center' } }, 'La presentación está vacía.'));
  requestAnimationFrame(ajustarEscala);
  actualizarBarra();

  return {
    el,
    presentar,
    destruir: () => {
      ydoc.off('update', alCambiarDoc);
      ajustes.unobserve(alCambiarTema);
      observados.forEach(([m, f]) => m.unobserveDeep(f));
      document.removeEventListener('keydown', tecla);
      document.removeEventListener('paste', alPegar);
      document.removeEventListener('mousedown', cerrarAfuera);
      document.removeEventListener('click', cerrarPaletas);
      cerrarMenus();
      ro.disconnect();
      clearTimeout(pendienteMini);
      for (const [, reg] of editores) reg.editor?.destroy();
      notasEd?.destroy();
      um.destroy();
    },
  };
}
