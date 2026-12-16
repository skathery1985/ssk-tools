/* ============ OPTIMIZE ============ */
const {PDFName, PDFRawStream, PDFNumber, PDFArray, PDFDict, PDFRef} = PDFLib;
async function inflate(bytes) {
  const ds = new DecompressionStream('deflate');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function unPredict(data, colors, bpc, columns) {
  const bpp = Math.ceil(colors * bpc / 8), rowLen = Math.ceil(colors * bpc * columns / 8);
  const rows = Math.floor(data.length / (rowLen + 1));
  const out = new Uint8Array(rows * rowLen);
  let prev = new Uint8Array(rowLen);
  for (let r = 0; r < rows; r++) {
    const ft = data[r * (rowLen + 1)], line = data.subarray(r * (rowLen + 1) + 1, (r + 1) * (rowLen + 1));
    const cur = out.subarray(r * rowLen, (r + 1) * rowLen);
    for (let i = 0; i < rowLen; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (ft === 1) v += a; else if (ft === 2) v += b; else if (ft === 3) v += (a + b) >> 1;
      else if (ft === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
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
    if (filter instanceof PDFArray) { if (filter.size() !== 1) continue; filter = filter.lookup(0); }
    const fname = filter ? String(filter) : '';
    const W = g('Width')?.asNumber?.(), H = g('Height')?.asNumber?.(), bpc = g('BitsPerComponent')?.asNumber?.() || 8;
    if (!W || !H || W * H < 40000) continue;
    let cs = g('ColorSpace'), ncomp = 0;
    if (cs instanceof PDFName) ncomp = {'/DeviceRGB': 3, '/DeviceGray': 1, '/DeviceCMYK': 4}[String(cs)] || 0;
    else if (cs instanceof PDFArray && String(cs.lookup(0)) === '/ICCBased') { const st = cs.lookup(1); ncomp = st?.dict?.lookup(PDFName.of('N'))?.asNumber?.() || 0; }
    if (ncomp !== 3) continue; // keep gray/CMYK/indexed untouched (safe)
    if (g('Decode')) continue;
    const orig = obj.contents;
    try {
      let bitmap;
      if (fname === '/DCTDecode') {
        bitmap = await createImageBitmap(new Blob([orig], {type: 'image/jpeg'}));
      } else if (fname === '/FlateDecode' && bpc === 8) {
        let raw = await inflate(orig);
        const dp = g('DecodeParms'); const pred = dp && dp.lookup ? dp.lookup(PDFName.of('Predictor'))?.asNumber?.() : 0;
        if (pred >= 10) raw = unPredict(raw, 3, 8, W); else if (pred > 1) continue;
        if (raw.length < W * H * 3) continue;
        const id = new ImageData(W, H); const px = id.data;
        for (let i = 0, j = 0; i < W * H; i++, j += 3) { px[i * 4] = raw[j]; px[i * 4 + 1] = raw[j + 1]; px[i * 4 + 2] = raw[j + 2]; px[i * 4 + 3] = 255; }
        bitmap = await createImageBitmap(id);
      } else continue;
      const sc = Math.min(1, maxDim / Math.max(W, H));
      const nw = Math.max(1, Math.round(W * sc)), nh = Math.max(1, Math.round(H * sc));
      const c = document.createElement('canvas'); c.width = nw; c.height = nh;
      const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, nw, nh); cx.drawImage(bitmap, 0, 0, nw, nh);
      const jpg = await canvasBytes(c, 'image/jpeg', quality);
      if (jpg.length < orig.length * 0.92) {
        const nd = ctx.obj({Type: 'XObject', Subtype: 'Image', Width: nw, Height: nh, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode', Length: jpg.length});
        for (const k of ['SMask', 'Mask', 'Interpolate', 'Intent', 'OC', 'Metadata']) { const v = d.get(PDFName.of(k)); if (v) nd.set(PDFName.of(k), v); }
        ctx.assign(ref, PDFRawStream.of(nd, jpg));
        changed++;
      }
    } catch (e) { SSKLogger.warn('PDFSuite', 'Image compression skipped stream', e.message); }
    if (done % 10 === 0) { onProg && onProg(done / objs.length); await raf(); }
  }
  return changed;
}
async function rasterizeDoc(file, dpi, quality, onProg) {
  const pdfjs = await loadPdfjsFile(file);
  const out = await PDFDocument.create();
  for (let i = 1; i <= pdfjs.numPages; i++) {
    onProg && onProg((i - 1) / pdfjs.numPages);
    const p = await pdfjs.getPage(i); const vp = p.getViewport({scale: 1});
    const c = await renderPage(p, dpi / 72);
    const img = await out.embedJpg(await canvasBytes(c, 'image/jpeg', quality));
    const pg = out.addPage([vp.width, vp.height]); pg.drawImage(img, {x: 0, y: 0, width: vp.width, height: vp.height});
    c.width = c.height = 1;
  }
  return out;
}
defTool({id: 'compress', cat: 'opt', icon: 'compress', color: '#2f9e44',
  name: {ar: 'ضغط PDF', en: 'Compress PDF'}, desc: {ar: 'قلّل حجم الملف مع الحفاظ على أفضل جودة ممكنة.', en: 'Reduce file size while keeping the best possible quality.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      body.innerHTML = '';
      const note = h('div', {class: 'note hidden'}, L('الضغط الأقصى يحوّل الصفحات إلى صور: حجم أصغر بكثير لكن لن يمكن تحديد النص أو نسخه.', 'Extreme turns pages into images: much smaller, but text will no longer be selectable.'));
      const lvl = seg([['low', L('خفيف', 'Light')], ['rec', L('موصى به', 'Recommended')], ['high', L('قوي', 'Strong')], ['extreme', L('أقصى (صور)', 'Extreme (raster)')]], 'rec', v => { note.classList.toggle('hidden', v !== 'extreme'); });
      const strip = check(L('حذف البيانات الوصفية', 'Remove metadata'), true);
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'margin-bottom:12px'}, h('b', null, file.name), h('span', {class: 'kbd'}, fmtSize(file.size))), h('div', {class: 'lbl', style: 'margin-bottom:6px'}, L('مستوى الضغط', 'Compression level')), lvl, h('div', {style: 'margin-top:12px'}, note), strip));
      body.append(actionBar(L('ضغط', 'Compress PDF'), async () => {
        const v = lvl.get(); let doc;
        if (v === 'extreme') doc = await rasterizeDoc(file, 100, 0.55, progress);
        else {
          doc = await loadPdfLib(file);
          if (v === 'rec') await compressImages(doc, 0.72, 1800, progress);
          if (v === 'high') await compressImages(doc, 0.5, 1100, progress);
        }
        if (strip.input.checked) { doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]); doc.setProducer(SSKPlatform.requireValue(window.PDF_CFG, 'producerName')); doc.setCreator(''); try { doc.catalog.delete(PDFName.of('Metadata')); } catch (e) { } }
        let data = await doc.save({useObjectStreams: true});
        if (data.length >= file.size && v !== 'extreme') data = file.bytes; // never return bigger
        showResult([{name: outName(file, 'compressed'), data}], {before: file.size, after: data.length});
      }));
    });
  }});
defTool({id: 'repair', cat: 'opt', icon: 'repair', color: '#2f9e44',
  name: {ar: 'إصلاح PDF', en: 'Repair PDF'}, desc: {ar: 'حاول استعادة ملف PDF تالف أو لا يفتح بشكل صحيح.', en: 'Try to recover a damaged PDF that won\'t open properly.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('working'));
      try {
        let data;
        try { const doc = await PDFDocument.load(file.bytes, {ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false}); doc.getPages(); data = await doc.save({useObjectStreams: false}); await openPdfjs(data); }
        catch (e) { const doc = await rasterizeDoc(file, 150, 0.85, progress); data = await savePdf(doc); }
        showResult([{name: outName(file, 'repaired'), data}], {msg: L('تمت إعادة بناء الملف.', 'The file was rebuilt.')});
      } catch (e) { toast(L('تعذّر إصلاح الملف', 'Could not repair this file') + ': ' + e.message); }
      finally { unbusy(); }
    });
  }});

/* ============ CONVERT FROM PDF ============ */
function pageRangeField(N) { const i = h('input', {type: 'text', placeholder: L(`الكل (1-${N})`, `All (1-${N})`)}); return {el: field(L('الصفحات', 'Pages'), i, L('اتركه فارغاً لكل الصفحات', 'Leave empty for all pages')), get: () => { if (!i.value.trim()) return Array.from({length: N}, (_, k) => k + 1); const s = []; parseRanges(i.value, N).forEach(([a, b]) => { for (let k = a; k <= b; k++) s.push(k); }); return s; }}; }
defTool({id: 'pdf-to-jpg', cat: 'conv', icon: 'jpg', color: '#f59f00',
  name: {ar: 'PDF إلى صور', en: 'PDF to JPG'}, desc: {ar: 'حوّل كل صفحة إلى صورة JPG أو PNG بجودة عالية.', en: 'Convert each page into a high-quality JPG or PNG image.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading')); let pdfjs;
      try { pdfjs = await loadPdfjsFile(file); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy(); body.innerHTML = '';
      const fmt = seg([['jpg', 'JPG'], ['png', 'PNG']], 'jpg');
      const dpi = seg([[72, L('عادي 72', 'Low 72')], [150, L('جيد 150', 'Good 150')], [300, L('عالي 300', 'High 300')]], 150);
      const pr = pageRangeField(pdfjs.numPages);
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'margin-bottom:12px'}, h('b', null, file.name), h('span', {class: 'kbd'}, t('pages', pdfjs.numPages))),
        h('div', {class: 'row'}, h('div', {class: 'field'}, h('label', null, L('الصيغة', 'Format')), fmt), h('div', {class: 'field'}, h('label', null, L('الدقة (DPI)', 'Resolution (DPI)')), dpi)), pr.el));
      body.append(actionBar(L('تحويل إلى صور', 'Convert to images'), async () => {
        const pages = pr.get(), outs = [], f = fmt.get();
        for (let k = 0; k < pages.length; k++) {
          progress(k / pages.length, `${k + 1} / ${pages.length}`);
          const c = await renderPage(await pdfjs.getPage(pages[k]), dpi.get() / 72);
          outs.push({name: `${baseName(file.name)}_${pages[k]}.${f}`, data: await canvasToBlob(c, f === 'png' ? 'image/png' : 'image/jpeg', 0.92)});
          c.width = c.height = 1;
        }
        showResult(outs, {zipName: outName(file, 'images', 'zip')});
      }));
    });
  }});

/* text extraction into lines (shared) */
async function pageLines(pdfPage) {
  const tc = await pdfPage.getTextContent();
  const vp = pdfPage.getViewport({scale: 1});
  const items = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) { if (it.str && items.length) items[items.length - 1].trail = true; continue; }
    const m = pdfjsLib.Util.transform(vp.transform, it.transform);
    const fh = Math.hypot(m[2], m[3]) || 10;
    const sx = Math.hypot(it.transform[0], it.transform[1]) || 1;
    const w = it.width * (Math.hypot(m[0], m[1]) / sx);
    items.push({str: it.str, x: m[4], y: m[5], w, h: fh, rtl: RTL_RE.test(it.str), bold: /bold|black|heavy/i.test((tc.styles[it.fontName] || {}).fontFamily || '') || /bold/i.test(it.fontName)});
  }
  items.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const it of items) {
    const ln = lines.find(l => Math.abs(l.y - it.y) < Math.min(l.h, it.h) * 0.5);
    if (ln) { ln.items.push(it); ln.h = Math.max(ln.h, it.h); } else lines.push({y: it.y, h: it.h, items: [it]});
  }
  lines.sort((a, b) => a.y - b.y);
  for (const ln of lines) {
    const ar = ln.items.reduce((s, i) => s + (i.str.match(/[؀-ۿ]/g) || []).length, 0), la = ln.items.reduce((s, i) => s + (i.str.match(/[A-Za-z]/g) || []).length, 0);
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
    ln.text = text.replace(/\s+$/, ''); ln.cells = cells;
    ln.size = ln.h; ln.bold = ln.items.every(i => i.bold);
    ln.x0 = Math.min(...ln.items.map(i => i.x)); ln.x1 = Math.max(...ln.items.map(i => i.x + i.w));
  }
  return {lines, width: vp.width, height: vp.height};
}
function linesToParagraphs(lines) {
  const paras = [];
  let cur = null;
  for (const ln of lines) {
    if (cur) {
      const gap = ln.y - cur.lastY;
      if (gap < cur.size * 1.75 && Math.abs(ln.size - cur.size) < 1.5 && ln.rtl === cur.rtl && ln.bold === cur.bold) { cur.text += ' ' + ln.text.trim(); cur.lastY = ln.y; continue; }
      paras.push(cur);
    }
    cur = {text: ln.text.trim(), size: ln.size, rtl: ln.rtl, bold: ln.bold, lastY: ln.y, center: false};
  }
  if (cur) paras.push(cur);
  return paras;
}
const xmlEsc = s => String(s).replace(/[<>&"]/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
async function buildDocx({paragraphs, images, pageW = 11906, pageH = 16838, margin = 1134}) {
  const z = new JSZip();
  const rels = [], body = [];
  if (images) {
    images.forEach((im, i) => {
      const id = 'rIdImg' + i; rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/p${i}.jpg"/>`);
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
  return z.generateAsync({type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE'});
}
defTool({id: 'pdf-to-word', cat: 'conv', icon: 'word', color: '#1c7ed6',
  name: {ar: 'PDF إلى Word', en: 'PDF to Word'}, desc: {ar: 'حوّل PDF إلى مستند Word قابل للتعديل مع دعم النص العربي.', en: 'Convert PDF to an editable Word document, Arabic included.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading')); let pdfjs;
      try { pdfjs = await loadPdfjsFile(file); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy(); body.innerHTML = '';
      const mode = seg([['text', L('نص قابل للتعديل', 'Editable text')], ['image', L('مطابق للشكل (صور)', 'Exact look (images)')]], 'text');
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'margin-bottom:12px'}, h('b', null, file.name), h('span', {class: 'kbd'}, t('pages', pdfjs.numPages))), h('div', {class: 'lbl', style: 'margin-bottom:6px'}, L('طريقة التحويل', 'Conversion mode')), mode,
        h('p', {class: 'kbd'}, L('«نص قابل للتعديل» يستخرج النص والفقرات (تنسيق مبسّط). «مطابق للشكل» يحافظ على الشكل تماماً لكن كصور. الملفات الممسوحة ضوئياً لا تحتوي نصاً.', '"Editable text" extracts text and paragraphs (simplified layout). "Exact look" keeps the layout as images. Scanned PDFs contain no text.'))));
      body.append(actionBar(L('تحويل إلى Word', 'Convert to Word'), async () => {
        const N = pdfjs.numPages;
        const p1 = (await pdfjs.getPage(1)).getViewport({scale: 1});
        const pageW = Math.round(p1.width * 20), pageH = Math.round(p1.height * 20);
        let blob;
        if (mode.get() === 'text') {
          const paragraphs = []; let any = false;
          for (let i = 1; i <= N; i++) {
            progress((i - 1) / N);
            const {lines} = await pageLines(await pdfjs.getPage(i));
            if (lines.length) any = true;
            paragraphs.push(...linesToParagraphs(lines));
            if (i < N) paragraphs.push({pageBreak: true});
          }
          if (!any) toast(L('لم يُعثر على نص — قد يكون الملف ممسوحاً ضوئياً. جرّب وضع «مطابق للشكل».', 'No text found — the file may be scanned. Try "Exact look".'), 5000);
          blob = await buildDocx({paragraphs, pageW, pageH});
        } else {
          const images = []; const margin = 360;
          for (let i = 1; i <= N; i++) {
            progress((i - 1) / N);
            const pg = await pdfjs.getPage(i); const vp = pg.getViewport({scale: 1});
            const c = await renderPage(pg, 2);
            const maxW = pageW - margin * 2, maxH = pageH - margin * 2 - 200;
            const sc = Math.min(maxW / (vp.width * 20), maxH / (vp.height * 20));
            images.push({data: await canvasBytes(c, 'image/jpeg', 0.85), wTw: vp.width * 20 * sc, hTw: vp.height * 20 * sc});
          }
          blob = await buildDocx({images, pageW, pageH, margin});
        }
        showResult([{name: outName(file, '', 'docx'), data: blob}]);
      }));
    });
  }});
defTool({id: 'pdf-to-ppt', cat: 'conv', icon: 'ppt', color: '#e03131',
  name: {ar: 'PDF إلى PowerPoint', en: 'PDF to PowerPoint'}, desc: {ar: 'حوّل صفحات PDF إلى شرائح عرض PowerPoint.', en: 'Turn PDF pages into PowerPoint slides.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      try {
        await loadScript(LIB.pptx);
        const pdfjs = await loadPdfjsFile(file);
        const N = pdfjs.numPages;
        const vp1 = (await pdfjs.getPage(1)).getViewport({scale: 1});
        const pptx = new PptxGenJS();
        const W = 10, H = 10 * vp1.height / vp1.width;
        pptx.defineLayout({name: 'PDF', width: W, height: H}); pptx.layout = 'PDF';
        for (let i = 1; i <= N; i++) {
          progress((i - 1) / N, `${i} / ${N}`);
          const pg = await pdfjs.getPage(i); const vp = pg.getViewport({scale: 1});
          const c = await renderPage(pg, 2);
          const s = pptx.addSlide();
          const sc = Math.min(W / vp.width, H / vp.height);
          const w = vp.width * sc, hh = vp.height * sc;
          s.addImage({data: c.toDataURL('image/jpeg', 0.88), x: (W - w) / 2, y: (H - hh) / 2, w, h: hh});
          c.width = c.height = 1;
        }
        const blob = await pptx.write({outputType: 'blob'});
        showResult([{name: outName(file, '', 'pptx'), data: blob}]);
      } catch (e) { if (e.message !== 'cancel') toast(t('err', e.message)); }
      finally { unbusy(); }
    });
  }});
defTool({id: 'pdf-to-excel', cat: 'conv', icon: 'excel', color: '#2f9e44',
  name: {ar: 'PDF إلى Excel', en: 'PDF to Excel'}, desc: {ar: 'استخرج الجداول والبيانات من PDF إلى جدول Excel.', en: 'Pull tables and data from a PDF into an Excel sheet.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      try {
        await loadScript(LIB.xlsx);
        const pdfjs = await loadPdfjsFile(file);
        const wb = XLSX.utils.book_new(); let rtlVotes = 0, any = false;
        for (let i = 1; i <= pdfjs.numPages; i++) {
          progress((i - 1) / pdfjs.numPages);
          const {lines} = await pageLines(await pdfjs.getPage(i));
          if (lines.length) any = true;
          const rows = lines.map(l => { rtlVotes += l.rtl ? 1 : -1; return l.cells.map(c => /^-?[\d,]+(\.\d+)?$/.test(c) ? Number(c.replace(/,/g, '')) : c); });
          const ws = XLSX.utils.aoa_to_sheet(rows.length ? rows : [['']]);
          const maxCols = Math.max(1, ...rows.map(r => r.length));
          ws['!cols'] = Array.from({length: maxCols}, (_, c) => ({wch: Math.min(60, Math.max(8, ...rows.map(r => String(r[c] ?? '').length + 2)))}));
          XLSX.utils.book_append_sheet(wb, ws, L('صفحة ', 'Page ') + i);
        }
        if (!any) toast(L('لم يُعثر على نص في الملف', 'No text found in this file'), 4000);
        wb.Workbook = {Views: [{RTL: rtlVotes > 0}]};
        const out = XLSX.write(wb, {bookType: 'xlsx', type: 'array'});
        showResult([{name: outName(file, '', 'xlsx'), data: new Uint8Array(out)}]);
      } catch (e) { if (e.message !== 'cancel') toast(t('err', e.message)); }
      finally { unbusy(); }
    });
  }});
defTool({id: 'pdf-to-text', cat: 'conv', icon: 'text', color: '#495057',
  name: {ar: 'PDF إلى نص', en: 'PDF to Text'}, desc: {ar: 'استخرج كل النص من ملف PDF إلى ملف نصي (TXT).', en: 'Extract all text from a PDF into a .txt file.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      try {
        const pdfjs = await loadPdfjsFile(file); let txt = '';
        for (let i = 1; i <= pdfjs.numPages; i++) { progress((i - 1) / pdfjs.numPages); const {lines} = await pageLines(await pdfjs.getPage(i)); txt += lines.map(l => l.text).join('\n') + '\n\n'; }
        unbusy();
        showResult([{name: outName(file, '', 'txt'), data: new Blob(['﻿' + txt], {type: 'text/plain'})}]);
        const ta = h('textarea', {rows: 10, style: 'margin-top:14px;direction:auto;unicode-bidi:plaintext', readonly: true}); ta.value = txt.trim();
        $('#tvBody .result').append(ta, h('button', {class: 'btn', style: 'margin-top:8px', onclick: async () => { try { await navigator.clipboard.writeText(txt); toast(L('تم النسخ', 'Copied')); } catch (e) { ta.select(); } }, html: svg('copy')}, h('span', null, L('نسخ النص', 'Copy text'))));
      } catch (e) { if (e.message !== 'cancel') toast(t('err', e.message)); }
      finally { unbusy(); }
    });
  }});

/* ============ CONVERT TO PDF ============ */
const PAGE_SIZES = {a4: [595.28, 841.89], letter: [612, 792]};
async function imageToEmbeddable(file) {
  const isJpg = /jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name), isPng = /png/i.test(file.type) || /\.png$/i.test(file.name);
  const bmp = await createImageBitmap(new Blob([file.bytes], {type: file.type || 'image/*'}));
  const w = bmp.width, hh = bmp.height;
  if (isJpg) return {kind: 'jpg', bytes: file.bytes, w, h: hh};
  if (isPng) return {kind: 'png', bytes: file.bytes, w, h: hh};
  const c = document.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d').drawImage(bmp, 0, 0);
  return {kind: 'png', bytes: await canvasBytes(c, 'image/png'), w, h: hh};
}
defTool({id: 'jpg-to-pdf', cat: 'conv', icon: 'img2pdf', color: '#f59f00',
  name: {ar: 'صور إلى PDF', en: 'JPG to PDF'}, desc: {ar: 'حوّل صور JPG وPNG وغيرها إلى ملف PDF واحد مع التحكم بالحجم والهوامش.', en: 'Turn JPG, PNG and other images into one PDF with size and margin control.'},
  open(body) {
    let files = [];
    const show = () => {
      body.innerHTML = '';
      if (!files.length) return dropZone(body, {kind: 'img', multiple: true}, objs => { files.push(...objs); show(); });
      const list = h('div', {class: 'files'});
      const draw = () => { list.innerHTML = ''; files.forEach((f, i) => { f.__rm = () => { files.splice(i, 1); show(); }; f.__url = f.__url || URL.createObjectURL(new Blob([f.bytes], {type: f.type})); list.append(fileRow(f, fmtSize(f.size), h('img', {src: f.__url}))); }); };
      draw();
      Sortable.create(list, {handle: '.handle', animation: 150, onEnd: e => { const [m] = files.splice(e.oldIndex, 1); files.splice(e.newIndex, 0, m); draw(); }});
      const size = seg([['fit', L('مقاس الصورة', 'Fit image')], ['a4', 'A4'], ['letter', 'Letter']], 'a4');
      const orient = seg([['auto', L('تلقائي', 'Auto')], ['p', L('طولي', 'Portrait')], ['l', L('عرضي', 'Landscape')]], 'auto');
      const margin = seg([[0, L('بدون', 'None')], [18, L('صغير', 'Small')], [40, L('كبير', 'Big')]], 18);
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'justify-content:space-between;margin-bottom:10px'}, h('b', null, L(`${files.length} صور — اسحب لإعادة الترتيب`, `${files.length} images — drag to reorder`)), h('button', {class: 'btn', onclick: async () => { files.push(...await toFileObjs(await pickFiles(ACCEPT.img, true), 'img')); show(); }, html: svg('plus')}, h('span', null, t('addMore')))), list));
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row'}, h('div', {class: 'field'}, h('label', null, L('حجم الصفحة', 'Page size')), size), h('div', {class: 'field'}, h('label', null, L('الاتجاه', 'Orientation')), orient), h('div', {class: 'field'}, h('label', null, L('الهوامش', 'Margin')), margin))));
      body.append(actionBar(L('تحويل إلى PDF', 'Convert to PDF'), async () => {
        const doc = await PDFDocument.create();
        for (let i = 0; i < files.length; i++) {
          progress(i / files.length);
          const im = await imageToEmbeddable(files[i]);
          const img = im.kind === 'jpg' ? await doc.embedJpg(im.bytes) : await doc.embedPng(im.bytes);
          const m = +margin.get();
          let pw, ph;
          if (size.get() === 'fit') { pw = im.w * 0.75 + m * 2; ph = im.h * 0.75 + m * 2; }
          else {
            [pw, ph] = PAGE_SIZES[size.get()];
            const o = orient.get(); const land = o === 'l' || (o === 'auto' && im.w > im.h);
            if (land) [pw, ph] = [ph, pw];
          }
          const pg = doc.addPage([pw, ph]);
          const sc = Math.min((pw - m * 2) / im.w, (ph - m * 2) / im.h);
          const w = im.w * sc, hh = im.h * sc;
          pg.drawImage(img, {x: (pw - w) / 2, y: (ph - hh) / 2, width: w, height: hh});
        }
        showResult([{name: (files.length === 1 ? baseName(files[0].name) : 'images') + '.pdf', data: await savePdf(doc)}]);
      }));
    };
    show();
  }});

/* simple flow layout engine for Word/Excel -> PDF */
class FlowPdf {
  constructor(doc, size, margin) { this.doc = doc; this.size = size; this.m = margin; this.page = null; this.y = 0; this.newPage(); }
  get W() { return this.size[0] - this.m * 2; }
  newPage() { this.page = this.doc.addPage(this.size); this.y = this.size[1] - this.m; }
  ensure(hh) { if (this.y - hh < this.m) this.newPage(); }
  async para(text, {size = 11, bold = false, color, indent = 0, after = 6, dir, align}) {
    text = String(text).replace(/\s+/g, ' ').trim(); if (!text) { this.y -= size * 0.8; return; }
    const font = await getFont(this.doc, 'tajawal', bold);
    dir = dir || BIDI.baseDir(text);
    const lines = BIDI.wrap(text, font, size, this.W - indent);
    const lh = size * 1.45;
    for (const ln of lines) {
      this.ensure(lh);
      const x = this.m + (dir === 'rtl' ? 0 : indent);
      BIDI.draw(this.page, ln, {x, y: this.y - size * 1.05, size, font, width: this.W - indent, dir, align: align || 'start', color: color || rgb(0.1, 0.1, 0.1)});
      this.y -= lh;
    }
    this.y -= after;
  }
  async image(bytes, kind, w, hh) {
    const img = kind === 'jpg' ? await this.doc.embedJpg(bytes) : await this.doc.embedPng(bytes);
    let sc = Math.min(1, this.W / w); let dw = w * sc, dh = hh * sc;
    const maxH = this.size[1] - this.m * 2; if (dh > maxH) { sc = maxH / dh; dw *= sc; dh *= sc; }
    this.ensure(dh + 6);
    this.page.drawImage(img, {x: this.m + (this.W - dw) / 2, y: this.y - dh, width: dw, height: dh}); this.y -= dh + 8;
  }
  async table(rows, {size = 10, header = true, colW, rtl}) {
    const font = await getFont(this.doc, 'tajawal', false), bfont = await getFont(this.doc, 'tajawal', true);
    const ncol = Math.max(1, ...rows.map(r => r.length));
    colW = colW || Array(ncol).fill(this.W / ncol);
    const pad = 3, lh = size * 1.35;
    const drawRow = (cellsLines, ri, rh, isHead) => {
      let x = rtl ? this.m + colW.reduce((a, b) => a + b, 0) : this.m;
      for (let c = 0; c < ncol; c++) {
        const cw = colW[c]; if (rtl) x -= cw;
        if (isHead) this.page.drawRectangle({x, y: this.y - rh, width: cw, height: rh, color: rgb(0.93, 0.95, 0.97)});
        this.page.drawRectangle({x, y: this.y - rh, width: cw, height: rh, borderColor: rgb(0.7, 0.72, 0.76), borderWidth: 0.5});
        (cellsLines[c] || []).forEach((ln, li) => BIDI.draw(this.page, ln, {x: x + pad, y: this.y - pad - size * 1.0 - li * lh, size, font: isHead ? bfont : font, width: cw - pad * 2, color: rgb(0.1, 0.1, 0.1)}));
        if (!rtl) x += cw;
      }
      this.y -= rh;
    };
    let headLines = null, headH = 0;
    for (let r = 0; r < rows.length; r++) {
      const isHead = header && r === 0;
      const cellsLines = Array.from({length: ncol}, (_, c) => { const v = rows[r][c]; return v == null || v === '' ? [] : BIDI.wrap(String(v), isHead ? bfont : font, size, colW[c] - pad * 2); });
      const rh = Math.max(1, ...cellsLines.map(l => l.length)) * lh + pad * 2;
      if (this.y - rh < this.m) { this.newPage(); if (headLines && !isHead) drawRow(headLines, 0, headH, true); }
      drawRow(cellsLines, r, rh, isHead);
      if (isHead) { headLines = cellsLines; headH = rh; }
    }
    this.y -= 10;
  }
}
defTool({id: 'word-to-pdf', cat: 'conv', icon: 'word', color: '#1c7ed6',
  name: {ar: 'Word إلى PDF', en: 'Word to PDF'}, desc: {ar: 'حوّل مستندات Word (DOCX) إلى PDF مع دعم العربية والصور والجداول.', en: 'Convert Word (DOCX) documents to PDF with Arabic, images and tables.'},
  open(body) {
    dropZone(body, {kind: 'docx'}, async ([file]) => {
      busy(t('working'));
      try {
        await loadScript(LIB.mammoth);
        const res = await mammoth.convertToHtml({arrayBuffer: file.bytes.buffer.slice(file.bytes.byteOffset, file.bytes.byteOffset + file.bytes.byteLength)});
        const dom = new DOMParser().parseFromString('<div>' + res.value + '</div>', 'text/html').body.firstChild;
        const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
        const F = new FlowPdf(doc, PAGE_SIZES.a4, 56);
        const HS = {H1: 22, H2: 18, H3: 15, H4: 13, H5: 12, H6: 11};
        const kids = Array.from(dom.children);
        for (let i = 0; i < kids.length; i++) {
          progress(i / kids.length);
          const el = kids[i], tag = el.tagName;
          for (const img of $$('img', el)) {
            try { const u = img.getAttribute('src'); const b = dataUrlToBytes(u); const im = await imageToEmbeddable({bytes: b, type: u.slice(5, u.indexOf(';')), name: ''}); await F.image(im.bytes, im.kind, im.w * 0.75, im.h * 0.75); } catch (e) { SSKLogger.warn('PDFSuite', 'DOCX image embed skipped', e.message); }
          }
          if (HS[tag]) await F.para(el.textContent, {size: HS[tag], bold: true, after: 8});
          else if (tag === 'P') { const strong = el.querySelector('strong'); await F.para(el.textContent, {bold: !!strong && strong.textContent.trim() === el.textContent.trim()}); }
          else if (tag === 'UL' || tag === 'OL') { let n = 1; for (const li of $$(':scope > li', el)) await F.para((tag === 'OL' ? (n++) + '. ' : '• ') + li.textContent, {indent: 16, after: 3}); F.y -= 4; }
          else if (tag === 'TABLE') { const rows = $$('tr', el).map(tr => $$('td,th', tr).map(td => td.textContent.trim())); const txt = rows.flat().join(' '); await F.table(rows, {rtl: BIDI.baseDir(txt) === 'rtl', header: true}); }
          else if (el.textContent.trim()) await F.para(el.textContent, {});
        }
        showResult([{name: outName(file, '', 'pdf'), data: await savePdf(doc)}], {msg: L('تم التحويل بتنسيق مبسّط (العناوين، الفقرات، القوائم، الجداول، الصور).', 'Converted with simplified formatting (headings, paragraphs, lists, tables, images).')});
      } catch (e) { toast(t('err', e.message)); }
      finally { unbusy(); }
    });
  }});
defTool({id: 'excel-to-pdf', cat: 'conv', icon: 'excel', color: '#2f9e44',
  name: {ar: 'Excel إلى PDF', en: 'Excel to PDF'}, desc: {ar: 'حوّل جداول Excel وCSV إلى PDF منسق مع دعم العربية.', en: 'Turn Excel and CSV sheets into a tidy PDF, Arabic supported.'},
  open(body) {
    dropZone(body, {kind: 'xlsx'}, async ([file]) => {
      busy(t('working'));
      try {
        await loadScript(LIB.xlsx);
        const wb = XLSX.read(file.bytes, {type: 'array'});
        const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
        const font = await getFont(doc, 'tajawal', true);
        for (const name of wb.SheetNames) {
          let rows = XLSX.utils.sheet_to_json(wb.Sheets[name], {header: 1, raw: false, defval: ''});
          rows = rows.filter(r => r.some(c => String(c).trim()));
          if (!rows.length) continue;
          const ncol = Math.max(...rows.map(r => r.length));
          let size = 9;
          const nat = Array.from({length: ncol}, (_, c) => Math.min(220, Math.max(28, ...rows.slice(0, 300).map(r => font.widthOfTextAtSize(String(r[c] ?? '').slice(0, 60), size) + 10))));
          const total = nat.reduce((a, b) => a + b, 0);
          const land = total > PAGE_SIZES.a4[0] - 60;
          const sz = land ? [PAGE_SIZES.a4[1], PAGE_SIZES.a4[0]] : PAGE_SIZES.a4;
          const F = new FlowPdf(doc, sz, 30);
          const sc = Math.min(1, F.W / total);
          if (sc < 1) size = Math.max(5.5, size * Math.max(sc, 0.6));
          const colW = nat.map(w => w * F.W / Math.max(total, F.W) * (sc < 1 ? 1 : 1));
          const rtl = rows.slice(0, 50).flat().join(' ').match(/[؀-ۿ]/g)?.length > (rows.slice(0, 50).flat().join(' ').match(/[A-Za-z]/g)?.length || 0);
          if (wb.SheetNames.length > 1) await F.para(name, {size: 13, bold: true, after: 6});
          await F.table(rows, {size, colW, rtl, header: true});
        }
        if (!doc.getPageCount()) throw new Error(L('الملف فارغ', 'Empty file'));
        showResult([{name: outName(file, '', 'pdf'), data: await savePdf(doc)}]);
      } catch (e) { toast(t('err', e.message)); }
      finally { unbusy(); }
    });
  }});
