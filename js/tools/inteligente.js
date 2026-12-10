/* DKDOCS — PDF inteligente: traducir y PDF a Markdown */
'use strict';
(function () {
  const { el, icon, field, select } = DK;
  const PDF_ACCEPT = { accept: '.pdf,application/pdf', check: DK.isPdf, acceptLabel: 'Archivos PDF' };

  async function openWithPreview(ws) {
    const f = await DK.openPdfFile(ws.files[0]);
    ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${f.name} · ${f.pdf.numPages} páginas` }), ws.restartButton()]), DK.pageGrid({ pdf: f.pdf }).el);
    return f;
  }

  /* ---------- PDF a Markdown ---------- */
  function parasToMarkdown(pages, { headings, pageSep, bold }) {
    const out = [];
    pages.forEach((p, i) => {
      if (i && pageSep) out.push('---');
      for (const para of p.paras) {
        let t = para.text.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!t) continue;
        t = t.replace(/([*_`#\\])/g, '\\$1');
        if (headings && para.heading) { out.push('#'.repeat(para.heading) + ' ' + t.replace(/\\#/g, '#')); continue; }
        if (para.list) {
          const m = t.match(/^(\d{1,3})[.)]\s+(.*)$/);
          if (m) out.push(`${m[1]}. ${m[2]}`);
          else out.push('- ' + t.replace(/^(\\?[•·▪◦■□●○\-–*]|[a-zA-Z][.)])\s+/, ''));
          continue;
        }
        out.push(bold && para.bold ? `**${t}**` : t);
      }
    });
    // Párrafos separados por línea en blanco; listas seguidas juntas
    let md = '';
    out.forEach((line, i) => {
      const isList = /^(- |\d+\. )/.test(line);
      const prevList = i && /^(- |\d+\. )/.test(out[i - 1]);
      md += (i ? (isList && prevList ? '\n' : '\n\n') : '') + line;
    });
    return md + '\n';
  }
  function mdToHtml(md) {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\\([*_`#\\])/g, '$1');
    let html = '', inUl = false, inOl = false;
    for (const block of md.split(/\n/)) {
      const close = () => { if (inUl) { html += '</ul>'; inUl = false; } if (inOl) { html += '</ol>'; inOl = false; } };
      let m;
      if ((m = block.match(/^(#{1,6}) (.*)$/))) { close(); html += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; }
      else if ((m = block.match(/^- (.*)$/))) { if (!inUl) { close(); html += '<ul>'; inUl = true; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = block.match(/^\d+\. (.*)$/))) { if (!inOl) { close(); html += '<ol>'; inOl = true; } html += `<li>${inline(m[1])}</li>`; }
      else if (block === '---') { close(); html += '<hr>'; }
      else if (block.trim()) { close(); html += `<p>${inline(block)}</p>`; }
      else close();
    }
    return html;
  }

  DK.register({
    id: 'markdown', cat: 'inteligente', icon: 'markdown', name: 'PDF a Markdown',
    desc: 'Convierte el contenido de tu PDF en Markdown (.md) con títulos y listas.',
    keywords: 'md texto notion obsidian github', ...PDF_ACCEPT, libs: ['pdfjs'],
    async start(ws) {
      const f = await openWithPreview(ws);
      const headings = DK.checkbox('Detectar títulos (#, ##, ###)', true);
      const bold = DK.checkbox('Conservar párrafos en negrita', true);
      const pageSep = DK.checkbox('Separar páginas con ---', false);
      ws.side.append(headings.wrap, bold.wrap, pageSep.wrap, DK.note('Funciona con PDF que tienen texto. Si es escaneado, aplica primero "OCR PDF".'));
      ws.setAction('Convertir a Markdown', async () => {
        const idx = Array.from({ length: f.pdf.numPages }, (_, i) => i);
        const { pages } = await DK.pdfToParagraphs(f.pdf, idx, (k, n) => DK.progress(`Leyendo página ${k + 1} de ${n}…`, (k / n) * 100));
        const md = parasToMarkdown(pages, { headings: headings.input.checked, pageSep: pageSep.input.checked, bold: bold.input.checked });
        if (md.trim().length < 5) throw new Error('No se encontró texto en este PDF (parece escaneado). Usa primero "OCR PDF".');
        const raw = el('div', { class: 'preview-text', text: md });
        const rendered = el('div', { class: 'md-preview', html: mdToHtml(md), hidden: true });
        const tabs = el('div', { class: 'tabs' });
        const mk = (id, label) => el('button', { class: id === 'raw' ? 'on' : '', text: label, onclick: (e) => { DK.$$('button', tabs).forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); raw.hidden = id !== 'raw'; rendered.hidden = id === 'raw'; } });
        tabs.append(mk('raw', 'Markdown'), mk('view', 'Vista previa'));
        const extra = el('div', { class: 'extra' }, [
          el('div', { class: 'toolbar' }, [tabs, el('button', { class: 'btn ghost sm', html: icon('_copy', 16) + 'Copiar', onclick: async () => { try { await navigator.clipboard.writeText(md); DK.toast('Copiado al portapapeles', 1500); } catch { DK.toast('No se pudo copiar automáticamente.'); } } })]),
          raw, rendered,
        ]);
        ws.finish({ blob: new Blob([md], { type: 'text/markdown;charset=utf-8' }), name: DK.safeName(DK.baseName(f.name)) + '.md', info: `${md.split(/\s+/).length} palabras`, extra });
      }, { icon: 'markdown' });
    },
  });

  /* ---------- Traducir PDF ---------- */
  const LANGS = [['es', 'Español'], ['en', 'Inglés'], ['pt', 'Portugués'], ['fr', 'Francés'], ['it', 'Italiano'], ['de', 'Alemán'], ['nl', 'Neerlandés'], ['ja', 'Japonés'], ['zh', 'Chino'], ['ko', 'Coreano'], ['ru', 'Ruso'], ['ar', 'Árabe']];
  const hasTranslator = () => 'Translator' in self;

  DK.register({
    id: 'traducir', cat: 'inteligente', icon: 'traducir', name: 'Traducir PDF',
    desc: 'Traduce el texto de tu PDF a otro idioma, directamente en tu dispositivo.',
    keywords: 'traduccion idioma ingles español translate', ...PDF_ACCEPT, libs: ['pdfjs', 'jszip'],
    async start(ws) {
      const f = await openWithPreview(ws);
      const from = select([['auto', 'Detectar automáticamente'], ...LANGS], 'auto');
      const to = select(LANGS, 'es');
      const fmt = select([['docx', 'Word (.docx)'], ['txt', 'Texto (.txt)']], 'docx');
      const supported = hasTranslator();
      ws.side.append(field('Idioma original', from), field('Traducir a', to), field('Guardar como', fmt),
        supported
          ? DK.note('La traducción se hace en tu dispositivo con el traductor integrado del navegador. La primera vez puede descargar el paquete del idioma.')
          : DK.note('Tu navegador no tiene traductor integrado. Usa Google Chrome o Microsoft Edge actualizado en computador. Mientras tanto puedes exportar el texto a Word y traducirlo en translate.google.com (pestaña Documentos).', 'warn'));
      {
        ws.side.append(el('a', { class: 'btn ghost block', href: 'https://translate.google.com/?op=docs', target: '_blank', rel: 'noopener', html: icon('_ext', 16) + 'Abrir Google Traductor (documentos)' }));
      }
      ws.setAction(supported ? 'Traducir PDF' : 'Exportar texto a Word', async () => {
        const idx = Array.from({ length: f.pdf.numPages }, (_, i) => i);
        const { pages } = await DK.pdfToParagraphs(f.pdf, idx, (k, n) => DK.progress(`Leyendo página ${k + 1} de ${n}…`, (k / n) * 100));
        const all = pages.flatMap((p) => p.paras);
        if (all.reduce((s, p) => s + p.text.length, 0) < 10) throw new Error('No se encontró texto en este PDF (parece escaneado). Aplica primero "OCR PDF".');
        let translate = async (t) => t;
        let src = from.value;
        if (supported) {
          if (src === 'auto') {
            if (!('LanguageDetector' in self)) throw new Error('Elige el idioma original (tu navegador no puede detectarlo solo).');
            DK.progress('Detectando idioma…');
            const det = await LanguageDetector.create();
            const sample = all.map((p) => p.text).join(' ').slice(0, 2000);
            src = (await det.detect(sample))[0]?.detectedLanguage || 'en';
          }
          if (src === to.value) throw new Error('El documento ya está en ese idioma.');
          let avail;
          try { avail = await Translator.availability({ sourceLanguage: src, targetLanguage: to.value }); } catch { avail = 'unavailable'; }
          if (avail === 'unavailable') throw new Error('El traductor de tu navegador no puede traducir entre esos idiomas en este equipo. Usa Chrome actualizado en computador o el botón de Google Traductor.');
          DK.progress('Preparando traductor…');
          let tr;
          try {
            tr = await Translator.create({ sourceLanguage: src, targetLanguage: to.value, monitor(m) { m.addEventListener('downloadprogress', (e) => DK.progress('Descargando idioma…', (e.loaded || 0) * 100)); } });
          } catch (e) {
            throw new Error('El traductor del navegador no está disponible en este equipo (' + (e.message || e) + '). Usa Chrome actualizado en computador, o el botón de Google Traductor.');
          }
          translate = (t) => tr.translate(t);
        }
        let done = 0;
        const total = all.length;
        for (const p of pages) for (const para of p.paras) {
          DK.progress(supported ? `Traduciendo ${done + 1} de ${total}…` : 'Preparando…', (done / total) * 100);
          try { para.tr = await translate(para.text); } catch { para.tr = para.text; }
          done++;
          if (done % 10 === 0) await DK.tick();
        }
        const base = DK.safeName(DK.baseName(f.name)) + (supported ? `_${to.value}` : '_texto');
        const plain = pages.map((p) => p.paras.map((x) => x.tr).join('\n\n')).join('\n\n');
        const extra = el('div', { class: 'extra' }, [el('h4', { text: 'Vista previa' }), el('div', { class: 'preview-text', text: plain.slice(0, 6000) })]);
        if (fmt.value === 'txt') return ws.finish({ blob: new Blob([plain], { type: 'text/plain;charset=utf-8' }), name: base + '.txt', extra });
        const first = await f.pdf.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        const paragraphs = [];
        pages.forEach((p, i) => {
          if (i) paragraphs.push({ pageBreak: true });
          for (const para of p.paras) paragraphs.push({ text: para.tr, heading: para.heading || 0, bold: para.bold, list: para.list, size: para.heading ? undefined : Math.round(para.size) });
        });
        DK.progress('Creando documento…', 100);
        const blob = await DK.buildDocx({ paragraphs, pageW: vp.width, pageH: vp.height });
        ws.finish({ blob, name: base + '.docx', info: supported ? `Traducido de ${src} a ${to.value}` : 'Texto listo para traducir', extra });
      }, { icon: 'traducir' });
    },
  });
})();
