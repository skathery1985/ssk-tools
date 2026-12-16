/* ==========================================================================
   SSK Labs — IT & Developer Studio Bootstrapper
   ========================================================================== */

(function () {
  'use strict';

  function loadScriptTag(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = () => resolve();
      el.onerror = () => reject(new Error(`Failed to load module: "${src}"`));
      document.head.appendChild(el);
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      const [, itCfg] = await Promise.all([
        SSKPlatform.init(),
        SSKPlatform.fetchJson('./config.json')
      ]);
      window.IT_CFG = itCfg;

      const modules = [
        './js/registry.js',
        './js/tool_qr.js',
        './js/tools_crypto.js',
        './js/tools_converters.js',
        './js/tools_dev.js'
      ];

      for (const mod of modules) {
        await loadScriptTag(mod);
      }

      window.ITStudio.start();
      SSKLogger.info('ITStudio', 'IT & Developer Studio initialized (14 tools)');
    } catch (err) {
      SSKLogger.error('ITStudio', 'Failed to bootstrap IT Studio', err.message);
    }
  });
})();
