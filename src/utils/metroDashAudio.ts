class MetroDashAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private musicTimer: number | null = null;
  private beatStep = 0;
  private coinStreak = 0;
  private lastCoinAt = 0;
  private musicPlaying = false;

  public setPreferences(sfxEnabled: boolean, musicEnabled: boolean): void {
    this.sfxEnabled = sfxEnabled;
    this.musicEnabled = musicEnabled;
    if (!musicEnabled) {
      this.stopMusic();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private getCtx(): AudioContext | null {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playCoin(): void {
    const now = performance.now();
    if (now - this.lastCoinAt < 450) {
      this.coinStreak = Math.min(12, this.coinStreak + 1);
    } else {
      this.coinStreak = 0;
    }
    this.lastCoinAt = now;
    const semitone = this.coinStreak * 0.55;
    const base = 780 * Math.pow(2, semitone / 12);
    this.tone(base, base * 1.48, 0.11, 'sine', 0.12);
    this.tone(base * 1.5, base * 2.0, 0.09, 'triangle', 0.06, 0.035);
  }

  public playLaneSwitch(): void {
    this.tone(240, 420, 0.075, 'triangle', 0.08);
  }

  public playJump(superJump = false): void {
    if (superJump) {
      this.tone(220, 880, 0.24, 'triangle', 0.14);
      this.tone(330, 1120, 0.2, 'sine', 0.09, 0.03);
    } else {
      this.tone(200, 520, 0.14, 'triangle', 0.12);
    }
  }

  public playRoll(): void {
    this.tone(280, 110, 0.14, 'sawtooth', 0.07);
  }

  public playPowerUp(): void {
    this.tone(440, 660, 0.11, 'triangle', 0.14, 0);
    this.tone(660, 880, 0.11, 'triangle', 0.14, 0.07);
    this.tone(880, 1320, 0.18, 'sine', 0.13, 0.14);
  }

  public playHoverboardOn(): void {
    this.tone(180, 740, 0.22, 'sawtooth', 0.1);
    this.tone(520, 1040, 0.18, 'sine', 0.09, 0.05);
  }

  public playHoverboardBreak(): void {
    this.tone(520, 90, 0.28, 'sawtooth', 0.16);
    this.tone(320, 140, 0.22, 'square', 0.09, 0.02);
  }

  public playTrainHorn(): void {
    this.tone(220, 215, 0.28, 'sawtooth', 0.06);
    this.tone(277, 270, 0.28, 'sawtooth', 0.05);
  }

  public playStumble(): void {
    this.tone(170, 65, 0.2, 'sawtooth', 0.14);
    this.tone(120, 55, 0.18, 'triangle', 0.12, 0.03);
  }

  public playGameOver(): void {
    this.tone(340, 280, 0.16, 'triangle', 0.14, 0);
    this.tone(260, 190, 0.18, 'triangle', 0.14, 0.13);
    this.tone(180, 95, 0.34, 'sawtooth', 0.12, 0.27);
  }

  public playPurchase(): void {
    this.tone(523.25, 659.25, 0.1, 'triangle', 0.12, 0);
    this.tone(659.25, 783.99, 0.1, 'triangle', 0.12, 0.07);
    this.tone(1046.5, 1046.5, 0.2, 'sine', 0.1, 0.14);
  }

  public startMusic(): void {
    if (!this.musicEnabled || this.musicPlaying) return;
    this.unlock();
    this.musicPlaying = true;
    const bassLine = [110, 110, 130.81, 146.83, 110, 98, 130.81, 146.83];
    const leadLine = [440, 0, 523.25, 587.33, 0, 659.25, 587.33, 523.25];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicPlaying || !this.musicEnabled || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const step = this.beatStep % 8;
      const now = this.ctx.currentTime;

      // Subtle kick on even steps
      if (step % 2 === 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.1);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.13);
      }

      // Crisp synth bass pulse
      const bFreq = bassLine[step];
      if (bFreq > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(bFreq, now);
        g.gain.setValueAtTime(0.036, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
      }

      // Light street-synth pluck
      const lFreq = leadLine[step];
      if (lFreq > 0 && this.beatStep % 16 >= 8) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(lFreq, now);
        g.gain.setValueAtTime(0.018, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.13);
      }

      this.beatStep += 1;
    }, 185);
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const metroDashAudio = new MetroDashAudioEngine();
