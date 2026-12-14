// Alumnos en PC: la sesión dura lo que dura la pestaña.
// Al cerrar todas las pestañas de Crumb y volver a entrar, pide usuario y contraseña de nuevo.
// No aplica a celulares, tablets ni a la app instalada, ni a docentes/directivos.
const MARCA = 'crumb_cerrar_al_salir';   // localStorage: "esta sesión es de alumno en PC"
const VIVA = 'crumb_pestana_viva';       // sessionStorage: se borra solo al cerrar la pestaña
const canal = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('crumb-pestanas') : null;

const esPC = () => matchMedia('(pointer: fine)').matches
  && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone;
const leer = (st, k) => { try { return st.getItem(k); } catch { return null; } };

// Otras pestañas abiertas responden "sigo acá" para no cerrar su sesión
canal?.addEventListener('message', (e) => {
  if (e.data === '¿hay-alguien?' && leer(sessionStorage, VIVA)) canal.postMessage('sigo-aca');
});

// ¿Hay que cerrar la sesión guardada? (se llama antes de leerla)
export async function debeCerrarSesion() {
  if (!leer(localStorage, MARCA) || leer(sessionStorage, VIVA)) return false;
  if (!canal) return true;
  return new Promise((listo) => {
    const t = setTimeout(() => { canal.removeEventListener('message', oir); listo(true); }, 400);
    function oir(e) { if (e.data === 'sigo-aca') { clearTimeout(t); canal.removeEventListener('message', oir); listo(false); } }
    canal.addEventListener('message', oir);
    canal.postMessage('¿hay-alguien?');
  });
}

// Se llama cada vez que se sabe quién entró
export function marcarSesion(esAlumno) {
  try {
    if (esAlumno && esPC()) { localStorage.setItem(MARCA, '1'); sessionStorage.setItem(VIVA, '1'); }
    else { localStorage.removeItem(MARCA); }
  } catch { /* almacenamiento bloqueado: no hacemos nada */ }
}

export function olvidarMarca() {
  try { localStorage.removeItem(MARCA); sessionStorage.removeItem(VIVA); } catch { /* nada */ }
}
