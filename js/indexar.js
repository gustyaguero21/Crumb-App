// Prepara el material del docente para Crumb IA: saca el texto en el
// navegador (PDF, Word, texto) y lo manda a la función "crumb-indexar",
// que lo corta en pedazos y guarda los embeddings.
import { sb, ok, funcion } from './sb.js';

export const BUCKET = 'crumb-material';
const MAX_PAGINAS = 400;
const MAX_CARACTERES = 600000;

export function tipoDeArchivo(nombre = '', mime = '') {
  const ext = nombre.toLowerCase().split('.').pop();
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (['txt', 'md', 'csv'].includes(ext) || mime.startsWith('text/')) return 'texto';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'imagen';
  return 'otro';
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
export async function indexarMaterial(material, archivo = null) {
  const tipo = tipoDeArchivo(material.storage_path || '', material.mime || '');
  if (material.tipo !== 'archivo' || tipo === 'otro') return { estado: 'no_aplica' };
  if (!archivo) archivo = ok(await sb.storage.from(BUCKET).download(material.storage_path));
  let paginas = [];
  if (tipo === 'pdf') paginas = await textoDePdf(await archivo.arrayBuffer());
  else if (tipo === 'docx') paginas = await textoDeDocx(await archivo.arrayBuffer());
  else if (tipo === 'texto') paginas = [{ pagina: null, texto: (await archivo.text()).slice(0, MAX_CARACTERES) }];

  const caracteres = paginas.reduce((s, p) => s + p.texto.length, 0);
  // Pocas letras = probablemente escaneado o una imagen: que lo lea la IA (OCR)
  const ocr = tipo === 'imagen' || caracteres < 200;
  return funcion('crumb-indexar', { material_id: material.id, paginas: ocr ? [] : paginas, ocr });
}
