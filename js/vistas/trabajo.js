// Un trabajo: editor colaborativo (documento o presentación), grupo, entrega,
// Crumb IA para el alumno y devolución para el docente.
import { sb, ok, rpc, estado, esSuperadmin } from '../sb.js';
import {
  h, vaciar, icono, campo, confirmar, cargando, toast, avisarError, fecha, nombreDe, avatar, abrirModal,
} from '../ui.js';
import { fijarContexto } from '../integridad.js';
import { abrirDocumento } from '../colab.js';
import { crearEditorDocumento, crearEditorPresentacion } from '../editor.js';
import { crearPanelCrumb } from '../crumb-chat.js';

const RE_CANVA = /^https:\/\/([a-z0-9-]+\.)*canva\.(com|link)\//i;

export async function render(main, [trabajoId]) {
  main.style.maxWidth = '1500px';
  vaciar(main, cargando('Abriendo el trabajo…'));
  const t = ok(await sb.from('crumb_trabajos')
    .select('*, tarea:crumb_tareas(*), clase:crumb_clases(id, nombre, color), miembros:crumb_trabajo_miembros(usuario:crumb_perfiles(id, nombre, apellido))')
    .eq('id', trabajoId).maybeSingle());
  if (!t) throw new Error('No encontramos este trabajo o no tenés acceso.');
  const yo = estado.perfil.id;
  const personas = t.miembros.map((m) => m.usuario).filter(Boolean);
  const soyMiembro = personas.some((p) => p.id === yo);
  const rolClase = ok(await sb.from('crumb_miembros').select('rol').eq('clase_id', t.clase.id).eq('usuario_id', yo).maybeSingle())?.rol;
  const soyDocente = rolClase === 'docente' || esSuperadmin();
  const puedeEscribir = soyMiembro && t.estado !== 'entregado';
  const esPresentacion = t.tarea.tipo === 'presentacion';
  fijarContexto(t.clase.id, t.id);

  // ---------- Barra ----------
  const guardado = h('span', { class: 'estado-guardado' });
  const palabras = h('span', { class: 'estado-guardado' });
  const avatares = h('span', { class: 'avatares' });
  let enLinea = new Set();
  const dibujarAvatares = () => vaciar(avatares, personas.map((p) => avatar(p, enLinea.has(p.id))));
  dibujarAvatares();

  const ESTADO = { borrador: ['ambar', 'En progreso'], entregado: ['verde', 'Entregado'], devuelto: ['azul', 'Devuelto'] };
  const [colorEstado, textoEstado] = ESTADO[t.estado];

  const sesion = await abrirDocumento({
    trabajoId: t.id, puedeEscribir,
    alEstado: (txt) => { guardado.textContent = txt; },
    alPresencia: (lista) => { enLinea = new Set(lista.map((x) => x.id)); dibujarAvatares(); },
  });
  const editor = esPresentacion
    ? crearEditorPresentacion({ ydoc: sesion.ydoc, editable: puedeEscribir, alumno: !soyDocente })
    : crearEditorDocumento({ ydoc: sesion.ydoc, editable: puedeEscribir, alumno: !soyDocente });

  let cuentaTimer;
  const contar = () => { clearTimeout(cuentaTimer); cuentaTimer = setTimeout(() => { palabras.textContent = `${editor.contarPalabras()} palabras`; }, 600); };
  if (!esPresentacion) { contar(); sesion.ydoc.on('update', contar); }

  const barra = h('div', { class: 'barra-trabajo' },
    h('a', { class: 'btn fantasma icono-btn', href: soyDocente ? `#/tarea/${t.tarea.id}` : `#/tarea/${t.tarea.id}`, 'aria-label': 'Volver' }, icono('atras')),
    h('div', { class: 'titulo' },
      h('b', null, t.tarea.titulo),
      h('small', null, `${t.clase.nombre} · ${personas.map(nombreDe).join(', ')}`)),
    avatares,
    h('span', { class: 'badge ' + colorEstado }, t.nota ? `${textoEstado} · ${t.nota}` : textoEstado),
    !soyDocente ? h('span', { class: 'chip-bloqueo', title: 'En Crumb no se puede copiar ni pegar' }, icono('candado'), 'Sin copiar/pegar') : null,
    esPresentacion ? null : palabras,
    guardado,
    esPresentacion ? h('button', { onclick: () => editor.presentar() }, icono('play'), 'Presentar') : null,
    soyMiembro && t.tarea.modo === 'grupal' ? h('button', { onclick: () => gestionarGrupo(t, personas) }, icono('usuarios'), 'Grupo') : null,
    soyMiembro && t.estado !== 'entregado' ? h('button', { class: 'verde', onclick: entregar }, icono('check'), 'Entregar') : null);

  async function entregar() {
    if (!await confirmar(t.tarea.modo === 'grupal'
      ? 'Se entrega el trabajo de todo el grupo y ya no se puede editar (salvo que el profe lo devuelva). ¿Entregar?'
      : 'Una vez entregado ya no se puede editar (salvo que el profe lo devuelva). ¿Entregar?', { boton: 'Entregar', titulo: 'Entregar trabajo' })) return;
    try {
      await sesion.guardarYa();
      await rpc('crumb_entregar', { p_trabajo: t.id, p_canva: null });
      toast('¡Trabajo entregado!');
      render(main, [trabajoId]);
    } catch (e) { avisarError(e); }
  }

  // ---------- Consigna, devolución y Canva ----------
  const consigna = h('details', { class: 'card', style: { padding: '12px 16px' }, open: !t.tarea.consigna ? null : (soyDocente ? null : true) },
    h('summary', { style: { cursor: 'pointer', fontWeight: 700, color: 'var(--azul)' } }, 'Consigna', t.tarea.vence_at ? ` · entrega ${fecha(t.tarea.vence_at, true)}` : ''),
    h('p', { class: 'consigna', style: { marginTop: '8px' } }, t.tarea.consigna || 'Sin consigna escrita.'));

  const devolucionAlumno = !soyDocente && t.estado === 'devuelto' && (t.devolucion || t.nota)
    ? h('div', { class: 'info', style: { marginBottom: '12px' } }, h('b', null, 'Devolución del profe'), t.nota ? ` · Nota: ${t.nota}` : '', h('p', { class: 'consigna', style: { marginTop: '4px' } }, t.devolucion || ''))
    : null;

  let canva = null;
  if (t.tarea.permite_canva && (soyMiembro || t.canva_url)) {
    const input = h('input', { type: 'url', placeholder: 'https://www.canva.com/design/…', value: t.canva_url || '', 'data-permitir-pegar': true, disabled: !puedeEscribir });
    const err = h('p', { class: 'err' });
    canva = h('div', { class: 'card', style: { marginTop: '12px' } },
      h('h3', { style: { marginBottom: '6px' } }, esPresentacion ? '¿Lo hicieron en Canva?' : 'Enlace de Canva (opcional)'),
      soyMiembro ? h('p', { class: 'muted', style: { marginBottom: '10px' } }, 'En Canva tocá Compartir → Copiar enlace y pegalo acá. Es el único lugar de Crumb donde se puede pegar, y solo acepta enlaces de canva.com.') : null,
      h('div', { class: 'acciones' },
        soyMiembro ? h('div', { style: { flex: 1, minWidth: '220px' } }, input) : null,
        soyMiembro && puedeEscribir ? h('button', { class: 'pri', onclick: async () => {
          err.textContent = '';
          const url = input.value.trim();
          if (url && !RE_CANVA.test(url)) { err.textContent = 'Tiene que ser un enlace de canva.com (empieza con https://www.canva.com/…).'; return; }
          try { await rpc('crumb_guardar_canva', { p_trabajo: t.id, p_canva: url }); t.canva_url = url; toast('Enlace guardado'); } catch (e) { avisarError(e); }
        } }, 'Guardar enlace') : null,
        t.canva_url ? h('a', { class: 'btn', href: t.canva_url, target: '_blank', rel: 'noopener noreferrer' }, icono('link'), 'Abrir en Canva') : null),
      err);
  }

  // ---------- Panel lateral ----------
  let lateral = null;
  let flotante = null;
  if (soyMiembro && !soyDocente) {
    const p = crearPanelCrumb({ claseId: t.clase.id, trabajoId: t.id, lateral: true });
    lateral = p.panel;
    flotante = p.flotante;
  } else if (soyDocente) {
    lateral = await panelDocente(t, personas, () => render(main, [trabajoId]));
  }

  vaciar(main,
    h('div', { class: 'migas' }, h('a', { href: '#/' }, 'Mis clases'), '›', h('a', { href: `#/clase/${t.clase.id}` }, t.clase.nombre), '›',
      h('a', { href: `#/tarea/${t.tarea.id}` }, t.tarea.titulo)),
    barra,
    h('div', { class: 'trabajo-layout' + (lateral ? '' : ' sin-panel') },
      h('div', null, consigna, devolucionAlumno, editor.el, canva),
      lateral),
    flotante);

  return () => {
    clearTimeout(cuentaTimer);
    sesion.ydoc.off('update', contar);
    editor.destruir();
    sesion.cerrar();
    main.style.maxWidth = '';
  };
}

async function gestionarGrupo(t, personas) {
  const integrantes = ok(await sb.rpc('crumb_integrantes', { p_clase: t.clase.id })).filter((p) => p.rol === 'alumno');
  const ids = new Set(personas.map((p) => p.id));
  const libres = integrantes.filter((p) => !ids.has(p.usuario_id));
  const lleno = personas.length >= t.tarea.max_integrantes;
  const sel = h('select', { 'aria-label': 'Compañero' }, h('option', { value: '' }, 'Elegí un compañero…'),
    libres.map((p) => h('option', { value: p.usuario_id }, nombreDe(p))));
  const err = h('p', { class: 'err' });
  const cont = h('div', null,
    h('p', { class: 'muted', style: { marginBottom: '10px' } }, `Grupo de hasta ${t.tarea.max_integrantes}. Todos pueden escribir a la vez.`),
    h('div', { class: 'lista', style: { marginBottom: '14px' } }, personas.map((p) => h('div', { class: 'fila-item' },
      avatar(p), h('span', { class: 'principal' }, h('b', null, nombreDe(p))),
      p.id !== estado.perfil.id && t.estado !== 'entregado' ? h('button', { class: 'chico peligro', onclick: async () => {
        try { await rpc('crumb_quitar_companero', { p_trabajo: t.id, p_usuario: p.id }); m.cerrar(); location.reload(); } catch (e) { err.textContent = e.message; }
      } }, 'Quitar') : null))),
    t.estado !== 'entregado' && !lleno ? h('div', { class: 'acciones' }, h('div', { style: { flex: 1, minWidth: '200px' } }, sel),
      h('button', { class: 'pri', onclick: async () => {
        if (!sel.value) return;
        try { await rpc('crumb_agregar_companero', { p_trabajo: t.id, p_usuario: sel.value }); toast('Compañero agregado'); m.cerrar(); location.reload(); } catch (e) { err.textContent = e.message; }
      } }, icono('mas'), 'Sumar')) : h('p', { class: 'muted' }, lleno ? 'El grupo está completo.' : ''),
    err,
    h('div', { class: 'acciones' }, h('button', { onclick: () => m.cerrar() }, 'Cerrar')));
  const m = abrirModal('Grupo', cont);
}

async function panelDocente(t, personas, recargar) {
  const eventos = ok(await sb.from('crumb_eventos').select('tipo, caracteres, creado_at, usuario:crumb_perfiles(nombre, apellido)')
    .eq('trabajo_id', t.id).order('creado_at', { ascending: false }).limit(50));
  const form = h('form', null,
    campo('Nota (opcional)', { name: 'nota', maxlength: 20, value: t.nota || '', placeholder: 'Ej: 8, Aprobado, MB' }),
    campo('Devolución para el alumno', { name: 'devolucion', tag: 'textarea', rows: 5, maxlength: 4000, value: t.devolucion || '' }),
    h('button', { type: 'submit', class: 'pri', style: { width: '100%' } }, icono('check'), t.estado === 'devuelto' ? 'Actualizar devolución' : 'Devolver al alumno'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    try { await rpc('crumb_devolver', { p_trabajo: t.id, p_devolucion: d.devolucion.trim(), p_nota: d.nota.trim() }); toast('Devolución enviada'); recargar(); } catch (err) { avisarError(err); }
  });
  const chats = h('div');
  return h('aside', null,
    h('div', { class: 'card franja' },
      h('h3', { style: { marginBottom: '4px' } }, 'Devolución'),
      h('p', { class: 'muted', style: { marginBottom: '12px' } }, t.entregado_at ? `Entregado ${fecha(t.entregado_at, true)}` : 'Todavía no lo entregaron. Podés mirar cómo avanza en vivo.'),
      form,
      t.estado === 'devuelto' ? h('p', { class: 'muted', style: { marginTop: '8px' } }, 'Al devolverlo, el alumno puede volver a editarlo y entregarlo.') : null),
    h('div', { class: 'card' },
      h('h3', { style: { marginBottom: '8px' } }, 'Intentos de copiar/pegar'),
      eventos.length ? h('ul', { style: { margin: 0, paddingLeft: '18px', fontSize: '.9rem' } }, eventos.map((e) =>
        h('li', null, `${fecha(e.creado_at, true)} · ${nombreDe(e.usuario)}: ${e.tipo}${e.caracteres ? ` (${e.caracteres} caracteres)` : ''}`)))
        : h('p', { class: 'muted' }, 'Ninguno.')),
    h('div', { class: 'card' },
      h('h3', { style: { marginBottom: '8px' } }, 'Ayuda de Crumb en este trabajo'),
      h('div', { class: 'acciones' }, personas.map((p) => h('button', { class: 'chico', onclick: () => {
        const { panel } = crearPanelCrumb({ claseId: t.clase.id, trabajoId: t.id, soloLectura: true, usuarioId: p.id });
        vaciar(chats, h('p', { class: 'muted', style: { margin: '10px 0 6px' } }, nombreDe(p)), panel);
      } }, icono('chat'), nombreDe(p)))),
      chats));
}
