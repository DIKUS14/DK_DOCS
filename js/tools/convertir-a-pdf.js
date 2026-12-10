/* DKDOCS — Convertir a PDF: imágenes, Word, PowerPoint, Excel, HTML */
'use strict';
(function () {
  const { el, icon, field, select } = DK;

  const pageOptions = (defOrient = 'v') => {
    const size = select([['a4', 'A4'], ['carta', 'Carta'], ['oficio', 'Oficio'], ['legal', 'Legal'], ['a3', 'A3']], 'a4');
    const orient = select([['v', 'Vertical'], ['h', 'Horizontal']], defOrient);
    const margin = select([['20', 'Pequeño'], ['40', 'Normal'], ['60', 'Grande']], '40');
    return { size, orient, margin, els: [el('div', { class: 'row2' }, [field('Tamaño', size), field('Orientación', orient)]), field('Margen', margin)] };
  };

  const docCss = `
    body{font-family:Calibri,Carlito,Arial,Helvetica,sans-serif;font-size:11pt;line-height:1.4;color:#111;background:#fff;margin:0;word-wrap:break-word}
    h1{font-size:20pt}h2{font-size:16pt}h3{font-size:13pt}h1,h2,h3,h4{margin:.8em 0 .4em}
    p{margin:0 0 .6em}img{max-width:100%;height:auto}
    table{border-collapse:collapse;margin:.5em 0;max-width:100%}td,th{border:1px solid #999;padding:4px 6px;vertical-align:top}
    ul,ol{margin:0 0 .6em 1.4em;padding:0}`;
  const wrapHtml = (body, extraCss = '') => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${docCss}${extraCss}</style></head><body>${body}</body></html>`;

  function previewFrame(html, orient) {
    const f = el('iframe', { sandbox: 'allow-same-origin', class: 'doc-preview', style: { width: '100%', height: '70vh', border: '1px solid var(--line)', borderRadius: '10px', background: '#fff' } });
    f.srcdoc = html.replace('<body>', `<body style="padding:24px;max-width:${orient === 'h' ? 1000 : 760}px;margin:0 auto">`);
    return f;
  }

  /* ---------- Imágenes a PDF ---------- */
  DK.register({
    id: 'jpg-a-pdf', cat: 'a-pdf', icon: 'jpg-a-pdf', name: 'JPG a PDF',
    desc: 'Convierte imágenes (JPG, PNG, HEIC, WEBP, TIFF…) a PDF.',
    keywords: 'imagen foto png heic webp tiff gif bmp svg', multiple: true,
    accept: 'image/*,.heic,.heif,.tif,.tiff,.jfif,.avif,.ico,.bmp,.svg', check: (f) => !!DK.imageKind(f),
    acceptLabel: 'JPG · PNG · WEBP · HEIC/HEIF · TIFF · GIF · BMP · SVG · AVIF · ICO', dropLabel: 'Seleccionar imágenes',
    libs: ['pdflib'],
    async start(ws) {
      const items = [];
      async function add(files) {
        for (let i = 0; i < files.length; i++) {
          DK.progress(`Leyendo ${files[i].name}…`, (i / files.length) * 100);
          try {
            for (const part of await DK.normalizeImage(files[i])) {
              const img = await DK.loadImage(URL.createObjectURL(part.blob));
              const it = { name: part.name, img, rot: 0, meta: `${img.naturalWidth || '?'} × ${img.naturalHeight || '?'} px` };
              const t = DK.imageToCanvas(img, { maxDim: 360 });
              it.thumb = () => t;
              items.push(it);
            }
          } catch (e) { DK.toast(`No se pudo leer ${files[i].name}: ${e.message}`); }
        }
        DK.hideProgress();
        list.refresh();
      }
      const list = DK.fileList({ items, rotate: true });
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: 'Arrastra para ordenar' }), el('div', { class: 'grp' }, [
        el('button', { class: 'btn ghost sm', text: 'A→Z', onclick: () => { items.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })); list.refresh(); } }),
        el('button', { class: 'btn ghost sm', text: 'Invertir', onclick: () => { items.reverse(); list.refresh(); } }),
        ws.addMoreButton('Agregar imágenes', add),
      ])]), list.el);
      const size = select([['a4', 'A4'], ['carta', 'Carta'], ['oficio', 'Oficio'], ['legal', 'Legal'], ['a3', 'A3'], ['a5', 'A5'], ['fit', 'Igual a la imagen']], 'a4');
      const orient = select([['auto', 'Automática'], ['v', 'Vertical'], ['h', 'Horizontal']], 'auto');
      const margin = select([['0', 'Sin margen'], ['14', 'Pequeño'], ['28', 'Normal'], ['57', 'Grande']], '28');
      const fit = select([['contain', 'Ajustar (imagen completa)'], ['cover', 'Llenar página (recorta)']], 'contain');
      const quality = select([['0.95', 'Máxima'], ['0.88', 'Alta'], ['0.75', 'Media'], ['0.6', 'Baja (archivo liviano)']], '0.88');
      const mode = select([['one', 'Un solo PDF con todas'], ['each', 'Un PDF por imagen (.zip)']], 'one');
      const name = el('input', { type: 'text', value: DK.safeName(DK.baseName(ws.files[0].name)) });
      ws.side.append(field('Tamaño de página', size), field('Orientación', orient), field('Margen', margin), field('Encaje', fit), field('Calidad', quality), field('Resultado', mode), field('Nombre del archivo', name));
      ws.setAction('Convertir a PDF', async () => {
        if (!items.length) throw new Error('Agrega al menos una imagen.');
        const maxDim = { '0.95': 8000, '0.88': 4000, '0.75': 2500, '0.6': 1600 }[quality.value];
        const opts = { size: size.value, orient: orient.value, margin: +margin.value, fit: fit.value, quality: +quality.value };
        const getC = (list) => (i) => DK.imageToCanvas(list[i].img, { rot: list[i].rot, maxDim });
        const base = DK.safeName(name.value || 'imagenes');
        if (mode.value === 'one' || items.length === 1) {
          const doc = await DK.canvasesToPdf(getC(items), items.length, { ...opts, onProgress: (i, n) => DK.progress(`Página ${i + 1} de ${n}…`, (i / n) * 100) });
          return ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: base + '.pdf', info: `${items.length} páginas` });
        }
        const files = [];
        for (let i = 0; i < items.length; i++) {
          DK.progress(`Archivo ${i + 1} de ${items.length}…`, (i / items.length) * 100);
          const doc = await DK.canvasesToPdf(getC([items[i]]), 1, opts);
          files.push({ name: DK.safeName(items[i].name) + '.pdf', data: await DK.savePdf(doc) });
        }
        const r = await DK.packResult(files, base);
        ws.finish({ ...r, info: `${files.length} PDF` });
      }, { icon: 'jpg-a-pdf' });
      await add(ws.files);
    },
  });

  /* ---------- Word a PDF ---------- */
  DK.register({
    id: 'word-a-pdf', cat: 'a-pdf', icon: 'word-a-pdf', name: 'Word a PDF',
    desc: 'Convierte documentos de Word (.docx) a PDF.',
    keywords: 'docx doc documento', accept: '.docx', check: (f) => /\.docx$/i.test(f.name), acceptLabel: 'Documentos .docx',
    libs: ['mammoth'],
    async start(ws) {
      const file = ws.files[0];
      DK.progress('Leyendo documento…');
      const res = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, {
        styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "p[style-name='Título'] => h1:fresh", "p[style-name='Título 1'] => h1:fresh", "p[style-name='Título 2'] => h2:fresh", "p[style-name='Título 3'] => h3:fresh"],
      });
      DK.hideProgress();
      const html = wrapHtml(res.value || '<p>(Documento vacío)</p>');
      const opt = pageOptions('v');
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${file.name} — vista previa del contenido` }), ws.restartButton()]), previewFrame(html, 'v'));
      ws.side.append(...opt.els,
        DK.note('Se conservan textos, títulos, listas, tablas e imágenes. Diseños muy complejos (columnas, cuadros de texto, encabezados) pueden verse simplificados.'),
        el('button', { class: 'btn ghost block', html: icon('_file', 16) + 'Imprimir / Guardar como PDF con texto seleccionable', onclick: () => DK.printHtml(html, { size: opt.size.value === 'carta' ? 'letter' : opt.size.value === 'legal' ? 'legal' : 'A4', landscape: opt.orient.value === 'h' }) }));
      ws.setAction('Convertir a PDF', async () => {
        DK.progress('Maquetando páginas…');
        const doc = await DK.htmlToPdf(html, { size: opt.size.value, orient: opt.orient.value, margin: +opt.margin.value, onProgress: (i, n) => DK.progress(`Página ${i + 1} de ${n}…`, (i / n) * 100) });
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(file.name)) + '.pdf', info: `${doc.getPageCount()} páginas` });
      }, { icon: 'word-a-pdf' });
    },
  });

  /* ---------- Excel a PDF ---------- */
  DK.register({
    id: 'excel-a-pdf', cat: 'a-pdf', icon: 'excel-a-pdf', name: 'Excel a PDF',
    desc: 'Convierte hojas de cálculo (.xlsx, .xls, .csv, .ods) a PDF.',
    keywords: 'xlsx xls csv hoja calculo tabla', accept: '.xlsx,.xls,.xlsm,.csv,.ods', check: (f) => /\.(xlsx|xls|xlsm|csv|ods)$/i.test(f.name), acceptLabel: 'XLSX · XLS · CSV · ODS',
    libs: ['xlsx'],
    async start(ws) {
      const file = ws.files[0];
      DK.progress('Leyendo hoja de cálculo…');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      DK.hideProgress();
      const checks = wb.SheetNames.map((n) => DK.checkbox(n, true));
      const opt = pageOptions('h');
      const fitW = DK.checkbox('Ajustar columnas al ancho de la página', true);
      const titles = DK.checkbox('Mostrar el nombre de cada hoja', true);
      const css = (fit) => `table{font-size:9pt;${fit ? 'width:100%;table-layout:fixed' : ''}}td,th{${fit ? 'word-break:break-word;' : 'white-space:nowrap;'}border:1px solid #bbb}h2{font-size:13pt;margin:0 0 6px}`;
      const build = () => {
        let body = '';
        wb.SheetNames.forEach((n, i) => {
          if (!checks[i].input.checked) return;
          const sh = wb.Sheets[n];
          if (!sh['!ref']) return;
          const t = XLSX.utils.sheet_to_html(sh, { header: '', footer: '' }).replace(/^[\s\S]*?<table/i, '<table').replace(/<\/table>[\s\S]*$/i, '</table>');
          body += `<section class="${body ? 'pb' : ''}">${titles.input.checked ? `<h2>${n.replace(/</g, '&lt;')}</h2>` : ''}${t}</section>`;
        });
        return wrapHtml(body || '<p>(Sin datos)</p>', css(fitW.input.checked));
      };
      const holder = el('div');
      const refresh = () => { holder.innerHTML = ''; holder.appendChild(previewFrame(build(), opt.orient.value)); };
      [...checks.map((c) => c.input), fitW.input, titles.input].forEach((i) => i.addEventListener('change', refresh));
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${file.name} · ${wb.SheetNames.length} hoja(s)` }), ws.restartButton()]), holder);
      refresh();
      ws.side.append(field('Hojas a incluir', el('div', { class: 'formlist' }, checks.map((c) => c.wrap))), ...opt.els, fitW.wrap, titles.wrap,
        el('button', { class: 'btn ghost block', html: icon('_file', 16) + 'Imprimir / Guardar con texto seleccionable', onclick: () => DK.printHtml(build(), { landscape: opt.orient.value === 'h' }) }));
      ws.setAction('Convertir a PDF', async () => {
        if (!checks.some((c) => c.input.checked)) throw new Error('Selecciona al menos una hoja.');
        DK.progress('Maquetando páginas…');
        const doc = await DK.htmlToPdf(build(), { size: opt.size.value, orient: opt.orient.value, margin: +opt.margin.value, onProgress: (i, n) => DK.progress(`Página ${i + 1} de ${n}…`, (i / n) * 100) });
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(file.name)) + '.pdf', info: `${doc.getPageCount()} páginas` });
      }, { icon: 'excel-a-pdf' });
    },
  });

  /* ---------- HTML a PDF ---------- */
  DK.register({
    id: 'html-a-pdf', cat: 'a-pdf', icon: 'html-a-pdf', name: 'HTML a PDF',
    desc: 'Convierte un archivo HTML o código HTML en PDF.',
    keywords: 'web pagina codigo', noUpload: true, accept: '.html,.htm', check: (f) => /\.html?$/i.test(f.name),
    async start(ws) {
      let html = '';
      let baseName = 'pagina';
      const holder = el('div', { class: 'muted small', text: 'Sube un archivo .html o pega el código para ver la vista previa.' });
      const area = el('textarea', { class: 'inp', rows: 10, placeholder: '<h1>Hola</h1>\n<p>Pega aquí tu código HTML…</p>', style: { fontFamily: 'monospace', minHeight: '160px' } });
      const fileInp = el('input', { type: 'file', accept: '.html,.htm', hidden: true, onchange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        baseName = DK.baseName(f.name);
        area.value = await f.text();
        show();
      } });
      const show = () => {
        html = area.value.trim();
        if (!html) return;
        if (!/<html[\s>]/i.test(html)) html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${docCss}</style></head><body>${html}</body></html>`;
        holder.innerHTML = '';
        holder.className = '';
        holder.appendChild(previewFrame(html, opt.orient.value));
      };
      area.addEventListener('input', () => { clearTimeout(area._t); area._t = setTimeout(show, 500); });
      const opt = pageOptions('v');
      ws.main.append(
        el('div', { class: 'toolbar' }, [el('button', { class: 'btn primary', html: icon('_upload', 18) + '<span>Subir archivo .html</span>', onclick: () => fileInp.click() }), fileInp]),
        field('Código HTML', area), el('div', { style: { height: '10px' } }), holder,
      );
      ws.side.append(...opt.els,
        DK.note('Por seguridad, los scripts del HTML no se ejecutan. Las imágenes deben ser enlaces completos (https://…) o estar incrustadas. Para convertir una página web abierta en tu navegador usa Ctrl + P → "Guardar como PDF".'),
        el('button', { class: 'btn ghost block', html: icon('_file', 16) + 'Imprimir / Guardar con texto seleccionable', onclick: () => html ? DK.printHtml(html, { landscape: opt.orient.value === 'h' }) : DK.toast('Primero agrega el HTML.') }));
      ws.setAction('Convertir a PDF', async () => {
        show();
        if (!html) throw new Error('Primero sube un archivo HTML o pega el código.');
        DK.progress('Renderizando…');
        const doc = await DK.htmlToPdf(html, { size: opt.size.value, orient: opt.orient.value, margin: +opt.margin.value });
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(baseName) + '.pdf', info: `${doc.getPageCount()} páginas` });
      }, { icon: 'html-a-pdf' });
    },
  });

  /* ---------- PowerPoint a PDF ---------- */
  const EMU_PER_PT = 12700;

  async function parsePptx(buffer) {
    const zip = await JSZip.loadAsync(buffer);
    const xml = async (p) => { const f = zip.file(p); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; };
    const dir = (p) => p.slice(0, p.lastIndexOf('/') + 1);
    const resolve = (base, target) => {
      if (target.startsWith('/')) return target.slice(1);
      const parts = (dir(base) + target).split('/');
      const out = [];
      for (const s of parts) { if (s === '..') out.pop(); else if (s !== '.') out.push(s); }
      return out.join('/');
    };
    const rels = async (part) => {
      const doc = await xml(dir(part) + '_rels/' + part.slice(part.lastIndexOf('/') + 1) + '.rels');
      const map = {};
      if (doc) for (const r of doc.getElementsByTagName('Relationship')) map[r.getAttribute('Id')] = { target: r.getAttribute('TargetMode') === 'External' ? null : resolve(part, r.getAttribute('Target')), type: r.getAttribute('Type') || '' };
      return map;
    };
    const pres = await xml('ppt/presentation.xml');
    const presRels = await rels('ppt/presentation.xml');
    const sz = pres.getElementsByTagNameNS('*', 'sldSz')[0];
    const cx = +sz.getAttribute('cx'), cy = +sz.getAttribute('cy');
    const slides = [];
    for (const s of pres.getElementsByTagNameNS('*', 'sldId')) {
      const rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id');
      if (presRels[rid]?.target) slides.push(presRels[rid].target);
    }
    return { zip, xml, rels, cx, cy, slides };
  }

  const ch = (e, name) => (e ? Array.from(e.children).filter((c) => c.localName === name) : []);
  const c1 = (e, name) => ch(e, name)[0] || null;
  const desc1 = (e, name) => (e ? e.getElementsByTagNameNS('*', name)[0] || null : null);
  const path = (e, ...names) => { for (const n of names) { e = c1(e, n); if (!e) return null; } return e; };

  function colorFrom(fillParent, theme) {
    if (!fillParent) return null;
    const node = c1(fillParent, 'srgbClr') || c1(fillParent, 'schemeClr') || c1(fillParent, 'sysClr') || c1(fillParent, 'prstClr');
    if (!node) return null;
    let hex = null;
    if (node.localName === 'srgbClr') hex = node.getAttribute('val');
    else if (node.localName === 'sysClr') hex = node.getAttribute('lastClr') || '000000';
    else if (node.localName === 'prstClr') hex = { black: '000000', white: 'FFFFFF', red: 'FF0000', blue: '0000FF', green: '00FF00' }[node.getAttribute('val')] || '000000';
    else {
      let v = node.getAttribute('val');
      v = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }[v] || v;
      hex = theme.colors[v] || '000000';
    }
    let [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.substr(i, 2), 16));
    let alpha = 1;
    for (const m of node.children) {
      const val = +m.getAttribute('val') / 100000;
      if (m.localName === 'lumMod') { r *= val; g *= val; b *= val; }
      else if (m.localName === 'lumOff') { r += 255 * val; g += 255 * val; b += 255 * val; }
      else if (m.localName === 'tint') { r = r + (255 - r) * (1 - val); g = g + (255 - g) * (1 - val); b = b + (255 - b) * (1 - val); }
      else if (m.localName === 'shade') { r *= val; g *= val; b *= val; }
      else if (m.localName === 'alpha') alpha = val;
    }
    const cl = (x) => Math.max(0, Math.min(255, Math.round(x)));
    return `rgba(${cl(r)},${cl(g)},${cl(b)},${alpha})`;
  }
  function fillOf(spPr, theme, style) {
    if (spPr) {
      if (c1(spPr, 'noFill')) return null;
      const sf = c1(spPr, 'solidFill');
      if (sf) return colorFrom(sf, theme);
      const gf = c1(spPr, 'gradFill');
      if (gf) { const gs = desc1(gf, 'gs'); return colorFrom(gs, theme); }
    }
    const fr = style && c1(style, 'fillRef');
    if (fr && +fr.getAttribute('idx') > 0) return colorFrom(fr, theme);
    return null;
  }

  async function renderPptx(buffer, { width = 1920, onProgress } = {}) {
    const P = await parsePptx(buffer);
    const k = width / P.cx;
    const H = Math.round(P.cy * k);
    const imgCache = {};
    const loadImg = async (p) => {
      if (!(p in imgCache)) {
        imgCache[p] = (async () => {
          const f = P.zip.file(p);
          if (!f || /\.(emf|wmf)$/i.test(p)) return null;
          const blob = await f.async('blob');
          try { return await DK.loadImage(URL.createObjectURL(new Blob([blob], { type: /\.svg$/i.test(p) ? 'image/svg+xml' : '' }))); } catch { return null; }
        })();
      }
      return imgCache[p];
    };
    const partCache = {};
    async function loadPart(p) {
      if (!partCache[p]) partCache[p] = (async () => ({ doc: await P.xml(p), rels: await P.rels(p), path: p }))();
      return partCache[p];
    }
    async function themeFor(masterPart) {
      const tRel = Object.values(masterPart.rels).find((r) => r.type.endsWith('/theme'));
      const t = tRel ? await P.xml(tRel.target) : null;
      const colors = {};
      const fonts = { major: 'Calibri', minor: 'Calibri' };
      if (t) {
        const cs = desc1(t, 'clrScheme');
        if (cs) for (const c of cs.children) { const n = c.firstElementChild; if (n) colors[c.localName] = n.getAttribute('val') && n.localName === 'srgbClr' ? n.getAttribute('val') : n.getAttribute('lastClr') || '000000'; }
        const mj = desc1(desc1(t, 'majorFont'), 'latin'); const mn = desc1(desc1(t, 'minorFont'), 'latin');
        if (mj) fonts.major = mj.getAttribute('typeface'); if (mn) fonts.minor = mn.getAttribute('typeface');
      }
      return { colors, fonts };
    }

    const canvases = [];
    for (let si = 0; si < P.slides.length; si++) {
      onProgress && onProgress(si, P.slides.length);
      await DK.tick();
      const slide = await loadPart(P.slides[si]);
      if (slide.doc.documentElement.getAttribute('show') === '0') continue;
      const layRel = Object.values(slide.rels).find((r) => r.type.endsWith('/slideLayout'));
      const layout = layRel ? await loadPart(layRel.target) : null;
      const mRel = layout && Object.values(layout.rels).find((r) => r.type.endsWith('/slideMaster'));
      const master = mRel ? await loadPart(mRel.target) : null;
      const theme = master ? await themeFor(master) : { colors: {}, fonts: { major: 'Calibri', minor: 'Calibri' } };
      const txStyles = master ? desc1(master.doc, 'txStyles') : null;

      const c = document.createElement('canvas');
      c.width = width; c.height = H;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, H);

      // Fondo
      for (const part of [slide, layout, master]) {
        if (!part) continue;
        const bg = desc1(part.doc, 'bg');
        if (!bg) continue;
        const bgPr = c1(bg, 'bgPr');
        if (bgPr) {
          const blip = desc1(bgPr, 'blip');
          if (blip) {
            const rid = blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
            const img = part.rels[rid]?.target ? await loadImg(part.rels[rid].target) : null;
            if (img) { ctx.drawImage(img, 0, 0, width, H); break; }
          }
          const col = fillOf(bgPr, theme);
          if (col) { ctx.fillStyle = col; ctx.fillRect(0, 0, width, H); }
        } else {
          const ref = c1(bg, 'bgRef');
          const col = ref && colorFrom(ref, theme);
          if (col) { ctx.fillStyle = col; ctx.fillRect(0, 0, width, H); }
        }
        break;
      }

      const phKey = (sp) => {
        const ph = desc1(c1(sp, 'nvSpPr') || c1(sp, 'nvPicPr') || c1(sp, 'nvGraphicFramePr'), 'ph');
        return ph ? { type: ph.getAttribute('type') || 'obj', idx: ph.getAttribute('idx') } : null;
      };
      const findPh = (part, key) => {
        if (!part || !key) return null;
        const sps = Array.from(part.doc.getElementsByTagNameNS('*', 'sp'));
        const norm = (t) => (t === 'ctrTitle' ? 'title' : t === 'subTitle' ? 'body' : t);
        return (key.idx && sps.find((s) => phKey(s)?.idx === key.idx)) || sps.find((s) => phKey(s) && norm(phKey(s).type) === norm(key.type)) || null;
      };
      const xfrmOf = (sp, key) => {
        let x = path(sp, 'spPr', 'xfrm') || path(sp, 'xfrm');
        if (!x && key) { const l = findPh(layout, key); x = l && path(l, 'spPr', 'xfrm'); }
        if (!x && key) { const m = findPh(master, key); x = m && path(m, 'spPr', 'xfrm'); }
        return x;
      };
      const lvlSize = (container, lvl) => {
        if (!container) return null;
        const lp = c1(container, `lvl${lvl + 1}pPr`);
        const d = lp && c1(lp, 'defRPr');
        return d && d.getAttribute('sz') ? +d.getAttribute('sz') / 100 : null;
      };
      const lvlColor = (container, lvl) => {
        const lp = container && c1(container, `lvl${lvl + 1}pPr`);
        const d = lp && c1(lp, 'defRPr');
        return d ? colorFrom(c1(d, 'solidFill'), theme) : null;
      };

      async function drawTree(tree, part, skipPh, T) {
        for (const node of tree.children) {
          const ln = node.localName;
          if (ln === 'grpSp') {
            const gx = path(node, 'grpSpPr', 'xfrm');
            let T2 = T;
            if (gx) {
              const off = c1(gx, 'off'), ext = c1(gx, 'ext'), chOff = c1(gx, 'chOff'), chExt = c1(gx, 'chExt');
              if (off && ext && chOff && chExt) {
                const sx = +chExt.getAttribute('cx') ? +ext.getAttribute('cx') / +chExt.getAttribute('cx') : 1;
                const sy = +chExt.getAttribute('cy') ? +ext.getAttribute('cy') / +chExt.getAttribute('cy') : 1;
                const inner = { ox: +off.getAttribute('x') - +chOff.getAttribute('x') * sx, oy: +off.getAttribute('y') - +chOff.getAttribute('y') * sy, sx, sy };
                T2 = { ox: T.ox + inner.ox * T.sx, oy: T.oy + inner.oy * T.sy, sx: T.sx * sx, sy: T.sy * sy };
              }
            }
            await drawTree(node, part, skipPh, T2);
            continue;
          }
          if (!['sp', 'pic', 'cxnSp', 'graphicFrame'].includes(ln)) continue;
          const key = phKey(node);
          if (skipPh && key) continue;
          const xf = xfrmOf(node, key);
          if (!xf) continue;
          const off = c1(xf, 'off'), ext = c1(xf, 'ext');
          if (!off || !ext) continue;
          const X = (T.ox + +off.getAttribute('x') * T.sx) * k, Y = (T.oy + +off.getAttribute('y') * T.sy) * k;
          const W = +ext.getAttribute('cx') * T.sx * k, Hh = +ext.getAttribute('cy') * T.sy * k;
          const rot = (+xf.getAttribute('rot') || 0) / 60000;
          ctx.save();
          if (rot) { ctx.translate(X + W / 2, Y + Hh / 2); ctx.rotate((rot * Math.PI) / 180); ctx.translate(-(X + W / 2), -(Y + Hh / 2)); }
          if (xf.getAttribute('flipH') === '1' && ln === 'pic') { ctx.translate(2 * X + W, 0); ctx.scale(-1, 1); }

          if (ln === 'pic') {
            const blip = desc1(node, 'blip');
            const rid = blip && blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
            const img = rid && part.rels[rid]?.target ? await loadImg(part.rels[rid].target) : null;
            if (img) {
              const src = desc1(node, 'srcRect');
              const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
              const l = src ? (+src.getAttribute('l') || 0) / 100000 : 0, t = src ? (+src.getAttribute('t') || 0) / 100000 : 0;
              const r = src ? (+src.getAttribute('r') || 0) / 100000 : 0, b = src ? (+src.getAttribute('b') || 0) / 100000 : 0;
              try { ctx.drawImage(img, iw * l, ih * t, Math.max(1, iw * (1 - l - r)), Math.max(1, ih * (1 - t - b)), X, Y, W, Hh); } catch {}
            }
          } else if (ln === 'graphicFrame') {
            const tbl = desc1(node, 'tbl');
            if (tbl) drawTable(tbl, X, Y, W, Hh, theme);
          } else {
            const spPr = c1(node, 'spPr');
            const style = c1(node, 'style');
            const geom = desc1(spPr, 'prstGeom')?.getAttribute('prst') || 'rect';
            const fill = fillOf(spPr, theme, style);
            const lnNode = spPr && c1(spPr, 'ln');
            let stroke = null, lw = 1;
            if (lnNode && !c1(lnNode, 'noFill')) { stroke = colorFrom(c1(lnNode, 'solidFill'), theme); lw = Math.max(1, (+lnNode.getAttribute('w') || 12700) * k); }
            if (!stroke && style && ln === 'cxnSp') { const lr = c1(style, 'lnRef'); stroke = lr && colorFrom(lr, theme); }
            ctx.beginPath();
            if (ln === 'cxnSp' || geom === 'line' || geom.includes('Connector')) {
              const fH = xf.getAttribute('flipH') === '1', fV = xf.getAttribute('flipV') === '1';
              ctx.moveTo(fH ? X + W : X, fV ? Y + Hh : Y);
              ctx.lineTo(fH ? X : X + W, fV ? Y : Y + Hh);
            } else if (geom === 'ellipse') ctx.ellipse(X + W / 2, Y + Hh / 2, Math.abs(W / 2), Math.abs(Hh / 2), 0, 0, Math.PI * 2);
            else if (geom === 'roundRect' && ctx.roundRect) ctx.roundRect(X, Y, W, Hh, Math.min(W, Hh) * 0.16);
            else ctx.rect(X, Y, W, Hh);
            if (fill && ln !== 'cxnSp') { ctx.fillStyle = fill; ctx.fill(); }
            if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
            const tx = c1(node, 'txBody');
            if (tx) {
              const fontRefColor = style && colorFrom(c1(style, 'fontRef'), theme);
              drawText(tx, X, Y, W, Hh, key, fontRefColor);
            }
          }
          ctx.restore();
        }
      }

      function drawTable(tbl, X, Y, W, Hh) {
        const cols = ch(c1(tbl, 'tblGrid'), 'gridCol').map((g) => +g.getAttribute('w') * k);
        let y = Y;
        for (const tr of ch(tbl, 'tr')) {
          const rh = +tr.getAttribute('h') * k;
          let x = X;
          ch(tr, 'tc').forEach((tc, i) => {
            const w = cols[i] || W / cols.length;
            const tcPr = c1(tc, 'tcPr');
            const f = tcPr && fillOf(tcPr, theme);
            if (f) { ctx.fillStyle = f; ctx.fillRect(x, y, w, rh); }
            ctx.strokeStyle = '#999'; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, rh);
            const tx = c1(tc, 'txBody');
            if (tx) drawText(tx, x, y, w, rh, null, null, 14);
            x += w;
          });
          y += rh;
        }
      }

      function drawText(tx, X, Y, W, Hh, key, fallbackColor, fallbackSize) {
        const bodyPr = c1(tx, 'bodyPr');
        const ins = (a, d) => (bodyPr && bodyPr.getAttribute(a) !== null ? +bodyPr.getAttribute(a) : d) * k;
        const L = ins('lIns', 91440), R = ins('rIns', 91440), Tt = ins('tIns', 45720), B = ins('bIns', 45720);
        let anchor = bodyPr?.getAttribute('anchor');
        const naf = bodyPr && c1(bodyPr, 'normAutofit');
        const fontScale = naf && naf.getAttribute('fontScale') ? +naf.getAttribute('fontScale') / 100000 : 1;
        const isTitle = key && /title/i.test(key.type);
        const isBody = key && !isTitle && !['dt', 'ftr', 'sldNum', 'hdr'].includes(key.type);
        const styleBlock = txStyles && c1(txStyles, isTitle ? 'titleStyle' : isBody ? 'bodyStyle' : 'otherStyle');
        const layoutPh = key && findPh(layout, key);
        const masterPh = key && findPh(master, key);
        if (!anchor) anchor = (layoutPh && path(layoutPh, 'txBody', 'bodyPr')?.getAttribute('anchor')) || (masterPh && path(masterPh, 'txBody', 'bodyPr')?.getAttribute('anchor')) || (isTitle ? 'ctr' : 't');
        const lst = [c1(tx, 'lstStyle'), layoutPh && path(layoutPh, 'txBody', 'lstStyle'), masterPh && path(masterPh, 'txBody', 'lstStyle'), styleBlock];
        const majorFont = theme.fonts.major, minorFont = theme.fonts.minor;

        const lines = [];
        const maxW = Math.max(10, W - L - R);
        for (const p of ch(tx, 'p')) {
          const pPr = c1(p, 'pPr');
          const lvl = +(pPr?.getAttribute('lvl') || 0);
          const algn = pPr?.getAttribute('algn') || (layoutPh && desc1(path(layoutPh, 'txBody', 'lstStyle'), 'lvl1pPr')?.getAttribute('algn')) || (isTitle && key.type === 'ctrTitle' ? 'ctr' : 'l');
          let baseSize = fallbackSize || 18;
          for (const s of lst) { const v = lvlSize(s, lvl); if (v) { baseSize = v; break; } }
          // Color: estilo propio > color del tema de la forma (fontRef) > diseño/patrón
          let baseColor = lvlColor(lst[0], lvl) || fallbackColor || null;
          if (!baseColor) for (const s of lst.slice(1)) { const v = lvlColor(s, lvl); if (v) { baseColor = v; break; } }
          baseColor = baseColor || '#000';
          const runs = [];
          const hasBuNone = pPr && c1(pPr, 'buNone');
          const buChar = pPr && c1(pPr, 'buChar');
          for (const r of p.children) {
            if (r.localName === 'br') { runs.push({ br: true }); continue; }
            if (r.localName !== 'r' && r.localName !== 'fld') continue;
            const rPr = c1(r, 'rPr');
            const t = c1(r, 't')?.textContent || '';
            const size = (rPr?.getAttribute('sz') ? +rPr.getAttribute('sz') / 100 : baseSize) * fontScale;
            const latin = rPr && c1(rPr, 'latin')?.getAttribute('typeface');
            const face = !latin || latin === '+mn-lt' ? (isTitle ? majorFont : minorFont) : latin === '+mj-lt' ? majorFont : latin;
            runs.push({ text: t, size, bold: rPr?.getAttribute('b') === '1', italic: rPr?.getAttribute('i') === '1', underline: rPr?.getAttribute('u') && rPr.getAttribute('u') !== 'none', color: (rPr && colorFrom(c1(rPr, 'solidFill'), theme)) || baseColor, face });
          }
          const textRuns = runs.filter((r) => !r.br);
          const hasText = textRuns.some((r) => r.text.trim());
          let bulletChar = null;
          if (hasBuNone) bulletChar = null;
          else if (buChar) bulletChar = buChar.getAttribute('char') || '•';
          else {
            for (const s of lst) {
              const lp = s && c1(s, `lvl${lvl + 1}pPr`);
              if (!lp) continue;
              if (c1(lp, 'buNone')) break;
              const bc = c1(lp, 'buChar');
              if (bc) { bulletChar = bc.getAttribute('char') || '•'; break; }
            }
          }
          const bullet = hasText && bulletChar ? (/[\uf000-\uf0ff]/.test(bulletChar) ? '•' : bulletChar) + ' ' : '';
          const paraSize = (textRuns[0]?.size || baseSize * fontScale);
          // Partir en palabras con estilo y ajustar al ancho
          const indent = lvl * paraSize * 1.5 * k * EMU_PER_PT;
          let line = { segs: [], w: 0, size: paraSize, algn, indent };
          const pushLine = () => { lines.push(line); line = { segs: [], w: 0, size: paraSize, algn, indent }; };
          const tokens = [];
          if (bullet) tokens.push({ text: bullet, run: { ...(textRuns[0] || {}), bold: false, underline: false, size: paraSize, color: textRuns[0]?.color || baseColor, face: textRuns[0]?.face || minorFont } });
          for (const r of runs) {
            if (r.br) { tokens.push({ br: true }); continue; }
            for (const part of r.text.split(/(\s+)/)) if (part) tokens.push({ text: part, run: r });
          }
          if (!tokens.length) { line.size = paraSize; pushLine(); continue; }
          for (const tk of tokens) {
            if (tk.br) { pushLine(); continue; }
            const r = tk.run;
            ctx.font = `${r.italic ? 'italic ' : ''}${r.bold ? 'bold ' : ''}${r.size * (96 / 72) * k * EMU_PER_PT * (72 / 96)}px "${r.face}", Calibri, Arial, sans-serif`;
            const w = ctx.measureText(tk.text).width;
            if (line.w + w > maxW - indent && line.segs.length && tk.text.trim()) pushLine();
            if (!line.segs.length && !tk.text.trim()) continue;
            line.segs.push({ text: tk.text, run: r, w, font: ctx.font });
            line.w += w;
            line.size = Math.max(line.segs.length === 1 ? 0 : line.size, r.size);
          }
          pushLine();
        }
        const px = (pt) => pt * k * EMU_PER_PT;
        const totalH = lines.reduce((s, l) => s + px(l.size) * 1.2, 0);
        let y = Y + Tt;
        if (anchor === 'ctr') y = Y + (Hh - totalH) / 2;
        else if (anchor === 'b') y = Y + Hh - B - totalH;
        ctx.textBaseline = 'alphabetic';
        for (const l of lines) {
          const lh = px(l.size) * 1.2;
          let x = X + L + l.indent;
          const avail = W - L - R - l.indent;
          if (l.algn === 'ctr') x += (avail - l.w) / 2;
          else if (l.algn === 'r') x += avail - l.w;
          const base = y + px(l.size) * 0.95;
          for (const s of l.segs) {
            ctx.font = s.font;
            ctx.fillStyle = s.run.color || '#000';
            ctx.fillText(s.text, x, base);
            if (s.run.underline) ctx.fillRect(x, base + 2, s.w, Math.max(1, px(s.run.size) / 18));
            x += s.w;
          }
          y += lh;
        }
      }

      const T0 = { ox: 0, oy: 0, sx: 1, sy: 1 };
      const showMaster = slide.doc.documentElement.getAttribute('showMasterSp') !== '0';
      if (master && showMaster && layout?.doc.documentElement.getAttribute('showMasterSp') !== '0') await drawTree(desc1(master.doc, 'spTree'), master, true, T0);
      if (layout && showMaster) await drawTree(desc1(layout.doc, 'spTree'), layout, true, T0);
      await drawTree(desc1(slide.doc, 'spTree'), slide, false, T0);
      canvases.push(c);
    }
    return { canvases, wPt: P.cx / EMU_PER_PT, hPt: P.cy / EMU_PER_PT };
  }
  DK.renderPptx = renderPptx;

  DK.register({
    id: 'ppt-a-pdf', cat: 'a-pdf', icon: 'ppt-a-pdf', name: 'PowerPoint a PDF',
    desc: 'Convierte presentaciones (.pptx) a PDF.',
    keywords: 'pptx presentacion diapositivas slides', accept: '.pptx', check: (f) => /\.pptx$/i.test(f.name), acceptLabel: 'Presentaciones .pptx',
    libs: ['jszip', 'pdflib'],
    async start(ws) {
      const file = ws.files[0];
      DK.progress('Leyendo presentación…');
      const res = await renderPptx(await file.arrayBuffer(), { width: 1920, onProgress: (i, n) => DK.progress(`Diapositiva ${i + 1} de ${n}…`, (i / n) * 100) });
      DK.hideProgress();
      if (!res.canvases.length) throw new Error('La presentación no tiene diapositivas visibles.');
      const items = res.canvases.map((c, i) => ({ name: `Diapositiva ${i + 1}`, canvas: c, thumb: () => { const t = document.createElement('canvas'); t.width = 320; t.height = Math.round((320 * c.height) / c.width); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t; } }));
      const grid = el('div', { class: 'flist', style: { gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))' } });
      for (const it of items) { const t = it.thumb(); t.style.width = '100%'; t.style.boxShadow = '0 1px 4px rgba(0,0,0,.25)'; grid.appendChild(el('div', { class: 'fcard', style: { cursor: 'default' } }, [t, el('div', { class: 'fname', text: it.name })])); }
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${file.name} · ${items.length} diapositivas — vista previa` }), ws.restartButton()]), grid);
      const quality = select([['0.92', 'Alta'], ['0.8', 'Media'], ['0.65', 'Baja (archivo liviano)']], '0.92');
      ws.side.append(field('Calidad', quality), DK.note('Se conservan textos, formas, imágenes, tablas y fondos. Gráficos, SmartArt, animaciones y fuentes especiales pueden verse diferentes. Revisa la vista previa.'));
      ws.setAction('Convertir a PDF', async () => {
        const doc = await PDFLib.PDFDocument.create();
        for (let i = 0; i < items.length; i++) {
          DK.progress(`Página ${i + 1} de ${items.length}…`, (i / items.length) * 100);
          await DK.tick();
          const img = await doc.embedJpg(await DK.canvasBytes(items[i].canvas, 'image/jpeg', +quality.value));
          const p = doc.addPage([res.wPt, res.hPt]);
          p.drawImage(img, { x: 0, y: 0, width: res.wPt, height: res.hPt });
        }
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(file.name)) + '.pdf', info: `${items.length} páginas` });
      }, { icon: 'ppt-a-pdf' });
    },
  });
})();
