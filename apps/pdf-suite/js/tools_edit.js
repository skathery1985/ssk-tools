/* ============ EDIT / SECURITY TOOLS ============ */
// "editor space": x right, y up, origin = bottom-left of the page as displayed (rotation & crop applied)
function eSpace(page) {
  const cb = page.getCropBox(); const r = ((page.getRotation().angle % 360) + 360) % 360;
  const {x: x0, y: y0, width: w, height: hh} = cb;
  if (r === 90) return {W: hh, H: w, M: [0, 1, -1, 0, x0 + w, y0]};
  if (r === 180) return {W: w, H: hh, M: [-1, 0, 0, -1, x0 + w, y0 + hh]};
  if (r === 270) return {W: hh, H: w, M: [0, -1, 1, 0, x0, y0 + hh]};
  return {W: w, H: hh, M: [1, 0, 0, 1, x0, y0]};
}
function inESpace(page, fn) {
  const es = eSpace(page);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...es.M));
  const r = fn(es.W, es.H);
  page.pushOperators(popGraphicsState());
  return r;
}
function fontSelect(val = 'tajawal', arabicOnly) {
  const s = h('select');
  Object.entries(FONT_DEFS).forEach(([k, d]) => { if (arabicOnly && d.std) return; s.append(h('option', {value: k}, d.name)); });
  s.value = val; return s;
}

defTool({id: 'page-numbers', cat: 'edit', icon: 'numbers', color: '#7048e8',
  name: {ar: 'ترقيم الصفحات', en: 'Page numbers'}, desc: {ar: 'أضف أرقام الصفحات أو ترويسة/تذييل نصي بالعربية أو الإنجليزية.', en: 'Add page numbers or a text header/footer in Arabic or English.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading')); let src;
      try { src = await prepSource(file); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy(); body.innerHTML = '';
      const N = src.count;
      let pos = 'bc';
      const posGrid = h('div', {style: 'display:grid;grid-template-columns:repeat(3,44px);gap:6px'});
      ['tl', 'tc', 'tr', 'bl', 'bc', 'br'].forEach(p => posGrid.append(h('button', {type: 'button', class: 'ibtn' + (p === pos ? ' on' : ''), 'data-p': p, style: 'width:44px;height:36px', onclick: e => { pos = p; $$('button', posGrid).forEach(b => b.style.background = b.dataset.p === p ? 'var(--pri)' : ''); $$('button', posGrid).forEach(b => b.style.color = b.dataset.p === p ? '#fff' : ''); }}, h('span', {style: `display:block;width:22px;height:16px;border:1.5px solid currentColor;border-radius:2px;position:relative`, html: `<i style="position:absolute;${p[0] === 't' ? 'top' : 'bottom'}:2px;${p[1] === 'l' ? 'left:2px' : p[1] === 'r' ? 'right:2px' : 'left:7px'};width:6px;height:3px;background:currentColor"></i>`}))));
      setTimeout(() => $(`[data-p=${pos}]`, posGrid).click());
      const presets = [['{n}', '1'], ['{n} / {total}', '1 / 9'], [L('صفحة {n} من {total}', 'Page {n} of {total}'), L('صفحة 1 من 9', 'Page 1 of 9')], ['- {n} -', '- 1 -']];
      const tpl = h('input', {type: 'text', value: '{n}'});
      const pre = h('select', {onchange: () => tpl.value = pre.value}, presets.map(([v, l]) => h('option', {value: v}, l)));
      const start = numInput(1, -999, 99999), from = numInput(1, 1, N), to = numInput(N, 1, N);
      const size = numInput(11, 5, 72), color = h('input', {type: 'color', value: '#333333'}), font = fontSelect('tajawal');
      const margin = numInput(24, 0, 200), arDig = check(L('أرقام عربية مشرقية (١٢٣)', 'Eastern Arabic digits (١٢٣)'), LANG === 'ar'), bold = check(L('خط عريض', 'Bold'), false);
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'margin-bottom:12px'}, h('b', null, file.name), h('span', {class: 'kbd'}, t('pages', N))),
        h('div', {class: 'two'},
          h('div', null, h('div', {class: 'lbl', style: 'margin-bottom:6px'}, L('الموضع', 'Position')), posGrid, h('div', {style: 'height:12px'}),
            field(L('الصيغة', 'Format'), pre), field(L('النص (استخدم {n} للرقم و {total} للإجمالي)', 'Text ({n} = number, {total} = total)'), tpl)),
          h('div', null, h('div', {class: 'row'}, field(L('من صفحة', 'From page'), from), field(L('إلى صفحة', 'To page'), to), field(L('أول رقم', 'First number'), start)),
            h('div', {class: 'row'}, field(L('الخط', 'Font'), font), field(L('الحجم', 'Size'), size), field(L('اللون', 'Color'), color), field(L('الهامش', 'Margin'), margin)), arDig, bold))));
      body.append(actionBar(L('إضافة الأرقام', 'Add page numbers'), async () => {
        const doc = await loadPdfLib(file);
        const a = Math.max(1, +from.value), b = Math.min(N, +to.value);
        const total = b - a + 1;
        for (let i = a; i <= b; i++) {
          const pg = doc.getPage(i - 1);
          let txt = tpl.value.replace(/\{n\}/g, String(+start.value + i - a)).replace(/\{total\}/g, String(total + (+start.value) - 1));
          if (arDig.input.checked) txt = toArabicDigits(txt);
          const fk = fontKeyFor(font.value, txt); const f = await getFont(doc, fk, bold.input.checked);
          const s = +size.value || 11, m = +margin.value;
          inESpace(pg, (W, H) => {
            const w = BIDI.measure(txt, f, s);
            const x = pos[1] === 'l' ? m : pos[1] === 'r' ? W - m - w : (W - w) / 2;
            const y = pos[0] === 't' ? H - m - s * 0.8 : m;
            BIDI.draw(pg, txt, {x, y, size: s, font: f, color: hexToRgb(color.value), width: w});
          });
        }
        showResult([{name: outName(file, 'numbered'), data: await savePdf(doc)}]);
      }));
    });
  }});

defTool({id: 'watermark', cat: 'edit', icon: 'watermark', color: '#7048e8',
  name: {ar: 'علامة مائية', en: 'Add watermark'}, desc: {ar: 'أضف نصاً (عربي أو إنجليزي) أو صورة كعلامة مائية على الصفحات.', en: 'Stamp text (Arabic or English) or an image over your pages.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading')); let src;
      try { src = await prepSource(file); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy(); body.innerHTML = '';
      const N = src.count;
      const txt = h('input', {type: 'text', value: L('سري', 'CONFIDENTIAL')});
      const font = fontSelect('tajawal'), size = numInput(60, 6, 300), color = h('input', {type: 'color', value: '#dc2626'});
      const opacity = h('input', {type: 'range', min: 5, max: 100, value: 25}), rot = numInput(45, -180, 180), bold = check(L('خط عريض', 'Bold'), true);
      let imgFile = null; const imgLbl = h('span', {class: 'kbd'}, L('لم تُختر صورة', 'No image selected'));
      const imgScale = h('input', {type: 'range', min: 5, max: 100, value: 40});
      const layout = seg([['center', L('في المنتصف', 'Centered')], ['tile', L('متكرر', 'Tiled')]], 'center');
      const pr = pageRangeField(N);
      const textBox = h('div', null, field(L('النص', 'Text'), txt), h('div', {class: 'row'}, field(L('الخط', 'Font'), font), field(L('الحجم', 'Size'), size), field(L('اللون', 'Color'), color)), bold);
      const imgBox = h('div', {class: 'hidden'}, h('div', {class: 'row', style: 'margin-bottom:10px'}, h('button', {class: 'btn', onclick: async () => { const [f] = await toFileObjs(await pickFiles(ACCEPT.img, false), 'img'); if (f) { imgFile = f; imgLbl.textContent = f.name; } }}, L('اختيار صورة', 'Choose image')), imgLbl), field(L('حجم الصورة (% من عرض الصفحة)', 'Image size (% of page width)'), imgScale));
      const type = seg([['text', L('نص', 'Text')], ['image', L('صورة', 'Image')]], 'text', v => { textBox.classList.toggle('hidden', v !== 'text'); imgBox.classList.toggle('hidden', v !== 'image'); });
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'margin-bottom:12px'}, h('b', null, file.name), h('span', {class: 'kbd'}, t('pages', N))), type, h('div', {style: 'margin-top:14px'}, textBox, imgBox),
        h('div', {class: 'row'}, field(L('الشفافية', 'Opacity'), opacity), field(L('زاوية الدوران', 'Rotation'), rot)), h('div', {class: 'lbl', style: 'margin-bottom:6px'}, L('التوزيع', 'Layout')), layout, h('div', {style: 'height:12px'}), pr.el));
      body.append(actionBar(L('إضافة العلامة المائية', 'Add watermark'), async () => {
        const doc = await loadPdfLib(file);
        const op = +opacity.value / 100, ang = +rot.value || 0;
        let img = null, f = null, s = +size.value || 40, text = txt.value;
        if (type.get() === 'image') { if (!imgFile) { toast(L('اختر صورة أولاً', 'Choose an image first')); return; } const im = await imageToEmbeddable(imgFile); img = im.kind === 'jpg' ? await doc.embedJpg(im.bytes) : await doc.embedPng(im.bytes); }
        else { if (!text.trim()) { toast(L('اكتب نص العلامة', 'Enter watermark text')); return; } f = await getFont(doc, fontKeyFor(font.value, text), bold.input.checked); }
        const rad = ang * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad);
        for (const n of pr.get()) {
          const pg = doc.getPage(n - 1);
          inESpace(pg, (W, H) => {
            let bw, bh;
            if (img) { bw = W * (+imgScale.value / 100); bh = bw * img.height / img.width; } else { bw = BIDI.measure(text, f, s); bh = s; }
            const centers = [];
            if (layout.get() === 'center') centers.push([W / 2, H / 2]);
            else { const gx = Math.max(bw, bh) * 1.2 + 40, gy = Math.max(bh * 3, bw * 0.6) + 40; for (let y = gy / 2; y < H + gy; y += gy) for (let x = (Math.round(y / gy) % 2 ? gx / 2 : 0); x < W + gx; x += gx) centers.push([x, y]); }
            for (const [cx, cy] of centers) {
              const lx = -bw / 2, ly = img ? -bh / 2 : -bh * 0.35;
              const ax = cx + lx * cs - ly * sn, ay = cy + lx * sn + ly * cs;
              if (img) pg.drawImage(img, {x: ax, y: ay, width: bw, height: bh, rotate: degrees(ang), opacity: op});
              else BIDI.draw(pg, text, {x: ax, y: ay, size: s, font: f, color: hexToRgb(color.value), opacity: op, rotate: ang, width: bw});
            }
          });
        }
        showResult([{name: outName(file, 'watermarked'), data: await savePdf(doc)}]);
      }));
    });
  }});

defTool({id: 'crop', cat: 'edit', icon: 'crop', color: '#7048e8',
  name: {ar: 'قص PDF', en: 'Crop PDF'}, desc: {ar: 'قص هوامش الصفحات أو حدد منطقة لإبقائها.', en: 'Trim page margins or keep a selected area.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading')); let pdfjs;
      try { pdfjs = await loadPdfjsFile(file); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      const p1 = await pdfjs.getPage(1); const vp = p1.getViewport({scale: 1});
      const cv = await renderPage(p1, Math.min(2, 700 / vp.width));
      unbusy(); body.innerHTML = '';
      const mm = 72 / 25.4;
      const inps = {t: numInput(10, 0, 500), r: numInput(10, 0, 500), b: numInput(10, 0, 500), l: numInput(10, 0, 500)};
      const ov = h('div', {class: 'crop-ov'});
      const wrap = h('div', {class: 'preview-wrap'}, cv, ov);
      const upd = () => {
        const W = vp.width, H = vp.height; const v = k => Math.max(0, +inps[k].value || 0) * mm;
        ov.style.left = (v('l') / W * 100) + '%'; ov.style.right = (v('r') / W * 100) + '%'; ov.style.top = (v('t') / H * 100) + '%'; ov.style.bottom = (v('b') / H * 100) + '%';
      };
      Object.values(inps).forEach(i => i.oninput = upd); upd();
      const scope = seg([['all', L('كل الصفحات', 'All pages')], ['first', L('الصفحة الأولى فقط', 'First page only')]], 'all');
      body.append(h('div', {class: 'two'},
        h('div', {class: 'panel', style: 'text-align:center'}, wrap),
        h('div', {class: 'panel'}, h('h4', null, L('الهوامش المراد قصها (ملم)', 'Margins to cut (mm)')),
          h('div', {class: 'row'}, field(L('أعلى', 'Top'), inps.t), field(L('أسفل', 'Bottom'), inps.b)),
          h('div', {class: 'row'}, field(L('يمين', 'Right'), inps.r), field(L('يسار', 'Left'), inps.l)), scope)));
      body.append(actionBar(L('قص', 'Crop PDF'), async () => {
        const doc = await loadPdfLib(file);
        const v = k => Math.max(0, +inps[k].value || 0) * mm;
        const pages = scope.get() === 'all' ? doc.getPages() : [doc.getPage(0)];
        for (const pg of pages) {
          const {W, H, M} = eSpace(pg);
          const x0 = v('l'), y0 = v('b'), x1 = W - v('r'), y1 = H - v('t');
          if (x1 - x0 < 10 || y1 - y0 < 10) { toast(L('الهوامش كبيرة جداً', 'Margins too large')); return; }
          const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => mApply(M, x, y));
          const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
          const bx = Math.min(...xs), by = Math.min(...ys), bw = Math.max(...xs) - bx, bh = Math.max(...ys) - by;
          pg.setCropBox(bx, by, bw, bh); pg.setMediaBox(bx, by, bw, bh);
        }
        showResult([{name: outName(file, 'cropped'), data: await savePdf(doc)}]);
      }));
    });
  }});

defTool({id: 'protect', cat: 'sec', icon: 'lock', color: '#0b7285',
  name: {ar: 'حماية PDF', en: 'Protect PDF'}, desc: {ar: 'أضف كلمة مرور لتشفير الملف (AES-256) وتحكم بصلاحيات الطباعة والنسخ.', en: 'Encrypt with a password (AES-256) and control print/copy permissions.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      body.innerHTML = '';
      const p1 = h('input', {type: 'password', autocomplete: 'new-password'}), p2 = h('input', {type: 'password', autocomplete: 'new-password'});
      const pr = check(L('السماح بالطباعة', 'Allow printing'), true), cp = check(L('السماح بنسخ النص', 'Allow copying text'), true), md = check(L('السماح بالتعديل', 'Allow editing'), false);
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'margin-bottom:12px'}, h('b', null, file.name)),
        field(L('كلمة المرور', 'Password'), p1), field(L('تأكيد كلمة المرور', 'Confirm password'), p2), h('div', {class: 'lbl'}, L('الصلاحيات', 'Permissions')), pr, cp, md));
      body.append(actionBar(L('حماية الملف', 'Protect PDF'), async () => {
        if (!p1.value) { toast(L('أدخل كلمة مرور', 'Enter a password')); return; }
        if (p1.value !== p2.value) { toast(L('كلمتا المرور غير متطابقتين', 'Passwords do not match')); return; }
        const doc = await loadPdfLib(file);
        const owner = p1.value + '#' + Math.random().toString(36).slice(2, 10);
        doc.encrypt({userPassword: p1.value, ownerPassword: owner, permissions: {printing: pr.input.checked ? 'highResolution' : false, copying: cp.input.checked, modifying: md.input.checked, annotating: md.input.checked, fillingForms: true, contentAccessibility: true, documentAssembly: md.input.checked}});
        showResult([{name: outName(file, 'protected'), data: await doc.save({useObjectStreams: false})}], {msg: L('احتفظ بكلمة المرور، لا يمكن استرجاعها.', 'Keep the password safe — it cannot be recovered.')});
      }));
    });
  }});
defTool({id: 'unlock', cat: 'sec', icon: 'unlock', color: '#0b7285',
  name: {ar: 'إزالة كلمة المرور', en: 'Unlock PDF'}, desc: {ar: 'أزل كلمة المرور والقيود من ملف PDF تعرف كلمة مروره.', en: 'Remove the password and restrictions from a PDF you can open.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('working'));
      try {
        let wasEnc = false;
        try { await PDFDocument.load(file.bytes); } catch (e) { wasEnc = /encrypt|password/i.test(e.message); }
        const doc = await loadPdfLib(file);
        if (!wasEnc && !doc.isEncrypted) toast(L('هذا الملف غير محمي أصلاً', 'This file is not protected'));
        showResult([{name: outName(file, 'unlocked'), data: await doc.save({useObjectStreams: true})}], {msg: L('تمت إزالة الحماية.', 'Protection removed.')});
      } catch (e) { if (e.message !== 'cancel') toast(t('err', e.message)); }
      finally { unbusy(); }
    });
  }});
defTool({id: 'metadata', cat: 'sec', icon: 'meta', color: '#0b7285',
  name: {ar: 'خصائص الملف', en: 'Edit metadata'}, desc: {ar: 'عدّل عنوان الملف والمؤلف والموضوع والكلمات المفتاحية أو احذفها.', en: 'Edit or clear the title, author, subject and keywords.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading')); let doc;
      try { doc = await loadPdfLib(file); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy(); body.innerHTML = '';
      const f = {title: h('input', {type: 'text', value: doc.getTitle() || ''}), author: h('input', {type: 'text', value: doc.getAuthor() || ''}), subject: h('input', {type: 'text', value: doc.getSubject() || ''}), keywords: h('input', {type: 'text', value: doc.getKeywords() || ''}), creator: h('input', {type: 'text', value: doc.getCreator() || ''})};
      Object.values(f).forEach(i => i.dir = 'auto');
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'margin-bottom:12px'}, h('b', null, file.name), h('span', {class: 'kbd'}, t('pages', doc.getPageCount()))),
        field(L('العنوان', 'Title'), f.title), field(L('المؤلف', 'Author'), f.author), field(L('الموضوع', 'Subject'), f.subject), field(L('الكلمات المفتاحية', 'Keywords'), f.keywords), field(L('برنامج الإنشاء', 'Creator'), f.creator),
        h('button', {class: 'btn danger', onclick: () => Object.values(f).forEach(i => i.value = '')}, L('مسح الكل', 'Clear all'))));
      body.append(actionBar(L('حفظ', 'Save'), async () => {
        doc.setTitle(f.title.value); doc.setAuthor(f.author.value); doc.setSubject(f.subject.value); doc.setKeywords(f.keywords.value ? f.keywords.value.split(/[,،]\s*/) : []); doc.setCreator(f.creator.value); doc.setProducer(SSKPlatform.requireValue(window.PDF_CFG, 'producerName')); doc.setModificationDate(new Date());
        showResult([{name: outName(file, ''), data: await savePdf(doc)}]);
      }));
    });
  }});

/* tools that open the editor */
defTool({id: 'edit', cat: 'edit', icon: 'edit', color: '#c2255c', hot: true,
  name: {ar: 'تعديل PDF', en: 'Edit PDF'}, desc: {ar: 'أضف أو عدّل النصوص العربية والإنجليزية، الصور، الأشكال، الرسم الحر والتظليل.', en: 'Add or change Arabic & English text, images, shapes, drawings and highlights.'},
  open(body) { dropZone(body, {}, ([f]) => openEditor(f, {tool: 'text'})); }});
defTool({id: 'sign', cat: 'edit', icon: 'sign', color: '#c2255c',
  name: {ar: 'توقيع PDF', en: 'Sign PDF'}, desc: {ar: 'وقّع بخط يدك، أو اكتب توقيعك بخط عربي أو إنجليزي، أو ارفع صورة التوقيع.', en: 'Draw, type (Arabic or English fonts) or upload your signature.'},
  open(body) { dropZone(body, {}, ([f]) => openEditor(f, {tool: 'sign'})); }});
defTool({id: 'redact', cat: 'sec', icon: 'redact', color: '#0b7285',
  name: {ar: 'حجب المعلومات', en: 'Redact PDF'}, desc: {ar: 'احجب النصوص والمعلومات الحساسة نهائياً بحيث لا يمكن استرجاعها.', en: 'Permanently black out sensitive text and information.'},
  open(body) { dropZone(body, {}, ([f]) => openEditor(f, {tool: 'redact'})); }});
