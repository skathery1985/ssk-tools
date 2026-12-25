/* ==========================================================================
   SSK Labs — Media & Video Studio Workspace
   Features: Social URL (yt-dlp) + Local Upload, Trim, Social Crop,
             Chroma Key / Green Screen Replacer (Live Preview + Eyedropper),
             Draggable Text/Image Watermark, Audio Studio, MP4 / MP3 / GIF.
   ========================================================================== */

(function () {
  'use strict';

  const UI_ICONS = {
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    pipette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    audio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    waveform: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h2"/><path d="M6 8v8"/><path d="M10 4v16"/><path d="M14 7v10"/><path d="M18 5v14"/><path d="M22 12h-2"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="8" y1="22" x2="16" y2="22"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>'
  };

  let cfg = null;
  let chromaRafId = null;
  const chromaWorkCanvas = document.createElement('canvas');

  const state = {
    sourceTab: null, // null (3-card directory) | 'video' | 'audio' | 'image'
    videoSourceMode: 'link', // 'link' | 'file'
    acquiring: false,
    acquireStatus: '',
    uploadProgress: null,
    social: {
      url: '',
      mode: null,
      quality: null
    },
    source: null,
    waveform: {
      loading: false,
      peaks: [],
      token: 0
    },
    playback: {
      currentTime: 0,
      playing: false,
      loopTrim: true
    },
    edit: {
      trimStart: 0,
      trimEnd: 0,
      cropPreset: null,
      cropNorm: { x: 0, y: 0, w: 1, h: 1 },
      format: null,
      resolution: null,
      qualityTierId: null,
      speed: 1,
      preservePitch: true,
      pitchSemitones: 0,
      voiceThickness: 0,
      audioPreset: null,
      normalizeAudio: false,
      reverseAudio: false,
      gifFps: null,
      gifWidth: null,
      mute: false,
      volume: 100,
      fadeIn: 0,
      fadeOut: 0,
      mp3Bitrate: null
    },
    reversed: {
      building: false,
      file: null,
      url: null
    },
    voicePreview: {
      running: false,
      url: null
    },
    recorder: {
      active: false,
      startedAt: 0,
      elapsedSec: 0,
      stream: null,
      mediaRecorder: null,
      chunks: [],
      analyser: null,
      audioCtx: null,
      rafId: null,
      timerId: null
    },
    chroma: {
      enabled: false,
      livePreview: true,
      picking: false,
      keyColor: null,
      similarity: 0.2,
      blend: 0.06,
      despill: true,
      bgMode: 'color', // 'color' | 'media'
      bgColor: null,
      bgBlur: 0,
      bgBlob: null,
      bgAssetName: null,
      bgIsImage: true,
      bgPreviewUrl: null,
      bgPreviewEl: null // HTMLImageElement or HTMLVideoElement
    },
    watermark: {
      enabled: false,
      mode: 'text', // 'text' | 'image'
      text: '',
      fontFamily: null,
      textColor: null,
      bgBox: true,
      bgColor: null,
      opacity: 0.85,
      scale: 0.22,
      position: 'br',
      normX: 0.74,
      normY: 0.84,
      aspectWH: 3.0, // width / height ratio of active watermark graphic
      previewDataUrl: null,
      textPngBlob: null,
      textDirty: true,
      imageBlob: null,
      imageName: null,
      imagePreviewUrl: null
    },
    job: {
      running: false,
      statusText: '',
      progress: 0,
      command: '',
      logs: '',
      showLogs: false,
      result: null
    }
  };

  function tr(key) {
    const lang = SSKPlatform.getLang();
    return SSKPlatform.requireValue(cfg, `i18n.${lang}.${key}`);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/"/g, '&quot;');
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
  }

  function formatTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(s / 60);
    const rem = (s % 60).toFixed(1);
    return `${String(mins).padStart(2, '0')}:${rem.padStart(4, '0')}`;
  }

  function hexToRgbTuple(hex) {
    const clean = String(hex).replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }

  function detectSocialPlatform(rawUrl) {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      const found = cfg.socialPlatforms.find(p => p.hosts.some(h => host === h || host.endsWith('.' + h)));
      return found ? found.label : tr('unknownPlatform');
    } catch (_) {
      return null;
    }
  }

  function initStateFromConfig() {
    const extCfg = SSKPlatform.requireValue(cfg, 'extraction');
    state.social.mode = extCfg.defaultDownloadMode;
    state.social.quality = extCfg.defaultQuality;

    state.edit.cropPreset = SSKPlatform.requireValue(cfg, 'defaultCropPreset');
    state.edit.format = SSKPlatform.requireValue(cfg, 'defaultOutputFormat');
    state.edit.resolution = SSKPlatform.requireValue(cfg, 'defaultResolution');
    state.edit.qualityTierId = SSKPlatform.requireValue(cfg, 'defaultQualityTier');
    state.edit.speed = SSKPlatform.requireValue(cfg, 'defaultSpeed');
    state.edit.preservePitch = SSKPlatform.requireValue(cfg, 'defaultPreservePitch');
    state.edit.pitchSemitones = SSKPlatform.requireValue(cfg, 'pitchSemitoneRange.default');
    state.edit.voiceThickness = SSKPlatform.requireValue(cfg, 'thicknessRange.default');
    state.edit.audioPreset = SSKPlatform.requireValue(cfg, 'defaultAudioPreset');
    state.edit.normalizeAudio = false;
    state.edit.reverseAudio = false;
    state.edit.mp3Bitrate = SSKPlatform.requireValue(cfg, 'defaultMp3Bitrate');

    const gifOpts = SSKPlatform.requireValue(cfg, 'gifOptions');
    state.edit.gifFps = gifOpts.defaultFpsChoice;
    state.edit.gifWidth = gifOpts.defaultWidth;

    const audLim = SSKPlatform.requireValue(cfg, 'audioLimits');
    state.edit.volume = audLim.defaultVolume;
    state.edit.fadeIn = audLim.defaultFadeIn;
    state.edit.fadeOut = audLim.defaultFadeOut;

    const chDef = SSKPlatform.requireValue(cfg, 'chromaDefaults');
    state.chroma.enabled = chDef.enabled;
    state.chroma.livePreview = chDef.livePreview;
    state.chroma.keyColor = chDef.keyColor;
    state.chroma.similarity = chDef.similarity;
    state.chroma.blend = chDef.blend;
    state.chroma.despill = chDef.despill;
    state.chroma.bgMode = chDef.bgMode;
    state.chroma.bgColor = chDef.bgColor;
    state.chroma.bgBlur = chDef.bgBlur;

    const wmDef = SSKPlatform.requireValue(cfg, 'watermarkDefaults');
    state.watermark.enabled = wmDef.enabled;
    state.watermark.mode = wmDef.mode;
    state.watermark.text = wmDef.text;
    state.watermark.fontFamily = wmDef.fontFamily;
    state.watermark.textColor = wmDef.textColor;
    state.watermark.bgBox = wmDef.bgBox;
    state.watermark.bgColor = wmDef.bgColor;
    state.watermark.opacity = wmDef.opacity;
    state.watermark.scale = wmDef.scale;
    state.watermark.position = wmDef.position;
  }

  function revokeActiveResultUrl() {
    if (state.job.result && state.job.result.previewUrl && state.job.result.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(state.job.result.previewUrl);
    }
    if (state.voicePreview.url) {
      URL.revokeObjectURL(state.voicePreview.url);
      state.voicePreview.url = null;
    }
  }

  function revokeActiveSourceUrl() {
    if (state.source && state.source.streamUrl && state.source.streamUrl.startsWith('blob:')) {
      URL.revokeObjectURL(state.source.streamUrl);
    }
    if (state.reversed.url) {
      URL.revokeObjectURL(state.reversed.url);
    }
    state.reversed = { building: false, file: null, url: null };
  }

  function resetCompositingAssets() {
    if (state.chroma.bgPreviewUrl) URL.revokeObjectURL(state.chroma.bgPreviewUrl);
    state.chroma.bgBlob = null;
    state.chroma.bgAssetName = null;
    state.chroma.bgPreviewUrl = null;
    state.chroma.bgPreviewEl = null;

    if (state.watermark.imagePreviewUrl) URL.revokeObjectURL(state.watermark.imagePreviewUrl);
    state.watermark.imageBlob = null;
    state.watermark.imageName = null;
    state.watermark.imagePreviewUrl = null;
    state.watermark.textDirty = true;
  }

  function isAudioEditorMode() {
    return Boolean(state.source && (state.sourceTab === 'audio' || !state.source.hasVideo));
  }

  function buildFallbackPeaks(barCount) {
    const out = [];
    for (let i = 0; i < barCount; i++) {
      const wave = 0.38 + 0.28 * Math.sin(i * 0.27) + 0.16 * Math.cos(i * 0.71);
      out.push(Math.max(0.12, Math.min(0.95, wave)));
    }
    return out;
  }

  async function loadWaveformForSource(file) {
    const barCount = SSKPlatform.requireValue(cfg, 'waveformBars');
    const tok = ++state.waveform.token;
    state.waveform.loading = true;
    state.waveform.peaks = buildFallbackPeaks(barCount);
    drawWaveformCanvas();

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || !file) {
      state.waveform.loading = false;
      drawWaveformCanvas();
      return;
    }

    let decodeCtx = null;
    try {
      const buf = await file.arrayBuffer();
      if (tok !== state.waveform.token) return;
      decodeCtx = new AudioCtx();
      const audioBuf = await decodeCtx.decodeAudioData(buf.slice(0));
      if (tok !== state.waveform.token) return;

      const ch0 = audioBuf.getChannelData(0);
      const ch1 = audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1) : null;
      const totalSamples = ch0.length;
      const blockSize = Math.max(1, Math.floor(totalSamples / barCount));
      const stride = Math.max(1, Math.floor(blockSize / 64));
      const rawPeaks = new Array(barCount);
      let maxPeak = 0.001;

      for (let b = 0; b < barCount; b++) {
        const start = b * blockSize;
        const end = Math.min(totalSamples, start + blockSize);
        let sumSq = 0;
        let peak = 0;
        let count = 0;
        for (let i = start; i < end; i += stride) {
          const s = ch1 ? (Math.abs(ch0[i]) + Math.abs(ch1[i])) * 0.5 : Math.abs(ch0[i]);
          if (s > peak) peak = s;
          sumSq += s * s;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        const blended = peak * 0.55 + rms * 0.45;
        rawPeaks[b] = blended;
        if (blended > maxPeak) maxPeak = blended;
      }

      state.waveform.peaks = rawPeaks.map(v => Math.max(0.08, Math.min(1, v / maxPeak)));
    } catch (_) {
      if (tok === state.waveform.token) {
        state.waveform.peaks = buildFallbackPeaks(barCount);
      }
    } finally {
      if (decodeCtx && typeof decodeCtx.close === 'function') {
        decodeCtx.close().catch(() => {});
      }
      if (tok === state.waveform.token) {
        state.waveform.loading = false;
        const statusEl = document.getElementById('msWaveStatus');
        if (statusEl) statusEl.textContent = `${state.edit.speed.toFixed(2)}x`;
        drawWaveformCanvas();
      }
    }
  }

  function drawWaveformCanvas() {
    const canvas = document.getElementById('msWaveCanvas');
    if (!canvas || !state.source) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(240, Math.round(rect.width || 560));
    const cssH = Math.max(100, Math.round(rect.height || 148));
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Subtle center baseline
    const midY = cssH / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(cssW, midY);
    ctx.stroke();

    const peaks = state.waveform.peaks.length
      ? state.waveform.peaks
      : buildFallbackPeaks(SSKPlatform.requireValue(cfg, 'waveformBars'));
    const n = peaks.length;
    const dur = Math.max(0.1, state.source.duration || 1);
    const startFrac = state.edit.trimStart / dur;
    const endFrac = state.edit.trimEnd / dur;
    const curFrac = state.playback.currentTime / dur;

    const padX = 6;
    const usableW = Math.max(10, cssW - padX * 2);
    const slotW = usableW / n;
    const barW = Math.max(1.5, Math.min(5, slotW * 0.64));
    const maxBarH = cssH * 0.80;

    for (let i = 0; i < n; i++) {
      const barFrac = (i + 0.5) / n;
      const amp = state.edit.reverseAudio ? peaks[n - 1 - i] : peaks[i];
      const h = Math.max(4, amp * maxBarH);
      const x = padX + i * slotW + (slotW - barW) * 0.5;
      const y = midY - h * 0.5;

      if (barFrac < startFrac || barFrac > endFrac) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      } else if (barFrac <= curFrac) {
        ctx.fillStyle = '#f97316';
      } else {
        ctx.fillStyle = '#e7e5e0';
      }
      ctx.fillRect(x, y, barW, h);
    }
  }

  function formatThicknessReadout(val) {
    const n = Number(val) || 0;
    if (n > 0) return `+${n} (${tr('thicknessThickTag')})`;
    if (n < 0) return `${n} (${tr('thicknessThinTag')})`;
    return `0 (${tr('thicknessNeutralTag')})`;
  }

  function formatPitchReadout(val) {
    const n = Number(val) || 0;
    const sign = n > 0 ? '+' : '';
    return `${sign}${n.toFixed(1)} ${tr('unitSemitone')}`;
  }

  function applyLiveMediaPlaybackSettings(mediaEl) {
    if (!mediaEl) return;
    mediaEl.playbackRate = Number(state.edit.speed) || 1;
    const keepPitch = Boolean(state.edit.preservePitch);
    if ('preservesPitch' in mediaEl) mediaEl.preservesPitch = keepPitch;
    if ('mozPreservesPitch' in mediaEl) mediaEl.mozPreservesPitch = keepPitch;
    if ('webkitPreservesPitch' in mediaEl) mediaEl.webkitPreservesPitch = keepPitch;

    const volRatio = Math.max(0, Number(state.edit.volume) / 100);
    const hasActiveDsp = Boolean(mediaEl._sskDspEngine)
      || Math.abs(Number(state.edit.pitchSemitones) || 0) > 0.01
      || Math.abs(Number(state.edit.voiceThickness) || 0) >= 0.5
      || (state.edit.audioPreset && state.edit.audioPreset !== 'none')
      || volRatio > 1.001;

    if (hasActiveDsp && window.SSKVoiceDSP) {
      const engine = window.SSKVoiceDSP.attach(mediaEl);
      if (engine) {
        engine.applyParams(state.edit);
        engine.resume();
        return;
      }
    }

    mediaEl.volume = Math.min(1, volRatio);
  }

  function activateSource(sourceDescriptor) {
    stopChromaLoop();
    revokeActiveSourceUrl();
    revokeActiveResultUrl();
    resetCompositingAssets();
    state.source = sourceDescriptor;
    state.playback.currentTime = 0;
    state.playback.playing = false;

    state.edit.trimStart = 0;
    state.edit.trimEnd = Math.max(0.2, Number(sourceDescriptor.duration) || 0);
    state.edit.cropPreset = SSKPlatform.requireValue(cfg, 'defaultCropPreset');
    state.edit.cropNorm = { x: 0, y: 0, w: 1, h: 1 };
    state.edit.speed = SSKPlatform.requireValue(cfg, 'defaultSpeed');
    state.edit.preservePitch = SSKPlatform.requireValue(cfg, 'defaultPreservePitch');
    state.edit.pitchSemitones = SSKPlatform.requireValue(cfg, 'pitchSemitoneRange.default');
    state.edit.voiceThickness = SSKPlatform.requireValue(cfg, 'thicknessRange.default');
    state.edit.audioPreset = SSKPlatform.requireValue(cfg, 'defaultAudioPreset');
    state.edit.normalizeAudio = false;
    state.edit.reverseAudio = false;

    const audioFormats = cfg.audioOutputFormats.map(f => f.id);
    if (state.sourceTab === 'audio' || !sourceDescriptor.hasVideo) {
      if (!audioFormats.includes(state.edit.format)) {
        state.edit.format = SSKPlatform.requireValue(cfg, 'defaultAudioFormat');
      }
      loadWaveformForSource(sourceDescriptor.sourceFile);
    } else {
      if (!['mp4', 'mp3', 'gif'].includes(state.edit.format)) {
        state.edit.format = SSKPlatform.requireValue(cfg, 'defaultOutputFormat');
      }
      if (!sourceDescriptor.hasAudio && state.edit.format === 'mp3') {
        state.edit.format = 'mp4';
      }
    }

    state.job.result = null;
    state.job.command = '';
    state.job.logs = '';
    rebuildTextWatermarkGraphic();
    snapWatermarkToPreset(state.watermark.position || 'br');
    renderWorkspace();
  }

  /* ---------- Text & Image Watermark Graphic Builder ---------- */
  function rebuildTextWatermarkGraphic() {
    const wm = state.watermark;
    const text = (wm.text || '').trim() || ' ';
    const fontSize = 68;
    const padX = wm.bgBox ? 34 : 10;
    const padY = wm.bgBox ? 20 : 8;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const fontSpec = `800 ${fontSize}px "${wm.fontFamily}", Tajawal, sans-serif`;
    ctx.font = fontSpec;

    const lines = text.split('\n');
    const widths = lines.map(ln => ctx.measureText(ln).width);
    const maxW = Math.max(40, Math.ceil(Math.max(...widths)));
    const lineH = Math.round(fontSize * 1.32);
    const totalW = maxW + padX * 2;
    const totalH = lines.length * lineH + padY * 2;

    canvas.width = totalW;
    canvas.height = totalH;

    if (wm.bgBox) {
      ctx.fillStyle = wm.bgColor;
      const r = 16;
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(totalW - r, 0);
      ctx.quadraticCurveTo(totalW, 0, totalW, r);
      ctx.lineTo(totalW, totalH - r);
      ctx.quadraticCurveTo(totalW, totalH, totalW - r, totalH);
      ctx.lineTo(r, totalH);
      ctx.quadraticCurveTo(0, totalH, 0, totalH - r);
      ctx.lineTo(0, r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.font = fontSpec;
    ctx.fillStyle = wm.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = /[\u0590-\u08FF]/.test(text) ? 'rtl' : 'ltr';

    if (!wm.bgBox) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 2;
    }

    lines.forEach((ln, idx) => {
      const cy = padY + idx * lineH + lineH / 2;
      ctx.fillText(ln, totalW / 2, cy);
    });

    wm.aspectWH = totalW / Math.max(1, totalH);
    wm.previewDataUrl = canvas.toDataURL('image/png');
    wm.textDirty = true;
    canvas.toBlob(blob => {
      wm.textPngBlob = blob;
    }, 'image/png');
  }

  function getActiveOutputAspectRatio() {
    if (!state.source || !state.source.hasVideo) return 16 / 9;
    const crop = getCropPixelRect();
    if (crop.enabled && crop.w > 0 && crop.h > 0) {
      return crop.w / crop.h;
    }
    return state.source.width / Math.max(1, state.source.height);
  }

  function getWatermarkHeightNorm() {
    const outAspect = getActiveOutputAspectRatio();
    const wmAspect = Math.max(0.1, state.watermark.aspectWH || 1);
    return Math.min(0.95, state.watermark.scale * (outAspect / wmAspect));
  }

  function snapWatermarkToPreset(posId) {
    state.watermark.position = posId;
    const marginX = SSKPlatform.requireValue(cfg, 'watermarkDefaults.marginNorm');
    const outAspect = getActiveOutputAspectRatio();
    const marginY = Math.min(0.15, marginX * outAspect);
    const wNorm = state.watermark.scale;
    const hNorm = getWatermarkHeightNorm();

    let nx = marginX;
    let ny = marginY;

    if (posId[1] === 'c') nx = Math.max(0, (1 - wNorm) / 2);
    else if (posId[1] === 'r') nx = Math.max(0, 1 - wNorm - marginX);

    if (posId[0] === 'c') ny = Math.max(0, (1 - hNorm) / 2);
    else if (posId[0] === 'b') ny = Math.max(0, 1 - hNorm - marginY);

    state.watermark.normX = Math.max(0, Math.min(1 - wNorm, nx));
    state.watermark.normY = Math.max(0, Math.min(1 - hNorm, ny));
  }

  async function rasterizeImageFileToPngIfSvg(file) {
    const isSvg = /\.svg$/i.test(file.name) || file.type === 'image/svg+xml';
    if (!isSvg) return file;

    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
        img.src = url;
      });
      const w = Math.max(256, img.naturalWidth || 512);
      const h = Math.round(w * ((img.naturalHeight || 512) / Math.max(1, img.naturalWidth || 512)));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      return new File([blob], file.name.replace(/\.svg$/i, '.png'), { type: 'image/png' });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* ---------- Live Chroma Key Canvas Renderer ---------- */
  function drawCoverBackground(ctx, el, elemW, elemH, destW, destH, blurPx) {
    ctx.save();
    if (blurPx > 0) {
      ctx.filter = `blur(${blurPx}px)`;
    }
    const scale = Math.max(destW / Math.max(1, elemW), destH / Math.max(1, elemH));
    const sw = elemW * scale;
    const sh = elemH * scale;
    const dx = (destW - sw) / 2;
    const dy = (destH - sh) / 2;
    ctx.drawImage(el, dx, dy, sw, sh);
    ctx.restore();
  }

  function renderChromaPreviewFrame() {
    const canvas = document.getElementById('msChromaCanvas');
    const videoEl = document.getElementById('msVideoEl');
    if (!canvas || !videoEl || !state.source || !state.source.hasVideo) return;

    if (!state.chroma.enabled || !state.chroma.livePreview) {
      canvas.classList.add('hidden');
      return;
    }

    if (videoEl.readyState < 2 || !videoEl.videoWidth) return;
    canvas.classList.remove('hidden');

    const maxPreviewW = 540;
    const scale = Math.min(1, maxPreviewW / videoEl.videoWidth);
    const w = Math.max(2, Math.round(videoEl.videoWidth * scale));
    const h = Math.max(2, Math.round(videoEl.videoHeight * scale));

    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      chromaWorkCanvas.width = w;
      chromaWorkCanvas.height = h;
    }

    const workCtx = chromaWorkCanvas.getContext('2d', { willReadFrequently: true });
    workCtx.drawImage(videoEl, 0, 0, w, h);
    const frame = workCtx.getImageData(0, 0, w, h);
    const px = frame.data;

    const [kr, kg, kb] = hexToRgbTuple(state.chroma.keyColor);
    const sim = state.chroma.similarity;
    const blend = Math.max(0.001, state.chroma.blend);
    const despill = state.chroma.despill;
    const maxDist = 441.6729559; // sqrt(255^2 * 3)

    for (let i = 0; i < px.length; i += 4) {
      const r = px[i];
      let g = px[i + 1];
      const b = px[i + 2];
      const dist = Math.hypot(r - kr, g - kg, b - kb) / maxDist;

      if (dist <= sim) {
        px[i + 3] = 0;
      } else if (dist < sim + blend) {
        px[i + 3] = Math.round(255 * ((dist - sim) / blend));
        if (despill && g > Math.max(r, b)) {
          px[i + 1] = Math.round((r + b) * 0.5 + (g - (r + b) * 0.5) * 0.35);
        }
      } else if (despill && dist < sim + blend + 0.08 && g > Math.max(r, b)) {
        px[i + 1] = Math.round((r + b) * 0.5 + (g - (r + b) * 0.5) * 0.6);
      }
    }
    workCtx.putImageData(frame, 0, 0);

    const outCtx = canvas.getContext('2d');
    outCtx.clearRect(0, 0, w, h);

    if (state.chroma.bgMode === 'media' && state.chroma.bgPreviewEl) {
      const bgEl = state.chroma.bgPreviewEl;
      const bw = bgEl.videoWidth || bgEl.naturalWidth || w;
      const bh = bgEl.videoHeight || bgEl.naturalHeight || h;
      drawCoverBackground(outCtx, bgEl, bw, bh, w, h, state.chroma.bgBlur * scale);
    } else {
      outCtx.fillStyle = state.chroma.bgColor;
      outCtx.fillRect(0, 0, w, h);
    }

    outCtx.drawImage(chromaWorkCanvas, 0, 0);
  }

  function startChromaLoop() {
    stopChromaLoop();
    const tick = () => {
      const videoEl = document.getElementById('msVideoEl');
      if (!videoEl || videoEl.paused || videoEl.ended || !state.chroma.enabled || !state.chroma.livePreview) {
        chromaRafId = null;
        return;
      }
      renderChromaPreviewFrame();
      chromaRafId = requestAnimationFrame(tick);
    };
    chromaRafId = requestAnimationFrame(tick);
  }

  function stopChromaLoop() {
    if (chromaRafId !== null) {
      cancelAnimationFrame(chromaRafId);
      chromaRafId = null;
    }
  }

  function sampleVideoColorAtEvent(e, videoWrap, videoEl) {
    const rect = videoWrap.getBoundingClientRect();
    if (!rect.width || !rect.height || !videoEl.videoWidth) return;
    const fx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const fy = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const px = Math.floor(fx * (videoEl.videoWidth - 1));
    const py = Math.floor(fy * (videoEl.videoHeight - 1));

    const c = document.createElement('canvas');
    c.width = videoEl.videoWidth;
    c.height = videoEl.videoHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(videoEl, 0, 0);

    const x0 = Math.max(0, px - 1);
    const y0 = Math.max(0, py - 1);
    const sw = Math.min(3, videoEl.videoWidth - x0);
    const sh = Math.min(3, videoEl.videoHeight - y0);
    const data = ctx.getImageData(x0, y0, sw, sh).data;

    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
    const hex = rgbToHex(r / count, g / count, b / count);
    state.chroma.keyColor = hex;
    state.chroma.picking = false;
    state.chroma.enabled = true;
    SSKPlatform.toast(`${tr('colorSampledToast')} ${hex.toUpperCase()}`, 'success');
    renderWorkspace();
  }

  /* ---------- Crop Geometry ---------- */
  function applyCropPresetGeometry(presetId) {
    state.edit.cropPreset = presetId;
    if (!state.source || presetId === 'none' || !state.source.width || !state.source.height) {
      state.edit.cropNorm = { x: 0, y: 0, w: 1, h: 1 };
    } else if (presetId === 'free') {
      state.edit.cropNorm = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
    } else {
      const preset = cfg.cropPresets.find(p => p.id === presetId);
      if (preset && preset.w > 0) {
        const targetRatio = preset.w / preset.h;
        const sourceRatio = state.source.width / state.source.height;
        let nw, nh;
        if (sourceRatio > targetRatio) {
          nh = 1;
          nw = (targetRatio * state.source.height) / state.source.width;
        } else {
          nw = 1;
          nh = (state.source.width / targetRatio) / state.source.height;
        }
        state.edit.cropNorm = { x: (1 - nw) / 2, y: (1 - nh) / 2, w: nw, h: nh };
      }
    }
    if (state.watermark.position) {
      snapWatermarkToPreset(state.watermark.position);
    }
  }

  function getCropPixelRect() {
    if (!state.source || !state.source.hasVideo) {
      return { enabled: false, x: 0, y: 0, w: 0, h: 0 };
    }
    const W = state.source.width;
    const H = state.source.height;
    const c = state.edit.cropNorm;
    return {
      enabled: state.edit.cropPreset !== 'none',
      x: Math.round(c.x * W),
      y: Math.round(c.y * H),
      w: Math.round(c.w * W),
      h: Math.round(c.h * H)
    };
  }

  function triggerDownloadUrl(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    if (filename) a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ---------- Source & Asset Handlers (100% Browser-Side FFmpeg + Stateless Social Stream) ---------- */
  function updateAcquireProgressDom(frac, statusText) {
    state.uploadProgress = frac;
    if (statusText) state.acquireStatus = statusText;
    const pctEl = document.getElementById('msAcquirePct');
    const fillEl = document.getElementById('msAcquireFill');
    const lblEl = document.getElementById('msAcquireStatusLbl');
    if (lblEl && statusText) lblEl.textContent = statusText;
    if (pctEl && frac !== null) pctEl.textContent = `${Math.round(frac * 100)}%`;
    if (fillEl && frac !== null) fillEl.style.width = `${Math.round(frac * 100)}%`;
  }

  async function handleAcquireSocialUrl(openInEditor) {
    const url = state.social.url.trim();
    if (!/^https?:\/\/.+/i.test(url)) {
      SSKPlatform.toast(tr('errInvalidUrl'), 'error');
      return;
    }

    state.acquiring = true;
    state.acquireStatus = tr('fetchingStatus');
    state.uploadProgress = 0.05;
    renderWorkspace();

    try {
      const wasmCfg = SSKPlatform.requireValue(cfg, 'wasmEngine');
      const fetched = await SSKMediaApi.fetchSocialStream(
        cfg.endpoints,
        {
          url,
          mode: state.social.mode,
          quality: state.social.quality
        },
        frac => updateAcquireProgressDom(frac),
        tr('errStaticServer')
      );

      let workingFile = fetched.file;
      let workingFilename = fetched.filename;

      if (fetched.audioBlob) {
        const muxed = await SSKBrowserFFmpeg.muxVideoAndAudio(
          wasmCfg,
          fetched.file,
          fetched.filename,
          fetched.audioBlob,
          fetched.audioFilename,
          prog => {
            const lbl = prog.phase === 'engine' ? tr('loadingEngineStatus') : tr('processingMediaStatus');
            updateAcquireProgressDom(prog.fraction, lbl);
          }
        );
        workingFile = muxed.file;
        workingFilename = muxed.filename;
      }

      if (openInEditor) {
        if (!fetched.serverMuxed && state.social.mode === 'mute') {
          const muted = await SSKBrowserFFmpeg.quickPostProcessSocial(
            wasmCfg,
            workingFile,
            workingFilename,
            'mute',
            prog => {
              const lbl = prog.phase === 'engine' ? tr('loadingEngineStatus') : tr('processingMediaStatus');
              updateAcquireProgressDom(prog.fraction, lbl);
            }
          );
          workingFilename = muted.filename;
          workingFile = new File([muted.blob], muted.filename, { type: muted.blob.type || 'video/mp4' });
        }

        state.acquiring = false;
        state.uploadProgress = null;
        await handleLocalFileUpload(workingFile, {
          title: fetched.title,
          platform: fetched.platform,
          filename: workingFilename
        });
      } else {
        let outBlob = workingFile;
        let outFilename = workingFilename;

        if (!fetched.serverMuxed && (state.social.mode === 'audio' || state.social.mode === 'mute')) {
          const processed = await SSKBrowserFFmpeg.quickPostProcessSocial(
            wasmCfg,
            workingFile,
            workingFilename,
            state.social.mode,
            prog => {
              const lbl = prog.phase === 'engine' ? tr('loadingEngineStatus') : tr('processingMediaStatus');
              updateAcquireProgressDom(prog.fraction, lbl);
            }
          );
          outBlob = processed.blob;
          outFilename = processed.filename;
        }

        state.acquiring = false;
        state.uploadProgress = null;
        renderWorkspace();

        const dlUrl = URL.createObjectURL(outBlob);
        triggerDownloadUrl(dlUrl, outFilename);
        setTimeout(() => URL.revokeObjectURL(dlUrl), 60000);
        SSKPlatform.toast(tr('directDlToast'), 'success');
      }
    } catch (err) {
      state.acquiring = false;
      state.uploadProgress = null;
      renderWorkspace();
      SSKPlatform.toast(err.message, 'error');
    }
  }

  function encodeAudioBufferToWavBlob(audioBuf) {
    const numCh = Math.min(2, audioBuf.numberOfChannels || 1);
    const sampleRate = audioBuf.sampleRate || 44100;
    const numFrames = audioBuf.length;
    const bytesPerSample = 2;
    const dataSize = numFrames * numCh * bytesPerSample;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset, s) => {
      for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numCh * bytesPerSample, true);
    view.setUint16(32, numCh * bytesPerSample, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    const channels = [];
    for (let c = 0; c < numCh; c++) channels.push(audioBuf.getChannelData(c));

    let pos = 44;
    for (let i = 0; i < numFrames; i++) {
      for (let c = 0; c < numCh; c++) {
        const sample = Math.max(-1, Math.min(1, channels[c][i]));
        view.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
        pos += 2;
      }
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  function releaseRecorderResources() {
    const rec = state.recorder;
    if (rec.rafId !== null) {
      cancelAnimationFrame(rec.rafId);
      rec.rafId = null;
    }
    if (rec.timerId !== null) {
      clearInterval(rec.timerId);
      rec.timerId = null;
    }
    if (rec.stream) {
      rec.stream.getTracks().forEach(track => track.stop());
      rec.stream = null;
    }
    if (rec.audioCtx && typeof rec.audioCtx.close === 'function') {
      rec.audioCtx.close().catch(() => {});
      rec.audioCtx = null;
    }
    rec.analyser = null;
    rec.mediaRecorder = null;
    rec.active = false;
  }

  function drawMicMeterLoop() {
    const rec = state.recorder;
    if (!rec.active || !rec.analyser) return;
    const canvas = document.getElementById('msMicMeterCanvas');
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = Math.max(200, Math.round(rect.width || 420));
      const cssH = Math.max(40, Math.round(rect.height || 54));
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const data = new Uint8Array(rec.analyser.frequencyBinCount);
      rec.analyser.getByteTimeDomainData(data);

      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const sliceW = cssW / data.length;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        const y = (cssH / 2) + v * (cssH * 0.44);
        if (i === 0) ctx.moveTo(0, y);
        else ctx.lineTo(i * sliceW, y);
      }
      ctx.stroke();
    }
    rec.rafId = requestAnimationFrame(drawMicMeterLoop);
  }

  async function startMicRecording() {
    if (state.recorder.active || state.acquiring) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      SSKPlatform.toast(tr('errMicUnsupported'), 'error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const chosenMime = candidates.find(m => MediaRecorder.isTypeSupported(m)) || '';
      const mr = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);

      const rec = state.recorder;
      rec.active = true;
      rec.stream = stream;
      rec.mediaRecorder = mr;
      rec.chunks = [];
      rec.startedAt = Date.now();
      rec.elapsedSec = 0;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        rec.audioCtx = new AudioCtx();
        const micSrc = rec.audioCtx.createMediaStreamSource(stream);
        rec.analyser = rec.audioCtx.createAnalyser();
        rec.analyser.fftSize = 512;
        micSrc.connect(rec.analyser);
      }

      mr.ondataavailable = ev => {
        if (ev.data && ev.data.size > 0) {
          rec.chunks.push(ev.data);
        }
      };

      mr.start(250);
      renderWorkspace();
      drawMicMeterLoop();

      rec.timerId = setInterval(() => {
        rec.elapsedSec = (Date.now() - rec.startedAt) / 1000;
        const el = document.getElementById('msRecTimeVal');
        if (el) el.textContent = formatTime(rec.elapsedSec);
      }, 100);
    } catch (err) {
      releaseRecorderResources();
      SSKLogger.warn('MediaStudio', 'Microphone recording failed', err.message);
      SSKPlatform.toast(tr('errMicDenied'), 'error');
    }
  }

  function cancelMicRecording() {
    const rec = state.recorder;
    if (rec.mediaRecorder && rec.mediaRecorder.state !== 'inactive') {
      rec.mediaRecorder.onstop = null;
      try { rec.mediaRecorder.stop(); } catch (_) {}
    }
    rec.chunks = [];
    releaseRecorderResources();
    renderWorkspace();
  }

  async function stopMicRecordingAndEdit() {
    const rec = state.recorder;
    if (!rec.active || !rec.mediaRecorder) return;

    const mr = rec.mediaRecorder;
    const mime = mr.mimeType || 'audio/webm';
    const recordedChunks = rec.chunks;

    await new Promise(resolve => {
      mr.onstop = resolve;
      try { mr.stop(); } catch (_) { resolve(); }
    });

    releaseRecorderResources();
    const rawBlob = new Blob(recordedChunks, { type: mime });
    if (!rawBlob.size) {
      renderWorkspace();
      return;
    }

    const stamp = Math.floor(Date.now() / 1000);
    const title = `${tr('micTrackTitle')} ${stamp}`;
    let finalFile = null;

    // Decode to crisp 16-bit PCM WAV for exact duration & instant seeking in all browsers
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      let decCtx = null;
      try {
        decCtx = new AudioCtx();
        const ab = await rawBlob.arrayBuffer();
        const audioBuf = await decCtx.decodeAudioData(ab.slice(0));
        const wavBlob = encodeAudioBufferToWavBlob(audioBuf);
        finalFile = new File([wavBlob], `mic-recording-${stamp}.wav`, { type: 'audio/wav' });
      } catch (_) {
        finalFile = null;
      } finally {
        if (decCtx && typeof decCtx.close === 'function') {
          decCtx.close().catch(() => {});
        }
      }
    }

    if (!finalFile) {
      const ext = mime.includes('mp4') ? 'm4a' : (mime.includes('ogg') ? 'ogg' : 'webm');
      finalFile = new File([rawBlob], `mic-recording-${stamp}.${ext}`, { type: mime });
    }

    await handleLocalFileUpload(finalFile, {
      title,
      platform: 'Mic',
      filename: finalFile.name
    });
  }

  async function ensureReversedAudioReady() {
    if (!state.source || !state.source.sourceFile) return null;
    if (state.reversed.url && state.reversed.file) return state.reversed.url;
    if (state.reversed.building) return null;

    state.reversed.building = true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let decCtx = null;
    try {
      if (AudioCtx) {
        decCtx = new AudioCtx();
        const ab = await state.source.sourceFile.arrayBuffer();
        const audioBuf = await decCtx.decodeAudioData(ab.slice(0));
        for (let ch = 0; ch < audioBuf.numberOfChannels; ch++) {
          audioBuf.getChannelData(ch).reverse();
        }
        const wavBlob = encodeAudioBufferToWavBlob(audioBuf);
        const revFile = new File([wavBlob], 'reversed-source.wav', { type: 'audio/wav' });
        const revUrl = URL.createObjectURL(wavBlob);
        state.reversed.file = revFile;
        state.reversed.url = revUrl;
        return revUrl;
      }
    } catch (err) {
      SSKLogger.warn('MediaStudio', 'WebAudio reverse decode failed, falling back to FFmpeg areverse', err.message);
      try {
        const wasmCfg = SSKPlatform.requireValue(cfg, 'wasmEngine');
        const res = await SSKBrowserFFmpeg.transcode(wasmCfg, {
          sourceFile: state.source.sourceFile,
          hasVideo: false,
          hasAudio: true,
          sourceWidth: 0,
          sourceHeight: 0,
          exportPrefix: 'SSK-REV',
          trimStart: 0,
          trimEnd: Math.max(0.2, state.source.duration || 1),
          outputFormat: 'wav',
          speed: 1,
          preservePitch: true,
          pitchSemitones: 0,
          voiceThickness: 0,
          audioPreset: 'none',
          normalizeAudio: false,
          reverseAudio: true,
          volume: 100,
          fadeIn: 0,
          fadeOut: 0,
          mp3Bitrate: 192
        });
        state.reversed.file = new File([res.blob], 'reversed-source.wav', { type: 'audio/wav' });
        state.reversed.url = res.previewUrl;
        return res.previewUrl;
      } catch (_) {
        return null;
      }
    } finally {
      state.reversed.building = false;
      if (decCtx && typeof decCtx.close === 'function') {
        decCtx.close().catch(() => {});
      }
    }
    return null;
  }

  async function handleLocalFileUpload(file, metaOverrides) {
    if (!file) return;
    state.acquiring = true;
    state.acquireStatus = tr('uploadingStatus');
    state.uploadProgress = 0.15;
    renderWorkspace();

    try {
      const wasmCfg = SSKPlatform.requireValue(cfg, 'wasmEngine');
      const descriptor = await SSKBrowserFFmpeg.probeMediaFile(
        file,
        wasmCfg,
        metaOverrides || null,
        prog => {
          if (prog.phase === 'engine') {
            updateAcquireProgressDom(prog.fraction, tr('loadingEngineStatus'));
          }
        }
      );
      state.acquiring = false;
      state.uploadProgress = null;
      if (state.sourceTab === 'audio' && !descriptor.hasAudio) {
        if (descriptor.streamUrl && descriptor.streamUrl.startsWith('blob:')) {
          URL.revokeObjectURL(descriptor.streamUrl);
        }
        renderWorkspace();
        SSKPlatform.toast(tr('errNoAudioStream'), 'error');
        return;
      }
      activateSource(descriptor);
    } catch (err) {
      state.acquiring = false;
      state.uploadProgress = null;
      renderWorkspace();
      SSKPlatform.toast(err.message, 'error');
    }
  }

  async function handleBgAssetFile(file) {
    if (!file || !state.source) return;
    try {
      const isImage = /^image\//i.test(file.type || '') || /\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(file.name || '');
      const readyFile = isImage ? await rasterizeImageFileToPngIfSvg(file) : file;
      if (state.chroma.bgPreviewUrl) URL.revokeObjectURL(state.chroma.bgPreviewUrl);
      const previewUrl = URL.createObjectURL(readyFile);
      state.chroma.bgBlob = readyFile;
      state.chroma.bgAssetName = file.name;
      state.chroma.bgIsImage = isImage;
      state.chroma.bgPreviewUrl = previewUrl;

      if (isImage) {
        const img = new Image();
        img.onload = () => {
          state.chroma.bgPreviewEl = img;
          renderChromaPreviewFrame();
        };
        img.src = previewUrl;
      } else {
        const vid = document.createElement('video');
        vid.src = previewUrl;
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.play().catch(() => {});
        state.chroma.bgPreviewEl = vid;
      }
      renderWorkspace();
    } catch (err) {
      SSKPlatform.toast(err.message, 'error');
    }
  }

  async function handleWatermarkImageFile(rawFile) {
    if (!rawFile || !state.source) return;
    try {
      const readyFile = await rasterizeImageFileToPngIfSvg(rawFile);
      if (state.watermark.imagePreviewUrl) URL.revokeObjectURL(state.watermark.imagePreviewUrl);
      const previewUrl = URL.createObjectURL(readyFile);
      const img = new Image();
      await new Promise(resolve => {
        img.onload = resolve;
        img.onerror = resolve;
        img.src = previewUrl;
      });
      if (img.naturalWidth && img.naturalHeight) {
        state.watermark.aspectWH = img.naturalWidth / img.naturalHeight;
      }
      state.watermark.imageBlob = readyFile;
      state.watermark.imageName = rawFile.name;
      state.watermark.imagePreviewUrl = previewUrl;
      if (state.watermark.position) {
        snapWatermarkToPreset(state.watermark.position);
      }
      renderWorkspace();
    } catch (err) {
      SSKPlatform.toast(err.message, 'error');
    }
  }

  function captureFrameSnapshot(format) {
    const videoEl = document.getElementById('msVideoEl');
    if (!videoEl || !state.source || !state.source.width) return;

    const crop = getCropPixelRect();
    const sx = crop.enabled ? crop.x : 0;
    const sy = crop.enabled ? crop.y : 0;
    const sw = crop.enabled ? crop.w : state.source.width;
    const sh = crop.enabled ? crop.h : state.source.height;

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');

    if (state.chroma.enabled) {
      renderChromaPreviewFrame();
      const chromaC = document.getElementById('msChromaCanvas');
      if (chromaC && chromaC.width) {
        const scX = chromaC.width / state.source.width;
        const scY = chromaC.height / state.source.height;
        ctx.drawImage(chromaC, sx * scX, sy * scY, sw * scX, sh * scY, 0, 0, sw, sh);
      } else {
        ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, sw, sh);
      }
    } else {
      ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, sw, sh);
    }

    const wmImgEl = document.getElementById('msWmImgEl');
    if (state.watermark.enabled && wmImgEl && wmImgEl.complete && wmImgEl.naturalWidth) {
      const wmW = Math.round(sw * state.watermark.scale);
      const wmH = Math.round(wmW * (wmImgEl.naturalHeight / wmImgEl.naturalWidth));
      const wmX = Math.min(sw - wmW, Math.max(0, Math.round(sw * state.watermark.normX)));
      const wmY = Math.min(sh - wmH, Math.max(0, Math.round(sh * state.watermark.normY)));
      ctx.save();
      ctx.globalAlpha = state.watermark.opacity;
      ctx.drawImage(wmImgEl, wmX, wmY, wmW, wmH);
      ctx.restore();
    }

    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const quality = SSKPlatform.requireValue(cfg, 'snapshotJpegQuality');
    const prefix = SSKPlatform.requireValue(cfg, 'exportFilePrefix');

    canvas.toBlob(blob => {
      if (!blob) return;
      const objUrl = URL.createObjectURL(blob);
      triggerDownloadUrl(objUrl, `${prefix}-FRAME-${Date.now()}.${format}`);
      setTimeout(() => URL.revokeObjectURL(objUrl), 30000);
      SSKPlatform.toast(tr('snapSavedToast'), 'success');
    }, mime, quality);
  }

  function updateJobProgressDom(frac, statusText) {
    state.job.progress = frac;
    if (statusText) state.job.statusText = statusText;
    const lblEl = document.getElementById('msJobStatusLbl');
    const pctEl = document.getElementById('msJobPct');
    const fillEl = document.getElementById('msJobFill');
    if (lblEl && statusText) lblEl.textContent = statusText;
    if (pctEl) pctEl.textContent = `${Math.round(frac * 100)}%`;
    if (fillEl) fillEl.style.width = `${Math.round(frac * 100)}%`;
  }

  async function handleProcessExport() {
    if (!state.source || state.job.running) return;
    const minDur = SSKPlatform.requireValue(cfg, 'minTrimDurationSec');
    if (state.edit.trimEnd - state.edit.trimStart < minDur) {
      SSKPlatform.toast(tr('errInvalidTrim'), 'error');
      return;
    }

    const audioOnlyIds = cfg.audioOutputFormats.map(f => f.id);
    const isVideoExport = !audioOnlyIds.includes(state.edit.format);
    if (isVideoExport && state.chroma.enabled && state.chroma.bgMode === 'media' && !state.chroma.bgBlob) {
      SSKPlatform.toast(tr('errMissingBgMedia'), 'error');
      return;
    }
    if (isVideoExport && state.watermark.enabled && state.watermark.mode === 'image' && !state.watermark.imageBlob) {
      SSKPlatform.toast(tr('errMissingWmImg'), 'error');
      return;
    }

    revokeActiveResultUrl();
    state.job.running = true;
    state.job.progress = 0.02;
    state.job.statusText = tr('processingMediaStatus');
    state.job.result = null;
    renderWorkspace();

    try {
      let watermarkBlob = null;
      if (isVideoExport && state.watermark.enabled) {
        if (state.watermark.mode === 'text') {
          rebuildTextWatermarkGraphic();
          watermarkBlob = await new Promise(resolve => {
            const img = new Image();
            img.onload = () => {
              const c = document.createElement('canvas');
              c.width = img.naturalWidth;
              c.height = img.naturalHeight;
              c.getContext('2d').drawImage(img, 0, 0);
              c.toBlob(resolve, 'image/png');
            };
            img.src = state.watermark.previewDataUrl;
          });
        } else {
          watermarkBlob = state.watermark.imageBlob;
        }
      }

      const tierDef = cfg.qualityTiers.find(q => q.id === state.edit.qualityTierId);
      const crop = getCropPixelRect();
      const wasmCfg = SSKPlatform.requireValue(cfg, 'wasmEngine');
      const exportPrefix = SSKPlatform.requireValue(cfg, 'exportFilePrefix');

      const usePreReversed = Boolean(!isVideoExport && state.edit.reverseAudio && state.reversed.file);
      const res = await SSKBrowserFFmpeg.transcode(wasmCfg, {
        sourceFile: usePreReversed ? state.reversed.file : state.source.sourceFile,
        hasVideo: state.source.hasVideo,
        hasAudio: state.source.hasAudio,
        sourceWidth: state.source.width,
        sourceHeight: state.source.height,
        exportPrefix,
        trimStart: Number(state.edit.trimStart.toFixed(3)),
        trimEnd: Number(state.edit.trimEnd.toFixed(3)),
        cropEnabled: crop.enabled,
        cropX: crop.x,
        cropY: crop.y,
        cropW: crop.w,
        cropH: crop.h,
        chromaEnabled: Boolean(isVideoExport && state.chroma.enabled),
        chromaKeyColor: state.chroma.keyColor,
        chromaSimilarity: Number(state.chroma.similarity),
        chromaBlend: Number(state.chroma.blend),
        chromaDespill: Boolean(state.chroma.despill),
        chromaBgMode: state.chroma.bgMode,
        chromaBgColor: state.chroma.bgColor,
        chromaBgBlur: Number(state.chroma.bgBlur),
        chromaBgBlob: state.chroma.bgBlob,
        chromaBgName: state.chroma.bgAssetName,
        chromaBgIsImage: state.chroma.bgIsImage,
        watermarkEnabled: Boolean(isVideoExport && state.watermark.enabled),
        watermarkBlob,
        watermarkXNorm: Number(state.watermark.normX.toFixed(5)),
        watermarkYNorm: Number(state.watermark.normY.toFixed(5)),
        watermarkScale: Number(state.watermark.scale.toFixed(4)),
        watermarkOpacity: Number(state.watermark.opacity.toFixed(3)),
        outputFormat: state.edit.format,
        resolution: state.edit.resolution,
        crf: Number(tierDef.crf),
        speed: Number(state.edit.speed),
        preservePitch: Boolean(state.edit.preservePitch),
        pitchSemitones: Number(state.edit.pitchSemitones),
        voiceThickness: Number(state.edit.voiceThickness),
        audioPreset: state.edit.audioPreset,
        normalizeAudio: Boolean(state.edit.normalizeAudio),
        reverseAudio: usePreReversed ? false : Boolean(state.edit.reverseAudio),
        gifFps: Number(state.edit.gifFps),
        gifWidth: Number(state.edit.gifWidth),
        mute: Boolean(state.edit.mute),
        volume: Number(state.edit.volume),
        fadeIn: Number(state.edit.fadeIn),
        fadeOut: Number(state.edit.fadeOut),
        mp3Bitrate: Number(state.edit.mp3Bitrate)
      }, prog => {
        const lbl = prog.phase === 'engine' ? tr('loadingEngineStatus') : tr('processingMediaStatus');
        updateJobProgressDom(prog.fraction, lbl);
      });

      state.job.running = false;
      state.job.command = res.command || '';
      state.job.logs = res.logs || '';
      state.job.result = res;
      renderWorkspace();
      SSKPlatform.toast(tr('resultTitle'), 'success');
    } catch (err) {
      state.job.running = false;
      renderWorkspace();
      SSKPlatform.toast(err.message, 'error');
    }
  }

  async function handlePreviewVoiceSample() {
    if (!state.source || !state.source.hasAudio || state.voicePreview.running || state.job.running) return;
    const mediaEl = document.getElementById('msVideoEl') || document.getElementById('msAudioEl');
    if (mediaEl && !mediaEl.paused) {
      mediaEl.pause();
    }

    const previewMaxDur = SSKPlatform.requireValue(cfg, 'voicePreviewDurationSec');
    const cur = state.playback.currentTime || 0;
    const startSec = (cur >= state.edit.trimStart && cur <= state.edit.trimEnd - 0.8)
      ? cur
      : state.edit.trimStart;
    const endSec = Math.min(state.edit.trimEnd, startSec + previewMaxDur);
    if (endSec - startSec < 0.2) return;

    state.voicePreview.running = true;
    const previewBtn = document.getElementById('msPreviewVoiceBtn');
    if (previewBtn) {
      previewBtn.disabled = true;
      previewBtn.textContent = tr('previewingVoiceStatus');
    }

    try {
      const wasmCfg = SSKPlatform.requireValue(cfg, 'wasmEngine');
      const exportPrefix = SSKPlatform.requireValue(cfg, 'exportFilePrefix');
      const usePreRev = Boolean(state.edit.reverseAudio && state.reversed.file);
      const res = await SSKBrowserFFmpeg.transcode(wasmCfg, {
        sourceFile: usePreRev ? state.reversed.file : state.source.sourceFile,
        hasVideo: false,
        hasAudio: true,
        sourceWidth: 0,
        sourceHeight: 0,
        exportPrefix: `${exportPrefix}-PREVIEW`,
        trimStart: Number(startSec.toFixed(3)),
        trimEnd: Number(endSec.toFixed(3)),
        outputFormat: 'wav',
        speed: Number(state.edit.speed),
        preservePitch: Boolean(state.edit.preservePitch),
        pitchSemitones: Number(state.edit.pitchSemitones),
        voiceThickness: Number(state.edit.voiceThickness),
        audioPreset: state.edit.audioPreset,
        normalizeAudio: Boolean(state.edit.normalizeAudio),
        reverseAudio: usePreRev ? false : Boolean(state.edit.reverseAudio),
        volume: Number(state.edit.volume),
        fadeIn: 0,
        fadeOut: 0,
        mp3Bitrate: 192
      });

      if (state.voicePreview.url) {
        URL.revokeObjectURL(state.voicePreview.url);
      }
      state.voicePreview.url = res.previewUrl;
      state.voicePreview.running = false;
      renderWorkspace();
      const prevEl = document.getElementById('msVoicePreviewAudio');
      if (prevEl) {
        prevEl.play().catch(() => {});
      }
    } catch (err) {
      state.voicePreview.running = false;
      renderWorkspace();
      SSKPlatform.toast(err.message, 'error');
    }
  }

  /* ---------- Stage Overlay DOM Sync ---------- */
  function updateWatermarkOverlayDom() {
    const bounds = document.getElementById('msWmBounds');
    const item = document.getElementById('msWmItem');
    const img = document.getElementById('msWmImgEl');
    if (!bounds || !item || !img) return;

    const wmSrc = state.watermark.mode === 'text'
      ? state.watermark.previewDataUrl
      : state.watermark.imagePreviewUrl;

    if (!state.watermark.enabled || !wmSrc || state.edit.format === 'mp3') {
      bounds.classList.add('hidden');
      return;
    }

    bounds.classList.remove('hidden');
    const c = state.edit.cropPreset !== 'none' ? state.edit.cropNorm : { x: 0, y: 0, w: 1, h: 1 };
    bounds.style.left = `${(c.x * 100).toFixed(3)}%`;
    bounds.style.top = `${(c.y * 100).toFixed(3)}%`;
    bounds.style.width = `${(c.w * 100).toFixed(3)}%`;
    bounds.style.height = `${(c.h * 100).toFixed(3)}%`;

    if (img.getAttribute('src') !== wmSrc) {
      img.setAttribute('src', wmSrc);
    }

    item.style.width = `${(state.watermark.scale * 100).toFixed(2)}%`;
    item.style.left = `${(state.watermark.normX * 100).toFixed(2)}%`;
    item.style.top = `${(state.watermark.normY * 100).toFixed(2)}%`;
    item.style.opacity = String(state.watermark.opacity);
  }

  function updateCropOverlayDom() {
    const box = document.getElementById('msCropBox');
    const readout = document.getElementById('msCropReadout');
    const rect = getCropPixelRect();
    if (readout && state.source && state.source.width) {
      readout.textContent = rect.enabled
        ? `${tr('cropReadoutPrefix')} ${rect.w} × ${rect.h} px @ (${rect.x}, ${rect.y})`
        : `${tr('cropReadoutPrefix')} ${state.source.width} × ${state.source.height} px`;
    }
    if (box) {
      if (!rect.enabled) {
        box.classList.add('hidden');
      } else {
        box.classList.remove('hidden');
        const c = state.edit.cropNorm;
        box.style.left = `${(c.x * 100).toFixed(3)}%`;
        box.style.top = `${(c.y * 100).toFixed(3)}%`;
        box.style.width = `${(c.w * 100).toFixed(3)}%`;
        box.style.height = `${(c.h * 100).toFixed(3)}%`;
      }
    }
    updateWatermarkOverlayDom();
  }

  function updateTimelineDom() {
    const dur = (state.source && state.source.duration) ? state.source.duration : 1;
    const fill = document.getElementById('msTimelineFill');
    const head = document.getElementById('msTimelineHead');
    const timeLbl = document.getElementById('msTimeReadout');
    const outDurLbl = document.getElementById('msOutDurationVal');

    const startPct = Math.max(0, Math.min(100, (state.edit.trimStart / dur) * 100));
    const endPct = Math.max(startPct, Math.min(100, (state.edit.trimEnd / dur) * 100));
    const widthPct = Math.max(0.5, endPct - startPct);
    const curPct = Math.max(0, Math.min(100, (state.playback.currentTime / dur) * 100));

    if (fill) {
      fill.style.left = `${startPct}%`;
      fill.style.width = `${widthPct}%`;
    }
    if (head) {
      head.style.left = `${curPct}%`;
    }

    const waveShadeL = document.getElementById('msWaveShadeL');
    const waveShadeR = document.getElementById('msWaveShadeR');
    const waveWin = document.getElementById('msWaveWindow');
    const waveHead = document.getElementById('msWaveHead');
    if (waveShadeL) waveShadeL.style.width = `${startPct}%`;
    if (waveShadeR) waveShadeR.style.width = `${Math.max(0, 100 - endPct)}%`;
    if (waveWin) {
      waveWin.style.left = `${startPct}%`;
      waveWin.style.width = `${widthPct}%`;
    }
    if (waveHead) {
      waveHead.style.left = `${curPct}%`;
    }
    if (document.getElementById('msWaveCanvas')) {
      drawWaveformCanvas();
    }

    if (timeLbl && state.source) {
      timeLbl.textContent = `${formatTime(state.playback.currentTime)} / ${formatTime(state.source.duration)}`;
    }
    if (outDurLbl) {
      const outSec = Math.max(0, (state.edit.trimEnd - state.edit.trimStart) / state.edit.speed);
      outDurLbl.textContent = `${outSec.toFixed(1)}${tr('unitSec')}`;
    }
  }

  function renderSelectOptions(list, selectedValue) {
    return list.map(item => {
      const val = item.value !== undefined ? item.value : item.id;
      const label = typeof item.label === 'object' ? SSKPlatform.localize(item.label) : item.label;
      const sel = String(val) === String(selectedValue) ? 'selected' : '';
      return `<option value="${escapeAttr(val)}" ${sel}>${escapeHtml(label)}</option>`;
    }).join('');
  }

  /* ---------- Views ---------- */
  function renderDirectoryCards() {
    const modules = SSKPlatform.requireValue(cfg, 'modules');
    const arrowIcon = SSKPlatform.getIcon('arrow');

    return `
      <section class="ms-hero">
        <span class="ssk-tag">${tr('headerCode')}</span>
        <h1>${tr('pageTitle')}</h1>
        <p>${tr('headerSub')}</p>
      </section>

      <div class="ms-cards-grid">
        ${modules.map(mod => `
          <div role="button" tabindex="0" class="ms-mod-card" data-open-src="${escapeAttr(mod.id)}">
            <div class="ms-mod-top">
              <div class="ic">${SSKPlatform.requireValue(UI_ICONS, mod.icon)}</div>
              ${SSKPlatform.renderFavButton({
                id: `media-studio:${mod.id}`,
                route: `apps/media-studio/index.html#${mod.id}`,
                title: mod.title
              })}
            </div>
            <h3>${escapeHtml(SSKPlatform.localize(mod.title))}</h3>
            <p>${escapeHtml(SSKPlatform.localize(mod.desc))}</p>
            <div class="ms-mod-foot">
              <span class="ssk-code-pill" dir="ltr">${escapeHtml(SSKPlatform.localize(mod.meta))}</span>
              <span class="ms-mod-open">${tr('openCardLabel')} ${arrowIcon}</span>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderActiveCardHeader() {
    const modules = SSKPlatform.requireValue(cfg, 'modules');
    const activeId = state.sourceTab || 'video';
    const mod = modules.find(m => m.id === activeId) || modules[0];

    return `
      <div class="ms-tv-head">
        <button type="button" class="ms-back-btn" id="msBackCardsBtn" title="${escapeAttr(tr('backToCardsLabel'))}" aria-label="${escapeAttr(tr('backToCardsLabel'))}" ${state.acquiring || state.job.running ? 'disabled' : ''}>
          <svg class="dir-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M19 12H5"></path>
            <path d="m12 19-7-7 7-7"></path>
          </svg>
        </button>
        <div class="ic">${SSKPlatform.requireValue(UI_ICONS, mod.icon)}</div>
        <div class="ms-tv-meta">
          <h2>${escapeHtml(SSKPlatform.localize(mod.title))}</h2>
          <p>${escapeHtml(SSKPlatform.localize(mod.desc))}</p>
        </div>
        ${SSKPlatform.renderFavButton({
          id: `media-studio:${mod.id}`,
          route: `apps/media-studio/index.html#${mod.id}`,
          title: mod.title
        })}
      </div>
    `;
  }

  function renderSourceAcquisition() {
    const extCfg = SSKPlatform.requireValue(cfg, 'extraction');
    const isVideo = state.sourceTab === 'video';
    const showLinkForm = isVideo && state.videoSourceMode === 'link';

    return `
      <section class="ssk-card">
        ${isVideo ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
            <button type="button" class="chip ${state.videoSourceMode === 'link' ? 'on' : ''}" data-vid-src="link" ${state.acquiring ? 'disabled' : ''}>${tr('tabSocial')}</button>
            <button type="button" class="chip ${state.videoSourceMode === 'file' ? 'on' : ''}" data-vid-src="file" ${state.acquiring ? 'disabled' : ''}>${tr('tabLocal')}</button>
          </div>
        ` : ''}

        ${showLinkForm ? `
          <div class="ms-field">
            <label for="msSocialUrl">${tr('lblSocialUrl')}</label>
            <div class="ms-url-row">
              <div class="ms-url-input-wrap">
                <input id="msSocialUrl" type="url" dir="ltr" value="${escapeAttr(state.social.url)}" ${state.acquiring ? 'disabled' : ''} />
              </div>
            </div>
          </div>

          <div class="ms-grid-2" style="margin-bottom:14px">
            <div class="ms-field">
              <label for="msFetchMode">${tr('lblFetchMode')}</label>
              <select id="msFetchMode" ${state.acquiring ? 'disabled' : ''}>${renderSelectOptions(extCfg.downloadModes, state.social.mode)}</select>
            </div>
            <div class="ms-field">
              <label for="msFetchQuality">${tr('lblFetchQuality')}</label>
              <select id="msFetchQuality" ${state.acquiring ? 'disabled' : ''}>${renderSelectOptions(extCfg.qualities, state.social.quality)}</select>
            </div>
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="button" id="msFetchEditorBtn" class="ssk-btn ssk-btn-pri ssk-btn-lg" ${state.acquiring ? 'disabled' : ''}>
              ${UI_ICONS.bolt}
              <span>${tr('btnFetchToStudio')}</span>
            </button>
            <button type="button" id="msFetchDirectBtn" class="ssk-btn ssk-btn-lg" ${state.acquiring ? 'disabled' : ''}>
              ${UI_ICONS.download}
              <span>${tr('btnFetchDirect')}</span>
            </button>
          </div>
        ` : `
          <div class="ms-dropzone" id="msDropzone" tabindex="0">
            ${state.sourceTab === 'audio' ? UI_ICONS.waveform : UI_ICONS.upload}
            <h3 style="margin:8px 0 4px;font-size:17px;font-weight:800">${state.sourceTab === 'audio' ? tr('dropAudioTitle') : tr('dropTitle')}</h3>
            <p style="margin:0 0 14px;font-size:13px;color:var(--muted)">${state.sourceTab === 'audio' ? tr('dropAudioSub') : tr('dropSub')}</p>
            <span class="ssk-btn ssk-btn-pri">${tr('btnChooseFile')}</span>
            <input type="file" id="msFileInput" accept="${escapeAttr(cfg.acceptedFileTypes)}" class="hidden" />
          </div>

          ${state.sourceTab === 'audio' ? `
            <div class="ms-mic-panel">
              ${!state.recorder.active ? `
                <div class="ms-mic-divider">${tr('micOrDivider')}</div>
                <button type="button" id="msStartRecBtn" class="ssk-btn ssk-btn-lg" ${state.acquiring ? 'disabled' : ''}>
                  ${UI_ICONS.mic}
                  <span>${tr('btnStartRecord')}</span>
                </button>
              ` : `
                <div class="ms-mic-live-row">
                  <span class="ms-rec-indicator">
                    <span class="ms-rec-dot"></span>
                    <span>${tr('recordingLiveLabel')}</span>
                  </span>
                  <span class="ms-time-readout" id="msRecTimeVal">${formatTime(state.recorder.elapsedSec)}</span>
                </div>
                <canvas id="msMicMeterCanvas" class="ms-mic-meter"></canvas>
                <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
                  <button type="button" id="msStopRecBtn" class="ssk-btn ssk-btn-pri ssk-btn-lg">
                    ${UI_ICONS.stop}
                    <span>${tr('btnStopRecord')}</span>
                  </button>
                  <button type="button" id="msCancelRecBtn" class="ssk-btn ssk-btn-lg">
                    <span>${tr('btnCancelRecord')}</span>
                  </button>
                </div>
              `}
            </div>
          ` : ''}
        `}

        ${state.acquiring ? `
          <div class="ms-progress-box">
            <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:800">
              <span id="msAcquireStatusLbl">${escapeHtml(state.acquireStatus)}</span>
              <span id="msAcquirePct" style="font-family:var(--font-mono)">${state.uploadProgress !== null ? Math.round(state.uploadProgress * 100) + '%' : '…'}</span>
            </div>
            ${state.uploadProgress !== null ? `
              <div class="ms-progress-bar"><div id="msAcquireFill" style="width:${Math.round(state.uploadProgress * 100)}%"></div></div>
            ` : ''}
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderStudioEditor() {
    const src = state.source;
    const isAudio = isAudioEditorMode();
    const fmt = state.edit.format;
    const audLim = SSKPlatform.requireValue(cfg, 'audioLimits');
    const audSpRange = SSKPlatform.requireValue(cfg, 'audioSpeedRange');
    const seekJump = SSKPlatform.requireValue(cfg, 'seekJumpSec');
    const gifOpts = SSKPlatform.requireValue(cfg, 'gifOptions');
    const chDef = SSKPlatform.requireValue(cfg, 'chromaDefaults');
    const wmDef = SSKPlatform.requireValue(cfg, 'watermarkDefaults');

    const cropPresetsHtml = cfg.cropPresets.map(p => `
      <button type="button" class="ms-pill ${state.edit.cropPreset === p.id ? 'active' : ''}" data-crop-preset="${p.id}">
        ${SSKPlatform.localize(p.label)}
      </button>
    `).join('');

    const formatPillsHtml = cfg.outputFormats.map(f => {
      const disabled = (!src.hasAudio && f.id === 'mp3');
      return `
        <button type="button" class="ms-pill ${fmt === f.id ? 'active' : ''}" data-out-fmt="${f.id}" ${disabled ? 'disabled style="opacity:0.4;cursor:not-allowed"' : ''}>
          ${SSKPlatform.localize(f.label)}
        </button>
      `;
    }).join('');

    const audioFormatPillsHtml = cfg.audioOutputFormats.map(f => `
      <button type="button" class="ms-pill ${fmt === f.id ? 'active' : ''}" data-out-fmt="${f.id}">
        ${SSKPlatform.localize(f.label)}
      </button>
    `).join('');

    const activeAudioFmt = cfg.audioOutputFormats.find(f => f.id === fmt) || cfg.audioOutputFormats[0];

    const speedList = isAudio ? cfg.audioSpeeds : cfg.speeds;
    const speedPillsHtml = speedList.map(sp => `
      <button type="button" class="ms-pill ${Math.abs(Number(state.edit.speed) - Number(sp.value)) < 0.005 ? 'active' : ''}" data-speed="${sp.value}">
        ${sp.label}
      </button>
    `).join('');

    const audioPresetPillsHtml = cfg.audioPresets.map(p => `
      <button type="button" class="ms-pill ${state.edit.audioPreset === p.id ? 'active' : ''}" data-audio-preset="${p.id}">
        ${SSKPlatform.localize(p.label)}
      </button>
    `).join('');

    const pitchRangeCfg = SSKPlatform.requireValue(cfg, 'pitchSemitoneRange');
    const thickRangeCfg = SSKPlatform.requireValue(cfg, 'thicknessRange');

    const voiceChangerBodyHtml = `
      <div class="ms-grid-2" style="margin-bottom:10px">
        <div class="ms-field">
          <div class="ms-range-head">
            <span>${tr('lblThickness')}</span>
            <span class="ms-range-val" id="msThicknessVal">${formatThicknessReadout(state.edit.voiceThickness)}</span>
          </div>
          <input type="range" id="msThicknessRange" min="${thickRangeCfg.min}" max="${thickRangeCfg.max}" step="${thickRangeCfg.step}" value="${state.edit.voiceThickness}" />
        </div>
        <div class="ms-field">
          <div class="ms-range-head">
            <span>${tr('lblPitchSemitones')}</span>
            <span class="ms-range-val" id="msPitchVal" dir="ltr">${formatPitchReadout(state.edit.pitchSemitones)}</span>
          </div>
          <input type="range" id="msPitchRange" min="${pitchRangeCfg.min}" max="${pitchRangeCfg.max}" step="${pitchRangeCfg.step}" value="${state.edit.pitchSemitones}" />
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <button type="button" id="msPreviewVoiceBtn" class="ssk-btn ssk-btn-sm" ${state.voicePreview.running || state.job.running ? 'disabled' : ''}>
          ${state.voicePreview.running ? tr('previewingVoiceStatus') : tr('btnPreviewVoice')}
        </button>
        <button type="button" id="msResetVoiceBtn" class="ssk-btn ssk-btn-sm">${tr('btnResetVoice')}</button>
      </div>

      ${state.voicePreview.url ? `
        <div style="margin-top:10px">
          <audio id="msVoicePreviewAudio" src="${state.voicePreview.url}" controls style="width:100%;height:36px"></audio>
        </div>
      ` : ''}
    `;

    const bitratePillsHtml = cfg.mp3Bitrates.map(br => `
      <button type="button" class="ms-pill ${Number(state.edit.mp3Bitrate) === Number(br.value) ? 'active' : ''}" data-bitrate="${br.value}">
        ${br.label}
      </button>
    `).join('');

    const keySwatchesHtml = chDef.keySwatches.map(hx => `
      <button type="button" class="ms-swatch ${state.chroma.keyColor.toLowerCase() === hx.toLowerCase() ? 'active' : ''}" data-key-swatch="${hx}" style="background:${hx}" title="${hx}"></button>
    `).join('');

    const bgSwatchesHtml = chDef.bgSwatches.map(hx => `
      <button type="button" class="ms-swatch ${state.chroma.bgColor.toLowerCase() === hx.toLowerCase() ? 'active' : ''}" data-bg-swatch="${hx}" style="background:${hx}" title="${hx}"></button>
    `).join('');

    const wmPositionsHtml = wmDef.positions.map(pos => `
      <button type="button" class="ms-pos-btn ${state.watermark.position === pos.id ? 'active' : ''}" data-wm-pos="${pos.id}" title="${pos.id.toUpperCase()}">
        ${pos.label}
      </button>
    `).join('');

    let outputCardHtml = '';
    if (state.job.result) {
      const res = state.job.result;
      let previewMedia = '';
      if (res.mime === 'video/mp4') {
        previewMedia = `<video src="${res.previewUrl}" controls playsinline></video>`;
      } else if (res.mime.startsWith('audio/')) {
        previewMedia = `<audio src="${res.previewUrl}" controls></audio>`;
      } else {
        previewMedia = `<img src="${res.previewUrl}" alt="Encoded GIF" />`;
      }

      outputCardHtml = `
        <section class="ssk-card ms-output-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <strong>${tr('resultTitle')}</strong>
            <span class="ssk-code-pill">${escapeHtml(res.filename)} · ${formatBytes(res.size)}</span>
          </div>
          <div class="ms-output-preview">${previewMedia}</div>
          <a href="${res.downloadUrl}" download="${escapeAttr(res.filename)}" class="ssk-btn ssk-btn-pri ssk-btn-lg" style="width:100%">
            ${UI_ICONS.download}
            <span>${tr('btnDownloadOutput')} (${formatBytes(res.size)})</span>
          </a>
        </section>
      `;
    }

    return `
      <div class="ms-studio-layout">
        <!-- Left Sticky Stage & Timeline -->
        <div class="ms-stage-col">
          <section class="ssk-card">
            <div class="ms-source-bar">
              <div style="display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap">
                <span class="ssk-tag">${escapeHtml(src.platform)}</span>
                <span class="ms-file-name" title="${escapeAttr(src.title)}">${escapeHtml(src.title)}</span>
                <span class="ssk-code-pill">${formatBytes(src.size)}</span>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <a href="${src.downloadUrl}" download="${escapeAttr(src.filename)}" class="ssk-btn ssk-btn-sm">
                  ${UI_ICONS.download}
                  <span>${tr('btnRawDownload')}</span>
                </a>
                <button type="button" id="msChangeSourceBtn" class="ssk-btn ssk-btn-sm">${tr('btnChangeSource')}</button>
              </div>
            </div>

            <div class="ms-stage-outer">
              ${isAudio ? `
                <div class="ms-audio-stage">
                  ${(state.edit.reverseAudio && state.reversed.url)
                    ? `<audio id="msAudioEl" src="${state.reversed.url}" class="hidden"></audio>`
                    : (src.hasVideo
                        ? `<video id="msAudioEl" src="${src.streamUrl}" class="hidden" playsinline></video>`
                        : `<audio id="msAudioEl" src="${src.streamUrl}" class="hidden"></audio>`)}
                  <div class="ms-audio-stage-head">
                    <span class="ms-audio-stage-title">${UI_ICONS.waveform}<span>${tr('audioSourceTitle')}</span></span>
                    <span class="ssk-code-pill" id="msWaveStatus" dir="ltr">${state.waveform.loading ? tr('waveDecodingStatus') : state.edit.speed.toFixed(2) + 'x'}</span>
                  </div>
                  <div class="ms-wave-stage" id="msWaveStage" dir="ltr">
                    <canvas id="msWaveCanvas" class="ms-wave-canvas"></canvas>
                    <div class="ms-wave-shade ms-wave-shade-l" id="msWaveShadeL"></div>
                    <div class="ms-wave-shade ms-wave-shade-r" id="msWaveShadeR"></div>
                    <div class="ms-wave-window" id="msWaveWindow">
                      <span class="ms-wave-handle ms-wave-handle-l" data-wave-h="start"></span>
                      <span class="ms-wave-handle ms-wave-handle-r" data-wave-h="end"></span>
                    </div>
                    <div class="ms-wave-playhead" id="msWaveHead"></div>
                  </div>
                </div>
              ` : `
                <div class="ms-video-wrap ${state.chroma.picking ? 'picking' : ''}" id="msVideoWrap">
                  <video id="msVideoEl" src="${src.streamUrl}" crossorigin="anonymous" playsinline></video>
                  <canvas id="msChromaCanvas" class="ms-chroma-canvas hidden"></canvas>
                  <div id="msWmBounds" class="ms-wm-bounds hidden">
                    <div id="msWmItem" class="ms-wm-item">
                      <img id="msWmImgEl" alt="Watermark" />
                    </div>
                  </div>
                  <div class="ms-crop-layer">
                    <div id="msCropBox" class="ms-crop-box hidden">
                      <span class="ms-crop-handle" data-h="nw"></span>
                      <span class="ms-crop-handle" data-h="ne"></span>
                      <span class="ms-crop-handle" data-h="sw"></span>
                      <span class="ms-crop-handle" data-h="se"></span>
                    </div>
                  </div>
                </div>
              `}
            </div>

            <div class="ms-transport">
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                <button type="button" id="msPlayBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">
                  ${state.playback.playing ? UI_ICONS.pause : UI_ICONS.play}
                  <span id="msPlayLbl">${state.playback.playing ? tr('btnPause') : tr('btnPlay')}</span>
                </button>
                <button type="button" class="ssk-btn ssk-btn-sm" data-seek-delta="-${seekJump}" dir="ltr">-${seekJump}s</button>
                <button type="button" class="ssk-btn ssk-btn-sm" data-seek-delta="${seekJump}" dir="ltr">+${seekJump}s</button>
                <label class="check" style="margin:0;font-size:12px">
                  <input type="checkbox" id="msLoopChk" ${state.playback.loopTrim ? 'checked' : ''} />
                  <span>${tr('btnLoopTrim')}</span>
                </label>
              </div>
              <span class="ms-time-readout" id="msTimeReadout">${formatTime(state.playback.currentTime)} / ${formatTime(src.duration)}</span>
            </div>

            ${!isAudio ? `
              <div class="ms-timeline-track" id="msTimelineTrack" title="Scrub timeline">
                <div class="ms-timeline-fill" id="msTimelineFill"></div>
                <div class="ms-timeline-playhead" id="msTimelineHead"></div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <span class="ssk-code-pill" id="msCropReadout"></span>
                <div style="display:flex;gap:6px">
                  <button type="button" id="msSnapPngBtn" class="ssk-btn ssk-btn-sm">${UI_ICONS.camera}<span>${tr('btnSnapPng')}</span></button>
                  <button type="button" id="msSnapJpgBtn" class="ssk-btn ssk-btn-sm">${UI_ICONS.camera}<span>${tr('btnSnapJpg')}</span></button>
                </div>
              </div>
            ` : ''}
          </section>

          ${outputCardHtml}
        </div>

        <!-- Right Controls Column -->
        <div class="ms-controls-col">
          ${isAudio ? `
            <!-- 01. Trim, Speed & Reverse -->
            <section class="ssk-card">
              <div class="ms-sec-head" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <h2>${tr('secAudioTrimSpeedTitle')}</h2>
                <span class="ssk-tag">${tr('clipDurationLabel')} <strong id="msOutDurationVal">0.0${tr('unitSec')}</strong></span>
              </div>

              <div class="ms-grid-2" style="margin-bottom:10px">
                <div class="ms-field">
                  <label for="msTrimStartIn">${tr('lblTrimStart')}</label>
                  <div class="ms-nudge-row">
                    <button type="button" class="ssk-btn ssk-btn-sm" data-nudge="start:-1">−</button>
                    <input id="msTrimStartIn" type="number" min="0" step="0.1" value="${state.edit.trimStart.toFixed(1)}" />
                    <button type="button" class="ssk-btn ssk-btn-sm" data-nudge="start:1">+</button>
                  </div>
                </div>
                <div class="ms-field">
                  <label for="msTrimEndIn">${tr('lblTrimEnd')}</label>
                  <div class="ms-nudge-row">
                    <button type="button" class="ssk-btn ssk-btn-sm" data-nudge="end:-1">−</button>
                    <input id="msTrimEndIn" type="number" min="0" step="0.1" value="${state.edit.trimEnd.toFixed(1)}" />
                    <button type="button" class="ssk-btn ssk-btn-sm" data-nudge="end:1">+</button>
                  </div>
                </div>
              </div>

              <div style="display:flex;gap:6px;flex-wrap:wrap;padding-bottom:12px;margin-bottom:12px;border-bottom:1px dashed var(--line)">
                <button type="button" id="msSetStartBtn" class="ssk-btn ssk-btn-sm">${tr('btnSetStartNow')}</button>
                <button type="button" id="msSetEndBtn" class="ssk-btn ssk-btn-sm">${tr('btnSetEndNow')}</button>
                <button type="button" id="msResetTrimBtn" class="ssk-btn ssk-btn-sm">${tr('btnResetTrim')}</button>
              </div>

              <div class="ms-field" style="margin-bottom:10px">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
                  <label style="margin:0">${tr('lblSpeed')}</label>
                  <button type="button" id="msResetSpeedBtn" class="ssk-btn ssk-btn-sm">${tr('btnResetSpeed')}</button>
                </div>
                <div class="ms-pill-grid">${speedPillsHtml}</div>
              </div>

              <div class="ms-field" style="margin-bottom:12px">
                <div class="ms-range-head">
                  <span>${tr('lblFineSpeed')}</span>
                  <span class="ms-range-val" id="msFineSpeedVal" dir="ltr">${state.edit.speed.toFixed(2)}x</span>
                </div>
                <input type="range" id="msFineSpeedRange" min="${audSpRange.min}" max="${audSpRange.max}" step="${audSpRange.step}" value="${state.edit.speed}" />
              </div>

              <div style="display:flex;gap:14px;flex-wrap:wrap">
                <label class="check" style="margin:0">
                  <input type="checkbox" id="msPreservePitchChk" ${state.edit.preservePitch ? 'checked' : ''} />
                  <span>${tr('lblPreservePitch')}</span>
                </label>
                <label class="check" style="margin:0">
                  <input type="checkbox" id="msReverseChk" ${state.edit.reverseAudio ? 'checked' : ''} />
                  <span>${tr('lblReverseAudio')}</span>
                </label>
              </div>
            </section>

            <!-- 02. Sound, Pitch, Thickness, Volume & Fades -->
            <section class="ssk-card">
              <div class="ms-sec-head">
                <h2>${tr('secAudioSoundTitle')}</h2>
              </div>

              <div style="padding-bottom:12px;margin-bottom:12px;border-bottom:1px dashed var(--line)">
                ${voiceChangerBodyHtml}
              </div>

              <div class="ms-field" style="margin-bottom:12px">
                <label>${tr('lblAudioPreset')}</label>
                <div class="ms-pill-grid">${audioPresetPillsHtml}</div>
              </div>

              <div class="ms-field" style="margin-bottom:10px">
                <div class="ms-range-head">
                  <span>${tr('lblVolume')}</span>
                  <span class="ms-range-val" id="msVolVal">${state.edit.volume}%</span>
                </div>
                <input type="range" id="msVolRange" min="${audLim.minVolume}" max="${audLim.maxVolume}" step="${audLim.stepVolume}" value="${state.edit.volume}" />
              </div>

              <div class="ms-grid-2" style="margin-bottom:12px">
                <div class="ms-field">
                  <div class="ms-range-head">
                    <span>${tr('lblFadeIn')}</span>
                    <span class="ms-range-val" id="msFadeInVal">${state.edit.fadeIn}${tr('unitSec')}</span>
                  </div>
                  <input type="range" id="msFadeInRange" min="0" max="${audLim.maxFadeSec}" step="${audLim.stepFadeSec}" value="${state.edit.fadeIn}" />
                </div>
                <div class="ms-field">
                  <div class="ms-range-head">
                    <span>${tr('lblFadeOut')}</span>
                    <span class="ms-range-val" id="msFadeOutVal">${state.edit.fadeOut}${tr('unitSec')}</span>
                  </div>
                  <input type="range" id="msFadeOutRange" min="0" max="${audLim.maxFadeSec}" step="${audLim.stepFadeSec}" value="${state.edit.fadeOut}" />
                </div>
              </div>

              <label class="check" style="margin:0">
                <input type="checkbox" id="msNormalizeChk" ${state.edit.normalizeAudio ? 'checked' : ''} />
                <span>${tr('lblNormalizeAudio')}</span>
              </label>
            </section>

            <!-- 03. Export -->
            <section class="ssk-card">
              <div class="ms-sec-head">
                <h2>${tr('secAudioExportTitle')}</h2>
              </div>

              <div class="ms-field" style="margin-bottom:12px">
                <label>${tr('lblFormat')}</label>
                <div class="ms-pill-grid">${audioFormatPillsHtml}</div>
              </div>

              ${activeAudioFmt.hasBitrate ? `
                <div class="ms-field" style="margin-bottom:14px">
                  <label>${tr('lblAudioBitrate')}</label>
                  <div class="ms-pill-grid">${bitratePillsHtml}</div>
                </div>
              ` : ''}

              <button type="button" id="msProcessBtn" class="ssk-btn ssk-btn-pri ssk-btn-lg" style="width:100%" ${state.job.running ? 'disabled' : ''}>
                ${UI_ICONS.bolt}
                <span>${state.job.running ? tr('processingMediaStatus') : tr('btnProcessExport')}</span>
              </button>

              ${state.job.running ? `
                <div class="ms-progress-box" id="msJobProgBox">
                  <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:800">
                    <span id="msJobStatusLbl">${escapeHtml(state.job.statusText || tr('processingMediaStatus'))}</span>
                    <span id="msJobPct" style="font-family:var(--font-mono)">${Math.round((state.job.progress || 0) * 100)}%</span>
                  </div>
                  <div class="ms-progress-bar"><div id="msJobFill" style="width:${Math.round((state.job.progress || 0) * 100)}%"></div></div>
                </div>
              ` : ''}

              ${(state.job.command || state.job.logs) ? `
                <div style="margin-top:10px">
                  <button type="button" id="msToggleLogsBtn" class="ssk-btn ssk-btn-sm">${tr('lblShowLogs')}</button>
                  <pre id="msLogConsole" class="ms-log-console ${state.job.showLogs ? '' : 'hidden'}">${escapeHtml(`$ ${state.job.command}\n\n${state.job.logs}`)}</pre>
                </div>
              ` : ''}
            </section>
          ` : `
            <!-- 01. Trimmer -->
            <section class="ssk-card">
              <div class="ms-sec-head">
                <h2>${tr('secTrimTitle')}</h2>
              </div>

              <div class="ms-grid-2" style="margin-bottom:10px">
                <div class="ms-field">
                  <label for="msTrimStartIn">${tr('lblTrimStart')}</label>
                  <div class="ms-nudge-row">
                    <button type="button" class="ssk-btn ssk-btn-sm" data-nudge="start:-1">−</button>
                    <input id="msTrimStartIn" type="number" min="0" step="0.1" value="${state.edit.trimStart.toFixed(1)}" />
                    <button type="button" class="ssk-btn ssk-btn-sm" data-nudge="start:1">+</button>
                  </div>
                </div>
                <div class="ms-field">
                  <label for="msTrimEndIn">${tr('lblTrimEnd')}</label>
                  <div class="ms-nudge-row">
                    <button type="button" class="ssk-btn ssk-btn-sm" data-nudge="end:-1">−</button>
                    <input id="msTrimEndIn" type="number" min="0" step="0.1" value="${state.edit.trimEnd.toFixed(1)}" />
                    <button type="button" class="ssk-btn ssk-btn-sm" data-nudge="end:1">+</button>
                  </div>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  <button type="button" id="msSetStartBtn" class="ssk-btn ssk-btn-sm">${tr('btnSetStartNow')}</button>
                  <button type="button" id="msSetEndBtn" class="ssk-btn ssk-btn-sm">${tr('btnSetEndNow')}</button>
                  <button type="button" id="msResetTrimBtn" class="ssk-btn ssk-btn-sm">${tr('btnResetTrim')}</button>
                </div>
                <span class="ssk-tag">${tr('clipDurationLabel')} <strong id="msOutDurationVal">0.0${tr('unitSec')}</strong></span>
              </div>
            </section>

            <!-- 02. Cropper -->
            <section class="ssk-card">
              <div class="ms-sec-head">
                <h2>${tr('secCropTitle')}</h2>
              </div>
              <div class="ms-pill-grid" style="margin-bottom:8px">${cropPresetsHtml}</div>
              <div style="font-size:12px;color:var(--muted)">${tr('cropHint')}</div>
            </section>

            <!-- 03. Green Screen / Chroma Key Replacer (Collapsed until needed) -->
            <details class="ms-collapse-card" ${state.chroma.enabled ? 'open' : ''}>
              <summary>${tr('secChromaTitle')}</summary>
              <div class="ms-collapse-body">

              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                <label class="check" style="margin:0">
                  <input type="checkbox" id="msChromaEnableChk" ${state.chroma.enabled ? 'checked' : ''} />
                  <span>${tr('lblEnableChroma')}</span>
                </label>
                ${state.chroma.enabled ? `
                  <label class="check" style="margin:0;font-size:12px">
                    <input type="checkbox" id="msChromaLiveChk" ${state.chroma.livePreview ? 'checked' : ''} />
                    <span>${tr('lblLiveChroma')}</span>
                  </label>
                ` : ''}
              </div>

              ${state.chroma.enabled ? `
                <div style="margin-top:12px;display:flex;flex-direction:column;gap:12px">
                  <div class="ms-field">
                    <label>${tr('lblKeyColor')}</label>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <input type="color" id="msKeyColorIn" value="${state.chroma.keyColor}" />
                      <div class="ms-swatches">${keySwatchesHtml}</div>
                      <button type="button" id="msEyedropperBtn" class="ssk-btn ssk-btn-sm ${state.chroma.picking ? 'ssk-btn-pri' : ''}">
                        ${UI_ICONS.pipette}
                        <span>${state.chroma.picking ? tr('btnPickingActive') : tr('btnPickFromVideo')}</span>
                      </button>
                    </div>
                  </div>

                  <div class="ms-grid-2">
                    <div class="ms-field">
                      <div class="ms-range-head">
                        <span>${tr('lblSimilarity')}</span>
                        <span class="ms-range-val" id="msSimVal">${state.chroma.similarity.toFixed(2)}</span>
                      </div>
                      <input type="range" id="msSimRange" min="${chDef.minSimilarity}" max="${chDef.maxSimilarity}" step="${chDef.stepSimilarity}" value="${state.chroma.similarity}" />
                    </div>
                    <div class="ms-field">
                      <div class="ms-range-head">
                        <span>${tr('lblBlend')}</span>
                        <span class="ms-range-val" id="msBlendVal">${state.chroma.blend.toFixed(2)}</span>
                      </div>
                      <input type="range" id="msBlendRange" min="${chDef.minBlend}" max="${chDef.maxBlend}" step="${chDef.stepBlend}" value="${state.chroma.blend}" />
                    </div>
                  </div>

                  <label class="check" style="margin:0">
                    <input type="checkbox" id="msDespillChk" ${state.chroma.despill ? 'checked' : ''} />
                    <span>${tr('lblDespill')}</span>
                  </label>

                  <div class="ms-field">
                    <label>${tr('lblBgMode')}</label>
                    <div class="ms-pill-grid">
                      <button type="button" class="ms-pill ${state.chroma.bgMode === 'color' ? 'active' : ''}" data-bg-mode="color">${tr('bgModeColor')}</button>
                      <button type="button" class="ms-pill ${state.chroma.bgMode === 'media' ? 'active' : ''}" data-bg-mode="media">${tr('bgModeMedia')}</button>
                    </div>
                  </div>

                  ${state.chroma.bgMode === 'color' ? `
                    <div class="ms-field">
                      <label>${tr('lblBgColor')}</label>
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                        <input type="color" id="msBgColorIn" value="${state.chroma.bgColor}" />
                        <div class="ms-swatches">${bgSwatchesHtml}</div>
                      </div>
                    </div>
                  ` : `
                    <div class="ms-grid-2">
                      <div class="ms-field">
                        <button type="button" id="msUploadBgBtn" class="ssk-btn" style="width:100%">
                          ${UI_ICONS.upload}
                          <span>${tr('btnUploadBg')}</span>
                        </button>
                        <input type="file" id="msBgFileIn" accept="${escapeAttr(cfg.acceptedBgTypes)}" class="hidden" />
                        ${state.chroma.bgAssetName ? `<div style="margin-top:6px;font-size:12px" class="ssk-code-pill">${tr('bgAssetReady')} ${escapeHtml(state.chroma.bgAssetName)}</div>` : ''}
                      </div>
                      <div class="ms-field">
                        <div class="ms-range-head">
                          <span>${tr('lblBgBlur')}</span>
                          <span class="ms-range-val" id="msBgBlurVal">${state.chroma.bgBlur}px</span>
                        </div>
                        <input type="range" id="msBgBlurRange" min="0" max="${chDef.maxBgBlur}" step="1" value="${state.chroma.bgBlur}" />
                      </div>
                    </div>
                  `}
                </div>
              ` : ''}
              </div>
            </details>

            <!-- 04. Watermark Studio (Collapsed until needed) -->
            <details class="ms-collapse-card" ${state.watermark.enabled ? 'open' : ''}>
              <summary>${tr('secWatermarkTitle')}</summary>
              <div class="ms-collapse-body">

              <label class="check" style="margin:0">
                <input type="checkbox" id="msWmEnableChk" ${state.watermark.enabled ? 'checked' : ''} />
                <span>${tr('lblEnableWatermark')}</span>
              </label>

              ${state.watermark.enabled ? `
                <div style="margin-top:12px;display:flex;flex-direction:column;gap:12px">
                  <div class="ms-pill-grid">
                    <button type="button" class="ms-pill ${state.watermark.mode === 'text' ? 'active' : ''}" data-wm-mode="text">${tr('wmModeText')}</button>
                    <button type="button" class="ms-pill ${state.watermark.mode === 'image' ? 'active' : ''}" data-wm-mode="image">${tr('wmModeImage')}</button>
                  </div>

                  ${state.watermark.mode === 'text' ? `
                    <div class="ms-grid-2">
                      <div class="ms-field">
                        <label for="msWmTextIn">${tr('lblWmText')}</label>
                        <input id="msWmTextIn" type="text" dir="auto" value="${escapeAttr(state.watermark.text)}" />
                      </div>
                      <div class="ms-field">
                        <label for="msWmFontSel">${tr('lblWmFont')}</label>
                        <select id="msWmFontSel">${renderSelectOptions(wmDef.fonts, state.watermark.fontFamily)}</select>
                      </div>
                    </div>

                    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
                      <div style="display:flex;align-items:center;gap:6px">
                        <span style="font-size:12.5px;font-weight:700">${tr('lblWmTextColor')}</span>
                        <input type="color" id="msWmTextColorIn" value="${state.watermark.textColor}" />
                      </div>
                      <label class="check" style="margin:0">
                        <input type="checkbox" id="msWmBgBoxChk" ${state.watermark.bgBox ? 'checked' : ''} />
                        <span>${tr('lblWmBgBox')}</span>
                      </label>
                      ${state.watermark.bgBox ? `
                        <div style="display:flex;align-items:center;gap:6px">
                          <span style="font-size:12.5px;font-weight:700">${tr('lblWmBgColor')}</span>
                          <input type="color" id="msWmBgColorIn" value="${state.watermark.bgColor}" />
                        </div>
                      ` : ''}
                    </div>
                  ` : `
                    <div>
                      <button type="button" id="msUploadWmBtn" class="ssk-btn">
                        ${UI_ICONS.upload}
                        <span>${tr('btnUploadWmImg')}</span>
                      </button>
                      <input type="file" id="msWmFileIn" accept="${escapeAttr(cfg.acceptedWatermarkImageTypes)}" class="hidden" />
                      ${state.watermark.imageName ? `<span class="ssk-code-pill" style="margin-inline-start:8px">${tr('wmImgReady')} ${escapeHtml(state.watermark.imageName)}</span>` : ''}
                    </div>
                  `}

                  <div class="ms-grid-2">
                    <div class="ms-field">
                      <div class="ms-range-head">
                        <span>${tr('lblWmScale')}</span>
                        <span class="ms-range-val" id="msWmScaleVal">${Math.round(state.watermark.scale * 100)}%</span>
                      </div>
                      <input type="range" id="msWmScaleRange" min="${wmDef.minScale}" max="${wmDef.maxScale}" step="${wmDef.stepScale}" value="${state.watermark.scale}" />
                    </div>
                    <div class="ms-field">
                      <div class="ms-range-head">
                        <span>${tr('lblWmOpacity')}</span>
                        <span class="ms-range-val" id="msWmOpVal">${Math.round(state.watermark.opacity * 100)}%</span>
                      </div>
                      <input type="range" id="msWmOpRange" min="${wmDef.minOpacity}" max="${wmDef.maxOpacity}" step="${wmDef.stepOpacity}" value="${state.watermark.opacity}" />
                    </div>
                  </div>

                  <div class="ms-field">
                    <label>${tr('lblWmPosition')}</label>
                    <div class="ms-pos-grid">${wmPositionsHtml}</div>
                  </div>
                </div>
              ` : ''}
              </div>
            </details>

            <!-- 05. Format, Speed & Quality -->
            <section class="ssk-card">
              <div class="ms-sec-head">
                <h2>${tr('secOutputTitle')}</h2>
              </div>

              <div class="ms-field" style="margin-bottom:12px">
                <label>${tr('lblFormat')}</label>
                <div class="ms-pill-grid">${formatPillsHtml}</div>
              </div>

              <div class="ms-field" style="margin-bottom:12px">
                <label>${tr('lblSpeed')}</label>
                <div class="ms-pill-grid">${speedPillsHtml}</div>
              </div>

              ${fmt === 'mp4' ? `
                <div class="ms-grid-2">
                  <div class="ms-field">
                    <label for="msResSelect">${tr('lblResolution')}</label>
                    <select id="msResSelect">${renderSelectOptions(cfg.resolutions, state.edit.resolution)}</select>
                  </div>
                  <div class="ms-field">
                    <label for="msQualitySelect">${tr('lblQualityTier')}</label>
                    <select id="msQualitySelect">${renderSelectOptions(cfg.qualityTiers, state.edit.qualityTierId)}</select>
                  </div>
                </div>
              ` : ''}

              ${fmt === 'gif' ? `
                <div class="ms-grid-2">
                  <div class="ms-field">
                    <label for="msGifFpsSelect">${tr('lblGifFps')}</label>
                    <select id="msGifFpsSelect">
                      ${gifOpts.fpsList.map(v => `<option value="${v}" ${v === state.edit.gifFps ? 'selected' : ''}>${v} FPS</option>`).join('')}
                    </select>
                  </div>
                  <div class="ms-field">
                    <label for="msGifWidthSelect">${tr('lblGifWidth')}</label>
                    <select id="msGifWidthSelect">
                      ${gifOpts.widthList.map(v => `<option value="${v}" ${v === state.edit.gifWidth ? 'selected' : ''}>${v} px</option>`).join('')}
                    </select>
                  </div>
                </div>
              ` : ''}
            </section>

            <!-- 06. Audio Studio (Collapsed until needed) -->
            ${(fmt !== 'gif' && src.hasAudio) ? `
              <details class="ms-collapse-card" ${fmt === 'mp3' || state.edit.mute || state.edit.volume !== 100 || state.edit.fadeIn > 0 || state.edit.fadeOut > 0 ? 'open' : ''}>
                <summary>${tr('secAudioTitle')}</summary>
                <div class="ms-collapse-body">

                ${fmt === 'mp4' ? `
                  <label class="check" style="margin-bottom:10px">
                    <input type="checkbox" id="msMuteChk" ${state.edit.mute ? 'checked' : ''} />
                    <span>${tr('lblMuteVideo')}</span>
                  </label>
                ` : ''}

                ${fmt === 'mp3' ? `
                  <div class="ms-field" style="margin-bottom:12px">
                    <label>${tr('lblMp3Bitrate')}</label>
                    <div class="ms-pill-grid">${bitratePillsHtml}</div>
                  </div>
                ` : ''}

                <div class="${fmt === 'mp4' && state.edit.mute ? 'hidden' : ''}">
                  <div style="margin-bottom:14px;padding-bottom:12px;border-bottom:1px dashed var(--line)">
                    ${voiceChangerBodyHtml}
                  </div>

                  <div class="ms-field" style="margin-bottom:10px">
                    <div class="ms-range-head">
                      <span>${tr('lblVolume')}</span>
                      <span class="ms-range-val" id="msVolVal">${state.edit.volume}%</span>
                    </div>
                    <input type="range" id="msVolRange" min="${audLim.minVolume}" max="${audLim.maxVolume}" step="${audLim.stepVolume}" value="${state.edit.volume}" />
                  </div>

                  <div class="ms-grid-2">
                    <div class="ms-field">
                      <div class="ms-range-head">
                        <span>${tr('lblFadeIn')}</span>
                        <span class="ms-range-val" id="msFadeInVal">${state.edit.fadeIn}${tr('unitSec')}</span>
                      </div>
                      <input type="range" id="msFadeInRange" min="0" max="${audLim.maxFadeSec}" step="${audLim.stepFadeSec}" value="${state.edit.fadeIn}" />
                    </div>
                    <div class="ms-field">
                      <div class="ms-range-head">
                        <span>${tr('lblFadeOut')}</span>
                        <span class="ms-range-val" id="msFadeOutVal">${state.edit.fadeOut}${tr('unitSec')}</span>
                      </div>
                      <input type="range" id="msFadeOutRange" min="0" max="${audLim.maxFadeSec}" step="${audLim.stepFadeSec}" value="${state.edit.fadeOut}" />
                    </div>
                  </div>
                </div>
                </div>
              </details>
            ` : ''}

            <!-- Export Action & Logs -->
            <section class="ssk-card">
              <button type="button" id="msProcessBtn" class="ssk-btn ssk-btn-pri ssk-btn-lg" style="width:100%" ${state.job.running ? 'disabled' : ''}>
                ${UI_ICONS.bolt}
                <span>${state.job.running ? tr('processingMediaStatus') : tr('btnProcessExport')}</span>
              </button>

              ${state.job.running ? `
                <div class="ms-progress-box" id="msJobProgBox">
                  <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:800">
                    <span id="msJobStatusLbl">${escapeHtml(state.job.statusText || tr('processingMediaStatus'))}</span>
                    <span id="msJobPct" style="font-family:var(--font-mono)">${Math.round((state.job.progress || 0) * 100)}%</span>
                  </div>
                  <div class="ms-progress-bar"><div id="msJobFill" style="width:${Math.round((state.job.progress || 0) * 100)}%"></div></div>
                </div>
              ` : ''}

              ${(state.job.command || state.job.logs) ? `
                <div style="margin-top:10px">
                  <button type="button" id="msToggleLogsBtn" class="ssk-btn ssk-btn-sm">${tr('lblShowLogs')}</button>
                  <pre id="msLogConsole" class="ms-log-console ${state.job.showLogs ? '' : 'hidden'}">${escapeHtml(`$ ${state.job.command}\n\n${state.job.logs}`)}</pre>
                </div>
              ` : ''}
            </section>
          `}
        </div>
      </div>
    `;
  }

  function renderWorkspace() {
    stopChromaLoop();
    const mount = document.getElementById('ssk-media-workspace');
    if (!mount) {
      throw new Error('Missing #ssk-media-workspace mount element.');
    }

    SSKPlatform.updateDocumentTitle({
      ar: SSKPlatform.requireValue(cfg, 'i18n.ar.pageTitle'),
      en: SSKPlatform.requireValue(cfg, 'i18n.en.pageTitle')
    });

    if (!state.sourceTab && !state.source) {
      mount.innerHTML = renderDirectoryCards();
    } else if (state.sourceTab === 'image') {
      mount.innerHTML = `
        ${renderActiveCardHeader()}
        <div id="msImageStudioMount"></div>
      `;
      if (window.SSKImageStudio) {
        window.SSKImageStudio.mount(document.getElementById('msImageStudioMount'), cfg);
      }
    } else {
      mount.innerHTML = `
        ${renderActiveCardHeader()}
        ${!state.source ? renderSourceAcquisition() : renderStudioEditor()}
      `;
    }

    bindEvents(mount);
  }

  function bindWatermarkDrag(wmBounds, wmItem) {
    wmItem.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();

      const boundsRect = wmBounds.getBoundingClientRect();
      const itemRect = wmItem.getBoundingClientRect();
      if (!boundsRect.width || !boundsRect.height) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const origX = state.watermark.normX;
      const origY = state.watermark.normY;
      const maxX = Math.max(0, 1 - itemRect.width / boundsRect.width);
      const maxY = Math.max(0, 1 - itemRect.height / boundsRect.height);

      const pid = e.pointerId;
      wmItem.setPointerCapture(pid);

      const onMove = ev => {
        if (ev.pointerId !== pid) return;
        const dx = (ev.clientX - startX) / boundsRect.width;
        const dy = (ev.clientY - startY) / boundsRect.height;
        state.watermark.normX = Math.max(0, Math.min(maxX, origX + dx));
        state.watermark.normY = Math.max(0, Math.min(maxY, origY + dy));
        state.watermark.position = null;
        document.querySelectorAll('[data-wm-pos]').forEach(b => b.classList.remove('active'));
        updateWatermarkOverlayDom();
      };

      const onUp = ev => {
        if (ev.pointerId !== pid) return;
        wmItem.removeEventListener('pointermove', onMove);
        wmItem.removeEventListener('pointerup', onUp);
        wmItem.removeEventListener('pointercancel', onUp);
      };

      wmItem.addEventListener('pointermove', onMove);
      wmItem.addEventListener('pointerup', onUp);
      wmItem.addEventListener('pointercancel', onUp);
    });
  }

  function bindCropInteraction(videoWrap, cropBox) {
    cropBox.addEventListener('pointerdown', e => {
      if (state.chroma.picking) return;
      e.preventDefault();
      e.stopPropagation();

      const handle = e.target.dataset.h || 'move';
      const wrapRect = videoWrap.getBoundingClientRect();
      if (!wrapRect.width || !wrapRect.height || !state.source) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const orig = { ...state.edit.cropNorm };
      const pid = e.pointerId;
      cropBox.setPointerCapture(pid);

      const preset = cfg.cropPresets.find(p => p.id === state.edit.cropPreset);
      const lockedAspectNorm = (preset && preset.w > 0 && state.source.width && state.source.height)
        ? ((preset.w / preset.h) * (state.source.height / state.source.width))
        : null;

      const minNorm = 0.08;

      const onMove = ev => {
        if (ev.pointerId !== pid) return;
        const dx = (ev.clientX - startX) / wrapRect.width;
        const dy = (ev.clientY - startY) / wrapRect.height;

        if (handle === 'move') {
          state.edit.cropNorm.x = Math.max(0, Math.min(1 - orig.w, orig.x + dx));
          state.edit.cropNorm.y = Math.max(0, Math.min(1 - orig.h, orig.y + dy));
          updateCropOverlayDom();
          return;
        }

        let nx = orig.x, ny = orig.y, nw = orig.w, nh = orig.h;

        if (handle.includes('e')) nw = Math.max(minNorm, Math.min(1 - orig.x, orig.w + dx));
        if (handle.includes('s')) nh = Math.max(minNorm, Math.min(1 - orig.y, orig.h + dy));
        if (handle.includes('w')) {
          const maxDx = orig.w - minNorm;
          const clampedDx = Math.max(-orig.x, Math.min(maxDx, dx));
          nx = orig.x + clampedDx;
          nw = orig.w - clampedDx;
        }
        if (handle.includes('n')) {
          const maxDy = orig.h - minNorm;
          const clampedDy = Math.max(-orig.y, Math.min(maxDy, dy));
          ny = orig.y + clampedDy;
          nh = orig.h - clampedDy;
        }

        if (lockedAspectNorm) {
          nh = nw / lockedAspectNorm;
          if (ny + nh > 1) {
            nh = 1 - ny;
            nw = nh * lockedAspectNorm;
          }
          if (nx + nw > 1) {
            nw = 1 - nx;
            nh = nw / lockedAspectNorm;
          }
        }

        state.edit.cropNorm = { x: nx, y: ny, w: nw, h: nh };
        updateCropOverlayDom();
      };

      const onUp = ev => {
        if (ev.pointerId !== pid) return;
        cropBox.removeEventListener('pointermove', onMove);
        cropBox.removeEventListener('pointerup', onUp);
        cropBox.removeEventListener('pointercancel', onUp);
      };

      cropBox.addEventListener('pointermove', onMove);
      cropBox.addEventListener('pointerup', onUp);
      cropBox.addEventListener('pointercancel', onUp);
    });
  }

  function openSourceCard(cardId, updateHash) {
    const modules = SSKPlatform.requireValue(cfg, 'modules');
    const found = modules.find(m => m.id === cardId);
    if (!found) {
      closeToDirectory(updateHash);
      return;
    }
    state.sourceTab = found.id;
    if (updateHash && window.location.hash !== `#${found.id}`) {
      history.pushState(null, '', `#${found.id}`);
    }
    renderWorkspace();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeToDirectory(updateHash) {
    if (state.acquiring || state.job.running) return;
    if (state.recorder.active) {
      if (state.recorder.mediaRecorder && state.recorder.mediaRecorder.state !== 'inactive') {
        state.recorder.mediaRecorder.onstop = null;
        try { state.recorder.mediaRecorder.stop(); } catch (_) {}
      }
      releaseRecorderResources();
    }
    stopChromaLoop();
    revokeActiveSourceUrl();
    revokeActiveResultUrl();
    resetCompositingAssets();
    state.source = null;
    state.job.result = null;
    state.sourceTab = null;
    if (updateHash && window.location.hash) {
      history.pushState(null, '', window.location.pathname + window.location.search);
    }
    renderWorkspace();
  }

  function syncMediaRouteFromHash() {
    const raw = (window.location.hash || '').replace(/^#/, '').trim();
    if (!raw) {
      closeToDirectory(false);
      return;
    }
    if (raw === 'social') {
      state.videoSourceMode = 'link';
      openSourceCard('video', false);
      return;
    }
    if (raw === 'local') {
      state.videoSourceMode = 'file';
      openSourceCard('video', false);
      return;
    }
    openSourceCard(raw, false);
  }

  function bindEvents(mount) {
    mount.querySelectorAll('[data-open-src]').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('[data-ssk-fav]')) return;
        openSourceCard(card.dataset.openSrc, true);
      });
      card.addEventListener('keydown', e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.closest('[data-ssk-fav]')) return;
        e.preventDefault();
        openSourceCard(card.dataset.openSrc, true);
      });
    });
    SSKPlatform.bindFavButtons(mount);

    mount.querySelectorAll('[data-vid-src]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.videoSourceMode = btn.dataset.vidSrc;
        renderWorkspace();
      });
    });

    const backCardsBtn = document.getElementById('msBackCardsBtn');
    if (backCardsBtn) {
      backCardsBtn.addEventListener('click', () => {
        closeToDirectory(true);
      });
    }

    const socialUrlIn = document.getElementById('msSocialUrl');
    if (socialUrlIn) {
      socialUrlIn.addEventListener('input', () => {
        state.social.url = socialUrlIn.value;
      });
      socialUrlIn.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !state.acquiring) {
          e.preventDefault();
          handleAcquireSocialUrl(true);
        }
      });
    }

    const fetchModeEl = document.getElementById('msFetchMode');
    if (fetchModeEl) fetchModeEl.addEventListener('change', () => { state.social.mode = fetchModeEl.value; });

    const fetchQualityEl = document.getElementById('msFetchQuality');
    if (fetchQualityEl) fetchQualityEl.addEventListener('change', () => { state.social.quality = fetchQualityEl.value; });

    const fetchEditorBtn = document.getElementById('msFetchEditorBtn');
    if (fetchEditorBtn) fetchEditorBtn.addEventListener('click', () => handleAcquireSocialUrl(true));

    const fetchDirectBtn = document.getElementById('msFetchDirectBtn');
    if (fetchDirectBtn) fetchDirectBtn.addEventListener('click', () => handleAcquireSocialUrl(false));

    const dropEl = document.getElementById('msDropzone');
    const fileIn = document.getElementById('msFileInput');
    if (dropEl && fileIn) {
      dropEl.addEventListener('click', () => { if (!state.acquiring) fileIn.click(); });
      fileIn.addEventListener('change', e => handleLocalFileUpload(e.target.files[0]));
      dropEl.addEventListener('dragover', e => { e.preventDefault(); dropEl.classList.add('over'); });
      dropEl.addEventListener('dragleave', () => dropEl.classList.remove('over'));
      dropEl.addEventListener('drop', e => {
        e.preventDefault();
        e.stopPropagation();
        dropEl.classList.remove('over');
        if (!state.acquiring && !state.recorder.active && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleLocalFileUpload(e.dataTransfer.files[0]);
        }
      });
    }

    const startRecBtn = document.getElementById('msStartRecBtn');
    if (startRecBtn) startRecBtn.addEventListener('click', startMicRecording);

    const stopRecBtn = document.getElementById('msStopRecBtn');
    if (stopRecBtn) stopRecBtn.addEventListener('click', stopMicRecordingAndEdit);

    const cancelRecBtn = document.getElementById('msCancelRecBtn');
    if (cancelRecBtn) cancelRecBtn.addEventListener('click', cancelMicRecording);

    if (!state.source) return;

    document.getElementById('msChangeSourceBtn').addEventListener('click', () => {
      stopChromaLoop();
      revokeActiveSourceUrl();
      revokeActiveResultUrl();
      resetCompositingAssets();
      state.source = null;
      state.job.result = null;
      renderWorkspace();
    });

    const mediaEl = document.getElementById('msVideoEl') || document.getElementById('msAudioEl');
    const videoWrap = document.getElementById('msVideoWrap');

    if (mediaEl) {
      applyLiveMediaPlaybackSettings(mediaEl);
      mediaEl.addEventListener('loadeddata', () => {
        if (state.playback.currentTime > 0 && state.playback.currentTime < state.source.duration) {
          mediaEl.currentTime = state.playback.currentTime;
        }
        applyLiveMediaPlaybackSettings(mediaEl);
        updateCropOverlayDom();
        updateTimelineDom();
        renderChromaPreviewFrame();
      });

      mediaEl.addEventListener('seeked', () => {
        renderChromaPreviewFrame();
      });

      mediaEl.addEventListener('timeupdate', () => {
        state.playback.currentTime = mediaEl.currentTime;
        if (state.playback.loopTrim && state.edit.trimEnd > state.edit.trimStart && mediaEl.currentTime >= state.edit.trimEnd) {
          mediaEl.currentTime = state.edit.trimStart;
        }
        updateTimelineDom();
        if (mediaEl.paused) {
          renderChromaPreviewFrame();
        }
      });

      mediaEl.addEventListener('play', () => {
        state.playback.playing = true;
        const btn = document.getElementById('msPlayBtn');
        if (btn) btn.innerHTML = `${UI_ICONS.pause}<span id="msPlayLbl">${tr('btnPause')}</span>`;
        if (state.chroma.enabled && state.chroma.livePreview) {
          startChromaLoop();
        }
      });

      mediaEl.addEventListener('pause', () => {
        state.playback.playing = false;
        stopChromaLoop();
        const btn = document.getElementById('msPlayBtn');
        if (btn) btn.innerHTML = `${UI_ICONS.play}<span id="msPlayLbl">${tr('btnPlay')}</span>`;
        renderChromaPreviewFrame();
      });
    }

    if (videoWrap && mediaEl) {
      videoWrap.addEventListener('click', e => {
        if (!state.chroma.picking) return;
        e.preventDefault();
        e.stopPropagation();
        sampleVideoColorAtEvent(e, videoWrap, mediaEl);
      });
    }

    const playBtn = document.getElementById('msPlayBtn');
    if (playBtn && mediaEl) {
      playBtn.addEventListener('click', async () => {
        if (mediaEl.paused) {
          applyLiveMediaPlaybackSettings(mediaEl);
          if (mediaEl._sskDspEngine) {
            await mediaEl._sskDspEngine.resume();
          }
          if (mediaEl.currentTime < state.edit.trimStart || mediaEl.currentTime >= state.edit.trimEnd) {
            mediaEl.currentTime = state.edit.trimStart;
          }
          mediaEl.play();
        } else {
          mediaEl.pause();
        }
      });
    }

    mount.querySelectorAll('[data-seek-delta]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!mediaEl) return;
        const delta = parseFloat(btn.dataset.seekDelta) || 0;
        const dur = state.source.duration || 0;
        mediaEl.currentTime = Math.max(0, Math.min(dur, (mediaEl.currentTime || 0) + delta));
        state.playback.currentTime = mediaEl.currentTime;
        updateTimelineDom();
      });
    });

    const loopChk = document.getElementById('msLoopChk');
    if (loopChk) loopChk.addEventListener('change', () => { state.playback.loopTrim = loopChk.checked; });

    const timelineTrack = document.getElementById('msTimelineTrack');
    if (timelineTrack && mediaEl) {
      timelineTrack.addEventListener('pointerdown', e => {
        const rect = timelineTrack.getBoundingClientRect();
        const seek = clientX => {
          const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
          mediaEl.currentTime = frac * (state.source.duration || 0);
          state.playback.currentTime = mediaEl.currentTime;
          updateTimelineDom();
        };
        seek(e.clientX);
        const pid = e.pointerId;
        timelineTrack.setPointerCapture(pid);
        const mv = ev => { if (ev.pointerId === pid) seek(ev.clientX); };
        const up = ev => {
          if (ev.pointerId === pid) {
            timelineTrack.removeEventListener('pointermove', mv);
            timelineTrack.removeEventListener('pointerup', up);
          }
        };
        timelineTrack.addEventListener('pointermove', mv);
        timelineTrack.addEventListener('pointerup', up);
      });
    }

    const cropBox = document.getElementById('msCropBox');
    if (videoWrap && cropBox) {
      bindCropInteraction(videoWrap, cropBox);
      updateCropOverlayDom();
    }

    const wmBounds = document.getElementById('msWmBounds');
    const wmItem = document.getElementById('msWmItem');
    if (wmBounds && wmItem) {
      bindWatermarkDrag(wmBounds, wmItem);
      updateWatermarkOverlayDom();
    }

    const snapPngBtn = document.getElementById('msSnapPngBtn');
    if (snapPngBtn) snapPngBtn.addEventListener('click', () => captureFrameSnapshot('png'));
    const snapJpgBtn = document.getElementById('msSnapJpgBtn');
    if (snapJpgBtn) snapJpgBtn.addEventListener('click', () => captureFrameSnapshot('jpg'));

    // Trim Controls
    const minDur = SSKPlatform.requireValue(cfg, 'minTrimDurationSec');
    const nudgeStep = SSKPlatform.requireValue(cfg, 'trimNudgeSec');
    const startIn = document.getElementById('msTrimStartIn');
    const endIn = document.getElementById('msTrimEndIn');

    const syncTrimInputs = () => {
      const dur = state.source.duration || 0;
      state.edit.trimStart = Math.max(0, Math.min(dur - minDur, state.edit.trimStart));
      state.edit.trimEnd = Math.max(state.edit.trimStart + minDur, Math.min(dur, state.edit.trimEnd));
      if (startIn) startIn.value = state.edit.trimStart.toFixed(1);
      if (endIn) endIn.value = state.edit.trimEnd.toFixed(1);
      updateTimelineDom();
    };

    const waveStage = document.getElementById('msWaveStage');
    if (waveStage && mediaEl) {
      waveStage.addEventListener('pointerdown', e => {
        e.preventDefault();
        const handleEl = e.target.closest('[data-wave-h]');
        const dragMode = handleEl ? handleEl.dataset.waveH : 'scrub';
        const rect = waveStage.getBoundingClientRect();
        if (!rect.width) return;

        const applyWavePointer = clientX => {
          const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
          const sec = frac * (state.source.duration || 0);
          if (dragMode === 'start') {
            state.edit.trimStart = Math.max(0, Math.min(state.edit.trimEnd - minDur, sec));
            syncTrimInputs();
          } else if (dragMode === 'end') {
            state.edit.trimEnd = Math.max(state.edit.trimStart + minDur, Math.min(state.source.duration || 0, sec));
            syncTrimInputs();
          } else {
            mediaEl.currentTime = sec;
            state.playback.currentTime = sec;
            updateTimelineDom();
          }
        };

        applyWavePointer(e.clientX);
        const pid = e.pointerId;
        waveStage.setPointerCapture(pid);
        const mv = ev => { if (ev.pointerId === pid) applyWavePointer(ev.clientX); };
        const up = ev => {
          if (ev.pointerId === pid) {
            waveStage.removeEventListener('pointermove', mv);
            waveStage.removeEventListener('pointerup', up);
            waveStage.removeEventListener('pointercancel', up);
          }
        };
        waveStage.addEventListener('pointermove', mv);
        waveStage.addEventListener('pointerup', up);
        waveStage.addEventListener('pointercancel', up);
      });
    }

    if (startIn) {
      startIn.addEventListener('change', () => {
        state.edit.trimStart = parseFloat(startIn.value) || 0;
        syncTrimInputs();
        if (mediaEl) mediaEl.currentTime = state.edit.trimStart;
      });
    }
    if (endIn) {
      endIn.addEventListener('change', () => {
        state.edit.trimEnd = parseFloat(endIn.value) || state.source.duration;
        syncTrimInputs();
      });
    }

    mount.querySelectorAll('[data-nudge]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [target, dir] = btn.dataset.nudge.split(':');
        const delta = Number(dir) * nudgeStep;
        if (target === 'start') state.edit.trimStart += delta;
        else state.edit.trimEnd += delta;
        syncTrimInputs();
      });
    });

    document.getElementById('msSetStartBtn').addEventListener('click', () => {
      state.edit.trimStart = state.playback.currentTime;
      syncTrimInputs();
    });
    document.getElementById('msSetEndBtn').addEventListener('click', () => {
      state.edit.trimEnd = state.playback.currentTime;
      syncTrimInputs();
    });
    document.getElementById('msResetTrimBtn').addEventListener('click', () => {
      state.edit.trimStart = 0;
      state.edit.trimEnd = state.source.duration;
      syncTrimInputs();
    });

    // Crop Presets
    mount.querySelectorAll('[data-crop-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        applyCropPresetGeometry(btn.dataset.cropPreset);
        mount.querySelectorAll('[data-crop-preset]').forEach(b => b.classList.toggle('active', b === btn));
        updateCropOverlayDom();
      });
    });

    // Chroma Key Bindings
    const chromaEnableChk = document.getElementById('msChromaEnableChk');
    if (chromaEnableChk) {
      chromaEnableChk.addEventListener('change', () => {
        state.chroma.enabled = chromaEnableChk.checked;
        state.chroma.picking = false;
        renderWorkspace();
      });
    }

    const chromaLiveChk = document.getElementById('msChromaLiveChk');
    if (chromaLiveChk) {
      chromaLiveChk.addEventListener('change', () => {
        state.chroma.livePreview = chromaLiveChk.checked;
        renderChromaPreviewFrame();
        if (state.playback.playing && state.chroma.livePreview) startChromaLoop();
      });
    }

    const keyColorIn = document.getElementById('msKeyColorIn');
    if (keyColorIn) {
      keyColorIn.addEventListener('input', () => {
        state.chroma.keyColor = keyColorIn.value;
        mount.querySelectorAll('[data-key-swatch]').forEach(b => b.classList.toggle('active', b.dataset.keySwatch.toLowerCase() === keyColorIn.value.toLowerCase()));
        renderChromaPreviewFrame();
      });
    }

    mount.querySelectorAll('[data-key-swatch]').forEach(sw => {
      sw.addEventListener('click', () => {
        state.chroma.keyColor = sw.dataset.keySwatch;
        if (keyColorIn) keyColorIn.value = sw.dataset.keySwatch;
        mount.querySelectorAll('[data-key-swatch]').forEach(b => b.classList.toggle('active', b === sw));
        renderChromaPreviewFrame();
      });
    });

    const eyedropperBtn = document.getElementById('msEyedropperBtn');
    if (eyedropperBtn) {
      eyedropperBtn.addEventListener('click', () => {
        state.chroma.picking = !state.chroma.picking;
        if (mediaEl && !mediaEl.paused && state.chroma.picking) {
          mediaEl.pause();
        }
        renderWorkspace();
      });
    }

    const simRange = document.getElementById('msSimRange');
    if (simRange) {
      simRange.addEventListener('input', () => {
        state.chroma.similarity = parseFloat(simRange.value);
        document.getElementById('msSimVal').textContent = state.chroma.similarity.toFixed(2);
        renderChromaPreviewFrame();
      });
    }

    const blendRange = document.getElementById('msBlendRange');
    if (blendRange) {
      blendRange.addEventListener('input', () => {
        state.chroma.blend = parseFloat(blendRange.value);
        document.getElementById('msBlendVal').textContent = state.chroma.blend.toFixed(2);
        renderChromaPreviewFrame();
      });
    }

    const despillChk = document.getElementById('msDespillChk');
    if (despillChk) {
      despillChk.addEventListener('change', () => {
        state.chroma.despill = despillChk.checked;
        renderChromaPreviewFrame();
      });
    }

    mount.querySelectorAll('[data-bg-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.chroma.bgMode = btn.dataset.bgMode;
        renderWorkspace();
      });
    });

    const bgColorIn = document.getElementById('msBgColorIn');
    if (bgColorIn) {
      bgColorIn.addEventListener('input', () => {
        state.chroma.bgColor = bgColorIn.value;
        mount.querySelectorAll('[data-bg-swatch]').forEach(b => b.classList.toggle('active', b.dataset.bgSwatch.toLowerCase() === bgColorIn.value.toLowerCase()));
        renderChromaPreviewFrame();
      });
    }

    mount.querySelectorAll('[data-bg-swatch]').forEach(sw => {
      sw.addEventListener('click', () => {
        state.chroma.bgColor = sw.dataset.bgSwatch;
        if (bgColorIn) bgColorIn.value = sw.dataset.bgSwatch;
        mount.querySelectorAll('[data-bg-swatch]').forEach(b => b.classList.toggle('active', b === sw));
        renderChromaPreviewFrame();
      });
    });

    const uploadBgBtn = document.getElementById('msUploadBgBtn');
    const bgFileIn = document.getElementById('msBgFileIn');
    if (uploadBgBtn && bgFileIn) {
      uploadBgBtn.addEventListener('click', () => bgFileIn.click());
      bgFileIn.addEventListener('change', e => handleBgAssetFile(e.target.files[0]));
    }

    const bgBlurRange = document.getElementById('msBgBlurRange');
    if (bgBlurRange) {
      bgBlurRange.addEventListener('input', () => {
        state.chroma.bgBlur = parseInt(bgBlurRange.value, 10);
        document.getElementById('msBgBlurVal').textContent = `${state.chroma.bgBlur}px`;
        renderChromaPreviewFrame();
      });
    }

    // Watermark Bindings
    const wmEnableChk = document.getElementById('msWmEnableChk');
    if (wmEnableChk) {
      wmEnableChk.addEventListener('change', () => {
        state.watermark.enabled = wmEnableChk.checked;
        if (state.watermark.enabled && state.watermark.mode === 'text') {
          rebuildTextWatermarkGraphic();
        }
        if (state.watermark.enabled && state.watermark.position) {
          snapWatermarkToPreset(state.watermark.position);
        }
        renderWorkspace();
      });
    }

    mount.querySelectorAll('[data-wm-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.watermark.mode = btn.dataset.wmMode;
        if (state.watermark.mode === 'text') rebuildTextWatermarkGraphic();
        if (state.watermark.position) snapWatermarkToPreset(state.watermark.position);
        renderWorkspace();
      });
    });

    const wmTextIn = document.getElementById('msWmTextIn');
    if (wmTextIn) {
      wmTextIn.addEventListener('input', () => {
        state.watermark.text = wmTextIn.value;
        rebuildTextWatermarkGraphic();
        if (state.watermark.position) snapWatermarkToPreset(state.watermark.position);
        updateWatermarkOverlayDom();
      });
    }

    const wmFontSel = document.getElementById('msWmFontSel');
    if (wmFontSel) {
      wmFontSel.addEventListener('change', () => {
        state.watermark.fontFamily = wmFontSel.value;
        rebuildTextWatermarkGraphic();
        if (state.watermark.position) snapWatermarkToPreset(state.watermark.position);
        updateWatermarkOverlayDom();
      });
    }

    const wmTextColorIn = document.getElementById('msWmTextColorIn');
    if (wmTextColorIn) {
      wmTextColorIn.addEventListener('input', () => {
        state.watermark.textColor = wmTextColorIn.value;
        rebuildTextWatermarkGraphic();
        updateWatermarkOverlayDom();
      });
    }

    const wmBgBoxChk = document.getElementById('msWmBgBoxChk');
    if (wmBgBoxChk) {
      wmBgBoxChk.addEventListener('change', () => {
        state.watermark.bgBox = wmBgBoxChk.checked;
        rebuildTextWatermarkGraphic();
        renderWorkspace();
      });
    }

    const wmBgColorIn = document.getElementById('msWmBgColorIn');
    if (wmBgColorIn) {
      wmBgColorIn.addEventListener('input', () => {
        state.watermark.bgColor = wmBgColorIn.value;
        rebuildTextWatermarkGraphic();
        updateWatermarkOverlayDom();
      });
    }

    const uploadWmBtn = document.getElementById('msUploadWmBtn');
    const wmFileIn = document.getElementById('msWmFileIn');
    if (uploadWmBtn && wmFileIn) {
      uploadWmBtn.addEventListener('click', () => wmFileIn.click());
      wmFileIn.addEventListener('change', e => handleWatermarkImageFile(e.target.files[0]));
    }

    const wmScaleRange = document.getElementById('msWmScaleRange');
    if (wmScaleRange) {
      wmScaleRange.addEventListener('input', () => {
        state.watermark.scale = parseFloat(wmScaleRange.value);
        document.getElementById('msWmScaleVal').textContent = `${Math.round(state.watermark.scale * 100)}%`;
        if (state.watermark.position) snapWatermarkToPreset(state.watermark.position);
        updateWatermarkOverlayDom();
      });
    }

    const wmOpRange = document.getElementById('msWmOpRange');
    if (wmOpRange) {
      wmOpRange.addEventListener('input', () => {
        state.watermark.opacity = parseFloat(wmOpRange.value);
        document.getElementById('msWmOpVal').textContent = `${Math.round(state.watermark.opacity * 100)}%`;
        updateWatermarkOverlayDom();
      });
    }

    mount.querySelectorAll('[data-wm-pos]').forEach(btn => {
      btn.addEventListener('click', () => {
        snapWatermarkToPreset(btn.dataset.wmPos);
        mount.querySelectorAll('[data-wm-pos]').forEach(b => b.classList.toggle('active', b === btn));
        updateWatermarkOverlayDom();
      });
    });

    // Format, Speed & Quality
    mount.querySelectorAll('[data-out-fmt]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        state.edit.format = btn.dataset.outFmt;
        renderWorkspace();
      });
    });

    const syncSpeedUi = newSpeed => {
      state.edit.speed = Math.max(0.25, Math.min(4.0, Number(newSpeed) || 1));
      applyLiveMediaPlaybackSettings(mediaEl);
      mount.querySelectorAll('[data-speed]').forEach(b => {
        b.classList.toggle('active', Math.abs(parseFloat(b.dataset.speed) - state.edit.speed) < 0.005);
      });
      const fineRange = document.getElementById('msFineSpeedRange');
      const fineVal = document.getElementById('msFineSpeedVal');
      const waveStatus = document.getElementById('msWaveStatus');
      if (fineRange) fineRange.value = String(state.edit.speed);
      if (fineVal) fineVal.textContent = `${state.edit.speed.toFixed(2)}x`;
      if (waveStatus && !state.waveform.loading) waveStatus.textContent = `${state.edit.speed.toFixed(2)}x`;
      updateTimelineDom();
    };

    mount.querySelectorAll('[data-speed]').forEach(btn => {
      btn.addEventListener('click', () => {
        syncSpeedUi(parseFloat(btn.dataset.speed));
      });
    });

    const fineSpeedRange = document.getElementById('msFineSpeedRange');
    if (fineSpeedRange) {
      fineSpeedRange.addEventListener('input', () => {
        syncSpeedUi(parseFloat(fineSpeedRange.value));
      });
    }

    const resetSpeedBtn = document.getElementById('msResetSpeedBtn');
    if (resetSpeedBtn) {
      resetSpeedBtn.addEventListener('click', () => {
        syncSpeedUi(SSKPlatform.requireValue(cfg, 'defaultSpeed'));
      });
    }

    const preservePitchChk = document.getElementById('msPreservePitchChk');
    if (preservePitchChk) {
      preservePitchChk.addEventListener('change', () => {
        state.edit.preservePitch = preservePitchChk.checked;
        applyLiveMediaPlaybackSettings(mediaEl);
      });
    }

    const syncVoiceSlidersDom = () => {
      const thRange = document.getElementById('msThicknessRange');
      const thVal = document.getElementById('msThicknessVal');
      const pRange = document.getElementById('msPitchRange');
      const pVal = document.getElementById('msPitchVal');
      if (thRange) thRange.value = String(state.edit.voiceThickness);
      if (thVal) thVal.textContent = formatThicknessReadout(state.edit.voiceThickness);
      if (pRange) pRange.value = String(state.edit.pitchSemitones);
      if (pVal) pVal.textContent = formatPitchReadout(state.edit.pitchSemitones);
      applyLiveMediaPlaybackSettings(mediaEl);
    };

    const thicknessRange = document.getElementById('msThicknessRange');
    if (thicknessRange) {
      thicknessRange.addEventListener('input', () => {
        state.edit.voiceThickness = parseInt(thicknessRange.value, 10) || 0;
        syncVoiceSlidersDom();
      });
    }

    const pitchRange = document.getElementById('msPitchRange');
    if (pitchRange) {
      pitchRange.addEventListener('input', () => {
        state.edit.pitchSemitones = parseFloat(pitchRange.value) || 0;
        syncVoiceSlidersDom();
      });
    }

    const resetVoiceBtn = document.getElementById('msResetVoiceBtn');
    if (resetVoiceBtn) {
      resetVoiceBtn.addEventListener('click', () => {
        state.edit.pitchSemitones = SSKPlatform.requireValue(cfg, 'pitchSemitoneRange.default');
        state.edit.voiceThickness = SSKPlatform.requireValue(cfg, 'thicknessRange.default');
        if (state.voicePreview.url) {
          URL.revokeObjectURL(state.voicePreview.url);
          state.voicePreview.url = null;
          renderWorkspace();
          return;
        }
        syncVoiceSlidersDom();
      });
    }

    const previewVoiceBtn = document.getElementById('msPreviewVoiceBtn');
    if (previewVoiceBtn) {
      previewVoiceBtn.addEventListener('click', handlePreviewVoiceSample);
    }

    mount.querySelectorAll('[data-audio-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.edit.audioPreset = btn.dataset.audioPreset;
        mount.querySelectorAll('[data-audio-preset]').forEach(b => b.classList.toggle('active', b === btn));
        applyLiveMediaPlaybackSettings(mediaEl);
      });
    });

    const normalizeChk = document.getElementById('msNormalizeChk');
    if (normalizeChk) {
      normalizeChk.addEventListener('change', () => {
        state.edit.normalizeAudio = normalizeChk.checked;
      });
    }

    const reverseChk = document.getElementById('msReverseChk');
    if (reverseChk) {
      reverseChk.addEventListener('change', async () => {
        const wantReverse = reverseChk.checked;
        state.edit.reverseAudio = wantReverse;
        if (mediaEl && !mediaEl.paused) {
          mediaEl.pause();
        }
        if (wantReverse) {
          reverseChk.disabled = true;
          const revUrl = await ensureReversedAudioReady();
          reverseChk.disabled = false;
          if (mediaEl && revUrl) {
            mediaEl.src = revUrl;
            mediaEl.load();
          }
        } else if (mediaEl && state.source) {
          mediaEl.src = state.source.streamUrl;
          mediaEl.load();
        }
        state.playback.currentTime = state.edit.trimStart;
        updateTimelineDom();
      });
    }

    const resSel = document.getElementById('msResSelect');
    if (resSel) resSel.addEventListener('change', () => { state.edit.resolution = resSel.value; });

    const qualSel = document.getElementById('msQualitySelect');
    if (qualSel) qualSel.addEventListener('change', () => { state.edit.qualityTierId = qualSel.value; });

    const gifFpsSel = document.getElementById('msGifFpsSelect');
    if (gifFpsSel) gifFpsSel.addEventListener('change', () => { state.edit.gifFps = parseInt(gifFpsSel.value, 10); });

    const gifWidthSel = document.getElementById('msGifWidthSelect');
    if (gifWidthSel) gifWidthSel.addEventListener('change', () => { state.edit.gifWidth = parseInt(gifWidthSel.value, 10); });

    // Audio Studio
    const muteChk = document.getElementById('msMuteChk');
    if (muteChk) {
      muteChk.addEventListener('change', () => {
        state.edit.mute = muteChk.checked;
        renderWorkspace();
      });
    }

    mount.querySelectorAll('[data-bitrate]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.edit.mp3Bitrate = parseInt(btn.dataset.bitrate, 10);
        mount.querySelectorAll('[data-bitrate]').forEach(b => b.classList.toggle('active', b === btn));
      });
    });

    const volRange = document.getElementById('msVolRange');
    if (volRange) {
      volRange.addEventListener('input', () => {
        state.edit.volume = parseInt(volRange.value, 10);
        document.getElementById('msVolVal').textContent = `${state.edit.volume}%`;
        applyLiveMediaPlaybackSettings(mediaEl);
      });
    }

    const fadeInRange = document.getElementById('msFadeInRange');
    if (fadeInRange) {
      fadeInRange.addEventListener('input', () => {
        state.edit.fadeIn = parseFloat(fadeInRange.value);
        document.getElementById('msFadeInVal').textContent = `${state.edit.fadeIn}${tr('unitSec')}`;
      });
    }

    const fadeOutRange = document.getElementById('msFadeOutRange');
    if (fadeOutRange) {
      fadeOutRange.addEventListener('input', () => {
        state.edit.fadeOut = parseFloat(fadeOutRange.value);
        document.getElementById('msFadeOutVal').textContent = `${state.edit.fadeOut}${tr('unitSec')}`;
      });
    }

    document.getElementById('msProcessBtn').addEventListener('click', handleProcessExport);

    const toggleLogsBtn = document.getElementById('msToggleLogsBtn');
    if (toggleLogsBtn) {
      toggleLogsBtn.addEventListener('click', () => {
        state.job.showLogs = !state.job.showLogs;
        const pre = document.getElementById('msLogConsole');
        if (pre) pre.classList.toggle('hidden', !state.job.showLogs);
      });
    }

    updateTimelineDom();
  }

  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => {
    e.preventDefault();
    if (state.sourceTab === 'image') return;
    if (!state.source && !state.acquiring && e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      const dropped = e.dataTransfer.files[0];
      if (state.sourceTab !== 'video' && state.sourceTab !== 'audio') {
        const isPureAudio = /^audio\//i.test(dropped.type || '') || /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(dropped.name || '');
        state.sourceTab = isPureAudio ? 'audio' : 'video';
        if (state.sourceTab === 'video') state.videoSourceMode = 'file';
        if (window.location.hash !== `#${state.sourceTab}`) {
          history.pushState(null, '', `#${state.sourceTab}`);
        }
      }
      handleLocalFileUpload(dropped);
    }
  });

  window.addEventListener('resize', () => {
    if (state.source && isAudioEditorMode()) {
      drawWaveformCanvas();
    }
  });

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      const [, loadedCfg] = await Promise.all([
        SSKPlatform.init(),
        SSKPlatform.fetchJson('./config.json')
      ]);
      cfg = loadedCfg;
      initStateFromConfig();
      rebuildTextWatermarkGraphic();
      syncMediaRouteFromHash();
      window.addEventListener('hashchange', syncMediaRouteFromHash);
      window.addEventListener('popstate', syncMediaRouteFromHash);
      SSKPlatform.onLangChange(() => renderWorkspace());
    } catch (err) {
      SSKLogger.error('MediaStudio', 'Failed to initialize Media & Video Studio', err.message);
    }
  });
})();
