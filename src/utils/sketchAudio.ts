let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type SketchSoundKind =
  | 'round-start'
  | 'correct'
  | 'drawer-bonus'
  | 'tick'
  | 'round-end'
  | 'victory'
  | 'message';

export function playSketchSound(kind: SketchSoundKind, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const beep = (freq: number, startOffset: number, dur: number, vol = 0.08, type: OscillatorType = 'sine') => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + dur + 0.02);
  };

  if (kind === 'correct') {
    beep(523.25, 0, 0.14, 0.09, 'triangle');
    beep(659.25, 0.08, 0.16, 0.09, 'triangle');
    beep(783.99, 0.16, 0.24, 0.11, 'triangle');
  } else if (kind === 'drawer-bonus') {
    beep(587.33, 0, 0.11, 0.06, 'sine');
    beep(880, 0.09, 0.18, 0.07, 'sine');
  } else if (kind === 'round-start') {
    beep(440, 0, 0.12, 0.07, 'triangle');
    beep(554.37, 0.1, 0.18, 0.08, 'triangle');
  } else if (kind === 'round-end') {
    beep(493.88, 0, 0.14, 0.06, 'sine');
    beep(392.0, 0.12, 0.24, 0.07, 'sine');
  } else if (kind === 'victory') {
    beep(523.25, 0, 0.14, 0.09, 'triangle');
    beep(659.25, 0.11, 0.14, 0.09, 'triangle');
    beep(783.99, 0.22, 0.14, 0.09, 'triangle');
    beep(1046.5, 0.34, 0.36, 0.11, 'triangle');
  } else if (kind === 'tick') {
    beep(840, 0, 0.05, 0.035, 'square');
  } else if (kind === 'message') {
    beep(620, 0, 0.05, 0.025, 'sine');
  }
}
