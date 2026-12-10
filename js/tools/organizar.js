/* DKDOCS — Organizar PDF: unir, dividir, eliminar, extraer, ordenar, escanear */
'use strict';
(function () {
  const { el, icon, field, select } = DK;
  const isPdf = DK.isPdf;
  const PDF_ACCEPT = { accept: '.pdf,application/pdf', check: isPdf, acceptLabel: 'Archivos PDF' };

  async function pdfThumb(pdf) {
    return DK.renderPage(pdf, 1, { width: 200 });
  }

  /* ---------- Unir PDF ---------- */
  DK.register({
    id: 'unir', cat: 'organizar', icon: 'unir', name: 'Unir PDF',
    desc: 'Combina varios PDF en uno solo, en el orden que quieras.',
    keywords: 'juntar combinar merge', multiple: true, ...PDF_ACCEPT, dropLabel: 'Seleccionar archivos PDF',
    libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const items = [];
      async function add(files) {
        for (let i = 0; i < files.length; i++) {
          DK.progress(`Leyendo ${files[i].name}…`, (i / files.length) * 100);
          const f = await DK.openPdfFile(files[i]);
          const t = pdfThumb(f.pdf);
          items.push({ ...f, meta: `${f.pdf.numPages} pág.`, thumb: () => t });
        }
        DK.hideProgress();
        list.refresh();
        update();
      }
      const list = DK.fileList({ items, onChange: () => update() });
      const count = el('span', { class: 'muted small' });
      ws.main.append(
        el('div', { class: 'toolbar' }, [count, el('div', { class: 'grp' }, [
          el('button', { class: 'btn ghost sm', text: 'Ordenar A→Z', onclick: () => { items.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })); list.refresh(); } }),
          ws.addMoreButton('Agregar PDF', add),
        ])]),
        list.el,
      );
      const name = el('input', { type: 'text', value: 'unido' });
      ws.side.append(
        DK.note('Arrastra las tarjetas o usa las flechas para cambiar el orden.'),
        field('Nombre del archivo', name),
      );
      function update() { count.textContent = `${items.length} archivo(s) · ${items.reduce((s, i) => s + i.pdf.numPages, 0)} páginas en total`; }
      ws.setAction('Unir PDF', async () => {
        if (items.length < 2) return DK.toast('Agrega al menos 2 PDF para unirlos.');
        const out = await PDFLib.PDFDocument.create();
        for (let i = 0; i < items.length; i++) {
          DK.progress(`Uniendo ${items[i].name}…`, (i / items.length) * 100);
          await DK.tick();
          const src = await DK.openPdfLib(items[i].bytes);
          (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
        }
        DK.progress('Guardando…', 100);
        const bytes = await DK.savePdf(out);
        ws.finish({ blob: DK.pdfBlob(bytes), name: DK.safeName(name.value || 'unido') + '.pdf', info: `${out.getPageCount()} páginas` });
      }, { icon: 'unir' });
      await add(ws.files);
    },
  });

  /* ---------- Dividir PDF ---------- */
  DK.register({
    id: 'dividir', cat: 'organizar', icon: 'dividir', name: 'Dividir PDF',
    desc: 'Separa un PDF por rangos, cada cierto número de páginas o página por página.',
    keywords: 'separar split cortar', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const f = await DK.openPdfFile(ws.files[0]);
      const total = f.pdf.numPages;
      const grid = DK.pageGrid({ pdf: f.pdf });
      ws.main.append(el('div', { class: 'toolbar' }, [el('span', { class: 'muted small', text: `${f.name} · ${total} páginas` }), ws.restartButton()]), grid.el);

      const rangesBox = el('div', { class: 'formlist' });
      const ranges = [];
      function addRange(a = 1, b = total) {
        const r = { a: el('input', { type: 'number', min: 1, max: total, value: a, class: 'inp' }), b: el('input', { type: 'number', min: 1, max: total, value: b, class: 'inp' }) };
        const row = el('div', { class: 'row2', style: { gridTemplateColumns: '1fr 1fr auto', alignItems: 'end' } }, [
          field(`Rango ${ranges.length + 1}: desde`, r.a), field('hasta', r.b),
          el('button', { class: 'btn ghost sm', html: icon('_trash', 16), title: 'Quitar rango', onclick: () => { ranges.splice(ranges.indexOf(r), 1); row.remove(); } }),
        ]);
        ranges.push(r);
        rangesBox.appendChild(row);
      }
      const half = Math.ceil(total / 2);
      addRange(1, half);
      if (total > 1) addRange(half + 1, total);
      const mergeRanges = DK.checkbox('Unir todos los rangos en un solo PDF', false);
      const every = el('input', { type: 'number', min: 1, max: total, value: Math.min(2, total) });
      const panels = {
        rangos: el('div', { class: 'formlist' }, [rangesBox, el('button', { class: 'btn ghost sm', html: icon('_plus', 16) + 'Agregar rango', onclick: () => addRange(1, total) }), mergeRanges.wrap]),
        fijo: el('div', {}, [field('Separar cada N páginas', every, `Resultado: ${Math.ceil(total / 2)} archivos con 2 páginas`)]),
        todas: DK.note(`Se creará un PDF por cada página (${total} archivos en un .zip).`),
      };
      every.oninput = () => { every.nextSibling.textContent = `Resultado: ${Math.ceil(total / Math.max(1, +every.value || 1))} archivos`; };
      const holder = el('div', {}, [panels.rangos]);
      let mode = 'rangos';
      const seg = DK.segmented([['rangos', 'Por rangos'], ['fijo', 'Cada N páginas'], ['todas', 'Todas']], mode, (v) => { mode = v; holder.innerHTML = ''; holder.appendChild(panels[v]); });
      ws.side.append(seg, holder);

      ws.setAction('Dividir PDF', async () => {
        const src = await DK.openPdfLib(f.bytes);
        let groups = [];
        if (mode === 'rangos') {
          for (const r of ranges) {
            let a = +r.a.value, b = +r.b.value;
            if (!a || !b || a < 1 || b > total) throw new Error(`Revisa los rangos: deben estar entre 1 y ${total}`);
            if (a > b) [a, b] = [b, a];
            groups.push(Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
          }
          if (!groups.length) throw new Error('Agrega al menos un rango.');
          if (mergeRanges.input.checked) groups = [groups.flat()];
        } else if (mode === 'fijo') {
          const n = Math.max(1, +every.value || 1);
          for (let i = 0; i < total; i += n) groups.push(Array.from({ length: Math.min(n, total - i) }, (_, k) => i + k));
        } else {
          groups = Array.from({ length: total }, (_, i) => [i]);
        }
        const base = DK.safeName(DK.baseName(f.name));
        const files = [];
        for (let i = 0; i < groups.length; i++) {
          DK.progress(`Creando archivo ${i + 1} de ${groups.length}…`, (i / groups.length) * 100);
          await DK.tick();
          const g = groups[i];
          const doc = await DK.copyToNew(src, g);
          const label = g.length === 1 ? `pag_${g[0] + 1}` : `pags_${g[0] + 1}-${g[g.length - 1] + 1}`;
          files.push({ name: groups.length === 1 && mergeRanges.input.checked ? `${base}_seleccion.pdf` : `${base}_${label}.pdf`, data: await DK.savePdf(doc), type: 'application/pdf' });
        }
        DK.progress('Empaquetando…', 100);
        const r = await DK.packResult(files, base + '_dividido');
        ws.finish({ ...r, info: `${files.length} archivo(s)` });
      }, { icon: 'dividir' });
    },
  });

  /* ---------- Eliminar / Extraer páginas (comparten selección) ---------- */
  function selectionTool({ id, icon: ic, name, desc, keywords, deleteMode }) {
    DK.register({
      id, cat: 'organizar', icon: ic, name, desc, keywords, ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
      async start(ws) {
        const f = await DK.openPdfFile(ws.files[0]);
        const total = f.pdf.numPages;
        const rangeInp = el('input', { type: 'text', placeholder: 'Ej: 1, 3-5, 8' });
        const info = el('div', { class: 'muted small' });
        const grid = DK.pageGrid({ pdf: f.pdf, mode: 'select', selectedClass: deleteMode ? 'sel-del' : '', selectIcon: deleteMode ? '_x' : '_check', onChange: sync });
        function sync() {
          const sel = grid.items.filter((i) => i.sel).map((i) => i.page - 1);
          rangeInp.value = DK.rangesToText(sel);
          info.textContent = `${sel.length} de ${total} páginas seleccionadas`;
        }
        rangeInp.addEventListener('change', () => {
          try {
            const set = new Set(DK.parseRanges(rangeInp.value, total));
            grid.items.forEach((it) => (it.sel = set.has(it.page - 1)));
            grid.refresh();
            sync();
          } catch (e) { DK.toast(e.message); }
        });
        ws.main.append(el('div', { class: 'toolbar' }, [
          el('span', { class: 'muted small', text: `${f.name} · ${total} páginas — toca las páginas para ${deleteMode ? 'marcarlas para eliminar' : 'seleccionarlas'}` }),
          el('div', { class: 'grp' }, [
            el('button', { class: 'btn ghost sm', text: 'Todas', onclick: () => { grid.items.forEach((i) => (i.sel = true)); grid.refresh(); sync(); } }),
            el('button', { class: 'btn ghost sm', text: 'Ninguna', onclick: () => { grid.items.forEach((i) => (i.sel = false)); grid.refresh(); sync(); } }),
            el('button', { class: 'btn ghost sm', text: 'Pares', onclick: () => { grid.items.forEach((i) => (i.sel = i.page % 2 === 0)); grid.refresh(); sync(); } }),
            el('button', { class: 'btn ghost sm', text: 'Impares', onclick: () => { grid.items.forEach((i) => (i.sel = i.page % 2 === 1)); grid.refresh(); sync(); } }),
            ws.restartButton(),
          ]),
        ]), grid.el);
        let separate = null;
        ws.side.append(field(deleteMode ? 'Páginas a eliminar' : 'Páginas a extraer', rangeInp, 'También puedes escribir los números y presionar Enter.'), info);
        if (!deleteMode) {
          separate = DK.checkbox('Guardar cada página como un PDF separado', false);
          ws.side.append(separate.wrap);
        }
        sync();
        ws.setAction(name, async () => {
          const sel = grid.items.filter((i) => i.sel).map((i) => i.page - 1);
          if (!sel.length) throw new Error('Selecciona al menos una página.');
          const keep = deleteMode ? Array.from({ length: total }, (_, i) => i).filter((i) => !sel.includes(i)) : sel;
          if (!keep.length) throw new Error('No puedes eliminar todas las páginas.');
          DK.progress('Procesando…');
          const src = await DK.openPdfLib(f.bytes);
          const base = DK.safeName(DK.baseName(f.name));
          if (separate && separate.input.checked) {
            const files = [];
            for (const i of keep) files.push({ name: `${base}_pag_${i + 1}.pdf`, data: await DK.savePdf(await DK.copyToNew(src, [i])) });
            const r = await DK.packResult(files, base + '_paginas');
            return ws.finish({ ...r, info: `${files.length} archivo(s)` });
          }
          const doc = await DK.copyToNew(src, keep);
          ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: `${base}_${deleteMode ? 'editado' : 'extraido'}.pdf`, info: `${keep.length} páginas` });
        }, { icon: ic });
      },
    });
  }
  selectionTool({ id: 'eliminar', icon: 'eliminar', name: 'Eliminar páginas', desc: 'Quita las páginas que no necesitas de tu PDF.', keywords: 'borrar quitar', deleteMode: true });
  selectionTool({ id: 'extraer', icon: 'extraer', name: 'Extraer páginas', desc: 'Saca páginas específicas a un PDF nuevo.', keywords: 'sacar seleccionar' });

  /* ---------- Ordenar PDF ---------- */
  DK.register({
    id: 'ordenar', cat: 'organizar', icon: 'ordenar', name: 'Ordenar PDF',
    desc: 'Reordena, rota, elimina o agrega páginas arrastrándolas.',
    keywords: 'organizar mover reordenar paginas', ...PDF_ACCEPT, libs: ['pdfjs', 'pdflib'],
    async start(ws) {
      const sources = [];
      const items = [];
      async function addSource(file) {
        const f = await DK.openPdfFile(file);
        const si = sources.push(f) - 1;
        for (let p = 1; p <= f.pdf.numPages; p++) items.push({ key: `${si}-${p}`, src: si, page: p, rot: 0, pdf: f.pdf, label: sources.length > 1 ? `${String.fromCharCode(65 + si)}${p}` : `${p}` });
      }
      await addSource(ws.files[0]);
      const grid = DK.pageGrid({ pdf: sources[0].pdf, items, mode: 'order', rotate: true, remove: true, onChange: upd });
      const info = el('span', { class: 'muted small' });
      function upd() { info.textContent = `${items.length} páginas`; }
      upd();
      const addPdfBtn = ws.addMoreButton('Agregar otro PDF', async (files) => {
        for (const f of files) await DK.guard(() => addSource(f));
        grid.refresh(); upd();
      });
      ws.main.append(el('div', { class: 'toolbar' }, [info, el('div', { class: 'grp' }, [
        el('button', { class: 'btn ghost sm', text: 'Invertir orden', onclick: () => { items.reverse(); grid.refresh(); } }),
        el('button', { class: 'btn ghost sm', html: icon('_plus', 16) + 'Página en blanco', onclick: () => { items.push({ key: 'b' + Date.now(), blank: true, rot: 0, pdf: sources[0].pdf, page: 1 }); grid.refresh(); upd(); } }),
        addPdfBtn,
      ])]), grid.el);
      ws.side.append(DK.note('Arrastra las páginas para moverlas. En el celular usa las flechas. Puedes rotar, borrar, agregar páginas en blanco u otro PDF.'));
      ws.setAction('Guardar PDF', async () => {
        if (!items.length) throw new Error('No quedan páginas.');
        DK.progress('Armando el PDF…');
        const libs = [];
        for (const s of sources) libs.push(await DK.openPdfLib(s.bytes));
        const out = await PDFLib.PDFDocument.create();
        let lastSize = [595.28, 841.89];
        for (const it of items) {
          if (it.blank) { out.addPage(lastSize); continue; }
          const [p] = await out.copyPages(libs[it.src], [it.page - 1]);
          if (it.rot) p.setRotation(PDFLib.degrees((p.getRotation().angle + it.rot) % 360));
          out.addPage(p);
          const s = p.getSize();
          lastSize = [s.width, s.height];
        }
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(out)), name: DK.safeName(DK.baseName(sources[0].name)) + '_ordenado.pdf', info: `${items.length} páginas` });
      }, { icon: 'ordenar' });
    },
  });

  /* ---------- Escanear a PDF ---------- */
  DK.register({
    id: 'escanear', cat: 'organizar', icon: 'escanear', name: 'Escanear a PDF',
    desc: 'Toma fotos de documentos con la cámara y conviértelas en un PDF nítido.',
    keywords: 'camara foto celular escaner', noUpload: true, accept: 'image/*', multiple: true, check: (f) => !!DK.imageKind(f),
    libs: ['pdflib'],
    async start(ws) {
      const pages = [];
      let defaultFilter = 'documento';
      const list = DK.fileList({ items: pages, rotate: true, onChange: upd, extraButtons: (it, idx, rerender) => [
        el('button', { title: 'Cambiar filtro', html: icon('_sun', 16), onclick: () => {
          const keys = DK.SCAN_FILTERS.map((f) => f[0]);
          it.filter = keys[(keys.indexOf(it.filter) + 1) % keys.length];
          it.meta = DK.SCAN_FILTERS.find((f) => f[0] === it.filter)[1];
          it._thumb = null;
          rerender();
        } }),
      ] });
      const count = el('span', { class: 'muted small' });
      function upd() { count.textContent = pages.length ? `${pages.length} página(s) escaneada(s)` : 'Aún no hay páginas'; }

      async function addImages(files) {
        for (const file of files) {
          try {
            for (const part of await DK.normalizeImage(file)) await addBlob(part.blob, part.name);
          } catch (e) { DK.toast(e.message); }
        }
      }
      async function addBlob(blob, name) {
        const url = URL.createObjectURL(blob);
        const img = await DK.loadImage(url);
        const it = { name: name || `Página ${pages.length + 1}`, img, rot: 0, filter: defaultFilter, meta: DK.SCAN_FILTERS.find((f) => f[0] === defaultFilter)[1] };
        it.thumb = () => {
          if (!it._thumb) { const c = DK.imageToCanvas(img, { maxDim: 360 }); it._thumb = DK.applyScanFilter(c, it.filter); }
          return it._thumb;
        };
        pages.push(it);
        list.refresh();
        upd();
      }

      // Cámara en vivo
      const video = el('video', { autoplay: true, playsinline: true, muted: true });
      const camBox = el('div', { class: 'camera', hidden: true }, [video]);
      let stream = null;
      const btnCam = el('button', { class: 'btn primary', html: icon('_camera', 18) + '<span>Abrir cámara</span>' });
      const btnShot = el('button', { class: 'btn primary', hidden: true, html: icon('_camera', 18) + '<span>Capturar página</span>' });
      const btnStop = el('button', { class: 'btn ghost', hidden: true, text: 'Cerrar cámara' });
      btnCam.onclick = async () => {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } }, audio: false });
          video.srcObject = stream;
          camBox.hidden = false; btnShot.hidden = false; btnStop.hidden = false; btnCam.hidden = true;
        } catch {
          DK.toast('No se pudo abrir la cámara. Usa "Tomar foto" o "Subir imágenes".');
        }
      };
      const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; camBox.hidden = true; btnShot.hidden = true; btnStop.hidden = true; btnCam.hidden = false; };
      btnStop.onclick = stop;
      btnShot.onclick = async () => {
        const c = document.createElement('canvas');
        c.width = video.videoWidth; c.height = video.videoHeight;
        c.getContext('2d').drawImage(video, 0, 0);
        await addBlob(await DK.canvasToBlob(c, 'image/jpeg', 0.95));
        DK.toast(`Página ${pages.length} capturada`, 1500);
      };
      window.addEventListener('hashchange', stop, { once: true });

      const camInput = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: (e) => { addImages(Array.from(e.target.files)); e.target.value = ''; } });
      const upInput = el('input', { type: 'file', accept: 'image/*,.heic,.heif', multiple: true, hidden: true, onchange: (e) => { addImages(Array.from(e.target.files)); e.target.value = ''; } });
      ws.main.append(
        el('div', { class: 'toolbar' }, [el('div', { class: 'grp' }, [
          btnCam, btnShot, btnStop,
          el('button', { class: 'btn ghost', html: icon('_camera', 18) + '<span>Tomar foto</span>', onclick: () => camInput.click() }),
          el('button', { class: 'btn ghost', html: icon('_upload', 18) + '<span>Subir imágenes</span>', onclick: () => upInput.click() }),
        ]), count]),
        camBox, camInput, upInput, el('div', { style: { height: '12px' } }), list.el,
      );
      upd();

      const filterSel = select(DK.SCAN_FILTERS, defaultFilter);
      filterSel.onchange = () => { defaultFilter = filterSel.value; pages.forEach((p) => { p.filter = defaultFilter; p._thumb = null; p.meta = DK.SCAN_FILTERS.find((f) => f[0] === defaultFilter)[1]; }); list.refresh(); };
      const size = select([['a4', 'A4'], ['carta', 'Carta'], ['oficio', 'Oficio'], ['fit', 'Igual a la foto']], 'a4');
      const margin = select([['0', 'Sin margen'], ['14', 'Pequeño'], ['28', 'Normal']], '0');
      const name = el('input', { type: 'text', value: 'escaneo' });
      ws.side.append(
        DK.note('En el celular, "Tomar foto" abre la cámara directamente. Encuadra la hoja sobre un fondo oscuro y con buena luz.'),
        field('Filtro para todas las páginas', filterSel, 'El botón ☀ de cada página cambia su filtro.'),
        field('Tamaño de página', size), field('Margen', margin), field('Nombre del archivo', name),
      );
      ws.setAction('Crear PDF', async () => {
        if (!pages.length) throw new Error('Primero captura o sube al menos una página.');
        const doc = await DK.canvasesToPdf(async (i) => {
          const p = pages[i];
          return DK.applyScanFilter(DK.imageToCanvas(p.img, { rot: p.rot, maxDim: 2600 }), p.filter);
        }, pages.length, { size: size.value, margin: +margin.value, quality: 0.85, onProgress: (i, n) => DK.progress(`Página ${i + 1} de ${n}…`, (i / n) * 100) });
        stop();
        ws.finish({ blob: DK.pdfBlob(await DK.savePdf(doc)), name: DK.safeName(name.value || 'escaneo') + '.pdf', info: `${pages.length} páginas` });
      }, { icon: 'escanear' });
    },
  });
})();
