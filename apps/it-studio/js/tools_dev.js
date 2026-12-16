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

    container.innerHTML = `
      <!-- Part A: Interactive User-Agent Parser -->
      <section class="ssk-card" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">
          <h3 style="margin:0;font-size:17px;font-weight:800">${L('محلل سلسلة User-Agent التفاعلي', 'Interactive User-Agent String Parser')}</h3>
          <div style="display:flex;gap:8px">
            <button type="button" id="uaResetBtn" class="ssk-btn ssk-btn-sm">${svg('refresh')}<span>${L('متصفحي الحالي', 'My Browser UA')}</span></button>
            <button type="button" id="uaCopyReportBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${L('نسخ التقرير كـ JSON', 'Copy JSON Report')}</span></button>
          </div>
        </div>
        <div class="it-field">
          <label for="uaInput">${L('سلسلة User-Agent (يمكنك تعديلها أو لصق أي سلسلة لفحصها)', 'User-Agent string (editable — paste any UA to inspect)')}</label>
          <textarea id="uaInput" class="it-mono" rows="2">${escapeHtml(devState.uaString)}</textarea>
        </div>
        <div id="uaParsedGrid" class="it-stat-grid"></div>
      </section>

      <!-- Part B: Screen & Viewport -->
      <div class="it-two-col" style="margin-bottom:16px">
        <section class="ssk-card">
          <h3 style="margin:0 0 12px;font-size:16.5px;font-weight:800">${L('الشاشة، الأبعاد، والعرض (Screen & Viewport)', 'Screen & Live Viewport')}</h3>
          <div id="devScreenGrid" class="it-stat-grid"></div>
        </section>

        <section class="ssk-card">
          <h3 style="margin:0 0 12px;font-size:16.5px;font-weight:800">${L('المعالج، كرت الشاشة، والقدرات (Hardware & GPU)', 'Hardware, GPU & Capabilities')}</h3>
          <div id="devHwGrid" class="it-stat-grid"></div>
        </section>
      </div>

      <!-- Part C: Network, Locale & Storage -->
      <section class="ssk-card">
        <h3 style="margin:0 0 12px;font-size:16.5px;font-weight:800">${L('الشبكة، اللغة، والتوقيت (Network, Locale & Storage)', 'Network, Locale & Storage')}</h3>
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
     Tool 13: String Diff Checker (Split & Unified + Line/Word/Char Highlight)
     ======================================================================== */
  const diffState = {
    left: '{\n  "service": "SSK Tools",\n  "status": "draft",\n  "apps": 2,\n  "theme": "teal"\n}',
    right: '{\n  "service": "SSK Labs",\n  "status": "production",\n  "apps": 3,\n  "theme": "blueprint-mono",\n  "bilingual": true\n}',
    viewMode: 'split',      // 'split' | 'unified'
    granularity: 'lines',   // 'lines' | 'words' | 'chars'
    ignoreWhitespace: false,
    ignoreCase: false
  };

  function renderWordDiffHtml(oldLine, newLine, side) {
    const parts = window.Diff.diffWordsWithSpace(oldLine, newLine);
    return parts.map(p => {
      if (p.added) {
        return side === 'right' ? `<span class="it-diff-word-add">${escapeHtml(p.value)}</span>` : '';
      }
      if (p.removed) {
        return side === 'left' ? `<span class="it-diff-word-del">${escapeHtml(p.value)}</span>` : '';
      }
      return escapeHtml(p.value);
    }).join('');
  }

  function splitIntoLines(chunkVal) {
    const clean = chunkVal.endsWith('\n') ? chunkVal.slice(0, -1) : chunkVal;
    return clean === '' && chunkVal === '' ? [] : clean.split('\n');
  }

  ITStudio.registerTool('diff-checker', async container => {
    await ITStudio.loadLib('jsDiff');

    container.innerHTML = `
      <section class="ssk-card" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select id="dfViewSel" style="width:auto;min-height:34px;padding:4px 10px;font-size:12.5px">
              <option value="split" ${diffState.viewMode === 'split' ? 'selected' : ''}>${L('عرض متجاور (Side-by-Side)', 'Split (Side-by-Side)')}</option>
              <option value="unified" ${diffState.viewMode === 'unified' ? 'selected' : ''}>${L('عرض مدمج (Unified)', 'Unified (Single Column)')}</option>
            </select>
            <select id="dfGranSel" style="width:auto;min-height:34px;padding:4px 10px;font-size:12.5px">
              <option value="lines" ${diffState.granularity === 'lines' ? 'selected' : ''}>${L('أسطر + إبراز الكلمات', 'Lines + Inline Words')}</option>
              <option value="words" ${diffState.granularity === 'words' ? 'selected' : ''}>${L('كلمات فقط (Words)', 'Words')}</option>
              <option value="chars" ${diffState.granularity === 'chars' ? 'selected' : ''}>${L('أحرف (Characters)', 'Characters')}</option>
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
            <label for="dfLeftIn">${L('النص الأصلي (Original Text)', 'Original Text')}</label>
            <textarea id="dfLeftIn" class="it-mono" rows="7">${escapeHtml(diffState.left)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:0">
            <label for="dfRightIn">${L('النص المعدّل (Modified Text)', 'Modified Text')}</label>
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

      if (diffState.granularity !== 'lines') {
        const fn = diffState.granularity === 'words' ? window.Diff.diffWords : window.Diff.diffChars;
        const parts = fn(diffState.left, diffState.right, opts);
        let adds = 0, dels = 0;
        const html = parts.map(p => {
          if (p.added) { adds++; return `<span class="it-diff-word-add">${escapeHtml(p.value)}</span>`; }
          if (p.removed) { dels++; return `<span class="it-diff-word-del">${escapeHtml(p.value)}</span>`; }
          return escapeHtml(p.value);
        }).join('');
        statsEl.innerHTML = `
          <span class="it-diff-add-pill">+${adds} ${L('إضافات', 'additions')}</span>
          <span class="it-diff-del-pill">−${dels} ${L('حذف', 'removals')}</span>
        `;
        outEl.innerHTML = `<div style="padding:12px;white-space:pre-wrap">${html}</div>`;
        return;
      }

      const chunks = window.Diff.diffLines(diffState.left, diffState.right, opts);
      let addedCount = 0;
      let removedCount = 0;

      if (diffState.viewMode === 'unified') {
        let lnOld = 1, lnNew = 1;
        const rows = [];
        chunks.forEach(ch => {
          const lines = splitIntoLines(ch.value);
          lines.forEach(line => {
            if (ch.added) {
              addedCount++;
              rows.push(`<div class="it-diff-line added"><span class="it-diff-ln">+${lnNew++}</span><span class="it-diff-code">${escapeHtml(line)}</span></div>`);
            } else if (ch.removed) {
              removedCount++;
              rows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">−${lnOld++}</span><span class="it-diff-code">${escapeHtml(line)}</span></div>`);
            } else {
              rows.push(`<div class="it-diff-line"><span class="it-diff-ln">${lnNew++}</span><span class="it-diff-code">${escapeHtml(line)}</span></div>`);
              lnOld++;
            }
          });
        });
        outEl.innerHTML = rows.join('');
      } else {
        // Side-by-side Split View with inline word diffing on adjacent removed+added blocks
        const leftRows = [];
        const rightRows = [];
        let lnL = 1, lnR = 1;

        for (let i = 0; i < chunks.length; i++) {
          const cur = chunks[i];
          const next = chunks[i + 1];

          if (cur.removed && next && next.added) {
            const remLines = splitIntoLines(cur.value);
            const addLines = splitIntoLines(next.value);
            removedCount += remLines.length;
            addedCount += addLines.length;
            const maxLen = Math.max(remLines.length, addLines.length);

            for (let k = 0; k < maxLen; k++) {
              const lLine = remLines[k];
              const rLine = addLines[k];
              if (lLine !== undefined && rLine !== undefined) {
                leftRows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">${lnL++}</span><span class="it-diff-code">${renderWordDiffHtml(lLine, rLine, 'left')}</span></div>`);
                rightRows.push(`<div class="it-diff-line added"><span class="it-diff-ln">${lnR++}</span><span class="it-diff-code">${renderWordDiffHtml(lLine, rLine, 'right')}</span></div>`);
              } else if (lLine !== undefined) {
                leftRows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">${lnL++}</span><span class="it-diff-code">${escapeHtml(lLine)}</span></div>`);
                rightRows.push(`<div class="it-diff-line empty"><span class="it-diff-ln"></span><span class="it-diff-code"></span></div>`);
              } else {
                leftRows.push(`<div class="it-diff-line empty"><span class="it-diff-ln"></span><span class="it-diff-code"></span></div>`);
                rightRows.push(`<div class="it-diff-line added"><span class="it-diff-ln">${lnR++}</span><span class="it-diff-code">${escapeHtml(rLine)}</span></div>`);
              }
            }
            i++; // consumed next
          } else if (cur.removed) {
            const lines = splitIntoLines(cur.value);
            removedCount += lines.length;
            lines.forEach(ln => {
              leftRows.push(`<div class="it-diff-line removed"><span class="it-diff-ln">${lnL++}</span><span class="it-diff-code">${escapeHtml(ln)}</span></div>`);
              rightRows.push(`<div class="it-diff-line empty"><span class="it-diff-ln"></span><span class="it-diff-code"></span></div>`);
            });
          } else if (cur.added) {
            const lines = splitIntoLines(cur.value);
            addedCount += lines.length;
            lines.forEach(ln => {
              leftRows.push(`<div class="it-diff-line empty"><span class="it-diff-ln"></span><span class="it-diff-code"></span></div>`);
              rightRows.push(`<div class="it-diff-line added"><span class="it-diff-ln">${lnR++}</span><span class="it-diff-code">${escapeHtml(ln)}</span></div>`);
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

      if (addedCount === 0 && removedCount === 0) {
        statsEl.innerHTML = `<span class="it-ok-badge">✓ ${L('النصان متطابقان تماماً', 'Identical Texts')}</span>`;
      } else {
        statsEl.innerHTML = `
          <span class="it-diff-add-pill">+${addedCount} ${L('أسطر مضافة', 'added')}</span>
          <span class="it-diff-del-pill">−${removedCount} ${L('أسطر محذوفة', 'removed')}</span>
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
            <button type="button" class="chip ${jsonState.mode === 'prettify' ? 'on' : ''}" data-js-mode="prettify">${L('تنسيق وترتيب (Prettify)', 'Prettify / Format')}</button>
            <button type="button" class="chip ${jsonState.mode === 'minify' ? 'on' : ''}" data-js-mode="minify">${L('ضغط الحجم (Minify)', 'Minify (1-Line)')}</button>
            <select id="jsIndentSel" class="${jsonState.mode === 'minify' ? 'hidden' : ''}" style="width:auto;min-height:34px;padding:4px 10px;font-size:12.5px">
              <option value="2" ${jsonState.indent === '2' ? 'selected' : ''}>${L('مسافتين (2 Spaces)', '2 Spaces')}</option>
              <option value="4" ${jsonState.indent === '4' ? 'selected' : ''}>${L('4 مسافات (4 Spaces)', '4 Spaces')}</option>
              <option value="tab" ${jsonState.indent === 'tab' ? 'selected' : ''}>Tab</option>
            </select>
            <label class="check" style="margin:0;font-size:12.5px">
              <input type="checkbox" id="jsSortChk" ${jsonState.sortKeys ? 'checked' : ''} />
              <span>${L('ترتيب المفاتيح أبجدياً (Sort Keys)', 'Sort Keys A→Z')}</span>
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
            <strong>${L('مدخل JSON الخام (Raw JSON)', 'Your Raw JSON')}</strong>
            <span id="jsInStat" class="ssk-code-pill"></span>
          </div>
          <textarea id="jsInput" class="it-mono" rows="16">${escapeHtml(jsonState.input)}</textarea>
          <div id="jsErr" class="it-err-box hidden"></div>
        </section>

        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <strong>${L('مخرج JSON المنسّق / المضغوط', 'Formatted / Minified Output')}</strong>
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
})();
