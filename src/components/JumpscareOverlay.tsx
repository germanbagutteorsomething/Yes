import React, { useEffect, useState } from 'react';
import { BatteryWarning, Bug, Crown, Loader2, Siren, Skull, Terminal, Zap } from 'lucide-react';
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

const WATCHER_EYE_COORDS = [
  { top: '8%', left: '8%', delay: '0.02s', size: 'w-20 sm:w-28', color: '#ef4444' },
  { top: '10%', left: '68%', delay: '0.18s', size: 'w-24 sm:w-32', color: '#f43f5e' },
  { top: '18%', left: '36%', delay: '0.32s', size: 'w-16 sm:w-24', color: '#f59e0b' },
  { top: '32%', left: '12%', delay: '0.45s', size: 'w-24 sm:w-36', color: '#dc2626' },
  { top: '36%', left: '74%', delay: '0.1s', size: 'w-20 sm:w-28', color: '#ef4444' },
  { top: '52%', left: '4%', delay: '0.26s', size: 'w-16 sm:w-24', color: '#fb7185' },
  { top: '62%', left: '26%', delay: '0.4s', size: 'w-20 sm:w-28', color: '#ef4444' },
  { top: '66%', left: '66%', delay: '0.14s', size: 'w-24 sm:w-32', color: '#f59e0b' },
  { top: '76%', left: '8%', delay: '0.34s', size: 'w-20 sm:w-28', color: '#dc2626' },
  { top: '80%', left: '46%', delay: '0.22s', size: 'w-16 sm:w-24', color: '#f43f5e' },
  { top: '44%', left: '44%', delay: '0.06s', size: 'w-32 sm:w-44', color: '#ef4444' },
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
  const [countdown, setCountdown] = useState(3);
  const [batteryPhase, setBatteryPhase] = useState<'dead' | 'reveal'>('dead');
  const onDismissRef = React.useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    const stopAudio = playPrankEffectAudio(effectId);
    triggerHaptic([80, 35, 110, 35, 150]);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismissRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const timer = window.setTimeout(() => {
      onDismissRef.current();
    }, def.durationMs);

    return () => {
      stopAudio();
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
    };
  }, [def.durationMs, effectId]);

  useEffect(() => {
    if (effectId !== 'fake_bsod') return;
    setBsodPercent(0);
    const interval = window.setInterval(() => {
      setBsodPercent((prev) => (prev >= 100 ? 100 : Math.min(100, prev + 14)));
    }, 340);
    return () => window.clearInterval(interval);
  }, [effectId]);

  useEffect(() => {
    if (effectId !== 'siren_lockdown') return;
    setCountdown(3);
    const interval = window.setInterval(() => {
      setCountdown((prev) => (prev <= 0 ? 0 : prev - 1));
    }, 850);
    return () => window.clearInterval(interval);
  }, [effectId]);

  useEffect(() => {
    if (effectId !== 'fake_battery') return;
    setBatteryPhase('dead');
    const timer = window.setTimeout(() => {
      setBatteryPhase('reveal');
    }, 2400);
    return () => window.clearTimeout(timer);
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

  if (effectId === 'blood_ghost') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Screaming Banshee jumpscare"
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-strobe-white"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_25%,rgba(127,29,29,0.75)_100%)] pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center animate-sq8-fx-lunge">
          <svg viewBox="0 0 220 260" className="w-56 sm:w-72 h-auto drop-shadow-[0_0_40px_rgba(255,255,255,0.65)]" aria-hidden="true">
            <path
              d="M40 120 Q40 20 110 18 Q180 20 180 120 L190 220 Q168 192 146 232 Q128 200 110 240 Q92 200 74 232 Q52 192 30 220 Z"
              fill="#e4e4e7"
            />
            <ellipse cx="78" cy="104" rx="22" ry="30" fill="#09090b" />
            <ellipse cx="142" cy="104" rx="22" ry="30" fill="#09090b" />
            <circle cx="80" cy="112" r="4" fill="#ef4444" />
            <circle cx="140" cy="112" r="4" fill="#ef4444" />
            <path d="M72 98 L68 158 M148 98 L152 162" stroke="#991b1b" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
            <ellipse cx="110" cy="176" rx="28" ry="44" fill="#09090b" />
            <path d="M90 152 L98 164 L106 150 L114 164 L122 150 L130 164" stroke="#f4f4f5" strokeWidth="3" fill="none" />
          </svg>
          <h1 className="mt-3 font-mono text-3xl sm:text-5xl font-black tracking-[0.2em] text-red-500 uppercase drop-shadow-[0_0_20px_rgba(239,68,68,1)]">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-zinc-100 font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono text-white/45">Tap anywhere to close</span>
      </div>
    );
  }

  if (effectId === 'weeping_doll') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Porcelain Nightmare jumpscare"
        className="fixed inset-0 z-[999999] bg-stone-950 flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-strobe-sepia"
      >
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center animate-sq8-fx-lunge">
          <svg viewBox="0 0 220 220" className="w-56 sm:w-68 h-auto drop-shadow-[0_0_30px_rgba(251,191,36,0.45)]" aria-hidden="true">
            <ellipse cx="110" cy="110" rx="82" ry="92" fill="#e7e5e4" stroke="#292524" strokeWidth="5" />
            {/* Porcelain cracks */}
            <path d="M58 40 L74 78 L64 114 M152 38 L142 66 L160 98 M112 20 L106 54" stroke="#1c1917" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            {/* Hollow button eyes */}
            <circle cx="76" cy="96" r="22" fill="#0c0a09" />
            <circle cx="144" cy="96" r="22" fill="#0c0a09" />
            <circle cx="71" cy="91" r="4" fill="#d6d3d1" />
            <circle cx="81" cy="101" r="4" fill="#d6d3d1" />
            <circle cx="139" cy="91" r="4" fill="#d6d3d1" />
            <circle cx="149" cy="101" r="4" fill="#d6d3d1" />
            {/* Black tears */}
            <path d="M76 116 L72 178 M144 116 L149 170" stroke="#0c0a09" strokeWidth="8" strokeLinecap="round" opacity="0.9" />
            {/* Rosy cracked cheeks */}
            <circle cx="52" cy="128" r="11" fill="#be123c" opacity="0.35" />
            <circle cx="168" cy="128" r="11" fill="#be123c" opacity="0.35" />
            {/* Stitched grin */}
            <path d="M62 150 Q110 198 158 150" stroke="#0c0a09" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path d="M78 154 L76 172 M94 162 L94 182 M110 165 L110 185 M126 162 L126 182 M142 154 L144 172" stroke="#0c0a09" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
          <h1 className="mt-4 font-mono text-2xl sm:text-4xl font-black tracking-widest text-amber-200 uppercase drop-shadow-[0_0_16px_rgba(251,191,36,0.75)]">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-stone-200 font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono text-white/45">Tap anywhere to close</span>
      </div>
    );
  }

  if (effectId === 'checkmate_reaper') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Grim Reaper King jumpscare"
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.28),transparent_62%)] pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center animate-sq8-fx-lunge">
          <svg viewBox="0 0 260 240" className="w-60 sm:w-72 h-auto drop-shadow-[0_0_32px_rgba(16,185,129,0.8)]" aria-hidden="true">
            {/* Crossed scythes */}
            <path d="M22 216 L208 32" stroke="#71717a" strokeWidth="9" strokeLinecap="round" />
            <path d="M238 216 L52 32" stroke="#71717a" strokeWidth="9" strokeLinecap="round" />
            <path d="M206 30 Q242 22 248 82 Q216 58 188 52 Z" fill="#e4e4e7" />
            <path d="M54 30 Q18 22 12 82 Q44 58 72 52 Z" fill="#e4e4e7" />
            {/* Hooded cloak */}
            <path d="M130 22 Q56 64 46 218 L214 218 Q204 64 130 22 Z" fill="#09090b" stroke="#10b981" strokeWidth="4" />
            <ellipse cx="130" cy="118" rx="44" ry="56" fill="#020617" />
            {/* Glowing reaper eyes */}
            <path d="M98 112 L120 120 L98 126 Z" fill="#34d399" />
            <path d="M162 112 L140 120 L162 126 Z" fill="#34d399" />
            {/* Skeletal jaw */}
            <path d="M108 150 L152 150 M116 150 L116 164 M130 150 L130 166 M144 150 L144 164" stroke="#a1a1aa" strokeWidth="4" strokeLinecap="round" />
          </svg>
          <h1 className="mt-3 font-mono text-2xl sm:text-4xl font-black tracking-widest text-emerald-400 uppercase drop-shadow-[0_0_18px_rgba(16,185,129,0.95)]">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-zinc-100 font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono text-white/45">Tap anywhere to close</span>
      </div>
    );
  }

  if (effectId === 'watcher_eyes') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Thousand Eyes jumpscare"
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        {WATCHER_EYE_COORDS.map((eye, idx) => (
          <svg
            key={idx}
            viewBox="0 0 120 56"
            style={{ top: eye.top, left: eye.left, animationDelay: eye.delay }}
            className={`absolute pointer-events-none h-auto animate-sq8-fx-blink-eye drop-shadow-[0_0_20px_rgba(239,68,68,0.85)] ${eye.size}`}
            aria-hidden="true"
          >
            <path d="M6 28 Q60 -8 114 28 Q60 64 6 28 Z" fill={eye.color} />
            <ellipse cx="60" cy="28" rx="14" ry="20" fill="#09090b" />
            <circle cx="64" cy="22" r="4.5" fill="#fef2f2" />
          </svg>
        ))}
        <div className="relative z-10 max-w-lg mx-4 rounded-2xl bg-black/80 border border-red-700/70 px-6 py-4 text-center backdrop-blur-[2px]">
          <h1 className="font-mono text-2xl sm:text-4xl font-black tracking-widest text-red-500 uppercase drop-shadow-[0_0_16px_rgba(239,68,68,1)]">
            {displayHeadline}
          </h1>
          <p className="mt-1.5 font-mono text-xs sm:text-base text-rose-100 font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono text-white/45">Tap anywhere to close</span>
      </div>
    );
  }

  if (effectId === 'demon_static') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Cursed VHS Tape jumpscare"
        className="fixed inset-0 z-[999999] bg-zinc-950 flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-glitch"
      >
        <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(255,255,255,0.2)_0px,rgba(255,255,255,0.06)_2px,rgba(0,0,0,0.65)_4px,rgba(0,0,0,0.9)_6px)] animate-sq8-fx-vhs-roll" />
        <div className="absolute top-6 left-6 right-6 flex items-center justify-between font-mono text-sm sm:text-lg font-bold text-white/90 tracking-widest">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-red-600 animate-pulse" />
            <span>REC</span>
          </span>
          <span>CH-03 · SP</span>
        </div>
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center animate-sq8-fx-lunge">
          <svg viewBox="0 0 220 220" className="w-48 sm:w-64 h-auto opacity-95 drop-shadow-[0_0_24px_rgba(255,255,255,0.5)]" aria-hidden="true">
            <path d="M46 68 L28 16 L84 48 L136 48 L192 16 L174 68 Q196 120 176 178 Q110 212 44 178 Q24 120 46 68 Z" fill="#09090b" stroke="#f4f4f5" strokeWidth="4" />
            <circle cx="80" cy="108" r="14" fill="#fafafa" />
            <circle cx="140" cy="108" r="14" fill="#fafafa" />
            <circle cx="80" cy="108" r="5" fill="#dc2626" />
            <circle cx="140" cy="108" r="5" fill="#dc2626" />
            <path d="M74 156 L92 146 L110 160 L128 146 L146 156" stroke="#fafafa" strokeWidth="6" fill="none" strokeLinejoin="round" />
          </svg>
          <h1 className="mt-3 font-mono text-2xl sm:text-4xl font-black tracking-widest text-white uppercase drop-shadow-[2px_2px_0_#ef4444]">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-red-400 font-bold tracking-wider uppercase">
            {displayMessage}
          </p>
        </div>
        <div className="absolute bottom-6 font-mono text-xs text-white/60">
          03:33:14 · TAP ANYWHERE TO EJECT
        </div>
      </div>
    );
  }

  if (effectId === 'cracked_glass') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Shattered screen prank"
        className="fixed inset-0 z-[999999] bg-slate-950/90 backdrop-blur-[2px] flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        {/* Full-screen spiderweb crack SVG */}
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none animate-sq8-fx-shatter"
          aria-hidden="true"
        >
          <g stroke="rgba(255,255,255,0.92)" strokeWidth="3.5" fill="none">
            <path d="M500 460 L120 80 L40 0" />
            <path d="M500 460 L290 120 L210 0" />
            <path d="M500 460 L530 140 L600 0" />
            <path d="M500 460 L780 180 L980 60" />
            <path d="M500 460 L860 440 L1000 410" />
            <path d="M500 460 L820 710 L1000 940" />
            <path d="M500 460 L560 760 L590 1000" />
            <path d="M500 460 L260 720 L40 960" />
            <path d="M500 460 L140 520 L0 590" />
          </g>
          <g stroke="rgba(224,242,254,0.72)" strokeWidth="2.2" fill="none">
            <polygon points="445,410 515,392 565,435 552,505 478,525 432,475" />
            <polygon points="365,330 520,295 660,360 685,510 560,625 385,595 315,465" />
            <polygon points="240,210 525,165 785,240 845,510 685,735 305,710 155,480" />
          </g>
          <circle cx="500" cy="460" r="22" fill="rgba(255,255,255,0.9)" />
        </svg>
        <div className="relative z-10 max-w-md mx-4 rounded-2xl border-2 border-sky-200/80 bg-slate-950/85 px-6 py-5 text-center shadow-2xl">
          <h1 className="font-mono text-2xl sm:text-3xl font-black tracking-wider text-sky-200 uppercase">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-sm text-white font-bold uppercase">
            {displayMessage}
          </p>
          <span className="mt-3 inline-block text-[11px] font-mono text-sky-300/80">
            Tap anywhere to dismiss
          </span>
        </div>
      </div>
    );
  }

  if (effectId === 'siren_lockdown') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Nuclear Alert 999 scare"
        className="fixed inset-0 z-[999999] flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-strobe-amber"
      >
        <div className="pointer-events-none absolute top-0 left-0 right-0 h-5 bg-[repeating-linear-gradient(45deg,#f59e0b_0px,#f59e0b_20px,#09090b_20px,#09090b_40px)]" />
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-5 bg-[repeating-linear-gradient(45deg,#f59e0b_0px,#f59e0b_20px,#09090b_20px,#09090b_40px)]" />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <Siren className="w-28 h-28 sm:w-36 sm:h-36 text-amber-300 drop-shadow-[0_0_32px_rgba(251,191,36,0.95)] animate-bounce" aria-hidden="true" />
          <div className="mt-2 font-mono text-6xl sm:text-8xl font-black tabular-nums text-white drop-shadow-[0_0_24px_rgba(239,68,68,1)]">
            00:0{countdown}
          </div>
          <h1 className="mt-2 font-mono text-2xl sm:text-4xl font-black tracking-widest text-amber-200 uppercase">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-white font-bold tracking-wider uppercase">
            {countdown === 0 ? 'PRANKED! ALL SYSTEMS NORMAL.' : displayMessage}
          </p>
        </div>
      </div>
    );
  }

  if (effectId === 'fake_battery') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Fake 0% battery shutdown prank"
        className="fixed inset-0 z-[999999] bg-black text-white flex flex-col items-center justify-center px-6 cursor-pointer select-none"
      >
        {batteryPhase === 'dead' ? (
          <div className="flex flex-col items-center text-center space-y-5">
            <BatteryWarning className="w-24 h-24 text-red-500 animate-pulse" aria-hidden="true" />
            <div className="flex items-center gap-2.5 text-sm sm:text-base text-zinc-300 font-medium">
              <Loader2 className="w-4 h-4 animate-spin text-zinc-400" aria-hidden="true" />
              <span>{displayHeadline}</span>
            </div>
            <p className="text-xs text-zinc-500 max-w-xs">{displayMessage}</p>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center space-y-3 animate-sq8-fx-lunge">
            <BatteryWarning className="w-20 h-20 text-emerald-400" aria-hidden="true" />
            <h1 className="font-display text-3xl sm:text-4xl font-black text-white">
              GOTCHA!
            </h1>
            <p className="text-sm text-zinc-300">
              Your battery is totally fine — you just got pranked on SquareEight.
            </p>
            <span className="text-[11px] font-mono text-zinc-500">Tap anywhere to close</span>
          </div>
        )}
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
