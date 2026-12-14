// Inicio: las clases de la persona.
import { sb, ok, rpc, estado, esDocente, esAlumno, esDirectivo, esSuperadmin } from '../sb.js';
import { h, vaciar, icono, campo, formularioModal, cargando, vacio, nombreDe, toast, avatar, fecha } from '../ui.js';

export const COLORES_CLASE = [
  ['#003794', 'Azul colegio'], ['#2c8a26', 'Verde colegio'], ['#0b4fc0', 'Azul claro'], ['#7c3aed', 'Violeta'],
  ['#b45309', 'Naranja'], ['#0e7490', 'Turquesa'], ['#be185d', 'Fucsia'], ['#334155', 'Gris'],
];

export async function render(main) {
  const lista = h('div', null, cargando());
  const verArchivadas = { valor: false };
  vaciar(main,
    h('div', { class: 'encabezado' },
      h('div', { class: 'titulos' },
        h('span', { class: 'fecha-hoy' }, new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })),
        h('h1', null, `${saludo()}, ${estado.perfil.nombre}`),
        h('p', null, esAlumno() ? 'Estas son tus clases.' : 'Tus clases y lo que tus alumnos tienen para hacer.')),
      h('div', { class: 'acciones' },
        esDocente() && !esSuperadmin() ? h('button', { class: 'pri', onclick: nuevaClase }, icono('mas'), 'Nueva clase') : null,
        esAlumno() ? h('button', { class: 'pri', onclick: unirse }, icono('mas'), 'Unirme a una clase') : null)),
    lista);

  async function cargar() {
    const filas = ok(await sb.from('crumb_miembros')
      .select(`rol, clase:crumb_clases(id, nombre, curso, color, archivada,
        docente:crumb_perfiles!crumb_clases_docente_id_fkey(id, nombre, apellido),
        miembros:crumb_miembros(rol), tareas:crumb_tareas(id, titulo, vence_at), trabajos:crumb_trabajos(tarea_id, estado))`)
      .eq('usuario_id', estado.perfil.id));
    let clases = filas.filter((f) => f.clase).map((f) => ({ ...f.clase, miRol: f.rol }));
    if (esDirectivo() && !esSuperadmin()) {
      // Directivo: ve todas las clases del colegio (las que no son suyas, solo para mirar)
      const mias = new Set(clases.map((c) => c.id));
      const todasLasClases = ok(await sb.from('crumb_clases').select(`id, nombre, curso, color, archivada,
        docente:crumb_perfiles!crumb_clases_docente_id_fkey(id, nombre, apellido),
        miembros:crumb_miembros(rol), tareas:crumb_tareas(id, titulo, vence_at), trabajos:crumb_trabajos(tarea_id, estado)`));
      clases = clases.concat(todasLasClases.filter((c) => !mias.has(c.id)).map((c) => ({ ...c, miRol: 'directivo' })));
    }
    clases.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const activas = clases.filter((c) => !c.archivada);
    const archivadas = clases.filter((c) => c.archivada);
    if (!clases.length) {
      vaciar(lista, h('div', { class: 'card' }, vacio('clases',
        esAlumno() ? 'Todavía no estás en ninguna clase. Pedile el código a tu profe.' : esSuperadmin() ? 'Todavía no hay clases creadas.' : 'Todavía no tenés clases. Creá la primera.',
        esAlumno() ? h('button', { class: 'pri', onclick: unirse }, 'Unirme con un código') : esSuperadmin() ? null : h('button', { class: 'pri', onclick: nuevaClase }, 'Crear clase'))));
      return;
    }
    vaciar(lista,
      resumen(activas),
      h('h2', { class: 'titulo-seccion' }, 'Mis clases'),
      h('div', { class: 'grilla grilla-clases' }, activas.map(tarjeta)),
      archivadas.length ? h('div', { style: { marginTop: '20px' } },
        h('button', { class: 'link', onclick: () => { verArchivadas.valor = !verArchivadas.valor; cargar(); } },
          verArchivadas.valor ? 'Ocultar clases archivadas' : `Ver clases archivadas (${archivadas.length})`),
        verArchivadas.valor ? h('div', { class: 'grilla grilla-clases', style: { marginTop: '12px', opacity: '.75' } }, archivadas.map(tarjeta)) : null) : null);
  }

  function resumen(clases) {
    const ahora = new Date();
    const dato = (titulo, valor, nota, oscuro, alerta) => h('div', { class: 'dato' + (oscuro ? ' oscuro' : '') },
      h('span', { class: 'dato-titulo' }, titulo), h('b', null, String(valor)), nota ? h('span', { class: 'dato-nota' + (alerta ? ' alerta' : '') }, nota) : null);
    const tareas = clases.flatMap((c) => c.tareas || []);
    const activas = tareas.filter((t) => !t.vence_at || new Date(t.vence_at) > ahora);
    if (esAlumno()) {
      let pend = 0, hechas = 0;
      for (const c of clases) {
        const listas = new Set((c.trabajos || []).filter((t) => t.estado !== 'borrador').map((t) => t.tarea_id));
        for (const t of c.tareas || []) { if (listas.has(t.id)) hechas++; else pend++; }
      }
      return h('div', { class: 'resumen' },
        dato('Tareas pendientes', pend, pend ? 'Revisá las fechas de entrega' : '¡Estás al día!', false, pend > 0),
        dato('Tareas entregadas', hechas),
        dato('Mis clases', clases.length),
        dato('Crumb IA', 'Pistas', 'Te ayuda sin darte la respuesta', true));
    }
    const docente = clases.filter((c) => c.miRol === 'docente');
    const revisar = docente.reduce((n, c) => n + (c.trabajos || []).filter((t) => t.estado === 'entregado').length, 0);
    const alumnos = docente.reduce((n, c) => n + (c.miembros || []).filter((m) => m.rol === 'alumno').length, 0);
    const semana = new Date(ahora.getTime() + 7 * 864e5);
    const vencen = activas.filter((t) => t.vence_at && new Date(t.vence_at) <= semana).length;
    return h('div', { class: 'resumen' },
      dato('Entregas para revisar', revisar, revisar ? 'Te están esperando' : 'Todo revisado', false, revisar > 0),
      dato('Tareas activas', activas.length, vencen ? `${vencen} vence${vencen === 1 ? '' : 'n'} esta semana` : `en ${clases.length} clase${clases.length === 1 ? '' : 's'}`, false, vencen > 0),
      dato('Alumnos', alumnos, `en ${docente.length} clase${docente.length === 1 ? '' : 's'}`),
      dato('Crumb IA', 'Activa', 'Da pistas, no respuestas', true));
  }

  function tarjeta(c) {
    const soyDocente = c.miRol === 'docente' || c.miRol === 'directivo';
    const ahora = new Date();
    const alumnos = (c.miembros || []).filter((m) => m.rol === 'alumno').length;
    const tareas = c.tareas || [];
    const trabajos = c.trabajos || [];
    let pendiente;
    let proximas;
    if (soyDocente) {
      const n = trabajos.filter((t) => t.estado === 'entregado').length;
      pendiente = n ? h('span', { class: 'badge ambar' }, `${n} para revisar`) : h('span', { class: 'badge verde' }, icono('check'), 'Todo revisado');
      proximas = tareas;
    } else {
      const hechas = new Set(trabajos.filter((t) => t.estado !== 'borrador').map((t) => t.tarea_id));
      const faltan = tareas.filter((t) => !hechas.has(t.id));
      pendiente = faltan.length ? h('span', { class: 'badge ambar' }, `${faltan.length} pendiente${faltan.length === 1 ? '' : 's'}`)
        : h('span', { class: 'badge verde' }, icono('check'), 'Al día');
      proximas = faltan;
    }
    const proxima = proximas.filter((t) => t.vence_at && new Date(t.vence_at) > ahora)
      .sort((a, b) => new Date(a.vence_at) - new Date(b.vence_at))[0];
    const ir = (pestana) => `#/clase/${c.id}/${pestana}`;

    return h('article', { class: 'clase-card' },
      h('a', { class: 'cubrir', href: `#/clase/${c.id}`, 'aria-label': `Abrir ${c.nombre}` }),
      h('div', { class: 'banda', style: { background: c.color } },
        h('span', { class: 'banda-icono' }, icono(iconoMateria(c.nombre))),
        h('div', { class: 'banda-texto' },
          h('b', null, c.nombre),
          h('span', null, c.curso || '\u00a0'))),
      h('div', { class: 'cuerpo' },
        h('div', { class: 'docente-fila' },
          c.docente ? avatar(c.docente) : null,
          h('span', null, soyDocente ? 'Sos docente de esta clase' : `Prof. ${nombreDe(c.docente)}`),
          c.archivada ? h('span', { class: 'badge' }, 'Archivada') : null),
        h('div', { class: 'datos-clase' },
          h('span', null, icono('usuarios'), `${alumnos} alumno${alumnos === 1 ? '' : 's'}`),
          h('span', null, icono('tarea'), `${tareas.length} tarea${tareas.length === 1 ? '' : 's'}`),
          pendiente),
        h('div', { class: 'proxima' + (proxima ? '' : ' vacia') },
          icono('calendario'),
          proxima ? h('span', null, h('small', null, 'Próxima entrega'), h('b', null, proxima.titulo), ` · ${fecha(proxima.vence_at, true)}`)
            : h('span', null, 'Sin entregas próximas'))),
      h('nav', { class: 'pie', 'aria-label': `Accesos de ${c.nombre}` },
        h('a', { href: ir('muro') }, icono('chat'), 'Muro'),
        h('a', { href: ir('tareas') }, icono('tarea'), 'Tareas'),
        h('a', { href: ir('material') }, icono('archivo'), 'Material'),
        h('a', { href: ir('crumb') }, icono('chispa'), 'Crumb IA')));
  }

  async function nuevaClase() {
    const id = await formularioModal('Nueva clase', (f) => {
      f.append(
        campo('Materia / nombre de la clase', { name: 'nombre', required: true, maxlength: 80, placeholder: 'Historia' }),
        campo('Curso y división', { name: 'curso', maxlength: 40, placeholder: '3° B' }),
        campo('Descripción (opcional)', { name: 'descripcion', tag: 'textarea', maxlength: 400, rows: 3 }),
        campo('Color', { name: 'color', tag: 'select', opciones: COLORES_CLASE }));
    }, async (d) => {
      const fila = ok(await sb.from('crumb_clases').insert({
        nombre: d.nombre.trim(), curso: d.curso.trim(), descripcion: d.descripcion.trim(), color: d.color, docente_id: estado.perfil.id,
      }).select('id').single());
      return fila.id;
    }, { textoBoton: 'Crear clase' });
    if (id) { toast('Clase creada. Compartí el código con tus alumnos.'); location.hash = `#/clase/${id}/alumnos`; }
  }

  async function unirse() {
    const id = await formularioModal('Unirme a una clase', (f) => {
      f.append(campo('Código de la clase', { name: 'codigo', required: true, class: 'input-codigo', placeholder: 'ABC-123', maxlength: 12, autocomplete: 'off' }));
    }, (d) => rpc('crumb_unirse', { p_codigo: d.codigo }), { textoBoton: 'Unirme' });
    if (id) { toast('¡Listo! Ya estás en la clase.'); location.hash = `#/clase/${id}`; }
  }

  await cargar();
}

// Ícono según la materia (por palabras del nombre)
const MATERIAS = [
  [/educación física|educacion fisica|deporte|ed\. ?f/i, 'm_deporte'],
  [/histor|geograf|social|cienc.*soc/i, 'm_globo'],
  [/matem|álgebra|algebra|geometr|contab|econom|estad/i, 'm_calculo'],
  [/lengua|literat|práct.*leng|redac|castell/i, 'm_pluma'],
  [/biolog|natural|ambient|salud/i, 'm_hoja'],
  [/químic|quimic|físic|fisic|laborat/i, 'm_matraz'],
  [/\barte|artístic|artistic|plástic|plastic|dibujo|visual|diseñ/i, 'm_paleta'],
  [/músic|music|coro/i, 'm_musica'],
  [/inglés|ingles|francés|frances|portugu|italian|idioma|english/i, 'm_idioma'],
  [/ética|etica|ciudadan|derecho|filosof|formación|formacion|religi|catequ/i, 'm_balanza'],
  [/informát|informat|comput|tecnolog|robót|robot|program|\btic\b|\btics\b/i, 'm_compu'],
];
function iconoMateria(nombre = '') {
  return (MATERIAS.find(([re]) => re.test(nombre)) || [null, 'm_libro'])[1];
}

function oscurecer(hex, cuanto) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - cuanto)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function saludo() {
  const h = new Date().getHours();
  return h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}
