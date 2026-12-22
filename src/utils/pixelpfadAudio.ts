import type { PixelpfadBiome } from '../types/pixelpfad';

interface MusicPattern {
  tempoBpm: number;
  wave: OscillatorType;
  bassWave: OscillatorType;
  lead: (number | null)[];
  bass: (number | null)[];
}

// Midi note to frequency helper
const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

// Original procedural chiptune loops per biome (16-step eighth notes)
const MUSIC_PATTERNS: Record<PixelpfadBiome | 'bonus', MusicPattern> = {
  meadow: {
    tempoBpm: 136,
    wave: 'triangle',
    bassWave: 'square',
    lead: [
      72, null, 76, 79, 84, null, 79, 76,
      74, null, 77, 81, 79, null, 74, null,
      72, null, 76, 79, 83, null, 81, 79,
      77, 76, 74, null, 72, null, null, null,
    ],
    bass: [
      48, null, 55, null, 48, null, 55, null,
      50, null, 57, null, 43, null, 55, null,
      48, null, 55, null, 45, null, 52, null,
      53, null, 55, null, 48, null, 43, null,
    ],
  },
  cave: {
    tempoBpm: 118,
    wave: 'square',
    bassWave: 'triangle',
    lead: [
      57, null, 60, null, 64, 63, 60, null,
      55, null, 59, null, 62, null, 59, null,
      53, null, 57, null, 60, 64, 62, null,
      52, null, 56, 59, 64, null, null, null,
    ],
    bass: [
      45, 45, null, 48, 45, null, 43, null,
      43, 43, null, 47, 43, null, 41, null,
      41, 41, null, 45, 41, null, 40, null,
      40, null, 44, null, 45, null, null, null,
    ],
  },
  desert: {
    tempoBpm: 142,
    wave: 'sawtooth',
    bassWave: 'triangle',
    lead: [
      64, 65, 68, null, 69, null, 68, 65,
      64, null, 62, 64, 65, null, null, null,
      68, 69, 71, null, 72, null, 71, 69,
      68, 65, 64, null, 62, null, 64, null,
    ],
    bass: [
      40, null, 47, null, 40, null, 47, null,
      41, null, 48, null, 40, null, 47, null,
      40, null, 47, null, 45, null, 52, null,
      41, null, 43, null, 40, null, null, null,
    ],
  },
  ice: {
    tempoBpm: 128,
    wave: 'sine',
    bassWave: 'triangle',
    lead: [
      79, null, 83, 86, 91, null, 86, 83,
      81, null, 84, 88, 86, null, 81, null,
      76, null, 79, 83, 86, 84, 83, 79,
      78, null, 81, 86, 83, null, null, null,
    ],
    bass: [
      55, null, 62, null, 55, null, 62, null,
      57, null, 64, null, 50, null, 57, null,
      52, null, 59, null, 55, null, 60, null,
      50, null, 57, null, 55, null, 50, null,
    ],
  },
  bonus: {
    tempoBpm: 158,
    wave: 'triangle',
    bassWave: 'square',
    lead: [
      76, 79, 83, 88, null, 83, 79, 83,
      77, 81, 84, 89, null, 84, 81, 84,
      79, 83, 86, 91, null, 86, 83, 86,
      84, null, 83, null, 79, null, null, null,
    ],
    bass: [
      48, null, 55, null, 48, null, 55, null,
      53, null, 60, null, 53, null, 60, null,
      55, null, 62, null, 55, null, 62, null,
      48, null, 55, null, 48, null, 55, null,
    ],
  },
};

class PixelpfadAudio {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private stepIndex = 0;
  private currentTrack: PixelpfadBiome | 'bonus' = 'meadow';
  private musicPlaying = false;
  public musicEnabled = true;
  public sfxEnabled = true;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setSettings(musicEnabled: boolean, sfxEnabled: boolean): void {
    this.musicEnabled = musicEnabled;
    this.sfxEnabled = sfxEnabled;
    if (!musicEnabled) {
      this.stopMusic();
    } else if (this.musicPlaying && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  public playMusic(track: PixelpfadBiome | 'bonus'): void {
    const changed = this.currentTrack !== track;
    this.currentTrack = track;
    this.musicPlaying = true;
    if (!this.musicEnabled) {
      this.stopMusicTimer();
      return;
    }
    if (changed || this.musicTimer === null) {
      this.stepIndex = 0;
      this.startMusicLoop();
    }
  }

  public pauseMusic(): void {
    this.stopMusicTimer();
  }

  public resumeMusic(): void {
    if (this.musicPlaying && this.musicEnabled && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.stopMusicTimer();
  }

  private stopMusicTimer(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicLoop(): void {
    this.stopMusicTimer();
    if (typeof window === 'undefined') return;
    const pat = MUSIC_PATTERNS[this.currentTrack];
    const stepMs = Math.round((60_000 / pat.tempoBpm) / 2);

    const tick = () => {
      if (!this.musicEnabled || !this.musicPlaying) return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const idx = this.stepIndex % pat.lead.length;
      const leadMidi = pat.lead[idx];
      const bassMidi = pat.bass[idx];
      const dur = Math.max(0.06, (stepMs / 1000) * 0.85);

      if (leadMidi !== null) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = pat.wave;
        osc.frequency.setValueAtTime(hz(leadMidi), now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(pat.wave === 'sawtooth' ? 0.025 : 0.042, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      }

      if (bassMidi !== null) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = pat.bassWave;
        osc.frequency.setValueAtTime(hz(bassMidi), now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(pat.bassWave === 'square' ? 0.02 : 0.045, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur * 1.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur * 1.15);
      }

      this.stepIndex = (this.stepIndex + 1) % pat.lead.length;
    };

    tick();
    this.musicTimer = window.setInterval(tick, stepMs);
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume = 0.09,
    delay = 0
  ): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  public playJump(big = false): void {
    this.tone('square', big ? 210 : 260, big ? 480 : 590, 0.14, 0.065);
    this.tone('triangle', big ? 290 : 340, big ? 620 : 720, 0.11, 0.05, 0.015);
  }

  public playSpring(): void {
    this.tone('triangle', 220, 780, 0.24, 0.09);
    this.tone('square', 330, 990, 0.18, 0.05, 0.03);
  }

  public playDash(): void {
    this.tone('sawtooth', 420, 140, 0.11, 0.055);
    this.tone('triangle', 600, 260, 0.09, 0.05, 0.015);
  }

  public playCoin(): void {
    this.tone('square', 988, 988, 0.06, 0.06);
    this.tone('square', 1319, 1319, 0.16, 0.065, 0.055);
  }

  public playBlockBump(): void {
    this.tone('triangle', 175, 92, 0.09, 0.11);
  }

  public playBrickBreak(): void {
    this.tone('sawtooth', 260, 80, 0.08, 0.07);
    this.tone('square', 180, 55, 0.12, 0.065, 0.03);
    this.tone('triangle', 320, 95, 0.09, 0.06, 0.06);
  }

  public playPowerupSpawn(): void {
    [440, 523, 659, 784].forEach((f, i) => {
      this.tone('triangle', f, f * 1.02, 0.09, 0.065, i * 0.055);
    });
  }

  public playPowerupCollect(): void {
    [523, 659, 784, 1046, 1318].forEach((f, i) => {
      this.tone('square', f, f * 1.04, 0.09, 0.055, i * 0.05);
    });
  }

  public playOneUp(): void {
    [659, 784, 1046, 880, 1175, 1397].forEach((f, i) => {
      this.tone('triangle', f, f, 0.09, 0.08, i * 0.065);
    });
  }

  public playStomp(combo = 1): void {
    const pitchBoost = Math.min(2.0, 1 + (combo - 1) * 0.16);
    this.tone('triangle', 220 * pitchBoost, 480 * pitchBoost, 0.09, 0.1);
    this.tone('square', 140 * pitchBoost, 75, 0.11, 0.06, 0.02);
  }

  public playKick(): void {
    this.tone('sawtooth', 200, 520, 0.09, 0.08);
  }

  public playFireball(): void {
    this.tone('sawtooth', 680, 220, 0.11, 0.055);
    this.tone('triangle', 880, 320, 0.08, 0.04, 0.015);
  }

  public playCheckpoint(): void {
    [587, 740, 880, 1175].forEach((f, i) => {
      this.tone('triangle', f, f, 0.12, 0.08, i * 0.075);
    });
  }

  public playWarp(): void {
    [480, 410, 340, 280, 220].forEach((f, i) => {
      this.tone('square', f, f * 0.85, 0.08, 0.055, i * 0.055);
    });
  }

  public playHurt(): void {
    this.tone('sawtooth', 320, 120, 0.22, 0.085);
    this.tone('square', 220, 95, 0.18, 0.06, 0.04);
  }

  public playDie(): void {
    this.pauseMusic();
    [523, 494, 440, 392, 349, 294, 220].forEach((f, i) => {
      this.tone('triangle', f, f * 0.96, 0.14, 0.085, i * 0.085);
    });
  }

  public playLevelClear(): void {
    this.pauseMusic();
    [523, 659, 784, 1046, 988, 1046, 1319].forEach((f, i) => {
      const dur = i === 6 ? 0.45 : 0.12;
      this.tone('square', f, f, dur, 0.06, i * 0.1);
      this.tone('triangle', f / 2, f / 2, dur, 0.07, i * 0.1);
    });
  }

  public playGameOver(): void {
    this.stopMusic();
    [392, 370, 349, 311, 262].forEach((f, i) => {
      const dur = i === 4 ? 0.5 : 0.18;
      this.tone('sawtooth', f, f * 0.92, dur, 0.055, i * 0.16);
    });
  }

  public playClick(): void {
    this.tone('triangle', 660, 880, 0.05, 0.05);
  }
}

export const pixelpfadAudio = new PixelpfadAudio();
