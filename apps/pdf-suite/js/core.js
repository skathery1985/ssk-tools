/* ==========================================================================
   SSK Labs — PDF Suite Core Engine (Config-Driven, BiDi & Font Shaping)
   ========================================================================== */

const LIB = SSKPlatform.requireValue(window.PDF_CFG, 'lazyLibraries');
const {
  PDFDocument,
  rgb,
  degrees,
  StandardFonts,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  LineCapStyle
} = PDFLib;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of kids.flat()) {
    if (c != null && c !== false) {
      e.append(c.nodeType ? c : document.createTextNode(c));
    }
  }
  return e;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const raf = () => new Promise(r => requestAnimationFrame(() => r()));

function fmtSize(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1048576).toFixed(2) + ' MB';
}

function baseName(n) { return n.replace(/\.[^.]+$/, ''); }

function hexToRgb(hx) {
  const n = parseInt(hx.replace('#', ''), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function b64ToBytes(b) {
  const s = atob(b);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}

const SCRIPT_PROMISES = new Map();
function loadScript(src) {
  if (SCRIPT_PROMISES.has(src)) return SCRIPT_PROMISES.get(src);
  const p = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res();
    s.onerror = () => {
      SCRIPT_PROMISES.delete(src);
      s.remove();
      rej(new Error('Failed to load ' + src));
    };
    document.head.append(s);
  });
  SCRIPT_PROMISES.set(src, p);
  return p;
}

async function readFile(f) { return new Uint8Array(await f.arrayBuffer()); }
function dataUrlToBytes(u) {
  const idx = u.indexOf(',');
  if (idx < 0) return new Uint8Array(0);
  const meta = u.slice(0, idx), payload = u.slice(idx + 1);
  if (/;base64/i.test(meta)) return b64ToBytes(payload.replace(/\s+/g, ''));
  return new TextEncoder().encode(decodeURIComponent(payload));
}
function canvasToBlob(c, type = 'image/jpeg', q = 0.9) { return new Promise(r => c.toBlob(r, type, q)); }
async function canvasBytes(c, type, q) { return new Uint8Array(await (await canvasToBlob(c, type, q)).arrayBuffer()); }
function toArabicDigits(s) { return String(s).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }

function parseRanges(str, max) {
  const out = [];
  String(str).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).split(/[,،;\s]+/).forEach(p => {
    if (!p) return;
    const m = p.match(/^(\d*)\s*[-–]\s*(\d*)$/);
    let a, b;
    if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : max; }
    else if (/^\d+$/.test(p)) { a = b = +p; } else return;
    a = Math.max(1, Math.min(max, a));
    b = Math.max(1, Math.min(max, b));
    if (a > b) [a, b] = [b, a];
    out.push([a, b]);
  });
  return out;
}

function mInv(m) {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

function mMul(m1, m2) {
  return [
    m1[0] * m2[0] + m1[1] * m2[2],
    m1[0] * m2[1] + m1[1] * m2[3],
    m1[2] * m2[0] + m1[3] * m2[2],
    m1[2] * m2[1] + m1[3] * m2[3],
    m1[4] * m2[0] + m1[5] * m2[2] + m2[4],
    m1[4] * m2[1] + m1[5] * m2[3] + m2[5]
  ];
}

function mApply(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }

/* ---------- Unified Bilingual i18n ---------- */
let LANG = SSKPlatform.getLang();
const L = (ar, en) => (LANG === 'ar' ? ar : en);

function t(k, ...a) {
  let s = SSKPlatform.requireValue(window.PDF_CFG, `i18n.${LANG}.${k}`);
  a.forEach((v, i) => { s = s.replace('{' + i + '}', v); });
  return s;
}

function tt(o) {
  return (o && typeof o === 'object') ? SSKPlatform.localize(o) : o;
}

function applyLang() {
  LANG = SSKPlatform.getLang();
  $$('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  $$('[data-tp]').forEach(e => { e.placeholder = t(e.dataset.tp); });
  SSKPlatform.updateDocumentTitle({
    ar: SSKPlatform.requireValue(window.PDF_CFG, 'i18n.ar.pageTitle'),
    en: SSKPlatform.requireValue(window.PDF_CFG, 'i18n.en.pageTitle')
  });
}

/* ---------- Preloaded Embedded TTF & Standard PDF Fonts ---------- */
const FONT_DEFS = Object.assign(
  {},
  SSKPlatform.requireValue(window.PDF_CFG, 'embeddedFonts'),
  SSKPlatform.requireValue(window.PDF_CFG, 'standardFonts')
);

const FONT_BYTES = window.PDF_FONT_BYTES;
const FONT_METRICS = {};

function fontBytes(key, bold) {
  const k = key + (bold ? '_b' : '_r');
  if (!FONT_BYTES || !FONT_BYTES[k]) {
    throw new Error(`Embedded font binary not loaded for "${k}"`);
  }
  return FONT_BYTES[k];
}

function fontMetrics(key, bold) {
  const def = FONT_DEFS[key];
  if (def.std) return { asc: 0.78, desc: 0.22 };
  const k = key + (bold ? '_b' : '_r');
  if (!FONT_METRICS[k]) {
    const f = fontkit.create(fontBytes(key, bold));
    const asc = f.hhea ? f.hhea.ascent : f.ascent;
    const desc = f.hhea ? -f.hhea.descent : -f.descent;
    FONT_METRICS[k] = { asc: asc / f.unitsPerEm, desc: desc / f.unitsPerEm };
  }
  return FONT_METRICS[k];
}

const LINE_H = 1.4;
function baselineOffset(key, bold, size) {
  const m = fontMetrics(key, bold);
  return ((LINE_H - (m.asc + m.desc)) / 2 + m.asc) * size;
}

(async () => {
  const embKeys = Object.keys(SSKPlatform.requireValue(window.PDF_CFG, 'embeddedFonts'));
  for (const key of embKeys) {
    for (const bold of [false, true]) {
      try {
        const ff = new FontFace(FONT_DEFS[key].css, fontBytes(key, bold).buffer.slice(0), { weight: bold ? '700' : '400' });
        await ff.load();
        document.fonts.add(ff);
      } catch (e) {
        SSKLogger.warn('PDFSuite', `Failed to register on-screen FontFace for ${key}`, e.message);
      }
    }
  }
})();

const RTL_RE = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const NON_LATIN_RE = /[^\u0000-\u00FF–—‘’“”•…€]/;

async function getFont(doc, key, bold) {
  doc.__fonts = doc.__fonts || {};
  const k = key + (bold ? 'b' : 'r');
  if (!doc.__fonts[k]) {
    const def = FONT_DEFS[key];
    if (def.std) {
      const map = {
        helvetica: [StandardFonts.Helvetica, StandardFonts.HelveticaBold],
        times: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold],
        courier: [StandardFonts.Courier, StandardFonts.CourierBold]
      };
      doc.__fonts[k] = await doc.embedFont(map[key][bold ? 1 : 0]);
    } else {
      doc.registerFontkit(fontkit);
      doc.__fonts[k] = await doc.embedFont(fontBytes(key, bold));
      doc.__fonts[k].__shaping = true;
      const fk = doc.__fonts[k].embedder && doc.__fonts[k].embedder.font;
      if (fk && !fk.__patched) {
        const orig = fk.layout.bind(fk);
        fk.layout = (...a) => {
          const r = orig(...a);
          r.glyphs.forEach(g => {
            if (!g.__rev && g.codePoints && g.codePoints.length > 1 && g.codePoints.every(c => c >= 0x600 && c <= 0x6FF)) {
              g.codePoints = g.codePoints.slice().reverse();
              g.__rev = true;
            }
          });
          return r;
        };
        fk.__patched = true;
      }
    }
  }
  return doc.__fonts[k];
}

function fontKeyFor(key, text) {
  return FONT_DEFS[key].std && NON_LATIN_RE.test(text) ? 'tajawal' : key;
}

function sanitizePdfText(text, keepNewlines = true) {
  let s = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\uFEFF\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[\uF000-\uF0FF▪▫■□◦‣⁃]/g, '•')
    .replace(/ک/g, 'ك')
    .replace(/[یى]/g, m => (m === 'ی' ? 'ي' : m))
    .replace(/ۀ/g, 'ه');
  return keepNewlines ? s : s.replace(/\n+/g, ' ');
}

/* ---------- BiDi Text Layout & Drawing for pdf-lib ---------- */
const BIDI = (function () {
  const bidi = bidi_js();
  const MIR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«', '‹': '›', '›': '‹' };

  function baseDir(text, pref) {
    if (pref === 'rtl' || pref === 'ltr') return pref;
    const m = String(text ?? '').match(/[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]|[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/);
    return m && RTL_RE.test(m[0]) ? 'rtl' : (m ? 'ltr' : (LANG === 'ar' ? 'rtl' : 'ltr'));
  }

  function visualRuns(line, base, shaping) {
    line = sanitizePdfText(line, false);
    if (!line) return [];
    const emb = bidi.getEmbeddingLevels(line, base);
    const lv = emb.levels;
    const chars = line.split('');
    const mchars = chars.map((c, i) => (lv[i] % 2 && MIR[c]) || c);
    const runs = [];
    let s = 0;
    for (let i = 1; i <= chars.length; i++) {
      if (i === chars.length || lv[i] !== lv[s]) {
        runs.push({ text: chars.slice(s, i).join(''), mtext: mchars.slice(s, i).join(''), level: lv[s] });
        s = i;
      }
    }
    let max = 0, minOdd = 99;
    runs.forEach(r => { max = Math.max(max, r.level); if (r.level % 2) minOdd = Math.min(minOdd, r.level); });
    for (let L = max; L >= minOdd && L > 0; L--) {
      for (let i = 0; i < runs.length;) {
        if (runs[i].level >= L) {
          let j = i;
          while (j < runs.length && runs[j].level >= L) j++;
          const seg = runs.slice(i, j).reverse();
          runs.splice(i, j - i, ...seg);
          i = j;
        } else i++;
      }
    }
    runs.forEach(r => {
      const hasR = RTL_RE.test(r.text);
      if (!shaping) { if (r.level % 2) r.text = Array.from(r.mtext).reverse().join(''); return; }
      if (r.level % 2 && !hasR) r.text = Array.from(r.mtext).reverse().join('');
      else if (r.level % 2) r.text = r.mtext;
      else if (hasR) r.text = Array.from(r.text).reverse().join('');
    });
    return runs;
  }

  const isShaping = font => !!(font && font.__shaping);
  function lineWidth(runs, font, size) { return runs.reduce((w, r) => w + font.widthOfTextAtSize(r.text, size), 0); }
  function measureLine(ln, font, size, dir) { return lineWidth(visualRuns(ln, baseDir(ln, dir), isShaping(font)), font, size); }
  function measure(text, font, size, dir) { return Math.max(0, ...sanitizePdfText(text, true).split('\n').map(ln => measureLine(ln, font, size, dir))); }

  function draw(page, text, o) {
    const lines = sanitizePdfText(text, true).split('\n');
    const lh = (o.lineHeight || LINE_H) * o.size;
    const ang = (o.rotate || 0) * Math.PI / 180, cs = Math.cos(ang), sn = Math.sin(ang);
    const shaping = isShaping(o.font);
    const widths = lines.map(ln => measureLine(ln, o.font, o.size, o.dir));
    const bw = o.width == null ? Math.max(0, ...widths) : o.width;
    lines.forEach((ln, i) => {
      const dir = baseDir(ln, o.dir);
      const runs = visualRuns(ln, dir, shaping);
      const w = widths[i];
      let al = o.align || 'start';
      if (al === 'start') al = dir === 'rtl' ? 'right' : 'left';
      if (al === 'end') al = dir === 'rtl' ? 'left' : 'right';
      let lx = al === 'right' ? bw - w : al === 'center' ? (bw - w) / 2 : 0;
      const ly = -i * lh;
      runs.forEach(r => {
        if (!r.text) return;
        const rw = o.font.widthOfTextAtSize(r.text, o.size);
        if (r.text.trim()) {
          const X = o.x + lx * cs - ly * sn, Y = o.y + lx * sn + ly * cs;
          page.drawText(r.text, { x: X, y: Y, size: o.size, font: o.font, color: o.color || rgb(0, 0, 0), opacity: o.opacity ?? 1, rotate: degrees(o.rotate || 0) });
        }
        lx += rw;
      });
    });
    return { width: bw, height: lines.length * lh };
  }

  function wrap(text, font, size, maxW) {
    const out = [];
    const safeMaxW = Math.max(12, maxW);
    sanitizePdfText(text, true).split('\n').forEach(par => {
      const words = par.split(/(\s+)/);
      let cur = '';
      for (const w of words) {
        const test = cur + w;
        if (!cur || measureLine(test.trim(), font, size) <= safeMaxW) { cur = test; continue; }
        out.push(cur.trim());
        cur = w.trimStart();
        while (cur && measureLine(cur, font, size) > safeMaxW && cur.length > 1) {
          let k = cur.length;
          while (k > 1 && measureLine(cur.slice(0, k), font, size) > safeMaxW) k--;
          out.push(cur.slice(0, k));
          cur = cur.slice(k);
        }
      }
      out.push(cur.trim());
    });
    return out;
  }

  return { draw, measure, wrap, baseDir };
})();

/* ---------- pdf.js Worker & Rendering ---------- */
const PDFJS_READY = (async () => {
  pdfjsLib.GlobalWorkerOptions.workerSrc = LIB.pdfjsWorker;
  const ok = await new Promise(res => {
    try {
      const w = new Worker(URL.createObjectURL(new Blob([`try{importScripts('${LIB.pdfjsWorker}');postMessage(1)}catch(e){postMessage(0)}`], { type: 'text/javascript' })));
      const to = setTimeout(() => { res(false); w.terminate(); }, 20000);
      w.onmessage = e => { clearTimeout(to); w.terminate(); res(e.data === 1); };
      w.onerror = () => { clearTimeout(to); res(false); };
    } catch (_) { res(false); }
  });
  if (ok) {
    pdfjsLib.GlobalWorkerOptions.workerPort = new Worker(URL.createObjectURL(new Blob([`importScripts('${LIB.pdfjsWorker}')`], { type: 'text/javascript' })));
  } else {
    await loadScript(LIB.pdfjsWorker);
  }
})();

async function openPdfjs(bytes, password) {
  await PDFJS_READY;
  const task = pdfjsLib.getDocument({ data: bytes.slice(0), password: password || undefined, isEvalSupported: false, useSystemFonts: true });
  return task.promise;
}

async function renderPage(pdfPage, scale, canvas) {
  const vp = pdfPage.getViewport({ scale });
  canvas = canvas || document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
  return canvas;
}

async function thumbOf(pdfjsDoc, n, maxW = 160) {
  const p = await pdfjsDoc.getPage(n);
  const vp = p.getViewport({ scale: 1 });
  const scale = Math.min(maxW / vp.width, (maxW * 1.4) / vp.height) * (window.devicePixelRatio > 1 ? 1.5 : 1);
  return renderPage(p, scale);
}

/* ---------- Password Handling ---------- */
async function askPassword(name) {
  return modalPrompt(t('pwNeeded'), t('pwFor', name), '', 'password');
}

async function loadPdfLib(file, opts = {}) {
  let pw = file.password;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const doc = await PDFDocument.load(file.bytes, { password: pw, ignoreEncryption: false, updateMetadata: false, throwOnInvalidObject: false, ...opts });
      file.password = pw;
      return doc;
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (/encrypt|password/i.test(msg)) {
        if (attempt > 0 && pw != null) toast(t('pwWrong'));
        pw = await askPassword(file.name);
        if (pw == null) throw new Error('cancel');
        continue;
      }
      throw e;
    }
  }
  throw new Error(t('pwWrong'));
}

async function loadPdfjsFile(file) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await openPdfjs(file.bytes, file.password);
    } catch (e) {
      if (e && e.name === 'PasswordException') {
        if (attempt > 0) toast(t('pwWrong'));
        const pw = await askPassword(file.name);
        if (pw == null) throw new Error('cancel');
        file.password = pw;
        continue;
      }
      throw e;
    }
  }
  throw new Error(t('pwWrong'));
}

/* ---------- Downloads & ZIP Bundling ---------- */
async function saveFile(name, data) {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  SSKLogger.info('PDFSuite', `Saved output file: ${name}`);
  return true;
}

async function zipFiles(list) {
  const z = new JSZip();
  const used = {};
  list.forEach(f => {
    let n = f.name;
    if (used[n]) {
      n = baseName(n) + '_' + (used[n]++) + n.slice(baseName(n).length);
    } else {
      used[n] = 1;
    }
    z.file(n, f.data);
  });
  return z.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/* ---------- Blueprint Mono UI Helpers ---------- */
function toast(msg, ms = 3000) {
  SSKPlatform.toast(msg, null, ms);
}

let BUSY = null;
function busy(msg) {
  if (!BUSY) {
    BUSY = h('div', { class: 'overlay' },
      h('div', { class: 'modal', style: 'text-align:center;max-width:360px' },
        h('div', { class: 'spin' }),
        h('div', { class: 'bmsg', style: 'font-weight:800' }),
        h('div', { class: 'prog' }, h('i'))
      )
    );
    document.body.append(BUSY);
  }
  $('.bmsg', BUSY).textContent = msg || t('working');
  $('.prog i', BUSY).style.width = '0%';
}

function progress(frac, msg) {
  if (!BUSY) return;
  $('.prog i', BUSY).style.width = Math.round(frac * 100) + '%';
  if (msg) $('.bmsg', BUSY).textContent = msg;
}

function unbusy() {
  if (BUSY) BUSY.remove();
  BUSY = null;
}

function modal(title, body, buttons) {
  return new Promise(res => {
    const ov = h('div', { class: 'overlay' });
    const close = v => { ov.remove(); res(v); };
    const row = h('div', { class: 'row end' }, buttons.map(b =>
      h('button', {
        class: 'btn ' + (b.cls || ''),
        type: 'button',
        onclick: async () => {
          const v = b.value ? await b.value() : b.ret;
          if (v !== undefined || !b.value) close(v);
        }
      }, b.label)
    ));
    ov.append(h('div', { class: 'modal' }, h('h3', null, title), body, row));
    ov.addEventListener('click', e => { if (e.target === ov) close(null); });
    document.body.append(ov);
    const inp = $('input', ov);
    if (inp) setTimeout(() => inp.focus(), 50);
  });
}

function modalPrompt(title, msg, def = '', type = 'text') {
  const inp = h('input', { type, value: def });
  const body = h('div', null, msg ? h('p', { style: 'margin:0 0 10px;color:var(--muted)' }, msg) : null, inp);
  const p = modal(title, body, [
    { label: t('cancel'), ret: null },
    { label: t('ok'), cls: 'pri', value: () => inp.value }
  ]);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') $$('.modal .btn.pri').pop().click(); });
  return p;
}

function pickFiles(accept, multiple) {
  return new Promise(res => {
    const inp = h('input', { type: 'file', accept, multiple: multiple || null, style: 'display:none' });
    inp.onchange = () => { res(Array.from(inp.files)); inp.remove(); };
    document.body.append(inp);
    inp.click();
  });
}

function seg(options, value, onChange) {
  const wrap = h('div', { class: 'seg' });
  const set = v => {
    value = v;
    $$('button', wrap).forEach(b => b.classList.toggle('on', b.dataset.v === String(v)));
    if (onChange) onChange(v);
  };
  options.forEach(([v, label]) => wrap.append(h('button', { type: 'button', 'data-v': String(v), onclick: () => set(v) }, label)));
  set(value);
  wrap.get = () => value;
  wrap.set = set;
  return wrap;
}

function field(label, input, small) {
  return h('div', { class: 'field' }, h('label', null, label), input, small ? h('small', null, small) : null);
}

function check(label, val) {
  const i = h('input', { type: 'checkbox' });
  i.checked = !!val;
  const l = h('label', { class: 'check' }, i, label);
  l.input = i;
  return l;
}

function numInput(v, min, max, step = 1) {
  return h('input', { type: 'number', value: v, min, max, step, inputmode: 'decimal' });
}
