// Inicio: las clases de la persona.
import { sb, ok, rpc, estado, esDocente, esAlumno } from '../sb.js';
import { h, vaciar, icono, campo, formularioModal, cargando, vacio, nombreDe, toast } from '../ui.js';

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
        h('h1', null, `Hola, ${estado.perfil.nombre}`),
        h('p', null, esAlumno() ? 'Estas son tus clases.' : 'Tus clases y lo que tus alumnos tienen para hacer.')),
      h('div', { class: 'acciones' },
        esDocente() ? h('button', { class: 'pri', onclick: nuevaClase }, icono('mas'), 'Nueva clase') : null,
        esAlumno() ? h('button', { class: 'pri', onclick: unirse }, icono('mas'), 'Unirme a una clase') : null)),
    lista);

  async function cargar() {
    const filas = ok(await sb.from('crumb_miembros')
      .select('rol, clase:crumb_clases(id, nombre, curso, color, archivada, docente:crumb_perfiles!crumb_clases_docente_id_fkey(nombre, apellido))')
      .eq('usuario_id', estado.perfil.id));
    const clases = filas.filter((f) => f.clase).map((f) => ({ ...f.clase, miRol: f.rol }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const activas = clases.filter((c) => !c.archivada);
    const archivadas = clases.filter((c) => c.archivada);
    if (!clases.length) {
      vaciar(lista, h('div', { class: 'card' }, vacio('clases',
        esAlumno() ? 'Todavía no estás en ninguna clase. Pedile el código a tu profe.' : 'Todavía no tenés clases. Creá la primera.',
        esAlumno() ? h('button', { class: 'pri', onclick: unirse }, 'Unirme con un código') : h('button', { class: 'pri', onclick: nuevaClase }, 'Crear clase'))));
      return;
    }
    vaciar(lista,
      h('div', { class: 'grilla' }, activas.map(tarjeta)),
      archivadas.length ? h('div', { style: { marginTop: '20px' } },
        h('button', { class: 'link', onclick: () => { verArchivadas.valor = !verArchivadas.valor; cargar(); } },
          verArchivadas.valor ? 'Ocultar clases archivadas' : `Ver clases archivadas (${archivadas.length})`),
        verArchivadas.valor ? h('div', { class: 'grilla', style: { marginTop: '12px', opacity: '.75' } }, archivadas.map(tarjeta)) : null) : null);
  }

  function tarjeta(c) {
    return h('a', { class: 'clase-card', href: `#/clase/${c.id}` },
      h('div', { class: 'banda', style: { background: c.color } }, h('b', null, c.nombre), h('span', null, c.curso || ' ')),
      h('div', { class: 'cuerpo' },
        h('span', null, c.miRol === 'docente' ? 'Sos docente' : `Prof. ${nombreDe(c.docente)}`),
        c.archivada ? h('span', { class: 'badge' }, 'Archivada') : null));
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
