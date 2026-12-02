export interface DriftTelemetryAudioOptions {
  throttle?: boolean;
  speedRatio?: number;
  boosting?: boolean;
  offTrack?: boolean;
  revvingOnly?: boolean;
}

function createWarmSaturationCurve(amount = 24): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

class DriftAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Multi-layer GT3 engine voice
  private engineSubOsc: OscillatorNode | null = null;
  private engineMainOsc: OscillatorNode | null = null;
  private engineHarmOsc: OscillatorNode | null = null;
  private intakeOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private intakeGain: GainNode | null = null;

  // Dynamic noise layers (tire screech, aero wind, off-track gravel, nitro jet)
  private noiseBuffer: AudioBuffer | null = null;
  private screechSrc: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechHarmFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private gravelSrc: AudioBufferSourceNode | null = null;
  private gravelFilter: BiquadFilterNode | null = null;
  private gravelGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.masterGain || !this.compressor) {
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /**
   * Call synchronously inside a click/tap/keydown gesture so mobile Safari
   * unlocks WebAudio immediately before the 3-2-1 countdown tones start.
   */
  public unlock(enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    try {
      const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore if context already unlocked
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private ensureLoops(ctx: AudioContext) {
    const out = this.masterGain ?? ctx.destination;

    if (!this.engineMainOsc) {
      this.engineSubOsc = ctx.createOscillator();
      this.engineSubOsc.type = 'triangle';

      this.engineMainOsc = ctx.createOscillator();
      this.engineMainOsc.type = 'sawtooth';

      this.engineHarmOsc = ctx.createOscillator();
      this.engineHarmOsc.type = 'sawtooth';
      this.engineHarmOsc.detune.value = 8;

      this.intakeOsc = ctx.createOscillator();
      this.intakeOsc.type = 'sine';

      const subGain = ctx.createGain();
      subGain.gain.value = 0.52;
      const mainGain = ctx.createGain();
      mainGain.gain.value = 0.45;
      const harmGain = ctx.createGain();
      harmGain.gain.value = 0.24;

      this.intakeGain = ctx.createGain();
      this.intakeGain.gain.value = 0;

      const shaper = ctx.createWaveShaper();
      shaper.curve = createWarmSaturationCurve(18);
      shaper.oversample = '2x';

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 320;
      this.engineFilter.Q.value = 1.8;

      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineSubOsc.connect(subGain);
      this.engineMainOsc.connect(mainGain);
      this.engineHarmOsc.connect(harmGain);

      subGain.connect(shaper);
      mainGain.connect(shaper);
      harmGain.connect(shaper);

      shaper.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(out);

      this.intakeOsc.connect(this.intakeGain);
      this.intakeGain.connect(out);

      this.engineSubOsc.start();
      this.engineMainOsc.start();
      this.engineHarmOsc.start();
      this.intakeOsc.start();
    }

    const noiseBuf = this.getNoiseBuffer(ctx);

    if (!this.screechSrc) {
      this.screechSrc = ctx.createBufferSource();
      this.screechSrc.buffer = noiseBuf;
      this.screechSrc.loop = true;

      this.screechFilter = ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1350;
      this.screechFilter.Q.value = 6.2;

      this.screechHarmFilter = ctx.createBiquadFilter();
      this.screechHarmFilter.type = 'bandpass';
      this.screechHarmFilter.frequency.value = 2550;
      this.screechHarmFilter.Q.value = 8.0;

      const harmMix = ctx.createGain();
      harmMix.gain.value = 0.45;

      this.screechGain = ctx.createGain();
      this.screechGain.gain.value = 0;

      this.screechSrc.connect(this.screechFilter);
      this.screechSrc.connect(this.screechHarmFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechHarmFilter.connect(harmMix);
      harmMix.connect(this.screechGain);
      this.screechGain.connect(out);
      this.screechSrc.start();
    }

    if (!this.windSrc) {
      this.windSrc = ctx.createBufferSource();
      this.windSrc.buffer = noiseBuf;
      this.windSrc.loop = true;

      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 420;
      this.windFilter.Q.value = 0.9;

      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;

      this.windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(out);
      this.windSrc.start();
    }

    if (!this.gravelSrc) {
      this.gravelSrc = ctx.createBufferSource();
      this.gravelSrc.buffer = noiseBuf;
      this.gravelSrc.loop = true;

      this.gravelFilter = ctx.createBiquadFilter();
      this.gravelFilter.type = 'lowpass';
      this.gravelFilter.frequency.value = 210;

      this.gravelGain = ctx.createGain();
      this.gravelGain.gain.value = 0;

      this.gravelSrc.connect(this.gravelFilter);
      this.gravelFilter.connect(this.gravelGain);
      this.gravelGain.connect(out);
      this.gravelSrc.start();
    }
  }

  public updateTelemetry(
    enabled: boolean,
    active: boolean,
    rpmRatio: number,
    driftIntensity: number,
    options?: DriftTelemetryAudioOptions
  ) {
    if (!enabled || !active) {
      this.stopLoops();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureLoops(ctx);

    const now = ctx.currentTime;
    const clampedRpm = Math.max(0, Math.min(1, rpmRatio));
    const throttleOn = options?.throttle ?? false;
    const speedRatio = Math.max(0, Math.min(1, options?.speedRatio ?? clampedRpm));
    const boosting = options?.boosting ?? false;
    const offTrack = options?.offTrack ?? false;
    const revvingOnly = options?.revvingOnly ?? false;

    const baseFreq = 46 + clampedRpm * 124 + (boosting ? 18 : 0);
    if (
      this.engineSubOsc &&
      this.engineMainOsc &&
      this.engineHarmOsc &&
      this.intakeOsc &&
      this.engineFilter &&
      this.engineGain &&
      this.intakeGain
    ) {
      this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.035);
      this.engineMainOsc.frequency.setTargetAtTime(baseFreq, now, 0.035);
      this.engineHarmOsc.frequency.setTargetAtTime(baseFreq * 1.498, now, 0.035);
      this.intakeOsc.frequency.setTargetAtTime(baseFreq * 3.8, now, 0.045);

      const cutoff =
        260 +
        clampedRpm * 920 +
        (throttleOn ? 380 : 0) +
        (boosting ? 420 : 0);
      this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.05);

      const targetEngGain =
        (revvingOnly ? 0.055 : 0.068) +
        clampedRpm * 0.045 +
        (throttleOn ? 0.022 : 0) +
        (boosting ? 0.018 : 0);
      this.engineGain.gain.setTargetAtTime(targetEngGain, now, 0.05);

      const intakeLevel = throttleOn || boosting ? clampedRpm * (boosting ? 0.024 : 0.011) : 0.002;
      this.intakeGain.gain.setTargetAtTime(intakeLevel, now, 0.06);
    }

    if (this.screechGain && this.screechFilter && this.screechHarmFilter) {
      const slip = Math.max(0, Math.min(1, driftIntensity));
      this.screechFilter.frequency.setTargetAtTime(1180 + slip * 620, now, 0.04);
      this.screechHarmFilter.frequency.setTargetAtTime(2250 + slip * 750, now, 0.04);
      this.screechGain.gain.setTargetAtTime(slip * 0.068, now, 0.04);
    }

    if (this.windGain && this.windFilter) {
      const aero = Math.max(0, speedRatio - 0.25) / 0.75;
      this.windFilter.frequency.setTargetAtTime(340 + aero * 640 + (boosting ? 350 : 0), now, 0.06);
      this.windGain.gain.setTargetAtTime(
        revvingOnly ? 0 : aero * (boosting ? 0.058 : 0.032),
        now,
        0.07
      );
    }

    if (this.gravelGain) {
      const rumble = offTrack && speedRatio > 0.08 ? Math.min(1, speedRatio * 1.4) * 0.075 : 0;
      this.gravelGain.gain.setTargetAtTime(rumble, now, 0.05);
    }
  }

  public stopLoops() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.intakeGain) this.intakeGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.screechGain) this.screechGain.gain.setTargetAtTime(0, now, 0.03);
    if (this.windGain) this.windGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.gravelGain) this.gravelGain.gain.setTargetAtTime(0, now, 0.04);
  }

  public playGearShift(enabled: boolean, isUpshift: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const now = ctx.currentTime;

    // Sequential gearbox mechanical thud + exhaust shift crackle
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isUpshift ? 320 : 540, now);
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(isUpshift ? 0.085 : 0.055, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now);
    noise.stop(now + 0.11);

    const pop = ctx.createOscillator();
    const pg = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(isUpshift ? 125 : 220, now);
    pop.frequency.exponentialRampToValueAtTime(isUpshift ? 54 : 135, now + 0.08);
    pg.gain.setValueAtTime(0.09, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    pop.connect(pg);
    pg.connect(out);
    pop.start(now);
    pop.stop(now + 0.09);
  }

  public playBoost(enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const now = ctx.currentTime;

    // Deep nitro ignition thump
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    subG.gain.setValueAtTime(0.16, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    sub.connect(subG);
    subG.connect(out);
    sub.start(now);
    sub.stop(now + 0.32);

    // Pressurized turbine spool sweep
    const turbine = ctx.createOscillator();
    const turbG = ctx.createGain();
    turbine.type = 'triangle';
    turbine.frequency.setValueAtTime(240, now);
    turbine.frequency.exponentialRampToValueAtTime(920, now + 0.32);
    turbG.gain.setValueAtTime(0.085, now);
    turbG.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    turbine.connect(turbG);
    turbG.connect(out);
    turbine.start(now);
    turbine.stop(now + 0.35);

    // Jet whoosh burst
    const jet = ctx.createBufferSource();
    jet.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600, now);
    bp.frequency.exponentialRampToValueAtTime(2100, now + 0.32);
    bp.Q.value = 1.4;
    const jg = ctx.createGain();
    jg.gain.setValueAtTime(0.11, now);
    jg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    jet.connect(bp);
    bp.connect(jg);
    jg.connect(out);
    jet.start(now);
    jet.stop(now + 0.38);
  }

  public playLap(enabled: boolean, finalLap = false) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const notes = finalLap
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [523.25, 659.25, 783.99];
    const now = ctx.currentTime;
    notes.forEach((f, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      harm.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      harm.frequency.setValueAtTime(f * 2, t);
      gain.gain.setValueAtTime(0.095, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      harm.connect(gain);
      gain.connect(out);
      osc.start(t);
      harm.start(t);
      osc.stop(t + 0.3);
      harm.stop(t + 0.3);
    });
  }

  public playCrash(enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const now = ctx.currentTime;

    // Low chassis thud
    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(125, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.19);
    tg.gain.setValueAtTime(0.2, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    thud.connect(tg);
    tg.connect(out);
    thud.start(now);
    thud.stop(now + 0.22);

    // Metallic barrier scrape burst
    const crunch = ctx.createBufferSource();
    crunch.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(780, now);
    bp.Q.value = 1.1;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.14, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    crunch.connect(bp);
    bp.connect(cg);
    cg.connect(out);
    crunch.start(now);
    crunch.stop(now + 0.18);
  }

  public playCountdown(enabled: boolean, step: number | 'go') {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const now = ctx.currentTime;

    if (step === 'go') {
      // Unmistakable GT3 Lights-Out launch chord
      const freqs = [587.33, 880, 1174.66];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2600;
        gain.gain.setValueAtTime(idx === 0 ? 0.08 : 0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.48);
      });
      return;
    }

    // Progressive gantry red-light tone (3 -> 2 -> 1)
    const freq = step === 3 ? 392 : step === 2 ? 440 : 493.88;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    overtone.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    overtone.frequency.setValueAtTime(freq * 2, now);

    lp.type = 'lowpass';
    lp.frequency.value = 1800;

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    osc.connect(lp);
    overtone.connect(lp);
    lp.connect(gain);
    gain.connect(out);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.25);
    overtone.stop(now + 0.25);
  }

  public playPickup(enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const now = ctx.currentTime;
    [587.33, 880, 1174.66].forEach((f, idx) => {
      const t = now + idx * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playApex(enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const now = ctx.currentTime;
    [659.25, 987.77].forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playDrsEngage(enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    sub.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.24);
    sub.frequency.setValueAtTime(170, now);
    sub.frequency.exponentialRampToValueAtTime(490, now + 0.24);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(lp);
    sub.connect(lp);
    lp.connect(gain);
    gain.connect(out);

    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.36);
    sub.stop(now + 0.36);
  }

  public playPitStop(enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const now = ctx.currentTime;

    // Quick pneumatic wheel-gun pulse + bright release chord
    [0, 0.09].forEach((offset) => {
      const t = now + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1350, t);
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      noise.connect(bp);
      bp.connect(g);
      g.connect(out);
      noise.start(t);
      noise.stop(t + 0.075);
    });

    [523.25, 783.99, 1046.5].forEach((f, idx) => {
      const t = now + 0.16 + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.085, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playElimination(enabled: boolean) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.masterGain ?? ctx.destination;
    const now = ctx.currentTime;

    [330, 220].forEach((f, idx) => {
      const t = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.68, t + 0.14);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      g.gain.setValueAtTime(0.095, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }
}

export const driftAudio = new DriftAudioEngine();
