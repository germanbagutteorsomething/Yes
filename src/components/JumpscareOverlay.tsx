import React, { useEffect } from 'react';

interface JumpscareOverlayProps {
  onDismiss: () => void;
}

export const JumpscareOverlay: React.FC<JumpscareOverlayProps> = ({ onDismiss }) => {
  useEffect(() => {
    // Granny-style terrifying screamer audio synthesis via Web Audio API
    try {
      const AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
      const ctx = new AudioContext();

      // Piercing high shriek + deep monster roar
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const distortion = ctx.createWaveShaper();

      // Distortion curve for raw terrifying crunch
      const curve = new Float32Array(44100);
      const deg = Math.PI / 180;
      for (let i = 0; i < 44100; ++i) {
        const x = (i * 2) / 44100 - 1;
        curve[i] = ((3 + 20) * x * 20 * deg) / (Math.PI + 20 * Math.abs(x));
      }
      distortion.curve = curve;

      osc1.type = 'sawtooth';
      osc2.type = 'square';

      osc1.frequency.setValueAtTime(400, ctx.currentTime);
      osc1.frequency.exponentialRampToValueAtTime(1800, ctx.currentTime + 0.08);
      osc1.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 2.5);

      osc2.frequency.setValueAtTime(200, ctx.currentTime);
      osc2.frequency.exponentialRampToValueAtTime(950, ctx.currentTime + 0.1);
      osc2.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 2.5);

      gainNode.gain.setValueAtTime(1.2, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.8);

      osc1.connect(distortion);
      osc2.connect(distortion);
      distortion.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + 2.8);
      osc2.stop(ctx.currentTime + 2.8);

      // Horror noise static burst
      const bufferSize = ctx.sampleRate * 2.5;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.85;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.9, ctx.currentTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 2.2);
      noise.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start();
      noise.stop(ctx.currentTime + 2.2);
    } catch {}

    const timer = setTimeout(() => {
      onDismiss();
    }, 3200);

    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-[999999] flex items-center justify-center overflow-hidden select-none cursor-pointer"
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'contrast(200%) brightness(50%) blur(1px)',
        animation: 'sq8-granny-shake 0.05s infinite, sq8-glitch-flash 0.09s steps(3, start) infinite',
      }}
    >
      {/* Scanlines & TV CRT Distortion Effect */}
      <div
        className="absolute inset-0 pointer-events-none opacity-40 z-20"
        style={{
          background: 'linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.5) 50%), linear-gradient(90deg, rgba(255, 0, 0, 0.06), rgba(0, 255, 0, 0.02), rgba(0, 0, 255, 0.06))',
          backgroundSize: '100% 3px, 6px 100%',
        }}
      />

      {/* Terrifying Granny Jumpscare Face (SVG + CSS Glitch) */}
      <div className="relative z-30 flex flex-col items-center justify-center scale-150 sm:scale-[2.2] animate-[sq8-zoom-in_0.25s_cubic-bezier(0.1,1,0.1,1)_infinite]">
        <div className="relative filter drop-shadow-[0_0_40px_rgba(255,0,0,0.9)] animate-[sq8-chromatic_0.1s_infinite]">
          {/* Creepy Granny / Old Hag Silhouette & Face */}
          <svg
            viewBox="0 0 300 350"
            className="w-80 h-96 sm:w-[450px] sm:h-[520px] text-stone-900 fill-current"
            style={{ filter: 'drop-shadow(0 0 15px rgba(220, 38, 38, 0.8))' }}
          >
            {/* Dark Hood / Shawl */}
            <path d="M50 120 Q50 20 150 10 Q250 20 250 120 Q280 200 270 320 Q260 350 240 350 L60 350 Q40 350 30 320 Q20 200 50 120 Z" fill="#121212" stroke="#dc2626" strokeWidth="4" />
            
            {/* Pale Hollow Face */}
            <ellipse cx="150" cy="180" rx="75" ry="95" fill="#d4d4d4" />
            
            {/* Sunken Black Eyesockets */}
            <ellipse cx="120" cy="160" rx="22" ry="16" fill="#000000" />
            <ellipse cx="180" cy="160" rx="22" ry="16" fill="#000000" />

            {/* Glowing Piercing Red Pupils */}
            <circle cx="120" cy="160" r="7" fill="#ef4444" className="animate-ping" />
            <circle cx="180" cy="160" r="7" fill="#ef4444" className="animate-ping" />

            {/* Dark Wrinkles & Eyebrows */}
            <path d="M100 140 Q120 130 140 145" stroke="#444" strokeWidth="3" fill="none" />
            <path d="M160 145 Q180 130 200 140" stroke="#444" strokeWidth="3" fill="none" />
            <line x1="150" y1="150" x2="150" y2="195" stroke="#777" strokeWidth="3" />

            {/* Wide Screaming Black Mouth (Classic Granny Jumpscare) */}
            <ellipse cx="150" cy="245" rx="35" ry="45" fill="#000000" stroke="#ef4444" strokeWidth="3" />
            <path d="M115 235 Q150 225 185 235" stroke="#fff" strokeWidth="4" fill="none" />
            <path d="M120 255 Q150 270 180 255" stroke="#fff" strokeWidth="4" fill="none" />
          </svg>
        </div>
      </div>

      {/* Glitched Red Flash Overlays */}
      <div className="absolute inset-0 bg-red-600/30 mix-blend-color-burn pointer-events-none animate-pulse" />

      <style>{`
        @keyframes sq8-granny-shake {
          0% { transform: translate(0, 0) scale(1); }
          20% { transform: translate(-28px, 22px) scale(1.05); }
          40% { transform: translate(26px, -24px) scale(0.95); }
          60% { transform: translate(-20px, -26px) scale(1.08); }
          80% { transform: translate(22px, 20px) scale(0.98); }
          100% { transform: translate(0, 0) scale(1); }
        }
        @keyframes sq8-glitch-flash {
          0% { opacity: 0.92; filter: invert(0); }
          35% { opacity: 1; filter: invert(0.15) hue-rotate(90deg); }
          70% { opacity: 0.85; filter: invert(0.3) hue-rotate(180deg); }
          100% { opacity: 0.95; filter: invert(0); }
        }
        @keyframes sq8-zoom-in {
          0% { transform: scale(1.1); }
          50% { transform: scale(1.35); }
          100% { transform: scale(1.2); }
        }
        @keyframes sq8-chromatic {
          0% { filter: drop-shadow(4px 0px 0px rgba(255,0,0,0.8)) drop-shadow(-4px 0px 0px rgba(0,255,255,0.8)); }
          50% { filter: drop-shadow(-6px 2px 0px rgba(255,0,0,0.9)) drop-shadow(6px -2px 0px rgba(0,255,255,0.9)); }
          100% { filter: drop-shadow(4px 0px 0px rgba(255,0,0,0.8)) drop-shadow(-4px 0px 0px rgba(0,255,255,0.8)); }
        }
      `}</style>
    </div>
  );
};
