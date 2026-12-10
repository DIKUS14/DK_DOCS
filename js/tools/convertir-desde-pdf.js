/* DKDOCS — Convertir desde PDF: JPG, Word, PowerPoint, Excel, PDF/A */
'use strict';
(function () {
  const { el, field, select } = DK;
  const PDF_ACCEPT = { accept: '.pdf,application/pdf', check: DK.isPdf, acceptLabel: 'Archivos PDF' };

  async function openWithPreview(ws) {
    const f = await DK.openPdfFile(ws.files[0]);
    ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${f.name} · ${f.pdf.numPages} páginas` }), ws.restartButton()]), DK.pageGrid({ pdf: f.pdf }).el);
    return f;
  }
  const pagesField = (total) => {
    const inp = el('input', { type: 'text', placeholder: `Todas (1-${total})` });
    return { inp, el: field('Páginas', inp, 'Déjalo vacío para todas, o escribe por ejemplo 1-3, 5'), get: () => (inp.value.trim() ? DK.parseRanges(inp.value, total) : Array.from({ length: total }, (_, i) => i)) };
  };

  /* ---------- PDF a JPG ---------- */
  DK.register({
    id: 'pdf-a-jpg', cat: 'desde-pdf', icon: 'pdf-a-jpg', name: 'PDF a JPG',
    desc: 'Convierte cada página en imagen o extrae las imágenes del PDF.',
    keywords: 'imagen png foto extraer', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const f = await openWithPreview(ws);
      const total = f.pdf.numPages;
      let mode = 'paginas';
      const fmt = select([['jpg', 'JPG'], ['png', 'PNG']], 'jpg');
      const dpi = select([['72', 'Baja (72 ppp)'], ['150', 'Normal (150 ppp)'], ['300', 'Alta (300 ppp)']], '150');
      const pages = pagesField(total);
      const opts = el('div', { class: 'formlist' }, [field('Formato', fmt), field('Resolución', dpi), pages.el]);
      const extractNote = DK.note('Se guardarán las fotos e imágenes que contiene el PDF en su calidad original.');
      extractNote.hidden = true;
      ws.side.append(DK.segmented([['paginas', 'Página a imagen'], ['extraer', 'Extraer imágenes']], mode, (v) => { mode = v; opts.hidden = v !== 'paginas'; extractNote.hidden = v === 'paginas'; }), opts, extractNote);
      ws.setAction('Convertir a imagen', async () => {
        const base = DK.safeName(DK.baseName(f.name));
        const files = [];
        if (mode === 'paginas') {
          const idx = pages.get();
          const type = fmt.value === 'png' ? 'image/png' : 'image/jpeg';
          for (let k = 0; k < idx.length; k++) {
            DK.progress(`Página ${idx[k] + 1}…`, (k / idx.length) * 100);
            const c = await DK.renderPage(f.pdf, idx[k] + 1, { scale: +dpi.value / 72 });
            files.push({ name: `${base}_pag_${idx[k] + 1}.${fmt.value}`, data: await DK.canvasToBlob(c, type, 0.92) });
            c.width = c.height = 0;
          }
        } else {
          DK.progress('Buscando imágenes…');
          const doc = await DK.openPdfLib(f.bytes);
          const { PDFName, PDFRawStream } = PDFLib;
          const N = (n) => PDFName.of(n);
          let n = 0;
          for (const [, obj] of doc.context.enumerateIndirectObjects()) {
            if (!(obj instanceof PDFRawStream) || obj.dict.get(N('Subtype')) !== N('Image')) continue;
            const d = obj.dict;
            const w = d.lookup(N('Width'))?.asNumber?.(), h = d.lookup(N('Height'))?.asNumber?.();
            if (!w || !h || w * h < 1600) continue;
            try {
              const data = DK.imageStream(obj);
              if (!data) continue;
              const cs = d.lookup(N('ColorSpace'))?.toString() || '';
              if (data.jpeg && !/CMYK/.test(cs)) {
                files.push({ name: `${base}_imagen_${++n}.jpg`, data: data.jpeg });
              } else if (data.raw) {
                const bpc = d.lookup(N('BitsPerComponent'))?.asNumber?.();
                const comps = cs === '/DeviceRGB' ? 3 : cs === '/DeviceGray' ? 1 : 0;
                if (!comps || bpc !== 8) continue;
                const raw = data.raw;
                if (raw.length < w * h * comps) continue;
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                const ctx = c.getContext('2d');
                const id = ctx.createImageData(w, h);
                for (let p = 0, q = 0; p < w * h; p++, q += comps) {
                  const o = p * 4;
                  if (comps === 3) { id.data[o] = raw[q]; id.data[o + 1] = raw[q + 1]; id.data[o + 2] = raw[q + 2]; } else id.data[o] = id.data[o + 1] = id.data[o + 2] = raw[q];
                  id.data[o + 3] = 255;
                }
                ctx.putImageData(id, 0, 0);
                files.push({ name: `${base}_imagen_${++n}.png`, data: await DK.canvasToBlob(c, 'image/png') });
              }
            } catch (e) { console.warn(e); }
          }
          if (!files.length) throw new Error('No se encontraron imágenes extraíbles en este PDF. Prueba el modo "Página a imagen".');
        }
        DK.progress('Empaquetando…', 100);
        const r = await DK.packResult(files, base + '_imagenes');
        ws.finish({ ...r, info: `${files.length} imagen(es)` });
      }, { icon: 'pdf-a-jpg' });
    },
  });

  /* ---------- Texto estructurado (usado por Word, Markdown y Traducir) ---------- */
  DK.pdfToParagraphs = async function (pdf, indices, onProgress) {
    const pages = [];
    for (let k = 0; k < indices.length; k++) {
      onProgress && onProgress(k, indices.length);
      const r = await DK.extractLines(pdf, indices[k] + 1);
      pages.push({ ...r, paras: DK.linesToParagraphs(r.lines) });
    }
    const body = DK.bodySize(pages.flatMap((p) => p.paras));
    for (const p of pages) for (const para of p.paras) {
      const ratio = para.size / body;
      para.heading = para.text.length < 160 && !para.list ? (ratio >= 1.6 ? 1 : ratio >= 1.3 ? 2 : ratio >= 1.12 || (para.bold && para.text.length < 90 && !para.list) ? 3 : 0) : 0;
    }
    return { pages, body };
  };

  /* ---------- PDF a Word ---------- */
  DK.register({
    id: 'pdf-a-word', cat: 'desde-pdf', icon: 'pdf-a-word', name: 'PDF a Word',
    desc: 'Convierte tu PDF en un documento de Word (.docx) editable.',
    keywords: 'docx editable documento', ...PDF_ACCEPT, libs: ['pdfjs', 'jszip'],
    async start(ws) {
      const f = await openWithPreview(ws);
      const total = f.pdf.numPages;
      let mode = 'editable';
      const pages = pagesField(total);
      const desc = el('div');
      const show = () => { desc.innerHTML = ''; desc.appendChild(DK.note(mode === 'editable' ? 'Extrae el texto con sus títulos, párrafos y listas para que puedas editarlo en Word. El diseño exacto puede cambiar.' : 'Cada página se inserta como imagen: se ve idéntica al PDF pero el texto no se puede editar.')); };
      ws.side.append(DK.segmented([['editable', 'Texto editable'], ['exacto', 'Apariencia exacta']], mode, (v) => { mode = v; show(); }), desc, pages.el);
      show();
      ws.setAction('Convertir a Word', async () => {
        const idx = pages.get();
        const first = await f.pdf.getPage(idx[0] + 1);
        const vp = first.getViewport({ scale: 1 });
        const paragraphs = [];
        if (mode === 'exacto') {
          const margin = 28;
          for (let k = 0; k < idx.length; k++) {
            DK.progress(`Página ${idx[k] + 1}…`, (k / idx.length) * 100);
            const c = await DK.renderPage(f.pdf, idx[k] + 1, { scale: 2 });
            const maxW = vp.width - 2 * margin, maxH = vp.height - 2 * margin - 4;
            const s = Math.min(maxW / (c.width / 2), maxH / (c.height / 2));
            if (k) paragraphs.push({ pageBreak: true });
            paragraphs.push({ image: { data: await DK.canvasBytes(c, 'image/jpeg', 0.9), type: 'jpeg', w: (c.width / 2) * s, h: (c.height / 2) * s } });
          }
          const blob = await DK.buildDocx({ paragraphs, pageW: vp.width, pageH: vp.height, margin });
          return ws.finish({ blob, name: DK.safeName(DK.baseName(f.name)) + '.docx', info: `${idx.length} páginas` });
        }
        const { pages: pp } = await DK.pdfToParagraphs(f.pdf, idx, (k, n) => DK.progress(`Leyendo página ${k + 1} de ${n}…`, (k / n) * 100));
        let chars = 0;
        pp.forEach((p, i) => {
          if (i) paragraphs.push({ pageBreak: true });
          for (const para of p.paras) {
            chars += para.text.length;
            paragraphs.push({ text: para.text, size: para.heading ? undefined : Math.round(para.size), bold: para.bold, heading: para.heading || 0, list: para.list });
          }
        });
        if (chars < 20) throw new Error('Este PDF casi no tiene texto (parece escaneado). Usa primero "OCR PDF" o el modo "Apariencia exacta".');
        DK.progress('Creando documento…', 100);
        const blob = await DK.buildDocx({ paragraphs, pageW: vp.width, pageH: vp.height });
        ws.finish({ blob, name: DK.safeName(DK.baseName(f.name)) + '.docx', info: `${idx.length} páginas` });
      }, { icon: 'pdf-a-word' });
    },
  });

  /* ---------- PDF a PowerPoint ---------- */
  DK.register({
    id: 'pdf-a-ppt', cat: 'desde-pdf', icon: 'pdf-a-ppt', name: 'PDF a PowerPoint',
    desc: 'Convierte cada página del PDF en una diapositiva (.pptx).',
    keywords: 'pptx presentacion diapositivas', ...PDF_ACCEPT, libs: ['pdfjs', 'pptx'],
    async start(ws) {
      const f = await openWithPreview(ws);
      const pages = pagesField(f.pdf.numPages);
      const notes = DK.checkbox('Agregar el texto de cada página en las notas', true);
      ws.side.append(pages.el, notes.wrap, DK.note('Cada página se coloca como imagen de alta calidad en su propia diapositiva, del mismo tamaño que el PDF.'));
      ws.setAction('Convertir a PowerPoint', async () => {
        const idx = pages.get();
        const first = await f.pdf.getPage(idx[0] + 1);
        const vp = first.getViewport({ scale: 1 });
        const pptx = new PptxGenJS();
        const wIn = vp.width / 72, hIn = vp.height / 72;
        pptx.defineLayout({ name: 'DK', width: wIn, height: hIn });
        pptx.layout = 'DK';
        for (let k = 0; k < idx.length; k++) {
          DK.progress(`Diapositiva ${k + 1} de ${idx.length}…`, (k / idx.length) * 100);
          const c = await DK.renderPage(f.pdf, idx[k] + 1, { width: 1920 });
          const slide = pptx.addSlide();
          const r = c.width / c.height, R = wIn / hIn;
          const w = r > R ? wIn : hIn * r, h = r > R ? wIn / r : hIn;
          slide.addImage({ data: c.toDataURL('image/jpeg', 0.9), x: (wIn - w) / 2, y: (hIn - h) / 2, w, h });
          if (notes.input.checked) {
            const { lines } = await DK.extractLines(f.pdf, idx[k] + 1);
            const t = lines.map((l) => l.text).join('\n');
            if (t.trim()) slide.addNotes(t);
          }
          c.width = c.height = 0;
        }
        DK.progress('Creando presentación…', 100);
        const blob = await pptx.write({ outputType: 'blob' });
        ws.finish({ blob, name: DK.safeName(DK.baseName(f.name)) + '.pptx', info: `${idx.length} diapositivas` });
      }, { icon: 'pdf-a-ppt' });
    },
  });

  /* ---------- PDF a Excel ---------- */
  function linesToTable(lines, items) {
    // Columnas: agrupar posiciones x de inicio de cada fragmento de texto
    const xs = [];
    const rows = lines.map((l) => {
      const cells = [];
      let cur = null;
      for (const it of l.items) {
        if (cur && it.x - (cur.x + cur.w) < it.size * 0.7) { cur.text += (it.x - (cur.x + cur.w) > it.size * 0.15 ? ' ' : '') + it.str; cur.w = it.x + it.w - cur.x; }
        else { cur = { x: it.x, w: it.w, text: it.str }; cells.push(cur); }
      }
      cells.forEach((c) => xs.push(c.x));
      return cells;
    });
    xs.sort((a, b) => a - b);
    const cols = [];
    for (const x of xs) { if (!cols.length || x - cols[cols.length - 1].max > 12) cols.push({ min: x, max: x }); else cols[cols.length - 1].max = x; }
    return rows.map((cells) => {
      const arr = new Array(cols.length).fill('');
      for (const c of cells) {
        let ci = cols.findIndex((col) => c.x >= col.min - 6 && c.x <= col.max + 6);
        if (ci < 0) ci = cols.reduce((best, col, i) => (Math.abs(col.min - c.x) < Math.abs(cols[best].min - c.x) ? i : best), 0);
        arr[ci] = arr[ci] ? arr[ci] + ' ' + c.text.trim() : c.text.trim();
      }
      return arr.map(toValue);
    });
  }
  function toValue(s) {
    const t = s.trim();
    if (/^-?\$?\s?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) || /^-?\$?\s?\d+,\d+$/.test(t)) return Number(t.replace(/[$\s.]/g, '').replace(',', '.'));
    if (/^-?\$?\s?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) || /^-?\$?\s?\d+(\.\d+)?$/.test(t)) return Number(t.replace(/[$\s,]/g, ''));
    if (/^-?\d+(\.\d+)?%$/.test(t)) return Number(t.replace('%', '')) / 100;
    return t;
  }
  DK.register({
    id: 'pdf-a-excel', cat: 'desde-pdf', icon: 'pdf-a-excel', name: 'PDF a Excel',
    desc: 'Pasa las tablas y datos de tu PDF a una hoja de Excel (.xlsx).',
    keywords: 'xlsx tabla hoja calculo datos', ...PDF_ACCEPT, libs: ['pdfjs', 'xlsx'],
    async start(ws) {
      const f = await openWithPreview(ws);
      const pages = pagesField(f.pdf.numPages);
      const mode = select([['hojas', 'Una hoja por página'], ['una', 'Todo en una sola hoja']], 'hojas');
      ws.side.append(pages.el, field('Organización', mode), DK.note('Funciona con PDF que tienen texto real (no escaneados). Las columnas se detectan por la posición del texto; revisa el resultado.'));
      ws.setAction('Convertir a Excel', async () => {
        const idx = pages.get();
        const wb = XLSX.utils.book_new();
        const all = [];
        let cells = 0;
        for (let k = 0; k < idx.length; k++) {
          DK.progress(`Página ${idx[k] + 1}…`, (k / idx.length) * 100);
          const { lines, items } = await DK.extractLines(f.pdf, idx[k] + 1);
          const rows = linesToTable(lines, items);
          cells += rows.reduce((s, r) => s + r.filter((c) => c !== '').length, 0);
          if (mode.value === 'hojas') {
            const sh = XLSX.utils.aoa_to_sheet(rows.length ? rows : [['(página sin texto)']]);
            sh['!cols'] = (rows[0] || []).map((_, ci) => ({ wch: Math.min(60, Math.max(8, ...rows.map((r) => String(r[ci] ?? '').length))) }));
            XLSX.utils.book_append_sheet(wb, sh, `Página ${idx[k] + 1}`);
          } else {
            if (all.length) all.push([]);
            all.push(...rows);
          }
        }
        if (cells === 0) throw new Error('No se encontró texto en el PDF (parece escaneado). Aplica primero "OCR PDF".');
        if (mode.value === 'una') {
          const sh = XLSX.utils.aoa_to_sheet(all);
          XLSX.utils.book_append_sheet(wb, sh, 'Datos');
        }
        const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
        ws.finish({ blob: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name: DK.safeName(DK.baseName(f.name)) + '.xlsx', info: `${idx.length} página(s)` });
      }, { icon: 'pdf-a-excel' });
    },
  });

  /* ---------- PDF a PDF/A ---------- */
  let iccCache = null;
  async function srgbIcc() {
    if (!iccCache) iccCache = new Uint8Array(await (await fetch('libs/sRGB.icc')).arrayBuffer());
    return iccCache;
  }
  async function makePdfA(doc, title) {
    const { PDFName, PDFString, PDFHexString, PDFNumber } = PDFLib;
    const ctx = doc.context;
    const now = new Date();
    doc.setTitle(title || 'Documento', { showInWindowTitleBar: true });
    doc.setProducer('DKDOCS');
    doc.setCreator('DKDOCS');
    doc.setCreationDate(now);
    doc.setModificationDate(now);
    const iso = now.toISOString().replace(/\.\d+Z$/, 'Z');
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const xmp = `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
   <pdfaid:part>2</pdfaid:part>
   <pdfaid:conformance>B</pdfaid:conformance>
   <dc:format>application/pdf</dc:format>
   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title || 'Documento')}</rdf:li></rdf:Alt></dc:title>
   <xmp:CreateDate>${iso}</xmp:CreateDate>
   <xmp:ModifyDate>${iso}</xmp:ModifyDate>
   <xmp:MetadataDate>${iso}</xmp:MetadataDate>
   <xmp:CreatorTool>DKDOCS</xmp:CreatorTool>
   <pdf:Producer>DKDOCS</pdf:Producer>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
    const meta = ctx.stream(new TextEncoder().encode(xmp), { Type: 'Metadata', Subtype: 'XML' });
    doc.catalog.set(PDFName.of('Metadata'), ctx.register(meta));
    const icc = ctx.flateStream(await srgbIcc(), { N: 3 });
    const intent = ctx.obj({ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: PDFString.of('sRGB IEC61966-2.1'), Info: PDFString.of('sRGB IEC61966-2.1'), DestOutputProfile: ctx.register(icc) });
    doc.catalog.set(PDFName.of('OutputIntents'), ctx.obj([intent]));
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, '0')).join('');
    ctx.trailerInfo.ID = ctx.obj([PDFHexString.of(id), PDFHexString.of(id)]);
    // Quitar elementos no permitidos en PDF/A
    for (const k of ['OpenAction', 'AA', 'Names']) {
      if (k === 'Names') { const names = doc.catalog.lookup(PDFName.of('Names')); names?.delete?.(PDFName.of('JavaScript')); names?.delete?.(PDFName.of('EmbeddedFiles')); }
      else doc.catalog.delete(PDFName.of(k));
    }
    void PDFNumber;
  }
  DK.register({
    id: 'pdf-a-pdfa', cat: 'desde-pdf', icon: 'pdf-a-pdfa', name: 'PDF a PDF/A',
    desc: 'Convierte tu PDF al formato de archivo PDF/A para conservarlo a largo plazo.',
    keywords: 'archivo iso conservacion largo plazo pdfa', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const f = await openWithPreview(ws);
      let mode = 'imagen';
      const desc = el('div');
      const show = () => { desc.innerHTML = ''; desc.appendChild(DK.note(mode === 'imagen' ? 'Máxima compatibilidad: cada página se convierte en imagen de alta resolución, así no depende de fuentes externas (recomendado para entregas oficiales). El texto deja de ser seleccionable.' : 'Conserva el texto y agrega los datos de PDF/A-2b. Si el PDF original usa fuentes no incrustadas, algunos validadores podrían rechazarlo.')); };
      ws.side.append(field('Método', DK.segmented([['imagen', 'Máxima compatibilidad'], ['texto', 'Conservar texto']], mode, (v) => { mode = v; show(); })), desc);
      show();
      ws.setAction('Convertir a PDF/A', async () => {
        const title = DK.baseName(f.name);
        let doc;
        if (mode === 'imagen') {
          doc = await PDFLib.PDFDocument.create();
          for (let i = 1; i <= f.pdf.numPages; i++) {
            DK.progress(`Página ${i} de ${f.pdf.numPages}…`, ((i - 1) / f.pdf.numPages) * 100);
            const page = await f.pdf.getPage(i);
            const vp = page.getViewport({ scale: 1 });
            const c = await DK.renderPage(f.pdf, i, { scale: 200 / 72 });
            const img = await doc.embedJpg(await DK.canvasBytes(c, 'image/jpeg', 0.9));
            doc.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
            c.width = c.height = 0;
          }
        } else {
          DK.progress('Procesando…');
          const src = await DK.openPdfLib(f.bytes);
          doc = await DK.copyToNew(src, src.getPageIndices());
        }
        await makePdfA(doc, title);
        const bytes = await doc.save({ useObjectStreams: false });
        ws.finish({ blob: DK.pdfBlob(bytes), name: DK.safeName(title) + '_PDFA.pdf', info: 'PDF/A-2b' });
      }, { icon: 'pdf-a-pdfa' });
    },
  });
})();
