// Editor de presentaciones nuevo (estilo Presentaciones). Vive en editor-slides/index.html dentro de un iframe
// del mismo origen y guarda la presentación entera en el Yjs del trabajo (mapa "slidesv2"),
// así usa el mismo guardado, permisos y tiempo real que el editor anterior.
import { generateHTML, yXmlFragmentToProsemirrorJSON, Y } from '../vendor/editor.js';
import { h } from './ui.js';
import { extensionesBase, subirImagen, urlImagen } from './editor.js';

const VERSION = '1';

// ---------- Presentaciones hechas con el editor anterior: se pasan solas al abrirlas ----------
const TEMA_VIEJO = { simple: 'simple-light', oscuro: 'simple-dark', azul: 'azul-colegio', verde: 'verde-colegio', claro: 'claro-colegio', noche: 'midnight',
  coral: 'coral', menta: 'emerald', lila: 'simple-light', pizarra: 'pizarra', papel: 'amber', atardecer: 'coral' };
const COLORES_VIEJOS = {
  simple: ['#202124', '#202124', '#ffffff', 'Arial, sans-serif'], oscuro: ['#ffffff', '#e8eaed', '#202124', 'Arial, sans-serif'],
  azul: ['#ffffff', '#ffffff', 'linear-gradient(135deg, #002a73, #0b4fc0)', 'Arial, sans-serif'], verde: ['#ffffff', '#ffffff', 'linear-gradient(135deg, #1d6b18, #38aa30)', 'Arial, sans-serif'],
  claro: ['#003794', '#1f2937', '#ffffff', 'Arial, sans-serif'], noche: ['#8fb0ff', '#e7eefc', '#0c1830', 'Arial, sans-serif'],
  coral: ['#e0603c', '#3b2a25', '#fff4ef', 'Georgia, serif'], menta: ['#1f8a5b', '#1d3b2f', '#eefaf4', 'Verdana, sans-serif'],
  lila: ['#6d4fd1', '#2e2547', '#f4f0ff', "'Trebuchet MS', sans-serif"], pizarra: ['#ffd54f', '#eceff1', '#263238', "'Comic Sans MS', cursive"],
  papel: ['#8a5a12', '#3e3a32', '#fbf7ee', "'Times New Roman', serif"], atardecer: ['#ffffff', '#ffffff', 'linear-gradient(135deg, #ff7e5f, #feb47b)', 'Arial, sans-serif'],
};
const FORMA_VIEJA = { rect: 'rect', redondeado: 'roundRect', elipse: 'ellipse', triangulo: 'triangle', rombo: 'diamond', flecha: 'arrow', estrella: 'star', globo: 'callout', linea: 'line', lineaFlecha: 'line' };
const TAM_VIEJO = { titulo: 48, subtitulo: 27, cuerpo: 24 };
const VALIGN = { arriba: 'flex-start', medio: 'center', abajo: 'flex-end' };

function htmlDe(ydoc, campo) {
  try {
    const frag = ydoc.getXmlFragment(campo);
    if (!frag.length) return '';
    return generateHTML(yXmlFragmentToProsemirrorJSON(frag), extensionesBase());
  } catch { return ''; }
}
const textoPlano = (html) => {
  const d = new DOMParser().parseFromString(`<body>${(html || '').replace(/<\/(p|div|h[1-6]|li)>/gi, '$&\n').replace(/<br\s*\/?>/gi, '\n')}</body>`, 'text/html');
  return (d.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
};

export function migrarPresentacionVieja(ydoc) {
  const ids = ydoc.getArray('diapos').toArray();
  if (!ids.length) return null;
  const temaViejo = ydoc.getMap('ajustes').get('tema') || 'azul';
  const [cTitulo, cTexto, fondoTema, fuente] = COLORES_VIEJOS[temaViejo] || COLORES_VIEJOS.azul;
  const slides = ids.map((id) => {
    const datos = ydoc.getMap('s-' + id);
    const els = [];
    ydoc.getMap('e-' + id).forEach((v, k) => { if (v instanceof Y.Map) els.push({ id: k, ...v.toJSON() }); });
    if (!els.length && !datos.get('migrada') && ydoc.getXmlFragment('d-' + id).length) {
      els.push({ id: 'viejo', tipo: 'texto', x: 60, y: 40, w: 840, h: 460, estilo: 'cuerpo', campo: 'd-' + id, alinearV: 'medio' });
    }
    els.sort((a, b) => (a.z || 0) - (b.z || 0));
    const elements = els.map((e) => {
      const base = { id: 'm' + String(e.id).replace(/[^\w-]/g, '').slice(0, 30), x: e.x, y: e.y, w: e.w, h: e.h, rotation: e.rot || 0 };
      if (e.tipo === 'imagen') return { ...base, type: 'image', src: e.src || '', stroke: e.borde || 'transparent', strokeWidth: e.bordeAncho || 0 };
      const estilo = e.estilo || 'cuerpo';
      const texto = {
        html: e.campo ? htmlDe(ydoc, e.campo) : '', fontFamily: fuente, fontSize: TAM_VIEJO[estilo] || 24, bold: false, italic: false, underline: false, strike: false,
        color: estilo === 'titulo' ? cTitulo : cTexto, highlight: 'transparent', align: e.alinear || (e.tipo === 'forma' ? 'center' : 'left'),
        vAlign: VALIGN[e.alinearV] || (e.tipo === 'forma' ? 'center' : 'flex-start'), strokeDash: 'solid',
      };
      if (e.tipo === 'forma') return { ...base, ...texto, type: 'shape', shape: FORMA_VIEJA[e.forma] || 'rect', fill: e.relleno ?? '#cfe2ff', stroke: e.borde ?? '#4a86e8', strokeWidth: e.bordeAncho ?? 2 };
      return { ...base, ...texto, type: 'text', placeholder: '', fill: e.relleno || 'transparent', stroke: e.borde || 'transparent', strokeWidth: e.bordeAncho || 0 };
    });
    return {
      id: 's' + String(id).replace(/[^\w-]/g, '').slice(0, 30), bgColor: datos.get('fondo') || fondoTema, bgImage: datos.get('fondoImg') || '',
      notes: textoPlano(htmlDe(ydoc, 'n-' + id)), transition: { type: 'fade', duration: 0.5 }, elements,
    };
  });
  return { themeId: TEMA_VIEJO[temaViejo] || 'azul-colegio', slides };
}

/** Texto de cada diapositiva (para Crumb IA cuando la presentación es material de la clase) */
export function textoDePresentacion(ydoc) {
  let datos = null;
  try { datos = JSON.parse(ydoc.getMap('slidesv2').get('json') || 'null'); } catch { /* nada */ }
  if (!datos) datos = migrarPresentacionVieja(ydoc);
  if (!datos) return [];
  const deHtml = (html) => textoPlano(html).replace(/[ \t]+/g, ' ');
  return (datos.slides || []).map((s, i) => {
    const partes = (s.elements || []).flatMap((e) => (e.type === 'table' ? (e.cells || []).map((r) => r.map(deHtml).join(' | ')) : [deHtml(e.html)])).filter(Boolean);
    if (s.notes) partes.push('Notas: ' + s.notes);
    return { pagina: i + 1, texto: partes.join('\n') };
  }).filter((p) => p.texto);
}

export function crearEditorPresentacionV2({
  ydoc, editable, trabajoId, puedeImprimir, permitePegar, titulo, puedeRenombrar,
  yo, iniciales, miNombre, nombres = {}, alTitulo, alCompartir, alBloqueo,
}) {
  const mapa = ydoc.getMap('slidesv2');
  const leer = () => { try { const j = mapa.get('json'); return j ? JSON.parse(j) : null; } catch { return null; } };
  const datos = leer() || migrarPresentacionVieja(ydoc);

  let api = null;
  let estadoPend = null;
  let ultimo = mapa.get('json') || '';
  window.CRUMB_SLIDES = {
    datos, editable, puedeImprimir, permitePegar, titulo, puedeRenombrar, yoId: yo, iniciales, miNombre,
    subirImagen: (archivo) => subirImagen(trabajoId, archivo),
    urlImagen,
    alCambiar: (payload) => {
      if (!editable) return;
      const s = JSON.stringify(payload);
      if (s === ultimo) return;
      ultimo = s;
      ydoc.transact(() => mapa.set('json', s));
    },
    alTitulo,
    alCompartir,
    alBloqueo,
    listo: (a) => { api = a; if (estadoPend) api.estado(...estadoPend); },
  };

  const alRemoto = (ev) => {
    if (ev.transaction.origin !== 'remoto' || !ev.keysChanged.has('json')) return;
    const s = mapa.get('json') || '';
    if (s === ultimo) return;
    ultimo = s;
    const d = leer();
    if (d) api?.aplicarRemoto(d, nombres[d.autor]);
  };
  mapa.observe(alRemoto);

  const marco = h('iframe', { class: 'doc-v2-marco', src: `editor-slides/index.html?v=${VERSION}`, title: 'Presentación', allow: 'clipboard-write; fullscreen', allowfullscreen: '' });
  const el = h('div', { class: 'doc-v2' }, marco);

  const ajustar = () => {
    if (!marco.isConnected) return;
    const top = marco.getBoundingClientRect().top + window.scrollY;
    const alto = Math.max(window.innerWidth <= 860 ? 420 : 480, window.innerHeight - top - 10);
    marco.style.height = alto + 'px';
    const panel = document.querySelector('.trabajo-layout > .panel-crumb.lateral');
    if (panel && window.innerWidth > 1000) {
      const pt = panel.getBoundingClientRect().top + window.scrollY;
      panel.style.height = Math.max(360, top + alto - pt) + 'px';
    }
  };
  const alToggle = () => setTimeout(ajustar, 30);
  window.addEventListener('resize', ajustar);
  document.addEventListener('toggle', alToggle, true);
  [0, 80, 300, 900].forEach((ms) => setTimeout(ajustar, ms));

  return {
    el,
    estado: (texto) => {
      const ok = /^guardado|^solo lectura/i.test(texto);
      estadoPend = [texto === 'Guardado' ? 'Guardado en Crumb' : texto, ok];
      api?.estado(...estadoPend);
    },
    guardarYa: () => api?.guardarYa(),
    presentar: () => api?.presentar(),
    contarPalabras: () => 0,
    destruir: () => {
      const pn = document.querySelector('.panel-crumb.lateral'); if (pn) pn.style.height = '';
      mapa.unobserve(alRemoto); window.removeEventListener('resize', ajustar); document.removeEventListener('toggle', alToggle, true); delete window.CRUMB_SLIDES;
    },
  };
}
