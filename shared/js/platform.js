/* ==========================================================================
   SSK Labs — Unified Platform Runtime (Config, i18n, Theme, Shell & Toast)
   Zero hardcoded values; zero silent fallbacks.
   ========================================================================== */

(function (global) {
  'use strict';

  const SHELL_ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>',
    it: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>',
    qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="3" height="3"/><path d="M21 14h-3v3"/><path d="M14 21h7v-3"/></svg>',
    pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15h6"/><path d="M9 11h3"/></svg>',
    media: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polygon points="10 9 15 12 10 15 10 9" fill="currentColor"/><path d="M6 4v16M18 4v16"/></svg>',
    oidc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><circle cx="12" cy="10" r="2"/><path d="M12 12v4"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    arrow: '<svg class="dir-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
    github: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.38-3.87-1.38-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.12 3.05.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.26 5.67.42.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>'
  };

  function requireValue(obj, path) {
    const parts = path.split('.');
    let cur = obj;
    for (const part of parts) {
      if (cur === null || cur === undefined || !(part in cur)) {
        throw new Error(`Missing required configuration property: "${path}"`);
      }
      cur = cur[part];
    }
    return cur;
  }

  function requireMeta(name) {
    const el = document.querySelector(`meta[name="${name}"]`);
    if (!el) {
      throw new Error(`Missing required <meta name="${name}"> tag in document head.`);
    }
    const content = el.getAttribute('content');
    if (content === null || content.trim() === '') {
      throw new Error(`<meta name="${name}"> has an empty content attribute.`);
    }
    return content.trim();
  }

  async function fetchJson(url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to load configuration from "${url}" (HTTP ${response.status})`);
    }
    return response.json();
  }

  let earlyBootPromise = null;
  function startEarlyConfigFetch() {
    if (earlyBootPromise) return earlyBootPromise;
    const rootEl = document.querySelector('meta[name="ssk-root"]');
    if (!rootEl || !rootEl.getAttribute('content')) return null;
    const cleanRoot = rootEl.getAttribute('content').trim().replace(/\/+$/, '');
    earlyBootPromise = Promise.all([
      fetchJson(`${cleanRoot}/config/platform.json`),
      fetchJson(`${cleanRoot}/config/apps.json`)
    ]);
    return earlyBootPromise;
  }
  startEarlyConfigFetch();

  const state = {
    initialized: false,
    rootPath: null,
    activeAppId: null,
    platformConfig: null,
    appsRegistry: null,
    lang: null,
    theme: null,
    headerObserverAttached: false,
    langListeners: [],
    themeListeners: [],
    favListeners: [],
    favorites: []
  };

  function fitSingleLineElement(el) {
    if (!el) return;
    el.style.fontSize = '';
    const style = getComputedStyle(el);
    if (style.display === 'none') return;
    const avail = el.clientWidth;
    const needed = el.scrollWidth;
    if (avail > 0 && needed > avail) {
      const curPx = parseFloat(style.fontSize);
      if (curPx > 0) {
        const scaled = Math.max(7, Math.floor((curPx * ((avail - 2) / needed)) * 10) / 10);
        el.style.fontSize = `${scaled}px`;
      }
    }
  }

  function fitMakerSingleLines() {
    fitSingleLineElement(document.querySelector('.ssk-mobile-byline'));
    fitSingleLineElement(document.querySelector('.ssk-footer-maker'));
  }

  function syncHeaderOffset(headerHost) {
    if (!headerHost) return;
    fitMakerSingleLines();
    const h = Math.ceil(headerHost.getBoundingClientRect().height);
    if (h > 0) {
      document.documentElement.style.setProperty('--ssk-header-h', `${h}px`);
    }
  }

  function resolveFromRoot(relPath) {
    const cleanRoot = state.rootPath.replace(/\/+$/, '');
    const cleanRel = relPath.replace(/^\/+/, '');
    return `${cleanRoot}/${cleanRel}`;
  }

  function resolveApiUrl(endpointPath) {
    const rawPath = String(endpointPath || '');
    if (!rawPath || /^https?:\/\//i.test(rawPath)) {
      return rawPath;
    }
    const base = String(requireValue(state.platformConfig, 'apiBaseUrl')).trim().replace(/\/+$/, '');
    const cleanPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    return base ? `${base}${cleanPath}` : cleanPath;
  }

  function getStoredChoice(storageKey, validMap, configuredDefault) {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved && Object.prototype.hasOwnProperty.call(validMap, saved)) {
        return saved;
      }
    } catch (_) {
      /* Ignore storage access error */
    }
    if (!Object.prototype.hasOwnProperty.call(validMap, configuredDefault)) {
      throw new Error(`Configured default "${configuredDefault}" does not exist in valid options.`);
    }
    return configuredDefault;
  }

  function applyDocumentAttributes() {
    const langCfg = requireValue(state.platformConfig, `languages.${state.lang}`);
    document.documentElement.lang = langCfg.code;
    document.documentElement.dir = langCfg.dir;
    document.documentElement.setAttribute('data-theme', state.theme);
  }

  function translateShell(key) {
    return requireValue(state.platformConfig, `i18n.${state.lang}.${key}`);
  }

  function localize(bilingualObj) {
    if (!bilingualObj || typeof bilingualObj !== 'object') {
      throw new Error('Expected a bilingual translation object.');
    }
    if (!(state.lang in bilingualObj)) {
      throw new Error(`Missing "${state.lang}" translation in bilingual object.`);
    }
    return bilingualObj[state.lang];
  }

  function renderShell() {
    const headerHost = document.getElementById('ssk-header');
    const footerHost = document.getElementById('ssk-footer');
    if (!headerHost || !footerHost) {
      throw new Error('Document must contain #ssk-header and #ssk-footer mount elements.');
    }

    const maker = requireValue(state.platformConfig, 'maker');
    const langCfg = requireValue(state.platformConfig, `languages.${state.lang}`);
    const themeCfg = requireValue(state.platformConfig, `themes.${state.theme}`);
    const makerName = localize(maker.fullName);
    const brandName = translateShell('brand');
    const bylinePrefix = translateShell('bylinePrefix');
    const homeHref = resolveFromRoot('index.html');

    const navLinksHtml = [
      `<a href="${homeHref}" class="ssk-nav-link ${state.activeAppId === 'launchpad' ? 'active' : ''}">
        ${SHELL_ICONS.home}
        <span>${translateShell('navLaunchpad')}</span>
      </a>`
    ].concat(
      state.appsRegistry.map(app => {
        const isActive = state.activeAppId === app.id;
        const iconSvg = requireValue(SHELL_ICONS, app.icon);
        return `<a href="${resolveFromRoot(app.route)}" class="ssk-nav-link ${isActive ? 'active' : ''}">
          ${iconSvg}
          <span>${localize(app.navLabel)}</span>
        </a>`;
      })
    ).join('');

    const themeTitle = state.theme === 'light'
      ? translateShell('themeToggleDark')
      : translateShell('themeToggleLight');

    headerHost.innerHTML = `
      <header class="ssk-nav">
        <div class="ssk-nav-inner">
          <a href="${homeHref}" class="ssk-brand">
            <span class="ssk-brand-mark">${maker.monogram}</span>
            <span class="ssk-brand-text">
              <span class="ssk-brand-name">${brandName}</span>
              <span class="ssk-brand-byline">${bylinePrefix} ${makerName}</span>
            </span>
          </a>
          <nav id="sskNavMenu" class="ssk-nav-center" aria-label="Workspace Navigation">
            <div class="ssk-mobile-menu-only ssk-mobile-menu-search">
              <div class="ssk-global-search">
                ${SHELL_ICONS.search}
                <input id="sskMobileSearchIn" type="text" placeholder="${favEsc(translateShell('globalSearchPlaceholder'))}" autocomplete="off" />
              </div>
              <div id="sskMobileSearchResults" class="ssk-search-results-list hidden"></div>
            </div>
            ${navLinksHtml}
            <details class="ssk-mobile-menu-only ssk-mobile-fav-box" id="sskMobileFavDetails">
              <summary class="ssk-mobile-fav-sum">
                <span class="ssk-mobile-fav-left">
                  <span class="ssk-fav-heart">${state.favorites.length ? HEART_FILLED_SVG : HEART_OUTLINE_SVG}</span>
                  <span>${favEsc(translateShell('favTitle'))}</span>
                </span>
                <span id="sskMobileFavCount" class="ssk-code-pill ${state.favorites.length ? '' : 'hidden'}" dir="ltr">${state.favorites.length}</span>
              </summary>
              <div id="sskMobileFavBody" class="ssk-mobile-fav-body"></div>
            </details>
            <div class="ssk-mobile-menu-only ssk-mobile-menu-foot">
              <button type="button" id="sskMobileThemeBtn" class="ssk-btn ssk-btn-sm">
                ${requireValue(SHELL_ICONS, themeCfg.switchIcon)}
                <span>${favEsc(themeTitle)}</span>
              </button>
              <button type="button" id="sskMobileLangBtn" class="ssk-btn ssk-btn-sm">
                <span>${favEsc(translateShell('langToggleTitle'))}</span>
              </button>
            </div>
          </nav>
          <div class="ssk-nav-actions">
            <div class="ssk-search-nav-wrap">
              <button type="button" id="sskSearchNavBtn" class="ssk-btn ssk-btn-sm" title="${favEsc(translateShell('globalSearchPlaceholder'))}" aria-label="${favEsc(translateShell('globalSearchPlaceholder'))}" aria-expanded="false">
                ${SHELL_ICONS.search}
              </button>
              <div id="sskSearchPopover" class="ssk-search-popover hidden">
                <div class="ssk-global-search">
                  ${SHELL_ICONS.search}
                  <input id="sskNavSearchIn" type="text" placeholder="${favEsc(translateShell('globalSearchPlaceholder'))}" autocomplete="off" />
                </div>
                <div id="sskNavSearchResults" class="ssk-search-results-list hidden"></div>
              </div>
            </div>
            <div class="ssk-fav-nav-wrap">
              <button type="button" id="sskFavNavBtn" class="ssk-btn ssk-btn-sm ${state.favorites.length ? 'has-favs' : ''}" title="${favEsc(translateShell('favTitle'))}" aria-label="${favEsc(translateShell('favTitle'))}" aria-expanded="false">
                <span class="ssk-fav-heart">${state.favorites.length ? HEART_FILLED_SVG : HEART_OUTLINE_SVG}</span>
                <span id="sskFavNavCount" class="${state.favorites.length ? '' : 'hidden'}" dir="ltr">${state.favorites.length}</span>
              </button>
              <div id="sskFavPopover" class="ssk-fav-popover hidden"></div>
            </div>
            <button type="button" id="sskThemeBtn" class="ssk-btn ssk-btn-sm" title="${themeTitle}" aria-label="${themeTitle}">
              ${requireValue(SHELL_ICONS, themeCfg.switchIcon)}
            </button>
            <button type="button" id="sskLangBtn" class="ssk-btn ssk-btn-sm" title="${translateShell('langToggleTitle')}" aria-label="${translateShell('langToggleTitle')}">
              <span>${langCfg.switchToLabel}</span>
            </button>
            <button type="button" id="sskMenuBtn" class="ssk-btn ssk-btn-sm ssk-menu-btn" title="${favEsc(translateShell('menuToggleTitle'))}" aria-label="${favEsc(translateShell('menuToggleTitle'))}" aria-expanded="false" aria-controls="sskNavMenu">
              ${SHELL_ICONS.menu}
            </button>
          </div>
          <div class="ssk-mobile-byline">${bylinePrefix} <strong>${makerName}</strong></div>
        </div>
      </header>
    `;

    const socialsHtml = maker.socials.map(soc => {
      const socIcon = requireValue(SHELL_ICONS, soc.icon);
      return `<a href="${soc.url}" target="_blank" rel="noopener noreferrer" class="ssk-social-link">
        ${socIcon}
        <span>${soc.label}</span>
      </a>`;
    }).join('');

    footerHost.innerHTML = `
      <footer class="ssk-footer">
        <div class="ssk-footer-inner">
          <div class="ssk-footer-meta">
            <div class="ssk-footer-maker">${brandName} — ${translateShell('footerCrafted')} <strong>${makerName}</strong></div>
          </div>
          <div class="ssk-socials">
            ${socialsHtml}
          </div>
        </div>
      </footer>
    `;

    const toggleTheme = () => {
      const nextTheme = state.theme === 'light' ? 'dark' : 'light';
      setTheme(nextTheme);
    };
    const toggleLang = () => {
      const nextLang = state.lang === 'ar' ? 'en' : 'ar';
      setLang(nextLang);
    };

    document.getElementById('sskThemeBtn').addEventListener('click', toggleTheme);
    document.getElementById('sskLangBtn').addEventListener('click', toggleLang);
    const mobileThemeBtn = document.getElementById('sskMobileThemeBtn');
    const mobileLangBtn = document.getElementById('sskMobileLangBtn');
    if (mobileThemeBtn) mobileThemeBtn.addEventListener('click', toggleTheme);
    if (mobileLangBtn) mobileLangBtn.addEventListener('click', toggleLang);

    const setMobileMenuOpen = isOpen => {
      const navEl = document.getElementById('sskNavMenu');
      const mBtn = document.getElementById('sskMenuBtn');
      if (!navEl || !mBtn) return;
      navEl.classList.toggle('open', isOpen);
      mBtn.classList.toggle('open', isOpen);
      mBtn.setAttribute('aria-expanded', String(isOpen));
      mBtn.innerHTML = isOpen ? SHELL_ICONS.close : SHELL_ICONS.menu;
    };

    const menuBtn = document.getElementById('sskMenuBtn');
    const navMenuEl = document.getElementById('sskNavMenu');
    const mobileSearchIn = document.getElementById('sskMobileSearchIn');
    const mobileFavDetails = document.getElementById('sskMobileFavDetails');
    if (menuBtn && navMenuEl) {
      menuBtn.addEventListener('click', e => {
        e.stopPropagation();
        const willOpen = !navMenuEl.classList.contains('open');
        if (willOpen) {
          const favPop = document.getElementById('sskFavPopover');
          if (favPop) favPop.classList.add('hidden');
          const sPop = document.getElementById('sskSearchPopover');
          if (sPop) sPop.classList.add('hidden');
          const fBtn = document.getElementById('sskFavNavBtn');
          if (fBtn) fBtn.setAttribute('aria-expanded', 'false');
          const sBtn = document.getElementById('sskSearchNavBtn');
          if (sBtn) sBtn.setAttribute('aria-expanded', 'false');
          renderFavListInto(document.getElementById('sskMobileFavBody'));
        }
        setMobileMenuOpen(willOpen);
      });
      navMenuEl.addEventListener('click', e => {
        if (e.target.closest('a')) {
          setMobileMenuOpen(false);
        }
      });
    }
    if (mobileSearchIn) {
      mobileSearchIn.addEventListener('input', () => {
        ensureGlobalSearchIndex().then(() => renderGlobalSearchResults(mobileSearchIn.value, 'sskMobileSearchResults'));
      });
      mobileSearchIn.addEventListener('keydown', e => {
        if (e.key === 'Escape') setMobileMenuOpen(false);
      });
    }
    if (mobileFavDetails) {
      mobileFavDetails.addEventListener('toggle', () => {
        if (mobileFavDetails.open) {
          renderFavListInto(document.getElementById('sskMobileFavBody'));
        }
      });
    }

    const searchNavBtn = document.getElementById('sskSearchNavBtn');
    const searchPopover = document.getElementById('sskSearchPopover');
    const searchNavIn = document.getElementById('sskNavSearchIn');
    if (searchNavBtn && searchPopover && searchNavIn) {
      const openSearch = () => {
        const favPop = document.getElementById('sskFavPopover');
        if (favPop) favPop.classList.add('hidden');
        setMobileMenuOpen(false);
        searchPopover.classList.remove('hidden');
        searchNavBtn.setAttribute('aria-expanded', 'true');
        ensureGlobalSearchIndex().then(() => renderGlobalSearchResults(searchNavIn.value));
        setTimeout(() => searchNavIn.focus(), 10);
      };
      const closeSearch = () => {
        searchPopover.classList.add('hidden');
        searchNavBtn.setAttribute('aria-expanded', 'false');
      };
      searchNavBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (searchPopover.classList.contains('hidden')) openSearch();
        else closeSearch();
      });
      searchNavIn.addEventListener('input', () => {
        ensureGlobalSearchIndex().then(() => renderGlobalSearchResults(searchNavIn.value, 'sskNavSearchResults'));
      });
      searchPopover.addEventListener('click', e => {
        if (e.target.closest('a')) closeSearch();
      });
      searchNavIn.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeSearch();
      });
      if (!state.searchGlobalKeysBound) {
        state.searchGlobalKeysBound = true;
        document.addEventListener('keydown', e => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            const btn = document.getElementById('sskSearchNavBtn');
            if (btn) btn.click();
          } else if (e.key === 'Escape') {
            setMobileMenuOpen(false);
          }
        });
      }
    }

    const favNavBtn = document.getElementById('sskFavNavBtn');
    const favPopover = document.getElementById('sskFavPopover');
    if (favNavBtn && favPopover) {
      favNavBtn.addEventListener('click', e => {
        e.stopPropagation();
        const sPop = document.getElementById('sskSearchPopover');
        if (sPop) sPop.classList.add('hidden');
        setMobileMenuOpen(false);
        const willOpen = favPopover.classList.contains('hidden');
        if (willOpen) renderFavPopover();
        favPopover.classList.toggle('hidden', !willOpen);
        favNavBtn.setAttribute('aria-expanded', String(willOpen));
      });
      favPopover.addEventListener('click', e => {
        if (e.target.closest('a')) {
          favPopover.classList.add('hidden');
          favNavBtn.setAttribute('aria-expanded', 'false');
        }
      });
      if (!state.favDocClickBound) {
        state.favDocClickBound = true;
        document.addEventListener('click', e => {
          const pop = document.getElementById('sskFavPopover');
          const btn = document.getElementById('sskFavNavBtn');
          if (pop && !pop.classList.contains('hidden') && !e.target.closest('.ssk-fav-nav-wrap')) {
            pop.classList.add('hidden');
            if (btn) btn.setAttribute('aria-expanded', 'false');
          }
          const sPop = document.getElementById('sskSearchPopover');
          const sBtn = document.getElementById('sskSearchNavBtn');
          if (sPop && !sPop.classList.contains('hidden') && !e.target.closest('.ssk-search-nav-wrap')) {
            sPop.classList.add('hidden');
            if (sBtn) sBtn.setAttribute('aria-expanded', 'false');
          }
          const mNav = document.getElementById('sskNavMenu');
          if (mNav && mNav.classList.contains('open') && !e.target.closest('#sskNavMenu') && !e.target.closest('#sskMenuBtn')) {
            setMobileMenuOpen(false);
          }
        });
      }
    }

    syncHeaderOffset(headerHost);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => syncHeaderOffset(headerHost));
    }
    if (!state.headerObserverAttached) {
      let resizeRaf = 0;
      const scheduleSync = () => {
        if (resizeRaf) return;
        resizeRaf = requestAnimationFrame(() => {
          resizeRaf = 0;
          syncHeaderOffset(headerHost);
        });
      };
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(scheduleSync);
        ro.observe(headerHost);
      }
      window.addEventListener('resize', scheduleSync, { passive: true });
      state.headerObserverAttached = true;
    }
  }

  function updateDocumentTitle(pageTitleObj) {
    const brand = translateShell('brand');
    if (pageTitleObj) {
      document.title = `${localize(pageTitleObj)} — ${brand}`;
    } else {
      document.title = `${brand} — ${translateShell('tagline')}`;
    }
  }

  function setLang(newLang) {
    const languages = requireValue(state.platformConfig, 'languages');
    if (!Object.prototype.hasOwnProperty.call(languages, newLang)) {
      throw new Error(`Unsupported language code: "${newLang}"`);
    }
    state.lang = newLang;
    const langKey = requireValue(state.platformConfig, 'storageKeys.lang');
    try {
      localStorage.setItem(langKey, newLang);
    } catch (_) {
      /* Ignore storage write restrictions */
    }
    applyDocumentAttributes();
    renderShell();
    global.SSKLogger.info('Platform', `Language switched to ${newLang}`);
    state.langListeners.forEach(fn => fn(state.lang));
  }

  function setTheme(newTheme) {
    const themes = requireValue(state.platformConfig, 'themes');
    if (!Object.prototype.hasOwnProperty.call(themes, newTheme)) {
      throw new Error(`Unsupported theme id: "${newTheme}"`);
    }
    state.theme = newTheme;
    const themeKey = requireValue(state.platformConfig, 'storageKeys.theme');
    try {
      localStorage.setItem(themeKey, newTheme);
    } catch (_) {
      /* Ignore storage write restrictions */
    }
    applyDocumentAttributes();
    renderShell();
    global.SSKLogger.info('Platform', `Theme switched to ${newTheme}`);
    state.themeListeners.forEach(fn => fn(state.theme));
  }

  function ensureToastHost() {
    let host = document.getElementById('ssk-toast-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'ssk-toast-host';
      host.className = 'ssk-toast-host';
      document.body.appendChild(host);
    }
    return host;
  }

  function toast(message, variant, durationMs) {
    const host = ensureToastHost();
    const el = document.createElement('div');
    const cls = variant ? `ssk-toast ${variant}` : 'ssk-toast';
    el.className = cls;
    el.textContent = message;
    host.appendChild(el);
    const ttl = typeof durationMs === 'number' ? durationMs : 3000;
    setTimeout(() => {
      el.remove();
    }, ttl);
  }

  async function init() {
    if (state.initialized) {
      return SSKPlatform;
    }

    state.rootPath = requireMeta('ssk-root');
    state.activeAppId = requireMeta('ssk-app');

    const [platformCfg, appsCfg] = await (earlyBootPromise || Promise.all([
      fetchJson(resolveFromRoot('config/platform.json')),
      fetchJson(resolveFromRoot('config/apps.json'))
    ]));

    state.platformConfig = platformCfg;
    state.appsRegistry = requireValue(appsCfg, 'apps');

    const logStorageKey = requireValue(platformCfg, 'storageKeys.logs');
    global.SSKLogger.configure(logStorageKey);

    const langStorageKey = requireValue(platformCfg, 'storageKeys.lang');
    const themeStorageKey = requireValue(platformCfg, 'storageKeys.theme');

    state.lang = getStoredChoice(
      langStorageKey,
      requireValue(platformCfg, 'languages'),
      requireValue(platformCfg, 'defaultLang')
    );

    state.theme = getStoredChoice(
      themeStorageKey,
      requireValue(platformCfg, 'themes'),
      requireValue(platformCfg, 'defaultTheme')
    );

    loadFavorites();
    applyDocumentAttributes();
    renderShell();
    state.initialized = true;
    global.SSKLogger.info('Platform', `Initialized workspace "${state.activeAppId}"`, {
      lang: state.lang,
      theme: state.theme
    });

    return SSKPlatform;
  }

  const PDF_SEARCH_CATALOG = [
    { id: 'edit', ar: 'تعديل PDF', en: 'Edit PDF', kw: 'draw text annotate editor' },
    { id: 'merge', ar: 'دمج PDF', en: 'Merge PDF', kw: 'combine join' },
    { id: 'split', ar: 'تقسيم PDF', en: 'Split PDF', kw: 'separate cut' },
    { id: 'compress', ar: 'ضغط PDF', en: 'Compress PDF', kw: 'reduce shrink size optimize' },
    { id: 'sign', ar: 'توقيع PDF', en: 'Sign PDF', kw: 'signature esign' },
    { id: 'pdf-to-word', ar: 'PDF إلى Word', en: 'PDF to Word', kw: 'docx doc convert' },
    { id: 'word-to-pdf', ar: 'Word إلى PDF', en: 'Word to PDF', kw: 'docx doc convert' },
    { id: 'pdf-to-jpg', ar: 'PDF إلى صور', en: 'PDF to JPG', kw: 'image png jpeg convert' },
    { id: 'jpg-to-pdf', ar: 'صور إلى PDF', en: 'JPG to PDF', kw: 'image png jpeg convert' },
    { id: 'organize', ar: 'ترتيب صفحات PDF', en: 'Organize PDF', kw: 'reorder sort pages' },
    { id: 'rotate', ar: 'تدوير PDF', en: 'Rotate PDF', kw: 'turn orientation' },
    { id: 'remove-pages', ar: 'حذف صفحات PDF', en: 'Remove Pages', kw: 'delete pages' },
    { id: 'extract-pages', ar: 'استخراج صفحات PDF', en: 'Extract Pages', kw: 'export pages' },
    { id: 'page-numbers', ar: 'ترقيم الصفحات', en: 'Page Numbers', kw: 'numbering footer' },
    { id: 'watermark', ar: 'علامة مائية PDF', en: 'Watermark PDF', kw: 'stamp logo' },
    { id: 'pdf-to-excel', ar: 'PDF إلى Excel', en: 'PDF to Excel', kw: 'xlsx csv spreadsheet' },
    { id: 'excel-to-pdf', ar: 'Excel إلى PDF', en: 'Excel to PDF', kw: 'xlsx spreadsheet' },
    { id: 'pdf-to-ppt', ar: 'PDF إلى PowerPoint', en: 'PDF to PowerPoint', kw: 'pptx slides' },
    { id: 'pdf-to-text', ar: 'PDF إلى نص', en: 'PDF to Text', kw: 'txt extract text' },
    { id: 'crop', ar: 'قص هوامش PDF', en: 'Crop PDF', kw: 'trim margins corners' },
    { id: 'protect', ar: 'حماية PDF بكلمة مرور', en: 'Protect PDF', kw: 'lock encrypt password' },
    { id: 'unlock', ar: 'إزالة حماية PDF', en: 'Unlock PDF', kw: 'decrypt remove password' },
    { id: 'redact', ar: 'تعتيم PDF', en: 'Redact PDF', kw: 'hide mask censor' },
    { id: 'metadata', ar: 'بيانات PDF', en: 'PDF Metadata', kw: 'author title properties' },
    { id: 'repair', ar: 'إصلاح PDF', en: 'Repair PDF', kw: 'fix corrupted' }
  ];

  let globalSearchIndex = null;

  async function ensureGlobalSearchIndex() {
    if (globalSearchIndex) return globalSearchIndex;
    const items = [];
    const appName = id => {
      const a = state.appsRegistry.find(x => x.id === id);
      return a ? a.navLabel : { ar: id, en: id };
    };

    const [itCfg, mediaCfg, oidcCfg] = await Promise.all([
      fetchJson(resolveFromRoot('apps/it-studio/config.json')).catch(() => null),
      fetchJson(resolveFromRoot('apps/media-studio/config.json')).catch(() => null),
      fetchJson(resolveFromRoot('apps/oidc-studio/config.json')).catch(() => null)
    ]);

    if (itCfg && Array.isArray(itCfg.toolsMeta)) {
      itCfg.toolsMeta.forEach(t => {
        items.push({
          title: t.name,
          group: appName('it-studio'),
          route: `apps/it-studio/index.html#${t.id}`,
          haystack: `${t.id} ${t.name.ar} ${t.name.en} ${t.desc.ar} ${t.desc.en} ${t.keywords || ''}`.toLowerCase()
        });
      });
    }

    PDF_SEARCH_CATALOG.forEach(p => {
      items.push({
        title: { ar: p.ar, en: p.en },
        group: appName('pdf-suite'),
        route: `apps/pdf-suite/index.html#${p.id}`,
        haystack: `pdf ${p.id} ${p.ar} ${p.en} ${p.kw || ''}`.toLowerCase()
      });
    });

    if (mediaCfg && Array.isArray(mediaCfg.modules)) {
      mediaCfg.modules.forEach(m => {
        items.push({
          title: m.title,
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
          group: appName('oidc-studio'),
          route: `apps/oidc-studio/index.html#${m.id}`,
          haystack: `iam oidc oauth ${m.id} ${m.title.ar} ${m.title.en} ${m.desc.ar} ${m.desc.en} ${m.keywords || ''}`.toLowerCase()
        });
      });
    }

    globalSearchIndex = items;
    return items;
  }

  function renderGlobalSearchResults(rawQuery, targetId) {
    const resEl = document.getElementById(targetId || 'sskNavSearchResults');
    if (!resEl) return;
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q || !globalSearchIndex) {
      resEl.classList.add('hidden');
      resEl.innerHTML = '';
      return;
    }
    const terms = q.split(/\s+/).filter(Boolean);
    const matches = globalSearchIndex.filter(it => terms.every(term => it.haystack.includes(term))).slice(0, 10);
    resEl.classList.remove('hidden');
    if (!matches.length) {
      resEl.innerHTML = `<div class="ssk-sr-empty">${favEsc(translateShell('globalSearchNoResults'))}</div>`;
      return;
    }
    resEl.innerHTML = matches.map(m => `
      <a href="${favEsc(resolveFromRoot(m.route))}" class="ssk-sr-row">
        <strong>${favEsc(localize(m.title))}</strong>
        <span class="ssk-code-pill">${favEsc(localize(m.group))}</span>
      </a>
    `).join('');
  }

  const HEART_OUTLINE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
  const HEART_FILLED_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';

  function favEsc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadFavorites() {
    try {
      const key = requireValue(state.platformConfig, 'storageKeys.favorites');
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      state.favorites = Array.isArray(parsed) ? parsed.filter(x => x && x.id && x.route && x.title) : [];
    } catch (_) {
      state.favorites = [];
    }
  }

  function syncFavNavBadge() {
    const n = state.favorites.length;
    const btn = document.getElementById('sskFavNavBtn');
    const cnt = document.getElementById('sskFavNavCount');
    if (btn && cnt) {
      btn.classList.toggle('has-favs', n > 0);
      const heartSpan = btn.querySelector('.ssk-fav-heart');
      if (heartSpan) heartSpan.innerHTML = n > 0 ? HEART_FILLED_SVG : HEART_OUTLINE_SVG;
      cnt.textContent = String(n);
      cnt.classList.toggle('hidden', n === 0);
    }
    const mCnt = document.getElementById('sskMobileFavCount');
    const mBox = document.getElementById('sskMobileFavDetails');
    if (mCnt) {
      mCnt.textContent = String(n);
      mCnt.classList.toggle('hidden', n === 0);
    }
    if (mBox) {
      const mHeart = mBox.querySelector('.ssk-fav-heart');
      if (mHeart) mHeart.innerHTML = n > 0 ? HEART_FILLED_SVG : HEART_OUTLINE_SVG;
      if (mBox.open) renderFavListInto(document.getElementById('sskMobileFavBody'));
    }
    const pop = document.getElementById('sskFavPopover');
    if (pop && !pop.classList.contains('hidden')) {
      renderFavPopover();
    }
  }

  function renderFavListInto(host) {
    if (!host) return;
    if (!state.favorites.length) {
      host.innerHTML = `<p class="ssk-fav-empty">${favEsc(translateShell('favEmptyHint'))}</p>`;
      return;
    }
    host.innerHTML = `
      <div class="ssk-fav-pop-head">
        <strong>${favEsc(translateShell('favTitle'))} (${state.favorites.length})</strong>
        <button type="button" class="ssk-btn ssk-btn-sm" data-ssk-fav-clear="1">${favEsc(translateShell('favClearAll'))}</button>
      </div>
      <div class="ssk-fav-pop-list">
        ${state.favorites.map(f => {
          const href = resolveFromRoot(f.route);
          const label = typeof f.title === 'object' ? localize(f.title) : String(f.title);
          return `
            <div class="ssk-fav-pop-row">
              <a href="${favEsc(href)}" class="ssk-fav-pop-link">
                <span class="ssk-fav-heart">${HEART_FILLED_SVG}</span>
                <span>${favEsc(label)}</span>
              </a>
              <button type="button" class="ssk-fav-rm" data-ssk-fav-rm="${favEsc(f.id)}" aria-label="${favEsc(translateShell('favRemoveTitle'))}">×</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    bindFavoritesBar(host, () => renderFavListInto(host));
  }

  function renderFavPopover() {
    renderFavListInto(document.getElementById('sskFavPopover'));
  }

  function persistFavorites() {
    try {
      const key = requireValue(state.platformConfig, 'storageKeys.favorites');
      localStorage.setItem(key, JSON.stringify(state.favorites));
    } catch (_) {}
    syncFavNavBadge();
    state.favListeners.forEach(fn => {
      try { fn(state.favorites); } catch (_) {}
    });
  }

  function isFavorite(id) {
    return state.favorites.some(f => f.id === id);
  }

  function toggleFavorite(item) {
    if (!item || !item.id) return false;
    const idx = state.favorites.findIndex(f => f.id === item.id);
    if (idx !== -1) {
      state.favorites.splice(idx, 1);
      persistFavorites();
      toast(translateShell('favRemovedToast'));
      return false;
    }
    state.favorites.unshift({
      id: item.id,
      route: item.route,
      title: item.title
    });
    persistFavorites();
    toast(translateShell('favAddedToast'), 'success');
    return true;
  }

  function removeFavorite(id) {
    const idx = state.favorites.findIndex(f => f.id === id);
    if (idx === -1) return;
    state.favorites.splice(idx, 1);
    persistFavorites();
  }

  function clearFavorites() {
    state.favorites = [];
    persistFavorites();
  }

  function renderFavButton(item, extraClass) {
    const liked = isFavorite(item.id);
    const titleText = liked ? translateShell('favRemoveTitle') : translateShell('favAddTitle');
    const encoded = encodeURIComponent(JSON.stringify(item));
    const cls = `ssk-fav-btn${liked ? ' liked' : ''}${extraClass ? ' ' + extraClass : ''}`;
    return `<button type="button" class="${cls}" data-ssk-fav="${encoded}" aria-pressed="${liked}" title="${favEsc(titleText)}" aria-label="${favEsc(titleText)}">${liked ? HEART_FILLED_SVG : HEART_OUTLINE_SVG}</button>`;
  }

  function bindFavButtons(root) {
    if (!root) return;
    root.querySelectorAll('[data-ssk-fav]').forEach(btn => {
      if (btn.dataset.sskFavBound) return;
      btn.dataset.sskFavBound = '1';
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        try {
          const item = JSON.parse(decodeURIComponent(btn.dataset.sskFav));
          const nowLiked = toggleFavorite(item);
          btn.classList.toggle('liked', nowLiked);
          btn.setAttribute('aria-pressed', String(nowLiked));
          const titleText = nowLiked ? translateShell('favRemoveTitle') : translateShell('favAddTitle');
          btn.setAttribute('title', titleText);
          btn.setAttribute('aria-label', titleText);
          btn.innerHTML = nowLiked ? HEART_FILLED_SVG : HEART_OUTLINE_SVG;
        } catch (_) {}
      });
    });
  }

  function renderFavoritesBarHtml() {
    if (!state.favorites.length) return '';
    const pills = state.favorites.map(f => {
      const href = resolveFromRoot(f.route);
      const label = typeof f.title === 'object' ? localize(f.title) : String(f.title);
      return `
        <div class="ssk-fav-pill">
          <a href="${favEsc(href)}" class="ssk-fav-link">
            <span class="ssk-fav-heart">${HEART_FILLED_SVG}</span>
            <span>${favEsc(label)}</span>
          </a>
          <button type="button" class="ssk-fav-rm" data-ssk-fav-rm="${favEsc(f.id)}" title="${favEsc(translateShell('favRemoveTitle'))}" aria-label="${favEsc(translateShell('favRemoveTitle'))}">×</button>
        </div>
      `;
    }).join('');

    return `
      <section class="ssk-fav-bar" aria-label="${favEsc(translateShell('favTitle'))}">
        <div class="ssk-fav-bar-head">
          <div class="ssk-fav-bar-title">
            <span class="ssk-fav-heart">${HEART_FILLED_SVG}</span>
            <strong>${favEsc(translateShell('favTitle'))}</strong>
            <span class="ssk-code-pill" dir="ltr">${state.favorites.length}</span>
          </div>
          <button type="button" class="ssk-btn ssk-btn-sm" data-ssk-fav-clear="1">${favEsc(translateShell('favClearAll'))}</button>
        </div>
        <div class="ssk-fav-pills">${pills}</div>
      </section>
    `;
  }

  function bindFavoritesBar(root, onChangeRender) {
    if (!root) return;
    root.querySelectorAll('[data-ssk-fav-rm]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        removeFavorite(btn.getAttribute('data-ssk-fav-rm'));
        if (typeof onChangeRender === 'function') onChangeRender();
      });
    });
    const clearBtn = root.querySelector('[data-ssk-fav-clear]');
    if (clearBtn) {
      clearBtn.addEventListener('click', e => {
        e.stopPropagation();
        clearFavorites();
        if (typeof onChangeRender === 'function') onChangeRender();
      });
    }
  }

  function bindInlineSearch(boxId, btnId, inputId, clearId, onChange) {
    const box = document.getElementById(boxId);
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    const clearBtn = document.getElementById(clearId);
    if (!box || !btn || !input) return;

    const setOpen = isOpen => {
      box.classList.toggle('open', isOpen);
      btn.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) {
        setTimeout(() => input.focus(), 10);
      }
    };

    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (!box.classList.contains('open')) {
        setOpen(true);
      } else if (!input.value.trim()) {
        setOpen(false);
      } else {
        input.focus();
      }
    });

    input.addEventListener('input', () => {
      if (typeof onChange === 'function') onChange();
    });

    input.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (input.value) {
          input.value = '';
          if (typeof onChange === 'function') onChange();
        }
        setOpen(false);
      }
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', e => {
        e.stopPropagation();
        const hadVal = input.value !== '';
        input.value = '';
        if (hadVal && typeof onChange === 'function') onChange();
        setOpen(false);
      });
    }

    document.addEventListener('click', e => {
      if (box.classList.contains('open') && !input.value.trim() && !box.contains(e.target)) {
        setOpen(false);
      }
    });
  }

  function closeAllFilterMenus(exceptWrap) {
    document.querySelectorAll('.ssk-filter-wrap.open').forEach(w => {
      if (w === exceptWrap) return;
      w.classList.remove('open');
      const b = w.querySelector('.ssk-filter-btn');
      if (b) b.setAttribute('aria-expanded', 'false');
    });
  }

  function renderFilterDropdown(mountEl, opts) {
    if (!mountEl || !opts || !Array.isArray(opts.options)) return;
    const allId = opts.allId !== undefined ? opts.allId : 'all';
    const activeOpt = opts.options.find(o => o.id === opts.activeId) || opts.options[0];
    const isFiltered = activeOpt && activeOpt.id !== allId;
    const filterTitle = translateShell('filterLabel');

    mountEl.innerHTML = `
      <div class="ssk-filter-wrap">
        <button type="button" class="ssk-filter-btn ${isFiltered ? 'active' : ''}" aria-expanded="false" aria-haspopup="listbox">
          ${SHELL_ICONS.filter}
          <span>${favEsc(filterTitle)}</span>
          ${isFiltered ? `<span class="ssk-filter-badge">${favEsc(activeOpt.label)}</span>` : ''}
          <span class="ssk-filter-chev">${SHELL_ICONS.chevronDown}</span>
        </button>
        <div class="ssk-filter-menu" role="listbox">
          ${opts.options.map(o => `
            <button type="button" role="option" aria-selected="${String(o.id === opts.activeId)}" class="ssk-filter-item ${o.id === opts.activeId ? 'active' : ''}" data-ssk-filter-id="${favEsc(o.id)}">
              <span>${favEsc(o.label)}</span>
              <span class="ssk-filter-check">${o.id === opts.activeId ? '✓' : ''}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    const wrap = mountEl.querySelector('.ssk-filter-wrap');
    const btn = mountEl.querySelector('.ssk-filter-btn');
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const willOpen = !wrap.classList.contains('open');
      closeAllFilterMenus(wrap);
      wrap.classList.toggle('open', willOpen);
      btn.setAttribute('aria-expanded', String(willOpen));
    });

    mountEl.querySelectorAll('[data-ssk-filter-id]').forEach(item => {
      item.addEventListener('click', e => {
        e.stopPropagation();
        const chosen = item.getAttribute('data-ssk-filter-id');
        wrap.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
        if (typeof opts.onSelect === 'function') opts.onSelect(chosen);
      });
    });

    if (!state.filterDocBound) {
      state.filterDocBound = true;
      document.addEventListener('click', e => {
        if (!e.target.closest('.ssk-filter-wrap')) closeAllFilterMenus(null);
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeAllFilterMenus(null);
      });
    }
  }

  const SSKPlatform = {
    init,
    fetchJson,
    requireValue,
    resolveFromRoot,
    resolveApiUrl,
    localize,
    translateShell,
    updateDocumentTitle,
    toast,
    getIcon(name) {
      return requireValue(SHELL_ICONS, name);
    },
    getLang() {
      return state.lang;
    },
    getTheme() {
      return state.theme;
    },
    getPlatformConfig() {
      return state.platformConfig;
    },
    getAppsRegistry() {
      return state.appsRegistry;
    },
    onLangChange(fn) {
      state.langListeners.push(fn);
    },
    onThemeChange(fn) {
      state.themeListeners.push(fn);
    },
    isFavorite,
    getFavorites() {
      return state.favorites.slice();
    },
    toggleFavorite,
    removeFavorite,
    clearFavorites,
    renderFavButton,
    bindFavButtons,
    renderFavoritesBarHtml,
    bindFavoritesBar,
    bindInlineSearch,
    renderFilterDropdown,
    onFavoritesChange(fn) {
      state.favListeners.push(fn);
    }
  };

  global.SSKPlatform = SSKPlatform;
})(window);
