// Editores colaborativos: documento tipo Google Docs y presentación de diapositivas.
import {
  Editor, Extension, StarterKit, Collaboration, Placeholder, TextAlign, Underline, Highlight, Image, Link,
  Table, TableRow, TableHeader, TableCell, TextStyle, Color, FontFamily, Subscript, Superscript, TaskList, TaskItem,
  generateHTML, yXmlFragmentToProsemirrorJSON,
} from '../vendor/editor.js';
import { sb } from './sb.js';
import { Parrafo, SaltoPagina, Indice } from './doc-extras.js';
import { h, vaciar, icono, confirmar, abrirModal, campo, toast } from './ui.js';

// ------------------------------------------------------------------ Imágenes privadas
// En el documento se guarda "crumb://crumb-trabajos/<trabajo>/<archivo>" y se muestra con un enlace firmado.
const PREFIJO = 'crumb://crumb-trabajos/';
const cacheUrls = new Map();
async function urlImagen(src) {
  if (!src?.startsWith(PREFIJO)) return src;
  const ruta = src.slice(PREFIJO.length);
  const c = cacheUrls.get(ruta);
  if (c && c.vence > Date.now()) return c.url;
  const { data } = await sb.storage.from('crumb-trabajos').createSignedUrl(ruta, 6 * 3600);
  if (data?.signedUrl) cacheUrls.set(ruta, { url: data.signedUrl, vence: Date.now() + 5 * 3600 * 1000 });
  return data?.signedUrl || '';
}
/** Para HTML generado (miniaturas, presentar, imprimir): reemplaza las imágenes privadas por enlaces que se ven */
export function resolverImagenesEn(el) {
  el.querySelectorAll('img[src^="crumb://"]').forEach(async (img) => {
    const src = img.getAttribute('src');
    img.removeAttribute('src');
    img.src = await urlImagen(src);
  });
}

const ImagenCrumb = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ancho: {
        default: '100%',
        parseHTML: (el) => el.style.width || el.getAttribute('data-ancho') || '100%',
        renderHTML: (a) => ({ style: `width: ${a.ancho}`, 'data-ancho': a.ancho }),
      },
      alinear: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-alinear'),
        renderHTML: (a) => (a.alinear ? { 'data-alinear': a.alinear } : {}),
      },
    };
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const img = document.createElement('img');
      const caja = document.createElement('span');
      caja.className = 'img-caja';
      caja.append(img);
      img.alt = node.attrs.alt || '';
      const aplicar = (n) => {
        caja.style.width = n.attrs.ancho || '100%';
        if (n.attrs.alinear) caja.dataset.alinear = n.attrs.alinear; else delete caja.dataset.alinear;
      };
      // En el encabezado y el pie (alto fijo), la imagen no puede pasarse de alto
      const limitar = () => {
        const zona = caja.closest('.hoja-enc, .hoja-pie');
        if (!zona || !img.naturalWidth) { caja.style.maxWidth = ''; return; }
        const est = getComputedStyle(zona);
        const altoZona = zona.clientHeight - parseFloat(est.paddingTop) - parseFloat(est.paddingBottom) - 4;
        caja.style.maxWidth = Math.max(30, altoZona * img.naturalWidth / img.naturalHeight) + 'px';
      };
      img.addEventListener('load', limitar);
      requestAnimationFrame(limitar);
      aplicar(node);
      urlImagen(node.attrs.src).then((u) => { img.src = u; });
      // Tiradores para cambiar el tamaño arrastrando (como en Google Docs)
      if (editor.isEditable) {
        for (const lado of ['ne', 'nw', 'se', 'sw', 'e', 'w']) {
          const t = document.createElement('span');
          t.className = 'img-tirador ' + lado;
          t.addEventListener('pointerdown', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const contenedor = caja.parentElement?.closest('.ProseMirror, td, th') || caja.parentElement;
            const anchoMax = contenedor.getBoundingClientRect().width || 1;
            const inicioX = ev.clientX;
            const inicioAncho = caja.getBoundingClientRect().width;
            const signo = lado.includes('w') ? -1 : 1;
            const factor = caja.dataset.alinear === 'izquierda' || caja.dataset.alinear === 'derecha' ? 1 : 2;   // centrada crece hacia los dos lados
            t.setPointerCapture(ev.pointerId);
            caja.classList.add('redimensionando');
            let pct = null;
            const mover = (e) => {
              // En el encabezado y el pie la imagen no puede ser más alta que la zona (son de alto fijo)
              const zona = caja.closest('.hoja-enc, .hoja-pie');
              let tope = anchoMax;
              if (zona && img.naturalWidth && img.naturalHeight) {
                const est = getComputedStyle(zona);
                const altoZona = zona.clientHeight - parseFloat(est.paddingTop) - parseFloat(est.paddingBottom) - 4;
                tope = Math.min(anchoMax, altoZona * img.naturalWidth / img.naturalHeight);
              }
              const ancho = Math.max(30, Math.min(tope, inicioAncho + signo * (e.clientX - inicioX) * factor));
              pct = Math.round(ancho / anchoMax * 100);
              caja.style.width = pct + '%';
            };
            const soltar = () => {
              t.removeEventListener('pointermove', mover);
              t.removeEventListener('pointerup', soltar);
              t.removeEventListener('pointercancel', soltar);
              caja.classList.remove('redimensionando');
              const pos = typeof getPos === 'function' ? getPos() : null;
              if (pct != null && pos != null) {
                editor.view.dispatch(editor.view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ancho: pct + '%' }));
              }
            };
            t.addEventListener('pointermove', mover);
            t.addEventListener('pointerup', soltar);
            t.addEventListener('pointercancel', soltar);
          });
          caja.append(t);
        }
      }
      return {
        dom: caja,
        update: (n) => {
          if (n.type.name !== 'image') return false;
          aplicar(n);
          limitar();
          if (n.attrs.src !== node.attrs.src) urlImagen(n.attrs.src).then((u) => { img.src = u; });
          node = n;
          return true;
        },
        selectNode: () => caja.classList.add('elegida'),
        deselectNode: () => caja.classList.remove('elegida'),
        ignoreMutation: () => true,
      };
    };
  },
}).configure({ allowBase64: false });

/** Achica la foto (máx. 1600 px) y la sube. Devuelve el src para el documento. */
export async function subirImagen(trabajoId, archivo) {
  if (!archivo.type.startsWith('image/')) throw new Error('Elegí una imagen (JPG, PNG o WEBP).');
  if (archivo.size > 20 * 1024 * 1024) throw new Error('La imagen es demasiado grande.');
  let blob = archivo;
  let ext = archivo.type === 'image/gif' ? 'gif' : 'jpg';
  if (archivo.type !== 'image/gif') {
    const bmp = await createImageBitmap(archivo);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    ext = 'jpg';
  }
  const ruta = `${trabajoId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from('crumb-trabajos').upload(ruta, blob, { contentType: ext === 'gif' ? 'image/gif' : 'image/jpeg' });
  if (error) throw new Error(/row-level|policy/i.test(error.message) ? 'No tenés permiso para agregar imágenes acá.' : error.message);
  return PREFIJO + ruta;
}

// ------------------------------------------------------------------ Tamaño de letra
const TamanoLetra = Extension.create({
  name: 'tamanoLetra',
  addGlobalAttributes() {
    return [{
      types: ['textStyle'],
      attributes: {
        fontSize: {
          default: null,
          parseHTML: (el) => el.style.fontSize || null,
          renderHTML: (a) => (a.fontSize ? { style: `font-size: ${a.fontSize}` } : {}),
        },
      },
    }];
  },
  addCommands() {
    return {
      setFontSize: (v) => ({ chain }) => chain().setMark('textStyle', { fontSize: v }).run(),
      unsetFontSize: () => ({ chain }) => chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run(),
    };
  },
});

export const extensionesBase = () => [
  StarterKit.configure({ history: false, heading: { levels: [1, 2, 3, 4, 5, 6] } }),
  Underline, TextStyle, Color, FontFamily, TamanoLetra, Subscript, Superscript,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Link.configure({ openOnClick: false, autolink: true, protocols: ['https', 'http'], HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }),
  ImagenCrumb,
  Table.configure({ resizable: false }), TableRow, TableHeader, TableCell,
  TaskList, TaskItem.configure({ nested: true }),
  Parrafo, SaltoPagina, Indice,
];

// Doble seguridad contra pegar (además del bloqueo general de integridad.js)
export const propsAlumno = { handlePaste: () => true, handleDrop: () => true };

// ------------------------------------------------------------------ Barra de herramientas
export const FUENTES = [['', 'Fuente'], ['Arial, Helvetica, sans-serif', 'Arial'], ['Georgia, serif', 'Georgia'], ['"Times New Roman", Times, serif', 'Times New Roman'],
  ['Verdana, Geneva, sans-serif', 'Verdana'], ['"Trebuchet MS", sans-serif', 'Trebuchet'], ['"Courier New", monospace', 'Courier New'], ['"Comic Sans MS", cursive', 'Comic Sans']];
const TAMANOS = ['', '10px', '12px', '14px', '16px', '18px', '20px', '24px', '28px', '32px', '40px', '48px'];
export const COLORES = ['#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#ffffff', '#980000', '#ff0000', '#ff9900', '#ffff00',
  '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff', '#003794', '#38aa30', '#e06666', '#f6b26b', '#ffd966',
  '#93c47d', '#76a5af', '#6fa8dc', '#8e7cc3', '#c27ba0'];

export function paleta(alElegir, conNinguno) {
  const caja = h('div', { class: 'paleta oculto', role: 'dialog' });
  caja.append(...COLORES.map((c) => h('button', { type: 'button', class: 'muestra', title: c, style: { background: c }, onmousedown: (e) => e.preventDefault(), onclick: () => { caja.classList.add('oculto'); alElegir(c); } })));
  if (conNinguno) caja.append(h('button', { type: 'button', class: 'muestra-ninguno chico', onmousedown: (e) => e.preventDefault(), onclick: () => { caja.classList.add('oculto'); alElegir(null); } }, 'Sin color'));
  return caja;
}

function barraHerramientas(getEditor, { alSubirImagen, alImprimir } = {}) {
  const botones = [];
  const ed = () => getEditor();
  const boton = (titulo, contenido, accion, activo) => {
    const b = h('button', { type: 'button', title: titulo, 'aria-label': titulo, onmousedown: (e) => e.preventDefault(), onclick: () => { if (ed()) accion(ed().chain().focus()).run(); } }, contenido);
    botones.push([b, activo]);
    return b;
  };
  const sel = (etiqueta, opciones, alCambiar, ancho) => {
    const s = h('select', { 'aria-label': etiqueta, title: etiqueta, style: { width: ancho } }, opciones.map(([v, t]) => h('option', { value: v }, t)));
    s.addEventListener('change', () => { if (ed()) alCambiar(s.value); });
    return s;
  };
  const sep = () => h('span', { class: 'sep' });

  const estilo = sel('Estilo de párrafo', [['p', 'Texto normal'], ['1', 'Título'], ['2', 'Subtítulo'], ['3', 'Título 3']], (v) => {
    v === 'p' ? ed().chain().focus().setParagraph().run() : ed().chain().focus().setHeading({ level: Number(v) }).run();
  }, '128px');
  const fuente = sel('Fuente', FUENTES, (v) => { v ? ed().chain().focus().setFontFamily(v).run() : ed().chain().focus().unsetFontFamily().run(); }, '118px');
  const tamano = sel('Tamaño', TAMANOS.map((t) => [t, t ? t.replace('px', '') : 'Tam.']), (v) => {
    v ? ed().chain().focus().setFontSize(v).run() : ed().chain().focus().unsetFontSize().run();
  }, '72px');

  const colorTexto = paleta((c) => { c ? ed().chain().focus().setColor(c).run() : ed().chain().focus().unsetColor().run(); }, true);
  const colorFondo = paleta((c) => { c ? ed().chain().focus().setHighlight({ color: c }).run() : ed().chain().focus().unsetHighlight().run(); }, true);
  const barraColor = h('span', { class: 'barra-color' });
  const abrirPaleta = (p) => (e) => { e.stopPropagation(); document.querySelectorAll('.paleta').forEach((x) => x !== p && x.classList.add('oculto')); p.classList.toggle('oculto'); };
  document.addEventListener('click', () => { colorTexto.classList.add('oculto'); colorFondo.classList.add('oculto'); });

  const archivo = h('input', { type: 'file', accept: 'image/*', class: 'oculto' });
  archivo.addEventListener('change', async () => {
    const f = archivo.files[0];
    archivo.value = '';
    if (!f || !alSubirImagen) return;
    toast('Subiendo imagen…');
    try {
      const src = await alSubirImagen(f);
      ed().chain().focus().setImage({ src, alt: f.name.replace(/\.[^.]+$/, '') }).run();
    } catch (e) { toast(e.message, true); }
  });

  const enlace = () => {
    const actual = ed().getAttributes('link').href || '';
    const form = h('form', null,
      campo('Dirección (https://…)', { name: 'url', type: 'url', value: actual, placeholder: 'https://', required: false }),
      h('div', { class: 'acciones' },
        actual ? h('button', { type: 'button', class: 'peligro', onclick: () => { ed().chain().focus().extendMarkRange('link').unsetLink().run(); m.cerrar(); } }, 'Quitar enlace') : null,
        h('button', { type: 'button', onclick: () => m.cerrar() }, 'Cancelar'),
        h('button', { type: 'submit', class: 'pri' }, 'Aplicar')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const url = new FormData(form).get('url').trim();
      if (!url) return m.cerrar();
      if (!/^https?:\/\//i.test(url)) { toast('El enlace tiene que empezar con https://', true); return; }
      const c = ed().chain().focus().extendMarkRange('link');
      if (ed().state.selection.empty && !actual) c.insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] }).run();
      else c.setLink({ href: url }).run();
      m.cerrar();
    });
    const m = abrirModal('Enlace', form);
  };

  // Herramientas que aparecen solo dentro de una tabla o con una imagen elegida
  const contextual = h('div', { class: 'herramientas-contexto oculto' });
  const dibujarContexto = () => {
    const e = ed();
    if (!e || !e.isEditable) return contextual.classList.add('oculto');
    if (e.isActive('image')) {
      const anchoAct = e.getAttributes('image').ancho;
      vaciar(contextual, h('span', { class: 'muted' }, 'Imagen:'),
        ['25%', '50%', '75%', '100%'].map((a) => h('button', { type: 'button', class: a === anchoAct ? 'act' : null, onmousedown: (x) => x.preventDefault(), onclick: () => e.chain().focus().updateAttributes('image', { ancho: a }).run() }, a)),
        h('button', { type: 'button', class: 'peligro', onmousedown: (x) => x.preventDefault(), onclick: () => e.chain().focus().deleteSelection().run() }, icono('papelera'), 'Quitar'));
      contextual.classList.remove('oculto');
    } else if (e.isActive('table')) {
      const b = (t, f) => h('button', { type: 'button', onmousedown: (x) => x.preventDefault(), onclick: () => f(e.chain().focus()).run() }, t);
      vaciar(contextual, h('span', { class: 'muted' }, 'Tabla:'),
        b('+ Fila', (c) => c.addRowAfter()), b('+ Columna', (c) => c.addColumnAfter()),
        b('− Fila', (c) => c.deleteRow()), b('− Columna', (c) => c.deleteColumn()),
        b('Encabezado', (c) => c.toggleHeaderRow()),
        h('button', { type: 'button', class: 'peligro', onmousedown: (x) => x.preventDefault(), onclick: () => e.chain().focus().deleteTable().run() }, icono('papelera'), 'Borrar tabla'));
      contextual.classList.remove('oculto');
    } else contextual.classList.add('oculto');
  };

  const barra = h('div', { class: 'herramientas', role: 'toolbar', 'aria-label': 'Formato' },
    boton('Deshacer (Ctrl+Z)', icono('deshacer'), (c) => c.undo()),
    boton('Rehacer (Ctrl+Y)', icono('rehacer'), (c) => c.redo()),
    alImprimir ? h('button', { type: 'button', title: 'Imprimir o guardar PDF', 'aria-label': 'Imprimir', onclick: alImprimir }, icono('imprimir')) : null,
    sep(), estilo, fuente, tamano, sep(),
    boton('Negrita (Ctrl+B)', h('b', null, 'B'), (c) => c.toggleBold(), (e) => e.isActive('bold')),
    boton('Cursiva (Ctrl+I)', h('i', { style: { fontFamily: 'Georgia, serif' } }, 'I'), (c) => c.toggleItalic(), (e) => e.isActive('italic')),
    boton('Subrayado (Ctrl+U)', h('u', null, 'U'), (c) => c.toggleUnderline(), (e) => e.isActive('underline')),
    boton('Tachado', h('s', null, 'S'), (c) => c.toggleStrike(), (e) => e.isActive('strike')),
    h('span', { class: 'con-paleta' },
      h('button', { type: 'button', title: 'Color del texto', 'aria-label': 'Color del texto', onmousedown: (e) => e.preventDefault(), onclick: abrirPaleta(colorTexto) },
        h('span', { class: 'letra-color' }, 'A', barraColor)), colorTexto),
    h('span', { class: 'con-paleta' },
      h('button', { type: 'button', title: 'Resaltar', 'aria-label': 'Color de resaltado', onmousedown: (e) => e.preventDefault(), onclick: abrirPaleta(colorFondo) }, icono('resaltador')), colorFondo),
    sep(),
    h('button', { type: 'button', title: 'Insertar enlace', 'aria-label': 'Insertar enlace', onmousedown: (e) => e.preventDefault(), onclick: () => ed() && enlace() }, icono('link')),
    alSubirImagen ? h('button', { type: 'button', title: 'Insertar imagen', 'aria-label': 'Insertar imagen', onclick: () => archivo.click() }, icono('imagen')) : null,
    boton('Insertar tabla', icono('tabla'), (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true })),
    boton('Línea horizontal', icono('linea'), (c) => c.setHorizontalRule()),
    sep(),
    boton('Alinear a la izquierda', icono('izquierda'), (c) => c.setTextAlign('left'), (e) => e.isActive({ textAlign: 'left' })),
    boton('Centrar', icono('centro'), (c) => c.setTextAlign('center'), (e) => e.isActive({ textAlign: 'center' })),
    boton('Alinear a la derecha', icono('derecha'), (c) => c.setTextAlign('right'), (e) => e.isActive({ textAlign: 'right' })),
    boton('Justificar', icono('justificar'), (c) => c.setTextAlign('justify'), (e) => e.isActive({ textAlign: 'justify' })),
    sep(),
    boton('Lista con viñetas', icono('lista'), (c) => c.toggleBulletList(), (e) => e.isActive('bulletList')),
    boton('Lista numerada', icono('listanum'), (c) => c.toggleOrderedList(), (e) => e.isActive('orderedList')),
    boton('Lista de tareas', icono('checklist'), (c) => c.toggleTaskList(), (e) => e.isActive('taskList')),
    boton('Cita', icono('cita'), (c) => c.toggleBlockquote(), (e) => e.isActive('blockquote')),
    boton('Superíndice', h('span', null, 'x', h('sup', null, '2')), (c) => c.toggleSuperscript(), (e) => e.isActive('superscript')),
    boton('Subíndice', h('span', null, 'x', h('sub', null, '2')), (c) => c.toggleSubscript(), (e) => e.isActive('subscript')),
    boton('Borrar formato', icono('borrador'), (c) => c.unsetAllMarks().clearNodes()),
    archivo);

  const actualizar = () => {
    const e = ed();
    if (!e) return;
    for (const [b, activo] of botones) if (activo) b.classList.toggle('act', activo(e));
    estilo.value = e.isActive('heading', { level: 1 }) ? '1' : e.isActive('heading', { level: 2 }) ? '2' : e.isActive('heading', { level: 3 }) ? '3' : 'p';
    const ts = e.getAttributes('textStyle');
    fuente.value = FUENTES.some(([v]) => v === ts.fontFamily) ? ts.fontFamily : '';
    tamano.value = TAMANOS.includes(ts.fontSize) ? ts.fontSize : '';
    barraColor.style.background = ts.color || 'currentColor';
    dibujarContexto();
  };
  return { barra: h('div', { class: 'herramientas-wrap' }, barra, contextual), actualizar };
}

// ------------------------------------------------------------------ Documento (está en editor-doc.js)
export { crearEditorDocumento } from './editor-doc.js';

// ------------------------------------------------------------------ Presentación
const TEMAS = [['azul', 'Azul colegio'], ['verde', 'Verde colegio'], ['claro', 'Claro'], ['noche', 'Noche']];
const PLANTILLAS = {
  titulo: '<h1>Título de la presentación</h1><p>Nombres del grupo</p>',
  texto: '<h2>Título de la diapositiva</h2><p>Escribí acá la idea principal.</p>',
  lista: '<h2>Título de la diapositiva</h2><ul><li>Primera idea</li><li>Segunda idea</li><li>Tercera idea</li></ul>',
};

export function crearEditorPresentacion({ ydoc, editable, alumno, trabajoId }) {
  const diapos = ydoc.getArray('diapos');
  const ajustes = ydoc.getMap('ajustes');
  let actual = null;
  let editor = null;
  const nuevoId = () => Math.random().toString(36).slice(2, 10);
  const tema = () => ajustes.get('tema') || 'azul';
  const htmlDe = (id) => {
    try { return generateHTML(yXmlFragmentToProsemirrorJSON(ydoc.getXmlFragment('d-' + id)), extensionesBase()); } catch { return ''; }
  };

  const miniaturas = h('div', { class: 'miniaturas' });
  const escenario = h('div', { class: 'escenario' });
  const { barra, actualizar } = barraHerramientas(() => editor, {
    alSubirImagen: editable && trabajoId ? (f) => subirImagen(trabajoId, f) : null,
  });
  const selTema = h('select', { 'aria-label': 'Tema', style: { width: 'auto', minHeight: '36px', padding: '4px 8px' } },
    TEMAS.map(([v, t]) => h('option', { value: v }, t)));
  selTema.addEventListener('change', () => ajustes.set('tema', selTema.value));

  const herramientasDiapo = editable ? h('div', { class: 'acciones', style: { margin: '0 0 8px' } },
    h('button', { class: 'chico', onclick: () => agregar('texto') }, icono('mas'), 'Diapositiva'),
    h('button', { class: 'chico', onclick: () => agregar('lista') }, icono('lista'), 'Con lista'),
    h('button', { class: 'chico icono-btn', title: 'Subir', 'aria-label': 'Subir diapositiva', onclick: () => mover(-1) }, icono('arriba')),
    h('button', { class: 'chico icono-btn', title: 'Bajar', 'aria-label': 'Bajar diapositiva', onclick: () => mover(1) }, icono('abajo')),
    h('button', { class: 'chico icono-btn peligro', title: 'Borrar diapositiva', 'aria-label': 'Borrar diapositiva', onclick: borrar }, icono('papelera')),
    h('span', { style: { flex: 1 } }), h('label', { class: 'muted', style: { fontSize: '.85rem' } }, 'Tema '), selTema) : null;

  function lista() { return diapos.toArray(); }

  function seleccionar(id, plantilla) {
    actual = id;
    if (editor) editor.destroy();
    const lienzo = h('div', { class: `diapo tema-${tema()}` });
    vaciar(escenario, lienzo);
    editor = new Editor({
      element: lienzo,
      editable,
      extensions: [...extensionesBase(),
        Placeholder.configure({ placeholder: 'Escribí el contenido de la diapositiva…' }),
        Collaboration.configure({ document: ydoc, field: 'd-' + id })],
      editorProps: { ...(alumno ? propsAlumno : {}), attributes: { 'aria-label': 'Diapositiva' } },
      onTransaction: actualizar,
    });
    if (plantilla) { editor.commands.setContent(PLANTILLAS[plantilla]); editor.commands.focus('end'); }
    dibujarMiniaturas();
  }

  function agregar(plantilla) {
    const id = nuevoId();
    const pos = actual ? lista().indexOf(actual) + 1 : lista().length;
    diapos.insert(pos, [id]);
    seleccionar(id, plantilla);
  }

  function mover(delta) {
    const arr = lista();
    const i = arr.indexOf(actual);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= arr.length) return;
    ydoc.transact(() => { diapos.delete(i, 1); diapos.insert(j, [actual]); });
  }

  async function borrar() {
    const arr = lista();
    if (arr.length <= 1) return;
    if (!await confirmar('¿Borrar esta diapositiva?', { peligro: true, boton: 'Borrar' })) return;
    const i = arr.indexOf(actual);
    if (i >= 0) diapos.delete(i, 1);
    seleccionar(lista()[Math.max(0, i - 1)]);
  }

  function dibujarMiniaturas() {
    const arr = lista();
    vaciar(miniaturas, arr.map((id, i) => {
      const mini = h('div', { class: `mini-contenido diapo tema-${tema()}` });
      mini.innerHTML = htmlDe(id);   // HTML generado por el editor (solo etiquetas permitidas)
      resolverImagenesEn(mini);
      return h('button', { type: 'button', class: 'miniatura' + (id === actual ? ' act' : ''), 'aria-label': `Diapositiva ${i + 1}`, onclick: () => seleccionar(id) },
        h('span', { class: 'num' }, String(i + 1)), mini);
    }));
    selTema.value = tema();
    escenario.firstChild?.setAttribute('class', `diapo tema-${tema()}`);
  }

  let pendienteMini = null;
  const alCambiar = () => {
    if (!lista().includes(actual) && lista().length) seleccionar(lista()[0]);
    clearTimeout(pendienteMini);
    pendienteMini = setTimeout(dibujarMiniaturas, 350);
  };
  ydoc.on('update', alCambiar);

  if (lista().length === 0 && editable) agregar('titulo');
  else if (lista().length) seleccionar(lista()[0]);
  else vaciar(escenario, h('div', { class: 'diapo tema-claro' }, h('p', { class: 'muted' }, 'La presentación está vacía.')));

  function presentar(desde = Math.max(0, lista().indexOf(actual))) {
    const arr = lista();
    if (!arr.length) return;
    let i = desde;
    const lienzo = h('div', { class: 'lienzo' });
    const capa = h('div', { class: 'presentando', tabindex: '-1' }, lienzo,
      h('div', { class: 'controles' },
        h('button', { 'aria-label': 'Anterior', onclick: () => ver(i - 1) }, icono('atras')),
        h('button', { 'aria-label': 'Siguiente', onclick: () => ver(i + 1) }, icono('adelante')),
        h('button', { 'aria-label': 'Salir', onclick: () => salir() }, icono('x'))));
    function ver(n) {
      i = Math.max(0, Math.min(arr.length - 1, n));
      const d = h('div', { class: `diapo tema-${tema()}` });
      d.innerHTML = htmlDe(arr[i]);
      resolverImagenesEn(d);
      vaciar(lienzo, d);
    }
    const tecla = (e) => {
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); ver(i + 1); }
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) ver(i - 1);
      else if (e.key === 'Escape') salir();
    };
    capa.addEventListener('click', (e) => { if (e.target === capa || e.target.closest('.lienzo')) ver(i + 1); });
    function salir() {
      document.removeEventListener('keydown', tecla);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      capa.remove();
    }
    document.addEventListener('keydown', tecla);
    document.body.append(capa);
    capa.requestFullscreen?.().catch(() => {});
    capa.focus();
    ver(i);
  }

  const el = h('div', null,
    herramientasDiapo,
    h('div', { class: 'diapos-layout' }, miniaturas, h('div', null, editable ? barra : null, escenario)));

  return {
    el,
    presentar,
    destruir: () => { ydoc.off('update', alCambiar); clearTimeout(pendienteMini); editor?.destroy(); },
  };
}
