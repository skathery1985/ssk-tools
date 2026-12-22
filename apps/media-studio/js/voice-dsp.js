/* ==========================================================================
   SSK Labs — Real-Time Offline Browser DSP Voice Engine (AudioWorklet)
   Zero AI · Zero Cloud · 100% Client-Side WebAudio Processing:
     1. Hann-Windowed Overlap-Add Pitch Shifter (-12 st .. +12 st, smooth glide)
     2. 6-Band Formant & Voice Thickness / Thinness EQ Bank
     3. Vocal Doubler Chorus (Thickening), Robot Ring-Mod + Comb, Hall Echo
     4. Dynamics Compressor (Anti-Clip Limiter) & Master Gain (25% .. 300%)
   ========================================================================== */

(function (global) {
  'use strict';

  const WORKLET_CODE = `
    'use strict';
    const BUF_SIZE = 8192;
    const BUF_MASK = BUF_SIZE - 1;

    class SSKPitchShiftProcessor extends AudioWorkletProcessor {
      static get parameterDescriptors() {
        return [
          { name: 'pitchRatio', defaultValue: 1.0, minValue: 0.45, maxValue: 2.2, automationRate: 'k-rate' }
        ];
      }

      constructor() {
        super();
        this.channels = [];
        this.writeIdx = 0;
        this.phase = 0;
        this.curRatio = 1.0;
        this.grainSize = Math.max(512, Math.min(2400, Math.round(sampleRate * 0.046)));
      }

      ensureChannels(count) {
        while (this.channels.length < count) {
          this.channels.push(new Float32Array(BUF_SIZE));
        }
      }

      readInterp(buf, readPos) {
        const idx0 = Math.floor(readPos) & BUF_MASK;
        const idx1 = (idx0 + 1) & BUF_MASK;
        const frac = readPos - Math.floor(readPos);
        return buf[idx0] + (buf[idx1] - buf[idx0]) * frac;
      }

      process(inputs, outputs, parameters) {
        const input = inputs[0];
        const output = outputs[0];
        if (!input || !input.length || !output || !output.length) {
          return true;
        }

        const numCh = Math.min(input.length, output.length);
        this.ensureChannels(numCh);

        const targetRatio = parameters.pitchRatio[0];
        const frames = output[0].length;
        const gSize = this.grainSize;
        const twoPi = Math.PI * 2;

        // Fast transparent bypass when neutral
        if (Math.abs(targetRatio - 1.0) < 0.002 && Math.abs(this.curRatio - 1.0) < 0.002) {
          this.curRatio = 1.0;
          for (let ch = 0; ch < numCh; ch++) {
            const inp = input[ch];
            const out = output[ch];
            const ring = this.channels[ch];
            let w = this.writeIdx;
            for (let i = 0; i < frames; i++) {
              const s = inp[i];
              ring[w] = s;
              out[i] = s;
              w = (w + 1) & BUF_MASK;
            }
          }
          this.writeIdx = (this.writeIdx + frames) & BUF_MASK;
          return true;
        }

        let w = this.writeIdx;
        let ph = this.phase;
        let ratio = this.curRatio;

        for (let i = 0; i < frames; i++) {
          ratio += (targetRatio - ratio) * 0.004;
          const p0 = ph;
          const p1 = ph >= 0.5 ? ph - 0.5 : ph + 0.5;
          const d0 = p0 * gSize;
          const d1 = p1 * gSize;
          const w0 = 0.5 * (1.0 - Math.cos(twoPi * p0));
          const w1 = 0.5 * (1.0 - Math.cos(twoPi * p1));

          for (let ch = 0; ch < numCh; ch++) {
            const ring = this.channels[ch];
            ring[w] = input[ch][i];
            const s0 = this.readInterp(ring, w - d0 + BUF_SIZE);
            const s1 = this.readInterp(ring, w - d1 + BUF_SIZE);
            output[ch][i] = s0 * w0 + s1 * w1;
          }

          w = (w + 1) & BUF_MASK;
          ph += (1.0 - ratio) / gSize;
          if (ph >= 1.0) ph -= Math.floor(ph);
          else if (ph < 0.0) ph += Math.ceil(-ph);
        }

        this.writeIdx = w;
        this.phase = ph;
        this.curRatio = ratio;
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
    const BUF_SIZE = 8192;
    const BUF_MASK = BUF_SIZE - 1;
    const gSize = Math.max(512, Math.min(2400, Math.round(ctx.sampleRate * 0.046)));
    const rings = [new Float32Array(BUF_SIZE), new Float32Array(BUF_SIZE)];
    let writeIdx = 0;
    let ph = 0;
    let curRatio = 1.0;
    const stateObj = { targetRatio: 1.0 };

    const proc = ctx.createScriptProcessor(1024, 2, 2);
    const twoPi = Math.PI * 2;

    proc.onaudioprocess = ev => {
      const inBuf = ev.inputBuffer;
      const outBuf = ev.outputBuffer;
      const numCh = Math.min(2, inBuf.numberOfChannels, outBuf.numberOfChannels);
      const frames = outBuf.length;
      const targetRatio = stateObj.targetRatio;

      if (Math.abs(targetRatio - 1.0) < 0.002 && Math.abs(curRatio - 1.0) < 0.002) {
        curRatio = 1.0;
        for (let ch = 0; ch < numCh; ch++) {
          const inp = inBuf.getChannelData(ch);
          const out = outBuf.getChannelData(ch);
          const ring = rings[ch];
          let w = writeIdx;
          for (let i = 0; i < frames; i++) {
            ring[w] = inp[i];
            out[i] = inp[i];
            w = (w + 1) & BUF_MASK;
          }
        }
        writeIdx = (writeIdx + frames) & BUF_MASK;
        return;
      }

      let w = writeIdx;
      for (let i = 0; i < frames; i++) {
        curRatio += (targetRatio - curRatio) * 0.004;
        const p0 = ph;
        const p1 = ph >= 0.5 ? ph - 0.5 : ph + 0.5;
        const d0 = p0 * gSize;
        const d1 = p1 * gSize;
        const w0 = 0.5 * (1.0 - Math.cos(twoPi * p0));
        const w1 = 0.5 * (1.0 - Math.cos(twoPi * p1));

        for (let ch = 0; ch < numCh; ch++) {
          const ring = rings[ch];
          ring[w] = inBuf.getChannelData(ch)[i];
          const rp0 = w - d0 + BUF_SIZE;
          const i0 = Math.floor(rp0) & BUF_MASK;
          const f0 = rp0 - Math.floor(rp0);
          const s0 = ring[i0] + (ring[(i0 + 1) & BUF_MASK] - ring[i0]) * f0;

          const rp1 = w - d1 + BUF_SIZE;
          const i1 = Math.floor(rp1) & BUF_MASK;
          const f1 = rp1 - Math.floor(rp1);
          const s1 = ring[i1] + (ring[(i1 + 1) & BUF_MASK] - ring[i1]) * f1;

          outBuf.getChannelData(ch)[i] = s0 * w0 + s1 * w1;
        }

        w = (w + 1) & BUF_MASK;
        ph += (1.0 - curRatio) / gSize;
        if (ph >= 1.0) ph -= Math.floor(ph);
        else if (ph < 0.0) ph += Math.ceil(-ph);
      }
      writeIdx = w;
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

    // [1] Pitch Stage Wrapper (swappable to AudioWorklet once loaded)
    const pitchIn = ctx.createGain();
    const pitchOut = ctx.createGain();
    let pitchStage = null;
    let pendingPitchRatio = 1.0;

    // Temporary direct pass-through until pitch node attaches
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

    // [3] Parallel Character FX Bus (Chorus Doubler, Robot Ring-Mod/Comb, Echo Hall)
    const fxDry = ctx.createGain();
    fxDry.gain.value = 1.0;

    // 3a. Vocal Doubler Chorus (for Thick vocals)
    const chorusDelay = ctx.createDelay(0.1);
    chorusDelay.delayTime.value = 0.022;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = 'sine';
    chorusLfo.frequency.value = 1.4;
    const chorusDepth = ctx.createGain();
    chorusDepth.gain.value = 0.004;
    const chorusWet = ctx.createGain();
    chorusWet.gain.value = 0;
    chorusLfo.connect(chorusDepth);
    chorusDepth.connect(chorusDelay.delayTime);
    chorusLfo.start();

    // 3b. Robot Metallic Ring-Mod + Tight Comb Delay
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

    // 3c. Echo / Hall / Monster Slapback Delay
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
    compressor.ratio.value = 3;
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

    // Dry + FX Parallel sends
    highShelf.connect(fxDry);
    fxDry.connect(fxSum);

    highShelf.connect(chorusDelay);
    chorusDelay.connect(chorusWet);
    chorusWet.connect(fxSum);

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

      // 2. Formant + Thickness + Tone EQ aggregation
      let hp = 20;
      let lp = 20000;
      let lsGain = 0;
      let mbFreq = 250;
      let mbGain = 0;
      let fuFreq = 2950;
      let fuGain = 0;
      let hsGain = 0;

      // Profile Formant Shaping
      if (profile === 'female') {
        hp = Math.max(hp, 155);
        mbFreq = 420;
        mbGain += 2.4;
        fuFreq = 2900;
        fuGain += 3.5;
        hsGain += 2.0;
      } else if (profile === 'soft_female') {
        hp = Math.max(hp, 175);
        mbFreq = 460;
        mbGain += 2.2;
        fuFreq = 3200;
        fuGain += 3.8;
        hsGain += 2.6;
      } else if (profile === 'male') {
        mbFreq = 210;
        lsGain += 3.0;
        mbGain += 2.5;
        fuFreq = 3200;
        fuGain -= 3.0;
        lp = Math.min(lp, 12500);
      } else if (profile === 'deep_male') {
        mbFreq = 190;
        lsGain += 4.2;
        mbGain += 3.2;
        fuFreq = 3400;
        fuGain -= 3.2;
        lp = Math.min(lp, 11000);
      } else if (profile === 'kid') {
        hp = Math.max(hp, 200);
        fuFreq = 3300;
        fuGain += 3.0;
      } else if (profile === 'monster') {
        lsGain += 5.0;
        lp = Math.min(lp, 4600);
      } else if (profile === 'robot') {
        hp = Math.max(hp, 180);
      }

      // Voice Thickness (-10 Thinner .. +10 Thicker)
      if (thick > 0) {
        lsGain += thick * 0.85;
        mbGain += thick * 0.55;
        hsGain -= thick * 0.22;
      } else if (thick < 0) {
        const a = Math.abs(thick);
        hp = Math.max(hp, 85 + a * 24);
        lsGain -= a * 0.95;
        mbGain -= a * 0.6;
        hsGain += a * 0.55;
      }

      // Tone Preset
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

      // 3. Parallel FX levels
      const useChorus = thick >= 5 || profile === 'thick';
      chorusWet.gain.setTargetAtTime(useChorus ? 0.36 : 0, now, 0.025);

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
        echoWet.gain.setTargetAtTime(0.32, now, 0.025);
      } else {
        echoWet.gain.setTargetAtTime(0, now, 0.025);
      }

      // 4. Master Volume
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
