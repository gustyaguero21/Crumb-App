// Prepara el material del docente para Crumb IA: saca el texto en el
// navegador (PDF, Word, texto) y lo manda a la función "crumb-indexar",
// que lo corta en pedazos y guarda los embeddings.
import { sb, ok, funcion } from './sb.js';
import { Y } from '../vendor/editor.js';

export const BUCKET = 'crumb-material';
const MAX_PAGINAS = 400;
const MAX_CARACTERES = 600000;

export function tipoDeArchivo(nombre = '', mime = '') {
  const ext = nombre.toLowerCase().split('.').pop();
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (['pptx', 'xlsx', 'odt', 'odp', 'ods'].includes(ext)) return 'office';
  if (['txt', 'md', 'csv', 'tsv', 'json', 'html', 'htm', 'xml', 'rtf'].includes(ext) || mime.startsWith('text/')) return 'texto';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'imagen';
  return 'otro';
}

// ---- Lector mínimo de ZIP (pptx, xlsx, odt… son ZIP con XML adentro)
async function archivosDeZip(buffer, filtro) {
  const v = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let fin = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error('El archivo está dañado o no es un documento de Office');
  const total = v.getUint16(fin + 10, true);
  let p = v.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  const salida = [];
  for (let n = 0; n < total; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const metodo = v.getUint16(p + 10, true);
    const tamComp = v.getUint32(p + 20, true);
    const largoNombre = v.getUint16(p + 28, true);
    const largoExtra = v.getUint16(p + 30, true);
    const largoComent = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const nombre = dec.decode(bytes.subarray(p + 46, p + 46 + largoNombre));
    p += 46 + largoNombre + largoExtra + largoComent;
    if (!filtro(nombre)) continue;
    const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const datos = bytes.subarray(ini, ini + tamComp);
    let texto;
    if (metodo === 0) texto = dec.decode(datos);
    else if (metodo === 8) texto = await new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    else continue;
    salida.push({ nombre, texto });
  }
  return salida;
}
const textoDeXml = (xml, etiqueta) => [...xml.matchAll(new RegExp(`<${etiqueta}[^>]*>([^<]*)</${etiqueta}>`, 'g'))]
  .map((m) => m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')).join(' ');
async function textoDeOffice(buffer, ext) {
  const num = (n) => parseInt(n.match(/(\d+)\.xml$/)?.[1] || '0', 10);
  if (ext === 'pptx') {
    const diapos = (await archivosDeZip(buffer, (n) => /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(n)))
      .sort((a, b) => (a.nombre.includes('notes') - b.nombre.includes('notes')) || num(a.nombre) - num(b.nombre));
    return diapos.map((d) => ({ pagina: d.nombre.includes('notes') ? null : num(d.nombre), texto: (d.nombre.includes('notes') ? 'Notas: ' : '') + textoDeXml(d.texto.replace(/<\/a:p>/g, '\n</a:p>'), 'a:t') })).filter((x) => x.texto.trim());
  }
  if (ext === 'xlsx') {
    const partes = await archivosDeZip(buffer, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
    const comunes = textoDeXml(partes.find((x) => x.nombre === 'xl/sharedStrings.xml')?.texto || '', 't');
    const numeros = partes.filter((x) => x.nombre.includes('worksheets')).map((x) => textoDeXml(x.texto, 't') + ' ' + textoDeXml(x.texto, 'v')).join(' ');
    return [{ pagina: null, texto: (comunes + '\n' + numeros).slice(0, MAX_CARACTERES) }];
  }
  const contenido = (await archivosDeZip(buffer, (n) => n === 'content.xml'))[0]?.texto || '';
  return [{ pagina: null, texto: contenido.replace(/<\/text:(p|h)>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, MAX_CARACTERES) }];
}

/** ¿Crumb puede leer este tipo de archivo? */
export function sePuedeIndexar(nombre, mime) {
  return tipoDeArchivo(nombre, mime) !== 'otro';
}

let pdfjs;
async function cargarPdfjs() {
  if (!pdfjs) {
    pdfjs = await import('../vendor/pdf.min.js');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.js', import.meta.url).href;
  }
  return pdfjs;
}

function cargarMammoth() {
  if (window.mammoth) return Promise.resolve(window.mammoth);
  return new Promise((ok_, mal) => {
    const s = document.createElement('script');
    s.src = 'vendor/mammoth.browser.min.js';
    s.onload = () => ok_(window.mammoth);
    s.onerror = () => mal(new Error('No se pudo cargar el lector de Word'));
    document.head.append(s);
  });
}

async function textoDePdf(buffer) {
  const lib = await cargarPdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise;
  const paginas = [];
  let total = 0;
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGINAS) && total < MAX_CARACTERES; n++) {
    const pagina = await doc.getPage(n);
    const contenido = await pagina.getTextContent();
    const texto = contenido.items.map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').trim();
    if (texto) { paginas.push({ pagina: n, texto }); total += texto.length; }
  }
  await doc.destroy();
  return paginas;
}

async function textoDeDocx(buffer) {
  const mammoth = await cargarMammoth();
  const r = await mammoth.extractRawText({ arrayBuffer: buffer });
  return [{ pagina: null, texto: r.value.slice(0, MAX_CARACTERES) }];
}

/**
 * Procesa un material. archivo (File/Blob) es opcional: si no está, se baja del Storage.
 * alCambiar(estado) informa el progreso a la pantalla.
 */
/** Texto de un documento de Crumb (para que Crumb IA lo use como material) */
export async function textoDeDocumento(trabajoId) {
  const ydoc = new Y.Doc();
  for (let desde = 0; ; desde += 500) {
    const lote = ok(await sb.from('crumb_doc_cambios').select('id, cambio').eq('trabajo_id', trabajoId).order('id').range(desde, desde + 499));
    for (const f of lote) { try { Y.applyUpdate(ydoc, Uint8Array.from(atob(f.cambio), (c) => c.charCodeAt(0))); } catch { /* nada */ } }
    if (lote.length < 500) break;
  }
  const deHtml = (html) => {
    const d = new DOMParser().parseFromString(`<body>${(html || '').replace(/<\/(p|div|h[1-6]|li|tr|br|paragraph|heading|listitem)>/gi, '$&\n')}</body>`, 'text/html');
    return (d.body.textContent || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  };
  // Presentaciones: el texto de cada diapositiva (y sus notas)
  if (ydoc.getMap('slidesv2').get('json') || ydoc.getArray('diapos').length) {
    const { textoDePresentacion } = await import('./editor-slides2.js');
    return textoDePresentacion(ydoc);
  }
  let datos = null;
  try { datos = JSON.parse(ydoc.getMap('docv2').get('json') || 'null'); } catch { /* nada */ }
  if (datos) {
    const paginas = (datos.pages || []).map((p, i) => ({ pagina: i + 1, texto: deHtml(p) })).filter((p) => p.texto);
    const enc = deHtml(datos.headerHtml);
    if (enc && paginas[0]) paginas[0].texto = enc + '\n' + paginas[0].texto;
    return paginas;
  }
  const viejo = deHtml(ydoc.getXmlFragment('documento').toString());
  return viejo ? [{ pagina: null, texto: viejo }] : [];
}

export async function indexarMaterial(material, archivo = null) {
  if (material.tipo === 'documento') {
    const paginas = await textoDeDocumento(material.documento_id);
    if (!paginas.length) throw new Error('El documento está vacío');
    return funcion('crumb-indexar', { material_id: material.id, paginas: paginas.map((p) => ({ ...p, texto: p.texto.slice(0, MAX_CARACTERES) })), ocr: false });
  }
  const tipo = tipoDeArchivo(material.storage_path || '', material.mime || '');
  if (material.tipo !== 'archivo' || tipo === 'otro') return { estado: 'no_aplica' };
  if (!archivo) archivo = ok(await sb.storage.from(BUCKET).download(material.storage_path));
  let paginas = [];
  if (tipo === 'pdf') paginas = await textoDePdf(await archivo.arrayBuffer());
  else if (tipo === 'docx') paginas = await textoDeDocx(await archivo.arrayBuffer());
  else if (tipo === 'office') paginas = await textoDeOffice(await archivo.arrayBuffer(), (material.storage_path || '').toLowerCase().split('.').pop());
  else if (tipo === 'texto') {
    let t = await archivo.text();
    if (/\.(html?|xml)$/i.test(material.storage_path || '')) t = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
    if (/\.rtf$/i.test(material.storage_path || '')) t = t.replace(/\\[a-z]+-?\d* ?|[{}]/gi, ' ');
    paginas = [{ pagina: null, texto: t.replace(/[ \t]+/g, ' ').slice(0, MAX_CARACTERES) }];
  }

  const caracteres = paginas.reduce((s, p) => s + p.texto.length, 0);
  // Pocas letras = probablemente escaneado o una imagen: que lo lea la IA (OCR)
  const ocr = tipo === 'imagen' || (tipo === 'pdf' && caracteres < 200);
  if (!ocr && caracteres === 0) throw new Error('El archivo no tiene texto para leer');
  return funcion('crumb-indexar', { material_id: material.id, paginas: ocr ? [] : paginas, ocr });
}

/**
 * Sube un archivo como material (de la clase o de una tarea) y, si Crumb lo puede leer, lo prepara para la IA.
 * Devuelve el material creado. La lectura para la IA sigue en segundo plano (promesa "lectura").
 */
export async function subirMaterial({ claseId, tareaId = null, archivo, perfilId }) {
  if (archivo.size > 25 * 1024 * 1024) throw new Error(`"${archivo.name}" pesa más de 25 MB`);
  const limpio = archivo.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').slice(-80);
  const ruta = `${claseId}/${crypto.randomUUID()}-${limpio}`;
  ok(await sb.storage.from(BUCKET).upload(ruta, archivo, { contentType: archivo.type || 'application/octet-stream' }));
  const indexable = sePuedeIndexar(archivo.name, archivo.type);
  const m = ok(await sb.from('crumb_materiales').insert({
    clase_id: claseId, tarea_id: tareaId, titulo: archivo.name.replace(/\.[^.]+$/, '').slice(0, 160) || 'Material', tipo: 'archivo', storage_path: ruta,
    mime: archivo.type || null, tamano: archivo.size, usar_en_ia: indexable, estado_ia: indexable ? 'pendiente' : 'no_aplica', subido_por: perfilId,
  }).select('*').single());
  const lectura = indexable ? indexarMaterial(m, archivo) : Promise.resolve({ estado: 'no_aplica' });
  return { material: m, lectura };
}
