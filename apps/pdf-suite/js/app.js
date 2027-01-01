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
  const pdfFavCount = SSKPlatform.getFavorites().filter(f => f.id.startsWith('pdf-suite:')).length;
  const favLbl = (SSKPlatform.getLang() === 'ar' ? '♥ المفضلة' : '♥ Liked') + (pdfFavCount ? ` (${pdfFavCount})` : '');
  cats.append(h('button', {
    type: 'button',
    class: 'chip' + (CAT === 'fav' ? ' on' : ''),
    onclick: () => { CAT = 'fav'; renderHome(); }
  }, favLbl));

  const q = ($('#q').value || '').trim().toLowerCase();
  const grid = $('#grid');
  grid.innerHTML = '';

  const qTerms = q.split(/\s+/).filter(Boolean);
  const list = TOOLS.slice().sort((a, b) => TOOL_ORDER.indexOf(a.id) - TOOL_ORDER.indexOf(b.id));
  list.filter(d => {
    if (CAT === 'fav' ? !SSKPlatform.isFavorite(`pdf-suite:${d.id}`) : (CAT !== 'all' && d.cat !== CAT)) return false;
    if (!qTerms.length) return true;
    const hay = `${d.id} ${d.name.ar} ${d.name.en} ${d.desc.ar} ${d.desc.en}`.toLowerCase();
    return qTerms.every(term => hay.includes(term));
  }).forEach(d => {
    const favWrap = document.createElement('span');
    favWrap.innerHTML = SSKPlatform.renderFavButton({
      id: `pdf-suite:${d.id}`,
      route: `apps/pdf-suite/index.html#${d.id}`,
      title: d.name
    }, 'ssk-fav-corner');
    const card = h('a', {
      class: 'tool',
      style: 'position:relative',
      href: '#' + d.id,
      onclick: e => {
        if (e.target.closest('[data-ssk-fav]')) return;
        e.preventDefault();
        location.hash = d.id;
      }
    },
      favWrap.firstElementChild,
      h('div', { class: 'ic', html: svg(d.icon) }),
      h('h3', null, tt(d.name)),
      h('p', null, tt(d.desc))
    );
    grid.append(card);
  });
  SSKPlatform.bindFavButtons(grid);

  if (!grid.children.length) {
    grid.append(h('p', { style: 'color:var(--muted);grid-column:1/-1;text-align:center;padding:24px 0' }, t('noResults')));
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
  const tvFav = $('#tvFav');
  if (tvFav) {
    tvFav.innerHTML = SSKPlatform.renderFavButton({
      id: `pdf-suite:${d.id}`,
      route: `apps/pdf-suite/index.html#${d.id}`,
      title: d.name
    });
    SSKPlatform.bindFavButtons(tvFav);
  }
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
SSKPlatform.bindInlineSearch('pdfSearchBox', 'pdfSearchBtn', 'q', 'pdfSearchClear', renderHome);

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
