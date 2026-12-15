// Página de una clase: tareas, material, alumnos, Crumb IA, integridad y ajustes.
import { sb, ok, rpc, estado, esAlumno, esSuperadmin, todas, esDirectivo } from '../sb.js';
import {
  h, vaciar, icono, campo, casilla, formularioModal, confirmar, cargando, vacio, toast, avisarError,
  fecha, nombreDe, avatar, codigoLindo, tamano, copiarTexto,
} from '../ui.js';
import { crearPanelCrumb } from '../crumb-chat.js';
import { fijarContexto } from '../integridad.js';
import { BUCKET, indexarMaterial, sePuedeIndexar, subirMaterial } from '../indexar.js';
import { COLORES_CLASE } from './inicio.js';
import { muro } from './muro.js';

const PESTANAS_DOCENTE = [
  ['muro', 'Muro', 'chat'], ['tareas', 'Tareas', 'tarea'], ['documentos', 'Documentos', 'documento'], ['material', 'Material', 'archivo'], ['alumnos', 'Alumnos', 'usuarios'],
  ['crumb', 'Crumb IA', 'chispa'], ['integridad', 'Integridad', 'escudo'], ['ajustes', 'Ajustes', 'ajustes'],
];
const yaIntentados = new Set();
const PESTANAS_DIRECTIVO = [['muro', 'Muro', 'chat'], ['tareas', 'Tareas', 'tarea'], ['material', 'Material', 'archivo'], ['alumnos', 'Alumnos', 'usuarios']];
const PESTANAS_ALUMNO = [['muro', 'Muro', 'chat'], ['tareas', 'Tareas', 'tarea'], ['documentos', 'Documentos', 'documento'], ['material', 'Material', 'archivo'], ['crumb', 'Crumb IA', 'chispa']];

export async function render(main, [claseId, pestana = 'muro']) {
  vaciar(main, cargando());
  const clase = ok(await sb.from('crumb_clases').select('*').eq('id', claseId).maybeSingle());
  if (!clase) throw new Error('No encontramos esta clase o no sos parte de ella.');
  const miembro = ok(await sb.from('crumb_miembros').select('rol').eq('clase_id', claseId).eq('usuario_id', estado.perfil.id).maybeSingle());
  const soyDocente = miembro?.rol === 'docente';
  const soloLectura = !soyDocente && (esDirectivo() || esSuperadmin());   // directivo o admin: solo mirar
  const pestanas = soyDocente ? PESTANAS_DOCENTE : soloLectura ? PESTANAS_DIRECTIVO : PESTANAS_ALUMNO;
  if (!pestanas.some(([p]) => p === pestana)) pestana = 'muro';
  fijarContexto(claseId, null);

  const contenido = h('div');
  vaciar(main,
    h('div', { class: 'migas' }, h('a', { href: '#/' }, soloLectura ? 'Clases' : 'Mis clases'), '›', h('span', null, clase.nombre)),
    h('div', { class: 'card', style: { borderTop: `5px solid ${clase.color}`, padding: '16px 18px' } },
      h('div', { class: 'encabezado', style: { marginBottom: 0 } },
        h('div', { class: 'titulos' },
          h('h1', null, clase.nombre),
          h('p', null, [clase.curso, clase.archivada ? 'Archivada' : null].filter(Boolean).join(' · ') || ' '),
          clase.descripcion ? h('p', { style: { marginTop: '6px', color: 'var(--texto)' } }, clase.descripcion) : null),
        soyDocente ? h('div', { class: 'codigo-box' },
          h('div', null, h('small', null, 'Código de la clase'), h('span', { class: 'codigo' }, codigoLindo(clase.codigo))),
          h('button', { class: 'chico', onclick: () => copiarTexto(codigoLindo(clase.codigo)) }, icono('copiar'), 'Copiar')) : null)),
    h('nav', { class: 'tabs', 'aria-label': 'Secciones de la clase' },
      pestanas.map(([id, texto, ic]) => h('a', { href: `#/clase/${claseId}/${id}`, class: id === pestana ? 'act' : null }, icono(ic), texto))),
    contenido);

  const vistas = { muro, tareas, documentos, material, alumnos, crumb, integridad, ajustes };
  return vistas[pestana](contenido, { clase, soyDocente, soloLectura });
}

// ---------------------------------------------------------------- Tareas
async function tareas(cont, { clase, soyDocente, soloLectura }) {
  vaciar(cont, cargando());
  const lista = ok(await sb.from('crumb_tareas').select('*').eq('clase_id', clase.id)
    .order('vence_at', { ascending: true, nullsFirst: false }).order('creado_at', { ascending: false }));

  let porTarea = {};
  const verConteos = soyDocente || soloLectura;
  if (verConteos) {
    const trabajos = await todas(() => sb.from('crumb_trabajos').select('tarea_id, estado').eq('clase_id', clase.id));
    for (const t of trabajos) {
      porTarea[t.tarea_id] ??= { total: 0, entregados: 0 };
      porTarea[t.tarea_id].total++;
      if (t.estado !== 'borrador') porTarea[t.tarea_id].entregados++;
    }
  } else {
    const mios = ok(await sb.from('crumb_trabajo_miembros').select('tarea_id, trabajo:crumb_trabajos(estado, nota)').eq('usuario_id', estado.perfil.id));
    porTarea = Object.fromEntries(mios.map((m) => [m.tarea_id, m.trabajo]));
  }

  const fila = (t) => {
    const vencida = t.vence_at && new Date(t.vence_at) < new Date();
    let derecha;
    if (verConteos) {
      const c = porTarea[t.id] || { entregados: 0 };
      derecha = h('span', { class: 'badge azul' }, `${c.entregados} entregado${c.entregados === 1 ? '' : 's'}`);
    } else {
      const mio = porTarea[t.id];
      derecha = !mio ? h('span', { class: vencida ? 'badge rojo' : 'badge ambar' }, vencida ? 'Vencida' : 'Sin empezar')
        : mio.estado === 'entregado' ? h('span', { class: 'badge verde' }, 'Entregado')
        : mio.estado === 'devuelto' ? h('span', { class: 'badge azul' }, mio.nota ? `Devuelto · ${mio.nota}` : 'Devuelto')
        : h('span', { class: 'badge ambar' }, 'En progreso');
    }
    return h('a', { class: 'fila-item', href: `#/tarea/${t.id}` },
      h('span', { class: 'tipo-icono' + (t.tipo === 'presentacion' ? ' verde' : '') }, icono(t.tipo === 'presentacion' ? 'presentacion' : 'documento')),
      h('span', { class: 'principal' },
        h('b', null, t.titulo),
        h('small', null, [t.tipo === 'presentacion' ? 'Presentación' : 'Documento', t.modo === 'grupal' ? `en grupo (hasta ${t.max_integrantes})` : 'individual',
          t.vence_at ? `vence ${fecha(t.vence_at, true)}` : null].filter(Boolean).join(' · '))),
      derecha);
  };

  vaciar(cont,
    soyDocente ? h('div', { class: 'acciones', style: { marginBottom: '12px' } },
      h('button', { class: 'pri', onclick: () => editarTarea(clase).then((ok_) => ok_ && tareas(cont, { clase, soyDocente })) }, icono('mas'), 'Nueva tarea')) : null,
    lista.length ? h('div', { class: 'lista' }, lista.map(fila))
      : h('div', { class: 'card' }, vacio('tarea', soyDocente ? 'Todavía no hay tareas. Creá la primera.' : 'Tu profe todavía no publicó tareas.')));
}

export async function editarTarea(clase, tarea = null) {
  const aFecha = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  // Material de la clase (pestaña Material) para elegir en la tarea, e indicaciones para Crumb IA
  const [materiales, vinculos, ia, misDocs] = await Promise.all([
    sb.from('crumb_materiales').select('id, titulo, tipo, storage_path, documento_id, estado_ia').eq('clase_id', clase.id).is('tarea_id', null).order('creado_at', { ascending: false }).then(ok),
    tarea ? sb.from('crumb_tarea_materiales').select('material_id').eq('tarea_id', tarea.id).then(ok) : [],
    tarea ? sb.from('crumb_tareas_ia').select('instrucciones, usar_ia').eq('tarea_id', tarea.id).maybeSingle().then(ok) : null,
    // Documentos que hizo el profe en la clase (pestaña Documentos): también se pueden elegir como material
    sb.from('crumb_trabajos').select('id, titulo').eq('clase_id', clase.id).is('tarea_id', null).eq('tipo', 'documento')
      .eq('creado_por', estado.perfil.id).order('actualizado_at', { ascending: false }).then(ok).catch(() => []),
  ]);
  const yaSonMaterial = new Set(materiales.map((m) => m.documento_id).filter(Boolean));
  const docsNuevos = misDocs.filter((d) => !yaSonMaterial.has(d.id));
  const elegidosAntes = new Set(vinculos.map((v) => v.material_id));
  const ext = (m) => (m.tipo === 'link' ? 'LINK' : m.tipo === 'documento' ? 'DOC' : (m.storage_path?.split('.').pop() || '').slice(0, 4).toUpperCase());
  const ESTADO_IA = { listo: 'Crumb lo leyó', pendiente: 'Crumb: pendiente', procesando: 'Crumb: leyendo', error: 'Crumb no lo pudo leer', no_aplica: 'Crumb no lo lee' };
  const listaMat = materiales.length || docsNuevos.length
    ? h('div', { class: 'elegir-material' }, materiales.map((m) => h('label', { class: 'material-opcion' },
      h('input', { type: 'checkbox', name: 'mat_' + m.id, checked: elegidosAntes.has(m.id) }),
      h('span', { class: 'tipo-icono chico' + (m.tipo === 'documento' ? ' doc' : '') }, ext(m) || icono('archivo')),
      h('span', { class: 'principal' }, h('b', null, m.titulo), h('small', null, (m.tipo === 'documento' ? 'Tu documento · ' : '') + (ESTADO_IA[m.estado_ia] || ''))))),
    docsNuevos.map((d) => h('label', { class: 'material-opcion' },
      h('input', { type: 'checkbox', name: 'doc_' + d.id }),
      h('span', { class: 'tipo-icono chico doc' }, 'DOC'),
      h('span', { class: 'principal' }, h('b', null, d.titulo), h('small', null, 'Tu documento de Crumb')))))
    : h('div', { class: 'aviso' }, 'No hay material subido en esta clase. Subilo primero en la pestaña "Material" y después elegilo acá.');
  const conMaterial = elegidosAntes.size > 0 || !!ia?.instrucciones;
  const caja = h('div', { class: 'tarea-ia' + (conMaterial ? '' : ' oculto') },
    h('p', { class: 'muted', style: { margin: '0 0 8px' } }, 'Elegí el material de la clase que va con esta tarea. Los alumnos lo ven en la tarea.'),
    listaMat,
    materiales.length || docsNuevos.length ? casilla('Que Crumb IA use este material para explicarles el tema (sin hacerles la tarea)', { name: 'usar_ia', checked: ia ? ia.usar_ia !== false : true }) : null,
    campo('Indicaciones para Crumb IA (opcional; solo las lee Crumb, los alumnos no las ven)', { name: 'instrucciones', tag: 'textarea', rows: 3, maxlength: 6000, value: ia?.instrucciones || '',
      placeholder: 'Ej.: Explicales con ejemplos de la vida diaria. Que se guíen con el capítulo 3. No les des las fechas: que las busquen.' }));
  const tilde = casilla('Usar material de la clase en esta tarea', { name: 'con_material', checked: conMaterial,
    onchange: (e) => caja.classList.toggle('oculto', !e.target.checked) });

  return formularioModal(tarea ? 'Editar tarea' : 'Nueva tarea', (f) => {
    f.append(
      campo('Título', { name: 'titulo', required: true, maxlength: 160, value: tarea?.titulo || '' }),
      campo('Consigna', { name: 'consigna', tag: 'textarea', rows: 6, maxlength: 4000, value: tarea?.consigna || '', placeholder: 'Qué tienen que hacer, cómo se evalúa, qué material usar…' }),
      h('div', { class: 'dos-campos' },
        tarea ? null : campo('Tipo de trabajo', { name: 'tipo', tag: 'select', opciones: [['documento', 'Documento'], ['presentacion', 'Presentación']] }),
        campo('Modalidad', { name: 'modo', tag: 'select', value: tarea?.modo || 'individual', opciones: [['individual', 'Individual'], ['grupal', 'En grupo']] }),
        campo('Máximo por grupo', { name: 'max_integrantes', type: 'number', min: 1, max: 10, value: tarea?.max_integrantes || 4 }),
        campo('Fecha de entrega (opcional)', { name: 'vence_at', type: 'datetime-local', value: aFecha(tarea?.vence_at) })),
      casilla('Permitir entregar con un enlace de Canva', { name: 'permite_canva', checked: tarea ? tarea.permite_canva : true }),
      casilla('Permitir copiar y pegar texto en esta tarea (si no, queda bloqueado y se registra cada intento)', { name: 'permite_pegar', checked: !!tarea?.permite_pegar }),
      tilde, caja);
  }, async (d) => {
    const datos = {
      titulo: d.titulo.trim(), consigna: d.consigna.trim(), modo: d.modo,
      max_integrantes: Math.max(1, Math.min(10, parseInt(d.max_integrantes, 10) || 1)),
      permite_canva: d.permite_canva === 'on',
      // Solo se manda si se usa, así crear tareas sigue andando aunque falte correr permite_pegar.sql
      ...(d.permite_pegar === 'on' || tarea?.permite_pegar ? { permite_pegar: d.permite_pegar === 'on' } : {}),
      vence_at: d.vence_at ? new Date(d.vence_at).toISOString() : null,
    };
    let tareaId = tarea?.id;
    if (tarea) ok(await sb.from('crumb_tareas').update(datos).eq('id', tarea.id));
    else tareaId = ok(await sb.from('crumb_tareas').insert({ ...datos, tipo: d.tipo, clase_id: clase.id, creado_por: estado.perfil.id }).select('id').single()).id;

    try {
      await guardarMaterialTarea(tareaId, d);
    } catch (e) {
      // Si falla al guardar el material de una tarea NUEVA, se deshace la tarea para que no quede repetida al reintentar
      if (!tarea) await sb.from('crumb_tareas').delete().eq('id', tareaId);
      throw e;
    }
    toast(tarea ? 'Tarea actualizada' : 'Tarea publicada');
    return true;
  }, { textoBoton: tarea ? 'Guardar' : 'Publicar tarea', ancho: 640 });

  async function guardarMaterialTarea(tareaId, d) {
    // Material elegido e indicaciones para Crumb IA
    const usar = d.con_material === 'on';
    const elegidos = new Set(usar ? materiales.filter((m) => d['mat_' + m.id] === 'on').map((m) => m.id) : []);
    // Documentos del profe elegidos por primera vez: pasan a ser material de la clase y Crumb los lee
    for (const doc of usar ? docsNuevos.filter((x) => d['doc_' + x.id] === 'on') : []) {
      const m = ok(await sb.from('crumb_materiales').insert({
        clase_id: clase.id, titulo: doc.titulo.slice(0, 160), tipo: 'documento', documento_id: doc.id,
        usar_en_ia: true, estado_ia: 'pendiente', subido_por: estado.perfil.id,
      }).select('*').single());
      elegidos.add(m.id);
      indexarMaterial(m).catch((e) => toast(`Crumb no pudo leer "${m.titulo}": ${e.message}`, true));
    }
    const sacar = [...elegidosAntes].filter((id) => !elegidos.has(id));
    const poner = [...elegidos].filter((id) => !elegidosAntes.has(id));
    if (sacar.length) ok(await sb.from('crumb_tarea_materiales').delete().eq('tarea_id', tareaId).in('material_id', sacar));
    if (poner.length) ok(await sb.from('crumb_tarea_materiales').insert(poner.map((material_id) => ({ tarea_id: tareaId, material_id }))));
    const instrucciones = usar ? (d.instrucciones || '').trim() : '';
    if (ia || instrucciones || elegidos.size) {
      ok(await sb.from('crumb_tareas_ia').upsert({ tarea_id: tareaId, instrucciones, usar_ia: usar && (d.usar_ia === 'on' || !(materiales.length || docsNuevos.length)), actualizado_at: new Date().toISOString() }));
    }
  }
}

// ---------------------------------------------------------------- Documentos libres
async function documentos(cont, { clase, soyDocente }) {
  vaciar(cont, cargando());
  const yo = estado.perfil.id;
  const lista = ok(await sb.from('crumb_trabajos')
    .select('id, titulo, tipo, creado_por, actualizado_at, creado_at, creador:crumb_perfiles!crumb_trabajos_creado_por_fkey(id, nombre, apellido), miembros:crumb_trabajo_miembros(usuario_id, permiso)')
    .eq('clase_id', clase.id).is('tarea_id', null).order('actualizado_at', { ascending: false }));
  const recargar = () => documentos(cont, { clase, soyDocente });

  const nuevo = async (tipo) => {
    const id = await formularioModal(tipo === 'documento' ? 'Nuevo documento' : 'Nueva presentación', (f) => f.append(
      campo('Título', { name: 'titulo', maxlength: 160, placeholder: tipo === 'documento' ? 'Ej: Apuntes de la Unidad 2' : 'Ej: La Primera Junta' })),
    (d) => rpc('crumb_crear_documento', { p_clase: clase.id, p_titulo: d.titulo, p_tipo: tipo }), { textoBoton: 'Crear' });
    if (id) location.hash = `#/trabajo/${id}`;
  };

  const fila = (d) => {
    const mio = d.creado_por === yo;
    const yoM = d.miembros.find((m) => m.usuario_id === yo);
    const otros = d.miembros.filter((m) => m.usuario_id !== d.creado_por).length;
    const etiqueta = mio ? null : yoM ? h('span', { class: 'badge ' + (yoM.permiso === 'ver' ? '' : 'azul') }, yoM.permiso === 'ver' ? 'Solo lectura' : 'Editás')
      : h('span', { class: 'badge' + (soyDocente ? '' : ' verde') }, soyDocente ? 'Supervisión' : 'Material');
    return h('div', { class: 'fila-item' },
      h('span', { class: 'tipo-icono' + (d.tipo === 'presentacion' ? ' verde' : '') }, icono(d.tipo === 'presentacion' ? 'presentacion' : 'documento')),
      h('a', { class: 'principal', href: `#/trabajo/${d.id}`, style: { color: 'inherit', textDecoration: 'none' } },
        h('b', null, d.titulo),
        h('small', null, [mio ? 'Tuyo' : `De ${nombreDe(d.creador)}`, otros ? `compartido con ${otros}` : 'sin compartir', `editado ${fecha(d.actualizado_at, true)}`].join(' · '))),
      etiqueta,
      mio || soyDocente ? h('button', { class: 'chico icono-btn peligro', title: 'Borrar', 'aria-label': 'Borrar', onclick: async () => {
        if (!await confirmar(`¿Borrar "${d.titulo}"? Se borra para todos con quienes está compartido.`, { peligro: true, boton: 'Borrar' })) return;
        try { await rpc('crumb_borrar_documento', { p_trabajo: d.id }); toast('Borrado'); recargar(); } catch (e) { avisarError(e); }
      } }, icono('papelera')) : null);
  };

  const mios = lista.filter((d) => d.creado_por === yo);
  const compartidos = lista.filter((d) => d.creado_por !== yo && d.miembros.some((m) => m.usuario_id === yo));
  const resto = lista.filter((d) => d.creado_por !== yo && !d.miembros.some((m) => m.usuario_id === yo));
  const seccion = (t, l, vacioTxt) => h('div', { class: 'card' }, h('h2', { style: { marginBottom: '12px' } }, `${t} (${l.length})`),
    l.length ? h('div', { class: 'lista' }, l.map(fila)) : h('p', { class: 'muted' }, vacioTxt));

  vaciar(cont,
    h('div', { class: 'card franja' },
      h('div', { class: 'encabezado', style: { marginBottom: 0 } },
        h('div', { class: 'titulos' }, h('h2', null, 'Documentos y presentaciones'),
          h('p', null, soyDocente ? 'Creá documentos para la clase o revisá los de tus alumnos.' : 'Creá un documento o una presentación y compartilo con tus compañeros para trabajar juntos. Tu profe puede verlos.')),
        h('div', { class: 'acciones' },
          h('button', { class: 'pri', onclick: () => nuevo('documento') }, icono('documento'), 'Nuevo documento'),
          h('button', { onclick: () => nuevo('presentacion') }, icono('presentacion'), 'Nueva presentación')))),
    seccion('Míos', mios, 'Todavía no creaste ninguno.'),
    seccion('Compartidos conmigo', compartidos, 'Nadie te compartió nada todavía.'),
    soyDocente && resto.length ? seccion('De los alumnos', resto, '') : null);
}

// ---------------------------------------------------------------- Material
async function material(cont, { clase, soyDocente }) {
  vaciar(cont, cargando());
  const lista = ok(await sb.from('crumb_materiales').select('*').eq('clase_id', clase.id).is('tarea_id', null).order('creado_at', { ascending: false }));
  const archivoInput = h('input', { type: 'file', multiple: true, class: 'oculto' });
  archivoInput.addEventListener('change', () => subir([...archivoInput.files]));

  const recargar = () => material(cont, { clase, soyDocente });

  const ESTADOS = {
    pendiente: ['ambar', 'Crumb: pendiente'], procesando: ['azul', 'Crumb: leyendo…'], listo: ['verde', 'Crumb lo usa'],
    error: ['rojo', 'Crumb: error'], no_aplica: ['', 'Crumb no lo lee'],
  };

  async function abrir(m) {
    if (m.tipo === 'link') { window.open(m.url, '_blank', 'noopener'); return; }
    if (m.tipo === 'documento') { location.hash = `#/trabajo/${m.documento_id}`; return; }
    location.hash = `#/material/${m.id}`;
  }

  async function agregarDocumento() {
    const yaEstan = new Set(lista.map((m) => m.documento_id).filter(Boolean));
    const docs = ok(await sb.from('crumb_trabajos').select('id, titulo').eq('clase_id', clase.id).is('tarea_id', null).eq('tipo', 'documento')
      .eq('creado_por', estado.perfil.id).order('actualizado_at', { ascending: false })).filter((d) => !yaEstan.has(d.id));
    if (!docs.length) { toast('No tenés documentos nuevos en esta clase. Crealos en la pestaña Documentos.', true); return; }
    let creado = null;
    const r = await formularioModal('Usar un documento como material', (f) => f.append(
      h('p', { class: 'muted', style: { margin: '0 0 10px' } }, 'Los alumnos lo pueden leer (no editar) y Crumb IA lo usa para explicarles. Si después lo cambiás, Crumb lo vuelve a leer.'),
      campo('Documento', { name: 'doc', tag: 'select', opciones: docs.map((d) => [d.id, d.titulo]) })),
    async (d) => {
      const doc = docs.find((x) => x.id === d.doc);
      creado = ok(await sb.from('crumb_materiales').insert({
        clase_id: clase.id, titulo: doc.titulo.slice(0, 160), tipo: 'documento', documento_id: doc.id,
        usar_en_ia: true, estado_ia: 'pendiente', subido_por: estado.perfil.id,
      }).select('*').single());
      return true;
    }, { textoBoton: 'Agregar' });
    if (r && creado) { yaIntentados.add(creado.id); procesar(creado).then(recargar); recargar(); }
  }

  async function procesar(m, archivo) {
    try {
      const r = await indexarMaterial(m, archivo);
      if (r?.estado === 'listo') toast(`"${m.titulo}" listo para Crumb (${r.fragmentos} partes)`);
    } catch (e) { toast(`Crumb no pudo leer "${m.titulo}": ${e.message}`, true); }
  }

  async function subir(archivos) {
    if (!archivos.length) return;
    for (const a of archivos) {
      toast(`Subiendo "${a.name}"…`);
      try {
        const { material: m, lectura } = await subirMaterial({ claseId: clase.id, archivo: a, perfilId: estado.perfil.id });
        if (m.estado_ia === 'pendiente') {
          yaIntentados.add(m.id);
          lectura.then((r) => { if (r?.estado === 'listo') toast(`"${m.titulo}" listo para Crumb (${r.fragmentos} partes)`); })
            .catch((e) => toast(`Crumb no pudo leer "${m.titulo}": ${e.message}`, true)).then(recargar);
        }
      } catch (e) { avisarError(e); }
    }
    archivoInput.value = '';
    recargar();
  }

  async function agregarLink() {
    const r = await formularioModal('Agregar enlace', (f) => f.append(
      campo('Título', { name: 'titulo', required: true, maxlength: 160 }),
      campo('Dirección (https://…)', { name: 'url', type: 'url', required: true, pattern: 'https://.*' })),
    async (d) => ok(await sb.from('crumb_materiales').insert({
      clase_id: clase.id, titulo: d.titulo.trim(), tipo: 'link', url: d.url.trim(), usar_en_ia: false, estado_ia: 'no_aplica', subido_por: estado.perfil.id,
    })), { textoBoton: 'Agregar' });
    if (r) recargar();
  }

  const fila = (m) => {
    const [color, texto] = ESTADOS[m.estado_ia] || ESTADOS.pendiente;
    const ext = m.tipo === 'link' ? 'LINK' : m.tipo === 'documento' ? 'DOC' : (m.storage_path?.split('.').pop() || '').slice(0, 4).toUpperCase();
    const leible = m.tipo === 'archivo' || m.tipo === 'documento';
    return h('div', { class: 'fila-item' },
      h('span', { class: 'tipo-icono' + (m.tipo === 'documento' ? ' doc' : '') }, ext || icono('archivo')),
      h('button', { class: 'principal fantasma', style: { textAlign: 'left', display: 'block', padding: 0, minHeight: 0 }, onclick: () => abrir(m) },
        h('b', null, m.titulo), h('small', null, [m.tipo === 'documento' ? 'Documento de Crumb' : null, fecha(m.creado_at), tamano(m.tamano)].filter(Boolean).join(' · ')),
        soyDocente && m.estado_ia === 'error' && m.error_ia ? h('small', { style: { display: 'block', color: 'var(--rojo)', whiteSpace: 'normal' } }, 'Motivo: ' + m.error_ia) : null),
      soyDocente ? h('span', { class: 'badge ' + color, title: m.error_ia || '' }, texto) : null,
      soyDocente ? h('div', { class: 'acciones' },
        leible && m.estado_ia !== 'no_aplica'
          ? h('button', { class: 'chico icono-btn', title: 'Volver a leer con Crumb', 'aria-label': 'Volver a leer con Crumb', onclick: async (e) => { e.currentTarget.disabled = true; await procesar(m); recargar(); } }, icono('refrescar')) : null,
        m.estado_ia === 'listo' || (m.estado_ia !== 'no_aplica' && leible)
          ? h('button', { class: 'chico', title: 'Crumb usa este material para ayudar', onclick: async () => {
            try { ok(await sb.from('crumb_materiales').update({ usar_en_ia: !m.usar_en_ia }).eq('id', m.id)); recargar(); } catch (e) { avisarError(e); }
          } }, m.usar_en_ia ? 'IA: sí' : 'IA: no') : null,
        h('button', { class: 'chico icono-btn peligro', title: 'Borrar', 'aria-label': 'Borrar', onclick: async () => {
          if (!await confirmar(m.tipo === 'documento' ? `¿Sacar "${m.titulo}" del material? El documento no se borra: sigue en la pestaña Documentos.` : `¿Borrar "${m.titulo}"? Crumb deja de usarlo.`, { peligro: true, boton: m.tipo === 'documento' ? 'Sacar' : 'Borrar' })) return;
          try {
            if (m.storage_path) await sb.storage.from(BUCKET).remove([m.storage_path]);
            ok(await sb.from('crumb_materiales').delete().eq('id', m.id));
            recargar();
          } catch (e) { avisarError(e); }
        } }, icono('papelera'))) : h('button', { class: 'chico', onclick: () => abrir(m) }, icono('ojo'), 'Abrir'));
  };

  vaciar(cont,
    soyDocente ? h('div', { class: 'card franja' },
      h('div', { class: 'encabezado', style: { marginBottom: '6px' } },
        h('div', { class: 'titulos' }, h('h2', null, 'Subir material'),
          h('p', null, 'Subí lo que necesites, en cualquier formato. Crumb lee PDF, Word, PowerPoint, Excel, texto e imágenes; después, en cada tarea elegís qué material usar.')),
        h('div', { class: 'acciones' },
          h('button', { class: 'pri', onclick: () => archivoInput.click() }, icono('subir'), 'Subir archivos'),
          h('button', { onclick: agregarLink }, icono('link'), 'Agregar enlace'),
          h('button', { onclick: agregarDocumento }, icono('documento'), 'Usar un documento'))),
      archivoInput) : null,
    lista.length ? h('div', { class: 'lista' }, lista.map(fila))
      : h('div', { class: 'card' }, vacio('archivo', soyDocente ? 'Todavía no subiste material.' : 'Tu profe todavía no subió material.')));

  // Si algo quedó pendiente (por ejemplo, se cerró la página), seguir
  if (soyDocente) {
    const pendientes = lista.filter((m) => m.estado_ia === 'pendiente' && (m.tipo === 'archivo' || m.tipo === 'documento') && !yaIntentados.has(m.id));
    pendientes.forEach((m) => yaIntentados.add(m.id));
    if (pendientes.length) Promise.all(pendientes.map((m) => procesar(m))).then(recargar);
  }
}

// ---------------------------------------------------------------- Alumnos
async function alumnos(cont, { clase, soloLectura }) {
  vaciar(cont, cargando());
  const lista = ok(await sb.rpc('crumb_integrantes', { p_clase: clase.id }));
  const alumnosL = lista.filter((p) => p.rol === 'alumno');
  const urlApp = location.origin + location.pathname;
  const invitacion = () => `Hola! Unite a la clase ${clase.nombre}${clase.curso ? ' (' + clase.curso + ')' : ''} en Crumb.\n1) Entrá a ${urlApp}\n2) Tocá "Crear cuenta" (o, si ya tenés cuenta, "Unirme a una clase")\n3) Código de la clase: ${codigoLindo(clase.codigo)}`;
  const recargar = () => alumnos(cont, { clase });

  vaciar(cont,
    soloLectura ? null : h('div', { class: 'card franja' },
      h('div', { class: 'encabezado', style: { marginBottom: 0 } },
        h('div', { class: 'titulos' }, h('h2', null, 'Invitar alumnos'),
          h('p', null, 'Los alumnos crean su cuenta con este código y quedan en la clase. Si ya tienen cuenta, lo usan en "Unirme a una clase".')),
        h('div', { class: 'acciones' },
          h('button', { class: 'pri', onclick: () => copiarTexto(invitacion()) }, icono('copiar'), 'Copiar invitación'),
          h('button', { onclick: async () => {
            if (!await confirmar('El código actual deja de funcionar (los alumnos que ya están siguen en la clase). ¿Generar uno nuevo?')) return;
            try { clase.codigo = await rpc('crumb_regenerar_codigo', { p_clase: clase.id }); toast('Código nuevo: ' + codigoLindo(clase.codigo)); location.reload(); } catch (e) { avisarError(e); }
          } }, icono('refrescar'), 'Código nuevo')))),
    h('div', { class: 'card' },
      h('h2', { style: { marginBottom: '12px' } }, `Alumnos (${alumnosL.length})`),
      alumnosL.length ? h('div', { class: 'tabla-wrap' }, h('table', { class: 'tabla' },
        h('thead', null, h('tr', null, h('th', null, 'Nombre'), h('th', null, 'Email'), h('th', null, 'Se unió'), h('th', null, ''))),
        h('tbody', null, alumnosL.map((p) => h('tr', null,
          h('td', null, h('span', { style: { display: 'inline-flex', gap: '8px', alignItems: 'center' } }, avatar({ ...p, id: p.usuario_id }), nombreDe(p))),
          h('td', { class: 'muted' }, p.email || ''),
          h('td', { class: 'muted' }, fecha(p.unido_at)),
          h('td', { class: 'der' }, soloLectura ? null : h('button', { class: 'chico peligro', onclick: async () => {
            if (!await confirmar(`¿Sacar a ${nombreDe(p)} de la clase? Sus trabajos quedan guardados.`, { peligro: true, boton: 'Sacar' })) return;
            try { ok(await sb.from('crumb_miembros').delete().eq('clase_id', clase.id).eq('usuario_id', p.usuario_id)); recargar(); } catch (e) { avisarError(e); }
          } }, 'Sacar'),
          soloLectura ? null : h('button', { class: 'chico peligro', style: { marginLeft: '6px' }, title: 'Eliminar la cuenta del alumno', onclick: async () => {
            if (!await confirmar(`¿Eliminar la cuenta de ${nombreDe(p)} (${p.email || ''})? Sale de todas sus clases y se borran sus chats con Crumb IA y los trabajos que eran solo suyos. Los trabajos en grupo quedan para sus compañeros. No se puede deshacer.`, { peligro: true, boton: 'Eliminar' })) return;
            try { await rpc('crumb_borrar_alumno', { p_usuario: p.usuario_id }); toast('Alumno eliminado'); recargar(); } catch (e) { avisarError(e); }
          } }, 'Eliminar')))))))
        : vacio('usuarios', 'Todavía no se unió nadie. Compartí el código.')));
}

// ---------------------------------------------------------------- Crumb IA
async function crumb(cont, { clase, soyDocente }) {
  if (!soyDocente) {
    const { panel } = crearPanelCrumb({ claseId: clase.id });
    vaciar(cont, h('p', { class: 'muted', style: { marginBottom: '10px' } },
      'Crumb conoce el material de esta clase. Te ayuda a pensar con preguntas y pistas, pero no te da las respuestas. Tu profe puede leer estas conversaciones.'), panel);
    return;
  }
  vaciar(cont, cargando());
  const mensajes = ok(await sb.from('crumb_chat').select('usuario_id, autor, creado_at').eq('clase_id', clase.id).eq('autor', 'alumno').order('creado_at', { ascending: false }).limit(5000));
  const integrantes = ok(await sb.rpc('crumb_integrantes', { p_clase: clase.id }));
  const porAlumno = {};
  for (const m of mensajes) {
    if (m.autor !== 'alumno') continue;
    porAlumno[m.usuario_id] ??= { preguntas: 0, ultima: m.creado_at };
    porAlumno[m.usuario_id].preguntas++;
  }
  const detalle = h('div');
  const form = h('form', null,
    campo('Cómo ayuda Crumb', { name: 'nivel_ayuda', tag: 'select', value: clase.nivel_ayuda, opciones: [
      ['preguntas', 'Solo preguntas guía'], ['migajitas', 'Migajitas: preguntas y pistas (recomendado)'], ['ejemplos', 'Pistas + un ejemplo parecido']] }),
    campo('Máximo de pistas seguidas sobre una misma pregunta', { name: 'max_migajitas', type: 'number', min: 1, max: 6, value: clase.max_migajitas }),
    h('button', { type: 'submit', class: 'pri' }, 'Guardar'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    try {
      ok(await sb.from('crumb_clases').update({ nivel_ayuda: d.nivel_ayuda, max_migajitas: parseInt(d.max_migajitas, 10) || 3 }).eq('id', clase.id));
      toast('Guardado');
    } catch (err) { avisarError(err); }
  });

  const filas = integrantes.filter((p) => p.rol === 'alumno').map((p) => ({ ...p, ...(porAlumno[p.usuario_id] || { preguntas: 0 }) }))
    .sort((a, b) => b.preguntas - a.preguntas);
  vaciar(cont,
    h('div', { class: 'card franja' }, h('h2', { style: { marginBottom: '12px' } }, 'Cómo ayuda Crumb en esta clase'), form),
    h('div', { class: 'card' },
      h('h2', { style: { marginBottom: '4px' } }, 'Conversaciones de los alumnos'),
      h('p', { class: 'muted', style: { marginBottom: '12px' } }, 'Tocá un alumno para leer lo que le preguntó a Crumb en la clase.'),
      filas.length ? h('div', { class: 'lista' }, filas.map((p) => h('button', {
        class: 'fila-item', style: { textAlign: 'left', width: '100%' },
        onclick: () => {
          const { panel } = crearPanelCrumb({ claseId: clase.id, soloLectura: true, usuarioId: p.usuario_id });
          vaciar(detalle, h('h3', { style: { margin: '14px 0 8px' } }, `Chat general de ${nombreDe(p)}`), panel);
          detalle.scrollIntoView({ behavior: 'smooth' });
        },
      }, avatar({ ...p, id: p.usuario_id }), h('span', { class: 'principal' }, h('b', null, nombreDe(p)),
        h('small', null, p.preguntas ? `${p.preguntas} preguntas · última ${fecha(p.ultima, true)}` : 'Sin preguntas todavía')))))
        : vacio('usuarios', 'No hay alumnos todavía.'),
      detalle));
}

// ---------------------------------------------------------------- Integridad
async function integridad(cont, { clase }) {
  vaciar(cont, cargando());
  const eventos = ok(await sb.from('crumb_eventos')
    .select('tipo, caracteres, creado_at, usuario:crumb_perfiles(id, nombre, apellido), trabajo:crumb_trabajos(id, titulo)')
    .eq('clase_id', clase.id).order('creado_at', { ascending: false }).limit(300));
  const resumen = {};
  for (const e of eventos) {
    const k = e.usuario?.id;
    if (!k) continue;
    resumen[k] ??= { usuario: e.usuario, pegar: 0, otros: 0 };
    if (e.tipo === 'pegar' || e.tipo === 'soltar') resumen[k].pegar++; else resumen[k].otros++;
  }
  const TIPOS = { pegar: 'Intentó pegar', copiar: 'Intentó copiar', cortar: 'Intentó cortar', soltar: 'Intentó arrastrar texto' };
  vaciar(cont,
    h('div', { class: 'info', style: { marginBottom: '14px' } },
      'Crumb no deja copiar ni pegar a los alumnos. Acá ves los intentos (todos fueron bloqueados). Un intento de pegar muchos caracteres puede indicar texto traído de otro lado, pero no es una prueba: usalo para conversar con el alumno.'),
    eventos.length ? [
      h('div', { class: 'card' }, h('h2', { style: { marginBottom: '12px' } }, 'Resumen por alumno'),
        h('div', { class: 'tabla-wrap' }, h('table', { class: 'tabla' },
          h('thead', null, h('tr', null, h('th', null, 'Alumno'), h('th', null, 'Intentos de pegar'), h('th', null, 'Copiar / cortar'))),
          h('tbody', null, Object.values(resumen).sort((a, b) => b.pegar - a.pegar).map((r) => h('tr', null,
            h('td', null, nombreDe(r.usuario)), h('td', null, String(r.pegar)), h('td', null, String(r.otros)))))))),
      h('div', { class: 'card' }, h('h2', { style: { marginBottom: '12px' } }, 'Últimos intentos'),
        h('div', { class: 'tabla-wrap' }, h('table', { class: 'tabla' },
          h('thead', null, h('tr', null, h('th', null, 'Cuándo'), h('th', null, 'Alumno'), h('th', null, 'Qué'), h('th', null, 'Dónde'))),
          h('tbody', null, eventos.map((e) => h('tr', null,
            h('td', { class: 'muted' }, fecha(e.creado_at, true)),
            h('td', null, nombreDe(e.usuario)),
            h('td', null, TIPOS[e.tipo] + (e.caracteres ? ` (${e.caracteres} caracteres)` : '')),
            h('td', null, e.trabajo ? h('a', { href: `#/trabajo/${e.trabajo.id}` }, e.trabajo.titulo) : 'En la clase'))))))),
    ] : h('div', { class: 'card' }, vacio('escudo', 'No hubo intentos de copiar o pegar.')));
}

// ---------------------------------------------------------------- Ajustes
async function ajustes(cont, { clase }) {
  const form = h('form', null,
    campo('Nombre', { name: 'nombre', required: true, maxlength: 80, value: clase.nombre }),
    campo('Curso', { name: 'curso', maxlength: 40, value: clase.curso }),
    campo('Descripción', { name: 'descripcion', tag: 'textarea', maxlength: 400, rows: 3, value: clase.descripcion }),
    campo('Color', { name: 'color', tag: 'select', value: clase.color, opciones: COLORES_CLASE }),
    h('button', { type: 'submit', class: 'pri' }, 'Guardar cambios'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    try {
      ok(await sb.from('crumb_clases').update({ nombre: d.nombre.trim(), curso: d.curso.trim(), descripcion: d.descripcion.trim(), color: d.color }).eq('id', clase.id));
      toast('Guardado'); location.reload();
    } catch (err) { avisarError(err); }
  });
  vaciar(cont,
    h('div', { class: 'card franja' }, h('h2', { style: { marginBottom: '12px' } }, 'Datos de la clase'), form),
    h('div', { class: 'card' },
      h('h2', { style: { marginBottom: '8px' } }, clase.archivada ? 'Clase archivada' : 'Archivar'),
      h('p', { class: 'muted', style: { marginBottom: '12px' } }, 'Una clase archivada no admite alumnos nuevos y queda guardada para consulta.'),
      h('div', { class: 'acciones' },
        h('button', { onclick: async () => {
          try { ok(await sb.from('crumb_clases').update({ archivada: !clase.archivada }).eq('id', clase.id)); location.reload(); } catch (e) { avisarError(e); }
        } }, clase.archivada ? 'Desarchivar' : 'Archivar clase'),
        h('button', { class: 'peligro', onclick: async () => {
          if (!await confirmar(`Se borra "${clase.nombre}" con todas sus tareas, trabajos de alumnos, material y conversaciones. No se puede deshacer.`, { peligro: true, boton: 'Borrar para siempre', titulo: 'Borrar clase' })) return;
          try {
            const archivos = ok(await sb.from('crumb_materiales').select('storage_path').eq('clase_id', clase.id).not('storage_path', 'is', null));
            if (archivos.length) await sb.storage.from(BUCKET).remove(archivos.map((a) => a.storage_path));
            ok(await sb.from('crumb_clases').delete().eq('id', clase.id));
            toast('Clase borrada'); location.hash = '#/';
          } catch (e) { avisarError(e); }
        } }, icono('papelera'), 'Borrar clase'))));
}
