import {
  AUTOBAHN_RADIO_STATIONS,
  type AutobahnCarSpec,
  type AutobahnRadioStationId,
} from '../types/autobahn';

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

  // Emergency siren (German Martinshorn)
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenTimer = 0;
  private sirenHigh = false;

  // Radio synth
  private radioGain: GainNode | null = null;
  private radioVolume = 0.35;
  private radioStation: AutobahnRadioStationId = 'berlin-house';
  private radioInterval: number | null = null;
  private radioStep = 0;
  private engineVoice: AutobahnCarSpec['engineVoice'] = 'i4';

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.85 : 0, this.ctx.currentTime, 0.05);
    }
  }

  public setRadioVolume(vol: number): void {
    this.radioVolume = Math.max(0, Math.min(1, vol));
    if (this.radioGain && this.ctx) {
      this.radioGain.gain.setTargetAtTime(this.radioVolume * 0.42, this.ctx.currentTime, 0.06);
    }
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
      this.masterGain.gain.value = this.sfxEnabled ? 0.85 : 0;
      this.masterGain.connect(this.ctx.destination);

      // Engine sound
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
      this.engFilter.Q.value = 2.0;
      this.engGain.gain.value = 0;

      this.engOsc1.connect(this.engFilter);
      this.engOsc2.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.masterGain);
      this.engOsc1.start();
      this.engOsc2.start();
      this.setEngineVoice(this.engineVoice);

      // Road & wind noise buffer
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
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

      // Siren oscillator (Martinshorn)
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

      // Radio bus
      this.radioGain = this.ctx.createGain();
      this.radioGain.gain.value = this.radioVolume * 0.42;
      this.radioGain.connect(this.masterGain);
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
      const baseHz = (42 + rpmNorm * 145) * mult;
      const harmonic = this.engineVoice === 'v10' ? 1.5 : this.engineVoice === 'flat6' ? 1.33 : 2.0;
      this.engOsc1.frequency.setTargetAtTime(baseHz, now, 0.04);
      this.engOsc2.frequency.setTargetAtTime(baseHz * harmonic, now, 0.04);
      this.engFilter.frequency.setTargetAtTime(
        220 + rpmNorm * 1150 + params.throttle * 420,
        now,
        0.05
      );
      this.engGain.gain.setTargetAtTime(
        params.active ? 0.055 + params.throttle * 0.065 + rpmNorm * 0.035 : 0,
        now,
        0.06
      );
    }

    if (this.roadGain && this.roadFilter) {
      const spdNorm = Math.min(1, Math.max(0, params.speedKmh / 260));
      this.roadFilter.frequency.setTargetAtTime(240 + spdNorm * 880, now, 0.08);
      this.roadGain.gain.setTargetAtTime(
        params.active ? spdNorm * spdNorm * 0.14 : 0,
        now,
        0.08
      );
    }

    if (this.sirenOsc && this.sirenGain) {
      if (params.active && params.emergencyProximity > 0.03) {
        this.sirenTimer += params.dt;
        if (this.sirenTimer >= 0.42) {
          this.sirenTimer = 0;
          this.sirenHigh = !this.sirenHigh;
          this.sirenOsc.frequency.setTargetAtTime(this.sirenHigh ? 587.3 : 440, now, 0.015);
        }
        this.sirenGain.gain.setTargetAtTime(params.emergencyProximity * 0.11, now, 0.05);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  public setRadioStation(station: AutobahnRadioStationId): void {
    this.radioStation = station;
    this.radioStep = 0;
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
    const stepMs = Math.round((60 / meta.bpm / 4) * 1000); // 16th notes
    this.radioInterval = window.setInterval(() => {
      this.playRadioStep();
    }, stepMs);
  }

  private playRadioStep(): void {
    if (!this.ctx || !this.radioGain || this.ctx.state !== 'running' || !this.sfxEnabled) return;
    if (this.radioStation === 'off' || this.radioVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const step = this.radioStep % 16;
    const bar = Math.floor(this.radioStep / 16) % 4;
    this.radioStep++;

    if (this.radioStation === 'berlin-house') {
      // Deep house kick on 4/4
      if (step % 4 === 0) this.playKick(now, 128, 0.52);
      // Crisp off-beat hi-hat
      if (step % 4 === 2) this.playHat(now, 0.08);
      // Warm chord stab
      const roots = [130.81, 146.83, 110.0, 123.47];
      if (step === 0 || step === 6 || step === 10) {
        this.playTone(roots[bar] * 2, 'triangle', now, 0.19, 0.12);
        this.playTone(roots[bar] * 2.4, 'sine', now, 0.19, 0.08);
      }
      if (step % 2 === 0) {
        this.playTone(roots[bar] * 0.5, 'sawtooth', now, 0.14, 0.13, 380);
      }
    } else if (this.radioStation === 'autobahn-synth') {
      // Nightdrive arpeggiator
      const arp = [
        [110, 164.81, 220, 261.63],
        [87.31, 130.81, 174.61, 220],
        [130.81, 196, 261.63, 329.63],
        [98, 146.83, 196, 246.94],
      ];
      if (step % 4 === 0) this.playKick(now, 115, 0.38);
      if (step === 4 || step === 12) this.playHat(now, 0.14);
      const note = arp[bar][step % 4];
      this.playTone(note, 'sawtooth', now, 0.13, 0.09, 1200);
      if (step % 2 === 0) {
        this.playTone(arp[bar][0] * 0.5, 'triangle', now, 0.16, 0.14);
      }
    } else if (this.radioStation === 'schwarzwald-lofi') {
      // Chill electric piano
      const chords = [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 349.23],
        [196.0, 246.94, 293.66, 392.0],
      ];
      if (step === 0 || step === 10) this.playKick(now, 92, 0.25);
      if (step === 4 || step === 12) this.playHat(now, 0.07);
      if (step === 0) {
        for (const f of chords[bar]) {
          this.playTone(f, 'sine', now, 0.95, 0.055);
        }
      }
    } else if (this.radioStation === 'munich-rock') {
      const riff = [110, 110, 130.81, 146.83];
      if (step === 0 || step === 8 || step === 10) this.playKick(now, 135, 0.48);
      if (step === 4 || step === 12) this.playHat(now, 0.16);
      if (step % 2 === 0) {
        this.playTone(riff[bar], 'sawtooth', now, 0.11, 0.12, 950);
        this.playTone(riff[bar] * 1.5, 'square', now, 0.09, 0.06, 850);
      }
    }
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    t: number,
    dur: number,
    vol: number,
    cutoff?: number
  ): void {
    if (!this.ctx || !this.radioGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (cutoff) {
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = cutoff;
      osc.connect(filt);
      filt.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.radioGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playKick(t: number, startHz: number, vol: number): void {
    if (!this.ctx || !this.radioGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain);
    gain.connect(this.radioGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  private playHat(t: number, vol: number): void {
    if (!this.ctx || !this.radioGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(5200 + Math.random() * 1400, t);
    gain.gain.setValueAtTime(vol * 0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(gain);
    gain.connect(this.radioGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  public playShift(): void {
    if (!this.ctx || !this.masterGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.06);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playBlinker(on: boolean): void {
    if (!this.ctx || !this.masterGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 920 : 680, now);
    gain.gain.setValueAtTime(0.04, now);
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
      filt.frequency.value = 1100;
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  public playCrash(): void {
    if (!this.ctx || !this.masterGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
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
