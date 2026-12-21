class BlockBlastAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + durationSec);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + durationSec + 0.02);
    } catch {
      // Ignore audio errors when autoplay is blocked
    }
  }

  public click(): void {
    this.playTone(540, 420, 0.05, 'triangle', 0.075);
  }

  public whistle(): void {
    this.playTone(460, 740, 0.11, 'sine', 0.08);
    this.playTone(740, 980, 0.14, 'triangle', 0.07, 0.07);
  }

  public bounce(): void {
    this.playTone(230, 320, 0.08, 'sine', 0.09);
  }

  public brickBreak(pitchMul = 1): void {
    const mul = Math.max(0.8, Math.min(2.2, pitchMul));
    this.playTone(360 * mul, 580 * mul, 0.09, 'triangle', 0.11);
    this.playTone(540 * mul, 880 * mul, 0.14, 'sine', 0.09, 0.045);
  }

  public miss(): void {
    this.playTone(220, 75, 0.34, 'sawtooth', 0.11);
  }
}

export const blockBlastAudio = new BlockBlastAudioEngine();
