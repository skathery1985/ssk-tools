/* ==========================================================================
   SSK Labs — Real-Time Offline Browser DSP Voice Engine (Phase-Aligned WSOLA)
   Zero AI · Zero Cloud · 100% Client-Side WebAudio Processing:
     1. Phase-Aligned WSOLA Pitch Shifter (-12 st .. +12 st, zero robotic warble)
     2. 6-Band Formant & Voice Thickness / Thinness EQ Bank
     3. Character FX (Robot Ring-Mod/Comb, Echo Hall, Monster Chamber)
     4. Dynamics Compressor (Anti-Clip Limiter) & Master Gain (25% .. 300%)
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
        // Anchor safely behind writeCount so base + L*ratio + SEARCH never reads future samples
        const maxSpan = Math.ceil(L * Math.max(1.0, ratio)) + SEARCH + 4;
        const nominalBase = this.writeCount - maxSpan;

        // Cross-correlation search on channel 0 to phase-align with previous grain tail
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

          // Shift second half of accumulator into first half, clear second half
          acc.copyWithin(0, H, L);
          acc.fill(0, H, L);

          for (let i = 0; i < L; i++) {
            const s = this.readRing(ring, alignedBase + i * ratio);
            cBuf[i] = s;
            acc[i] += s * HANN[i];
          }
        }

        // Save unwindowed second half of channel 0 as correlation template for next hop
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

        // Bit-transparent bypass when pitch is 0 semitones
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
          global.SSKLogger.warn('MediaStudio', 'AudioWorklet unavailable, using ScriptProcessor WSOLA pitch shifter', err.message);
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

    // [1] Phase-Aligned WSOLA Pitch Stage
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

    // [2] 6-Band Formant & Thickness EQ Bank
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

    const formantUpper = ctx.createBiquadFilter();
    formantUpper.type = 'peaking';
    formantUpper.frequency.value = 2950;
    formantUpper.Q.value = 1.25;
    formantUpper.gain.value = 0;

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = 4800;
    highShelf.gain.value = 0;

    // [3] Parallel Character FX Bus (Robot & Echo only — zero chorus on normal human voices)
    const fxDry = ctx.createGain();
    fxDry.gain.value = 1.0;

    // 3a. Robot Metallic Ring-Mod + Tight Comb Delay (ONLY active for 'robot')
    const robotModGain = ctx.createGain();
    robotModGain.gain.value = 0;
    const robotOsc = ctx.createOscillator();
    robotOsc.type = 'sine';
    robotOsc.frequency.value = 38;
    const robotOscAmp = ctx.createGain();
    robotOscAmp.gain.value = 0.55;
    const robotCombDelay = ctx.createDelay(0.1);
    robotCombDelay.delayTime.value = 0.015;
    const robotCombFb = ctx.createGain();
    robotCombFb.gain.value = 0.45;
    const robotWet = ctx.createGain();
    robotWet.gain.value = 0;

    robotOsc.connect(robotOscAmp);
    robotOscAmp.connect(robotModGain.gain);
    robotOsc.start();

    robotModGain.connect(robotCombDelay);
    robotCombDelay.connect(robotCombFb);
    robotCombFb.connect(robotCombDelay);
    robotCombDelay.connect(robotWet);
    robotModGain.connect(robotWet);

    // 3b. Echo / Hall / Monster Chamber Delay
    const echoDelay = ctx.createDelay(0.5);
    echoDelay.delayTime.value = 0.11;
    const echoFb = ctx.createGain();
    echoFb.gain.value = 0.28;
    const echoWet = ctx.createGain();
    echoWet.gain.value = 0;
    echoDelay.connect(echoFb);
    echoFb.connect(echoDelay);
    echoDelay.connect(echoWet);

    // [4] Studio Compressor & Master Volume
    const fxSum = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 12;
    compressor.ratio.value = 2.6;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.14;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 1.0;

    // Wire Main Graph
    srcNode.connect(pitchIn);
    pitchOut.connect(hpFilter);
    hpFilter.connect(lpFilter);
    lpFilter.connect(lowShelf);
    lowShelf.connect(midBody);
    midBody.connect(formantUpper);
    formantUpper.connect(highShelf);

    highShelf.connect(fxDry);
    fxDry.connect(fxSum);

    highShelf.connect(robotModGain);
    robotWet.connect(fxSum);

    highShelf.connect(echoDelay);
    echoWet.connect(fxSum);

    fxSum.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    function applyParams(cfgParams) {
      const now = ctx.currentTime;
      const semitones = Number(cfgParams.pitchSemitones) || 0;
      const thick = Number(cfgParams.voiceThickness) || 0;
      const profile = cfgParams.voiceProfile || 'none';
      const preset = cfgParams.audioPreset || 'none';
      const vol = Math.max(0, Number(cfgParams.volume) / 100);

      // 1. Pitch Ratio (2^(semitones/12))
      const pitchRatio = Math.pow(2, semitones / 12);
      pendingPitchRatio = pitchRatio;
      if (pitchStage) {
        pitchStage.setPitchRatio(pitchRatio);
      }

      // 2. Formant + Thickness + Tone EQ
      let hp = 20;
      let lp = 20000;
      let lsGain = 0;
      let mbFreq = 250;
      let mbGain = 0;
      let fuFreq = 2950;
      let fuGain = 0;
      let hsGain = 0;

      if (profile === 'female') {
        hp = Math.max(hp, 185);
        lsGain -= 4.5;
        mbFreq = 720;
        mbGain += 3.2;
        fuFreq = 2450;
        fuGain += 4.2;
        hsGain += 2.6;
      } else if (profile === 'soft_female') {
        hp = Math.max(hp, 210);
        lsGain -= 5.5;
        mbFreq = 780;
        mbGain += 3.0;
        fuFreq = 2750;
        fuGain += 4.8;
        hsGain += 3.2;
      } else if (profile === 'male') {
        mbFreq = 195;
        lsGain += 4.0;
        mbGain += 3.0;
        fuFreq = 3100;
        fuGain -= 3.2;
        lp = Math.min(lp, 11500);
      } else if (profile === 'deep_male') {
        mbFreq = 175;
        lsGain += 5.5;
        mbGain += 3.8;
        fuFreq = 3300;
        fuGain -= 3.8;
        lp = Math.min(lp, 10000);
      } else if (profile === 'kid') {
        hp = Math.max(hp, 240);
        lsGain -= 6.0;
        fuFreq = 3100;
        fuGain += 3.8;
      } else if (profile === 'monster') {
        lsGain += 5.0;
        lp = Math.min(lp, 4600);
      } else if (profile === 'robot') {
        hp = Math.max(hp, 180);
      }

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
      midBody.frequency.setTargetAtTime(mbFreq, now, 0.02);
      midBody.gain.setTargetAtTime(Math.max(-16, Math.min(16, mbGain)), now, 0.02);
      formantUpper.frequency.setTargetAtTime(fuFreq, now, 0.02);
      formantUpper.gain.setTargetAtTime(Math.max(-16, Math.min(16, fuGain)), now, 0.02);
      highShelf.gain.setTargetAtTime(Math.max(-16, Math.min(16, hsGain)), now, 0.02);

      // 3. Parallel FX (strictly Robot & Echo/Monster only)
      const useRobot = profile === 'robot';
      fxDry.gain.setTargetAtTime(useRobot ? 0.28 : 1.0, now, 0.025);
      robotWet.gain.setTargetAtTime(useRobot ? 0.82 : 0, now, 0.025);

      if (profile === 'echo') {
        echoDelay.delayTime.setTargetAtTime(0.125, now, 0.02);
        echoFb.gain.setTargetAtTime(0.32, now, 0.02);
        echoWet.gain.setTargetAtTime(0.42, now, 0.025);
      } else if (profile === 'monster') {
        echoDelay.delayTime.setTargetAtTime(0.038, now, 0.02);
        echoFb.gain.setTargetAtTime(0.24, now, 0.02);
        echoWet.gain.setTargetAtTime(0.30, now, 0.025);
      } else {
        echoWet.gain.setTargetAtTime(0, now, 0.025);
      }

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
