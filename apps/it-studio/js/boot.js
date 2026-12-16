/* ==========================================================================
   SSK Labs — IT & Developer Studio Bootstrapper
   All tool modules load in parallel via <script defer> for instant LCP.
   ========================================================================== */

(function () {
  'use strict';

  const cfgPromise = fetch('./config.json').then(res => {
    if (!res.ok) throw new Error(`Failed to load ./config.json (HTTP ${res.status})`);
    return res.json();
  });

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      const [, itCfg] = await Promise.all([
        SSKPlatform.init(),
        cfgPromise
      ]);
      window.IT_CFG = itCfg;
      window.ITStudio.start();
      SSKLogger.info('ITStudio', 'IT & Developer Studio initialized (14 tools)');
    } catch (err) {
      SSKLogger.error('ITStudio', 'Failed to bootstrap IT Studio', err.message);
    }
  });
})();
