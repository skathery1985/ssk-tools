/* ==========================================================================
   SSK Labs — Real-Time Offline Browser DSP Audio Engine (Phase-Aligned WSOLA)
   Zero AI · Zero Cloud · 100% Client-Side WebAudio Processing:
     1. Phase-Aligned WSOLA Pitch Shifter (-12 st .. +12 st)
     2. Sound Thickness / Thinness & Tone EQ Bank
     3. Dynamics Compressor (Anti-Clip Limiter) & Master Gain (25% .. 300%)
   ========================================================================== */

(function (global) {
  'use strict';

  const WORKLET_CODE = `
    'use strict';
    const IN_SIZE = 16384;
    const IN_MASK = IN_SIZE - 1;
    const L = 1024;
    const H = 512;
    const SEARCH = 224;
    const HANN = new Float32Array(L);
    for (let i = 0; i < L; i++) {
      HANN[i] = 0.5 * (1.0 - Math.cos((2.0 * Math.PI * i) / L));
    }

    class SSKPitchShiftProcessor extends AudioWorkletProcessor {
      static get parameterDescriptors() {
        return [
          { name: 'pitchRatio', defaultValue: 1.0, minValue: 0.45, maxValue: 2.2, automationRate: 'k-rate' }
        ];
      }

      constructor() {
        super();
        this.inRings = [new Float32Array(IN_SIZE), new Float32Array(IN_SIZE)];
        this.outAcc = [new Float32Array(L), new Float32Array(L)];
        this.prevTail = new Float32Array(H);
        this.cand = [new Float32Array(L), new Float32Array(L)];
        this.writeCount = 0;
        this.hopPos = 0;
        this.curRatio = 1.0;
        this.bypassActive = true;
      }

      readRing(ring, absPos) {
        const idx0 = Math.floor(absPos) & IN_MASK;
        const idx1 = (idx0 + 1) & IN_MASK;
        const frac = absPos - Math.floor(absPos);
        return ring[idx0] + (ring[idx1] - ring[idx0]) * frac;
      }

      synthesizeHop(numCh, ratio) {
        const maxSpan = Math.ceil(L * Math.max(1.0, ratio)) + SEARCH + 4;
        const nominalBase = this.writeCount - maxSpan;

        const ring0 = this.inRings[0];
        let bestOff = 0;
        let bestCorr = -1e18;
        for (let off = -SEARCH; off <= SEARCH; off += 2) {
          const base = nominalBase + off;
          let corr = 0;
          for (let i = 0; i < H; i += 4) {
            corr += this.readRing(ring0, base + i * ratio) * this.prevTail[i];
          }
          if (corr > bestCorr) {
            bestCorr = corr;
            bestOff = off;
          }
        }

        const alignedBase = nominalBase + bestOff;
        for (let ch = 0; ch < numCh; ch++) {
          const ring = this.inRings[ch];
          const cBuf = this.cand[ch];
          const acc = this.outAcc[ch];

          acc.copyWithin(0, H, L);
          acc.fill(0, H, L);

          for (let i = 0; i < L; i++) {
            const s = this.readRing(ring, alignedBase + i * ratio);
            cBuf[i] = s;
            acc[i] += s * HANN[i];
          }
        }

        for (let i = 0; i < H; i++) {
          this.prevTail[i] = this.cand[0][H + i];
        }
      }

      process(inputs, outputs, parameters) {
        const input = inputs[0];
        const output = outputs[0];
        if (!input || !input.length || !output || !output.length) {
          return true;
        }

        const numCh = Math.min(2, input.length, output.length);
        const frames = output[0].length;
        const targetRatio = parameters.pitchRatio[0];
        this.curRatio += (targetRatio - this.curRatio) * 0.18;

        if (Math.abs(targetRatio - 1.0) < 0.002 && Math.abs(this.curRatio - 1.0) < 0.004) {
          this.curRatio = 1.0;
          this.bypassActive = true;
          for (let i = 0; i < frames; i++) {
            const wIdx = this.writeCount & IN_MASK;
            for (let ch = 0; ch < numCh; ch++) {
              const s = input[ch][i];
              this.inRings[ch][wIdx] = s;
              output[ch][i] = s;
            }
            this.writeCount++;
          }
          return true;
        }

        if (this.bypassActive) {
          this.bypassActive = false;
          this.hopPos = H;
          this.outAcc[0].fill(0);
          this.outAcc[1].fill(0);
          this.prevTail.fill(0);
        }

        for (let i = 0; i < frames; i++) {
          const wIdx = this.writeCount & IN_MASK;
          for (let ch = 0; ch < numCh; ch++) {
            this.inRings[ch][wIdx] = input[ch][i];
          }
          this.writeCount++;

          if (this.hopPos >= H) {
            this.synthesizeHop(numCh, this.curRatio);
            this.hopPos = 0;
          }

          for (let ch = 0; ch < numCh; ch++) {
            output[ch][i] = this.outAcc[ch][this.hopPos];
          }
          this.hopPos++;
        }

        return true;
      }
    }

    registerProcessor('ssk-pitch-shift', SSKPitchShiftProcessor);
  `;

  let sharedCtx = null;
  let workletLoadPromise = null;
  let workletAvailable = false;

  function getAudioContext() {
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx) {
      sharedCtx = new AudioCtx();
    }
    return sharedCtx;
  }

  async function ensureWorkletLoaded(ctx) {
    if (!ctx || !ctx.audioWorklet) return false;
    if (workletLoadPromise) return workletLoadPromise;

    workletLoadPromise = (async () => {
      try {
        const blobUrl = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'application/javascript' }));
        await ctx.audioWorklet.addModule(blobUrl);
        URL.revokeObjectURL(blobUrl);
        workletAvailable = true;
        return true;
      } catch (err) {
        if (global.SSKLogger) {
          global.SSKLogger.warn('MediaStudio', 'AudioWorklet unavailable, using ScriptProcessor pitch shifter', err.message);
        }
        workletAvailable = false;
        return false;
      }
    })();

    return workletLoadPromise;
  }

  function createFallbackPitchNode(ctx) {
    const IN_SIZE = 16384;
    const IN_MASK = IN_SIZE - 1;
    const L = 1024;
    const H = 512;
    const SEARCH = 224;
    const HANN = new Float32Array(L);
    for (let i = 0; i < L; i++) {
      HANN[i] = 0.5 * (1.0 - Math.cos((2.0 * Math.PI * i) / L));
    }

    const inRings = [new Float32Array(IN_SIZE), new Float32Array(IN_SIZE)];
    const outAcc = [new Float32Array(L), new Float32Array(L)];
    const prevTail = new Float32Array(H);
    const cand = [new Float32Array(L), new Float32Array(L)];
    let writeCount = 0;
    let hopPos = H;
    let curRatio = 1.0;
    let bypassActive = true;
    const stateObj = { targetRatio: 1.0 };

    const readRing = (ring, absPos) => {
      const idx0 = Math.floor(absPos) & IN_MASK;
      const idx1 = (idx0 + 1) & IN_MASK;
      const frac = absPos - Math.floor(absPos);
      return ring[idx0] + (ring[idx1] - ring[idx0]) * frac;
    };

    const proc = ctx.createScriptProcessor(1024, 2, 2);

    proc.onaudioprocess = ev => {
      const inBuf = ev.inputBuffer;
      const outBuf = ev.outputBuffer;
      const numCh = Math.min(2, inBuf.numberOfChannels, outBuf.numberOfChannels);
      const frames = outBuf.length;
      const targetRatio = stateObj.targetRatio;
      curRatio += (targetRatio - curRatio) * 0.25;

      if (Math.abs(targetRatio - 1.0) < 0.002 && Math.abs(curRatio - 1.0) < 0.004) {
        curRatio = 1.0;
        bypassActive = true;
        for (let i = 0; i < frames; i++) {
          const wIdx = writeCount & IN_MASK;
          for (let ch = 0; ch < numCh; ch++) {
            const s = inBuf.getChannelData(ch)[i];
            inRings[ch][wIdx] = s;
            outBuf.getChannelData(ch)[i] = s;
          }
          writeCount++;
        }
        return;
      }

      if (bypassActive) {
        bypassActive = false;
        hopPos = H;
        outAcc[0].fill(0);
        outAcc[1].fill(0);
        prevTail.fill(0);
      }

      for (let i = 0; i < frames; i++) {
        const wIdx = writeCount & IN_MASK;
        for (let ch = 0; ch < numCh; ch++) {
          inRings[ch][wIdx] = inBuf.getChannelData(ch)[i];
        }
        writeCount++;

        if (hopPos >= H) {
          const maxSpan = Math.ceil(L * Math.max(1.0, curRatio)) + SEARCH + 4;
          const nominalBase = writeCount - maxSpan;
          let bestOff = 0;
          let bestCorr = -1e18;
          for (let off = -SEARCH; off <= SEARCH; off += 4) {
            const base = nominalBase + off;
            let corr = 0;
            for (let k = 0; k < H; k += 4) {
              corr += readRing(inRings[0], base + k * curRatio) * prevTail[k];
            }
            if (corr > bestCorr) {
              bestCorr = corr;
              bestOff = off;
            }
          }
          const alignedBase = nominalBase + bestOff;
          for (let ch = 0; ch < numCh; ch++) {
            outAcc[ch].copyWithin(0, H, L);
            outAcc[ch].fill(0, H, L);
            for (let k = 0; k < L; k++) {
              const s = readRing(inRings[ch], alignedBase + k * curRatio);
              cand[ch][k] = s;
              outAcc[ch][k] += s * HANN[k];
            }
          }
          for (let k = 0; k < H; k++) prevTail[k] = cand[0][H + k];
          hopPos = 0;
        }

        for (let ch = 0; ch < numCh; ch++) {
          outBuf.getChannelData(ch)[i] = outAcc[ch][hopPos];
        }
        hopPos++;
      }
    };

    return {
      node: proc,
      setPitchRatio(r) {
        stateObj.targetRatio = Math.max(0.45, Math.min(2.2, Number(r) || 1.0));
      }
    };
  }

  function createEngineForMediaElement(mediaEl) {
    const ctx = getAudioContext();
    if (!ctx) return null;

    let srcNode;
    try {
      srcNode = ctx.createMediaElementSource(mediaEl);
    } catch (_) {
      return null;
    }

    const pitchIn = ctx.createGain();
    const pitchOut = ctx.createGain();
    let pitchStage = null;
    let pendingPitchRatio = 1.0;

    pitchIn.connect(pitchOut);

    const mountPitchNode = async () => {
      const ok = await ensureWorkletLoaded(ctx);
      try { pitchIn.disconnect(); } catch (_) {}
      if (ok && workletAvailable) {
        const wn = new AudioWorkletNode(ctx, 'ssk-pitch-shift', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2]
        });
        const param = wn.parameters.get('pitchRatio');
        param.setValueAtTime(pendingPitchRatio, ctx.currentTime);
        pitchStage = {
          setPitchRatio(r) {
            const clamped = Math.max(0.45, Math.min(2.2, Number(r) || 1.0));
            param.setTargetAtTime(clamped, ctx.currentTime, 0.015);
          }
        };
        pitchIn.connect(wn);
        wn.connect(pitchOut);
      } else {
        const fb = createFallbackPitchNode(ctx);
        fb.setPitchRatio(pendingPitchRatio);
        pitchStage = fb;
        pitchIn.connect(fb.node);
        fb.node.connect(pitchOut);
      }
    };

    const readyPromise = mountPitchNode();

    // Sound Thickness & Tone EQ Bank
    const hpFilter = ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.value = 20;

    const lpFilter = ctx.createBiquadFilter();
    lpFilter.type = 'lowpass';
    lpFilter.frequency.value = 20000;

    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 145;
    lowShelf.gain.value = 0;

    const midBody = ctx.createBiquadFilter();
    midBody.type = 'peaking';
    midBody.frequency.value = 250;
    midBody.Q.value = 1.1;
    midBody.gain.value = 0;

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = 3800;
    highShelf.gain.value = 0;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 12;
    compressor.ratio.value = 2.6;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.14;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 1.0;

    srcNode.connect(pitchIn);
    pitchOut.connect(hpFilter);
    hpFilter.connect(lpFilter);
    lpFilter.connect(lowShelf);
    lowShelf.connect(midBody);
    midBody.connect(highShelf);
    highShelf.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    function applyParams(cfgParams) {
      const now = ctx.currentTime;
      const semitones = Number(cfgParams.pitchSemitones) || 0;
      const thick = Number(cfgParams.voiceThickness) || 0;
      const preset = cfgParams.audioPreset || 'none';
      const vol = Math.max(0, Number(cfgParams.volume) / 100);

      const pitchRatio = Math.pow(2, semitones / 12);
      pendingPitchRatio = pitchRatio;
      if (pitchStage) {
        pitchStage.setPitchRatio(pitchRatio);
      }

      let hp = 20;
      let lp = 20000;
      let lsGain = 0;
      let mbGain = 0;
      let hsGain = 0;

      if (thick > 0) {
        lsGain += thick * 0.9;
        mbGain += thick * 0.6;
        hsGain -= thick * 0.25;
      } else if (thick < 0) {
        const a = Math.abs(thick);
        hp = Math.max(hp, 85 + a * 24);
        lsGain -= a * 0.95;
        mbGain -= a * 0.6;
        hsGain += a * 0.55;
      }

      if (preset === 'voice') {
        hp = Math.max(hp, 85);
        lp = Math.min(lp, 14000);
        hsGain += 2.8;
      } else if (preset === 'bass') {
        lsGain += 6.0;
      } else if (preset === 'podcast') {
        hp = Math.max(hp, 80);
        lsGain += 2.8;
        hsGain += 2.0;
      } else if (preset === 'lofi') {
        hp = Math.max(hp, 350);
        lp = Math.min(lp, 3400);
      }

      hpFilter.frequency.setTargetAtTime(hp, now, 0.02);
      lpFilter.frequency.setTargetAtTime(lp, now, 0.02);
      lowShelf.gain.setTargetAtTime(Math.max(-18, Math.min(18, lsGain)), now, 0.02);
      midBody.gain.setTargetAtTime(Math.max(-16, Math.min(16, mbGain)), now, 0.02);
      highShelf.gain.setTargetAtTime(Math.max(-16, Math.min(16, hsGain)), now, 0.02);

      masterGain.gain.setTargetAtTime(vol, now, 0.02);
      mediaEl.volume = 1.0;
    }

    function resume() {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return readyPromise;
    }

    return {
      readyPromise,
      applyParams,
      resume
    };
  }

  function attach(mediaEl) {
    if (!mediaEl) return null;
    if (mediaEl._sskDspEngine) return mediaEl._sskDspEngine;
    const engine = createEngineForMediaElement(mediaEl);
    if (engine) {
      mediaEl._sskDspEngine = engine;
    }
    return engine;
  }

  global.SSKVoiceDSP = {
    attach
  };
})(window);
