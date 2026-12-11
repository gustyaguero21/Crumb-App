// Funciones extra del documento (tipo Google Docs): interlineado, sangría, salto de página,
// índice automático y buscar y reemplazar.
import { Extension, Node, Plugin, PluginKey, Decoration, DecorationSet } from '../vendor/editor.js';

// ------------------------------------------------------------------ Interlineado y sangría
const TIPOS_BLOQUE = ['paragraph', 'heading'];
export const Parrafo = Extension.create({
  name: 'parrafo',
  addGlobalAttributes() {
    return [{
      types: TIPOS_BLOQUE,
      attributes: {
        interlineado: {
          default: null,
          parseHTML: (el) => el.style.lineHeight || null,
          renderHTML: (a) => (a.interlineado ? { style: `line-height: ${a.interlineado}` } : {}),
        },
        sangria: {
          default: 0,
          parseHTML: (el) => Math.round((parseFloat(el.style.marginLeft) || 0) / 48),
          renderHTML: (a) => (a.sangria ? { style: `margin-left: ${a.sangria * 48}px` } : {}),
        },
        espacioAntes: {
          default: null,
          parseHTML: (el) => el.style.marginTop || null,
          renderHTML: (a) => (a.espacioAntes ? { style: `margin-top: ${a.espacioAntes}` } : {}),
        },
        espacioDespues: {
          default: null,
          parseHTML: (el) => el.style.marginBottom || null,
          renderHTML: (a) => (a.espacioDespues ? { style: `margin-bottom: ${a.espacioDespues}` } : {}),
        },
      },
    }];
  },
  addCommands() {
    const cambiar = (fn) => ({ tr, state, dispatch }) => {
      const { from, to } = state.selection;
      let cambio = false;
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (!TIPOS_BLOQUE.includes(node.type.name)) return;
        const nuevos = fn(node.attrs);
        if (nuevos) { tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...nuevos }); cambio = true; }
      });
      if (cambio && dispatch) dispatch(tr);
      return cambio;
    };
    return {
      setInterlineado: (v) => cambiar(() => ({ interlineado: v })),
      setEspacio: (antes, despues) => cambiar(() => ({ espacioAntes: antes, espacioDespues: despues })),
      aumentarSangria: () => (props) => {
        const { editor, commands } = props;
        if (editor.isActive('taskItem')) return commands.sinkListItem('taskItem');
        if (editor.isActive('listItem')) return commands.sinkListItem('listItem');
        return cambiar((a) => (a.sangria < 10 ? { sangria: (a.sangria || 0) + 1 } : null))(props);
      },
      disminuirSangria: () => (props) => {
        const { editor, commands } = props;
        if (editor.isActive('taskItem')) return commands.liftListItem('taskItem');
        if (editor.isActive('listItem')) return commands.liftListItem('listItem');
        return cambiar((a) => (a.sangria > 0 ? { sangria: a.sangria - 1 } : null))(props);
      },
    };
  },
});

// ------------------------------------------------------------------ Salto de página
export const SaltoPagina = Node.create({
  name: 'saltoPagina',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: 'div[data-salto-pagina]' }],
  renderHTML: () => ['div', { 'data-salto-pagina': '', class: 'salto-pagina' }],
  addCommands() {
    return { insertarSaltoPagina: () => ({ chain }) => chain().insertContent({ type: this.name }).createParagraphNear().run() };
  },
  addKeyboardShortcuts() {
    return { 'Mod-Enter': () => this.editor.commands.insertarSaltoPagina() };
  },
});

// ------------------------------------------------------------------ Índice automático (tabla de contenido)
export function titulosDe(doc) {
  const lista = [];
  doc.descendants((n, pos) => {
    if (n.type.name === 'heading' && n.textContent.trim()) lista.push({ nivel: n.attrs.level, texto: n.textContent.trim(), pos });
  });
  return lista;
}
export const Indice = Node.create({
  name: 'indice',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: 'div[data-indice]' }],
  renderHTML: () => ['div', { 'data-indice': '', class: 'indice' }],
  addCommands() {
    return { insertarIndice: () => ({ chain }) => chain().insertContent({ type: this.name }).createParagraphNear().run() };
  },
  addNodeView() {
    return ({ editor }) => {
      const dom = document.createElement('div');
      dom.className = 'indice';
      dom.contentEditable = 'false';
      const dibujar = () => {
        const t = titulosDe(editor.state.doc);
        dom.replaceChildren();
        const cab = document.createElement('div');
        cab.className = 'indice-titulo';
        cab.textContent = 'Índice';
        dom.append(cab);
        if (!t.length) {
          const v = document.createElement('div');
          v.className = 'indice-vacio';
          v.textContent = 'Agregá títulos (Formato → Estilos de párrafo) y aparecen acá solos.';
          dom.append(v);
        }
        for (const x of t) {
          const a = document.createElement('a');
          a.href = '#';
          a.className = 'indice-item nivel-' + x.nivel;
          a.textContent = x.texto;
          a.addEventListener('mousedown', (e) => e.preventDefault());
          a.addEventListener('click', (e) => {
            e.preventDefault();
            const nodo = editor.view.nodeDOM(x.pos);
            nodo?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
          });
          dom.append(a);
        }
      };
      let pendiente = null;
      const alCambiar = () => { clearTimeout(pendiente); pendiente = setTimeout(dibujar, 250); };
      editor.on('update', alCambiar);
      dibujar();
      return { dom, ignoreMutation: () => true, stopEvent: () => false, destroy: () => { editor.off('update', alCambiar); clearTimeout(pendiente); } };
    };
  },
});

// ------------------------------------------------------------------ Buscar y reemplazar
const claveBusqueda = new PluginKey('busqueda');
function buscarEn(doc, texto, mayus) {
  const res = [];
  if (!texto) return res;
  const q = mayus ? texto : texto.toLowerCase();
  doc.descendants((n, pos) => {
    if (!n.isText) return;
    const t = mayus ? n.text : n.text.toLowerCase();
    let i = t.indexOf(q);
    while (i >= 0) { res.push({ from: pos + i, to: pos + i + q.length }); i = t.indexOf(q, i + q.length); }
  });
  return res;
}
export const Busqueda = Extension.create({
  name: 'busqueda',
  addStorage() { return { texto: '', mayus: false, actual: 0, resultados: [] }; },
  addProseMirrorPlugins() {
    const st = this.storage;
    return [new Plugin({
      key: claveBusqueda,
      state: {
        init: () => DecorationSet.empty,
        apply: (tr, viejo) => {
          if (!tr.docChanged && !tr.getMeta(claveBusqueda)) return viejo.map(tr.mapping, tr.doc);
          st.resultados = buscarEn(tr.doc, st.texto, st.mayus);
          if (st.actual >= st.resultados.length) st.actual = 0;
          return DecorationSet.create(tr.doc, st.resultados.map((r, i) =>
            Decoration.inline(r.from, r.to, { class: i === st.actual ? 'encontrado actual' : 'encontrado' })));
        },
      },
      props: { decorations(state) { return claveBusqueda.getState(state); } },
    })];
  },
  addCommands() {
    const st = this.storage;
    const refrescar = (tr, dispatch) => { if (dispatch) dispatch(tr.setMeta(claveBusqueda, true)); return true; };
    const irA = (editor) => {
      const r = st.resultados[st.actual];
      if (!r) return;
      const dom = editor.view.domAtPos(r.from)?.node;
      (dom?.nodeType === 3 ? dom.parentElement : dom)?.scrollIntoView?.({ block: 'center' });
    };
    return {
      buscar: (texto, mayus = false) => ({ tr, dispatch, editor }) => {
        st.texto = texto; st.mayus = mayus; st.actual = 0;
        refrescar(tr, dispatch);
        setTimeout(() => irA(editor));
        return true;
      },
      buscarSiguiente: (paso = 1) => ({ tr, dispatch, editor }) => {
        if (!st.resultados.length) return false;
        st.actual = (st.actual + paso + st.resultados.length) % st.resultados.length;
        refrescar(tr, dispatch);
        setTimeout(() => irA(editor));
        return true;
      },
      reemplazar: (nuevo) => ({ tr, dispatch }) => {
        const r = st.resultados[st.actual];
        if (!r) return false;
        if (nuevo) tr.insertText(nuevo, r.from, r.to); else tr.delete(r.from, r.to);
        return refrescar(tr, dispatch);
      },
      reemplazarTodo: (nuevo) => ({ tr, dispatch }) => {
        if (!st.resultados.length) return false;
        for (const r of [...st.resultados].reverse()) { if (nuevo) tr.insertText(nuevo, r.from, r.to); else tr.delete(r.from, r.to); }
        return refrescar(tr, dispatch);
      },
      cerrarBusqueda: () => ({ tr, dispatch }) => { st.texto = ''; st.resultados = []; return refrescar(tr, dispatch); },
    };
  },
});
