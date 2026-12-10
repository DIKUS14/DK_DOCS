/* DKDOCS — utilidades compartidas por todas las herramientas.
   Todo se procesa en el navegador: ningún archivo sale del dispositivo. */
'use strict';

const DK = (window.DK = {
  tools: [],
  categories: [
    { id: 'organizar', name: 'Organizar PDF', color: '#e5533d' },
    { id: 'optimizar', name: 'Optimizar PDF', color: '#5fa84a' },
    { id: 'a-pdf', name: 'Convertir a PDF', color: '#e0a106' },
    { id: 'desde-pdf', name: 'Convertir desde PDF', color: '#3d7be5' },
    { id: 'editar', name: 'Editar PDF', color: '#a8578f' },
    { id: 'seguridad', name: 'Seguridad de PDF', color: '#3f6fa8' },
    { id: 'inteligente', name: 'PDF inteligente', color: '#7650e0' },
    { id: 'utilidades', name: 'Utilidades', color: '#0f9d8a' },
    { id: 'codigo', name: 'Texto y código', color: '#0e8f86' },
  ],
  register(tool) { this.tools.push(tool); },
});

/* ---------------- DOM ---------------- */
DK.$ = (s, root = document) => root.querySelector(s);
DK.$$ = (s, root = document) => Array.from(root.querySelectorAll(s));

/** Crea un elemento: DK.el('div', {class:'x', onclick: fn}, [hijos o texto]) */
DK.el = function (tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return e;
};

DK.icon = (name, size = 20) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(window.DK_ICONS || {})[name] || ''}</svg>`;

DK.iconEl = (name, size) => DK.el('span', { class: 'ico', html: DK.icon(name, size) });

/* ---------------- Mensajes y progreso ---------------- */
DK.toast = function (msg, ms = 4000) {
  const t = DK.$('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(DK.toast._t);
  DK.toast._t = setTimeout(() => (t.hidden = true), ms);
};
DK.progress = function (text, pct) {
  DK.$('#overlay').hidden = false;
  DK.$('#progressText').textContent = text || 'Procesando…';
  const bar = DK.$('#progressBar');
  bar.parentElement.hidden = pct === undefined || pct === null;
  bar.style.width = Math.max(0, Math.min(100, pct || 0)) + '%';
};
DK.hideProgress = () => (DK.$('#overlay').hidden = true);
DK.tick = () => new Promise((r) => setTimeout(r, 0));

/** Ejecuta una tarea mostrando errores de forma amigable */
DK.guard = async function (fn) {
  try {
    return await fn();
  } catch (err) {
    console.error(err);
    DK.hideProgress();
    DK.toast(DK.friendlyError(err), 7000);
    return undefined;
  } finally {
    DK.hideProgress();
  }
};
DK.friendlyError = function (err) {
  const m = String((err && err.message) || err);
  if (/encrypted|password/i.test(m)) return 'Este PDF está protegido con contraseña. Usa primero "Desbloquear PDF".';
  if (/Invalid PDF|No PDF header|parse|Failed to parse/i.test(m)) return 'El archivo no parece un PDF válido o está dañado. Prueba con "Reparar PDF".';
  return 'Ocurrió un error: ' + m;
};

/* ---------------- Carga de librerías bajo demanda ---------------- */
const LIBS = {
  pdfjs: ['libs/pdfjs/pdf.min.js'],
  pdflib: ['libs/pdf-lib.min.js'],
  jspdf: ['libs/jspdf.umd.min.js'],
  jszip: ['libs/jszip.min.js'],
  heic: ['libs/heic2any.min.js'],
  tiff: ['libs/pako_inflate.min.js', 'libs/UTIF.js'],
  mammoth: ['libs/mammoth.browser.min.js'],
  xlsx: ['libs/xlsx.full.min.js'],
  html2canvas: ['libs/html2canvas.min.js'],
  pptx: ['libs/jszip.min.js', 'libs/pptxgen.min.js'],
  tesseract: ['libs/tesseract/tesseract.min.js'],
  qr: ['libs/qr-code-styling.js', 'libs/jsQR.js'],
};
const loaded = {};
function loadScript(src) {
  return (loaded[src] ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('No se pudo cargar ' + src));
    document.head.appendChild(s);
  }));
}
DK.load = async function (...names) {
  for (const n of names) for (const src of LIBS[n]) await loadScript(src);
  if (names.includes('pdfjs') && window.pdfjsLib && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'libs/pdfjs/pdf.worker.min.js';
  }
};

/* ---------------- Archivos ---------------- */
DK.readBytes = async (file) => new Uint8Array(await file.arrayBuffer());
DK.baseName = (name) => String(name || 'archivo').replace(/\.[a-z0-9]{1,5}$/i, '');
DK.safeName = (name) => String(name || 'archivo').replace(/[\\/:*?"<>|#%&{}$!'@+`=]+/g, '_').trim() || 'archivo';
DK.formatBytes = function (n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
  return (n / 1024 / 1024).toFixed(2) + ' MB';
};
DK.isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
DK.pdfBlob = (bytes) => new Blob([bytes], { type: 'application/pdf' });

DK.download = function (blob, name) {
  const url = URL.createObjectURL(blob);
  const a = DK.el('a', { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

/** Empaqueta varios archivos [{name, data}] en un zip */
DK.zip = async function (files) {
  await DK.load('jszip');
  const zip = new JSZip();
  const used = new Set();
  for (const f of files) {
    let n = f.name;
    let k = 2;
    while (used.has(n)) n = f.name.replace(/(\.[^.]+)$/, ` (${k++})$1`);
    used.add(n);
    zip.file(n, f.data);
  }
  return zip.generateAsync({ type: 'blob' });
};

/** Si hay un solo archivo lo entrega tal cual, si hay varios los comprime en zip */
DK.packResult = async function (files, zipName) {
  if (files.length === 1) {
    const f = files[0];
    return { blob: f.data instanceof Blob ? f.data : new Blob([f.data], { type: f.type || 'application/octet-stream' }), name: f.name };
  }
  return { blob: await DK.zip(files), name: zipName + '.zip' };
};

/* ---------------- Rangos de páginas ---------------- */
/** "1-3, 5, 8-" → [0,1,2,4,7,...] (índices base 0) */
DK.parseRanges = function (text, total) {
  const out = [];
  const parts = String(text || '').split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
  for (const p of parts) {
    const m = p.match(/^(\d*)\s*-\s*(\d*)$/);
    if (m) {
      let a = m[1] ? parseInt(m[1], 10) : 1;
      let b = m[2] ? parseInt(m[2], 10) : total;
      if (a > b) [a, b] = [b, a];
      for (let i = Math.max(1, a); i <= Math.min(total, b); i++) out.push(i - 1);
    } else if (/^\d+$/.test(p)) {
      const n = parseInt(p, 10);
      if (n >= 1 && n <= total) out.push(n - 1);
    } else {
      throw new Error(`No entiendo el rango "${p}". Usa algo como 1-3, 5, 8-10`);
    }
  }
  return out;
};
DK.rangesToText = function (indices) {
  const s = [...new Set(indices)].sort((a, b) => a - b).map((i) => i + 1);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`);
    i = j;
  }
  return out.join(', ');
};

/* ---------------- PDF (pdf.js para ver, pdf-lib para modificar) ---------------- */
/** Abre un PDF con pdf.js; si tiene contraseña la pide */
DK.openPdfJs = async function (bytes, password) {
  await DK.load('pdfjs');
  const task = pdfjsLib.getDocument({ data: bytes.slice(0), password, isEvalSupported: false });
  return task.promise;
};

/** Abre con pdf-lib; avisa si está cifrado */
DK.openPdfLib = async function (bytes, opts = {}) {
  await DK.load('pdflib');
  return PDFLib.PDFDocument.load(bytes, { updateMetadata: false, ...opts });
};

/** Renderiza una página de pdf.js en un canvas */
DK.renderPage = async function (pdf, pageNumber, { scale, width, rotation = 0, background = '#ffffff' } = {}) {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
  const s = scale || (width ? width / base.width : 1);
  const vp = page.getViewport({ scale: s, rotation: (page.rotate + rotation) % 360 });
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(vp.width));
  c.height = Math.max(1, Math.floor(vp.height));
  const ctx = c.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  return c;
};

DK.canvasToBlob = (canvas, type = 'image/jpeg', q = 0.9) => new Promise((r) => canvas.toBlob(r, type, q));
DK.canvasBytes = async (canvas, type = 'image/jpeg', q = 0.9) => new Uint8Array(await (await DK.canvasToBlob(canvas, type, q)).arrayBuffer());

/** Copia páginas a un PDF nuevo (sirve para unir, extraer, reordenar) */
DK.copyToNew = async function (src, indices) {
  const out = await PDFLib.PDFDocument.create();
  const pages = await out.copyPages(src, indices);
  pages.forEach((p) => out.addPage(p));
  return out;
};

DK.savePdf = async (doc) => doc.save({ useObjectStreams: true });

/* Geometría visual de una página (tiene en cuenta /Rotate y CropBox).
   Coordenadas "visuales": como se ve la página, origen abajo-izquierda, en puntos. */
DK.pageGeom = function (page) {
  const cb = page.getCropBox();
  const rot = (((page.getRotation().angle || 0) % 360) + 360) % 360;
  return { cb, rot, vw: rot % 180 ? cb.height : cb.width, vh: rot % 180 ? cb.width : cb.height };
};
/** Convierte un punto visual a coordenadas reales del PDF */
DK.v2p = function (g, vx, vy) {
  const { cb, rot } = g;
  const W = cb.width, H = cb.height;
  let x, y;
  if (rot === 90) { x = W - vy; y = vx; }
  else if (rot === 180) { x = W - vx; y = H - vy; }
  else if (rot === 270) { x = vy; y = H - vx; }
  else { x = vx; y = vy; }
  return { x: cb.x + x, y: cb.y + y };
};
/** Rectángulo visual → rectángulo PDF alineado (para campos y recortes) */
DK.vrect2p = function (g, vx, vy, w, h) {
  const a = DK.v2p(g, vx, vy), b = DK.v2p(g, vx + w, vy + h);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
};
DK.deg = (d) => PDFLib.degrees(d);

/** Dibuja texto en coordenadas visuales, derecho aunque la página esté rotada.
    angle: rotación adicional (grados, antihorario) alrededor del punto. */
DK.drawTextV = function (page, text, vx, vy, { font, size, color, opacity = 1, angle = 0 }) {
  const g = DK.pageGeom(page);
  const p = DK.v2p(g, vx, vy);
  page.drawText(text, { x: p.x, y: p.y, size, font, color, opacity, rotate: DK.deg(g.rot + angle) });
};
DK.drawImageV = function (page, img, vx, vy, w, h, { opacity = 1, angle = 0 } = {}) {
  const g = DK.pageGeom(page);
  const p = DK.v2p(g, vx, vy);
  page.drawImage(img, { x: p.x, y: p.y, width: w, height: h, opacity, rotate: DK.deg(g.rot + angle) });
};
DK.drawRectV = function (page, vx, vy, w, h, opts = {}) {
  const g = DK.pageGeom(page);
  const p = DK.v2p(g, vx, vy);
  page.drawRectangle({ x: p.x, y: p.y, width: w, height: h, rotate: DK.deg(g.rot), ...opts });
};
DK.drawLineV = function (page, x1, y1, x2, y2, opts = {}) {
  const g = DK.pageGeom(page);
  page.drawLine({ start: DK.v2p(g, x1, y1), end: DK.v2p(g, x2, y2), ...opts });
};

/** Color hex → rgb de pdf-lib */
DK.rgb = function (hex) {
  const h = String(hex || '#000000').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** Las fuentes estándar de PDF solo admiten caracteres latinos (WinAnsi). Reemplaza el resto. */
DK.winAnsi = function (text) {
  const map = { '“': '"', '”': '"', '‘': "'", '’': "'", '–': '-', '—': '-', '…': '...', '•': '-', ' ': ' ' };
  return String(text).replace(/[^\x20-\x7e\xa0-\xff€]/g, (c) => map[c] ?? (c === '\t' ? '    ' : '?'));
};

/* ---------------- Extracción de texto con estructura ---------------- */
/** Devuelve líneas de texto por página: [{y, x, text, size, bold}] (y medida desde arriba) */
DK.extractLines = async function (pdf, pageNumber) {
  const page = await pdf.getPage(pageNumber);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  let fontNames = {};
  try {
    await page.getOperatorList();
    for (const it of tc.items) {
      if (it.fontName && !(it.fontName in fontNames)) {
        try { fontNames[it.fontName] = page.commonObjs.get(it.fontName)?.name || ''; } catch { fontNames[it.fontName] = ''; }
      }
    }
  } catch { fontNames = {}; }

  const items = tc.items
    .filter((it) => it.str !== undefined && (it.str.trim() || it.hasEOL))
    .map((it) => {
      const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
      const size = Math.hypot(it.transform[2], it.transform[3]) || 10;
      const fname = fontNames[it.fontName] || tc.styles[it.fontName]?.fontFamily || '';
      return { str: it.str, x, y, w: it.width, size, bold: /bold|black|heavy|semibold/i.test(fname), italic: /italic|oblique/i.test(fname) };
    })
    .filter((it) => it.str.trim());

  items.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const it of items) {
    const line = lines.find((l) => Math.abs(l.y - it.y) < Math.max(2, Math.min(l.size, it.size) * 0.5));
    if (line) line.items.push(it);
    else lines.push({ y: it.y, size: it.size, items: [it] });
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    let text = '';
    let prevEnd = null;
    for (const it of l.items) {
      if (prevEnd !== null) {
        const gap = it.x - prevEnd;
        if (gap > it.size * 0.15 && !text.endsWith(' ') && !it.str.startsWith(' ')) text += gap > it.size * 2.5 ? '\t' : ' ';
      }
      text += it.str;
      prevEnd = it.x + it.w;
    }
    l.text = text.replace(/ {2,}/g, ' ').trim();
    l.x = l.items[0].x;
    const textItems = l.items.filter((i) => !/^[•·▪◦■□●○\-–*]$/.test(i.str.trim()));
    l.size = Math.max(...(textItems.length ? textItems : l.items).map((i) => i.size));
    const boldChars = l.items.filter((i) => i.bold).reduce((s, i) => s + i.str.length, 0);
    l.bold = boldChars > l.text.length * 0.6;
    l.right = Math.max(...l.items.map((i) => i.x + i.w));
  }
  page.cleanup();
  return { width: vp.width, height: vp.height, lines: lines.filter((l) => l.text).sort((a, b) => a.y - b.y), items };
};

const BULLET = /^([•·▪◦■□●○\-–*]|\d{1,3}[.)]|[a-zA-Z][.)])\s+/;
/** Agrupa líneas en párrafos: [{text, size, bold, list}] */
DK.linesToParagraphs = function (lines) {
  const paras = [];
  let cur = null;
  let prev = null;
  const rights = lines.map((l) => l.right || 0).sort((a, b) => a - b);
  const pageRight = rights[Math.floor(rights.length * 0.9)] || 0;
  for (const l of lines) {
    const gap = prev ? l.y - prev.y : 0;
    const isBullet = BULLET.test(l.text);
    const sameStyle = cur && Math.abs(l.size - cur.size) < 1 && l.bold === cur.bold;
    // Una línea que termina mucho antes del margen derecho cierra el párrafo
    const prevEndedShort = prev && pageRight && prev.right < pageRight - Math.min(prev.size * 6, 60);
    const continues = cur && sameStyle && !isBullet && !prevEndedShort && gap > 0 && gap < l.size * 1.75;
    if (continues) {
      cur.text = cur.text.endsWith('-') && /[a-záéíóúñ]$/i.test(cur.text.slice(-2, -1))
        ? cur.text.slice(0, -1) + l.text
        : cur.text + ' ' + l.text;
    } else {
      cur = { text: l.text, size: l.size, bold: l.bold, list: isBullet };
      paras.push(cur);
    }
    prev = l;
  }
  return paras;
};

/** Tamaño de letra más común (el del texto normal) */
DK.bodySize = function (paras) {
  const count = {};
  for (const p of paras) {
    const k = Math.round(p.size);
    count[k] = (count[k] || 0) + p.text.length;
  }
  return Number(Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || 11);
};

/* ---------------- Imágenes ---------------- */
DK.loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Imagen no válida o formato no soportado por este navegador'));
  img.src = src;
});

DK.imageKind = function (file) {
  const n = file.name.toLowerCase();
  const t = (file.type || '').toLowerCase();
  if (/\.(heic|heif)$/.test(n) || t.includes('heic') || t.includes('heif')) return 'heic';
  if (/\.(tif|tiff)$/.test(n) || t.includes('tiff')) return 'tiff';
  if (t.startsWith('image/') || /\.(jpe?g|jfif|pjpeg|png|apng|webp|gif|bmp|svg|avif|ico)$/.test(n)) return 'img';
  return null;
};

/** Convierte cualquier imagen (incluye HEIC y TIFF de varias páginas) a [{name, blob}] */
DK.normalizeImage = async function (file) {
  const kind = DK.imageKind(file);
  const base = DK.baseName(file.name);
  if (kind === 'heic') {
    await DK.load('heic');
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.95 });
    const arr = Array.isArray(out) ? out : [out];
    return arr.map((blob, i) => ({ name: arr.length > 1 ? `${base} (${i + 1})` : base, blob }));
  }
  if (kind === 'tiff') {
    await DK.load('tiff');
    const buf = await file.arrayBuffer();
    const ifds = UTIF.decode(buf);
    const pages = [];
    for (const ifd of ifds) {
      UTIF.decodeImage(buf, ifd);
      if (!ifd.width || !ifd.height) continue;
      const rgba = UTIF.toRGBA8(ifd);
      const c = document.createElement('canvas');
      c.width = ifd.width;
      c.height = ifd.height;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer), ifd.width, ifd.height), 0, 0);
      pages.push(await DK.canvasToBlob(c, 'image/png'));
    }
    return pages.map((blob, i) => ({ name: pages.length > 1 ? `${base} (pág. ${i + 1})` : base, blob }));
  }
  if (kind === 'img') return [{ name: base, blob: file }];
  throw new Error(`"${file.name}" no es una imagen compatible`);
};

/** Dibuja una imagen en canvas con rotación y fondo blanco, limitando su tamaño */
DK.imageToCanvas = function (img, { rot = 0, maxDim = 4000, filter = '' } = {}) {
  const w0 = img.naturalWidth || img.width || 1024, h0 = img.naturalHeight || img.height || 1024;
  const s = Math.min(1, maxDim / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s));
  const r = ((rot % 360) + 360) % 360;
  const c = document.createElement('canvas');
  c.width = r % 180 ? h : w;
  c.height = r % 180 ? w : h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((r * Math.PI) / 180);
  if (filter) ctx.filter = filter;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return c;
};

DK.PAGE_SIZES = { a4: [595.28, 841.89], carta: [612, 792], oficio: [612, 935.43], legal: [612, 1008], a3: [841.89, 1190.55], a5: [419.53, 595.28] };

/** Crea un PDF a partir de canvases: opts {size:'a4'|'fit', orient:'auto'|'v'|'h', margin(pt), fit:'contain'|'cover', quality} */
DK.canvasesToPdf = async function (getCanvas, count, opts = {}) {
  await DK.load('pdflib');
  const doc = await PDFLib.PDFDocument.create();
  const o = { size: 'a4', orient: 'auto', margin: 28, fit: 'contain', quality: 0.88, ...opts };
  for (let i = 0; i < count; i++) {
    if (opts.onProgress) opts.onProgress(i, count);
    await DK.tick();
    let canvas = await getCanvas(i);
    const cw = canvas.width, ch = canvas.height;
    let pw, ph, m = o.margin;
    if (o.size === 'fit') {
      const k = o.fitScale || 0.75; // px → pt (96 dpi)
      pw = cw * k + 2 * m; ph = ch * k + 2 * m;
      const f = Math.min(1, 14000 / Math.max(pw, ph));
      pw *= f; ph *= f; m *= f;
    } else {
      const [a, b] = DK.PAGE_SIZES[o.size] || DK.PAGE_SIZES.a4;
      const land = o.orient === 'h' || (o.orient === 'auto' && cw > ch);
      [pw, ph] = land ? [b, a] : [a, b];
    }
    const aw = pw - 2 * m, ah = ph - 2 * m;
    let x, y, dw, dh;
    if (o.fit === 'cover' && o.size !== 'fit') {
      const aspect = aw / ah;
      let sw = cw, sh = ch;
      if (sw / sh > aspect) sw = Math.round(sh * aspect); else sh = Math.round(sw / aspect);
      const c2 = document.createElement('canvas');
      c2.width = sw; c2.height = sh;
      c2.getContext('2d').drawImage(canvas, (cw - sw) / 2, (ch - sh) / 2, sw, sh, 0, 0, sw, sh);
      canvas = c2;
      x = m; y = m; dw = aw; dh = ah;
    } else {
      const s = Math.min(aw / cw, ah / ch);
      dw = cw * s; dh = ch * s;
      x = m + (aw - dw) / 2; y = m + (ah - dh) / 2;
    }
    const jpg = await doc.embedJpg(await DK.canvasBytes(canvas, 'image/jpeg', o.quality));
    const page = doc.addPage([pw, ph]);
    page.drawImage(jpg, { x, y, width: dw, height: dh });
    canvas.width = canvas.height = 0;
  }
  return doc;
};

/* ---------------- Componentes de interfaz reutilizables ---------------- */

/** Campo de opciones en la barra lateral */
DK.field = function (label, input, hint) {
  return DK.el('label', { class: 'field' }, [DK.el('span', { class: 'field-label', text: label }), input, hint ? DK.el('small', { class: 'field-hint', text: hint }) : null]);
};
DK.select = function (options, value, attrs = {}) {
  const s = DK.el('select', attrs);
  for (const [v, t] of options) s.appendChild(DK.el('option', { value: v, text: t, selected: String(v) === String(value) }));
  return s;
};
DK.input = (attrs) => DK.el('input', attrs);
DK.checkbox = function (label, checked, attrs = {}) {
  const cb = DK.el('input', { type: 'checkbox', checked, ...attrs });
  return { wrap: DK.el('label', { class: 'check' }, [cb, DK.el('span', { text: label })]), input: cb };
};
DK.segmented = function (options, value, onChange) {
  const wrap = DK.el('div', { class: 'seg' });
  let cur = value;
  for (const [v, t] of options) {
    const b = DK.el('button', { type: 'button', class: v === value ? 'on' : '', text: t, onclick: () => {
      cur = v;
      DK.$$('button', wrap).forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      onChange && onChange(v);
    } });
    wrap.appendChild(b);
  }
  wrap.value = () => cur;
  return wrap;
};
DK.note = function (text, kind = 'info') {
  const n = DK.el('div', { class: 'note ' + kind });
  n.innerHTML = DK.icon('_info', 16);
  n.appendChild(DK.el('span', { text }));
  return n;
};

/**
 * Cuadrícula de miniaturas de páginas.
 * opts: { pdf (pdf.js), mode: 'select'|'order'|'view', rotate, remove, onChange, selectedClass, fileIndex }
 * Devuelve { el, items, refresh(), selected() }
 */
DK.pageGrid = function (opts) {
  const { pdf, mode = 'view' } = opts;
  const grid = DK.el('div', { class: 'pgrid' });
  const items = opts.items || Array.from({ length: pdf.numPages }, (_, i) => ({ key: i + 1, page: i + 1, rot: 0, sel: false, pdf }));
  const thumbCache = new Map();

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const it = e.target._item;
      const holder = e.target.querySelector('.pthumb');
      const ck = it.pdf.fingerprints?.[0] + ':' + it.page;
      const cached = thumbCache.get(ck);
      const put = (c) => { holder.innerHTML = ''; holder.appendChild(c); };
      if (it.blank) holder.innerHTML = '<div class="blankpage"></div>';
      else if (cached) put(cloneCanvas(cached));
      else DK.renderPage(it.pdf, it.page, { width: 220 }).then((c) => { thumbCache.set(ck, c); put(cloneCanvas(c)); }).catch(() => {});
    }
  }, { rootMargin: '300px' });

  function cloneCanvas(c) {
    const n = document.createElement('canvas');
    n.width = c.width; n.height = c.height;
    n.getContext('2d').drawImage(c, 0, 0);
    return n;
  }

  let dragIdx = null;
  function render() {
    io.disconnect();
    grid.innerHTML = '';
    items.forEach((it, idx) => {
      const card = DK.el('div', { class: 'pcard' + (it.sel ? ' sel ' + (opts.selectedClass || '') : ''), draggable: mode === 'order' });
      card._item = it;
      const thumb = DK.el('div', { class: 'pthumb', style: { transform: `rotate(${it.rot}deg)` } });
      card.appendChild(DK.el('div', { class: 'pthumb-wrap' }, [thumb]));
      const label = it.label || (it.blank ? 'En blanco' : `${it.page}`);
      card.appendChild(DK.el('div', { class: 'plabel', text: label }));
      const ctr = DK.el('div', { class: 'pctrls' });
      if (mode === 'order') {
        ctr.appendChild(DK.el('button', { title: 'Mover antes', html: DK.icon('_left', 16), onclick: (e) => { e.stopPropagation(); move(idx, -1); } }));
      }
      if (opts.rotate) ctr.appendChild(DK.el('button', { title: 'Rotar', html: DK.icon('_rot', 16), onclick: (e) => { e.stopPropagation(); it.rot = (it.rot + 90) % 360; render(); changed(); } }));
      if (opts.remove) ctr.appendChild(DK.el('button', { title: 'Quitar', html: DK.icon('_trash', 16), onclick: (e) => { e.stopPropagation(); items.splice(idx, 1); render(); changed(); } }));
      if (mode === 'order') {
        ctr.appendChild(DK.el('button', { title: 'Mover después', html: DK.icon('_right', 16), onclick: (e) => { e.stopPropagation(); move(idx, 1); } }));
      }
      if (ctr.children.length) card.appendChild(ctr);
      if (mode === 'select') {
        card.appendChild(DK.el('span', { class: 'pcheck', html: DK.icon(opts.selectIcon || '_check', 14) }));
        card.addEventListener('click', () => { it.sel = !it.sel; card.classList.toggle('sel'); if (opts.selectedClass) card.classList.toggle(opts.selectedClass, it.sel); changed(); });
      }
      if (mode === 'order') {
        card.addEventListener('dragstart', (e) => { dragIdx = idx; card.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'p'); });
        card.addEventListener('dragend', () => { dragIdx = null; DK.$$('.pcard', grid).forEach((c) => c.classList.remove('dragging', 'drop-l', 'drop-r')); });
        card.addEventListener('dragover', (e) => {
          if (dragIdx === null) return;
          e.preventDefault();
          e.stopPropagation();
          const r = card.getBoundingClientRect();
          DK.$$('.pcard', grid).forEach((c) => c.classList.remove('drop-l', 'drop-r'));
          card.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-l' : 'drop-r');
        });
        card.addEventListener('drop', (e) => {
          if (dragIdx === null) return;
          e.preventDefault();
          e.stopPropagation();
          const after = card.classList.contains('drop-r');
          const [m] = items.splice(dragIdx, 1);
          let to = items.indexOf(it);
          if (after) to++;
          items.splice(to, 0, m);
          render();
          changed();
        });
      }
      grid.appendChild(card);
      io.observe(card);
    });
  }
  function move(i, d) {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    render();
    changed();
  }
  function changed() { opts.onChange && opts.onChange(items); }
  render();
  return { el: grid, items, refresh: render, selected: () => items.filter((i) => i.sel) };
};

/** Vista de una página con capa encima para dibujar/colocar elementos (editar, firmar, censurar, recortar) */
DK.pageViewer = function ({ pdf, onPage, maxWidth = 900 }) {
  const wrap = DK.el('div', { class: 'pviewer' });
  const nav = DK.el('div', { class: 'pnav' });
  const stage = DK.el('div', { class: 'pstage' });
  const canvasHolder = DK.el('div', { class: 'pcanvas' });
  const layer = DK.el('div', { class: 'player' });
  stage.append(canvasHolder, layer);
  const info = DK.el('span', { class: 'pnav-info' });
  const prev = DK.el('button', { class: 'btn ghost sm', html: DK.icon('_left', 16) + ' Anterior' });
  const next = DK.el('button', { class: 'btn ghost sm', html: 'Siguiente ' + DK.icon('_right', 16) });
  nav.append(prev, info, next);
  wrap.append(nav, stage);
  const state = { page: 1, total: pdf.numPages, w: 0, h: 0, ptW: 0, ptH: 0 };

  async function show(n) {
    state.page = Math.max(1, Math.min(state.total, n));
    info.textContent = `Página ${state.page} de ${state.total}`;
    prev.disabled = state.page === 1;
    next.disabled = state.page === state.total;
    const page = await pdf.getPage(state.page);
    const vp1 = page.getViewport({ scale: 1 });
    const avail = Math.min(maxWidth, Math.max(280, (wrap.clientWidth || maxWidth) - 4));
    const c = await DK.renderPage(pdf, state.page, { width: avail * Math.min(2, window.devicePixelRatio || 1) });
    c.style.width = avail + 'px';
    c.style.height = (avail * vp1.height) / vp1.width + 'px';
    canvasHolder.innerHTML = '';
    canvasHolder.appendChild(c);
    state.w = avail;
    state.h = (avail * vp1.height) / vp1.width;
    state.ptW = vp1.width;
    state.ptH = vp1.height;
    stage.style.width = state.w + 'px';
    stage.style.height = state.h + 'px';
    layer.style.width = state.w + 'px';
    layer.style.height = state.h + 'px';
    onPage && onPage(state);
  }
  prev.onclick = () => show(state.page - 1);
  next.onclick = () => show(state.page + 1);
  if (state.total === 1) nav.classList.add('single');
  return { el: wrap, layer, stage, state, show };
};

/** Hace un elemento arrastrable y opcionalmente redimensionable dentro de su contenedor (coordenadas en fracción 0..1) */
DK.makeMovable = function (elem, obj, { resizable = true, keepRatio = false, onChange, onSelect } = {}) {
  const parent = () => elem.parentElement;
  function apply() {
    elem.style.left = obj.x * 100 + '%';
    elem.style.top = obj.y * 100 + '%';
    if (!obj.autoW) elem.style.width = obj.w * 100 + '%';
    if (obj.h !== undefined && !obj.autoW) elem.style.height = obj.h * 100 + '%';
  }
  apply();
  let startX, startY, start, mode;
  elem.addEventListener('pointerdown', (e) => {
    if (e.target.isContentEditable && e.target === document.activeElement) return;
    if (e.target.closest('.no-drag')) return;
    onSelect && onSelect(obj, elem);
    mode = e.target.classList.contains('handle') ? 'resize' : 'move';
    const r = parent().getBoundingClientRect();
    startX = e.clientX / r.width;
    startY = e.clientY / r.height;
    start = { ...obj };
    elem.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  elem.addEventListener('pointermove', (e) => {
    if (!mode) return;
    const r = parent().getBoundingClientRect();
    const dx = e.clientX / r.width - startX;
    const dy = e.clientY / r.height - startY;
    if (mode === 'move') {
      if (obj.autoW) { const pr = parent().getBoundingClientRect(), er = elem.getBoundingClientRect(); obj.w = er.width / pr.width; obj.h = er.height / pr.height; }
      obj.x = Math.max(0, Math.min(1 - obj.w, start.x + dx));
      obj.y = Math.max(0, Math.min(1 - (obj.h || 0.02), start.y + dy));
    } else {
      obj.w = Math.max(0.02, Math.min(1 - obj.x, start.w + dx));
      if (obj.h !== undefined) {
        obj.h = keepRatio ? (obj.w * start.h) / start.w : Math.max(0.01, Math.min(1 - obj.y, start.h + dy));
      }
    }
    apply();
  });
  let downAt = null;
  elem.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; }, true);
  const end = (e) => {
    if (mode) { mode = null; onChange && onChange(obj); }
    // Un toque sin arrastrar sobre texto editable lo pone en modo edición
    const ce = elem.querySelector('[contenteditable]');
    if (e && downAt && ce && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 4 && document.activeElement !== ce) {
      ce.focus();
    }
    downAt = null;
  };
  elem.addEventListener('pointerup', end);
  elem.addEventListener('pointercancel', end);
  if (resizable) elem.appendChild(DK.el('span', { class: 'handle' }));
  return { apply };
};

/** Dibuja rectángulos arrastrando sobre una capa; devuelve fracciones {x,y,w,h} */
DK.rectDrawer = function (layer, onRect, isEnabled) {
  let start = null, box = null;
  layer.addEventListener('pointerdown', (e) => {
    if (e.target !== layer && e.target.tagName !== 'svg') return;
    if (isEnabled && !isEnabled()) return;
    const r = layer.getBoundingClientRect();
    start = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    box = DK.el('div', { class: 'draw-box' });
    layer.appendChild(box);
    layer.setPointerCapture(e.pointerId);
  });
  layer.addEventListener('pointermove', (e) => {
    if (!start) return;
    const r = layer.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    Object.assign(box.style, { left: Math.min(x, start.x) * 100 + '%', top: Math.min(y, start.y) * 100 + '%', width: Math.abs(x - start.x) * 100 + '%', height: Math.abs(y - start.y) * 100 + '%' });
    box._r = { x: Math.min(x, start.x), y: Math.min(y, start.y), w: Math.abs(x - start.x), h: Math.abs(y - start.y) };
  });
  const end = () => {
    if (!start) return;
    const r = box._r;
    box.remove();
    start = null;
    if (r && r.w > 0.005 && r.h > 0.005) onRect(r);
  };
  layer.addEventListener('pointerup', end);
  layer.addEventListener('pointercancel', end);
};

/** Genera un .docx sencillo (párrafos e imágenes) sin dependencias externas */
DK.buildDocx = async function ({ paragraphs = [], pageW = 595, pageH = 842, margin = 56 }) {
  await DK.load('jszip');
  const zip = new JSZip();
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const tw = (pt) => Math.round(pt * 20);
  const rels = [];
  let body = '';
  let imgN = 0;
  for (const p of paragraphs) {
    if (p.pageBreak) { body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'; continue; }
    if (p.image) {
      imgN++;
      const rid = 'rIdImg' + imgN;
      const ext = p.image.type === 'png' ? 'png' : 'jpeg';
      zip.file(`word/media/image${imgN}.${ext}`, p.image.data);
      rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${imgN}.${ext}"/>`);
      const cx = Math.round(p.image.w * 12700), cy = Math.round(p.image.h * 12700);
      body += `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${imgN}" name="Imagen ${imgN}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${imgN}" name="img${imgN}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
      continue;
    }
    const size = Math.round((p.size || 11) * 2);
    const style = p.heading ? `<w:pStyle w:val="Heading${p.heading}"/>` : '';
    const list = p.list ? '<w:ind w:left="360" w:hanging="360"/>' : '';
    const runs = String(p.text).split('\t').map((t, i) => (i ? '<w:r><w:tab/></w:r>' : '') + `<w:r><w:rPr>${p.bold ? '<w:b/>' : ''}${p.italic ? '<w:i/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`).join('');
    body += `<w:p><w:pPr>${style}${list}<w:spacing w:after="120"/>${p.align ? `<w:jc w:val="${p.align}"/>` : ''}</w:pPr>${runs}</w:p>`;
  }
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.join('')}</Relationships>`);
  const hd = (n, sz) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="es-CO"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${hd(1, 32)}${hd(2, 28)}${hd(3, 24)}</w:styles>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}<w:sectPr><w:pgSz w:w="${tw(pageW)}" w:h="${tw(pageH)}"${pageW > pageH ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(margin)}" w:right="${tw(margin)}" w:bottom="${tw(margin)}" w:left="${tw(margin)}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
};

/** Renderiza HTML (dentro de un iframe aislado) a PDF por páginas, cortando entre bloques */
DK.htmlToPdf = async function (html, { size = 'a4', orient = 'v', margin = 40, onProgress } = {}) {
  await DK.load('html2canvas', 'pdflib');
  const [a, b] = DK.PAGE_SIZES[size] || DK.PAGE_SIZES.a4;
  const [pw, ph] = orient === 'h' ? [b, a] : [a, b];
  const pxPerPt = 96 / 72;
  const contentW = Math.round((pw - 2 * margin) * pxPerPt);
  const pageHpx = (ph - 2 * margin) * pxPerPt;

  const iframe = DK.el('iframe', { sandbox: 'allow-same-origin', style: { position: 'fixed', left: '-10000px', top: '0', width: contentW + 'px', height: '1000px', border: '0', background: '#fff' } });
  document.body.appendChild(iframe);
  try {
    const doc = iframe.contentDocument;
    doc.open();
    doc.write(html);
    doc.close();
    await new Promise((r) => setTimeout(r, 50));
    await Promise.all(Array.from(doc.images).map((img) => (img.complete ? 0 : new Promise((r) => { img.onload = img.onerror = r; }))));
    if (doc.fonts && doc.fonts.ready) await doc.fonts.ready;
    const body = doc.body;
    body.style.margin = '0';
    const totalH = Math.max(body.scrollHeight, doc.documentElement.scrollHeight);
    iframe.style.height = totalH + 'px';

    // Puntos de corte seguros: bordes inferiores de bloques "atómicos"
    const bottoms = new Set([0]);
    const atomic = doc.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, tr, img, pre, blockquote, figure, .slide, .blk');
    for (const el of atomic) {
      const r = el.getBoundingClientRect();
      if (r.height > 0) bottoms.add(Math.round(r.bottom));
    }
    const cands = [...bottoms].sort((x, y) => x - y);
    // Saltos de página forzados: elementos con clase .pb empiezan en página nueva
    const forced = Array.from(doc.querySelectorAll('.pb')).map((e) => Math.round(e.getBoundingClientRect().top)).filter((t) => t > 2).sort((x, y) => x - y);
    const breaks = [0];
    let pos = 0;
    while (pos + 1 < totalH) {
      const limit = pos + pageHpx;
      const f = forced.find((t) => t > pos + 2 && t <= limit);
      let best;
      if (f !== undefined) best = f;
      else if (limit >= totalH) break;
      else {
        best = cands.filter((c) => c > pos + pageHpx * 0.5 && c <= limit).pop();
        if (!best) best = limit;
      }
      breaks.push(best);
      pos = best;
    }
    breaks.push(totalH);

    const scale = 2;
    const canvas = await html2canvas(body, { scale, backgroundColor: '#ffffff', windowWidth: contentW, width: contentW, height: totalH, useCORS: true, logging: false });
    const pdf = await PDFLib.PDFDocument.create();
    for (let i = 0; i < breaks.length - 1; i++) {
      onProgress && onProgress(i, breaks.length - 1);
      await DK.tick();
      const y0 = breaks[i], y1 = breaks[i + 1];
      if (y1 - y0 < 2) continue;
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = Math.round((y1 - y0) * scale);
      const sctx = slice.getContext('2d');
      sctx.fillStyle = '#fff';
      sctx.fillRect(0, 0, slice.width, slice.height);
      sctx.drawImage(canvas, 0, Math.round(y0 * scale), canvas.width, slice.height, 0, 0, slice.width, slice.height);
      const img = await pdf.embedJpg(await DK.canvasBytes(slice, 'image/jpeg', 0.9));
      const page = pdf.addPage([pw, ph]);
      const dh = (y1 - y0) / pxPerPt;
      page.drawImage(img, { x: margin, y: ph - margin - dh, width: pw - 2 * margin, height: dh });
    }
    return pdf;
  } finally {
    iframe.remove();
  }
};

/** Abre el HTML en una ventana para imprimir / guardar como PDF con texto seleccionable */
DK.printHtml = function (html, { size = 'A4', landscape = false } = {}) {
  const w = window.open('', '_blank');
  if (!w) { DK.toast('Permite las ventanas emergentes para usar esta opción.'); return; }
  const css = `<style>@page{size:${size} ${landscape ? 'landscape' : 'portrait'};margin:15mm}</style>`;
  w.document.open();
  w.document.write(html.replace(/<head>/i, '<head>' + css));
  w.document.close();
  setTimeout(() => { w.focus(); w.print(); }, 600);
};

/**
 * Lista de archivos/tarjetas reordenable.
 * opts: { items: [{name, meta, thumb: () => Promise<Element>|Element, rot}], rotate, onChange, extraButtons(item) }
 */
DK.fileList = function (opts) {
  const items = opts.items;
  const grid = DK.el('div', { class: 'flist' });
  let dragIdx = null;
  function render() {
    grid.innerHTML = '';
    items.forEach((it, idx) => {
      const thumb = DK.el('div', { class: 'fthumb' });
      const card = DK.el('div', { class: 'fcard', draggable: true }, [
        DK.el('span', { class: 'fnum', text: idx + 1 }),
        thumb,
        DK.el('div', { class: 'fname', text: it.name, title: it.name }),
        it.meta ? DK.el('div', { class: 'fmeta', text: typeof it.meta === 'function' ? it.meta() : it.meta }) : null,
      ]);
      const ctr = DK.el('div', { class: 'pctrls' });
      ctr.appendChild(DK.el('button', { title: 'Mover antes', html: DK.icon('_left', 16), onclick: () => move(idx, -1) }));
      if (opts.rotate) ctr.appendChild(DK.el('button', { title: 'Rotar', html: DK.icon('_rot', 16), onclick: () => { it.rot = ((it.rot || 0) + 90) % 360; render(); changed(); } }));
      if (opts.extraButtons) opts.extraButtons(it, idx, render).forEach((b) => ctr.appendChild(b));
      ctr.appendChild(DK.el('button', { title: 'Quitar', html: DK.icon('_trash', 16), onclick: () => { items.splice(idx, 1); render(); changed(); } }));
      ctr.appendChild(DK.el('button', { title: 'Mover después', html: DK.icon('_right', 16), onclick: () => move(idx, 1) }));
      card.appendChild(ctr);
      Promise.resolve(it.thumb ? it.thumb() : null).then((t) => {
        if (!t) return;
        const n = t.tagName === 'CANVAS' ? cloneC(t) : t.cloneNode(true);
        if (it.rot) n.style.transform = `rotate(${it.rot}deg)`;
        if (it.filterCss) n.style.filter = it.filterCss;
        thumb.appendChild(n);
      });
      card.addEventListener('dragstart', (e) => { dragIdx = idx; card.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'f'); });
      card.addEventListener('dragend', () => { dragIdx = null; DK.$$('.fcard', grid).forEach((c) => c.classList.remove('dragging', 'drop-l', 'drop-r')); });
      card.addEventListener('dragover', (e) => {
        if (dragIdx === null) return;
        e.preventDefault(); e.stopPropagation();
        const r = card.getBoundingClientRect();
        DK.$$('.fcard', grid).forEach((c) => c.classList.remove('drop-l', 'drop-r'));
        card.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-l' : 'drop-r');
      });
      card.addEventListener('drop', (e) => {
        if (dragIdx === null) return;
        e.preventDefault(); e.stopPropagation();
        const after = card.classList.contains('drop-r');
        const [m] = items.splice(dragIdx, 1);
        let to = items.indexOf(it);
        if (after) to++;
        items.splice(to, 0, m);
        render(); changed();
      });
      grid.appendChild(card);
    });
  }
  function cloneC(c) { const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; n.getContext('2d').drawImage(c, 0, 0); return n; }
  function move(i, d) { const j = i + d; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; render(); changed(); }
  function changed() { opts.onChange && opts.onChange(items); }
  render();
  return { el: grid, items, refresh: render };
};

/** Abre un archivo PDF: devuelve {file, bytes, pdf(pdf.js)} */
DK.openPdfFile = async function (file, password) {
  const bytes = await DK.readBytes(file);
  try {
    const pdf = await DK.openPdfJs(bytes, password);
    return { file, bytes, pdf, name: file.name };
  } catch (err) {
    if (err && err.name === 'PasswordException') throw new Error(`"${file.name}" está protegido con contraseña. Usa primero "Desbloquear PDF".`);
    if (err && err.name === 'InvalidPDFException') throw new Error(`"${file.name}" no es un PDF válido o está dañado. Prueba con "Reparar PDF".`);
    throw err;
  }
};

/** Mejora de imagen para escaneos: 'original' | 'documento' | 'gris' | 'bn' | 'color' */
DK.applyScanFilter = function (canvas, kind) {
  if (!kind || kind === 'original') return canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const n = d.length / 4;
  if (kind === 'color') {
    for (let i = 0; i < d.length; i += 4) {
      for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, (d[i + k] - 128) * 1.18 + 128 + 10));
    }
  } else {
    const hist = new Uint32Array(256);
    const lum = new Uint8ClampedArray(n);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const l = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; lum[j] = l; hist[l]++; }
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * (kind === 'documento' ? 0.35 : 0.02)) { hi = v; break; } }
    if (hi - lo < 30) { lo = 0; hi = 255; }
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      let v = ((lum[j] - lo) * 255) / (hi - lo);
      if (kind === 'documento') v = v > 235 ? 255 : v < 30 ? 0 : v;
      if (kind === 'bn') v = v > 150 ? 255 : 0;
      v = Math.max(0, Math.min(255, v));
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
};
DK.SCAN_FILTERS = [['documento', 'Documento (mejorado)'], ['original', 'Original'], ['color', 'Color mejorado'], ['gris', 'Escala de grises'], ['bn', 'Blanco y negro']];

/** Lee los bytes de una imagen interna del PDF: {jpeg} si es JPEG, {raw} si son píxeles sin comprimir, o null */
DK.imageStream = function (obj) {
  const { PDFName, PDFArray } = PDFLib;
  const d = obj.dict;
  const F = d.lookup(PDFName.of('Filter'));
  const filters = F instanceof PDFArray ? F.asArray().map((x) => x.toString()) : F ? [F.toString()] : [];
  const simple = ['/FlateDecode', '/ASCII85Decode', '/ASCIIHexDecode', '/LZWDecode', '/RunLengthDecode'];
  const last = filters[filters.length - 1];
  if (last === '/DCTDecode') {
    if (filters.length === 1) return { jpeg: obj.contents };
    const rest = filters.slice(0, -1);
    if (!rest.every((f) => simple.includes(f))) return null;
    const nd = d.clone(d.context);
    nd.set(PDFName.of('Filter'), d.context.obj(rest.map((n) => n.slice(1))));
    nd.delete(PDFName.of('DecodeParms'));
    return { jpeg: PDFLib.decodePDFRawStream({ dict: nd, contents: obj.contents }).decode() };
  }
  if (filters.every((f) => simple.includes(f))) return { raw: filters.length ? PDFLib.decodePDFRawStream(obj).decode() : obj.contents };
  return null;
};
