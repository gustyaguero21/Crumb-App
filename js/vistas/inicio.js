// Inicio: las clases de la persona.
import { sb, ok, rpc, estado, esDocente, esAlumno, esDirectivo, esSuperadmin } from '../sb.js';
import { h, vaciar, icono, campo, formularioModal, cargando, vacio, nombreDe, toast, codigoLindo, logoCrumb } from '../ui.js';

export const COLORES_CLASE = [
  ['#003794', 'Azul colegio'], ['#2c8a26', 'Verde colegio'], ['#0b4fc0', 'Azul claro'], ['#7c3aed', 'Violeta'],
  ['#b45309', 'Naranja'], ['#0e7490', 'Turquesa'], ['#be185d', 'Fucsia'], ['#334155', 'Gris'],
];

export async function render(main) {
  const lista = h('div', null, cargando());
  const verArchivadas = { valor: false };
  const sub = h('p', { class: 'ini-sub' }, fechaLarga());
  vaciar(main,
    h('div', { class: 'ini-cab' },
      h('div', null, h('h1', { class: 'ini-h1' }, `${esAlumno() ? 'Hola' : saludo()}, ${(estado.perfil.nombre || '').split(/\s+/)[0]}`), sub),
      h('div', { class: 'ini-acc' },
        esDocente() && !esSuperadmin() ? h('button', { class: 'pri', onclick: nuevaClase }, icono('mas'), 'Nueva clase') : null,
        esAlumno() ? h('button', { class: 'pri', onclick: unirse }, icono('mas'), 'Unirme a una clase') : null)),
    lista);

  async function cargar() {
    const sel = `id, nombre, curso, color, archivada, codigo,
        docente:crumb_perfiles!crumb_clases_docente_id_fkey(id, nombre, apellido),
        miembros:crumb_miembros(rol), tareas:crumb_tareas(id, titulo, vence_at), trabajos:crumb_trabajos(tarea_id, estado)`;
    const filas = ok(await sb.from('crumb_miembros').select(`rol, clase:crumb_clases(${sel})`).eq('usuario_id', estado.perfil.id));
    let clases = filas.filter((f) => f.clase).map((f) => ({ ...f.clase, miRol: f.rol }));
    clasesPropias = clases.filter((c) => c.miRol === 'docente').length;
    if (esDirectivo() || esSuperadmin()) {
      // Directivo: ve todas las clases del colegio (las que no son suyas, solo para mirar)
      const mias = new Set(clases.map((c) => c.id));
      const todasLasClases = ok(await sb.from('crumb_clases').select(sel));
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
    const titulo = esAlumno() ? 'Mis materias' : soloMira() ? 'Clases' : 'Mis clases';
    const izq = [];
    if (esAlumno()) izq.push(paraSemana(activas));
    izq.push(h('div', { class: 'card ini-card' },
      h('div', { class: 'ini-card-cab' }, h('div', null, h('h2', null, titulo), h('small', null, 'Tocá una clase para entrar'))),
      h('div', { class: 'ini-clases' }, activas.map(tarjeta),
        esDocente() && !esSuperadmin() ? h('button', { class: 'ini-nueva', onclick: nuevaClase }, h('span', { class: 'ini-ic ic-azul grande' }, icono('mas')), 'Crear una clase') : null),
      archivadas.length ? h('div', { class: 'ini-archivadas' },
        h('button', { class: 'link', onclick: () => { verArchivadas.valor = !verArchivadas.valor; cargar(); } },
          verArchivadas.valor ? 'Ocultar clases archivadas' : `Ver clases archivadas (${archivadas.length})`),
        verArchivadas.valor ? h('div', { class: 'ini-clases', style: { opacity: '.75', padding: '12px 0 0' } }, archivadas.map(tarjeta)) : null) : null));
    if (!esAlumno() && !soloMira()) izq.push(paraCorregir());
    vaciar(lista,
      resumen(activas),
      h('div', { class: 'ini-grid' },
        h('div', { class: 'ini-col' }, izq),
        h('div', { class: 'ini-col' }, soloMira() ? null : hoy(activas), panelIA(activas))));
  }

  function kpi(ic, tono, titulo, valor, chico, pie) {
    return h('div', { class: 'ini-kpi' },
      h('div', { class: 'et' }, h('span', { class: 'ini-ic ic-' + tono }, icono(ic)), titulo),
      h('div', { class: 'val' }, valor, chico ? h('small', null, chico) : null),
      pie || null);
  }
  const delta = (txt, tono = '') => h('span', { class: 'ini-delta ' + tono }, txt);
  const barra = (pct) => h('div', { class: 'ini-barra' }, h('i', { style: { width: Math.max(0, Math.min(100, pct)) + '%' } }));

  function resumen(clases) {
    const ahora = new Date();
    if (esAlumno()) {
      let pend = 0, hechas = 0, hoyV = 0;
      for (const c of clases) {
        const listas = new Set((c.trabajos || []).filter((t) => t.estado !== 'borrador').map((t) => t.tarea_id));
        for (const t of c.tareas || []) {
          if (listas.has(t.id)) hechas++; else { pend++; if (t.vence_at && new Date(t.vence_at).toDateString() === ahora.toDateString()) hoyV++; }
        }
      }
      sub.textContent = `${fechaLarga()} · ${pend ? `Tenés ${pend} tarea${pend === 1 ? '' : 's'} por hacer` : '¡Estás al día!'}`;
      const tot = pend + hechas;
      return h('div', { class: 'ini-kpis' },
        kpi('tarea', 'oro', 'Por hacer', String(pend), null, pend ? delta(hoyV ? `${hoyV} vence${hoyV === 1 ? '' : 'n'} hoy` : 'Revisá las fechas', hoyV ? 'baja' : 'oro') : delta('¡Al día!', 'sube')),
        kpi('check', 'verde', 'Entregadas', String(hechas), tot ? `/ ${tot}` : null, barra(tot ? hechas / tot * 100 : 0)),
        kpi('clases', 'azul', 'Mis materias', String(clases.length)),
        kpi('chispa', 'violeta', 'Crumb IA', 'Pistas', null, delta('Te ayuda sin darte la respuesta')));
    }
    const docente = soloMira() ? clases : clases.filter((c) => c.miRol === 'docente');
    const revisar = docente.reduce((n, c) => n + (c.trabajos || []).filter((t) => t.estado === 'entregado').length, 0);
    const alumnos = docente.reduce((n, c) => n + (c.miembros || []).filter((m) => m.rol === 'alumno').length, 0);
    // Entregas de tareas que ya vencieron: cuántas llegaron
    let esperadas = 0, llegaron = 0;
    for (const c of docente) {
      const al = (c.miembros || []).filter((m) => m.rol === 'alumno').length;
      for (const t of c.tareas || []) {
        if (!t.vence_at || new Date(t.vence_at) > ahora) continue;
        esperadas += al;
        llegaron += Math.min(al, (c.trabajos || []).filter((x) => x.tarea_id === t.id && x.estado !== 'borrador').length);
      }
    }
    const pct = esperadas ? Math.round(llegaron / esperadas * 100) : null;
    const semana = new Date(ahora.getTime() + 7 * 864e5);
    const vencen = docente.flatMap((c) => c.tareas || []).filter((t) => t.vence_at && new Date(t.vence_at) > ahora && new Date(t.vence_at) <= semana).length;
    if (!soloMira()) sub.textContent = `${fechaLarga()} · ${revisar ? `Tenés ${revisar} trabajo${revisar === 1 ? '' : 's'} para corregir` : 'No tenés nada para corregir'}${vencen ? ` y ${vencen} tarea${vencen === 1 ? '' : 's'} que vence${vencen === 1 ? '' : 'n'} esta semana` : ''}`;
    else sub.textContent = `${fechaLarga()} · ${clases.length} clases en el colegio`;
    return h('div', { class: 'ini-kpis' },
      kpi('clases', 'azul', soloMira() ? 'Clases' : 'Clases activas', String(docente.length), `· ${alumnos} alumnos`, delta(vencen ? `${vencen} tarea${vencen === 1 ? '' : 's'} vence${vencen === 1 ? '' : 'n'} esta semana` : 'Sin vencimientos esta semana')),
      soloMira()
        ? kpi('tarea', 'oro', 'Tareas', String(docente.reduce((n, c) => n + (c.tareas || []).length, 0)))
        : kpi('check', 'oro', 'Para corregir', String(revisar), null, delta(revisar ? 'Te están esperando' : 'Todo corregido', revisar ? 'oro' : 'sube')),
      kpi('subir', 'verde', 'Entregas a tiempo', pct == null ? '—' : String(pct), pct == null ? null : '%', pct == null ? delta('Todavía no venció ninguna tarea') : barra(pct)),
      preguntasIA(docente));
  }

  function preguntasIA(clases) {
    const valor = h('span', null, '…');
    const pie = delta('Da pistas, no respuestas');
    const caja = kpi('chispa', 'violeta', 'Preguntas a Crumb IA', valor, 'hoy', pie);
    const ids = clases.map((c) => c.id);
    if (!ids.length) { valor.textContent = '0'; return caja; }
    const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
    const ayer0 = new Date(hoy0.getTime() - 864e5);
    const contar = (desde, hasta) => {
      let q = sb.from('crumb_chat').select('id', { count: 'exact', head: true }).eq('autor', 'alumno').in('clase_id', ids).gte('creado_at', desde.toISOString());
      if (hasta) q = q.lt('creado_at', hasta.toISOString());
      return q;
    };
    Promise.all([contar(hoy0), contar(ayer0, hoy0)]).then(([a, b]) => {
      if (a.error) { valor.textContent = '—'; return; }
      const n = a.count || 0, m = b.count || 0;
      valor.textContent = String(n);
      pie.textContent = n === m ? `Igual que ayer (${m})` : n > m ? `▲ ${n - m} más que ayer` : `▼ ${m - n} menos que ayer`;
      pie.className = 'ini-delta ' + (n > m ? 'sube' : '');
    });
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
      texto = total ? `${hechos} de ${total} hechas` : 'Sin tareas';
    }
    const pct = total ? Math.round((hechos / total) * 100) : 0;
    const col = c.color || '#003794';
    return h('article', { class: 'ini-clase' + (c.archivada ? ' archivada' : ''), 'data-buscar': `${c.nombre} ${c.curso || ''} ${nombreDe(c.docente) || ''}`.toLowerCase() },
      h('a', { class: 'cubrir', href: `#/clase/${c.id}`, 'aria-label': `Abrir ${c.nombre}` }),
      h('div', { class: 'ini-portada', style: { background: `linear-gradient(135deg, ${col}, ${oscurecer(col, 0.28)})` } },
        h('b', null, c.nombre),
        h('small', null, [c.curso, soyDocente ? `${alumnos} alumno${alumnos === 1 ? '' : 's'}` : `Prof. ${nombreDe(c.docente)}`].filter(Boolean).join(' · ')),
        soyDocente && c.codigo ? h('span', { class: 'cod' }, codigoLindo(c.codigo)) : null),
      h('div', { class: 'ini-cuerpo' },
        h('div', { class: 'ini-prox' }, h('span', { class: 'ini-ic ic-azul' }, icono('calendario')),
          h('span', null, h('b', null, tarea ? tarea.titulo : (soyDocente ? 'No hay tareas por entregar' : '¡Estás al día!')),
            tarea ? (tarea.vence_at ? `Vence ${cuandoVence(tarea.vence_at)}` : 'Sin vencimiento') : 'Todo al día')),
        h('div', { class: 'ini-fila-prog' }, barra(pct), h('span', null, texto)),
        c.archivada ? h('small', { class: 'muted' }, 'Archivada') : null));
  }

  function hoy(clases) {
    const ahora = new Date();
    const items = [];
    for (const c of clases) {
      const docente = c.miRol === 'docente';
      const listas = new Set((c.trabajos || []).filter((t) => t.estado !== 'borrador').map((t) => t.tarea_id));
      for (const t of c.tareas || []) {
        if (!t.vence_at) continue;
        const d = new Date(t.vence_at);
        if (d < ahora - 864e5 || d - ahora > 7 * 864e5) continue;
        if (!docente && listas.has(t.id)) continue;
        const al = (c.miembros || []).filter((m) => m.rol === 'alumno').length;
        const faltan = docente ? Math.max(0, al - (c.trabajos || []).filter((x) => x.tarea_id === t.id && x.estado !== 'borrador').length) : 0;
        items.push({ d, t, c, sub: docente ? `${c.nombre} ${c.curso || ''} · ${faltan ? `faltan ${faltan} entrega${faltan === 1 ? '' : 's'}` : 'entregaron todos'}` : `${c.nombre} ${c.curso || ''}` });
      }
    }
    items.sort((x, y) => x.d - y.d);
    return h('div', { class: 'card ini-card' },
      h('div', { class: 'ini-card-cab' }, h('div', null, h('h2', null, 'Esta semana'), h('small', null, esAlumno() ? 'Lo que tenés que entregar' : 'Tareas que vencen'))),
      h('div', { class: 'ini-lista' }, items.length ? items.slice(0, 6).map(({ d, t, c, sub }) => {
        const hoyMismo = d.toDateString() === ahora.toDateString();
        return h('a', { class: 'ini-item', href: `#/tarea/${t.id}` },
          h('span', { class: 'ini-hora' }, hoyMismo ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) : d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' })),
          h('span', { class: 'ini-linea' }, h('i', { style: { borderColor: hoyMismo || d < ahora ? '#b42318' : (c.color || '#003794') } })),
          h('span', { class: 'ini-txt' }, h('b', null, (hoyMismo ? 'Vence hoy: ' : '') + t.titulo), h('small', null, sub)));
      }) : h('p', { class: 'muted', style: { padding: '12px 10px' } }, esAlumno() ? 'No tenés entregas esta semana. ¡Bien!' : 'No vence ninguna tarea esta semana.')));
  }

  function paraCorregir() {
    const caja = h('div', { class: 'ini-lista' }, cargando());
    const card = h('div', { class: 'card ini-card' },
      h('div', { class: 'ini-card-cab' }, h('div', null, h('h2', null, 'Para corregir'), h('small', null, 'Lo último que entregaron')), h('a', { class: 'ini-link', href: '#/corregir' }, 'Ver todo')),
      caja);
    sb.from('crumb_trabajos')
      .select('id, titulo, entregado_at, tarea:crumb_tareas(id, titulo, vence_at, clase:crumb_clases(id, nombre, curso, color)), miembros:crumb_trabajo_miembros(usuario:crumb_perfiles(nombre, apellido))')
      .eq('estado', 'entregado').order('entregado_at', { ascending: false }).limit(5)
      .then(({ data, error }) => {
        if (error || !data?.length) { vaciar(caja, h('p', { class: 'muted', style: { padding: '12px 10px' } }, 'No hay nada para corregir. ¡Todo al día!')); return; }
        vaciar(caja, data.map((t) => {
          const nombres = (t.miembros || []).map((m) => m.usuario).filter(Boolean);
          const primero = nombres[0] || {};
          const tarde = t.tarea?.vence_at && t.entregado_at && new Date(t.entregado_at) > new Date(t.tarea.vence_at);
          return h('a', { class: 'ini-item', href: `#/trabajo/${t.id}` },
            h('span', { class: 'ini-av', style: { background: t.tarea?.clase?.color || '#003794' } }, ((primero.nombre || '?')[0] + (primero.apellido || ' ')[0]).toUpperCase()),
            h('span', { class: 'ini-txt' }, h('b', null, nombres.map((u) => `${u.nombre} ${u.apellido}`).join(', ') || 'Alumno'),
              h('small', null, `${t.tarea?.titulo || t.titulo} · ${t.tarea?.clase?.nombre || ''} ${t.tarea?.clase?.curso || ''} · ${t.entregado_at ? haceCuanto(t.entregado_at) : ''}`)),
            h('span', { class: 'ini-chip ' + (tarde ? 'c-azul' : 'c-oro') }, tarde ? 'Tarde' : 'Nuevo'));
        }));
      });
    return card;
  }

  function paraSemana(clases) {
    const ahora = new Date();
    const items = [];
    for (const c of clases) {
      const mios = new Map((c.trabajos || []).map((t) => [t.tarea_id, t.estado]));
      for (const t of c.tareas || []) {
        const est = mios.get(t.id);
        if (est && est !== 'borrador') continue;
        items.push({ t, c, est, d: t.vence_at ? new Date(t.vence_at) : null });
      }
    }
    items.sort((x, y) => (x.d || 9e15) - (y.d || 9e15));
    return h('div', { class: 'card ini-card' },
      h('div', { class: 'ini-card-cab' }, h('div', null, h('h2', null, 'Para hacer'), h('small', null, 'Lo más urgente primero'))),
      items.length ? h('div', { class: 'ini-pends' }, items.slice(0, 6).map(({ t, c, est, d }) => {
        const vencida = d && d < ahora, hoyMismo = d && d.toDateString() === ahora.toDateString();
        return h('a', { class: 'ini-pend' + (vencida || hoyMismo ? ' urg' : ''), href: `#/tarea/${t.id}`, style: { borderLeftColor: vencida || hoyMismo ? '' : (c.color || '#003794') } },
          h('span', { class: 'sup' }, h('span', { class: 'punto', style: { background: c.color || '#003794' } }), `${c.nombre} ${c.curso || ''}`,
            h('span', { class: 'ini-chip ' + (vencida ? 'c-mal' : hoyMismo ? 'c-mal' : 'c-azul') }, vencida ? 'Vencida' : d ? (hoyMismo ? 'Vence hoy' : cuandoVence(t.vence_at).replace(/^el /, '')) : 'Sin fecha')),
          h('b', null, t.titulo),
          h('small', { class: 'muted' }, est === 'borrador' ? 'Empezada · seguí cuando quieras' : 'Sin empezar'));
      })) : h('p', { class: 'muted', style: { padding: '16px 18px' } }, 'No tenés nada pendiente. ¡Bien!'));
  }

  function panelIA(clases) {
    const cuerpo = h('div', { class: 'ia-in' }, h('p', null, esAlumno()
      ? 'Crumb te da pistas con el material de tu profe para que llegues vos a la respuesta. Entrá a una tarea y tocá Crumb IA.'
      : 'Acá vas a ver en qué tareas preguntan más tus alumnos.'));
    const card = h('div', { class: 'card ini-card ia-card' },
      h('div', { class: 'ini-card-cab' }, h('span', { class: 'ia-logo' }, h('img', { src: logoCrumb(), alt: '' })),
        h('div', null, h('h2', null, 'Crumb IA'), h('small', null, esAlumno() ? 'Tu ayudante para estudiar' : 'Dónde preguntaron más esta semana'))),
      cuerpo);
    const ids = clases.filter((c) => esAlumno() || soloMira() || c.miRol === 'docente').map((c) => c.id);
    if (esAlumno() || !ids.length) return card;
    const desde = new Date(Date.now() - 7 * 864e5).toISOString();
    sb.from('crumb_chat').select('clase_id, trabajo:crumb_trabajos(tarea:crumb_tareas(id, titulo))').eq('autor', 'alumno').in('clase_id', ids).gte('creado_at', desde).limit(1000)
      .then(({ data, error }) => {
        if (error) return;
        const cuenta = new Map();
        for (const f of data || []) {
          const t = f.trabajo?.tarea; const c = clases.find((x) => x.id === f.clase_id);
          const clave = t ? t.id : 'c' + f.clase_id;
          const nombre = t ? t.titulo : `${c?.nombre || 'Clase'} (chat general)`;
          const v = cuenta.get(clave) || { nombre, n: 0, sub: `${c?.nombre || ''} ${c?.curso || ''}` }; v.n++; cuenta.set(clave, v);
        }
        const top = [...cuenta.values()].sort((a, b) => b.n - a.n).slice(0, 4);
        if (!top.length) { vaciar(cuerpo, h('p', null, 'Esta semana tus alumnos todavía no le preguntaron nada a Crumb.')); return; }
        const max = top[0].n;
        vaciar(cuerpo,
          h('div', { class: 'ia-temas' }, top.map((t) => h('div', { class: 'ia-tema', title: t.sub },
            h('span', null, t.nombre), h('span', { class: 'ini-barra' }, h('i', { style: { width: Math.round(t.n / max * 100) + '%' } })), h('em', null, String(t.n))))),
          h('p', null, top[0].n >= 5 ? h('span', null, 'En ', h('b', null, top[0].nombre), ` hubo ${top[0].n} preguntas. Quizás convenga repasarlo en clase.`) : 'Pocas preguntas esta semana: parece que vienen entendiendo.'));
      });
    return card;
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

function fechaLarga() {
  const t = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function haceCuanto(iso) {
  const min = Math.round((Date.now() - new Date(iso)) / 6e4);
  if (min < 60) return `hace ${Math.max(1, min)} min`;
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`;
  return new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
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
