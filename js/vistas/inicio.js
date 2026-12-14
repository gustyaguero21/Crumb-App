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
),
      h('div', { class: 'acciones' },
        h('label', { class: 'buscador' }, icono('buscar'), h('input', { type: 'search', placeholder: esAlumno() ? 'Buscar materias' : 'Buscar clases', 'aria-label': 'Buscar clases', oninput: (e) => {
          const q = e.target.value.trim().toLowerCase();
          main.querySelectorAll('.clase-card[data-buscar]').forEach((c) => { c.style.display = !q || c.dataset.buscar.includes(q) ? '' : 'none'; });
        } })),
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
    clasesPropias = clases.filter((c) => c.miRol === 'docente').length;
    if (esDirectivo() || esSuperadmin()) {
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
      h('div', { class: 'inicio-cols' + (soloMira() ? ' una' : '') },
        h('section', { class: 'inicio-clases' },
          h('h2', { class: 'titulo-seccion' }, esAlumno() ? 'Mis materias' : esSuperadmin() || esDirectivo() ? 'Clases' : 'Mis clases'),
          h('div', { class: 'grilla-nueva' }, activas.map(tarjeta))),
        soloMira() ? null : paraHoy(activas)),
      archivadas.length ? h('div', { style: { marginTop: '20px' } },
        h('button', { class: 'link', onclick: () => { verArchivadas.valor = !verArchivadas.valor; cargar(); } },
          verArchivadas.valor ? 'Ocultar clases archivadas' : `Ver clases archivadas (${archivadas.length})`),
        verArchivadas.valor ? h('div', { class: 'grilla-nueva', style: { marginTop: '12px', opacity: '.75' } }, archivadas.map(tarjeta)) : null) : null);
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
        dato(esSuperadmin() || esDirectivo() ? 'Clases' : 'Mis clases', clases.length),
        dato('Crumb IA', 'Pistas', 'Te ayuda sin darte la respuesta', true));
    }
    const docente = esSuperadmin() || esDirectivo() ? clases : clases.filter((c) => c.miRol === 'docente');
    const revisar = docente.reduce((n, c) => n + (c.trabajos || []).filter((t) => t.estado === 'entregado').length, 0);
    const alumnos = docente.reduce((n, c) => n + (c.miembros || []).filter((m) => m.rol === 'alumno').length, 0);
    const semana = new Date(ahora.getTime() + 7 * 864e5);
    const vencen = activas.filter((t) => t.vence_at && new Date(t.vence_at) <= semana).length;
    return h('div', { class: 'resumen' },
      soloMira() ? dato('Clases', clases.length, 'en todo el colegio') : dato('Entregas para revisar', revisar, revisar ? 'Te están esperando' : 'Todo revisado', false, revisar > 0),
      dato('Tareas activas', activas.length, vencen ? `${vencen} vence${vencen === 1 ? '' : 'n'} esta semana` : `en ${clases.length} clase${clases.length === 1 ? '' : 's'}`, false, vencen > 0),
      dato('Alumnos', alumnos, `en ${docente.length} clase${docente.length === 1 ? '' : 's'}`),
      preguntasIA(docente));
  }

  function preguntasIA(clases) {
    const valor = h('b', null, '…');
    const nota = h('span', { class: 'dato-nota' }, 'Da pistas, no respuestas');
    const caja = h('div', { class: 'dato oscuro' }, h('span', { class: 'dato-titulo' }, 'Preguntas a Crumb IA'), valor, nota);
    const ids = clases.map((c) => c.id);
    if (!ids.length) { valor.textContent = '0'; return caja; }
    const desde = new Date(Date.now() - 30 * 864e5).toISOString();
    sb.from('crumb_chat').select('id', { count: 'exact', head: true }).eq('autor', 'alumno').in('clase_id', ids).gte('creado_at', desde)
      .then(({ count, error }) => { valor.textContent = error ? '—' : String(count || 0); if (!error) nota.textContent = (soloMira() ? 'de los alumnos' : 'de tus alumnos') + ', últimos 30 días'; });
    return caja;
  }

  function tarjeta(c) {
    const soyDocente = c.miRol === 'docente' || c.miRol === 'directivo';
    const ahora = new Date();
    const alumnos = (c.miembros || []).filter((m) => m.rol === 'alumno').length;
    const tareas = c.tareas || [];
    const trabajos = c.trabajos || [];
    const porVencer = (lista) => lista.filter((t) => t.vence_at && new Date(t.vence_at) > ahora).sort((x, y) => new Date(x.vence_at) - new Date(y.vence_at))[0]
      || lista.filter((t) => !t.vence_at).slice(-1)[0];
    let tarea, hechos, total, texto;
    if (soyDocente) {
      tarea = porVencer(tareas);
      total = alumnos;
      hechos = tarea ? Math.min(total, trabajos.filter((t) => t.tarea_id === tarea.id && t.estado !== 'borrador').length) : 0;
      texto = tarea ? `${hechos} de ${total} entregaron` : 'Sin tareas activas';
    } else {
      const listas = new Set(trabajos.filter((t) => t.estado !== 'borrador').map((t) => t.tarea_id));
      tarea = porVencer(tareas.filter((t) => !listas.has(t.id)));
      total = tareas.length;
      hechos = tareas.filter((t) => listas.has(t.id)).length;
      texto = total ? `${hechos} de ${total} tareas entregadas` : 'Todavía no hay tareas';
    }
    const pct = total ? Math.round((hechos / total) * 100) : 0;
    const cuando = tarea ? (tarea.vence_at ? `vence ${cuandoVence(tarea.vence_at)}` : 'sin vencimiento') : '';
    return h('article', { class: 'clase-card nueva' + (c.archivada ? ' archivada' : ''), 'data-buscar': `${c.nombre} ${c.curso || ''} ${nombreDe(c.docente) || ''}`.toLowerCase() },
      h('a', { class: 'cubrir', href: `#/clase/${c.id}`, 'aria-label': `Abrir ${c.nombre}` }),
      h('div', { class: 'banda', style: { background: c.color } },
        h('b', null, c.nombre),
        h('span', null, [c.curso, soyDocente ? `${alumnos} alumno${alumnos === 1 ? '' : 's'}` : `Prof. ${nombreDe(c.docente)}`].filter(Boolean).join(' · '))),
      h('div', { class: 'cuerpo' },
        h('span', { class: 'prox' }, tarea ? `${tarea.titulo} · ${cuando}` : (soyDocente ? 'No hay tareas por entregar' : '¡Estás al día!')),
        h('div', { class: 'barra-prog', style: { background: claro(c.color) } }, h('div', { style: { width: pct + '%', background: c.color } })),
        h('span', { class: 'muted' }, texto, c.archivada ? ' · Archivada' : '')));
  }

  function paraHoy(clases) {
    const ahora = new Date();
    const items = [];
    for (const c of clases) {
      const docente = c.miRol === 'docente';
      if (docente) {
        const porTarea = {};
        for (const t of c.trabajos || []) if (t.estado === 'entregado') porTarea[t.tarea_id] = (porTarea[t.tarea_id] || 0) + 1;
        for (const t of c.tareas || []) if (porTarea[t.id]) items.push({ n: porTarea[t.id], tono: 'ambar', titulo: `Corregir · ${t.titulo}`, sub: `${c.nombre} ${c.curso || ''}`, href: `#/tarea/${t.id}`, orden: 0 });
      } else if (c.miRol === 'alumno') {
        const listas = new Set((c.trabajos || []).filter((t) => t.estado !== 'borrador').map((t) => t.tarea_id));
        for (const t of c.tareas || []) {
          if (listas.has(t.id) || !t.vence_at) continue;
          const d = new Date(t.vence_at);
          if (d > ahora && d - ahora < 7 * 864e5) items.push({ n: d.getDate(), tono: 'azul', titulo: t.titulo, sub: `${c.nombre} · vence ${cuandoVence(t.vence_at)}`, href: `#/tarea/${t.id}`, orden: +d });
        }
      }
    }
    items.sort((x, y) => x.orden - y.orden);
    return h('aside', { class: 'para-hoy' },
      h('h2', { class: 'titulo-seccion' }, 'Para hoy'),
      h('div', { class: 'card lista-hoy' }, items.length ? items.slice(0, 6).map((i) => h('a', { href: i.href, class: 'item-hoy' },
        h('span', { class: 'num ' + i.tono }, String(i.n)),
        h('span', { class: 'txt' }, h('b', null, i.titulo), h('small', null, i.sub))))
        : h('p', { class: 'muted', style: { padding: '14px 0' } }, esAlumno() ? 'No tenés entregas esta semana.' : 'No hay nada para corregir. ¡Todo al día!')));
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

function cuandoVence(iso) {
  const d = new Date(iso), hoy = new Date();
  const dias = Math.round((new Date(d.toDateString()) - new Date(hoy.toDateString())) / 864e5);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'mañana';
  if (dias < 7) return 'el ' + d.toLocaleDateString('es-AR', { weekday: 'long' });
  return 'el ' + d.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' });
}
function claro(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#EEF2FF';
  const n = parseInt(m[1], 16), mix = (v) => Math.round(v + (255 - v) * 0.86);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

// Admin o directivo sin clases propias: solo mira, no corrige
function soloMira() {
  return esSuperadmin() || (esDirectivo() && !(clasesPropias > 0));
}
let clasesPropias = 0;
