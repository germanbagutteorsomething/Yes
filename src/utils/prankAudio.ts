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
