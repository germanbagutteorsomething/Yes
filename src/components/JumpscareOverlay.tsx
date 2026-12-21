import React, { useEffect } from 'react';
import { Skull } from 'lucide-react';

interface JumpscareOverlayProps {
  onDismiss: () => void;
}

export const JumpscareOverlay: React.FC<JumpscareOverlayProps> = ({ onDismiss }) => {
  useEffect(() => {
    // Play terrifying procedural jumpscare audio using Web Audio API
    try {
      const AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
      const ctx = new AudioContext();

      // Screamer screech oscillator + noise
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const biquad = ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.15);
      osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 1.8);

      biquad.type = 'bandpass';
      biquad.frequency.setValueAtTime(1400, ctx.currentTime);
      biquad.Q.setValueAtTime(4, ctx.currentTime);

      gain.gain.setValueAtTime(1.0, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.2);

      osc.connect(biquad);
      biquad.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 2.2);

      // White noise crash
      const bufferSize = ctx.sampleRate * 1.5;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.8, ctx.currentTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1.5);
      noise.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start();
      noise.stop(ctx.currentTime + 1.5);
    } catch {}

    const timer = setTimeout(() => {
      onDismiss();
    }, 2800);

    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-center overflow-hidden animate-[jumpscare-flash_0.12s_ease-in-out_infinite] cursor-pointer"
      style={{
        animation: 'sq8-shake 0.08s ease-in-out infinite, sq8-strobe 0.1s steps(2, start) infinite',
      }}
    >
      <div className="absolute inset-0 bg-red-600/40 mix-blend-color-dodge animate-pulse pointer-events-none" />
      <div className="relative z-10 flex flex-col items-center justify-center scale-150 animate-[ping_0.3s_ease-in-out_infinite]">
        <div className="relative">
          <div className="absolute -inset-6 bg-red-600 rounded-full blur-2xl opacity-75 animate-pulse" />
          <Skull className="w-64 h-64 text-red-500 drop-shadow-[0_0_35px_rgba(239,68,68,1)] animate-bounce" />
        </div>
        <h1 className="mt-6 font-mono text-5xl font-black tracking-widest text-red-500 uppercase drop-shadow-[0_0_15px_rgba(255,0,0,1)]">
          SYSTEM ERROR 666
        </h1>
        <p className="mt-2 font-mono text-lg text-white font-bold tracking-wider uppercase opacity-90">
          YOUR SESSION HAS BEEN COMPROMISED
        </p>
      </div>

      <style>{`
        @keyframes sq8-shake {
          0% { transform: translate(0, 0) rotate(0deg); }
          20% { transform: translate(-18px, 12px) rotate(-3deg); }
          40% { transform: translate(16px, -14px) rotate(3deg); }
          60% { transform: translate(-12px, -16px) rotate(-2deg); }
          80% { transform: translate(14px, 18px) rotate(2deg); }
          100% { transform: translate(0, 0) rotate(0deg); }
        }
        @keyframes sq8-strobe {
          0% { background-color: #000000; }
          50% { background-color: #3b0000; }
          100% { background-color: #660000; }
        }
      `}</style>
    </div>
  );
};
