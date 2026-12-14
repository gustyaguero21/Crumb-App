// Para corregir: todos los trabajos entregados de mis clases, el más viejo primero.
import { sb, ok } from '../sb.js';
import { h, vaciar, cargando, vacio, fecha } from '../ui.js';

export async function render(main) {
  vaciar(main, cargando());
  const lista = ok(await sb.from('crumb_trabajos')
    .select('id, titulo, entregado_at, tarea:crumb_tareas(id, titulo, vence_at, clase:crumb_clases(id, nombre, curso, color)), miembros:crumb_trabajo_miembros(usuario:crumb_perfiles(nombre, apellido))')
    .eq('estado', 'entregado')
    .order('entregado_at', { ascending: true })
    .limit(300));
  vaciar(main,
    h('div', { class: 'encabezado' },
      h('div', { class: 'titulos' },
        h('h1', null, 'Para corregir'),
        h('p', null, lista.length ? `${lista.length} trabajo${lista.length === 1 ? '' : 's'} entregado${lista.length === 1 ? '' : 's'} esperando tu devolución.` : 'No hay trabajos esperando corrección.'))),
    lista.length
      ? h('div', { class: 'card lista-hoy' }, lista.map((t) => {
        const clase = t.tarea?.clase || {};
        const nombres = (t.miembros || []).map((m) => m.usuario).filter(Boolean).map((u) => `${u.nombre} ${u.apellido || ''}`.trim());
        const tarde = t.tarea?.vence_at && t.entregado_at && new Date(t.entregado_at) > new Date(t.tarea.vence_at);
        return h('a', { class: 'item-hoy', href: `#/trabajo/${t.id}` },
          h('span', { class: 'num', style: { background: clase.color || '#1D4ED8', color: '#fff' } }, (clase.nombre || '?').slice(0, 2).toUpperCase()),
          h('span', { class: 'txt' },
            h('b', null, `${nombres.join(', ') || t.titulo} · ${t.tarea?.titulo || ''}`),
            h('small', null, `${[clase.nombre, clase.curso].filter(Boolean).join(' ')} · entregado ${fecha(t.entregado_at, true)}${tarde ? ' (fuera de término)' : ''}`)));
      }))
      : h('div', { class: 'card' }, vacio('check', '¡Todo corregido! No hay entregas pendientes.')));
}
