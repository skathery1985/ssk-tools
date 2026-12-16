/* ==========================================================================
   IT Studio — Tool 1: QR Code Studio (Preserved Unchanged inside IT Studio)
   ========================================================================== */

(function () {
  'use strict';

  const TYPE_ICONS = {
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    vcard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M15 8h4"/><path d="M15 12h4"/><path d="M5 16c.8-1.8 2.2-2.5 4-2.5s3.2.7 4 2.5"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>',
    vector: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><circle cx="5" cy="19" r="2"/><path d="M7 5h10M19 7v10M17 19H7M5 17V7"/></svg>'
  };

  let initialized = false;
  let qrInstance = null;
  const svgCache = new Map();

  const appState = {
    contentType: null,
    activePreset: null,
    exportSize: null,
    values: {},
    style: {
      dotType: null,
      colorMode: 'single',
      dotColor1: null,
      dotColor2: null,
      gradientType: 'linear',
      cornerSquareType: null,
      cornerSquareColor: null,
      cornerDotType: null,
      cornerDotColor: null,
      bgColor: null,
      margin: null,
      errorCorrection: null
    },
    logo: {
      dataUrl: null,
      label: null,
      size: null,
      margin: null
    }
  };

  function getCfg() {
    return SSKPlatform.requireValue(window.IT_CFG, 'qrStudio');
  }

  function tr(key) {
    const lang = SSKPlatform.getLang();
    return SSKPlatform.requireValue(getCfg(), `i18n.${lang}.${key}`);
  }

  async function loadSvgAsDataUrl(relFile) {
    if (svgCache.has(relFile)) return svgCache.get(relFile);
    const res = await fetch(relFile);
    if (!res.ok) throw new Error(`Failed to load icon "${relFile}"`);
    const svgText = await res.text();
    const encoded = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgText)));
    svgCache.set(relFile, encoded);
    return encoded;
  }

  function applyPresetToState(presetId) {
    const cfg = getCfg();
    const preset = cfg.presets.find(p => p.id === presetId);
    if (!preset) throw new Error(`Unknown QR preset: "${presetId}"`);
    appState.activePreset = presetId;
    appState.style.dotColor1 = preset.dots;
    appState.style.dotType = preset.dotsType;
    appState.style.colorMode = 'single';
    appState.style.bgColor = preset.bg;
    appState.style.cornerSquareType = preset.squareType;
    appState.style.cornerSquareColor = preset.square;
    appState.style.cornerDotType = preset.dotType;
    appState.style.cornerDotColor = preset.dot;
  }

  function ensureInitialized() {
    if (initialized) return;
    const cfg = getCfg();
    appState.contentType = SSKPlatform.requireValue(cfg, 'defaultContentType');
    appState.exportSize = SSKPlatform.requireValue(cfg, 'defaultExportSize');
    appState.values = { ...SSKPlatform.requireValue(cfg, 'initialValues') };
    appState.style.margin = SSKPlatform.requireValue(cfg, 'defaultMargin');
    appState.style.errorCorrection = SSKPlatform.requireValue(cfg, 'defaultErrorCorrection');
    appState.logo.size = SSKPlatform.requireValue(cfg, 'defaultLogoSize');
    appState.logo.margin = SSKPlatform.requireValue(cfg, 'defaultLogoMargin');
    appState.style.dotColor2 = SSKPlatform.requireValue(cfg, 'quickSwatches.secondary')[0];
    applyPresetToState(SSKPlatform.requireValue(cfg, 'defaultPreset'));
    initialized = true;
  }

  function buildPayloadString() {
    const v = appState.values;
    switch (appState.contentType) {
      case 'url': return v.url;
      case 'text': return v.text;
      case 'wifi': return `WIFI:S:${v.wifiSsid};T:${v.wifiSec};P:${v.wifiPass};;`;
      case 'email': return `mailto:${v.emailTo}?subject=${encodeURIComponent(v.emailSub)}`;
      case 'phone': return `tel:${v.phone}`;
      case 'vcard':
        return [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `N:${v.cardName}`,
          `FN:${v.cardName}`,
          `ORG:${v.cardOrg}`,
          `TITLE:${v.cardTitle}`,
          `TEL:${v.cardPhone}`,
          `URL:${v.cardUrl}`,
          'END:VCARD'
        ].join('\n');
      default:
        throw new Error(`Unsupported payload type: "${appState.contentType}"`);
    }
  }

  function buildQrOptions(targetSize) {
    const cfg = getCfg();
    const baseSize = SSKPlatform.requireValue(cfg, 'previewBaseSize');
    const scale = targetSize / baseSize;
    const st = appState.style;

    const dotsOptions = { type: st.dotType };
    if (st.colorMode === 'gradient') {
      dotsOptions.gradient = {
        type: st.gradientType,
        colorStops: [
          { offset: 0, color: st.dotColor1 },
          { offset: 1, color: st.dotColor2 }
        ]
      };
    } else {
      dotsOptions.color = st.dotColor1;
    }

    return {
      width: targetSize,
      height: targetSize,
      type: 'svg',
      data: buildPayloadString() || ' ',
      margin: Math.round(st.margin * scale),
      qrOptions: { errorCorrectionLevel: st.errorCorrection },
      backgroundOptions: { color: st.bgColor },
      dotsOptions,
      cornersSquareOptions: { type: st.cornerSquareType, color: st.cornerSquareColor },
      cornersDotOptions: { type: st.cornerDotType, color: st.cornerDotColor },
      image: appState.logo.dataUrl || '',
      imageOptions: {
        crossOrigin: 'anonymous',
        hideBackgroundDots: true,
        imageSize: appState.logo.size,
        margin: Math.round(appState.logo.margin * scale)
      }
    };
  }

  function renderQrPreview() {
    const container = document.getElementById('qrCanvasContainer');
    if (!container || !window.QRCodeStyling) return;
    container.innerHTML = '';

    const baseSize = SSKPlatform.requireValue(getCfg(), 'previewBaseSize');
    qrInstance = new window.QRCodeStyling(buildQrOptions(baseSize));
    qrInstance.append(container);

    const svgEl = container.querySelector('svg');
    if (svgEl) {
      svgEl.setAttribute('width', '100%');
      svgEl.setAttribute('height', '100%');
      svgEl.setAttribute('viewBox', `0 0 ${baseSize} ${baseSize}`);
      svgEl.style.width = '100%';
      svgEl.style.height = '100%';
    }
  }

  function renderOptionsList(items, selectedVal) {
    return items.map(item => {
      const sel = String(item.value) === String(selectedVal) ? 'selected' : '';
      return `<option value="${item.value}" ${sel}>${SSKPlatform.localize(item.label)}</option>`;
    }).join('');
  }

  function renderColorControl(fieldKey, labelText, currentHex, swatchList) {
    const swatchesHtml = swatchList.map(hx =>
      `<button type="button" class="qr-swatch" data-swatch-target="${fieldKey}" data-swatch-hex="${hx}" style="background:${hx}" title="${hx}"></button>`
    ).join('');

    return `
      <div class="qr-field">
        <label>${labelText}</label>
        <div class="qr-color-box">
          <div class="qr-color-row">
            <input type="color" data-color-picker="${fieldKey}" value="${currentHex}" />
            <input type="text" class="qr-hex-input" data-color-hex="${fieldKey}" value="${currentHex}" maxlength="7" />
          </div>
          <div class="qr-swatches">${swatchesHtml}</div>
        </div>
      </div>
    `;
  }

  function renderPayloadInputs() {
    const cfg = getCfg();
    const v = appState.values;
    const esc = ITStudio.escapeAttr;
    switch (appState.contentType) {
      case 'url':
        return `<div class="qr-field"><label for="qr-in-url">${tr('lblUrl')}</label><input id="qr-in-url" type="url" dir="ltr" data-val-key="url" value="${esc(v.url)}" /></div>`;
      case 'text':
        return `<div class="qr-field"><label for="qr-in-text">${tr('lblText')}</label><textarea id="qr-in-text" rows="3" data-val-key="text">${ITStudio.escapeHtml(v.text)}</textarea></div>`;
      case 'wifi':
        return `
          <div class="qr-grid-3">
            <div class="qr-field"><label>${tr('lblWifiSsid')}</label><input type="text" dir="ltr" data-val-key="wifiSsid" value="${esc(v.wifiSsid)}" /></div>
            <div class="qr-field"><label>${tr('lblWifiPass')}</label><input type="text" dir="ltr" data-val-key="wifiPass" value="${esc(v.wifiPass)}" /></div>
            <div class="qr-field"><label>${tr('lblWifiSec')}</label><select data-val-key="wifiSec">${renderOptionsList(cfg.wifiSecurities, v.wifiSec)}</select></div>
          </div>`;
      case 'email':
        return `
          <div class="qr-grid-2">
            <div class="qr-field"><label>${tr('lblEmailTo')}</label><input type="email" dir="ltr" data-val-key="emailTo" value="${esc(v.emailTo)}" /></div>
            <div class="qr-field"><label>${tr('lblEmailSub')}</label><input type="text" data-val-key="emailSub" value="${esc(v.emailSub)}" /></div>
          </div>`;
      case 'phone':
        return `<div class="qr-field"><label>${tr('lblPhone')}</label><input type="tel" dir="ltr" data-val-key="phone" value="${esc(v.phone)}" /></div>`;
      case 'vcard':
        return `
          <div class="qr-grid-2">
            <div class="qr-field"><label>${tr('lblCardName')}</label><input type="text" data-val-key="cardName" value="${esc(v.cardName)}" /></div>
            <div class="qr-field"><label>${tr('lblCardTitle')}</label><input type="text" data-val-key="cardTitle" value="${esc(v.cardTitle)}" /></div>
            <div class="qr-field"><label>${tr('lblCardOrg')}</label><input type="text" data-val-key="cardOrg" value="${esc(v.cardOrg)}" /></div>
            <div class="qr-field"><label>${tr('lblCardPhone')}</label><input type="tel" dir="ltr" data-val-key="cardPhone" value="${esc(v.cardPhone)}" /></div>
            <div class="qr-field qr-span-2"><label>${tr('lblCardUrl')}</label><input type="url" dir="ltr" data-val-key="cardUrl" value="${esc(v.cardUrl)}" /></div>
          </div>`;
      default:
        return '';
    }
  }

  function mountQrStudio(mount) {
    const cfg = getCfg();
    const st = appState.style;
    const swatches = SSKPlatform.requireValue(cfg, 'quickSwatches');
    const marginRange = SSKPlatform.requireValue(cfg, 'marginRange');
    const logoSizeRange = SSKPlatform.requireValue(cfg, 'logoSizeRange');
    const logoMarginRange = SSKPlatform.requireValue(cfg, 'logoMarginRange');
    const isGrad = st.colorMode === 'gradient';

    const typeButtonsHtml = cfg.contentTypes.map(ct => `
      <button type="button" class="qr-type-btn ${appState.contentType === ct.id ? 'active' : ''}" data-content-type="${ct.id}">
        ${SSKPlatform.requireValue(TYPE_ICONS, ct.icon)}
        <span>${SSKPlatform.localize(ct.label)}</span>
      </button>
    `).join('');

    const presetsHtml = cfg.presets.map(p => `
      <button type="button" class="qr-preset-btn ${appState.activePreset === p.id ? 'active' : ''}" data-preset-id="${p.id}">
        <span class="qr-preset-name">${SSKPlatform.localize(p.name)}</span>
        <span class="qr-swatches">
          <span class="qr-swatch" style="background:${p.dots}"></span>
          <span class="qr-swatch" style="background:${p.dot}"></span>
          <span class="qr-swatch" style="background:${p.bg}"></span>
        </span>
      </button>
    `).join('');

    const socialButtonsHtml = cfg.socialLogos.map(soc => `
      <button type="button" class="qr-social-btn" data-social-id="${soc.id}">
        <img src="${soc.file}" alt="${SSKPlatform.localize(soc.label)}" />
        <span>${SSKPlatform.localize(soc.label)}</span>
      </button>
    `).join('');

    const sizesHtml = cfg.exportSizes.map(sz => `
      <button type="button" class="qr-size-btn ${appState.exportSize === sz ? 'active' : ''}" data-export-size="${sz}">
        ${sz}px
      </button>
    `).join('');

    mount.innerHTML = `
      <div class="qr-layout">
        <div class="qr-controls-col">
          <section class="ssk-card">
            <div class="qr-sec-head">
              <h2>${tr('sec1Title')}</h2>
              <p>${tr('sec1Desc')}</p>
            </div>
            <div class="qr-type-grid">${typeButtonsHtml}</div>
            <div id="qrPayloadFields">${renderPayloadInputs()}</div>
          </section>

          <section class="ssk-card">
            <div class="qr-sec-head">
              <h2>${tr('sec2Title')}</h2>
              <p>${tr('sec2Desc')}</p>
            </div>
            <div class="qr-grid-4">${presetsHtml}</div>
          </section>

          <section class="ssk-card">
            <div class="qr-sec-head">
              <h2>${tr('sec3Title')}</h2>
              <p>${tr('sec3Desc')}</p>
            </div>

            <div class="qr-sub-title">${tr('subBodyDots')}</div>
            <div class="qr-grid-2">
              <div class="qr-field">
                <label>${tr('lblDotStyle')}</label>
                <select id="qrDotStyle">${renderOptionsList(cfg.dotStyles, st.dotType)}</select>
              </div>
              <div class="qr-field">
                <label>${tr('lblColorMode')}</label>
                <select id="qrColorMode">${renderOptionsList(cfg.colorModes, st.colorMode)}</select>
              </div>
            </div>

            <div class="qr-grid-3" style="margin-top:12px">
              ${renderColorControl('dotColor1', isGrad ? tr('lblGradStartColor') : tr('lblPrimaryColor'), st.dotColor1, swatches.primary)}
              <div class="${isGrad ? '' : 'hidden'}">${renderColorControl('dotColor2', tr('lblGradEndColor'), st.dotColor2, swatches.secondary)}</div>
              <div class="qr-field ${isGrad ? '' : 'hidden'}">
                <label>${tr('lblGradType')}</label>
                <select id="qrGradType">${renderOptionsList(cfg.gradientTypes, st.gradientType)}</select>
              </div>
            </div>

            <div class="qr-sub-title">${tr('subCorners')}</div>
            <div class="qr-grid-2">
              <div>
                <div class="qr-field" style="margin-bottom:10px">
                  <label>${tr('lblCornerSquare')}</label>
                  <select id="qrCornerSquareType">${renderOptionsList(cfg.cornerSquareStyles, st.cornerSquareType)}</select>
                </div>
                ${renderColorControl('cornerSquareColor', tr('lblCornerSquare'), st.cornerSquareColor, swatches.corners)}
              </div>
              <div>
                <div class="qr-field" style="margin-bottom:10px">
                  <label>${tr('lblCornerDot')}</label>
                  <select id="qrCornerDotType">${renderOptionsList(cfg.cornerDotStyles, st.cornerDotType)}</select>
                </div>
                ${renderColorControl('cornerDotColor', tr('lblCornerDot'), st.cornerDotColor, swatches.corners)}
              </div>
            </div>

            <div class="qr-sub-title">${tr('subCanvas')}</div>
            <div class="qr-grid-3">
              ${renderColorControl('bgColor', tr('lblBgColor'), st.bgColor, swatches.background)}
              <div class="qr-field">
                <div class="qr-range-head">
                  <span>${tr('lblMargin')}</span>
                  <span class="qr-range-val" id="qrMarginReadout">${st.margin} ${tr('unitPx')}</span>
                </div>
                <input type="range" id="qrMarginRange" min="${marginRange.min}" max="${marginRange.max}" step="${marginRange.step}" value="${st.margin}" />
              </div>
              <div class="qr-field">
                <label>${tr('lblErrorLevel')}</label>
                <select id="qrErrorLevel">${renderOptionsList(cfg.errorLevels, st.errorCorrection)}</select>
              </div>
            </div>
          </section>

          <section class="ssk-card">
            <div class="qr-sec-head">
              <h2>${tr('sec4Title')}</h2>
              <p>${tr('sec4Desc')}</p>
            </div>
            <div class="qr-grid-2">
              <div>
                <div class="qr-field">
                  <label>${tr('lblUploadLogo')}</label>
                  <div class="qr-logo-drop" id="qrLogoDrop" tabindex="0">
                    ${TYPE_ICONS.upload}
                    <div style="font-size:12.5px;font-weight:800">${tr('dropLogoTitle')}</div>
                    <div style="font-size:11.5px;color:var(--muted)">${tr('dropLogoSub')}</div>
                    <input type="file" id="qrLogoInput" accept="image/*" class="hidden" />
                  </div>
                </div>
                <div class="qr-logo-info ${appState.logo.dataUrl ? '' : 'hidden'}">
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${ITStudio.escapeHtml(appState.logo.label || '')}</span>
                  <button type="button" id="qrRemoveLogoBtn" class="ssk-btn ssk-btn-sm ssk-btn-danger">${tr('btnRemoveLogo')}</button>
                </div>
              </div>
              <div>
                <div class="qr-field" style="margin-bottom:12px">
                  <label>${tr('lblSocialLogos')}</label>
                  <div class="qr-social-grid">${socialButtonsHtml}</div>
                </div>
                <div class="qr-field" style="margin-bottom:10px">
                  <div class="qr-range-head">
                    <span>${tr('lblLogoSize')}</span>
                    <span class="qr-range-val" id="qrLogoSizeReadout">${appState.logo.size}</span>
                  </div>
                  <input type="range" id="qrLogoSizeRange" min="${logoSizeRange.min}" max="${logoSizeRange.max}" step="${logoSizeRange.step}" value="${appState.logo.size}" />
                </div>
                <div class="qr-field">
                  <div class="qr-range-head">
                    <span>${tr('lblLogoMargin')}</span>
                    <span class="qr-range-val" id="qrLogoMarginReadout">${appState.logo.margin} ${tr('unitPx')}</span>
                  </div>
                  <input type="range" id="qrLogoMarginRange" min="${logoMarginRange.min}" max="${logoMarginRange.max}" step="${logoMarginRange.step}" value="${appState.logo.margin}" />
                </div>
              </div>
            </div>
          </section>
        </div>

        <aside class="qr-preview-col">
          <section class="ssk-card qr-preview-card">
            <div><span class="ssk-tag">${tr('previewBadge')}</span></div>
            <div class="qr-stage-frame"><div id="qrCanvasContainer"></div></div>
            <div class="qr-tip-box">${tr('printTip')}</div>
            <div class="qr-field">
              <label>${tr('lblExportRes')}</label>
              <div class="qr-size-grid">${sizesHtml}</div>
            </div>
            <div class="qr-export-stack">
              <button type="button" id="qrDlPng" class="ssk-btn ssk-btn-pri ssk-btn-lg">
                ${TYPE_ICONS.download}
                <span>${tr('btnDownloadPng')}</span>
              </button>
              <button type="button" id="qrDlSvg" class="ssk-btn ssk-btn-sec">
                ${TYPE_ICONS.vector}
                <span>${tr('btnDownloadSvg')}</span>
              </button>
            </div>
          </section>
        </aside>
      </div>
    `;

    // Bind listeners
    mount.querySelectorAll('[data-content-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        appState.contentType = btn.dataset.contentType;
        mountQrStudio(mount);
      });
    });

    mount.querySelectorAll('[data-val-key]').forEach(input => {
      const h = () => { appState.values[input.dataset.valKey] = input.value; renderQrPreview(); };
      input.addEventListener('input', h);
      input.addEventListener('change', h);
    });

    mount.querySelectorAll('[data-preset-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        applyPresetToState(btn.dataset.presetId);
        mountQrStudio(mount);
        SSKPlatform.toast(tr('toastPreset'), 'success');
      });
    });

    document.getElementById('qrDotStyle').addEventListener('change', e => { appState.style.dotType = e.target.value; appState.activePreset = null; renderQrPreview(); });
    document.getElementById('qrColorMode').addEventListener('change', e => { appState.style.colorMode = e.target.value; appState.activePreset = null; mountQrStudio(mount); });
    const gradEl = document.getElementById('qrGradType');
    if (gradEl) gradEl.addEventListener('change', e => { appState.style.gradientType = e.target.value; renderQrPreview(); });
    document.getElementById('qrCornerSquareType').addEventListener('change', e => { appState.style.cornerSquareType = e.target.value; appState.activePreset = null; renderQrPreview(); });
    document.getElementById('qrCornerDotType').addEventListener('change', e => { appState.style.cornerDotType = e.target.value; appState.activePreset = null; renderQrPreview(); });
    document.getElementById('qrErrorLevel').addEventListener('change', e => { appState.style.errorCorrection = e.target.value; renderQrPreview(); });

    mount.querySelectorAll('[data-color-picker]').forEach(picker => {
      picker.addEventListener('input', () => {
        const key = picker.dataset.colorPicker;
        appState.style[key] = picker.value;
        appState.activePreset = null;
        const hexField = mount.querySelector(`[data-color-hex="${key}"]`);
        if (hexField) hexField.value = picker.value;
        renderQrPreview();
      });
    });

    mount.querySelectorAll('[data-color-hex]').forEach(hexIn => {
      hexIn.addEventListener('input', () => {
        const val = hexIn.value.trim();
        if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
          const key = hexIn.dataset.colorHex;
          appState.style[key] = val;
          appState.activePreset = null;
          const picker = mount.querySelector(`[data-color-picker="${key}"]`);
          if (picker) picker.value = val;
          renderQrPreview();
        }
      });
    });

    mount.querySelectorAll('[data-swatch-target]').forEach(sw => {
      sw.addEventListener('click', () => {
        const key = sw.dataset.swatchTarget;
        const hx = sw.dataset.swatchHex;
        appState.style[key] = hx;
        appState.activePreset = null;
        const picker = mount.querySelector(`[data-color-picker="${key}"]`);
        const hexField = mount.querySelector(`[data-color-hex="${key}"]`);
        if (picker) picker.value = hx;
        if (hexField) hexField.value = hx;
        renderQrPreview();
      });
    });

    document.getElementById('qrMarginRange').addEventListener('input', e => {
      appState.style.margin = parseInt(e.target.value, 10);
      document.getElementById('qrMarginReadout').textContent = `${appState.style.margin} ${tr('unitPx')}`;
      renderQrPreview();
    });

    document.getElementById('qrLogoSizeRange').addEventListener('input', e => {
      appState.logo.size = parseFloat(e.target.value);
      document.getElementById('qrLogoSizeReadout').textContent = String(appState.logo.size);
      renderQrPreview();
    });

    document.getElementById('qrLogoMarginRange').addEventListener('input', e => {
      appState.logo.margin = parseInt(e.target.value, 10);
      document.getElementById('qrLogoMarginReadout').textContent = `${appState.logo.margin} ${tr('unitPx')}`;
      renderQrPreview();
    });

    const handleFile = file => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        appState.logo.dataUrl = ev.target.result;
        appState.logo.label = file.name;
        mountQrStudio(mount);
        SSKPlatform.toast(tr('toastLogoUp'), 'success');
      };
      reader.readAsDataURL(file);
    };

    const dropEl = document.getElementById('qrLogoDrop');
    const fileInput = document.getElementById('qrLogoInput');
    dropEl.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', e => handleFile(e.target.files[0]));
    dropEl.addEventListener('dragover', e => { e.preventDefault(); dropEl.classList.add('over'); });
    dropEl.addEventListener('dragleave', () => dropEl.classList.remove('over'));
    dropEl.addEventListener('drop', e => {
      e.preventDefault();
      dropEl.classList.remove('over');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
    });

    document.getElementById('qrRemoveLogoBtn').addEventListener('click', () => {
      appState.logo.dataUrl = null;
      appState.logo.label = null;
      mountQrStudio(mount);
      SSKPlatform.toast(tr('toastLogoRm'));
    });

    mount.querySelectorAll('[data-social-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const soc = cfg.socialLogos.find(s => s.id === btn.dataset.socialId);
        if (!soc) return;
        const dataUrl = await loadSvgAsDataUrl(soc.file);
        appState.logo.dataUrl = dataUrl;
        appState.logo.label = SSKPlatform.localize(soc.label);
        mountQrStudio(mount);
        SSKPlatform.toast(tr('toastSocial'), 'success');
      });
    });

    mount.querySelectorAll('[data-export-size]').forEach(btn => {
      btn.addEventListener('click', () => {
        appState.exportSize = parseInt(btn.dataset.exportSize, 10);
        mountQrStudio(mount);
      });
    });

    const exportFile = ext => {
      if (!qrInstance) return;
      const prefix = SSKPlatform.requireValue(cfg, 'exportFilePrefix');
      const exporter = new window.QRCodeStyling(buildQrOptions(appState.exportSize));
      SSKPlatform.toast(tr('toastExport'));
      exporter.download({ name: `${prefix}-${Date.now()}`, extension: ext });
    };

    document.getElementById('qrDlPng').addEventListener('click', () => exportFile('png'));
    document.getElementById('qrDlSvg').addEventListener('click', () => exportFile('svg'));

    renderQrPreview();
  }

  ITStudio.registerTool('qr-studio', async container => {
    ensureInitialized();
    await ITStudio.loadLib('qrCodeStyling');
    mountQrStudio(container);
  });
})();
