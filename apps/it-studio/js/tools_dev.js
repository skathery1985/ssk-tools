/* ==========================================================================
   IT Studio — Diagnostics, Diff & JSON Utilities
   Tools: 11. Device Info & UA Parser | 13. String Diff Checker | 14. JSON Studio
   ========================================================================== */

(function () {
  'use strict';

  const { L, tr, svg, escapeHtml, escapeAttr, copyText, downloadBlob } = ITStudio;

  /* ========================================================================
     Tool 11: Device Information & Interactive User-Agent Parser (Unified)
     ======================================================================== */
  const devState = {
    uaString: navigator.userAgent
  };

  function detectGpuInfo() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return { vendor: 'Unavailable', renderer: 'Unavailable', webgl2: false };
      const isGl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
      const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      return { vendor: vendor || 'Generic', renderer: renderer || 'Generic', webgl2: isGl2 };
    } catch (_) {
      return { vendor: 'Unavailable', renderer: 'Unavailable', webgl2: false };
    }
  }

  function detectColorGamut() {
    if (window.matchMedia('(color-gamut: rec2020)').matches) return 'Rec. 2020 (Ultra Wide)';
    if (window.matchMedia('(color-gamut: p3)').matches) return 'Display P3 (Wide)';
    if (window.matchMedia('(color-gamut: srgb)').matches) return 'sRGB';
    return 'Standard';
  }

  ITStudio.registerTool('device-info', async container => {
    await ITStudio.loadLib('uaParser');
    const gpu = detectGpuInfo();

    let batteryText = L('غير متاح في هذا المتصفح', 'Not exposed by browser');
    let storageQuotaText = L('جارٍ الفحص…', 'Estimating…');
    let publicIpText = L('جارٍ الجلب…', 'Detecting…');
    let publicIpRaw = '';
    let ipLocationText = '';

    container.innerHTML = `
      <!-- Part A: Interactive User-Agent Parser -->
      <section class="ssk-card" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">
          <h3 style="margin:0;font-size:17px;font-weight:800">${L('محلل User-Agent', 'User-Agent Parser')}</h3>
          <div style="display:flex;gap:8px">
            <button type="button" id="uaResetBtn" class="ssk-btn ssk-btn-sm">${svg('refresh')}<span>${L('متصفحي', 'My UA')}</span></button>
            <button type="button" id="uaCopyReportBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${L('نسخ JSON', 'Copy JSON')}</span></button>
          </div>
        </div>
        <div class="it-field">
          <label for="uaInput">${L('سلسلة User-Agent', 'User-Agent string')}</label>
          <textarea id="uaInput" class="it-mono" rows="2">${escapeHtml(devState.uaString)}</textarea>
        </div>
        <div id="uaParsedGrid" class="it-stat-grid"></div>
      </section>

      <!-- Part B: Screen & Viewport -->
      <div class="it-two-col" style="margin-bottom:16px">
        <section class="ssk-card">
          <h3 style="margin:0 0 12px;font-size:16.5px;font-weight:800">${L('الشاشة والعرض', 'Screen & Viewport')}</h3>
          <div id="devScreenGrid" class="it-stat-grid"></div>
        </section>

        <section class="ssk-card">
          <h3 style="margin:0 0 12px;font-size:16.5px;font-weight:800">${L('العتاد والمعالج', 'Hardware & GPU')}</h3>
          <div id="devHwGrid" class="it-stat-grid"></div>
        </section>
      </div>

      <!-- Part C: Network, Locale & Storage -->
      <section class="ssk-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap">
          <h3 style="margin:0;font-size:16.5px;font-weight:800">${L('الشبكة والنظام', 'Network & Locale')}</h3>
          <button type="button" id="devCopyIpBtn" class="ssk-btn ssk-btn-sm hidden">${svg('copy')}<span>${L('نسخ IP', 'Copy IP')}</span></button>
        </div>
        <div id="devNetGrid" class="it-stat-grid"></div>
      </section>
    `;

    const statCards = items => items.map(([lbl, val]) => `
      <div class="it-stat-item">
        <small>${escapeHtml(lbl)}</small>
        <strong>${escapeHtml(val)}</strong>
      </div>
    `).join('');

    let fullReportObj = {};

    const renderUa = () => {
      const parser = new window.UAParser(devState.uaString);
      const r = parser.getResult();
      const uaItems = [
        [L('المتصفح (Browser)', 'Browser'), [r.browser.name, r.browser.version].filter(Boolean).join(' ') || 'Unknown'],
        [L('محرك العرض (Engine)', 'Engine'), [r.engine.name, r.engine.version].filter(Boolean).join(' ') || 'Unknown'],
        [L('نظام التشغيل (OS)', 'Operating System'), [r.os.name, r.os.version].filter(Boolean).join(' ') || 'Unknown'],
        [L('نوع الجهاز (Device Type)', 'Device Type'), r.device.type ? `${r.device.type} (${[r.device.vendor, r.device.model].filter(Boolean).join(' ')})` : 'Desktop / Workstation'],
        [L('معمارية المعالج (CPU Arch)', 'CPU Architecture'), r.cpu.architecture || (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || 'Standard']
      ];
      const grid = document.getElementById('uaParsedGrid');
      if (grid) grid.innerHTML = statCards(uaItems);
      fullReportObj.userAgentParsed = r;
    };

    const renderDiagnostics = () => {
      const screenEl = document.getElementById('devScreenGrid');
      const hwEl = document.getElementById('devHwGrid');
      const netEl = document.getElementById('devNetGrid');
      if (!screenEl || !hwEl || !netEl) return;

      const orient = (screen.orientation && screen.orientation.type)
        ? `${screen.orientation.type} (${screen.orientation.angle}°)`
        : (window.innerWidth > window.innerHeight ? 'landscape' : 'portrait');

      const hdr = window.matchMedia('(dynamic-range: high)').matches ? 'HDR Capable' : 'SDR';
      const darkPref = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'Dark' : 'Light';
      const pointerType = window.matchMedia('(pointer: fine)').matches ? 'Fine (Mouse / Trackpad)' : 'Coarse (Touch)';

      const screenItems = [
        [L('دقة الشاشة الفعلية', 'Screen Resolution'), `${screen.width} × ${screen.height} px`],
        [L('مساحة العمل المتاحة', 'Available Screen'), `${screen.availWidth} × ${screen.availHeight} px`],
        [L('أبعاد نافذة المتصفح (حية)', 'Live Viewport Size'), `${window.innerWidth} × ${window.innerHeight} px`],
        [L('نسبة كثافة البكسل (DPR)', 'Device Pixel Ratio'), `${window.devicePixelRatio || 1}x`],
        [L('اتجاه الشاشة', 'Orientation'), orient],
        [L('عمق الألوان والنطاق', 'Color Depth & Gamut'), `${screen.colorDepth}-bit · ${detectColorGamut()} · ${hdr}`],
        [L('سمة النظام المفضلة', 'OS Color Scheme'), darkPref]
      ];

      const hwItems = [
        [L('أنوية المعالج المنطقية', 'CPU Logical Cores'), String(navigator.hardwareConcurrency || 'N/A')],
        [L('الذاكرة العشوائية التقريبية', 'Device Memory (RAM)'), navigator.deviceMemory ? `~${navigator.deviceMemory} GB` : L('غير معلن', 'Not reported')],
        [L('معالج الرسوميات (GPU)', 'GPU Renderer'), gpu.renderer],
        [L('مصنّع GPU', 'GPU Vendor'), gpu.vendor],
        [L('نقاط اللمس والمؤشر', 'Touch & Pointer'), `${navigator.maxTouchPoints || 0} pts · ${pointerType}`],
        [L('البطارية', 'Battery Status'), batteryText],
        [L('دعم التقنيات الحديثة', 'Graphics & Runtime APIs'), [
          typeof WebAssembly === 'object' ? 'WASM' : null,
          gpu.webgl2 ? 'WebGL2' : 'WebGL',
          navigator.gpu ? 'WebGPU' : null,
          navigator.pdfViewerEnabled ? 'PDF' : null
        ].filter(Boolean).join(' · ')]
      ];

      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const offMin = -new Date().getTimezoneOffset();
      const utcOff = `UTC${offMin >= 0 ? '+' : '-'}${String(Math.floor(Math.abs(offMin) / 60)).padStart(2, '0')}:${String(Math.abs(offMin) % 60).padStart(2, '0')}`;
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const connDesc = conn
        ? `${conn.effectiveType || 'net'} · ${conn.downlink ? conn.downlink + ' Mbps' : ''} ${conn.rtt ? '· RTT ' + conn.rtt + 'ms' : ''}`.trim()
        : L('غير معلن من المتصفح', 'Not exposed');

      const netItems = [
        [L('عنوان IP العام', 'Public IP Address'), publicIpText],
        ...(ipLocationText ? [[L('الموقع التقريبي (IP)', 'IP Location'), ipLocationText]] : []),
        [L('حالة الاتصال', 'Connection State'), navigator.onLine ? 'Online' : 'Offline'],
        [L('جودة وسرعة الشبكة', 'Network Profile'), connDesc],
        [L('المنطقة الزمنية', 'Timezone'), `${tz} (${utcOff})`],
        [L('لغات المتصفح', 'Preferred Languages'), (navigator.languages || [navigator.language]).join(', ')],
        [L('ملفات الارتباط والتخزين', 'Cookies & Storage Quota'), `${navigator.cookieEnabled ? 'Cookies ON' : 'Cookies OFF'} · ${storageQuotaText}`]
      ];

      screenEl.innerHTML = statCards(screenItems);
      hwEl.innerHTML = statCards(hwItems);
      netEl.innerHTML = statCards(netItems);

      fullReportObj.screen = Object.fromEntries(screenItems);
      fullReportObj.hardware = Object.fromEntries(hwItems);
      fullReportObj.networkAndLocale = Object.fromEntries(netItems);
    };

    const ipEndpoint = SSKPlatform.resolveApiUrl(SSKPlatform.requireValue(window.IT_CFG, 'api.publicIp'));
    fetch(ipEndpoint)
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(data => {
        if (data && data.ip) {
          publicIpRaw = data.ip;
          publicIpText = data.version ? `${data.ip} (${data.version})` : data.ip;
          const locParts = [data.city, data.country].filter(Boolean);
          ipLocationText = locParts.join(', ');
          const copyIpBtn = document.getElementById('devCopyIpBtn');
          if (copyIpBtn) copyIpBtn.classList.remove('hidden');
        } else {
          publicIpText = L('غير متاح', 'Unavailable');
        }
        renderDiagnostics();
      })
      .catch(() => {
        publicIpText = L('غير متاح', 'Unavailable');
        renderDiagnostics();
      });

    const copyIpBtnEl = document.getElementById('devCopyIpBtn');
    if (copyIpBtnEl) {
      copyIpBtnEl.addEventListener('click', () => {
        if (publicIpRaw) copyText(publicIpRaw);
      });
    }

    if (navigator.getBattery) {
      navigator.getBattery().then(b => {
        batteryText = `${Math.round(b.level * 100)}% (${b.charging ? 'Charging ⚡' : 'Discharging'})`;
        renderDiagnostics();
      }).catch(() => {});
    }

    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(est => {
        if (est && est.quota) {
          const usedMb = ((est.usage || 0) / 1048576).toFixed(1);
          const quotaGb = (est.quota / 1073741824).toFixed(1);
          storageQuotaText = `${usedMb} MB / ${quotaGb} GB`;
          renderDiagnostics();
        }
      }).catch(() => {});
    }

    document.getElementById('uaInput').addEventListener('input', e => {
      devState.uaString = e.target.value;
      renderUa();
    });

    document.getElementById('uaResetBtn').addEventListener('click', () => {
      devState.uaString = navigator.userAgent;
      document.getElementById('uaInput').value = devState.uaString;
      renderUa();
    });

    document.getElementById('uaCopyReportBtn').addEventListener('click', () => {
      copyText(JSON.stringify(fullReportObj, null, 2));
    });

    window.addEventListener('resize', renderDiagnostics);
    renderUa();
    renderDiagnostics();
  });

  /* ========================================================================
     Tool 13: String Diff Checker (Split & Unified + Char/Word/Line Precision)
     ======================================================================== */
  const diffState = {
    left: null,
    right: null,
    viewMode: 'split',      // 'split' | 'unified'
    granularity: 'chars',   // 'chars' | 'words' | 'lines'
    ignoreWhitespace: false,
    ignoreCase: false
  };

  function lineSimilarity(a, b) {
    if (a === b) return 1;
    const la = a.trim(), lb = b.trim();
    if (!la || !lb) return 0;
    const maxLen = Math.max(la.length, lb.length);
    if (maxLen > 600) {
      let commonPrefix = 0;
      const lim = Math.min(la.length, lb.length);
      while (commonPrefix < lim && la[commonPrefix] === lb[commonPrefix]) commonPrefix++;
      return commonPrefix / maxLen;
    }
    const parts = window.Diff.diffChars(la, lb);
    let shared = 0;
    for (const p of parts) {
      if (!p.added && !p.removed) shared += p.value.length;
    }
    return (2 * shared) / (la.length + lb.length);
  }

  function pairModifiedLines(remLines, addLines) {
    const m = remLines.length, n = addLines.length;
    if (m === 1 && n === 1) {
      return [{ left: remLines[0], right: addLines[0] }];
    }
    const MIN_SIM = 0.42;
    if (m * n > 2500) {
      const pairs = [];
      const maxK = Math.max(m, n);
      for (let k = 0; k < maxK; k++) {
        pairs.push({ left: remLines[k], right: addLines[k] });
      }
      return pairs;
    }
    const dp = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
    const sim = Array.from({ length: m }, (_, i) =>
      Array.from({ length: n }, (_2, j) => lineSimilarity(remLines[i], addLines[j]))
    );
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        let best = Math.max(dp[i + 1][j], dp[i][j + 1]);
        if (sim[i][j] >= MIN_SIM) {
          best = Math.max(best, sim[i][j] + dp[i + 1][j + 1]);
        }
        dp[i][j] = best;
      }
    }
    const pairs = [];
    let i = 0, j = 0;
    while (i < m && j < n) {
      if (sim[i][j] >= MIN_SIM && Math.abs(dp[i][j] - (sim[i][j] + dp[i + 1][j + 1])) < 1e-9) {
        pairs.push({ left: remLines[i++], right: addLines[j++] });
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        pairs.push({ left: remLines[i++], right: undefined });
      } else {
        pairs.push({ left: undefined, right: addLines[j++] });
      }
    }
    while (i < m) pairs.push({ left: remLines[i++], right: undefined });
    while (j < n) pairs.push({ left: undefined, right: addLines[j++] });
    return pairs;
  }

  function diffInlineTokens(oldLine, newLine, granularity, opts) {
    if (granularity === 'lines') {
      return {
        leftHtml: escapeHtml(oldLine),
        rightHtml: escapeHtml(newLine),
        inlineAdds: 0,
        inlineDels: 0
      };
    }
    const parts = granularity === 'words'
      ? (opts.ignoreWhitespace
          ? window.Diff.diffWords(oldLine, newLine, { ignoreCase: opts.ignoreCase })
          : window.Diff.diffWordsWithSpace(oldLine, newLine, { ignoreCase: opts.ignoreCase }))
      : window.Diff.diffChars(oldLine, newLine, { ignoreCase: opts.ignoreCase });

    let leftHtml = '';
    let rightHtml = '';
    let inlineAdds = 0;
    let inlineDels = 0;

    for (const p of parts) {
      if (p.added) {
        if (opts.ignoreWhitespace && granularity === 'chars' && !p.value.trim()) {
          rightHtml += escapeHtml(p.value);
        } else {
          inlineAdds += granularity === 'chars' ? p.value.length : 1;
          rightHtml += `<span class="it-diff-word-add">${escapeHtml(p.value)}</span>`;
        }
      } else if (p.removed) {
        if (opts.ignoreWhitespace && granularity === 'chars' && !p.value.trim()) {
          leftHtml += escapeHtml(p.value);
        } else {
          inlineDels += granularity === 'chars' ? p.value.length : 1;
          leftHtml += `<span class="it-diff-word-del">${escapeHtml(p.value)}</span>`;
        }
      } else {
        const esc = escapeHtml(p.value);
        leftHtml += esc;
        rightHtml += esc;
      }
    }
    return { leftHtml, rightHtml, inlineAdds, inlineDels };
  }

  function splitIntoLines(chunkVal) {
    const clean = chunkVal.endsWith('\n') ? chunkVal.slice(0, -1) : chunkVal;
    return clean === '' && chunkVal === '' ? [] : clean.split('\n');
  }

  ITStudio.registerTool('diff-checker', async container => {
    await ITStudio.loadLib('jsDiff');
    const sampleCfg = SSKPlatform.requireValue(window.IT_CFG, 'diffSample');
    if (diffState.left === null) diffState.left = sampleCfg.left;
    if (diffState.right === null) diffState.right = sampleCfg.right;

    container.innerHTML = `
      <section class="ssk-card" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select id="dfViewSel" style="width:auto;min-height:34px;padding:4px 10px;font-size:12.5px">
              <option value="split" ${diffState.viewMode === 'split' ? 'selected' : ''}>${L('جنباً إلى جنب', 'Side-by-Side')}</option>
              <option value="unified" ${diffState.viewMode === 'unified' ? 'selected' : ''}>${L('عمود واحد', 'Unified')}</option>
            </select>
            <select id="dfGranSel" style="width:auto;min-height:34px;padding:4px 10px;font-size:12.5px">
              <option value="chars" ${diffState.granularity === 'chars' ? 'selected' : ''}>${L('أحرف', 'Characters')}</option>
              <option value="words" ${diffState.granularity === 'words' ? 'selected' : ''}>${L('كلمات', 'Words')}</option>
              <option value="lines" ${diffState.granularity === 'lines' ? 'selected' : ''}>${L('أسطر', 'Lines')}</option>
            </select>
            <label class="check" style="margin:0;font-size:12.5px">
              <input type="checkbox" id="dfWsChk" ${diffState.ignoreWhitespace ? 'checked' : ''} />
              <span>${L('تجاهل المسافات', 'Ignore Whitespace')}</span>
            </label>
            <label class="check" style="margin:0;font-size:12.5px">
              <input type="checkbox" id="dfCaseChk" ${diffState.ignoreCase ? 'checked' : ''} />
              <span>${L('تجاهل حالة الأحرف', 'Ignore Case')}</span>
            </label>
          </div>
          <div style="display:flex;gap:8px">
            <button type="button" id="dfSwapBtn" class="ssk-btn ssk-btn-sm">${svg('swap')}<span>${L('تبديل النصين', 'Swap')}</span></button>
            <button type="button" id="dfClearBtn" class="ssk-btn ssk-btn-sm">${tr('clear')}</button>
          </div>
        </div>

        <div class="it-two-col">
          <div class="it-field" style="margin-bottom:0">
            <label for="dfLeftIn">${L('النص الأصلي', 'Original Text')}</label>
            <textarea id="dfLeftIn" class="it-mono" rows="7">${escapeHtml(diffState.left)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:0">
            <label for="dfRightIn">${L('النص المعدّل', 'Modified Text')}</label>
            <textarea id="dfRightIn" class="it-mono" rows="7">${escapeHtml(diffState.right)}</textarea>
          </div>
        </div>
      </section>

      <section class="ssk-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:10px">
          <strong>${L('نتيجة المقارنة والفروقات', 'Diff Result')}</strong>
          <div id="dfStats" class="it-diff-stats"></div>
        </div>
        <div id="dfOutput" class="it-diff-box"></div>
      </section>
    `;

    const computeDiff = () => {
      const statsEl = document.getElementById('dfStats');
      const outEl = document.getElementById('dfOutput');
      const opts = {
        ignoreWhitespace: diffState.ignoreWhitespace,
        ignoreCase: diffState.ignoreCase
      };

      const chunks = window.Diff.diffLines(diffState.left, diffState.right, opts);
      let addedLinesCount = 0;
      let removedLinesCount = 0;
      let inlineAddUnits = 0;
      let inlineDelUnits = 0;

      if (diffState.viewMode === 'unified') {
        let lnOld = 1, lnNew = 1;
        const rows = [];

        for (let i = 0; i < chunks.length; i++) {
          const cur = chunks[i];
          const next = chunks[i + 1];

          if (cur.removed && next && next.added) {
            const remLines = splitIntoLines(cur.value);
            const addLines = splitIntoLines(next.value);
            removedLinesCount += remLines.length;
            addedLinesCount += addLines.length;
            const pairs = pairModifiedLines(remLines, addLines);

            // Group contiguous paired/removed lines then added lines per block for clean unified reading
            const pendingAdds = [];
            const flushAdds = () => {
              while (pendingAdds.length) rows.push(pendingAdds.shift());
            };

            pairs.forEach(pr => {
              if (pr.left !== undefined && pr.right !== undefined) {
                const tok = diffInlineTokens(pr.left, pr.right, diffState.granularity, opts);
                inlineAddUnits += tok.inlineAdds;
                inlineDelUnits += tok.inlineDels;
                rows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">−${lnOld++}</span><span class="it-diff-code">${tok.leftHtml}</span></div>`);
                pendingAdds.push(`<div class="it-diff-line added"><span class="it-diff-ln">+${lnNew++}</span><span class="it-diff-code">${tok.rightHtml}</span></div>`);
              } else if (pr.left !== undefined) {
                flushAdds();
                inlineDelUnits += diffState.granularity === 'chars' ? pr.left.length : 1;
                const fullDel = diffState.granularity === 'lines' ? escapeHtml(pr.left) : `<span class="it-diff-word-del">${escapeHtml(pr.left)}</span>`;
                rows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">−${lnOld++}</span><span class="it-diff-code">${fullDel}</span></div>`);
              } else if (pr.right !== undefined) {
                inlineAddUnits += diffState.granularity === 'chars' ? pr.right.length : 1;
                const fullAdd = diffState.granularity === 'lines' ? escapeHtml(pr.right) : `<span class="it-diff-word-add">${escapeHtml(pr.right)}</span>`;
                pendingAdds.push(`<div class="it-diff-line added"><span class="it-diff-ln">+${lnNew++}</span><span class="it-diff-code">${fullAdd}</span></div>`);
              }
            });
            flushAdds();
            i++;
          } else if (cur.removed) {
            const lines = splitIntoLines(cur.value);
            removedLinesCount += lines.length;
            lines.forEach(line => {
              inlineDelUnits += diffState.granularity === 'chars' ? line.length : 1;
              const html = diffState.granularity === 'lines' ? escapeHtml(line) : `<span class="it-diff-word-del">${escapeHtml(line)}</span>`;
              rows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">−${lnOld++}</span><span class="it-diff-code">${html}</span></div>`);
            });
          } else if (cur.added) {
            const lines = splitIntoLines(cur.value);
            addedLinesCount += lines.length;
            lines.forEach(line => {
              inlineAddUnits += diffState.granularity === 'chars' ? line.length : 1;
              const html = diffState.granularity === 'lines' ? escapeHtml(line) : `<span class="it-diff-word-add">${escapeHtml(line)}</span>`;
              rows.push(`<div class="it-diff-line added"><span class="it-diff-ln">+${lnNew++}</span><span class="it-diff-code">${html}</span></div>`);
            });
          } else {
            splitIntoLines(cur.value).forEach(line => {
              rows.push(`<div class="it-diff-line"><span class="it-diff-ln">${lnNew++}</span><span class="it-diff-code">${escapeHtml(line)}</span></div>`);
              lnOld++;
            });
          }
        }
        outEl.innerHTML = rows.join('');
      } else {
        // Side-by-Side Split View with Character / Word / Line precision
        const leftRows = [];
        const rightRows = [];
        let lnL = 1, lnR = 1;

        for (let i = 0; i < chunks.length; i++) {
          const cur = chunks[i];
          const next = chunks[i + 1];

          if (cur.removed && next && next.added) {
            const remLines = splitIntoLines(cur.value);
            const addLines = splitIntoLines(next.value);
            removedLinesCount += remLines.length;
            addedLinesCount += addLines.length;
            const pairs = pairModifiedLines(remLines, addLines);

            pairs.forEach(pr => {
              if (pr.left !== undefined && pr.right !== undefined) {
                const tok = diffInlineTokens(pr.left, pr.right, diffState.granularity, opts);
                inlineAddUnits += tok.inlineAdds;
                inlineDelUnits += tok.inlineDels;
                leftRows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">${lnL++}</span><span class="it-diff-code">${tok.leftHtml}</span></div>`);
                rightRows.push(`<div class="it-diff-line added"><span class="it-diff-ln">${lnR++}</span><span class="it-diff-code">${tok.rightHtml}</span></div>`);
              } else if (pr.left !== undefined) {
                inlineDelUnits += diffState.granularity === 'chars' ? pr.left.length : 1;
                const fullDel = diffState.granularity === 'lines' ? escapeHtml(pr.left) : `<span class="it-diff-word-del">${escapeHtml(pr.left)}</span>`;
                leftRows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">${lnL++}</span><span class="it-diff-code">${fullDel}</span></div>`);
                rightRows.push(`<div class="it-diff-line empty"><span class="it-diff-ln"></span><span class="it-diff-code"></span></div>`);
              } else {
                inlineAddUnits += diffState.granularity === 'chars' ? pr.right.length : 1;
                const fullAdd = diffState.granularity === 'lines' ? escapeHtml(pr.right) : `<span class="it-diff-word-add">${escapeHtml(pr.right)}</span>`;
                leftRows.push(`<div class="it-diff-line empty"><span class="it-diff-ln"></span><span class="it-diff-code"></span></div>`);
                rightRows.push(`<div class="it-diff-line added"><span class="it-diff-ln">${lnR++}</span><span class="it-diff-code">${fullAdd}</span></div>`);
              }
            });
            i++;
          } else if (cur.removed) {
            const lines = splitIntoLines(cur.value);
            removedLinesCount += lines.length;
            lines.forEach(ln => {
              inlineDelUnits += diffState.granularity === 'chars' ? ln.length : 1;
              const html = diffState.granularity === 'lines' ? escapeHtml(ln) : `<span class="it-diff-word-del">${escapeHtml(ln)}</span>`;
              leftRows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">${lnL++}</span><span class="it-diff-code">${html}</span></div>`);
              rightRows.push(`<div class="it-diff-line empty"><span class="it-diff-ln"></span><span class="it-diff-code"></span></div>`);
            });
          } else if (cur.added) {
            const lines = splitIntoLines(cur.value);
            addedLinesCount += lines.length;
            lines.forEach(ln => {
              inlineAddUnits += diffState.granularity === 'chars' ? ln.length : 1;
              const html = diffState.granularity === 'lines' ? escapeHtml(ln) : `<span class="it-diff-word-add">${escapeHtml(ln)}</span>`;
              leftRows.push(`<div class="it-diff-line empty"><span class="it-diff-ln"></span><span class="it-diff-code"></span></div>`);
              rightRows.push(`<div class="it-diff-line added"><span class="it-diff-ln">${lnR++}</span><span class="it-diff-code">${html}</span></div>`);
            });
          } else {
            splitIntoLines(cur.value).forEach(ln => {
              leftRows.push(`<div class="it-diff-line"><span class="it-diff-ln">${lnL++}</span><span class="it-diff-code">${escapeHtml(ln)}</span></div>`);
              rightRows.push(`<div class="it-diff-line"><span class="it-diff-ln">${lnR++}</span><span class="it-diff-code">${escapeHtml(ln)}</span></div>`);
            });
          }
        }

        outEl.innerHTML = `
          <div class="it-diff-split">
            <div class="it-diff-pane">${leftRows.join('')}</div>
            <div class="it-diff-pane">${rightRows.join('')}</div>
          </div>
        `;
      }

      if (addedLinesCount === 0 && removedLinesCount === 0) {
        statsEl.innerHTML = `<span class="it-ok-badge">✓ ${L('النصان متطابقان تماماً', 'Identical Texts')}</span>`;
      } else if (diffState.granularity === 'chars') {
        statsEl.innerHTML = `
          <span class="it-diff-add-pill">+${inlineAddUnits} ${L('حرف مضاف', 'chars')} (+${addedLinesCount} ${L('سطر', 'lines')})</span>
          <span class="it-diff-del-pill">−${inlineDelUnits} ${L('حرف محذوف', 'chars')} (−${removedLinesCount} ${L('سطر', 'lines')})</span>
        `;
      } else if (diffState.granularity === 'words') {
        statsEl.innerHTML = `
          <span class="it-diff-add-pill">+${inlineAddUnits} ${L('كلمة مضافة', 'words')} (+${addedLinesCount} ${L('سطر', 'lines')})</span>
          <span class="it-diff-del-pill">−${inlineDelUnits} ${L('كلمة محذوفة', 'words')} (−${removedLinesCount} ${L('سطر', 'lines')})</span>
        `;
      } else {
        statsEl.innerHTML = `
          <span class="it-diff-add-pill">+${addedLinesCount} ${L('أسطر مضافة', 'lines added')}</span>
          <span class="it-diff-del-pill">−${removedLinesCount} ${L('أسطر محذوفة', 'lines removed')}</span>
        `;
      }
    };

    document.getElementById('dfLeftIn').addEventListener('input', e => { diffState.left = e.target.value; computeDiff(); });
    document.getElementById('dfRightIn').addEventListener('input', e => { diffState.right = e.target.value; computeDiff(); });
    document.getElementById('dfViewSel').addEventListener('change', e => { diffState.viewMode = e.target.value; computeDiff(); });
    document.getElementById('dfGranSel').addEventListener('change', e => { diffState.granularity = e.target.value; computeDiff(); });
    document.getElementById('dfWsChk').addEventListener('change', e => { diffState.ignoreWhitespace = e.target.checked; computeDiff(); });
    document.getElementById('dfCaseChk').addEventListener('change', e => { diffState.ignoreCase = e.target.checked; computeDiff(); });

    document.getElementById('dfSwapBtn').addEventListener('click', () => {
      const tmp = diffState.left;
      diffState.left = diffState.right;
      diffState.right = tmp;
      document.getElementById('dfLeftIn').value = diffState.left;
      document.getElementById('dfRightIn').value = diffState.right;
      computeDiff();
    });

    document.getElementById('dfClearBtn').addEventListener('click', () => {
      diffState.left = '';
      diffState.right = '';
      document.getElementById('dfLeftIn').value = '';
      document.getElementById('dfRightIn').value = '';
      computeDiff();
    });

    computeDiff();
  });

  /* ========================================================================
     Tool 14: JSON Prettify, Format & Minifier (Unified)
     ======================================================================== */
  const jsonState = {
    input: null,
    mode: 'prettify', // 'prettify' | 'minify'
    indent: '2',      // '2' | '4' | 'tab'
    sortKeys: false
  };

  function sortJsonKeysDeep(val) {
    if (Array.isArray(val)) return val.map(sortJsonKeysDeep);
    if (val && typeof val === 'object') {
      const sorted = {};
      Object.keys(val).sort().forEach(k => {
        sorted[k] = sortJsonKeysDeep(val[k]);
      });
      return sorted;
    }
    return val;
  }

  function describeJsonSyntaxError(raw, errMsg) {
    const posMatch = String(errMsg).match(/position\s+(\d+)/i);
    if (!posMatch) return errMsg;
    const idx = parseInt(posMatch[1], 10);
    const upTo = raw.slice(0, idx);
    const lines = upTo.split('\n');
    const lineNo = lines.length;
    const colNo = lines[lines.length - 1].length + 1;
    return `${errMsg} (Line ${lineNo}, Column ${colNo})`;
  }

  ITStudio.registerTool('json-studio', container => {
    const sample = SSKPlatform.requireValue(window.IT_CFG, 'jsonSample');
    if (jsonState.input === null) jsonState.input = sample;

    container.innerHTML = `
      <section class="ssk-card" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="chip ${jsonState.mode === 'prettify' ? 'on' : ''}" data-js-mode="prettify">${L('تنسيق', 'Prettify')}</button>
            <button type="button" class="chip ${jsonState.mode === 'minify' ? 'on' : ''}" data-js-mode="minify">${L('ضغط', 'Minify')}</button>
            <select id="jsIndentSel" class="${jsonState.mode === 'minify' ? 'hidden' : ''}" style="width:auto;min-height:34px;padding:4px 10px;font-size:12.5px">
              <option value="2" ${jsonState.indent === '2' ? 'selected' : ''}>${L('مسافتين', '2 Spaces')}</option>
              <option value="4" ${jsonState.indent === '4' ? 'selected' : ''}>${L('4 مسافات', '4 Spaces')}</option>
              <option value="tab" ${jsonState.indent === 'tab' ? 'selected' : ''}>Tab</option>
            </select>
            <label class="check" style="margin:0;font-size:12.5px">
              <input type="checkbox" id="jsSortChk" ${jsonState.sortKeys ? 'checked' : ''} />
              <span>${L('ترتيب المفاتيح', 'Sort Keys')}</span>
            </label>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" id="jsSampleBtn" class="ssk-btn ssk-btn-sm">${L('مثال', 'Sample')}</button>
            <button type="button" id="jsClearBtn" class="ssk-btn ssk-btn-sm">${tr('clear')}</button>
            <button type="button" id="jsDlBtn" class="ssk-btn ssk-btn-sm">${svg('download')}<span>.json</span></button>
            <button type="button" id="jsCopyBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </div>
      </section>

      <div class="it-two-col">
        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <strong>${L('المدخل', 'Input JSON')}</strong>
            <span id="jsInStat" class="ssk-code-pill"></span>
          </div>
          <textarea id="jsInput" class="it-mono" rows="16">${escapeHtml(jsonState.input)}</textarea>
          <div id="jsErr" class="it-err-box hidden"></div>
        </section>

        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <strong>${L('المخرج', 'Output JSON')}</strong>
            <span id="jsOutStat" class="ssk-tag"></span>
          </div>
          <textarea id="jsOutput" class="it-mono" rows="16" readonly></textarea>
        </section>
      </div>
    `;

    let latestOut = '';

    const processJson = () => {
      const raw = jsonState.input;
      const errEl = document.getElementById('jsErr');
      const outEl = document.getElementById('jsOutput');
      const inStat = document.getElementById('jsInStat');
      const outStat = document.getElementById('jsOutStat');

      const inBytes = new TextEncoder().encode(raw).byteLength;
      inStat.textContent = `${inBytes} B`;
      errEl.classList.add('hidden');

      if (!raw.trim()) {
        latestOut = '';
        outEl.value = '';
        outStat.textContent = '0 B';
        return;
      }

      try {
        let parsed = JSON.parse(raw);
        if (jsonState.sortKeys) {
          parsed = sortJsonKeysDeep(parsed);
        }
        if (jsonState.mode === 'minify') {
          latestOut = JSON.stringify(parsed);
        } else {
          const space = jsonState.indent === 'tab' ? '\t' : parseInt(jsonState.indent, 10);
          latestOut = JSON.stringify(parsed, null, space);
        }
        outEl.value = latestOut;
        const outBytes = new TextEncoder().encode(latestOut).byteLength;
        const deltaPct = inBytes > 0 ? Math.round(((outBytes - inBytes) / inBytes) * 100) : 0;
        const deltaStr = deltaPct <= 0 ? `${deltaPct}%` : `+${deltaPct}%`;
        outStat.textContent = `${outBytes} B (${deltaStr})`;
      } catch (err) {
        latestOut = '';
        outEl.value = '';
        outStat.textContent = L('خطأ نحوي', 'Invalid JSON');
        errEl.textContent = describeJsonSyntaxError(raw, err.message);
        errEl.classList.remove('hidden');
      }
    };

    container.querySelectorAll('[data-js-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        jsonState.mode = btn.dataset.jsMode;
        container.querySelectorAll('[data-js-mode]').forEach(b => b.classList.toggle('on', b === btn));
        document.getElementById('jsIndentSel').classList.toggle('hidden', jsonState.mode === 'minify');
        processJson();
      });
    });

    document.getElementById('jsIndentSel').addEventListener('change', e => { jsonState.indent = e.target.value; processJson(); });
    document.getElementById('jsSortChk').addEventListener('change', e => { jsonState.sortKeys = e.target.checked; processJson(); });
    document.getElementById('jsInput').addEventListener('input', e => { jsonState.input = e.target.value; processJson(); });
    document.getElementById('jsSampleBtn').addEventListener('click', () => {
      jsonState.input = sample;
      document.getElementById('jsInput').value = sample;
      processJson();
    });
    document.getElementById('jsClearBtn').addEventListener('click', () => {
      jsonState.input = '';
      document.getElementById('jsInput').value = '';
      processJson();
    });
    document.getElementById('jsCopyBtn').addEventListener('click', () => copyText(latestOut));
    document.getElementById('jsDlBtn').addEventListener('click', () => {
      if (!latestOut) return;
      downloadBlob(new Blob([latestOut], { type: 'application/json' }), `ssk-labs-${jsonState.mode}.json`);
    });

    processJson();
  });

  /* ========================================================================
     Tool 16: XML Prettify, Format, Minify & Validator
     ======================================================================== */
  const xmlState = {
    input: null,
    mode: 'prettify',       // 'prettify' | 'minify'
    indent: '2',            // '2' | '4' | 'tab'
    collapseEmpty: true,
    stripComments: false
  };

  function escapeXmlText(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeXmlAttr(str) {
    return escapeXmlText(str).replace(/"/g, '&quot;');
  }

  function serializeXmlNode(node, depth, indentUnit, minify, collapseEmpty, stripComments) {
    const pad = minify ? '' : indentUnit.repeat(depth);
    const nl = minify ? '' : '\n';

    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.nodeValue || '';
      const trimmed = txt.trim();
      return trimmed ? escapeXmlText(trimmed) : '';
    }

    if (node.nodeType === Node.CDATA_SECTION_NODE) {
      return `${pad}<![CDATA[${node.nodeValue || ''}]]>`;
    }

    if (node.nodeType === Node.COMMENT_NODE) {
      if (stripComments) return '';
      return `${pad}<!--${node.nodeValue || ''}-->`;
    }

    if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
      return `${pad}<?${node.target}${node.data ? ' ' + node.data : ''}?>`;
    }

    if (node.nodeType === Node.DOCUMENT_TYPE_NODE) {
      const pub = node.publicId ? ` PUBLIC "${node.publicId}"` : '';
      const sys = node.systemId ? `${pub ? '' : ' SYSTEM'} "${node.systemId}"` : '';
      return `<!DOCTYPE ${node.name}${pub}${sys}>`;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return '';
    }

    const attrs = Array.from(node.attributes || [])
      .map(a => ` ${a.name}="${escapeXmlAttr(a.value)}"`)
      .join('');

    const rawChildren = Array.from(node.childNodes || []).filter(ch => {
      if (ch.nodeType === Node.TEXT_NODE) return (ch.nodeValue || '').trim().length > 0;
      if (ch.nodeType === Node.COMMENT_NODE) return !stripComments;
      return true;
    });

    if (rawChildren.length === 0) {
      return collapseEmpty
        ? `${pad}<${node.tagName}${attrs}/>`
        : `${pad}<${node.tagName}${attrs}></${node.tagName}>`;
    }

    if (rawChildren.length === 1 && rawChildren[0].nodeType === Node.TEXT_NODE) {
      const textVal = escapeXmlText((rawChildren[0].nodeValue || '').trim());
      return `${pad}<${node.tagName}${attrs}>${textVal}</${node.tagName}>`;
    }

    const innerParts = rawChildren
      .map(ch => {
        if (ch.nodeType === Node.TEXT_NODE) {
          return `${minify ? '' : indentUnit.repeat(depth + 1)}${escapeXmlText((ch.nodeValue || '').trim())}`;
        }
        return serializeXmlNode(ch, depth + 1, indentUnit, minify, collapseEmpty, stripComments);
      })
      .filter(Boolean);

    return `${pad}<${node.tagName}${attrs}>${nl}${innerParts.join(nl)}${nl}${pad}</${node.tagName}>`;
  }

  function formatXmlDocument(raw, opts) {
    const trimmed = raw.trim();
    const prologMatch = trimmed.match(/^<\?xml\s+[\s\S]*?\?>/i);
    const prolog = prologMatch ? prologMatch[0] : '';

    const doc = new DOMParser().parseFromString(trimmed, 'application/xml');
    const parseErr = doc.querySelector('parsererror');
    if (parseErr) {
      const msg = (parseErr.textContent || 'Invalid XML syntax').replace(/\s+/g, ' ').trim();
      throw new Error(msg);
    }

    const indentUnit = opts.indent === 'tab' ? '\t' : ' '.repeat(parseInt(opts.indent, 10) || 2);
    const minify = opts.mode === 'minify';
    const nl = minify ? '' : '\n';

    const topParts = [];
    if (prolog) topParts.push(prolog);

    Array.from(doc.childNodes).forEach(node => {
      const out = serializeXmlNode(node, 0, indentUnit, minify, opts.collapseEmpty, opts.stripComments);
      if (out) topParts.push(out);
    });

    return topParts.join(nl);
  }

  ITStudio.registerTool('xml-studio', container => {
    const sample = SSKPlatform.requireValue(window.IT_CFG, 'xmlSample');
    if (xmlState.input === null) xmlState.input = sample;

    container.innerHTML = `
      <section class="ssk-card" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="chip ${xmlState.mode === 'prettify' ? 'on' : ''}" data-xml-mode="prettify">${L('تنسيق', 'Prettify')}</button>
            <button type="button" class="chip ${xmlState.mode === 'minify' ? 'on' : ''}" data-xml-mode="minify">${L('ضغط', 'Minify')}</button>
            <select id="xmlIndentSel" class="${xmlState.mode === 'minify' ? 'hidden' : ''}" style="width:auto;min-height:34px;padding:4px 10px;font-size:12.5px">
              <option value="2" ${xmlState.indent === '2' ? 'selected' : ''}>${L('مسافتين', '2 Spaces')}</option>
              <option value="4" ${xmlState.indent === '4' ? 'selected' : ''}>${L('4 مسافات', '4 Spaces')}</option>
              <option value="tab" ${xmlState.indent === 'tab' ? 'selected' : ''}>Tab</option>
            </select>
            <label class="check" style="margin:0;font-size:12.5px">
              <input type="checkbox" id="xmlCollapseChk" ${xmlState.collapseEmpty ? 'checked' : ''} />
              <span>${L('إغلاق الوسوم الفارغة (<tag/>)', 'Self-close empty')}</span>
            </label>
            <label class="check" style="margin:0;font-size:12.5px">
              <input type="checkbox" id="xmlStripCommentsChk" ${xmlState.stripComments ? 'checked' : ''} />
              <span>${L('إزالة التعليقات', 'Strip comments')}</span>
            </label>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" id="xmlSampleBtn" class="ssk-btn ssk-btn-sm">${L('مثال', 'Sample')}</button>
            <button type="button" id="xmlClearBtn" class="ssk-btn ssk-btn-sm">${tr('clear')}</button>
            <button type="button" id="xmlDlBtn" class="ssk-btn ssk-btn-sm">${svg('download')}<span>.xml</span></button>
            <button type="button" id="xmlCopyBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </div>
      </section>

      <div class="it-two-col">
        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <strong>${L('المدخل', 'Input XML')}</strong>
            <span id="xmlInStat" class="ssk-code-pill"></span>
          </div>
          <textarea id="xmlInput" class="it-mono" rows="16">${escapeHtml(xmlState.input)}</textarea>
          <div id="xmlErr" class="it-err-box hidden"></div>
        </section>

        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <strong>${L('المخرج', 'Output XML')}</strong>
            <span id="xmlOutStat" class="ssk-tag"></span>
          </div>
          <textarea id="xmlOutput" class="it-mono" rows="16" readonly></textarea>
        </section>
      </div>
    `;

    let latestOut = '';

    const processXml = () => {
      const raw = xmlState.input;
      const errEl = document.getElementById('xmlErr');
      const outEl = document.getElementById('xmlOutput');
      const inStat = document.getElementById('xmlInStat');
      const outStat = document.getElementById('xmlOutStat');

      const inBytes = new TextEncoder().encode(raw).byteLength;
      inStat.textContent = `${inBytes} B`;
      errEl.classList.add('hidden');

      if (!raw.trim()) {
        latestOut = '';
        outEl.value = '';
        outStat.textContent = '0 B';
        return;
      }

      try {
        latestOut = formatXmlDocument(raw, xmlState);
        outEl.value = latestOut;
        const outBytes = new TextEncoder().encode(latestOut).byteLength;
        const deltaPct = inBytes > 0 ? Math.round(((outBytes - inBytes) / inBytes) * 100) : 0;
        const deltaStr = deltaPct <= 0 ? `${deltaPct}%` : `+${deltaPct}%`;
        outStat.textContent = `${outBytes} B (${deltaStr})`;
      } catch (err) {
        latestOut = '';
        outEl.value = '';
        outStat.textContent = L('خطأ نحوي', 'Invalid XML');
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    };

    container.querySelectorAll('[data-xml-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        xmlState.mode = btn.dataset.xmlMode;
        container.querySelectorAll('[data-xml-mode]').forEach(b => b.classList.toggle('on', b === btn));
        document.getElementById('xmlIndentSel').classList.toggle('hidden', xmlState.mode === 'minify');
        processXml();
      });
    });

    document.getElementById('xmlIndentSel').addEventListener('change', e => { xmlState.indent = e.target.value; processXml(); });
    document.getElementById('xmlCollapseChk').addEventListener('change', e => { xmlState.collapseEmpty = e.target.checked; processXml(); });
    document.getElementById('xmlStripCommentsChk').addEventListener('change', e => { xmlState.stripComments = e.target.checked; processXml(); });
    document.getElementById('xmlInput').addEventListener('input', e => { xmlState.input = e.target.value; processXml(); });
    document.getElementById('xmlSampleBtn').addEventListener('click', () => {
      xmlState.input = sample;
      document.getElementById('xmlInput').value = sample;
      processXml();
    });
    document.getElementById('xmlClearBtn').addEventListener('click', () => {
      xmlState.input = '';
      document.getElementById('xmlInput').value = '';
      processXml();
    });
    document.getElementById('xmlCopyBtn').addEventListener('click', () => copyText(latestOut));
    document.getElementById('xmlDlBtn').addEventListener('click', () => {
      if (!latestOut) return;
      downloadBlob(new Blob([latestOut], { type: 'application/xml' }), `ssk-labs-${xmlState.mode}.xml`);
    });

    processXml();
  });

  /* ========================================================================
     Tool 15: Regex Tester & Presets (Live Highlight, Groups, Replace & Cheat Sheet)
     ======================================================================== */
  const rxState = {
    presetId: null,
    pattern: null,
    flags: null,
    testText: null,
    replaceWith: '',
    replaceOpen: false,
    cheatOpen: false
  };

  ITStudio.registerTool('regex-tester', container => {
    const rCfg = SSKPlatform.requireValue(window.IT_CFG, 'regexConfig');
    const presets = SSKPlatform.requireValue(rCfg, 'presets');
    const flagDefs = SSKPlatform.requireValue(rCfg, 'flags');
    const cheatRows = SSKPlatform.requireValue(rCfg, 'cheatSheet');
    const maxMatches = SSKPlatform.requireValue(rCfg, 'maxMatches');

    if (rxState.pattern === null) {
      const defP = presets.find(p => p.id === rCfg.defaultPresetId) || presets[0];
      rxState.presetId = defP.id;
      rxState.pattern = defP.pattern;
      rxState.flags = defP.flags;
      rxState.testText = defP.sample;
    }

    const activeFlagSet = () => new Set(String(rxState.flags || '').split(''));

    const presetChipsHtml = () => presets.map(p =>
      `<button type="button" class="chip ${rxState.presetId === p.id ? 'on' : ''}" data-rx-preset="${escapeAttr(p.id)}">${escapeHtml(SSKPlatform.localize(p.label))}</button>`
    ).join('');

    const flagChipsHtml = () => {
      const cur = activeFlagSet();
      return flagDefs.map(f =>
        `<button type="button" class="chip it-rx-flag ${cur.has(f.id) ? 'on' : ''}" data-rx-flag="${f.id}" title="${escapeAttr(SSKPlatform.localize(f.desc))}">${f.id}</button>`
      ).join('');
    };

    container.innerHTML = `
      <!-- Ready Presets -->
      <section class="ssk-card" style="margin-bottom:14px">
        <div class="it-field" style="margin-bottom:12px">
          <label>${L('قوالب جاهزة (Presets)', 'Ready Presets')}</label>
          <div id="rxPresetsWrap" style="display:flex;gap:6px;flex-wrap:wrap">${presetChipsHtml()}</div>
        </div>

        <!-- Pattern + Flags Bar -->
        <div class="it-rx-bar">
          <div class="it-rx-input-wrap" dir="ltr">
            <span class="it-rx-slash">/</span>
            <input id="rxPatternIn" type="text" class="it-mono" value="${escapeAttr(rxState.pattern)}" placeholder="${escapeAttr(L('أدخل التعبير النمطي…', 'Enter regex pattern…'))}" autocomplete="off" spellcheck="false" />
            <span class="it-rx-slash">/</span>
            <span id="rxFlagsMirror" class="it-rx-flags-mirror">${escapeHtml(rxState.flags)}</span>
          </div>
          <div id="rxFlagsWrap" style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">${flagChipsHtml()}</div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span id="rxMatchBadge" class="ssk-tag"></span>
            <button type="button" id="rxCopyPatBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
            <button type="button" id="rxClearBtn" class="ssk-btn ssk-btn-sm">${tr('clear')}</button>
          </div>
        </div>
        <div id="rxErr" class="it-err-box hidden" style="margin-top:10px"></div>
      </section>

      <!-- Test Input + Highlighted Preview & Matches -->
      <div class="it-two-col" style="margin-bottom:14px;align-items:start">
        <section class="ssk-card">
          <div class="it-field" style="margin-bottom:12px">
            <label for="rxTestIn">${L('نص الاختبار (Test String)', 'Test String')}</label>
            <textarea id="rxTestIn" class="it-mono" rows="6" dir="auto" spellcheck="false">${escapeHtml(rxState.testText)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:0">
            <label>${L('معاينة المطابقات (Highlighted)', 'Highlighted Matches')}</label>
            <div id="rxPreview" class="it-rx-preview" dir="auto"></div>
          </div>
        </section>

        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">
            <strong>${L('المطابقات والمجموعات (Matches & Groups)', 'Matches & Capture Groups')}</strong>
            <button type="button" id="rxCopyAllBtn" class="ssk-btn ssk-btn-sm hidden">${svg('copy')}<span>${L('نسخ المطابقات', 'Copy Matches')}</span></button>
          </div>
          <div id="rxMatchesList" class="it-rx-matches"></div>

          <!-- Optional Collapsible Find & Replace -->
          <details id="rxReplaceDrawer" class="it-rx-details" ${rxState.replaceOpen ? 'open' : ''}>
            <summary>${L('الاستبدال (Find & Replace)', 'Find & Replace')}</summary>
            <div class="it-rx-details-body">
              <div class="it-field" style="margin-bottom:10px">
                <label for="rxRepIn">${L('نص الاستبدال (يدعم $1 و $&)', 'Replacement (supports $1, $&, $<name>)')}</label>
                <input id="rxRepIn" type="text" class="it-mono" dir="auto" value="${escapeAttr(rxState.replaceWith)}" placeholder="$1" />
              </div>
              <div class="it-field" style="margin-bottom:8px">
                <label for="rxRepOut">${L('النتيجة بعد الاستبدال', 'Replaced Output')}</label>
                <textarea id="rxRepOut" class="it-mono" rows="4" dir="auto" readonly></textarea>
              </div>
              <div style="display:flex;justify-content:flex-end">
                <button type="button" id="rxCopyRepBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
              </div>
            </div>
          </details>
        </section>
      </div>

      <!-- Optional Collapsed Quick Cheat Sheet -->
      <details id="rxCheatDrawer" class="it-rx-details it-rx-cheat-card" ${rxState.cheatOpen ? 'open' : ''}>
        <summary>${L('مرجع سريع لرموز Regex', 'Regex Quick Reference')}</summary>
        <div class="it-rx-details-body">
          <div class="it-rx-cheat-grid">
            ${cheatRows.map(c => `
              <div class="it-rx-cheat-item">
                <code dir="ltr">${escapeHtml(c.token)}</code>
                <span>${escapeHtml(SSKPlatform.localize(c))}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </details>
    `;

    let latestMatches = [];

    const evaluate = () => {
      const errEl = document.getElementById('rxErr');
      const badgeEl = document.getElementById('rxMatchBadge');
      const previewEl = document.getElementById('rxPreview');
      const listEl = document.getElementById('rxMatchesList');
      const copyAllBtn = document.getElementById('rxCopyAllBtn');
      const repOutEl = document.getElementById('rxRepOut');
      const mirrorEl = document.getElementById('rxFlagsMirror');

      if (mirrorEl) mirrorEl.textContent = rxState.flags;
      errEl.classList.add('hidden');
      latestMatches = [];

      const text = rxState.testText || '';
      if (!rxState.pattern) {
        badgeEl.textContent = L('أدخل نمطاً', 'Enter pattern');
        previewEl.textContent = text;
        listEl.innerHTML = `<div class="it-rx-empty">${L('اكتب تعبيراً نمطياً أو اختر قالباً من الأعلى.', 'Type a regex pattern or pick a preset above.')}</div>`;
        copyAllBtn.classList.add('hidden');
        if (repOutEl) repOutEl.value = text;
        return;
      }

      let regex;
      try {
        regex = new RegExp(rxState.pattern, rxState.flags);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
        badgeEl.textContent = L('خطأ في النمط', 'Invalid Regex');
        previewEl.textContent = text;
        listEl.innerHTML = '';
        copyAllBtn.classList.add('hidden');
        if (repOutEl) repOutEl.value = '';
        return;
      }

      const matches = [];
      let truncated = false;
      if (regex.global) {
        let m;
        while ((m = regex.exec(text)) !== null) {
          matches.push({
            value: m[0],
            index: m.index,
            end: m.index + m[0].length,
            groups: m.slice(1),
            named: m.groups ? { ...m.groups } : null
          });
          if (m[0].length === 0) regex.lastIndex += 1;
          if (matches.length >= maxMatches) {
            truncated = true;
            break;
          }
        }
      } else {
        const m = regex.exec(text);
        if (m) {
          matches.push({
            value: m[0],
            index: m.index,
            end: m.index + m[0].length,
            groups: m.slice(1),
            named: m.groups ? { ...m.groups } : null
          });
        }
      }

      latestMatches = matches;
      badgeEl.textContent = matches.length
        ? `${matches.length}${truncated ? '+' : ''} ${L(matches.length === 1 ? 'مطابقة' : 'مطابقات', matches.length === 1 ? 'match' : 'matches')}`
        : L('لا توجد مطابقات', 'No matches');

      // Highlighted preview
      if (!matches.length) {
        previewEl.textContent = text;
      } else {
        let html = '';
        let cursor = 0;
        matches.forEach((m, idx) => {
          if (m.index > cursor) {
            html += escapeHtml(text.slice(cursor, m.index));
          }
          const cls = idx % 2 === 0 ? 'it-rx-hl' : 'it-rx-hl it-rx-hl-alt';
          const shown = m.value.length ? escapeHtml(m.value) : '∅';
          html += `<mark class="${cls}" title="#${idx + 1} @ ${m.index}">${shown}</mark>`;
          cursor = Math.max(cursor, m.end);
        });
        if (cursor < text.length) html += escapeHtml(text.slice(cursor));
        previewEl.innerHTML = html;
      }

      // Matches & capture groups list
      if (!matches.length) {
        copyAllBtn.classList.add('hidden');
        listEl.innerHTML = `<div class="it-rx-empty">${L('لا توجد مطابقات في النص الحالي.', 'No matches found in the test string.')}</div>`;
      } else {
        copyAllBtn.classList.remove('hidden');
        listEl.innerHTML = matches.map((m, idx) => {
          const grpPills = [];
          if (m.named && Object.keys(m.named).length) {
            Object.entries(m.named).forEach(([k, v]) => {
              if (v !== undefined) grpPills.push(`<span class="ssk-code-pill" dir="ltr">${escapeHtml(k)}: ${escapeHtml(v)}</span>`);
            });
          } else if (m.groups.length) {
            m.groups.forEach((g, gi) => {
              if (g !== undefined) grpPills.push(`<span class="ssk-code-pill" dir="ltr">$${gi + 1}: ${escapeHtml(g)}</span>`);
            });
          }
          return `
            <div class="it-rx-match-row">
              <div class="it-rx-match-top">
                <span class="ssk-code-pill" dir="ltr">#${idx + 1} · @${m.index}</span>
                <code class="it-rx-match-val" dir="ltr">${escapeHtml(m.value || '(empty)')}</code>
                <button type="button" class="ssk-btn ssk-btn-sm" data-rx-copy="${escapeAttr(m.value)}">${svg('copy')}</button>
              </div>
              ${grpPills.length ? `<div class="it-rx-groups">${grpPills.join('')}</div>` : ''}
            </div>
          `;
        }).join('');
        listEl.querySelectorAll('[data-rx-copy]').forEach(btn => {
          btn.addEventListener('click', () => copyText(btn.dataset.rxCopy));
        });
      }

      // Replace output
      if (repOutEl) {
        try {
          const repRegex = new RegExp(rxState.pattern, rxState.flags);
          repOutEl.value = text.replace(repRegex, rxState.replaceWith);
        } catch (_) {
          repOutEl.value = '';
        }
      }
    };

    const syncPresetPills = () => {
      container.querySelectorAll('[data-rx-preset]').forEach(b => {
        b.classList.toggle('on', b.dataset.rxPreset === rxState.presetId);
      });
    };

    const syncFlagPills = () => {
      const cur = activeFlagSet();
      container.querySelectorAll('[data-rx-flag]').forEach(b => {
        b.classList.toggle('on', cur.has(b.dataset.rxFlag));
      });
    };

    container.querySelectorAll('[data-rx-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = presets.find(x => x.id === btn.dataset.rxPreset);
        if (!p) return;
        rxState.presetId = p.id;
        rxState.pattern = p.pattern;
        rxState.flags = p.flags;
        rxState.testText = p.sample;
        document.getElementById('rxPatternIn').value = p.pattern;
        document.getElementById('rxTestIn').value = p.sample;
        syncPresetPills();
        syncFlagPills();
        evaluate();
      });
    });

    container.querySelectorAll('[data-rx-flag]').forEach(btn => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.rxFlag;
        const cur = activeFlagSet();
        if (cur.has(f)) cur.delete(f);
        else cur.add(f);
        rxState.flags = flagDefs.map(x => x.id).filter(id => cur.has(id)).join('');
        syncFlagPills();
        evaluate();
      });
    });

    document.getElementById('rxPatternIn').addEventListener('input', e => {
      rxState.pattern = e.target.value;
      rxState.presetId = null;
      syncPresetPills();
      evaluate();
    });

    document.getElementById('rxTestIn').addEventListener('input', e => {
      rxState.testText = e.target.value;
      evaluate();
    });

    document.getElementById('rxRepIn').addEventListener('input', e => {
      rxState.replaceWith = e.target.value;
      evaluate();
    });

    document.getElementById('rxCopyPatBtn').addEventListener('click', () => {
      copyText(`/${rxState.pattern}/${rxState.flags}`);
    });

    document.getElementById('rxCopyAllBtn').addEventListener('click', () => {
      copyText(latestMatches.map(m => m.value).join('\n'));
    });

    document.getElementById('rxCopyRepBtn').addEventListener('click', () => {
      copyText(document.getElementById('rxRepOut').value);
    });

    document.getElementById('rxClearBtn').addEventListener('click', () => {
      rxState.presetId = null;
      rxState.pattern = '';
      rxState.testText = '';
      rxState.replaceWith = '';
      document.getElementById('rxPatternIn').value = '';
      document.getElementById('rxTestIn').value = '';
      document.getElementById('rxRepIn').value = '';
      syncPresetPills();
      evaluate();
    });

    document.getElementById('rxReplaceDrawer').addEventListener('toggle', e => { rxState.replaceOpen = e.target.open; });
    document.getElementById('rxCheatDrawer').addEventListener('toggle', e => { rxState.cheatOpen = e.target.open; });

    evaluate();
  });
})();
