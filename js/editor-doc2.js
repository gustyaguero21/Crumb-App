// Editor de documentos nuevo (estilo Docs). Vive en editor-doc/index.html dentro de un iframe
// del mismo origen y guarda el documento entero en el Yjs del trabajo (mapa "docv2"),
// así usa el mismo guardado, permisos y tiempo real que el editor anterior.
import { generateHTML, yXmlFragmentToProsemirrorJSON } from '../vendor/editor.js';
import { h } from './ui.js';
import { extensionesBase, subirImagen, urlImagen } from './editor.js';

const VERSION = '1';

function deTiptap(ydoc, campo) {
  try {
    const frag = ydoc.getXmlFragment(campo);
    if (!frag.length) return '';
    return generateHTML(yXmlFragmentToProsemirrorJSON(frag), extensionesBase());
  } catch { return ''; }
}

export function crearEditorDocumentoV2({
  ydoc, editable, trabajoId, puedeImprimir, permitePegar, titulo, puedeRenombrar,
  yo, iniciales, miNombre, nombres = {}, alTitulo, alCompartir, alBloqueo,
}) {
  const mapa = ydoc.getMap('docv2');
  const leer = () => { try { const j = mapa.get('json'); return j ? JSON.parse(j) : null; } catch { return null; } };

  // Documentos hechos con el editor anterior: se pasan solos al abrirlos
  let datos = leer();
  if (!datos) {
    const cuerpo = deTiptap(ydoc, 'documento');
    if (cuerpo) {
      datos = { title: titulo, pages: [cuerpo], headerHtml: deTiptap(ydoc, 'encabezado'), footerHtml: deTiptap(ydoc, 'pie'),
        showPageNumbers: !!ydoc.getMap('pagina').get('numeros'), marginLeft: 96, marginRight: 96 };
    }
  }

  let api = null;
  let ultimo = mapa.get('json') || '';
  window.CRUMB_DOC = {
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
    api?.aplicarRemoto(d, nombres[d?.autor]);
  };
  mapa.observe(alRemoto);

  const marco = h('iframe', { class: 'doc-v2-marco', src: `editor-doc/index.html?v=${VERSION}`, title: 'Documento', allow: 'clipboard-write' });
  const el = h('div', { class: 'doc-v2' }, marco);
  let estadoPend = null;

  // El editor ocupa el resto de la pantalla (debajo de la barra y la consigna)
  const ajustar = () => {
    if (!marco.isConnected) return;
    const top = marco.getBoundingClientRect().top + window.scrollY;
    const alto = Math.max(window.innerWidth <= 860 ? 360 : 460, window.innerHeight - top - 10);
    marco.style.height = alto + 'px';
    // El panel de Crumb IA (o de corrección) termina a la misma altura que el documento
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
    contarPalabras: () => api?.palabras() || 0,
    destruir: () => { const pn = document.querySelector('.panel-crumb.lateral'); if (pn) pn.style.height = ''; mapa.unobserve(alRemoto); window.removeEventListener('resize', ajustar); document.removeEventListener('toggle', alToggle, true); delete window.CRUMB_DOC; },
  };
}
