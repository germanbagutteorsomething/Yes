import React, { useEffect } from 'react';
import { Skull, AlertTriangle } from 'lucide-react';

interface JumpscareOverlayProps {
  onDismiss: () => void;
}

export const JumpscareOverlay: React.FC<JumpscareOverlayProps> = ({ onDismiss }) => {
  useEffect(() => {
    // High-impact horror sound synthesis via Web Audio API
    try {
      const AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
      const ctx = new AudioContext();

      // Dual oscillator screech + sub-bass impact
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc1.type = 'sawtooth';
      osc2.type = 'square';

      osc1.frequency.setValueAtTime(180, ctx.currentTime);
      osc1.frequency.exponentialRampToValueAtTime(1450, ctx.currentTime + 0.1);
      osc1.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 2.4);

      osc2.frequency.setValueAtTime(90, ctx.currentTime);
      osc2.frequency.exponentialRampToValueAtTime(850, ctx.currentTime + 0.12);
      osc2.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 2.4);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3000, ctx.currentTime);
      filter.frequency.linearRampToValueAtTime(800, ctx.currentTime + 2.4);

      gain1.gain.setValueAtTime(1.0, ctx.currentTime);
      gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.6);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain1);
      gain1.connect(ctx.destination);

      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + 2.6);
      osc2.stop(ctx.currentTime + 2.6);

      // Heavy terror noise burst
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.9;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.7, ctx.currentTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.005, ctx.currentTime + 2.0);
      noise.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start();
      noise.stop(ctx.currentTime + 2.0);
    } catch {}

    const timer = setTimeout(() => {
      onDismiss();
    }, 3200);

    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer"
      style={{
        animation: 'sq8-violent-shake 0.06s infinite, sq8-horror-flash 0.08s steps(2, start) infinite',
      }}
    >
      {/* Blood Red Vignette & Flash Gradients */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(220,38,38,0.65)_0%,_rgba(0,0,0,0.95)_100%)] pointer-events-none animate-pulse" />
      <div className="absolute inset-0 bg-red-950/40 mix-blend-multiply pointer-events-none" />

      {/* Central Terrifying Visage */}
      <div className="relative z-10 flex flex-col items-center justify-center scale-125 md:scale-150 animate-[sq8-glitch-jitter_0.1s_infinite]">
        <div className="relative">
          {/* Glowing Red Eyes Aura */}
          <div className="absolute inset-0 bg-red-600 rounded-full blur-3xl opacity-85 animate-ping" />
          <div className="relative p-6 bg-black/80 rounded-3xl border-4 border-red-600 shadow-[0_0_80px_rgba(220,38,38,0.9)]">
            <Skull className="w-48 h-48 sm:w-64 sm:h-64 text-red-500 drop-shadow-[0_0_30px_rgba(255,0,0,1)] animate-pulse" />
            <div className="absolute inset-0 flex items-center justify-center opacity-70 pointer-events-none">
              <div className="w-12 h-6 bg-red-600 rounded-full blur-md animate-ping" />
            </div>
          </div>
        </div>

        <div className="mt-8 text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-950/80 border border-red-600 text-red-400 font-mono text-xs uppercase tracking-widest animate-pulse">
            <AlertTriangle className="w-4 h-4 text-red-500" />
            <span>BREACH DETECTED</span>
          </div>
          <h1 className="font-mono text-4xl sm:text-7xl font-black tracking-widest text-red-600 uppercase drop-shadow-[0_0_25px_rgba(255,0,0,1)]">
            FATAL_CRASH
          </h1>
          <p className="font-mono text-sm sm:text-lg text-stone-300 font-bold tracking-widest uppercase opacity-90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            YOU ARE NOT ALONE IN THIS SESSION
          </p>
        </div>
      </div>

      <style>{`
        @keyframes sq8-violent-shake {
          0% { transform: translate(0, 0) rotate(0deg); }
          15% { transform: translate(-22px, 16px) rotate(-4deg); }
          30% { transform: translate(24px, -18px) rotate(4deg); }
          45% { transform: translate(-16px, -20px) rotate(-3deg); }
          60% { transform: translate(20px, 22px) rotate(3deg); }
          75% { transform: translate(-18px, -14px) rotate(-2deg); }
          90% { transform: translate(14px, 16px) rotate(2deg); }
          100% { transform: translate(0, 0) rotate(0deg); }
        }
        @keyframes sq8-horror-flash {
          0% { background-color: #050000; }
          33% { background-color: #3b0000; }
          66% { background-color: #1a0000; }
          100% { background-color: #4a0000; }
        }
        @keyframes sq8-glitch-jitter {
          0% { transform: translate(0, 0); filter: hue-rotate(0deg); }
          50% { transform: translate(-3px, 3px); filter: hue-rotate(45deg); }
          100% { transform: translate(3px, -3px); filter: hue-rotate(-45deg); }
        }
      `}</style>
    </div>
  );
};
