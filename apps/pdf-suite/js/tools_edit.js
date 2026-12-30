/* ==========================================================================
   SSK Labs — PDF Suite Edit & Security Tools (9 Cards)
   ========================================================================== */

// "editor space": x right, y up, origin = bottom-left of the page as displayed (rotation & crop applied)
function eSpace(page) {
  const cb = page.getCropBox();
  const r = ((page.getRotation().angle % 360) + 360) % 360;
  const { x: x0, y: y0, width: w, height: hh } = cb;
  if (r === 90) return { W: hh, H: w, M: [0, 1, -1, 0, x0 + w, y0] };
  if (r === 180) return { W: w, H: hh, M: [-1, 0, 0, -1, x0 + w, y0 + hh] };
  if (r === 270) return { W: hh, H: w, M: [0, -1, 1, 0, x0, y0 + hh] };
  return { W: w, H: hh, M: [1, 0, 0, 1, x0, y0] };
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
  Object.entries(FONT_DEFS).forEach(([k, d]) => {
    if (arabicOnly && d.std) return;
    s.append(h('option', { value: k }, d.name));
  });
  s.value = val;
  return s;
}

defTool({
  id: 'page-numbers', cat: 'edit', icon: 'numbers', color: '#7048e8',
  name: { ar: 'ترقيم الصفحات', en: 'Page Numbers' },
  desc: { ar: 'أضف أرقام الصفحات أو ترويسة/تذييل نصي بالعربية أو الإنجليزية.', en: 'Add page numbers or a custom header/footer in Arabic or English.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let src;
      try { src = await prepSource(file); }
      catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy();
      body.innerHTML = '';
      const N = src.count;
      let pos = 'bc';
      const posGrid = h('div', { style: 'display:grid;grid-template-columns:repeat(3,44px);gap:6px' });
      ['tl', 'tc', 'tr', 'bl', 'bc', 'br'].forEach(p => posGrid.append(
        h('button', {
          type: 'button',
          class: 'ibtn' + (p === pos ? ' on' : ''),
          'data-p': p,
          style: 'width:44px;height:36px',
          onclick: () => {
            pos = p;
            $$('button', posGrid).forEach(b => b.classList.toggle('on', b.dataset.p === p));
          }
        }, h('span', {
          style: 'display:block;width:22px;height:16px;border:1.5px solid currentColor;border-radius:2px;position:relative',
          html: `<i style="position:absolute;${p[0] === 't' ? 'top' : 'bottom'}:2px;${p[1] === 'l' ? 'left:2px' : p[1] === 'r' ? 'right:2px' : 'left:7px'};width:6px;height:3px;background:currentColor"></i>`
        }))
      ));

      const presets = [
        ['{n}', '1'],
        ['{n} / {total}', `1 / ${N}`],
        [L('صفحة {n} من {total}', 'Page {n} of {total}'), L(`صفحة 1 من ${N}`, `Page 1 of ${N}`)],
        ['- {n} -', '- 1 -']
      ];
      const tpl = h('input', { type: 'text', value: '{n}' });
      const pre = h('select', { onchange: () => { tpl.value = pre.value; } }, presets.map(([v, l]) => h('option', { value: v }, l)));
      const start = numInput(1, -999, 99999), from = numInput(1, 1, N), to = numInput(N, 1, N);
      const size = numInput(11, 5, 72), color = h('input', { type: 'color', value: '#333333' }), font = fontSelect('tajawal');
      const margin = numInput(24, 0, 200);
      const arDig = check(L('أرقام عربية مشرقية (١٢٣)', 'Eastern Arabic digits (١٢٣)'), LANG === 'ar');
      const bold = check(L('خط عريض', 'Bold'), false);

      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, t('pages', N))),
        h('div', { class: 'two' },
          h('div', null,
            h('div', { class: 'lbl', style: 'margin-bottom:6px' }, L('الموضع', 'Position')),
            posGrid,
            h('div', { style: 'height:12px' }),
            field(L('الصيغة', 'Format'), pre),
            field(L('النص (استخدم {n} للرقم و {total} للإجمالي)', 'Template ({n} = number, {total} = total)'), tpl)
          ),
          h('div', null,
            h('div', { class: 'row' },
              field(L('من صفحة', 'From page'), from),
              field(L('إلى صفحة', 'To page'), to),
              field(L('أول رقم', 'First number'), start)
            ),
            h('div', { class: 'row' },
              field(L('الخط', 'Font'), font),
              field(L('الحجم', 'Size'), size),
              field(L('اللون', 'Color'), color),
              field(L('الهامش', 'Margin'), margin)
            ),
            arDig,
            bold
          )
        )
      ));

      body.append(actionBar(L('إضافة الأرقام', 'Add Page Numbers'), async () => {
        const doc = await loadPdfLib(file);
        let a = Math.max(1, Math.min(N, +from.value || 1));
        let b = Math.max(1, Math.min(N, +to.value || N));
        if (a > b) [a, b] = [b, a];
        const startNum = Number.isFinite(+start.value) ? +start.value : 1;
        const rangeTotal = (b - a + 1) + (startNum - 1);
        for (let i = a; i <= b; i++) {
          const pg = doc.getPage(i - 1);
          let txt = tpl.value
            .replace(/\{n\}/g, String(startNum + i - a))
            .replace(/\{total\}/g, String(rangeTotal));
          if (arDig.input.checked) txt = toArabicDigits(txt);
          const fk = fontKeyFor(font.value, txt);
          const f = await getFont(doc, fk, bold.input.checked);
          const s = +size.value || 11, m = +margin.value || 0;
          inESpace(pg, (W, H) => {
            const w = BIDI.measure(txt, f, s);
            const x = pos[1] === 'l' ? m : pos[1] === 'r' ? W - m - w : (W - w) / 2;
            const y = pos[0] === 't' ? H - m - s * 0.8 : m;
            BIDI.draw(pg, txt, { x, y, size: s, font: f, color: hexToRgb(color.value), width: w });
          });
        }
        showResult([{ name: outName(file, 'numbered'), data: await savePdf(doc) }]);
      }));
    });
  }
});

defTool({
  id: 'watermark', cat: 'edit', icon: 'watermark', color: '#7048e8',
  name: { ar: 'علامة مائية', en: 'Add Watermark' },
  desc: { ar: 'أضف نصاً (عربي أو إنجليزي) أو شعاراً كعلامة مائية فوق الصفحات.', en: 'Stamp text (Arabic or English) or a logo image over your PDF pages.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let src;
      try { src = await prepSource(file); }
      catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy();
      body.innerHTML = '';
      const N = src.count;
      const txt = h('input', { type: 'text', value: L('سري', 'CONFIDENTIAL') });
      const font = fontSelect('tajawal'), size = numInput(60, 6, 300), color = h('input', { type: 'color', value: '#dc2626' });
      const opVal = h('span', { class: 'kbd' }, '25%');
      const opacity = h('input', { type: 'range', min: 5, max: 100, value: 25, oninput: () => { opVal.textContent = opacity.value + '%'; } });
      const rot = numInput(45, -180, 180), bold = check(L('خط عريض', 'Bold'), true);
      let imgFile = null;
      const imgLbl = h('span', { class: 'kbd' }, L('لم تُختر صورة', 'No image selected'));
      const scVal = h('span', { class: 'kbd' }, '40%');
      const imgScale = h('input', { type: 'range', min: 5, max: 100, value: 40, oninput: () => { scVal.textContent = imgScale.value + '%'; } });
      const layout = seg([['center', L('في المنتصف', 'Centered')], ['tile', L('متكرر', 'Tiled')]], 'center');
      const pr = pageRangeField(N);
      const textBox = h('div', null,
        field(L('النص', 'Text'), txt),
        h('div', { class: 'row' }, field(L('الخط', 'Font'), font), field(L('الحجم', 'Size'), size), field(L('اللون', 'Color'), color)),
        bold
      );
      const imgBox = h('div', { class: 'hidden' },
        h('div', { class: 'row', style: 'margin-bottom:10px' },
          h('button', {
            class: 'btn',
            type: 'button',
            onclick: async () => {
              const [f] = await toFileObjs(await pickFiles(ACCEPT.img, false), 'img');
              if (f) { imgFile = f; imgLbl.textContent = f.name; }
            }
          }, L('اختيار صورة', 'Choose image')),
          imgLbl
        ),
        h('div', { class: 'field' },
          h('div', { class: 'row', style: 'justify-content:space-between' }, h('label', null, L('حجم الصورة (% من عرض الصفحة)', 'Image size (% of page width)')), scVal),
          imgScale
        )
      );
      const type = seg([['text', L('نص', 'Text')], ['image', L('صورة', 'Image')]], 'text', v => {
        textBox.classList.toggle('hidden', v !== 'text');
        imgBox.classList.toggle('hidden', v !== 'image');
      });

      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, t('pages', N))),
        type,
        h('div', { style: 'margin-top:14px' }, textBox, imgBox),
        h('div', { class: 'row' },
          h('div', { class: 'field' },
            h('div', { class: 'row', style: 'justify-content:space-between' }, h('label', null, L('الشفافية', 'Opacity')), opVal),
            opacity
          ),
          field(L('زاوية الدوران', 'Rotation (°)'), rot)
        ),
        h('div', { class: 'lbl', style: 'margin-bottom:6px' }, L('التوزيع', 'Layout')),
        layout,
        h('div', { style: 'height:12px' }),
        pr.el
      ));

      body.append(actionBar(L('إضافة العلامة المائية', 'Add Watermark'), async () => {
        const pages = pr.get();
        if (!pages.length) { toast(L('أدخل نطاق صفحات صحيح', 'Enter a valid page range')); return; }
        const op = +opacity.value / 100, ang = +rot.value || 0;
        let img = null, f = null, s = +size.value || 40, text = txt.value;
        if (type.get() === 'image') {
          if (!imgFile) { toast(L('اختر صورة أولاً', 'Choose an image first')); return; }
        } else if (!text.trim()) {
          toast(L('اكتب نص العلامة', 'Enter watermark text'));
          return;
        }
        const doc = await loadPdfLib(file);
        if (type.get() === 'image') {
          const im = await imageToEmbeddable(imgFile);
          img = im.kind === 'jpg' ? await doc.embedJpg(im.bytes) : await doc.embedPng(im.bytes);
        } else {
          f = await getFont(doc, fontKeyFor(font.value, text), bold.input.checked);
        }
        const rad = ang * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad);
        for (const n of pages) {
          const pg = doc.getPage(n - 1);
          inESpace(pg, (W, H) => {
            let bw, bh;
            if (img) { bw = W * (+imgScale.value / 100); bh = bw * img.height / img.width; }
            else { bw = BIDI.measure(text, f, s); bh = s; }
            const centers = [];
            if (layout.get() === 'center') centers.push([W / 2, H / 2]);
            else {
              const gx = Math.max(bw, bh) * 1.2 + 40, gy = Math.max(bh * 3, bw * 0.6) + 40;
              for (let y = gy / 2; y < H + gy; y += gy) {
                for (let x = (Math.round(y / gy) % 2 ? gx / 2 : 0); x < W + gx; x += gx) centers.push([x, y]);
              }
            }
            for (const [cx, cy] of centers) {
              const lx = -bw / 2, ly = img ? -bh / 2 : -bh * 0.35;
              const ax = cx + lx * cs - ly * sn, ay = cy + lx * sn + ly * cs;
              if (img) pg.drawImage(img, { x: ax, y: ay, width: bw, height: bh, rotate: degrees(ang), opacity: op });
              else BIDI.draw(pg, text, { x: ax, y: ay, size: s, font: f, color: hexToRgb(color.value), opacity: op, rotate: ang, width: bw });
            }
          });
        }
        showResult([{ name: outName(file, 'watermarked'), data: await savePdf(doc) }]);
      }));
    });
  }
});

defTool({
  id: 'crop', cat: 'edit', icon: 'crop', color: '#7048e8',
  name: { ar: 'قص PDF', en: 'Crop PDF' },
  desc: { ar: 'قص هوامش الصفحات مع معاينة مباشرة لكل صفحة.', en: 'Trim page margins with live page-by-page visual preview.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let pdfjs;
      try { pdfjs = await loadPdfjsFile(file); }
      catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      const N = pdfjs.numPages;
      let curPageNo = 1;
      let vp = (await pdfjs.getPage(1)).getViewport({ scale: 1 });
      const cv = await renderPage(await pdfjs.getPage(1), Math.min(2, 700 / vp.width));
      unbusy();
      body.innerHTML = '';

      const mm = 72 / 25.4;
      const inps = { t: numInput(10, 0, 500), r: numInput(10, 0, 500), b: numInput(10, 0, 500), l: numInput(10, 0, 500) };
      Object.values(inps).forEach(i => { i.step = '0.5'; });

      const handles = ['nw', 'ne', 'sw', 'se', 'n', 's', 'w', 'e'].map(dir =>
        h('div', { class: `crop-h crop-h-${dir}`, 'data-h': dir })
      );
      const ov = h('div', { class: 'crop-ov' }, ...handles);
      const wrap = h('div', { class: 'preview-wrap', dir: 'ltr' }, cv, ov);
      const pageLbl = h('span', { class: 'kbd' }, `1 / ${N}`);

      const clampMargins = (lPt, rPt, tPt, bPt) => {
        const W = vp.width, H = vp.height;
        const minBox = 20;
        let l = Math.max(0, Math.min(W - minBox, lPt));
        let r = Math.max(0, Math.min(W - minBox, rPt));
        if (l + r > W - minBox) {
          r = Math.max(0, W - minBox - l);
        }
        let t = Math.max(0, Math.min(H - minBox, tPt));
        let b = Math.max(0, Math.min(H - minBox, bPt));
        if (t + b > H - minBox) {
          b = Math.max(0, H - minBox - t);
        }
        return { l, r, t, b };
      };

      const upd = () => {
        const W = vp.width, H = vp.height;
        const v = k => Math.max(0, +inps[k].value || 0) * mm;
        const c = clampMargins(v('l'), v('r'), v('t'), v('b'));
        ov.style.left = (c.l / W * 100) + '%';
        ov.style.right = (c.r / W * 100) + '%';
        ov.style.top = (c.t / H * 100) + '%';
        ov.style.bottom = (c.b / H * 100) + '%';
      };

      const setFromPts = (lPt, rPt, tPt, bPt) => {
        const c = clampMargins(lPt, rPt, tPt, bPt);
        inps.l.value = (c.l / mm).toFixed(1);
        inps.r.value = (c.r / mm).toFixed(1);
        inps.t.value = (c.t / mm).toFixed(1);
        inps.b.value = (c.b / mm).toFixed(1);
        upd();
      };

      // Interactive pointer drag on corners, edges, or box body
      ov.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        const mode = e.target.getAttribute('data-h') || 'move';
        const rect = wrap.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const W = vp.width, H = vp.height;
        const minBox = 20;
        const startX = e.clientX;
        const startY = e.clientY;
        const orig = {
          l: Math.max(0, +inps.l.value || 0) * mm,
          r: Math.max(0, +inps.r.value || 0) * mm,
          t: Math.max(0, +inps.t.value || 0) * mm,
          b: Math.max(0, +inps.b.value || 0) * mm
        };
        const pid = e.pointerId;
        ov.setPointerCapture(pid);

        const onMove = ev => {
          if (ev.pointerId !== pid) return;
          const dxPt = ((ev.clientX - startX) / rect.width) * W;
          const dyPt = ((ev.clientY - startY) / rect.height) * H;
          let { l, r, t, b } = orig;

          if (mode === 'move') {
            const boxW = Math.max(minBox, W - orig.l - orig.r);
            const boxH = Math.max(minBox, H - orig.t - orig.b);
            l = Math.max(0, Math.min(W - boxW, orig.l + dxPt));
            r = Math.max(0, W - boxW - l);
            t = Math.max(0, Math.min(H - boxH, orig.t + dyPt));
            b = Math.max(0, H - boxH - t);
          } else {
            if (mode.includes('w')) l = Math.max(0, Math.min(W - orig.r - minBox, orig.l + dxPt));
            if (mode.includes('e')) r = Math.max(0, Math.min(W - orig.l - minBox, orig.r - dxPt));
            if (mode.includes('n')) t = Math.max(0, Math.min(H - orig.b - minBox, orig.t + dyPt));
            if (mode.includes('s')) b = Math.max(0, Math.min(H - orig.t - minBox, orig.b - dyPt));
          }
          setFromPts(l, r, t, b);
        };

        const onUp = ev => {
          if (ev.pointerId !== pid) return;
          ov.removeEventListener('pointermove', onMove);
          ov.removeEventListener('pointerup', onUp);
          ov.removeEventListener('pointercancel', onUp);
        };

        ov.addEventListener('pointermove', onMove);
        ov.addEventListener('pointerup', onUp);
        ov.addEventListener('pointercancel', onUp);
      });

      const switchPreviewPage = async nextNo => {
        curPageNo = Math.max(1, Math.min(N, nextNo));
        pageLbl.textContent = `${curPageNo} / ${N}`;
        const pg = await pdfjs.getPage(curPageNo);
        vp = pg.getViewport({ scale: 1 });
        await renderPage(pg, Math.min(2, 700 / vp.width), cv);
        upd();
      };

      Object.values(inps).forEach(i => { i.oninput = upd; });
      upd();

      const scope = seg([
        ['all', L('كل الصفحات', 'All pages')],
        ['current', L('الصفحة المعروضة فقط', 'Previewed page only')]
      ], 'all');

      const navRow = N > 1 ? h('div', { class: 'row', style: 'justify-content:center;margin-bottom:10px' },
        h('button', { class: 'btn', type: 'button', onclick: () => switchPreviewPage(curPageNo - 1) }, L('السابق', 'Prev')),
        pageLbl,
        h('button', { class: 'btn', type: 'button', onclick: () => switchPreviewPage(curPageNo + 1) }, L('التالي', 'Next'))
      ) : null;

      const resetCropBtn = h('button', {
        class: 'btn',
        type: 'button',
        onclick: () => setFromPts(0, 0, 0, 0)
      }, L('إعادة ضبط (كامل الصفحة)', 'Reset (Full Page)'));

      body.append(h('div', { class: 'two' },
        h('div', { class: 'panel', style: 'text-align:center' },
          navRow,
          wrap,
          h('p', { class: 'crop-hint' }, L('اسحب الزوايا أو الحواف على الصفحة لتحديد منطقة القص.', 'Drag the corners or edges on the PDF page to adjust the crop area.'))
        ),
        h('div', { class: 'panel' },
          h('div', { class: 'row', style: 'justify-content:space-between;align-items:center;margin-bottom:10px' },
            h('h4', { style: 'margin:0' }, L('الهوامش المراد قصها (ملم)', 'Margins to trim (mm)')),
            resetCropBtn
          ),
          h('div', { class: 'row' }, field(L('أعلى', 'Top'), inps.t), field(L('أسفل', 'Bottom'), inps.b)),
          h('div', { class: 'row' }, field(L('يمين', 'Right'), inps.r), field(L('يسار', 'Left'), inps.l)),
          field(L('نطاق التطبيق', 'Apply to'), scope)
        )
      ));

      body.append(actionBar(L('قص وحفظ', 'Crop PDF'), async () => {
        const doc = await loadPdfLib(file);
        const v = k => Math.max(0, +inps[k].value || 0) * mm;
        const pages = scope.get() === 'all' ? doc.getPages() : [doc.getPage(curPageNo - 1)];
        for (const pg of pages) {
          const { W, H, M } = eSpace(pg);
          const x0 = v('l'), y0 = v('b'), x1 = W - v('r'), y1 = H - v('t');
          if (x1 - x0 < 10 || y1 - y0 < 10) { toast(L('الهوامش كبيرة جداً', 'Margins too large for page size')); return; }
          const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => mApply(M, x, y));
          const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
          const bx = Math.min(...xs), by = Math.min(...ys), bw = Math.max(...xs) - bx, bh = Math.max(...ys) - by;
          pg.setCropBox(bx, by, bw, bh);
          pg.setMediaBox(bx, by, bw, bh);
          try { pg.setBleedBox(bx, by, bw, bh); pg.setTrimBox(bx, by, bw, bh); pg.setArtBox(bx, by, bw, bh); } catch (_) { }
        }
        showResult([{ name: outName(file, 'cropped'), data: await savePdf(doc) }]);
      }));
    });
  }
});

defTool({
  id: 'protect', cat: 'sec', icon: 'lock', color: '#0b7285',
  name: { ar: 'حماية PDF', en: 'Protect PDF' },
  desc: { ar: 'شفّر الملف بكلمة مرور وتحكم بصلاحيات الطباعة والنسخ والتعديل.', en: 'Encrypt PDF with a password and control print, copy and edit permissions.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      body.innerHTML = '';
      const p1 = h('input', { type: 'password', autocomplete: 'new-password' });
      const p2 = h('input', { type: 'password', autocomplete: 'new-password' });
      const showPw = check(L('إظهار كلمة المرور', 'Show password'), false);
      showPw.input.onchange = () => {
        const tp = showPw.input.checked ? 'text' : 'password';
        p1.type = tp; p2.type = tp;
      };
      const pr = check(L('السماح بالطباعة', 'Allow printing'), true);
      const cp = check(L('السماح بنسخ النص', 'Allow copying text'), true);
      const md = check(L('السماح بالتعديل', 'Allow editing'), false);

      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, fmtSize(file.size))),
        field(L('كلمة المرور', 'Password'), p1),
        field(L('تأكيد كلمة المرور', 'Confirm password'), p2),
        showPw,
        h('div', { class: 'lbl', style: 'margin-top:10px' }, L('الصلاحيات', 'Permissions')),
        pr, cp, md
      ));

      body.append(actionBar(L('تشفير وحماية الملف', 'Protect PDF'), async () => {
        if (!p1.value) { toast(L('أدخل كلمة مرور', 'Enter a password')); return; }
        if (p1.value !== p2.value) { toast(L('كلمتا المرور غير متطابقتين', 'Passwords do not match')); return; }
        const doc = await loadPdfLib(file);
        const owner = p1.value + '#' + Math.random().toString(36).slice(2, 10);
        doc.encrypt({
          userPassword: p1.value,
          ownerPassword: owner,
          permissions: {
            printing: pr.input.checked ? 'highResolution' : false,
            copying: cp.input.checked,
            modifying: md.input.checked,
            annotating: md.input.checked,
            fillingForms: true,
            contentAccessibility: true,
            documentAssembly: md.input.checked
          }
        });
        showResult([{ name: outName(file, 'protected'), data: await doc.save({ useObjectStreams: false }) }], {
          msg: L('احتفظ بكلمة المرور في مكان آمن — التشفير محلي ولا يمكن استرجاعها.', 'Keep your password safe — encryption is local and cannot be recovered.')
        });
      }));
    });
  }
});

defTool({
  id: 'unlock', cat: 'sec', icon: 'unlock', color: '#0b7285',
  name: { ar: 'إزالة كلمة المرور', en: 'Unlock PDF' },
  desc: { ar: 'أزل كلمة المرور وقيود الطباعة والنسخ من ملف PDF تعرف كلمة مروره.', en: 'Remove password protection and restrictions from a PDF you have access to.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      let needsUserPw = false;
      try {
        await PDFDocument.load(file.bytes, { ignoreEncryption: false });
      } catch (e) {
        needsUserPw = /encrypt|password/i.test(String(e && e.message || e));
      }
      body.innerHTML = '';
      const pwInp = h('input', {
        type: 'password',
        placeholder: needsUserPw
          ? L('أدخل كلمة مرور فتح الملف', 'Enter PDF open password')
          : L('اختياري (إذا كان محمياً بكلمة مرور مالك فقط)', 'Optional (owner-restricted or unencrypted)')
      });
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' },
          h('b', null, file.name),
          h('span', { class: 'kbd' }, needsUserPw ? L('مشفر بكلمة مرور', 'Password encrypted') : L('جاهز لفك القيود', 'Ready to unlock'))
        ),
        field(L('كلمة المرور', 'Password'), pwInp)
      ));
      body.append(actionBar(L('فك الحماية', 'Unlock PDF'), async () => {
        if (pwInp.value) file.password = pwInp.value;
        const doc = await loadPdfLib(file);
        if (!needsUserPw && !doc.isEncrypted) {
          toast(L('هذا الملف غير محمي بكلمة مرور أصلاً', 'This PDF was not password-protected'));
        }
        showResult([{ name: outName(file, 'unlocked'), data: await doc.save({ useObjectStreams: true }) }], {
          msg: L('تم حفظ نسخة خالية من كلمة المرور والقيود.', 'Saved a clean copy with password and restrictions removed.')
        });
      }));
    });
  }
});

defTool({
  id: 'metadata', cat: 'sec', icon: 'meta', color: '#0b7285',
  name: { ar: 'خصائص الملف', en: 'Edit Metadata' },
  desc: { ar: 'عدّل عنوان الملف والمؤلف والموضوع والكلمات المفتاحية أو امسحها بالكامل.', en: 'View, edit or wipe PDF title, author, subject, keywords and XMP metadata.' },
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let doc;
      try { doc = await loadPdfLib(file); }
      catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy();
      body.innerHTML = '';
      const rawKw = doc.getKeywords();
      const kwStr = Array.isArray(rawKw) ? rawKw.join(', ') : (rawKw || '');
      const f = {
        title: h('input', { type: 'text', value: doc.getTitle() || '' }),
        author: h('input', { type: 'text', value: doc.getAuthor() || '' }),
        subject: h('input', { type: 'text', value: doc.getSubject() || '' }),
        keywords: h('input', { type: 'text', value: kwStr }),
        creator: h('input', { type: 'text', value: doc.getCreator() || '' })
      };
      Object.values(f).forEach(i => { i.dir = 'auto'; });
      body.append(h('div', { class: 'panel' },
        h('div', { class: 'row', style: 'margin-bottom:12px' }, h('b', null, file.name), h('span', { class: 'kbd' }, t('pages', doc.getPageCount()))),
        field(L('العنوان', 'Title'), f.title),
        field(L('المؤلف', 'Author'), f.author),
        field(L('الموضوع', 'Subject'), f.subject),
        field(L('الكلمات المفتاحية', 'Keywords'), f.keywords),
        field(L('برنامج الإنشاء', 'Creator'), f.creator),
        h('button', {
          class: 'btn danger',
          type: 'button',
          onclick: () => Object.values(f).forEach(i => { i.value = ''; })
        }, L('مسح الكل', 'Clear all fields'))
      ));
      body.append(actionBar(L('حفظ الخصائص', 'Save Metadata'), async () => {
        doc.setTitle(f.title.value);
        doc.setAuthor(f.author.value);
        doc.setSubject(f.subject.value);
        doc.setKeywords(f.keywords.value.trim() ? f.keywords.value.split(/[,،]\s*/).filter(Boolean) : []);
        doc.setCreator(f.creator.value);
        doc.setProducer(SSKPlatform.requireValue(window.PDF_CFG, 'producerName'));
        doc.setModificationDate(new Date());
        try { doc.catalog.delete(PDFLib.PDFName.of('Metadata')); } catch (_) { }
        showResult([{ name: outName(file, 'metadata'), data: await savePdf(doc) }]);
      }));
    });
  }
});

/* ============ INTERACTIVE EDITOR CARDS (EDIT / SIGN / REDACT) ============ */
defTool({
  id: 'edit', cat: 'edit', icon: 'edit', color: '#c2255c',
  name: { ar: 'تعديل PDF', en: 'Edit PDF' },
  desc: { ar: 'أضف أو عدّل النصوص العربية والإنجليزية، الصور، الأشكال، الرسم الحر والتظليل.', en: 'Add or edit Arabic & English text, images, shapes, freehand drawings and highlights.' },
  open(body) { dropZone(body, {}, ([f]) => openEditor(f, { tool: 'text', mode: 'edit' })); }
});

defTool({
  id: 'sign', cat: 'edit', icon: 'sign', color: '#c2255c',
  name: { ar: 'توقيع PDF', en: 'Sign PDF' },
  desc: { ar: 'وقّع بخط يدك، أو اكتب توقيعك بخط عربي أو إنجليزي، أو ارفع صورة التوقيع.', en: 'Draw freehand, type in Arabic or English calligraphy, or upload a signature image.' },
  open(body) { dropZone(body, {}, ([f]) => openEditor(f, { tool: 'sign', mode: 'sign' })); }
});

defTool({
  id: 'redact', cat: 'sec', icon: 'redact', color: '#0b7285',
  name: { ar: 'حجب المعلومات', en: 'Redact PDF' },
  desc: { ar: 'احجب النصوص والبيانات الحساسة نهائياً بتسطيح الصفحة بحيث يستحيل استرجاعها.', en: 'Permanently black out and flatten sensitive text so it can never be recovered.' },
  open(body) { dropZone(body, {}, ([f]) => openEditor(f, { tool: 'redact', mode: 'redact' })); }
});
