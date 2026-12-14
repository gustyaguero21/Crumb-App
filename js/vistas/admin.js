// Administración (solo superadmin): usuarios, códigos docentes, clases y configuración.
import { sb, ok, rpc, esSuperadmin, todas } from '../sb.js';
import {
  h, vaciar, icono, campo, casilla, confirmar, cargando, vacio, toast, avisarError, fecha, nombreDe, codigoLindo,
} from '../ui.js';

const PESTANAS = [['usuarios', 'Usuarios', 'usuarios'], ['clases', 'Clases', 'clases'], ['config', 'Configuración', 'ajustes']];

export async function render(main, [pestana = 'usuarios']) {
  if (!esSuperadmin()) { location.hash = '#/'; return; }
  if (!PESTANAS.some(([p]) => p === pestana)) pestana = 'usuarios';
  const cont = h('div', null, cargando());
  vaciar(main,
    h('div', { class: 'encabezado' }, h('div', { class: 'titulos' }, h('h1', null, 'Administración'), h('p', null, 'Todo Crumb del colegio.'))),
    h('div', { id: 'stats' }),
    h('nav', { class: 'tabs' }, PESTANAS.map(([id, t, ic]) => h('a', { href: `#/admin/${id}`, class: id === pestana ? 'act' : null }, icono(ic), t))),
    cont);
  estadisticas(main.querySelector('#stats')).catch(avisarError);
  await ({ usuarios, clases, config })[pestana](cont);
}

async function estadisticas(el) {
  const contar = async (tabla, filtro) => {
    let q = sb.from(tabla).select('*', { count: 'exact', head: true });
    if (filtro) q = filtro(q);
    const { count } = await q;
    return count ?? 0;
  };
  const [docentes, alumnos, clasesN, trabajos] = await Promise.all([
    contar('crumb_perfiles', (q) => q.in('rol', ['docente', 'superadmin']).eq('activo', true)),
    contar('crumb_perfiles', (q) => q.eq('rol', 'alumno')),
    contar('crumb_clases', (q) => q.eq('archivada', false)),
    contar('crumb_trabajos'),
  ]);
  vaciar(el, h('div', { class: 'stats' },
    [['Docentes', docentes], ['Alumnos', alumnos], ['Clases activas', clasesN], ['Trabajos', trabajos]].map(([t, n]) =>
      h('div', { class: 'stat' }, h('small', null, t), h('b', null, String(n))))));
}

async function usuarios(cont) {
  vaciar(cont, cargando());
  // Los preceptores de Planillas no usan Crumb: no se muestran
  const preceptores = new Set((await sb.from('profesores').select('id').eq('rol', 'preceptor')).data?.map((x) => x.id) || []);
  const lista = (await todas(() => sb.from('crumb_perfiles').select('*').order('rol').order('apellido').order('nombre')))
    .filter((p) => !preceptores.has(p.id));
  const buscar = h('input', { type: 'search', placeholder: 'Buscar por nombre o email', style: { maxWidth: '320px' } });
  const filtroRol = h('select', { style: { maxWidth: '170px' } }, [['', 'Todos los roles'], ['superadmin', 'Superadmin'], ['directivo', 'Directivos'], ['docente', 'Docentes'], ['alumno', 'Alumnos']].map(([v, t]) => h('option', { value: v }, t)));
  const cuerpo = h('tbody');
  const dibujar = () => {
    const q = buscar.value.trim().toLowerCase();
    const filas = lista.filter((p) => (!filtroRol.value || (filtroRol.value === 'directivo' ? p.directivo : p.rol === filtroRol.value)) && (!q || `${nombreDe(p)} ${p.email}`.toLowerCase().includes(q)));
    vaciar(cuerpo, filas.slice(0, 500).map((p) => {
      const ROLES = { superadmin: 'Superadmin', docente: 'Docente', alumno: 'Alumno' };
      const esAlumnoFila = p.rol === 'alumno';
      return h('tr', null,
        h('td', null, h('b', null, nombreDe(p))),
        h('td', { class: 'muted' }, p.email),
        h('td', null, h('span', { class: 'badge ' + (esAlumnoFila ? '' : 'azul') }, ROLES[p.rol] || p.rol),
          p.directivo ? h('span', { class: 'badge verde', style: { marginLeft: '4px' } }, 'Directivo') : null),
        h('td', null, p.activo ? h('span', { class: 'badge verde' }, 'Activo') : h('span', { class: 'badge rojo' }, 'Pausado')),
        h('td', { class: 'muted' }, fecha(p.creado_at)),
        h('td', { class: 'der' }, p.rol === 'superadmin' ? h('span', { class: 'muted' }, 'Ve todo') : !esAlumnoFila ? h('label', { class: 'check', title: 'Un directivo ve todas las clases del colegio, sin poder modificarlas' },
            h('input', { type: 'checkbox', checked: !!p.directivo, disabled: !p.activo, onchange: async (e) => {
              const valor = e.target.checked;
              try { await rpc('crumb_fijar_directivo', { p_usuario: p.id, p_valor: valor }); p.directivo = valor; toast(valor ? `${nombreDe(p)} ahora es directivo` : `${nombreDe(p)} ya no es directivo`); dibujar(); }
              catch (err) { e.target.checked = !valor; avisarError(err); }
            } }), 'Directivo')
          : h('button', { class: 'chico' + (p.activo ? ' peligro' : ''), onclick: async () => {
            if (p.activo && !await confirmar(`${nombreDe(p)} no va a poder entrar hasta que lo reactives. Sus trabajos quedan guardados.`, { boton: 'Pausar', peligro: true })) return;
            try { await rpc('crumb_pausar_alumno', { p_usuario: p.id, p_pausar: p.activo }); p.activo = !p.activo; dibujar(); } catch (e) { avisarError(e); }
          } }, p.activo ? 'Pausar' : 'Reactivar'),
          esAlumnoFila ? h('button', { class: 'chico peligro', style: { marginLeft: '6px' }, title: 'Eliminar alumno', onclick: async () => {
            if (!await confirmar(`¿Eliminar a ${nombreDe(p)} (${p.email})? Se borra su cuenta, sale de todas sus clases y se borran sus chats con Crumb IA y los trabajos que eran solo suyos. Los trabajos en grupo quedan para sus compañeros. No se puede deshacer.`, { boton: 'Eliminar', peligro: true })) return;
            try { await rpc('crumb_borrar_alumno', { p_usuario: p.id }); lista.splice(lista.indexOf(p), 1); dibujar(); toast('Alumno eliminado'); } catch (e) { avisarError(e); }
          } }, 'Eliminar') : null));
    }));
  };
  buscar.addEventListener('input', dibujar);
  filtroRol.addEventListener('change', dibujar);
  dibujar();
  vaciar(cont, h('div', { class: 'card' },
    h('div', { class: 'acciones', style: { marginBottom: '12px' } }, buscar, filtroRol),
    h('div', { class: 'tabla-wrap' }, h('table', { class: 'tabla' },
      h('thead', null, h('tr', null, ['Nombre', 'Email', 'Rol', 'Estado', 'Alta', ''].map((t) => h('th', null, t)))), cuerpo)),
    h('p', { class: 'muted', style: { marginTop: '12px' } }, 'Los docentes son los de Planillas (sus roles y pausas se manejan en Planillas → Usuarios; los preceptores no usan Crumb). Tildá "Directivo" para que alguien vea todas las clases del colegio sin poder modificarlas.')));
}

async function clases(cont) {
  vaciar(cont, cargando());
  const lista = ok(await sb.from('crumb_clases').select('id, nombre, curso, codigo, archivada, creado_at, docente:crumb_perfiles!crumb_clases_docente_id_fkey(nombre, apellido), miembros:crumb_miembros(count)').order('creado_at', { ascending: false }));
  vaciar(cont, lista.length ? h('div', { class: 'card' }, h('div', { class: 'tabla-wrap' }, h('table', { class: 'tabla' },
    h('thead', null, h('tr', null, ['Clase', 'Docente', 'Integrantes', 'Código', 'Creada'].map((t) => h('th', null, t)))),
    h('tbody', null, lista.map((c) => h('tr', null,
      h('td', null, h('a', { href: `#/clase/${c.id}` }, c.nombre), c.curso ? ` · ${c.curso}` : '', c.archivada ? h('span', { class: 'badge', style: { marginLeft: '6px' } }, 'Archivada') : null),
      h('td', null, nombreDe(c.docente)),
      h('td', null, String(c.miembros?.[0]?.count ?? 0)),
      h('td', null, h('code', null, codigoLindo(c.codigo))),
      h('td', { class: 'muted' }, fecha(c.creado_at))))))))
    : h('div', { class: 'card' }, vacio('clases', 'Todavía no hay clases.')));
}

async function config(cont) {
  vaciar(cont, cargando());
  const c = ok(await sb.from('crumb_config').select('*').eq('id', 1).single());
  const form = h('form', null,
    casilla('Los alumnos pueden crear su cuenta con el código de una clase', { name: 'abierto', checked: c.registro_alumnos_abierto }),
    campo('Solo emails de este dominio (opcional)', { name: 'dominio', value: c.dominio_alumnos || '', placeholder: 'colegiosannicolas.edu.ar' },
      h('span', { class: 'ayuda', style: { display: 'block', marginTop: '6px', fontWeight: 400 } }, 'Si lo completás, solo se registran alumnos con un email que termine en @ese-dominio.')),
    campo('Mensajes a Crumb IA por alumno por día', { name: 'limite', type: 'number', min: 0, max: 500, value: c.limite_mensajes_dia }),
    h('button', { type: 'submit', class: 'pri' }, 'Guardar'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    try {
      ok(await sb.from('crumb_config').update({
        registro_alumnos_abierto: d.abierto === 'on',
        dominio_alumnos: d.dominio.trim().replace(/^@/, '').toLowerCase() || null,
        limite_mensajes_dia: Math.max(0, Math.min(500, parseInt(d.limite, 10) || 0)),
        actualizado_at: new Date().toISOString(),
      }).eq('id', 1));
      toast('Configuración guardada');
    } catch (err) { avisarError(err); }
  });
  vaciar(cont, h('div', { class: 'card franja' }, h('h2', { style: { marginBottom: '14px' } }, 'Configuración general'), form));
}
