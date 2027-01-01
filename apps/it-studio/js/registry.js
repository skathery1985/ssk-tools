/* ==========================================================================
   SSK Labs — IT Studio Tool Registry, Hash Router & Shared UI Helpers
   ========================================================================== */

(function (global) {
  'use strict';

  const ICONS = {
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="3" height="3"/><path d="M21 14h-3v3"/><path d="M14 21h7v-3"/>',
    hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
    uuid: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h4M7 13h10M7 17h6"/><circle cx="16" cy="9" r="1.5"/>',
    password: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><circle cx="12" cy="11" r="1.5"/><path d="M12 12.5v3"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
    base64: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15h6M9 11h2"/>',
    unicode: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/><circle cx="18" cy="17" r="2"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
    device: '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
    jwt: '<circle cx="12" cy="12" r="3"/><path d="M12 2v7M12 15v7M4.93 4.93l4.95 4.95M14.12 14.12l4.95 4.95M2 12h7M15 12h7M4.93 19.07l4.95-4.95M14.12 9.88l4.95-4.95"/>',
    diff: '<rect x="3" y="3" width="8" height="18" rx="1"/><rect x="13" y="3" width="8" height="18" rx="1"/><path d="M5 8h4M5 12h4M15 8h4M15 16h4"/>',
    json: '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/>',
    xml: '<polyline points="8 6 2 12 8 18"/><polyline points="16 6 22 12 16 18"/><line x1="14" y1="4" x2="10" y2="20"/>',
    regex: '<circle cx="6.5" cy="17.5" r="2"/><path d="M16 5v10"/><path d="m11.7 7.5 8.6 5"/><path d="m20.3 7.5-8.6 5"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>',
    swap: '<path d="M7 16V4m0 0L3 8m4-4 4 4"/><path d="M17 8v12m0 0 4-4m-4 4-4-4"/>'
  };

  const handlers = new Map();
  const libPromises = new Map();
  let activeCategory = 'all';
  let currentToolId = null;

  function svg(name) {
    const inner = SSKPlatform.requireValue(ICONS, name);
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  }

  function L(ar, en) {
    return SSKPlatform.getLang() === 'ar' ? ar : en;
  }

  function tr(key) {
    const lang = SSKPlatform.getLang();
    return SSKPlatform.requireValue(global.IT_CFG, `i18n.${lang}.${key}`);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, '&quot;');
  }

  async function copyText(text) {
    const val = String(text ?? '');
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      SSKPlatform.toast(tr('copied'), 'success');
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = val;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      SSKPlatform.toast(tr('copied'), 'success');
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function loadLib(libKey) {
    if (libPromises.has(libKey)) {
      return libPromises.get(libKey);
    }
    const url = SSKPlatform.requireValue(global.IT_CFG, `libraries.${libKey}`);
    const p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url;
      s.onload = () => resolve();
      s.onerror = () => {
        libPromises.delete(libKey);
        reject(new Error(`Failed to load library "${libKey}"`));
      };
      document.head.appendChild(s);
    });
    libPromises.set(libKey, p);
    return p;
  }

  function registerTool(id, openFn) {
    handlers.set(id, openFn);
  }

  function applyStaticCopy() {
    document.querySelectorAll('[data-it-t]').forEach(el => {
      el.textContent = tr(el.dataset.itT);
    });
    document.querySelectorAll('[data-it-tp]').forEach(el => {
      el.placeholder = tr(el.dataset.itTp);
    });
  }

  function renderDirectory() {
    const catsEl = document.getElementById('itCats');
    const gridEl = document.getElementById('itGrid');
    const q = (document.getElementById('itSearchIn').value || '').trim().toLowerCase();

    const cats = SSKPlatform.requireValue(global.IT_CFG, 'categories');
    const favCount = SSKPlatform.getFavorites().filter(f => f.id.startsWith('it-studio:')).length;
    catsEl.innerHTML = [
      ...cats.map(c => {
        const label = c === 'all' ? tr('all') : tr(`cat_${c}`);
        return `<button type="button" class="chip ${c === activeCategory ? 'on' : ''}" data-it-cat="${c}">${escapeHtml(label)}</button>`;
      }),
      `<button type="button" class="chip ${activeCategory === 'fav' ? 'on' : ''}" data-it-cat="fav">♥ ${escapeHtml(L('المفضلة', 'Liked'))}${favCount ? ` (${favCount})` : ''}</button>`
    ].join('');

    catsEl.querySelectorAll('[data-it-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.itCat;
        renderDirectory();
      });
    });

    const qTerms = q.split(/\s+/).filter(Boolean);
    const tools = SSKPlatform.requireValue(global.IT_CFG, 'toolsMeta').filter(t => {
      if (activeCategory === 'fav' && !SSKPlatform.isFavorite(`it-studio:${t.id}`)) return false;
      if (activeCategory !== 'all' && activeCategory !== 'fav' && t.cat !== activeCategory) return false;
      if (!qTerms.length) return true;
      const hay = `${t.id} ${t.name.ar} ${t.name.en} ${t.desc.ar} ${t.desc.en} ${t.keywords || ''}`.toLowerCase();
      return qTerms.every(term => hay.includes(term));
    });

    if (!tools.length) {
      gridEl.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:var(--muted);padding:24px 0">${escapeHtml(tr('noResults'))}</p>`;
      return;
    }

    gridEl.innerHTML = tools.map(t => `
      <a href="#${t.id}" class="it-tool-card" data-open-tool="${t.id}">
        ${SSKPlatform.renderFavButton({
          id: `it-studio:${t.id}`,
          route: `apps/it-studio/index.html#${t.id}`,
          title: t.name
        }, 'ssk-fav-corner')}
        <div class="ic">${svg(t.icon)}</div>
        <h3>${escapeHtml(SSKPlatform.localize(t.name))}</h3>
        <p>${escapeHtml(SSKPlatform.localize(t.desc))}</p>
        ${t.badge ? `<span class="it-tool-badge" style="inset-inline-end:50px">${escapeHtml(t.badge)}</span>` : ''}
      </a>
    `).join('');
    SSKPlatform.bindFavButtons(gridEl);
  }

  async function openToolView(id) {
    const meta = SSKPlatform.requireValue(global.IT_CFG, 'toolsMeta').find(x => x.id === id);
    const openFn = handlers.get(id);
    if (!meta || !openFn) {
      goHome();
      return;
    }

    currentToolId = id;
    document.getElementById('itHome').classList.add('hidden');
    document.getElementById('itToolView').classList.remove('hidden');
    document.getElementById('itTvIcon').innerHTML = svg(meta.icon);
    document.getElementById('itTvTitle').textContent = SSKPlatform.localize(meta.name);
    document.getElementById('itTvDesc').textContent = SSKPlatform.localize(meta.desc);
    const favSlot = document.getElementById('itTvFav');
    if (favSlot) {
      favSlot.innerHTML = SSKPlatform.renderFavButton({
        id: `it-studio:${meta.id}`,
        route: `apps/it-studio/index.html#${meta.id}`,
        title: meta.name
      });
      SSKPlatform.bindFavButtons(favSlot);
    }
    SSKPlatform.updateDocumentTitle(meta.name);

    const body = document.getElementById('itToolBody');
    body.innerHTML = '';
    await openFn(body);
    window.scrollTo(0, 0);
  }

  function goHome() {
    if (location.hash) {
      history.pushState(null, '', location.pathname + location.search);
    }
    currentToolId = null;
    document.getElementById('itToolView').classList.add('hidden');
    document.getElementById('itHome').classList.remove('hidden');
    SSKPlatform.updateDocumentTitle({
      ar: SSKPlatform.requireValue(global.IT_CFG, 'i18n.ar.pageTitle'),
      en: SSKPlatform.requireValue(global.IT_CFG, 'i18n.en.pageTitle')
    });
    renderDirectory();
  }

  const LEGACY_ENCODER_TABS = {
    'url-encoder': 'url-encoder',
    'html-entities': 'html-entities',
    'text-to-unicode': 'text-to-unicode'
  };

  function route() {
    const rawId = location.hash.slice(1);
    const id = LEGACY_ENCODER_TABS[rawId] ? 'web-encoders' : rawId;
    if (LEGACY_ENCODER_TABS[rawId]) {
      global.__itWebEncoderInitialTab = LEGACY_ENCODER_TABS[rawId];
    }
    const exists = SSKPlatform.requireValue(global.IT_CFG, 'toolsMeta').some(t => t.id === id);
    if (id && exists) {
      openToolView(id);
    } else {
      currentToolId = null;
      document.getElementById('itToolView').classList.add('hidden');
      document.getElementById('itHome').classList.remove('hidden');
      SSKPlatform.updateDocumentTitle({
        ar: SSKPlatform.requireValue(global.IT_CFG, 'i18n.ar.pageTitle'),
        en: SSKPlatform.requireValue(global.IT_CFG, 'i18n.en.pageTitle')
      });
      renderDirectory();
    }
  }

  function start() {
    applyStaticCopy();
    SSKPlatform.bindInlineSearch('itSearchBox', 'itSearchBtn', 'itSearchIn', 'itSearchClear', renderDirectory);
    document.getElementById('itBackBtn').addEventListener('click', goHome);
    window.addEventListener('hashchange', route);

    SSKPlatform.onLangChange(() => {
      applyStaticCopy();
      if (currentToolId) {
        openToolView(currentToolId);
      } else {
        SSKPlatform.updateDocumentTitle({
          ar: SSKPlatform.requireValue(global.IT_CFG, 'i18n.ar.pageTitle'),
          en: SSKPlatform.requireValue(global.IT_CFG, 'i18n.en.pageTitle')
        });
        renderDirectory();
      }
    });

    route();
  }

  global.ITStudio = {
    svg,
    L,
    tr,
    escapeHtml,
    escapeAttr,
    copyText,
    downloadBlob,
    loadLib,
    registerTool,
    getHandler(id) {
      return handlers.get(id);
    },
    start
  };
})(window);
