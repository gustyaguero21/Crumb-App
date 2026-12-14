// Una tarea: consigna + (alumno) su trabajo / (docente) las entregas.
import { sb, ok, rpc, estado, esSuperadmin } from '../sb.js';
import { h, vaciar, icono, confirmar, cargando, vacio, toast, avisarError, fecha, nombreDe, avatar } from '../ui.js';
import { fijarContexto } from '../integridad.js';
import { editarTarea } from './clase.js';
import { BUCKET, indexarMaterial } from '../indexar.js';

export async function render(main, [tareaId]) {
  vaciar(main, cargando());
  const tarea = ok(await sb.from('crumb_tareas').select('*, clase:crumb_clases(id, nombre, curso, color)').eq('id', tareaId).maybeSingle());
  if (!tarea) throw new Error('No encontramos esta tarea.');
  const clase = tarea.clase;
  const miembro = ok(await sb.from('crumb_miembros').select('rol').eq('clase_id', clase.id).eq('usuario_id', estado.perfil.id).maybeSingle());
  const soyDocente = miembro?.rol === 'docente' || esSuperadmin();
  fijarContexto(clase.id, null);

  const vencida = tarea.vence_at && new Date(tarea.vence_at) < new Date();
  const zona = h('div');
  const zonaMaterial = h('div');
  vaciar(main,
    h('div', { class: 'migas' }, h('a', { href: '#/' }, 'Mis clases'), '›', h('a', { href: `#/clase/${clase.id}` }, clase.nombre), '›', h('span', null, tarea.titulo)),
    h('div', { class: 'card', style: { borderTop: `5px solid ${clase.color}` } },
      h('div', { class: 'encabezado' },
        h('div', { class: 'titulos' },
          h('h1', null, tarea.titulo),
          h('p', null, [tarea.tipo === 'presentacion' ? 'Presentación' : 'Documento',
            tarea.modo === 'grupal' ? `En grupo (hasta ${tarea.max_integrantes})` : 'Individual',
            tarea.vence_at ? `Entrega: ${fecha(tarea.vence_at, true)}` : 'Sin fecha de entrega'].join(' · '))),
        soyDocente ? h('div', { class: 'acciones' },
          h('button', { onclick: async () => { if (await editarTarea(clase, tarea)) render(main, [tareaId]); } }, icono('editar'), 'Editar'),
          h('button', { class: 'peligro', onclick: async () => {
            if (!await confirmar('Se borra la tarea y todos los trabajos de los alumnos. No se puede deshacer.', { peligro: true, boton: 'Borrar tarea' })) return;
            try { ok(await sb.from('crumb_tareas').delete().eq('id', tarea.id)); toast('Tarea borrada'); location.hash = `#/clase/${clase.id}`; } catch (e) { avisarError(e); }
          } }, icono('papelera'))) : null),
      tarea.consigna ? h('p', { class: 'consigna' }, tarea.consigna) : h('p', { class: 'muted' }, 'Sin consigna escrita.'),
      vencida && !soyDocente ? h('p', { class: 'aviso', style: { marginTop: '12px' } }, 'La fecha de entrega ya pasó. Igual podés entregar: tu profe ve la fecha.') : null,
      zonaMaterial),
    zona);
  materialDeTarea(zonaMaterial, tarea, soyDocente);

  if (soyDocente) await vistaDocente(zona, tarea);
  else await vistaAlumno(zona, tarea);
}

async function vistaAlumno(zona, tarea) {
  const mio = ok(await sb.from('crumb_trabajo_miembros').select('trabajo:crumb_trabajos(id, estado, nota, devolucion)').eq('tarea_id', tarea.id).eq('usuario_id', estado.perfil.id).maybeSingle());
  const t = mio?.trabajo;
  const abrir = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try { location.hash = `#/trabajo/${await rpc('crumb_iniciar_trabajo', { p_tarea: tarea.id })}`; } catch (err) { avisarError(err); btn.disabled = false; }
  };
  vaciar(zona, h('div', { class: 'card franja' },
    h('h2', { style: { marginBottom: '8px' } }, 'Tu trabajo'),
    !t ? h('p', { class: 'muted', style: { marginBottom: '12px' } }, tarea.modo === 'grupal'
      ? 'Cuando lo empieces, vas a poder sumar a tus compañeros de grupo desde el botón "Grupo".'
      : 'Todavía no lo empezaste.')
      : h('p', { style: { marginBottom: '12px' } }, { borrador: 'En progreso: todavía no lo entregaste.', entregado: 'Entregado. Tu profe lo va a revisar.', devuelto: 'Tu profe te lo devolvió.' }[t.estado]),
    t?.estado === 'devuelto' && (t.devolucion || t.nota) ? h('div', { class: 'info', style: { marginBottom: '12px' } },
      t.nota ? h('b', null, `Nota: ${t.nota}. `) : null, t.devolucion || '') : null,
    h('button', { class: 'pri', onclick: abrir }, icono(tarea.tipo === 'presentacion' ? 'presentacion' : 'documento'), t ? 'Abrir mi trabajo' : 'Empezar')));
}

async function vistaDocente(zona, tarea) {
  vaciar(zona, cargando());
  const [integrantes, trabajos] = await Promise.all([
    sb.rpc('crumb_integrantes', { p_clase: tarea.clase_id }).then(ok),
    sb.from('crumb_trabajos').select('id, titulo, estado, entregado_at, nota, canva_url, actualizado_at, miembros:crumb_trabajo_miembros(usuario_id)')
      .eq('tarea_id', tarea.id).order('entregado_at', { ascending: true, nullsFirst: false }).then(ok),
  ]);
  const alumnos = integrantes.filter((p) => p.rol === 'alumno');
  const porId = Object.fromEntries(alumnos.map((p) => [p.usuario_id, { ...p, id: p.usuario_id }]));
  const conTrabajo = new Set(trabajos.flatMap((t) => t.miembros.map((m) => m.usuario_id)));
  const sinEmpezar = alumnos.filter((p) => !conTrabajo.has(p.usuario_id));
  const ESTADO = { borrador: ['ambar', 'En progreso'], entregado: ['verde', 'Entregado'], devuelto: ['azul', 'Devuelto'] };
  const entregados = trabajos.filter((t) => t.estado !== 'borrador').length;

  vaciar(zona,
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('small', null, 'Entregados'), h('b', null, String(entregados))),
      h('div', { class: 'stat' }, h('small', null, 'En progreso'), h('b', null, String(trabajos.length - entregados))),
      h('div', { class: 'stat' }, h('small', null, 'Sin empezar'), h('b', null, String(sinEmpezar.length)))),
    h('div', { class: 'card' },
      h('h2', { style: { marginBottom: '12px' } }, 'Trabajos'),
      trabajos.length ? h('div', { class: 'lista' }, trabajos.map((t) => {
        const [color, texto] = ESTADO[t.estado];
        const personas = t.miembros.map((m) => porId[m.usuario_id]).filter(Boolean);
        return h('a', { class: 'fila-item', href: `#/trabajo/${t.id}` },
          h('span', { class: 'avatares' }, personas.slice(0, 4).map((p) => avatar(p))),
          h('span', { class: 'principal' },
            h('b', null, personas.map(nombreDe).join(', ') || t.titulo),
            h('small', null, t.entregado_at ? `Entregado ${fecha(t.entregado_at, true)}${tarea.vence_at && new Date(t.entregado_at) > new Date(tarea.vence_at) ? ' (fuera de término)' : ''}` : `Último cambio ${fecha(t.actualizado_at, true)}`)),
          t.canva_url ? h('span', { class: 'badge' }, 'Canva') : null,
          h('span', { class: 'badge ' + color }, t.nota ? `${texto} · ${t.nota}` : texto));
      })) : vacio('documento', 'Nadie empezó todavía.')),
    sinEmpezar.length ? h('div', { class: 'card' },
      h('h2', { style: { marginBottom: '10px' } }, 'Sin empezar'),
      h('p', null, sinEmpezar.map(nombreDe).join(' · '))) : null);
}

// Material de la clase que el profe eligió para esta tarea (lo ven todos; Crumb IA lo usa para explicar)
async function materialDeTarea(cont, tarea, soyDocente) {
  let lista = [];
  try {
    lista = ok(await sb.from('crumb_tarea_materiales').select('material:crumb_materiales(id, titulo, storage_path, mime, estado_ia, error_ia, tipo, url)').eq('tarea_id', tarea.id))
      .map((v) => v.material).filter(Boolean).sort((x, y) => x.titulo.localeCompare(y.titulo));
  } catch { return; }
  if (!lista.length) return;
  const ESTADOS = { pendiente: ['ambar', 'Crumb: pendiente'], procesando: ['azul', 'Crumb: leyendo…'], listo: ['verde', 'Crumb lo usa'], error: ['rojo', 'Crumb: error'], no_aplica: ['', 'Crumb no lo lee'] };
  const abrir = async (m) => {
    if (m.tipo === 'link') { window.open(m.url, '_blank', 'noopener'); return; }
    try { window.open(ok(await sb.storage.from(BUCKET).createSignedUrl(m.storage_path, 600)).signedUrl, '_blank', 'noopener'); } catch (e) { avisarError(e); }
  };
  vaciar(cont, h('div', { class: 'material-tarea' },
    h('h3', null, icono('archivo'), 'Material de la tarea'),
    !soyDocente ? h('p', { class: 'muted' }, 'Si algo no se entiende, preguntale a Crumb IA: conoce este material.') : null,
    h('div', { class: 'lista' }, lista.map((m) => {
      const [color, texto] = ESTADOS[m.estado_ia] || ESTADOS.pendiente;
      return h('div', { class: 'fila-item' },
        h('span', { class: 'tipo-icono' }, m.tipo === 'link' ? 'LINK' : (m.storage_path?.split('.').pop() || '').slice(0, 4).toUpperCase() || icono('archivo')),
        h('button', { class: 'principal fantasma', style: { textAlign: 'left', display: 'block', padding: 0, minHeight: 0 }, onclick: () => abrir(m) }, h('b', null, m.titulo),
          soyDocente && m.estado_ia === 'error' && m.error_ia ? h('small', { style: { display: 'block', color: 'var(--rojo)', whiteSpace: 'normal' } }, 'Motivo: ' + m.error_ia) : null),
        soyDocente ? h('span', { class: 'badge ' + color }, texto) : null,
        soyDocente && ['error', 'pendiente'].includes(m.estado_ia) ? h('button', { class: 'chico icono-btn', title: 'Volver a leer con Crumb', 'aria-label': 'Volver a leer con Crumb', onclick: async (e) => {
          e.currentTarget.disabled = true;
          try { await indexarMaterial(m); toast('Listo'); } catch (err) { toast(err.message, true); }
          materialDeTarea(cont, tarea, soyDocente);
        } }, icono('refrescar')) : null);
    }))));
}
