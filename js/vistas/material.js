// Visor de material dentro de Crumb: la dirección queda como .../#/material/<id> (no se ve Supabase).
// PDF: se dibuja con pdf.js (anda igual en PC, Android e iPhone). Imágenes y texto: se muestran. Otros: se descargan.
import { sb, ok } from '../sb.js';
import { h, vaciar, icono, cargando, avisarError } from '../ui.js';
import { BUCKET } from '../indexar.js';

let pdfjs;
async function cargarPdfjs() {
  if (!pdfjs) {
    pdfjs = await import('../../vendor/pdf.min.js');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdf.worker.min.js', import.meta.url).href;
  }
  return pdfjs;
}

export async function render(main, [materialId]) {
  vaciar(main, cargando('Abriendo material…'));
  const m = ok(await sb.from('crumb_materiales').select('id, clase_id, titulo, tipo, storage_path, documento_id, mime, url, clase:crumb_clases(nombre)').eq('id', materialId).maybeSingle());
  if (!m) throw new Error('Este material no existe o no tenés acceso.');
  if (m.tipo === 'link') { location.replace(m.url); return; }
  if (m.tipo === 'documento') { location.replace(`#/trabajo/${m.documento_id}`); return; }
  document.title = `${m.titulo} · Crumb`;
  const blob = ok(await sb.storage.from(BUCKET).download(m.storage_path));
  const ext = (m.storage_path.split('.').pop() || '').toLowerCase();
  const nombreArchivo = `${m.titulo}.${ext}`.replace(/[\\/:*?"<>|]+/g, ' ');
  const url = URL.createObjectURL(blob);
  const descargar = () => { const a = h('a', { href: url, download: nombreArchivo }); document.body.append(a); a.click(); a.remove(); };

  const zona = h('div', { class: 'visor-zona' });
  vaciar(main,
    h('div', { class: 'visor-barra' },
      h('button', { type: 'button', onclick: () => (history.length > 1 ? history.back() : (location.hash = `#/clase/${m.clase_id}/material`)) }, icono('atras'), 'Volver'),
      h('div', { class: 'visor-titulo' }, h('b', null, m.titulo), h('small', { class: 'muted' }, m.clase?.nombre || '')),
      h('button', { onclick: descargar }, icono('bajar'), 'Descargar')),
    zona);

  const tipo = blob.type || m.mime || '';
  try {
    if (ext === 'pdf' || tipo === 'application/pdf') {
      const lib = await cargarPdfjs();
      const doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
      const anchoMax = Math.min(900, zona.clientWidth || 900);
      for (let i = 1; i <= doc.numPages; i++) {
        const pagina = await doc.getPage(i);
        const base = pagina.getViewport({ scale: 1 });
        const escala = anchoMax / base.width;
        const nitidez = Math.min(2, window.devicePixelRatio || 1);
        const vp = pagina.getViewport({ scale: escala * nitidez });
        const lienzo = h('canvas', { class: 'visor-pagina', width: vp.width, height: vp.height, 'aria-label': `Página ${i}` });
        lienzo.style.width = vp.width / nitidez + 'px';
        zona.append(lienzo);
        await pagina.render({ canvasContext: lienzo.getContext('2d'), viewport: vp }).promise;
      }
    } else if (tipo.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
      zona.append(h('img', { class: 'visor-imagen', src: url, alt: m.titulo }));
    } else if (tipo.startsWith('text/') || ['txt', 'md', 'csv'].includes(ext)) {
      zona.append(h('pre', { class: 'visor-texto' }, await blob.text()));
    } else {
      zona.append(h('div', { class: 'card vacio' }, h('p', null, `Este archivo (${ext.toUpperCase()}) no se puede ver dentro de Crumb.`),
        h('button', { class: 'pri', style: { marginTop: '10px' }, onclick: descargar }, icono('bajar'), 'Descargar')));
    }
  } catch (e) { avisarError(e); }
  return () => URL.revokeObjectURL(url);
}
