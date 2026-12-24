import type { PrankEffectId } from '../types/prankFx';

function createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

/**
 * Cinema-style horror jumpscare impact: massive sub-bass drop +
 * overdriven dissonant tritone screech + razor filtered noise burst.
 */
function triggerHorrorImpact(
  ctx: AudioContext,
  dest: AudioNode,
  now: number,
  options?: { delay?: number; intensity?: number; duration?: number }
): void {
  const start = now + (options?.delay ?? 0);
  const intensity = options?.intensity ?? 1;
  const duration = options?.duration ?? 2.1;

  // 1. Sub-bass chest-slam drop (135Hz -> 24Hz)
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(138, start);
  sub.frequency.exponentialRampToValueAtTime(24, start + 0.55);
  subGain.gain.setValueAtTime(0.01, start);
  subGain.gain.linearRampToValueAtTime(0.95 * intensity, start + 0.015);
  subGain.gain.exponentialRampToValueAtTime(0.001, start + Math.min(duration, 1.4));
  sub.connect(subGain);
  subGain.connect(dest);
  sub.start(start);
  sub.stop(start + Math.min(duration, 1.45));

  // 2. Overdriven dissonant tritone brass/metal shriek cluster
  const shaper = ctx.createWaveShaper();
  shaper.curve = createDistortionCurve(85);
  shaper.oversample = '2x';
  const clusterGain = ctx.createGain();
  clusterGain.gain.setValueAtTime(0.001, start);
  clusterGain.gain.linearRampToValueAtTime(0.42 * intensity, start + 0.02);
  clusterGain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  shaper.connect(clusterGain);
  clusterGain.connect(dest);

  // Dissonant minor 2nd + tritone frequencies create instant visceral dread
  [415.3, 440, 587.33, 830.61].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(freq * 1.15, start);
    osc.frequency.exponentialRampToValueAtTime(freq * (idx % 2 === 0 ? 1.38 : 0.72), start + 0.18);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.52, start + duration);
    osc.connect(shaper);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  });

  // 3. Razor metallic hiss burst
  const burst = ctx.createBufferSource();
  burst.buffer = createNoiseBuffer(ctx, Math.min(duration, 1.3));
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.setValueAtTime(2900, start);
  hp.frequency.exponentialRampToValueAtTime(900, start + Math.min(duration, 1.2));
  hp.Q.setValueAtTime(2.4, start);
  const bg = ctx.createGain();
  bg.gain.setValueAtTime(0.68 * intensity, start);
  bg.gain.exponentialRampToValueAtTime(0.001, start + Math.min(duration, 1.25));
  burst.connect(hp);
  hp.connect(bg);
  bg.connect(dest);
  burst.start(start);
  burst.stop(start + Math.min(duration, 1.3));
}

const JUMPSCARE_AUDIO_IDS = new Set<PrankEffectId>([
  'skull_666',
  'shadow_eyes',
  'phantom_clown',
  'blood_ghost',
  'weeping_doll',
  'checkmate_reaper',
  'watcher_eyes',
  'demon_static',
  'spider_swarm',
  'cracked_glass',
  'siren_lockdown',
]);

export function playPrankEffectAudio(effectId: PrankEffectId): () => void {
  if (typeof window === 'undefined') return () => {};
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof window.AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    // Master limiter keeps horror layers punchy and loud without harsh digital clipping
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-6, now);
    limiter.knee.setValueAtTime(8, now);
    limiter.ratio.setValueAtTime(10, now);
    limiter.attack.setValueAtTime(0.002, now);
    limiter.release.setValueAtTime(0.18, now);
    limiter.connect(ctx.destination);

    // Layer intense horror slam onto every jumpscare effect
    if (JUMPSCARE_AUDIO_IDS.has(effectId)) {
      const impactDelay =
        effectId === 'weeping_doll'
          ? 0.58
          : effectId === 'phantom_clown'
            ? 0.28
            : effectId === 'watcher_eyes'
              ? 0.22
              : 0;
      const impactIntensity =
        effectId === 'cracked_glass' || effectId === 'siren_lockdown' ? 0.72 : 1.05;
      triggerHorrorImpact(ctx, limiter, now, {
        delay: impactDelay,
        intensity: impactIntensity,
        duration: 2.25,
      });
    }

    if (effectId === 'skull_666') {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const biquad = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(1250, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(170, now + 1.8);
      sub.type = 'square';
      sub.frequency.setValueAtTime(92, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 1.2);
      biquad.type = 'bandpass';
      biquad.frequency.setValueAtTime(1400, now);
      biquad.Q.setValueAtTime(4, now);
      gain.gain.setValueAtTime(0.95, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      osc.connect(biquad);
      sub.connect(gain);
      biquad.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      sub.start(now);
      osc.stop(now + 2.2);
      sub.stop(now + 2.2);

      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 1.5);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.75, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 1.5);
      noise.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 1.5);
    } else if (effectId === 'shadow_eyes') {
      // Creepy rising drone then sudden razor screech sting
      const drone = ctx.createOscillator();
      const droneGain = ctx.createGain();
      drone.type = 'sine';
      drone.frequency.setValueAtTime(65, now);
      drone.frequency.linearRampToValueAtTime(110, now + 0.35);
      droneGain.gain.setValueAtTime(0.05, now);
      droneGain.gain.linearRampToValueAtTime(0.7, now + 0.3);
      droneGain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      drone.connect(droneGain);
      droneGain.connect(ctx.destination);
      drone.start(now);
      drone.stop(now + 2.2);

      [980, 1038, 1480].forEach((freq) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.45);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + 1.9);
        g.gain.setValueAtTime(0.001, now);
        g.gain.setValueAtTime(0.28, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + 0.12);
        osc.stop(now + 1.9);
      });
    } else if (effectId === 'phantom_clown') {
      // Warped carnival notes then loud distorted horn screech
      const notes = [523.25, 493.88, 466.16, 622.25];
      notes.forEach((f, idx) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.08);
        g.gain.setValueAtTime(0.32, now + idx * 0.08);
        g.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.08 + 0.12);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.13);
      });

      const horn = ctx.createOscillator();
      const hornGain = ctx.createGain();
      horn.type = 'sawtooth';
      horn.frequency.setValueAtTime(415, now + 0.34);
      horn.frequency.linearRampToValueAtTime(920, now + 0.46);
      horn.frequency.exponentialRampToValueAtTime(195, now + 2.0);
      hornGain.gain.setValueAtTime(0.001, now);
      hornGain.gain.setValueAtTime(0.85, now + 0.34);
      hornGain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
      horn.connect(hornGain);
      hornGain.connect(ctx.destination);
      horn.start(now + 0.34);
      horn.stop(now + 2.0);
    } else if (effectId === 'spider_swarm') {
      // Rapid creepy skittering FM bursts + sharp sting
      for (let i = 0; i < 16; i += 1) {
        const t = now + i * 0.14;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(220 + (i % 5) * 190, t);
        osc.frequency.exponentialRampToValueAtTime(90, t + 0.08);
        g.gain.setValueAtTime(0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 1.8);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2600, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.45, now);
      ng.gain.exponentialRampToValueAtTime(0.01, now + 1.8);
      noise.connect(hp);
      hp.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 1.8);
    } else if (effectId === 'cyber_breach') {
      // Digital glitch chatter
      for (let i = 0; i < 12; i += 1) {
        const t = now + i * 0.11;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i % 2 === 0 ? 'square' : 'sawtooth';
        osc.frequency.setValueAtTime(140 + ((i * 317) % 1600), t);
        g.gain.setValueAtTime(0.32, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.9);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.45, now);
      ng.gain.exponentialRampToValueAtTime(0.01, now + 0.9);
      noise.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.9);
    } else if (effectId === 'fake_bsod') {
      // Harsh double system error buzz
      [0, 0.18].forEach((offset) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, now + offset);
        g.gain.setValueAtTime(0.45, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.16);
      });
    } else if (effectId === 'mirror_flip') {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 1.4);
      lfo.frequency.setValueAtTime(12, now);
      lfoGain.gain.setValueAtTime(95, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      lfo.start(now);
      osc.start(now);
      lfo.stop(now + 1.5);
      osc.stop(now + 1.5);
    } else if (effectId === 'disco_troll') {
      const arp = [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 880, 1046.5, 1318.5];
      arp.forEach((f, idx) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, now + idx * 0.11);
        g.gain.setValueAtTime(0.24, now + idx * 0.11);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.14);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.15);
      });
    } else if (effectId === 'blood_ghost') {
      // Piercing twin banshee wail + cold wind rush
      [880, 932.33, 1760].forEach((freq, idx) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const g = ctx.createGain();
        osc.type = idx === 2 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.25);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 2.3);
        lfo.frequency.setValueAtTime(14 + idx * 3, now);
        lfoGain.gain.setValueAtTime(42, now);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        g.gain.setValueAtTime(0.01, now);
        g.gain.linearRampToValueAtTime(idx === 2 ? 0.34 : 0.28, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
        osc.connect(g);
        g.connect(ctx.destination);
        lfo.start(now);
        osc.start(now);
        lfo.stop(now + 2.35);
        osc.stop(now + 2.35);
      });
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 2.0);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.Q.setValueAtTime(2.5, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.5, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 2.0);
    } else if (effectId === 'cracked_glass') {
      // Heavy impact thud + sharp breaking glass shards
      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(150, now);
      boom.frequency.exponentialRampToValueAtTime(34, now + 0.32);
      boomGain.gain.setValueAtTime(0.95, now);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      boom.connect(boomGain);
      boomGain.connect(ctx.destination);
      boom.start(now);
      boom.stop(now + 0.36);

      const crash = ctx.createBufferSource();
      crash.buffer = createNoiseBuffer(ctx, 1.1);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.85, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      crash.connect(hp);
      hp.connect(cg);
      cg.connect(ctx.destination);
      crash.start(now);
      crash.stop(now + 1.0);

      [2850, 3420, 4180, 2390, 5120, 3110, 4640].forEach((freq, idx) => {
        if (!ctx) return;
        const t = now + 0.03 + idx * 0.055;
        const shard = ctx.createOscillator();
        const sg = ctx.createGain();
        shard.type = 'triangle';
        shard.frequency.setValueAtTime(freq, t);
        shard.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.14);
        sg.gain.setValueAtTime(0.2, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        shard.connect(sg);
        sg.connect(ctx.destination);
        shard.start(t);
        shard.stop(t + 0.17);
      });
    } else if (effectId === 'demon_static') {
      // Harsh VHS white noise roar + sub-bass drop
      const snow = ctx.createBufferSource();
      snow.buffer = createNoiseBuffer(ctx, 2.4);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.7, now);
      ng.gain.exponentialRampToValueAtTime(0.02, now + 2.4);
      snow.connect(ng);
      ng.connect(ctx.destination);
      snow.start(now);
      snow.stop(now + 2.4);

      [110, 116.5, 55].forEach((freq) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 0.58, now + 2.1);
        g.gain.setValueAtTime(0.28, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 2.25);
      });
    } else if (effectId === 'siren_lockdown') {
      // Alternating nuclear emergency klaxon
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'square';
      for (let cycle = 0; cycle < 4; cycle += 1) {
        const t = now + cycle * 0.72;
        osc1.frequency.setValueAtTime(480, t);
        osc1.frequency.linearRampToValueAtTime(980, t + 0.36);
        osc1.frequency.linearRampToValueAtTime(460, t + 0.71);
        osc2.frequency.setValueAtTime(240, t);
        osc2.frequency.linearRampToValueAtTime(490, t + 0.36);
        osc2.frequency.linearRampToValueAtTime(230, t + 0.71);
      }
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.95);
      osc1.connect(g);
      osc2.connect(g);
      g.connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 3.0);
      osc2.stop(now + 3.0);
    } else if (effectId === 'watcher_eyes') {
      // Slow frantic heartbeat thumps + eerie whisper hiss
      [0, 0.24, 0.76, 1.0, 1.5, 1.72, 2.15].forEach((offset, idx) => {
        if (!ctx) return;
        const t = now + offset;
        const beat = ctx.createOscillator();
        const bg = ctx.createGain();
        beat.type = 'sine';
        beat.frequency.setValueAtTime(idx % 2 === 0 ? 78 : 62, t);
        beat.frequency.exponentialRampToValueAtTime(30, t + 0.2);
        bg.gain.setValueAtTime(0.85, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        beat.connect(bg);
        bg.connect(ctx.destination);
        beat.start(t);
        beat.stop(t + 0.23);
      });
      const hiss = ctx.createBufferSource();
      hiss.buffer = createNoiseBuffer(ctx, 2.5);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(3400, now);
      hp.Q.setValueAtTime(5, now);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.04, now);
      hg.gain.linearRampToValueAtTime(0.45, now + 1.0);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
      hiss.connect(hp);
      hp.connect(hg);
      hg.connect(ctx.destination);
      hiss.start(now);
      hiss.stop(now + 2.5);
    } else if (effectId === 'weeping_doll') {
      // Detuned creepy music box followed by sharp dissonant shriek
      const box = [659.25, 622.25, 587.33, 554.37, 493.88];
      box.forEach((f, idx) => {
        if (!ctx) return;
        const t = now + idx * 0.14;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * (idx % 2 === 1 ? 0.96 : 1.02), t);
        g.gain.setValueAtTime(0.32, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
      [1318, 1396, 1975].forEach((freq) => {
        if (!ctx) return;
        const t = now + 0.72;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.62, t + 1.7);
        g.gain.setValueAtTime(0.001, now);
        g.gain.setValueAtTime(0.34, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 1.7);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 1.75);
      });
    } else if (effectId === 'checkmate_reaper') {
      // Heavy church bell toll + metallic scythe screech
      [130.81, 196.0, 261.63, 311.13].forEach((freq, idx) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(idx === 0 ? 0.65 : 0.28, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 2.65);
      });
      const slash = ctx.createOscillator();
      const sg = ctx.createGain();
      slash.type = 'sawtooth';
      slash.frequency.setValueAtTime(2400, now + 0.28);
      slash.frequency.exponentialRampToValueAtTime(240, now + 0.95);
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.setValueAtTime(0.38, now + 0.28);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      slash.connect(sg);
      sg.connect(ctx.destination);
      slash.start(now + 0.28);
      slash.stop(now + 1.05);
    } else if (effectId === 'fake_battery') {
      // Descending low-power shutdown chimes
      [523.25, 392.0, 261.63].forEach((f, idx) => {
        if (!ctx) return;
        const t = now + idx * 0.22;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.32, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.25);
      });
    } else if (effectId === 'fake_update') {
      // Soft corporate startup chime
      [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
        if (!ctx) return;
        const t = now + idx * 0.16;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.58);
      });
    } else if (effectId === 'fake_wifi') {
      // Classic short offline disconnect blip
      [440, 311.13].forEach((f, idx) => {
        if (!ctx) return;
        const t = now + idx * 0.12;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.3, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
      });
    } else if (effectId === 'fake_chess_ban') {
      // Dramatic gavel thump followed by goofy boing reveal at 2.4s
      const gavel = ctx.createOscillator();
      const gg = ctx.createGain();
      gavel.type = 'sawtooth';
      gavel.frequency.setValueAtTime(160, now);
      gavel.frequency.exponentialRampToValueAtTime(52, now + 0.25);
      gg.gain.setValueAtTime(0.55, now);
      gg.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      gavel.connect(gg);
      gg.connect(ctx.destination);
      gavel.start(now);
      gavel.stop(now + 0.36);

      const boing = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      const bg = ctx.createGain();
      boing.type = 'sine';
      boing.frequency.setValueAtTime(280, now + 2.4);
      boing.frequency.exponentialRampToValueAtTime(620, now + 2.75);
      lfo.frequency.setValueAtTime(18, now + 2.4);
      lfoG.gain.setValueAtTime(55, now + 2.4);
      lfo.connect(lfoG);
      lfoG.connect(boing.frequency);
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.setValueAtTime(0.38, now + 2.4);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 3.05);
      boing.connect(bg);
      bg.connect(ctx.destination);
      lfo.start(now + 2.4);
      boing.start(now + 2.4);
      lfo.stop(now + 3.08);
      boing.stop(now + 3.08);
    } else if (effectId === 'fake_jackpot') {
      // Shiny fanfare then sad trombone slide
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        if (!ctx) return;
        const t = now + idx * 0.1;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.28, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.28);
      });
      const wah = [293.66, 277.18, 261.63, 246.94];
      wah.forEach((f, idx) => {
        if (!ctx) return;
        const t = now + 2.3 + idx * 0.32;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        if (idx === 3) {
          osc.frequency.linearRampToValueAtTime(215, t + 0.65);
        }
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + (idx === 3 ? 0.68 : 0.28));
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + (idx === 3 ? 0.72 : 0.3));
      });
    } else if (effectId === 'matrix_rain') {
      // Rapid cyberpunk digital blip ticks
      for (let i = 0; i < 18; i += 1) {
        const t = now + i * 0.14;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(260 + ((i * 197) % 980), t);
        g.gain.setValueAtTime(0.16, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.09);
      }
    } else if (effectId === 'rick_wave') {
      // Upbeat original 80s synthwave bounce riff
      const riff = [392, 440, 523.25, 440, 659.25, 659.25, 587.33, 392, 440, 523.25, 440, 587.33, 587.33, 523.25];
      riff.forEach((f, idx) => {
        if (!ctx) return;
        const t = now + idx * 0.17;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
      });
    } else if (effectId === 'duck_invasion') {
      // Chaotic rubber duck squeaky quacks
      for (let i = 0; i < 8; i += 1) {
        const t = now + i * 0.34;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(880 + (i % 3) * 180, t);
        bp.Q.setValueAtTime(4, t);
        osc.frequency.setValueAtTime(420 + (i % 2) * 110, t);
        osc.frequency.exponentialRampToValueAtTime(220, t + 0.16);
        g.gain.setValueAtTime(0.42, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      }
    } else if (effectId === 'mosquito_buzz') {
      // Modulated annoying mosquito wing buzz
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(590, now);
      lfo.frequency.setValueAtTime(3.2, now);
      lfoG.gain.setValueAtTime(95, now);
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.Q.setValueAtTime(3.5, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.6);
      g.gain.linearRampToValueAtTime(0.1, now + 1.4);
      g.gain.linearRampToValueAtTime(0.32, now + 2.2);
      g.gain.linearRampToValueAtTime(0.08, now + 3.0);
      g.gain.linearRampToValueAtTime(0.3, now + 3.6);
      g.gain.exponentialRampToValueAtTime(0.001, now + 4.3);
      osc.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      lfo.start(now);
      osc.start(now);
      lfo.stop(now + 4.35);
      osc.stop(now + 4.35);
    }
  } catch {
    // Ignore autoplay restrictions cleanly
  }

  return () => {
    if (ctx) {
      const ref = ctx;
      ctx = null;
      void ref.close().catch(() => {});
    }
  };
}
