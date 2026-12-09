// Muro de la clase: anuncios del docente, consultas de los alumnos y respuestas.
import { sb, ok, estado } from '../sb.js';
import { h, vaciar, icono, confirmar, cargando, vacio, toast, avisarError, fecha, nombreDe, avatar } from '../ui.js';

const MODOS = [
  ['todos', 'Todos pueden publicar y responder'],
  ['comentar', 'Los alumnos solo responden'],
  ['docente', 'Solo el docente publica'],
];

/** Texto con los enlaces https:// clickeables (todo lo demás, texto plano) */
function textoConEnlaces(texto) {
  const partes = [];
  let ultimo = 0;
  for (const m of texto.matchAll(/https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)]/g)) {
    partes.push(texto.slice(ultimo, m.index));
    partes.push(h('a', { href: m[0], target: '_blank', rel: 'noopener noreferrer' }, m[0]));
    ultimo = m.index + m[0].length;
  }
  partes.push(texto.slice(ultimo));
  return partes;
}

function hace(iso) {
  const seg = (Date.now() - new Date(iso)) / 1000;
  if (seg < 60) return 'recién';
  if (seg < 3600) return `hace ${Math.floor(seg / 60)} min`;
  if (seg < 86400) return `hace ${Math.floor(seg / 3600)} h`;
  return fecha(iso, true);
}

export async function muro(cont, { clase, soyDocente }) {
  const yo = estado.perfil.id;
  const lista = h('div', { class: 'muro-lista' }, cargando());
  const abiertos = new Set();   // publicaciones con todas las respuestas a la vista
  let modo = clase.muro_modo || 'todos';
  const puedePublicar = () => soyDocente || (modo === 'todos' && !clase.archivada);
  const puedeResponder = () => soyDocente || ((modo === 'todos' || modo === 'comentar') && !clase.archivada);

  // ---------- Escribir ----------
  const texto = h('textarea', { rows: 3, maxlength: 4000, placeholder: soyDocente ? 'Escribí un anuncio o un mensaje para la clase…' : 'Escribí tu consulta o algo para compartir con la clase…', 'aria-label': 'Nueva publicación' });
  const anuncio = h('input', { type: 'checkbox' });
  const publicarBtn = h('button', { class: 'pri', type: 'submit' }, icono('enviar'), 'Publicar');
  const form = h('form', { class: 'card muro-nuevo' },
    h('div', { class: 'muro-nuevo-fila' }, avatar(estado.perfil), texto),
    h('div', { class: 'acciones', style: { justifyContent: 'flex-end', marginTop: '10px' } },
      soyDocente ? h('label', { class: 'check', style: { margin: '0 auto 0 0' } }, anuncio, 'Marcar como anuncio') : null,
      publicarBtn));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = texto.value.trim();
    if (!t) return;
    publicarBtn.disabled = true;
    try {
      ok(await sb.from('crumb_muro').insert({ clase_id: clase.id, texto: t, anuncio: soyDocente && anuncio.checked }));
      texto.value = '';
      anuncio.checked = false;
      await cargar();
    } catch (err) { avisarError(err); } finally { publicarBtn.disabled = false; }
  });

  const avisoModo = h('p', { class: 'info muro-aviso' });
  const zonaEscribir = h('div');
  function dibujarZonaEscribir() {
    vaciar(zonaEscribir,
      puedePublicar() ? form : null,
      !soyDocente && !puedePublicar() ? (avisoModo.textContent = clase.archivada ? 'La clase está archivada: el muro es solo para leer.'
        : modo === 'comentar' ? 'En esta clase los alumnos pueden responder las publicaciones del docente.'
          : 'En esta clase solo el docente publica en el muro.', avisoModo) : null);
  }

  // ---------- Ajuste del docente ----------
  let ajuste = null;
  if (soyDocente) {
    const sel = h('select', { 'aria-label': 'Quién puede publicar', style: { width: 'auto', minHeight: '36px', padding: '4px 8px' } },
      MODOS.map(([v, t]) => h('option', { value: v, selected: v === modo }, t)));
    sel.addEventListener('change', async () => {
      try {
        ok(await sb.from('crumb_clases').update({ muro_modo: sel.value }).eq('id', clase.id));
        modo = sel.value; clase.muro_modo = modo; toast('Listo');
        dibujarZonaEscribir(); await cargar();
      } catch (err) { sel.value = modo; avisarError(err); }
    });
    ajuste = h('div', { class: 'muro-ajuste' }, h('span', { class: 'muted' }, 'En el muro:'), sel);
  }

  // ---------- Publicaciones ----------
  function respuesta(r, post) {
    const puedoBorrar = r.autor_id === yo || soyDocente;
    return h('div', { class: 'muro-resp' },
      avatar(r.autor || {}),
      h('div', { class: 'muro-resp-cuerpo' },
        h('div', { class: 'muro-meta' }, h('b', null, nombreDe(r.autor)), r.autor?.rol !== 'alumno' ? h('span', { class: 'badge azul' }, 'Docente') : null,
          h('small', null, hace(r.creado_at))),
        h('p', { class: 'muro-texto' }, textoConEnlaces(r.texto))),
      puedoBorrar ? h('button', { class: 'fantasma icono-btn chico', title: 'Borrar respuesta', 'aria-label': 'Borrar respuesta', onclick: async () => {
        if (!await confirmar('¿Borrar esta respuesta?', { peligro: true, boton: 'Borrar' })) return;
        try { ok(await sb.from('crumb_muro_respuestas').delete().eq('id', r.id)); await cargar(); } catch (e) { avisarError(e); }
      } }, icono('papelera')) : null);
  }

  function publicacion(p) {
    const resps = (p.respuestas || []).sort((a, b) => new Date(a.creado_at) - new Date(b.creado_at));
    const mostrar = abiertos.has(p.id) || resps.length <= 3 ? resps : resps.slice(-2);
    const puedoBorrar = p.autor_id === yo || soyDocente;
    const inputResp = h('input', { placeholder: 'Responder…', maxlength: 2000, 'aria-label': 'Responder' });
    const formResp = h('form', { class: 'muro-responder' }, avatar(estado.perfil), inputResp,
      h('button', { type: 'submit', class: 'pri icono-btn', 'aria-label': 'Enviar respuesta' }, icono('enviar')));
    formResp.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = inputResp.value.trim();
      if (!t) return;
      inputResp.disabled = true;
      try { ok(await sb.from('crumb_muro_respuestas').insert({ post_id: p.id, texto: t })); abiertos.add(p.id); await cargar(); }
      catch (err) { avisarError(err); inputResp.disabled = false; }
    });

    return h('article', { class: 'card muro-post' + (p.anuncio ? ' anuncio' : '') + (p.fijado ? ' fijado' : '') },
      h('header', { class: 'muro-cabeza' },
        avatar(p.autor || {}),
        h('div', { class: 'muro-meta' },
          h('b', null, nombreDe(p.autor)),
          p.autor?.rol !== 'alumno' ? h('span', { class: 'badge azul' }, 'Docente') : null,
          h('small', null, hace(p.creado_at))),
        h('div', { class: 'muro-etiquetas' },
          p.fijado ? h('span', { class: 'badge verde' }, 'Fijado') : null,
          p.anuncio ? h('span', { class: 'badge ambar' }, 'Anuncio') : null,
          soyDocente ? h('button', { class: 'fantasma chico', title: p.fijado ? 'Desfijar' : 'Fijar arriba', onclick: async () => {
            try { ok(await sb.from('crumb_muro').update({ fijado: !p.fijado }).eq('id', p.id)); await cargar(); } catch (e) { avisarError(e); }
          } }, p.fijado ? 'Desfijar' : 'Fijar') : null,
          puedoBorrar ? h('button', { class: 'fantasma icono-btn chico', title: 'Borrar publicación', 'aria-label': 'Borrar publicación', onclick: async () => {
            if (!await confirmar('¿Borrar esta publicación y sus respuestas?', { peligro: true, boton: 'Borrar' })) return;
            try { ok(await sb.from('crumb_muro').delete().eq('id', p.id)); await cargar(); } catch (e) { avisarError(e); }
          } }, icono('papelera')) : null)),
      h('p', { class: 'muro-texto principal-texto' }, textoConEnlaces(p.texto)),
      resps.length || puedeResponder() ? h('div', { class: 'muro-respuestas' },
        resps.length > mostrar.length ? h('button', { class: 'link', style: { marginBottom: '8px' }, onclick: () => { abiertos.add(p.id); cargar(); } },
          `Ver las ${resps.length} respuestas`) : null,
        mostrar.map((r) => respuesta(r, p)),
        puedeResponder() ? formResp : null) : null);
  }

  async function cargar() {
    const filas = ok(await sb.from('crumb_muro')
      .select('*, autor:crumb_perfiles(id, nombre, apellido, rol), respuestas:crumb_muro_respuestas(*, autor:crumb_perfiles(id, nombre, apellido, rol))')
      .eq('clase_id', clase.id)
      .order('fijado', { ascending: false }).order('creado_at', { ascending: false })
      .limit(60));
    vaciar(lista, filas.length ? filas.map(publicacion)
      : h('div', { class: 'card' }, vacio('chat', soyDocente ? 'Todavía no hay nada en el muro. Publicá un anuncio de bienvenida.' : 'Todavía no hay nada en el muro.')));
  }

  dibujarZonaEscribir();
  vaciar(cont, ajuste, zonaEscribir, lista);
  await cargar();

  // En vivo: si alguien publica o responde, se actualiza solo
  let timer;
  const refrescar = () => { clearTimeout(timer); timer = setTimeout(() => cargar().catch(() => {}), 400); };
  const canal = sb.channel(`muro-${clase.id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'crumb_muro', filter: `clase_id=eq.${clase.id}` }, refrescar)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'crumb_muro_respuestas', filter: `clase_id=eq.${clase.id}` }, refrescar)
    .subscribe();
  const cadaMinuto = setInterval(refrescar, 60000);   // también actualiza los "hace X min" y lo borrado
  return () => { clearTimeout(timer); clearInterval(cadaMinuto); sb.removeChannel(canal); };
}
