class BrickBlitzAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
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
      return this.ctx;
    } catch {
      return null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore Web Audio autoplay/state errors
    }
  }

  public click(): void {
    this.playTone(540, 380, 0.05, 'triangle', 0.05);
  }

  public bounce(): void {
    this.playTone(320, 210, 0.06, 'sine', 0.055);
  }

  public bump(): void {
    this.playTone(210, 390, 0.075, 'triangle', 0.075);
  }

  public set(): void {
    this.playTone(880, 360, 0.07, 'sawtooth', 0.04);
  }

  public brickBreak(pitchMul = 1): void {
    const f = Math.min(1100, Math.max(240, 340 * pitchMul));
    this.playTone(f, f * 1.45, 0.08, 'square', 0.045);
    this.playTone(f * 0.5, f * 0.25, 0.07, 'triangle', 0.04);
  }

  public powerup(): void {
    this.playTone(440, 660, 0.09, 'triangle', 0.065);
    setTimeout(() => this.playTone(660, 990, 0.14, 'triangle', 0.065), 65);
  }

  public score(): void {
    this.playTone(523.25, 659.25, 0.12, 'triangle', 0.07);
    setTimeout(() => this.playTone(659.25, 783.99, 0.12, 'triangle', 0.07), 90);
    setTimeout(() => this.playTone(783.99, 1046.5, 0.24, 'triangle', 0.08), 180);
  }

  public miss(): void {
    this.playTone(240, 92, 0.26, 'sawtooth', 0.06);
  }
}

export const brickBlitzAudio = new BrickBlitzAudio();
