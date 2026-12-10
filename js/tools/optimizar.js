/* DKDOCS — Optimizar PDF: comprimir, reparar, OCR */
'use strict';
(function () {
  const { el, field, select } = DK;
  const PDF_ACCEPT = { accept: '.pdf,application/pdf', check: DK.isPdf, acceptLabel: 'Archivos PDF' };

  /* Recomprime las imágenes internas del PDF (mantiene texto y vectores) */
  async function recompressImages(doc, { quality, maxDim, onProgress }) {
    const { PDFName, PDFRawStream, PDFNumber } = PDFLib;
    const N = (n) => PDFName.of(n);
    const objs = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.get(N('Subtype')) === N('Image'));
    let changed = 0;
    for (let i = 0; i < objs.length; i++) {
      const [ref, obj] = objs[i];
      onProgress && onProgress(i, objs.length);
      if (i % 3 === 0) await DK.tick();
      try {
        const d = obj.dict;
        if (d.get(N('ImageMask'))?.toString() === 'true') continue;
        const w = d.lookup(N('Width'))?.asNumber?.(), h = d.lookup(N('Height'))?.asNumber?.();
        if (!w || !h || w * h < 2500) continue;
        const data = DK.imageStream(obj);
        if (!data) continue;
        const csName = d.lookup(N('ColorSpace'))?.toString() || '';
        let canvas;
        if (data.jpeg) {
          if (/Indexed|Separation|DeviceN|CMYK/.test(csName)) continue;
          const bmp = await createImageBitmap(new Blob([data.jpeg], { type: 'image/jpeg' }));
          const s = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
          canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(bmp.width * s));
          canvas.height = Math.max(1, Math.round(bmp.height * s));
          canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
          bmp.close && bmp.close();
        } else {
          const bpc = d.lookup(N('BitsPerComponent'))?.asNumber?.();
          const comps = csName === '/DeviceRGB' ? 3 : csName === '/DeviceGray' ? 1 : 0;
          if (!comps || bpc !== 8 || d.get(N('Decode')) || d.get(N('SMask'))) continue;
          const raw = data.raw;
          if (raw.length < w * h * comps) continue;
          const s = Math.min(1, maxDim / Math.max(w, h));
          const full = document.createElement('canvas');
          full.width = w; full.height = h;
          const fctx = full.getContext('2d');
          const id = fctx.createImageData(w, h);
          for (let p = 0, q = 0; p < w * h; p++, q += comps) {
            const o = p * 4;
            if (comps === 3) { id.data[o] = raw[q]; id.data[o + 1] = raw[q + 1]; id.data[o + 2] = raw[q + 2]; }
            else id.data[o] = id.data[o + 1] = id.data[o + 2] = raw[q];
            id.data[o + 3] = 255;
          }
          fctx.putImageData(id, 0, 0);
          if (s < 1) {
            canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(w * s)); canvas.height = Math.max(1, Math.round(h * s));
            canvas.getContext('2d').drawImage(full, 0, 0, canvas.width, canvas.height);
          } else canvas = full;
        }

        const jpg = await DK.canvasBytes(canvas, 'image/jpeg', quality);
        if (jpg.length >= obj.contents.length * 0.9) continue;
        const nd = d.clone(doc.context);
        nd.set(N('Filter'), N('DCTDecode'));
        nd.delete(N('DecodeParms'));
        nd.delete(N('Decode'));
        nd.set(N('Width'), PDFNumber.of(canvas.width));
        nd.set(N('Height'), PDFNumber.of(canvas.height));
        nd.set(N('ColorSpace'), N('DeviceRGB'));
        nd.set(N('BitsPerComponent'), PDFNumber.of(8));
        // Si tiene máscara de transparencia con otro tamaño, se conserva (los lectores la escalan)
        doc.context.assign(ref, PDFRawStream.of(nd, jpg));
        changed++;
      } catch (e) {
        console.warn('Imagen omitida', e);
      }
    }
    return changed;
  }

  /* Convierte cada página en imagen (máxima compresión, pierde texto seleccionable) */
  async function rasterize(bytes, { dpi, quality, onProgress }) {
    const pdf = await DK.openPdfJs(bytes);
    const out = await PDFLib.PDFDocument.create();
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress && onProgress(i - 1, pdf.numPages);
      await DK.tick();
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const c = await DK.renderPage(pdf, i, { scale: dpi / 72 });
      const img = await out.embedJpg(await DK.canvasBytes(c, 'image/jpeg', quality));
      const p = out.addPage([vp.width, vp.height]);
      p.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
      c.width = c.height = 0;
    }
    return out;
  }
  DK.rasterizePdf = rasterize;

  /* ---------- Comprimir ---------- */
  DK.register({
    id: 'comprimir', cat: 'optimizar', icon: 'comprimir', name: 'Comprimir PDF',
    desc: 'Reduce el tamaño de tu PDF manteniendo la mejor calidad posible.',
    keywords: 'reducir peso tamaño optimizar', multiple: true, ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const items = [];
      for (const file of ws.files) {
        const f = await DK.openPdfFile(file);
        const t = DK.renderPage(f.pdf, 1, { width: 200 });
        items.push({ ...f, meta: `${f.pdf.numPages} pág. · ${DK.formatBytes(file.size)}`, thumb: () => t });
      }
      const list = DK.fileList({ items });
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: 'Archivos a comprimir' }), ws.addMoreButton('Agregar PDF', async (files) => {
        for (const file of files) { const f = await DK.openPdfFile(file); const t = DK.renderPage(f.pdf, 1, { width: 200 }); items.push({ ...f, meta: `${f.pdf.numPages} pág. · ${DK.formatBytes(file.size)}`, thumb: () => t }); }
        list.refresh();
      })]), list.el);

      let level = 'recomendada';
      const desc = el('div');
      const LEVELS = {
        baja: { label: 'Baja', text: 'Menor compresión, máxima calidad. Mantiene el texto seleccionable.', quality: 0.8, maxDim: 2400 },
        recomendada: { label: 'Recomendada', text: 'Buena compresión y buena calidad. Mantiene el texto seleccionable.', quality: 0.62, maxDim: 1600 },
        extrema: { label: 'Extrema', text: 'Máxima compresión. Convierte cada página en imagen (el texto deja de ser seleccionable).', dpi: 110, quality: 0.55 },
      };
      const showDesc = () => { desc.innerHTML = ''; desc.appendChild(DK.note(LEVELS[level].text, level === 'extrema' ? 'warn' : 'info')); };
      ws.side.append(field('Nivel de compresión', DK.segmented(Object.entries(LEVELS).map(([k, v]) => [k, v.label]), level, (v) => { level = v; showDesc(); })), desc);
      showDesc();

      ws.setAction('Comprimir PDF', async () => {
        const L = LEVELS[level];
        const files = [];
        let before = 0, after = 0;
        for (let k = 0; k < items.length; k++) {
          const it = items[k];
          const pre = `(${k + 1}/${items.length}) `;
          let bytes;
          if (level === 'extrema') {
            const doc = await rasterize(it.bytes, { dpi: L.dpi, quality: L.quality, onProgress: (i, n) => DK.progress(pre + `Página ${i + 1} de ${n}…`, (i / n) * 100) });
            bytes = await DK.savePdf(doc);
          } else {
            DK.progress(pre + 'Analizando…');
            const doc = await DK.openPdfLib(it.bytes);
            await recompressImages(doc, { quality: L.quality, maxDim: L.maxDim, onProgress: (i, n) => DK.progress(pre + `Optimizando imágenes ${i + 1} de ${n}…`, (i / n) * 100) });
            DK.progress(pre + 'Guardando…');
            bytes = await DK.savePdf(doc);
          }
          if (bytes.length >= it.bytes.length) bytes = it.bytes; // nunca entregar algo más pesado
          before += it.bytes.length;
          after += bytes.length;
          files.push({ name: DK.safeName(DK.baseName(it.name)) + '_comprimido.pdf', data: bytes, type: 'application/pdf' });
        }
        const pct = Math.round((1 - after / before) * 100);
        const r = await DK.packResult(files, 'comprimidos');
        ws.finish({ ...r, info: pct > 0 ? `${DK.formatBytes(before)} → ${DK.formatBytes(after)} (−${pct}%)` : 'Este PDF ya estaba optimizado; no se pudo reducir más con este nivel.' });
      }, { icon: 'comprimir' });
    },
  });

  /* ---------- Reparar ---------- */
  DK.register({
    id: 'reparar', cat: 'optimizar', icon: 'reparar', name: 'Reparar PDF',
    desc: 'Intenta recuperar un PDF dañado o que no abre bien.',
    keywords: 'arreglar recuperar dañado corrupto', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const file = ws.files[0];
      const bytes = await DK.readBytes(file);
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${file.name} · ${DK.formatBytes(file.size)}` }), ws.restartButton()]),
        DK.note('DKDOCS intentará reconstruir la estructura del archivo. Si eso falla, recuperará el contenido visible de cada página como imagen.'));
      ws.side.append(DK.note('El archivo original no se modifica.'));
      ws.setAction('Reparar PDF', async () => {
        const base = DK.safeName(DK.baseName(file.name));
        // 1) Reconstrucción estructural
        try {
          DK.progress('Reconstruyendo estructura…');
          const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false });
          if (src.isEncrypted) throw new Error('cifrado');
          const out = await DK.copyToNew(src, src.getPageIndices());
          if (!out.getPageCount()) throw new Error('sin páginas');
          const outBytes = await DK.savePdf(out);
          await DK.openPdfJs(outBytes); // comprobar que abre
          return ws.finish({ blob: DK.pdfBlob(outBytes), name: base + '_reparado.pdf', info: `${out.getPageCount()} páginas recuperadas (estructura reconstruida)` });
        } catch (e) {
          console.warn('Reconstrucción estructural falló', e);
        }
        // 2) Recuperación visual con pdf.js (más tolerante)
        try {
          const doc = await rasterize(bytes, { dpi: 150, quality: 0.85, onProgress: (i, n) => DK.progress(`Recuperando página ${i + 1} de ${n}…`, (i / n) * 100) });
          return ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: base + '_reparado.pdf', info: `${doc.getPageCount()} páginas recuperadas como imagen` });
        } catch (e) {
          if (e && e.name === 'PasswordException') throw new Error('El PDF tiene contraseña. Usa "Desbloquear PDF".');
          throw new Error('No fue posible recuperar este archivo; está demasiado dañado.');
        }
      }, { icon: 'reparar' });
    },
  });

  /* ---------- OCR ---------- */
  let worker = null, workerLangs = '';
  async function getWorker(langs, onStatus) {
    await DK.load('tesseract');
    if (worker && workerLangs === langs) return worker;
    if (worker) await worker.terminate();
    const base = new URL('libs/tesseract/', location.href).href;
    worker = await Tesseract.createWorker(langs.split('+'), 1, {
      workerPath: base + 'worker.min.js',
      corePath: base + 'core',
      langPath: base + 'lang',
      gzip: true,
      logger: (m) => onStatus && onStatus(m),
    });
    workerLangs = langs;
    return worker;
  }
  DK.getOcrWorker = getWorker;

  DK.register({
    id: 'ocr', cat: 'optimizar', icon: 'ocr', name: 'OCR PDF',
    desc: 'Convierte PDF escaneados o imágenes en documentos con texto que se puede buscar y copiar.',
    keywords: 'reconocer texto escaneado buscar copiar', multiple: false,
    accept: '.pdf,application/pdf,image/*', check: (f) => DK.isPdf(f) || !!DK.imageKind(f), acceptLabel: 'PDF escaneado o imagen (JPG, PNG…)',
    libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const file = ws.files[0];
      let pdfjs = null, bytes = null, images = null;
      if (DK.isPdf(file)) {
        const f = await DK.openPdfFile(file);
        pdfjs = f.pdf; bytes = f.bytes;
        ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${file.name} · ${pdfjs.numPages} páginas` }), ws.restartButton()]), DK.pageGrid({ pdf: pdfjs }).el);
      } else {
        images = await DK.normalizeImage(file);
        const img = await DK.loadImage(URL.createObjectURL(images[0].blob));
        const c = DK.imageToCanvas(img, { maxDim: 600 });
        c.style.maxWidth = '100%';
        ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: file.name }), ws.restartButton()]), c);
      }
      const lang = select([['spa', 'Español'], ['eng', 'Inglés'], ['spa+eng', 'Español + Inglés']], 'spa');
      const txt = DK.checkbox('Descargar también el texto (.txt)', false);
      ws.side.append(field('Idioma del documento', lang), txt.wrap, DK.note('El reconocimiento puede tardar unos segundos por página. Funciona sin internet.'));

      ws.setAction('Aplicar OCR', async () => {
        DK.progress('Cargando motor de OCR…');
        const w = await getWorker(lang.value, (m) => { if (m.status === 'loading language traineddata') DK.progress('Cargando idioma…', m.progress * 100); });
        const out = bytes ? await DK.openPdfLib(bytes) : await PDFLib.PDFDocument.create();
        const font = await out.embedFont(PDFLib.StandardFonts.Helvetica);
        const total = pdfjs ? pdfjs.numPages : images.length;
        let fullText = '';
        for (let i = 0; i < total; i++) {
          DK.progress(`Reconociendo texto: página ${i + 1} de ${total}…`, (i / total) * 100);
          let canvas, page, vw, vh;
          if (pdfjs) {
            canvas = await DK.renderPage(pdfjs, i + 1, { scale: 2.5 });
            page = out.getPage(i);
            const g = DK.pageGeom(page);
            vw = g.vw; vh = g.vh;
          } else {
            const img = await DK.loadImage(URL.createObjectURL(images[i].blob));
            canvas = DK.imageToCanvas(img, { maxDim: 3500 });
            vw = canvas.width * 0.75; vh = canvas.height * 0.75;
            page = out.addPage([vw, vh]);
            const jpg = await out.embedJpg(await DK.canvasBytes(canvas, 'image/jpeg', 0.88));
            page.drawImage(jpg, { x: 0, y: 0, width: vw, height: vh });
          }
          const { data } = await w.recognize(canvas);
          fullText += (i ? '\n\n' : '') + data.text;
          const kx = vw / canvas.width, ky = vh / canvas.height;
          for (const word of data.words || []) {
            const t = DK.winAnsi(word.text || '').trim();
            if (!t || word.confidence < 20) continue;
            const b = word.bbox;
            const hgt = (b.y1 - b.y0) * ky;
            const size = Math.max(2, hgt * 0.92);
            const wPts = (b.x1 - b.x0) * kx;
            const natural = font.widthOfTextAtSize(t, size) || 1;
            const fit = Math.max(1, Math.min(size, (size * wPts) / natural));
            DK.drawTextV(page, t, b.x0 * kx, vh - b.y1 * ky + hgt * 0.15, { font, size: fit, color: PDFLib.rgb(0, 0, 0), opacity: 0 });
          }
          canvas.width = canvas.height = 0;
        }
        DK.progress('Guardando…', 100);
        const outBytes = await DK.savePdf(out);
        const base = DK.safeName(DK.baseName(file.name));
        if (txt.input.checked) DK.download(new Blob([fullText], { type: 'text/plain;charset=utf-8' }), base + '_texto.txt');
        const words = fullText.trim().split(/\s+/).filter(Boolean).length;
        const preview = el('div', { class: 'extra' }, [el('h4', { text: 'Texto reconocido' }), el('div', { class: 'preview-text', text: fullText.trim().slice(0, 5000) || '(No se reconoció texto)' })]);
        ws.finish({ blob: DK.pdfBlob(outBytes), name: base + '_ocr.pdf', info: `${words} palabras reconocidas`, extra: preview });
      }, { icon: 'ocr' });
    },
  });
})();
