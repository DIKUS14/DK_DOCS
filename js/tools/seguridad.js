/* DKDOCS — Seguridad: desbloquear, proteger, firmar, censurar, comparar */
'use strict';
(function () {
  const { el, icon, field, select } = DK;
  const PDF_ACCEPT = { accept: '.pdf,application/pdf', check: DK.isPdf, acceptLabel: 'Archivos PDF' };

  async function isEncrypted(bytes) {
    try { await PDFLib.PDFDocument.load(bytes, { updateMetadata: false }); return false; }
    catch (e) { if (/encrypted/i.test(e.message)) return true; throw e; }
  }

  /* ---------- Desbloquear ---------- */
  DK.register({
    id: 'desbloquear', cat: 'seguridad', icon: 'desbloquear', name: 'Desbloquear PDF',
    desc: 'Quita la contraseña y las restricciones de un PDF del que conoces la clave.',
    keywords: 'quitar contraseña clave password restricciones', ...PDF_ACCEPT, libs: ['pdflib'],
    async start(ws) {
      const file = ws.files[0];
      const bytes = await DK.readBytes(file);
      const enc = await isEncrypted(bytes);
      const pw = el('input', { type: 'password', placeholder: 'Contraseña del PDF', autocomplete: 'off' });
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${file.name} · ${DK.formatBytes(file.size)}` }), ws.restartButton()]),
        DK.note(enc ? 'Este PDF está protegido. Si solo tiene restricciones (por ejemplo, no permite imprimir o copiar), puedes dejar la contraseña vacía.' : 'Este PDF no tiene contraseña ni restricciones de seguridad.'));
      ws.side.append(field('Contraseña', pw, 'Solo funciona si conoces la contraseña. DKDOCS no intenta adivinarla.'));
      pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') ws.action?.click(); });
      ws.setAction('Desbloquear PDF', async () => {
        DK.progress('Desbloqueando…');
        let src;
        try { src = await PDFLib.PDFDocument.load(bytes, { password: pw.value, updateMetadata: false }); }
        catch (e) { if (/password|incorrect/i.test(e.message)) throw new Error('Contraseña incorrecta. Revísala e inténtalo de nuevo.'); throw e; }
        const out = await DK.copyToNew(src, src.getPageIndices());
        try { const t = src.getTitle(); if (t) out.setTitle(t); } catch {}
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(out)), name: DK.safeName(DK.baseName(file.name)) + '_desbloqueado.pdf', info: 'Sin contraseña ni restricciones' });
      }, { icon: 'desbloquear' });
    },
  });

  /* ---------- Proteger ---------- */
  DK.register({
    id: 'proteger', cat: 'seguridad', icon: 'proteger', name: 'Proteger PDF',
    desc: 'Cifra tu PDF con contraseña (AES-256) y limita lo que se puede hacer con él.',
    keywords: 'contraseña clave cifrar encriptar password seguridad', ...PDF_ACCEPT, libs: ['pdflib'],
    async start(ws) {
      const file = ws.files[0];
      const bytes = await DK.readBytes(file);
      if (await isEncrypted(bytes)) throw new Error('Este PDF ya tiene contraseña. Desbloquéalo primero si quieres cambiarla.');
      const pw1 = el('input', { type: 'password', placeholder: 'Contraseña', autocomplete: 'new-password' });
      const pw2 = el('input', { type: 'password', placeholder: 'Repite la contraseña', autocomplete: 'new-password' });
      const show = DK.checkbox('Mostrar contraseña', false);
      show.input.onchange = () => { pw1.type = pw2.type = show.input.checked ? 'text' : 'password'; };
      const perms = {
        printing: DK.checkbox('Permitir imprimir', true),
        copying: DK.checkbox('Permitir copiar texto e imágenes', true),
        modifying: DK.checkbox('Permitir modificar', false),
        annotating: DK.checkbox('Permitir comentarios y rellenar formularios', true),
      };
      const owner = el('input', { type: 'password', placeholder: 'Opcional', autocomplete: 'new-password' });
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${file.name} · ${DK.formatBytes(file.size)}` }), ws.restartButton()]),
        DK.note('Quien abra el PDF deberá escribir la contraseña. Guárdala bien: si la olvidas no se puede recuperar.'));
      ws.side.append(field('Contraseña para abrir', pw1), pw2, show.wrap, el('h4', { text: 'Permisos', style: { margin: '6px 0 0' } }), ...Object.values(perms).map((p) => p.wrap),
        field('Contraseña de propietario', owner, 'Permite cambiar los permisos. Si la dejas vacía se genera una aleatoria.'));
      ws.setAction('Proteger PDF', async () => {
        if (pw1.value.length < 1) throw new Error('Escribe una contraseña.');
        if (pw1.value !== pw2.value) throw new Error('Las contraseñas no coinciden.');
        DK.progress('Cifrando…');
        const doc = await DK.openPdfLib(bytes);
        const rnd = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(36)).join('');
        doc.encrypt({
          userPassword: pw1.value,
          ownerPassword: owner.value || rnd,
          permissions: {
            printing: perms.printing.input.checked ? 'highResolution' : false,
            copying: perms.copying.input.checked,
            modifying: perms.modifying.input.checked,
            annotating: perms.annotating.input.checked,
            fillingForms: perms.annotating.input.checked,
            contentAccessibility: true,
            documentAssembly: perms.modifying.input.checked,
          },
        });
        const out = await doc.save();
        ws.finish({ blob: DK.pdfBlob(out), name: DK.safeName(DK.baseName(file.name)) + '_protegido.pdf', info: 'Cifrado AES-256' });
      }, { icon: 'proteger' });
    },
  });

  /* ---------- Firmar ---------- */
  const SIG_FONTS = [['DK Dancing', 'Clásica'], ['DK Vibes', 'Elegante'], ['DK Caveat', 'Manuscrita'], ['DK Apple', 'Informal']];
  const savedSigs = [];

  function signaturePad() {
    const c = el('canvas', { class: 'sigpad', width: 900, height: 300 });
    const ctx = c.getContext('2d');
    let drawing = false, last = null, empty = true;
    let color = '#1a2b8c';
    const pos = (e) => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height]; };
    c.addEventListener('pointerdown', (e) => { drawing = true; last = pos(e); c.setPointerCapture(e.pointerId); e.preventDefault(); });
    c.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = pos(e);
      ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke();
      last = p; empty = false;
    });
    c.addEventListener('pointerup', () => (drawing = false));
    return { el: c, clear: () => { ctx.clearRect(0, 0, c.width, c.height); empty = true; }, setColor: (v) => (color = v), isEmpty: () => empty, canvas: c };
  }
  /** Recorta el área transparente alrededor del trazo */
  function trimCanvas(c) {
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const pad = 6;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad);
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  DK.register({
    id: 'firmar', cat: 'seguridad', icon: 'firmar', name: 'Firmar PDF',
    desc: 'Dibuja, escribe o sube tu firma y colócala en el documento.',
    keywords: 'firma rubrica signature', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'], sideTitle: 'Tu firma',
    async start(ws) {
      const f = await DK.openPdfFile(ws.files[0]);
      const objects = {};
      const viewer = DK.pageViewer({ pdf: f.pdf, onPage: () => ed.render() });
      const ed = DK.objectEditor({ viewer, objects, getTool: () => 'select' });
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: 'Crea tu firma a la derecha y pulsa "Colocar en la página". Luego arrástrala a su lugar.' }), ws.restartButton()]), viewer.el);
      await viewer.show(1);

      // Panel de creación
      let mode = 'dibujar';
      const pad = signaturePad();
      const color = el('input', { type: 'color', value: '#1a2b8c' });
      color.oninput = () => { pad.setColor(color.value); renderTyped(); };
      const drawBox = el('div', { class: 'formlist' }, [pad.el, el('button', { class: 'btn ghost sm', text: 'Borrar', onclick: () => pad.clear() })]);
      const nameInp = el('input', { type: 'text', placeholder: 'Tu nombre', value: '', class: 'inp' });
      const fontSel = select(SIG_FONTS, SIG_FONTS[0][0], { class: 'inp' });
      const typedPrev = el('canvas', { class: 'sigpad', width: 900, height: 300, style: { cursor: 'default' } });
      async function renderTyped() {
        const ctx = typedPrev.getContext('2d');
        ctx.clearRect(0, 0, typedPrev.width, typedPrev.height);
        try { await document.fonts.load(`110px "${fontSel.value}"`); } catch {}
        ctx.fillStyle = color.value;
        ctx.font = `110px "${fontSel.value}", cursive`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        let size = 110;
        while (ctx.measureText(nameInp.value || 'Tu nombre').width > typedPrev.width - 40 && size > 30) { size -= 6; ctx.font = `${size}px "${fontSel.value}", cursive`; }
        ctx.globalAlpha = nameInp.value ? 1 : 0.25;
        ctx.fillText(nameInp.value || 'Tu nombre', typedPrev.width / 2, typedPrev.height / 2);
        ctx.globalAlpha = 1;
      }
      nameInp.oninput = renderTyped; fontSel.onchange = renderTyped;
      const typeBox = el('div', { class: 'formlist', hidden: true }, [nameInp, fontSel, typedPrev]);
      const upInp = el('input', { type: 'file', accept: 'image/*', class: 'inp' });
      const removeBg = DK.checkbox('Quitar fondo blanco', true);
      const upBox = el('div', { class: 'formlist', hidden: true }, [upInp, removeBg.wrap]);
      const boxes = { dibujar: drawBox, escribir: typeBox, subir: upBox };
      const sigList = el('div', { class: 'sig-list' });

      async function currentSignature() {
        if (mode === 'dibujar') { if (pad.isEmpty()) throw new Error('Dibuja tu firma en el recuadro.'); return trimCanvas(pad.canvas); }
        if (mode === 'escribir') { if (!nameInp.value.trim()) throw new Error('Escribe tu nombre.'); await renderTyped(); return trimCanvas(typedPrev); }
        if (!upInp.files[0]) throw new Error('Sube una imagen de tu firma.');
        const [p] = await DK.normalizeImage(upInp.files[0]);
        const img = await DK.loadImage(URL.createObjectURL(p.blob));
        const c = DK.imageToCanvas(img, { maxDim: 1200 });
        if (removeBg.input.checked) {
          const ctx = c.getContext('2d');
          const id = ctx.getImageData(0, 0, c.width, c.height);
          for (let i = 0; i < id.data.length; i += 4) { const l = (id.data[i] + id.data[i + 1] + id.data[i + 2]) / 3; if (l > 200) id.data[i + 3] = Math.max(0, 255 - (l - 200) * 4.6); }
          ctx.putImageData(id, 0, 0);
          return trimCanvas(c) || c;
        }
        return c;
      }
      function place(url, ratio) {
        const w = 0.28;
        const h = (w * viewer.state.w) / ratio / viewer.state.h;
        ed.add({ type: 'image', src: url, x: 0.55, y: 0.78 - h, w, h });
      }
      ws.side.append(
        DK.segmented([['dibujar', 'Dibujar'], ['escribir', 'Escribir'], ['subir', 'Subir']], mode, (v) => { mode = v; Object.entries(boxes).forEach(([k, b]) => (b.hidden = k !== v)); if (v === 'escribir') renderTyped(); }),
        drawBox, typeBox, upBox, field('Color de tinta', color),
        el('button', { class: 'btn primary block', html: icon('_plus', 16) + 'Colocar en la página', onclick: () => DK.guard(async () => {
          const c = await currentSignature();
          if (!c) throw new Error('La firma está vacía.');
          const url = c.toDataURL('image/png');
          savedSigs.push({ url, ratio: c.width / c.height });
          drawSaved();
          place(url, c.width / c.height);
        }) }),
        el('div', { class: 'row2' }, [
          el('button', { class: 'btn ghost', text: '+ Fecha', onclick: () => ed.add({ type: 'text', text: new Date().toLocaleDateString('es-CO'), x: 0.55, y: 0.82, w: 0.2, size: 12, color: '#111111', font: 'helvetica' }) }),
          el('button', { class: 'btn ghost', text: '+ Texto', onclick: () => ed.add({ type: 'text', text: 'Nombre', x: 0.55, y: 0.86, w: 0.2, size: 12, color: '#111111', font: 'helvetica' }) }),
        ]),
        field('Firmas creadas (toca para volver a usar)', sigList),
      );
      function drawSaved() {
        sigList.innerHTML = '';
        savedSigs.forEach((s) => sigList.appendChild(el('button', { class: 'sig-item', title: 'Colocar de nuevo', onclick: () => place(s.url, s.ratio) }, [el('img', { src: s.url, alt: 'firma' })])));
        if (!savedSigs.length) sigList.appendChild(el('span', { class: 'muted small', text: 'Aún no hay firmas.' }));
      }
      drawSaved();
      ws.setAction('Firmar PDF', async () => {
        if (!Object.values(objects).some((l) => l && l.length)) throw new Error('Coloca tu firma en alguna página.');
        DK.progress('Firmando…');
        const doc = await DK.applyObjects(await DK.openPdfLib(f.bytes), objects);
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(DK.baseName(f.name)) + '_firmado.pdf', info: 'Firma visual (no es una firma digital certificada)' });
      }, { icon: 'firmar' });
    },
  });

  /* ---------- Censurar ---------- */
  DK.register({
    id: 'censurar', cat: 'seguridad', icon: 'censurar', name: 'Censurar PDF',
    desc: 'Tacha de forma permanente información sensible de tu PDF.',
    keywords: 'tachar ocultar redactar borrar datos privados', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const f = await DK.openPdfFile(ws.files[0]);
      const objects = {};
      const viewer = DK.pageViewer({ pdf: f.pdf, onPage: () => ed.render() });
      const ed = DK.objectEditor({ viewer, objects, getTool: () => 'select' });
      DK.rectDrawer(viewer.layer, (r) => ed.add({ type: 'redact', ...r }));
      viewer.layer.classList.add('crosshair');
      const count = el('span', { class: 'muted small' });
      const upd = () => { const n = Object.values(objects).reduce((s, l) => s + (l ? l.length : 0), 0); count.textContent = `${n} área(s) marcadas`; };
      viewer.layer.addEventListener('pointerup', () => setTimeout(upd, 10));
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: 'Arrastra sobre la página para tapar un área.' }), el('div', { class: 'grp' }, [el('button', { class: 'btn ghost sm', html: icon('_rotl', 16) + 'Deshacer', onclick: () => { ed.undo(); upd(); } }), ws.restartButton()])]), viewer.el);
      await viewer.show(1);
      upd();
      const term = el('input', { type: 'text', placeholder: 'Ej: número de cédula, nombre, correo…' });
      ws.side.append(
        field('Buscar texto para censurar', term),
        el('button', { class: 'btn ghost block', html: icon('_search', 16) + 'Buscar y marcar en todo el PDF', onclick: () => DK.guard(async () => {
          const q = term.value.trim().toLowerCase();
          if (!q) throw new Error('Escribe el texto a buscar.');
          let found = 0;
          const mctx = document.createElement('canvas').getContext('2d');
          for (let p = 1; p <= f.pdf.numPages; p++) {
            DK.progress(`Buscando en la página ${p}…`, (p / f.pdf.numPages) * 100);
            const { width, height, items } = await DK.extractLines(f.pdf, p);
            for (const it of items) {
              const s = it.str.toLowerCase();
              let i = s.indexOf(q);
              while (i >= 0) {
                // Medir proporcionalmente con una fuente similar para ubicar el fragmento
                mctx.font = `${it.size}px Helvetica, Arial, sans-serif`;
                const full = mctx.measureText(it.str).width || 1;
                const k = it.w / full;
                const x = it.x + mctx.measureText(it.str.slice(0, i)).width * k;
                const w = mctx.measureText(it.str.slice(i, i + q.length)).width * k;
                (objects[p] ||= []).push({ type: 'redact', x: (x - 2) / width, y: (it.y - it.size * 0.9) / height, w: (w + 4) / width, h: (it.size * 1.15) / height });
                found++;
                i = s.indexOf(q, i + q.length);
              }
            }
          }
          ed.render(); upd();
          DK.toast(found ? `Se marcaron ${found} coincidencia(s). Revísalas página por página.` : 'No se encontró ese texto (si el PDF es escaneado, márcalo a mano).');
        }) }),
        DK.note('Las páginas censuradas se convierten en imagen para que el texto tapado no se pueda recuperar ni copiar. Las demás páginas quedan intactas.'),
        count,
      );
      ws.setAction('Censurar PDF', async () => {
        const pages = Object.entries(objects).filter(([, l]) => l && l.length);
        if (!pages.length) throw new Error('Marca al menos un área para censurar.');
        const src = await DK.openPdfLib(f.bytes);
        const out = await PDFLib.PDFDocument.create();
        for (let i = 0; i < src.getPageCount(); i++) {
          DK.progress(`Página ${i + 1} de ${src.getPageCount()}…`, (i / src.getPageCount()) * 100);
          const list = objects[i + 1];
          if (!list || !list.length) { const [p] = await out.copyPages(src, [i]); out.addPage(p); continue; }
          const page = await f.pdf.getPage(i + 1);
          const vp = page.getViewport({ scale: 1 });
          const c = await DK.renderPage(f.pdf, i + 1, { scale: 200 / 72 });
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#000';
          for (const o of list) ctx.fillRect(o.x * c.width, o.y * c.height, o.w * c.width, o.h * c.height);
          const img = await out.embedJpg(await DK.canvasBytes(c, 'image/jpeg', 0.9));
          out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
          c.width = c.height = 0;
        }
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(out)), name: DK.safeName(DK.baseName(f.name)) + '_censurado.pdf', info: `${pages.length} página(s) censurada(s)` });
      }, { icon: 'censurar' });
    },
  });

  /* ---------- Comparar ---------- */
  function lcsOps(a, b, eq = (x, y) => x === y) {
    const n = a.length, m = b.length;
    if (n * m > 12e6) return null;
    const dp = new Uint32Array((n + 1) * (m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * (m + 1) + j] = eq(a[i], b[j]) ? dp[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(dp[(i + 1) * (m + 1) + j], dp[i * (m + 1) + j + 1]);
    const ops = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (eq(a[i], b[j])) { ops.push(['=', a[i], b[j]]); i++; j++; }
      else if (dp[(i + 1) * (m + 1) + j] >= dp[i * (m + 1) + j + 1]) { ops.push(['-', a[i]]); i++; }
      else { ops.push(['+', b[j]]); j++; }
    }
    while (i < n) ops.push(['-', a[i++]]);
    while (j < m) ops.push(['+', b[j++]]);
    return ops;
  }
  const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function wordDiff(aText, bText) {
    const A = aText.split(/(\s+)/), B = bText.split(/(\s+)/);
    const ops = lcsOps(A, B);
    if (!ops) return { left: `<del>${escH(aText)}</del>`, right: `<ins>${escH(bText)}</ins>`, add: B.length, del: A.length };
    let left = '', right = '', add = 0, del = 0;
    for (const [t, x, y] of ops) {
      if (t === '=') { left += escH(x); right += escH(y); }
      else if (t === '-') { left += /\S/.test(x) ? `<del>${escH(x)}</del>` : escH(x); if (/\S/.test(x)) del++; }
      else { right += /\S/.test(x) ? `<ins>${escH(x)}</ins>` : escH(x); if (/\S/.test(x)) add++; }
    }
    return { left, right, add, del };
  }
  async function docLines(pdf) {
    const out = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const { lines } = await DK.extractLines(pdf, p);
      out.push(`— Página ${p} —`);
      out.push(...lines.map((l) => l.text.replace(/\t/g, ' ')));
    }
    return out;
  }
  DK.register({
    id: 'comparar', cat: 'seguridad', icon: 'comparar', name: 'Comparar PDF',
    desc: 'Encuentra las diferencias de texto y visuales entre dos versiones de un PDF.',
    keywords: 'diferencias versiones cambios diff', multiple: true, ...PDF_ACCEPT, dropLabel: 'Seleccionar los 2 PDF', libs: ['pdfjs'],
    sideTitle: 'Comparación',
    async start(ws) {
      const docs = [];
      for (const file of ws.files.slice(0, 2)) docs.push(await DK.openPdfFile(file));
      const results = el('div');
      ws.main.append(results);
      const holder = el('div', { class: 'formlist' });
      ws.side.append(holder);
      async function need2() {
        results.innerHTML = '';
        results.append(DK.note(`Archivo 1: ${docs[0].name}. Ahora agrega el segundo PDF para comparar.`), el('div', { style: { height: '10px' } }), ws.addMoreButton('Agregar segundo PDF', async (files) => { docs.push(await DK.openPdfFile(files[0])); run(); }));
      }
      let report = '';
      async function run() {
        const [A, B] = docs;
        DK.progress('Leyendo textos…');
        const la = await docLines(A.pdf), lb = await docLines(B.pdf);
        DK.progress('Comparando…');
        await DK.tick();
        const norm = (s) => s.replace(/\s+/g, ' ').trim();
        let ops = lcsOps(la, lb, (x, y) => norm(x) === norm(y));
        if (!ops) ops = [...la.map((x) => ['-', x]), ...lb.map((x) => ['+', x])];
        let left = '', right = '', add = 0, del = 0, changes = 0;
        for (let i = 0; i < ops.length; i++) {
          const o = ops[i];
          if (o[0] === '=') { left += escH(o[1]) + '\n'; right += escH(o[2]) + '\n'; continue; }
          const dels = [], adds = [];
          while (i < ops.length && ops[i][0] !== '=') { (ops[i][0] === '-' ? dels : adds).push(ops[i][1]); i++; }
          i--;
          changes++;
          const w = wordDiff(dels.join('\n'), adds.join('\n'));
          left += (w.left || '') + (dels.length ? '\n' : '');
          right += (w.right || '') + (adds.length ? '\n' : '');
          add += w.add; del += w.del;
        }
        DK.hideProgress();
        results.innerHTML = '';
        const stats = el('div', { class: 'stats' }, [
          el('div', { class: 'stat', html: `<b>${changes}</b>bloques con cambios` }),
          el('div', { class: 'stat', html: `<b style="color:#1a9b55">+${add}</b>palabras agregadas` }),
          el('div', { class: 'stat', html: `<b style="color:#d33">−${del}</b>palabras eliminadas` }),
          el('div', { class: 'stat', html: `<b>${A.pdf.numPages} / ${B.pdf.numPages}</b>páginas` }),
        ]);
        const textView = el('div', { class: 'cmp' }, [
          el('div', { class: 'cmp-col' }, [el('h4', { text: '1. ' + A.name }), el('div', { class: 'cmp-text', html: left })]),
          el('div', { class: 'cmp-col' }, [el('h4', { text: '2. ' + B.name }), el('div', { class: 'cmp-text', html: right })]),
        ]);
        // Comparación visual
        const pageSel = select(Array.from({ length: Math.max(A.pdf.numPages, B.pdf.numPages) }, (_, i) => [i + 1, `Página ${i + 1}`]), 1);
        const visual = el('div', { class: 'cmp-visual', hidden: true });
        async function drawVisual() {
          const n = +pageSel.value;
          visual.innerHTML = '';
          visual.appendChild(el('div', { class: 'toolbar' }, [field('Página', pageSel), el('span', { class: 'muted small', text: 'En rojo: zonas que cambiaron entre las dos versiones.' })]));
          const W = 700;
          const ca = n <= A.pdf.numPages ? await DK.renderPage(A.pdf, n, { width: W }) : null;
          const cb = n <= B.pdf.numPages ? await DK.renderPage(B.pdf, n, { width: W }) : null;
          const H = Math.max(ca?.height || 0, cb?.height || 0);
          const diff = document.createElement('canvas');
          diff.width = W; diff.height = H;
          const dctx = diff.getContext('2d');
          dctx.fillStyle = '#fff'; dctx.fillRect(0, 0, W, H);
          const da = ca ? ca.getContext('2d').getImageData(0, 0, W, H).data : null;
          const db = cb ? cb.getContext('2d').getImageData(0, 0, W, H).data : null;
          const out = dctx.getImageData(0, 0, W, H);
          let changed = 0;
          for (let i = 0; i < out.data.length; i += 4) {
            const a = da && i < da.length ? (da[i] + da[i + 1] + da[i + 2]) / 3 : 255;
            const b = db && i < db.length ? (db[i] + db[i + 1] + db[i + 2]) / 3 : 255;
            if (Math.abs(a - b) > 40) { out.data[i] = 230; out.data[i + 1] = 30; out.data[i + 2] = 30; changed++; }
            else { const g = 255 - (255 - b) * 0.35; out.data[i] = out.data[i + 1] = out.data[i + 2] = g; }
            out.data[i + 3] = 255;
          }
          dctx.putImageData(out, 0, 0);
          visual.appendChild(el('div', { class: 'cmp' }, [
            el('div', { class: 'cmp-col' }, [el('h4', { text: changed ? `Diferencias (${Math.round((changed / (W * H)) * 1000) / 10}% de la página)` : 'Sin diferencias visuales' }), diff]),
            el('div', { class: 'cmp-col' }, [el('h4', { text: 'Versión 2' }), cb || el('p', { class: 'muted', text: 'Esta versión no tiene esa página.' })]),
          ]));
        }
        pageSel.onchange = drawVisual;
        const tabs = el('div', { class: 'tabs' });
        const mk = (id, label) => el('button', { class: id === 'texto' ? 'on' : '', text: label, onclick: (e) => { DK.$$('button', tabs).forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); textView.hidden = id !== 'texto'; visual.hidden = id !== 'visual'; if (id === 'visual' && !visual.children.length) drawVisual(); } });
        tabs.append(mk('texto', 'Diferencias de texto'), mk('visual', 'Diferencias visuales'));
        results.append(stats, tabs, textView, visual);
        report = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Comparación de PDF</title><style>body{font-family:system-ui,Arial,sans-serif;margin:24px}.g{display:grid;grid-template-columns:1fr 1fr;gap:16px}.t{white-space:pre-wrap;border:1px solid #ddd;border-radius:8px;padding:12px;font-size:13px;line-height:1.6}del{background:#ffd4d4;color:#a00}ins{background:#c9f2d6;color:#075;text-decoration:none}</style></head><body><h1>Comparación de PDF — DKDOCS</h1><p>${changes} bloques con cambios · +${add} palabras · −${del} palabras</p><div class="g"><div><h3>1. ${escH(A.name)}</h3><div class="t">${left}</div></div><div><h3>2. ${escH(B.name)}</h3><div class="t">${right}</div></div></div></body></html>`;
        holder.innerHTML = '';
        holder.append(el('p', { class: 'small', html: `<b>1.</b> ${escH(A.name)}<br><b>2.</b> ${escH(B.name)}` }), el('button', { class: 'btn ghost block', text: 'Intercambiar orden', onclick: () => { docs.reverse(); run(); } }));
        if (add + del === 0) DK.toast('El texto de ambos PDF es idéntico. Revisa la pestaña de diferencias visuales.');
      }
      ws.setAction('Descargar informe', async () => {
        if (!report) throw new Error('Primero agrega los dos PDF.');
        DK.download(new Blob([report], { type: 'text/html;charset=utf-8' }), 'comparacion.html');
      }, { icon: '_down' });
      if (docs.length < 2) await need2(); else await run();
    },
  });
})();
