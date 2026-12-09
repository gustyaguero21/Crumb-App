// Editores colaborativos: documento tipo Word y presentación de diapositivas.
import {
  Editor, StarterKit, Collaboration, Placeholder, TextAlign, Underline, Highlight, generateHTML, yXmlFragmentToProsemirrorJSON,
} from '../vendor/editor.js';
import { h, vaciar, icono, confirmar } from './ui.js';

const extensionesBase = () => [
  StarterKit.configure({ history: false }),
  Underline, Highlight, TextAlign.configure({ types: ['heading', 'paragraph'] }),
];

// Doble seguridad contra pegar (además del bloqueo general de integridad.js)
const propsAlumno = { handlePaste: () => true, handleDrop: () => true };

function barraHerramientas(getEditor) {
  const botones = [];
  const boton = (titulo, contenido, accion, activo) => {
    const b = h('button', { type: 'button', title: titulo, 'aria-label': titulo, onmousedown: (e) => e.preventDefault(), onclick: () => { const ed = getEditor(); if (ed) accion(ed.chain().focus()).run(); } }, contenido);
    botones.push([b, activo]);
    return b;
  };
  const bloque = h('select', { 'aria-label': 'Estilo de párrafo', style: { width: 'auto', minHeight: '36px', padding: '4px 8px' } },
    h('option', { value: 'p' }, 'Texto'), h('option', { value: '1' }, 'Título'), h('option', { value: '2' }, 'Subtítulo'), h('option', { value: '3' }, 'Título chico'));
  bloque.addEventListener('change', () => {
    const ed = getEditor();
    if (!ed) return;
    if (bloque.value === 'p') ed.chain().focus().setParagraph().run();
    else ed.chain().focus().setHeading({ level: Number(bloque.value) }).run();
  });
  const barra = h('div', { class: 'herramientas', role: 'toolbar', 'aria-label': 'Formato' },
    boton('Deshacer', icono('deshacer'), (c) => c.undo()),
    boton('Rehacer', icono('rehacer'), (c) => c.redo()),
    h('span', { class: 'sep' }),
    bloque,
    h('span', { class: 'sep' }),
    boton('Negrita', h('b', null, 'B'), (c) => c.toggleBold(), (ed) => ed.isActive('bold')),
    boton('Cursiva', h('i', { style: { fontFamily: 'Georgia, serif' } }, 'I'), (c) => c.toggleItalic(), (ed) => ed.isActive('italic')),
    boton('Subrayado', h('u', null, 'U'), (c) => c.toggleUnderline(), (ed) => ed.isActive('underline')),
    boton('Resaltar', h('span', { style: { background: '#fff2a8', padding: '0 4px', borderRadius: '3px' } }, 'A'), (c) => c.toggleHighlight(), (ed) => ed.isActive('highlight')),
    h('span', { class: 'sep' }),
    boton('Lista', icono('lista'), (c) => c.toggleBulletList(), (ed) => ed.isActive('bulletList')),
    boton('Lista numerada', icono('listanum'), (c) => c.toggleOrderedList(), (ed) => ed.isActive('orderedList')),
    boton('Cita', icono('cita'), (c) => c.toggleBlockquote(), (ed) => ed.isActive('blockquote')),
    h('span', { class: 'sep' }),
    boton('Alinear a la izquierda', icono('izquierda'), (c) => c.setTextAlign('left'), (ed) => ed.isActive({ textAlign: 'left' })),
    boton('Centrar', icono('centro'), (c) => c.setTextAlign('center'), (ed) => ed.isActive({ textAlign: 'center' })));
  const actualizar = () => {
    const ed = getEditor();
    if (!ed) return;
    for (const [b, activo] of botones) if (activo) b.classList.toggle('act', activo(ed));
    bloque.value = ed.isActive('heading', { level: 1 }) ? '1' : ed.isActive('heading', { level: 2 }) ? '2' : ed.isActive('heading', { level: 3 }) ? '3' : 'p';
  };
  return { barra, actualizar };
}

// ------------------------------------------------------------------ Documento
export function crearEditorDocumento({ ydoc, editable, alumno }) {
  let editor = null;
  const hoja = h('div', { class: 'hoja' + (editable ? '' : ' solo-lectura') });
  const { barra, actualizar } = barraHerramientas(() => editor);
  editor = new Editor({
    element: hoja,
    editable,
    extensions: [...extensionesBase(),
      Placeholder.configure({ placeholder: 'Empezá a escribir acá. Todo lo que escribís se guarda solo.' }),
      Collaboration.configure({ document: ydoc, field: 'documento' })],
    editorProps: {
      ...(alumno ? propsAlumno : {}),
      attributes: { spellcheck: 'true', lang: 'es', 'aria-label': 'Documento' },
    },
    onTransaction: actualizar,
  });
  const el = h('div', null, editable ? barra : null, hoja);
  return {
    el,
    contarPalabras: () => (editor.state.doc.textContent.match(/\S+/g) || []).length,
    destruir: () => editor.destroy(),
  };
}

// ------------------------------------------------------------------ Presentación
const TEMAS = [['azul', 'Azul colegio'], ['verde', 'Verde colegio'], ['claro', 'Claro'], ['noche', 'Noche']];
const PLANTILLAS = {
  titulo: '<h1>Título de la presentación</h1><p>Nombres del grupo</p>',
  texto: '<h2>Título de la diapositiva</h2><p>Escribí acá la idea principal.</p>',
  lista: '<h2>Título de la diapositiva</h2><ul><li>Primera idea</li><li>Segunda idea</li><li>Tercera idea</li></ul>',
};

export function crearEditorPresentacion({ ydoc, editable, alumno }) {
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
  const { barra, actualizar } = barraHerramientas(() => editor);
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
