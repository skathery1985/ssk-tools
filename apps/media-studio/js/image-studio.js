/* ==========================================================================
   SSK Labs — Media Studio: Image Studio (MOD-04)
   100% Browser-Side: Format Converter (PNG/JPG/WebP/BMP/SVG/ICO), Quality,
   Aspect-Ratio Crop & Resize, Rotate/Flip, Smart Flood-Fill Background
   Remover, and Pixel Color Picker (HEX / RGB / HSL).
   ========================================================================== */

(function (global) {
  'use strict';

  const MODULE_NAME = 'ImageStudio';
  const log = {
    info: (msg, meta) => window.SSKLogger && window.SSKLogger.info(MODULE_NAME, msg, meta),
    warn: (msg, meta) => window.SSKLogger && window.SSKLogger.warn(MODULE_NAME, msg, meta),
    error: (msg, meta) => window.SSKLogger && window.SSKLogger.error(MODULE_NAME, msg, meta)
  };

  const L = (ar, en) => (SSKPlatform.getLang() === 'ar' ? ar : en);

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
  }

  function hexToRgb(hex) {
    const clean = String(hex || '#ffffff').replace('#', '');
    const n = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
      else if (max === gn) h = ((bn - rn) / d + 2) / 6;
      else h = ((rn - gn) / d + 4) / 6;
    }
    return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
  }

  function encodeBmpBlob(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, w, h).data;
    const rowBytes = Math.ceil((w * 3) / 4) * 4;
    const pixelArraySize = rowBytes * h;
    const fileSize = 54 + pixelArraySize;
    const buf = new ArrayBuffer(fileSize);
    const view = new DataView(buf);

    // BITMAPFILEHEADER (14 bytes)
    view.setUint8(0, 0x42); // 'B'
    view.setUint8(1, 0x4d); // 'M'
    view.setUint32(2, fileSize, true);
    view.setUint32(10, 54, true);

    // BITMAPINFOHEADER (40 bytes)
    view.setUint32(14, 40, true);
    view.setInt32(18, w, true);
    view.setInt32(22, h, true);
    view.setUint16(26, 1, true);
    view.setUint16(28, 24, true);
    view.setUint32(34, pixelArraySize, true);

    const out = new Uint8Array(buf);
    for (let y = 0; y < h; y++) {
      const srcY = h - 1 - y;
      const rowOff = 54 + y * rowBytes;
      for (let x = 0; x < w; x++) {
        const si = (srcY * w + x) * 4;
        const di = rowOff + x * 3;
        const a = imgData[si + 3] / 255;
        // Composite transparent pixels over white for 24-bit BMP
        out[di] = Math.round(imgData[si + 2] * a + 255 * (1 - a));     // B
        out[di + 1] = Math.round(imgData[si + 1] * a + 255 * (1 - a)); // G
        out[di + 2] = Math.round(imgData[si] * a + 255 * (1 - a));     // R
      }
    }
    return new Blob([buf], { type: 'image/bmp' });
  }

  async function encodeIcoBlob(sourceCanvas) {
    const maxDim = 256;
    const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
    const w = Math.max(1, Math.round(sourceCanvas.width * scale));
    const h = Math.max(1, Math.round(sourceCanvas.height * scale));
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    tmp.getContext('2d').drawImage(sourceCanvas, 0, 0, w, h);

    const pngBlob = await new Promise(resolve => tmp.toBlob(resolve, 'image/png'));
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    const buf = new ArrayBuffer(22 + pngBytes.length);
    const view = new DataView(buf);
    view.setUint16(0, 0, true);
    view.setUint16(2, 1, true); // ICO type
    view.setUint16(4, 1, true); // 1 image
    view.setUint8(6, w >= 256 ? 0 : w);
    view.setUint8(7, h >= 256 ? 0 : h);
    view.setUint8(8, 0);
    view.setUint8(9, 0);
    view.setUint16(10, 1, true);
    view.setUint16(12, 32, true);
    view.setUint32(14, pngBytes.length, true);
    view.setUint32(18, 22, true);
    new Uint8Array(buf, 22).set(pngBytes);
    return new Blob([buf], { type: 'image/x-icon' });
  }

  function encodeSvgBlob(canvas) {
    const dataUrl = canvas.toDataURL('image/png');
    const svg = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}">`,
      `  <image width="${canvas.width}" height="${canvas.height}" href="${dataUrl}" />`,
      '</svg>'
    ].join('\n');
    return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  }

  const st = {
    cfg: null,
    mountEl: null,
    file: null,
    imgEl: null,
    origWidth: 0,
    origHeight: 0,
    origBytes: 0,

    // Interactive tool on canvas: 'none' | 'crop' | 'picker' | 'bgpick'
    canvasMode: 'none',

    // Transform & Crop
    rotation: 0, // 0, 90, 180, 270
    flipH: false,
    flipV: false,
    cropPreset: 'none', // 'none' | 'free' | '1:1' | '16:9' | '9:16' | '4:5' | '4:3'
    cropNorm: { x: 0, y: 0, w: 1, h: 1 },

    // Resize
    outWidth: 0,
    outHeight: 0,
    lockAspect: true,

    // Background Remover
    bgRemove: {
      enabled: false,
      mode: 'flood', // 'flood' | 'global'
      keyColor: '#ffffff',
      tolerance: 36,
      feather: 8,
      replaceMode: 'transparent', // 'transparent' | 'color'
      replaceColor: '#ffffff',
      seedPoint: null // { nx, ny } normalized in transformed canvas
    },

    // Color Picker
    pickedColor: null, // { hex, rgb, hsl }
    recentColors: [],

    // Export
    format: 'png', // 'png' | 'jpeg' | 'webp' | 'bmp' | 'svg' | 'ico'
    quality: 90,
    exporting: false,
    estBytes: null
  };

  let estTimer = null;

  function getTransformedSize() {
    const swapped = st.rotation === 90 || st.rotation === 270;
    return {
      w: swapped ? st.origHeight : st.origWidth,
      h: swapped ? st.origWidth : st.origHeight
    };
  }

  function getCroppedDimensions() {
    const base = getTransformedSize();
    return {
      w: Math.max(1, Math.round(base.w * st.cropNorm.w)),
      h: Math.max(1, Math.round(base.h * st.cropNorm.h))
    };
  }

  function syncOutputDimensionsFromCrop() {
    const c = getCroppedDimensions();
    st.outWidth = c.w;
    st.outHeight = c.h;
  }

  function applyCropPreset(presetId) {
    st.cropPreset = presetId;
    if (presetId === 'none') {
      st.cropNorm = { x: 0, y: 0, w: 1, h: 1 };
      if (st.canvasMode === 'crop') st.canvasMode = 'none';
      syncOutputDimensionsFromCrop();
      return;
    }
    st.canvasMode = 'crop';
    if (presetId === 'free') {
      if (st.cropNorm.w === 1 && st.cropNorm.h === 1) {
        st.cropNorm = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
      }
      syncOutputDimensionsFromCrop();
      return;
    }
    const ratios = { '1:1': 1, '16:9': 16 / 9, '9:16': 9 / 16, '4:5': 4 / 5, '4:3': 4 / 3 };
    const targetRatio = ratios[presetId];
    const base = getTransformedSize();
    if (!targetRatio || !base.w || !base.h) return;
    const imgRatio = base.w / base.h;
    let nw = 1, nh = 1;
    if (imgRatio > targetRatio) {
      nw = targetRatio / imgRatio;
      nh = 1;
    } else {
      nw = 1;
      nh = imgRatio / targetRatio;
    }
    st.cropNorm = {
      x: (1 - nw) / 2,
      y: (1 - nh) / 2,
      w: nw,
      h: nh
    };
    syncOutputDimensionsFromCrop();
  }

  function applyBackgroundRemovalToCanvas(canvas) {
    if (!st.bgRemove.enabled) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const [kr, kg, kb] = hexToRgb(st.bgRemove.keyColor);
    const tol = st.bgRemove.tolerance;
    const feather = st.bgRemove.feather;
    const hardDist = tol * 1.732; // Euclidean RGB distance threshold
    const softDist = (tol + feather) * 1.732;
    const repMode = st.bgRemove.replaceMode;
    const [rr, rg, rb] = hexToRgb(st.bgRemove.replaceColor);

    const pixelDist = idx => {
      const dr = data[idx] - kr;
      const dg = data[idx + 1] - kg;
      const db = data[idx + 2] - kb;
      return Math.sqrt(dr * dr + dg * dg + db * db);
    };

    const mask = new Uint8Array(w * h); // 0 = keep, 1..255 = removal strength

    if (st.bgRemove.mode === 'global') {
      for (let p = 0; p < w * h; p++) {
        const d = pixelDist(p * 4);
        if (d <= hardDist) {
          mask[p] = 255;
        } else if (feather > 0 && d < softDist) {
          mask[p] = Math.round(((softDist - d) / (softDist - hardDist)) * 255);
        }
      }
    } else {
      // Smart Edge / Seed Flood-Fill (BFS)
      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0, tail = 0;

      const tryEnqueue = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const p = y * w + x;
        if (visited[p]) return;
        const d = pixelDist(p * 4);
        if (d <= softDist) {
          visited[p] = 1;
          queue[tail++] = p;
        }
      };

      if (st.bgRemove.seedPoint) {
        const sx = Math.max(0, Math.min(w - 1, Math.round(st.bgRemove.seedPoint.nx * (w - 1))));
        const sy = Math.max(0, Math.min(h - 1, Math.round(st.bgRemove.seedPoint.ny * (h - 1))));
        tryEnqueue(sx, sy);
      }
      // Also seed from border pixels matching the key color so outer corners are removed cleanly
      for (let x = 0; x < w; x++) {
        tryEnqueue(x, 0);
        tryEnqueue(x, h - 1);
      }
      for (let y = 1; y < h - 1; y++) {
        tryEnqueue(0, y);
        tryEnqueue(w - 1, y);
      }

      while (head < tail) {
        const p = queue[head++];
        const d = pixelDist(p * 4);
        if (d <= hardDist) {
          mask[p] = 255;
        } else if (feather > 0 && d < softDist) {
          mask[p] = Math.round(((softDist - d) / (softDist - hardDist)) * 255);
          continue; // don't expand past feathered boundary
        } else {
          continue;
        }

        const x = p % w;
        const y = (p - x) / w;
        if (x > 0) tryEnqueue(x - 1, y);
        if (x + 1 < w) tryEnqueue(x + 1, y);
        if (y > 0) tryEnqueue(x, y - 1);
        if (y + 1 < h) tryEnqueue(x, y + 1);
      }
    }

    for (let p = 0; p < w * h; p++) {
      const m = mask[p];
      if (!m) continue;
      const idx = p * 4;
      const keepAlpha = 1 - m / 255;
      if (repMode === 'color') {
        data[idx] = Math.round(data[idx] * keepAlpha + rr * (1 - keepAlpha));
        data[idx + 1] = Math.round(data[idx + 1] * keepAlpha + rg * (1 - keepAlpha));
        data[idx + 2] = Math.round(data[idx + 2] * keepAlpha + rb * (1 - keepAlpha));
        data[idx + 3] = 255;
      } else {
        data[idx + 3] = Math.round(data[idx + 3] * keepAlpha);
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  function renderTransformedBaseCanvas(maxPreviewDim) {
    const base = getTransformedSize();
    const scale = maxPreviewDim ? Math.min(1, maxPreviewDim / Math.max(base.w, base.h)) : 1;
    const cw = Math.max(1, Math.round(base.w * scale));
    const ch = Math.max(1, Math.round(base.h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');

    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((st.rotation * Math.PI) / 180);
    ctx.scale(st.flipH ? -1 : 1, st.flipV ? -1 : 1);
    const drawW = Math.round(st.origWidth * scale);
    const drawH = Math.round(st.origHeight * scale);
    ctx.drawImage(st.imgEl, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    applyBackgroundRemovalToCanvas(canvas);
    return canvas;
  }

  function renderFinalExportCanvas() {
    const fullBase = renderTransformedBaseCanvas(null);
    const sx = Math.round(st.cropNorm.x * fullBase.width);
    const sy = Math.round(st.cropNorm.y * fullBase.height);
    const sw = Math.max(1, Math.round(st.cropNorm.w * fullBase.width));
    const sh = Math.max(1, Math.round(st.cropNorm.h * fullBase.height));

    const outW = Math.max(1, parseInt(st.outWidth, 10) || sw);
    const outH = Math.max(1, parseInt(st.outHeight, 10) || sh);

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const ctx = out.getContext('2d');

    if (st.format === 'jpeg') {
      ctx.fillStyle = st.bgRemove.enabled && st.bgRemove.replaceMode === 'color'
        ? st.bgRemove.replaceColor
        : '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fullBase, sx, sy, sw, sh, 0, 0, outW, outH);
    return out;
  }

  async function buildExportBlob() {
    const outCanvas = renderFinalExportCanvas();
    const q = Math.max(0.01, Math.min(1, st.quality / 100));
    if (st.format === 'bmp') return { blob: encodeBmpBlob(outCanvas), ext: 'bmp' };
    if (st.format === 'svg') return { blob: encodeSvgBlob(outCanvas), ext: 'svg' };
    if (st.format === 'ico') return { blob: await encodeIcoBlob(outCanvas), ext: 'ico' };
    const mime = st.format === 'jpeg' ? 'image/jpeg' : (st.format === 'webp' ? 'image/webp' : 'image/png');
    const ext = st.format === 'jpeg' ? 'jpg' : st.format;
    const blob = await new Promise(resolve => outCanvas.toBlob(resolve, mime, q));
    return { blob, ext };
  }

  function paintPreviewCanvas() {
    const canvas = document.getElementById('imgPreviewCanvas');
    if (!canvas || !st.imgEl) return;

    const rendered = renderTransformedBaseCanvas(1100);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rendered, 0, 0);

    updateCropOverlayDom();
    scheduleEstimate();
  }

  function scheduleEstimate() {
    clearTimeout(estTimer);
    estTimer = setTimeout(async () => {
      if (!st.imgEl) return;
      try {
        const { blob } = await buildExportBlob();
        st.estBytes = blob ? blob.size : null;
        const estEl = document.getElementById('imgEstSize');
        if (estEl && st.estBytes !== null) {
          estEl.textContent = `${st.outWidth}×${st.outHeight} · ~${formatBytes(st.estBytes)}`;
        }
      } catch (_) {}
    }, 180);
  }

  function updateCropOverlayDom() {
    const box = document.getElementById('imgCropBox');
    if (!box) return;
    if (st.canvasMode !== 'crop' && st.cropPreset === 'none') {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    box.style.left = `${(st.cropNorm.x * 100).toFixed(2)}%`;
    box.style.top = `${(st.cropNorm.y * 100).toFixed(2)}%`;
    box.style.width = `${(st.cropNorm.w * 100).toFixed(2)}%`;
    box.style.height = `${(st.cropNorm.h * 100).toFixed(2)}%`;
  }

  function sampleCornerColor() {
    if (!st.imgEl) return '#ffffff';
    const tmp = renderTransformedBaseCanvas(320);
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    const pts = [
      [2, 2],
      [tmp.width - 3, 2],
      [2, tmp.height - 3],
      [tmp.width - 3, tmp.height - 3]
    ];
    let r = 0, g = 0, b = 0;
    pts.forEach(([x, y]) => {
      const d = ctx.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data;
      r += d[0]; g += d[1]; b += d[2];
    });
    return rgbToHex(r / 4, g / 4, b / 4);
  }

  function loadImageFile(file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      st.file = file;
      st.imgEl = img;
      st.origWidth = img.naturalWidth || img.width;
      st.origHeight = img.naturalHeight || img.height;
      st.origBytes = file.size;
      st.rotation = 0;
      st.flipH = false;
      st.flipV = false;
      st.cropPreset = 'none';
      st.cropNorm = { x: 0, y: 0, w: 1, h: 1 };
      st.canvasMode = 'none';
      st.bgRemove.enabled = false;
      st.bgRemove.seedPoint = null;
      st.bgRemove.keyColor = sampleCornerColor();
      st.pickedColor = null;
      syncOutputDimensionsFromCrop();
      log.info('Loaded image into Image Studio', { name: file.name, w: st.origWidth, h: st.origHeight });
      render();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      SSKPlatform.toast(L('تعذر قراءة ملف الصورة.', 'Failed to decode image file.'), 'error');
    };
    img.src = url;
  }

  function copyColorText(val) {
    navigator.clipboard.writeText(val).then(() => {
      SSKPlatform.toast(L('تم النسخ!', 'Copied!'), 'success');
    });
  }

  function render() {
    const mount = st.mountEl;
    if (!mount) return;
    const imgOpts = SSKPlatform.requireValue(st.cfg, 'imageStudio');

    if (!st.imgEl) {
      mount.innerHTML = `
        <section class="ssk-card">
          <div id="imgDropZone" class="ms-dropzone">
            <input id="imgFileInput" type="file" accept="${esc(imgOpts.acceptedTypes)}" class="hidden" />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:36px;height:36px;color:var(--pri)">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21 15 16 10 5 21"/>
            </svg>
            <h3 style="margin:10px 0 4px;font-size:17px;font-weight:800">${L('اسحب صورة هنا أو انقر للاختيار', 'Drop an image here or click to browse')}</h3>
            <p style="margin:0 0 14px;font-size:13px;color:var(--muted)">${L('يدعم JPG و PNG و WebP و BMP و SVG و GIF — أو الصق مباشرة (Ctrl+V)', 'Supports JPG, PNG, WebP, BMP, SVG, GIF — or paste directly (Ctrl+V)')}</p>
            <button type="button" id="imgBrowseBtn" class="ssk-btn ssk-btn-pri">${L('اختيار صورة من جهازك', 'Choose Image')}</button>
          </div>
        </section>
      `;

      const fileIn = document.getElementById('imgFileInput');
      const dz = document.getElementById('imgDropZone');
      document.getElementById('imgBrowseBtn').addEventListener('click', e => { e.stopPropagation(); fileIn.click(); });
      dz.addEventListener('click', () => fileIn.click());
      dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', e => {
        e.preventDefault();
        dz.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) loadImageFile(e.dataTransfer.files[0]);
      });
      fileIn.addEventListener('change', () => {
        if (fileIn.files && fileIn.files[0]) loadImageFile(fileIn.files[0]);
      });
      return;
    }

    const fmtChips = imgOpts.formats.map(f =>
      `<button type="button" class="chip ${st.format === f.id ? 'on' : ''}" data-img-fmt="${f.id}">${esc(f.label)}</button>`
    ).join('');

    const ratioChips = imgOpts.aspectPresets.map(r =>
      `<button type="button" class="chip ${st.cropPreset === r.id ? 'on' : ''}" data-img-ratio="${r.id}">${esc(SSKPlatform.localize(r.label))}</button>`
    ).join('');

    const showQuality = st.format === 'jpeg' || st.format === 'webp';
    const isPicking = st.canvasMode === 'picker' || st.canvasMode === 'bgpick';

    mount.innerHTML = `
      <div class="ms-img-layout">
        <!-- LIVE PREVIEW CANVAS -->
        <section class="ssk-card ms-img-stage-card">
          <div class="ms-img-topbar">
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              <button type="button" class="chip ${st.canvasMode === 'crop' ? 'on' : ''}" data-img-mode="crop">${L('اقتصاص', 'Crop')}</button>
              <button type="button" class="chip ${st.canvasMode === 'picker' ? 'on' : ''}" data-img-mode="picker">${L('منتقي الألوان', 'Color Picker')}</button>
              <button type="button" class="chip ${st.canvasMode === 'bgpick' ? 'on' : ''}" data-img-mode="bgpick">${L('تحديد لون الخلفية', 'Pick BG Color')}</button>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <span class="ssk-code-pill" dir="ltr">${st.origWidth}×${st.origHeight} · ${formatBytes(st.origBytes)}</span>
              <button type="button" id="imgChangeBtn" class="ssk-btn ssk-btn-sm">${L('تغيير الصورة', 'Change')}</button>
              <button type="button" id="imgResetAllBtn" class="ssk-btn ssk-btn-sm">${L('إعادة ضبط', 'Reset')}</button>
            </div>
          </div>

          <div class="ms-img-canvas-shell ${isPicking ? 'picking' : ''}">
            <div class="ms-img-canvas-wrap" id="imgCanvasWrap">
              <canvas id="imgPreviewCanvas"></canvas>
              <div id="imgCropBox" class="ms-crop-box hidden">
                <div class="ms-crop-handle nw" data-h="nw"></div>
                <div class="ms-crop-handle ne" data-h="ne"></div>
                <div class="ms-crop-handle sw" data-h="sw"></div>
                <div class="ms-crop-handle se" data-h="se"></div>
              </div>
            </div>
          </div>

          ${st.pickedColor ? `
            <div class="ms-picked-bar">
              <span class="ms-picked-swatch" style="background:${esc(st.pickedColor.hex)}"></span>
              <button type="button" class="ssk-btn ssk-btn-sm" data-copy-color="${esc(st.pickedColor.hex)}" dir="ltr">${esc(st.pickedColor.hex)}</button>
              <button type="button" class="ssk-btn ssk-btn-sm" data-copy-color="${esc(st.pickedColor.rgb)}" dir="ltr">${esc(st.pickedColor.rgb)}</button>
              <button type="button" class="ssk-btn ssk-btn-sm" data-copy-color="${esc(st.pickedColor.hsl)}" dir="ltr">${esc(st.pickedColor.hsl)}</button>
              <div class="ms-picked-recent">
                ${st.recentColors.map(c => `<button type="button" class="ms-swatch-dot" style="background:${esc(c)}" title="${esc(c)}" data-copy-color="${esc(c)}"></button>`).join('')}
              </div>
            </div>
          ` : (st.canvasMode === 'picker' ? `
            <p class="ms-img-hint">${L('انقر على أي نقطة في الصورة لالتقاط لونها (HEX / RGB / HSL).', 'Click anywhere on the image to pick its HEX / RGB / HSL color.')}</p>
          ` : (st.canvasMode === 'bgpick' ? `
            <p class="ms-img-hint">${L('انقر على خلفية الصورة لإزالتها تلقائياً.', 'Click on the image background to sample and remove it.')}</p>
          ` : ''))}
        </section>

        <!-- 3 CLEAN CONTROL CARDS -->
        <div class="ms-img-controls">
          <!-- CARD 01: CROP, RESIZE & TRANSFORM -->
          <section class="ssk-card">
            <div class="ms-card-head">
              <span class="ssk-tag">01</span>
              <h3>${L('القص والأبعاد والتدوير', 'Crop, Resize & Transform')}</h3>
            </div>

            <div class="ms-field">
              <label>${L('نسبة الأبعاد (Aspect Ratio)', 'Aspect Ratio')}</label>
              <div style="display:flex;gap:6px;flex-wrap:wrap">${ratioChips}</div>
            </div>

            <div class="ms-img-row-2" style="margin-top:10px">
              <div class="ms-field" style="margin-bottom:0">
                <label for="imgOutW">${L('العرض (px)', 'Width (px)')}</label>
                <input id="imgOutW" type="number" min="1" max="8192" dir="ltr" value="${st.outWidth}" />
              </div>
              <div class="ms-field" style="margin-bottom:0">
                <label for="imgOutH">${L('الارتفاع (px)', 'Height (px)')}</label>
                <input id="imgOutH" type="number" min="1" max="8192" dir="ltr" value="${st.outHeight}" />
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px">
              <label class="check" style="margin:0;font-size:12.5px">
                <input type="checkbox" id="imgLockAspect" ${st.lockAspect ? 'checked' : ''} />
                <span>${L('قفل التناسب', 'Lock aspect')}</span>
              </label>
              <div style="display:flex;gap:5px">
                <button type="button" class="ssk-btn ssk-btn-sm" data-img-scale="1">100%</button>
                <button type="button" class="ssk-btn ssk-btn-sm" data-img-scale="0.75">75%</button>
                <button type="button" class="ssk-btn ssk-btn-sm" data-img-scale="0.5">50%</button>
              </div>
            </div>

            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">
              <button type="button" class="ssk-btn ssk-btn-sm" id="imgRotBtn">${L('تدوير 90°', 'Rotate 90°')}</button>
              <button type="button" class="ssk-btn ssk-btn-sm" id="imgFlipHBtn">${L('قلب أفقي', 'Flip H')}</button>
              <button type="button" class="ssk-btn ssk-btn-sm" id="imgFlipVBtn">${L('قلب عمودي', 'Flip V')}</button>
            </div>
          </section>

          <!-- CARD 02: BACKGROUND REMOVER -->
          <section class="ssk-card">
            <div class="ms-card-head" style="justify-content:space-between;${!st.bgRemove.enabled ? 'margin-bottom:0;padding-bottom:0;border-bottom:0;' : ''}">
              <div style="display:flex;align-items:center;gap:8px">
                <span class="ssk-tag">02</span>
                <h3>${L('إزالة الخلفية', 'Background Remover')}</h3>
              </div>
              <label class="check" style="margin:0;font-size:12.5px">
                <input type="checkbox" id="imgBgEnable" ${st.bgRemove.enabled ? 'checked' : ''} />
                <span>${L('تفعيل', 'Enable')}</span>
              </label>
            </div>

            ${st.bgRemove.enabled ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">
                <button type="button" class="chip ${st.bgRemove.mode === 'flood' ? 'on' : ''}" data-bg-mode="flood">${L('حواف ذكية (Flood)', 'Smart Edges')}</button>
                <button type="button" class="chip ${st.bgRemove.mode === 'global' ? 'on' : ''}" data-bg-mode="global">${L('كل اللون (Global)', 'All Matching')}</button>
              </div>

              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
                <input id="imgBgColor" type="color" value="${esc(st.bgRemove.keyColor)}" style="width:40px;height:34px;padding:2px;cursor:pointer" />
                <button type="button" id="imgBgPickBtn" class="ssk-btn ssk-btn-sm">${L('التقاط من الصورة', 'Pick from Image')}</button>
                <button type="button" id="imgBgAutoBtn" class="ssk-btn ssk-btn-sm">${L('تلقائي (الزوايا)', 'Auto Corners')}</button>
              </div>

              <div class="ms-img-row-2">
                <div class="ms-field" style="margin-bottom:0">
                  <label for="imgBgTol">${L('الحساسية', 'Tolerance')}: <strong id="imgBgTolVal" dir="ltr">${st.bgRemove.tolerance}</strong></label>
                  <input id="imgBgTol" type="range" min="1" max="120" value="${st.bgRemove.tolerance}" />
                </div>
                <div class="ms-field" style="margin-bottom:0">
                  <label for="imgBgFeather">${L('تنعيم الحواف', 'Edge Softness')}: <strong id="imgBgFeatherVal" dir="ltr">${st.bgRemove.feather}</strong></label>
                  <input id="imgBgFeather" type="range" min="0" max="30" value="${st.bgRemove.feather}" />
                </div>
              </div>

              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)">
                <button type="button" class="chip ${st.bgRemove.replaceMode === 'transparent' ? 'on' : ''}" data-bg-rep="transparent">${L('خلفية شفافة', 'Transparent')}</button>
                <button type="button" class="chip ${st.bgRemove.replaceMode === 'color' ? 'on' : ''}" data-bg-rep="color">${L('لون بديل', 'Solid Color')}</button>
                ${st.bgRemove.replaceMode === 'color' ? `<input id="imgBgRepColor" type="color" value="${esc(st.bgRemove.replaceColor)}" style="width:36px;height:30px;padding:2px" />` : ''}
              </div>
            ` : ''}
          </section>

          <!-- CARD 03: CONVERT & EXPORT -->
          <section class="ssk-card">
            <div class="ms-card-head" style="justify-content:space-between">
              <div style="display:flex;align-items:center;gap:8px">
                <span class="ssk-tag">03</span>
                <h3>${L('التحويل والتصدير', 'Convert & Export')}</h3>
              </div>
              <span id="imgEstSize" class="ssk-code-pill" dir="ltr">${st.outWidth}×${st.outHeight}</span>
            </div>

            <div class="ms-field">
              <label>${L('صيغة الصورة', 'Output Format')}</label>
              <div style="display:flex;gap:6px;flex-wrap:wrap">${fmtChips}</div>
            </div>

            ${showQuality ? `
              <div class="ms-field" style="margin-top:10px">
                <label for="imgQuality">${L('الجودة', 'Quality')}: <strong id="imgQualityVal" dir="ltr">${st.quality}%</strong></label>
                <input id="imgQuality" type="range" min="1" max="100" value="${st.quality}" />
              </div>
            ` : ''}

            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
              <button type="button" id="imgDownloadBtn" class="ssk-btn ssk-btn-pri" style="flex:1">
                ${L('تحويل وتنزيل', 'Convert & Download')} (${st.format.toUpperCase()})
              </button>
              <button type="button" id="imgCopyClipBtn" class="ssk-btn">${L('نسخ الصورة', 'Copy')}</button>
            </div>
          </section>
        </div>
      </div>
    `;

    bindEditorEvents();
    paintPreviewCanvas();
  }

  function bindCropDrag() {
    const wrap = document.getElementById('imgCanvasWrap');
    const box = document.getElementById('imgCropBox');
    if (!wrap || !box) return;

    box.addEventListener('pointerdown', e => {
      if (st.canvasMode !== 'crop') return;
      e.preventDefault();
      e.stopPropagation();

      const handle = e.target.dataset.h || 'move';
      const rect = wrap.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const orig = { ...st.cropNorm };
      const pid = e.pointerId;
      box.setPointerCapture(pid);

      const ratios = { '1:1': 1, '16:9': 16 / 9, '9:16': 9 / 16, '4:5': 4 / 5, '4:3': 4 / 3 };
      const base = getTransformedSize();
      const targetRatio = ratios[st.cropPreset];
      const lockedNormRatio = targetRatio && base.w && base.h ? targetRatio * (base.h / base.w) : null;
      const minN = 0.06;

      const onMove = ev => {
        if (ev.pointerId !== pid) return;
        const dx = (ev.clientX - startX) / rect.width;
        const dy = (ev.clientY - startY) / rect.height;

        if (handle === 'move') {
          st.cropNorm.x = Math.max(0, Math.min(1 - orig.w, orig.x + dx));
          st.cropNorm.y = Math.max(0, Math.min(1 - orig.h, orig.y + dy));
        } else {
          let x = orig.x, y = orig.y, w = orig.w, h = orig.h;
          if (handle.includes('e')) w = Math.max(minN, Math.min(1 - x, orig.w + dx));
          if (handle.includes('s')) h = Math.max(minN, Math.min(1 - y, orig.h + dy));
          if (handle.includes('w')) {
            const nx = Math.max(0, Math.min(orig.x + orig.w - minN, orig.x + dx));
            w = orig.x + orig.w - nx;
            x = nx;
          }
          if (handle.includes('n')) {
            const ny = Math.max(0, Math.min(orig.y + orig.h - minN, orig.y + dy));
            h = orig.y + orig.h - ny;
            y = ny;
          }
          if (lockedNormRatio) {
            h = Math.min(1 - y, Math.max(minN, w / lockedNormRatio));
            w = Math.min(1 - x, h * lockedNormRatio);
          }
          st.cropNorm = { x, y, w, h };
        }
        syncOutputDimensionsFromCrop();
        const wIn = document.getElementById('imgOutW');
        const hIn = document.getElementById('imgOutH');
        if (wIn) wIn.value = String(st.outWidth);
        if (hIn) hIn.value = String(st.outHeight);
        updateCropOverlayDom();
        scheduleEstimate();
      };

      const onUp = ev => {
        if (ev.pointerId !== pid) return;
        box.removeEventListener('pointermove', onMove);
        box.removeEventListener('pointerup', onUp);
        box.removeEventListener('pointercancel', onUp);
      };

      box.addEventListener('pointermove', onMove);
      box.addEventListener('pointerup', onUp);
      box.addEventListener('pointercancel', onUp);
    });
  }

  function bindEditorEvents() {
    const mount = st.mountEl;
    bindCropDrag();

    const canvas = document.getElementById('imgPreviewCanvas');
    if (canvas) {
      canvas.addEventListener('click', e => {
        if (st.canvasMode !== 'picker' && st.canvasMode !== 'bgpick') return;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        const px = Math.min(canvas.width - 1, Math.floor(nx * canvas.width));
        const py = Math.min(canvas.height - 1, Math.floor(ny * canvas.height));

        // Sample from un-removed transformed canvas so picking BG always gets real source pixel
        const rawCanvas = document.createElement('canvas');
        const base = getTransformedSize();
        const scale = Math.min(1, 1100 / Math.max(base.w, base.h));
        rawCanvas.width = canvas.width;
        rawCanvas.height = canvas.height;
        const rctx = rawCanvas.getContext('2d', { willReadFrequently: true });
        rctx.translate(rawCanvas.width / 2, rawCanvas.height / 2);
        rctx.rotate((st.rotation * Math.PI) / 180);
        rctx.scale(st.flipH ? -1 : 1, st.flipV ? -1 : 1);
        rctx.drawImage(st.imgEl, -(st.origWidth * scale) / 2, -(st.origHeight * scale) / 2, st.origWidth * scale, st.origHeight * scale);
        const d = rctx.getImageData(px, py, 1, 1).data;
        const hex = rgbToHex(d[0], d[1], d[2]);

        if (st.canvasMode === 'bgpick') {
          st.bgRemove.keyColor = hex;
          st.bgRemove.seedPoint = { nx, ny };
          st.bgRemove.enabled = true;
          st.canvasMode = 'none';
          render();
        } else {
          st.pickedColor = {
            hex,
            rgb: `rgb(${d[0]}, ${d[1]}, ${d[2]})`,
            hsl: rgbToHsl(d[0], d[1], d[2])
          };
          if (!st.recentColors.includes(hex)) {
            st.recentColors = [hex, ...st.recentColors].slice(0, 8);
          }
          render();
        }
      });
    }

    mount.querySelectorAll('[data-img-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.imgMode;
        st.canvasMode = st.canvasMode === m ? 'none' : m;
        if (st.canvasMode === 'crop' && st.cropPreset === 'none') {
          applyCropPreset('free');
        }
        render();
      });
    });

    mount.querySelectorAll('[data-copy-color]').forEach(btn => {
      btn.addEventListener('click', () => copyColorText(btn.dataset.copyColor));
    });

    document.getElementById('imgChangeBtn').addEventListener('click', () => {
      st.file = null;
      st.imgEl = null;
      render();
    });

    document.getElementById('imgResetAllBtn').addEventListener('click', () => {
      st.rotation = 0;
      st.flipH = false;
      st.flipV = false;
      st.cropPreset = 'none';
      st.cropNorm = { x: 0, y: 0, w: 1, h: 1 };
      st.canvasMode = 'none';
      st.bgRemove.enabled = false;
      st.bgRemove.seedPoint = null;
      syncOutputDimensionsFromCrop();
      render();
    });

    mount.querySelectorAll('[data-img-ratio]').forEach(btn => {
      btn.addEventListener('click', () => {
        applyCropPreset(btn.dataset.imgRatio);
        render();
      });
    });

    const wIn = document.getElementById('imgOutW');
    const hIn = document.getElementById('imgOutH');
    wIn.addEventListener('input', () => {
      const val = Math.max(1, parseInt(wIn.value, 10) || 1);
      st.outWidth = val;
      if (st.lockAspect) {
        const c = getCroppedDimensions();
        st.outHeight = Math.max(1, Math.round(val * (c.h / c.w)));
        hIn.value = String(st.outHeight);
      }
      scheduleEstimate();
    });
    hIn.addEventListener('input', () => {
      const val = Math.max(1, parseInt(hIn.value, 10) || 1);
      st.outHeight = val;
      if (st.lockAspect) {
        const c = getCroppedDimensions();
        st.outWidth = Math.max(1, Math.round(val * (c.w / c.h)));
        wIn.value = String(st.outWidth);
      }
      scheduleEstimate();
    });

    document.getElementById('imgLockAspect').addEventListener('change', e => {
      st.lockAspect = e.target.checked;
    });

    mount.querySelectorAll('[data-img-scale]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sc = parseFloat(btn.dataset.imgScale);
        const c = getCroppedDimensions();
        st.outWidth = Math.max(1, Math.round(c.w * sc));
        st.outHeight = Math.max(1, Math.round(c.h * sc));
        wIn.value = String(st.outWidth);
        hIn.value = String(st.outHeight);
        scheduleEstimate();
      });
    });

    document.getElementById('imgRotBtn').addEventListener('click', () => {
      st.rotation = (st.rotation + 90) % 360;
      st.cropNorm = { x: 0, y: 0, w: 1, h: 1 };
      st.cropPreset = 'none';
      syncOutputDimensionsFromCrop();
      render();
    });
    document.getElementById('imgFlipHBtn').addEventListener('click', () => { st.flipH = !st.flipH; paintPreviewCanvas(); });
    document.getElementById('imgFlipVBtn').addEventListener('click', () => { st.flipV = !st.flipV; paintPreviewCanvas(); });

    // Background Remover
    document.getElementById('imgBgEnable').addEventListener('change', e => {
      st.bgRemove.enabled = e.target.checked;
      render();
    });
    mount.querySelectorAll('[data-bg-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.bgRemove.mode = btn.dataset.bgMode;
        st.bgRemove.enabled = true;
        render();
      });
    });
    const bgColEl = document.getElementById('imgBgColor');
    if (bgColEl) {
      bgColEl.addEventListener('input', e => {
        st.bgRemove.keyColor = e.target.value;
        paintPreviewCanvas();
      });
    }
    const bgPickBtn = document.getElementById('imgBgPickBtn');
    if (bgPickBtn) {
      bgPickBtn.addEventListener('click', () => {
        st.canvasMode = 'bgpick';
        render();
      });
    }
    const bgAutoBtn = document.getElementById('imgBgAutoBtn');
    if (bgAutoBtn) {
      bgAutoBtn.addEventListener('click', () => {
        st.bgRemove.keyColor = sampleCornerColor();
        st.bgRemove.seedPoint = null;
        render();
      });
    }
    const bgTolEl = document.getElementById('imgBgTol');
    if (bgTolEl) {
      bgTolEl.addEventListener('input', e => {
        st.bgRemove.tolerance = parseInt(e.target.value, 10);
        document.getElementById('imgBgTolVal').textContent = String(st.bgRemove.tolerance);
        paintPreviewCanvas();
      });
    }
    const bgFeatherEl = document.getElementById('imgBgFeather');
    if (bgFeatherEl) {
      bgFeatherEl.addEventListener('input', e => {
        st.bgRemove.feather = parseInt(e.target.value, 10);
        document.getElementById('imgBgFeatherVal').textContent = String(st.bgRemove.feather);
        paintPreviewCanvas();
      });
    }
    mount.querySelectorAll('[data-bg-rep]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.bgRemove.replaceMode = btn.dataset.bgRep;
        render();
      });
    });
    const repCol = document.getElementById('imgBgRepColor');
    if (repCol) {
      repCol.addEventListener('input', e => {
        st.bgRemove.replaceColor = e.target.value;
        paintPreviewCanvas();
      });
    }

    // Export
    mount.querySelectorAll('[data-img-fmt]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.format = btn.dataset.imgFmt;
        render();
      });
    });

    const qIn = document.getElementById('imgQuality');
    if (qIn) {
      qIn.addEventListener('input', () => {
        st.quality = parseInt(qIn.value, 10);
        document.getElementById('imgQualityVal').textContent = `${st.quality}%`;
        scheduleEstimate();
      });
    }

    document.getElementById('imgDownloadBtn').addEventListener('click', async () => {
      try {
        const { blob, ext } = await buildExportBlob();
        const baseName = (st.file && st.file.name ? st.file.name.replace(/\.[^.]+$/, '') : 'ssk-image');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 20000);
        SSKPlatform.toast(L('تم تحويل وتنزيل الصورة!', 'Image converted and downloaded!'), 'success');
      } catch (err) {
        log.error('Image export failed', { error: err.message });
        SSKPlatform.toast(err.message, 'error');
      }
    });

    document.getElementById('imgCopyClipBtn').addEventListener('click', async () => {
      try {
        const outCanvas = renderFinalExportCanvas();
        const pngBlob = await new Promise(resolve => outCanvas.toBlob(resolve, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        SSKPlatform.toast(L('تم نسخ الصورة إلى الحافظة!', 'Image copied to clipboard!'), 'success');
      } catch (_) {
        SSKPlatform.toast(L('المتصفح لا يدعم نسخ الصور مباشرة.', 'Clipboard image copy not supported here.'), 'error');
      }
    });
  }

  let pasteBound = false;
  function ensurePasteListener() {
    if (pasteBound) return;
    pasteBound = true;
    window.addEventListener('paste', e => {
      if (!st.mountEl || !document.body.contains(st.mountEl)) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) {
            loadImageFile(f);
            break;
          }
        }
      }
    });
  }

  global.SSKImageStudio = {
    mount(mountEl, cfg) {
      st.mountEl = mountEl;
      st.cfg = cfg;
      ensurePasteListener();
      render();
    }
  };
})(window);
