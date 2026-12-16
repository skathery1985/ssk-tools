/* ============ ORGANIZE TOOLS ============ */
const TOOLS = [];
function defTool(d) { TOOLS.push(d); }

/* ---- Merge ---- */
defTool({id: 'merge', cat: 'org', icon: 'merge', color: '#e8590c',
  name: {ar: 'دمج PDF', en: 'Merge PDF'}, desc: {ar: 'اجمع عدة ملفات PDF في ملف واحد بالترتيب الذي تريده.', en: 'Combine several PDFs into one file in any order.'},
  open(body) {
    let files = [];
    const list = h('div', {class: 'files'});
    const countLbl = h('b');
    const syncCount = () => {
      countLbl.textContent = L(`${files.length} ملفات — اسحب لإعادة الترتيب`, `${files.length} files — drag to reorder`);
    };
    const draw = () => {
      list.innerHTML = '';
      syncCount();
      files.forEach((f, i) => {
        f.__rm = () => {
          files.splice(i, 1);
          if (!files.length) show(); else draw();
        };
        const c = h('canvas'); if (f.__pdfjs) thumbInto(f.__pdfjs, 1, c);
        list.append(fileRow(f, (f.__pages ? t('pages', f.__pages) + ' · ' : '') + fmtSize(f.size), c));
      });
    };
    const add = async objs => {
      busy(t('loading'));
      try { for (const f of objs) { try { f.__pdfjs = await loadPdfjsFile(f); f.__pages = f.__pdfjs.numPages; files.push(f); } catch (e) { if (e.message !== 'cancel') toast(f.name + ': ' + e.message); } } }
      finally { unbusy(); }
      show();
    };
    const show = () => {
      body.innerHTML = '';
      if (!files.length) return dropZone(body, {multiple: true}, add);
      draw();
      Sortable.create(list, {handle: '.handle', animation: 150, onEnd: e => { const [m] = files.splice(e.oldIndex, 1); files.splice(e.newIndex, 0, m); draw(); }});
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'justify-content:space-between;margin-bottom:10px'}, countLbl, h('button', {class: 'btn', type: 'button', onclick: async () => add(await toFileObjs(await pickFiles(ACCEPT.pdf, true), 'pdf')), html: svg('plus')}, h('span', null, t('addMore')))), list));
      body.append(actionBar(L('دمج الملفات', 'Merge PDF'), async () => {
        if (files.length < 2) { toast(L('أضف ملفين على الأقل', 'Add at least two files')); return; }
        const out = await PDFDocument.create();
        for (let i = 0; i < files.length; i++) {
          progress(i / files.length);
          const src = await loadPdfLib(files[i]);
          const pages = await out.copyPages(src, src.getPageIndices());
          pages.forEach(p => out.addPage(p));
        }
        showResult([{name: 'merged.pdf', data: await savePdf(out)}]);
      }));
    };
    show();
  }});

/* ---- Split ---- */
defTool({id: 'split', cat: 'org', icon: 'split', color: '#e8590c',
  name: {ar: 'تقسيم PDF', en: 'Split PDF'}, desc: {ar: 'قسّم الملف إلى عدة ملفات حسب نطاقات الصفحات أو كل عدد معيّن من الصفحات.', en: 'Split a PDF by page ranges, every N pages, or into single pages.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let src; try { src = await prepSource(file); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy();
      body.innerHTML = '';
      const N = src.count;
      const rangesInp = h('input', {type: 'text', value: N > 1 ? `1-${Math.ceil(N / 2)}, ${Math.ceil(N / 2) + 1}-${N}` : '1'});
      const everyInp = numInput(1, 1, N);
      const mergeChk = check(L('دمج كل النطاقات في ملف واحد', 'Merge all ranges into one PDF'), false);
      const opts = h('div');
      const mode = seg([['range', L('نطاقات مخصصة', 'Custom ranges')], ['fixed', L('كل عدد صفحات', 'Every N pages')], ['all', L('كل صفحة ملف', 'Every page')]], 'range', m => {
        opts.innerHTML = '';
        if (m === 'range') opts.append(field(L('النطاقات', 'Ranges'), rangesInp, L('مثال: 1-3, 4, 5-10 — كل نطاق يصبح ملفاً', 'e.g. 1-3, 4, 5-10 — each range becomes a file')), mergeChk);
        if (m === 'fixed') opts.append(field(L('عدد الصفحات في كل ملف', 'Pages per file'), everyInp));
        if (m === 'all') opts.append(h('p', {class: 'kbd'}, L(`سينتج ${N} ملفاً`, `${N} files will be created`)));
      });
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'margin-bottom:12px'}, h('b', null, file.name), h('span', {class: 'kbd'}, t('pages', N))), mode, h('div', {style: 'margin-top:14px'}, opts)));
      const items = Array.from({length: N}, (_, i) => ({src: 0, n: i + 1}));
      body.append(h('div', {class: 'panel'}, makePageGrid([src], items, {})));
      body.append(actionBar(L('تقسيم', 'Split PDF'), async () => {
        const doc = await loadPdfLib(file);
        let groups = [];
        const m = mode.get();
        if (m === 'range') groups = parseRanges(rangesInp.value, N).map(([a, b]) => Array.from({length: b - a + 1}, (_, i) => a + i));
        if (m === 'fixed') { const k = Math.max(1, +everyInp.value || 1); for (let i = 1; i <= N; i += k) groups.push(Array.from({length: Math.min(k, N - i + 1)}, (_, j) => i + j)); }
        if (m === 'all') groups = Array.from({length: N}, (_, i) => [i + 1]);
        if (!groups.length) { toast(L('أدخل نطاقات صحيحة', 'Enter valid ranges')); return; }
        if (m === 'range' && mergeChk.input.checked) groups = [groups.flat()];
        const outs = [];
        for (let g = 0; g < groups.length; g++) {
          progress(g / groups.length);
          const o = await PDFDocument.create();
          (await o.copyPages(doc, groups[g].map(n => n - 1))).forEach(p => o.addPage(p));
          const grp = groups[g];
          outs.push({name: outName(file, grp.length === 1 ? 'p' + grp[0] : `p${grp[0]}-${grp[grp.length - 1]}`), data: await savePdf(o)});
          if (g % 5 === 4) await raf();
        }
        showResult(outs, {zipName: outName(file, 'split', 'zip')});
      }));
    });
  }});

/* ---- Remove / Extract (selection-based) ---- */
function selectionTool(body, {verb, selClass, onRun, extraOpts}) {
  dropZone(body, {}, async ([file]) => {
    busy(t('loading'));
    let src; try { src = await prepSource(file); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
    unbusy(); body.innerHTML = '';
    const N = src.count;
    const items = Array.from({length: N}, (_, i) => ({src: 0, n: i + 1, sel: false}));
    const rng = h('input', {type: 'text', placeholder: L('مثال: 2, 5-7', 'e.g. 2, 5-7')});
    const cnt = h('span', {class: 'kbd'});
    const upd = () => { const s = items.filter(i => i.sel).length; cnt.textContent = L(`محدد: ${s} من ${N}`, `Selected: ${s} of ${N}`); };
    const grid = makePageGrid([src], items, {select: true, selClass, onChange: upd});
    rng.oninput = () => { const set = new Set(); parseRanges(rng.value, N).forEach(([a, b]) => { for (let i = a; i <= b; i++) set.add(i); }); items.forEach(it => it.sel = set.has(it.n)); grid.refresh(); upd(); };
    const extra = extraOpts ? extraOpts() : null;
    body.append(h('div', {class: 'panel'},
      h('div', {class: 'row', style: 'margin-bottom:8px'}, h('b', null, file.name), cnt),
      field(L('اكتب أرقام الصفحات أو اضغط عليها', 'Type page numbers or tap pages') + ' — ' + verb, rng),
      h('div', {class: 'row'}, h('button', {class: 'btn', onclick: () => { items.forEach(i => i.sel = true); grid.refresh(); upd(); }}, t('selAll')), h('button', {class: 'btn', onclick: () => { items.forEach(i => i.sel = false); grid.refresh(); upd(); }}, t('selNone'))),
      extra ? h('div', {style: 'margin-top:12px'}, extra) : null));
    body.append(h('div', {class: 'panel'}, grid));
    upd();
    body.append(actionBar(verb, async () => {
      const sel = items.filter(i => i.sel).map(i => i.n);
      if (!sel.length) { toast(L('حدد صفحة واحدة على الأقل', 'Select at least one page')); return; }
      await onRun(file, sel, N, extra);
    }));
  });
}
defTool({id: 'remove-pages', cat: 'org', icon: 'remove', color: '#e8590c',
  name: {ar: 'حذف صفحات', en: 'Remove pages'}, desc: {ar: 'احذف الصفحات التي لا تحتاجها من ملف PDF.', en: 'Delete unwanted pages from a PDF.'},
  open(body) {
    selectionTool(body, {verb: L('حذف الصفحات المحددة', 'Remove selected pages'), selClass: 'del', onRun: async (file, sel, N) => {
      if (sel.length >= N) { toast(L('لا يمكن حذف كل الصفحات', 'Cannot remove all pages')); return; }
      const doc = await loadPdfLib(file);
      sel.sort((a, b) => b - a).forEach(n => doc.removePage(n - 1));
      showResult([{name: outName(file, 'edited'), data: await savePdf(doc)}]);
    }});
  }});
defTool({id: 'extract-pages', cat: 'org', icon: 'extract', color: '#e8590c',
  name: {ar: 'استخراج صفحات', en: 'Extract pages'}, desc: {ar: 'اختر صفحات محددة واحفظها كملف PDF جديد أو كملفات منفصلة.', en: 'Pick pages and save them as a new PDF or separate files.'},
  open(body) {
    selectionTool(body, {verb: L('استخراج الصفحات المحددة', 'Extract selected pages'), extraOpts: () => seg([['one', L('في ملف واحد', 'One PDF')], ['sep', L('كل صفحة ملف منفصل', 'Separate files')]], 'one'),
      onRun: async (file, sel, N, mode) => {
        const doc = await loadPdfLib(file);
        if (mode.get() === 'one') {
          const o = await PDFDocument.create(); (await o.copyPages(doc, sel.map(n => n - 1))).forEach(p => o.addPage(p));
          showResult([{name: outName(file, 'extracted'), data: await savePdf(o)}]);
        } else {
          const outs = [];
          for (const n of sel) { const o = await PDFDocument.create(); const [p] = await o.copyPages(doc, [n - 1]); o.addPage(p); outs.push({name: outName(file, 'p' + n), data: await savePdf(o)}); }
          showResult(outs, {zipName: outName(file, 'pages', 'zip')});
        }
      }});
  }});

/* ---- Organize ---- */
defTool({id: 'organize', cat: 'org', icon: 'organize', color: '#e8590c',
  name: {ar: 'ترتيب الصفحات', en: 'Organize PDF'}, desc: {ar: 'أعد ترتيب الصفحات بالسحب، دوّرها، احذفها، كرّرها، أو أضف صفحات فارغة ومن ملفات أخرى.', en: 'Drag to reorder, rotate, delete, duplicate, add blank pages or pages from other PDFs.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      const sources = [];
      try { sources.push(await prepSource(file)); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy(); body.innerHTML = '';
      const items = Array.from({length: sources[0].count}, (_, i) => ({src: 0, n: i + 1, rot: 0}));
      const countBadge = h('span', {class: 'kbd'});
      const updCount = () => { countBadge.textContent = t('pages', items.length); };
      updCount();
      const grid = makePageGrid(sources, items, {sortable: true, rotate: true, del: true, dup: true, onChange: updCount});
      const addFile = async () => {
        const fs = await toFileObjs(await pickFiles(ACCEPT.pdf, true), 'pdf');
        busy(t('loading'));
        try { for (const f of fs) { const s = await prepSource(f); sources.push(s); for (let i = 1; i <= s.count; i++) items.push({src: sources.length - 1, n: i, rot: 0}); } }
        catch (e) { if (e.message !== 'cancel') toast(t('err', e.message)); }
        finally { unbusy(); }
        grid.refresh();
        updCount();
      };
      body.append(h('div', {class: 'panel'},
        h('div', {class: 'row', style: 'margin-bottom:12px;justify-content:space-between'},
          h('div', {class: 'row'},
            h('button', {class: 'btn', type: 'button', onclick: addFile, html: svg('plus')}, h('span', null, L('إضافة من ملف', 'Add PDF'))),
            h('button', {class: 'btn', type: 'button', onclick: () => { items.push({blank: true, rot: 0}); grid.refresh(); updCount(); }, html: svg('plus')}, h('span', null, L('صفحة فارغة', 'Blank page'))),
            h('button', {class: 'btn', type: 'button', onclick: () => { items.reverse(); grid.refresh(); }, html: svg('reverse')}, h('span', null, L('عكس الترتيب', 'Reverse'))),
            h('button', {class: 'btn', type: 'button', onclick: () => { items.forEach(i => i.rot = (i.rot || 0) + 90); grid.refresh(); }, html: svg('rotR')}, h('span', null, L('تدوير الكل', 'Rotate all')))
          ),
          countBadge
        ),
        h('p', {class: 'kbd', style: 'margin:0 0 10px'}, L('اسحب الصفحات لتغيير ترتيبها (على الجوال: اضغط مطولاً ثم اسحب).', 'Drag pages to reorder (on mobile: long-press then drag).')),
        grid));
      body.append(actionBar(L('حفظ الملف', 'Save PDF'), async () => {
        if (!items.length) { toast(L('لا توجد صفحات', 'No pages')); return; }
        const out = await PDFDocument.create();
        const docs = [];
        for (const s of sources) docs.push(await loadPdfLib(s.file));
        let lastSize = [595.28, 841.89];
        const copied = await Promise.all(docs.map((d, si) => out.copyPages(d, items.filter(it => !it.blank && it.src === si).map(it => it.n - 1))));
        const ptr = docs.map(() => 0);
        for (const it of items) {
          let p;
          if (it.blank) { p = out.addPage(lastSize); }
          else { p = copied[it.src][ptr[it.src]++]; out.addPage(p); const {width, height} = p.getSize(); lastSize = [width, height]; }
          if (it.rot) p.setRotation(degrees((((p.getRotation().angle + it.rot) % 360) + 360) % 360));
        }
        showResult([{name: outName(file, 'organized'), data: await savePdf(out)}]);
      }));
    });
  }});

/* ---- Rotate ---- */
defTool({id: 'rotate', cat: 'org', icon: 'rotate', color: '#e8590c',
  name: {ar: 'تدوير PDF', en: 'Rotate PDF'}, desc: {ar: 'دوّر كل الصفحات أو صفحات محددة بزاوية 90 أو 180 درجة.', en: 'Rotate all pages or selected ones by 90° or 180°.'},
  open(body) {
    dropZone(body, {}, async ([file]) => {
      busy(t('loading'));
      let src; try { src = await prepSource(file); } catch (e) { unbusy(); if (e.message !== 'cancel') toast(t('err', e.message)); return; }
      unbusy(); body.innerHTML = '';
      const items = Array.from({length: src.count}, (_, i) => ({src: 0, n: i + 1, rot: 0}));
      const grid = makePageGrid([src], items, {rotate: true});
      const all = d => { items.forEach(i => i.rot += d); grid.refresh(); };
      body.append(h('div', {class: 'panel'}, h('div', {class: 'row', style: 'margin-bottom:12px'},
        h('button', {class: 'btn', type: 'button', onclick: () => all(-90), html: svg('rotL')}, h('span', null, L('تدوير الكل يساراً', 'All left 90°'))),
        h('button', {class: 'btn', type: 'button', onclick: () => all(90), html: svg('rotR')}, h('span', null, L('تدوير الكل يميناً', 'All right 90°'))),
        h('button', {class: 'btn', type: 'button', onclick: () => all(180), html: svg('rotR')}, h('span', null, L('قلب الكل 180°', 'All 180°'))),
        h('button', {class: 'btn', type: 'button', onclick: () => { items.forEach(i => i.rot = 0); grid.refresh(); }}, L('إعادة ضبط', 'Reset'))), grid));
      body.append(actionBar(L('تدوير وحفظ', 'Rotate PDF'), async () => {
        if (items.every(it => !(it.rot % 360))) {
          toast(L('دوّر صفحة واحدة على الأقل (أو اضغط تدوير الكل) قبل الحفظ', 'Rotate at least one page (or click All right / All left) first'));
          return;
        }
        const doc = await loadPdfLib(file);
        items.forEach(it => { if (it.rot % 360) { const p = doc.getPage(it.n - 1); p.setRotation(degrees((((p.getRotation().angle + it.rot) % 360) + 360) % 360)); } });
        showResult([{name: outName(file, 'rotated'), data: await savePdf(doc)}]);
      }));
    });
  }});
