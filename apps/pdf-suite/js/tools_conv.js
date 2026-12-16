/* ==========================================================================
   SSK Labs — PDF Suite Optimization & Conversion Tools (10 Cards)
   ========================================================================== */

const { PDFName, PDFRawStream, PDFNumber, PDFArray, PDFDict, PDFRef } = PDFLib;

/* ============ OPTIMIZE ============ */
async function inflateStreamBytes(bytes) {
  const tryDecompress = async (buf, fmt) => {
    const ds = new DecompressionStream(fmt);
    const stream = new Blob([buf]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  };
  try {
    return await tryDecompress(bytes, 'deflate');
  } catch (_) {
    // Trim trailing PDF stream whitespace/padding (CR, LF, NUL, Space) that trips DecompressionStream
    let end = bytes.length;
    while (end > 2 && (bytes[end - 1] === 0x0A || bytes[end - 1] === 0x0D || bytes[end - 1] === 0x00 || bytes[end - 1] === 0x20)) {
      end--;
    }
    if (end !== bytes.length) {
      try { return await tryDecompress(bytes.subarray(0, end), 'deflate'); } catch (_2) { }
    }
    return await tryDecompress(bytes.subarray(0, end), 'deflate-raw');
  }
}

function unPredict(data, colors, bpc, columns) {
  const bpp = Math.ceil(colors * bpc / 8);
  const rowLen = Math.ceil(colors * bpc * columns / 8);
  const rows = Math.floor(data.length / (rowLen + 1));
  const out = new Uint8Array(rows * rowLen);
  let prev = new Uint8Array(rowLen);
  for (let r = 0; r < rows; r++) {
    const ft = data[r * (rowLen + 1)];
    const line = data.subarray(r * (rowLen + 1) + 1, (r + 1) * (rowLen + 1));
    const cur = out.subarray(r * rowLen, (r + 1) * rowLen);
    for (let i = 0; i < rowLen; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (ft === 1) v += a;
      else if (ft === 2) v += b;
      else if (ft === 3) v += (a + b) >> 1;
      else if (ft === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      cur[i] = v & 255;
    }
    prev = cur;
  }
  return out;
}

async function compressImages(doc, quality, maxDim, onProg) {
  const ctx = doc.context;
  const objs = ctx.enumerateIndirectObjects();
  let done = 0, changed = 0;
  for (const [ref, obj] of objs) {
    done++;
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict, g = k => d.lookup(PDFName.of(k));
    if (String(g('Subtype')) !== '/Image') continue;
    if (g('ImageMask') && String(g('ImageMask')) === 'true') continue;
    let filter = g('Filter');
    if (filter instanceof PDFArray) {
      if (filter.size() !== 1) continue;
      filter = filter.lookup(0);
    }
    const fname = filter ? String(filter) : '';
    const W = g('Width')?.asNumber?.(), H = g('Height')?.asNumber?.(), bpc = g('BitsPerComponent')?.asNumber?.() || 8;
    if (!W || !H || W * H < 30000) continue;
    let cs = g('ColorSpace'), ncomp = 0;
    if (cs instanceof PDFName) {
      ncomp = { '/DeviceRGB': 3, '/DeviceGray': 1, '/DeviceCMYK': 4 }[String(cs)] || 0;
    } else if (cs instanceof PDFArray && String(cs.lookup(0)) === '/ICCBased') {
      const st = cs.lookup(1);
      ncomp = st?.dict?.lookup(PDFName.of('N'))?.asNumber?.() || 0;
    }
    if (ncomp !== 3) continue;
    if (g('Decode')) continue;
    const orig = obj.contents;
    try {
      let bitmap;
      if (fname === '/DCTDecode') {
        bitmap = await createImageBitmap(new Blob([orig], { type: 'image/jpeg' }));
      } else if (fname === '/FlateDecode' && bpc === 8) {
        let raw = await inflateStreamBytes(orig);
        const dp = g('DecodeParms');
        const pred = dp && dp.lookup ? dp.lookup(PDFName.of('Predictor'))?.asNumber?.() : 0;
        if (pred >= 10) raw = unPredict(raw, 3, 8, W);
        else if (pred > 1) continue;
        if (raw.length < W * H * 3) continue;
        const id = new ImageData(W, H);
        const px = id.data;
        for (let i = 0, j = 0; i < W * H; i++, j += 3) {
          px[i * 4] = raw[j];
          px[i * 4 + 1] = raw[j + 1];
          px[i * 4 + 2] = raw[j + 2];
          px[i * 4 + 3] = 255;
        }
        bitmap = await createImageBitmap(id);
      } else continue;

      const sc = Math.min(1, maxDim / Math.max(W, H));
      const nw = Math.max(1, Math.round(W * sc)), nh = Math.max(1, Math.round(H * sc));
      const c = document.createElement('canvas');
      c.width = nw; c.height = nh;
      const cx = c.getContext('2d');
      cx.fillStyle = '#ffffff';
      cx.fillRect(0, 0, nw, nh);
      cx.drawImage(bitmap, 0, 0, nw, nh);
      const jpg = await canvasBytes(c, 'image/jpeg', quality);
      if (jpg.length < orig.length * 0.94) {
        const nd = ctx.obj({
          Type: 'XObject', Subtype: 'Image', Width: nw, Height: nh,
          ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode', Length: jpg.length
        });
        for (const k of ['SMask', 'Mask', 'Interpolate', 'Intent', 'OC', 'Metadata']) {
          const v = d.get(PDFName.of(k));
          if (v) nd.set(PDFName.of(k), v);
        }
        ctx.assign(ref, PDFRawStream.of(nd, jpg));
        changed++;
      }
    } catch (e) {
      SSKLogger.warn('PDFSuite', 'Image compression skipped stream', e.message);
    }
    if (done % 10 === 0) {
      if (onProg) onProg(done / objs.length);
      await raf();
    }
  }
  return changed;
}

async function rasterizeDoc(file, dpi, quality, onProg) {
  const pdfjs = await loadPdfjsFile(file);
  const out = await PDFDocument.create();
  for (let i = 1; i <= pdfjs.numPages; i++) {
    if (onProg) onProg((i - 1) / pdfjs.numPages);
    const p = await pdfjs.getPage(i);
    const vp = p.getViewport({ scale: 1 });
    const c = await renderPage(p, dpi / 72);
    const img = await out.embedJpg(await canvasBytes(c, 'image/jpeg', quality));
    const pg = out.addPage([vp.width, vp.height]);
    pg.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
    c.width = c.height = 1;
  }
  return out;
}

defTool({
  id: 'compress', cat: 'opt', icon: 'compress', color: '#2f9e44',
  name: { ar: 'ضغط PDF', en: 'Compress PDF' },
  desc: { ar: 'قلّل حجم الملف مع الحفاظ على أفضل جودة ممكنة.', en: 'Reduce file size while keeping the best possible quality.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      body.innerHTML = '';
      const note = h('div', { class: 'note hidden' }, L(
        'الضغط الأقصى يحوّل الصفحات إلى صور: حجم أصغر بكثير لكن لن يمكن تحديد النص أو نسخه.',
        'Extreme turns pages into images: much smaller, but text will no longer be selectable.'
      ));
      const lvl = seg([
        ['low', L('خفيف', 'Light')],
        ['rec', L('موصى به', 'Recommended')],
        ['high', L('قوي', 'Strong')],
        ['extreme', L('أقصى (صور)', 'Extreme (raster)')]
      ], 'rec', v => { note.classList.toggle('hidden', v !== 'extreme'); });
      const strip = check(L('حذف البيانات الوصفية', 'Remove metadata'), true);
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, fmtSize(file.size))),
        h('div', { class: 'lbl', style: 'margin-bottom:6px' }, L('مستوى الضغط', 'Compression level')),
        lvl,
        h('div', { style: 'margin-top:12px' }, note),
        strip
      ));
      body.append(actionBar(L('ضغط PDF', 'Compress PDF'), async () => {
        const v = lvl.get();
        let doc;
        if (v === 'extreme') {
          doc = await rasterizeDoc(file, 100, 0.55, progress);
        } else {
          doc = await loadPdfLib(file);
          if (v === 'low') await compressImages(doc, 0.85, 2400, progress);
          if (v === 'rec') await compressImages(doc, 0.72, 1800, progress);
          if (v === 'high') await compressImages(doc, 0.50, 1150, progress);
        }
        if (strip.input.checked) {
          doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]);
          doc.setProducer(SSKPlatform.requireValue(window.PDF_CFG, 'producerName'));
          doc.setCreator('');
          try { doc.catalog.delete(PDFName.of('Metadata')); } catch (_) { }
        }
        let data = await doc.save({ useObjectStreams: true });
        if (data.length >= file.size && v !== 'extreme') data = file.bytes;
        showResult([{ name: outName(file, 'compressed'), data }], { before: file.size, after: data.length });
      }));
    });
  }
});

defTool({
  id: 'repair', cat: 'opt', icon: 'repair', color: '#2f9e44',
  name: { ar: 'إصلاح PDF', en: 'Repair PDF' },
  desc: { ar: 'استعد ملفات PDF التالفة وأعد بناء جدول المراجع والصفحات.', en: 'Recover damaged PDF streams and rebuild corrupted cross-reference tables.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      body.innerHTML = '';
      const mode = seg([
        ['auto', L('تلقائي ذكي (يحفظ النصوص)', 'Smart Rebuild (keeps text)')],
        ['raster', L('إعادة بناء كصور (للتلف الشديد)', 'Deep Raster Rebuild (severe damage)')]
      ], 'auto');
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, fmtSize(file.size))),
        h('div', { class: 'lbl', style: 'margin-bottom:6px' }, L('وضع الإصلاح', 'Recovery mode')),
        mode,
        h('p', { class: 'kbd', style: 'margin:10px 0 0' }, L(
          'الوضع التلقائي يعيد بناء فهرس الكائنات مع الحفاظ على النص، وينتقل تلقائياً للصور إذا تعذّر إصلاح البنية.',
          'Smart Rebuild reconstructs PDF object tables while preserving text, automatically falling back to page rendering if severely damaged.'
        ))
      ));
      body.append(actionBar(L('إصلاح الملف', 'Repair PDF'), async () => {
        let data, usedRaster = false;
        if (mode.get() === 'raster') {
          const doc = await rasterizeDoc(file, 150, 0.86, progress);
          data = await savePdf(doc);
          usedRaster = true;
        } else {
          try {
            const doc = await PDFDocument.load(file.bytes, { ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false });
            if (!doc.getPages().length) throw new Error('No pages');
            data = await doc.save({ useObjectStreams: false });
            await openPdfjs(data);
          } catch (_) {
            const doc = await rasterizeDoc(file, 150, 0.86, progress);
            data = await savePdf(doc);
            usedRaster = true;
          }
        }
        showResult([{ name: outName(file, 'repaired'), data }], {
          msg: usedRaster
            ? L('تمت استعادة الصفحات بإعادة بنائها بصرياً.', 'Pages were recovered via deep visual reconstruction.')
            : L('تمت إعادة بناء بنية الملف مع الحفاظ على النصوص.', 'PDF structure was rebuilt with selectable text preserved.')
        });
      }));
    });
  }
});

/* ============ CONVERT FROM PDF ============ */
function pageRangeField(N) {
  const i = h('input', { type: 'text', placeholder: L(`الكل (1-${N})`, `All (1-${N})`) });
  return {
    el: field(L('الصفحات', 'Pages'), i, L('اتركه فارغاً لكل الصفحات أو اكتب مثل 1-3, 5', 'Leave empty for all pages, or type e.g. 1-3, 5')),
    get: () => {
      if (!i.value.trim()) return Array.from({ length: N }, (_, k) => k + 1);
      const set = new Set();
      parseRanges(i.value, N).forEach(([a, b]) => { for (let k = a; k <= b; k++) set.add(k); });
      return Array.from(set);
    }
  };
}

defTool({
  id: 'pdf-to-jpg', cat: 'conv', icon: 'pdf2jpg', color: '#f59f00',
  name: { ar: 'PDF إلى صور', en: 'PDF to Images' },
  desc: { ar: 'حوّل صفحات PDF إلى صور JPG أو PNG بجودة عالية.', en: 'Convert PDF pages into high-resolution JPG or PNG images.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let pdfjs;
      try { pdfjs = await loadPdfjsFile(file); }
      catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy();
      body.innerHTML = '';
      const fmt = seg([['jpg', 'JPG'], ['png', 'PNG']], 'jpg');
      const dpi = seg([[72, L('عادي 72', 'Web 72')], [150, L('جيد 150', 'Good 150')], [300, L('عالي 300', 'Print 300')]], 150);
      const pr = pageRangeField(pdfjs.numPages);
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, t('pages', pdfjs.numPages))),
        h('div', { class: 'row' },
          h('div', { class: 'field' }, h('label', null, L('الصيغة', 'Format')), fmt),
          h('div', { class: 'field' }, h('label', null, L('الدقة (DPI)', 'Resolution (DPI)')), dpi)
        ),
        pr.el
      ));
      body.append(actionBar(L('تحويل إلى صور', 'Convert to Images'), async () => {
        const pages = pr.get();
        if (!pages.length) { toast(L('أدخل نطاق صفحات صحيح', 'Enter a valid page range')); return; }
        const outs = [], f = fmt.get();
        for (let k = 0; k < pages.length; k++) {
          progress(k / pages.length, `${k + 1} / ${pages.length}`);
          const c = await renderPage(await pdfjs.getPage(pages[k]), dpi.get() / 72);
          outs.push({
            name: `${baseName(file.name)}_${pages[k]}.${f}`,
            data: await canvasToBlob(c, f === 'png' ? 'image/png' : 'image/jpeg', 0.92)
          });
          c.width = c.height = 1;
        }
        showResult(outs, { zipName: outName(file, 'images', 'zip') });
      }));
    });
  }
});

/* Shared PDF Text Line Extractor */
async function pageLines(pdfPage) {
  const tc = await pdfPage.getTextContent();
  const vp = pdfPage.getViewport({ scale: 1 });
  const items = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) {
      if (it.str && items.length) items[items.length - 1].trail = true;
      continue;
    }
    const m = pdfjsLib.Util.transform(vp.transform, it.transform);
    const fh = Math.hypot(m[2], m[3]) || 10;
    const sx = Math.hypot(it.transform[0], it.transform[1]) || 1;
    const w = it.width * (Math.hypot(m[0], m[1]) / sx);
    items.push({
      str: it.str, x: m[4], y: m[5], w, h: fh,
      rtl: RTL_RE.test(it.str),
      bold: /bold|black|heavy/i.test((tc.styles[it.fontName] || {}).fontFamily || '') || /bold/i.test(it.fontName)
    });
  }
  items.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const it of items) {
    const ln = lines.find(l => Math.abs(l.y - it.y) < Math.min(l.h, it.h) * 0.5);
    if (ln) { ln.items.push(it); ln.h = Math.max(ln.h, it.h); }
    else lines.push({ y: it.y, h: it.h, items: [it] });
  }
  lines.sort((a, b) => a.y - b.y);
  for (const ln of lines) {
    const ar = ln.items.reduce((s, i) => s + (i.str.match(/[\u0600-\u06FF]/g) || []).length, 0);
    const la = ln.items.reduce((s, i) => s + (i.str.match(/[A-Za-z]/g) || []).length, 0);
    ln.rtl = ar > la;
    ln.items.sort((a, b) => ln.rtl ? (b.x + b.w) - (a.x + a.w) : a.x - b.x);
    let text = '', cells = [], cur = '', prev = null;
    for (const it of ln.items) {
      if (prev) {
        const gap = ln.rtl ? prev.x - (it.x + it.w) : it.x - (prev.x + prev.w);
        if (gap > ln.h * 1.6) { cells.push(cur.trim()); cur = ''; text += '   '; }
        else if (gap > ln.h * 0.18 && !/\s$/.test(cur) && !/^\s/.test(it.str)) { cur += ' '; text += ' '; }
      }
      cur += it.str; text += it.str; prev = it;
    }
    cells.push(cur.trim());
    ln.text = text.replace(/\s+$/, '');
    ln.cells = cells;
    ln.size = ln.h;
    ln.bold = ln.items.every(i => i.bold);
    ln.x0 = Math.min(...ln.items.map(i => i.x));
    ln.x1 = Math.max(...ln.items.map(i => i.x + i.w));
  }
  return { lines, width: vp.width, height: vp.height };
}

function linesToParagraphs(lines) {
  const paras = [];
  let cur = null;
  for (const ln of lines) {
    if (cur) {
      const gap = ln.y - cur.lastY;
      if (gap < cur.size * 1.75 && Math.abs(ln.size - cur.size) < 1.5 && ln.rtl === cur.rtl && ln.bold === cur.bold) {
        cur.text += ' ' + ln.text.trim();
        cur.lastY = ln.y;
        continue;
      }
      paras.push(cur);
    }
    cur = { text: ln.text.trim(), size: ln.size, rtl: ln.rtl, bold: ln.bold, lastY: ln.y, center: false };
  }
  if (cur) paras.push(cur);
  return paras;
}

const xmlEsc = s => String(s)
  .replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]))
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

async function buildDocx({ paragraphs, images, pageW = 11906, pageH = 16838, margin = 1134 }) {
  const z = new JSZip();
  const rels = [], body = [];
  if (images) {
    images.forEach((im, i) => {
      const id = 'rIdImg' + i;
      rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/p${i}.jpg"/>`);
      z.file(`word/media/p${i}.jpg`, im.data);
      const cx = Math.round(im.wTw * 635), cy = Math.round(im.hTw * 635);
      body.push(`<w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${i + 1}" name="Page ${i + 1}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${i + 1}" name="p${i}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>${i < images.length - 1 ? '<w:r><w:br w:type="page"/></w:r>' : ''}</w:p>`);
    });
  }
  if (paragraphs) {
    for (const p of paragraphs) {
      if (p.pageBreak) { body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>'); continue; }
      const sz = Math.max(12, Math.min(96, Math.round((p.size || 11) * 2)));
      const rpr = `<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${p.bold ? '<w:b/><w:bCs/>' : ''}${p.rtl ? '<w:rtl/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr>`;
      body.push(`<w:p><w:pPr>${p.rtl ? '<w:bidi/>' : ''}<w:spacing w:after="120"/></w:pPr><w:r>${rpr}<w:t xml:space="preserve">${xmlEsc(p.text)}</w:t></w:r></w:p>`);
    }
  }
  const sect = `<w:sectPr><w:pgSz w:w="${pageW}" w:h="${pageH}"${pageW > pageH ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
  z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body.join('')}${sect}</w:body></w:document>`);
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
}

defTool({
  id: 'pdf-to-word', cat: 'conv', icon: 'pdf2word', color: '#1c7ed6',
  name: { ar: 'PDF إلى Word', en: 'PDF to Word' },
  desc: { ar: 'حوّل PDF إلى مستند Word (DOCX) قابل للتعديل مع دعم العربية.', en: 'Convert PDF to an editable Word (DOCX) document with Arabic support.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let pdfjs;
      try { pdfjs = await loadPdfjsFile(file); }
      catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy();
      body.innerHTML = '';
      const mode = seg([
        ['text', L('نص قابل للتعديل', 'Editable text')],
        ['image', L('مطابق للشكل (صور)', 'Exact look (images)')]
      ], 'text');
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, t('pages', pdfjs.numPages))),
        h('div', { class: 'lbl', style: 'margin-bottom:6px' }, L('طريقة التحويل', 'Conversion mode')),
        mode,
        h('p', { class: 'kbd', style: 'margin:10px 0 0' }, L(
          '«نص قابل للتعديل» يستخرج النص والفقرات (وإذا كان الملف ممسوحاً ضوئياً يتحول تلقائياً لوضع الصور حتى لا ينتج ملف فارغ).',
          '"Editable text" extracts paragraphs (automatically falling back to page images on scanned PDFs so you never get a blank file).'
        ))
      ));
      body.append(actionBar(L('تحويل إلى Word', 'Convert to Word'), async () => {
        const N = pdfjs.numPages;
        const p1 = (await pdfjs.getPage(1)).getViewport({ scale: 1 });
        const pageW = Math.round(p1.width * 20), pageH = Math.round(p1.height * 20);
        let blob, autoImageFallback = false;

        const buildImageDocx = async () => {
          const images = [], margin = 360;
          for (let i = 1; i <= N; i++) {
            progress((i - 1) / N, `${i} / ${N}`);
            const pg = await pdfjs.getPage(i);
            const vp = pg.getViewport({ scale: 1 });
            const c = await renderPage(pg, 2);
            const maxW = pageW - margin * 2, maxH = pageH - margin * 2 - 200;
            const sc = Math.min(maxW / (vp.width * 20), maxH / (vp.height * 20));
            images.push({ data: await canvasBytes(c, 'image/jpeg', 0.86), wTw: vp.width * 20 * sc, hTw: vp.height * 20 * sc });
            c.width = c.height = 1;
          }
          return buildDocx({ images, pageW, pageH, margin });
        };

        if (mode.get() === 'text') {
          const paragraphs = [];
          let any = false;
          for (let i = 1; i <= N; i++) {
            progress((i - 1) / N, `${i} / ${N}`);
            const { lines } = await pageLines(await pdfjs.getPage(i));
            if (lines.length) any = true;
            paragraphs.push(...linesToParagraphs(lines));
            if (i < N) paragraphs.push({ pageBreak: true });
          }
          if (!any) {
            autoImageFallback = true;
            blob = await buildImageDocx();
          } else {
            blob = await buildDocx({ paragraphs, pageW, pageH });
          }
        } else {
          blob = await buildImageDocx();
        }
        showResult([{ name: outName(file, '', 'docx'), data: blob }], autoImageFallback ? {
          msg: L('الملف ممسوح ضوئياً ولا يحتوي طبقة نصية — تم تضمين الصفحات كصور عالية الدقة داخل Word.', 'Scanned PDF had no text layer — pages were embedded as high-resolution images in Word.')
        } : {});
      }));
    });
  }
});

defTool({
  id: 'pdf-to-ppt', cat: 'conv', icon: 'pdf2ppt', color: '#e03131',
  name: { ar: 'PDF إلى PowerPoint', en: 'PDF to PowerPoint' },
  desc: { ar: 'حوّل صفحات PDF إلى شرائح عرض PowerPoint (PPTX).', en: 'Turn PDF pages into widescreen or matching PowerPoint (PPTX) slides.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let pdfjs;
      try { pdfjs = await loadPdfjsFile(file); }
      catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy();
      body.innerHTML = '';
      const qual = seg([[1.5, L('قياسي (سريع)', 'Standard (110 DPI)')], [2.2, L('عالي الدقة (HD)', 'High-Res (160 DPI)')]], 2.2);
      const pr = pageRangeField(pdfjs.numPages);
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, t('pages', pdfjs.numPages))),
        field(L('دقة الشرائح', 'Slide resolution'), qual),
        pr.el
      ));
      body.append(actionBar(L('تحويل إلى PowerPoint', 'Convert to PowerPoint'), async () => {
        const pages = pr.get();
        if (!pages.length) { toast(L('أدخل نطاق صفحات صحيح', 'Enter a valid page range')); return; }
        await loadScript(LIB.pptx);
        const vp1 = (await pdfjs.getPage(pages[0])).getViewport({ scale: 1 });
        const PptxCtor = window.PptxGenJS || window.pptxgen;
        const pptx = new PptxCtor();
        const W = 10, H = +(10 * vp1.height / vp1.width).toFixed(3);
        pptx.defineLayout({ name: 'PDF_LAYOUT', width: W, height: H });
        pptx.layout = 'PDF_LAYOUT';
        const scale = +qual.get();
        for (let k = 0; k < pages.length; k++) {
          progress(k / pages.length, `${k + 1} / ${pages.length}`);
          const pg = await pdfjs.getPage(pages[k]);
          const vp = pg.getViewport({ scale: 1 });
          const c = await renderPage(pg, scale);
          const s = pptx.addSlide();
          const sc = Math.min(W / vp.width, H / vp.height);
          const w = vp.width * sc, hh = vp.height * sc;
          s.addImage({ data: c.toDataURL('image/jpeg', 0.88), x: (W - w) / 2, y: (H - hh) / 2, w, h: hh });
          c.width = c.height = 1;
        }
        const blob = await pptx.write({ outputType: 'blob' });
        showResult([{ name: outName(file, '', 'pptx'), data: blob }]);
      }));
    });
  }
});

defTool({
  id: 'pdf-to-excel', cat: 'conv', icon: 'pdf2excel', color: '#2f9e44',
  name: { ar: 'PDF إلى Excel', en: 'PDF to Excel' },
  desc: { ar: 'استخرج الجداول والصفوف النصية من PDF إلى مصنف Excel (XLSX).', en: 'Extract tabular rows and text data from a PDF into an Excel (XLSX) workbook.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let pdfjs;
      try { pdfjs = await loadPdfjsFile(file); }
      catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy();
      body.innerHTML = '';
      const sheetMode = seg([
        ['per', L('ورقة لكل صفحة', 'Sheet per page')],
        ['one', L('دمج الكل في ورقة واحدة', 'Single combined sheet')]
      ], 'per');
      const pr = pageRangeField(pdfjs.numPages);
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, t('pages', pdfjs.numPages))),
        field(L('تنظيم الأوراق', 'Sheet layout'), sheetMode),
        pr.el
      ));
      body.append(actionBar(L('تحويل إلى Excel', 'Convert to Excel'), async () => {
        const pages = pr.get();
        if (!pages.length) { toast(L('أدخل نطاق صفحات صحيح', 'Enter a valid page range')); return; }
        await loadScript(LIB.xlsx);
        const wb = XLSX.utils.book_new();
        let rtlVotes = 0, any = false;
        const combined = [];
        for (let k = 0; k < pages.length; k++) {
          const pno = pages[k];
          progress(k / pages.length, `${k + 1} / ${pages.length}`);
          const { lines } = await pageLines(await pdfjs.getPage(pno));
          if (lines.length) any = true;
          const rows = lines.map(l => {
            rtlVotes += l.rtl ? 1 : -1;
            return l.cells.map(c => /^-?[\d,]+(\.\d+)?$/.test(c) ? Number(c.replace(/,/g, '')) : c);
          });
          if (sheetMode.get() === 'one') {
            if (combined.length && rows.length) combined.push([]);
            combined.push(...rows);
          } else {
            const ws = XLSX.utils.aoa_to_sheet(rows.length ? rows : [['']]);
            const maxCols = Math.max(1, ...rows.map(r => r.length));
            ws['!cols'] = Array.from({ length: maxCols }, (_, c) => ({
              wch: Math.min(60, Math.max(8, ...rows.map(r => String(r[c] ?? '').length + 2)))
            }));
            XLSX.utils.book_append_sheet(wb, ws, L('صفحة ', 'Page ') + pno);
          }
        }
        if (!any) {
          throw new Error(L('لم يُعثر على بيانات نصية (قد يكون الملف صورة ممسوحة ضوئياً)', 'No extractable text found (this PDF appears to be scanned images)'));
        }
        if (sheetMode.get() === 'one') {
          const ws = XLSX.utils.aoa_to_sheet(combined);
          const maxCols = Math.max(1, ...combined.map(r => r.length));
          ws['!cols'] = Array.from({ length: maxCols }, (_, c) => ({
            wch: Math.min(60, Math.max(8, ...combined.map(r => String(r[c] ?? '').length + 2)))
          }));
          XLSX.utils.book_append_sheet(wb, ws, L('البيانات', 'Data'));
        }
        wb.Workbook = { Views: [{ RTL: rtlVotes > 0 }] };
        const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        showResult([{ name: outName(file, '', 'xlsx'), data: new Uint8Array(out) }]);
      }));
    });
  }
});

defTool({
  id: 'pdf-to-text', cat: 'conv', icon: 'pdf2text', color: '#495057',
  name: { ar: 'PDF إلى نص', en: 'PDF to Text' },
  desc: { ar: 'استخرج كل النص من ملف PDF إلى ملف نصي (TXT) مع إمكانية النسخ المباشر.', en: 'Extract all text from a PDF into a UTF-8 .txt file with instant copy.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let pdfjs;
      try { pdfjs = await loadPdfjsFile(file); }
      catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy();
      body.innerHTML = '';
      const pr = pageRangeField(pdfjs.numPages);
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, t('pages', pdfjs.numPages))),
        pr.el
      ));
      body.append(actionBar(L('استخراج النص', 'Extract Text'), async () => {
        const pages = pr.get();
        if (!pages.length) { toast(L('أدخل نطاق صفحات صحيح', 'Enter a valid page range')); return; }
        let txt = '';
        for (let k = 0; k < pages.length; k++) {
          progress(k / pages.length, `${k + 1} / ${pages.length}`);
          const { lines } = await pageLines(await pdfjs.getPage(pages[k]));
          if (lines.length) txt += lines.map(l => l.text).join('\n') + '\n\n';
        }
        const trimmed = txt.trim();
        if (!trimmed) {
          throw new Error(L('لم يُعثر على نص قابل للاستخراج (قد يكون الملف ممسوحاً ضوئياً)', 'No extractable text found (this PDF appears to be scanned images)'));
        }
        showResult([{ name: outName(file, '', 'txt'), data: new Blob(['\uFEFF' + trimmed], { type: 'text/plain;charset=utf-8' }) }]);
        const ta = h('textarea', { rows: 10, style: 'margin-top:14px;direction:auto;unicode-bidi:plaintext', readonly: true });
        ta.value = trimmed;
        $('#tvBody .result').append(
          ta,
          h('button', {
            class: 'btn',
            type: 'button',
            style: 'margin-top:8px',
            onclick: async () => {
              try { await navigator.clipboard.writeText(trimmed); toast(L('تم النسخ', 'Copied')); }
              catch (_) { ta.select(); }
            },
            html: svg('copy')
          }, h('span', null, L('نسخ النص', 'Copy text')))
        );
      }));
    });
  }
});

/* ============ CONVERT TO PDF ============ */
const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] };

async function decodeImageFallback(bytes, mime) {
  const blob = new Blob([bytes], { type: mime || 'image/png' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Unsupported image format'));
      i.src = url;
    });
    const w = Math.max(1, img.naturalWidth || img.width || 600);
    const hh = Math.max(1, img.naturalHeight || img.height || 400);
    const c = document.createElement('canvas');
    c.width = w; c.height = hh;
    c.getContext('2d').drawImage(img, 0, 0, w, hh);
    return { kind: 'png', bytes: await canvasBytes(c, 'image/png'), w, h: hh };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function imageToEmbeddable(file) {
  const mime = file.type || (
    /\.png$/i.test(file.name) ? 'image/png'
      : /\.jpe?g$/i.test(file.name) ? 'image/jpeg'
        : /\.svg$/i.test(file.name) ? 'image/svg+xml'
          : /\.webp$/i.test(file.name) ? 'image/webp'
            : /\.gif$/i.test(file.name) ? 'image/gif'
              : /\.bmp$/i.test(file.name) ? 'image/bmp' : ''
  );
  const isJpg = /jpe?g/i.test(mime) || (file.bytes[0] === 0xFF && file.bytes[1] === 0xD8);
  const isPng = /png/i.test(mime) || (file.bytes[0] === 0x89 && file.bytes[1] === 0x50 && file.bytes[2] === 0x4E && file.bytes[3] === 0x47);
  if (/svg/i.test(mime)) return decodeImageFallback(file.bytes, 'image/svg+xml');
  try {
    const bmp = await createImageBitmap(new Blob([file.bytes], { type: mime || 'image/*' }));
    const w = bmp.width, hh = bmp.height;
    if (isJpg) return { kind: 'jpg', bytes: file.bytes, w, h: hh };
    if (isPng) return { kind: 'png', bytes: file.bytes, w, h: hh };
    const c = document.createElement('canvas');
    c.width = w; c.height = hh;
    c.getContext('2d').drawImage(bmp, 0, 0);
    return { kind: 'png', bytes: await canvasBytes(c, 'image/png'), w, h: hh };
  } catch (_) {
    return decodeImageFallback(file.bytes, mime);
  }
}

defTool({
  id: 'jpg-to-pdf', cat: 'conv', icon: 'img2pdf', color: '#f59f00',
  name: { ar: 'صور إلى PDF', en: 'Images to PDF' },
  desc: { ar: 'حوّل صور JPG وPNG وWebP وغيرها إلى ملف PDF واحد مع التحكم بالحجم والهوامش.', en: 'Combine JPG, PNG, WebP and SVG images into one PDF with size and margin control.' },
  open(body) {
    let files = [];
    let curSize = 'a4', curOrient = 'auto', curMargin = 18;
    const show = () => {
      body.innerHTML = '';
      if (!files.length) return dropZone(body, { kind: 'img', multiple: true }, objs => { files.push(...objs); show(); });
      const list = h('div', { class: 'files' });
      const countLbl = h('b');
      const syncCount = () => {
        countLbl.textContent = L(`${files.length} صور — اسحب لإعادة الترتيب`, `${files.length} images — drag to reorder`);
      };
      const draw = () => {
        list.innerHTML = '';
        syncCount();
        files.forEach((f, i) => {
          f.__rm = () => {
            if (f.__url) { URL.revokeObjectURL(f.__url); f.__url = null; }
            files.splice(i, 1);
            if (!files.length) show(); else draw();
          };
          f.__url = f.__url || URL.createObjectURL(new Blob([f.bytes], { type: f.type }));
          list.append(fileRow(f, fmtSize(f.size), h('img', { src: f.__url })));
        });
      };
      draw();
      Sortable.create(list, {
        handle: '.handle', animation: 150,
        onEnd: e => { const [m] = files.splice(e.oldIndex, 1); files.splice(e.newIndex, 0, m); draw(); }
      });
      const size = seg([['fit', L('مقاس الصورة', 'Fit image')], ['a4', 'A4'], ['letter', 'Letter']], curSize, v => { curSize = v; });
      const orient = seg([['auto', L('تلقائي', 'Auto')], ['p', L('طولي', 'Portrait')], ['l', L('عرضي', 'Landscape')]], curOrient, v => { curOrient = v; });
      const margin = seg([[0, L('بدون', 'None')], [18, L('صغير', 'Small')], [40, L('كبير', 'Wide')]], curMargin, v => { curMargin = v; });
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:10px' },
          countLbl,
          h('button', {
            class: 'btn',
            type: 'button',
            onclick: async () => { files.push(...await toFileObjs(await pickFiles(ACCEPT.img, true), 'img')); show(); },
            html: svg('plus')
          }, h('span', null, t('addMore')))
        ),
        list
      ));
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row' },
          h('div', { class: 'field' }, h('label', null, L('حجم الصفحة', 'Page size')), size),
          h('div', { class: 'field' }, h('label', null, L('الاتجاه', 'Orientation')), orient),
          h('div', { class: 'field' }, h('label', null, L('الهوامش', 'Margin')), margin)
        )
      ));
      body.append(actionBar(L('تحويل إلى PDF', 'Convert to PDF'), async () => {
        const doc = await PDFDocument.create();
        for (let i = 0; i < files.length; i++) {
          progress(i / files.length, `${i + 1} / ${files.length}`);
          const im = await imageToEmbeddable(files[i]);
          const img = im.kind === 'jpg' ? await doc.embedJpg(im.bytes) : await doc.embedPng(im.bytes);
          const m = +margin.get();
          let pw, ph;
          if (size.get() === 'fit') {
            pw = im.w * 0.75 + m * 2;
            ph = im.h * 0.75 + m * 2;
          } else {
            [pw, ph] = PAGE_SIZES[size.get()];
            const o = orient.get();
            const land = o === 'l' || (o === 'auto' && im.w > im.h);
            if (land) [pw, ph] = [ph, pw];
          }
          const pg = doc.addPage([pw, ph]);
          const sc = Math.min((pw - m * 2) / im.w, (ph - m * 2) / im.h);
          const w = im.w * sc, hh = im.h * sc;
          pg.drawImage(img, { x: (pw - w) / 2, y: (ph - hh) / 2, width: w, height: hh });
        }
        showResult([{ name: (files.length === 1 ? baseName(files[0].name) : 'images') + '.pdf', data: await savePdf(doc) }]);
      }));
    };
    show();
  }
});

/* ============ FLOW LAYOUT ENGINE FOR WORD / EXCEL -> PDF ============ */
class FlowPdf {
  constructor(doc, size, margin) {
    this.doc = doc;
    this.size = size;
    this.m = margin;
    this.page = null;
    this.y = 0;
    this.drawn = 0;
    this.imagesDrawn = 0;
  }
  get W() { return this.size[0] - this.m * 2; }
  get maxContentH() { return this.size[1] - this.m * 2; }
  newPage() {
    this.page = this.doc.addPage(this.size);
    this.y = this.size[1] - this.m;
  }
  ensure(hh) {
    if (!this.page || this.y - hh < this.m) this.newPage();
  }
  rule() {
    this.ensure(12);
    this.page.drawLine({
      start: { x: this.m, y: this.y - 4 },
      end: { x: this.size[0] - this.m, y: this.y - 4 },
      thickness: 0.7,
      color: rgb(0.78, 0.80, 0.84)
    });
    this.y -= 12;
  }
  async para(text, { size = 11, bold = false, color, indent = 0, after = 6, dir, align } = {}) {
    const rawLines = sanitizePdfText(text, true).split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!rawLines.length) {
      if (this.page) this.y = Math.max(this.m, this.y - size * 0.6);
      return;
    }
    const font = await getFont(this.doc, 'tajawal', bold);
    const lh = size * 1.45;
    const availW = Math.max(40, this.W - indent);
    for (const segLine of rawLines) {
      const lineDir = dir || BIDI.baseDir(segLine);
      const lines = BIDI.wrap(segLine, font, size, availW).filter(Boolean);
      for (const ln of lines) {
        this.ensure(lh);
        const x = this.m + (lineDir === 'rtl' ? 0 : indent);
        BIDI.draw(this.page, ln, {
          x,
          y: this.y - size * 1.05,
          size,
          font,
          width: availW,
          dir: lineDir,
          align: align || 'start',
          color: color || rgb(0.1, 0.1, 0.1)
        });
        this.y -= lh;
        this.drawn++;
      }
    }
    this.y -= after;
  }
  async image(bytes, kind, w, hh) {
    if (!bytes || !bytes.length) return;
    const img = kind === 'jpg' ? await this.doc.embedJpg(bytes) : await this.doc.embedPng(bytes);
    let sc = Math.min(1, this.W / Math.max(1, w));
    let dw = w * sc, dh = hh * sc;
    const maxH = this.maxContentH;
    if (dh > maxH) { sc = maxH / dh; dw *= sc; dh *= sc; }
    this.ensure(dh + 6);
    this.page.drawImage(img, { x: this.m + (this.W - dw) / 2, y: this.y - dh, width: dw, height: dh });
    this.y -= dh + 8;
    this.drawn++;
    this.imagesDrawn++;
  }
  async table(rows, { size = 10, header = true, colW, rtl } = {}) {
    if (!rows || !rows.length) return;
    const font = await getFont(this.doc, 'tajawal', false);
    const bfont = await getFont(this.doc, 'tajawal', true);
    const ncol = Math.max(1, ...rows.map(r => r.length));
    colW = colW || Array(ncol).fill(this.W / ncol);
    const pad = 4, lh = size * 1.35;
    const maxLinesPerPage = Math.max(3, Math.floor((this.maxContentH - pad * 2 - 24) / lh));

    const drawRowSlice = (cellsLines, rh, isHead) => {
      this.ensure(rh);
      let x = rtl ? this.m + colW.reduce((a, b) => a + b, 0) : this.m;
      for (let c = 0; c < ncol; c++) {
        const cw = colW[c];
        if (rtl) x -= cw;
        if (isHead) {
          this.page.drawRectangle({ x, y: this.y - rh, width: cw, height: rh, color: rgb(0.93, 0.95, 0.97) });
        }
        this.page.drawRectangle({ x, y: this.y - rh, width: cw, height: rh, borderColor: rgb(0.7, 0.72, 0.76), borderWidth: 0.5 });
        (cellsLines[c] || []).forEach((ln, li) => {
          if (!ln) return;
          BIDI.draw(this.page, ln, {
            x: x + pad,
            y: this.y - pad - size * 1.0 - li * lh,
            size,
            font: isHead ? bfont : font,
            width: Math.max(10, cw - pad * 2),
            color: rgb(0.1, 0.1, 0.1)
          });
        });
        if (!rtl) x += cw;
      }
      this.y -= rh;
      this.drawn++;
    };

    let headLines = null, headH = 0;
    for (let r = 0; r < rows.length; r++) {
      const isHead = header && r === 0 && rows.length > 1;
      const fullCells = Array.from({ length: ncol }, (_, c) => {
        const v = rows[r][c];
        return v == null || String(v).trim() === ''
          ? []
          : BIDI.wrap(String(v), isHead ? bfont : font, size, Math.max(14, colW[c] - pad * 2));
      });
      const totalRowLines = Math.max(1, ...fullCells.map(l => l.length));

      // Split oversized rows cleanly across pages so Page 1 is never left blank
      for (let offset = 0; offset < totalRowLines; offset += maxLinesPerPage) {
        const sliceCells = fullCells.map(l => l.slice(offset, offset + maxLinesPerPage));
        const sliceLineCount = Math.max(1, ...sliceCells.map(l => l.length));
        const rh = sliceLineCount * lh + pad * 2;
        if (!this.page || this.y - rh < this.m) {
          this.newPage();
          if (headLines && !isHead) drawRowSlice(headLines, headH, true);
        }
        drawRowSlice(sliceCells, rh, isHead);
        if (isHead && offset === 0) {
          headLines = sliceCells;
          headH = rh;
        }
      }
    }
    this.y -= 10;
  }
}

/* Deep OOXML Preprocessor: unlocks DrawingML textboxes, shapes, AlternateContent, headers/footers & media */
async function preprocessDocxForMammoth(fileBytes) {
  const zip = await JSZip.loadAsync(fileBytes);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) throw new Error(t('notDocx'));

  const extractPartParagraphs = xmlStr => {
    const out = [];
    try {
      const xd = new DOMParser().parseFromString(xmlStr, 'application/xml');
      if (xd.getElementsByTagName('parsererror').length) return out;
      const ps = Array.from(xd.getElementsByTagName('*')).filter(n => n.localName === 'p');
      for (const p of ps) {
        // Avoid double-extracting nested paragraphs inside tables/textboxes twice
        let anc = p.parentNode, nestedP = false;
        while (anc && anc.nodeType === 1) {
          if (anc.localName === 'p') { nestedP = true; break; }
          anc = anc.parentNode;
        }
        if (nestedP) continue;
        const ts = Array.from(p.getElementsByTagName('*'))
          .filter(n => n.localName === 't' || n.localName === 'tab' || n.localName === 'br')
          .map(n => n.localName === 'tab' ? '  ' : n.localName === 'br' ? '\n' : (n.textContent || ''))
          .join('')
          .trim();
        if (ts) out.push(ts);
      }
    } catch (_) { }
    return out;
  };

  // Normalize word/document.xml so Mammoth sees DrawingML <wps:txbx><w:txbxContent> without duplicating <mc:Fallback>
  try {
    const rawXml = await docEntry.async('string');
    const xd = new DOMParser().parseFromString(rawXml, 'application/xml');
    if (!xd.getElementsByTagName('parsererror').length) {
      let mutated = false;
      // 1) Resolve <mc:AlternateContent> -> keep Choice if non-empty, else Fallback
      const alts = Array.from(xd.getElementsByTagName('*')).filter(n => n.localName === 'AlternateContent');
      for (const alt of alts) {
        if (!alt.parentNode) continue;
        const children = Array.from(alt.childNodes).filter(n => n.nodeType === 1);
        const choice = children.find(n => n.localName === 'Choice');
        const fallback = children.find(n => n.localName === 'Fallback');
        const hasPayload = node => node && Array.from(node.getElementsByTagName('*')).some(
          x => x.localName === 't' || x.localName === 'blip' || x.localName === 'imagedata'
        );
        const pick = hasPayload(choice) ? choice : (fallback || choice);
        if (pick) {
          while (pick.firstChild) alt.parentNode.insertBefore(pick.firstChild, alt);
        }
        alt.parentNode.removeChild(alt);
        mutated = true;
      }

      // 2) Promote <w:txbxContent> children out of <w:drawing> (which Mammoth ignores) into sibling block elements
      const txbxs = Array.from(xd.getElementsByTagName('*')).filter(n => n.localName === 'txbxContent');
      for (const tx of txbxs) {
        let inDrawing = false, hostP = null, cur = tx.parentNode;
        while (cur && cur.nodeType === 1) {
          if (cur.localName === 'drawing') inDrawing = true;
          if (cur.localName === 'p') hostP = cur;
          cur = cur.parentNode;
        }
        if (inDrawing && hostP && hostP.parentNode) {
          const anchor = hostP.nextSibling;
          const blocks = Array.from(tx.childNodes).filter(n => n.nodeType === 1 && (n.localName === 'p' || n.localName === 'tbl' || n.localName === 'sdt'));
          for (const blk of blocks) {
            hostP.parentNode.insertBefore(blk, anchor);
          }
          if (tx.parentNode) tx.parentNode.removeChild(tx);
          mutated = true;
        }
      }

      if (mutated) {
        zip.file('word/document.xml', new XMLSerializer().serializeToString(xd));
      }
    }
  } catch (e) {
    SSKLogger.warn('PDFSuite', 'OOXML normalization skipped, using raw archive', e.message);
  }

  // Collect header, footer, footnote, and media fallbacks
  const headerNames = Object.keys(zip.files).filter(n => /^word\/header\d*\.xml$/i.test(n)).sort();
  const footerNames = Object.keys(zip.files).filter(n => /^word\/(footer|footnotes|endnotes)\d*\.xml$/i.test(n)).sort();
  const headerParas = [], footerParas = [];
  for (const hn of headerNames) headerParas.push(...extractPartParagraphs(await zip.file(hn).async('string')));
  for (const fn of footerNames) footerParas.push(...extractPartParagraphs(await zip.file(fn).async('string')));

  const rawBodyParas = extractPartParagraphs(await zip.file('word/document.xml').async('string'));
  const mediaFiles = Object.keys(zip.files)
    .filter(n => /^word\/media\/.+\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(n))
    .sort();

  const normalizedBuffer = await zip.generateAsync({ type: 'arraybuffer' });
  return { zip, normalizedBuffer, headerParas, footerParas, rawBodyParas, mediaFiles };
}

function inlineTextWithBreaks(el) {
  let out = '';
  for (const n of el.childNodes) {
    if (n.nodeType === 3) out += n.nodeValue;
    else if (n.nodeType === 1) {
      if (n.tagName === 'BR') out += '\n';
      else if (n.tagName !== 'IMG') out += inlineTextWithBreaks(n);
    }
  }
  return out;
}

async function embedDomImg(imgEl, F) {
  try {
    const u = imgEl.getAttribute('src');
    if (!u || !u.startsWith('data:')) return;
    const semi = u.indexOf(';');
    const comma = u.indexOf(',');
    const mime = u.slice(5, semi > 5 ? semi : (comma > 5 ? comma : undefined));
    const b = dataUrlToBytes(u);
    if (!b.length) return;
    const im = await imageToEmbeddable({ bytes: b, type: mime, name: '' });
    await F.image(im.bytes, im.kind, im.w * 0.75, im.h * 0.75);
  } catch (e) {
    SSKLogger.warn('PDFSuite', 'DOCX inline image skipped', e.message);
  }
}

const HEADING_SIZES = { H1: 21, H2: 17.5, H3: 15, H4: 13, H5: 12, H6: 11 };

async function renderDomFlow(container, F, listDepth = 0) {
  const nodes = Array.from(container.childNodes);
  for (const node of nodes) {
    if (node.nodeType === 3) {
      const txt = node.nodeValue.replace(/\s+/g, ' ').trim();
      if (txt) await F.para(txt, { indent: listDepth * 16 });
      continue;
    }
    if (node.nodeType !== 1) continue;
    const tag = node.tagName;

    if (tag === 'IMG') {
      await embedDomImg(node, F);
      continue;
    }
    if (tag === 'HR') {
      F.rule();
      continue;
    }
    if (HEADING_SIZES[tag]) {
      for (const im of $$('img', node)) await embedDomImg(im, F);
      const txt = inlineTextWithBreaks(node).trim();
      if (txt) await F.para(txt, { size: HEADING_SIZES[tag], bold: true, after: 8, indent: listDepth * 16 });
      continue;
    }
    if (tag === 'P' || tag === 'PRE') {
      for (const im of $$('img', node)) await embedDomImg(im, F);
      const txt = tag === 'PRE' ? node.textContent : inlineTextWithBreaks(node);
      if (txt && txt.trim()) {
        const strong = node.querySelector('strong, b');
        const allBold = !!strong && strong.textContent.trim() === node.textContent.trim();
        await F.para(txt, { bold: allBold, indent: listDepth * 16, size: tag === 'PRE' ? 9.5 : 11 });
      }
      continue;
    }
    if (tag === 'UL' || tag === 'OL') {
      let idx = 1;
      const items = Array.from(node.children).filter(c => c.tagName === 'LI');
      for (const li of items) {
        for (const im of Array.from(li.children).filter(c => c.tagName === 'IMG')) await embedDomImg(im, F);
        const subLists = Array.from(li.children).filter(c => c.tagName === 'UL' || c.tagName === 'OL');
        const clone = li.cloneNode(true);
        $$('ul, ol, img', clone).forEach(x => x.remove());
        const itemTxt = inlineTextWithBreaks(clone).trim();
        if (itemTxt) {
          const prefix = tag === 'OL' ? `${idx}. ` : '• ';
          await F.para(prefix + itemTxt, { indent: (listDepth + 1) * 16, after: 3 });
        } else {
          for (const im of $$('img', li)) await embedDomImg(im, F);
        }
        idx++;
        for (const sub of subLists) await renderDomFlow(sub, F, listDepth + 1);
      }
      F.y -= 4;
      continue;
    }
    if (tag === 'TABLE') {
      const trs = Array.from(node.querySelectorAll(':scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr'));
      const ncol = Math.max(0, ...trs.map(tr => Array.from(tr.children).filter(c => c.tagName === 'TD' || c.tagName === 'TH').length));
      // Unwrap 1-column layout wrapper tables or image-bearing layout tables so images & nested blocks render cleanly
      const hasImages = $$('img', node).length > 0;
      const hasNestedTables = $$('table', node).length > 0;
      if (ncol <= 1 || hasImages || hasNestedTables) {
        for (const tr of trs) {
          const cells = Array.from(tr.children).filter(c => c.tagName === 'TD' || c.tagName === 'TH');
          if (cells.length <= 1 || hasImages || hasNestedTables) {
            for (const td of cells) await renderDomFlow(td, F, listDepth);
          } else {
            const rowVals = cells.map(td => inlineTextWithBreaks(td).trim());
            if (rowVals.some(Boolean)) {
              await F.table([rowVals], { rtl: BIDI.baseDir(rowVals.join(' ')) === 'rtl', header: false });
            }
          }
        }
      } else {
        const rows = trs
          .map(tr => Array.from(tr.children).filter(c => c.tagName === 'TD' || c.tagName === 'TH').map(td => inlineTextWithBreaks(td).trim()))
          .filter(r => r.some(Boolean));
        if (rows.length) {
          const txt = rows.flat().join(' ');
          await F.table(rows, { rtl: BIDI.baseDir(txt) === 'rtl', header: true });
        }
      }
      continue;
    }
    // Generic container (DIV, SECTION, BLOCKQUOTE, ARTICLE, DL, etc.)
    await renderDomFlow(node, F, tag === 'BLOCKQUOTE' ? listDepth + 1 : listDepth);
  }
}

defTool({
  id: 'word-to-pdf', cat: 'conv', icon: 'word2pdf', color: '#1c7ed6',
  name: { ar: 'Word إلى PDF', en: 'Word to PDF' },
  desc: { ar: 'حوّل مستندات Word (DOCX) إلى PDF مع دعم العربية ومربعات النص والصور والجداول.', en: 'Convert Word (DOCX) documents to PDF with Arabic, textboxes, images and tables.' },
  open(body) {
    dropZone(body, { kind: 'docx' }, async ([file]) => {
      body.innerHTML = '';
      const pSize = seg([['a4', 'A4'], ['letter', 'Letter']], 'a4');
      const orient = seg([['p', L('طولي', 'Portrait')], ['l', L('عرضي', 'Landscape')]], 'p');
      const margin = seg([[36, L('ضيق', 'Narrow')], [54, L('عادي', 'Normal')], [72, L('واسع', 'Wide')]], 54);
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, fmtSize(file.size))),
        h('div', { class: 'row' },
          h('div', { class: 'field' }, h('label', null, L('حجم الصفحة', 'Page size')), pSize),
          h('div', { class: 'field' }, h('label', null, L('الاتجاه', 'Orientation')), orient),
          h('div', { class: 'field' }, h('label', null, L('الهوامش', 'Margins')), margin)
        )
      ));
      body.append(actionBar(L('تحويل إلى PDF', 'Convert to PDF'), async () => {
        await loadScript(LIB.mammoth);
        progress(0.1);
        const prep = await preprocessDocxForMammoth(file.bytes);
        progress(0.3);
        const res = await mammoth.convertToHtml({ arrayBuffer: prep.normalizedBuffer });
        const dom = new DOMParser().parseFromString('<div>' + (res.value || '') + '</div>', 'text/html').body.firstChild;

        const doc = await PDFDocument.create();
        doc.registerFontkit(fontkit);
        let [pw, ph] = PAGE_SIZES[pSize.get()];
        if (orient.get() === 'l') [pw, ph] = [ph, pw];
        const F = new FlowPdf(doc, [pw, ph], +margin.get());

        // 1) Optional document headers
        const uniqueHeaders = Array.from(new Set(prep.headerParas));
        if (uniqueHeaders.length) {
          for (const hp of uniqueHeaders) {
            await F.para(hp, { size: 9.5, color: rgb(0.38, 0.40, 0.45), after: 3 });
          }
          F.rule();
        }

        // 2) Main document body (headings, paragraphs, textboxes, lists, tables, images)
        progress(0.5);
        await renderDomFlow(dom, F, 0);

        // 3) Fallback: if Mammoth emitted zero body text despite raw XML having <w:t> nodes (e.g. SmartArt/custom XML)
        if (F.drawn === 0 && prep.rawBodyParas.length) {
          for (const rp of prep.rawBodyParas) {
            await F.para(rp, { size: 11, after: 6 });
          }
        }

        // 4) Fallback: if media images exist in word/media/* that Mammoth didn't emit (e.g. shape fills / watermarks / OLE previews)
        if (F.imagesDrawn === 0 && prep.mediaFiles.length) {
          for (const mf of prep.mediaFiles) {
            try {
              const mBytes = await prep.zip.file(mf).async('uint8array');
              const im = await imageToEmbeddable({ bytes: mBytes, type: '', name: mf });
              await F.image(im.bytes, im.kind, im.w * 0.75, im.h * 0.75);
            } catch (e) {
              SSKLogger.warn('PDFSuite', `Fallback media image skipped (${mf})`, e.message);
            }
          }
        }

        // 5) Optional document footers / notes
        const uniqueFooters = Array.from(new Set(prep.footerParas));
        if (uniqueFooters.length) {
          if (F.drawn > 0) F.rule();
          for (const fp of uniqueFooters) {
            await F.para(fp, { size: 9.5, color: rgb(0.38, 0.40, 0.45), after: 3 });
          }
        }

        if (F.drawn === 0 || doc.getPageCount() === 0) {
          throw new Error(t('emptyDoc'));
        }

        progress(0.95);
        showResult([{ name: outName(file, '', 'pdf'), data: await savePdf(doc) }], {
          msg: L(
            `تم تحويل المستند إلى ${doc.getPageCount()} صفحة PDF بنجاح.`,
            `Converted Word document into a ${doc.getPageCount()}-page PDF.`
          )
        });
      }));
    });
  }
});

defTool({
  id: 'excel-to-pdf', cat: 'conv', icon: 'excel2pdf', color: '#2f9e44',
  name: { ar: 'Excel إلى PDF', en: 'Excel to PDF' },
  desc: { ar: 'حوّل جداول Excel وCSV إلى PDF منسق مع دعم كامل للعربية.', en: 'Turn Excel (XLSX/XLS/ODS) and UTF-8 CSV sheets into a formatted PDF with Arabic support.' },
  open(body) {
    dropZone(body, { kind: 'xlsx' }, async ([file]) => {
      busy(t('loading'));
      let wb;
      try {
        await loadScript(LIB.xlsx);
        if (/\.csv$/i.test(file.name)) {
          const csvText = new TextDecoder('utf-8').decode(file.bytes);
          wb = XLSX.read(csvText, { type: 'string' });
        } else {
          wb = XLSX.read(file.bytes, { type: 'array', codepage: 65001 });
        }
      } catch (e) {
        unbusy();
        toast(t('err', e.message));
        return;
      }
      unbusy();
      body.innerHTML = '';

      const pSize = seg([['a4', 'A4'], ['letter', 'Letter']], 'a4');
      const orient = seg([['auto', L('تلقائي', 'Auto')], ['l', L('عرضي', 'Landscape')], ['p', L('طولي', 'Portrait')]], 'auto');
      const sheetSel = h('select', null,
        h('option', { value: '__all__' }, L(`كل الأوراق (${wb.SheetNames.length})`, `All sheets (${wb.SheetNames.length})`)),
        ...wb.SheetNames.map(n => h('option', { value: n }, n))
      );

      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, fmtSize(file.size))),
        wb.SheetNames.length > 1 ? field(L('الورقة', 'Worksheet'), sheetSel) : null,
        h('div', { class: 'row' },
          h('div', { class: 'field' }, h('label', null, L('حجم الصفحة', 'Page size')), pSize),
          h('div', { class: 'field' }, h('label', null, L('الاتجاه', 'Orientation')), orient)
        )
      ));

      body.append(actionBar(L('تحويل إلى PDF', 'Convert to PDF'), async () => {
        const doc = await PDFDocument.create();
        doc.registerFontkit(fontkit);
        const font = await getFont(doc, 'tajawal', true);
        const basePage = PAGE_SIZES[pSize.get()];
        const targetSheets = sheetSel.value === '__all__' ? wb.SheetNames : [sheetSel.value];

        for (let si = 0; si < targetSheets.length; si++) {
          const name = targetSheets[si];
          progress(si / targetSheets.length, name);
          let rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
          rows = rows.filter(r => r.some(c => String(c).trim()));
          if (!rows.length) continue;
          const ncol = Math.max(1, ...rows.map(r => r.length));
          let size = 9;
          const nat = Array.from({ length: ncol }, (_, c) => Math.min(
            220,
            Math.max(28, ...rows.slice(0, 300).map(r => BIDI.measure(sanitizePdfText(String(r[c] ?? ''), false).slice(0, 60), font, size) + 12))
          ));
          const total = nat.reduce((a, b) => a + b, 0);
          const o = orient.get();
          const land = o === 'l' || (o === 'auto' && total > basePage[0] - 60);
          const sz = land ? [basePage[1], basePage[0]] : basePage;
          const F = new FlowPdf(doc, sz, 30);
          const sc = Math.min(1, F.W / Math.max(1, total));
          if (sc < 1) size = Math.max(5.5, size * Math.max(sc, 0.6));
          const colW = nat.map(w => (w * F.W) / Math.max(total, F.W));
          const sample = rows.slice(0, 50).flat().join(' ');
          const rtl = (sample.match(/[\u0600-\u06FF]/g)?.length || 0) > (sample.match(/[A-Za-z]/g)?.length || 0);
          if (targetSheets.length > 1) await F.para(name, { size: 13, bold: true, after: 6 });
          await F.table(rows, { size, colW, rtl, header: true });
        }

        if (!doc.getPageCount()) throw new Error(t('emptyDoc'));
        showResult([{ name: outName(file, '', 'pdf'), data: await savePdf(doc) }]);
      }));
    });
  }
});
