import React, { useEffect, useState } from 'react';
import { Bug, Crown, Skull, Terminal, Zap } from 'lucide-react';
import { getPrankEffectDef, type PrankEffectId } from '../types/prankFx';
import { triggerHaptic } from '../utils/haptics';
import { playPrankEffectAudio } from '../utils/prankAudio';

interface JumpscareOverlayProps {
  effectId?: PrankEffectId;
  headline?: string;
  message?: string;
  onDismiss: () => void;
}

const SPIDER_COORDS = [
  { top: '12%', left: '14%', delay: '0s', scale: 'scale-90' },
  { top: '22%', left: '78%', delay: '0.15s', scale: 'scale-110' },
  { top: '68%', left: '18%', delay: '0.28s', scale: 'scale-100' },
  { top: '74%', left: '74%', delay: '0.08s', scale: 'scale-125' },
  { top: '38%', left: '8%', delay: '0.36s', scale: 'scale-75' },
  { top: '42%', left: '84%', delay: '0.22s', scale: 'scale-95' },
];

const CONFETTI_PIECES = [
  { left: '6%', color: 'bg-rose-400', delay: '0s' },
  { left: '14%', color: 'bg-amber-300', delay: '0.25s' },
  { left: '22%', color: 'bg-emerald-400', delay: '0.5s' },
  { left: '31%', color: 'bg-cyan-300', delay: '0.15s' },
  { left: '40%', color: 'bg-fuchsia-400', delay: '0.4s' },
  { left: '49%', color: 'bg-yellow-300', delay: '0.1s' },
  { left: '58%', color: 'bg-sky-400', delay: '0.35s' },
  { left: '67%', color: 'bg-pink-400', delay: '0.6s' },
  { left: '76%', color: 'bg-lime-300', delay: '0.2s' },
  { left: '85%', color: 'bg-violet-400', delay: '0.45s' },
  { left: '93%', color: 'bg-orange-400', delay: '0.3s' },
];

export const JumpscareOverlay: React.FC<JumpscareOverlayProps> = ({
  effectId = 'skull_666',
  headline,
  message,
  onDismiss,
}) => {
  const def = getPrankEffectDef(effectId);
  const displayHeadline = (headline ?? '').trim() || def.defaultHeadline;
  const displayMessage = (message ?? '').trim() || def.defaultMessage;
  const [bsodPercent, setBsodPercent] = useState(0);

  useEffect(() => {
    const stopAudio = playPrankEffectAudio(effectId);
    triggerHaptic([80, 35, 110, 35, 150]);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const timer = window.setTimeout(() => {
      onDismiss();
    }, def.durationMs);

    return () => {
      stopAudio();
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
    };
  }, [def.durationMs, effectId, onDismiss]);

  useEffect(() => {
    if (effectId !== 'fake_bsod') return;
    setBsodPercent(0);
    const interval = window.setInterval(() => {
      setBsodPercent((prev) => (prev >= 100 ? 100 : Math.min(100, prev + 14)));
    }, 340);
    return () => window.clearInterval(interval);
  }, [effectId]);

  if (effectId === 'fake_bsod') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Fake crash screen prank"
        className="fixed inset-0 z-[999999] bg-[#0078D7] text-white flex items-center justify-center px-6 py-10 cursor-pointer select-none"
      >
        <div className="max-w-xl w-full space-y-6">
          <div className="text-7xl sm:text-8xl font-light leading-none">:(</div>
          <p className="text-lg sm:text-2xl font-normal leading-snug">
            {bsodPercent >= 100
              ? 'GOTCHA! You just got pranked on SquareEight Arcade.'
              : displayMessage}
          </p>
          <p className="text-base sm:text-xl font-mono tabular-nums">
            {bsodPercent}% complete
          </p>
          <div className="pt-2 flex items-center gap-4 text-xs sm:text-sm text-sky-100/90">
            <div className="h-16 w-16 rounded-md bg-white/95 text-[#0078D7] flex items-center justify-center font-mono text-[10px] font-bold text-center leading-tight p-1">
              SQ8
              <br />
              PRANK
            </div>
            <div className="space-y-1">
              <div>Stop code: {displayHeadline}</div>
              <div className="text-sky-200/80">Tap anywhere to dismiss</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (effectId === 'shadow_eyes') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Shadow Stalker jumpscare"
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.28),transparent_60%)] pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center animate-sq8-fx-eyes">
          <svg viewBox="0 0 320 120" className="w-72 sm:w-96 h-auto drop-shadow-[0_0_28px_rgba(239,68,68,0.95)]" aria-hidden="true">
            <path d="M22 44 Q78 14 134 52 Q82 88 22 44 Z" fill="#dc2626" />
            <ellipse cx="82" cy="49" rx="13" ry="20" fill="#09090b" />
            <circle cx="85" cy="45" r="4.5" fill="#fecaca" />
            <path d="M298 44 Q242 14 186 52 Q238 88 298 44 Z" fill="#dc2626" />
            <ellipse cx="238" cy="49" rx="13" ry="20" fill="#09090b" />
            <circle cx="235" cy="45" r="4.5" fill="#fecaca" />
          </svg>
          <h1 className="mt-4 font-mono text-2xl sm:text-4xl font-black tracking-widest text-red-500 uppercase drop-shadow-[0_0_14px_rgba(239,68,68,0.9)]">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-red-100 font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono text-white/45">Tap anywhere to close</span>
      </div>
    );
  }

  if (effectId === 'phantom_clown') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Glitch Jester jumpscare"
        className="fixed inset-0 z-[999999] flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-strobe-neon"
      >
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center animate-sq8-fx-lunge">
          <svg viewBox="0 0 220 220" className="w-52 sm:w-64 h-auto drop-shadow-[0_0_32px_rgba(232,121,249,0.95)]" aria-hidden="true">
            <circle cx="110" cy="110" r="88" fill="#18181b" stroke="#e879f9" strokeWidth="6" />
            <polygon points="56,74 86,52 94,88" fill="#f43f5e" />
            <polygon points="164,74 134,52 126,88" fill="#22d3ee" />
            <circle cx="76" cy="76" r="10" fill="#fef08a" />
            <circle cx="144" cy="76" r="10" fill="#fef08a" />
            <circle cx="110" cy="108" r="15" fill="#ef4444" />
            <path d="M52 132 Q110 194 168 132 Q145 154 110 156 Q75 154 52 132 Z" fill="#fef2f2" stroke="#f43f5e" strokeWidth="4" />
            <path d="M74 142 L78 158 M94 147 L96 164 M110 148 L110 166 M126 147 L124 164 M146 142 L142 158" stroke="#18181b" strokeWidth="4" strokeLinecap="round" />
          </svg>
          <h1 className="mt-4 font-mono text-2xl sm:text-4xl font-black tracking-widest text-fuchsia-300 uppercase drop-shadow-[0_0_16px_rgba(232,121,249,1)]">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-cyan-200 font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono text-white/55">Tap anywhere to close</span>
      </div>
    );
  }

  if (effectId === 'spider_swarm') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Spider Swarm scare"
        className="fixed inset-0 z-[999999] bg-stone-950/95 flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        {SPIDER_COORDS.map((sp, idx) => (
          <div
            key={idx}
            style={{ top: sp.top, left: sp.left, animationDelay: sp.delay }}
            className={`absolute pointer-events-none text-amber-400/90 animate-sq8-fx-spider ${sp.scale}`}
          >
            <Bug className="w-16 h-16 drop-shadow-[0_0_14px_rgba(245,158,11,0.75)]" aria-hidden="true" />
          </div>
        ))}
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center animate-sq8-fx-lunge">
          <Bug className="w-44 h-44 sm:w-56 sm:h-56 text-red-500 drop-shadow-[0_0_30px_rgba(239,68,68,0.9)]" aria-hidden="true" />
          <h1 className="mt-4 font-mono text-2xl sm:text-4xl font-black tracking-widest text-amber-300 uppercase">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-white font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono text-white/50">Tap anywhere to close</span>
      </div>
    );
  }

  if (effectId === 'cyber_breach') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Cyber glitch prank"
        className="fixed inset-0 z-[999999] bg-slate-950/95 flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-glitch"
      >
        <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(34,211,238,0.12)_0px,rgba(34,211,238,0.12)_2px,transparent_2px,transparent_6px)]" />
        <div className="relative z-10 max-w-lg mx-4 rounded-2xl border-2 border-cyan-400 bg-black/90 p-6 sm:p-8 text-center shadow-[0_0_50px_rgba(34,211,238,0.55)]">
          <Terminal className="w-16 h-16 mx-auto text-cyan-400 animate-pulse" aria-hidden="true" />
          <h1 className="mt-4 font-mono text-2xl sm:text-4xl font-black tracking-widest text-cyan-300 uppercase">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-sm text-rose-400 font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
          <div className="mt-4 font-mono text-[11px] text-emerald-400/90">
            0x7FFF_SQ8 // MEMORY DUMP: 99.4% // TAP TO ABORT
          </div>
        </div>
      </div>
    );
  }

  if (effectId === 'mirror_flip') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Gravity flip prank"
        className="fixed inset-0 z-[999999] bg-violet-950/92 backdrop-blur-sm flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-upsidedown"
      >
        <div className="relative z-10 max-w-md mx-4 rounded-2xl border-2 border-violet-300 bg-stone-950/90 p-6 sm:p-8 text-center shadow-2xl">
          <Zap className="w-16 h-16 mx-auto text-violet-300 animate-bounce" aria-hidden="true" />
          <h1 className="mt-4 font-display text-2xl sm:text-4xl font-black tracking-tight text-white uppercase">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-sm text-violet-200 font-semibold uppercase">
            {displayMessage}
          </p>
          <span className="mt-4 inline-block text-[11px] font-mono text-violet-300/80">
            Tap anywhere to restore gravity
          </span>
        </div>
      </div>
    );
  }

  if (effectId === 'disco_troll') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Troll party raid prank"
        className="fixed inset-0 z-[999999] flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-strobe-disco"
      >
        {CONFETTI_PIECES.map((c, idx) => (
          <span
            key={idx}
            style={{ left: c.left, animationDelay: c.delay }}
            className={`absolute top-0 w-3 h-6 rounded-sm pointer-events-none animate-sq8-fx-confetti ${c.color}`}
          />
        ))}
        <div className="relative z-10 max-w-lg mx-4 rounded-3xl border-4 border-white bg-black/75 p-7 text-center shadow-2xl animate-bounce">
          <Crown className="w-20 h-20 mx-auto text-amber-300 drop-shadow-[0_0_20px_rgba(253,224,71,0.9)]" aria-hidden="true" />
          <h1 className="mt-3 font-display text-2xl sm:text-4xl font-black tracking-wide text-white uppercase">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-sm text-amber-200 font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono font-bold text-white drop-shadow">
          Tap anywhere to close party
        </span>
      </div>
    );
  }

  // Default: 'skull_666'
  return (
    <div
      onClick={onDismiss}
      role="alertdialog"
      aria-modal="true"
      aria-label="Skull Error 666 jumpscare"
      className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-strobe-red"
    >
      <div className="absolute inset-0 bg-red-600/40 mix-blend-color-dodge animate-pulse pointer-events-none" />
      <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center animate-sq8-fx-lunge">
        <div className="relative">
          <div className="absolute -inset-6 bg-red-600 rounded-full blur-2xl opacity-75 animate-pulse" />
          <Skull className="w-48 h-48 sm:w-64 sm:h-64 text-red-500 drop-shadow-[0_0_35px_rgba(239,68,68,1)] animate-bounce" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-mono text-3xl sm:text-5xl font-black tracking-widest text-red-500 uppercase drop-shadow-[0_0_15px_rgba(255,0,0,1)]">
          {displayHeadline}
        </h1>
        <p className="mt-2 font-mono text-sm sm:text-lg text-white font-bold tracking-wider uppercase opacity-95">
          {displayMessage}
        </p>
      </div>
    </div>
  );
};
