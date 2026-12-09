// =====================================================================
//  Edge Function "crumb-indexar": prepara el material del docente para Crumb.
//  Recibe { material_id, paginas: [{ pagina, texto }], ocr }.
//  El texto lo saca el navegador del docente (PDF/Word). Si el archivo es
//  una imagen o un PDF escaneado (ocr = true), lo lee Gemini.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const responder = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const env = (k: string, def = '') => Deno.env.get(k) ?? def;
// Clave secreta de Supabase (nueva "sb_secret" o la vieja "service_role"). La pone Supabase sola.
function claveSecreta(): string {
  try {
    const j = JSON.parse(env('SUPABASE_SECRET_KEYS', '{}'));
    const v = j.default ?? Object.values(j)[0];
    if (v) return String(v);
  } catch { /* sin claves nuevas */ }
  return env('SUPABASE_SERVICE_ROLE_KEY');
}

const PROVEEDOR = env('IA_PROVEEDOR', 'gemini').toLowerCase();
const DIM = 768;
const TAM_PEDAZO = 1200;
const SOLAPE = 150;
const MAX_PEDAZOS = 800;

function normalizar(v: number[]) {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

async function embeddings(textos: string[]): Promise<number[][]> {
  const salida: number[][] = [];
  for (let i = 0; i < textos.length; i += 100) {
    const lote = textos.slice(i, i + 100);
    let vs: number[][];
    if (PROVEEDOR === 'gemini') {
      const modelo = env('GEMINI_MODELO_EMBEDDINGS', 'gemini-embedding-001');
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:batchEmbedContents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env('GEMINI_API_KEY') },
        body: JSON.stringify({
          requests: lote.map((t) => ({ model: `models/${modelo}`, content: { parts: [{ text: t }] }, taskType: 'RETRIEVAL_DOCUMENT', outputDimensionality: DIM })),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(`Embeddings: ${j?.error?.message ?? r.status}`);
      vs = j.embeddings.map((e: { values: number[] }) => e.values);
    } else {
      const base = env('OPENAI_BASE_URL', 'https://api.openai.com/v1').replace(/\/$/, '');
      const r = await fetch(`${base}/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('OPENAI_API_KEY', 'ollama')}` },
        body: JSON.stringify({ model: env('OPENAI_MODELO_EMBEDDINGS', 'text-embedding-3-small'), input: lote, dimensions: DIM }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(`Embeddings: ${j?.error?.message ?? r.status}`);
      vs = j.data.map((d: { embedding: number[] }) => d.embedding);
    }
    for (const v of vs) {
      if (v.length !== DIM) throw new Error(`El modelo de embeddings devolvió ${v.length} números y tienen que ser ${DIM}.`);
      salida.push(normalizar(v));
    }
  }
  return salida;
}

function aBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function transcribir(bytes: Uint8Array, mime: string): Promise<string> {
  if (PROVEEDOR !== 'gemini') throw new Error('Este archivo no tiene texto seleccionable (parece escaneado o una imagen) y la lectura de imágenes solo está disponible con Gemini.');
  const modelo = env('GEMINI_MODELO', 'gemini-3.5-flash');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env('GEMINI_API_KEY') },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [
        { inline_data: { mime_type: mime, data: aBase64(bytes) } },
        { text: 'Transcribí todo el texto de este material escolar, en orden, sin agregar comentarios. Si hay cuadros o esquemas, describilos en una línea.' },
      ] }],
      generationConfig: { temperature: 0, maxOutputTokens: 32000 },
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Gemini: ${j?.error?.message ?? r.status}`);
  return (j?.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('').trim();
}

/** Corta el texto en pedazos de ~1200 caracteres, respetando párrafos y oraciones */
function cortar(texto: string): string[] {
  const limpio = texto.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const pedazos: string[] = [];
  let i = 0;
  while (i < limpio.length) {
    let fin = Math.min(i + TAM_PEDAZO, limpio.length);
    if (fin < limpio.length) {
      const ventana = limpio.slice(i + TAM_PEDAZO * 0.6, fin);
      const corte = Math.max(ventana.lastIndexOf('\n\n'), ventana.lastIndexOf('. '), ventana.lastIndexOf('\n'));
      if (corte > 0) fin = i + TAM_PEDAZO * 0.6 + corte + 1;
    }
    const p = limpio.slice(i, fin).trim();
    if (p.length > 30) pedazos.push(p);
    if (fin >= limpio.length) break;
    i = Math.max(fin - SOLAPE, i + 1);
  }
  return pedazos;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    const pedidos = req.headers.get('Access-Control-Request-Headers');
    return new Response('ok', { headers: { ...CORS, ...(pedidos ? { 'Access-Control-Allow-Headers': pedidos } : {}) } });
  }
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405);

  const admin = createClient(env('SUPABASE_URL'), claveSecreta(), { auth: { persistSession: false } });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: u } = await admin.auth.getUser(token);
  if (!u?.user) return responder({ error: 'Tu sesión venció. Volvé a ingresar.' }, 401);

  let cuerpo: { material_id?: string; paginas?: { pagina: number | null; texto: string }[]; ocr?: boolean };
  try { cuerpo = await req.json(); } catch { return responder({ error: 'Pedido inválido' }, 400); }

  const { data: material } = await admin.from('crumb_materiales').select('*').eq('id', String(cuerpo.material_id ?? '')).maybeSingle();
  if (!material) return responder({ error: 'No existe ese material.' }, 404);
  const { data: perfil } = await admin.from('crumb_perfiles').select('rol, activo').eq('id', u.user.id).maybeSingle();
  const { data: miembro } = await admin.from('crumb_miembros').select('rol').eq('clase_id', material.clase_id).eq('usuario_id', u.user.id).maybeSingle();
  if (!perfil?.activo || (miembro?.rol !== 'docente' && perfil.rol !== 'superadmin')) {
    return responder({ error: 'Solo el docente de la clase puede hacer esto.' }, 403);
  }

  const marcar = (estado_ia: string, error_ia: string | null = null) =>
    admin.from('crumb_materiales').update({ estado_ia, error_ia }).eq('id', material.id);

  try {
    await marcar('procesando');
    let paginas = (cuerpo.paginas ?? []).filter((p) => p?.texto?.trim()).slice(0, 1000);
    if (cuerpo.ocr || !paginas.length) {
      if (!material.storage_path) throw new Error('No hay archivo para leer.');
      if ((material.tamano ?? 0) > 15 * 1024 * 1024) throw new Error('El archivo escaneado es muy grande (máximo 15 MB).');
      const { data: blob, error } = await admin.storage.from('crumb-material').download(material.storage_path);
      if (error || !blob) throw new Error('No se pudo bajar el archivo.');
      const texto = await transcribir(new Uint8Array(await blob.arrayBuffer()), material.mime || blob.type || 'application/pdf');
      paginas = [{ pagina: null, texto }];
    }

    const pedazos: string[] = [];
    for (const p of paginas) {
      for (const c of cortar(String(p.texto).slice(0, 600000))) {
        pedazos.push(p.pagina ? `(pág. ${p.pagina}) ${c}` : c);
        if (pedazos.length >= MAX_PEDAZOS) break;
      }
      if (pedazos.length >= MAX_PEDAZOS) break;
    }
    if (!pedazos.length) throw new Error('No se encontró texto en el archivo.');

    const vectores = await embeddings(pedazos.map((p) => `${material.titulo}\n${p}`));
    await admin.from('crumb_fragmentos').delete().eq('material_id', material.id);
    const filas = pedazos.map((contenido, orden) => ({
      material_id: material.id, clase_id: material.clase_id, orden, contenido, embedding: `[${vectores[orden].join(',')}]`,
    }));
    for (let i = 0; i < filas.length; i += 100) {
      const { error } = await admin.from('crumb_fragmentos').insert(filas.slice(i, i + 100));
      if (error) throw new Error(error.message);
    }
    await marcar('listo');
    return responder({ estado: 'listo', fragmentos: filas.length });
  } catch (e) {
    const msg = (e as Error).message || 'Error desconocido';
    console.error(msg);
    await marcar('error', msg.slice(0, 300));
    return responder({ error: msg }, 500);
  }
});
