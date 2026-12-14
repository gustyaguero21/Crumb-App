// Sincroniza un documento Yjs entre compañeros usando Supabase:
// cada cambio se guarda en crumb_doc_cambios y llega a los demás por Realtime.
import { Y } from '../vendor/editor.js';
import { sb, ok, estado } from './sb.js';

const aB64 = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const deB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

const REMOTO = 'remoto';
const COMPACTAR_DESDE = 120;   // filas: si hay más, se juntan en una sola

/**
 * alEstado(texto) informa "Guardando…", "Guardado", etc.
 * alPresencia(lista) recibe quién está conectado ahora.
 */
export async function abrirDocumento({ trabajoId, puedeEscribir, alEstado = () => {}, alPresencia = () => {} }) {
  const ydoc = new Y.Doc();
  let pendientes = [];
  let timer = null;
  let enviando = false;
  let cerrado = false;
  let ultimoId = 0;

  const aplicar = (fila) => {
    if (!fila?.cambio) return;
    try { Y.applyUpdate(ydoc, deB64(fila.cambio), REMOTO); } catch (e) { console.warn('Cambio inválido', e); }
    if (fila.id > ultimoId) ultimoId = fila.id;
  };

  // 1) Escuchar antes de cargar para no perder nada (Yjs ignora repetidos)
  // Si quedó abierto un canal del mismo documento (por ejemplo, al volver rápido a la misma pantalla), se cierra antes
  for (const viejo of sb.getChannels().filter((c) => c.topic === `realtime:doc-${trabajoId}`)) await sb.removeChannel(viejo);
  const canal = sb.channel(`doc-${trabajoId}`, { config: { presence: { key: estado.perfil.id } } });
  canal.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crumb_doc_cambios', filter: `trabajo_id=eq.${trabajoId}` }, async (p) => {
    if (p.new?.cambio) aplicar(p.new);
    else if (p.new?.id) {   // muy grande para llegar por Realtime: se busca
      const { data } = await sb.from('crumb_doc_cambios').select('id, cambio').eq('id', p.new.id).maybeSingle();
      aplicar(data);
    }
  });
  canal.on('presence', { event: 'sync' }, () => {
    const lista = Object.values(canal.presenceState()).map((v) => v[0]).filter(Boolean);
    alPresencia(lista);
  });
  canal.subscribe(async (s) => {
    if (s === 'SUBSCRIBED') {
      await canal.track({ id: estado.perfil.id, nombre: estado.perfil.nombre, apellido: estado.perfil.apellido });
    } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') alEstado('Sin conexión en vivo');
  });

  // 2) Cargar todo lo guardado
  let filas = 0;
  for (let desde = 0; ; desde += 500) {
    const lote = ok(await sb.from('crumb_doc_cambios').select('id, cambio').eq('trabajo_id', trabajoId).order('id').range(desde, desde + 499));
    Y.transact(ydoc, () => lote.forEach(aplicar), REMOTO);
    filas += lote.length;
    if (lote.length < 500) break;
  }

  // 3) Juntar el historial si creció mucho
  if (puedeEscribir && filas > COMPACTAR_DESDE) {
    sb.rpc('crumb_compactar', { p_trabajo: trabajoId, p_estado: aB64(Y.encodeStateAsUpdate(ydoc)), p_hasta: ultimoId })
      .then(({ error }) => { if (error) console.warn('No se compactó', error.message); });
  }

  // 4) Mandar mis cambios (agrupados cada medio segundo)
  async function enviar() {
    timer = null;
    if (enviando || !pendientes.length) return;
    enviando = true;
    const lote = pendientes;
    pendientes = [];
    const cambio = aB64(Y.mergeUpdates(lote));
    alEstado('Guardando…');
    const { error } = await sb.from('crumb_doc_cambios').insert({ trabajo_id: trabajoId, cambio });
    enviando = false;
    if (error) {
      pendientes = lote.concat(pendientes);
      alEstado(/row-level|permission/i.test(error.message) ? 'No se puede guardar (¿ya se entregó?)' : 'Sin conexión: se guarda al volver');
      if (!cerrado && !/row-level|permission/i.test(error.message)) timer = setTimeout(enviar, 4000);
      return;
    }
    alEstado('Guardado');
    if (pendientes.length && !timer) timer = setTimeout(enviar, 300);
  }

  const alActualizar = (update, origen) => {
    if (origen === REMOTO || !puedeEscribir) return;
    pendientes.push(update);
    alEstado('Cambios sin guardar…');
    if (!timer) timer = setTimeout(enviar, 500);
  };
  ydoc.on('update', alActualizar);

  const alOcultar = () => { if (document.visibilityState === 'hidden' && pendientes.length) enviar(); };
  const alSalir = (e) => { if (pendientes.length || enviando) { enviar(); e.preventDefault(); e.returnValue = ''; } };
  document.addEventListener('visibilitychange', alOcultar);
  window.addEventListener('beforeunload', alSalir);

  alEstado(puedeEscribir ? 'Guardado' : 'Solo lectura');

  return {
    ydoc,
    hayPendientes: () => pendientes.length > 0 || enviando,
    guardarYa: async () => { clearTimeout(timer); timer = null; await enviar(); while (enviando) await new Promise((r) => setTimeout(r, 100)); },
    cerrar: () => {
      cerrado = true;
      if (pendientes.length) enviar();
      document.removeEventListener('visibilitychange', alOcultar);
      window.removeEventListener('beforeunload', alSalir);
      ydoc.off('update', alActualizar);
      sb.removeChannel(canal);
    },
  };
}
