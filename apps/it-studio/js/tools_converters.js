/* ==========================================================================
   IT Studio — Converters & Web Formatting Utilities
   Tools: 6. Date Converter | 7. Base64 (String + File) | 8. Text <-> Unicode
          9. URL Encoder/Decoder | 10. Escape HTML Entities
   ========================================================================== */

(function () {
  'use strict';

  const { L, tr, svg, escapeHtml, escapeAttr, copyText, downloadBlob } = ITStudio;

  /* ========================================================================
     Tool 6: Date-Time Converter
     ======================================================================== */
  const dateState = {
    input: new Date().toISOString(),
    format: 'auto'
  };

  function parseFlexibleDate(raw, fmt) {
    const str = String(raw || '').trim();
    if (!str) return null;

    if (fmt === 'unixSec') {
      const n = Number(str);
      return isFinite(n) ? new Date(n * 1000) : null;
    }
    if (fmt === 'unixMs') {
      const n = Number(str);
      return isFinite(n) ? new Date(n) : null;
    }
    if (fmt === 'objectId') {
      if (!/^[0-9a-fA-F]{8,24}$/.test(str)) return null;
      return new Date(parseInt(str.slice(0, 8), 16) * 1000);
    }
    if (fmt === 'excel') {
      const n = Number(str);
      return isFinite(n) ? new Date((n - 25569) * 86400000) : null;
    }
    if (fmt === 'auto') {
      if (/^-?\d+(\.\d+)?$/.test(str)) {
        const num = Number(str);
        // Heuristic: 10 digits or less -> Unix seconds; 11+ digits -> milliseconds
        return new Date(Math.abs(num) < 1e11 ? num * 1000 : num);
      }
      if (/^[0-9a-fA-F]{24}$/.test(str)) {
        return new Date(parseInt(str.slice(0, 8), 16) * 1000);
      }
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function formatIso9075(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function formatRfc3339(d) {
    const off = -d.getTimezoneOffset();
    const sign = off >= 0 ? '+' : '-';
    const hh = pad2(Math.floor(Math.abs(off) / 60));
    const mm = pad2(Math.abs(off) % 60);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}${sign}${hh}:${mm}`;
  }

  function formatRelative(d, lang) {
    const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
    const abs = Math.abs(diffSec);
    const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    if (abs < 60) return rtf.format(diffSec, 'second');
    if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
    if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
    if (abs < 2592000) return rtf.format(Math.round(diffSec / 86400), 'day');
    if (abs < 31536000) return rtf.format(Math.round(diffSec / 2592000), 'month');
    return rtf.format(Math.round(diffSec / 31536000), 'year');
  }

  ITStudio.registerTool('date-converter', container => {
    const formats = SSKPlatform.requireValue(window.IT_CFG, 'dateFormats');
    const optsHtml = formats.map(f =>
      `<option value="${f.value}" ${f.value === dateState.format ? 'selected' : ''}>${escapeHtml(SSKPlatform.localize(f.label))}</option>`
    ).join('');

    container.innerHTML = `
      <section class="ssk-card" style="margin-bottom:16px">
        <div class="it-three-col" style="align-items:end">
          <div class="it-field" style="margin-bottom:0;grid-column:span 2">
            <label for="dtInput">${L('أدخل التاريخ أو الطابع الزمني', 'Put your date string or timestamp here')}</label>
            <div style="display:flex;gap:8px">
              <input id="dtInput" type="text" class="it-mono" value="${escapeAttr(dateState.input)}" />
              <button type="button" id="dtNowBtn" class="ssk-btn ssk-btn-pri">${L('الآن (Now)', 'Now')}</button>
            </div>
          </div>
          <div class="it-field" style="margin-bottom:0">
            <label for="dtFmt">${L('صيغة المدخل', 'Input format')}</label>
            <select id="dtFmt">${optsHtml}</select>
          </div>
        </div>
        <div id="dtErr" class="it-err-box hidden"></div>
      </section>
      <section class="ssk-card">
        <div id="dtRows" class="it-kv-list"></div>
      </section>
    `;

    const update = () => {
      const errEl = document.getElementById('dtErr');
      const rowsEl = document.getElementById('dtRows');
      const d = parseFlexibleDate(dateState.input, dateState.format);
      if (!d || isNaN(d.getTime())) {
        errEl.textContent = L('تاريخ أو طابع زمني غير صالح لهذه الصيغة', 'Invalid date or timestamp for selected format');
        errEl.classList.remove('hidden');
        rowsEl.innerHTML = '';
        return;
      }
      errEl.classList.add('hidden');

      const ms = d.getTime();
      const unixSec = Math.floor(ms / 1000);
      const mongoHex = (unixSec >= 0 ? unixSec : 0).toString(16).padStart(8, '0') + '0000000000000000';
      const excelSerial = (ms / 86400000 + 25569).toFixed(5);
      const lang = SSKPlatform.getLang();
      let hijri = '';
      try {
        hijri = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-islamic' : 'en-US-u-ca-islamic', { dateStyle: 'full' }).format(d);
      } catch (_) {
        hijri = d.toLocaleDateString();
      }

      const items = [
        ['JS Locale', d.toString()],
        ['ISO 8601', d.toISOString()],
        ['ISO 9075', formatIso9075(d)],
        ['RFC 3339', formatRfc3339(d)],
        ['RFC 7231', d.toUTCString()],
        ['Unix (sec)', String(unixSec)],
        ['Timestamp (ms)', String(ms)],
        ['UTC', d.toUTCString()],
        ['Mongo ObjectID', mongoHex],
        ['Excel Date/Time', excelSerial],
        [L('التاريخ الهجري', 'Islamic (Hijri)'), hijri],
        [L('الوقت النسبي', 'Relative Time'), formatRelative(d, lang)]
      ];

      rowsEl.innerHTML = items.map(([lbl, val]) => `
        <div class="it-kv-row">
          <span class="it-kv-lbl">${escapeHtml(lbl)}</span>
          <div class="it-kv-val">${escapeHtml(val)}</div>
          <button type="button" class="ssk-btn ssk-btn-sm" data-dt-copy="${escapeAttr(val)}">${svg('copy')}<span>${tr('copy')}</span></button>
        </div>
      `).join('');

      rowsEl.querySelectorAll('[data-dt-copy]').forEach(b => {
        b.addEventListener('click', () => copyText(b.dataset.dtCopy));
      });
    };

    document.getElementById('dtInput').addEventListener('input', e => { dateState.input = e.target.value; update(); });
    document.getElementById('dtFmt').addEventListener('change', e => { dateState.format = e.target.value; update(); });
    document.getElementById('dtNowBtn').addEventListener('click', () => {
      dateState.input = new Date().toISOString();
      dateState.format = 'auto';
      document.getElementById('dtInput').value = dateState.input;
      document.getElementById('dtFmt').value = 'auto';
      update();
    });

    update();
  });

  /* ========================================================================
     Tool 7: Base64 String & File Converter (Both in One Unified Page)
     ======================================================================== */
  function utf8ToBase64(str, urlSafe) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    let b64 = btoa(bin);
    if (urlSafe) b64 = b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return b64;
  }

  function base64ToUtf8(b64Str) {
    const clean = b64Str.trim().replace(/-/g, '+').replace(/_/g, '/');
    const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  const b64State = {
    strIn: 'SSK Labs — مختبر صالح سعيد الكثيري',
    strUrlSafe: false,
    b64In: '',
    fileName: '',
    fileMime: '',
    fileDataUri: '',
    fileRawB64: '',
    decodeB64In: '',
    decodeFileName: 'decoded-file.png'
  };

  ITStudio.registerTool('base64-converter', container => {
    if (!b64State.b64In) b64State.b64In = utf8ToBase64(b64State.strIn, false);

    container.innerHTML = `
      <!-- Part 1: String <-> Base64 -->
      <div class="it-two-col" style="margin-bottom:18px">
        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap">
            <h3 style="margin:0;font-size:16.5px;font-weight:800">${L('نص إلى Base64 (String → Base64)', 'String to Base64')}</h3>
            <label class="check" style="margin:0;font-size:12px">
              <input type="checkbox" id="b64UrlSafeChk" ${b64State.strUrlSafe ? 'checked' : ''} />
              <span>URL-Safe</span>
            </label>
          </div>
          <div class="it-field">
            <label for="b64StrIn">${L('النص المراد ترميزه', 'String to encode')}</label>
            <textarea id="b64StrIn" rows="3" dir="auto">${escapeHtml(b64State.strIn)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="b64StrOut">${L('مخرج Base64', 'Base64 of string')}</label>
            <textarea id="b64StrOut" class="it-mono" rows="3" readonly></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="b64CopyEncStr" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>

        <section class="ssk-card">
          <h3 style="margin:0 0 10px;font-size:16.5px;font-weight:800">${L('Base64 إلى نص (Base64 → String)', 'Base64 to String')}</h3>
          <div class="it-field">
            <label for="b64DecIn">${L('سلسلة Base64 المراد فكها', 'Base64 string to decode')}</label>
            <textarea id="b64DecIn" class="it-mono" rows="3">${escapeHtml(b64State.b64In)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="b64DecOut">${L('النص المفكوك (UTF-8)', 'Decoded UTF-8 string')}</label>
            <textarea id="b64DecOut" rows="3" dir="auto" readonly></textarea>
            <div id="b64DecErr" class="it-err-box hidden"></div>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="b64CopyDecStr" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>
      </div>

      <!-- Part 2: File <-> Base64 -->
      <div class="it-two-col">
        <section class="ssk-card">
          <h3 style="margin:0 0 10px;font-size:16.5px;font-weight:800">${L('ملف إلى Base64 (File → Base64)', 'File to Base64')}</h3>
          <div class="qr-logo-drop" id="b64FileDrop" tabindex="0" style="margin-bottom:12px">
            ${svg('upload')}
            <div style="font-size:13px;font-weight:800">${L('اسحب أي ملف أو صورة هنا أو انقر للاختيار', 'Drag & drop any file here, or click to select')}</div>
            <input type="file" id="b64FileInput" class="hidden" />
          </div>
          <div id="b64FileMeta" class="${b64State.fileName ? '' : 'hidden'}" style="margin-bottom:8px">
            <span class="ssk-tag">${escapeHtml(b64State.fileName)} (${escapeHtml(b64State.fileMime)})</span>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="b64FileUriOut">${L('رابط البيانات الكامل (Data URI)', 'Data URI (data:mime;base64,...)')}</label>
            <textarea id="b64FileUriOut" class="it-mono" rows="3" readonly>${escapeHtml(b64State.fileDataUri)}</textarea>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
            <button type="button" id="b64CopyRawFileBtn" class="ssk-btn ssk-btn-sm">${svg('copy')}<span>${L('نسخ Base64 الخام', 'Copy Raw Base64')}</span></button>
            <button type="button" id="b64CopyUriFileBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${L('نسخ Data URI', 'Copy Data URI')}</span></button>
          </div>
        </section>

        <section class="ssk-card">
          <h3 style="margin:0 0 10px;font-size:16.5px;font-weight:800">${L('Base64 إلى ملف (Base64 → File)', 'Base64 to File')}</h3>
          <div class="it-field">
            <label for="b64ToFileName">${L('اسم الملف المخرج', 'Output file name')}</label>
            <input id="b64ToFileName" type="text" class="it-mono" value="${escapeAttr(b64State.decodeFileName)}" />
          </div>
          <div class="it-field">
            <label for="b64ToFileIn">${L('الصق Base64 الخام أو Data URI', 'Paste raw Base64 or Data URI')}</label>
            <textarea id="b64ToFileIn" class="it-mono" rows="4">${escapeHtml(b64State.decodeB64In)}</textarea>
            <div id="b64ToFileErr" class="it-err-box hidden"></div>
          </div>
          <div id="b64ToFilePreview" style="text-align:center;margin-bottom:10px"></div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="b64DlFileBtn" class="ssk-btn ssk-btn-pri">${svg('download')}<span>${L('تنزيل الملف المفكوك', 'Download Decoded File')}</span></button>
          </div>
        </section>
      </div>
    `;

    const updateStrEnc = () => {
      document.getElementById('b64StrOut').value = utf8ToBase64(b64State.strIn, b64State.strUrlSafe);
    };

    const updateStrDec = () => {
      const errEl = document.getElementById('b64DecErr');
      const outEl = document.getElementById('b64DecOut');
      errEl.classList.add('hidden');
      if (!b64State.b64In.trim()) {
        outEl.value = '';
        return;
      }
      try {
        outEl.value = base64ToUtf8(b64State.b64In);
      } catch (_) {
        outEl.value = '';
        errEl.textContent = L('سلسلة Base64 غير صالحة', 'Invalid Base64 string');
        errEl.classList.remove('hidden');
      }
    };

    const parseB64ToBlob = raw => {
      const trimmed = raw.trim();
      if (!trimmed) return null;
      let mime = 'application/octet-stream';
      let b64Part = trimmed;
      const m = trimmed.match(/^data:([^;]+);base64,([\s\S]+)$/i);
      if (m) {
        mime = m[1];
        b64Part = m[2];
      }
      const clean = b64Part.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
      const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
      const bin = atob(padded);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return { blob: new Blob([u8], { type: mime }), mime };
    };

    const updateFilePreview = () => {
      const prevEl = document.getElementById('b64ToFilePreview');
      const errEl = document.getElementById('b64ToFileErr');
      prevEl.innerHTML = '';
      errEl.classList.add('hidden');
      if (!b64State.decodeB64In.trim()) return;
      try {
        const res = parseB64ToBlob(b64State.decodeB64In);
        if (res && res.mime.startsWith('image/')) {
          const url = URL.createObjectURL(res.blob);
          prevEl.innerHTML = `<img src="${url}" alt="Preview" style="max-width:100%;max-height:160px;border:var(--bw) solid var(--border);border-radius:var(--r)" />`;
        }
      } catch (_) {
        errEl.textContent = L('تعذر قراءة بيانات Base64 للملف', 'Invalid Base64 file payload');
        errEl.classList.remove('hidden');
      }
    };

    document.getElementById('b64StrIn').addEventListener('input', e => { b64State.strIn = e.target.value; updateStrEnc(); });
    document.getElementById('b64UrlSafeChk').addEventListener('change', e => { b64State.strUrlSafe = e.target.checked; updateStrEnc(); });
    document.getElementById('b64DecIn').addEventListener('input', e => { b64State.b64In = e.target.value; updateStrDec(); });

    document.getElementById('b64CopyEncStr').addEventListener('click', () => copyText(document.getElementById('b64StrOut').value));
    document.getElementById('b64CopyDecStr').addEventListener('click', () => copyText(document.getElementById('b64DecOut').value));

    const handleFileUpload = file => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = e => {
        const uri = e.target.result;
        b64State.fileName = file.name;
        b64State.fileMime = file.type || 'application/octet-stream';
        b64State.fileDataUri = uri;
        b64State.fileRawB64 = uri.split(',')[1] || '';
        document.getElementById('b64FileUriOut').value = uri;
        const metaEl = document.getElementById('b64FileMeta');
        metaEl.innerHTML = `<span class="ssk-tag">${escapeHtml(b64State.fileName)} (${escapeHtml(b64State.fileMime)})</span>`;
        metaEl.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    };

    const dropEl = document.getElementById('b64FileDrop');
    const fileIn = document.getElementById('b64FileInput');
    dropEl.addEventListener('click', () => fileIn.click());
    fileIn.addEventListener('change', e => handleFileUpload(e.target.files[0]));
    dropEl.addEventListener('dragover', e => { e.preventDefault(); dropEl.classList.add('over'); });
    dropEl.addEventListener('dragleave', () => dropEl.classList.remove('over'));
    dropEl.addEventListener('drop', e => {
      e.preventDefault();
      dropEl.classList.remove('over');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFileUpload(e.dataTransfer.files[0]);
    });

    document.getElementById('b64CopyRawFileBtn').addEventListener('click', () => copyText(b64State.fileRawB64));
    document.getElementById('b64CopyUriFileBtn').addEventListener('click', () => copyText(b64State.fileDataUri));

    document.getElementById('b64ToFileName').addEventListener('input', e => { b64State.decodeFileName = e.target.value; });
    document.getElementById('b64ToFileIn').addEventListener('input', e => { b64State.decodeB64In = e.target.value; updateFilePreview(); });
    document.getElementById('b64DlFileBtn').addEventListener('click', () => {
      try {
        const res = parseB64ToBlob(b64State.decodeB64In);
        if (!res) return;
        downloadBlob(res.blob, b64State.decodeFileName || 'decoded.bin');
      } catch (_) {
        SSKPlatform.toast(L('بيانات Base64 غير صالحة', 'Invalid Base64 data'), 'error');
      }
    });

    updateStrEnc();
    updateStrDec();
    updateFilePreview();
  });

  /* ========================================================================
     Tool 8: Text to Unicode & Unicode to Text
     ======================================================================== */
  const uniState = {
    textIn: 'مختبر SSK 🚀',
    notation: 'htmlDec', // 'htmlDec' | 'htmlHex' | 'jsEscape' | 'codePoint'
    uniIn: '&#1605;&#1582;&#1578;&#1576;&#1585;&#32;&#83;&#83;&#75;'
  };

  function encodeTextToUnicode(str, notation) {
    return Array.from(str).map(ch => {
      const cp = ch.codePointAt(0);
      if (notation === 'htmlDec') return `&#${cp};`;
      if (notation === 'htmlHex') return `&#x${cp.toString(16)};`;
      if (notation === 'codePoint') return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
      // jsEscape
      if (cp <= 0xffff) return `\\u${cp.toString(16).padStart(4, '0')}`;
      return `\\u{${cp.toString(16)}}`;
    }).join(notation === 'codePoint' ? ' ' : '');
  }

  function decodeUnicodeToText(str) {
    return String(str)
      .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
      .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\bU\+([0-9a-fA-F]{4,6})\s*/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
  }

  ITStudio.registerTool('text-to-unicode', container => {
    container.innerHTML = `
      <div class="it-two-col">
        <section class="ssk-card">
          <h3 style="margin:0 0 10px;font-size:16.5px;font-weight:800">${L('نص إلى Unicode (Text → Unicode)', 'Text to Unicode')}</h3>
          <div class="it-field">
            <label for="uniTextIn">${L('أدخل النص لتحويله إلى Unicode', 'Enter text to convert to Unicode')}</label>
            <textarea id="uniTextIn" rows="3" dir="auto">${escapeHtml(uniState.textIn)}</textarea>
          </div>
          <div class="it-field">
            <label for="uniFmtSel">${L('نمط تمثيل Unicode', 'Unicode notation format')}</label>
            <select id="uniFmtSel">
              <option value="htmlDec" ${uniState.notation === 'htmlDec' ? 'selected' : ''}>HTML Decimal (&amp;#1605;)</option>
              <option value="htmlHex" ${uniState.notation === 'htmlHex' ? 'selected' : ''}>HTML Hex (&amp;#x645;)</option>
              <option value="jsEscape" ${uniState.notation === 'jsEscape' ? 'selected' : ''}>JS / JSON Escape (\\u0645)</option>
              <option value="codePoint" ${uniState.notation === 'codePoint' ? 'selected' : ''}>Code Points (U+0645)</option>
            </select>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="uniEncOut">${L('مخرج Unicode', 'Unicode from your text')}</label>
            <textarea id="uniEncOut" class="it-mono" rows="3" readonly></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="uniCopyEncBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>

        <section class="ssk-card">
          <h3 style="margin:0 0 10px;font-size:16.5px;font-weight:800">${L('Unicode إلى نص (Unicode → Text)', 'Unicode to Text')}</h3>
          <div class="it-field">
            <label for="uniDecIn">${L('أدخل رموز Unicode (&amp;#...; أو \\uXXXX أو U+XXXX)', 'Enter Unicode entities or escapes to convert to text')}</label>
            <textarea id="uniDecIn" class="it-mono" rows="4">${escapeHtml(uniState.uniIn)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="uniDecOut">${L('النص المستخرج', 'Text from your Unicode')}</label>
            <textarea id="uniDecOut" rows="3" dir="auto" readonly></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="uniCopyDecBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>
      </div>
    `;

    const runEnc = () => {
      document.getElementById('uniEncOut').value = encodeTextToUnicode(uniState.textIn, uniState.notation);
    };
    const runDec = () => {
      try {
        document.getElementById('uniDecOut').value = decodeUnicodeToText(uniState.uniIn);
      } catch (_) {
        document.getElementById('uniDecOut').value = '';
      }
    };

    document.getElementById('uniTextIn').addEventListener('input', e => { uniState.textIn = e.target.value; runEnc(); });
    document.getElementById('uniFmtSel').addEventListener('change', e => { uniState.notation = e.target.value; runEnc(); });
    document.getElementById('uniDecIn').addEventListener('input', e => { uniState.uniIn = e.target.value; runDec(); });
    document.getElementById('uniCopyEncBtn').addEventListener('click', () => copyText(document.getElementById('uniEncOut').value));
    document.getElementById('uniCopyDecBtn').addEventListener('click', () => copyText(document.getElementById('uniDecOut').value));

    runEnc();
    runDec();
  });

  /* ========================================================================
     Tool 9: URL Encoder / Decoder + Query Parameter Inspector
     ======================================================================== */
  const urlState = {
    encIn: 'https://ssklabs.dev/search?q=صالح الكثيري&lang=ar',
    mode: 'component', // 'component' | 'uri'
    decIn: 'https%3A%2F%2Fssklabs.dev%2Fsearch%3Fq%3D%D8%B5%D8%A7%D9%84%D8%AD%20%D8%A7%D9%84%D9%83%D8%AB%D9%8A%D8%B1%D9%8A%26lang%3Dar'
  };

  ITStudio.registerTool('url-encoder', container => {
    container.innerHTML = `
      <div class="it-two-col" style="margin-bottom:16px">
        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap">
            <h3 style="margin:0;font-size:16.5px;font-weight:800">${L('ترميز URL (Encode)', 'Encode')}</h3>
            <select id="urlModeSel" style="width:auto;min-height:32px;padding:3px 8px;font-size:12px">
              <option value="component" ${urlState.mode === 'component' ? 'selected' : ''}>encodeURIComponent</option>
              <option value="uri" ${urlState.mode === 'uri' ? 'selected' : ''}>encodeURI (Full URL)</option>
            </select>
          </div>
          <div class="it-field">
            <label for="urlEncIn">${L('النص المراد ترميزه', 'Your string')}</label>
            <textarea id="urlEncIn" rows="3" dir="auto">${escapeHtml(urlState.encIn)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="urlEncOut">${L('النص المرمز بصيغة URL', 'Your string encoded')}</label>
            <textarea id="urlEncOut" class="it-mono" rows="3" readonly></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="urlCopyEncBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>

        <section class="ssk-card">
          <h3 style="margin:0 0 10px;font-size:16.5px;font-weight:800">${L('فك ترميز URL (Decode)', 'Decode')}</h3>
          <div class="it-field">
            <label for="urlDecIn">${L('السلسلة المرمزة المراد فكها', 'Your encoded string')}</label>
            <textarea id="urlDecIn" class="it-mono" rows="3">${escapeHtml(urlState.decIn)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="urlDecOut">${L('النص بعد فك الترميز', 'Your string decoded')}</label>
            <textarea id="urlDecOut" rows="3" dir="auto" readonly></textarea>
            <div id="urlDecErr" class="it-err-box hidden"></div>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="urlCopyDecBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>
      </div>

      <section id="urlParsedCard" class="ssk-card hidden">
        <h4 style="margin:0 0 10px;font-size:15px;font-weight:800">${L('تحليل مكونات ومعاملات الرابط (Parsed URL & Query Params)', 'Parsed URL & Query Parameters')}</h4>
        <div id="urlParsedRows" class="it-kv-list"></div>
      </section>
    `;

    const inspectUrl = candidate => {
      const card = document.getElementById('urlParsedCard');
      const rowsEl = document.getElementById('urlParsedRows');
      try {
        const u = new URL(candidate.trim());
        const entries = [
          ['Protocol', u.protocol],
          ['Host', u.host],
          ['Pathname', u.pathname]
        ];
        if (u.hash) entries.push(['Hash', u.hash]);
        u.searchParams.forEach((v, k) => entries.push([`?${k}`, v]));
        card.classList.remove('hidden');
        rowsEl.innerHTML = entries.map(([k, v]) => `
          <div class="it-kv-row">
            <span class="it-kv-lbl">${escapeHtml(k)}</span>
            <div class="it-kv-val">${escapeHtml(v)}</div>
            <button type="button" class="ssk-btn ssk-btn-sm" data-url-p="${escapeAttr(v)}">${svg('copy')}</button>
          </div>
        `).join('');
        rowsEl.querySelectorAll('[data-url-p]').forEach(b => b.addEventListener('click', () => copyText(b.dataset.urlP)));
      } catch (_) {
        card.classList.add('hidden');
      }
    };

    const runEnc = () => {
      const fn = urlState.mode === 'uri' ? encodeURI : encodeURIComponent;
      document.getElementById('urlEncOut').value = fn(urlState.encIn);
      inspectUrl(urlState.encIn);
    };

    const runDec = () => {
      const errEl = document.getElementById('urlDecErr');
      const outEl = document.getElementById('urlDecOut');
      errEl.classList.add('hidden');
      try {
        const decoded = decodeURIComponent(urlState.decIn.replace(/\+/g, '%20'));
        outEl.value = decoded;
      } catch (err) {
        outEl.value = '';
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    };

    document.getElementById('urlEncIn').addEventListener('input', e => { urlState.encIn = e.target.value; runEnc(); });
    document.getElementById('urlModeSel').addEventListener('change', e => { urlState.mode = e.target.value; runEnc(); });
    document.getElementById('urlDecIn').addEventListener('input', e => { urlState.decIn = e.target.value; runDec(); });
    document.getElementById('urlCopyEncBtn').addEventListener('click', () => copyText(document.getElementById('urlEncOut').value));
    document.getElementById('urlCopyDecBtn').addEventListener('click', () => copyText(document.getElementById('urlDecOut').value));

    runEnc();
    runDec();
  });

  /* ========================================================================
     Tool 10: Escape / Unescape HTML Entities
     ======================================================================== */
  const htmlEntState = {
    escIn: '<title name="ssk">SSK Labs & Utilities \'2026\'</title>',
    escapeNonAscii: false,
    unescIn: '&lt;title name=&quot;ssk&quot;&gt;SSK Labs &amp; Utilities &#39;2026&#39;&lt;/title&gt;'
  };

  function escapeHtmlEntities(str, nonAscii) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    let res = String(str).replace(/[&<>"']/g, ch => map[ch]);
    if (nonAscii) {
      res = Array.from(res).map(ch => {
        const cp = ch.codePointAt(0);
        return cp > 127 ? `&#x${cp.toString(16)};` : ch;
      }).join('');
    }
    return res;
  }

  function unescapeHtmlEntities(str) {
    const doc = new DOMParser().parseFromString(`<!doctype html><body>${str}`, 'text/html');
    return doc.body.textContent || '';
  }

  ITStudio.registerTool('html-entities', container => {
    container.innerHTML = `
      <div class="it-two-col">
        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap">
            <h3 style="margin:0;font-size:16.5px;font-weight:800">${L('ترميز كيانات HTML (Escape)', 'Escape HTML Entities')}</h3>
            <label class="check" style="margin:0;font-size:12px">
              <input type="checkbox" id="heNonAsciiChk" ${htmlEntState.escapeNonAscii ? 'checked' : ''} />
              <span>${L('ترميز غير ASCII أيضاً', 'Encode non-ASCII')}</span>
            </label>
          </div>
          <div class="it-field">
            <label for="heEscIn">${L('النص أو كود HTML الخام', 'Your string')}</label>
            <textarea id="heEscIn" rows="4" dir="auto">${escapeHtml(htmlEntState.escIn)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="heEscOut">${L('النص بعد تحويل الكيانات', 'Your string escaped')}</label>
            <textarea id="heEscOut" class="it-mono" rows="4" readonly></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="heCopyEscBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>

        <section class="ssk-card">
          <h3 style="margin:0 0 10px;font-size:16.5px;font-weight:800">${L('فك كيانات HTML (Unescape)', 'Unescape HTML Entities')}</h3>
          <div class="it-field">
            <label for="heUnescIn">${L('النص المحتوي على كيانات HTML', 'Your escaped string')}</label>
            <textarea id="heUnescIn" class="it-mono" rows="4">${escapeHtml(htmlEntState.unescIn)}</textarea>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="heUnescOut">${L('النص الأصلي المستعاد', 'Your string unescaped')}</label>
            <textarea id="heUnescOut" rows="4" dir="auto" readonly></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="heCopyUnescBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>
      </div>
    `;

    const runEsc = () => {
      document.getElementById('heEscOut').value = escapeHtmlEntities(htmlEntState.escIn, htmlEntState.escapeNonAscii);
    };
    const runUnesc = () => {
      document.getElementById('heUnescOut').value = unescapeHtmlEntities(htmlEntState.unescIn);
    };

    document.getElementById('heEscIn').addEventListener('input', e => { htmlEntState.escIn = e.target.value; runEsc(); });
    document.getElementById('heNonAsciiChk').addEventListener('change', e => { htmlEntState.escapeNonAscii = e.target.checked; runEsc(); });
    document.getElementById('heUnescIn').addEventListener('input', e => { htmlEntState.unescIn = e.target.value; runUnesc(); });
    document.getElementById('heCopyEscBtn').addEventListener('click', () => copyText(document.getElementById('heEscOut').value));
    document.getElementById('heCopyUnescBtn').addEventListener('click', () => copyText(document.getElementById('heUnescOut').value));

    runEsc();
    runUnesc();
  });

  /* ========================================================================
     Unified Tool: Web & Text Encoders (URL + HTML Entities + Text ↔ Unicode)
     ======================================================================== */
  let activeEncoderTab = 'url-encoder';

  ITStudio.registerTool('web-encoders', async container => {
    if (window.__itWebEncoderInitialTab) {
      activeEncoderTab = window.__itWebEncoderInitialTab;
      window.__itWebEncoderInitialTab = null;
    }

    const tabs = [
      { id: 'url-encoder', label: L('ترميز URL', 'URL Encoder') },
      { id: 'html-entities', label: L('كيانات HTML', 'HTML Entities') },
      { id: 'text-to-unicode', label: L('النص ↔ Unicode', 'Text ↔ Unicode') }
    ];

    const renderTab = async () => {
      container.innerHTML = `
        <section class="ssk-card" style="margin-bottom:16px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${tabs.map(tb => `<button type="button" class="chip ${activeEncoderTab === tb.id ? 'on' : ''}" data-enc-tab="${tb.id}">${escapeHtml(tb.label)}</button>`).join('')}
          </div>
        </section>
        <div id="itEncHost"></div>
      `;

      container.querySelectorAll('[data-enc-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          activeEncoderTab = btn.dataset.encTab;
          renderTab();
        });
      });

      const subFn = ITStudio.getHandler(activeEncoderTab);
      if (subFn) {
        await subFn(document.getElementById('itEncHost'));
      }
    };

    await renderTab();
  });
})();
