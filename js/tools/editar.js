/* DKDOCS — Editar PDF: rotar, números de página, marca de agua, recortar, editar, formularios */
'use strict';
(function () {
  const { el, icon, field, select } = DK;
  const PDF_ACCEPT = { accept: '.pdf,application/pdf', check: DK.isPdf, acceptLabel: 'Archivos PDF' };

  const pagesField = (total, label = 'Aplicar en páginas') => {
    const inp = el('input', { type: 'text', placeholder: `Todas (1-${total})` });
    return { inp, el: field(label, inp, 'Vacío = todas. Ejemplo: 2-10'), get: () => (inp.value.trim() ? DK.parseRanges(inp.value, total) : Array.from({ length: total }, (_, i) => i)) };
  };
  function posGrid(value, onChange) {
    const wrap = el('div', { class: 'posgrid' });
    const keys = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];
    let cur = value;
    for (const k of keys) {
      const b = el('button', { type: 'button', class: k === value ? 'on' : '', title: k, onclick: () => { cur = k; DK.$$('button', wrap).forEach((x) => x.classList.remove('on')); b.classList.add('on'); onChange && onChange(k); } });
      wrap.appendChild(b);
    }
    wrap.value = () => cur;
    return wrap;
  }
  async function standardFont(doc, name) {
    const F = PDFLib.StandardFonts;
    return doc.embedFont({ helvetica: F.Helvetica, 'helvetica-bold': F.HelveticaBold, times: F.TimesRoman, 'times-bold': F.TimesRomanBold, courier: F.Courier }[name] || F.Helvetica);
  }
  const FONT_OPTS = [['helvetica', 'Helvetica (Arial)'], ['helvetica-bold', 'Helvetica negrita'], ['times', 'Times New Roman'], ['times-bold', 'Times negrita'], ['courier', 'Courier']];

  /** Imagen (File) → bytes PNG/JPG listos para pdf-lib */
  async function imageForPdf(doc, fileOrDataUrl) {
    let img;
    if (typeof fileOrDataUrl === 'string') img = await DK.loadImage(fileOrDataUrl);
    else { const [p] = await DK.normalizeImage(fileOrDataUrl); img = await DK.loadImage(URL.createObjectURL(p.blob)); }
    const c = document.createElement('canvas');
    const s = Math.min(1, 2400 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    c.width = Math.max(1, Math.round((img.naturalWidth || 600) * s));
    c.height = Math.max(1, Math.round((img.naturalHeight || 600) * s));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { embedded: await doc.embedPng(await DK.canvasBytes(c, 'image/png')), w: c.width, h: c.height };
  }
  DK.imageForPdf = imageForPdf;

  /* ---------- Rotar ---------- */
  DK.register({
    id: 'rotar', cat: 'editar', icon: 'rotar', name: 'Rotar PDF',
    desc: 'Gira una, varias o todas las páginas de tu PDF.',
    keywords: 'girar voltear orientacion', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const f = await DK.openPdfFile(ws.files[0]);
      const grid = DK.pageGrid({ pdf: f.pdf, rotate: true });
      const rotAll = (d) => { grid.items.forEach((i) => (i.rot = (i.rot + d + 360) % 360)); grid.refresh(); };
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${f.name} · usa ↻ en cada página o rota todas` }), el('div', { class: 'grp' }, [
        el('button', { class: 'btn ghost sm', html: icon('_rotl', 16) + 'Todas a la izquierda', onclick: () => rotAll(-90) }),
        el('button', { class: 'btn ghost sm', html: icon('_rot', 16) + 'Todas a la derecha', onclick: () => rotAll(90) }),
        el('button', { class: 'btn ghost sm', text: 'Restablecer', onclick: () => rotAll(0) || (grid.items.forEach((i) => (i.rot = 0)), grid.refresh()) }),
        ws.restartButton(),
      ])]), grid.el);
      ws.side.append(DK.note('La rotación se guarda en el PDF sin perder calidad.'));
      ws.setAction('Rotar PDF', async () => {
        if (!grid.items.some((i) => i.rot)) throw new Error('No has rotado ninguna página.');
        DK.progress('Guardando…');
        const doc = await DK.openPdfLib(f.bytes);
        grid.items.forEach((it) => { if (it.rot) { const p = doc.getPage(it.page - 1); p.setRotation(PDFLib.degrees((p.getRotation().angle + it.rot) % 360)); } });
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(f.name)) + '_rotado.pdf' });
      }, { icon: 'rotar' });
    },
  });

  /* ---------- Números de página ---------- */
  DK.register({
    id: 'numeros', cat: 'editar', icon: 'numeros', name: 'Insertar números de página',
    desc: 'Agrega numeración a tu PDF con la posición y el formato que prefieras.',
    keywords: 'numerar paginacion pie de pagina', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const f = await DK.openPdfFile(ws.files[0]);
      const total = f.pdf.numPages;
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${f.name} · ${total} páginas` }), ws.restartButton()]), DK.pageGrid({ pdf: f.pdf }).el);
      const pos = posGrid('bc');
      const fmt = select([['{n}', '1'], ['Página {n}', 'Página 1'], ['{n} / {t}', '1 / 10'], ['Página {n} de {t}', 'Página 1 de 10'], ['- {n} -', '- 1 -']], '{n}');
      const start = el('input', { type: 'number', value: 1, min: 0 });
      const pages = pagesField(total, 'Numerar páginas');
      const font = select(FONT_OPTS, 'helvetica');
      const size = el('input', { type: 'number', value: 11, min: 5, max: 72 });
      const color = el('input', { type: 'color', value: '#000000' });
      const margin = select([['18', 'Pequeño'], ['30', 'Normal'], ['48', 'Grande']], '30');
      const mirror = DK.checkbox('Alternar izquierda/derecha (como libro)', false);
      ws.side.append(field('Posición', pos), field('Formato', fmt), el('div', { class: 'row2' }, [field('Primer número', start), field('Tamaño', size)]), field('Fuente', font), el('div', { class: 'row2' }, [field('Color', color), field('Margen', margin)]), pages.el, mirror.wrap);
      ws.setAction('Agregar números', async () => {
        DK.progress('Numerando…');
        const doc = await DK.openPdfLib(f.bytes);
        const fnt = await standardFont(doc, font.value);
        const idx = pages.get();
        const sz = +size.value || 11, m = +margin.value;
        idx.forEach((pi, k) => {
          const page = doc.getPage(pi);
          const g = DK.pageGeom(page);
          const text = DK.winAnsi(fmt.value.replace('{n}', (+start.value || 0) + k).replace('{t}', (+start.value || 0) + idx.length - 1));
          const tw = fnt.widthOfTextAtSize(text, sz);
          let p = pos.value();
          if (mirror.input.checked && k % 2 === 1) p = p.replace('l', 'X').replace('r', 'l').replace('X', 'r');
          const col = p[1], row = p[0];
          const x = col === 'l' ? m : col === 'r' ? g.vw - m - tw : (g.vw - tw) / 2;
          const y = row === 't' ? g.vh - m - sz * 0.75 : row === 'b' ? m : (g.vh - sz * 0.75) / 2;
          DK.drawTextV(page, text, x, y, { font: fnt, size: sz, color: DK.rgb(color.value) });
        });
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(f.name)) + '_numerado.pdf', info: `${idx.length} páginas numeradas` });
      }, { icon: 'numeros' });
    },
  });

  /* ---------- Marca de agua ---------- */
  DK.register({
    id: 'marca-agua', cat: 'editar', icon: 'marca-agua', name: 'Insertar marca de agua',
    desc: 'Estampa un texto o una imagen sobre tu PDF.',
    keywords: 'sello watermark logo confidencial', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const f = await DK.openPdfFile(ws.files[0]);
      const total = f.pdf.numPages;
      const preview = DK.el('div');
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${f.name} · vista previa de la página 1` }), ws.restartButton()]), preview);
      let mode = 'texto';
      const text = el('input', { type: 'text', value: 'CONFIDENCIAL' });
      const font = select(FONT_OPTS, 'helvetica-bold');
      const size = el('input', { type: 'number', value: 60, min: 6, max: 300 });
      const color = el('input', { type: 'color', value: '#e5533d' });
      const imgInp = el('input', { type: 'file', accept: 'image/*' });
      const scale = el('input', { type: 'range', min: 5, max: 100, value: 40 });
      const opacity = el('input', { type: 'range', min: 5, max: 100, value: 30 });
      const angle = select([['0', '0°'], ['45', '45°'], ['-45', '-45°'], ['90', '90°']], '45');
      const pos = posGrid('mc');
      const mosaic = DK.checkbox('Repetir en mosaico por toda la página', false);
      const pages = pagesField(total);
      const textBox = el('div', { class: 'formlist' }, [field('Texto', text), field('Fuente', font), el('div', { class: 'row2' }, [field('Tamaño', size), field('Color', color)])]);
      const imgBox = el('div', { class: 'formlist', hidden: true }, [field('Imagen (logo, sello…)', imgInp), field('Tamaño (% del ancho)', scale)]);
      ws.side.append(DK.segmented([['texto', 'Texto'], ['imagen', 'Imagen']], mode, (v) => { mode = v; textBox.hidden = v !== 'texto'; imgBox.hidden = v !== 'imagen'; refresh(); }),
        textBox, imgBox, field('Transparencia', opacity), field('Rotación', angle), field('Posición', pos), mosaic.wrap, pages.el);

      async function apply(doc, onlyFirst) {
        const op = +opacity.value / 100;
        const a = +angle.value;
        const rad = (a * Math.PI) / 180;
        let draw;
        if (mode === 'texto') {
          const t = DK.winAnsi(text.value || ' ');
          const fnt = await standardFont(doc, font.value);
          const sz = +size.value || 60;
          const tw = fnt.widthOfTextAtSize(t, sz), th = sz * 0.72;
          draw = (page, cx, cy) => {
            const ox = cx - ((tw / 2) * Math.cos(rad) - (th / 2) * Math.sin(rad));
            const oy = cy - ((tw / 2) * Math.sin(rad) + (th / 2) * Math.cos(rad));
            DK.drawTextV(page, t, ox, oy, { font: fnt, size: sz, color: DK.rgb(color.value), opacity: op, angle: a });
          };
          draw.box = { w: tw, h: th };
        } else {
          if (!imgInp.files[0]) throw new Error('Elige una imagen para la marca de agua.');
          const im = await imageForPdf(doc, imgInp.files[0]);
          draw = (page, cx, cy, g) => {
            const w = (g.vw * +scale.value) / 100, h = (w * im.h) / im.w;
            const ox = cx - ((w / 2) * Math.cos(rad) - (h / 2) * Math.sin(rad));
            const oy = cy - ((w / 2) * Math.sin(rad) + (h / 2) * Math.cos(rad));
            DK.drawImageV(page, im.embedded, ox, oy, w, h, { opacity: op, angle: a });
          };
        }
        const idx = onlyFirst ? [0] : pages.get();
        for (const pi of idx) {
          const page = doc.getPage(pi);
          const g = DK.pageGeom(page);
          let bw, bh;
          if (draw.box) { bw = draw.box.w; bh = draw.box.h; } else { bw = (g.vw * +scale.value) / 100; bh = bw * 0.5; }
          const rbw = Math.abs(bw * Math.cos(rad)) + Math.abs(bh * Math.sin(rad));
          const rbh = Math.abs(bw * Math.sin(rad)) + Math.abs(bh * Math.cos(rad));
          if (mosaic.input.checked) {
            const sx = rbw + 40, sy = rbh + 60;
            for (let y = sy / 2; y < g.vh + sy; y += sy) for (let x = sx / 2; x < g.vw + sx; x += sx) draw(page, x, y, g);
          } else {
            const p = pos.value(), m = 24;
            const cx = p[1] === 'l' ? m + rbw / 2 : p[1] === 'r' ? g.vw - m - rbw / 2 : g.vw / 2;
            const cy = p[0] === 't' ? g.vh - m - rbh / 2 : p[0] === 'b' ? m + rbh / 2 : g.vh / 2;
            draw(page, cx, cy, g);
          }
        }
        return doc;
      }
      // Vista previa en vivo de la primera página
      let busy = false, again = false;
      async function refresh() {
        if (busy) { again = true; return; }
        busy = true;
        try {
          const src = await DK.openPdfLib(f.bytes);
          const one = await DK.copyToNew(src, [0]);
          await apply(one, true);
          const pdf = await DK.openPdfJs(await one.save());
          const c = await DK.renderPage(pdf, 1, { width: 520 });
          c.style.maxWidth = '100%';
          c.style.boxShadow = '0 2px 10px rgba(0,0,0,.2)';
          preview.innerHTML = '';
          preview.appendChild(c);
        } catch (e) { /* sin imagen aún, etc. */ }
        busy = false;
        if (again) { again = false; refresh(); }
      }
      [text, font, size, color, imgInp, scale, opacity, angle, mosaic.input].forEach((i) => i.addEventListener(i.type === 'text' || i.type === 'range' ? 'input' : 'change', () => { clearTimeout(refresh._t); refresh._t = setTimeout(refresh, 250); }));
      pos.addEventListener('click', () => setTimeout(refresh, 10));
      refresh();
      ws.setAction('Agregar marca de agua', async () => {
        DK.progress('Aplicando marca de agua…');
        const doc = await apply(await DK.openPdfLib(f.bytes));
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(f.name)) + '_marca.pdf' });
      }, { icon: 'marca-agua' });
    },
  });

  /* ---------- Recortar ---------- */
  DK.register({
    id: 'recortar', cat: 'editar', icon: 'recortar', name: 'Recortar PDF',
    desc: 'Recorta los márgenes o un área de las páginas de tu PDF.',
    keywords: 'cortar margenes area', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const f = await DK.openPdfFile(ws.files[0]);
      const crop = { x: 0.06, y: 0.06, w: 0.88, h: 0.88 };
      const box = el('div', { class: 'cropbox' });
      const viewer = DK.pageViewer({ pdf: f.pdf, onPage: () => { if (!box.parentElement) viewer.layer.appendChild(box); mv.apply(); } });
      const mv = DK.makeMovable(box, crop, { resizable: true });
      // Ajuste fino arrastrando la esquina superior izquierda
      const tl = el('span', { class: 'handle', style: { left: '-8px', top: '-8px', right: 'auto', bottom: 'auto', cursor: 'nwse-resize' } });
      box.appendChild(tl);
      let st = null;
      tl.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); st = { x: e.clientX, y: e.clientY, c: { ...crop } }; tl.setPointerCapture(e.pointerId); });
      tl.addEventListener('pointermove', (e) => {
        if (!st) return;
        const r = viewer.layer.getBoundingClientRect();
        const dx = (e.clientX - st.x) / r.width, dy = (e.clientY - st.y) / r.height;
        crop.x = Math.max(0, Math.min(st.c.x + st.c.w - 0.05, st.c.x + dx)); crop.w = st.c.x + st.c.w - crop.x;
        crop.y = Math.max(0, Math.min(st.c.y + st.c.h - 0.05, st.c.y + dy)); crop.h = st.c.y + st.c.h - crop.y;
        mv.apply();
      });
      tl.addEventListener('pointerup', () => (st = null));
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: 'Mueve el recuadro y arrastra sus esquinas para elegir el área que quieres conservar.' }), ws.restartButton()]), viewer.el);
      await viewer.show(1);
      const scope = select([['all', 'Todas las páginas'], ['one', 'Solo la página que estoy viendo']], 'all');
      ws.side.append(field('Aplicar a', scope),
        el('button', { class: 'btn ghost block', text: 'Detectar márgenes en blanco', onclick: async () => {
          const c = await DK.renderPage(f.pdf, viewer.state.page, { width: 600 });
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
          for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const o = (y * c.width + x) * 4; if (d[o] < 240 || d[o + 1] < 240 || d[o + 2] < 240) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
          if (x1 <= x0) return DK.toast('La página está en blanco.');
          const pad = 8;
          crop.x = Math.max(0, (x0 - pad) / c.width); crop.y = Math.max(0, (y0 - pad) / c.height);
          crop.w = Math.min(1 - crop.x, (x1 - x0 + 2 * pad) / c.width); crop.h = Math.min(1 - crop.y, (y1 - y0 + 2 * pad) / c.height);
          mv.apply();
        } }),
        el('button', { class: 'btn ghost block', text: 'Restablecer', onclick: () => { Object.assign(crop, { x: 0.06, y: 0.06, w: 0.88, h: 0.88 }); mv.apply(); } }),
        DK.note('El recorte se aplica en proporción a cada página.'));
      ws.setAction('Recortar PDF', async () => {
        DK.progress('Recortando…');
        const doc = await DK.openPdfLib(f.bytes);
        const idx = scope.value === 'one' ? [viewer.state.page - 1] : doc.getPageIndices();
        for (const i of idx) {
          const page = doc.getPage(i);
          const g = DK.pageGeom(page);
          const r = DK.vrect2p(g, crop.x * g.vw, (1 - crop.y - crop.h) * g.vh, crop.w * g.vw, crop.h * g.vh);
          page.setCropBox(r.x, r.y, r.width, r.height);
          page.setMediaBox(r.x, r.y, r.width, r.height);
          page.setTrimBox(r.x, r.y, r.width, r.height);
          page.setBleedBox(r.x, r.y, r.width, r.height);
          page.setArtBox(r.x, r.y, r.width, r.height);
        }
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(f.name)) + '_recortado.pdf', info: `${idx.length} página(s) recortada(s)` });
      }, { icon: 'recortar' });
    },
  });

  /* ---------- Editor de objetos sobre páginas (usado por Editar y Firmar) ---------- */
  DK.objectEditor = function ({ viewer, objects, getTool, setTool, onSelect }) {
    let active = null;
    const layer = viewer.layer;
    function pxPerPt() { return viewer.state.w / viewer.state.ptW; }
    function render() {
      layer.innerHTML = '';
      const list = objects[viewer.state.page] || [];
      // Dibujos a mano: un SVG debajo del resto
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 1000 1000');
      svg.setAttribute('preserveAspectRatio', 'none');
      Object.assign(svg.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' });
      layer.appendChild(svg);
      for (const o of list) {
        if (o.type === 'draw') {
          const p = document.createElementNS(svgNS, 'polyline');
          p.setAttribute('points', o.points.map(([x, y]) => `${x * 1000},${y * 1000}`).join(' '));
          p.setAttribute('fill', 'none');
          p.setAttribute('stroke', o.color);
          p.setAttribute('stroke-width', (o.stroke * pxPerPt() * 1000) / viewer.state.w);
          p.setAttribute('stroke-linecap', 'round');
          p.setAttribute('stroke-linejoin', 'round');
          p.setAttribute('vector-effect', 'non-scaling-stroke');
          p.style.strokeWidth = o.stroke * pxPerPt() + 'px';
          svg.appendChild(p);
          continue;
        }
        const e = el('div', { class: 'obj ' + o.type + (o === active ? ' active' : '') });
        if (o.type === 'text') {
          o.autoW = true;
          const t = el('div', { class: 'txt', contenteditable: 'true', spellcheck: 'false', text: o.text });
          Object.assign(t.style, { fontSize: o.size * pxPerPt() + 'px', color: o.color, fontFamily: /times/.test(o.font) ? 'Times New Roman, serif' : /courier/.test(o.font) ? 'Courier New, monospace' : 'Helvetica, Arial, sans-serif', fontWeight: /bold/.test(o.font) ? '700' : '400' });
          t.addEventListener('input', () => { o.text = t.innerText; });
          t.addEventListener('focus', () => select(o, e));
          e.appendChild(t);
        } else if (o.type === 'image') {
          e.appendChild(el('img', { src: o.src, alt: '' }));
        } else if (o.type === 'rect') {
          e.style.color = o.color;
          e.style.borderWidth = Math.max(1, o.stroke * pxPerPt()) + 'px';
        } else if (o.type === 'hl') {
          e.style.background = hexA(o.color, 0.4);
        } else if (o.type === 'redact') {
          // negro sólido
        }
        e.appendChild(el('button', { class: 'del no-drag', html: DK.icon('_x', 14), title: 'Eliminar', onclick: (ev) => { ev.stopPropagation(); remove(o); } }));
        layer.appendChild(e);
        DK.makeMovable(e, o, { resizable: o.type !== 'text', keepRatio: o.type === 'image', onSelect: () => select(o, e) });
      }
    }
    function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
    function select(o, e) {
      active = o;
      DK.$$('.obj', layer).forEach((x) => x.classList.remove('active'));
      e && e.classList.add('active');
      onSelect && onSelect(o);
    }
    function remove(o) {
      const list = objects[viewer.state.page];
      list.splice(list.indexOf(o), 1);
      if (active === o) active = null;
      render();
    }
    function add(o, page = viewer.state.page) {
      (objects[page] ||= []).push(o);
      active = o;
      render();
      if (o.type === 'text') {
        const t = layer.querySelector('.obj.active .txt');
        if (t) { t.focus(); const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      }
    }
    // Interacciones según herramienta
    let drawing = null;
    layer.addEventListener('pointerdown', (e) => {
      if (e.target !== layer && !(e.target.tagName === 'svg')) return;
      const tool = getTool();
      const r = layer.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (tool === 'select') { active = null; DK.$$('.obj', layer).forEach((x) => x.classList.remove('active')); onSelect && onSelect(null); return; }
      if (tool === 'draw') {
        const st = DK.$('#dkStroke'), co = DK.$('#dkColor');
        drawing = { type: 'draw', points: [[x, y]], color: co ? co.value : '#1a3cff', stroke: st ? +st.value : 2 };
        (objects[viewer.state.page] ||= []).push(drawing);
        layer.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
    });
    layer.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const r = layer.getBoundingClientRect();
      drawing.points.push([Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]);
      if (drawing.points.length % 3 === 0) render();
    });
    const endDraw = () => { if (drawing) { if (drawing.points.length < 2) drawing.points.push(drawing.points[0]); drawing = null; render(); } };
    layer.addEventListener('pointerup', endDraw);
    layer.addEventListener('pointercancel', endDraw);
    return { render, add, remove, get active() { return active; }, pxPerPt, undo() { const l = objects[viewer.state.page]; if (l && l.length) { l.pop(); render(); } } };
  };

  /** Aplica objetos (texto, imagen, rect, resaltado, dibujo, censura) a un documento pdf-lib */
  DK.applyObjects = async function (doc, objects) {
    const fonts = {};
    const getFont = async (n) => (fonts[n] ||= await standardFont(doc, n));
    const imgCache = {};
    for (const [pageNo, list] of Object.entries(objects)) {
      if (!list || !list.length) continue;
      const page = doc.getPage(+pageNo - 1);
      const g = DK.pageGeom(page);
      const X = (fx) => fx * g.vw, Y = (fy) => (1 - fy) * g.vh;
      for (const o of list) {
        if (o.type === 'text') {
          const fnt = await getFont(o.font || 'helvetica');
          const lines = String(o.text || '').replace(/\r/g, '').split('\n');
          lines.forEach((ln, i) => {
            const t = DK.winAnsi(ln);
            if (!t.trim()) return;
            DK.drawTextV(page, t, X(o.x) + 1, Y(o.y) - o.size * (0.9 + 1.15 * i), { font: fnt, size: o.size, color: DK.rgb(o.color) });
          });
        } else if (o.type === 'image') {
          const im = (imgCache[o.src] ||= await imageForPdf(doc, o.src));
          DK.drawImageV(page, im.embedded, X(o.x), Y(o.y + o.h), o.w * g.vw, o.h * g.vh);
        } else if (o.type === 'rect') {
          DK.drawRectV(page, X(o.x), Y(o.y + o.h), o.w * g.vw, o.h * g.vh, { borderColor: DK.rgb(o.color), borderWidth: o.stroke || 2 });
        } else if (o.type === 'hl') {
          DK.drawRectV(page, X(o.x), Y(o.y + o.h), o.w * g.vw, o.h * g.vh, { color: DK.rgb(o.color), opacity: 0.4 });
        } else if (o.type === 'redact') {
          DK.drawRectV(page, X(o.x), Y(o.y + o.h), o.w * g.vw, o.h * g.vh, { color: PDFLib.rgb(0, 0, 0) });
        } else if (o.type === 'draw') {
          for (let i = 1; i < o.points.length; i++) {
            const [x1, y1] = o.points[i - 1], [x2, y2] = o.points[i];
            DK.drawLineV(page, X(x1), Y(y1), X(x2), Y(y2), { thickness: o.stroke, color: DK.rgb(o.color), lineCap: PDFLib.LineCapStyle.Round });
          }
        }
      }
    }
    return doc;
  };

  /* ---------- Editar PDF ---------- */
  DK.register({
    id: 'editar', cat: 'editar', icon: 'editar', name: 'Editar PDF',
    desc: 'Agrega texto, imágenes, formas, resaltados y dibujos a tu PDF.',
    keywords: 'escribir anotar texto dibujar resaltar', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    sideTitle: 'Herramientas',
    async start(ws) {
      const f = await DK.openPdfFile(ws.files[0]);
      const objects = {};
      let tool = 'select';
      const viewer = DK.pageViewer({ pdf: f.pdf, onPage: () => ed.render() });
      const imgInp = el('input', { type: 'file', accept: 'image/*,.heic,.heif', hidden: true });
      const color = el('input', { type: 'color', value: '#1a3cff', id: 'dkColor' });
      const size = el('input', { type: 'number', value: 14, min: 4, max: 200 });
      const stroke = el('input', { type: 'number', value: 2, min: 0.5, max: 30, step: 0.5, id: 'dkStroke' });
      const font = select(FONT_OPTS, 'helvetica');
      const TOOLS = [['select', '_grip', 'Mover'], ['text', '_type', 'Texto'], ['image', '_img', 'Imagen'], ['rect', '_square', 'Rectángulo'], ['hl', '_hl', 'Resaltar'], ['draw', '_draw', 'Dibujar']];
      const toolBox = el('div', { class: 'edit-tools' });
      const setTool = (t) => {
        tool = t;
        DK.$$('button', toolBox).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
        viewer.layer.classList.toggle('crosshair', t !== 'select');
        if (t === 'image') imgInp.click();
      };
      for (const [t, ic, label] of TOOLS) toolBox.appendChild(el('button', { 'data-t': t, html: DK.icon(ic, 20) + label, onclick: () => setTool(t) }));
      const ed = DK.objectEditor({ viewer, objects, getTool: () => tool, onSelect: (o) => {
        if (!o) return;
        if (o.color) color.value = o.color;
        if (o.size) size.value = o.size;
        if (o.font) font.value = o.font;
      } });
      // Clic para agregar texto
      viewer.layer.addEventListener('click', (e) => {
        if (tool !== 'text' || e.target !== viewer.layer) return;
        const r = viewer.layer.getBoundingClientRect();
        ed.add({ type: 'text', text: 'Escribe aquí', x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, w: 0.2, size: +size.value || 14, color: color.value, font: font.value });
        setTool('select');
      });
      DK.rectDrawer(viewer.layer, (r) => {
        if (tool === 'rect') ed.add({ type: 'rect', ...r, color: color.value, stroke: +stroke.value || 2 });
        else if (tool === 'hl') ed.add({ type: 'hl', ...r, color: color.value === '#1a3cff' ? '#ffe600' : color.value });
      }, () => ['rect', 'hl'].includes(tool));
      imgInp.addEventListener('change', async () => {
        const file = imgInp.files[0];
        imgInp.value = '';
        setTool('select');
        if (!file) return;
        const [p] = await DK.normalizeImage(file);
        const url = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(p.blob); });
        const img = await DK.loadImage(url);
        const w = 0.35, h = (w * viewer.state.w * img.naturalHeight) / img.naturalWidth / viewer.state.h;
        ed.add({ type: 'image', src: url, x: 0.3, y: 0.3, w, h: Math.min(h, 0.9) });
      });
      // Cambios de estilo sobre el objeto activo
      const applyStyle = () => { const o = ed.active; if (!o) return; if ('color' in o) o.color = color.value; if (o.type === 'text') { o.size = +size.value || o.size; o.font = font.value; } if (o.type === 'rect') o.stroke = +stroke.value; ed.render(); };
      [color, size, font, stroke].forEach((i) => i.addEventListener('change', applyStyle));

      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: f.name }), el('div', { class: 'grp' }, [el('button', { class: 'btn ghost sm', html: DK.icon('_rotl', 16) + 'Deshacer', onclick: () => ed.undo() }), ws.restartButton()])]), viewer.el, imgInp);
      ws.side.append(toolBox, el('div', { class: 'row2' }, [field('Color', color), field('Grosor', stroke)]), el('div', { class: 'row2' }, [field('Tamaño texto', size), field('Fuente', font)]),
        DK.note('Texto: elige "Texto" y toca la página donde quieres escribir. Arrastra cualquier elemento para moverlo; la esquina inferior cambia su tamaño.'));
      setTool('select');
      await viewer.show(1);
      ws.setAction('Guardar cambios', async () => {
        if (!Object.values(objects).some((l) => l && l.length)) throw new Error('No has agregado nada todavía.');
        DK.progress('Guardando…');
        const doc = await DK.applyObjects(await DK.openPdfLib(f.bytes), objects);
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(f.name)) + '_editado.pdf' });
      }, { icon: 'editar' });
    },
  });

  /* ---------- Formularios PDF ---------- */
  DK.register({
    id: 'formularios', cat: 'editar', icon: 'formularios', name: 'Formularios PDF',
    desc: 'Rellena formularios PDF o crea campos rellenables nuevos.',
    keywords: 'llenar campos rellenar formulario', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const f = await DK.openPdfFile(ws.files[0]);
      const doc0 = await DK.openPdfLib(f.bytes);
      const form0 = doc0.getForm();
      const L = PDFLib;
      const typeOf = (x) => (x instanceof L.PDFTextField ? 'text' : x instanceof L.PDFCheckBox ? 'check' : x instanceof L.PDFDropdown || x instanceof L.PDFOptionList ? 'list' : x instanceof L.PDFRadioGroup ? 'radio' : 'other');
      const fields = form0.getFields().filter((x) => typeOf(x) !== 'other');
      const values = {};
      const fillBox = el('div', { class: 'formlist' });
      for (const fld of fields) {
        const name = fld.getName();
        const type = typeOf(fld);
        let input;
        try {
          if (type === 'text') {
            const multi = fld.isMultiline();
            input = el(multi ? 'textarea' : 'input', { type: 'text', class: 'inp', value: multi ? undefined : fld.getText() || '' });
            if (multi) input.value = fld.getText() || '';
            input.oninput = () => (values[name] = input.value);
          } else if (type === 'check') {
            const cb = DK.checkbox('Marcado', fld.isChecked());
            cb.input.onchange = () => (values[name] = cb.input.checked);
            input = cb.wrap;
          } else if (type === 'list') {
            const sel = fld.getSelected()[0] || '';
            input = select([['', '—'], ...fld.getOptions().map((o) => [o, o])], sel, { class: 'inp' });
            input.onchange = () => (values[name] = input.value);
          } else if (type === 'radio') {
            input = select([['', '—'], ...fld.getOptions().map((o) => [o, o])], fld.getSelected() || '', { class: 'inp' });
            input.onchange = () => (values[name] = input.value);
          } else continue;
        } catch { continue; }
        fillBox.appendChild(field(name, input));
      }
      // Creación de campos nuevos
      const created = {};
      let newType = 'text';
      const viewer = DK.pageViewer({ pdf: f.pdf, onPage: () => drawCreated() });
      function drawCreated() {
        viewer.layer.innerHTML = '';
        for (const c of created[viewer.state.page] || []) {
          const e = el('div', { class: 'obj rect', style: { color: '#3d7be5', background: 'rgba(61,123,229,.12)' } }, [el('span', { class: 'small', text: c.name, style: { position: 'absolute', top: '-18px', left: 0, color: '#3d7be5', whiteSpace: 'nowrap' } }),
            el('button', { class: 'del no-drag', html: DK.icon('_x', 14), onclick: (ev) => { ev.stopPropagation(); created[viewer.state.page].splice(created[viewer.state.page].indexOf(c), 1); drawCreated(); } })]);
          viewer.layer.appendChild(e);
          DK.makeMovable(e, c, { onSelect: () => { DK.$$('.obj', viewer.layer).forEach((x) => x.classList.remove('active')); e.classList.add('active'); } });
        }
      }
      let counter = 1;
      DK.rectDrawer(viewer.layer, (r) => {
        (created[viewer.state.page] ||= []).push({ ...r, type: newType, name: `${newType === 'check' ? 'casilla' : 'campo'}_${counter++}` });
        drawCreated();
      });
      viewer.layer.classList.add('crosshair');

      const tabsWrap = el('div', { class: 'tabs' });
      const fillPanel = el('div', {}, [fields.length ? fillBox : DK.note('Este PDF no tiene campos de formulario. Usa la pestaña "Crear campos" para agregarlos.')]);
      const createPanel = el('div', { hidden: true }, [DK.note('Elige el tipo de campo y dibuja un recuadro sobre la página donde debe ir.'), el('div', { style: { height: '10px' } }), viewer.el]);
      const tab = (id, label) => el('button', { class: id === 'fill' ? 'on' : '', text: label, onclick: async (e) => {
        DK.$$('button', tabsWrap).forEach((b) => b.classList.remove('on'));
        e.currentTarget.classList.add('on');
        fillPanel.hidden = id !== 'fill';
        createPanel.hidden = id !== 'create';
        typeField.hidden = id !== 'create';
        if (id === 'create' && !viewer.state.w) await viewer.show(1);
      } });
      tabsWrap.append(tab('fill', `Rellenar (${fields.length} campos)`), tab('create', 'Crear campos'));
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: f.name }), ws.restartButton()]), tabsWrap, fillPanel, createPanel);
      const typeField = field('Tipo de campo nuevo', DK.segmented([['text', 'Texto'], ['multiline', 'Texto largo'], ['check', 'Casilla']], newType, (v) => (newType = v)));
      typeField.hidden = true;
      const flatten = DK.checkbox('Aplanar (el formulario ya no se podrá editar)', false);
      ws.side.append(typeField, flatten.wrap);
      if (!fields.length) setTimeout(() => tabsWrap.children[1].click(), 0);
      ws.setAction('Guardar formulario', async () => {
        DK.progress('Guardando…');
        const doc = await DK.openPdfLib(f.bytes);
        const form = doc.getForm();
        const helv = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
        for (const [name, v] of Object.entries(values)) {
          const fld = form.getField(name);
          const type = typeOf(fld);
          try {
            if (type === 'text') fld.setText(DK.winAnsi(v));
            else if (type === 'check') v ? fld.check() : fld.uncheck();
            else if (type === 'list') v ? fld.select(v) : fld.clear();
            else if (type === 'radio' && v) fld.select(v);
          } catch (e) { console.warn(name, e); }
        }
        let n = 0;
        for (const [pageNo, list] of Object.entries(created)) {
          const page = doc.getPage(+pageNo - 1);
          const g = DK.pageGeom(page);
          for (const c of list) {
            const r = DK.vrect2p(g, c.x * g.vw, (1 - c.y - c.h) * g.vh, c.w * g.vw, c.h * g.vh);
            let name = c.name, k = 2;
            while (form.getFieldMaybe(name)) name = c.name + '_' + k++;
            if (c.type === 'check') form.createCheckBox(name).addToPage(page, { ...r, borderWidth: 1 });
            else {
              const tf = form.createTextField(name);
              if (c.type === 'multiline') tf.enableMultiline();
              tf.addToPage(page, { ...r, font: helv, borderWidth: 1 });
            }
            n++;
          }
        }
        try { form.updateFieldAppearances(helv); } catch {}
        if (flatten.input.checked) form.flatten();
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(f.name)) + '_formulario.pdf', info: n ? `${n} campo(s) nuevo(s)` : '' });
      }, { icon: 'formularios' });
    },
  });
})();
