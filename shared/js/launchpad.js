/* ==========================================================================
   SSK Labs — Dynamic App Launchpad Renderer (Clean & Direct)
   ========================================================================== */

(function () {
  'use strict';

  let searchIndex = null;
  let searchQuery = '';

  const PDF_SEARCH_ITEMS = [
    { id: 'edit', ar: 'تعديل PDF', en: 'Edit PDF' },
    { id: 'merge', ar: 'دمج PDF', en: 'Merge PDF' },
    { id: 'split', ar: 'تقسيم PDF', en: 'Split PDF' },
    { id: 'compress', ar: 'ضغط PDF', en: 'Compress PDF' },
    { id: 'sign', ar: 'توقيع PDF', en: 'Sign PDF' },
    { id: 'pdf-to-word', ar: 'PDF إلى Word', en: 'PDF to Word' },
    { id: 'word-to-pdf', ar: 'Word إلى PDF', en: 'Word to PDF' },
    { id: 'pdf-to-jpg', ar: 'PDF إلى صور', en: 'PDF to JPG' },
    { id: 'jpg-to-pdf', ar: 'صور إلى PDF', en: 'JPG to PDF' },
    { id: 'organize', ar: 'ترتيب صفحات PDF', en: 'Organize PDF' },
    { id: 'rotate', ar: 'تدوير PDF', en: 'Rotate PDF' },
    { id: 'remove-pages', ar: 'حذف صفحات PDF', en: 'Remove Pages' },
    { id: 'extract-pages', ar: 'استخراج صفحات PDF', en: 'Extract Pages' },
    { id: 'page-numbers', ar: 'ترقيم الصفحات', en: 'Page Numbers' },
    { id: 'watermark', ar: 'علامة مائية PDF', en: 'Watermark PDF' },
    { id: 'pdf-to-excel', ar: 'PDF إلى Excel', en: 'PDF to Excel' },
    { id: 'excel-to-pdf', ar: 'Excel إلى PDF', en: 'Excel to PDF' },
    { id: 'pdf-to-ppt', ar: 'PDF إلى PowerPoint', en: 'PDF to PowerPoint' },
    { id: 'pdf-to-text', ar: 'PDF إلى نص', en: 'PDF to Text' },
    { id: 'crop', ar: 'قص هوامش PDF', en: 'Crop PDF' },
    { id: 'protect', ar: 'حماية PDF بكلمة مرور', en: 'Protect PDF' },
    { id: 'unlock', ar: 'إزالة حماية PDF', en: 'Unlock PDF' },
    { id: 'redact', ar: 'تعتيم PDF', en: 'Redact PDF' },
    { id: 'metadata', ar: 'بيانات PDF', en: 'PDF Metadata' },
    { id: 'repair', ar: 'إصلاح PDF', en: 'Repair PDF' }
  ];

  async function ensureSearchIndex() {
    if (searchIndex) return searchIndex;
    const items = [];
    const apps = SSKPlatform.getAppsRegistry();
    const appName = id => {
      const a = apps.find(x => x.id === id);
      return a ? a.navLabel : { ar: id, en: id };
    };

    const [itCfg, mediaCfg, oidcCfg] = await Promise.all([
      SSKPlatform.fetchJson('./apps/it-studio/config.json').catch(() => null),
      SSKPlatform.fetchJson('./apps/media-studio/config.json').catch(() => null),
      SSKPlatform.fetchJson('./apps/oidc-studio/config.json').catch(() => null)
    ]);

    if (itCfg && Array.isArray(itCfg.toolsMeta)) {
      itCfg.toolsMeta.forEach(t => {
        items.push({
          title: t.name,
          desc: t.desc,
          group: appName('it-studio'),
          route: `apps/it-studio/index.html#${t.id}`,
          haystack: `${t.id} ${t.name.ar} ${t.name.en} ${t.desc.ar} ${t.desc.en} ${t.keywords || ''}`.toLowerCase()
        });
      });
    }

    PDF_SEARCH_ITEMS.forEach(p => {
      items.push({
        title: { ar: p.ar, en: p.en },
        desc: { ar: '', en: '' },
        group: appName('pdf-suite'),
        route: `apps/pdf-suite/index.html#${p.id}`,
        haystack: `pdf ${p.id} ${p.ar} ${p.en} ${p.kw || ''}`.toLowerCase()
      });
    });

    if (mediaCfg && Array.isArray(mediaCfg.modules)) {
      mediaCfg.modules.forEach(m => {
        items.push({
          title: m.title,
          desc: m.desc,
          group: appName('media-studio'),
          route: `apps/media-studio/index.html#${m.id}`,
          haystack: `${m.id} ${m.title.ar} ${m.title.en} ${m.desc.ar} ${m.desc.en} ${m.keywords || ''}`.toLowerCase()
        });
      });
    }

    if (oidcCfg && Array.isArray(oidcCfg.modules)) {
      oidcCfg.modules.forEach(m => {
        items.push({
          title: m.title,
          desc: m.desc,
          group: appName('oidc-studio'),
          route: `apps/oidc-studio/index.html#${m.id}`,
          haystack: `iam oidc oauth ${m.id} ${m.title.ar} ${m.title.en} ${m.desc.ar} ${m.desc.en} ${m.keywords || ''}`.toLowerCase()
        });
      });
    }

    searchIndex = items;
    return items;
  }

  function renderSearchResults() {
    const resEl = document.getElementById('sskSearchResults');
    if (!resEl) return;
    const q = searchQuery.trim().toLowerCase();
    if (!q || !searchIndex) {
      resEl.classList.add('hidden');
      resEl.innerHTML = '';
      return;
    }
    const terms = q.split(/\s+/).filter(Boolean);
    const matches = searchIndex.filter(it => terms.every(term => it.haystack.includes(term))).slice(0, 10);
    resEl.classList.remove('hidden');
    if (!matches.length) {
      resEl.innerHTML = `<div class="ssk-sr-empty">${SSKPlatform.translateShell('globalSearchNoResults')}</div>`;
      return;
    }
    resEl.innerHTML = matches.map(m => `
      <a href="${SSKPlatform.resolveFromRoot(m.route)}" class="ssk-sr-row">
        <strong>${SSKPlatform.localize(m.title)}</strong>
        <span class="ssk-code-pill">${SSKPlatform.localize(m.group)}</span>
      </a>
    `).join('');
  }

  function renderLaunchpad() {
    const mount = document.getElementById('ssk-launchpad');
    if (!mount) {
      throw new Error('Missing #ssk-launchpad mount element.');
    }

    SSKPlatform.updateDocumentTitle(null);

    const apps = SSKPlatform.getAppsRegistry().filter(app => app.status === 'active');
    const launchAction = SSKPlatform.translateShell('launchAction');
    const arrowSvg = SSKPlatform.getIcon('arrow');

    const appsHtml = apps.map(app => {
      const iconSvg = SSKPlatform.getIcon(app.icon);
      const title = SSKPlatform.localize(app.name);
      const summary = SSKPlatform.localize(app.summary);
      const metrics = SSKPlatform.localize(app.metrics);
      const highlights = SSKPlatform.localize(app.highlights).slice(0, 3);
      const href = SSKPlatform.resolveFromRoot(app.route);

      const highlightsHtml = highlights
        .map(item => `<span class="ssk-highlight-item">${item}</span>`)
        .join('');

      return `
        <a href="${href}" class="ssk-app-card" data-app-id="${app.id}">
          <div>
            <div class="ssk-app-card-top">
              <div class="ssk-app-icon">${iconSvg}</div>
              <span class="ssk-code-pill">${metrics}</span>
            </div>
            <h3>${title}</h3>
            <p>${summary}</p>
            <div class="ssk-highlights">${highlightsHtml}</div>
          </div>
          <div class="ssk-app-card-foot">
            <span></span>
            <span class="ssk-app-cta">
              <span>${launchAction}</span>
              ${arrowSvg}
            </span>
          </div>
        </a>
      `;
    }).join('');

    mount.innerHTML = `
      <section class="ssk-hero">
        <span class="ssk-tag">${SSKPlatform.translateShell('heroTag')}</span>
        <h1>${SSKPlatform.translateShell('heroTitle')}</h1>
        <p>${SSKPlatform.translateShell('heroSubtitle')}</p>
        <div class="ssk-global-search-wrap">
          <div class="ssk-global-search">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="7"></circle>
              <path d="m20 20-3.5-3.5"></path>
            </svg>
            <input id="sskGlobalSearch" type="text" value="${searchQuery.replace(/"/g, '&quot;')}" placeholder="${SSKPlatform.translateShell('globalSearchPlaceholder')}" autocomplete="off" />
          </div>
          <div id="sskSearchResults" class="ssk-search-results hidden"></div>
        </div>
      </section>

      ${SSKPlatform.renderFavoritesBarHtml()}

      <section aria-label="Applications">
        <div class="ssk-app-grid">
          ${appsHtml}
        </div>
      </section>
    `;

    SSKPlatform.bindFavoritesBar(mount, renderLaunchpad);

    const searchIn = document.getElementById('sskGlobalSearch');
    if (searchIn) {
      searchIn.addEventListener('focus', () => { ensureSearchIndex().then(renderSearchResults); });
      searchIn.addEventListener('input', () => {
        searchQuery = searchIn.value;
        ensureSearchIndex().then(renderSearchResults);
      });
    }
    if (searchQuery.trim()) {
      ensureSearchIndex().then(renderSearchResults);
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      await SSKPlatform.init();
      renderLaunchpad();
      SSKPlatform.onLangChange(renderLaunchpad);
      SSKPlatform.onFavoritesChange(renderLaunchpad);
    } catch (err) {
      SSKLogger.error('Launchpad', 'Failed to initialize SSK Labs Launchpad', err.message);
    }
  });
})();
