/* DKDOCS — Utilidades: contador de letras, comparador de texto/código, generador de QR */
'use strict';
(function () {
  const { el, icon, field, select } = DK;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function readTextFile(accept, onText) {
    const inp = el('input', { type: 'file', accept, hidden: true, onchange: async () => { const f = inp.files[0]; inp.value = ''; if (f) onText(await f.text(), f.name); } });
    document.body.appendChild(inp);
    return () => inp.click();
  }

  /* =====================================================================
     Contador de letras
     ===================================================================== */
  const STOP = new Set('de la que el en y a los se del las un por con no una su para es al lo como más mas o pero sus le ya fue este ha si sí porque esta son entre cuando muy sin sobre también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mí antes algunos qué unos yo otro otras otra él tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros mi mis tú te ti tu tus ellas nosotras vosotros vosotras os mío mía míos mías tuyo tuya tuyos tuyas suyo suya suyos suyas nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras esos esas estoy estás está estamos estáis están the of and to in is it that for on was with as be at by this are or an from'.split(' '));

  DK.register({
    id: 'contador', cat: 'utilidades', icon: 'contador', name: 'Contador de letras',
    desc: 'Cuenta letras, caracteres, palabras, líneas y más de cualquier texto.',
    keywords: 'contar caracteres palabras texto letras', noUpload: true, sideTitle: 'Resultados',
    async start(ws) {
      const area = el('textarea', { class: 'inp big-text', placeholder: 'Escribe o pega aquí tu texto…', spellcheck: 'false' });
      const openFile = readTextFile('.txt,.md,.csv,.json,.html,.xml,.js,.css,.sql,.cs,.py,.java,.log', (t) => { area.value = t; update(); });
      const tool = (label, fn) => el('button', { class: 'btn ghost sm', text: label, onclick: () => { area.value = fn(area.value); update(); } });
      ws.main.append(
        el('div', { class: 'toolbar' }, [
          el('div', { class: 'grp' }, [
            el('button', { class: 'btn ghost sm', html: icon('_upload', 16) + 'Abrir .txt', onclick: openFile }),
            el('button', { class: 'btn ghost sm', html: icon('_copy', 16) + 'Copiar', onclick: async () => { try { await navigator.clipboard.writeText(area.value); DK.toast('Texto copiado', 1500); } catch { DK.toast('No se pudo copiar'); } } }),
            el('button', { class: 'btn ghost sm', html: icon('_trash', 16) + 'Limpiar', onclick: () => { area.value = ''; update(); area.focus(); } }),
          ]),
        ]),
        area,
        el('div', { class: 'toolbar', style: { marginTop: '10px' } }, [el('div', { class: 'grp' }, [
          tool('MAYÚSCULAS', (t) => t.toLocaleUpperCase('es')),
          tool('minúsculas', (t) => t.toLocaleLowerCase('es')),
          tool('Tipo Título', (t) => t.toLocaleLowerCase('es').replace(/(^|[\s(¿¡"'])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('es'))),
          tool('Tipo oración', (t) => t.toLocaleLowerCase('es').replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('es'))),
          tool('Quitar tildes', (t) => t.normalize('NFD').replace(/(?!̃)[̀-ͯ]/g, '').normalize('NFC')),
          tool('Quitar espacios dobles', (t) => t.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, '')),
          tool('Quitar saltos de línea', (t) => t.replace(/\s*\n\s*/g, ' ')),
        ])]),
        el('h3', { class: 'sub-title', text: 'Palabras más usadas' }),
        el('div', { class: 'freq', id: 'dkTopWords' }),
        el('h3', { class: 'sub-title', text: 'Frecuencia de letras' }),
        el('div', { class: 'freq', id: 'dkLetters' }),
      );

      const statsBox = el('div', { class: 'statgrid' });
      const search = el('input', { type: 'text', placeholder: 'Ej: a, ñ, hola…' });
      const caseSens = DK.checkbox('Distinguir mayúsculas', false);
      const searchOut = el('div', { class: 'muted small' });
      const ignoreStop = DK.checkbox('Ignorar palabras comunes (de, la, que…)', true);
      ws.side.append(statsBox, field('¿Cuántas veces aparece…?', search), caseSens.wrap, searchOut, ignoreStop.wrap);

      function update() {
        const t = area.value;
        const letters = (t.match(/\p{L}/gu) || []);
        const words = t.match(/[\p{L}\p{N}]+(?:['’\-.][\p{L}\p{N}]+)*/gu) || [];
        const stats = [
          ['Caracteres', t.length],
          ['Sin espacios', t.replace(/\s/g, '').length],
          ['Letras', letters.length],
          ['Palabras', words.length],
          ['Oraciones', (t.match(/[^.!?…\n]+[.!?…]+/g) || []).length + (/[^.!?…\s]\s*$/.test(t) ? 1 : 0)],
          ['Párrafos', t.split(/\n\s*\n/).filter((p) => p.trim()).length],
          ['Líneas', t ? t.split('\n').length : 0],
          ['Números', (t.match(/\p{N}/gu) || []).length],
          ['Espacios', (t.match(/ /g) || []).length],
          ['Vocales', (t.match(/[aeiouáéíóúüAEIOUÁÉÍÓÚÜ]/g) || []).length],
          ['Consonantes', letters.filter((c) => /[b-df-hj-np-tv-zñçB-DF-HJ-NP-TV-ZÑÇ]/.test(c)).length],
          ['Mayúsculas', (t.match(/\p{Lu}/gu) || []).length],
          ['Símbolos', (t.match(/[^\p{L}\p{N}\s]/gu) || []).length],
          ['Lectura', fmtTime(words.length / 200)],
          ['Hablando', fmtTime(words.length / 130)],
        ];
        statsBox.innerHTML = '';
        for (const [k, v] of stats) statsBox.appendChild(el('div', { class: 'stat' }, [el('b', { text: typeof v === 'number' ? v.toLocaleString('es-CO') : v }), k]));
        // Palabras más usadas
        const wc = {};
        for (const w of words) { const k = w.toLocaleLowerCase('es'); if (k.length < 2 || /^\d+$/.test(k) || (ignoreStop.input.checked && STOP.has(k))) continue; wc[k] = (wc[k] || 0) + 1; }
        bars(DK.$('#dkTopWords'), Object.entries(wc).sort((a, b) => b[1] - a[1]).slice(0, 12));
        // Letras
        const lc = {};
        for (const c of letters) { const k = c.toLocaleLowerCase('es'); lc[k] = (lc[k] || 0) + 1; }
        bars(DK.$('#dkLetters'), Object.entries(lc).sort((a, b) => b[1] - a[1]).slice(0, 30));
        doSearch();
      }
      function bars(box, list) {
        box.innerHTML = '';
        if (!list.length) { box.appendChild(el('span', { class: 'muted small', text: 'Aún no hay datos.' })); return; }
        const max = list[0][1];
        for (const [k, v] of list) box.appendChild(el('div', { class: 'fbar' }, [el('span', { class: 'fk', text: k }), el('span', { class: 'ft' }, [el('i', { style: { width: (v / max) * 100 + '%' } })]), el('span', { class: 'fv', text: v })]));
      }
      function fmtTime(min) {
        if (min < 1) return Math.max(0, Math.round(min * 60)) + ' s';
        const m = Math.floor(min), s = Math.round((min - m) * 60);
        return `${m} min${s ? ' ' + s + ' s' : ''}`;
      }
      function doSearch() {
        const q = search.value;
        if (!q) { searchOut.textContent = ''; return; }
        const flags = caseSens.input.checked ? 'g' : 'gi';
        const n = (area.value.match(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags)) || []).length;
        searchOut.innerHTML = `"<b>${esc(q)}</b>" aparece <b>${n}</b> ${n === 1 ? 'vez' : 'veces'}`;
      }
      area.addEventListener('input', update);
      search.addEventListener('input', doSearch);
      caseSens.input.addEventListener('change', doSearch);
      ignoreStop.input.addEventListener('change', update);
      update();
      area.focus();
    },
  });

  /* =====================================================================
     Comparador de texto y código
     ===================================================================== */
  function lcsTable(a, b, eq) {
    const n = a.length, m = b.length;
    const dp = new Uint32Array((n + 1) * (m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * (m + 1) + j] = eq(a[i], b[j]) ? dp[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(dp[(i + 1) * (m + 1) + j], dp[i * (m + 1) + j + 1]);
    return dp;
  }
  /** Diferencia por elementos: devuelve [['=',i,j] | ['-',i] | ['+',j]] */
  function diffSeq(a, b, eq = (x, y) => x === y, limit = 9e6) {
    let pre = 0;
    while (pre < a.length && pre < b.length && eq(a[pre], b[pre])) pre++;
    let suf = 0;
    while (suf < a.length - pre && suf < b.length - pre && eq(a[a.length - 1 - suf], b[b.length - 1 - suf])) suf++;
    const A = a.slice(pre, a.length - suf), B = b.slice(pre, b.length - suf);
    const ops = [];
    for (let i = 0; i < pre; i++) ops.push(['=', i, i]);
    if (A.length * B.length > limit) {
      A.forEach((_, i) => ops.push(['-', pre + i]));
      B.forEach((_, j) => ops.push(['+', pre + j]));
    } else {
      const m = B.length;
      const dp = lcsTable(A, B, eq);
      let i = 0, j = 0;
      while (i < A.length && j < B.length) {
        if (eq(A[i], B[j])) { ops.push(['=', pre + i, pre + j]); i++; j++; }
        else if (dp[(i + 1) * (m + 1) + j] >= dp[i * (m + 1) + j + 1]) { ops.push(['-', pre + i]); i++; }
        else { ops.push(['+', pre + j]); j++; }
      }
      while (i < A.length) ops.push(['-', pre + i++]);
      while (j < B.length) ops.push(['+', pre + j++]);
    }
    for (let k = 0; k < suf; k++) ops.push(['=', a.length - suf + k, b.length - suf + k]);
    return ops;
  }
  const visible = (s) => esc(s).replace(/ /g, '<span class="sp">·</span>').replace(/\t/g, '<span class="sp">→   </span>');
  /** Diferencia carácter por carácter dentro de una línea modificada */
  function charDiff(x, y) {
    const a = Array.from(x), b = Array.from(y);
    const ops = diffSeq(a, b, (p, q) => p === q, 400000);
    let L = '', R = '', changed = 0, mode = null, bufL = '', bufR = '';
    const flush = () => {
      if (mode === '-') L += `<del>${visible(bufL)}</del>`;
      else if (mode === '+') R += `<ins>${visible(bufR)}</ins>`;
      bufL = bufR = '';
    };
    for (const o of ops) {
      if (o[0] === '=') { if (mode) { flush(); mode = null; } L += esc(a[o[1]]); R += esc(b[o[2]]); }
      else if (o[0] === '-') { if (mode !== '-') { flush(); mode = '-'; } bufL += a[o[1]]; changed++; }
      else { if (mode !== '+') { flush(); mode = '+'; } bufR += b[o[1]]; changed++; }
    }
    flush();
    return { L, R, changed };
  }

  DK.register({
    id: 'comparar-texto', cat: 'utilidades', icon: 'comparar-texto', name: 'Comparar texto o código',
    desc: 'Pega dos versiones y mira exactamente qué letras, líneas o espacios cambiaron.',
    keywords: 'diff diferencias codigo comparar texto letras', noUpload: true, sideTitle: 'Opciones',
    async start(ws) {
      const a = el('textarea', { class: 'inp code', placeholder: 'Pega aquí el texto o código ORIGINAL…', spellcheck: 'false', wrap: 'off' });
      const b = el('textarea', { class: 'inp code', placeholder: 'Pega aquí el texto o código MODIFICADO…', spellcheck: 'false', wrap: 'off' });
      const loadA = readTextFile('*', (t) => { a.value = t; });
      const loadB = readTextFile('*', (t) => { b.value = t; });
      const result = el('div', { class: 'diff-out' });
      ws.main.append(
        el('div', { class: 'cmp' }, [
          el('div', { class: 'cmp-col' }, [el('div', { class: 'toolbar' }, [el('h4', { text: 'Original' }), el('button', { class: 'btn ghost sm', html: icon('_upload', 14) + 'Abrir archivo', onclick: loadA })]), a]),
          el('div', { class: 'cmp-col' }, [el('div', { class: 'toolbar' }, [el('h4', { text: 'Modificado' }), el('button', { class: 'btn ghost sm', html: icon('_upload', 14) + 'Abrir archivo', onclick: loadB })]), b]),
        ]),
        el('div', { class: 'toolbar', style: { marginTop: '10px' } }, [
          el('div', { class: 'grp' }, [
            el('button', { class: 'btn ghost sm', html: icon('_swap', 14) + 'Intercambiar', onclick: () => { [a.value, b.value] = [b.value, a.value]; if (result.innerHTML) run(); } }),
            el('button', { class: 'btn ghost sm', html: icon('_trash', 14) + 'Limpiar', onclick: () => { a.value = b.value = ''; result.innerHTML = ''; } }),
          ]),
        ]),
        result,
      );
      const ignoreWs = DK.checkbox('Ignorar espacios y tabulaciones', false);
      const ignoreCase = DK.checkbox('Ignorar mayúsculas/minúsculas', false);
      const onlyDiff = DK.checkbox('Mostrar solo las líneas con cambios', false);
      const live = DK.checkbox('Comparar mientras escribo', true);
      ws.side.append(ignoreWs.wrap, ignoreCase.wrap, onlyDiff.wrap, live.wrap,
        DK.note('Rojo = lo que se quitó del original. Verde = lo que se agregó. Los espacios cambiados se muestran como · para que se vean.'));
      [ignoreWs, ignoreCase, onlyDiff].forEach((c) => c.input.addEventListener('change', () => (a.value || b.value) && run()));
      [a, b].forEach((t) => t.addEventListener('input', () => { if (live.input.checked) { clearTimeout(t._t); t._t = setTimeout(run, 350); } }));
      // Desplazamiento sincronizado de los dos cuadros
      a.addEventListener('scroll', () => { b.scrollTop = a.scrollTop; b.scrollLeft = a.scrollLeft; });

      function norm(s) {
        let x = s;
        if (ignoreWs.input.checked) x = x.replace(/\s+/g, '');
        if (ignoreCase.input.checked) x = x.toLocaleLowerCase('es');
        return x;
      }
      function run() {
        const A = a.value.replace(/\r\n?/g, '\n').split('\n'), B = b.value.replace(/\r\n?/g, '\n').split('\n');
        if (!a.value && !b.value) { result.innerHTML = ''; return; }
        const ops = diffSeq(A, B, (x, y) => norm(x) === norm(y));
        const rows = [];
        let added = 0, removed = 0, modified = 0, chars = 0;
        for (let i = 0; i < ops.length; i++) {
          if (ops[i][0] === '=') {
            const [, ia, ib] = ops[i];
            const same = A[ia] === B[ib];
            if (same) rows.push({ t: 'eq', na: ia + 1, nb: ib + 1, L: esc(A[ia]), R: esc(B[ib]) });
            else { const d = charDiff(A[ia], B[ib]); rows.push({ t: 'soft', na: ia + 1, nb: ib + 1, L: d.L, R: d.R }); }
            continue;
          }
          const dels = [], adds = [];
          while (i < ops.length && ops[i][0] !== '=') { (ops[i][0] === '-' ? dels : adds).push(ops[i][1]); i++; }
          i--;
          const k = Math.max(dels.length, adds.length);
          for (let r = 0; r < k; r++) {
            const ia = dels[r], ib = adds[r];
            if (ia !== undefined && ib !== undefined) {
              const d = charDiff(A[ia], B[ib]);
              chars += d.changed; modified++;
              rows.push({ t: 'mod', na: ia + 1, nb: ib + 1, L: d.L, R: d.R });
            } else if (ia !== undefined) { removed++; chars += A[ia].length; rows.push({ t: 'del', na: ia + 1, L: `<del>${visible(A[ia])}</del>` || '', R: '' }); }
            else { added++; chars += B[ib].length; rows.push({ t: 'add', nb: ib + 1, L: '', R: `<ins>${visible(B[ib])}</ins>` }); }
          }
        }
        const total = added + removed + modified;
        result.innerHTML = '';
        result.append(el('div', { class: 'stats', style: { marginTop: '14px' } }, total ? [
          el('div', { class: 'stat', html: `<b>${modified}</b>líneas modificadas` }),
          el('div', { class: 'stat', html: `<b style="color:#1a9b55">+${added}</b>líneas agregadas` }),
          el('div', { class: 'stat', html: `<b style="color:#d33">−${removed}</b>líneas eliminadas` }),
          el('div', { class: 'stat', html: `<b>${chars}</b>caracteres distintos` }),
        ] : [el('div', { class: 'stat ok-stat', html: `<b>✓ Son iguales</b>${ignoreWs.input.checked || ignoreCase.input.checked ? 'con las opciones elegidas' : 'no hay ninguna diferencia'}` })]));
        if (!total && !rows.some((r) => r.t === 'soft')) return;
        const table = el('table', { class: 'diff' });
        let hidden = 0;
        const show = rows.map((r, idx) => !onlyDiff.input.checked || r.t !== 'eq' || rows.slice(Math.max(0, idx - 1), idx + 2).some((x) => x.t !== 'eq'));
        rows.forEach((r, idx) => {
          if (!show[idx]) { hidden++; return; }
          if (hidden) { table.appendChild(el('tr', { class: 'skip' }, [el('td', { colspan: 4, text: `… ${hidden} línea(s) iguales …` })])); hidden = 0; }
          const tr = el('tr', { class: r.t });
          tr.append(el('td', { class: 'ln', text: r.na || '' }), el('td', { class: 'cd l', html: r.L || '' }), el('td', { class: 'ln', text: r.nb || '' }), el('td', { class: 'cd r', html: r.R || '' }));
          table.appendChild(tr);
        });
        if (hidden) table.appendChild(el('tr', { class: 'skip' }, [el('td', { colspan: 4, text: `… ${hidden} línea(s) iguales …` })]));
        result.appendChild(el('div', { class: 'diff-wrap' }, [table]));
      }
      ws.setAction('Comparar', async () => {
        if (!a.value && !b.value) throw new Error('Pega el texto en los dos cuadros.');
        run();
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, { icon: 'comparar-texto' });
    },
  });

  /* =====================================================================
     Generador de QR
     ===================================================================== */
  const PRESETS = [
    { id: 'clasico', name: 'Clásico', dots: 'square', cs: 'square', cd: 'square', fg: '#000000', bg: '#ffffff' },
    { id: 'redondo', name: 'Redondeado', dots: 'rounded', cs: 'extra-rounded', cd: 'dot', fg: '#1d1d22', bg: '#ffffff' },
    { id: 'puntos', name: 'Puntos', dots: 'dots', cs: 'extra-rounded', cd: 'dot', fg: '#0b3d91', bg: '#ffffff' },
    { id: 'elegante', name: 'Elegante', dots: 'classy-rounded', cs: 'extra-rounded', cd: 'square', fg: '#3b1f5c', bg: '#ffffff' },
    { id: 'degradado', name: 'Degradado', dots: 'rounded', cs: 'extra-rounded', cd: 'dot', fg: '#e5533d', fg2: '#7650e0', bg: '#ffffff' },
    { id: 'marca', name: 'Marca DK', dots: 'extra-rounded', cs: 'extra-rounded', cd: 'dot', fg: '#c93c2a', corner: '#1d1d22', bg: '#fff7f5' },
    { id: 'bosque', name: 'Verde', dots: 'classy', cs: 'square', cd: 'square', fg: '#0f6b4f', bg: '#f2fbf7' },
    { id: 'noche', name: 'Azul noche', dots: 'rounded', cs: 'dot', cd: 'dot', fg: '#0d1b4c', fg2: '#1f6fd1', bg: '#ffffff' },
  ];
  const lum = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contrast = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };

  DK.register({
    id: 'qr', cat: 'utilidades', icon: 'qr', name: 'Generador de QR',
    desc: 'Crea códigos QR con diseño para enlaces, WiFi, WhatsApp y más. Descárgalos como imagen.',
    keywords: 'qr codigo url enlace link wifi whatsapp imagen png svg', noUpload: true, libs: ['qr'], sideTitle: 'Diseño',
    async start(ws) {
      // ---- Contenido ----
      let type = 'url';
      const inp = (attrs) => el('input', { class: 'inp', ...attrs });
      const F = {
        url: inp({ type: 'url', placeholder: 'https://tusitio.com', value: 'https://' }),
        text: el('textarea', { class: 'inp', rows: 3, placeholder: 'Escribe cualquier texto' }),
        ssid: inp({ type: 'text', placeholder: 'Nombre de la red (SSID)' }),
        wpass: inp({ type: 'text', placeholder: 'Contraseña' }),
        wsec: select([['WPA', 'WPA/WPA2/WPA3'], ['WEP', 'WEP'], ['nopass', 'Sin contraseña']], 'WPA', { class: 'inp' }),
        whidden: DK.checkbox('Red oculta', false),
        waNum: inp({ type: 'tel', placeholder: 'Número con indicativo, ej: 573001234567' }),
        waMsg: el('textarea', { class: 'inp', rows: 2, placeholder: 'Mensaje (opcional)' }),
        mailTo: inp({ type: 'email', placeholder: 'correo@ejemplo.com' }),
        mailSub: inp({ type: 'text', placeholder: 'Asunto (opcional)' }),
        mailBody: el('textarea', { class: 'inp', rows: 2, placeholder: 'Mensaje (opcional)' }),
        tel: inp({ type: 'tel', placeholder: '+57 300 123 4567' }),
        vName: inp({ type: 'text', placeholder: 'Nombre' }), vLast: inp({ type: 'text', placeholder: 'Apellido' }),
        vTel: inp({ type: 'tel', placeholder: 'Celular' }), vMail: inp({ type: 'email', placeholder: 'Correo' }),
        vOrg: inp({ type: 'text', placeholder: 'Empresa' }), vTitle: inp({ type: 'text', placeholder: 'Cargo' }), vUrl: inp({ type: 'url', placeholder: 'Sitio web' }),
      };
      const forms = {
        url: [field('Enlace (URL)', F.url)],
        text: [field('Texto', F.text)],
        wifi: [field('Red WiFi', F.ssid), field('Contraseña', F.wpass), field('Seguridad', F.wsec), F.whidden.wrap],
        whatsapp: [field('Número de WhatsApp', F.waNum, 'Incluye el indicativo del país sin el +, por ejemplo 57 para Colombia.'), field('Mensaje', F.waMsg)],
        email: [field('Para', F.mailTo), field('Asunto', F.mailSub), field('Mensaje', F.mailBody)],
        tel: [field('Teléfono', F.tel)],
        vcard: [el('div', { class: 'row2' }, [field('Nombre', F.vName), field('Apellido', F.vLast)]), el('div', { class: 'row2' }, [field('Celular', F.vTel), field('Correo', F.vMail)]), el('div', { class: 'row2' }, [field('Empresa', F.vOrg), field('Cargo', F.vTitle)]), field('Sitio web', F.vUrl)],
      };
      const TYPES = [['url', '_link', 'Enlace'], ['text', '_type', 'Texto'], ['wifi', '_wifi', 'WiFi'], ['whatsapp', '_chat', 'WhatsApp'], ['email', '_mail', 'Correo'], ['tel', '_phone', 'Teléfono'], ['vcard', '_contact', 'Contacto']];
      const typeBar = el('div', { class: 'qr-types' });
      const formBox = el('div', { class: 'formlist' });
      const setType = (t) => {
        type = t;
        DK.$$('button', typeBar).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
        formBox.innerHTML = '';
        forms[t].forEach((x) => formBox.appendChild(x));
        refresh();
      };
      for (const [t, ic, label] of TYPES) typeBar.appendChild(el('button', { 'data-t': t, html: icon(ic, 18) + `<span>${label}</span>`, onclick: () => setType(t) }));

      function content() {
        const v = (x) => x.value.trim();
        const wesc = (s) => s.replace(/([\\;,:"])/g, '\\$1');
        switch (type) {
          case 'url': {
            let u = v(F.url);
            if (!u || u === 'https://') return '';
            if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
            return u;
          }
          case 'text': return F.text.value;
          case 'wifi': return v(F.ssid) ? `WIFI:T:${F.wsec.value};S:${wesc(v(F.ssid))};${F.wsec.value !== 'nopass' ? `P:${wesc(F.wpass.value)};` : ''}${F.whidden.input.checked ? 'H:true;' : ''};` : '';
          case 'whatsapp': { const n = v(F.waNum).replace(/\D/g, ''); return n ? `https://wa.me/${n}${v(F.waMsg) ? '?text=' + encodeURIComponent(v(F.waMsg)) : ''}` : ''; }
          case 'email': {
            if (!v(F.mailTo)) return '';
            const q = [v(F.mailSub) && 'subject=' + encodeURIComponent(v(F.mailSub)), v(F.mailBody) && 'body=' + encodeURIComponent(v(F.mailBody))].filter(Boolean).join('&');
            return `mailto:${v(F.mailTo)}${q ? '?' + q : ''}`;
          }
          case 'tel': return v(F.tel) ? 'tel:' + v(F.tel).replace(/[^\d+]/g, '') : '';
          case 'vcard': {
            if (!v(F.vName) && !v(F.vLast)) return '';
            const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${v(F.vLast)};${v(F.vName)};;;`, `FN:${[v(F.vName), v(F.vLast)].filter(Boolean).join(' ')}`];
            if (v(F.vOrg)) L.push('ORG:' + v(F.vOrg));
            if (v(F.vTitle)) L.push('TITLE:' + v(F.vTitle));
            if (v(F.vTel)) L.push('TEL;TYPE=CELL:' + v(F.vTel));
            if (v(F.vMail)) L.push('EMAIL:' + v(F.vMail));
            if (v(F.vUrl)) L.push('URL:' + v(F.vUrl));
            L.push('END:VCARD');
            return L.join('\n');
          }
        }
        return '';
      }

      // ---- Vista previa ----
      const preview = el('div', { class: 'qr-preview' });
      const badge = el('div', { class: 'qr-badge' });
      const dataOut = el('div', { class: 'qr-data muted small' });
      ws.main.append(
        el('h3', { class: 'sub-title', style: { marginTop: 0 }, text: '1. ¿Qué quieres compartir?' }),
        typeBar, formBox,
        el('h3', { class: 'sub-title', text: '2. Vista previa' }),
        el('div', { class: 'qr-stage' }, [preview, el('div', { class: 'qr-info' }, [badge, dataOut,
          el('div', { class: 'grp', style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px' } }, ['png', 'jpeg', 'svg', 'webp'].map((ext) => el('button', { class: 'btn ghost sm', html: icon('_down', 14) + ext.toUpperCase().replace('JPEG', 'JPG'), onclick: () => DK.guard(() => download(ext)) }))),
        ])]),
      );

      // ---- Diseño ----
      const st = { ...PRESETS[1], logo: null, size: 1000, transparent: false, gradient: false };
      const presetBox = el('div', { class: 'qr-presets' });
      const dots = select([['square', 'Cuadrados'], ['rounded', 'Redondeados'], ['extra-rounded', 'Muy redondeados'], ['dots', 'Puntos'], ['classy', 'Elegante'], ['classy-rounded', 'Elegante redondeado']], st.dots, { class: 'inp' });
      const cs = select([['square', 'Cuadrado'], ['extra-rounded', 'Redondeado'], ['dot', 'Círculo']], st.cs, { class: 'inp' });
      const cd = select([['square', 'Cuadrado'], ['dot', 'Círculo']], st.cd, { class: 'inp' });
      const fg = el('input', { type: 'color', value: st.fg });
      const fg2 = el('input', { type: 'color', value: '#7650e0' });
      const corner = el('input', { type: 'color', value: st.fg });
      const bg = el('input', { type: 'color', value: st.bg });
      const grad = DK.checkbox('Color degradado', false);
      const transp = DK.checkbox('Fondo transparente (PNG/SVG)', false);
      const logoInp = el('input', { type: 'file', accept: 'image/*', class: 'inp' });
      const logoSize = el('input', { type: 'range', min: 15, max: 40, value: 30 });
      const size = select([['600', '600 px'], ['1000', '1000 px'], ['1500', '1500 px'], ['2000', '2000 px (impresión)']], '1000', { class: 'inp' });
      const fg2Field = field('Segundo color', fg2);
      fg2Field.hidden = true;

      function applyPreset(p) {
        Object.assign(st, { dots: p.dots, cs: p.cs, cd: p.cd });
        dots.value = p.dots; cs.value = p.cs; cd.value = p.cd;
        fg.value = p.fg; bg.value = p.bg; corner.value = p.corner || p.fg;
        grad.input.checked = !!p.fg2; if (p.fg2) fg2.value = p.fg2;
        fg2Field.hidden = !grad.input.checked;
        DK.$$('button', presetBox).forEach((b) => b.classList.toggle('on', b.dataset.p === p.id));
        refresh();
      }
      ws.side.append(
        field('Estilos listos', presetBox),
        el('div', { class: 'row2' }, [field('Color', fg), field('Fondo', bg)]),
        el('div', { class: 'row2' }, [field('Color de esquinas', corner), fg2Field]),
        grad.wrap, transp.wrap,
        field('Forma de los puntos', dots),
        el('div', { class: 'row2' }, [field('Marco de esquinas', cs), field('Centro de esquinas', cd)]),
        field('Logo en el centro (opcional)', logoInp),
        field('Tamaño del logo', logoSize),
        el('button', { class: 'btn ghost sm', text: 'Quitar logo', onclick: () => { st.logo = null; logoInp.value = ''; refresh(); } }),
        field('Tamaño de la imagen', size),
      );
      grad.input.addEventListener('change', () => { fg2Field.hidden = !grad.input.checked; refresh(); });
      [dots, cs, cd, fg, fg2, corner, bg, transp.input, logoSize, size].forEach((x) => x.addEventListener(x.type === 'color' || x.type === 'range' ? 'input' : 'change', () => {
        if (x === fg && !corner._touched) corner.value = fg.value;
        if (x === corner) corner._touched = true;
        DK.$$('button', presetBox).forEach((b) => b.classList.remove('on'));
        refresh();
      }));
      logoInp.addEventListener('change', async () => {
        const f = logoInp.files[0];
        if (!f) return;
        const [p] = await DK.normalizeImage(f);
        st.logo = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(p.blob); });
        refresh();
      });

      function options(data, px) {
        const color = fg.value;
        const dotsOptions = { type: dots.value, color };
        if (grad.input.checked) dotsOptions.gradient = { type: 'linear', rotation: Math.PI / 4, colorStops: [{ offset: 0, color: fg.value }, { offset: 1, color: fg2.value }] };
        return {
          width: px, height: px, type: 'canvas', data: data || ' ',
          margin: Math.round(px * 0.06),
          qrOptions: { errorCorrectionLevel: st.logo ? 'H' : 'Q' },
          image: st.logo || undefined,
          imageOptions: { hideBackgroundDots: true, imageSize: +logoSize.value / 100, margin: Math.round(px * 0.008) },
          dotsOptions,
          backgroundOptions: { color: transp.input.checked ? 'rgba(0,0,0,0)' : bg.value },
          cornersSquareOptions: { type: cs.value, color: corner.value },
          cornersDotOptions: { type: cd.value, color: corner.value },
        };
      }
      // Miniaturas de estilos
      for (const p of PRESETS) {
        const btn = el('button', { class: 'qr-preset', 'data-p': p.id, title: p.name, onclick: () => applyPreset(p) });
        const box = el('div');
        btn.append(box, el('span', { text: p.name }));
        presetBox.appendChild(btn);
        new QRCodeStyling({ width: 84, height: 84, type: 'svg', data: 'DKDOCS', margin: 4, qrOptions: { errorCorrectionLevel: 'L' },
          dotsOptions: { type: p.dots, color: p.fg, ...(p.fg2 ? { gradient: { type: 'linear', rotation: Math.PI / 4, colorStops: [{ offset: 0, color: p.fg }, { offset: 1, color: p.fg2 }] } } : {}) },
          backgroundOptions: { color: p.bg }, cornersSquareOptions: { type: p.cs, color: p.corner || p.fg }, cornersDotOptions: { type: p.cd, color: p.corner || p.fg } }).append(box);
      }

      const qr = new QRCodeStyling(options('https://', 300));
      qr.append(preview);
      let seq = 0;
      async function refresh() {
        const data = content();
        const my = ++seq;
        preview.classList.toggle('empty', !data);
        qr.update(options(data || 'DKDOCS', 300));
        dataOut.textContent = data ? (data.length > 140 ? data.slice(0, 140) + '…' : data) : 'Escribe el contenido para generar tu QR.';
        if (!data) { badge.className = 'qr-badge'; badge.textContent = ''; return; }
        // Validación: leer el QR generado como lo haría un celular
        await new Promise((r) => setTimeout(r, 120));
        if (my !== seq) return;
        const res = await verify(data);
        if (my !== seq) return;
        badge.className = 'qr-badge ' + res.level;
        badge.innerHTML = res.html;
      }
      async function verify(data) {
        const warns = [];
        const c = contrast(fg.value, transp.input.checked ? '#ffffff' : bg.value);
        const minC = grad.input.checked ? Math.min(c, contrast(fg2.value, transp.input.checked ? '#ffffff' : bg.value)) : c;
        if (lum(fg.value) > lum(transp.input.checked ? '#ffffff' : bg.value)) warns.push('El color del QR es más claro que el fondo: muchas cámaras no lo leen. Usa un color oscuro sobre fondo claro.');
        else if (minC < 3) warns.push('Poco contraste entre el color y el fondo. Oscurece el color o aclara el fondo.');
        if (transp.input.checked) warns.push('Con fondo transparente, ponlo sobre un fondo claro para que se pueda leer.');
        let readable = false;
        try {
          const qtest = new QRCodeStyling(options(data, 600));
          const blob = await qtest.getRawData('png');
          const img = await DK.loadImage(URL.createObjectURL(blob));
          const cv = document.createElement('canvas');
          cv.width = img.width; cv.height = img.height;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(img, 0, 0);
          const r = jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
          readable = !!r && r.data === data;
        } catch (e) { console.warn(e); }
        if (!readable) return { level: 'bad', html: '✕ <b>No se pudo leer este QR.</b> ' + (warns[0] || 'Prueba un logo más pequeño o un estilo más simple.') };
        if (warns.length) return { level: 'warn', html: '⚠ <b>Se lee, pero ojo:</b> ' + warns[0] };
        return { level: 'ok', html: '✓ <b>QR válido:</b> se probó y se lee correctamente.' };
      }
      async function download(ext) {
        const data = content();
        if (!data) throw new Error('Primero escribe el contenido del QR.');
        const px = +size.value;
        const o = options(data, px);
        if (ext === 'svg') o.type = 'svg';
        if (ext === 'jpeg' && transp.input.checked) o.backgroundOptions.color = bg.value;
        const q = new QRCodeStyling(o);
        const blob = await q.getRawData(ext);
        DK.download(blob, `qr_${type}.${ext === 'jpeg' ? 'jpg' : ext}`);
      }
      Object.values(F).forEach((x) => (x.input || x).addEventListener('input', () => { clearTimeout(refresh._t); refresh._t = setTimeout(refresh, 200); }));
      F.wsec.addEventListener('change', refresh);
      F.whidden.input.addEventListener('change', refresh);

      setType('url');
      applyPreset(PRESETS[1]);
      ws.setAction('Descargar PNG', () => download('png'), { icon: '_down' });
    },
  });
})();
