/* ============ EDITOR ============ */
const ED = {pages: [], objs: [], imgs: {}, zoom: 1, tool: 'select', sel: null, undo: [], redo: [], dirty: false, editing: null, nextId: 1,
  style: {font: 'tajawal', size: 16, bold: false, color: '#111111', align: 'start', stroke: '#dc2626', fill: '', sw: 2, opacity: 1, pen: '#1d4ed8', penW: 3, hl: '#fde047', hlW: 14, white: '#ffffff'}};
const ED_TOOLS = [
  ['select', {ar: 'تحديد', en: 'Select'}, '<path d="M5 3l14 8-6 2-2 6z"/>'],
  ['edittext', {ar: 'تعديل نص', en: 'Edit text'}, '<path d="M4 7V4h11v3"/><path d="M9.5 4v15"/><path d="M7 19h5"/><path d="M15 15l5-5 1.5 1.5-5 5H15z"/>'],
  ['text', {ar: 'نص', en: 'Text'}, '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>'],
  ['image', {ar: 'صورة', en: 'Image'}, '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>'],
  ['sign', {ar: 'توقيع', en: 'Sign'}, '<path d="M3 17c3-3 4-9 6-9s-1 9 2 9 3-5 5-5 1 4 3 4h2"/><path d="M3 21h18"/>'],
  'sep',
  ['pen', {ar: 'قلم', en: 'Draw'}, '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>'],
  ['hl', {ar: 'تظليل', en: 'Highlight'}, '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'],
  ['rect', {ar: 'مستطيل', en: 'Rectangle'}, '<rect x="3" y="5" width="18" height="14" rx="1"/>'],
  ['ellipse', {ar: 'دائرة', en: 'Ellipse'}, '<ellipse cx="12" cy="12" rx="9" ry="7"/>'],
  ['line', {ar: 'خط', en: 'Line'}, '<path d="M4 20 20 4"/>'],
  ['arrow', {ar: 'سهم', en: 'Arrow'}, '<path d="M4 20 20 4"/><path d="M11 4h9v9"/>'],
  'sep',
  ['white', {ar: 'ممحاة بيضاء', en: 'Whiteout'}, '<path d="m7 21-4-4L14 6l7 7-8 8z"/><path d="M7 21h14"/>'],
  ['redact', {ar: 'حجب', en: 'Redact'}, '<rect x="3" y="6" width="18" height="5" rx="1" fill="currentColor"/><path d="M3 16h12"/>']
];
const DRAW_TOOLS = new Set(['pen', 'hl', 'rect', 'ellipse', 'line', 'arrow', 'white', 'redact']);
const zz = () => ED.zoom;

async function openEditor(file, {tool, mode} = {}) {
  busy(t('loading'));
  try {
    ED.file = file; ED.pdfjs = await loadPdfjsFile(file);
    ED.mode = mode || (tool === 'sign' ? 'sign' : tool === 'redact' ? 'redact' : 'edit');
    ED.objs = []; ED.imgs = {}; ED.undo = []; ED.redo = []; ED.sel = null; ED.dirty = false; ED.editing = null;
    ED.pages = [];
    for (let i = 1; i <= ED.pdfjs.numPages; i++) {
      const p = await ED.pdfjs.getPage(i); const vp = p.getViewport({scale: 1});
      ED.pages.push({i: i - 1, W: vp.width, H: vp.height, pdfPage: p, blocks: null});
    }
  } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
  unbusy();
  $('#editor').classList.remove('hidden'); document.body.style.overflow = 'hidden';
  $('#edTitle').textContent = file.name;
  buildEdTools();
  const sc = $('#ed-scroll');
  const maxW = ED.pages[0].W;
  ED.zoom = Math.max(0.3, Math.min(1.6, (Math.min(sc.clientWidth || 9999, window.innerWidth) - 20) / maxW));
  layoutPages();
  setTool(tool === 'sign' ? 'select' : (tool || 'select'));
  if (tool === 'sign') setTimeout(() => signatureDialog(), 250);
}
function closeEditor() {
  $('#editor').classList.add('hidden'); document.body.style.overflow = '';
  $('#ed-scroll').innerHTML = ''; ED.pages.forEach(p => { p.el = null; }); ED.objs = []; ED.imgs = {};
  if (ED.obs) ED.obs.disconnect();
}
function buildEdTools() {
  const bar = $('#edTools'); bar.innerHTML = '';
  ED_TOOLS.forEach(tl => {
    if (tl === 'sep') return bar.append(h('span', {class: 'tb-sep'}));
    const [id, nm, path] = tl;
    bar.append(h('button', {class: 'tb', 'data-tool': id, onclick: () => { if (id === 'image') return addImageFlow(); if (id === 'sign') return signatureDialog(); setTool(id); }, html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`}, h('span', null, tt(nm))));
  });
}
function setTool(id) {
  finishEditing();
  ED.tool = id;
  $$('#edTools .tb').forEach(b => b.classList.toggle('on', b.dataset.tool === id));
  ED.pages.forEach(p => { if (p.layer) { p.layer.classList.toggle('draw', DRAW_TOOLS.has(id)); p.layer.classList.toggle('texting', id === 'text'); } });
  if (id === 'edittext') ED.pages.forEach(p => p.rendered && showHots(p)); else $$('.hot').forEach(e => e.remove());
  if (DRAW_TOOLS.has(id) || id === 'text') select(null);
  renderProps();
}
function layoutPages() {
  const sc = $('#ed-scroll'); sc.innerHTML = '';
  if (ED.obs) ED.obs.disconnect();
  ED.obs = new IntersectionObserver(ents => ents.forEach(en => { if (en.isIntersecting) renderPageCanvas(ED.pages[+en.target.dataset.i]); }), {root: sc, rootMargin: '600px 0px'});
  for (const p of ED.pages) {
    p.canvas = h('canvas'); p.layer = h('div', {class: 'ed-layer'});
    p.el = h('div', {class: 'ed-page', 'data-i': p.i, style: `width:${p.W * zz()}px;height:${p.H * zz()}px`}, p.canvas, p.layer, h('div', {class: 'ed-pno'}, `${p.i + 1} / ${ED.pages.length}`));
    p.rendered = false;
    p.layer.addEventListener('pointerdown', e => onLayerDown(e, p));
    p.layer.classList.toggle('draw', DRAW_TOOLS.has(ED.tool));
    sc.append(p.el); ED.obs.observe(p.el);
    renderObjs(p.i);
  }
  $('#zLbl').textContent = Math.round(zz() * 100) + '%';
}
async function renderPageCanvas(p) {
  const want = zz() * Math.min(2, window.devicePixelRatio || 1);
  if (p.rendered === want || p.rendering) return;
  p.rendering = true;
  try {
    const s = Math.min(want, 4096 / Math.max(p.W, p.H));
    const c = await renderPage(p.pdfPage, s);
    p.canvas.width = c.width; p.canvas.height = c.height; p.canvas.getContext('2d').drawImage(c, 0, 0);
    p.rendered = want; p.renderScale = s;
    if (ED.tool === 'edittext') showHots(p);
  } catch (e) { SSKLogger.warn('PDFSuite', 'Editor page canvas render warning', e.message); }
  p.rendering = false;
}
function setZoom(z) {
  const sc = $('#ed-scroll'); const rel = sc.scrollTop / Math.max(1, sc.scrollHeight);
  ED.zoom = Math.max(0.25, Math.min(4, z));
  finishEditing();
  ED.pages.forEach(p => { p.el.style.width = p.W * zz() + 'px'; p.el.style.height = p.H * zz() + 'px'; p.rendered = false; renderObjs(p.i); $$('.hot', p.layer).forEach(e => e.remove()); });
  ED.obs.disconnect(); ED.pages.forEach(p => ED.obs.observe(p.el));
  sc.scrollTop = rel * sc.scrollHeight;
  $('#zLbl').textContent = Math.round(zz() * 100) + '%';
}
function currentPage() {
  const sc = $('#ed-scroll'); const mid = sc.getBoundingClientRect().top + sc.clientHeight / 2;
  let best = ED.pages[0], bd = 1e9;
  for (const p of ED.pages) { const r = p.el.getBoundingClientRect(); const d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < bd) { bd = d; best = p; } }
  return best;
}

/* ---- undo ---- */
function snap() { return JSON.stringify(ED.objs); }
function pushUndo() { ED.undo.push(snap()); if (ED.undo.length > 60) ED.undo.shift(); ED.redo = []; ED.dirty = true; }
function restore(s) { ED.objs = JSON.parse(s); ED.sel = null; ED.editing = null; ED.pages.forEach(p => renderObjs(p.i)); renderProps(); }
function undo() { finishEditing(); if (!ED.undo.length) return; ED.redo.push(snap()); restore(ED.undo.pop()); }
function redo() { finishEditing(); if (!ED.redo.length) return; ED.undo.push(snap()); restore(ED.redo.pop()); }

/* ---- object geometry ---- */
function bbox(o) {
  if (o.type === 'line' || o.type === 'arrow') return {x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1)};
  if (o.type === 'pen' || o.type === 'hl') { const xs = o.pts.map(p => p[0]), ys = o.pts.map(p => p[1]); const x = Math.min(...xs), y = Math.min(...ys); return {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y}; }
  return {x: o.x, y: o.y, w: o.w || 0, h: o.h || 0};
}
function moveObj(o, dx, dy) {
  if (o.type === 'line' || o.type === 'arrow') { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; }
  else if (o.pts) o.pts = o.pts.map(([x, y]) => [x + dx, y + dy]);
  else { o.x += dx; o.y += dy; }
}
function scaleObj(o, b0, nb) {
  const sx = nb.w / Math.max(1e-3, b0.w), sy = nb.h / Math.max(1e-3, b0.h);
  const map = (x, y) => [nb.x + (x - b0.x) * sx, nb.y + (y - b0.y) * sy];
  if (o.type === 'line' || o.type === 'arrow') { [o.x1, o.y1] = map(o.x1, o.y1); [o.x2, o.y2] = map(o.x2, o.y2); }
  else if (o.pts) o.pts = o.pts.map(([x, y]) => map(x, y));
  else if (o.type === 'text') { o.size = Math.max(4, Math.min(300, o.size * sx)); }
  else { o.x = nb.x; o.y = nb.y; o.w = Math.max(4, nb.w); o.h = Math.max(4, nb.h); }
}

/* ---- rendering objects ---- */
function cssFont(o) { const d = FONT_DEFS[o.font] || FONT_DEFS.tajawal; return d.std ? d.css : `"${d.css}", ${d.name}, Tajawal, sans-serif`; }
function objEl(o) {
  const z = zz(); let el;
  if (o.type === 'text') {
    el = h('div', {class: 'obj obj-text', dir: 'auto'});
    el.textContent = o.text;
    el.style.cssText = `left:${o.x * z}px;top:${o.y * z}px;font-family:${cssFont(o)};font-size:${o.size * z}px;font-weight:${o.bold ? 700 : 400};color:${o.color};opacity:${o.opacity ?? 1};text-align:${o.align || 'start'}`;
  } else if (o.type === 'image') {
    el = h('div', {class: 'obj', style: `left:${o.x * z}px;top:${o.y * z}px;width:${o.w * z}px;height:${o.h * z}px;opacity:${o.opacity ?? 1}`}, h('img', {src: ED.imgs[o.img], draggable: 'false'}));
  } else {
    const b = bbox(o), pad = (o.sw || 2) + 8;
    el = h('div', {class: 'obj', style: `left:${(b.x - pad) * z}px;top:${(b.y - pad) * z}px;width:${(b.w + pad * 2) * z}px;height:${(b.h + pad * 2) * z}px`});
    const vb = `${b.x - pad} ${b.y - pad} ${b.w + pad * 2} ${b.h + pad * 2}`;
    let inner = '';
    const op = o.opacity ?? 1;
    if (o.type === 'rect') inner = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.fill || 'none'}" stroke="${o.stroke || 'none'}" stroke-width="${o.stroke ? o.sw : 0}" opacity="${op}"/>`;
    if (o.type === 'ellipse') inner = `<ellipse cx="${o.x + o.w / 2}" cy="${o.y + o.h / 2}" rx="${o.w / 2}" ry="${o.h / 2}" fill="${o.fill || 'none'}" stroke="${o.stroke || 'none'}" stroke-width="${o.stroke ? o.sw : 0}" opacity="${op}"/>`;
    if (o.type === 'white') inner = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.fill || '#fff'}"/>`;
    if (o.type === 'redact') inner = `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="#000" stroke="#ef4444" stroke-width=".8" stroke-dasharray="3 2"/>`;
    if (o.type === 'line' || o.type === 'arrow') inner = `<path d="${linePath(o)}" stroke="${o.stroke}" stroke-width="${o.sw}" stroke-linecap="round" fill="none" opacity="${op}"/>` + (o.type === 'arrow' ? `<path d="${arrowHead(o)}" fill="${o.stroke}" opacity="${op}"/>` : '');
    if (o.type === 'pen' || o.type === 'hl') inner = `<path d="${penPath(o.pts)}" stroke="${o.stroke}" stroke-width="${o.sw}" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="${op}" ${o.type === 'hl' ? 'style="mix-blend-mode:multiply"' : ''}/>`;
    const thin = o.type === 'pen' || o.type === 'hl' || o.type === 'line' || o.type === 'arrow';
    if (thin) inner += `<path d="${o.pts ? penPath(o.pts) : linePath(o)}" stroke="rgba(0,0,0,0)" stroke-width="${(o.sw || 2) + 14 / z}" fill="none" pointer-events="stroke" style="cursor:move"/>`;
    el.innerHTML = `<svg viewBox="${vb}" preserveAspectRatio="none" style="${o.type === 'hl' ? 'mix-blend-mode:multiply' : ''}">${inner}</svg>`;
    if (thin) el.style.pointerEvents = 'none';
  }
  el.dataset.id = o.id;
  return el;
}
function linePath(o) { return `M${o.x1} ${o.y1}L${o.x2} ${o.y2}`; }
function arrowHead(o) {
  const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), L = Math.max(8, o.sw * 4);
  const p1 = [o.x2 - L * Math.cos(a - 0.45), o.y2 - L * Math.sin(a - 0.45)], p2 = [o.x2 - L * Math.cos(a + 0.45), o.y2 - L * Math.sin(a + 0.45)];
  return `M${o.x2} ${o.y2}L${p1[0]} ${p1[1]}L${p2[0]} ${p2[1]}Z`;
}
function penPath(pts) {
  if (!pts.length) return '';
  if (pts.length < 3) return `M${pts[0][0]} ${pts[0][1]}` + pts.slice(1).map(p => `L${p[0]} ${p[1]}`).join('') + (pts.length === 1 ? `L${pts[0][0] + 0.1} ${pts[0][1]}` : '');
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; d += `Q${pts[i][0]} ${pts[i][1]} ${mx} ${my}`; }
  const l = pts[pts.length - 1]; return d + `L${l[0]} ${l[1]}`;
}
function renderObjs(pi) {
  const p = ED.pages[pi]; if (!p || !p.layer) return;
  $$('.obj', p.layer).forEach(e => e.remove());
  ED.objs.filter(o => o.page === pi).forEach(o => {
    const el = objEl(o); p.layer.append(el);
    if (o.type === 'text') { o.w = el.offsetWidth / zz(); o.h = el.offsetHeight / zz(); }
    if (ED.sel === o.id) decorateSel(el, o);
  });
}
function rerender(o) {
  const p = ED.pages[o.page]; const old = $(`.obj[data-id="${o.id}"]`, p.layer);
  const el = objEl(o);
  if (old) old.replaceWith(el); else p.layer.append(el);
  if (o.type === 'text') { o.w = el.offsetWidth / zz(); o.h = el.offsetHeight / zz(); }
  if (ED.sel === o.id) decorateSel(el, o);
  return el;
}
function decorateSel(el) {
  el.classList.add('sel'); el.style.pointerEvents = 'auto';
  el.append(h('div', {class: 'rh'}));
}
function getObj(id) { return ED.objs.find(o => o.id === id); }
function select(id) {
  if (ED.sel === id) return;
  const prev = ED.sel && getObj(ED.sel);
  ED.sel = id;
  if (prev) rerender(prev);
  const o = id && getObj(id); if (o) rerender(o);
  renderProps();
}
function addObj(o, sel = true) { o.id = 'o' + (ED.nextId++); ED.objs.push(o); rerender(o); if (sel) select(o.id); return o; }
function deleteSel() {
  const o = ED.sel && getObj(ED.sel); if (!o) return;
  pushUndo(); ED.objs = ED.objs.filter(x => x !== o); ED.sel = null; ED.editing = null; renderObjs(o.page); renderProps();
}

/* ---- text editing ---- */
function startEditing(o, selectAll) {
  const p = ED.pages[o.page]; let el = $(`.obj[data-id="${o.id}"]`, p.layer); if (!el) el = rerender(o);
  ED.editing = o.id; ED.editSnap = snap();
  $$('.rh', el).forEach(e => e.remove());
  try { el.contentEditable = 'plaintext-only'; } catch (e) { }
  if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
  el.focus();
  const r = document.createRange(); r.selectNodeContents(el); if (!selectAll) r.collapse(false);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  el.oninput = () => { o.text = el.innerText.replace(/\n$/, ''); o.w = el.offsetWidth / zz(); o.h = el.offsetHeight / zz(); if (o.anchorR != null) { o.x = o.anchorR - o.w; el.style.left = o.x * zz() + 'px'; } };
  el.onblur = () => setTimeout(() => { if (ED.editing === o.id && document.activeElement !== el) finishEditing(); }, 0);
  el.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); el.blur(); } };
}
function finishEditing() {
  if (!ED.editing) return;
  const o = getObj(ED.editing); ED.editing = null;
  if (!o) return;
  const p = ED.pages[o.page]; const el = $(`.obj[data-id="${o.id}"]`, p.layer);
  if (el) o.text = el.innerText.replace(/\n$/, '');
  if (snap() !== ED.editSnap || !o.text.trim()) { ED.undo.push(ED.editSnap); ED.redo = []; ED.dirty = true; }
  if (!o.text.trim()) { ED.objs = ED.objs.filter(x => x !== o); if (ED.sel === o.id) ED.sel = null; renderObjs(o.page); renderProps(); return; }
  rerender(o);
}

/* ---- pointer handling ---- */
function evPt(e, p) { const r = p.layer.getBoundingClientRect(); return [(e.clientX - r.left) / zz(), (e.clientY - r.top) / zz()]; }
function onLayerDown(e, p) {
  if (e.button > 0) return;
  const target = e.target;
  if (target.isContentEditable) return;
  const [x, y] = evPt(e, p);
  const rh = target.closest('.rh'), objE = target.closest('.obj'), hot = target.closest('.hot');
  const wasEditing = !!ED.editing;
  if (ED.editing && !(objE && objE.dataset.id === ED.editing)) finishEditing();
  if (rh && ED.sel) return startDrag(e, p, 'resize', getObj(ED.sel), x, y);
  if (objE && !DRAW_TOOLS.has(ED.tool)) {
    const o = getObj(objE.dataset.id); if (!o) return;
    const already = ED.sel === o.id;
    select(o.id);
    if (o.type === 'text' && (already || ED.tool === 'text')) { // tap again on selected text -> edit
      const st = Date.now(); startDrag(e, p, 'move', o, x, y, moved => { if (!moved && Date.now() - st < 500) startEditing(o); });
      return;
    }
    return startDrag(e, p, 'move', o, x, y);
  }
  if (hot) { e.preventDefault(); return convertHot(p, hot); }
  if (ED.tool === 'text') {
    e.preventDefault();
    if (wasEditing) { select(null); return; }
    pushUndo();
    const s = ED.style;
    const o = addObj({type: 'text', page: p.i, x, y: y - s.size * 0.7, text: L('اكتب هنا', 'Type here'), size: s.size, font: s.font, bold: s.bold, color: s.color, align: s.align, opacity: 1});
    setTimeout(() => startEditing(o, true), 0);
    return;
  }
  if (DRAW_TOOLS.has(ED.tool)) { e.preventDefault(); return startCreate(e, p, x, y); }
  select(null);
}
function startDrag(e, p, mode, o, x0, y0, onEnd) {
  e.preventDefault();
  const b0 = bbox(o), snapBefore = snap(); let moved = false; const orig = JSON.parse(JSON.stringify(o));
  const pid = e.pointerId; p.layer.setPointerCapture(pid);
  const mv = ev => {
    if (ev.pointerId !== pid) return;
    const [x, y] = evPt(ev, p); const dx = x - x0, dy = y - y0;
    if (!moved && Math.hypot(dx, dy) * zz() < 4) return;
    moved = true;
    Object.assign(o, JSON.parse(JSON.stringify(orig)));
    if (mode === 'move') { moveObj(o, dx, dy); o.anchorR = null; }
    else {
      let nw = Math.max(6, b0.w + dx), nh = Math.max(6, b0.h + dy);
      if (o.type === 'image' || o.type === 'text') { const r = b0.h / Math.max(1, b0.w); nh = nw * r; }
      scaleObj(o, b0, {x: b0.x, y: b0.y, w: nw, h: nh});
    }
    rerender(o);
  };
  const up = ev => {
    if (ev.pointerId !== pid) return;
    p.layer.removeEventListener('pointermove', mv); p.layer.removeEventListener('pointerup', up); p.layer.removeEventListener('pointercancel', up);
    if (moved) { ED.undo.push(snapBefore); ED.redo = []; ED.dirty = true; if (mode === 'resize') renderProps(); }
    onEnd && onEnd(moved);
  };
  p.layer.addEventListener('pointermove', mv); p.layer.addEventListener('pointerup', up); p.layer.addEventListener('pointercancel', up);
}
function startCreate(e, p, x0, y0) {
  const s = ED.style, tl = ED.tool;
  const pid = e.pointerId; p.layer.setPointerCapture(pid);
  let o;
  if (tl === 'pen' || tl === 'hl') o = {type: tl, page: p.i, pts: [[x0, y0]], stroke: tl === 'pen' ? s.pen : s.hl, sw: tl === 'pen' ? s.penW : s.hlW, opacity: tl === 'hl' ? 0.5 : s.opacity};
  else if (tl === 'line' || tl === 'arrow') o = {type: tl, page: p.i, x1: x0, y1: y0, x2: x0, y2: y0, stroke: s.stroke, sw: s.sw, opacity: s.opacity};
  else o = {type: tl, page: p.i, x: x0, y: y0, w: 0, h: 0, stroke: tl === 'rect' || tl === 'ellipse' ? s.stroke : '', fill: tl === 'white' ? s.white : tl === 'redact' ? '#000' : s.fill, sw: s.sw, opacity: s.opacity};
  const before = snap();
  o.id = 'o' + (ED.nextId++); ED.objs.push(o);
  let el = rerender(o);
  const mv = ev => {
    if (ev.pointerId !== pid) return;
    const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
    for (const ce of (evs.length ? evs : [ev])) {
      let [x, y] = evPt(ce, p);
      x = Math.max(0, Math.min(p.W, x)); y = Math.max(0, Math.min(p.H, y));
      if (o.pts) { const l = o.pts[o.pts.length - 1]; if (Math.hypot(x - l[0], y - l[1]) > 0.8 / zz()) o.pts.push([x, y]); }
      else if (o.type === 'line' || o.type === 'arrow') { o.x2 = x; o.y2 = y; }
      else { o.x = Math.min(x0, x); o.y = Math.min(y0, y); o.w = Math.abs(x - x0); o.h = Math.abs(y - y0); }
    }
    el = rerender(o);
  };
  const up = ev => {
    if (ev.pointerId !== pid) return;
    p.layer.removeEventListener('pointermove', mv); p.layer.removeEventListener('pointerup', up); p.layer.removeEventListener('pointercancel', up);
    const b = bbox(o);
    if (!o.pts && b.w < 3 && b.h < 3) { // tap -> default size
      if (o.type === 'line' || o.type === 'arrow') { o.x2 = o.x1 + 80; }
      else { o.w = o.type === 'white' || o.type === 'redact' ? 120 : 100; o.h = o.type === 'white' || o.type === 'redact' ? 22 : 70; }
    }
    ED.undo.push(before); ED.redo = []; ED.dirty = true;
    if (o.pts) rerender(o); else { ED.sel = null; select(o.id); }
  };
  p.layer.addEventListener('pointermove', mv); p.layer.addEventListener('pointerup', up); p.layer.addEventListener('pointercancel', up);
}

/* ---- edit existing text ---- */
async function textBlocks(p) {
  if (p.blocks) return p.blocks;
  const tc = await p.pdfPage.getTextContent(); const vp = p.pdfPage.getViewport({scale: 1});
  const items = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const m = pdfjsLib.Util.transform(vp.transform, it.transform);
    const fh = Math.hypot(m[2], m[3]); if (fh < 2) continue;
    if (Math.abs(m[1]) > 0.01 * fh || Math.abs(m[2]) > 0.01 * fh) continue; // skip rotated text
    const sx = Math.hypot(it.transform[0], it.transform[1]) || 1;
    const w = it.width * (Math.hypot(m[0], m[1]) / sx);
    const st = tc.styles[it.fontName] || {};
    items.push({str: it.str, x: m[4], y: m[5], w, h: fh, bold: /bold|black|heavy|semibold/i.test((st.fontFamily || '') + ' ' + it.fontName)});
  }
  items.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const it of items) { const ln = lines.find(l => Math.abs(l.y - it.y) < Math.min(l.h, it.h) * 0.45 && Math.abs(l.h - it.h) < l.h * 0.35); if (ln) ln.items.push(it); else lines.push({y: it.y, h: it.h, items: [it]}); }
  const blocks = [];
  for (const ln of lines) {
    ln.items.sort((a, b) => a.x - b.x);
    let seg = [ln.items[0]];
    const flush = () => {
      const rtl = seg.reduce((s, i) => s + (i.str.match(/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/g) || []).length, 0) > seg.reduce((s, i) => s + (i.str.match(/[A-Za-z]/g) || []).length, 0);
      const ord = rtl ? seg.slice().sort((a, b) => (b.x + b.w) - (a.x + a.w)) : seg;
      let text = '', prev = null;
      for (const it of ord) { if (prev) { const gap = rtl ? prev.x - (it.x + it.w) : it.x - (prev.x + prev.w); if (gap > ln.h * 0.15 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += ' '; } text += it.str; prev = it; }
      const x0 = Math.min(...seg.map(i => i.x)), x1 = Math.max(...seg.map(i => i.x + i.w));
      blocks.push({text: text.trim(), x0, x1, y: ln.y, h: Math.max(...seg.map(i => i.h)), rtl, bold: seg.every(i => i.bold)});
    };
    for (let i = 1; i < ln.items.length; i++) { const a = seg[seg.length - 1], b = ln.items[i]; if (b.x - (a.x + a.w) > ln.h * 1.2) { flush(); seg = [b]; } else seg.push(b); }
    flush();
  }
  p.blocks = blocks; return blocks;
}
async function showHots(p) {
  const blocks = await textBlocks(p);
  if (ED.tool !== 'edittext') return;
  $$('.hot', p.layer).forEach(e => e.remove());
  const z = zz();
  blocks.forEach((b, bi) => {
    if (b.used) return;
    p.layer.append(h('div', {class: 'hot', 'data-b': bi, style: `left:${(b.x0 - 1) * z}px;top:${(b.y - b.h * 0.88) * z}px;width:${(b.x1 - b.x0 + 2) * z}px;height:${b.h * 1.15 * z}px`}));
  });
}
function sampleColors(p, b) {
  // background from just outside the box, text color from darkest pixels inside
  const c = p.canvas, s = p.renderScale || 1, ctx = c.getContext('2d');
  let bg = '#ffffff', fg = '#111111';
  try {
    const bx = Math.max(0, Math.floor((b.x0 - 3) * s)), by = Math.max(0, Math.floor((b.y - b.h * 0.95) * s));
    const d = ctx.getImageData(bx, by, 2, 2).data; bg = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('');
    const ix = Math.floor(b.x0 * s), iy = Math.floor((b.y - b.h * 0.8) * s), iw = Math.max(1, Math.floor((b.x1 - b.x0) * s)), ih = Math.max(1, Math.floor(b.h * s));
    const px = ctx.getImageData(ix, iy, iw, ih).data; const arr = [];
    for (let i = 0; i < px.length; i += 16) arr.push([px[i] + px[i + 1] + px[i + 2], px[i], px[i + 1], px[i + 2]]);
    arr.sort((a, b2) => a[0] - b2[0]); const k = Math.max(1, Math.floor(arr.length * 0.06)); let r = 0, g = 0, bb = 0;
    for (let i = 0; i < k; i++) { r += arr[i][1]; g += arr[i][2]; bb += arr[i][3]; }
    fg = '#' + [r / k, g / k, bb / k].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  } catch (e) { }
  return {bg, fg};
}
function convertHot(p, hotEl) {
  const b = p.blocks[+hotEl.dataset.b]; if (!b) return;
  b.used = true; hotEl.remove();
  pushUndo();
  const {bg, fg} = sampleColors(p, b);
  addObj({type: 'white', page: p.i, x: b.x0 - 2, y: b.y - b.h * 0.98, w: b.x1 - b.x0 + 4, h: b.h * 1.36, fill: bg}, false);
  const font = ED.style.font && !FONT_DEFS[ED.style.font].std ? ED.style.font : 'tajawal';
  const size = Math.round(b.h * 10) / 10;
  const o = addObj({type: 'text', page: p.i, x: b.x0, y: b.y - baselineOffset(font, b.bold, size), text: b.text, size, font, bold: b.bold, color: fg, align: 'start', opacity: 1, anchorR: b.rtl ? b.x1 : null});
  if (b.rtl) { o.x = b.x1 - o.w; rerender(o); }
  startEditing(o);
}

/* ---- images & signatures ---- */
async function fileToDataUrl(file) {
  const t0 = file.type || '';
  if (/png|jpe?g/i.test(t0)) return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
  const bmp = await createImageBitmap(file); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0); return c.toDataURL('image/png');
}
function imgSize(url) { return new Promise((r, j) => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = j; i.src = url; }); }
async function placeImage(url, maxW = 200, kind = 'image') {
  const [w, hh] = await imgSize(url);
  const p = currentPage();
  const id = 'img' + (ED.nextId++); ED.imgs[id] = url;
  const sc = Math.min(maxW / w, (p.H * 0.5) / hh, 1.5);
  const W = w * sc, H = hh * sc;
  const sc2 = $('#ed-scroll'), r = p.el.getBoundingClientRect(), sr = sc2.getBoundingClientRect();
  const visTop = Math.max(0, (sr.top - r.top) / zz()), visBot = Math.min(p.H, (sr.bottom - r.top) / zz());
  const cy = (visTop + visBot) / 2;
  pushUndo();
  setTool('select');
  addObj({type: 'image', page: p.i, img: id, x: (p.W - W) / 2, y: Math.max(0, Math.min(p.H - H, cy - H / 2)), w: W, h: H, opacity: 1, kind});
}
async function addImageFlow() {
  const [f] = await pickFiles('image/*', false); if (!f) return;
  try { await placeImage(await fileToDataUrl(f), 220); } catch (e) { toast(t('err', e.message)); }
}
const PDF_SIGS_STORAGE_KEY = SSKPlatform.requireValue(SSKPlatform.getPlatformConfig(), 'storageKeys.pdfSignatures');
function loadSigs() {
  try {
    const raw = localStorage.getItem(PDF_SIGS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}
function saveSigs(a) {
  try {
    localStorage.setItem(PDF_SIGS_STORAGE_KEY, JSON.stringify(a.slice(0, 6)));
  } catch (_) { }
}
function trimCanvas(c) {
  const ctx = c.getContext('2d'); const {width: w, height: hh} = c; const d = ctx.getImageData(0, 0, w, hh).data;
  let x0 = w, y0 = hh, x1 = 0, y1 = 0;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) return null;
  const pad = 6, o = document.createElement('canvas'); o.width = x1 - x0 + pad * 2; o.height = y1 - y0 + pad * 2;
  o.getContext('2d').drawImage(c, x0 - pad, y0 - pad, o.width, o.height, 0, 0, o.width, o.height); return o;
}
function signatureDialog() {
  const sigPalette = SSKPlatform.requireValue(window.PDF_CFG, 'signaturePalette');
  let color = sigPalette[1];
  const colors = h('div', {class: 'row', style: 'gap:6px'}, sigPalette.map(c => h('button', {type: 'button', style: `width:30px;height:30px;border-radius:4px;border:2px solid ${c === color ? 'var(--pri)' : 'var(--border)'};background:${c}`, onclick: e => { color = c; $$('button', colors).forEach(b => b.style.borderColor = 'var(--border)'); e.currentTarget.style.borderColor = 'var(--pri)'; drawTyped(); }})));
  // draw pad
  const pad = h('canvas', {class: 'sig-pad'}); let strokes = [];
  const padWrap = h('div', null, pad, h('div', {class: 'row', style: 'justify-content:space-between;margin-top:8px'}, h('span', {class: 'kbd'}, L('ارسم توقيعك بإصبعك أو الماوس', 'Draw with your finger or mouse')), h('button', {class: 'btn', type: 'button', onclick: () => { strokes = []; redrawPad(); }}, L('مسح', 'Clear'))));
  const redrawPad = () => { const r = pad.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; pad.width = r.width * dpr; pad.height = r.height * dpr; const c = pad.getContext('2d'); c.scale(dpr, dpr); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = color; c.lineWidth = 2.6; strokes.forEach(s => { c.beginPath(); s.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (s.length === 1) c.lineTo(s[0][0] + .1, s[0][1]); c.stroke(); }); };
  pad.onpointerdown = e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); const r = pad.getBoundingClientRect(); strokes.push([[e.clientX - r.left, e.clientY - r.top]]); redrawPad(); };
  pad.onpointermove = e => { if (!pad.hasPointerCapture(e.pointerId)) return; const r = pad.getBoundingClientRect(); (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach(ce => strokes[strokes.length - 1].push([ce.clientX - r.left, ce.clientY - r.top])); redrawPad(); };
  // typed
  const name = h('input', {type: 'text', dir: 'auto', placeholder: L('اكتب اسمك', 'Type your name')});
  const FONTS = SSKPlatform.requireValue(window.PDF_CFG, 'signatureFonts');
  let tf = 0;
  const fontBtns = h('div', {class: 'sig-fonts'});
  const drawTyped = () => { fontBtns.innerHTML = ''; FONTS.forEach(([f, w], i) => fontBtns.append(h('button', {type: 'button', class: i === tf ? 'on' : '', style: `font-family:'${f}';font-weight:${w};color:${color}`, dir: 'auto', onclick: () => { tf = i; drawTyped(); }}, name.value || L('توقيعي', 'Signature')))); };
  name.oninput = drawTyped; drawTyped();
  const typeWrap = h('div', null, name, fontBtns);
  // upload
  let upUrl = null; const upImg = h('img', {style: 'max-width:100%;max-height:160px;display:none;margin:10px auto'});
  const rmBg = check(L('إزالة الخلفية البيضاء', 'Remove white background'), true);
  const upWrap = h('div', null, h('button', {class: 'btn', type: 'button', onclick: async () => { const [f] = await pickFiles('image/*'); if (!f) return; upUrl = await fileToDataUrl(f); upImg.src = upUrl; upImg.style.display = 'block'; }}, L('اختيار صورة التوقيع', 'Choose signature image')), upImg, rmBg);
  const panes = {draw: padWrap, type: typeWrap, upload: upWrap};
  const holder = h('div');
  let mode = 'draw';
  const tabs = seg([['draw', L('رسم', 'Draw')], ['type', L('كتابة', 'Type')], ['upload', L('رفع صورة', 'Upload')]], 'draw', v => { mode = v; holder.innerHTML = ''; holder.append(panes[v]); if (v === 'draw') setTimeout(redrawPad, 30); });
  tabs.classList.add('sig-tabs');
  const saved = loadSigs();
  const savedRow = saved.length ? h('div', null, h('div', {class: 'lbl', style: 'margin-bottom:6px'}, L('توقيعات محفوظة', 'Saved signatures')), h('div', {class: 'sig-list'}, saved.map((u, i) => h('div', {class: 's', onclick: () => { ov.remove(); placeImage(u, 160, 'sig'); }}, h('img', {src: u}), h('button', {class: 'x', type: 'button', onclick: e => { e.stopPropagation(); saved.splice(i, 1); saveSigs(saved); e.currentTarget.parentNode.remove(); }}, '×'))))) : null;
  const ov = h('div', {class: 'overlay'});
  const done = async () => {
    let url = null;
    if (mode === 'draw') { if (!strokes.length) return toast(L('ارسم توقيعك أولاً', 'Draw your signature first')); const c = trimCanvas(pad); url = c && c.toDataURL('image/png'); }
    if (mode === 'type') {
      const txt = name.value.trim(); if (!txt) return toast(L('اكتب اسمك أولاً', 'Type your name first'));
      const [f, w] = FONTS[tf]; await document.fonts.load(`${w} 80px "${f}"`, txt).catch(() => { });
      const c = document.createElement('canvas'); c.width = 1400; c.height = 300; const x = c.getContext('2d');
      x.font = `${w} 110px "${f}"`; x.fillStyle = color; x.textBaseline = 'middle'; x.direction = BIDI.baseDir(txt); x.textAlign = 'center'; x.fillText(txt, 700, 150);
      const tc = trimCanvas(c); url = tc && tc.toDataURL('image/png');
    }
    if (mode === 'upload') {
      if (!upUrl) return toast(L('اختر صورة أولاً', 'Choose an image first'));
      url = upUrl;
      if (rmBg.input.checked) { const im = new Image(); im.src = upUrl; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { const l = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3; if (l > 215) d.data[i + 3] = 0; else if (l > 160) d.data[i + 3] = Math.round(255 * (215 - l) / 55); } x.putImageData(d, 0, 0); const tcv = trimCanvas(c); url = tcv ? tcv.toDataURL('image/png') : url; }
    }
    if (!url) return;
    saved.unshift(url); saveSigs(saved);
    ov.remove(); placeImage(url, 160, 'sig');
  };
  ov.append(h('div', {class: 'modal'}, h('h3', null, L('إضافة توقيع', 'Add signature')), savedRow, tabs, h('div', {class: 'row', style: 'margin:0 0 10px'}, h('span', {class: 'lbl'}, L('اللون', 'Color')), colors), holder,
    h('div', {class: 'row end'}, h('button', {class: 'btn', type: 'button', onclick: () => ov.remove()}, t('cancel')), h('button', {class: 'btn pri', type: 'button', onclick: done}, L('إدراج التوقيع', 'Insert signature')))));
  ov.addEventListener('pointerdown', e => { if (e.target === ov) ov.remove(); });
  document.body.append(ov);
  holder.append(padWrap); setTimeout(redrawPad, 30);
}

/* ---- properties bar ---- */
function renderProps() {
  const bar = $('#edProps'); if (!bar) return; bar.innerHTML = '';
  const o = ED.sel && getObj(ED.sel);
  const kind = o ? o.type : ED.tool;
  const s = ED.style;
  const apply = (k, v, styleKey) => { s[styleKey || k] = v; if (o) { pushUndo(); o[k] = v; rerender(o); } };
  const grp = (...k) => h('div', {class: 'grp'}, ...k);
  const colorIn = (val, cb) => { const i = h('input', {type: 'color', value: val || '#000000'}); i.oninput = () => cb(i.value, false); i.onchange = () => cb(i.value, true); return i; };
  const live = (k, styleKey) => (v, commit) => { s[styleKey || k] = v; if (o) { if (commit) { pushUndo(); } o[k] = v; rerender(o); } };
  if (kind === 'text') {
    const f = fontSelect(o ? o.font : s.font); f.onchange = () => apply('font', f.value);
    const sz = numInput(o ? Math.round(o.size * 10) / 10 : s.size, 4, 300, 1); sz.style.width = '72px'; sz.onchange = () => apply('size', +sz.value || 12);
    const b = h('button', {class: 'ibtn' + ((o ? o.bold : s.bold) ? ' on' : ''), style: 'font-weight:800', onclick: () => { apply('bold', !(o ? o.bold : s.bold)); renderProps(); }}, 'B');
    const al = (o ? o.align : s.align) || 'start';
    const alBtns = [['start', '<path d="M4 6h16M4 12h10M4 18h14"/>'], ['center', '<path d="M4 6h16M7 12h10M5 18h14"/>'], ['end', '<path d="M4 6h16M10 12h10M6 18h14"/>']].map(([v, pth]) => h('button', {class: 'ibtn' + (al === v ? ' on' : ''), title: v, onclick: () => { apply('align', v); renderProps(); }, html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ${LANG === 'ar' ? 'style="transform:scaleX(-1)"' : ''}>${pth}</svg>`}));
    bar.append(grp(f), grp(h('label', null, L('الحجم', 'Size')), sz), grp(b), grp(colorIn(o ? o.color : s.color, live('color'))), grp(...alBtns));
    if (o) bar.append(grp(h('button', {class: 'btn', onclick: () => startEditing(o)}, L('تعديل النص', 'Edit text'))));
  } else if (kind === 'pen' || kind === 'hl') {
    const isPen = kind === 'pen';
    const w = h('input', {type: 'range', min: isPen ? 1 : 6, max: isPen ? 20 : 40, value: o ? o.sw : (isPen ? s.penW : s.hlW)});
    w.oninput = () => { s[isPen ? 'penW' : 'hlW'] = +w.value; if (o) { o.sw = +w.value; rerender(o); } }; w.onchange = () => { if (o) pushUndo(); };
    bar.append(grp(h('label', null, L('اللون', 'Color')), colorIn(o ? o.stroke : (isPen ? s.pen : s.hl), live('stroke', isPen ? 'pen' : 'hl'))), grp(h('label', null, L('السُمك', 'Width')), w));
    if (!o) bar.append(h('span', {class: 'hint'}, L('ارسم بإصبعك أو بالماوس على الصفحة', 'Draw on the page with your finger or mouse')));
  } else if (['rect', 'ellipse', 'line', 'arrow'].includes(kind)) {
    const w = h('input', {type: 'range', min: 0.5, max: 20, step: 0.5, value: o ? o.sw : s.sw}); w.oninput = () => { s.sw = +w.value; if (o) { o.sw = +w.value; rerender(o); } };
    bar.append(grp(h('label', null, L('الحد', 'Stroke')), colorIn(o ? o.stroke : s.stroke, live('stroke'))), grp(h('label', null, L('السُمك', 'Width')), w));
    if (kind === 'rect' || kind === 'ellipse') {
      const fillOn = !!(o ? o.fill : s.fill);
      const fc = colorIn((o ? o.fill : s.fill) || '#fde68a', live('fill'));
      const ch = h('input', {type: 'checkbox'}); ch.checked = fillOn; ch.onchange = () => { apply('fill', ch.checked ? fc.value : ''); };
      bar.append(grp(h('label', {class: 'check', style: 'margin:0'}, ch, L('تعبئة', 'Fill')), fc));
    }
  } else if (kind === 'white') {
    bar.append(grp(h('label', null, L('لون الغطاء', 'Cover color')), colorIn(o ? o.fill : s.white, live('fill', 'white'))), h('span', {class: 'hint'}, L('اسحب فوق المنطقة المراد إخفاؤها', 'Drag over the area to cover')));
  } else if (kind === 'redact') {
    bar.append(h('span', {class: 'hint'}, L('حدد المناطق الحساسة. عند الحفظ تُحوّل الصفحة إلى صورة ليُحذف النص المحجوب نهائياً.', 'Mark sensitive areas. On save the page is flattened to an image so hidden text is gone for good.')));
  } else if (kind === 'edittext') {
    bar.append(h('span', {class: 'hint'}, L('اضغط على أي نص في الصفحة لتعديله — يدعم العربية والإنجليزية.', 'Tap any text on the page to edit it — Arabic and English supported.')));
  } else if (kind === 'image') {
    const op = h('input', {type: 'range', min: 10, max: 100, value: Math.round((o ? o.opacity : 1) * 100)}); op.oninput = () => { if (o) { o.opacity = +op.value / 100; rerender(o); } }; op.onchange = () => o && pushUndo();
    bar.append(grp(h('label', null, L('الشفافية', 'Opacity')), op));
  } else {
    bar.append(h('span', {class: 'hint'}, L('اختر أداة من الأعلى، أو اضغط على عنصر لتحديده وتحريكه.', 'Pick a tool above, or tap an item to select and move it.')));
  }
  if (o) {
    bar.append(h('span', {class: 'sp', style: 'flex:1'}),
      grp(h('button', {class: 'ibtn', title: L('تكرار', 'Duplicate'), html: svg('copy'), onclick: () => { pushUndo(); const c = JSON.parse(JSON.stringify(o)); moveObj(c, 12, 12); addObj(c); }}),
        h('button', {class: 'ibtn', title: L('حذف', 'Delete'), style: 'color:var(--danger)', html: svg('trash'), onclick: deleteSel})));
  }
}

/* ---- save ---- */
async function edSave() {
  finishEditing();
  if (ED.mode === 'redact' && !ED.objs.some(o => o.type === 'redact')) {
    toast(L('ارسم مستطيل حجب واحد على الأقل فوق النص الحساس قبل الحفظ', 'Mark at least one sensitive area with the Redact tool before saving'));
    return;
  }
  if (ED.mode === 'sign' && !ED.objs.length) {
    toast(L('أدرج توقيعك على الصفحة أولاً قبل الحفظ', 'Place your signature on the page before saving'));
    return;
  }
  busy(t('working')); await raf();
  try {
    const doc = await loadPdfLib(ED.file);
    doc.registerFontkit(fontkit);
    const byPage = new Map();
    ED.objs.forEach(o => { if (!byPage.has(o.page)) byPage.set(o.page, []); byPage.get(o.page).push(o); });
    // 1) true redaction: flatten affected pages
    for (const [pi, objs] of byPage) {
      const reds = objs.filter(o => o.type === 'redact'); if (!reds.length) continue;
      const p = ED.pages[pi];
      const s = Math.min(2.5, 5000 / Math.max(p.W, p.H));
      const c = await renderPage(p.pdfPage, s); const x = c.getContext('2d'); x.fillStyle = '#000';
      reds.forEach(o => x.fillRect(o.x * s, o.y * s, o.w * s, o.h * s));
      const img = await doc.embedJpg(await canvasBytes(c, 'image/jpeg', 0.92));
      const np = doc.insertPage(pi, [p.W, p.H]); np.drawImage(img, {x: 0, y: 0, width: p.W, height: p.H});
      doc.removePage(pi + 1);
    }
    // 2) preload resources
    const fonts = {}, imgs = {};
    for (const o of ED.objs) {
      if (o.type === 'text') { const fk = fontKeyFor(o.font, o.text); const k = fk + (o.bold ? 'b' : 'r'); if (!fonts[k]) fonts[k] = await getFont(doc, fk, o.bold); o.__f = fonts[k]; o.__fk = fk; }
      if (o.type === 'image' && !imgs[o.img]) { const u = ED.imgs[o.img]; imgs[o.img] = /^data:image\/jpe?g/i.test(u) ? await doc.embedJpg(dataUrlToBytes(u)) : await doc.embedPng(dataUrlToBytes(u)); }
    }
    // 3) draw in editor space
    for (const [pi, objs] of byPage) {
      const page = doc.getPage(pi);
      inESpace(page, (W, H) => {
        for (const o of objs) {
          const op = o.opacity ?? 1;
          if (o.type === 'text') {
            BIDI.draw(page, o.text, {x: o.x, y: H - o.y - baselineOffset(o.__fk, o.bold, o.size), size: o.size, font: o.__f, width: o.w, align: o.align || 'start', color: hexToRgb(o.color), opacity: op});
          } else if (o.type === 'image') {
            page.drawImage(imgs[o.img], {x: o.x, y: H - o.y - o.h, width: o.w, height: o.h, opacity: op});
          } else if (o.type === 'rect' || o.type === 'white') {
            const opt = {x: o.x, y: H - o.y - o.h, width: o.w, height: o.h};
            if (o.fill || o.type === 'white') { opt.color = hexToRgb(o.fill || '#ffffff'); opt.opacity = o.type === 'white' ? 1 : op; }
            if (o.stroke && o.type === 'rect') { opt.borderColor = hexToRgb(o.stroke); opt.borderWidth = o.sw; opt.borderOpacity = op; }
            page.drawRectangle(opt);
          } else if (o.type === 'ellipse') {
            const opt = {x: o.x + o.w / 2, y: H - o.y - o.h / 2, xScale: o.w / 2, yScale: o.h / 2};
            if (o.fill) { opt.color = hexToRgb(o.fill); opt.opacity = op; }
            if (o.stroke) { opt.borderColor = hexToRgb(o.stroke); opt.borderWidth = o.sw; opt.borderOpacity = op; }
            page.drawEllipse(opt);
          } else if (o.type === 'line' || o.type === 'arrow') {
            page.drawSvgPath(linePath(o), {x: 0, y: H, borderColor: hexToRgb(o.stroke), borderWidth: o.sw, borderOpacity: op, borderLineCap: LineCapStyle.Round});
            if (o.type === 'arrow') page.drawSvgPath(arrowHead(o), {x: 0, y: H, color: hexToRgb(o.stroke), opacity: op});
          } else if (o.type === 'pen' || o.type === 'hl') {
            const opt = {x: 0, y: H, borderColor: hexToRgb(o.stroke), borderWidth: o.sw, borderOpacity: op, borderLineCap: LineCapStyle.Round};
            if (o.type === 'hl' && PDFLib.BlendMode) opt.blendMode = PDFLib.BlendMode.Multiply;
            page.drawSvgPath(penPath(o.pts), opt);
          }
        }
      });
    }
    ED.objs.forEach(o => { delete o.__f; delete o.__fk; });
    const bytes = await savePdf(doc);
    const suffix = ED.mode === 'sign' ? 'signed' : ED.mode === 'redact' ? 'redacted' : 'edited';
    const outFileName = outName(ED.file, suffix);
    unbusy();
    ED.dirty = false;
    closeEditor();
    if (CUR_TOOL) showResult([{ name: outFileName, data: bytes }]);
    await saveFile(outFileName, bytes);
  } catch (e) { unbusy(); SSKLogger.error('PDFSuite', 'Failed to save edited PDF', e.message || String(e)); if (e.message !== 'cancel') toast(t('err', e.message)); }
}
async function edBack() {
  finishEditing();
  if (ED.dirty && ED.objs.length) {
    const r = await modal(L('تغييرات غير محفوظة', 'Unsaved changes'), h('p', null, L('هل تريد الخروج بدون حفظ التعديلات؟', 'Leave without saving your edits?')), [{label: t('cancel'), ret: false}, {label: L('خروج', 'Leave'), cls: 'danger', ret: true}]);
    if (!r) return;
  }
  closeEditor();
}
function initEditorChrome() {
  $('#edBack').onclick = edBack;
  $('#edSave').onclick = edSave;
  $('#edUndo').onclick = undo; $('#edRedo').onclick = redo;
  $('#zIn').onclick = () => setZoom(zz() * 1.2); $('#zOut').onclick = () => setZoom(zz() / 1.2);
  document.addEventListener('keydown', e => {
    if ($('#editor').classList.contains('hidden')) return;
    const inField = e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inField) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inField) { e.preventDefault(); redo(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !inField && ED.sel) { e.preventDefault(); deleteSel(); }
    else if (e.key === 'Enter' && !inField && ED.sel) { const o = getObj(ED.sel); if (o && o.type === 'text') { e.preventDefault(); startEditing(o); } }
  });
}
