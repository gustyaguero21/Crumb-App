// Bloqueo de copiar / cortar / pegar / arrastrar para alumnos.
// Los intentos de pegar quedan registrados para el docente de la clase.
// Excepción: un campo con data-permitir-pegar (el enlace de Canva).
import { sb } from './sb.js';
import { toast } from './ui.js';

let activo = false;
let contexto = { claseId: null, trabajoId: null };
const ultimoAviso = {};

/** La vista actual avisa en qué clase/trabajo está el alumno */
export function fijarContexto(claseId = null, trabajoId = null) {
  contexto = { claseId, trabajoId };
}

export function registrar(tipo, caracteres) {
  const ahora = Date.now();
  if (ultimoAviso[tipo] && ahora - ultimoAviso[tipo] < 4000) return; // no llenar la base
  ultimoAviso[tipo] = ahora;
  if (!contexto.claseId) return;
  sb.from('crumb_eventos')
    .insert({ clase_id: contexto.claseId, trabajo_id: contexto.trabajoId, tipo, caracteres: caracteres ?? null })
    .then(({ error }) => { if (error) console.warn('No se registró el evento', error.message); });
}

const MENSAJES = {
  pegar: 'Pegar está desactivado en Crumb. Escribilo con tus palabras; si te trabás, pedile una migajita a Crumb.',
  copiar: 'Copiar está desactivado en Crumb.',
  cortar: 'Cortar está desactivado en Crumb.',
  soltar: 'Arrastrar texto está desactivado en Crumb.',
};

function permitido(e) {
  const t = e.target;
  return t instanceof Element && t.closest('[data-permitir-pegar]');
}

// Pegar o soltar IMÁGENES sí se permite dentro de los documentos (el editor inserta solo la imagen, nunca texto)
function esImagenEnDocumento(e, dt) {
  const t = e.target;
  if (!(t instanceof Element) || !t.closest('[data-pegar-imagenes]')) return false;
  return [...(dt?.items || [])].some((i) => i.kind === 'file' && i.type.startsWith('image/'))
    || [...(dt?.files || [])].some((f) => f.type.startsWith('image/'));
}

function bloquear(tipo, e, caracteres) {
  e.preventDefault();
  e.stopImmediatePropagation();
  toast(MENSAJES[tipo], true);
  registrar(tipo, caracteres);
}

const manejadores = {
  paste: (e) => { if (!permitido(e) && !esImagenEnDocumento(e, e.clipboardData)) bloquear('pegar', e, e.clipboardData?.getData('text')?.length); },
  copy: (e) => bloquear('copiar', e),
  cut: (e) => bloquear('cortar', e),
  drop: (e) => { if (!permitido(e) && !esImagenEnDocumento(e, e.dataTransfer)) bloquear('soltar', e, e.dataTransfer?.getData('text')?.length); },
  dragstart: (e) => { e.preventDefault(); },
  beforeinput: (e) => {
    if ((e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop' || e.inputType === 'insertFromPasteAsQuotation') && !permitido(e)) {
      bloquear(e.inputType === 'insertFromDrop' ? 'soltar' : 'pegar', e, e.data?.length);
    }
  },
};

export function activarIntegridad(siNo) {
  if (siNo === activo) return;
  activo = siNo;
  for (const [ev, fn] of Object.entries(manejadores)) {
    if (siNo) window.addEventListener(ev, fn, true);
    else window.removeEventListener(ev, fn, true);
  }
  document.body.classList.toggle('modo-alumno', siNo);
}

export const integridadActiva = () => activo;
