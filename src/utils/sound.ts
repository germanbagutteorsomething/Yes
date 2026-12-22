// Synthesized acoustic wooden-board chess sounds via Web Audio API (100% offline)
import { hapticDouble, hapticImpact, hapticSuccess, hapticTap } from './haptics';

export type ChessSoundKind =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'promote'
  | 'select'
  | 'gameover'
  | 'draw'
  | 'illegal'
  | 'explosion'
  | 'rookSacrifice'
  | 'brilliantEdit';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let longNoiseBuffer: AudioBuffer | null = null;
let rookSacrificeAudio: HTMLAudioElement | null = null;
let activeMusicStopFn: (() => void) | null = null;
let distortionCurveCache: Float32Array<ArrayBuffer> | null = null;

const ROOK_SACRIFICE_SOUND_URL = '/assets/aistudio/he-sacrifices-the-rook_92b6d0b2.mp3';

export function stopBrilliantEditMusic() {
  if (activeMusicStopFn) {
    try {
      activeMusicStopFn();
    } catch {
      // Ignore cleanup errors
    }
    activeMusicStopFn = null;
  }
  if (rookSacrificeAudio) {
    try {
      rookSacrificeAudio.pause();
      rookSacrificeAudio.currentTime = 0;
    } catch {
      // Ignore
    }
  }
}

function playRookSacrificeClip() {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  if (!rookSacrificeAudio) {
    rookSacrificeAudio = new Audio(ROOK_SACRIFICE_SOUND_URL);
    rookSacrificeAudio.preload = 'auto';
  }
  rookSacrificeAudio.pause();
  rookSacrificeAudio.currentTime = 0;
  rookSacrificeAudio.volume = 0.92;
  void rookSacrificeAudio.play().catch(() => {});
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.08);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function getLongNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (longNoiseBuffer && longNoiseBuffer.sampleRate === ctx.sampleRate) {
    return longNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 1.15);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  longNoiseBuffer = buffer;
  return buffer;
}

function getSoftClipCurve(): Float32Array<ArrayBuffer> {
  if (distortionCurveCache) return distortionCurveCache;
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  const drive = 3.2;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  distortionCurveCache = curve;
  return curve;
}

function playPhonkEditMusic(ctx: AudioContext, options?: { duckForVoice?: boolean }) {
  if (activeMusicStopFn) {
    try {
      activeMusicStopFn();
    } catch {
      // Ignore
    }
    activeMusicStopFn = null;
  }

  const startTime = ctx.currentTime + 0.01;
  const bpm = 140;
  const beat = 60 / bpm; // ~0.42857s
  const step = beat / 4; // ~0.10714s (16th note)
  const introSteps = 8; // 2 beats pre-drop buildup (~0.857s)
  const dropTime = startTime + introSteps * step;
  const totalSteps = 64; // 4 bars drop (~6.857s) -> total ~7.714s
  const duckForVoice = Boolean(options?.duckForVoice);

  const master = ctx.createGain();
  if (duckForVoice) {
    master.gain.setValueAtTime(0.45, startTime);
    master.gain.setValueAtTime(0.45, dropTime - 0.06);
    master.gain.linearRampToValueAtTime(0.9, dropTime + 0.04);
    master.gain.setValueAtTime(0.9, dropTime + totalSteps * step);
    master.gain.linearRampToValueAtTime(0.001, dropTime + totalSteps * step + 0.45);
  } else {
    master.gain.setValueAtTime(0.86, startTime);
    master.gain.setValueAtTime(0.86, dropTime + totalSteps * step);
    master.gain.linearRampToValueAtTime(0.001, dropTime + totalSteps * step + 0.45);
  }

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-14, startTime);
  compressor.knee.setValueAtTime(10, startTime);
  compressor.ratio.setValueAtTime(6, startTime);
  compressor.attack.setValueAtTime(0.003, startTime);
  compressor.release.setValueAtTime(0.14, startTime);

  master.connect(compressor);
  compressor.connect(ctx.destination);

  const stoppableSources: Array<{ stop: (when?: number) => void }> = [];
  const cleanupTimer = window.setTimeout(() => {
    try {
      master.disconnect();
      compressor.disconnect();
    } catch {
      // Ignore
    }
    if (activeMusicStopFn === stopNow) {
      activeMusicStopFn = null;
    }
  }, ((introSteps + totalSteps) * step + 0.65) * 1000);

  const stopNow = () => {
    window.clearTimeout(cleanupTimer);
    const t = ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0.0001, t + 0.04);
    } catch {
      // Ignore
    }
    for (const src of stoppableSources) {
      try {
        src.stop(t + 0.05);
      } catch {
        // Ignore already-stopped nodes
      }
    }
  };
  activeMusicStopFn = stopNow;

  const track = <T extends { stop: (when?: number) => void }>(node: T): T => {
    stoppableSources.push(node);
    return node;
  };

  // Shared saturator bus for 808 + Cowbell grit
  const satBus = ctx.createWaveShaper();
  satBus.curve = getSoftClipCurve();
  satBus.oversample = '2x';
  const satGain = ctx.createGain();
  satGain.gain.setValueAtTime(0.76, startTime);
  satBus.connect(satGain);
  satGain.connect(master);

  // Slap delay bus for cowbell / lead spaciousness
  const delayNode = ctx.createDelay(0.5);
  delayNode.delayTime.setValueAtTime(step * 1.5, startTime);
  const delayFeedback = ctx.createGain();
  delayFeedback.gain.setValueAtTime(0.28, startTime);
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'bandpass';
  delayFilter.frequency.setValueAtTime(1400, startTime);
  delayFilter.Q.setValueAtTime(0.9, startTime);
  const delayWet = ctx.createGain();
  delayWet.gain.setValueAtTime(0.24, startTime);

  delayNode.connect(delayFilter);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayFilter.connect(delayWet);
  delayWet.connect(master);

  // Helper: distorted 808 + kick punch
  const trigger808 = (when: number, bassFreq: number, dur: number, withKick: boolean) => {
    const subOsc = track(ctx.createOscillator());
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(withKick ? 148 : bassFreq * 1.25, when);
    subOsc.frequency.exponentialRampToValueAtTime(bassFreq, when + (withKick ? 0.052 : 0.03));

    subGain.gain.setValueAtTime(0.001, when);
    subGain.gain.linearRampToValueAtTime(0.52, when + 0.006);
    subGain.gain.setValueAtTime(0.45, when + Math.min(dur * 0.45, 0.14));
    subGain.gain.exponentialRampToValueAtTime(0.001, when + dur);

    subOsc.connect(subGain);
    subGain.connect(satBus);
    subOsc.start(when);
    subOsc.stop(when + dur + 0.02);

    // Upper harmonic growl so 808 hits on laptop/phone speakers too
    const harmOsc = track(ctx.createOscillator());
    const harmFilter = ctx.createBiquadFilter();
    const harmGain = ctx.createGain();
    harmOsc.type = 'triangle';
    harmOsc.frequency.setValueAtTime(bassFreq * 2, when);
    harmFilter.type = 'lowpass';
    harmFilter.frequency.setValueAtTime(420, when);
    harmFilter.frequency.exponentialRampToValueAtTime(160, when + dur);
    harmGain.gain.setValueAtTime(0.001, when);
    harmGain.gain.linearRampToValueAtTime(0.2, when + 0.008);
    harmGain.gain.exponentialRampToValueAtTime(0.001, when + dur * 0.88);

    harmOsc.connect(harmFilter);
    harmFilter.connect(harmGain);
    harmGain.connect(satBus);
    harmOsc.start(when);
    harmOsc.stop(when + dur + 0.02);

    if (withKick) {
      const click = track(ctx.createBufferSource());
      click.buffer = getNoiseBuffer(ctx);
      const clickHp = ctx.createBiquadFilter();
      clickHp.type = 'bandpass';
      clickHp.frequency.setValueAtTime(2200, when);
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.22, when);
      clickGain.gain.exponentialRampToValueAtTime(0.001, when + 0.024);
      click.connect(clickHp);
      clickHp.connect(clickGain);
      clickGain.connect(master);
      click.start(when);
      click.stop(when + 0.03);
    }
  };

  // Helper: Signature Memphis Phonk Cowbell / Synth Lead
  const triggerCowbell = (when: number, freq: number, dur = 0.24, accent = 1) => {
    const osc1 = track(ctx.createOscillator());
    const osc2 = track(ctx.createOscillator());
    osc1.type = 'square';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq * 1.4835, when);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq * 1.75, when);
    bp.Q.setValueAtTime(2.0, when);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, when);
    env.gain.linearRampToValueAtTime(0.26 * accent, when + 0.004);
    env.gain.exponentialRampToValueAtTime(0.001, when + dur);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(env);
    env.connect(satBus);
    env.connect(delayNode);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + dur + 0.02);
    osc2.stop(when + dur + 0.02);

    // Bright octave shimmer synth doubling the hook
    const lead = track(ctx.createOscillator());
    const leadGain = ctx.createGain();
    lead.type = 'sawtooth';
    lead.frequency.setValueAtTime(freq * 0.5, when);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, when);
    lp.frequency.exponentialRampToValueAtTime(750, when + dur);
    leadGain.gain.setValueAtTime(0.001, when);
    leadGain.gain.linearRampToValueAtTime(0.08 * accent, when + 0.006);
    leadGain.gain.exponentialRampToValueAtTime(0.001, when + dur);
    lead.connect(lp);
    lp.connect(leadGain);
    leadGain.connect(master);
    lead.start(when);
    lead.stop(when + dur + 0.02);
  };

  // Helper: Crispy Snare + Clap
  const triggerSnareClap = (when: number, gainScale = 1) => {
    const body = track(ctx.createOscillator());
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(215, when);
    body.frequency.exponentialRampToValueAtTime(112, when + 0.09);
    bodyGain.gain.setValueAtTime(0.24 * gainScale, when);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, when + 0.11);
    body.connect(bodyGain);
    bodyGain.connect(master);
    body.start(when);
    body.stop(when + 0.12);

    // Layered double-snap clap noise
    for (let burstIdx = 0; burstIdx < 2; burstIdx++) {
      const t = when + burstIdx * 0.012;
      const noise = track(ctx.createBufferSource());
      noise.buffer = getLongNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(burstIdx === 0 ? 1900 : 2500, t);
      hp.Q.setValueAtTime(0.85, t);
      const nGain = ctx.createGain();
      const tail = burstIdx === 0 ? 0.09 : 0.19;
      nGain.gain.setValueAtTime(0.001, t);
      nGain.gain.linearRampToValueAtTime(0.28 * gainScale, t + 0.003);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + tail);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(master);
      noise.start(t);
      noise.stop(t + tail + 0.02);
    }
  };

  // Helper: Crisp Trap Hi-Hat
  const triggerHat = (when: number, level = 0.11, decay = 0.038) => {
    const hat = track(ctx.createBufferSource());
    hat.buffer = getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7800, when);
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(level, when);
    hGain.gain.exponentialRampToValueAtTime(0.001, when + decay);
    hat.connect(hp);
    hp.connect(hGain);
    hGain.connect(master);
    hat.start(when);
    hat.stop(when + decay + 0.01);
  };

  // Helper: Impact Crash Cymbal
  const triggerCrash = (when: number) => {
    const crash = track(ctx.createBufferSource());
    crash.buffer = getLongNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4200, when);
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.001, when);
    cGain.gain.linearRampToValueAtTime(0.24, when + 0.012);
    cGain.gain.exponentialRampToValueAtTime(0.001, when + 0.85);
    crash.connect(hp);
    hp.connect(cGain);
    cGain.connect(master);
    crash.start(when);
    crash.stop(when + 0.88);
  };

  // Helper: Wide Epic Reese/Brass Chord Stab
  const triggerBrassChord = (when: number, freqs: number[], dur: number) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, when);
    filter.frequency.exponentialRampToValueAtTime(1650, when + 0.09);
    filter.frequency.exponentialRampToValueAtTime(520, when + dur);
    filter.Q.setValueAtTime(1.4, when);

    const chordGain = ctx.createGain();
    // Sidechain duck right on beat start, blooming quickly
    chordGain.gain.setValueAtTime(0.015, when);
    chordGain.gain.linearRampToValueAtTime(0.11, when + 0.14);
    chordGain.gain.setValueAtTime(0.10, when + dur * 0.72);
    chordGain.gain.exponentialRampToValueAtTime(0.001, when + dur);

    filter.connect(chordGain);
    chordGain.connect(master);

    for (const f of freqs) {
      for (const detune of [-7, 7]) {
        const osc = track(ctx.createOscillator());
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, when);
        osc.detune.setValueAtTime(detune, when);
        osc.connect(filter);
        osc.start(when);
        osc.stop(when + dur + 0.02);
      }
    }
  };

  // 0. Pre-Drop Tension Buildup (0.00s -> 0.80s, followed by 50ms silence breath before Drop)
  const riserNoise = track(ctx.createBufferSource());
  riserNoise.buffer = getLongNoiseBuffer(ctx);
  const riserFilter = ctx.createBiquadFilter();
  riserFilter.type = 'bandpass';
  riserFilter.Q.setValueAtTime(2.6, startTime);
  riserFilter.frequency.setValueAtTime(280, startTime);
  riserFilter.frequency.exponentialRampToValueAtTime(3400, dropTime - 0.055);
  const riserGain = ctx.createGain();
  riserGain.gain.setValueAtTime(0.01, startTime);
  riserGain.gain.exponentialRampToValueAtTime(0.24, dropTime - 0.06);
  riserGain.gain.linearRampToValueAtTime(0.0001, dropTime - 0.03);
  riserNoise.connect(riserFilter);
  riserFilter.connect(riserGain);
  riserGain.connect(master);
  riserNoise.start(startTime);
  riserNoise.stop(dropTime - 0.02);

  const riserPitch = track(ctx.createOscillator());
  const riserPitchGain = ctx.createGain();
  riserPitch.type = 'sawtooth';
  riserPitch.frequency.setValueAtTime(73.42, startTime);
  riserPitch.frequency.exponentialRampToValueAtTime(293.66, dropTime - 0.055);
  const riserLp = ctx.createBiquadFilter();
  riserLp.type = 'lowpass';
  riserLp.frequency.setValueAtTime(420, startTime);
  riserLp.frequency.exponentialRampToValueAtTime(1900, dropTime - 0.055);
  riserPitchGain.gain.setValueAtTime(0.02, startTime);
  riserPitchGain.gain.linearRampToValueAtTime(0.14, dropTime - 0.06);
  riserPitchGain.gain.linearRampToValueAtTime(0.0001, dropTime - 0.03);
  riserPitch.connect(riserLp);
  riserLp.connect(riserPitchGain);
  riserPitchGain.connect(master);
  riserPitch.start(startTime);
  riserPitch.stop(dropTime - 0.02);

  // Accelerating trap snare buildup
  const buildupSnares = [0, 2, 4, 5, 6, 6.5, 7, 7.25, 7.5];
  buildupSnares.forEach((s, idx) => {
    const scale = 0.32 + (idx / buildupSnares.length) * 0.58;
    triggerSnareClap(startTime + s * step, scale);
  });

  // 1. Epic Sidechained Chord Progression (4 Bars: Dm -> Bb -> Gm -> A, repeated with higher intensity)
  const chords: Array<{ stepIdx: number; freqs: number[]; stepsDur: number }> = [
    { stepIdx: 0, freqs: [146.83, 220.0, 293.66, 349.23], stepsDur: 8 },
    { stepIdx: 8, freqs: [116.54, 174.61, 233.08, 293.66], stepsDur: 8 },
    { stepIdx: 16, freqs: [98.0, 146.83, 196.0, 233.08], stepsDur: 8 },
    { stepIdx: 24, freqs: [110.0, 164.81, 220.0, 277.18], stepsDur: 8 },
    { stepIdx: 32, freqs: [146.83, 220.0, 293.66, 440.0], stepsDur: 8 },
    { stepIdx: 40, freqs: [116.54, 174.61, 233.08, 349.23], stepsDur: 8 },
    { stepIdx: 48, freqs: [98.0, 146.83, 196.0, 293.66], stepsDur: 8 },
    { stepIdx: 56, freqs: [110.0, 164.81, 220.0, 329.63], stepsDur: 8 },
  ];
  for (const ch of chords) {
    triggerBrassChord(dropTime + ch.stepIdx * step, ch.freqs, ch.stepsDur * step);
  }

  // 2. Crashes on Drop 1 (Bar 1), Bar 2, Drop 2 (Bar 3), and Bar 4 Climax
  for (const crashStep of [0, 16, 32, 48]) {
    triggerCrash(dropTime + crashStep * step);
  }

  // 3. 808 Bassline & Kick Pattern (Bars 1-4)
  const bassPattern: Array<{ s: number; freq: number; durSteps: number; kick: boolean }> = [
    // Bars 1-2
    { s: 0, freq: 73.42, durSteps: 3, kick: true }, // D2
    { s: 3, freq: 73.42, durSteps: 3, kick: true },
    { s: 6, freq: 87.31, durSteps: 2, kick: false }, // F2 pickup
    { s: 8, freq: 58.27, durSteps: 2.5, kick: true }, // Bb1
    { s: 10, freq: 58.27, durSteps: 3.5, kick: true },
    { s: 14, freq: 65.41, durSteps: 2, kick: false }, // C2
    { s: 16, freq: 49.0, durSteps: 3, kick: true }, // G1
    { s: 19, freq: 49.0, durSteps: 3, kick: true },
    { s: 22, freq: 58.27, durSteps: 2, kick: false }, // Bb1
    { s: 24, freq: 55.0, durSteps: 2.5, kick: true }, // A1
    { s: 26, freq: 55.0, durSteps: 2, kick: true },
    { s: 28, freq: 55.0, durSteps: 2, kick: true },
    { s: 30, freq: 110.0, durSteps: 2.5, kick: true }, // A2 octave punch!
    // Bars 3-4 (Drop 2 double-energy bounce)
    { s: 32, freq: 73.42, durSteps: 2.5, kick: true },
    { s: 35, freq: 73.42, durSteps: 2.5, kick: true },
    { s: 38, freq: 146.83, durSteps: 2, kick: false }, // D3 octave glide!
    { s: 40, freq: 58.27, durSteps: 2.5, kick: true },
    { s: 42, freq: 58.27, durSteps: 2, kick: true },
    { s: 44, freq: 116.54, durSteps: 2, kick: true }, // Bb2
    { s: 46, freq: 65.41, durSteps: 2, kick: false },
    { s: 48, freq: 49.0, durSteps: 2.5, kick: true },
    { s: 51, freq: 49.0, durSteps: 2.5, kick: true },
    { s: 54, freq: 98.0, durSteps: 2, kick: false },
    { s: 56, freq: 55.0, durSteps: 2, kick: true },
    { s: 58, freq: 55.0, durSteps: 2, kick: true },
    { s: 60, freq: 55.0, durSteps: 2, kick: true },
    { s: 62, freq: 110.0, durSteps: 3, kick: true },
  ];
  for (const b of bassPattern) {
    trigger808(dropTime + b.s * step, b.freq, b.durSteps * step, b.kick);
  }

  // 4. Snare / Clap Backbeats across 4 bars + fill hits
  for (const s of [4, 12, 20, 28, 36, 44, 52, 60]) {
    triggerSnareClap(dropTime + s * step, 1);
  }
  triggerSnareClap(dropTime + 30.5 * step, 0.72);
  triggerSnareClap(dropTime + 62 * step, 0.8);
  triggerSnareClap(dropTime + 63 * step, 0.9);

  // 5. Rolling Trap Hi-Hats across all 4 bars (with 32nd-note trap rolls!)
  for (let s = 0; s < totalSteps; s += 2) {
    triggerHat(dropTime + s * step, s % 4 === 0 ? 0.12 : 0.085, 0.038);
  }
  for (const rollStep of [10, 11, 22, 23, 30, 31, 42, 43, 54, 55, 62, 63]) {
    triggerHat(dropTime + rollStep * step, 0.095, 0.025);
    triggerHat(dropTime + (rollStep + 0.5) * step, 0.075, 0.022);
  }

  // 6. Signature Memphis Phonk Cowbell Hook (Bars 1-2 Main + Bars 3-4 High-Energy Octave Variation)
  const hook: Array<{ s: number; freq: number; dur: number; accent?: number }> = [
    // Bar 1
    { s: 0, freq: 587.33, dur: 0.22, accent: 1.05 }, // D5
    { s: 2, freq: 587.33, dur: 0.16, accent: 0.85 }, // D5
    { s: 3, freq: 698.46, dur: 0.28, accent: 1.05 }, // F5
    { s: 6, freq: 880.0, dur: 0.24, accent: 1.1 },   // A5
    { s: 8, freq: 783.99, dur: 0.22, accent: 1.0 },  // G5
    { s: 10, freq: 698.46, dur: 0.22, accent: 0.95 }, // F5
    { s: 12, freq: 659.25, dur: 0.22, accent: 1.0 }, // E5
    { s: 14, freq: 698.46, dur: 0.22, accent: 0.95 }, // F5
    // Bar 2
    { s: 16, freq: 587.33, dur: 0.22, accent: 1.1 }, // D5
    { s: 18, freq: 587.33, dur: 0.16, accent: 0.9 }, // D5
    { s: 19, freq: 698.46, dur: 0.28, accent: 1.08 }, // F5
    { s: 22, freq: 880.0, dur: 0.24, accent: 1.12 }, // A5
    { s: 24, freq: 932.33, dur: 0.24, accent: 1.15 }, // Bb5
    { s: 26, freq: 880.0, dur: 0.22, accent: 1.05 }, // A5
    { s: 28, freq: 783.99, dur: 0.18, accent: 1.0 }, // G5
    { s: 29, freq: 698.46, dur: 0.18, accent: 0.95 }, // F5
    { s: 30, freq: 659.25, dur: 0.18, accent: 1.0 }, // E5
    { s: 31, freq: 554.37, dur: 0.34, accent: 1.15 }, // C#5
    // Bar 3 (Drop 2 Escalation — octave jumps!)
    { s: 32, freq: 1174.66, dur: 0.24, accent: 1.15 }, // D6
    { s: 34, freq: 587.33, dur: 0.16, accent: 0.88 },  // D5
    { s: 35, freq: 1396.91, dur: 0.26, accent: 1.12 }, // F6
    { s: 38, freq: 880.0, dur: 0.24, accent: 1.08 },   // A5
    { s: 40, freq: 1046.5, dur: 0.22, accent: 1.05 },  // C6
    { s: 42, freq: 932.33, dur: 0.22, accent: 1.02 },  // Bb5
    { s: 44, freq: 880.0, dur: 0.22, accent: 1.05 },   // A5
    { s: 46, freq: 783.99, dur: 0.22, accent: 0.98 },  // G5
    // Bar 4 (Grand Finale Riff!)
    { s: 48, freq: 1174.66, dur: 0.22, accent: 1.15 }, // D6
    { s: 50, freq: 1046.5, dur: 0.18, accent: 1.0 },   // C6
    { s: 51, freq: 932.33, dur: 0.26, accent: 1.1 },   // Bb5
    { s: 54, freq: 880.0, dur: 0.24, accent: 1.12 },   // A5
    { s: 56, freq: 932.33, dur: 0.22, accent: 1.15 },  // Bb5
    { s: 58, freq: 1108.73, dur: 0.24, accent: 1.15 }, // C#6
    { s: 60, freq: 1174.66, dur: 0.48, accent: 1.25 }, // D6 final slam!
  ];
  for (const note of hook) {
    triggerCowbell(dropTime + note.s * step, note.freq, note.dur, note.accent ?? 1);
  }
}

function playWoodImpact(
  ctx: AudioContext,
  options: {
    delay?: number;
    baseFreq: number;
    endFreq: number;
    duration: number;
    bodyGain: number;
    noiseFreq: number;
    noiseQ?: number;
    noiseGain: number;
    noiseDuration?: number;
  }
) {
  const {
    delay = 0,
    baseFreq,
    endFreq,
    duration,
    bodyGain,
    noiseFreq,
    noiseQ = 1.6,
    noiseGain,
    noiseDuration = 0.025,
  } = options;

  const now = ctx.currentTime + delay;

  // 1. Resonant wooden body thud
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 28), now + duration);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(bodyGain, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);

  // 2. Crisp contact transient (filtered noise)
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(noiseFreq, now);
  filter.Q.setValueAtTime(noiseQ, now);

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.001, now);
  nGain.gain.linearRampToValueAtTime(noiseGain, now + 0.002);
  nGain.gain.exponentialRampToValueAtTime(0.0008, now + noiseDuration);

  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(ctx.destination);
  noise.start(now);
  noise.stop(now + noiseDuration + 0.01);
}

function playTone(
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0
) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 20), now + duration);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export function playChessSound(kind: ChessSoundKind, enabled: boolean) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    switch (kind) {
      case 'select':
        playTone(ctx, 320, 220, 0.025, 'sine', 0.032);
        break;

      case 'move':
        hapticTap();
        playWoodImpact(ctx, {
          baseFreq: 195,
          endFreq: 82,
          duration: 0.068,
          bodyGain: 0.17,
          noiseFreq: 950,
          noiseQ: 1.4,
          noiseGain: 0.11,
          noiseDuration: 0.022,
        });
        break;

      case 'capture':
        hapticImpact(0.45);
        playWoodImpact(ctx, {
          baseFreq: 270,
          endFreq: 68,
          duration: 0.088,
          bodyGain: 0.22,
          noiseFreq: 1650,
          noiseQ: 1.2,
          noiseGain: 0.22,
          noiseDuration: 0.034,
        });
        playTone(ctx, 540, 210, 0.038, 'triangle', 0.09, 0.003);
        break;

      case 'castle':
        hapticTap();
        playWoodImpact(ctx, {
          delay: 0,
          baseFreq: 190,
          endFreq: 84,
          duration: 0.06,
          bodyGain: 0.15,
          noiseFreq: 900,
          noiseGain: 0.1,
          noiseDuration: 0.02,
        });
        playWoodImpact(ctx, {
          delay: 0.085,
          baseFreq: 225,
          endFreq: 95,
          duration: 0.068,
          bodyGain: 0.16,
          noiseFreq: 1100,
          noiseGain: 0.11,
          noiseDuration: 0.022,
        });
        break;

      case 'check':
        hapticDouble();
        playWoodImpact(ctx, {
          baseFreq: 215,
          endFreq: 85,
          duration: 0.072,
          bodyGain: 0.16,
          noiseFreq: 1200,
          noiseGain: 0.12,
          noiseDuration: 0.024,
        });
        playTone(ctx, 587.33, 587.33, 0.14, 'sine', 0.09, 0.01);
        playTone(ctx, 880, 880, 0.16, 'sine', 0.055, 0.02);
        break;

      case 'promote':
        hapticDouble();
        playWoodImpact(ctx, {
          baseFreq: 210,
          endFreq: 92,
          duration: 0.065,
          bodyGain: 0.15,
          noiseFreq: 1100,
          noiseGain: 0.1,
          noiseDuration: 0.022,
        });
        playTone(ctx, 523.25, 523.25, 0.1, 'sine', 0.08, 0.01);
        playTone(ctx, 659.25, 659.25, 0.11, 'sine', 0.085, 0.065);
        playTone(ctx, 783.99, 783.99, 0.16, 'sine', 0.09, 0.125);
        break;

      case 'gameover':
        hapticSuccess();
        playTone(ctx, 392.0, 392.0, 0.16, 'sine', 0.09, 0);
        playTone(ctx, 493.88, 493.88, 0.18, 'sine', 0.085, 0.085);
        playTone(ctx, 587.33, 587.33, 0.22, 'sine', 0.09, 0.17);
        playTone(ctx, 783.99, 783.99, 0.34, 'sine', 0.095, 0.25);
        break;

      case 'draw':
        playTone(ctx, 440.0, 440.0, 0.16, 'sine', 0.085, 0);
        playTone(ctx, 523.25, 523.25, 0.24, 'sine', 0.075, 0.11);
        break;

      case 'illegal':
        hapticDouble();
        playTone(ctx, 145, 95, 0.07, 'triangle', 0.08, 0);
        playTone(ctx, 120, 82, 0.08, 'triangle', 0.065, 0.065);
        break;

      case 'explosion': {
        hapticImpact(1);
        playTone(ctx, 125, 32, 0.34, 'sawtooth', 0.24, 0);
        playTone(ctx, 88, 26, 0.42, 'sine', 0.28, 0.01);
        const now = ctx.currentTime;
        const burst = ctx.createBufferSource();
        burst.buffer = getNoiseBuffer(ctx);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1400, now);
        lp.frequency.exponentialRampToValueAtTime(160, now + 0.3);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.001, now);
        nGain.gain.linearRampToValueAtTime(0.32, now + 0.01);
        nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.32);
        burst.connect(lp);
        lp.connect(nGain);
        nGain.connect(ctx.destination);
        burst.start(now);
        burst.stop(now + 0.33);
        break;
      }

      case 'rookSacrifice':
        playRookSacrificeClip();
        playPhonkEditMusic(ctx, { duckForVoice: true });
        break;

      case 'brilliantEdit':
        playPhonkEditMusic(ctx);
        break;
    }
  } catch {
    // Ignore audio errors when browser blocks autoplay before gesture
  }
}
