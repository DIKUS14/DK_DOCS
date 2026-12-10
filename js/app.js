/* DKDOCS — inicio, navegación y espacio de trabajo de cada herramienta */
'use strict';

(function () {
  const { el, $, $$, icon } = DK;
  const app = $('#app');
  let current = null; // herramienta abierta

  /* ---------- Inicio ---------- */
  function renderHome() {
    current = null;
    document.title = 'DKDOCS — Herramientas PDF';
    app.innerHTML = '';
    const hero = el('section', { class: 'hero' }, [
      el('h1', {}, ['Todas tus herramientas PDF ', el('span', { class: 'accent', text: 'en un solo lugar' })]),
      el('p', { text: 'Une, divide, comprime, convierte, edita, firma y protege tus PDF. Gratis y privado: todo se procesa en tu dispositivo, nada se sube a internet.' }),
    ]);
    const search = el('input', { type: 'search', placeholder: 'Buscar herramienta… (ej: unir, word, firmar)', class: 'search', 'aria-label': 'Buscar herramienta' });
    const chips = el('div', { class: 'chips' });
    const body = el('div', { class: 'home-body' });
    let activeCat = 'todas';

    const addChip = (id, name) => chips.appendChild(el('button', { class: 'chip' + (id === activeCat ? ' on' : ''), text: name, onclick: (e) => {
      activeCat = id;
      $$('.chip', chips).forEach((c) => c.classList.remove('on'));
      e.currentTarget.classList.add('on');
      draw();
    } }));
    addChip('todas', 'Todas');
    DK.categories.forEach((c) => addChip(c.id, c.name));

    function draw() {
      const q = search.value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      body.innerHTML = '';
      for (const cat of DK.categories) {
        if (activeCat !== 'todas' && cat.id !== activeCat) continue;
        const tools = DK.tools.filter((t) => t.cat === cat.id && (!q || (t.name + ' ' + t.desc + ' ' + (t.keywords || '')).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q)));
        if (!tools.length) continue;
        const grid = el('div', { class: 'tgrid' });
        for (const t of tools) {
          grid.appendChild(el('a', { class: 'tcard', href: '#/' + t.id, style: { '--c': cat.color } }, [
            el('span', { class: 'tico', html: icon(t.icon || t.id, 24) }),
            el('span', { class: 'ttext' }, [el('strong', { text: t.name }), el('small', { text: t.desc })]),
          ]));
        }
        body.appendChild(el('section', { class: 'cat' }, [el('h2', { class: 'cat-title', text: cat.name, style: { color: cat.color } }), grid]));
      }
      if (!body.children.length) body.appendChild(el('p', { class: 'empty', text: 'No encontré herramientas con ese nombre.' }));
    }
    search.addEventListener('input', draw);
    app.append(hero, el('div', { class: 'home-tools' }, [search, chips]), body);
    draw();
  }

  /* ---------- Herramienta ---------- */
  function renderTool(tool) {
    current = tool;
    const cat = DK.categories.find((c) => c.id === tool.cat);
    document.title = tool.name + ' — DKDOCS';
    app.innerHTML = '';
    const root = el('section', { class: 'tool', style: { '--c': cat.color } });
    const head = el('div', { class: 'tool-head' }, [
      el('a', { href: '#/', class: 'back', html: icon('_back', 18) + '<span>Inicio</span>' }),
      el('div', { class: 'tool-title' }, [
        el('span', { class: 'tico big', html: icon(tool.icon || tool.id, 28) }),
        el('div', {}, [el('h1', { text: tool.name }), el('p', { text: tool.longDesc || tool.desc })]),
      ]),
    ]);
    const stage = el('div', { class: 'tool-stage' });
    root.append(head, stage);
    app.appendChild(root);

    const ws = createWorkspace(tool, stage);
    if (tool.noUpload) ws.begin([]);
    else ws.showDrop();
  }

  function filePicker(tool, onFiles, { multiple } = {}) {
    const input = el('input', { type: 'file', accept: tool.accept || '', multiple: multiple ?? tool.multiple, hidden: true });
    input.addEventListener('change', () => { const f = Array.from(input.files || []); input.value = ''; if (f.length) onFiles(f); });
    document.body.appendChild(input);
    return input;
  }

  function filterFiles(tool, files) {
    const ok = files.filter((f) => (tool.check ? tool.check(f) : true));
    const bad = files.filter((f) => !ok.includes(f));
    if (bad.length) DK.toast('Archivos no compatibles con esta herramienta: ' + bad.map((f) => f.name).join(', '), 6000);
    return tool.multiple ? ok : ok.slice(0, 1);
  }

  function createWorkspace(tool, stage) {
    const ws = { tool, files: [] };
    let picker;

    ws.showDrop = function () {
      stage.innerHTML = '';
      picker?.remove();
      picker = filePicker(tool, (f) => accept(f));
      const dz = el('div', { class: 'dropzone', tabindex: 0 }, [
        el('button', { class: 'btn primary xl', html: icon('_upload', 22) + `<span>${tool.dropLabel || 'Seleccionar archivo' + (tool.multiple ? 's' : '')}</span>`, onclick: () => picker.click() }),
        el('p', { class: 'dz-sub', text: 'o arrastra y suelta aquí' + (tool.multiple ? ' (puedes elegir varios)' : '') }),
        tool.acceptLabel ? el('p', { class: 'dz-formats', text: tool.acceptLabel }) : null,
      ]);
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('over'));
      dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); accept(Array.from(e.dataTransfer.files || [])); });
      dz.addEventListener('keydown', (e) => { if (e.key === 'Enter') picker.click(); });
      stage.appendChild(dz);
      if (tool.extraDrop) stage.appendChild(tool.extraDrop(ws));
    };

    function accept(files) {
      const ok = filterFiles(tool, files);
      if (!ok.length) return;
      ws.begin(ok);
    }

    ws.begin = async function (files) {
      ws.files = files;
      stage.innerHTML = '';
      const main = el('div', { class: 'ws-main' });
      const side = el('aside', { class: 'ws-side' });
      const sideBody = el('div', { class: 'side-body' });
      const actionWrap = el('div', { class: 'side-action' });
      side.append(el('h3', { class: 'side-title', text: tool.sideTitle || 'Opciones' }), sideBody, actionWrap);
      stage.appendChild(el('div', { class: 'ws' }, [main, side]));
      ws.main = main;
      ws.side = sideBody;
      ws.sideEl = side;
      ws.action = null;
      ws.setAction = function (label, handler, { icon: ic } = {}) {
        actionWrap.innerHTML = '';
        const b = el('button', { class: 'btn primary xl block', html: (ic ? icon(ic, 20) : '') + `<span>${label}</span>` });
        b.onclick = async () => {
          if (b.disabled) return;
          b.disabled = true;
          try { await DK.guard(handler); } finally { b.disabled = false; }
        };
        actionWrap.appendChild(b);
        ws.action = b;
        return b;
      };
      ws.addMoreButton = function (label, onFiles) {
        const p = filePicker(tool, (f) => { const ok = filterFiles(tool, f); if (ok.length) onFiles(ok); }, { multiple: true });
        return el('button', { class: 'btn ghost', html: icon('_plus', 16) + `<span>${label || 'Agregar más'}</span>`, onclick: () => p.click() });
      };
      ws.restartButton = () => el('button', { class: 'btn ghost', html: icon('_x', 16) + '<span>Cambiar archivo</span>', onclick: () => ws.showDrop() });
      try {
        if (tool.libs) {
          DK.progress('Preparando herramienta…');
          await DK.load(...tool.libs);
          DK.hideProgress();
        }
        await tool.start(ws);
      } catch (err) {
        console.error(err);
        DK.hideProgress();
        DK.toast(DK.friendlyError(err), 7000);
        ws.showDrop();
      }
    };

    /** Muestra la pantalla de resultado: {blob, name, info, extra (elemento), noOpen} */
    ws.finish = function ({ blob, name, info, extra, noDownload }) {
      const prevChildren = Array.from(stage.childNodes);
      prevChildren.forEach((n) => (n.hidden = true));
      const url = blob ? URL.createObjectURL(blob) : null;
      const isPdf = blob && (blob.type === 'application/pdf' || /\.pdf$/i.test(name));
      const box = el('div', { class: 'result' }, [
        el('div', { class: 'result-ok', html: icon('_check', 40) }),
        el('h2', { text: tool.doneText || '¡Listo!' }),
        el('p', { class: 'result-info', text: [name, blob ? DK.formatBytes(blob.size) : '', info].filter(Boolean).join(' · ') }),
        el('div', { class: 'result-actions' }, [
          url && !noDownload ? el('a', { class: 'btn primary xl', href: url, download: name, html: icon('_down', 20) + '<span>Descargar</span>' }) : null,
          url && isPdf ? el('button', { class: 'btn ghost', html: icon('_ext', 16) + '<span>Abrir</span>', onclick: () => window.open(url, '_blank') }) : null,
          el('button', { class: 'btn ghost', html: icon('_back', 16) + '<span>Volver a editar</span>', onclick: () => { box.remove(); prevChildren.forEach((n) => (n.hidden = false)); } }),
          el('button', { class: 'btn ghost', html: icon('_plus', 16) + '<span>Otro archivo</span>', onclick: () => ws.showDrop() }),
        ]),
        extra || null,
      ]);
      stage.appendChild(box);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (url && !noDownload) DK.download(blob, name);
    };
    return ws;
  }

  /* ---------- Router ---------- */
  function route() {
    const id = location.hash.replace(/^#\/?/, '');
    const tool = DK.tools.find((t) => t.id === id);
    if (tool) renderTool(tool);
    else renderHome();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  // Soltar archivos fuera de la zona no debe abrirlos en el navegador
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  // Tema claro/oscuro
  const themeBtn = $('#btnTheme');
  const applyTheme = (t) => {
    document.documentElement.dataset.theme = t;
    themeBtn.innerHTML = icon(t === 'dark' ? '_sun' : '_moon', 18);
    try { localStorage.setItem('dk-theme', t); } catch {}
  };
  let saved = null;
  try { saved = localStorage.getItem('dk-theme'); } catch {}
  applyTheme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  themeBtn.onclick = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

  // Instalar como app
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('#btnInstall').hidden = false; });
  $('#btnInstall').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#btnInstall').hidden = true; };
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  route();
})();
