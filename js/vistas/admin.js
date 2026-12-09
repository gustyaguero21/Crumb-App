// Administración (solo superadmin): usuarios, códigos docentes, clases y configuración.
import { sb, ok, rpc, estado, esSuperadmin, todas } from '../sb.js';
import {
  h, vaciar, icono, campo, casilla, formularioModal, confirmar, cargando, vacio, toast, avisarError, fecha, nombreDe, codigoLindo, copiarTexto,
} from '../ui.js';

const PESTANAS = [['usuarios', 'Usuarios', 'usuarios'], ['codigos', 'Códigos docentes', 'candado'], ['clases', 'Clases', 'clases'], ['config', 'Configuración', 'ajustes']];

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
  await ({ usuarios, codigos, clases, config })[pestana](cont);
}

async function estadisticas(el) {
  const contar = async (tabla, filtro) => {
    let q = sb.from(tabla).select('*', { count: 'exact', head: true });
    if (filtro) q = filtro(q);
    const { count } = await q;
    return count ?? 0;
  };
  const [docentes, alumnos, clasesN, trabajos] = await Promise.all([
    contar('crumb_perfiles', (q) => q.in('rol', ['docente', 'superadmin'])),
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
  const lista = await todas(() => sb.from('crumb_perfiles').select('*').order('rol').order('apellido').order('nombre'));
  const buscar = h('input', { type: 'search', placeholder: 'Buscar por nombre o email', style: { maxWidth: '320px' } });
  const filtroRol = h('select', { style: { maxWidth: '170px' } }, [['', 'Todos los roles'], ['superadmin', 'Superadmin'], ['docente', 'Docentes'], ['alumno', 'Alumnos']].map(([v, t]) => h('option', { value: v }, t)));
  const cuerpo = h('tbody');
  const dibujar = () => {
    const q = buscar.value.trim().toLowerCase();
    const filas = lista.filter((p) => (!filtroRol.value || p.rol === filtroRol.value) && (!q || `${nombreDe(p)} ${p.email}`.toLowerCase().includes(q)));
    vaciar(cuerpo, filas.slice(0, 500).map((p) => {
      const yo = p.id === estado.perfil.id;
      const rol = h('select', { style: { width: 'auto', minHeight: '34px', padding: '3px 6px' }, disabled: yo, 'aria-label': 'Rol' },
        [['alumno', 'Alumno'], ['docente', 'Docente'], ['superadmin', 'Superadmin']].map(([v, t]) => h('option', { value: v, selected: p.rol === v }, t)));
      rol.addEventListener('change', async () => {
        if (!await confirmar(`¿Cambiar el rol de ${nombreDe(p)} a ${rol.selectedOptions[0].text}?`)) { rol.value = p.rol; return; }
        try { ok(await sb.from('crumb_perfiles').update({ rol: rol.value }).eq('id', p.id)); p.rol = rol.value; toast('Rol actualizado'); } catch (e) { rol.value = p.rol; avisarError(e); }
      });
      return h('tr', null,
        h('td', null, h('b', null, nombreDe(p))),
        h('td', { class: 'muted' }, p.email),
        h('td', null, rol),
        h('td', null, p.activo ? h('span', { class: 'badge verde' }, 'Activo') : h('span', { class: 'badge rojo' }, 'Pausado')),
        h('td', { class: 'muted' }, fecha(p.creado_at)),
        h('td', { class: 'der' }, yo ? h('span', { class: 'muted' }, 'Vos') : h('button', { class: 'chico' + (p.activo ? ' peligro' : ''), onclick: async () => {
          if (p.activo && !await confirmar(`${nombreDe(p)} no va a poder usar Crumb hasta que lo reactives. Sus trabajos quedan guardados.`, { boton: 'Pausar', peligro: true })) return;
          try { ok(await sb.from('crumb_perfiles').update({ activo: !p.activo }).eq('id', p.id)); p.activo = !p.activo; dibujar(); } catch (e) { avisarError(e); }
        } }, p.activo ? 'Pausar' : 'Reactivar')));
    }));
  };
  buscar.addEventListener('input', dibujar);
  filtroRol.addEventListener('change', dibujar);
  dibujar();
  vaciar(cont, h('div', { class: 'card' },
    h('div', { class: 'acciones', style: { marginBottom: '12px' } }, buscar, filtroRol),
    h('div', { class: 'tabla-wrap' }, h('table', { class: 'tabla' },
      h('thead', null, h('tr', null, ['Nombre', 'Email', 'Rol', 'Estado', 'Alta', ''].map((t) => h('th', null, t)))), cuerpo)),
    h('p', { class: 'muted', style: { marginTop: '12px' } }, 'Para borrar una cuenta del todo: Supabase → Authentication → Users. Pausar alcanza para quitar el acceso.')));
}

async function codigos(cont) {
  vaciar(cont, cargando());
  const lista = ok(await sb.from('crumb_codigos_docente').select('*').order('creado_at', { ascending: false }));
  const url = location.origin + location.pathname;
  const invitacion = (c) => `Hola! Te invito a Crumb, la plataforma educativa del colegio.\n1) Entrá a ${url}\n2) Tocá "Crear cuenta"\n3) Usá este código de docente: ${codigoLindo(c.codigo)}`;
  const recargar = () => codigos(cont);
  const nuevo = async () => {
    const r = await formularioModal('Nuevo código para docentes', (f) => f.append(
      campo('Para quién / descripción', { name: 'descripcion', maxlength: 120, placeholder: 'Profes de secundaria 2027' }),
      h('div', { class: 'dos-campos' },
        campo('Cantidad de usos (vacío = sin límite)', { name: 'usos', type: 'number', min: 1 }),
        campo('Vence en días (vacío = no vence)', { name: 'dias', type: 'number', min: 1, value: 30 }))),
    async (d) => rpc('crumb_crear_codigo_docente', {
      p_descripcion: d.descripcion, p_usos_max: d.usos ? parseInt(d.usos, 10) : null, p_dias: d.dias ? parseInt(d.dias, 10) : null,
    }), { textoBoton: 'Crear código' });
    if (r) { toast('Código creado: ' + codigoLindo(r)); recargar(); }
  };
  vaciar(cont,
    h('div', { class: 'info', style: { marginBottom: '12px' } }, 'Los docentes crean su cuenta con uno de estos códigos. Los alumnos usan el código de cada clase.'),
    h('div', { class: 'acciones', style: { marginBottom: '12px' } }, h('button', { class: 'pri', onclick: nuevo }, icono('mas'), 'Nuevo código')),
    lista.length ? h('div', { class: 'card' }, h('div', { class: 'tabla-wrap' }, h('table', { class: 'tabla' },
      h('thead', null, h('tr', null, ['Código', 'Descripción', 'Usos', 'Vence', 'Estado', ''].map((t) => h('th', null, t)))),
      h('tbody', null, lista.map((c) => {
        const vencido = c.vence_at && new Date(c.vence_at) < new Date();
        const agotado = c.usos_max && c.usos >= c.usos_max;
        return h('tr', null,
          h('td', null, h('code', { style: { fontWeight: 800, letterSpacing: '2px' } }, codigoLindo(c.codigo))),
          h('td', null, c.descripcion || ''),
          h('td', null, `${c.usos}${c.usos_max ? ' / ' + c.usos_max : ''}`),
          h('td', { class: 'muted' }, c.vence_at ? fecha(c.vence_at) : 'No vence'),
          h('td', null, !c.activo ? h('span', { class: 'badge' }, 'Desactivado') : vencido ? h('span', { class: 'badge rojo' }, 'Vencido') : agotado ? h('span', { class: 'badge ambar' }, 'Agotado') : h('span', { class: 'badge verde' }, 'Vigente')),
          h('td', { class: 'der' },
            h('button', { class: 'chico', onclick: () => copiarTexto(invitacion(c)) }, icono('copiar'), 'Invitación'), ' ',
            h('button', { class: 'chico' + (c.activo ? ' peligro' : ''), onclick: async () => {
              try { ok(await sb.from('crumb_codigos_docente').update({ activo: !c.activo }).eq('codigo', c.codigo)); recargar(); } catch (e) { avisarError(e); }
            } }, c.activo ? 'Desactivar' : 'Activar')));
      })))))
      : h('div', { class: 'card' }, vacio('candado', 'Todavía no creaste códigos para docentes.')));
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
    h('p', { class: 'muted', style: { marginBottom: '12px' } }, `Superadmin: ${c.superadmin_email}`),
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
