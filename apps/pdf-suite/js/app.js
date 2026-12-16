/* ==========================================================================
   SSK Labs — PDF Suite Router & Live Bilingual Sync
   ========================================================================== */

let CUR_TOOL = null;
let CAT = 'all';
const CATS = SSKPlatform.requireValue(window.PDF_CFG, 'categories');
const TOOL_ORDER = SSKPlatform.requireValue(window.PDF_CFG, 'toolOrder');

function renderHome() {
  const cats = $('#cats');
  cats.innerHTML = '';
  CATS.forEach(c => {
    cats.append(h('button', {
      type: 'button',
      class: 'chip' + (c === CAT ? ' on' : ''),
      onclick: () => { CAT = c; renderHome(); }
    }, t(c === 'all' ? 'all' : 'cat_' + c)));
  });

  const q = ($('#q').value || '').trim().toLowerCase();
  const grid = $('#grid');
  grid.innerHTML = '';

  const list = TOOLS.slice().sort((a, b) => TOOL_ORDER.indexOf(a.id) - TOOL_ORDER.indexOf(b.id));
  list.filter(d =>
    (CAT === 'all' || d.cat === CAT) &&
    (!q || (d.name.ar + d.name.en + d.desc.ar + d.desc.en).toLowerCase().includes(q))
  ).forEach(d => {
    grid.append(h('a', {
      class: 'tool',
      href: '#' + d.id,
      onclick: e => { e.preventDefault(); location.hash = d.id; }
    },
      h('div', { class: 'ic', html: svg(d.icon) }),
      h('h3', null, tt(d.name)),
      h('p', null, tt(d.desc)),
      d.hot ? h('span', { class: 'new' }, L('عربي', 'AR')) : null
    ));
  });

  if (!grid.children.length) {
    grid.append(h('p', { style: 'color:var(--muted);grid-column:1/-1;text-align:center;padding:24px 0' }, L('لا توجد نتائج مطابقة', 'No matching utilities')));
  }
}

function openTool(id) {
  const d = TOOLS.find(x => x.id === id);
  if (!d) return goHome();
  CUR_TOOL = d;
  $('#home').classList.add('hidden');
  $('#toolView').classList.remove('hidden');
  $('#tvIc').innerHTML = svg(d.icon);
  $('#tvTitle').textContent = tt(d.name);
  $('#tvDesc').textContent = tt(d.desc);
  const body = $('#tvBody');
  body.innerHTML = '';
  d.open(body);
  window.scrollTo(0, 0);
}

function goHome() {
  if (location.hash) {
    history.pushState(null, '', location.pathname + location.search);
  }
  CUR_TOOL = null;
  $('#toolView').classList.add('hidden');
  $('#home').classList.remove('hidden');
  renderHome();
}

function route() {
  const id = location.hash.slice(1);
  if (!$('#editor').classList.contains('hidden')) closeEditor();
  if (id && TOOLS.some(x => x.id === id)) {
    openTool(id);
  } else {
    CUR_TOOL = null;
    $('#toolView').classList.add('hidden');
    $('#home').classList.remove('hidden');
    renderHome();
  }
}

window.addEventListener('hashchange', route);
$('#backBtn').onclick = () => goHome();
$('#q').oninput = renderHome;

SSKPlatform.onLangChange(() => {
  applyLang();
  if (CUR_TOOL) {
    $('#tvTitle').textContent = tt(CUR_TOOL.name);
    $('#tvDesc').textContent = tt(CUR_TOOL.desc);
    if (!$('#tvBody .result') && $('#tvBody .drop')) {
      openTool(CUR_TOOL.id);
    }
  } else {
    renderHome();
  }
  if (!$('#editor').classList.contains('hidden')) {
    buildEdTools();
    setTool(ED.tool);
  }
});

document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => e.preventDefault());

initEditorChrome();
applyLang();
route();
