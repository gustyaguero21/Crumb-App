// Conexión con Supabase. Los datos salen de config.js.
const cfg = window.CRUMB_CONFIG || {};

export const config = cfg;
export const configCargado = Boolean(window.CRUMB_CONFIG);
export const configurado = Boolean(
  cfg.SUPABASE_URL && cfg.SUPABASE_KEY &&
  !cfg.SUPABASE_URL.includes('TU-PROYECTO') && !cfg.SUPABASE_KEY.includes('PEGAR')
);

// Cada vez que se guarda, edita o borra algo, se avisa a la app ("crumb:cambio") para que la
// pantalla y el menú se pongan al día solos, sin recargar ni parpadear.
// No cuentan las cosas que ya son en tiempo real o que se guardan solas mientras escribís.
const SIN_AVISO = /\/rest\/v1\/(crumb_doc_cambios|crumb_chat|crumb_eventos|crumb_notificaciones|crumb_presencia)\b|\/rpc\/crumb_(compactar|iniciar_trabajo|puede_gestionar|docentes_activos|integrantes|validar_codigo)\b/;
async function fetchConAviso(url, opciones = {}) {
  const res = await fetch(url, opciones);
  const metodo = (opciones.method || 'GET').toUpperCase();
  const u = String(url);
  if (metodo !== 'GET' && metodo !== 'HEAD' && res.ok && u.includes('/rest/v1/') && !SIN_AVISO.test(u)) {
    setTimeout(() => window.dispatchEvent(new CustomEvent('crumb:cambio')), 0);
  }
  return res;
}

export const sb = configurado
  ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, {
      // Misma sesión que Planillas (mismo proyecto y mismo sitio): si entraste a una, entraste a la otra
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
      global: { fetch: fetchConAviso },
    })
  : null;

/** Estado compartido de la sesión */
export const estado = { usuario: null, perfil: null };

export const esAlumno = () => estado.perfil?.rol === 'alumno';
export const esDocente = () => ['docente', 'superadmin'].includes(estado.perfil?.rol);
export const esSuperadmin = () => estado.perfil?.rol === 'superadmin';
export const esDirectivo = () => (!!estado.perfil?.directivo || !!estado.gestor) && estado.perfil?.rol !== 'alumno';
export const puedeGestionar = () => !!estado.gestor || estado.perfil?.rol === 'superadmin';

const TRADUCCIONES = [
  [/invalid login credentials/i, 'Email o contraseña incorrectos.'],
  [/email not confirmed/i, 'Todavía no confirmaste tu email. Buscá el correo de Crumb (mirá también en spam).'],
  [/user already registered|already been registered/i, 'Ya existe una cuenta con ese email. Probá ingresar o recuperar la contraseña.'],
  [/database error saving new user/i, 'El código de registro no es válido o ya no está vigente.'],
  [/password should be at least|weak.?password/i, 'La contraseña es muy corta o muy fácil. Usá al menos 8 caracteres.'],
  [/rate limit|too many|over_email_send_rate_limit/i, 'Se hicieron demasiados intentos. Esperá unos minutos y probá de nuevo.'],
  [/failed to fetch|network/i, 'No hay conexión con el servidor. Revisá tu internet.'],
  [/jwt expired|invalid jwt/i, 'Tu sesión venció. Volvé a ingresar.'],
  [/permission denied|row-level security/i, 'No tenés permiso para hacer eso.'],
  [/same.?password|different from the old/i, 'La contraseña nueva tiene que ser distinta de la anterior.'],
];

export function traducir(error) {
  const msg = error?.message || String(error || '');
  for (const [re, txt] of TRADUCCIONES) if (re.test(msg)) return new Error(txt);
  return new Error(msg || 'Algo salió mal.');
}

/** Devuelve data o tira un error en castellano */
export function ok({ data, error }) {
  if (error) throw traducir(error);
  return data;
}

export async function rpc(nombre, args) {
  return ok(await sb.rpc(nombre, args));
}

/** Llama a una Edge Function y devuelve el JSON (o tira el error que mandó la función) */
export async function funcion(nombre, cuerpo) {
  const { data, error } = await sb.functions.invoke(nombre, { body: cuerpo });
  if (error) {
    let msg = error.message;
    let delServidor = false;
    try { const j = await error.context?.json(); if (j?.error) { msg = j.error; delServidor = true; } } catch { /* sin cuerpo */ }
    console.error(`Función ${nombre}:`, msg);
    // Lo que explica la función se muestra tal cual (sirve para encontrar el problema)
    throw delServidor ? new Error(msg) : traducir({ message: msg });
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

/** Lee todas las filas de una consulta paginando de a 1000 */
export async function todas(consulta) {
  const salida = [];
  for (let desde = 0; ; desde += 1000) {
    const lote = ok(await consulta().range(desde, desde + 999));
    salida.push(...lote);
    if (lote.length < 1000) return salida;
  }
}
