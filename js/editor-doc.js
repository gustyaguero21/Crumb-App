// Editor de documentos de Crumb, con menús y herramientas al estilo Google Docs:
// encabezado y pie de página, números de página, páginas, configuración de página, zoom,
// estilos de párrafo, interlineado, sangrías, buscar y reemplazar, índice, caracteres especiales,
// recuento de palabras, tablas, imágenes y descarga en Word (docentes).
import { Editor, Extension, Collaboration, Placeholder, Plugin, PluginKey, Decoration, DecorationSet, TextSelection } from '../vendor/editor.js';
import { extensionesBase, subirImagen, resolverImagenesEn, paleta, FUENTES } from './editor.js';
import { Busqueda, titulosDe } from './doc-extras.js';
import { h, vaciar, icono, abrirModal, campo, toast } from './ui.js';

// ------------------------------------------------------------------ Medidas de página (96 px = 1 pulgada)
const TAMANOS_PAGINA = { a4: { ancho: 794, alto: 1123, nombre: 'A4 (21 × 29,7 cm)' }, carta: { ancho: 816, alto: 1056, nombre: 'Carta (21,6 × 27,9 cm)' }, oficio: { ancho: 816, alto: 1344, nombre: 'Oficio (21,6 × 35,6 cm)' } };
const MARGENES = { normal: { px: 96, nombre: 'Normales (2,54 cm)' }, estrecho: { px: 48, nombre: 'Estrechos (1,27 cm)' }, moderado: { px: 72, nombre: 'Moderados (1,9 cm)' }, ancho: { px: 144, nombre: 'Anchos (3,81 cm)' } };
const PUNTOS = [8, 9, 10, 11, 12, 14, 18, 24, 30, 36, 48, 60, 72, 96];
const ZOOMS = [50, 75, 90, 100, 125, 150, 200];
const INTERLINEADOS = [['1', 'Sencillo'], ['1.15', '1,15'], ['1.5', '1,5'], ['2', 'Doble']];
const ESTILOS = [['p', 'Texto normal'], ['1', 'Título 1'], ['2', 'Título 2'], ['3', 'Título 3'], ['4', 'Título 4']];
const ESPECIALES = ('á é í ó ú Á É Í Ó Ú ñ Ñ ü ¿ ¡ « » “ ” ‘ ’ — – … • · ° º ª ± × ÷ ≠ ≈ ≤ ≥ ∞ √ ∛ π ∑ ∫ ∆ µ α β γ δ θ λ σ φ ω Ω '
  + '½ ⅓ ¼ ¾ ² ³ ¹ ‰ % € $ £ ¥ ¢ © ® ™ § ¶ † → ← ↑ ↓ ↔ ⇒ ⇔ ✓ ✗ ★ ☆ ♥ ♪ ☺').split(' ');

// px guardado → pt para mostrar
const aPuntos = (v) => {
  if (!v) return 11;
  const n = parseFloat(v);
  return /pt$/.test(v) ? n : Math.round(n * 0.75);
};

export function crearEditorDocumento({ ydoc, editable, alumno, trabajoId, puedeImprimir }) {
  const pagina = ydoc.getMap('pagina');
  const conf = () => ({
    tamano: TAMANOS_PAGINA[pagina.get('tamano')] ? pagina.get('tamano') : 'a4',
    orientacion: pagina.get('orientacion') === 'horizontal' ? 'horizontal' : 'vertical',
    margen: MARGENES[pagina.get('margen')] ? pagina.get('margen') : 'normal',
    encabezado: !!pagina.get('encabezado'),
    pie: !!pagina.get('pie'),
    numeros: pagina.get('numeros') || '',          // '', 'pie-derecha', 'pie-centro', 'pie-izquierda', 'enc-derecha'
  });
  const medidas = () => {
    const c = conf();
    const t = TAMANOS_PAGINA[c.tamano];
    const [ancho, alto] = c.orientacion === 'horizontal' ? [t.alto, t.ancho] : [t.ancho, t.alto];
    return { ancho, alto, margen: MARGENES[c.margen].px };
  };
  let zoom = 100;

  // ---------------- Estructura de la hoja
  const cuerpo = h('div', { class: 'hoja-cuerpo' });
  const enc = h('div', { class: 'hoja-enc', 'data-etiqueta': 'Encabezado' });
  const pie = h('div', { class: 'hoja-pie', 'data-etiqueta': 'Pie de página' });
  const numEnc = h('span', { class: 'num-pagina' });
  const numPie = h('span', { class: 'num-pagina' });
  const hoja = h('div', { class: 'hoja hoja-docs con-enc con-pie' + (editable ? '' : ' solo-lectura'), 'data-pegar-imagenes': '' }, enc, cuerpo, pie);
  const escala = h('div', { class: 'hoja-escala' }, hoja);
  const fondo = h('div', { class: 'hoja-fondo' }, escala);

  // ---------------- Hojas separadas: entre página y página se agrega un "corte" visual (no se guarda en el documento)
  const clavePaginas = new PluginKey('paginas');
  let cortes = [];          // [{ pos, relleno }]
  const Paginacion = Extension.create({
    name: 'paginacion',
    addProseMirrorPlugins() {
      return [new Plugin({
        key: clavePaginas,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, viejo) => {
            const m = tr.getMeta(clavePaginas);
            if (!m) return viejo.map(tr.mapping, tr.doc);
            return DecorationSet.create(tr.doc, m.map((c, i) => Decoration.widget(c.pos, () => dibujarCorte(c, i + 2), {
              side: -1, ignoreSelection: true, key: `c${i}-${c.pos}-${Math.round(c.relleno)}-${versionMargenes}`,
            })));
          },
        },
        props: { decorations(state) { return clavePaginas.getState(state); } },
      })];
    },
  });
  let versionMargenes = 0;
  function dibujarCorte(c, numero) {
    const copia = (ed2, clase) => {
      const d = h('div', { class: 'copia ' + clase });
      d.innerHTML = ed2.getHTML();   // HTML generado por el editor
      const zona = clase === 'copia-enc' ? enc : pie;
      const est = getComputedStyle(zona);
      const altoZona = zona.clientHeight - parseFloat(est.paddingTop) - parseFloat(est.paddingBottom) - 4;
      d.querySelectorAll('img').forEach((im) => {
        im.style.maxHeight = 'none';
        im.addEventListener('load', () => { im.style.maxWidth = Math.max(30, altoZona * im.naturalWidth / im.naturalHeight) + 'px'; });
      });
      resolverImagenesEn(d);
      d.addEventListener('mousedown', (e) => { if (editable) { e.preventDefault(); ed2.commands.focus('end'); } });
      return d;
    };
    const [donde, alin] = conf().numeros.split('-');
    const num = (aca) => (donde === aca ? h('span', { class: 'num-pagina visible ' + alin }, String(aca === 'pie' ? numero - 1 : numero)) : null);
    return h('div', { class: 'corte-hoja', contenteditable: 'false', 'aria-hidden': 'true' },
      h('div', { style: { height: Math.max(0, c.relleno) + 'px' } }),
      h('div', { class: 'zona-pie', style: { height: pie.offsetHeight + 'px' } }, copia(edPie, 'copia-pie'), num('pie')),
      h('div', { class: 'separacion' }),
      h('div', { class: 'zona-enc', style: { height: enc.offsetHeight + 'px' } }, copia(edEnc, 'copia-enc'), num('enc')));
  }

  // Siempre queda un renglón para escribir al final (por ejemplo, después de un logo en el encabezado)
  const RenglonFinal = Extension.create({
    name: 'renglonFinal',
    addProseMirrorPlugins() {
      return [new Plugin({
        appendTransaction: (trs, viejo, nuevo) => {
          if (!trs.some((t) => t.docChanged)) return null;
          const ultimo = nuevo.doc.lastChild;
          if (ultimo && ultimo.type.name !== 'paragraph') return nuevo.tr.insert(nuevo.doc.content.size, nuevo.schema.nodes.paragraph.create()).setMeta('addToHistory', false);
          return null;
        },
      })];
    },
  });

  // Inserta la imagen y deja el cursor DESPUÉS (si no, al escribir se reemplaza la imagen)
  function insertarImagen(e, nodo, pos) {
    const c = e.chain().focus();
    (pos != null ? c.insertContentAt(pos, nodo) : c.insertContent(nodo))
      .command(({ tr }) => {
        const sel = tr.selection;
        if (sel.node) tr.setSelection(TextSelection.near(tr.doc.resolve(sel.to), 1));
        return true;
      }).run();
  }

  // ---------------- Pegar o arrastrar imágenes (también los alumnos). El texto pegado sigue bloqueado para ellos.
  const imagenesDe = (dt) => [...(dt?.files || [])].filter((f) => f.type.startsWith('image/'));
  async function pegarImagenes(editorDestino, archivos, pos) {
    for (const f of archivos) {
      toast('Subiendo imagen…');
      try {
        const src = await subirImagen(trabajoId, f);
        const nodo = { type: 'image', attrs: { src, alt: (f.name || 'imagen').replace(/\.[^.]+$/, ''), ...(editorDestino !== principal ? { ancho: '25%', alinear: 'izquierda' } : {}) } };
        insertarImagen(editorDestino, nodo, pos);
      } catch (e) { toast(e.message, true); }
    }
  }

  // ---------------- Editores (cuerpo, encabezado y pie). Las herramientas actúan sobre el último que se tocó.
  const base = (campoY, placeholder, extra = []) => { let yo = null; yo = new Editor({
    editable,
    extensions: [...extensionesBase(), ...extra,
      Placeholder.configure({ placeholder }),
      Collaboration.configure({ document: ydoc, field: campoY })],
    editorProps: {
      handlePaste: (view, event) => {
        const imgs = imagenesDe(event.clipboardData);
        if (imgs.length) {
          event.preventDefault();
          if (!puedeImagen) { toast('Acá no se pueden agregar imágenes.', true); return true; }
          pegarImagenes(yo, imgs);
          return true;
        }
        return !!alumno;   // los alumnos no pegan texto
      },
      handleDrop: (view, event) => {
        const imgs = imagenesDe(event.dataTransfer);
        if (imgs.length && puedeImagen) {
          event.preventDefault();
          pegarImagenes(yo, imgs, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos);
          return true;
        }
        return !!alumno;
      },
      attributes: { spellcheck: 'true', lang: 'es' },
      handleClickOn: (view, pos, node, nodePos, event) => {
        const a = event.target.closest?.('a[href]');
        if (a && (!editable || event.ctrlKey || event.metaKey)) { window.open(a.href, '_blank', 'noopener'); return true; }
        return false;
      },
    },
  }); return yo; };
  const principal = base('documento', 'Empezá a escribir acá. Todo lo que escribís se guarda solo.', [Busqueda, Paginacion, RenglonFinal]);
  const edEnc = base('encabezado', 'Encabezado: escribí o pegá un logo', [RenglonFinal]);
  const edPie = base('pie', 'Pie de página', [RenglonFinal]);
  cuerpo.append(principal.options.element);
  enc.append(edEnc.options.element, numEnc);
  pie.append(edPie.options.element, numPie);
  principal.view.dom.setAttribute('aria-label', 'Documento');
  edEnc.view.dom.setAttribute('aria-label', 'Encabezado');
  edPie.view.dom.setAttribute('aria-label', 'Pie de página');
  let activo = principal;
  const ed = () => activo;
  for (const e of [principal, edEnc, edPie]) {
    e.on('focus', () => { activo = e; hoja.classList.toggle('editando-enc', e === edEnc); hoja.classList.toggle('editando-pie', e === edPie); actualizar(); });
    e.on('transaction', () => { if (e === activo) actualizar(); });
  }
  const tiene = (e) => e.state.doc.textContent.trim().length > 0 || e.state.doc.childCount > 1;

  // ---------------- Imagen
  const puedeImagen = editable && trabajoId;
  const archivo = h('input', { type: 'file', accept: 'image/*', class: 'oculto' });
  
  archivo.addEventListener('change', async () => {
    const f = archivo.files[0];
    archivo.value = '';
    if (!f) return;
    toast('Subiendo imagen…');
    try {
      const src = await subirImagen(trabajoId, f);
      insertarImagen(ed(), { type: 'image', attrs: { src, alt: f.name.replace(/\.[^.]+$/, ''), ...(ed() !== principal ? { ancho: '25%', alinear: 'izquierda' } : {}) } });
    } catch (e) { toast(e.message, true); }
  });

  // ---------------- Ventanas
  const botonesModal = (m, ...extra) => h('div', { class: 'acciones' }, ...extra, h('button', { type: 'button', onclick: () => m.cerrar() }, 'Cerrar'));

  function enlace() {
    const e = ed();
    const actual = e.getAttributes('link').href || '';
    const form = h('form', null,
      campo('Texto (opcional)', { name: 'texto', value: '', placeholder: e.state.selection.empty && !actual ? 'Texto que se ve' : 'Se usa el texto elegido' }),
      campo('Dirección (https://…)', { name: 'url', type: 'url', value: actual, placeholder: 'https://' }),
      h('div', { class: 'acciones' },
        actual ? h('button', { type: 'button', class: 'peligro', onclick: () => { e.chain().focus().extendMarkRange('link').unsetLink().run(); m.cerrar(); } }, 'Quitar enlace') : null,
        h('button', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'),
        h('button', { type: 'submit', class: 'pri' }, 'Aplicar')));
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const d = new FormData(form);
      const url = d.get('url').trim();
      const texto = d.get('texto').trim();
      if (!url) return m.cerrar();
      if (!/^https?:\/\//i.test(url)) { toast('El enlace tiene que empezar con https://', true); return; }
      const c = e.chain().focus().extendMarkRange('link');
      if (e.state.selection.empty && !actual) c.insertContent({ type: 'text', text: texto || url, marks: [{ type: 'link', attrs: { href: url } }] }).run();
      else c.setLink({ href: url }).run();
      m.cerrar();
    });
    const m = abrirModal('Insertar enlace', form, { ancho: 460 });
  }

  function insertarTabla() {
    let filas = 3, cols = 3;
    const etiqueta = h('div', { class: 'muted', style: { textAlign: 'center', margin: '6px 0' } }, '3 × 3');
    const grilla = h('div', { class: 'grilla-tabla' });
    const celdas = [];
    for (let f = 1; f <= 8; f++) for (let c = 1; c <= 10; c++) {
      const b = h('button', { type: 'button', 'aria-label': `${f} filas por ${c} columnas` });
      b.addEventListener('mouseenter', () => marcar(f, c));
      b.addEventListener('focus', () => marcar(f, c));
      b.addEventListener('click', () => { m.cerrar(); principalOActivo().chain().focus().insertTable({ rows: f, cols: c, withHeaderRow: false }).run(); });
      celdas.push([b, f, c]);
      grilla.append(b);
    }
    function marcar(f, c) { filas = f; cols = c; etiqueta.textContent = `${f} × ${c}`; celdas.forEach(([b, ff, cc]) => b.classList.toggle('act', ff <= f && cc <= c)); }
    marcar(3, 3);
    const m = abrirModal('Insertar tabla', h('div', null, h('p', { class: 'muted' }, 'Elegí el tamaño (filas × columnas).'), grilla, etiqueta, ''), { ancho: 360 });
    m.caja.append(botonesModal(m, h('button', { type: 'button', class: 'pri', onclick: () => { m.cerrar(); principalOActivo().chain().focus().insertTable({ rows: filas, cols, withHeaderRow: false }).run(); } }, 'Insertar')));
  }
  const principalOActivo = () => ed();

  function caracteresEspeciales() {
    const m = abrirModal('Caracteres especiales', h('div', { class: 'grilla-especiales' },
      ESPECIALES.map((c) => h('button', { type: 'button', title: c, onmousedown: (e) => e.preventDefault(), onclick: () => ed().chain().focus().insertContent(c).run() }, c))), { ancho: 460 });
    m.caja.append(botonesModal(m));
  }

  function recuento() {
    const doc = principal.state.doc;
    const texto = doc.textBetween(0, doc.content.size, ' ', ' ');
    const palabras = (texto.match(/\S+/g) || []).length;
    const filas = [
      ['Páginas', String(paginasTotales)],
      ['Palabras', palabras.toLocaleString('es-AR')],
      ['Caracteres', texto.length.toLocaleString('es-AR')],
      ['Caracteres sin espacios', texto.replace(/\s/g, '').length.toLocaleString('es-AR')],
    ];
    const sel = principal.state.selection;
    if (!sel.empty && activo === principal) {
      const t = doc.textBetween(sel.from, sel.to, ' ', ' ');
      filas.push(['Palabras en la selección', String((t.match(/\S+/g) || []).length)]);
    }
    const m = abrirModal('Recuento de palabras', h('table', { class: 'tabla-simple' }, h('tbody', null,
      filas.map(([a, b]) => h('tr', null, h('td', null, a), h('td', { class: 'der' }, h('b', null, b)))))), { ancho: 380 });
    m.caja.append(botonesModal(m));
  }

  function configurarPagina() {
    const c = conf();
    const opciones = (obj, actual) => Object.entries(obj).map(([v, o]) => h('option', { value: v, selected: v === actual }, o.nombre));
    const form = h('form', null,
      h('label', null, 'Orientación', h('select', { name: 'orientacion' },
        h('option', { value: 'vertical', selected: c.orientacion === 'vertical' }, 'Vertical'),
        h('option', { value: 'horizontal', selected: c.orientacion === 'horizontal' }, 'Horizontal'))),
      h('label', null, 'Tamaño del papel', h('select', { name: 'tamano' }, opciones(TAMANOS_PAGINA, c.tamano))),
      h('label', null, 'Márgenes', h('select', { name: 'margen' }, opciones(MARGENES, c.margen))),
      h('div', { class: 'acciones' },
        h('button', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'),
        h('button', { type: 'submit', class: 'pri' }, 'Aceptar')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = new FormData(form);
      ydoc.transact(() => { for (const k of ['orientacion', 'tamano', 'margen']) pagina.set(k, d.get(k)); });
      m.cerrar();
    });
    const m = abrirModal('Configuración de página', form, { ancho: 420 });
  }

  // Buscar y reemplazar (barra que aparece arriba de la hoja)
  const inBuscar = h('input', { type: 'search', placeholder: 'Buscar en el documento', 'aria-label': 'Buscar' });
  const inReemplazar = h('input', { type: 'text', placeholder: 'Reemplazar por', 'aria-label': 'Reemplazar por' });
  const mayus = h('input', { type: 'checkbox', 'aria-label': 'Coincidir mayúsculas y minúsculas' });
  const contador = h('span', { class: 'muted buscar-cont' });
  const filaReemplazo = h('div', { class: 'buscar-fila' }, inReemplazar,
    h('button', { type: 'button', class: 'chico', onclick: () => { principal.commands.reemplazar(inReemplazar.value); contarBusqueda(); } }, 'Reemplazar'),
    h('button', { type: 'button', class: 'chico', onclick: () => { principal.commands.reemplazarTodo(inReemplazar.value); contarBusqueda(); } }, 'Reemplazar todo'));
  const barraBuscar = h('div', { class: 'barra-buscar oculto' },
    h('div', { class: 'buscar-fila' }, inBuscar, contador,
      h('button', { type: 'button', class: 'chico icono-btn', title: 'Anterior', 'aria-label': 'Anterior', onclick: () => { principal.commands.buscarSiguiente(-1); contarBusqueda(); } }, icono('arriba')),
      h('button', { type: 'button', class: 'chico icono-btn', title: 'Siguiente', 'aria-label': 'Siguiente', onclick: () => { principal.commands.buscarSiguiente(1); contarBusqueda(); } }, icono('abajo')),
      h('label', { class: 'muted buscar-mayus' }, mayus, 'Aa'),
      h('button', { type: 'button', class: 'chico icono-btn', title: 'Cerrar', 'aria-label': 'Cerrar búsqueda', onclick: () => cerrarBuscar() }, icono('x'))),
    editable ? filaReemplazo : null);
  const contarBusqueda = () => {
    const st = principal.storage.busqueda;
    contador.textContent = st.texto ? (st.resultados.length ? `${st.actual + 1} de ${st.resultados.length}` : 'Sin resultados') : '';
  };
  const hacerBusqueda = () => { principal.commands.buscar(inBuscar.value, mayus.checked); contarBusqueda(); };
  inBuscar.addEventListener('input', hacerBusqueda);
  mayus.addEventListener('change', hacerBusqueda);
  inBuscar.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); principal.commands.buscarSiguiente(e.shiftKey ? -1 : 1); contarBusqueda(); } if (e.key === 'Escape') cerrarBuscar(); });
  function abrirBuscar(conReemplazo) {
    barraBuscar.classList.remove('oculto');
    filaReemplazo.classList.toggle('oculto', !conReemplazo);
    const sel = principal.state.selection;
    if (!sel.empty) inBuscar.value = principal.state.doc.textBetween(sel.from, sel.to, ' ').slice(0, 80);
    inBuscar.focus();
    inBuscar.select();
    hacerBusqueda();
  }
  function cerrarBuscar() { barraBuscar.classList.add('oculto'); principal.commands.cerrarBusqueda(); principal.commands.focus(); }

  // ---------------- Encabezado, pie y números de página
  function mostrarEnc(si) { if (si) setTimeout(() => edEnc.commands.focus('end'), 50); else edEnc.commands.clearContent(true); }
  function mostrarPie(si) { if (si) setTimeout(() => edPie.commands.focus('end'), 50); else edPie.commands.clearContent(true); }
  function numeros(v) {
    ydoc.transact(() => {
      pagina.set('numeros', v);
      if (v.startsWith('pie')) pagina.set('pie', true);
      if (v.startsWith('enc')) pagina.set('encabezado', true);
    });
  }

  // ---------------- Imprimir y descargar (docentes)
  function htmlCompleto() {
    const c = conf();
    const { margen } = medidas();
    const area = h('div', { class: 'area-impresion' });
    const contenido = h('div', { class: 'imp-cuerpo' });
    contenido.innerHTML = principal.getHTML();   // HTML generado por el editor (solo etiquetas permitidas)
    contenido.querySelectorAll('div[data-indice]').forEach((d) => {
      const t = titulosDe(principal.state.doc);
      d.innerHTML = '';
      d.append(h('div', { class: 'indice-titulo' }, 'Índice'), ...t.map((x) => h('div', { class: 'indice-item nivel-' + x.nivel }, x.texto)));
    });
    const parte = (e) => { if (!tiene(e)) return null; const d = h('div'); d.innerHTML = e.getHTML(); return d; };
    const tEnc = parte(edEnc);
    const tPie = parte(edPie);
    const tabla = h('table', { class: 'imp-tabla' },
      tEnc ? h('thead', null, h('tr', null, h('td', { class: 'imp-enc' }, tEnc))) : null,
      tPie ? h('tfoot', null, h('tr', null, h('td', { class: 'imp-pie' }, tPie))) : null,
      h('tbody', null, h('tr', null, h('td', null, contenido))));
    area.append(tabla);
    resolverImagenesEn(area);
    const t = TAMANOS_PAGINA[c.tamano];
    const tamCss = `${(t.ancho / 96 * 2.54).toFixed(1)}cm ${(t.alto / 96 * 2.54).toFixed(1)}cm`;
    const pos = { 'pie-derecha': 'bottom-right', 'pie-centro': 'bottom-center', 'pie-izquierda': 'bottom-left', 'enc-derecha': 'top-right' }[c.numeros];
    const css = `@page { size: ${tamCss} ${c.orientacion === 'horizontal' ? 'landscape' : 'portrait'}; margin: ${(margen / 96 * 2.54).toFixed(2)}cm; ${pos ? `@${pos} { content: counter(page); font: 10pt Arial, sans-serif; }` : ''} }`;
    return { area, css };
  }
  function imprimir() {
    const { area, css } = htmlCompleto();
    const estilo = h('style', { 'data-impresion': '' }, css);
    document.head.append(estilo);
    document.body.append(area);
    document.body.classList.add('imprimiendo');
    setTimeout(() => {
      window.print();
      document.body.classList.remove('imprimiendo');
      area.remove();
      estilo.remove();
    }, 700);
  }
  async function descargarWord() {
    toast('Preparando el archivo…');
    const { area } = htmlCompleto();
    await new Promise((r) => setTimeout(r, 900));   // espera las imágenes firmadas
    for (const img of area.querySelectorAll('img')) {
      try {
        const b = await (await fetch(img.src)).blob();
        img.src = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
      } catch { /* si falla, queda el enlace */ }
    }
    const titulo = (document.querySelector('.barra-trabajo .titulo b, .barra-trabajo .titulo input')?.value
      || document.querySelector('.barra-trabajo .titulo b')?.textContent || 'Documento').trim();
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${titulo.replace(/[<>&]/g, '')}</title>`
      + '<style>body{font-family:Arial,sans-serif;font-size:11pt;line-height:1.5}table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 6px}img{max-width:100%}</style></head><body>'
      + area.querySelector('.imp-cuerpo').innerHTML + '</body></html>';
    const a = h('a', { href: URL.createObjectURL(new Blob(['﻿', html], { type: 'application/msword' })), download: titulo.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80) + '.doc' });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------------- Menús (Archivo, Editar, Ver, Insertar, Formato, Herramientas)
  const run = (f) => () => f(ed().chain().focus()).run();
  const activoEs = (n, a) => () => ed().isActive(n, a);
  const it = (t, accion, extra = {}) => ({ t, accion, ...extra });
  const SEP = { sep: true };
  const menus = () => [
    ['Archivo', [
      editable && it('Configuración de página', configurarPagina),
      puedeImprimir && SEP,
      puedeImprimir && it('Imprimir o guardar como PDF', imprimir, { atajo: 'Ctrl+P', icono: 'imprimir' }),
      puedeImprimir && it('Descargar como Word (.doc)', descargarWord),
    ]],
    ['Editar', [
      editable && it('Deshacer', run((c) => c.undo()), { atajo: 'Ctrl+Z', icono: 'deshacer' }),
      editable && it('Rehacer', run((c) => c.redo()), { atajo: 'Ctrl+Y', icono: 'rehacer' }),
      editable && SEP,
      it('Seleccionar todo', run((c) => c.selectAll()), { atajo: 'Ctrl+A' }),
      editable && it('Borrar', run((c) => c.deleteSelection())),
      SEP,
      it(editable ? 'Buscar y reemplazar' : 'Buscar', () => abrirBuscar(editable), { atajo: editable ? 'Ctrl+H' : 'Ctrl+F', icono: 'buscar' }),
    ]],
    ['Ver', [
      { t: 'Zoom', sub: ZOOMS.map((z) => it(`${z}%`, () => fijarZoom(z), { marcado: () => zoom === z })) },
      it('Pantalla completa', () => { document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.(); }),
    ]],
    editable && ['Insertar', [
      puedeImagen && it('Imagen', () => archivo.click(), { icono: 'imagen' }),
      it('Tabla', insertarTabla, { icono: 'tabla' }),
      it('Enlace', enlace, { atajo: 'Ctrl+K', icono: 'link' }),
      it('Caracteres especiales', caracteresEspeciales, { icono: 'caracter' }),
      it('Fecha de hoy', run((c) => c.insertContent(new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }))), { icono: 'calendario' }),
      SEP,
      it('Línea horizontal', run((c) => c.setHorizontalRule()), { icono: 'linea' }),
      it('Salto de página', () => principal.chain().focus().insertarSaltoPagina().run(), { atajo: 'Ctrl+Enter' }),
      SEP,
      { t: 'Encabezados y pies de página', sub: [
        it('Encabezado', () => mostrarEnc(true)),
        it('Pie de página', () => mostrarPie(true)),
        SEP,
        it('Quitar encabezado', () => mostrarEnc(false)),
        it('Quitar pie de página', () => mostrarPie(false)),
      ] },
      { t: 'Números de página', sub: [
        it('Abajo a la derecha', () => numeros('pie-derecha'), { marcado: () => conf().numeros === 'pie-derecha' }),
        it('Abajo al centro', () => numeros('pie-centro'), { marcado: () => conf().numeros === 'pie-centro' }),
        it('Abajo a la izquierda', () => numeros('pie-izquierda'), { marcado: () => conf().numeros === 'pie-izquierda' }),
        it('Arriba a la derecha', () => numeros('enc-derecha'), { marcado: () => conf().numeros === 'enc-derecha' }),
        SEP,
        it('Quitar números', () => pagina.set('numeros', '')),
      ] },
      SEP,
      it('Índice (tabla de contenido)', () => principal.chain().focus().insertarIndice().run(), { icono: 'lista' }),
      it('Lista de tareas', run((c) => c.toggleTaskList()), { icono: 'checklist' }),
    ]],
    editable && ['Formato', [
      { t: 'Texto', sub: [
        it('Negrita', run((c) => c.toggleBold()), { atajo: 'Ctrl+B', marcado: activoEs('bold') }),
        it('Cursiva', run((c) => c.toggleItalic()), { atajo: 'Ctrl+I', marcado: activoEs('italic') }),
        it('Subrayado', run((c) => c.toggleUnderline()), { atajo: 'Ctrl+U', marcado: activoEs('underline') }),
        it('Tachado', run((c) => c.toggleStrike()), { atajo: 'Alt+Shift+5', marcado: activoEs('strike') }),
        it('Superíndice', run((c) => c.toggleSuperscript()), { atajo: 'Ctrl+.', marcado: activoEs('superscript') }),
        it('Subíndice', run((c) => c.toggleSubscript()), { atajo: 'Ctrl+,', marcado: activoEs('subscript') }),
        SEP,
        it('Código', run((c) => c.toggleCode()), { marcado: activoEs('code') }),
      ] },
      { t: 'Estilos de párrafo', sub: ESTILOS.map(([v, t]) => it(t, () => fijarEstilo(v), { atajo: v === 'p' ? 'Ctrl+Alt+0' : `Ctrl+Alt+${v}`, marcado: () => estiloActual() === v })) },
      { t: 'Alinear y aplicar sangría', sub: [
        it('Izquierda', run((c) => c.setTextAlign('left')), { atajo: 'Ctrl+Shift+L', icono: 'izquierda' }),
        it('Centro', run((c) => c.setTextAlign('center')), { atajo: 'Ctrl+Shift+E', icono: 'centro' }),
        it('Derecha', run((c) => c.setTextAlign('right')), { atajo: 'Ctrl+Shift+R', icono: 'derecha' }),
        it('Justificado', run((c) => c.setTextAlign('justify')), { atajo: 'Ctrl+Shift+J', icono: 'justificar' }),
        SEP,
        it('Aumentar sangría', run((c) => c.aumentarSangria()), { atajo: 'Ctrl+]', icono: 'sangria_mas' }),
        it('Disminuir sangría', run((c) => c.disminuirSangria()), { atajo: 'Ctrl+[', icono: 'sangria_menos' }),
      ] },
      { t: 'Interlineado y espaciado', sub: [
        ...INTERLINEADOS.map(([v, t]) => it(t, run((c) => c.setInterlineado(v)), { marcado: () => interlineadoActual() === v })),
        SEP,
        it('Agregar espacio antes del párrafo', run((c) => c.setEspacio('12pt', undefined))),
        it('Agregar espacio después del párrafo', run((c) => c.setEspacio(undefined, '12pt'))),
        it('Quitar espacio extra', run((c) => c.setEspacio(null, null))),
      ] },
      { t: 'Viñetas y numeración', sub: [
        it('Lista con viñetas', run((c) => c.toggleBulletList()), { atajo: 'Ctrl+Shift+8', icono: 'lista', marcado: activoEs('bulletList') }),
        it('Lista numerada', run((c) => c.toggleOrderedList()), { atajo: 'Ctrl+Shift+7', icono: 'listanum', marcado: activoEs('orderedList') }),
        it('Lista de tareas', run((c) => c.toggleTaskList()), { atajo: 'Ctrl+Shift+9', icono: 'checklist', marcado: activoEs('taskList') }),
      ] },
      it('Cita', run((c) => c.toggleBlockquote()), { icono: 'cita', marcado: activoEs('blockquote') }),
      { t: 'Tabla', sub: [
        it('Insertar fila arriba', run((c) => c.addRowBefore()), { habilitado: activoEs('table') }),
        it('Insertar fila abajo', run((c) => c.addRowAfter()), { habilitado: activoEs('table') }),
        it('Insertar columna a la izquierda', run((c) => c.addColumnBefore()), { habilitado: activoEs('table') }),
        it('Insertar columna a la derecha', run((c) => c.addColumnAfter()), { habilitado: activoEs('table') }),
        SEP,
        it('Borrar fila', run((c) => c.deleteRow()), { habilitado: activoEs('table') }),
        it('Borrar columna', run((c) => c.deleteColumn()), { habilitado: activoEs('table') }),
        it('Borrar tabla', run((c) => c.deleteTable()), { habilitado: activoEs('table') }),
        SEP,
        it('Combinar celdas', run((c) => c.mergeCells()), { habilitado: activoEs('table') }),
        it('Separar celdas', run((c) => c.splitCell()), { habilitado: activoEs('table') }),
        it('Fila de encabezado', run((c) => c.toggleHeaderRow()), { habilitado: activoEs('table') }),
      ] },
      SEP,
      it('Borrar formato', run((c) => c.unsetAllMarks().clearNodes()), { atajo: 'Ctrl+\\', icono: 'borrador' }),
    ]],
    ['Herramientas', [
      it('Recuento de palabras', recuento, { atajo: 'Ctrl+Shift+C' }),
      editable && it('Revisión ortográfica', () => {
        const si = principal.view.dom.getAttribute('spellcheck') !== 'true';
        for (const e of [principal, edEnc, edPie]) e.view.dom.setAttribute('spellcheck', String(si));
        toast(si ? 'Revisión ortográfica activada' : 'Revisión ortográfica desactivada');
      }, { marcado: () => principal.view.dom.getAttribute('spellcheck') === 'true' }),
    ]],
  ].filter(Boolean);

  const barraMenu = h('div', { class: 'barra-menu', role: 'menubar' });
  let menuAbierto = null;
  function cerrarMenus() { menuAbierto?.remove(); menuAbierto = null; barraMenu.querySelectorAll('.act').forEach((b) => b.classList.remove('act')); }
  function dibujarLista(items, x, y, padre) {
    const lista = h('div', { class: 'menu-lista', role: 'menu' });
    for (const item of items.filter(Boolean)) {
      if (item.sep) { lista.append(h('div', { class: 'menu-sep' })); continue; }
      const deshab = item.habilitado && !item.habilitado();
      const b = h('button', { type: 'button', role: 'menuitem', class: 'menu-item', disabled: deshab, onmousedown: (e) => e.preventDefault() },
        h('span', { class: 'menu-ico' }, item.marcado?.() ? icono('check') : item.icono ? icono(item.icono) : null),
        h('span', { class: 'menu-texto' }, item.t),
        h('span', { class: 'menu-atajo' }, item.sub ? '▸' : item.atajo || ''));
      if (item.sub) {
        let hijo = null;
        const abrir = () => {
          lista.querySelectorAll(':scope > .menu-lista').forEach((l) => l.remove());
          const r = b.getBoundingClientRect();
          hijo = dibujarLista(item.sub, r.right - 4, r.top - 6, lista);
        };
        b.addEventListener('mouseenter', abrir);
        b.addEventListener('click', abrir);
      } else {
        b.addEventListener('mouseenter', () => lista.querySelectorAll(':scope > .menu-lista').forEach((l) => l.remove()));
        b.addEventListener('click', () => { cerrarMenus(); item.accion(); });
      }
      lista.append(b);
    }
    (padre || document.body).append(lista);
    lista.style.left = Math.max(4, Math.min(x, window.innerWidth - lista.offsetWidth - 4)) + 'px';
    lista.style.top = Math.max(4, Math.min(y, window.innerHeight - lista.offsetHeight - 4)) + 'px';
    return lista;
  }
  for (const [titulo, items] of menus()) {
    const b = h('button', { type: 'button', class: 'menu-titulo', onmousedown: (e) => e.preventDefault() }, titulo);
    const abrir = () => {
      cerrarMenus();
      b.classList.add('act');
      const r = b.getBoundingClientRect();
      const actuales = menus().find(([t]) => t === titulo)[1];
      menuAbierto = dibujarLista(actuales, r.left, r.bottom + 2);
    };
    b.addEventListener('click', (e) => { e.stopPropagation(); b.classList.contains('act') ? cerrarMenus() : abrir(); });
    b.addEventListener('mouseenter', () => { if (menuAbierto) abrir(); });
    barraMenu.append(b);
  }
  const cerrarAfuera = (e) => { if (menuAbierto && !e.target.closest('.menu-lista, .menu-titulo')) cerrarMenus(); };
  const teclaEsc = (e) => { if (e.key === 'Escape' && menuAbierto) cerrarMenus(); };
  document.addEventListener('mousedown', cerrarAfuera);
  document.addEventListener('keydown', teclaEsc);
  window.addEventListener('scroll', cerrarMenus, true);

  // ---------------- Barra de herramientas
  const botones = [];
  const boton = (titulo, contenido, accion, activo) => {
    const b = h('button', { type: 'button', title: titulo, 'aria-label': titulo, onmousedown: (e) => e.preventDefault(), onclick: () => accion() }, contenido);
    botones.push([b, activo]);
    return b;
  };
  const bc = (titulo, contenido, f, activo) => boton(titulo, contenido, run(f), activo);
  const sep = () => h('span', { class: 'sep' });
  const selZoom = h('select', { 'aria-label': 'Zoom', title: 'Zoom', class: 'sel-zoom' }, ZOOMS.map((z) => h('option', { value: z, selected: z === 100 }, `${z}%`)));
  selZoom.addEventListener('change', () => fijarZoom(Number(selZoom.value)));
  const selEstilo = h('select', { 'aria-label': 'Estilos', title: 'Estilos', style: { width: '124px' } }, ESTILOS.map(([v, t]) => h('option', { value: v }, t)));
  selEstilo.addEventListener('change', () => fijarEstilo(selEstilo.value));
  const selFuente = h('select', { 'aria-label': 'Fuente', title: 'Fuente', style: { width: '120px' } }, FUENTES.map(([v, t]) => h('option', { value: v }, v ? t : 'Arial')));
  selFuente.addEventListener('change', () => { const v = selFuente.value; v ? ed().chain().focus().setFontFamily(v).run() : ed().chain().focus().unsetFontFamily().run(); });
  const inTam = h('input', { type: 'text', inputmode: 'numeric', class: 'tam-letra', 'aria-label': 'Tamaño de fuente', title: 'Tamaño de fuente', value: '11' });
  const fijarTam = (pt) => { pt = Math.max(1, Math.min(400, Math.round(pt))); ed().chain().focus().setFontSize(pt + 'pt').run(); };
  inTam.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const n = parseFloat(inTam.value.replace(',', '.')); if (n) fijarTam(n); } });
  inTam.addEventListener('change', () => { const n = parseFloat(inTam.value.replace(',', '.')); if (n) fijarTam(n); });
  const pasoTam = (d) => () => {
    const act = aPuntos(ed().getAttributes('textStyle').fontSize);
    const sig = d > 0 ? PUNTOS.find((p) => p > act) ?? act + 1 : [...PUNTOS].reverse().find((p) => p < act) ?? Math.max(1, act - 1);
    fijarTam(sig);
  };
  const colorTexto = paleta((c) => { c ? ed().chain().focus().setColor(c).run() : ed().chain().focus().unsetColor().run(); }, true);
  const colorFondo = paleta((c) => { c ? ed().chain().focus().setHighlight({ color: c }).run() : ed().chain().focus().unsetHighlight().run(); }, true);
  const barraColor = h('span', { class: 'barra-color' });
  const abrirPaleta = (p) => (e) => { e.stopPropagation(); document.querySelectorAll('.paleta').forEach((x) => x !== p && x.classList.add('oculto')); p.classList.toggle('oculto'); };
  const cerrarPaletas = () => { colorTexto.classList.add('oculto'); colorFondo.classList.add('oculto'); };
  document.addEventListener('click', cerrarPaletas);
  const selInter = h('select', { 'aria-label': 'Interlineado', title: 'Interlineado y espaciado', class: 'sel-inter' },
    h('option', { value: '' }, '↕'), INTERLINEADOS.map(([v, t]) => h('option', { value: v }, t)));
  selInter.addEventListener('change', () => { if (selInter.value) ed().chain().focus().setInterlineado(selInter.value).run(); });

  const barra = h('div', { class: 'herramientas', role: 'toolbar', 'aria-label': 'Formato' },
    boton('Buscar y reemplazar (Ctrl+H)', icono('buscar'), () => abrirBuscar(true)),
    bc('Deshacer (Ctrl+Z)', icono('deshacer'), (c) => c.undo()),
    bc('Rehacer (Ctrl+Y)', icono('rehacer'), (c) => c.redo()),
    puedeImprimir ? boton('Imprimir (Ctrl+P)', icono('imprimir'), imprimir) : null,
    selZoom, sep(),
    selEstilo, sep(), selFuente, sep(),
    boton('Reducir tamaño de fuente', icono('menos'), pasoTam(-1)), inTam, boton('Aumentar tamaño de fuente', icono('mas'), pasoTam(1)), sep(),
    bc('Negrita (Ctrl+B)', h('b', null, 'B'), (c) => c.toggleBold(), activoEs('bold')),
    bc('Cursiva (Ctrl+I)', h('i', { style: { fontFamily: 'Georgia, serif' } }, 'I'), (c) => c.toggleItalic(), activoEs('italic')),
    bc('Subrayado (Ctrl+U)', h('u', null, 'U'), (c) => c.toggleUnderline(), activoEs('underline')),
    h('span', { class: 'con-paleta' },
      h('button', { type: 'button', title: 'Color del texto', 'aria-label': 'Color del texto', onmousedown: (e) => e.preventDefault(), onclick: abrirPaleta(colorTexto) },
        h('span', { class: 'letra-color' }, 'A', barraColor)), colorTexto),
    h('span', { class: 'con-paleta' },
      h('button', { type: 'button', title: 'Color de resaltado', 'aria-label': 'Color de resaltado', onmousedown: (e) => e.preventDefault(), onclick: abrirPaleta(colorFondo) }, icono('resaltador')), colorFondo),
    sep(),
    boton('Insertar enlace (Ctrl+K)', icono('link'), enlace),
    puedeImagen ? boton('Insertar imagen', icono('imagen'), () => archivo.click()) : null,
    boton('Insertar tabla', icono('tabla'), insertarTabla),
    sep(),
    bc('Alinear a la izquierda', icono('izquierda'), (c) => c.setTextAlign('left'), () => ed().isActive({ textAlign: 'left' })),
    bc('Centrar', icono('centro'), (c) => c.setTextAlign('center'), () => ed().isActive({ textAlign: 'center' })),
    bc('Alinear a la derecha', icono('derecha'), (c) => c.setTextAlign('right'), () => ed().isActive({ textAlign: 'right' })),
    bc('Justificar', icono('justificar'), (c) => c.setTextAlign('justify'), () => ed().isActive({ textAlign: 'justify' })),
    selInter, sep(),
    bc('Lista de tareas', icono('checklist'), (c) => c.toggleTaskList(), activoEs('taskList')),
    bc('Lista con viñetas', icono('lista'), (c) => c.toggleBulletList(), activoEs('bulletList')),
    bc('Lista numerada', icono('listanum'), (c) => c.toggleOrderedList(), activoEs('orderedList')),
    bc('Disminuir sangría', icono('sangria_menos'), (c) => c.disminuirSangria()),
    bc('Aumentar sangría', icono('sangria_mas'), (c) => c.aumentarSangria()),
    sep(),
    bc('Borrar formato', icono('borrador'), (c) => c.unsetAllMarks().clearNodes()),
    archivo);

  // Herramientas que aparecen dentro de una tabla, con una imagen elegida o en el encabezado/pie
  const contextual = h('div', { class: 'herramientas-contexto oculto' });
  const bx = (t, f, clase) => h('button', { type: 'button', class: clase || null, onmousedown: (x) => x.preventDefault(), onclick: f }, t);
  function dibujarContexto() {
    const e = ed();
    if (!editable) return contextual.classList.add('oculto');
    if (e.isActive('image')) {
      const a = e.getAttributes('image');
      vaciar(contextual, h('span', { class: 'muted' }, 'Imagen:'),
        ['25%', '50%', '75%', '100%'].map((v) => bx(v, () => e.chain().focus().updateAttributes('image', { ancho: v }).run(), v === a.ancho ? 'act' : '')),
        h('span', { class: 'sep' }),
        bx(icono('izquierda'), () => e.chain().focus().updateAttributes('image', { alinear: 'izquierda' }).run(), a.alinear === 'izquierda' ? 'act' : ''),
        bx(icono('centro'), () => e.chain().focus().updateAttributes('image', { alinear: 'centro' }).run(), !a.alinear || a.alinear === 'centro' ? 'act' : ''),
        bx(icono('derecha'), () => e.chain().focus().updateAttributes('image', { alinear: 'derecha' }).run(), a.alinear === 'derecha' ? 'act' : ''),
        bx([icono('papelera'), 'Quitar'], () => e.chain().focus().deleteSelection().run(), 'peligro'));
    } else if (e.isActive('table')) {
      const c = (f) => () => f(e.chain().focus()).run();
      vaciar(contextual, h('span', { class: 'muted' }, 'Tabla:'),
        bx('+ Fila', c((x) => x.addRowAfter())), bx('+ Columna', c((x) => x.addColumnAfter())),
        bx('− Fila', c((x) => x.deleteRow())), bx('− Columna', c((x) => x.deleteColumn())),
        bx('Combinar', c((x) => x.mergeCells())), bx('Separar', c((x) => x.splitCell())),
        bx('Encabezado', c((x) => x.toggleHeaderRow())),
        bx([icono('papelera'), 'Borrar tabla'], c((x) => x.deleteTable()), 'peligro'));
    } else if (e === edEnc || e === edPie) {
      const esEnc = e === edEnc;
      vaciar(contextual, h('span', { class: 'muted' }, esEnc ? 'Encabezado:' : 'Pie de página:'),
        bx(conf().numeros ? 'Quitar números de página' : 'Agregar número de página', () => numeros(conf().numeros ? '' : esEnc ? 'enc-derecha' : 'pie-derecha')),
        bx([icono('papelera'), esEnc ? 'Quitar encabezado' : 'Quitar pie'], () => { (esEnc ? mostrarEnc : mostrarPie)(false); principal.commands.focus(); }, 'peligro'),
        bx('Volver al documento', () => principal.commands.focus()));
    } else return contextual.classList.add('oculto');
    contextual.classList.remove('oculto');
  }

  // ---------------- Estado de la barra
  function estiloActual() {
    for (let n = 1; n <= 6; n++) if (ed().isActive('heading', { level: n })) return String(Math.min(n, 4));
    return 'p';
  }
  function interlineadoActual() {
    const { $from } = ed().state.selection;
    for (let d = $from.depth; d > 0; d--) { const n = $from.node(d); if ('interlineado' in n.attrs) return n.attrs.interlineado || ''; }
    return '';
  }
  function fijarEstilo(v) { v === 'p' ? ed().chain().focus().setParagraph().run() : ed().chain().focus().setHeading({ level: Number(v) }).run(); }
  function fijarZoom(z) {
    zoom = z;
    selZoom.value = String(z);
    escala.style.zoom = String(z / 100);
    medirPaginas();
  }
  function actualizar() {
    const e = ed();
    if (!e || !editable) return;
    for (const [b, activo] of botones) if (activo) b.classList.toggle('act', !!activo());
    selEstilo.value = estiloActual();
    const ts = e.getAttributes('textStyle');
    selFuente.value = FUENTES.some(([v]) => v === ts.fontFamily) ? ts.fontFamily : '';
    if (document.activeElement !== inTam) inTam.value = String(aPuntos(ts.fontSize));
    barraColor.style.background = ts.color || '#000';
    selInter.value = interlineadoActual();
    dibujarContexto();
  }

  // ---------------- Páginas: tamaño, márgenes y cortes entre hojas
  let paginasTotales = 1;
  function aplicarPagina() {
    const c = conf();
    const { ancho, margen } = medidas();
    hoja.style.setProperty('--hoja-ancho', ancho + 'px');
    hoja.style.setProperty('--hoja-margen', margen + 'px');
    const [donde, alin] = c.numeros.split('-');
    numEnc.className = 'num-pagina' + (donde === 'enc' ? ' visible ' + alin : '');
    numPie.className = 'num-pagina' + (donde === 'pie' ? ' visible ' + alin : '');
    versionMargenes++;
    cortes = null;   // obliga a redibujar los cortes
    medirPaginas();
  }
  let medirPendiente = null;
  function medirPaginas() {
    clearTimeout(medirPendiente);
    medirPendiente = setTimeout(() => {
      if (!el.isConnected) return;
      const chica = window.matchMedia('(max-width: 720px)').matches;
      const { alto } = medidas();
      const util = alto - enc.offsetHeight - pie.offsetHeight;   // alto para el texto en cada hoja
      const dom = principal.view.dom;
      // Posición "natural" de cada bloque (sin contar los cortes que ya están dibujados)
      const bloques = [];
      let corrido = 0;
      for (const hijo of dom.children) {
        if (hijo.classList.contains('corte-hoja')) { corrido += hijo.offsetHeight; continue; }
        const estilo = getComputedStyle(hijo);
        const top = hijo.offsetTop - corrido - (parseFloat(estilo.marginTop) || 0);
        bloques.push({ el: hijo, top, fin: hijo.offsetTop - corrido + hijo.offsetHeight + (parseFloat(estilo.marginBottom) || 0) });
      }
      const posiciones = [];
      principal.state.doc.forEach((n, off) => posiciones.push({ pos: off, salto: n.type.name === 'saltoPagina' }));
      const nuevos = [];
      if (!chica && util > 100 && bloques.length === posiciones.length) {
        let inicio = 0;
        for (let i = 0; i < bloques.length; i++) {
          const b = bloques[i];
          if (b.fin - inicio > util && b.top > inicio + 1) {
            nuevos.push({ pos: posiciones[i].pos, relleno: util - (b.top - inicio) });
            inicio = b.top;
          }
          if (posiciones[i].salto && i + 1 < bloques.length) {
            const sig = bloques[i + 1];
            nuevos.push({ pos: posiciones[i + 1].pos, relleno: util - (sig.top - inicio) });
            inicio = sig.top;
          }
        }
        const ultimo = bloques.at(-1);
        cuerpo.style.paddingBottom = ultimo ? Math.max(0, util - (ultimo.fin - inicio)) + 'px' : '';
      } else cuerpo.style.paddingBottom = '';
      paginasTotales = nuevos.length + 1;
      numEnc.textContent = '1';
      numPie.textContent = String(paginasTotales);
      const firma = (l) => l.map((c) => `${c.pos}:${Math.round(c.relleno)}`).join(',');
      if (cortes && firma(cortes) === firma(nuevos)) return;
      cortes = nuevos;
      principal.view.dispatch(principal.state.tr.setMeta(clavePaginas, nuevos).setMeta('addToHistory', false));
    }, 120);
  }
  pagina.observe(aplicarPagina);
  const ro = new ResizeObserver(medirPaginas);
  ro.observe(cuerpo); ro.observe(enc); ro.observe(pie);
  principal.on('update', medirPaginas);
  let htmlBordes = '';
  const alCambiarBordes = () => {
    const nuevo = edEnc.getHTML() + '|' + edPie.getHTML();
    if (nuevo === htmlBordes) return;
    htmlBordes = nuevo;
    versionMargenes++;
    cortes = null;
    medirPaginas();
  };
  edEnc.on('update', alCambiarBordes);
  edPie.on('update', alCambiarBordes);
  window.addEventListener('resize', medirPaginas);

  // ---------------- Atajos de teclado
  const atajos = (e) => {
    if (!el.isConnected) return;
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    const k = e.key.toLowerCase();
    if (k === 'f' && !e.shiftKey) { e.preventDefault(); abrirBuscar(false); }
    else if (k === 'h' && editable) { e.preventDefault(); abrirBuscar(true); }
    else if (k === 'p' && puedeImprimir) { e.preventDefault(); imprimir(); }
    else if (k === 'k' && editable && !e.shiftKey) { e.preventDefault(); enlace(); }
    else if (k === 'c' && e.shiftKey) { e.preventDefault(); recuento(); }
    else if (!editable) return;
    else if (e.altKey && /^[0-4]$/.test(e.key)) { e.preventDefault(); fijarEstilo(e.key === '0' ? 'p' : e.key); }
    else if (e.key === ']') { e.preventDefault(); ed().chain().focus().aumentarSangria().run(); }
    else if (e.key === '[') { e.preventDefault(); ed().chain().focus().disminuirSangria().run(); }
    else if (e.key === '\\') { e.preventDefault(); ed().chain().focus().unsetAllMarks().run(); }
    else if (e.key === '.' ) { e.preventDefault(); ed().chain().focus().toggleSuperscript().run(); }
    else if (e.key === ',') { e.preventDefault(); ed().chain().focus().toggleSubscript().run(); }
    else if (e.shiftKey && ['l', 'e', 'r', 'j'].includes(k)) {
      e.preventDefault();
      ed().chain().focus().setTextAlign({ l: 'left', e: 'center', r: 'right', j: 'justify' }[k]).run();
    } else if (e.shiftKey && e.key === '9') { e.preventDefault(); ed().chain().focus().toggleTaskList().run(); }
  };
  document.addEventListener('keydown', atajos);

  const el = h('div', { class: 'editor-doc' },
    h('div', { class: 'herramientas-wrap' }, barraMenu, editable ? barra : null, contextual, barraBuscar),
    fondo);
  if (!editable && !puedeImprimir) barraMenu.classList.add('solo-lectura');
  aplicarPagina();

  return {
    el,
    contarPalabras: () => (principal.state.doc.textContent.match(/\S+/g) || []).length,
    destruir: () => {
      document.removeEventListener('keydown', atajos);
      document.removeEventListener('mousedown', cerrarAfuera);
      document.removeEventListener('keydown', teclaEsc);
      document.removeEventListener('click', cerrarPaletas);
      window.removeEventListener('scroll', cerrarMenus, true);
      window.removeEventListener('resize', medirPaginas);
      clearTimeout(medirPendiente);
      cerrarMenus();
      ro.disconnect();
      pagina.unobserve(aplicarPagina);
      for (const e of [principal, edEnc, edPie]) e.destroy();
    },
  };
}
