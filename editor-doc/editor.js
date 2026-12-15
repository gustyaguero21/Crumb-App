
    /* =========================================================================
       1. STATE & CONSTANTS
       ========================================================================= */
    const PAGE_WIDTH_PX = 794;
    const PAGE_HEIGHT_PX = 1123;
    const STORAGE_KEY = 'crumb_doc';
    const CFG = (() => { try { return window.parent.CRUMB_DOC || {}; } catch (_) { return {}; } })();

    const state = {
      title: CFG.titulo || 'Documento sin título',
      starred: false,
      zoom: 1,
      mode: CFG.editable === false ? 'view' : 'edit',
      showRuler: true,
      marginLeft: 96,
      marginRight: 96,
      headerHtml: '',
      footerHtml: '',
      showPageNumbers: false,
      comments: [],
      versions: [],
      selectedImageId: null,
      editable: CFG.editable !== false,
      silencio: true,
      ultimoTecleo: 0,
      activeZone: 'body', // 'body' | 'header' | 'footer'
      activePageIndex: 0,
      formatPainterStyles: null,
      isPaginating: false,
      saveTimer: null
    };

    const FONT_FAMILIES = [
      'Arial', 'Roboto', 'Times New Roman', 'Georgia', 'Courier New', 'Verdana'
    ];

    const PALETTE_COLORS = [
      '#000000', '#434343', '#666666', '#999999', '#B7B7B7', '#CCCCCC', '#D9D9D9', '#EFEFEF', '#F3F3F3', '#FFFFFF',
      '#980000', '#FF0000', '#FF9900', '#FFFF00', '#00FF00', '#00FFFF', '#4A86E8', '#0000FF', '#9900FF', '#FF00FF',
      '#E6B8AF', '#F4CCCC', '#FCE5CD', '#FFF2CC', '#D9EAD3', '#D0E0E3', '#C9DAF8', '#CFE2F3', '#D9D2E9', '#EAD1DC',
      '#DD7E6B', '#EA9999', '#F9CB9C', '#FFE599', '#B6D7A8', '#A2C4C9', '#A4C2F4', '#9FC5E8', '#B4A7D6', '#D5A6BD',
      '#CC4125', '#E06666', '#F6B26B', '#FFD966', '#93C47D', '#76A5AF', '#6D9EEB', '#6FA8DC', '#8E7CC3', '#C27BA0'
    ];

    /* =========================================================================
       2. INITIALIZATION & GUARANTEED IMMEDIATE RENDERING
       ========================================================================= */
    window.addEventListener('DOMContentLoaded', () => {
      try {
        drawRulerTicks();
        setupRulerDrag();
        setupGlobalDropdowns();
        setupKeyboardShortcuts();
      } catch (err) {
        console.error('Error inicializando componentes auxiliares:', err);
      }

      loadFromStorage();

      // Guarantee at least 1 valid A4 page with an empty paragraph and ready cursor
      const container = document.getElementById('pages-container');
      if (!container.querySelector('.doc-page')) {
        createPageElement(0, '<p><br></p>');
      }

      updateOutline();
      updateWordAndPageCount();

      // Focus first page editor immediately so user can type right away
      const firstBody = document.querySelector('.page-body');
      if (firstBody) {
        placeCaretAtStart(firstBody);
      }

      document.getElementById('doc-title').addEventListener('input', (e) => {
        state.title = e.target.value || 'Documento sin título';
        document.title = `${state.title} - Crumb`;
        avisarTitulo();
        triggerAutoSave();
      });
      document.getElementById('doc-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
      avisarTitulo();

      // Prevent native browser image ghost drag globally
      document.addEventListener('dragstart', (e) => {
        if (e.target && (e.target.tagName === 'IMG' || e.target.closest('.doc-img-wrapper'))) {
          e.preventDefault();
        }
      });

      // Deselect image when clicking empty workspace or non-image element
      document.addEventListener('mousedown', (e) => {
        if (
          !e.target.closest('.doc-img-wrapper') &&
          !e.target.closest('#image-floating-toolbar') &&
          !e.target.closest('#right-drawer')
        ) {
          deselectImage();
        }
      });
    });

    function loadFromStorage(remoto) {
      let loaded = false;
      try {
        const fuente = remoto || CFG.datos;
        const raw = fuente ? JSON.stringify(fuente) : null;
        if (raw) {
          const parsed = JSON.parse(raw);
          state.title = CFG.titulo || parsed.title || 'Documento sin título';
          state.starred = !!parsed.starred;
          state.marginLeft = typeof parsed.marginLeft === 'number' ? parsed.marginLeft : 96;
          state.marginRight = typeof parsed.marginRight === 'number' ? parsed.marginRight : 96;
          state.headerHtml = limpiarHtml(parsed.headerHtml || '');
          state.footerHtml = limpiarHtml(parsed.footerHtml || '');
          state.showPageNumbers = !!parsed.showPageNumbers;
          state.comments = Array.isArray(parsed.comments) ? parsed.comments : [];
          state.versions = Array.isArray(parsed.versions) ? parsed.versions : [];

          document.getElementById('doc-title').value = state.title;
          avisarTitulo();
          document.title = `${state.title} - Crumb`;
          if (state.starred) document.getElementById('btn-star').classList.add('starred');
          applyMarginsToUI();

          const container = document.getElementById('pages-container');
          container.innerHTML = '';
          const pagesData = Array.isArray(parsed.pages) && parsed.pages.length ? parsed.pages : ['<p><br></p>'];
          pagesData.forEach((html, idx) => {
            createPageElement(idx, limpiarHtml(html || '') || '<p><br></p>');
          });
          syncHeadersAndFooters();
          resolverImagenes();
          loaded = true;
        }
      } catch (err) {
        console.warn('No se pudo restaurar localStorage, iniciando documento limpio:', err);
      }

      if (!loaded) {
        const container = document.getElementById('pages-container');
        container.innerHTML = '';
        createPageElement(0, '<p><br></p>');
      }

      renderCommentsList();
      schedulePagination(true);
    }

    function triggerAutoSave() {
      if (!state.editable || state.silencio) return;
      const iconEl = document.querySelector('#save-status .ms-icon');
      const textEl = document.getElementById('save-status-text');
      if (iconEl) iconEl.textContent = 'sync';
      if (textEl) textEl.textContent = 'Guardando...';

      clearTimeout(state.saveTimer);
      state.saveTimer = setTimeout(() => {
        saveNow();
      }, 600);
    }

    function saveNow() {
      try {
        const pages = Array.from(document.querySelectorAll('.page-body')).map(ed => cleanHtmlForSave(ed));
        const firstHeader = document.querySelector('.header-editor');
        const firstFooter = document.querySelector('.footer-editor');
        if (firstHeader) state.headerHtml = cleanHtmlForSave(firstHeader);
        if (firstFooter) state.footerHtml = cleanHtmlForSave(firstFooter);

        const payload = {
          title: state.title,
          starred: state.starred,
          marginLeft: state.marginLeft,
          marginRight: state.marginRight,
          headerHtml: state.headerHtml,
          footerHtml: state.footerHtml,
          showPageNumbers: state.showPageNumbers,
          comments: state.comments,
          versions: state.versions,
          pages
        };
        delete payload.comments; delete payload.versions; delete payload.starred;
        payload.autor = CFG.yoId || '';
        if (state.editable && !state.silencio && CFG.alCambiar) CFG.alCambiar(payload);
      } catch (e) {
        console.warn('Error guardando en localStorage:', e);
      }
    }

    function cleanHtmlForSave(container) {
      const clone = container.cloneNode(true);
      clone.querySelectorAll('.doc-img-wrapper').forEach(w => w.classList.remove('selected'));
      clone.querySelectorAll('img[data-crumb-src]').forEach(i => i.removeAttribute('src'));
      clone.querySelectorAll('#__caret_marker__').forEach(m => m.remove());
      return clone.innerHTML;
    }

    /* =========================================================================
       3. STRICT A4 PAGE CREATION & HEADER / FOOTER SYNCHRONIZATION
       ========================================================================= */
    function createPageElement(index, bodyHtml = '<p><br></p>') {
      const container = document.getElementById('pages-container');
      const page = document.createElement('article');
      page.className = 'doc-page';
      page.dataset.pageIndex = index;
      page.style.setProperty('--margin-left', `${state.marginLeft}px`);
      page.style.setProperty('--margin-right', `${state.marginRight}px`);

      page.innerHTML = `
        <div class="page-header" data-zone="header">
          <div class="header-editor" contenteditable="${state.mode !== 'view'}">${state.headerHtml}</div>
          <span class="zone-badge">Encabezado</span>
        </div>
        <div class="page-body-wrapper" data-zone="body">
          <div class="page-body" contenteditable="${state.mode !== 'view'}">${bodyHtml}</div>
        </div>
        <div class="page-footer" data-zone="footer">
          <div class="footer-editor" contenteditable="${state.mode !== 'view'}">${state.footerHtml}</div>
          <span class="page-number-tag" style="display:${state.showPageNumbers ? 'block' : 'none'};">Página ${index + 1} de 1</span>
          <span class="zone-badge">Pie de página</span>
        </div>
      `;

      container.appendChild(page);
      bindPageEvents(page);
      rehydrateImagesInRoot(page);
      return page;
    }

    function bindPageEvents(page) {
      const headerZone = page.querySelector('.page-header');
      const footerZone = page.querySelector('.page-footer');
      const headerEd = page.querySelector('.header-editor');
      const footerEd = page.querySelector('.footer-editor');
      const bodyEd = page.querySelector('.page-body');

      // Clicking header/footer activates editing without blocking images or text
      headerZone.addEventListener('mousedown', (e) => {
        setActiveZone('header', getPageIndex(page));
        if (!e.target.closest('.doc-img-wrapper')) {
          deselectImage();
          if (e.target === headerZone) {
            e.preventDefault();
            placeCaretAtEnd(headerEd);
          }
        }
      });

      footerZone.addEventListener('mousedown', (e) => {
        setActiveZone('footer', getPageIndex(page));
        if (!e.target.closest('.doc-img-wrapper')) {
          deselectImage();
          if (e.target === footerZone) {
            e.preventDefault();
            placeCaretAtEnd(footerEd);
          }
        }
      });

      bodyEd.addEventListener('mousedown', (e) => {
        setActiveZone('body', getPageIndex(page));
        if (!e.target.closest('.doc-img-wrapper')) {
          deselectImage();
        }
      });

      headerEd.addEventListener('focus', () => setActiveZone('header', getPageIndex(page)));
      footerEd.addEventListener('focus', () => setActiveZone('footer', getPageIndex(page)));
      bodyEd.addEventListener('focus', () => setActiveZone('body', getPageIndex(page)));

      // Synchronize Header & Footer across all pages
      headerEd.addEventListener('input', () => {
        state.headerHtml = headerEd.innerHTML;
        syncHeadersAndFooters(headerEd);
        schedulePagination();
        triggerAutoSave();
      });

      footerEd.addEventListener('input', () => {
        state.footerHtml = footerEd.innerHTML;
        syncHeadersAndFooters(footerEd);
        schedulePagination();
        triggerAutoSave();
      });

      // Body editing events
      bodyEd.addEventListener('input', (e) => {
        if (state.mode === 'suggest' && e.inputType === 'insertText' && e.data) {
          applySuggestionMark();
        }
        updateToolbarState();
        updateOutline();
        updateWordAndPageCount();
        schedulePagination();
        triggerAutoSave();
      });

      bodyEd.addEventListener('keydown', (e) => handleEditorKeydown(e, bodyEd, page));
      headerEd.addEventListener('keydown', (e) => handleZoneKeydown(e, headerEd));
      footerEd.addEventListener('keydown', (e) => handleZoneKeydown(e, footerEd));

      // Paste & Drag-Drop image support across body, header & footer
      [bodyEd, headerEd, footerEd].forEach(ed => {
        ed.addEventListener('paste', (e) => handleEditorPaste(e, ed));
        ed.addEventListener('dragover', (e) => e.preventDefault());
        ed.addEventListener('drop', (e) => handleEditorDrop(e, ed));
      });

      bodyEd.addEventListener('mouseup', () => {
        updateToolbarState();
        if (state.formatPainterStyles) applyFormatPainter();
      });
      bodyEd.addEventListener('keyup', updateToolbarState);
    }

    function setActiveZone(zone, pageIdx) {
      state.activeZone = zone;
      state.activePageIndex = Math.max(0, pageIdx);
      document.querySelectorAll('.page-header, .page-footer').forEach(z => z.classList.remove('zone-active'));
      if (zone === 'header') {
        document.querySelectorAll('.page-header').forEach(z => z.classList.add('zone-active'));
      } else if (zone === 'footer') {
        document.querySelectorAll('.page-footer').forEach(z => z.classList.add('zone-active'));
      }
      updateWordAndPageCount();
    }

    function syncHeadersAndFooters(sourceEditor = null) {
      const headers = document.querySelectorAll('.header-editor');
      const footers = document.querySelectorAll('.footer-editor');
      const totalPages = document.querySelectorAll('.doc-page').length;

      headers.forEach(h => {
        if (h !== sourceEditor && h.innerHTML !== state.headerHtml) {
          h.innerHTML = state.headerHtml;
          rehydrateImagesInRoot(h);
        }
      });

      footers.forEach(f => {
        if (f !== sourceEditor && f.innerHTML !== state.footerHtml) {
          f.innerHTML = state.footerHtml;
          rehydrateImagesInRoot(f);
        }
      });

      document.querySelectorAll('.doc-page').forEach((p, i) => {
        p.dataset.pageIndex = i;
        const numTag = p.querySelector('.page-number-tag');
        if (numTag) {
          numTag.textContent = `Página ${i + 1} de ${totalPages}`;
          numTag.style.display = state.showPageNumbers ? 'block' : 'none';
        }
      });
    }

    function getPageIndex(pageEl) {
      return Array.from(document.querySelectorAll('.doc-page')).indexOf(pageEl);
    }

    /* =========================================================================
       4. REAL-TIME A4 PAGINATION ENGINE (WORD-BY-WORD & BLOCK SPLITTING)
       ========================================================================= */
    let paginationRaf = null;

    function schedulePagination(immediate = false) {
      if (immediate) {
        runPaginationEngine();
        return;
      }
      if (paginationRaf) cancelAnimationFrame(paginationRaf);
      paginationRaf = requestAnimationFrame(() => {
        runPaginationEngine();
      });
    }

    function runPaginationEngine() {
      if (state.isPaginating) return;
      state.isPaginating = true;

      try {
        const container = document.getElementById('pages-container');
        let pages = Array.from(container.querySelectorAll('.doc-page'));
        if (!pages.length) {
          createPageElement(0, '<p><br></p>');
          pages = Array.from(container.querySelectorAll('.doc-page'));
        }

        const caretMarker = insertCaretMarker();
        let safetyCounter = 0;
        const MAX_ITERATIONS = 150;

        for (let i = 0; i < pages.length && safetyCounter < MAX_ITERATIONS; i++, safetyCounter++) {
          const page = pages[i];
          const editor = page.querySelector('.page-body');
          const availableHeight = getAvailableBodyHeight(page);

          // 1. Manual Page Break handling
          const manualBreak = editor.querySelector('.manual-page-break');
          if (manualBreak) {
            const nextEditor = ensureNextPageEditor(i);
            const afterNodes = [];
            let cur = manualBreak.nextSibling;
            while (cur) {
              const nxt = cur.nextSibling;
              afterNodes.push(cur);
              cur = nxt;
            }
            manualBreak.remove();
            if (afterNodes.length) {
              const frag = document.createDocumentFragment();
              afterNodes.forEach(n => frag.appendChild(n));
              nextEditor.insertBefore(frag, nextEditor.firstChild);
            }
            pages = Array.from(container.querySelectorAll('.doc-page'));
          }

          normalizeEditorChildren(editor);

          // 2. OVERFLOW: Push overflowing content to next page without stretching current page
          while (alturaContenido(editor) > availableHeight + 1 && editor.childNodes.length > 0 && safetyCounter < MAX_ITERATIONS) {
            safetyCounter++;
            const nextEditor = ensureNextPageEditor(i);
            pages = Array.from(container.querySelectorAll('.doc-page'));

            const lastChild = editor.lastElementChild || editor.lastChild;
            if (!lastChild) break;

            if (editor.children.length > 1) {
              const prevBlock = lastChild.previousElementSibling;
              const prevBottom = prevBlock ? (prevBlock.offsetTop + prevBlock.offsetHeight) : 0;

              if (prevBottom <= availableHeight - 18 && canSplitBlock(lastChild)) {
                const overflowPart = splitBlockAtHeight(lastChild, editor, availableHeight);
                if (overflowPart) {
                  prependBlockToEditor(nextEditor, overflowPart);
                  quitarRelleno(nextEditor);
                  break;
                }
              }
              nextEditor.insertBefore(lastChild, nextEditor.firstChild);
              quitarRelleno(nextEditor);
            } else {
              // Single tall paragraph on this page -> split word by word!
              if (canSplitBlock(lastChild)) {
                const overflowPart = splitBlockAtHeight(lastChild, editor, availableHeight);
                if (overflowPart) {
                  prependBlockToEditor(nextEditor, overflowPart);
                } else {
                  const wrapper = lastChild.querySelector('.doc-img-wrapper');
                  if (wrapper) {
                    wrapper.style.height = `${Math.max(80, availableHeight - 24)}px`;
                  }
                }
              }
              break;
            }
          }

          if (i + 1 < pages.length) quitarRelleno(pages[i + 1].querySelector('.page-body'));
          // 3. UNDERFLOW: Pull content up from next page when deleting text
          if (i + 1 < pages.length) {
            const nextEditor = pages[i + 1].querySelector('.page-body');
            normalizeEditorChildren(nextEditor);

            while (nextEditor.firstElementChild && safetyCounter < MAX_ITERATIONS) {
              safetyCounter++;
              const candidate = nextEditor.firstElementChild;
              if (isEmptyBlock(candidate) && nextEditor.children.length === 1 && pages.length > 2) {
                candidate.remove();
                break;
              }

              editor.appendChild(candidate);
              if (alturaContenido(editor) <= availableHeight) {
                continue;
              } else {
                editor.removeChild(candidate);
                nextEditor.insertBefore(candidate, nextEditor.firstChild);
                break;
              }
            }
          }
        }

        // 4. Remove trailing empty pages (keeping page 0)
        pages = Array.from(container.querySelectorAll('.doc-page'));
        for (let p = pages.length - 1; p >= 1; p--) {
          const ed = pages[p].querySelector('.page-body');
          const hasCaret = ed.querySelector('#__caret_marker__');
          if (!hasCaret && isEditorVisuallyEmpty(ed)) {
            pages[p].remove();
          } else {
            break;
          }
        }

        syncHeadersAndFooters();
        restoreCaretMarker(caretMarker);
        updateWordAndPageCount();
        if (window.__hojaMovil && typeof ajustarHojaAlAncho === 'function') requestAnimationFrame(ajustarHojaAlAncho);
      } finally {
        state.isPaginating = false;
      }
    }

    // Alto real del contenido (no del cuadro, que en la hoja siempre ocupa todo el alto disponible)
    function alturaContenido(ed) {
      let max = 0;
      for (const el of ed.children) {
        if (el.id === '__caret_marker__') continue;
        const pos = getComputedStyle(el).position;
        if (pos === 'absolute' || pos === 'fixed') continue;
        const mb = parseFloat(getComputedStyle(el).marginBottom) || 0;
        max = Math.max(max, el.offsetTop + el.offsetHeight + mb);
      }
      return max;
    }

    function getAvailableBodyHeight(page) {
      const headerH = page.querySelector('.page-header').offsetHeight || 76;
      const footerH = page.querySelector('.page-footer').offsetHeight || 72;
      return Math.max(200, PAGE_HEIGHT_PX - headerH - footerH - 18);
    }

    function ensureNextPageEditor(currentIndex) {
      const container = document.getElementById('pages-container');
      const pages = Array.from(container.querySelectorAll('.doc-page'));
      if (currentIndex + 1 >= pages.length) {
        const newPage = createPageElement(currentIndex + 1, '<p data-relleno="1"><br></p>');
        return newPage.querySelector('.page-body');
      }
      return pages[currentIndex + 1].querySelector('.page-body');
    }

    const BLOQUES = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'PRE', 'HR', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'FIGURE']);
    const CONTENEDORES = new Set(['DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'SPAN', 'B', 'STRONG', 'I', 'EM', 'FONT']);
    function aplanarPegado(editor) {
      let cambio = true, vueltas = 0;
      while (cambio && vueltas++ < 20) {
        cambio = false;
        for (const el of Array.from(editor.children)) {
          if (el.id === '__caret_marker__' || el.classList.contains('doc-img-wrapper') || el.classList.contains('checklist-item') || el.classList.contains('manual-page-break')) continue;
          if (CONTENEDORES.has(el.tagName) && Array.from(el.children).some(c => BLOQUES.has(c.tagName))) {
            while (el.firstChild) editor.insertBefore(el.firstChild, el);
            el.remove();
            cambio = true;
          }
        }
      }
      // lo suelto entre bloques va dentro de un párrafo
      let suelto = null;
      for (const n of Array.from(editor.childNodes)) {
        const esBloque = n.nodeType === Node.ELEMENT_NODE && (BLOQUES.has(n.tagName) || n.classList.contains('doc-img-wrapper') || n.classList.contains('checklist-item') || n.classList.contains('manual-page-break'));
        if (esBloque) { suelto = null; continue; }
        if (n.nodeType === Node.TEXT_NODE && !n.textContent.trim() && !suelto) { continue; }
        if (n.nodeType === Node.ELEMENT_NODE && n.tagName === 'BR' && suelto) { suelto = null; n.remove(); continue; }
        if (!suelto) { suelto = document.createElement('p'); editor.insertBefore(suelto, n); }
        suelto.appendChild(n);
      }
    }

    function normalizeEditorChildren(editor) {
      aplanarPegado(editor);
      const nodes = Array.from(editor.childNodes);
      nodes.forEach(node => {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 0) {
          const p = document.createElement('p');
          editor.insertBefore(p, node);
          p.appendChild(node);
        } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'BR') {
          const p = document.createElement('p');
          editor.insertBefore(p, node);
          p.appendChild(node);
        }
      });
      if (!editor.firstElementChild) {
        editor.innerHTML = '<p><br></p>';
      }
    }

    function canSplitBlock(el) {
      if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
      const tag = el.tagName;
      if (tag === 'TABLE' || tag === 'HR') return false;
      if (el.querySelector('table')) return false;
      return true;
    }

    function splitBlockAtHeight(block, editor, availableHeight) {
      const overflowClone = block.cloneNode(false);
      overflowClone.dataset.continuation = 'true';

      let movedSomething = false;
      let guard = 0;

      while (alturaContenido(editor) > availableHeight && guard < 800) {
        guard++;
        const extracted = popLastUnitFromElement(block);
        if (!extracted) break;
        prependUnitToElement(overflowClone, extracted);
        movedSomething = true;
      }

      if (!movedSomething) return null;
      // el renglón que pasa a la hoja siguiente no empieza con espacio
      let primero = overflowClone.firstChild;
      while (primero && primero.nodeType === Node.ELEMENT_NODE && primero.firstChild) primero = primero.firstChild;
      if (primero && primero.nodeType === Node.TEXT_NODE) primero.nodeValue = primero.nodeValue.replace(/^\s+/, '');
      if (!block.textContent.trim() && !block.querySelector('img, #__caret_marker__')) {
        block.innerHTML = '<br>';
      }
      if (!overflowClone.textContent.trim() && !overflowClone.querySelector('img, #__caret_marker__')) {
        return null;
      }
      return overflowClone;
    }

    function popLastUnitFromElement(el) {
      let last = el.lastChild;
      while (last && last.nodeType === Node.TEXT_NODE && last.nodeValue === '') {
        const prev = last.previousSibling;
        last.remove();
        last = prev;
      }
      if (!last) return null;

      if (last.nodeType === Node.TEXT_NODE) {
        const val = last.nodeValue;
        const trimmedEnd = val.replace(/\s+$/, '');
        const lastSpace = trimmedEnd.lastIndexOf(' ');
        if (lastSpace > 0) {
          const tail = val.slice(lastSpace);
          last.nodeValue = val.slice(0, lastSpace);
          return document.createTextNode(tail);
        } else if (val.length > 10 && !/\s/.test(val)) {
          const mid = Math.floor(val.length * 0.75);
          const tail = val.slice(mid);
          last.nodeValue = val.slice(0, mid);
          return document.createTextNode(tail);
        } else {
          last.remove();
          return last;
        }
      }

      if (last.nodeType === Node.ELEMENT_NODE) {
        if (last.id === '__caret_marker__' || last.tagName === 'IMG' || last.classList.contains('doc-img-wrapper') || last.tagName === 'BR') {
          last.remove();
          return last;
        }
        if (last.childNodes.length > 0 && ['SPAN', 'B', 'STRONG', 'I', 'EM', 'U', 'A', 'FONT'].includes(last.tagName)) {
          const innerUnit = popLastUnitFromElement(last);
          if (!last.childNodes.length) last.remove();
          if (innerUnit) {
            const wrapper = last.cloneNode(false);
            wrapper.appendChild(innerUnit);
            return wrapper;
          }
        }
        last.remove();
        return last;
      }

      last.remove();
      return last;
    }

    function prependUnitToElement(target, unit) {
      if (unit.nodeType === Node.TEXT_NODE && target.firstChild && target.firstChild.nodeType === Node.TEXT_NODE) {
        target.firstChild.nodeValue = unit.nodeValue + target.firstChild.nodeValue;
      } else {
        target.insertBefore(unit, target.firstChild);
      }
    }

    function quitarRelleno(ed) {
      const r = ed.querySelectorAll(':scope > [data-relleno]');
      r.forEach(x => { if (ed.children.length > 1 && isEmptyBlock(x)) x.remove(); else if (!isEmptyBlock(x)) x.removeAttribute('data-relleno'); });
    }
    function prependBlockToEditor(nextEditor, block) {
      const first = nextEditor.firstElementChild;
      if (first && isEmptyBlock(first)) {
        first.remove();
      }
      if (first && first.dataset && first.dataset.continuation === 'true' && first.tagName === block.tagName) {
        while (block.lastChild) {
          first.insertBefore(block.lastChild, first.firstChild);
        }
      } else {
        nextEditor.insertBefore(block, nextEditor.firstChild);
      }
    }

    function isEmptyBlock(el) {
      if (!el) return true;
      if (el.querySelector('img, table, #__caret_marker__')) return false;
      return el.textContent.replace(/\u200B/g, '').trim() === '';
    }

    function isEditorVisuallyEmpty(editor) {
      if (editor.querySelector('img, table')) return false;
      return editor.textContent.replace(/\u200B/g, '').trim() === '';
    }

    function insertCaretMarker() {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return null;
      const range = sel.getRangeAt(0);
      if (!range.collapsed) return null;
      const container = range.startContainer;
      const hostEditor = (container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement)?.closest('.page-body');
      if (!hostEditor) return null;

      const marker = document.createElement('span');
      marker.id = '__caret_marker__';
      marker.style.display = 'inline-block';
      marker.style.width = '0px';
      marker.style.height = '0px';
      marker.style.overflow = 'hidden';
      range.insertNode(marker);
      return marker;
    }

    function restoreCaretMarker(marker) {
      if (!marker || !marker.isConnected) return;
      const sel = window.getSelection();
      const range = document.createRange();
      range.setStartAfter(marker);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      marker.remove();
    }

    /* =========================================================================
       5. KEYBOARD NAVIGATION ACROSS PAGES & MANUAL PAGE BREAKS
       ========================================================================= */
    function handleEditorKeydown(e, editor, page) {
      if (state.mode === 'view') {
        e.preventDefault();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        insertManualPageBreak();
        return;
      }

      if (e.key === 'Backspace') {
        const sel = window.getSelection();
        if (sel && sel.rangeCount && sel.isCollapsed) {
          const range = sel.getRangeAt(0);
          if (isCaretAtStartOfEditor(range, editor)) {
            const pageIdx = getPageIndex(page);
            if (pageIdx > 0) {
              e.preventDefault();
              const prevEditor = document.querySelectorAll('.page-body')[pageIdx - 1];
              const firstCur = editor.firstElementChild;
              const lastPrev = prevEditor.lastElementChild;
              if (firstCur && lastPrev) {
                placeCaretAtEnd(lastPrev);
                while (firstCur.firstChild) {
                  lastPrev.appendChild(firstCur.firstChild);
                }
                firstCur.remove();
                schedulePagination(true);
                triggerAutoSave();
              } else {
                placeCaretAtEnd(prevEditor);
              }
            }
          }
        }
      }

      if (e.key === 'Delete') {
        const sel = window.getSelection();
        if (sel && sel.rangeCount && sel.isCollapsed) {
          const range = sel.getRangeAt(0);
          if (isCaretAtEndOfEditor(range, editor)) {
            const pageIdx = getPageIndex(page);
            const allEditors = document.querySelectorAll('.page-body');
            if (pageIdx + 1 < allEditors.length) {
              e.preventDefault();
              const nextEditor = allEditors[pageIdx + 1];
              const firstNext = nextEditor.firstElementChild;
              const lastCur = editor.lastElementChild;
              if (firstNext && lastCur) {
                while (firstNext.firstChild) {
                  lastCur.appendChild(firstNext.firstChild);
                }
                firstNext.remove();
                schedulePagination(true);
                triggerAutoSave();
              }
            }
          }
        }
      }

      if (e.key === 'ArrowDown') {
        const sel = window.getSelection();
        if (sel && sel.rangeCount && sel.isCollapsed) {
          const rect = sel.getRangeAt(0).getBoundingClientRect();
          const edRect = editor.getBoundingClientRect();
          if (rect.bottom > 0 && edRect.bottom - rect.bottom < 26) {
            const pageIdx = getPageIndex(page);
            const allEditors = document.querySelectorAll('.page-body');
            if (pageIdx + 1 < allEditors.length) {
              e.preventDefault();
              placeCaretAtStart(allEditors[pageIdx + 1]);
            }
          }
        }
      }

      if (e.key === 'ArrowUp') {
        const sel = window.getSelection();
        if (sel && sel.rangeCount && sel.isCollapsed) {
          const rect = sel.getRangeAt(0).getBoundingClientRect();
          const edRect = editor.getBoundingClientRect();
          if (rect.top > 0 && rect.top - edRect.top < 26) {
            const pageIdx = getPageIndex(page);
            const allEditors = document.querySelectorAll('.page-body');
            if (pageIdx > 0) {
              e.preventDefault();
              placeCaretAtEnd(allEditors[pageIdx - 1]);
            }
          }
        }
      }
    }

    function handleZoneKeydown(e, zoneEditor) {
      if (e.key === 'Escape') {
        const page = zoneEditor.closest('.doc-page');
        const bodyEd = page.querySelector('.page-body');
        setActiveZone('body', getPageIndex(page));
        bodyEd.focus();
      }
    }

    function isCaretAtStartOfEditor(range, editor) {
      const preRange = range.cloneRange();
      preRange.selectNodeContents(editor);
      preRange.setEnd(range.startContainer, range.startOffset);
      return preRange.toString().length === 0 && !preRange.cloneContents().querySelector('img');
    }

    function isCaretAtEndOfEditor(range, editor) {
      const postRange = range.cloneRange();
      postRange.selectNodeContents(editor);
      postRange.setStart(range.endContainer, range.endOffset);
      return postRange.toString().length === 0 && !postRange.cloneContents().querySelector('img');
    }

    function placeCaretAtStart(el) {
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }

    function placeCaretAtEnd(el) {
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }

    function insertManualPageBreak() {
      const target = getTargetEditable();
      if (!target || !target.classList.contains('page-body')) {
        showToast('Los saltos de página solo se insertan en el cuerpo del documento');
        return;
      }
      const brk = document.createElement('div');
      brk.className = 'manual-page-break';
      brk.contentEditable = 'false';
      brk.textContent = 'Salto de página';
      insertNodeAtCaret(brk, target);
      schedulePagination(true);
      triggerAutoSave();
    }

    /* =========================================================================
       6. COMPLETE IMAGE SYSTEM (BODY, HEADER & FOOTER + 360° FREE DRAG)
       ========================================================================= */
    function getTargetEditable() {
      const pages = document.querySelectorAll('.doc-page');
      const page = pages[state.activePageIndex] || pages[0];
      if (!page) return document.querySelector('.page-body');

      if (state.activeZone === 'header') return page.querySelector('.header-editor');
      if (state.activeZone === 'footer') return page.querySelector('.footer-editor');
      return page.querySelector('.page-body');
    }

    function insertImageFromUrl(src, alt = 'Imagen insertada') {
      const target = getTargetEditable();
      if (!target) return;

      const wrapper = createImageWrapperElement(src, alt);
      insertNodeAtCaret(wrapper, target);

      if (state.activeZone === 'header') {
        state.headerHtml = target.innerHTML;
        syncHeadersAndFooters(target);
      } else if (state.activeZone === 'footer') {
        state.footerHtml = target.innerHTML;
        syncHeadersAndFooters(target);
      } else {
        schedulePagination();
      }

      selectImageWrapper(wrapper);
      triggerAutoSave();
    }

    function createImageWrapperElement(src, alt = 'Imagen') {
      const id = 'img_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      const wrapper = document.createElement('span');
      wrapper.className = 'doc-img-wrapper';
      wrapper.id = id;
      wrapper.contentEditable = 'false';
      wrapper.dataset.wrap = 'inline';
      wrapper.dataset.rotation = '0';
      wrapper.dataset.opacity = '100';
      wrapper.dataset.brightness = '100';
      wrapper.dataset.contrast = '100';
      wrapper.dataset.marginX = '8';
      wrapper.dataset.marginY = '6';

      const isHeaderOrFooter = state.activeZone === 'header' || state.activeZone === 'footer';
      wrapper.style.width = isHeaderOrFooter ? '110px' : '260px';
      wrapper.style.height = 'auto';

      const img = document.createElement('img');
      img.src = src;
      img.alt = alt;
      img.draggable = false;
      img.onerror = () => {
        img.src = 'https://placehold.co/320x180/E8F0FE/1A73E8?text=Imagen+no+disponible';
      };
      wrapper.appendChild(img);

      appendEightHandles(wrapper);
      bindImageInteractions(wrapper);
      return wrapper;
    }

    function appendEightHandles(wrapper) {
      wrapper.querySelectorAll('.img-handle').forEach(h => h.remove());
      ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(dir => {
        const h = document.createElement('span');
        h.className = 'img-handle';
        h.dataset.dir = dir;
        wrapper.appendChild(h);
      });
    }

    function rehydrateImagesInRoot(root) {
      root.querySelectorAll('.doc-img-wrapper').forEach(wrapper => {
        wrapper.contentEditable = 'false';
        const img = wrapper.querySelector('img');
        if (img) img.draggable = false;
        appendEightHandles(wrapper);
        bindImageInteractions(wrapper);
      });
    }

    function bindImageInteractions(wrapper) {
      if (wrapper.dataset.bound === '1') return;
      wrapper.dataset.bound = '1';

      wrapper.addEventListener('mousedown', (e) => {
        if (state.mode === 'view') return;
        e.stopPropagation();

        const page = wrapper.closest('.doc-page');
        const pIdx = page ? getPageIndex(page) : 0;
        if (wrapper.closest('.page-header')) setActiveZone('header', pIdx);
        else if (wrapper.closest('.page-footer')) setActiveZone('footer', pIdx);
        else setActiveZone('body', pIdx);

        selectImageWrapper(wrapper);

        const handle = e.target.closest('.img-handle');
        if (handle) {
          startImageResize(e, wrapper, handle.dataset.dir);
        } else {
          startImageDrag(e, wrapper);
        }
      });
    }

    function selectImageWrapper(wrapper) {
      deselectImage();
      wrapper.classList.add('selected');
      state.selectedImageId = wrapper.id;
      positionFloatingImageToolbar(wrapper);
      syncImageDrawerInputs(wrapper);
    }

    function deselectImage() {
      document.querySelectorAll('.doc-img-wrapper.selected').forEach(el => el.classList.remove('selected'));
      state.selectedImageId = null;
      document.getElementById('image-floating-toolbar').classList.remove('visible');
    }

    function getSelectedImageWrapper() {
      if (!state.selectedImageId) return null;
      return document.getElementById(state.selectedImageId);
    }

    function positionFloatingImageToolbar(wrapper) {
      const tb = document.getElementById('image-floating-toolbar');
      if (!wrapper || !wrapper.isConnected) {
        tb.classList.remove('visible');
        return;
      }
      const rect = wrapper.getBoundingClientRect();
      tb.classList.add('visible');

      const wrapMode = wrapper.dataset.wrap || 'inline';
      tb.querySelectorAll('.wrap-mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.wrap === wrapMode);
      });

      const left = Math.max(12, Math.min(window.innerWidth - tb.offsetWidth - 16, rect.left));
      const top = rect.bottom + 8 + tb.offsetHeight < window.innerHeight
        ? rect.bottom + 8
        : Math.max(60, rect.top - tb.offsetHeight - 8);

      tb.style.left = `${left}px`;
      tb.style.top = `${top}px`;
    }

    /* 8-Handle Resize with Real-time px & cm Tooltip */
    function startImageResize(e, wrapper, dir) {
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = wrapper.offsetWidth;
      const startH = wrapper.offsetHeight || wrapper.querySelector('img').offsetHeight || 120;
      const ratio = startW / Math.max(1, startH);
      const lockRatio = document.getElementById('img-lock-ratio')?.checked ?? true;
      const tooltip = document.getElementById('img-resize-tooltip');

      const maxW = PAGE_WIDTH_PX - 20;
      const maxH = wrapper.closest('.page-header, .page-footer') ? 190 : 1050;

      const onMove = (ev) => {
        const dx = (ev.clientX - startX) / state.zoom;
        const dy = (ev.clientY - startY) / state.zoom;
        let newW = startW;
        let newH = startH;

        if (dir.includes('e')) newW = startW + dx;
        if (dir.includes('w')) newW = startW - dx;
        if (dir.includes('s')) newH = startH + dy;
        if (dir.includes('n')) newH = startH - dy;

        newW = Math.max(20, Math.min(maxW, newW));
        newH = Math.max(20, Math.min(maxH, newH));

        if (lockRatio && (dir.length === 2 || dir === 'e' || dir === 'w')) {
          newH = newW / ratio;
        } else if (lockRatio && (dir === 'n' || dir === 's')) {
          newW = newH * ratio;
        }

        wrapper.style.width = `${Math.round(newW)}px`;
        wrapper.style.height = `${Math.round(newH)}px`;

        const cmW = (newW / 37.795).toFixed(2);
        const cmH = (newH / 37.795).toFixed(2);
        tooltip.style.display = 'block';
        tooltip.style.left = `${ev.clientX + 14}px`;
        tooltip.style.top = `${ev.clientY + 14}px`;
        tooltip.textContent = `${Math.round(newW)} × ${Math.round(newH)} px  (${cmW} × ${cmH} cm)`;

        positionFloatingImageToolbar(wrapper);
        syncImageDrawerInputs(wrapper);
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        tooltip.style.display = 'none';
        syncAfterImageMutation(wrapper);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }

    /* Unrestricted 360° Free Dragging across entire Page / Header / Footer */
    function startImageDrag(e, wrapper) {
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const wrapMode = wrapper.dataset.wrap || 'inline';
      const isFreeFloat = (wrapMode === 'behind-text' || wrapMode === 'in-front');

      const hostZone = wrapper.closest('.page-header, .page-footer, .doc-page');
      const zoneRect = hostZone.getBoundingClientRect();
      const origLeft = parseFloat(wrapper.style.left || wrapper.offsetLeft || 0);
      const origTop = parseFloat(wrapper.style.top || wrapper.offsetTop || 0);
      const origMarginTop = parseFloat(wrapper.style.marginTop || 0);

      const dropCaret = document.getElementById('inline-drop-caret');
      const guideV = document.getElementById('snap-guide-v');
      const guideH = document.getElementById('snap-guide-h');
      let dragged = false;

      const onMove = (ev) => {
        const dx = (ev.clientX - startX) / state.zoom;
        const dy = (ev.clientY - startY) / state.zoom;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragged = true;
        if (!dragged) return;

        if (isFreeFloat) {
          // Unrestricted 360° placement up to any edge or outer margin without minimum top/left clamps
          const minX = -Math.round(wrapper.offsetWidth * 0.6);
          const maxX = Math.round(hostZone.offsetWidth - wrapper.offsetWidth * 0.4);
          const minY = -Math.round(wrapper.offsetHeight * 0.6);
          const maxY = Math.round(hostZone.offsetHeight - wrapper.offsetHeight * 0.4);

          let nextX = Math.max(minX, Math.min(maxX, origLeft + dx));
          let nextY = Math.max(minY, Math.min(maxY, origTop + dy));

          // Magnetic center alignment guides
          const centerX = hostZone.offsetWidth / 2;
          const imgCenterX = nextX + wrapper.offsetWidth / 2;
          if (Math.abs(imgCenterX - centerX) < 8) {
            nextX = centerX - wrapper.offsetWidth / 2;
            guideV.style.display = 'block';
            guideV.style.left = `${zoneRect.left + centerX * state.zoom}px`;
          } else {
            guideV.style.display = 'none';
          }

          const centerY = hostZone.offsetHeight / 2;
          const imgCenterY = nextY + wrapper.offsetHeight / 2;
          if (Math.abs(imgCenterY - centerY) < 8) {
            nextY = centerY - wrapper.offsetHeight / 2;
            guideH.style.display = 'block';
            guideH.style.top = `${zoneRect.top + centerY * state.zoom}px`;
          } else {
            guideH.style.display = 'none';
          }

          wrapper.style.left = `${Math.round(nextX)}px`;
          wrapper.style.top = `${Math.round(nextY)}px`;
          positionFloatingImageToolbar(wrapper);
          syncImageDrawerInputs(wrapper);
        } else if (wrapMode === 'wrap-text') {
          const relX = (ev.clientX - zoneRect.left) / state.zoom;
          wrapper.dataset.floatSide = relX > hostZone.offsetWidth / 2 ? 'right' : 'left';
          wrapper.style.marginTop = `${Math.max(0, Math.round(origMarginTop + dy))}px`;
          positionFloatingImageToolbar(wrapper);
        } else {
          // Inline / Break-text: blue vertical caret guide following cursor
          const range = getCaretRangeFromPoint(ev.clientX, ev.clientY);
          if (range) {
            const rRect = range.getBoundingClientRect();
            if (rRect.height > 0) {
              dropCaret.style.display = 'block';
              dropCaret.style.left = `${rRect.left}px`;
              dropCaret.style.top = `${rRect.top}px`;
              dropCaret.style.height = `${Math.max(18, rRect.height)}px`;
            }
          }
        }
      };

      const onUp = (ev) => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        dropCaret.style.display = 'none';
        guideV.style.display = 'none';
        guideH.style.display = 'none';

        if (!dragged) return;

        if (!isFreeFloat && wrapMode !== 'wrap-text') {
          const range = getCaretRangeFromPoint(ev.clientX, ev.clientY);
          if (range) {
            const targetEd = (range.startContainer.nodeType === Node.ELEMENT_NODE
              ? range.startContainer
              : range.startContainer.parentElement)?.closest('.header-editor, .footer-editor, .page-body');
            if (targetEd && !wrapper.contains(range.startContainer)) {
              range.insertNode(wrapper);
              selectImageWrapper(wrapper);
            }
          }
        }
        syncAfterImageMutation(wrapper);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }

    function getCaretRangeFromPoint(x, y) {
      if (document.caretRangeFromPoint) {
        return document.caretRangeFromPoint(x, y);
      } else if (document.caretPositionFromPoint) {
        const pos = document.caretPositionFromPoint(x, y);
        if (pos) {
          const r = document.createRange();
          r.setStart(pos.offsetNode, pos.offset);
          r.collapse(true);
          return r;
        }
      }
      return null;
    }

    /* 5 Official Wrap & Visibility Modes */
    function setSelectedImageWrap(mode) {
      const wrapper = getSelectedImageWrapper();
      if (!wrapper) return;

      const prevMode = wrapper.dataset.wrap || 'inline';
      wrapper.dataset.wrap = mode;

      if (mode === 'behind-text' || mode === 'in-front') {
        const fullContainer = wrapper.closest('.page-header, .page-footer') || wrapper.closest('.doc-page');
        if (fullContainer && wrapper.parentElement !== fullContainer) {
          const rect = wrapper.getBoundingClientRect();
          const hostRect = fullContainer.getBoundingClientRect();
          const curLeft = Math.round((rect.left - hostRect.left) / state.zoom);
          const curTop = Math.round((rect.top - hostRect.top) / state.zoom);
          fullContainer.appendChild(wrapper);
          wrapper.style.left = `${curLeft}px`;
          wrapper.style.top = `${curTop}px`;
        } else if (prevMode !== 'behind-text' && prevMode !== 'in-front') {
          wrapper.style.left = `${wrapper.offsetLeft || 40}px`;
          wrapper.style.top = `${wrapper.offsetTop || 20}px`;
        }
      } else {
        const page = wrapper.closest('.doc-page');
        if (page && wrapper.parentElement === page) {
          const editor = page.querySelector('.page-body');
          const targetP = editor.firstElementChild || editor;
          targetP.insertBefore(wrapper, targetP.firstChild);
        }
        wrapper.style.left = '';
        wrapper.style.top = '';
      }

      positionFloatingImageToolbar(wrapper);
      syncImageDrawerInputs(wrapper);
      syncAfterImageMutation(wrapper);
    }

    function syncAfterImageMutation(wrapper) {
      if (wrapper.closest('.page-header')) {
        const hEd = wrapper.closest('.page-header').querySelector('.header-editor');
        state.headerHtml = hEd.innerHTML;
        syncHeadersAndFooters(hEd);
        schedulePagination();
      } else if (wrapper.closest('.page-footer')) {
        const fEd = wrapper.closest('.page-footer').querySelector('.footer-editor');
        state.footerHtml = fEd.innerHTML;
        syncHeadersAndFooters(fEd);
        schedulePagination();
      } else {
        schedulePagination();
      }
      triggerAutoSave();
    }

    /* Image Options Drawer Sync & Controls */
    function openImageOptionsDrawer() {
      const drawer = document.getElementById('right-drawer');
      drawer.classList.add('open');
      document.getElementById('drawer-title').textContent = 'Opciones de imagen';
      document.getElementById('drawer-image-panel').style.display = 'block';
      document.getElementById('drawer-comments-panel').style.display = 'none';
      const wrapper = getSelectedImageWrapper();
      if (wrapper) syncImageDrawerInputs(wrapper);
    }

    function syncImageDrawerInputs(wrapper) {
      const wPx = wrapper.offsetWidth || 200;
      const hPx = wrapper.offsetHeight || 140;
      document.getElementById('img-prop-w').value = (wPx / 37.795).toFixed(2);
      document.getElementById('img-prop-h').value = (hPx / 37.795).toFixed(2);
      document.getElementById('img-prop-rot').value = wrapper.dataset.rotation || 0;
      document.getElementById('img-prop-x').value = parseInt(wrapper.style.left || wrapper.offsetLeft || 0, 10);
      document.getElementById('img-prop-y').value = parseInt(wrapper.style.top || wrapper.offsetTop || 0, 10);
      document.getElementById('img-prop-mx').value = wrapper.dataset.marginX || 8;
      document.getElementById('img-prop-my').value = wrapper.dataset.marginY || 6;

      const op = wrapper.dataset.opacity || 100;
      const br = wrapper.dataset.brightness || 100;
      const ct = wrapper.dataset.contrast || 100;
      document.getElementById('img-prop-opacity').value = op;
      document.getElementById('img-prop-brightness').value = br;
      document.getElementById('img-prop-contrast').value = ct;
      document.getElementById('val-opacity').textContent = `${op}%`;
      document.getElementById('val-brightness').textContent = `${br}%`;
      document.getElementById('val-contrast').textContent = `${ct}%`;

      const wrapMode = wrapper.dataset.wrap || 'inline';
      document.querySelectorAll('.wrap-opt-pill').forEach(btn => {
        const active = btn.dataset.wrap === wrapMode;
        btn.style.background = active ? '#D3E3FD' : 'transparent';
        btn.style.borderColor = active ? '#0B57D0' : '#C4C7C5';
      });
    }

    function updateImageDimFromCm(axis, cmVal) {
      const wrapper = getSelectedImageWrapper();
      if (!wrapper) return;
      const px = Math.max(20, Math.round(parseFloat(cmVal || 1) * 37.795));
      const lock = document.getElementById('img-lock-ratio').checked;
      const curW = wrapper.offsetWidth || 100;
      const curH = wrapper.offsetHeight || 100;
      const ratio = curW / Math.max(1, curH);

      if (axis === 'w') {
        wrapper.style.width = `${px}px`;
        if (lock) wrapper.style.height = `${Math.round(px / ratio)}px`;
      } else {
        wrapper.style.height = `${px}px`;
        if (lock) wrapper.style.width = `${Math.round(px * ratio)}px`;
      }
      positionFloatingImageToolbar(wrapper);
      syncImageDrawerInputs(wrapper);
      syncAfterImageMutation(wrapper);
    }

    function updateImageRotation(deg) {
      const wrapper = getSelectedImageWrapper();
      if (!wrapper) return;
      const d = parseInt(deg || 0, 10) % 360;
      wrapper.dataset.rotation = d;
      wrapper.style.transform = `rotate(${d}deg)`;
      syncAfterImageMutation(wrapper);
    }

    function rotateSelectedImage90() {
      const wrapper = getSelectedImageWrapper();
      if (!wrapper) return;
      const next = ((parseInt(wrapper.dataset.rotation || 0, 10) + 90) % 360);
      document.getElementById('img-prop-rot').value = next;
      updateImageRotation(next);
    }

    function updateImagePos(axis, val) {
      const wrapper = getSelectedImageWrapper();
      if (!wrapper) return;
      if (wrapper.dataset.wrap !== 'behind-text' && wrapper.dataset.wrap !== 'in-front') {
        setSelectedImageWrap('in-front');
      }
      if (axis === 'x') wrapper.style.left = `${parseInt(val || 0, 10)}px`;
      if (axis === 'y') wrapper.style.top = `${parseInt(val || 0, 10)}px`;
      positionFloatingImageToolbar(wrapper);
      syncAfterImageMutation(wrapper);
    }

    function updateImageMargin(axis, val) {
      const wrapper = getSelectedImageWrapper();
      if (!wrapper) return;
      const px = Math.max(0, parseInt(val || 0, 10));
      if (axis === 'x') {
        wrapper.dataset.marginX = px;
        wrapper.style.marginLeft = `${px}px`;
        wrapper.style.marginRight = `${px}px`;
      } else {
        wrapper.dataset.marginY = px;
        wrapper.style.marginTop = `${px}px`;
        wrapper.style.marginBottom = `${px}px`;
      }
      syncAfterImageMutation(wrapper);
    }

    function updateImageFilters() {
      const wrapper = getSelectedImageWrapper();
      if (!wrapper) return;
      const op = document.getElementById('img-prop-opacity').value;
      const br = document.getElementById('img-prop-brightness').value;
      const ct = document.getElementById('img-prop-contrast').value;
      wrapper.dataset.opacity = op;
      wrapper.dataset.brightness = br;
      wrapper.dataset.contrast = ct;

      document.getElementById('val-opacity').textContent = `${op}%`;
      document.getElementById('val-brightness').textContent = `${br}%`;
      document.getElementById('val-contrast').textContent = `${ct}%`;

      const img = wrapper.querySelector('img');
      if (img) {
        img.style.opacity = (op / 100).toString();
        img.style.filter = `brightness(${br}%) contrast(${ct}%)`;
      }
      syncAfterImageMutation(wrapper);
    }

    function resetImageFilters() {
      document.getElementById('img-prop-opacity').value = 100;
      document.getElementById('img-prop-brightness').value = 100;
      document.getElementById('img-prop-contrast').value = 100;
      updateImageFilters();
    }

    function deleteSelectedImage() {
      const wrapper = getSelectedImageWrapper();
      if (!wrapper) return;
      const parentZone = wrapper.closest('.page-header, .page-footer, .page-body');
      wrapper.remove();
      deselectImage();
      if (parentZone) {
        if (parentZone.classList.contains('page-header')) {
          const hEd = parentZone.querySelector('.header-editor');
          state.headerHtml = hEd.innerHTML;
          syncHeadersAndFooters(hEd);
        } else if (parentZone.classList.contains('page-footer')) {
          const fEd = parentZone.querySelector('.footer-editor');
          state.footerHtml = fEd.innerHTML;
          syncHeadersAndFooters(fEd);
        }
      }
      schedulePagination();
      triggerAutoSave();
    }

    /* Paste & Drop Handlers */
    function handleEditorPaste(e, editor) {
      if (state.mode === 'view') {
        e.preventDefault();
        return;
      }
      setTimeout(() => schedulePagination(), 0);
      const items = e.clipboardData?.items;
      if (items) {
        for (const item of items) {
          if (item.type.startsWith('image/')) {
            e.preventDefault();
            const file = item.getAsFile();
            readImageFileAsDataUrl(file);
            return;
          }
        }
      }
    }

    function handleEditorDrop(e, editor) {
      const files = e.dataTransfer?.files;
      if (files && files.length > 0 && files[0].type.startsWith('image/')) {
        e.preventDefault();
        const page = editor.closest('.doc-page');
        const pIdx = page ? getPageIndex(page) : 0;
        if (editor.classList.contains('header-editor')) setActiveZone('header', pIdx);
        else if (editor.classList.contains('footer-editor')) setActiveZone('footer', pIdx);
        else setActiveZone('body', pIdx);

        readImageFileAsDataUrl(files[0]);
      }
    }

    function handleImageFileUpload(e) {
      const file = e.target.files?.[0];
      if (file) {
        readImageFileAsDataUrl(file);
        e.target.value = '';
      }
    }

    async function readImageFileAsDataUrl(file) {
      if (!state.editable) return;
      if (CFG.subirImagen) {
        showToast('Subiendo imagen…');
        try {
          const ruta = await CFG.subirImagen(file);
          const url = await CFG.urlImagen(ruta);
          insertImageFromUrl(url, file.name);
          document.querySelectorAll('img').forEach(i => { if (i.getAttribute('src') === url && !i.dataset.crumbSrc) i.dataset.crumbSrc = ruta; });
          triggerAutoSave();
        } catch (err) { showToast(err.message || 'No se pudo subir la imagen'); }
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        insertImageFromUrl(ev.target.result, file.name);
      };
      reader.readAsDataURL(file);
    }

    /* =========================================================================
       7. RICH TEXT FORMATTING & TOOLBAR COMMANDS
       ========================================================================= */
    function execDocCmd(cmd, value = null) {
      if (state.mode === 'view') return;
      document.execCommand(cmd, false, value);
      updateToolbarState();
      updateOutline();
      schedulePagination();
      triggerAutoSave();
    }

    function applyHeadingStyle(type) {
      if (state.mode === 'view') return;
      const mapLabel = {
        P: 'Texto normal',
        TITLE: 'Título',
        SUBTITLE: 'Subtítulo',
        H1: 'Encabezado 1',
        H2: 'Encabezado 2',
        H3: 'Encabezado 3'
      };
      if (type === 'TITLE') {
        document.execCommand('formatBlock', false, 'P');
        const sel = window.getSelection();
        if (sel && sel.rangeCount) {
          const p = (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest('p');
          if (p) p.className = 'doc-title-style';
        }
      } else if (type === 'SUBTITLE') {
        document.execCommand('formatBlock', false, 'P');
        const sel = window.getSelection();
        if (sel && sel.rangeCount) {
          const p = (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest('p');
          if (p) p.className = 'doc-subtitle-style';
        }
      } else {
        document.execCommand('formatBlock', false, type);
      }
      document.getElementById('heading-label').textContent = mapLabel[type] || 'Texto normal';
      updateOutline();
      schedulePagination();
      triggerAutoSave();
    }

    function applyFontFamily(font) {
      if (state.mode === 'view') return;
      document.execCommand('fontName', false, font);
      const lbl = document.getElementById('font-label');
      lbl.textContent = font;
      lbl.style.fontFamily = font;
      schedulePagination();
      triggerAutoSave();
    }

    function stepFontSize(delta) {
      const inp = document.getElementById('font-size-input');
      const cur = parseInt(inp.value, 10) || 11;
      const next = Math.max(6, Math.min(96, cur + delta));
      inp.value = next;
      applyFontSizePt(next);
    }

    function applyFontSizePt(pt) {
      if (state.mode === 'view') return;
      const size = Math.max(6, Math.min(96, parseInt(pt, 10) || 11));
      document.getElementById('font-size-input').value = size;

      const sel = window.getSelection();
      if (sel && sel.rangeCount && !sel.isCollapsed) {
        document.execCommand('fontSize', false, '7');
        document.querySelectorAll('font[size="7"]').forEach(f => {
          const span = document.createElement('span');
          span.style.fontSize = `${size}pt`;
          span.innerHTML = f.innerHTML;
          f.replaceWith(span);
        });
      }
      schedulePagination();
      triggerAutoSave();
    }

    function insertChecklist() {
      if (state.mode === 'view') return;
      const ul = document.createElement('ul');
      ul.className = 'doc-checklist';
      ul.innerHTML = `<li><input type="checkbox" /><span>Elemento de lista</span></li>`;
      insertNodeAtCaret(ul, getTargetEditable());
      schedulePagination();
      triggerAutoSave();
    }

    function insertTable(rows, cols) {
      if (state.mode === 'view') return;
      const table = document.createElement('table');
      const tbody = document.createElement('tbody');
      for (let r = 0; r < rows; r++) {
        const tr = document.createElement('tr');
        for (let c = 0; c < cols; c++) {
          const td = document.createElement('td');
          td.innerHTML = '<br>';
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      insertNodeAtCaret(table, getTargetEditable());
      schedulePagination();
      triggerAutoSave();
    }

    function insertNodeAtCaret(node, fallbackTarget) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount) {
        const range = sel.getRangeAt(0);
        const host = (range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? range.commonAncestorContainer
          : range.commonAncestorContainer.parentElement)?.closest('.header-editor, .footer-editor, .page-body');
        if (host) {
          range.deleteContents();
          range.insertNode(node);
          range.setStartAfter(node);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
          return;
        }
      }
      if (fallbackTarget) {
        fallbackTarget.appendChild(node);
      }
    }

    function updateToolbarState() {
      try {
        document.getElementById('btn-bold').classList.toggle('active', document.queryCommandState('bold'));
        document.getElementById('btn-italic').classList.toggle('active', document.queryCommandState('italic'));
        document.getElementById('btn-underline').classList.toggle('active', document.queryCommandState('underline'));
        document.getElementById('btn-strike').classList.toggle('active', document.queryCommandState('strikeThrough'));
      } catch (_) {}
    }

    function applySuggestionMark() {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.isCollapsed) return;
      const node = sel.anchorNode;
      if (node && node.nodeType === Node.TEXT_NODE && !node.parentElement.closest('ins.doc-suggestion')) {
        const offset = sel.anchorOffset;
        if (offset > 0) {
          const r = document.createRange();
          r.setStart(node, offset - 1);
          r.setEnd(node, offset);
          const ins = document.createElement('ins');
          ins.className = 'doc-suggestion';
          r.surroundContents(ins);
          sel.collapse(ins, 1);
        }
      }
    }

    function toggleFormatPainter() {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const el = sel.anchorNode.nodeType === Node.ELEMENT_NODE ? sel.anchorNode : sel.anchorNode.parentElement;
      const cs = window.getComputedStyle(el);
      state.formatPainterStyles = {
        fontWeight: cs.fontWeight,
        fontStyle: cs.fontStyle,
        textDecoration: cs.textDecoration,
        color: cs.color,
        fontFamily: cs.fontFamily,
        fontSize: cs.fontSize
      };
      document.getElementById('btn-format-painter').classList.add('active');
      showToast('Formato copiado: selecciona texto para aplicarlo');
    }

    function applyFormatPainter() {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed || !state.formatPainterStyles) return;
      const span = document.createElement('span');
      Object.assign(span.style, state.formatPainterStyles);
      const r = sel.getRangeAt(0);
      span.appendChild(r.extractContents());
      r.insertNode(span);
      state.formatPainterStyles = null;
      document.getElementById('btn-format-painter').classList.remove('active');
      triggerAutoSave();
    }

    /* =========================================================================
       8. RULER DRAWING & DRAGGING IN CENTIMETERS
       ========================================================================= */
    function drawRulerTicks() {
      const canvas = document.getElementById('ruler-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#5F6368';
      ctx.strokeStyle = '#9AA0A6';
      ctx.font = '9px Inter, sans-serif';
      ctx.textAlign = 'center';

      const pxPerCm = 37.7952756;
      const totalCm = 21;

      for (let cm = 0; cm <= totalCm; cm++) {
        const x = Math.round(cm * pxPerCm);
        ctx.beginPath();
        ctx.moveTo(x, 12);
        ctx.lineTo(x, 22);
        ctx.stroke();

        if (cm > 0 && cm < totalCm) {
          ctx.fillText(cm.toString(), x, 10);
        }

        const halfX = Math.round((cm + 0.5) * pxPerCm);
        if (halfX < canvas.width) {
          ctx.beginPath();
          ctx.moveTo(halfX, 15);
          ctx.lineTo(halfX, 22);
          ctx.stroke();
        }
      }
    }

    function setupRulerDrag() {
      const leftH = document.getElementById('ruler-handle-left');
      const rightH = document.getElementById('ruler-handle-right');

      const attachDrag = (handle, side) => {
        handle.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const containerRect = document.getElementById('ruler-canvas-container').getBoundingClientRect();
          const onMove = (ev) => {
            const relX = ev.clientX - containerRect.left;
            if (side === 'left') {
              state.marginLeft = Math.max(24, Math.min(260, Math.round(relX)));
            } else {
              state.marginRight = Math.max(24, Math.min(260, Math.round(PAGE_WIDTH_PX - relX)));
            }
            applyMarginsToUI();
          };
          const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
            schedulePagination();
            triggerAutoSave();
          };
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        });
      };

      attachDrag(leftH, 'left');
      attachDrag(rightH, 'right');
    }

    function applyMarginsToUI() {
      document.getElementById('ruler-shade-left').style.width = `${state.marginLeft}px`;
      document.getElementById('ruler-shade-right').style.width = `${state.marginRight}px`;
      document.getElementById('ruler-handle-left').style.left = `${state.marginLeft}px`;
      document.getElementById('ruler-handle-right').style.left = `${PAGE_WIDTH_PX - state.marginRight}px`;

      document.querySelectorAll('.doc-page').forEach(p => {
        p.style.setProperty('--margin-left', `${state.marginLeft}px`);
        p.style.setProperty('--margin-right', `${state.marginRight}px`);
      });
    }

    /* =========================================================================
       9. DROPDOWNS, MODALS, COMMENTS, FIND & REPLACE
       ========================================================================= */
    function setupGlobalDropdowns() {
      const dd = document.getElementById('global-dropdown');

      document.querySelectorAll('.menu-trigger').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openTopMenuDropdown(btn.dataset.menu, btn);
        });
      });

      document.getElementById('zoom-trigger').addEventListener('click', (e) => {
        e.stopPropagation();
        showMenuItems(e.currentTarget, [50, 75, 90, 100, 125, 150, 200].map(z => ({
          label: `${z}%`,
          action: () => setZoom(z / 100)
        })));
      });

      document.getElementById('heading-trigger').addEventListener('click', (e) => {
        e.stopPropagation();
        showMenuItems(e.currentTarget, [
          { label: 'Texto normal', action: () => applyHeadingStyle('P') },
          { label: '<span style="font-size:20px;">Título</span>', action: () => applyHeadingStyle('TITLE') },
          { label: '<span style="font-size:14px;color:#5F6368;">Subtítulo</span>', action: () => applyHeadingStyle('SUBTITLE') },
          { label: '<strong style="font-size:17px;">Encabezado 1</strong>', action: () => applyHeadingStyle('H1') },
          { label: '<strong style="font-size:15px;">Encabezado 2</strong>', action: () => applyHeadingStyle('H2') },
          { label: '<strong style="font-size:13.5px;">Encabezado 3</strong>', action: () => applyHeadingStyle('H3') }
        ]);
      });

      document.getElementById('font-trigger').addEventListener('click', (e) => {
        e.stopPropagation();
        showMenuItems(e.currentTarget, FONT_FAMILIES.map(f => ({
          label: `<span style="font-family:'${f}',sans-serif;">${f}</span>`,
          action: () => applyFontFamily(f)
        })));
      });

      document.getElementById('text-color-trigger').addEventListener('click', (e) => {
        e.stopPropagation();
        openColorPalette(e.currentTarget, (color) => {
          document.getElementById('text-color-bar').style.background = color;
          execDocCmd('foreColor', color);
        });
      });

      document.getElementById('hilite-color-trigger').addEventListener('click', (e) => {
        e.stopPropagation();
        openColorPalette(e.currentTarget, (color) => {
          document.getElementById('hilite-color-bar').style.background = color;
          execDocCmd('hiliteColor', color);
        }, true);
      });

      document.getElementById('insert-image-trigger').addEventListener('click', (e) => {
        e.stopPropagation();
        showMenuItems(e.currentTarget, [
          { icon: 'upload', label: 'Subir del ordenador', action: () => document.getElementById('hidden-image-file').click() },
          { icon: 'link', label: 'Mediante URL', action: () => openImageUrlModal() },
          { icon: 'image', label: 'Insertar imagen de muestra', action: () => insertImageFromUrl('https://placehold.co/360x200/D3E3FD/0B57D0?text=Imagen+de+muestra') }
        ]);
      });

      document.getElementById('align-trigger').addEventListener('click', (e) => {
        e.stopPropagation();
        showMenuItems(e.currentTarget, [
          { icon: 'format_align_left', label: 'Alinear a la izquierda', shortcut: 'Ctrl+Mayús+L', action: () => { execDocCmd('justifyLeft'); document.getElementById('align-current-icon').textContent = 'format_align_left'; } },
          { icon: 'format_align_center', label: 'Centrar', shortcut: 'Ctrl+Mayús+E', action: () => { execDocCmd('justifyCenter'); document.getElementById('align-current-icon').textContent = 'format_align_center'; } },
          { icon: 'format_align_right', label: 'Alinear a la derecha', shortcut: 'Ctrl+Mayús+R', action: () => { execDocCmd('justifyRight'); document.getElementById('align-current-icon').textContent = 'format_align_right'; } },
          { icon: 'format_align_justify', label: 'Justificar', shortcut: 'Ctrl+Mayús+J', action: () => { execDocCmd('justifyFull'); document.getElementById('align-current-icon').textContent = 'format_align_justify'; } }
        ]);
      });

      document.getElementById('line-spacing-trigger').addEventListener('click', (e) => {
        e.stopPropagation();
        showMenuItems(e.currentTarget, [
          { label: 'Sencillo (1.15)', action: () => setDocumentLineHeight('1.15') },
          { label: '1.5', action: () => setDocumentLineHeight('1.5') },
          { label: 'Doble (2.0)', action: () => setDocumentLineHeight('2.0') }
        ]);
      });


      document.addEventListener('click', () => {
        dd.classList.remove('open');
        document.querySelectorAll('.menu-trigger').forEach(b => b.classList.remove('open'));
      });
    }

    function openTopMenuDropdown(menuName, triggerEl) {
      document.querySelectorAll('.menu-trigger').forEach(b => b.classList.remove('open'));
      triggerEl.classList.add('open');

      const menus = {
        file: [
          ...(CFG.puedeImprimir ? [
          { icon: 'download', label: 'Descargar como HTML (.html)', action: () => exportAsHtml() },
          { icon: 'description', label: 'Descargar como texto sin formato (.txt)', action: () => exportAsTxt() },
          { divider: true }] : []),
          ...(state.editable ? [{ icon: 'settings', label: 'Configuración de página', action: () => openPageSetupModal() }] : []),
          ...(CFG.puedeImprimir ? [{ icon: 'print', label: 'Imprimir', shortcut: 'Ctrl+P', action: () => window.print() }] : [])
        ],
        edit: [
          { icon: 'undo', label: 'Deshacer', shortcut: 'Ctrl+Z', action: () => execDocCmd('undo') },
          { icon: 'redo', label: 'Rehacer', shortcut: 'Ctrl+Y', action: () => execDocCmd('redo') },
          { divider: true },
          ...(puedePegar() ? [
            { icon: 'content_cut', label: 'Cortar', shortcut: 'Ctrl+X', action: () => execDocCmd('cut') },
            { icon: 'content_copy', label: 'Copiar', shortcut: 'Ctrl+C', action: () => execDocCmd('copy') }] : []),
          { icon: 'select_all', label: 'Seleccionar todo', shortcut: 'Ctrl+A', action: () => { getTargetEditable()?.focus(); execDocCmd('selectAll'); } },
          { divider: true },
          { icon: 'find_replace', label: 'Buscar y reemplazar', shortcut: 'Ctrl+H', action: () => toggleFindReplace() }
        ],
        view: [
          { icon: 'straighten', label: `${state.showRuler ? '✓ ' : ''}Mostrar regla`, action: () => { state.showRuler = !state.showRuler; document.getElementById('ruler-wrapper').classList.toggle('hidden', !state.showRuler); } },
          { icon: 'toc', label: 'Mostrar esquema', action: () => toggleLeftSidebar() },
          { icon: 'fullscreen', label: 'Pantalla completa', action: () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen(); else document.exitFullscreen(); } }
        ],
        insert: [
          { icon: 'image', label: 'Imagen (Subir del ordenador)', action: () => document.getElementById('hidden-image-file').click() },
          { icon: 'table_chart', label: 'Tabla...', action: () => openTablePicker(triggerEl) },
          { icon: 'link', label: 'Enlace', shortcut: 'Ctrl+K', action: () => openLinkModal() },
          { icon: 'horizontal_rule', label: 'Línea horizontal', action: () => { const hr = document.createElement('hr'); insertNodeAtCaret(hr, getTargetEditable()); schedulePagination(); } },
          { divider: true },
          { icon: 'vertical_align_top', label: 'Encabezado', action: () => focusZoneOnCurrentPage('header') },
          { icon: 'vertical_align_bottom', label: 'Pie de página', action: () => focusZoneOnCurrentPage('footer') },
          { icon: 'tag', label: `${state.showPageNumbers ? '✓ ' : ''}Números de página`, action: () => { state.showPageNumbers = !state.showPageNumbers; syncHeadersAndFooters(); triggerAutoSave(); } },
          { icon: 'insert_page_break', label: 'Salto de página', shortcut: 'Ctrl+Enter', action: () => insertManualPageBreak() }
        ],
        format: [
          { icon: 'format_bold', label: 'Negrita', shortcut: 'Ctrl+B', action: () => execDocCmd('bold') },
          { icon: 'format_italic', label: 'Cursiva', shortcut: 'Ctrl+I', action: () => execDocCmd('italic') },
          { icon: 'format_underlined', label: 'Subrayado', shortcut: 'Ctrl+U', action: () => execDocCmd('underline') },
          { divider: true },
          { icon: 'format_list_bulleted', label: 'Lista con viñetas', action: () => execDocCmd('insertUnorderedList') },
          { icon: 'format_list_numbered', label: 'Lista numerada', action: () => execDocCmd('insertOrderedList') },
          { icon: 'checklist', label: 'Lista de comprobación', action: () => insertChecklist() },
          { divider: true },
          { icon: 'format_clear', label: 'Borrar formato', action: () => execDocCmd('removeFormat') }
        ],
        tools: [
          { icon: 'spellcheck', label: 'Ortografía y gramática', action: () => runSpellCheck() },
          { icon: '123', label: 'Recuento de palabras', shortcut: 'Ctrl+Mayús+C', action: () => openWordCountModal() }
        ],
        help: [
          { icon: 'keyboard', label: 'Combinaciones de teclas', action: () => openShortcutsModal() },
          { icon: 'info', label: 'Acerca de Documentos de Crumb', action: () => showToast('Documentos de Crumb') }
        ]
      };

      showMenuItems(triggerEl, menus[menuName] || []);
    }

    function showMenuItems(anchorEl, items) {
      const dd = document.getElementById('global-dropdown');
      dd.innerHTML = '';
      items.forEach(item => {
        if (item.divider) {
          const div = document.createElement('div');
          div.className = 'dropdown-divider';
          dd.appendChild(div);
          return;
        }
        const row = document.createElement('div');
        row.className = 'dropdown-item';
        row.innerHTML = `
          <div class="dropdown-item-left">
            ${item.icon ? `<span class="ms-icon" style="font-size:18px;color:#444746;">${item.icon}</span>` : ''}
            <span>${item.label}</span>
          </div>
          ${item.shortcut ? `<span class="dropdown-shortcut">${item.shortcut}</span>` : ''}
        `;
        row.addEventListener('click', (e) => {
          e.stopPropagation();
          dd.classList.remove('open');
          item.action();
        });
        dd.appendChild(row);
      });

      const rect = anchorEl.getBoundingClientRect();
      dd.style.left = `${Math.min(window.innerWidth - 250, rect.left)}px`;
      dd.style.top = `${rect.bottom + 4}px`;
      dd.classList.add('open');
    }

    function openColorPalette(anchorEl, onPick, allowNone = false) {
      const dd = document.getElementById('global-dropdown');
      dd.innerHTML = '';
      if (allowNone) {
        const noneBtn = document.createElement('div');
        noneBtn.className = 'dropdown-item';
        noneBtn.innerHTML = `<div class="dropdown-item-left"><span class="ms-icon">format_color_reset</span><span>Ninguno</span></div>`;
        noneBtn.onclick = () => { dd.classList.remove('open'); onPick('transparent'); };
        dd.appendChild(noneBtn);
      }
      const grid = document.createElement('div');
      grid.className = 'color-grid';
      PALETTE_COLORS.forEach(hex => {
        const sw = document.createElement('div');
        sw.className = 'color-swatch';
        sw.style.background = hex;
        sw.onclick = () => { dd.classList.remove('open'); onPick(hex); };
        grid.appendChild(sw);
      });
      dd.appendChild(grid);
      const rect = anchorEl.getBoundingClientRect();
      dd.style.left = `${Math.min(window.innerWidth - 240, rect.left)}px`;
      dd.style.top = `${rect.bottom + 4}px`;
      dd.classList.add('open');
    }

    function openTablePicker(anchorEl) {
      const dd = document.getElementById('global-dropdown');
      dd.innerHTML = `
        <div class="table-picker-box">
          <div class="table-grid-cells" id="tbl-cells-grid"></div>
          <div id="tbl-dim-label" style="text-align:center;font-size:12px;color:#5F6368;">1 × 1</div>
        </div>
      `;
      const grid = dd.querySelector('#tbl-cells-grid');
      const lbl = dd.querySelector('#tbl-dim-label');
      for (let r = 1; r <= 8; r++) {
        for (let c = 1; c <= 10; c++) {
          const cell = document.createElement('div');
          cell.className = 'table-cell-opt';
          cell.dataset.r = r;
          cell.dataset.c = c;
          cell.addEventListener('mouseenter', () => {
            lbl.textContent = `${c} × ${r}`;
            grid.querySelectorAll('.table-cell-opt').forEach(el => {
              el.classList.toggle('hovered', Number(el.dataset.r) <= r && Number(el.dataset.c) <= c);
            });
          });
          cell.addEventListener('click', () => {
            dd.classList.remove('open');
            insertTable(r, c);
          });
          grid.appendChild(cell);
        }
      }
      const rect = anchorEl.getBoundingClientRect();
      dd.style.left = `${rect.left}px`;
      dd.style.top = `${rect.bottom + 4}px`;
      dd.classList.add('open');
    }

    function setEditorMode(mode) {
      state.mode = mode;
      const map = {
        edit: { icon: 'edit', label: 'Edición' },
        suggest: { icon: 'rate_review', label: 'Sugerencias' },
        view: { icon: 'visibility', label: 'Visualización' }
      };
      const mi = document.getElementById('mode-icon'), ml = document.getElementById('mode-label');
      if (mi) mi.textContent = map[mode].icon;
      if (ml) ml.textContent = map[mode].label;

      const editable = mode !== 'view';
      document.querySelectorAll('.page-body, .header-editor, .footer-editor').forEach(ed => {
        ed.contentEditable = editable;
      });
      showToast(`Modo cambiado a: ${map[mode].label}`);
    }

    function setZoom(z) {
      state.zoom = z;
      document.getElementById('zoom-label').textContent = `${Math.round(z * 100)}%`;
      document.getElementById('pages-container').style.transform = `scale(${z})`;
    }

    function setDocumentLineHeight(lh) {
      document.querySelectorAll('.page-body').forEach(ed => {
        ed.style.lineHeight = lh;
      });
      schedulePagination();
      triggerAutoSave();
    }

    function focusZoneOnCurrentPage(zone) {
      const page = document.querySelectorAll('.doc-page')[state.activePageIndex] || document.querySelector('.doc-page');
      if (!page) return;
      setActiveZone(zone, getPageIndex(page));
      const ed = page.querySelector(zone === 'header' ? '.header-editor' : '.footer-editor');
      ed?.focus();
    }

    function toggleLeftSidebar() {
      const sb = document.getElementById('left-sidebar');
      sb.classList.toggle('collapsed');
      document.getElementById('bottom-status-pill').style.left = sb.classList.contains('collapsed') ? '60px' : '256px';
    }

    function updateOutline() {
      const list = document.getElementById('outline-list');
      const headings = document.querySelectorAll('.page-body h1, .page-body h2, .page-body h3');
      if (!headings.length) {
        list.innerHTML = '<div style="font-size:12px;color:#747775;padding:4px 8px;">Los encabezados que añadas al documento aparecerán aquí.</div>';
        return;
      }
      list.innerHTML = '';
      headings.forEach(h => {
        const txt = h.textContent.trim();
        if (!txt) return;
        const item = document.createElement('div');
        item.className = `outline-item ${h.tagName.toLowerCase()}`;
        item.textContent = txt;
        item.onclick = () => h.scrollIntoView({ behavior: 'smooth', block: 'center' });
        list.appendChild(item);
      });
    }

    function updateWordAndPageCount() {
      const pages = document.querySelectorAll('.doc-page');
      let fullText = '';
      pages.forEach(p => {
        fullText += ' ' + p.querySelector('.page-body').innerText;
      });
      const words = fullText.trim() ? fullText.trim().split(/\s+/).length : 0;
      const curPage = Math.min(pages.length, state.activePageIndex + 1);
      document.getElementById('status-page-info').textContent = `Página ${curPage} de ${pages.length}`;
      document.getElementById('status-word-info').textContent = `${words} ${words === 1 ? 'palabra' : 'palabras'}`;
    }

    function toggleCommentsDrawer() {
      const drawer = document.getElementById('right-drawer');
      const isCommentsOpen = drawer.classList.contains('open') && document.getElementById('drawer-comments-panel').style.display === 'block';
      if (isCommentsOpen) {
        drawer.classList.remove('open');
      } else {
        drawer.classList.add('open');
        document.getElementById('drawer-title').textContent = 'Comentarios';
        document.getElementById('drawer-image-panel').style.display = 'none';
        document.getElementById('drawer-comments-panel').style.display = 'block';
        renderCommentsList();
      }
    }

    function closeRightDrawer() {
      document.getElementById('right-drawer').classList.remove('open');
    }

    function addCommentFromSelection() {
      const sel = window.getSelection();
      const quote = sel && !sel.isCollapsed ? sel.toString().trim() : '';
      openGenericModal(`
        <h3 class="modal-title">Añadir comentario</h3>
        ${quote ? `<div class="comment-quote">"${escapeHtml(quote)}"</div>` : ''}
        <textarea id="new-comment-text" rows="3" style="width:100%;border:1px solid #C4C7C5;border-radius:8px;padding:8px;font-family:var(--font-ui);" placeholder="Escribe tu comentario..."></textarea>
        <div class="modal-actions">
          <button class="btn-secondary" data-on-click="closeGenericModal()">Cancelar</button>
          <button class="btn-primary" data-on-click="confirmAddComment('${escapeAttr(quote)}')">Comentar</button>
        </div>
      `);
      setTimeout(() => document.getElementById('new-comment-text')?.focus(), 50);
    }

    function confirmAddComment(quote) {
      const text = document.getElementById('new-comment-text')?.value.trim();
      if (!text) return;
      const cid = 'cmt_' + Date.now();
      const sel = window.getSelection();
      if (sel && sel.rangeCount && !sel.isCollapsed) {
        try {
          const span = document.createElement('span');
          span.className = 'comment-anchor';
          span.dataset.commentId = cid;
          sel.getRangeAt(0).surroundContents(span);
        } catch (_) {}
      }
      state.comments.unshift({
        id: cid,
        author: 'Usuario Activo',
        date: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        quote,
        text
      });
      closeGenericModal();
      toggleCommentsDrawer();
      triggerAutoSave();
    }

    function renderCommentsList() {
      const box = document.getElementById('comments-list');
      if (!state.comments.length) {
        box.innerHTML = '<div style="font-size:12.5px;color:#747775;text-align:center;padding:20px 8px;">No hay comentarios en este documento.</div>';
        return;
      }
      box.innerHTML = state.comments.map(c => `
        <div class="comment-card">
          <div class="comment-card-header">
            <strong>${escapeHtml(c.author)}</strong>
            <span style="color:#747775;">${c.date}</span>
          </div>
          ${c.quote ? `<div class="comment-quote">"${escapeHtml(c.quote)}"</div>` : ''}
          <div class="comment-text">${escapeHtml(c.text)}</div>
          <div style="text-align:right;">
            <button class="btn-secondary" style="height:24px;font-size:11px;padding:0 10px;" data-on-click="resolveComment('${c.id}')">Resolver ✓</button>
          </div>
        </div>
      `).join('');
    }

    function resolveComment(id) {
      state.comments = state.comments.filter(c => c.id !== id);
      document.querySelectorAll(`.comment-anchor[data-comment-id="${id}"]`).forEach(el => {
        el.replaceWith(document.createTextNode(el.textContent));
      });
      renderCommentsList();
      triggerAutoSave();
      showToast('Comentario resuelto');
    }

    function toggleFindReplace() {
      const bar = document.getElementById('find-replace-bar');
      bar.classList.toggle('open');
      if (bar.classList.contains('open')) {
        document.getElementById('fr-find-input').focus();
        updateFindCount();
      }
    }

    function updateFindCount() {
      const q = document.getElementById('fr-find-input').value;
      const countEl = document.getElementById('fr-count');
      if (!q) {
        countEl.textContent = '0/0';
        return;
      }
      let total = 0;
      document.querySelectorAll('.page-body').forEach(ed => {
        const matches = ed.innerText.match(new RegExp(escapeRegex(q), 'gi'));
        if (matches) total += matches.length;
      });
      countEl.textContent = total > 0 ? `1/${total}` : '0/0';
    }

    function findNextMatch() {
      const q = document.getElementById('fr-find-input').value;
      if (q) window.find(q);
    }

    function replaceCurrentMatch() {
      const q = document.getElementById('fr-find-input').value;
      const rep = document.getElementById('fr-replace-input').value;
      if (!q) return;
      const sel = window.getSelection();
      if (sel && sel.toString().toLowerCase() === q.toLowerCase()) {
        document.execCommand('insertText', false, rep);
        updateFindCount();
        schedulePagination();
        triggerAutoSave();
      } else {
        findNextMatch();
      }
    }

    function replaceAllMatches() {
      const q = document.getElementById('fr-find-input').value;
      const rep = document.getElementById('fr-replace-input').value;
      if (!q) return;
      const rx = new RegExp(escapeRegex(q), 'gi');
      let replaced = 0;
      document.querySelectorAll('.page-body').forEach(ed => {
        const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (rx.test(node.nodeValue)) {
            node.nodeValue = node.nodeValue.replace(rx, () => { replaced++; return rep; });
          }
        }
      });
      updateFindCount();
      schedulePagination();
      triggerAutoSave();
      showToast(`Se reemplazaron ${replaced} coincidencias`);
    }

    function openGenericModal(html) {
      const modal = document.getElementById('generic-modal');
      document.getElementById('generic-modal-body').innerHTML = html;
      modal.classList.add('open');
    }

    function closeGenericModal() {
      document.getElementById('generic-modal').classList.remove('open');
    }

    // Alumnos de la clase: en Crumb vienen de la base (crumb_integrantes); acá, de la página que contiene al editor
    function alumnosDeLaClase() {
      try { if (window.parent && window.parent.CRUMB_ALUMNOS) return window.parent.CRUMB_ALUMNOS; } catch (_) {}
      return [];
    }
    function openShareModal() {
      if (CFG.alCompartir) { CFG.alCompartir(); return; }
      const alumnos = alumnosDeLaClase();
      state.shared = state.shared || {};
      const fila = (a) => {
        const ini = a.nombre.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
        const permiso = state.shared[a.id] || '';
        return `<label class="comp-fila" data-buscar="${escapeHtml((a.nombre + ' ' + (a.email || '')).toLowerCase())}">
          <span class="comp-ava">${escapeHtml(ini)}</span>
          <span class="comp-txt"><b>${escapeHtml(a.nombre)}</b><small>${escapeHtml(a.email || '')}</small></span>
          <select data-alumno="${escapeHtml(a.id)}" data-on-change="cambiarPermiso(this)">
            <option value="" ${permiso === '' ? 'selected' : ''}>Sin acceso</option>
            <option value="ver" ${permiso === 'ver' ? 'selected' : ''}>Puede ver</option>
            <option value="editar" ${permiso === 'editar' ? 'selected' : ''}>Puede editar</option>
          </select>
        </label>`;
      };
      openGenericModal(`
        <h3 class="modal-title">Compartir "${escapeHtml(state.title)}"</h3>
        <div class="comp-sub">Alumnos de <b>${escapeHtml((window.parent && window.parent.CRUMB_CLASE) || 'esta clase')}</b> · <span id="comp-cuenta"></span></div>
        <input type="search" id="comp-buscar" placeholder="Buscar alumno por nombre o email…" data-on-input="filtrarCompartir(this.value)" />
        <div class="comp-lista">${alumnos.length ? alumnos.map(fila).join('') : '<p class="comp-vacio">Todavía no hay alumnos en esta clase.</p>'}</div>
        <div class="comp-nota"><span class="ms-icon" style="font-size:18px;">lock</span> Solo pueden abrirlo las personas que elijas. Tu profe siempre lo puede ver.</div>
        <div class="modal-actions">
          <button class="btn-primary" data-on-click="closeGenericModal()">Hecho</button>
        </div>
      `);
      contarCompartidos();
    }
    function cambiarPermiso(sel) {
      state.shared = state.shared || {};
      if (sel.value) state.shared[sel.dataset.alumno] = sel.value; else delete state.shared[sel.dataset.alumno];
      contarCompartidos();
      triggerAutoSave();
    }
    function contarCompartidos() {
      const n = Object.keys(state.shared || {}).length;
      const el = document.getElementById('comp-cuenta');
      if (el) el.textContent = n ? `compartido con ${n}` : 'todavía no lo compartiste';
    }
    function filtrarCompartir(q) {
      q = q.trim().toLowerCase();
      document.querySelectorAll('.comp-fila').forEach(f => { f.style.display = !q || f.dataset.buscar.includes(q) ? '' : 'none'; });
    }

    function copyShareLink() {
      const temp = document.createElement('input');
      temp.value = window.location.href;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      temp.remove();
      showToast('Enlace copiado al portapapeles');
    }

    function openImageUrlModal() {
      openGenericModal(`
        <h3 class="modal-title">Insertar imagen desde URL</h3>
        <input type="url" id="modal-img-url" placeholder="https://ejemplo.com/imagen.jpg" style="width:100%;height:38px;border:1px solid #C4C7C5;border-radius:8px;padding:0 12px;" />
        <div class="modal-actions">
          <button class="btn-secondary" data-on-click="closeGenericModal()">Cancelar</button>
          <button class="btn-primary" data-on-click="insertarImagenUrlModal()">Insertar</button>
        </div>
      `);
      setTimeout(() => document.getElementById('modal-img-url')?.focus(), 50);
    }

    function openLinkModal() {
      openGenericModal(`
        <h3 class="modal-title">Insertar enlace</h3>
        <input type="url" id="modal-link-url" placeholder="https://..." style="width:100%;height:38px;border:1px solid #C4C7C5;border-radius:8px;padding:0 12px;" />
        <div class="modal-actions">
          <button class="btn-secondary" data-on-click="closeGenericModal()">Cancelar</button>
          <button class="btn-primary" data-on-click="aplicarEnlaceModal()">Aplicar</button>
        </div>
      `);
      setTimeout(() => document.getElementById('modal-link-url')?.focus(), 50);
    }

    function openWordCountModal() {
      const pages = document.querySelectorAll('.doc-page');
      let fullText = '';
      pages.forEach(p => fullText += ' ' + p.querySelector('.page-body').innerText);
      const clean = fullText.trim();
      const words = clean ? clean.split(/\s+/).length : 0;
      const chars = clean.length;
      const charsNoSpace = clean.replace(/\s+/g, '').length;

      openGenericModal(`
        <h3 class="modal-title">Recuento de palabras</h3>
        <div style="display:flex;flex-direction:column;gap:10px;font-size:14px;">
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #E0E3E7;padding-bottom:6px;"><span>Páginas</span><strong>${pages.length}</strong></div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #E0E3E7;padding-bottom:6px;"><span>Palabras</span><strong>${words}</strong></div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #E0E3E7;padding-bottom:6px;"><span>Caracteres</span><strong>${chars}</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>Caracteres sin espacios</span><strong>${charsNoSpace}</strong></div>
        </div>
        <div class="modal-actions">
          <button class="btn-primary" data-on-click="closeGenericModal()">Aceptar</button>
        </div>
      `);
    }

    function openPageSetupModal() {
      openGenericModal(`
        <h3 class="modal-title">Configuración de página (A4 - 794 × 1123 px)</h3>
        <div class="prop-grid">
          <div class="prop-field">
            <label>Margen izquierdo (cm)</label>
            <input type="number" id="setup-ml" step="0.1" value="${(state.marginLeft / 37.795).toFixed(2)}" />
          </div>
          <div class="prop-field">
            <label>Margen derecho (cm)</label>
            <input type="number" id="setup-mr" step="0.1" value="${(state.marginRight / 37.795).toFixed(2)}" />
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn-secondary" data-on-click="closeGenericModal()">Cancelar</button>
          <button class="btn-primary" data-on-click="applyPageSetupFromModal()">Aceptar</button>
        </div>
      `);
    }

    function applyPageSetupFromModal() {
      const ml = parseFloat(document.getElementById('setup-ml').value) || 2.54;
      const mr = parseFloat(document.getElementById('setup-mr').value) || 2.54;
      state.marginLeft = Math.max(24, Math.min(260, Math.round(ml * 37.795)));
      state.marginRight = Math.max(24, Math.min(260, Math.round(mr * 37.795)));
      applyMarginsToUI();
      schedulePagination();
      triggerAutoSave();
      closeGenericModal();
    }

    function openVersionHistory() {
      const snap = {
        time: new Date().toLocaleString(),
        pages: Array.from(document.querySelectorAll('.page-body')).map(e => e.innerHTML)
      };
      state.versions.unshift(snap);
      if (state.versions.length > 10) state.versions.pop();
      saveNow();

      openGenericModal(`
        <h3 class="modal-title">Historial de versiones</h3>
        <div style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
          ${state.versions.map((v, idx) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#F8FAFD;border-radius:8px;font-size:13px;">
              <span>Versión ${state.versions.length - idx} — ${v.time}</span>
              <button class="btn-secondary" style="height:26px;font-size:12px;padding:0 10px;" data-on-click="restoreVersion(${idx})">Restaurar</button>
            </div>
          `).join('')}
        </div>
        <div class="modal-actions">
          <button class="btn-primary" data-on-click="closeGenericModal()">Cerrar</button>
        </div>
      `);
    }

    function restoreVersion(idx) {
      const v = state.versions[idx];
      if (!v) return;
      const container = document.getElementById('pages-container');
      container.innerHTML = '';
      v.pages.forEach((html, i) => createPageElement(i, html));
      schedulePagination(true);
      closeGenericModal();
      showToast('Versión restaurada');
    }

    function openShortcutsModal() {
      openGenericModal(`
        <h3 class="modal-title">Combinaciones de teclas</h3>
        <div style="font-size:13px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;"><span>Negrita / Cursiva / Subrayado</span><strong>Ctrl + B / I / U</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>Salto de página manual</span><strong>Ctrl + Enter</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>Buscar y reemplazar</span><strong>Ctrl + H</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>Recuento de palabras</span><strong>Ctrl + Mayús + C</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>Mover imagen seleccionada</span><strong>Flechas / Supr</strong></div>
        </div>
        <div class="modal-actions"><button class="btn-primary" data-on-click="closeGenericModal()">Cerrar</button></div>
      `);
    }

    function toggleStar() {
      state.starred = !state.starred;
      document.getElementById('btn-star').classList.toggle('starred', state.starred);
      triggerAutoSave();
      showToast(state.starred ? 'Añadido a Destacados' : 'Eliminado de Destacados');
    }

    function runSpellCheck() {
      document.querySelectorAll('.page-body').forEach(ed => {
        ed.spellcheck = true;
      });
      showToast('Comprobación ortográfica activa en todas las páginas');
    }

    // Le avisa a Crumb el nombre del documento para mostrarlo arriba y en la lista
    function avisarTitulo() {
      if (!state.silencio && CFG.alTitulo) CFG.alTitulo(state.title);
    }
    function pedirNombreNuevo() {
      openGenericModal(`
        <h3 class="modal-title">Nuevo documento</h3>
        <label class="comp-sub" for="nuevo-nombre">¿Cómo se llama?</label>
        <input type="text" id="nuevo-nombre" placeholder="Ej.: Examen final de Tecnología" />
        <div class="modal-actions">
          <button class="btn-secondary" data-on-click="closeGenericModal()">Cancelar</button>
          <button class="btn-primary" data-on-click="confirmarNombreNuevo()">Crear</button>
        </div>`);
      const inp = document.getElementById('nuevo-nombre');
      inp.focus();
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') confirmarNombreNuevo(); });
    }
    function confirmarNombreNuevo() {
      const nombre = (document.getElementById('nuevo-nombre').value || '').trim() || 'Documento sin título';
      closeGenericModal();
      createNewDocument();
      state.title = nombre;
      document.getElementById('doc-title').value = nombre;
      document.title = `${nombre} - Crumb`;
      avisarTitulo();
      saveNow();
    }

    function createNewDocument() {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
      state.title = 'Documento sin título';
      state.headerHtml = '';
      state.footerHtml = '';
      state.comments = [];
      document.getElementById('doc-title').value = state.title;
      const container = document.getElementById('pages-container');
      container.innerHTML = '';
      const p0 = createPageElement(0, '<p><br></p>');
      updateOutline();
      updateWordAndPageCount();
      placeCaretAtStart(p0.querySelector('.page-body'));
      showToast('Nuevo documento en blanco creado');
    }

    function exportAsHtml() {
      const content = Array.from(document.querySelectorAll('.doc-page')).map(p => p.outerHTML).join('\n');
      const blob = new Blob([`<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>${escapeHtml(state.title)}</title></head><body>${content}</body></html>`], { type: 'text/html' });
      downloadBlob(blob, `${state.title}.html`);
    }

    function exportAsTxt() {
      const txt = Array.from(document.querySelectorAll('.page-body')).map(e => e.innerText).join('\n\n--- Salto de página ---\n\n');
      const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
      downloadBlob(blob, `${state.title}.txt`);
    }

    function downloadBlob(blob, filename) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    }

    function setupKeyboardShortcuts() {
      document.addEventListener('keydown', (e) => {
        const imgWrapper = getSelectedImageWrapper();
        if (imgWrapper) {
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            deleteSelectedImage();
            return;
          }
          if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
            const wrap = imgWrapper.dataset.wrap;
            if (wrap === 'behind-text' || wrap === 'in-front') {
              e.preventDefault();
              const step = e.shiftKey ? 10 : 2;
              const curX = parseInt(imgWrapper.style.left || imgWrapper.offsetLeft || 0, 10);
              const curY = parseInt(imgWrapper.style.top || imgWrapper.offsetTop || 0, 10);
              if (e.key === 'ArrowLeft') imgWrapper.style.left = `${curX - step}px`;
              if (e.key === 'ArrowRight') imgWrapper.style.left = `${curX + step}px`;
              if (e.key === 'ArrowUp') imgWrapper.style.top = `${curY - step}px`;
              if (e.key === 'ArrowDown') imgWrapper.style.top = `${curY + step}px`;
              positionFloatingImageToolbar(imgWrapper);
              syncImageDrawerInputs(imgWrapper);
              syncAfterImageMutation(imgWrapper);
              return;
            }
          }
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
          e.preventDefault();
          toggleFindReplace();
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
          e.preventDefault();
          openWordCountModal();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          openLinkModal();
        }
      });
    }

    function showToast(msg) {
      const t = document.getElementById('toast-msg');
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(t._timer);
      t._timer = setTimeout(() => t.classList.remove('show'), 2600);
    }

    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }
    function escapeAttr(str) {
      return String(str).replace(/'/g, "\\'").replace(/"/g, '&quot;');
    }
    function escapeRegex(str) {
      return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    // Escape cierra cuadros de diálogo y menús abiertos
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const m = document.querySelector('.modal-backdrop.open');
      if (m) { if (typeof closeGenericModal === 'function' && m.id === 'generic-modal') closeGenericModal(); else m.classList.remove('open'); }
    });

    // Celular y tablet: la hoja A4 se achica para entrar justo en el ancho de la pantalla
    function ajustarHojaAlAncho() {
      const vp = document.getElementById('document-viewport');
      const cont = document.getElementById('pages-container');
      if (!vp || !cont) return;
      if (window.innerWidth > 860) { if (window.__hojaMovil) { window.__hojaMovil = false; cont.style.marginLeft = ''; cont.style.marginBottom = ''; setZoom(1); } return; }
      window.__hojaMovil = true;
      const ancho = vp.clientWidth - 16;
      const z = Math.min(1, ancho / 794);
      document.getElementById('pages-container').style.transform = `scale(${z})`;
      document.getElementById('zoom-label').textContent = `${Math.round(z * 100)}%`;
      cont.style.marginLeft = '8px';
      cont.style.marginBottom = `${-(cont.offsetHeight * (1 - z))}px`;
    }
    window.addEventListener('resize', ajustarHojaAlAncho);
    window.addEventListener('orientationchange', () => setTimeout(ajustarHojaAlAncho, 250));
    new ResizeObserver(() => ajustarHojaAlAncho()).observe(document.getElementById('document-viewport'));
    setTimeout(ajustarHojaAlAncho, 50);

    // ===== Copiar y pegar: prohibido salvo que el profe lo permita (las imágenes sí se pueden pegar) =====
    function puedePegar() {
      return !!CFG.permitePegar;
    }
    function avisarBloqueo(tipo, caracteres) {
      showToast(tipo === 'copiar' ? 'En este trabajo no se puede copiar texto.' : 'En este trabajo no se puede pegar texto: escribilo con tus palabras.');
      if (CFG.alBloqueo) CFG.alBloqueo(tipo, caracteres || 0);
    }
    const enEditor = (t) => t && t.closest && t.closest('.page-body, .page-header, .page-footer, .header-editor, .footer-editor, [contenteditable="true"]');
    document.addEventListener('paste', (e) => {
      if (puedePegar() || !enEditor(e.target)) return;
      const items = Array.from(e.clipboardData?.items || []);
      if (items.some(i => i.type.startsWith('image/'))) return;   // las imágenes sí
      e.preventDefault(); e.stopImmediatePropagation();
      avisarBloqueo('pegar', (e.clipboardData?.getData('text/plain') || '').length);
    }, true);
    ['copy', 'cut'].forEach(ev => document.addEventListener(ev, (e) => {
      if (puedePegar() || !enEditor(e.target)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      avisarBloqueo('copiar');
    }, true));
    document.addEventListener('drop', (e) => {
      if (puedePegar() || !enEditor(e.target)) return;
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length && files.every(f => f.type.startsWith('image/'))) return;
      e.preventDefault(); e.stopImmediatePropagation();
      avisarBloqueo('pegar', (e.dataTransfer?.getData('text/plain') || '').length);
    }, true);
    document.addEventListener('beforeinput', (e) => {
      if (puedePegar() || !enEditor(e.target)) return;
      if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop' || e.inputType === 'insertReplacementText' && (e.data || '').length > 40) {
        if (e.dataTransfer && Array.from(e.dataTransfer.files || []).some(f => f.type.startsWith('image/'))) return;
        e.preventDefault(); avisarBloqueo('pegar', (e.data || e.dataTransfer?.getData('text/plain') || '').length);
      }
    }, true);
  
    // ===================== Crumb =====================
    // Inline handlers (data-on-click="fn('a', this.value)") without eval: CSP-safe
    (function () {
      function args(src, el, ev) {
        const out = []; let i = 0;
        while (i < src.length) {
          const c = src[i];
          if (c === ' ' || c === ',') { i++; continue; }
          if (c === "'" || c === '"') {
            let j = i + 1, v = '';
            while (j < src.length && src[j] !== c) { if (src[j] === '\\') { v += src[j + 1]; j += 2; } else v += src[j++]; }
            out.push(v); i = j + 1; continue;
          }
          const m = /^[^,]+/.exec(src.slice(i)); const tok = m[0].trim(); i += m[0].length;
          if (tok === 'this') out.push(el);
          else if (tok === 'this.value') out.push(el.value);
          else if (tok === 'event') out.push(ev);
          else if (tok === 'true' || tok === 'false') out.push(tok === 'true');
          else out.push(Number(tok));
        }
        return out;
      }
      function correr(code, el, ev) {
        for (const st of code.split(/;\s*(?=(?:[^'"]|'[^']*'|"[^"]*")*$)/)) {
          const m = /^\s*([\w.]+)\((.*)\)\s*$/s.exec(st);
          if (!m) continue;
          let fn = window, ctx = window;
          for (const p of m[1].split('.')) { if (p === 'window') continue; ctx = fn; fn = fn[p]; }
          if (typeof fn === 'function') fn.apply(ctx === window ? el : ctx, args(m[2], el, ev));
          else console.warn('Acción desconocida', m[1]);
        }
      }
      ['click', 'change', 'input'].forEach(tipo => window.addEventListener(tipo, (ev) => {
        const el = ev.target && ev.target.closest && ev.target.closest(`[data-on-${tipo}]`);
        if (el) correr(el.getAttribute(`data-on-${tipo}`), el, ev);
      }, true));
    })();
    function cerrarSiFondo(ev, el) { if (ev.target === el) closeGenericModal(); }
    function insertarImagenUrlModal() { closeGenericModal(); }
    function aplicarEnlaceModal() {
      const u = (document.getElementById('modal-link-url').value || '').trim();
      if (u && /^(https?:|mailto:)/i.test(u)) execDocCmd('createLink', u);
      else if (u) showToast('El enlace tiene que empezar con https://');
      closeGenericModal();
    }

    // Clean HTML that comes from the database (other students can write it)
    function limpiarHtml(html) {
      if (!html) return '';
      const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
      doc.querySelectorAll('script,iframe,object,embed,link,meta,style,base,form,input:not([type=checkbox]),textarea,select,button').forEach(n => n.remove());
      doc.body.querySelectorAll('*').forEach(el => {
        for (const a of Array.from(el.attributes)) {
          const n = a.name.toLowerCase();
          if (n.startsWith('on') || n.startsWith('data-on-')) el.removeAttribute(a.name);
          else if ((n === 'href' || n === 'src' || n === 'xlink:href') && /^\s*(javascript|vbscript|data:text)/i.test(a.value)) el.removeAttribute(a.name);
        }
        if (el.tagName === 'IMG') {
          const src = el.getAttribute('src') || '';
          if (src.startsWith('crumb://')) { el.dataset.crumbSrc = src; el.removeAttribute('src'); }
          else if (src && !/^(data:image\/|blob:|https:\/\/[a-z0-9-]+\.supabase\.co\/)/i.test(src)) el.removeAttribute('src');
        }
        if (el.tagName === 'A') { el.setAttribute('rel', 'noopener noreferrer'); el.setAttribute('target', '_blank'); }
      });
      return doc.body.innerHTML;
    }
    function resolverImagenes() {
      if (!CFG.urlImagen) return;
      document.querySelectorAll('img[data-crumb-src]').forEach(async (img) => {
        if (img.getAttribute('src')) return;
        try { const u = await CFG.urlImagen(img.dataset.crumbSrc); if (u) img.src = u; } catch (_) {}
      });
    }
    function ponerEditable(si) {
      state.mode = si ? 'edit' : 'view';
      document.querySelectorAll('.page-body, .header-editor, .footer-editor').forEach(ed => { ed.contentEditable = si; });
    }

    // Someone else in the group is writing: their version is shown and this one waits a moment
    let timerOtro = null;
    function aplicarRemoto(datos, nombre) {
      if (!datos) return;
      const tecleando = Date.now() - state.ultimoTecleo < 1500;
      if (state.editable && tecleando && (CFG.yoId || '') < (datos.autor || '')) { clearTimeout(state.saveTimer); saveNow(); return; }
      const vp = document.getElementById('document-viewport');
      const y = vp ? vp.scrollTop : 0;
      state.silencio = true;
      loadFromStorage(datos);
      updateOutline(); updateWordAndPageCount();
      if (vp) vp.scrollTop = y;
      setTimeout(() => { state.silencio = false; }, 900);
      if (state.editable) {
        ponerEditable(false);
        const av = document.getElementById('aviso-otro');
        av.textContent = `${nombre || 'Un compañero'} está escribiendo…`;
        av.classList.add('ver');
        clearTimeout(timerOtro);
        timerOtro = setTimeout(() => { ponerEditable(true); av.classList.remove('ver'); }, 3500);
      }
    }
    document.addEventListener('beforeinput', () => { state.ultimoTecleo = Date.now(); }, true);

    window.CrumbDoc = {
      aplicarRemoto,
      guardarYa() { if (state.silencio || !state.editable) return; clearTimeout(state.saveTimer); saveNow(); },
      estado(texto, ok) {
        const iconEl = document.querySelector('#save-status .ms-icon');
        const textEl = document.getElementById('save-status-text');
        if (iconEl) iconEl.textContent = ok ? 'cloud_done' : (/sin conexión|no se puede/i.test(texto) ? 'cloud_off' : 'sync');
        if (textEl) textEl.textContent = texto;
      },
      palabras() { return (Array.from(document.querySelectorAll('.page-body')).map(e => e.innerText).join(' ').match(/\S+/g) || []).length; },
    };

    window.addEventListener('DOMContentLoaded', () => {
      if (!state.editable) { document.body.classList.add('solo-lectura'); ponerEditable(false); }
      if (!CFG.puedeImprimir) {
        document.body.classList.add('sin-imprimir');
        document.querySelectorAll('[data-on-click="window.print()"]').forEach(b => b.remove());
        document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); showToast('Imprimir lo hace tu profe.'); } }, true);
      }
      if (!CFG.alCompartir) document.querySelectorAll('.share-btn, #share-btn').forEach(b => b.remove());
      const t = document.getElementById('doc-title');
      if (t) { t.value = state.title; document.title = `${state.title} - Crumb`; }
      const av = document.querySelector('.avatar-circle');
      if (av) { av.textContent = CFG.iniciales || '?'; av.title = CFG.miNombre || ''; }
      if (t && !CFG.puedeRenombrar) { t.readOnly = true; t.title = 'El nombre lo pone la tarea'; }
      CrumbDoc.estado(state.editable ? 'Guardado en Crumb' : 'Solo lectura', true);
      setTimeout(() => { state.silencio = false; }, 1200);
      if (CFG.listo) CFG.listo(window.CrumbDoc);
    });
