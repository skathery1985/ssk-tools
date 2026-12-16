/* ==========================================================================
   SSK Labs — Dynamic App Launchpad Renderer
   Renders entirely from config/platform.json and config/apps.json.
   ========================================================================== */

(function () {
  'use strict';

  function renderLaunchpad() {
    const mount = document.getElementById('ssk-launchpad');
    if (!mount) {
      throw new Error('Missing #ssk-launchpad mount element.');
    }

    SSKPlatform.updateDocumentTitle(null);

    const apps = SSKPlatform.getAppsRegistry().filter(app => app.status === 'active');
    const pillars = SSKPlatform.translateShell('pillars');
    const launchAction = SSKPlatform.translateShell('launchAction');
    const arrowSvg = SSKPlatform.getIcon('arrow');

    const appsHtml = apps.map(app => {
      const iconSvg = SSKPlatform.getIcon(app.icon);
      const title = SSKPlatform.localize(app.name);
      const summary = SSKPlatform.localize(app.summary);
      const metrics = SSKPlatform.localize(app.metrics);
      const highlights = SSKPlatform.localize(app.highlights);
      const href = SSKPlatform.resolveFromRoot(app.route);

      const highlightsHtml = highlights
        .map(item => `<span class="ssk-highlight-item">${item}</span>`)
        .join('');

      return `
        <a href="${href}" class="ssk-app-card" data-app-id="${app.id}">
          <div>
            <div class="ssk-app-card-top">
              <div class="ssk-app-icon">${iconSvg}</div>
              <span class="ssk-code-pill">${app.code}</span>
            </div>
            <h3>${title}</h3>
            <p>${summary}</p>
            <div class="ssk-highlights">${highlightsHtml}</div>
          </div>
          <div class="ssk-app-card-foot">
            <span class="ssk-app-metrics">${metrics}</span>
            <span class="ssk-app-cta">
              <span>${launchAction}</span>
              ${arrowSvg}
            </span>
          </div>
        </a>
      `;
    }).join('');

    const pillarsHtml = pillars.map(p => `
      <div class="ssk-pillar">
        <span class="ssk-code-pill">${p.code}</span>
        <h4>${p.title}</h4>
        <p>${p.desc}</p>
      </div>
    `).join('');

    mount.innerHTML = `
      <section class="ssk-hero">
        <span class="ssk-tag">${SSKPlatform.translateShell('heroTag')}</span>
        <h1>${SSKPlatform.translateShell('heroTitle')}</h1>
        <p>${SSKPlatform.translateShell('heroSubtitle')}</p>
      </section>

      <section aria-labelledby="launchpadHeading">
        <div class="ssk-section-bar">
          <h2 id="launchpadHeading">${SSKPlatform.translateShell('launchpadSectionTitle')}</h2>
          <span class="ssk-code-pill">${SSKPlatform.translateShell('launchpadSectionTag')}</span>
        </div>
        <div class="ssk-app-grid">
          ${appsHtml}
        </div>
      </section>

      <section class="ssk-pillars" aria-label="Platform Architecture Pillars">
        ${pillarsHtml}
      </section>
    `;
  }

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      await SSKPlatform.init();
      renderLaunchpad();
      SSKPlatform.onLangChange(renderLaunchpad);
    } catch (err) {
      SSKLogger.error('Launchpad', 'Failed to initialize SSK Labs Launchpad', err.message);
    }
  });
})();
