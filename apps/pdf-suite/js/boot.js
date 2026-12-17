/* ==========================================================================
   SSK Labs — PDF Suite Bootstrapper
   Loads config, preloads Arabic TTF binaries, external PDF libs, and modules.
   ========================================================================== */

(function () {
  'use strict';

  function loadScriptTag(src, preserveOrder) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      if (preserveOrder) {
        el.async = false;
      }
      el.onload = () => resolve();
      el.onerror = () => reject(new Error(`Failed to load script: "${src}"`));
      document.head.appendChild(el);
    });
  }

  function loadStylesheet(href) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }

  async function fetchBinaryBytes(url) {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch font binary "${url}" (HTTP ${res.status})`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }

  async function preloadEmbeddedFonts(embeddedFontsCfg) {
    const fontBytesMap = {};
    const entries = Object.entries(embeddedFontsCfg);
    await Promise.all(entries.map(async ([fontKey, def]) => {
      const [regBytes, boldBytes] = await Promise.all([
        fetchBinaryBytes(SSKPlatform.resolveFromRoot(def.regularPath)),
        fetchBinaryBytes(SSKPlatform.resolveFromRoot(def.boldPath))
      ]);
      fontBytesMap[`${fontKey}_r`] = regBytes;
      fontBytesMap[`${fontKey}_b`] = boldBytes;
    }));
    return fontBytesMap;
  }

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      const [, pdfCfg] = await Promise.all([
        SSKPlatform.init(),
        SSKPlatform.fetchJson('./config.json')
      ]);
      window.PDF_CFG = pdfCfg;

      // Paint hero <h1> immediately for instant LCP while heavy PDF engines load
      const curLang = SSKPlatform.getLang();
      const dict = pdfCfg.i18n && pdfCfg.i18n[curLang];
      if (dict) {
        document.querySelectorAll('[data-t]').forEach(el => {
          const k = el.getAttribute('data-t');
          if (dict[k] !== undefined) el.textContent = dict[k];
        });
      }

      loadStylesheet(SSKPlatform.requireValue(pdfCfg, 'signatureFontsCssUrl'));

      const coreLibs = SSKPlatform.requireValue(pdfCfg, 'coreLibraries');
      const embeddedFontsCfg = SSKPlatform.requireValue(pdfCfg, 'embeddedFonts');

      const [fontBytesMap] = await Promise.all([
        preloadEmbeddedFonts(embeddedFontsCfg),
        Promise.all(coreLibs.map(url => loadScriptTag(url)))
      ]);

      window.PDF_FONT_BYTES = fontBytesMap;

      const appModules = [
        './js/core.js?v=6',
        './js/shared.js?v=6',
        './js/tools_org.js?v=6',
        './js/tools_conv.js?v=6',
        './js/tools_edit.js?v=6',
        './js/editor.js?v=6',
        './js/app.js?v=6'
      ];

      await Promise.all(appModules.map(mod => loadScriptTag(mod, true)));

      SSKLogger.info('PDFSuite', 'PDF Suite modules initialized');
    } catch (err) {
      SSKLogger.error('PDFSuite', 'Failed to bootstrap PDF Suite', err.message);
    }
  });
})();
