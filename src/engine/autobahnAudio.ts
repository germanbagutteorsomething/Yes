import {
  AUTOBAHN_RADIO_STATIONS,
  type AutobahnCarSpec,
  type AutobahnRadioStationId,
} from '../types/autobahn';
import { hapticImpact } from '../utils/haptics';

class AutobahnAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxEnabled = true;

  // Engine nodes
  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;

  // Wind/road noise
  private roadGain: GainNode | null = null;
  private roadFilter: BiquadFilterNode | null = null;
  private crashNoiseBuf: AudioBuffer | null = null;

  // Emergency siren (German Martinshorn)
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenTimer = 0;
  private sirenHigh = false;

  // Dedicated high-output Radio Bus with limiter/compressor for punchy loud audio without clipping
  private radioGain: GainNode | null = null;
  private radioFilter: BiquadFilterNode | null = null;
  private radioComp: DynamicsCompressorNode | null = null;
  private radioVolume = 0.75;
  private radioStation: AutobahnRadioStationId = 'berlin-house';
  private radioInterval: number | null = null;
  private radioStep = 0;
  private engineVoice: AutobahnCarSpec['engineVoice'] = 'i4';

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.78 : 0, this.ctx.currentTime, 0.05);
    }
    this.syncRadioGain();
  }

  public setRadioVolume(vol: number): void {
    this.radioVolume = Math.max(0, Math.min(1, vol));
    this.syncRadioGain();
  }

  public getRadioVolume(): number {
    return this.radioVolume;
  }

  private syncRadioGain(): void {
    if (!this.radioGain || !this.ctx) return;
    // Much stronger radio output curve (loud and clear above engine & wind!)
    const target = this.radioStation === 'off' ? 0 : Math.pow(this.radioVolume, 0.85) * 1.18;
    this.radioGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  public setEngineVoice(voice: AutobahnCarSpec['engineVoice']): void {
    this.engineVoice = voice;
    if (this.engOsc1 && this.engOsc2) {
      if (voice === 'tdi') {
        this.engOsc1.type = 'sawtooth';
        this.engOsc2.type = 'square';
      } else if (voice === 'flat6' || voice === 'v10') {
        this.engOsc1.type = 'sawtooth';
        this.engOsc2.type = 'sawtooth';
      } else {
        this.engOsc1.type = 'sawtooth';
        this.engOsc2.type = 'triangle';
      }
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.sfxEnabled ? 0.78 : 0;
      this.masterGain.connect(this.ctx.destination);

      // Engine sound (balanced so radio pops clearly!)
      this.engOsc1 = this.ctx.createOscillator();
      this.engOsc2 = this.ctx.createOscillator();
      this.engFilter = this.ctx.createBiquadFilter();
      this.engGain = this.ctx.createGain();

      this.engOsc1.type = 'sawtooth';
      this.engOsc2.type = 'triangle';
      this.engOsc1.frequency.value = 60;
      this.engOsc2.frequency.value = 120;
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 340;
      this.engFilter.Q.value = 2.1;
      this.engGain.gain.value = 0;

      this.engOsc1.connect(this.engFilter);
      this.engOsc2.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.masterGain);
      this.engOsc1.start();
      this.engOsc2.start();
      this.setEngineVoice(this.engineVoice);

      // Road & wind noise buffer (reused for crash crunch bursts with zero GC overhead!)
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      this.crashNoiseBuf = noiseBuf;
      const noiseSrc = this.ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      this.roadFilter = this.ctx.createBiquadFilter();
      this.roadFilter.type = 'bandpass';
      this.roadFilter.frequency.value = 380;
      this.roadFilter.Q.value = 0.7;

      this.roadGain = this.ctx.createGain();
      this.roadGain.gain.value = 0;
      noiseSrc.connect(this.roadFilter);
      this.roadFilter.connect(this.roadGain);
      this.roadGain.connect(this.masterGain);
      noiseSrc.start();

      // Siren oscillator (German Martinshorn)
      this.sirenOsc = this.ctx.createOscillator();
      const sirenFilter = this.ctx.createBiquadFilter();
      sirenFilter.type = 'bandpass';
      sirenFilter.frequency.value = 880;
      sirenFilter.Q.value = 1.6;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.type = 'sawtooth';
      this.sirenOsc.frequency.value = 440;
      this.sirenOsc.connect(sirenFilter);
      sirenFilter.connect(this.sirenGain);
      this.sirenGain.connect(this.masterGain);
      this.sirenOsc.start();

      // Dedicated loud car-stereo Radio Bus: shared filter -> compressor limiter -> gain -> speakers
      // (Independent from engine SFX mute so muting road noise keeps your radio blasting!)
      this.radioFilter = this.ctx.createBiquadFilter();
      this.radioFilter.type = 'lowpass';
      this.radioFilter.frequency.value = 3600;
      this.radioFilter.Q.value = 0.8;

      this.radioComp = this.ctx.createDynamicsCompressor();
      this.radioComp.threshold.value = -16;
      this.radioComp.knee.value = 14;
      this.radioComp.ratio.value = 6;
      this.radioComp.attack.value = 0.004;
      this.radioComp.release.value = 0.14;

      this.radioGain = this.ctx.createGain();
      this.radioGain.gain.value = 0;
      this.radioFilter.connect(this.radioComp);
      this.radioComp.connect(this.radioGain);
      this.radioGain.connect(this.ctx.destination);
      this.syncRadioGain();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.startRadioLoop();
  }

  public updateTelemetry(params: {
    rpm: number;
    redline: number;
    throttle: number;
    speedKmh: number;
    active: boolean;
    emergencyProximity: number; // 0..1
    playerSirenActive?: boolean;
    playerPursuitYelp?: boolean;
    dt: number;
  }): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const rpmNorm = Math.max(0, Math.min(1.15, params.rpm / Math.max(1000, params.redline)));

    if (this.engOsc1 && this.engOsc2 && this.engFilter && this.engGain) {
      const mult =
        this.engineVoice === 'v10'
          ? 2.2
          : this.engineVoice === 'flat6'
            ? 1.75
            : this.engineVoice === 'i6'
              ? 1.38
              : this.engineVoice === 'tdi'
                ? 0.85
                : 1.08;
      const baseHz = (42 + rpmNorm * 148) * mult;
      const harmonic = this.engineVoice === 'v10' ? 1.5 : this.engineVoice === 'flat6' ? 1.33 : 2.0;
      this.engOsc1.frequency.setTargetAtTime(baseHz, now, 0.035);
      this.engOsc2.frequency.setTargetAtTime(baseHz * harmonic, now, 0.035);
      this.engFilter.frequency.setTargetAtTime(
        210 + rpmNorm * 1050 + params.throttle * 380,
        now,
        0.045
      );
      // Kept warm & subtle below radio volume
      this.engGain.gain.setTargetAtTime(
        params.active ? 0.038 + params.throttle * 0.048 + rpmNorm * 0.025 : 0,
        now,
        0.055
      );
    }

    if (this.roadGain && this.roadFilter) {
      const spdNorm = Math.min(1, Math.max(0, params.speedKmh / 260));
      this.roadFilter.frequency.setTargetAtTime(240 + spdNorm * 820, now, 0.08);
      this.roadGain.gain.setTargetAtTime(
        params.active ? spdNorm * spdNorm * 0.09 : 0,
        now,
        0.08
      );
    }

    if (this.sirenOsc && this.sirenGain) {
      const playerSiren = Boolean(params.active && params.playerSirenActive);
      const prox = params.active ? params.emergencyProximity : 0;
      if (playerSiren || prox > 0.03) {
        this.sirenTimer += params.dt;
        const interval = playerSiren && params.playerPursuitYelp ? 0.19 : 0.42;
        if (this.sirenTimer >= interval) {
          this.sirenTimer = 0;
          this.sirenHigh = !this.sirenHigh;
          const hiHz = playerSiren && params.playerPursuitYelp ? 698.5 : 587.3;
          const loHz = playerSiren && params.playerPursuitYelp ? 493.9 : 440;
          this.sirenOsc.frequency.setTargetAtTime(this.sirenHigh ? hiHz : loHz, now, 0.015);
        }
        const gainVal = playerSiren ? 0.105 : prox * 0.095;
        this.sirenGain.gain.setTargetAtTime(gainVal, now, 0.045);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  public setRadioStation(station: AutobahnRadioStationId): void {
    this.radioStation = station;
    this.radioStep = 0;
    this.syncRadioGain();
    this.startRadioLoop();
  }

  private startRadioLoop(): void {
    if (this.radioInterval !== null) {
      window.clearInterval(this.radioInterval);
      this.radioInterval = null;
    }
    if (!this.ctx || this.radioStation === 'off') return;
    const meta = AUTOBAHN_RADIO_STATIONS.find((s) => s.id === this.radioStation);
    if (!meta || meta.bpm <= 0) return;
    if (this.radioFilter) {
      this.radioFilter.frequency.value =
        this.radioStation === 'schwarzwald-lofi'
          ? 2100
          : this.radioStation === 'berlin-house'
            ? 3400
            : 4600;
    }
    const stepMs = Math.round((60 / meta.bpm / 4) * 1000); // 16th notes
    this.radioInterval = window.setInterval(() => {
      this.playRadioStep();
    }, stepMs);
  }

  private playRadioStep(): void {
    if (!this.ctx || !this.radioFilter || this.ctx.state !== 'running') return;
    if (this.radioStation === 'off' || this.radioVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const step = this.radioStep % 16;
    const bar = Math.floor(this.radioStep / 16) % 4;
    this.radioStep++;

    if (this.radioStation === 'berlin-house') {
      // Punchy Berlin club kick on 4/4
      if (step % 4 === 0) this.playKick(now, 148, 0.72);
      // Crisp off-beat hi-hat & clap accent
      if (step % 4 === 2) this.playHat(now, 0.2);
      if (step === 4 || step === 12) this.playHat(now, 0.28);
      // Warm chord stab
      const roots = [130.81, 146.83, 110.0, 123.47];
      if (step === 0 || step === 6 || step === 10) {
        this.playTone(roots[bar] * 2, 'triangle', now, 0.21, 0.24);
        this.playTone(roots[bar] * 2.4, 'sine', now, 0.21, 0.18);
        this.playTone(roots[bar] * 3, 'sine', now, 0.18, 0.11);
      }
      // Fat sub bass groove
      if (step % 2 === 0) {
        this.playTone(roots[bar] * 0.5, 'sawtooth', now, 0.16, 0.28);
      }
    } else if (this.radioStation === 'autobahn-synth') {
      const arp = [
        [110, 164.81, 220, 261.63],
        [87.31, 130.81, 174.61, 220],
        [130.81, 196, 261.63, 329.63],
        [98, 146.83, 196, 246.94],
      ];
      if (step % 4 === 0) this.playKick(now, 138, 0.64);
      if (step === 4 || step === 12) this.playHat(now, 0.26);
      if (step % 2 === 1) this.playHat(now, 0.1);
      const note = arp[bar][step % 4];
      this.playTone(note, 'sawtooth', now, 0.14, 0.18);
      if (step % 2 === 0) {
        this.playTone(arp[bar][0] * 0.5, 'triangle', now, 0.18, 0.28);
      }
    } else if (this.radioStation === 'schwarzwald-lofi') {
      const chords = [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 349.23],
        [196.0, 246.94, 293.66, 392.0],
      ];
      if (step === 0 || step === 10) this.playKick(now, 108, 0.52);
      if (step === 4 || step === 12) this.playHat(now, 0.18);
      if (step === 0) {
        for (const f of chords[bar]) {
          this.playTone(f, 'triangle', now, 1.05, 0.13);
        }
        this.playTone(chords[bar][0] * 0.5, 'sine', now, 0.9, 0.26);
      }
    } else if (this.radioStation === 'munich-rock') {
      const riff = [110, 110, 130.81, 146.83];
      if (step === 0 || step === 8 || step === 10) this.playKick(now, 152, 0.68);
      if (step === 4 || step === 12) this.playHat(now, 0.3);
      if (step % 2 === 0) {
        this.playTone(riff[bar], 'sawtooth', now, 0.12, 0.22);
        this.playTone(riff[bar] * 1.5, 'square', now, 0.1, 0.12);
      }
    }
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    t: number,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.radioFilter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playKick(t: number, startHz: number, vol: number): void {
    if (!this.ctx || !this.radioGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain);
    gain.connect(this.radioGain);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  private playHat(t: number, vol: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(5200 + Math.random() * 1400, t);
    gain.gain.setValueAtTime(vol * 0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(gain);
    gain.connect(this.radioFilter);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  public playShift(kind: 'up' | 'down' | 'kickdown' = 'up'): void {
    if (!this.ctx || !this.masterGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    if (kind === 'down' || kind === 'kickdown') {
      // Sporty rev-match blip + mechanical thunk
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(kind === 'kickdown' ? 210 : 185, now);
      osc.frequency.exponentialRampToValueAtTime(295, now + 0.055);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);
    } else {
      // Crisp DCT/PDK upshift thump + quick exhaust bark
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(185, now);
      osc.frequency.exponentialRampToValueAtTime(76, now + 0.075);
      gain.gain.setValueAtTime(0.19, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  }

  public playBlinker(on: boolean): void {
    if (!this.ctx || !this.masterGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 920 : 680, now);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playHorn(): void {
    if (!this.ctx || !this.masterGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    [392, 493.88].forEach((f) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      const filt = this.ctx!.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 1150;
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.32);
    });
  }

  public playCrash(intensity = 0.7): void {
    if (!this.sfxEnabled) return;
    const mag = Math.max(0.18, Math.min(1.0, intensity));
    hapticImpact(mag);
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1. Sub-bass body thud
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(110 + mag * 38, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.18 + mag * 0.18);
    subGain.gain.setValueAtTime(0.14 + mag * 0.24, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22 + mag * 0.2);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.25 + mag * 0.2);

    // 2. Metallic crunch & screeching sheet metal burst
    if (this.crashNoiseBuf) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.crashNoiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(680 + mag * 620, now);
      filt.frequency.exponentialRampToValueAtTime(240, now + 0.22 + mag * 0.22);
      filt.Q.value = 1.4;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.12 + mag * 0.26, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2 + mag * 0.28);
      nSrc.connect(filt);
      filt.connect(nGain);
      nGain.connect(this.masterGain);
      nSrc.start(now, Math.random() * 1.2, 0.25 + mag * 0.28);
    }
  }

  public playCash(): void {
    if (!this.ctx || !this.masterGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playCameraFlash(): void {
    if (!this.ctx || !this.masterGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public dispose(): void {
    if (this.radioInterval !== null) {
      window.clearInterval(this.radioInterval);
      this.radioInterval = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const autobahnAudio = new AutobahnAudioEngine();
