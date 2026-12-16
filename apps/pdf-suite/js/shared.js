/* ==========================================================================
   SSK Labs — PDF Suite Shared Tool UI Components (Blueprint Mono)
   ========================================================================== */

const IC = {
  merge: '<path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3"/><path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3"/><path d="M12 8v8"/><path d="m9 13 3 3 3-3"/>',
  split: '<path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5"/><path d="M10 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/><path d="M12 2v20" stroke-dasharray="2 2"/>',
  remove: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m9.5 12.5 5 5m0-5-5 5"/>',
  extract: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="m9 15 3-3 3 3"/>',
  organize: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  rotate: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
  compress: '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/>',
  repair: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  jpg: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  pdf2jpg: '<rect x="3" y="3" width="14" height="14" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m17 13-3.5-3.5L6 17"/><path d="M16 19h6"/><path d="m19 16 3 3-3 3"/>',
  img2pdf: '<rect x="3" y="3" width="14" height="14" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m17 13-3.5-3.5L6 17"/><path d="M19 16v6"/><path d="m16 19 3 3 3-3"/>',
  word: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m8 12 1.5 6 2.5-4.5 2.5 4.5L16 12"/>',
  pdf2word: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h7"/><path d="M13 2v5h5"/><path d="m7.5 12 1.2 5 2-3.6 2 3.6 1.2-5"/><path d="M16 16h6"/><path d="m19 13 3 3-3 3"/>',
  word2pdf: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h7"/><path d="M13 2v5h5"/><path d="m7.5 12 1.2 5 2-3.6 2 3.6 1.2-5"/><path d="M19 11v8"/><path d="m16 16 3 3 3-3"/>',
  excel: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m9 12 6 6m0-6-6 6"/>',
  pdf2excel: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h7"/><path d="M13 2v5h5"/><path d="m8 12 5 5m0-5-5 5"/><path d="M16 16h6"/><path d="m19 13 3 3-3 3"/>',
  excel2pdf: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h7"/><path d="M13 2v5h5"/><path d="m8 12 5 5m0-5-5 5"/><path d="M19 11v8"/><path d="m16 16 3 3 3-3"/>',
  ppt: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 18v-6h3a2 2 0 0 1 0 4H9"/>',
  pdf2ppt: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h7"/><path d="M13 2v5h5"/><path d="M8.5 18v-6H11a2 2 0 0 1 0 4H8.5"/><path d="M16 16h6"/><path d="m19 13 3 3-3 3"/>',
  text: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  pdf2text: '<path d="M4 7V4h13v3"/><path d="M8 20h5"/><path d="M10.5 4v16"/><path d="M16 16h6"/><path d="m19 13 3 3-3 3"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
  sign: '<path d="M3 17c3-3 4-9 6-9s-1 9 2 9 3-5 5-5 1 4 3 4h2"/><path d="M3 21h18"/>',
  redact: '<rect x="3" y="5" width="18" height="4" rx="1" fill="currentColor"/><rect x="3" y="12" width="12" height="4" rx="1" fill="currentColor"/><path d="M3 20h8"/>',
  watermark: '<path d="M12 2.7 6.3 9.6a7 7 0 1 0 11.4 0z"/>',
  numbers: '<path d="M4 6h2v6"/><path d="M4 12h4"/><path d="M14 6h4l-4 6h4"/><path d="M4 18h16"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  meta: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  grip: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
  rotL: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 3v6h6"/>',
  rotR: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 15h10l1-15"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  dl: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  reverse: '<path d="M7 4v16"/><path d="m3 8 4-4 4 4"/><path d="M17 20V4"/><path d="m13 16 4 4 4-4"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'
};

const svg = (name, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${IC[name] || ''}</svg>`;
const icon = name => { const s = h('span', { style: 'display:contents', html: svg(name) }); return s.firstChild; };
const ibtn = (name, title, onclick) => h('button', { class: 'ibtn', type: 'button', title, 'aria-label': title, onclick, html: svg(name) });

function isPdfBytes(b) {
  const head = new TextDecoder('latin1').decode(b.subarray(0, 1024));
  return head.includes('%PDF');
}

function isZipBytes(b) {
  return b.length >= 4 && b[0] === 0x50 && b[1] === 0x4B && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07);
}

function isLegacyOleDoc(b) {
  return b.length >= 8 && b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0;
}

async function toFileObjs(files, kind) {
  const out = [];
  for (const f of files) {
    const bytes = await readFile(f);
    if (kind === 'pdf' && !isPdfBytes(bytes)) {
      toast(t('notPdf') + ' — ' + f.name);
      continue;
    }
    if (kind === 'docx') {
      if (isLegacyOleDoc(bytes) || /\.doc$/i.test(f.name)) {
        toast(t('legacyDoc'), 5000);
        continue;
      }
      if (!isZipBytes(bytes)) {
        toast(t('notDocx') + ' — ' + f.name, 4500);
        continue;
      }
    }
    out.push({ name: f.name, bytes, size: f.size, type: f.type });
  }
  return out;
}

const ACCEPT = {
  pdf: 'application/pdf,.pdf',
  img: 'image/*',
  docx: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: '.xlsx,.xls,.csv,.ods'
};

function dropZone(container, { kind = 'pdf', multiple = false, title }, onFiles) {
  const z = h('div', { class: 'drop', tabindex: 0 },
    h('span', { html: svg('upload') }),
    h('h3', null, title || (kind === 'img' ? t('dropImgs') : kind === 'pdf' ? (multiple ? t('dropTitle') : t('dropTitle1')) : t('dropAny'))),
    h('p', null, t('dropSub')),
    h('button', { class: 'btn pri big', type: 'button' }, t('choose'))
  );
  const go = async files => {
    if (!files.length) return;
    if (!multiple) files = files.slice(0, 1);
    busy(t('loading'));
    try {
      const objs = await toFileObjs(files, kind);
      unbusy();
      if (objs.length) onFiles(objs);
    } catch (e) {
      unbusy();
      toast(t('err', e.message));
    }
  };
  z.onclick = async () => go(await pickFiles(ACCEPT[kind], multiple));
  z.ondragover = e => { e.preventDefault(); z.classList.add('over'); };
  z.ondragleave = () => z.classList.remove('over');
  z.ondrop = e => { e.preventDefault(); z.classList.remove('over'); go(Array.from(e.dataTransfer.files)); };
  container.append(z);
  return z;
}

function actionBar(label, onRun) {
  const b = h('button', { class: 'btn pri big', type: 'button' }, label);
  b.onclick = async () => {
    busy(t('working'));
    await raf();
    try {
      await onRun();
    } catch (e) {
      SSKLogger.error('PDFSuite', 'Tool execution error', e.message || String(e));
      if (e.message !== 'cancel') toast(t('err', e.message || e));
    } finally {
      unbusy();
    }
  };
  return h('div', { class: 'actions' }, b);
}

function showResult(outputs, info = {}) {
  const body = $('#tvBody');
  body.innerHTML = '';
  const total = outputs.reduce((s, o) => s + (o.data.size ?? o.data.length ?? 0), 0);
  const res = h('div', { class: 'result' },
    h('div', { class: 'ok', html: svg('check') }),
    h('h3', null, info.title || t('done')),
    h('p', null, info.msg || t('readyDl'))
  );
  if (info.before != null) {
    const pct = Math.round((1 - info.after / info.before) * 100);
    res.append(h('div', { class: 'stat' },
      h('span', null, fmtSize(info.before)),
      h('span', null, '→'),
      h('span', { class: 'down' }, fmtSize(info.after)),
      h('span', { class: 'down' }, pct > 0 ? `−${pct}%` : L('لا تحسن', 'no gain'))
    ));
  }
  const row = h('div', { class: 'row' });
  const zipName = info.zipName || SSKPlatform.requireValue(window.PDF_CFG, 'defaultZipName');
  if (outputs.length === 1) {
    row.append(h('button', { class: 'btn pri big', type: 'button', onclick: () => saveFile(outputs[0].name, outputs[0].data), html: svg('dl') },
      h('span', null, t('download') + ' (' + fmtSize(total) + ')')
    ));
  } else {
    row.append(h('button', {
      class: 'btn pri big',
      type: 'button',
      onclick: async () => {
        busy();
        try { saveFile(zipName, await zipFiles(outputs)); }
        finally { unbusy(); }
      },
      html: svg('dl')
    }, h('span', null, t('download') + ' ZIP (' + outputs.length + ')')));
  }
  res.append(row);
  if (outputs.length > 1) {
    const list = h('div', { class: 'files', style: 'margin-top:16px;text-align:start' });
    outputs.forEach(o => list.append(h('div', { class: 'fitem' },
      h('div', { class: 'nm' }, h('b', null, o.name), h('span', null, fmtSize(o.data.size ?? o.data.length))),
      ibtn('dl', t('download'), () => saveFile(o.name, o.data))
    )));
    res.append(list);
  }
  const row2 = h('div', { class: 'row', style: 'margin-top:16px' },
    h('button', { class: 'btn', type: 'button', onclick: () => openTool(CUR_TOOL.id, true) }, t('again')),
    h('button', { class: 'btn', type: 'button', onclick: () => goHome() }, t('otherTool'))
  );
  if (outputs.length === 1 && /\.pdf$/i.test(outputs[0].name)) {
    row2.prepend(h('button', {
      class: 'btn',
      type: 'button',
      onclick: async () => {
        const d = outputs[0].data;
        const bytes = d instanceof Blob ? new Uint8Array(await d.arrayBuffer()) : d;
        openEditor({ name: outputs[0].name, bytes, size: bytes.length });
      },
      html: svg('edit')
    }, h('span', null, t('editResult'))));
  }
  res.append(row2);
  body.append(res);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function savePdf(doc) { return doc.save({ useObjectStreams: true }); }
function outName(file, suffix, ext = 'pdf') { return baseName(file.name) + (suffix ? '_' + suffix : '') + '.' + ext; }

function rotStyle(rot) {
  const r = ((rot % 360) + 360) % 360;
  return `transform:rotate(${r}deg)${r % 180 ? ' scale(.72)' : ''}`;
}

function makePageGrid(sources, items, opts) {
  const grid = h('div', { class: 'pgrid' });
  const render = () => {
    grid.innerHTML = '';
    items.forEach((it, idx) => {
      const th = h('div', { class: 'th' });
      if (it.blank) th.append(h('div', { class: 'blank', style: rotStyle(it.rot || 0) }));
      else {
        const c = h('canvas', { width: 10, height: 14, style: rotStyle(it.rot || 0) });
        thumbInto(sources[it.src].pdfjs, it.n, c);
        th.append(c);
      }
      const tools = h('div', { class: 'tools' });
      if (opts.rotate) {
        tools.append(
          ibtn('rotL', L('تدوير لليسار', 'Rotate left'), e => { e.stopPropagation(); it.rot = (it.rot || 0) - 90; render(); if (opts.onChange) opts.onChange(); }),
          ibtn('rotR', L('تدوير لليمين', 'Rotate right'), e => { e.stopPropagation(); it.rot = (it.rot || 0) + 90; render(); if (opts.onChange) opts.onChange(); })
        );
      }
      if (opts.del) tools.append(ibtn('trash', L('حذف', 'Delete'), e => { e.stopPropagation(); items.splice(idx, 1); render(); if (opts.onChange) opts.onChange(); }));
      if (opts.dup) tools.append(ibtn('copy', L('تكرار', 'Duplicate'), e => { e.stopPropagation(); items.splice(idx + 1, 0, { ...it }); render(); if (opts.onChange) opts.onChange(); }));
      const label = it.blank ? L('صفحة فارغة', 'Blank') : (sources.length > 1 ? `${String.fromCharCode(65 + it.src)}${it.n}` : String(it.n));
      const pg = h('div', { class: 'pg' + (it.sel ? (opts.selClass === 'del' ? ' del sel' : ' sel') : ''), 'data-i': idx }, th, h('div', { class: 'no' }, label), tools.childNodes.length ? tools : null);
      if (opts.select) {
        pg.prepend(h('div', { class: 'mark', html: it.sel ? svg(opts.selClass === 'del' ? 'x' : 'check') : '' }));
        pg.onclick = () => { it.sel = !it.sel; render(); if (opts.onChange) opts.onChange(); };
      }
      grid.append(pg);
    });
  };
  if (opts.sortable && window.Sortable) {
    Sortable.create(grid, {
      animation: 150,
      delay: 120,
      delayOnTouchOnly: true,
      filter: '.ibtn',
      preventOnFilter: false,
      onEnd: e => {
        const [m] = items.splice(e.oldIndex, 1);
        items.splice(e.newIndex, 0, m);
        render();
        if (opts.onChange) opts.onChange();
      }
    });
  }
  render();
  grid.refresh = render;
  return grid;
}

let THUMB_CHAIN = Promise.resolve();
function thumbInto(pdfjs, n, target) {
  pdfjs.__thumbs = pdfjs.__thumbs || new Map();
  let p = pdfjs.__thumbs.get(n);
  if (!p) {
    p = THUMB_CHAIN = THUMB_CHAIN.then(() => thumbOf(pdfjs, n, 150)).catch(e => {
      SSKLogger.warn('PDFSuite', 'Thumbnail render failed', e.message);
      return null;
    });
    pdfjs.__thumbs.set(n, p);
  }
  p.then(c => {
    if (!c) return;
    target.width = c.width;
    target.height = c.height;
    target.getContext('2d').drawImage(c, 0, 0);
  });
}

async function prepSource(file) {
  const pdfjs = await loadPdfjsFile(file);
  return { file, pdfjs, count: pdfjs.numPages };
}

function fileRow(file, extra, thumbCanvas) {
  return h('div', { class: 'fitem' },
    h('span', { class: 'handle', html: svg('grip') }),
    thumbCanvas || h('canvas'),
    h('div', { class: 'nm' }, h('b', null, file.name), h('span', null, extra)),
    file.__rm ? ibtn('x', t('removeFile'), file.__rm) : null
  );
}
