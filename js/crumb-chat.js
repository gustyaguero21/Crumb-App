// Panel de chat con Crumb IA (lo usan la página de la clase y el editor).
import { sb, ok, funcion, estado } from './sb.js';
import { h, vaciar, icono, markdownSeguro, logoCrumb, claseLogo } from './ui.js';

const SUGERENCIAS = [
  ['No entiendo la consigna', 'No entiendo bien la consigna. ¿Me ayudás a entenderla?'],
  ['¿Por dónde empiezo?', '¿Por dónde puedo empezar?'],
  ['Otra migajita', 'Dame otra migajita, por favor.'],
  ['Revisá mi idea', 'Te cuento mi idea y decime si voy bien: '],
];

/**
 * opciones: { claseId, trabajoId, lateral (en el editor), soloLectura, usuarioId (para que el docente lea) }
 */
export function crearPanelCrumb({ claseId, trabajoId = null, lateral = false, soloLectura = false, usuarioId = null }) {
  const mensajes = h('div', { class: 'mensajes', 'aria-live': 'polite' });
  const texto = h('textarea', { rows: 1, placeholder: 'Preguntale a Crumb…', 'aria-label': 'Mensaje para Crumb', maxlength: 1500 });
  const enviarBtn = h('button', { type: 'submit', class: 'pri icono-btn', 'aria-label': 'Enviar' }, icono('enviar'));
  const form = h('form', { class: 'form-chat' }, texto, enviarBtn);
  const restantes = h('small', null, 'Te ayuda con el material de tu profe');
  const cerrarBtn = h('button', { class: 'fantasma icono-btn cerrar-panel', 'aria-label': 'Cerrar Crumb', onclick: () => panel.classList.remove('abierto') }, icono('x'));

  const panel = h('section', { class: 'panel-crumb ' + (lateral ? 'lateral' : 'pagina-completa'), 'aria-label': 'Crumb IA' },
    h('div', { class: 'cabeza' },
      h('img', { src: logoCrumb(), alt: '', class: claseLogo || null }),
      h('div', null, h('b', null, 'Crumb IA'), restantes),
      cerrarBtn),
    mensajes,
    soloLectura ? null : h('div', { class: 'sugerencias' }, SUGERENCIAS.map(([t, m]) =>
      h('button', { type: 'button', onclick: () => { if (m.endsWith(': ')) { texto.value = m; texto.focus(); } else enviar(m); } }, t))),
    soloLectura ? null : form);

  const flotante = lateral && !soloLectura
    ? h('button', { class: 'pri boton-crumb-flotante', onclick: () => { panel.classList.add('abierto'); setTimeout(() => texto.focus(), 250); } },
      h('img', { src: logoCrumb(), alt: '', class: claseLogo || null }), 'Crumb')
    : null;

  function burbuja(autor, contenido, fuentes) {
    const el = h('div', { class: 'msg ' + (autor === 'alumno' ? 'yo' : 'crumb') });
    if (autor === 'alumno') el.textContent = contenido;
    else {
      el.innerHTML = markdownSeguro(contenido);
      const nombres = [...new Set((fuentes || []).map((f) => f.titulo).filter(Boolean))];
      if (nombres.length) el.append(h('div', { class: 'fuentes' }, 'Del material: ' + nombres.join(' · ')));
    }
    mensajes.append(el);
    mensajes.scrollTop = mensajes.scrollHeight;
    return el;
  }

  function bienvenida() {
    burbuja('crumb', soloLectura
      ? 'Conversación del alumno con Crumb.'
      : '¡Hola! Soy **Crumb**. No te voy a dar las respuestas, pero te acompaño paso a paso con pistas (*migajitas*) sacadas del material de tu profe. ¿En qué estás trabajando?');
  }

  async function cargarHistorial() {
    let q = sb.from('crumb_chat').select('id, autor, contenido, fuentes, creado_at')
      .eq('clase_id', claseId).eq('usuario_id', usuarioId || estado.perfil.id)
      .order('id', { ascending: false }).limit(60);
    q = trabajoId ? q.eq('trabajo_id', trabajoId) : q.is('trabajo_id', null);
    const filas = ok(await q).reverse();
    vaciar(mensajes);
    if (!filas.length) bienvenida();
    filas.forEach((f) => burbuja(f.autor, f.contenido, f.fuentes));
  }

  async function enviar(textoMsg) {
    const msg = (textoMsg ?? texto.value).trim();
    if (!msg || enviarBtn.disabled) return;
    texto.value = '';
    burbuja('alumno', msg);
    const pensando = h('div', { class: 'msg crumb' }, h('span', { class: 'spinner', style: { width: '16px', height: '16px', borderWidth: '2px' } }), ' Pensando una migajita…');
    mensajes.append(pensando);
    mensajes.scrollTop = mensajes.scrollHeight;
    enviarBtn.disabled = true;
    try {
      const r = await funcion('crumb-ia', { clase_id: claseId, trabajo_id: trabajoId, mensaje: msg });
      pensando.remove();
      burbuja('crumb', r.respuesta, r.fuentes);
      if (typeof r.restantes === 'number') restantes.textContent = `Te quedan ${r.restantes} mensajes hoy`;
    } catch (e) {
      pensando.remove();
      const el = burbuja('crumb', e.message || 'No pude responder ahora. Probá en un rato.');
      el.classList.add('error');
    } finally {
      enviarBtn.disabled = false;
      texto.focus();
    }
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); enviar(); });
  texto.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviar(); }
  });
  texto.addEventListener('input', () => { texto.style.height = 'auto'; texto.style.height = Math.min(texto.scrollHeight, 120) + 'px'; });

  cargarHistorial().catch((e) => { vaciar(mensajes); burbuja('crumb', 'No se pudo cargar la conversación: ' + e.message); });
  return { panel, flotante };
}
