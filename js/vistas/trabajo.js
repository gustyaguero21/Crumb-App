// Un trabajo: editor colaborativo (documento o presentación), grupo, entrega,
// Crumb IA para el alumno y devolución para el docente.
import { sb, ok, rpc, estado, esSuperadmin, esDirectivo } from '../sb.js';
import {
  h, vaciar, icono, campo, confirmar, cargando, toast, avisarError, fecha, nombreDe, avatar, abrirModal,
} from '../ui.js';
import { fijarContexto, registrar } from '../integridad.js';
import { abrirDocumento } from '../colab.js';
import { crearEditorDocumento, crearEditorPresentacion } from '../editor.js';
import { crearPanelCrumb } from '../crumb-chat.js';
import { crearEditorDocumentoV2 } from '../editor-doc2.js';
import { crearEditorPresentacionV2 } from '../editor-slides2.js';
import { indexarMaterial } from '../indexar.js';

const RE_CANVA = /^https:\/\/([a-z0-9-]+\.)*canva\.(com|link)\//i;

export async function render(main, [trabajoId]) {
  main.style.maxWidth = '1500px';
  vaciar(main, cargando('Abriendo el trabajo…'));
  const t = ok(await sb.from('crumb_trabajos')
    .select('*, tarea:crumb_tareas(*), clase:crumb_clases(id, nombre, color), miembros:crumb_trabajo_miembros(permiso, usuario:crumb_perfiles(id, nombre, apellido))')
    .eq('id', trabajoId).maybeSingle());
  if (!t) throw new Error('No encontramos este documento o no tenés acceso.');
  const yo = estado.perfil.id;
  const libre = !t.tarea;   // documento o presentación sin tarea
  const personas = t.miembros.map((m) => m.usuario && { ...m.usuario, permiso: m.permiso }).filter(Boolean);
  const yoMiembro = personas.find((p) => p.id === yo);
  const soyMiembro = Boolean(yoMiembro);
  const soyEditor = yoMiembro?.permiso === 'editar';
  const rolClase = ok(await sb.from('crumb_miembros').select('rol').eq('clase_id', t.clase.id).eq('usuario_id', yo).maybeSingle())?.rol;
  const soyDocente = rolClase === 'docente';   // el admin solo mira
  const puedeEscribir = soyEditor && t.estado !== 'entregado';
  const esPresentacion = (t.tarea?.tipo || t.tipo) === 'presentacion';
  const titulo = libre ? t.titulo : t.tarea.titulo;
  fijarContexto(t.clase.id, t.id);
  // ¿Este documento es material de la clase? (los alumnos lo leen; si el profe lo cambia, Crumb IA lo vuelve a leer)
  const comoMaterial = libre ? (await sb.from('crumb_materiales').select('id, tipo, documento_id, titulo').eq('documento_id', t.id).maybeSingle()).data : null;
  let cambiosPropios = false;

  // ---------- Barra ----------
  const guardado = h('span', { class: 'estado-guardado' });
  const palabras = h('span', { class: 'estado-guardado' });
  const avatares = h('span', { class: 'avatares' });
  let enLinea = new Set();
  const dibujarAvatares = () => vaciar(avatares, personas.map((p) => avatar(p, enLinea.has(p.id))));
  dibujarAvatares();

  const ESTADO = { borrador: ['ambar', 'En progreso'], entregado: ['verde', 'Entregado'], devuelto: ['azul', 'Devuelto'] };
  const [colorEstado, textoEstado] = ESTADO[t.estado];

  let editor = null;
  const sesion = await abrirDocumento({
    trabajoId: t.id, puedeEscribir,
    alEstado: (txt) => { guardado.textContent = txt; editor?.estado?.(txt); },
    alPresencia: (lista) => { enLinea = new Set(lista.map((x) => x.id)); dibujarAvatares(); },
  });
  // Documentos: editor nuevo estilo Docs (con localStorage crumb_editor_viejo=1 se abre el anterior, por si hace falta)
  let viejo = false; try { viejo = localStorage.getItem('crumb_editor_viejo') === '1'; } catch { /* nada */ }
  const docV2Solo = !esPresentacion && !viejo;
  const slidesV2 = esPresentacion && !viejo;
  const docV2 = docV2Solo || slidesV2;   // editores nuevos (dentro de un marco, con su propia barra)
  let tituloTimer;
  const opcionesV2 = {
    ydoc: sesion.ydoc, editable: puedeEscribir, trabajoId: t.id, puedeImprimir: soyDocente,
    permitePegar: soyDocente || !!t.tarea?.permite_pegar,
    titulo, puedeRenombrar: libre && puedeEscribir, yo,
    iniciales: ((estado.perfil.nombre || '?')[0] + (estado.perfil.apellido || ' ')[0]).toUpperCase(), miNombre: nombreDe(estado.perfil),
    nombres: Object.fromEntries(personas.map((p) => [p.id, p.nombre])),
    alTitulo: (nuevo) => {
      nuevo = (nuevo || '').trim().slice(0, 160);
      if (!libre || !nuevo || nuevo === t.titulo) return;
      if (tituloEl.tagName === 'INPUT') tituloEl.value = nuevo;
      clearTimeout(tituloTimer);
      tituloTimer = setTimeout(async () => {
        try {
          ok(await sb.from('crumb_trabajos').update({ titulo: nuevo }).eq('id', t.id)); t.titulo = nuevo;
          if (comoMaterial && soyDocente) await sb.from('crumb_materiales').update({ titulo: nuevo }).eq('id', comoMaterial.id);
        } catch (e) { avisarError(e); }
      }, 900);
    },
    alCompartir: soyMiembro || soyDocente ? () => compartir(t, personas, { libre, soyEditor, soyDocente }) : null,
    alBloqueo: (tipo, caracteres) => registrar(tipo === 'copiar' ? 'copiar' : 'pegar', caracteres),
  };
  editor = slidesV2 ? crearEditorPresentacionV2(opcionesV2)
    : esPresentacion ? crearEditorPresentacion({ ydoc: sesion.ydoc, editable: puedeEscribir, alumno: !soyDocente, trabajoId: t.id, puedeImprimir: soyDocente })
      : docV2Solo ? crearEditorDocumentoV2(opcionesV2)
        : crearEditorDocumento({ ydoc: sesion.ydoc, editable: puedeEscribir, alumno: !soyDocente, trabajoId: t.id, puedeImprimir: soyDocente });

  let cuentaTimer;
  const contar = () => { clearTimeout(cuentaTimer); cuentaTimer = setTimeout(() => { palabras.textContent = `${editor.contarPalabras()} palabras`; }, 600); };
  if (!esPresentacion && !docV2) { contar(); sesion.ydoc.on('update', contar); }
  const marcarCambio = (_u, origen) => { if (origen !== 'remoto') cambiosPropios = true; };
  if (comoMaterial && puedeEscribir) sesion.ydoc.on('update', marcarCambio);

  const volver = libre ? `#/clase/${t.clase.id}/documentos` : `#/tarea/${t.tarea.id}`;
  // En los documentos libres el título se cambia tocándolo
  const tituloEl = libre && puedeEscribir && !docV2
    ? h('input', { class: 'titulo-editable', value: t.titulo, maxlength: 160, 'aria-label': 'Título del documento' })
    : h('b', null, titulo);
  if (tituloEl.tagName === 'INPUT') {
    tituloEl.addEventListener('change', async () => {
      const nuevo = tituloEl.value.trim() || t.titulo;
      tituloEl.value = nuevo;
      try { ok(await sb.from('crumb_trabajos').update({ titulo: nuevo }).eq('id', t.id)); t.titulo = nuevo; toast('Título guardado'); } catch (e) { avisarError(e); }
    });
  }
  const barra = h('div', { class: 'barra-trabajo' },
    h('a', { class: 'btn fantasma icono-btn', href: volver, 'aria-label': 'Volver' }, icono('atras')),
    h('div', { class: 'titulo' },
      tituloEl,
      h('small', null, `${t.clase.nombre} · ${libre ? (esPresentacion ? 'Presentación' : 'Documento') : personas.map(nombreDe).join(', ')}`)),
    avatares,
    libre ? (comoMaterial && !soyMiembro && !soyDocente ? h('span', { class: 'badge verde' }, icono('archivo'), 'Material de la clase')
      : comoMaterial && soyEditor ? h('span', { class: 'badge verde', title: 'Los alumnos lo pueden leer y Crumb IA lo usa' }, 'Es material')
        : soyMiembro && !soyEditor ? h('span', { class: 'badge' }, icono('ojo'), 'Solo lectura') : null)
      : h('span', { class: 'badge ' + colorEstado }, t.nota ? `${textoEstado} · ${t.nota}` : textoEstado),
    !soyDocente ? (docV2 && t.tarea?.permite_pegar
      ? h('span', { class: 'chip-bloqueo permitido', title: 'Tu profe permitió copiar y pegar en esta tarea' }, icono('check'), 'Copiar/pegar permitido')
      : h('span', { class: 'chip-bloqueo', title: 'En Crumb no se puede copiar ni pegar' }, icono('candado'), 'Sin copiar/pegar')) : null,
    esPresentacion || docV2 ? null : palabras,
    docV2 ? null : guardado,
    esPresentacion && !slidesV2 ? h('button', { onclick: () => editor.presentar() }, icono('play'), 'Presentar') : null,
    !docV2 && (soyMiembro || soyDocente) ? h('button', { class: 'pri', onclick: () => compartir(t, personas, { libre, soyEditor, soyDocente }) }, icono('compartir'), 'Compartir') : null,
    !libre && soyEditor && t.estado !== 'entregado' ? h('button', { class: 'verde', onclick: entregar }, icono('check'), 'Entregar') : null);

  async function entregar() {
    if (!await confirmar(t.tarea.modo === 'grupal'
      ? 'Se entrega el trabajo de todo el grupo y ya no se puede editar (salvo que el profe lo devuelva). ¿Entregar?'
      : 'Una vez entregado ya no se puede editar (salvo que el profe lo devuelva). ¿Entregar?', { boton: 'Entregar', titulo: 'Entregar trabajo' })) return;
    try {
      editor.guardarYa?.();
      await sesion.guardarYa();
      await rpc('crumb_entregar', { p_trabajo: t.id, p_canva: null });
      toast('¡Trabajo entregado!');
      render(main, [trabajoId]);
    } catch (e) { avisarError(e); }
  }

  // ---------- Consigna, devolución y Canva ----------
  const consigna = libre ? null : h('details', { class: 'card', style: { padding: '12px 16px' }, open: !t.tarea.consigna ? null : (soyDocente || (docV2 && window.innerWidth <= 860) ? null : true) },
    h('summary', { style: { cursor: 'pointer', fontWeight: 700, color: 'var(--azul)' } }, 'Consigna', t.tarea.vence_at ? ` · entrega ${fecha(t.tarea.vence_at, true)}` : ''),
    h('p', { class: 'consigna', style: { marginTop: '8px' } }, t.tarea.consigna || 'Sin consigna escrita.'));

  const devolucionAlumno = !soyDocente && t.estado === 'devuelto' && (t.devolucion || t.nota)
    ? h('div', { class: 'info', style: { marginBottom: '12px' } }, h('b', null, 'Devolución del profe'), t.nota ? ` · Nota: ${t.nota}` : '', h('p', { class: 'consigna', style: { marginTop: '4px' } }, t.devolucion || ''))
    : null;

  let canva = null;
  if (!libre && t.tarea.permite_canva && (soyMiembro || t.canva_url)) {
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
  } else if (soyDocente && !libre) {
    lateral = await panelDocente(t, personas, () => render(main, [trabajoId]));
  }

  // Panel lateral (Crumb IA / corrección) que se puede ocultar para escribir a pantalla completa
  let panelOculto = false;
  try { panelOculto = localStorage.getItem('crumb_panel_oculto') === '1'; } catch { /* nada */ }
  const layout = h('div', { class: 'trabajo-layout' + (lateral && !panelOculto ? '' : ' sin-panel') });
  if (lateral) {
    const txt = soyDocente ? 'Corrección' : 'Crumb IA';
    const btnPanel = h('button', { class: 'btn-panel' + (panelOculto ? '' : ' act'), title: `Mostrar u ocultar ${txt}`, onclick: () => {
      panelOculto = !panelOculto;
      layout.classList.toggle('sin-panel', panelOculto);
      btnPanel.classList.toggle('act', !panelOculto);
      try { localStorage.setItem('crumb_panel_oculto', panelOculto ? '1' : '0'); } catch { /* nada */ }
    } }, icono(soyDocente ? 'check' : 'chispa'), h('span', null, txt));
    barra.insertBefore(btnPanel, barra.lastChild);
  }
  if (docV2) document.body.classList.add('con-doc-v2');
  vaciar(main,
    h('div', { class: 'migas' }, h('a', { href: '#/' }, esSuperadmin() || esDirectivo() ? 'Clases' : 'Mis clases'), '›', h('a', { href: `#/clase/${t.clase.id}` }, t.clase.nombre), '›',
      h('a', { href: volver }, libre ? 'Documentos' : t.tarea.titulo)),
    barra,
    layout);
  vaciar(layout,
      h('div', { class: 'trabajo-principal' }, consigna, devolucionAlumno, editor.el, canva),
      lateral);
  if (flotante) main.append(flotante);

  return () => {
    clearTimeout(cuentaTimer);
    clearTimeout(tituloTimer);
    document.body.classList.remove('con-doc-v2');
    if (comoMaterial && cambiosPropios) {
      // Crumb IA vuelve a leer el documento con los cambios (cuando ya se guardó todo)
      editor.guardarYa?.();
      sesion.guardarYa().then(() => indexarMaterial(comoMaterial)).catch((e) => console.warn('No se volvió a leer el material', e.message));
    }
    sesion.ydoc.off('update', marcarCambio);
    sesion.ydoc.off('update', contar);
    editor.destruir();
    sesion.cerrar();
    main.style.maxWidth = '';
  };
}

// ---------- Compartir (documentos libres: editar/ver · tareas en grupo: sumar compañeros) ----------
async function compartir(t, personas, { libre, soyEditor, soyDocente }) {
  const yo = estado.perfil.id;
  const integrantes = ok(await sb.rpc('crumb_integrantes', { p_clase: t.clase.id }));
  const ids = new Set(personas.map((p) => p.id));
  const err = h('p', { class: 'err' });
  const recargar = () => { m.cerrar(); location.reload(); };
  const puedeGestionar = libre ? (soyEditor || soyDocente) : soyEditor && t.estado !== 'entregado';
  let cuerpo;

  if (!libre && t.tarea.modo !== 'grupal') {
    cuerpo = h('p', null, 'Esta tarea es individual: la ven solo vos y tu profe. Si querés trabajar con compañeros, creá un documento en la pestaña ', h('b', null, 'Documentos'), ' de la clase y compartilo.');
  } else {
    const candidatos = integrantes.filter((p) => !ids.has(p.usuario_id) && (libre || p.rol === 'alumno'));
    const lleno = !libre && personas.length >= t.tarea.max_integrantes;
    const sel = h('select', { 'aria-label': 'Persona' }, h('option', { value: '' }, libre ? 'Elegí a alguien de la clase…' : 'Elegí un compañero…'),
      candidatos.map((p) => h('option', { value: p.usuario_id }, nombreDe(p) + (p.rol === 'docente' ? ' (docente)' : ''))));
    const permiso = h('select', { 'aria-label': 'Permiso', style: { width: 'auto' } },
      h('option', { value: 'editar' }, 'Puede editar'), h('option', { value: 'ver' }, 'Puede ver'));
    const fila = (p) => {
      const esCreador = p.id === t.creado_por;
      let control = h('span', { class: 'muted' }, esCreador ? 'Creador' : p.permiso === 'ver' ? 'Puede ver' : 'Puede editar');
      if (libre && puedeGestionar && !esCreador) {
        control = h('select', { style: { width: 'auto', minHeight: '34px', padding: '3px 6px' }, 'aria-label': 'Permiso' },
          h('option', { value: 'editar', selected: p.permiso === 'editar' }, 'Puede editar'),
          h('option', { value: 'ver', selected: p.permiso === 'ver' }, 'Puede ver'));
        control.addEventListener('change', async () => {
          try { await rpc('crumb_compartir', { p_trabajo: t.id, p_usuario: p.id, p_permiso: control.value }); toast('Permiso actualizado'); } catch (e) { err.textContent = e.message; }
        });
      }
      const quitar = !esCreador && (libre ? (puedeGestionar || p.id === yo) : (puedeGestionar && p.id !== yo))
        ? h('button', { class: 'chico peligro', onclick: async () => {
          try {
            await rpc(libre ? 'crumb_quitar_acceso' : 'crumb_quitar_companero', { p_trabajo: t.id, p_usuario: p.id });
            if (p.id === yo) { m.cerrar(); location.hash = `#/clase/${t.clase.id}/documentos`; } else recargar();
          } catch (e) { err.textContent = e.message; }
        } }, p.id === yo ? 'Salir' : 'Quitar') : null;
      return h('div', { class: 'fila-item' }, avatar(p), h('span', { class: 'principal' }, h('b', null, nombreDe(p) + (p.id === yo ? ' (vos)' : ''))), control, quitar);
    };
    cuerpo = h('div', null,
      h('p', { class: 'muted', style: { marginBottom: '10px' } }, libre
        ? 'Compartilo con personas de la clase. Con "Puede editar" escriben a la vez con vos; con "Puede ver" solo lo leen. Tu profe siempre puede verlo.'
        : `Grupo de hasta ${t.tarea.max_integrantes}. Todos pueden escribir a la vez.`),
      h('div', { class: 'lista', style: { marginBottom: '14px' } }, personas.map(fila)),
      puedeGestionar && !lleno && candidatos.length ? h('div', { class: 'acciones' },
        h('div', { style: { flex: 1, minWidth: '200px' } }, sel), libre ? permiso : null,
        h('button', { class: 'pri', onclick: async () => {
          if (!sel.value) return;
          try {
            if (libre) await rpc('crumb_compartir', { p_trabajo: t.id, p_usuario: sel.value, p_permiso: permiso.value });
            else await rpc('crumb_agregar_companero', { p_trabajo: t.id, p_usuario: sel.value });
            toast(libre ? 'Compartido' : 'Compañero agregado'); recargar();
          } catch (e) { err.textContent = e.message; }
        } }, icono('compartir'), libre ? 'Compartir' : 'Sumar al grupo'))
        : h('p', { class: 'muted' }, lleno ? 'El grupo está completo.' : !puedeGestionar ? 'Solo quien puede editar lo comparte.' : candidatos.length ? '' : 'Ya está compartido con toda la clase.'));
  }
  const cont = h('div', null, cuerpo, err, h('div', { class: 'acciones', style: { marginTop: '10px' } }, h('button', { onclick: () => m.cerrar() }, 'Listo')));
  const m = abrirModal(libre ? `Compartir "${t.titulo}"` : 'Compartir con tu grupo', cont, { ancho: 560 });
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
