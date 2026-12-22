/* ==========================================================================
   SSK Labs — Browser-Native FFmpeg WebAssembly Engine (ffmpeg.wasm)
   Executes Trim, Social Crop, Chroma Key (colorkey + despill + bokeh bg),
   Arabic/English Text & Logo Watermarks, Speed, Audio Gain/Fade, and
   MP4 / MP3 / GIF encoding 100% client-side inside a dedicated Web Worker.
   ========================================================================== */

(function (global) {
  'use strict';

  const WORKER_SCRIPT = `
    'use strict';
    let core = null;
    let currentLogs = [];
    let currentOutDurationUs = 0;

    function safeUnlink(path) {
      try { core.FS.unlink(path); } catch (_) {}
    }

    self.onmessage = async function (ev) {
      const msg = ev.data || {};
      const id = msg.id;

      try {
        if (msg.type === 'INIT') {
          if (!core) {
            importScripts(msg.coreJsUrl);
            core = await self.createFFmpegCore({
              wasmBinary: new Uint8Array(msg.wasmBuffer)
            });
            core.setLogger(function (entry) {
              if (entry && entry.message) {
                currentLogs.push(entry.message);
                if (currentLogs.length > 180) currentLogs.shift();
              }
            });
            core.setProgress(function (prog) {
              let frac = 0;
              if (currentOutDurationUs > 0 && prog && typeof prog.time === 'number' && prog.time > 0) {
                frac = Math.max(0, Math.min(0.99, prog.time / currentOutDurationUs));
              } else if (prog && typeof prog.progress === 'number' && prog.progress > 0 && prog.progress <= 1) {
                frac = Math.min(0.99, prog.progress);
              }
              self.postMessage({ type: 'PROGRESS', fraction: frac });
            });
          }
          self.postMessage({ id: id, ok: true });
          return;
        }

        if (!core) {
          throw new Error('FFmpeg WASM core is not initialized.');
        }

        if (msg.type === 'PROBE') {
          currentLogs = [];
          currentOutDurationUs = 0;
          const inPath = '/probe_in' + (msg.ext || '.bin');
          core.FS.writeFile(inPath, new Uint8Array(msg.buffer));
          try {
            core.exec('-hide_banner', '-i', inPath);
          } finally {
            core.reset();
            safeUnlink(inPath);
          }
          self.postMessage({ id: id, ok: true, logs: currentLogs.join('\\n') });
          return;
        }

        if (msg.type === 'EXEC_JOB') {
          currentLogs = [];
          currentOutDurationUs = Math.max(100000, Math.round((msg.outDurationSec || 1) * 1000000));
          const writtenPaths = [];

          try {
            for (let i = 0; i < msg.files.length; i++) {
              const f = msg.files[i];
              core.FS.writeFile(f.path, new Uint8Array(f.buffer));
              writtenPaths.push(f.path);
            }

            core.exec.apply(core, msg.args);
            const ret = core.ret;
            core.reset();

            let outBytes = null;
            try {
              outBytes = core.FS.readFile(msg.outPath);
            } catch (_) {
              outBytes = null;
            }

            if (ret !== 0 || !outBytes || !outBytes.length) {
              const tail = currentLogs.slice(-20).join('\\n');
              throw new Error('FFmpeg exited with code ' + ret + (tail ? ':\\n' + tail : ''));
            }

            const copyBuf = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength);
            self.postMessage(
              {
                id: id,
                ok: true,
                outputBuffer: copyBuf,
                logs: currentLogs.slice(-35).join('\\n')
              },
              [copyBuf]
            );
          } finally {
            for (let i = 0; i < writtenPaths.length; i++) {
              safeUnlink(writtenPaths[i]);
            }
            safeUnlink(msg.outPath);
          }
          return;
        }
      } catch (err) {
        try { if (core) core.reset(); } catch (_) {}
        self.postMessage({
          id: id,
          ok: false,
          error: (err && err.message) ? err.message : String(err)
        });
      }
    };
  `;

  let worker = null;
  let initPromise = null;
  let nextMsgId = 1;
  let activeProgressCb = null;
  const pendingCalls = new Map();

  function getExt(name, fallbackExt) {
    const m = String(name || '').match(/(\.[a-zA-Z0-9]{1,6})$/);
    return m ? m[1].toLowerCase() : fallbackExt;
  }

  function toEven(val, minimum) {
    const min = minimum || 2;
    return Math.max(min, Math.floor(Number(val) / 2) * 2);
  }

  function cleanHex(colorStr) {
    const m = String(colorStr || '').trim().match(/^#?([0-9a-fA-F]{6})$/);
    if (!m) throw new Error(`Invalid hex color: ${colorStr}`);
    return m[1].toLowerCase();
  }

  function buildAtempoChain(speedVal) {
    const stages = [];
    let rem = Number(speedVal) || 1.0;
    while (rem > 2.0001) {
      stages.push('atempo=2.0');
      rem /= 2.0;
    }
    while (rem < 0.4999) {
      stages.push('atempo=0.5');
      rem /= 0.5;
    }
    if (Math.abs(rem - 1.0) > 0.001) {
      stages.push(`atempo=${rem.toFixed(4)}`);
    }
    return stages;
  }

  function buildAudioPresetFilters(presetId, normalizeEnabled) {
    const out = [];
    if (presetId === 'voice') {
      out.push('highpass=f=85', 'lowpass=f=14000', 'treble=g=3');
    } else if (presetId === 'bass') {
      out.push('bass=g=7:f=100');
    } else if (presetId === 'podcast') {
      out.push('highpass=f=80', 'bass=g=3:f=110', 'treble=g=2');
    } else if (presetId === 'lofi') {
      out.push('highpass=f=350', 'lowpass=f=3400');
    }
    if (normalizeEnabled || presetId === 'podcast') {
      out.push('dynaudnorm=f=150:g=15');
    }
    return out;
  }

  function buildVoiceProfileFilters(profileId) {
    const out = [];
    if (profileId === 'female') {
      out.push(
        'highpass=f=155',
        'equalizer=f=420:t=q:w=1.2:g=2.4',
        'equalizer=f=2900:t=q:w=1.3:g=3.2',
        'treble=g=1.8:f=6000',
        'acompressor=threshold=0.14:ratio=2:makeup=1.25'
      );
    } else if (profileId === 'soft_female') {
      out.push(
        'highpass=f=175',
        'equalizer=f=460:t=q:w=1.2:g=2.2',
        'equalizer=f=3200:t=q:w=1.3:g=3.6',
        'treble=g=2.4:f=6500',
        'acompressor=threshold=0.14:ratio=2:makeup=1.25'
      );
    } else if (profileId === 'male') {
      out.push(
        'equalizer=f=135:t=q:w=1.1:g=2.8',
        'equalizer=f=220:t=q:w=1.2:g=2.4',
        'equalizer=f=3200:t=q:w=1.2:g=-2.8',
        'lowpass=f=12500',
        'acompressor=threshold=0.14:ratio=2.2:makeup=1.3'
      );
    } else if (profileId === 'deep_male') {
      out.push(
        'equalizer=f=115:t=q:w=1.0:g=3.8',
        'equalizer=f=195:t=q:w=1.1:g=3.0',
        'equalizer=f=3400:t=q:w=1.2:g=-3.0',
        'lowpass=f=11000',
        'acompressor=threshold=0.12:ratio=2.8:makeup=1.45'
      );
    } else if (profileId === 'kid') {
      out.push(
        'highpass=f=200',
        'equalizer=f=3300:t=q:w=1.3:g=2.8'
      );
    } else if (profileId === 'monster') {
      out.push(
        'lowpass=f=4600',
        'aecho=0.75:0.78:35:0.24'
      );
    } else if (profileId === 'robot') {
      out.push(
        'highpass=f=180',
        'flanger=delay=3:depth=4:regen=45:width=75:speed=0.6',
        'aecho=0.6:0.65:14|24:0.32|0.22',
        'tremolo=f=32:d=0.45'
      );
    } else if (profileId === 'echo') {
      out.push('aecho=0.78:0.82:90|180:0.30|0.18');
    }
    return out;
  }

  function buildThicknessFilters(thicknessVal) {
    const t = Number(thicknessVal) || 0;
    if (Math.abs(t) < 0.5) return [];
    const out = [];
    if (t > 0) {
      const bassGain = (t * 0.85).toFixed(2);
      const lowMidGain = (t * 0.55).toFixed(2);
      const highSoft = (-t * 0.22).toFixed(2);
      out.push(
        `bass=g=${bassGain}:f=145`,
        `equalizer=f=245:t=q:w=1.1:g=${lowMidGain}`,
        `treble=g=${highSoft}:f=5600`
      );
      if (t >= 5) {
        out.push('chorus=0.72:0.82:23:0.30:0.24:1.4');
      }
      out.push('acompressor=threshold=0.14:ratio=2.3:makeup=1.25');
    } else {
      const a = Math.abs(t);
      const hpFreq = Math.round(85 + a * 24);
      const bassCut = (-a * 0.95).toFixed(2);
      const lowMidCut = (-a * 0.60).toFixed(2);
      const crispGain = (a * 0.55).toFixed(2);
      out.push(
        `highpass=f=${hpFreq}`,
        `bass=g=${bassCut}:f=185`,
        `equalizer=f=285:t=q:w=1.2:g=${lowMidCut}`,
        `treble=g=${crispGain}:f=3800`
      );
    }
    return out;
  }

  function callWorker(payload, transferList) {
    return new Promise((resolve, reject) => {
      const id = nextMsgId++;
      pendingCalls.set(id, { resolve, reject });
      worker.postMessage(Object.assign({ id }, payload), transferList || []);
    });
  }

  async function fetchWasmWithProgress(wasmUrl, onEngineProgress) {
    const res = await fetch(wasmUrl);
    if (!res.ok) {
      throw new Error(`Failed to load FFmpeg WebAssembly binary (HTTP ${res.status})`);
    }
    const total = Number(res.headers.get('Content-Length')) || 0;
    if (!res.body || !total || !onEngineProgress) {
      const ab = await res.arrayBuffer();
      if (onEngineProgress) onEngineProgress(1);
      return ab;
    }

    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      onEngineProgress(Math.min(0.99, received / total));
    }
    const merged = new Uint8Array(received);
    let offset = 0;
    for (const ch of chunks) {
      merged.set(ch, offset);
      offset += ch.byteLength;
    }
    onEngineProgress(1);
    return merged.buffer;
  }

  async function ensureEngineLoaded(wasmCfg, onProgress) {
    if (initPromise) return initPromise;

    initPromise = (async () => {
      const coreJsUrl = SSKPlatform.requireValue(wasmCfg, 'coreJsUrl');
      const coreWasmUrl = SSKPlatform.requireValue(wasmCfg, 'coreWasmUrl');

      const wasmBuffer = await fetchWasmWithProgress(coreWasmUrl, frac => {
        if (onProgress) onProgress({ phase: 'engine', fraction: frac });
      });

      const blobUrl = URL.createObjectURL(new Blob([WORKER_SCRIPT], { type: 'text/javascript' }));
      worker = new Worker(blobUrl);

      worker.onmessage = ev => {
        const data = ev.data || {};
        if (data.type === 'PROGRESS') {
          if (activeProgressCb) activeProgressCb({ phase: 'encode', fraction: data.fraction });
          return;
        }
        const entry = pendingCalls.get(data.id);
        if (!entry) return;
        pendingCalls.delete(data.id);
        if (data.ok) entry.resolve(data);
        else entry.reject(new Error(data.error || 'FFmpeg worker execution error'));
      };

      worker.onerror = err => {
        SSKLogger.error('MediaStudio', 'FFmpeg Web Worker crashed', err.message || 'Worker error');
      };

      await callWorker({ type: 'INIT', coreJsUrl, wasmBuffer }, [wasmBuffer]);
      SSKLogger.info('MediaStudio', 'Browser FFmpeg WebAssembly engine initialized');
    })().catch(err => {
      initPromise = null;
      if (worker) {
        worker.terminate();
        worker = null;
      }
      throw err;
    });

    return initPromise;
  }

  function parseProbeLogs(logText) {
    let duration = 0;
    const durMatch = logText.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (durMatch) {
      duration = Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
    }
    let hasVideo = false, width = 0, height = 0;
    const vidLines = logText.match(/Stream\s+#\d+:\d+.*Video:.*$/gm) || [];
    for (const ln of vidLines) {
      if (/mjpeg|png/i.test(ln) && /attached pic/i.test(ln)) continue;
      const dim = ln.match(/\b(\d{2,5})x(\d{2,5})\b/);
      if (dim) {
        hasVideo = true;
        width = Number(dim[1]);
        height = Number(dim[2]);
        break;
      }
    }
    const hasAudio = /Stream\s+#\d+:\d+.*Audio:/m.test(logText);
    return { duration, width, height, hasVideo, hasAudio };
  }

  async function detectAudioViaWebAudio(file) {
    const AudioCtx = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!AudioCtx) return true;
    try {
      const slice = await file.slice(0, Math.min(file.size, 524288)).arrayBuffer();
      const ctx = new AudioCtx(1, 1, 44100);
      await ctx.decodeAudioData(slice);
      return true;
    } catch (_) {
      return true;
    }
  }

  async function probeMediaFile(file, wasmCfg, metaOverrides, onProgress) {
    const isLikelyAudioOnly = /^audio\//i.test(file.type || '') || /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(file.name || '');
    const streamUrl = URL.createObjectURL(file);

    const htmlMeta = await new Promise(resolve => {
      const el = document.createElement(isLikelyAudioOnly ? 'audio' : 'video');
      el.preload = 'metadata';
      el.muted = true;
      const done = ok => {
        el.onloadedmetadata = null;
        el.onerror = null;
        if (!ok) {
          resolve(null);
          return;
        }
        const w = el.videoWidth || 0;
        const h = el.videoHeight || 0;
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
        let hasAud = true;
        if (w > 0 && h > 0) {
          if (typeof el.mozHasAudio === 'boolean') hasAud = el.mozHasAudio;
          else if (el.audioTracks && typeof el.audioTracks.length === 'number' && el.audioTracks.length > 0) hasAud = true;
        }
        resolve({
          duration: dur,
          width: w,
          height: h,
          hasVideo: w > 0 && h > 0 && !isLikelyAudioOnly,
          hasAudio: hasAud
        });
      };
      const timer = setTimeout(() => done(false), 4500);
      el.onloadedmetadata = () => { clearTimeout(timer); done(true); };
      el.onerror = () => { clearTimeout(timer); done(false); };
      el.src = streamUrl;
    });

    let probed = htmlMeta;
    if (!probed || !probed.duration) {
      await ensureEngineLoaded(wasmCfg, onProgress);
      const buf = await file.arrayBuffer();
      const res = await callWorker({
        type: 'PROBE',
        ext: getExt(file.name, '.mp4'),
        buffer: buf
      }, [buf]);
      probed = parseProbeLogs(res.logs || '');
    } else if (probed.hasVideo) {
      probed.hasAudio = await detectAudioViaWebAudio(file);
    }

    if (!probed.hasVideo && !probed.hasAudio) {
      URL.revokeObjectURL(streamUrl);
      throw new Error('File contains no decodable video or audio streams.');
    }

    const rawStem = String((metaOverrides && metaOverrides.title) || file.name || 'media').replace(/\.[^.]+$/, '');
    return {
      sourceFile: file,
      title: rawStem,
      platform: (metaOverrides && metaOverrides.platform) || 'Local',
      filename: (metaOverrides && metaOverrides.filename) || file.name || 'source.mp4',
      size: file.size,
      duration: Number((probed.duration || 0.2).toFixed(3)),
      width: probed.width || 0,
      height: probed.height || 0,
      hasVideo: Boolean(probed.hasVideo),
      hasAudio: Boolean(probed.hasAudio),
      streamUrl,
      downloadUrl: streamUrl
    };
  }

  async function transcode(wasmCfg, spec, onProgress) {
    await ensureEngineLoaded(wasmCfg, onProgress);

    const srcFile = spec.sourceFile;
    const fmt = String(spec.outputFormat || 'mp4').toLowerCase();
    const hasVideo = Boolean(spec.hasVideo);
    const hasAudio = Boolean(spec.hasAudio);
    const srcW = Number(spec.sourceWidth) || 0;
    const srcH = Number(spec.sourceHeight) || 0;

    const clipDuration = Math.max(0.1, spec.trimEnd - spec.trimStart);
    const speed = Number(spec.speed) || 1.0;
    const outDuration = Math.max(0.1, clipDuration / speed);

    const srcPath = '/in_source' + getExt(srcFile.name, hasVideo ? '.mp4' : '.mp3');
    const outExtMap = {
      mp4: { ext: 'mp4', mime: 'video/mp4', isAudioOnly: false },
      gif: { ext: 'gif', mime: 'image/gif', isAudioOnly: false },
      mp3: { ext: 'mp3', mime: 'audio/mpeg', isAudioOnly: true },
      wav: { ext: 'wav', mime: 'audio/wav', isAudioOnly: true },
      m4a: { ext: 'm4a', mime: 'audio/mp4', isAudioOnly: true },
      flac: { ext: 'flac', mime: 'audio/flac', isAudioOnly: true }
    };
    const outInfo = outExtMap[fmt];
    if (!outInfo) {
      throw new Error(`Unsupported export format: ${fmt}`);
    }
    const outPath = `/out_result.${outInfo.ext}`;

    const filesToTransfer = [];
    const transfers = [];

    const srcBuf = await srcFile.arrayBuffer();
    filesToTransfer.push({ path: srcPath, buffer: srcBuf });
    transfers.push(srcBuf);

    const args = ['-y'];
    if (spec.trimStart > 0) {
      args.push('-ss', spec.trimStart.toFixed(3));
    }
    args.push('-t', clipDuration.toFixed(3), '-i', srcPath);

    const audioFilters = [];
    if (spec.reverseAudio) {
      audioFilters.push('areverse');
    }

    const semitones = Number(spec.pitchSemitones) || 0;
    const semitoneFactor = Math.pow(2, semitones / 12);
    const desiredPitchFactor = (spec.preservePitch === false) ? (speed * semitoneFactor) : semitoneFactor;

    if (Math.abs(desiredPitchFactor - 1.0) > 0.002) {
      const shiftedRate = Math.max(8000, Math.min(192000, Math.round(44100 * desiredPitchFactor)));
      const actualPitchFactor = shiftedRate / 44100;
      audioFilters.push('aresample=44100', `asetrate=${shiftedRate}`, 'aresample=44100');
      const tempoCompensation = speed / actualPitchFactor;
      if (Math.abs(tempoCompensation - 1.0) > 0.002) {
        audioFilters.push(...buildAtempoChain(tempoCompensation));
      }
    } else if (Math.abs(speed - 1.0) > 0.001) {
      audioFilters.push(...buildAtempoChain(speed));
    }

    audioFilters.push(...buildVoiceProfileFilters(spec.voiceProfile || 'none'));
    audioFilters.push(...buildThicknessFilters(spec.voiceThickness || 0));
    audioFilters.push(...buildAudioPresetFilters(spec.audioPreset || 'none', Boolean(spec.normalizeAudio)));
    if (spec.volume !== 100) audioFilters.push(`volume=${(spec.volume / 100).toFixed(2)}`);
    if (audioFilters.length > 0) {
      audioFilters.push('alimiter=limit=0.95:level=0');
    }
    if (spec.fadeIn > 0) {
      const dIn = Math.min(spec.fadeIn, outDuration);
      audioFilters.push(`afade=t=in:st=0:d=${dIn.toFixed(2)}`);
    }
    if (spec.fadeOut > 0) {
      const dOut = Math.min(spec.fadeOut, outDuration);
      const stOut = Math.max(0, outDuration - dOut);
      audioFilters.push(`afade=t=out:st=${stOut.toFixed(2)}:d=${dOut.toFixed(2)}`);
    }

    if (outInfo.isAudioOnly) {
      args.push('-vn');
      if (audioFilters.length) args.push('-af', audioFilters.join(','));
      args.push('-t', outDuration.toFixed(3));
      if (fmt === 'mp3') {
        args.push('-c:a', 'libmp3lame', '-b:a', `${spec.mp3Bitrate}k`, outPath);
      } else if (fmt === 'wav') {
        args.push('-c:a', 'pcm_s16le', '-ar', '44100', outPath);
      } else if (fmt === 'm4a') {
        args.push('-c:a', 'aac', '-b:a', `${spec.mp3Bitrate}k`, '-movflags', '+faststart', outPath);
      } else if (fmt === 'flac') {
        args.push('-c:a', 'flac', outPath);
      }
    } else {
      let nextInputIdx = 1;
      let bgInputIdx = null;
      let wmInputIdx = null;

      if (spec.chromaEnabled && spec.chromaBgMode === 'media' && spec.chromaBgBlob) {
        const bgExt = getExt(spec.chromaBgName, spec.chromaBgIsImage ? '.png' : '.mp4');
        const bgPath = `/in_bg${bgExt}`;
        const bgBuf = await spec.chromaBgBlob.arrayBuffer();
        filesToTransfer.push({ path: bgPath, buffer: bgBuf });
        transfers.push(bgBuf);

        if (spec.chromaBgIsImage) {
          args.push('-loop', '1', '-t', outDuration.toFixed(3), '-i', bgPath);
        } else {
          args.push('-stream_loop', '-1', '-t', outDuration.toFixed(3), '-i', bgPath);
        }
        bgInputIdx = nextInputIdx++;
      }

      if (spec.watermarkEnabled && spec.watermarkBlob) {
        const wmPath = '/in_wm.png';
        const wmBuf = await spec.watermarkBlob.arrayBuffer();
        filesToTransfer.push({ path: wmPath, buffer: wmBuf });
        transfers.push(wmBuf);
        args.push('-i', wmPath);
        wmInputIdx = nextInputIdx++;
      }

      let cw, ch, cx, cy;
      if (spec.cropEnabled && srcW > 0 && srcH > 0) {
        cw = Math.min(srcW, toEven(spec.cropW, 16));
        ch = Math.min(srcH, toEven(spec.cropH, 16));
        cx = Math.max(0, Math.min(srcW - cw, Math.round(spec.cropX)));
        cy = Math.max(0, Math.min(srcH - ch, Math.round(spec.cropY)));
      } else {
        cw = toEven(srcW || 640, 2);
        ch = toEven(srcH || 360, 2);
        cx = 0;
        cy = 0;
      }

      let targetW, targetH;
      if (fmt === 'gif') {
        targetW = toEven(spec.gifWidth, 16);
        targetH = toEven(Math.round(ch * (targetW / Math.max(1, cw))), 16);
      } else if (spec.resolution !== 'original') {
        targetH = toEven(parseInt(spec.resolution, 10), 16);
        targetW = toEven(Math.round(cw * (targetH / Math.max(1, ch))), 16);
      } else {
        targetW = cw;
        targetH = ch;
      }

      const chains = [];
      const fgOps = [];
      if (spec.cropEnabled) fgOps.push(`crop=${cw}:${ch}:${cx}:${cy}`);
      if (speed !== 1.0) fgOps.push(`setpts=${(1.0 / speed).toFixed(6)}*PTS`);
      fgOps.push(`scale=${targetW}:${targetH},setsar=1`);

      if (spec.chromaEnabled) {
        const keyHex = cleanHex(spec.chromaKeyColor);
        const sim = Math.max(0.01, Math.min(1.0, Number(spec.chromaSimilarity)));
        const blend = Math.max(0.0, Math.min(1.0, Number(spec.chromaBlend)));
        fgOps.push(`format=rgba,colorkey=0x${keyHex}:${sim.toFixed(3)}:${blend.toFixed(3)}`);
        if (spec.chromaDespill) fgOps.push('despill=type=green');
      }

      chains.push(`[0:v]${fgOps.join(',')}[v_fg]`);
      let curV = '[v_fg]';

      if (spec.chromaEnabled) {
        const blurOp = spec.chromaBgBlur > 0 ? `,boxblur=${Math.round(spec.chromaBgBlur)}:1` : '';
        if (bgInputIdx !== null) {
          chains.push(
            `[${bgInputIdx}:v]scale=${targetW}:${targetH}:force_original_aspect_ratio=increase,` +
            `crop=${targetW}:${targetH},setsar=1${blurOp}[v_bg]`
          );
        } else {
          const bgHex = cleanHex(spec.chromaBgColor);
          chains.push(`color=c=0x${bgHex}:s=${targetW}x${targetH}:d=${outDuration.toFixed(3)}${blurOp}[v_bg]`);
        }
        chains.push(`[v_bg]${curV}overlay=0:0:shortest=1:format=auto[v_keyed]`);
        curV = '[v_keyed]';
      }

      if (spec.watermarkEnabled && wmInputIdx !== null) {
        const wmW = Math.max(16, Math.round(targetW * Math.max(0.03, Math.min(0.95, spec.watermarkScale))));
        const wmOp = Math.max(0.05, Math.min(1.0, Number(spec.watermarkOpacity)));
        const wmX = Math.max(0.0, Math.min(1.0, Number(spec.watermarkXNorm)));
        const wmY = Math.max(0.0, Math.min(1.0, Number(spec.watermarkYNorm)));
        chains.push(`[${wmInputIdx}:v]format=rgba,colorchannelmixer=aa=${wmOp.toFixed(3)},scale=${wmW}:-1[v_wm]`);
        chains.push(
          `${curV}[v_wm]overlay=` +
          `x='min(W-w,max(0,W*${wmX.toFixed(5)}))':` +
          `y='min(H-h,max(0,H*${wmY.toFixed(5)}))':format=auto[v_wmed]`
        );
        curV = '[v_wmed]';
      }

      if (fmt === 'gif') {
        chains.push(
          `${curV}fps=${spec.gifFps},split[s0][s1];` +
          `[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer[v_out]`
        );
        args.push('-filter_complex', chains.join(';'), '-map', '[v_out]', '-an', '-t', outDuration.toFixed(3), '-loop', '0', outPath);
      } else {
        chains.push(`${curV}format=yuv420p[v_out]`);
        args.push('-filter_complex', chains.join(';'), '-map', '[v_out]');

        if (spec.mute || !hasAudio) {
          args.push('-an');
        } else {
          args.push('-map', '0:a:0?');
          if (audioFilters.length) args.push('-af', audioFilters.join(','));
          args.push('-c:a', 'aac', '-b:a', '192k');
        }

        args.push(
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-crf', String(spec.crf),
          '-movflags', '+faststart',
          '-t', outDuration.toFixed(3),
          outPath
        );
      }
    }

    const displayCmd = `ffmpeg ${args.join(' ')}`;
    activeProgressCb = onProgress || null;
    if (onProgress) onProgress({ phase: 'encode', fraction: 0.02 });

    try {
      const res = await callWorker({
        type: 'EXEC_JOB',
        files: filesToTransfer,
        args,
        outPath,
        outDurationSec: outDuration
      }, transfers);

      if (onProgress) onProgress({ phase: 'encode', fraction: 1 });
      const outBlob = new Blob([res.outputBuffer], { type: outInfo.mime });
      const blobUrl = URL.createObjectURL(outBlob);
      const outFilename = `${spec.exportPrefix}-${Math.floor(Date.now() / 1000)}.${outInfo.ext}`;

      SSKLogger.info('MediaStudio', `Browser FFmpeg encoded ${outFilename} (${outBlob.size} bytes)`);
      return {
        blob: outBlob,
        filename: outFilename,
        size: outBlob.size,
        mime: outInfo.mime,
        command: displayCmd,
        logs: res.logs || '',
        previewUrl: blobUrl,
        downloadUrl: blobUrl
      };
    } finally {
      activeProgressCb = null;
    }
  }

  async function quickPostProcessSocial(wasmCfg, sourceBlob, baseFilename, mode, onProgress) {
    if (mode !== 'audio' && mode !== 'mute') {
      return { blob: sourceBlob, filename: baseFilename };
    }
    await ensureEngineLoaded(wasmCfg, onProgress);
    const inExt = getExt(baseFilename, mode === 'audio' ? '.m4a' : '.mp4');
    const inPath = `/social_in${inExt}`;
    const stem = String(baseFilename || 'social_media').replace(/\.[^.]+$/, '');
    const outExt = mode === 'audio' ? 'mp3' : 'mp4';
    const outMime = mode === 'audio' ? 'audio/mpeg' : 'video/mp4';
    const outPath = `/social_out.${outExt}`;

    const inBuf = await sourceBlob.arrayBuffer();
    const args = mode === 'audio'
      ? ['-y', '-i', inPath, '-vn', '-c:a', 'libmp3lame', '-b:a', '320k', outPath]
      : ['-y', '-i', inPath, '-c:v', 'copy', '-an', outPath];

    activeProgressCb = onProgress || null;
    try {
      const res = await callWorker({
        type: 'EXEC_JOB',
        files: [{ path: inPath, buffer: inBuf }],
        args,
        outPath,
        outDurationSec: 30
      }, [inBuf]);
      return {
        blob: new Blob([res.outputBuffer], { type: outMime }),
        filename: `${stem}.${outExt}`
      };
    } finally {
      activeProgressCb = null;
    }
  }

  async function muxVideoAndAudio(wasmCfg, videoBlob, videoFilename, audioBlob, audioFilename, onProgress) {
    await ensureEngineLoaded(wasmCfg, onProgress);
    const vExt = getExt(videoFilename, '.mp4');
    const aExt = getExt(audioFilename, '.m4a');
    const vPath = `/mux_v${vExt}`;
    const aPath = `/mux_a${aExt}`;
    const stem = String(videoFilename || 'social_media').replace(/\.[^.]+$/, '');
    const outPath = '/mux_out.mp4';
    const outFilename = `${stem}.mp4`;

    const canDirectCopyAudio = aExt === '.m4a' || aExt === '.mp4' || aExt === '.aac' || aExt === '.mp3';
    const canDirectCopyVideo = vExt === '.mp4' || vExt === '.mov' || vExt === '.m4v';

    const buildArgs = (copyVideo, copyAudio) => {
      const cmd = ['-y', '-i', vPath, '-i', aPath, '-map', '0:v:0', '-map', '1:a:0'];
      if (copyVideo) {
        cmd.push('-c:v', 'copy');
      } else {
        cmd.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22', '-pix_fmt', 'yuv420p');
      }
      if (copyAudio) {
        cmd.push('-c:a', 'copy');
      } else {
        cmd.push('-c:a', 'aac', '-b:a', '192k');
      }
      cmd.push('-shortest', '-movflags', '+faststart', outPath);
      return cmd;
    };

    activeProgressCb = onProgress || null;
    try {
      let res;
      try {
        const vBuf1 = await videoBlob.arrayBuffer();
        const aBuf1 = await audioBlob.arrayBuffer();
        res = await callWorker({
          type: 'EXEC_JOB',
          files: [
            { path: vPath, buffer: vBuf1 },
            { path: aPath, buffer: aBuf1 }
          ],
          args: buildArgs(canDirectCopyVideo, canDirectCopyAudio),
          outPath,
          outDurationSec: 30
        }, [vBuf1, aBuf1]);
      } catch (_) {
        const vBuf2 = await videoBlob.arrayBuffer();
        const aBuf2 = await audioBlob.arrayBuffer();
        res = await callWorker({
          type: 'EXEC_JOB',
          files: [
            { path: vPath, buffer: vBuf2 },
            { path: aPath, buffer: aBuf2 }
          ],
          args: buildArgs(canDirectCopyVideo, false),
          outPath,
          outDurationSec: 30
        }, [vBuf2, aBuf2]);
      }

      const muxedBlob = new Blob([res.outputBuffer], { type: 'video/mp4' });
      return {
        file: new File([muxedBlob], outFilename, { type: 'video/mp4' }),
        filename: outFilename
      };
    } finally {
      activeProgressCb = null;
    }
  }

  global.SSKBrowserFFmpeg = {
    ensureEngineLoaded,
    probeMediaFile,
    transcode,
    quickPostProcessSocial,
    muxVideoAndAudio
  };
})(window);
