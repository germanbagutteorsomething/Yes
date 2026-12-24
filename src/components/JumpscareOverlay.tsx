import React, { useEffect, useState } from 'react';
import {
  Ban,
  BatteryWarning,
  Binary,
  Bird,
  Bug,
  Crown,
  Disc3,
  Gift,
  Loader2,
  RefreshCw,
  Siren,
  Terminal,
  Trophy,
  WifiOff,
  Zap,
} from 'lucide-react';
import scareBansheeImg from '../assets/images/scare_banshee_wraith_1798116761675.jpg';
import scareGlitchJesterImg from '../assets/images/scare_glitch_jester_1798116762871.jpg';
import scareGrimReaperImg from '../assets/images/scare_grim_reaper_1798116765924.jpg';
import scarePorcelainDollImg from '../assets/images/scare_porcelain_doll_1798116763372.jpg';
import scareShadowEyesImg from '../assets/images/scare_shadow_eyes_1798116763580.jpg';
import scareSkullImg from '../assets/images/scare_skull_horror_1798116762374.jpg';
import scareSpiderMacroImg from '../assets/images/scare_spider_macro_1798116777455.jpg';
import scareVhsDemonImg from '../assets/images/scare_vhs_demon_1798116777881.jpg';
import { getPrankEffectDef, type PrankEffectId } from '../types/prankFx';
import { triggerHaptic } from '../utils/haptics';
import { playPrankEffectAudio } from '../utils/prankAudio';

const HORROR_IMAGE_URLS = [
  scareBansheeImg,
  scareGlitchJesterImg,
  scareGrimReaperImg,
  scarePorcelainDollImg,
  scareShadowEyesImg,
  scareSkullImg,
  scareSpiderMacroImg,
  scareVhsDemonImg,
];

const HorrorAtmosphere: React.FC<{
  tintClass?: string;
  invertColorClass?: string;
  scanlineOpacityClass?: string;
}> = ({
  tintClass = 'bg-[radial-gradient(circle_at_center,transparent_22%,rgba(0,0,0,0.88)_78%,rgba(0,0,0,0.98)_100%)]',
  invertColorClass = 'bg-white',
  scanlineOpacityClass = 'opacity-45',
}) => (
  <>
    <div className={`pointer-events-none absolute inset-0 z-[2] ${tintClass} animate-sq8-fx-vignette`} />
    <div
      className={`pointer-events-none absolute inset-0 z-[3] ${scanlineOpacityClass} bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.55)_0px,rgba(0,0,0,0.55)_2px,transparent_2px,transparent_5px)]`}
    />
    <div
      className={`pointer-events-none absolute inset-0 z-[4] ${invertColorClass} mix-blend-difference animate-sq8-fx-invert-flash`}
    />
  </>
);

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
  { top: '6%', left: '5%', delay: '0.02s', size: 'w-28 sm:w-40', rotate: '-rotate-6' },
  { top: '8%', left: '62%', delay: '0.18s', size: 'w-32 sm:w-44', rotate: 'rotate-6' },
  { top: '18%', left: '32%', delay: '0.32s', size: 'w-24 sm:w-32', rotate: 'rotate-3' },
  { top: '30%', left: '10%', delay: '0.45s', size: 'w-32 sm:w-48', rotate: '-rotate-3' },
  { top: '34%', left: '68%', delay: '0.1s', size: 'w-28 sm:w-40', rotate: 'rotate-12' },
  { top: '50%', left: '2%', delay: '0.26s', size: 'w-24 sm:w-36', rotate: '-rotate-12' },
  { top: '60%', left: '24%', delay: '0.4s', size: 'w-28 sm:w-40', rotate: 'rotate-3' },
  { top: '64%', left: '60%', delay: '0.14s', size: 'w-32 sm:w-44', rotate: '-rotate-6' },
  { top: '74%', left: '6%', delay: '0.34s', size: 'w-28 sm:w-36', rotate: 'rotate-6' },
  { top: '78%', left: '42%', delay: '0.22s', size: 'w-24 sm:w-32', rotate: '-rotate-3' },
];

const MATRIX_COLUMNS = [
  { left: '4%', delay: '0s', text: '01011001 10101110 00110101 11001010' },
  { left: '12%', delay: '0.4s', text: '11001010 01110010 10110100 01001101' },
  { left: '21%', delay: '0.9s', text: '00110110 11010011 01011010 10101010' },
  { left: '31%', delay: '0.2s', text: '10111000 01001011 11100101 00111001' },
  { left: '41%', delay: '1.1s', text: '01100101 10011010 01010111 11000101' },
  { left: '51%', delay: '0.6s', text: '11010101 00101100 10110011 01110100' },
  { left: '61%', delay: '1.3s', text: '01001101 11010110 00101011 10100111' },
  { left: '71%', delay: '0.3s', text: '10100110 01111000 11001101 01010010' },
  { left: '81%', delay: '0.8s', text: '00111100 10101011 01101001 11010100' },
  { left: '91%', delay: '0.15s', text: '11011010 01000111 10111001 00110110' },
];

const DUCK_COORDS = [
  { top: '12%', left: '16%', delay: '0s', scale: 'scale-100' },
  { top: '20%', left: '72%', delay: '0.3s', scale: 'scale-125' },
  { top: '52%', left: '12%', delay: '0.5s', scale: 'scale-90' },
  { top: '56%', left: '78%', delay: '0.15s', scale: 'scale-110' },
  { top: '34%', left: '44%', delay: '0.65s', scale: 'scale-125' },
  { top: '70%', left: '42%', delay: '0.4s', scale: 'scale-95' },
];

const EQ_BARS = [
  { delay: '0s', color: 'bg-fuchsia-400' },
  { delay: '0.12s', color: 'bg-cyan-400' },
  { delay: '0.24s', color: 'bg-amber-300' },
  { delay: '0.08s', color: 'bg-pink-400' },
  { delay: '0.3s', color: 'bg-emerald-400' },
  { delay: '0.18s', color: 'bg-violet-400' },
  { delay: '0.28s', color: 'bg-sky-400' },
  { delay: '0.05s', color: 'bg-rose-400' },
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
  const [updatePercent, setUpdatePercent] = useState(99);
  const [prankRevealed, setPrankRevealed] = useState(false);
  const [showDismissHint, setShowDismissHint] = useState(false);
  const onDismissRef = React.useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    HORROR_IMAGE_URLS.forEach((src) => {
      const img = new Image();
      img.decoding = 'sync';
      img.src = src;
    });
  }, []);

  useEffect(() => {
    setShowDismissHint(false);
    const hintTimer = window.setTimeout(() => {
      setShowDismissHint(true);
    }, 1500);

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
      window.clearTimeout(hintTimer);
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

  useEffect(() => {
    if (effectId !== 'fake_update') return;
    setUpdatePercent(99);
    const timer = window.setTimeout(() => {
      setUpdatePercent(101);
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [effectId]);

  useEffect(() => {
    if (
      effectId !== 'fake_wifi' &&
      effectId !== 'fake_chess_ban' &&
      effectId !== 'fake_jackpot'
    ) {
      return;
    }
    setPrankRevealed(false);
    const delayMs = effectId === 'fake_wifi' ? 2200 : 2350;
    const timer = window.setTimeout(() => {
      setPrankRevealed(true);
    }, delayMs);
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
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-end pb-14 sm:pb-16 overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        <img
          src={scareShadowEyesImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center brightness-110 contrast-125 animate-sq8-fx-horror-slam"
        />
        <HorrorAtmosphere
          tintClass="bg-[radial-gradient(circle_at_center,transparent_18%,rgba(127,29,29,0.58)_65%,rgba(0,0,0,0.98)_100%)]"
          invertColorClass="bg-red-50"
        />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <h1 className="font-mono text-3xl sm:text-5xl font-black tracking-[0.22em] text-red-500 uppercase animate-sq8-fx-chromatic">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-red-100 font-bold tracking-widest uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            {displayMessage}
          </p>
        </div>
        {showDismissHint && (
          <span className="absolute bottom-4 z-10 text-[11px] font-mono text-white/40 tracking-wider">
            Tap anywhere to close
          </span>
        )}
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
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-end pb-14 sm:pb-16 overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        <img
          src={scareGlitchJesterImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center contrast-125 saturate-150 animate-sq8-fx-horror-slam"
        />
        <div className="pointer-events-none absolute inset-0 z-[1] mix-blend-color opacity-40 animate-sq8-fx-strobe-neon" />
        <HorrorAtmosphere
          tintClass="bg-[radial-gradient(circle_at_center,transparent_20%,rgba(88,28,135,0.52)_68%,rgba(0,0,0,0.96)_100%)]"
          invertColorClass="bg-fuchsia-100"
        />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <h1 className="font-mono text-3xl sm:text-5xl font-black tracking-[0.2em] text-fuchsia-200 uppercase animate-sq8-fx-chromatic">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-cyan-100 font-bold tracking-widest uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            {displayMessage}
          </p>
        </div>
        {showDismissHint && (
          <span className="absolute bottom-4 z-10 text-[11px] font-mono text-white/45 tracking-wider">
            Tap anywhere to close
          </span>
        )}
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
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-end pb-14 sm:pb-16 overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        <img
          src={scareSpiderMacroImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center contrast-135 brightness-110 animate-sq8-fx-horror-slam"
        />
        {SPIDER_COORDS.map((sp, idx) => (
          <div
            key={idx}
            style={{ top: sp.top, left: sp.left, animationDelay: sp.delay }}
            className={`absolute z-[2] pointer-events-none text-stone-950/90 animate-sq8-fx-spider ${sp.scale}`}
          >
            <Bug className="w-16 h-16 drop-shadow-[0_0_16px_rgba(220,38,38,0.85)]" aria-hidden="true" />
          </div>
        ))}
        <HorrorAtmosphere
          tintClass="bg-[radial-gradient(circle_at_center,transparent_20%,rgba(69,10,10,0.55)_70%,rgba(0,0,0,0.97)_100%)]"
          invertColorClass="bg-amber-50"
        />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <h1 className="font-mono text-3xl sm:text-5xl font-black tracking-[0.2em] text-amber-200 uppercase animate-sq8-fx-chromatic">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-white font-bold tracking-widest uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            {displayMessage}
          </p>
        </div>
        {showDismissHint && (
          <span className="absolute bottom-4 z-10 text-[11px] font-mono text-white/45 tracking-wider">
            Tap anywhere to close
          </span>
        )}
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
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-end pb-14 sm:pb-16 overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        <img
          src={scareBansheeImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center contrast-135 brightness-110 animate-sq8-fx-horror-slam"
        />
        <div className="pointer-events-none absolute inset-0 z-[1] mix-blend-screen opacity-25 animate-sq8-fx-strobe-white" />
        <HorrorAtmosphere
          tintClass="bg-[radial-gradient(circle_at_center,transparent_22%,rgba(127,29,29,0.68)_72%,rgba(0,0,0,0.98)_100%)]"
          invertColorClass="bg-white"
        />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <h1 className="font-mono text-3xl sm:text-5xl font-black tracking-[0.22em] text-red-500 uppercase animate-sq8-fx-chromatic">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-zinc-100 font-bold tracking-widest uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            {displayMessage}
          </p>
        </div>
        {showDismissHint && (
          <span className="absolute bottom-4 z-10 text-[11px] font-mono text-white/40 tracking-wider">
            Tap anywhere to close
          </span>
        )}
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
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-end pb-14 sm:pb-16 overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        <img
          src={scarePorcelainDollImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center contrast-130 sepia-[0.22] animate-sq8-fx-horror-slam"
        />
        <div className="pointer-events-none absolute inset-0 z-[1] mix-blend-overlay opacity-35 animate-sq8-fx-strobe-sepia" />
        <HorrorAtmosphere
          tintClass="bg-[radial-gradient(circle_at_center,transparent_20%,rgba(68,64,60,0.55)_68%,rgba(0,0,0,0.98)_100%)]"
          invertColorClass="bg-amber-50"
        />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <h1 className="font-mono text-3xl sm:text-5xl font-black tracking-[0.2em] text-amber-200 uppercase animate-sq8-fx-chromatic">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-stone-100 font-bold tracking-widest uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            {displayMessage}
          </p>
        </div>
        {showDismissHint && (
          <span className="absolute bottom-4 z-10 text-[11px] font-mono text-white/40 tracking-wider">
            Tap anywhere to close
          </span>
        )}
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
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-end pb-14 sm:pb-16 overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        <img
          src={scareGrimReaperImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center contrast-130 brightness-105 animate-sq8-fx-horror-slam"
        />
        <HorrorAtmosphere
          tintClass="bg-[radial-gradient(circle_at_center,transparent_20%,rgba(6,78,59,0.58)_68%,rgba(0,0,0,0.98)_100%)]"
          invertColorClass="bg-emerald-50"
        />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <h1 className="font-mono text-3xl sm:text-5xl font-black tracking-[0.2em] text-emerald-300 uppercase animate-sq8-fx-chromatic">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-zinc-100 font-bold tracking-widest uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            {displayMessage}
          </p>
        </div>
        {showDismissHint && (
          <span className="absolute bottom-4 z-10 text-[11px] font-mono text-white/40 tracking-wider">
            Tap anywhere to close
          </span>
        )}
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
        <img
          src={scareShadowEyesImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55 contrast-140 brightness-95 animate-sq8-fx-horror-slam"
        />
        {WATCHER_EYE_COORDS.map((eye, idx) => (
          <img
            key={idx}
            src={scareShadowEyesImg}
            alt=""
            aria-hidden="true"
            style={{ top: eye.top, left: eye.left, animationDelay: eye.delay }}
            className={`absolute z-[2] pointer-events-none h-14 sm:h-20 object-cover object-center rounded-full border border-red-900/50 brightness-125 contrast-150 drop-shadow-[0_0_24px_rgba(220,38,38,0.95)] animate-sq8-fx-blink-eye ${eye.size} ${eye.rotate}`}
          />
        ))}
        <HorrorAtmosphere
          tintClass="bg-[radial-gradient(circle_at_center,transparent_22%,rgba(127,29,29,0.58)_74%,rgba(0,0,0,0.97)_100%)]"
          invertColorClass="bg-red-50"
        />
        <div className="relative z-10 max-w-lg mx-4 rounded-xl bg-black/80 border border-red-800/80 px-6 py-4 text-center backdrop-blur-[2px] shadow-[0_0_40px_rgba(220,38,38,0.45)]">
          <h1 className="font-mono text-2xl sm:text-4xl font-black tracking-[0.2em] text-red-500 uppercase animate-sq8-fx-chromatic">
            {displayHeadline}
          </h1>
          <p className="mt-1.5 font-mono text-xs sm:text-base text-rose-100 font-bold tracking-widest uppercase">
            {displayMessage}
          </p>
        </div>
        {showDismissHint && (
          <span className="absolute bottom-4 z-10 text-[11px] font-mono text-white/40 tracking-wider">
            Tap anywhere to close
          </span>
        )}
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
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-end pb-16 sm:pb-20 overflow-hidden cursor-pointer select-none animate-sq8-fx-glitch"
      >
        <img
          src={scareVhsDemonImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center contrast-140 saturate-75 animate-sq8-fx-horror-slam"
        />
        <div className="pointer-events-none absolute inset-0 z-[1] opacity-40 bg-[repeating-linear-gradient(0deg,rgba(255,255,255,0.28)_0px,rgba(255,255,255,0.06)_2px,rgba(0,0,0,0.72)_4px,rgba(0,0,0,0.92)_6px)] animate-sq8-fx-vhs-roll" />
        <HorrorAtmosphere
          tintClass="bg-[radial-gradient(circle_at_center,transparent_18%,rgba(0,0,0,0.72)_72%,rgba(0,0,0,0.98)_100%)]"
          invertColorClass="bg-white"
        />
        <div className="absolute top-6 left-6 right-6 z-10 flex items-center justify-between font-mono text-sm sm:text-lg font-bold text-white/95 tracking-widest drop-shadow-[0_2px_6px_rgba(0,0,0,1)]">
          <span className="flex items-center gap-2">
            <span className="h-3.5 w-3.5 rounded-full bg-red-600 animate-pulse shadow-[0_0_12px_rgba(239,68,68,1)]" />
            <span>REC</span>
          </span>
          <span>CH-03 · SP</span>
        </div>
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <h1 className="font-mono text-3xl sm:text-5xl font-black tracking-[0.2em] text-white uppercase animate-sq8-fx-chromatic">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-base text-red-400 font-bold tracking-widest uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
            {displayMessage}
          </p>
        </div>
        <div className="absolute bottom-5 z-10 font-mono text-xs text-white/70 tracking-wider">
          03:33:14{showDismissHint ? ' · TAP ANYWHERE TO EJECT' : ''}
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
        className="fixed inset-0 z-[999999] bg-slate-950/92 backdrop-blur-[2px] flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
      >
        <div className="pointer-events-none absolute inset-0 z-[1] bg-white mix-blend-difference animate-sq8-fx-invert-flash" />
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
        <div className="relative z-10 max-w-md mx-4 rounded-2xl border-2 border-sky-200/80 bg-slate-950/90 px-6 py-5 text-center shadow-2xl">
          <h1 className="font-mono text-2xl sm:text-3xl font-black tracking-wider text-sky-200 uppercase animate-sq8-fx-chromatic">
            {displayHeadline}
          </h1>
          <p className="mt-2 font-mono text-xs sm:text-sm text-white font-bold uppercase">
            {displayMessage}
          </p>
          {showDismissHint && (
            <span className="mt-3 inline-block text-[11px] font-mono text-sky-300/75">
              Tap anywhere to dismiss
            </span>
          )}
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
        <HorrorAtmosphere
          tintClass="bg-[radial-gradient(circle_at_center,transparent_25%,rgba(127,29,29,0.55)_76%,rgba(0,0,0,0.92)_100%)]"
          invertColorClass="bg-amber-50"
          scanlineOpacityClass="opacity-35"
        />
        <div className="pointer-events-none absolute top-0 left-0 right-0 z-[5] h-5 bg-[repeating-linear-gradient(45deg,#f59e0b_0px,#f59e0b_20px,#09090b_20px,#09090b_40px)]" />
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-[5] h-5 bg-[repeating-linear-gradient(45deg,#f59e0b_0px,#f59e0b_20px,#09090b_20px,#09090b_40px)]" />
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
          <Siren className="w-28 h-28 sm:w-36 sm:h-36 text-amber-300 drop-shadow-[0_0_32px_rgba(251,191,36,0.95)] animate-bounce" aria-hidden="true" />
          <div className="mt-2 font-mono text-6xl sm:text-8xl font-black tabular-nums text-white drop-shadow-[0_0_24px_rgba(239,68,68,1)]">
            00:0{countdown}
          </div>
          <h1 className="mt-2 font-mono text-2xl sm:text-4xl font-black tracking-widest text-amber-200 uppercase animate-sq8-fx-chromatic">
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

  if (effectId === 'fake_update') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Fake system update prank"
        className="fixed inset-0 z-[999999] bg-[#0067C0] text-white flex flex-col items-center justify-center px-6 cursor-pointer select-none text-center"
      >
        <div className="space-y-5 max-w-md">
          {updatePercent <= 100 ? (
            <Loader2 className="w-12 h-12 mx-auto animate-spin text-white" aria-hidden="true" />
          ) : (
            <RefreshCw className="w-12 h-12 mx-auto text-amber-200 animate-bounce" aria-hidden="true" />
          )}
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-light tracking-tight">
              {updatePercent > 100 ? 'GOTCHA! PRANKED!' : displayHeadline}
            </h1>
            <p className="text-lg sm:text-xl font-mono font-semibold tabular-nums">
              {updatePercent}% complete
            </p>
          </div>
          <p className="text-xs sm:text-sm text-sky-100/90">
            {updatePercent > 100
              ? 'No update needed — your device is totally fine. Tap to dismiss.'
              : displayMessage}
          </p>
        </div>
      </div>
    );
  }

  if (effectId === 'fake_wifi') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Fake no internet prank"
        className="fixed inset-0 z-[999999] bg-stone-100 dark:bg-[#202124] text-stone-900 dark:text-stone-100 flex items-center justify-center px-6 cursor-pointer select-none"
      >
        <div className="max-w-md w-full space-y-4">
          <WifiOff
            className={`w-16 h-16 ${prankRevealed ? 'text-emerald-500' : 'text-stone-500 dark:text-stone-400'}`}
            aria-hidden="true"
          />
          <h1 className="text-2xl sm:text-3xl font-semibold">
            {prankRevealed ? 'Relax — your Wi-Fi is fine!' : displayHeadline}
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {prankRevealed
              ? 'You just got pranked on SquareEight. Tap anywhere to keep playing.'
              : displayMessage}
          </p>
          <div className="pt-2 flex items-center gap-3">
            <span className="inline-flex items-center justify-center rounded-full bg-sky-600 px-5 py-2 text-xs font-semibold text-white">
              {prankRevealed ? 'Back to game' : 'Try again'}
            </span>
            <span className="text-[11px] font-mono text-stone-500">
              {prankRevealed ? 'PRANKED' : 'ERR_INTERNET_DISCONNECTED'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (effectId === 'fake_chess_ban') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Fake Elo reset penalty prank"
        className={`fixed inset-0 z-[999999] flex items-center justify-center px-5 cursor-pointer select-none ${
          prankRevealed ? 'bg-amber-950/95' : 'bg-rose-950/95 animate-sq8-fx-shake'
        }`}
      >
        <div
          className={`max-w-md w-full rounded-2xl border-2 p-7 text-center shadow-2xl space-y-4 ${
            prankRevealed
              ? 'border-amber-400 bg-stone-950/90 text-white'
              : 'border-rose-500 bg-black/90 text-white'
          }`}
        >
          {prankRevealed ? (
            <Crown className="w-20 h-20 mx-auto text-amber-300 animate-bounce" aria-hidden="true" />
          ) : (
            <Ban className="w-20 h-20 mx-auto text-rose-500 animate-pulse" aria-hidden="true" />
          )}
          <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-rose-300">
            {prankRevealed ? 'SQUAREEIGHT PRANK' : 'OFFICIAL ACCOUNT NOTICE'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight">
            {prankRevealed ? 'JK! YOUR ELO IS SAFE!' : displayHeadline}
          </h1>
          <p className="text-sm text-stone-300">
            {prankRevealed
              ? 'Nothing was deleted — you totally fell for it!'
              : displayMessage}
          </p>
          <span className="inline-block text-[11px] font-mono text-stone-400">
            Tap anywhere to dismiss
          </span>
        </div>
      </div>
    );
  }

  if (effectId === 'fake_jackpot') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Fake jackpot prank"
        className={`fixed inset-0 z-[999999] flex items-center justify-center overflow-hidden px-5 cursor-pointer select-none ${
          prankRevealed ? 'bg-stone-950/95' : 'bg-gradient-to-br from-amber-500 via-yellow-400 to-orange-500'
        }`}
      >
        {!prankRevealed &&
          CONFETTI_PIECES.map((c, idx) => (
            <span
              key={idx}
              style={{ left: c.left, animationDelay: c.delay }}
              className={`absolute top-0 w-3 h-6 rounded-sm pointer-events-none animate-sq8-fx-confetti ${c.color}`}
            />
          ))}
        <div className="relative z-10 max-w-md w-full rounded-3xl border-4 border-white bg-black/85 p-7 text-center text-white shadow-2xl space-y-4">
          {prankRevealed ? (
            <Gift className="w-16 h-16 mx-auto text-rose-400" aria-hidden="true" />
          ) : (
            <Trophy className="w-20 h-20 mx-auto text-amber-300 animate-bounce" aria-hidden="true" />
          )}
          <h1 className="font-display text-2xl sm:text-4xl font-black uppercase">
            {prankRevealed ? 'NOPE! JUST TROLLED!' : displayHeadline}
          </h1>
          <p className="text-sm font-medium text-amber-100/95">
            {prankRevealed
              ? 'Actual reward: 0 XP and one friendly prank.'
              : displayMessage}
          </p>
          <span className="inline-block rounded-xl bg-amber-400 px-5 py-2 text-xs font-black uppercase text-stone-950">
            {prankRevealed ? 'Tap to close' : 'CLAIM 1,000,000 XP'}
          </span>
        </div>
      </div>
    );
  }

  if (effectId === 'matrix_rain') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Matrix hacked prank"
        className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none"
      >
        {MATRIX_COLUMNS.map((col, idx) => (
          <div
            key={idx}
            style={{ left: col.left, animationDelay: col.delay }}
            className="pointer-events-none absolute top-0 w-4 font-mono text-sm leading-tight text-emerald-400/85 break-all animate-sq8-fx-matrix drop-shadow-[0_0_8px_rgba(16,185,129,0.9)]"
            aria-hidden="true"
          >
            {col.text}
          </div>
        ))}
        <div className="relative z-10 max-w-md mx-4 rounded-2xl border-2 border-emerald-400 bg-black/85 px-6 py-5 text-center shadow-[0_0_40px_rgba(16,185,129,0.5)] space-y-2">
          <Binary className="w-14 h-14 mx-auto text-emerald-400 animate-pulse" aria-hidden="true" />
          <h1 className="font-mono text-2xl sm:text-4xl font-black tracking-widest text-emerald-300 uppercase">
            {displayHeadline}
          </h1>
          <p className="font-mono text-xs sm:text-sm text-emerald-100/90 uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono text-emerald-400/60">
          Tap anywhere to unplug
        </span>
      </div>
    );
  }

  if (effectId === 'rick_wave') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Retro synthwave troll prank"
        className="fixed inset-0 z-[999999] bg-gradient-to-b from-fuchsia-950 via-purple-900 to-indigo-950 flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none px-5 text-center"
      >
        <div className="relative z-10 max-w-lg w-full rounded-3xl border-2 border-fuchsia-300/80 bg-black/65 p-7 backdrop-blur-sm shadow-2xl space-y-5">
          <Disc3 className="w-20 h-20 mx-auto text-fuchsia-300 animate-spin" aria-hidden="true" />
          <div className="flex items-end justify-center gap-1.5 h-16" aria-hidden="true">
            {EQ_BARS.map((bar, idx) => (
              <span
                key={idx}
                style={{ animationDelay: bar.delay }}
                className={`w-3.5 h-full rounded-t-md animate-sq8-fx-eq ${bar.color}`}
              />
            ))}
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-black tracking-wide text-white uppercase">
            {displayHeadline}
          </h1>
          <p className="font-mono text-xs sm:text-sm text-fuchsia-200 font-bold uppercase">
            {displayMessage}
          </p>
          <span className="inline-block text-[11px] font-mono text-white/60">
            Tap anywhere to stop the music
          </span>
        </div>
      </div>
    );
  }

  if (effectId === 'duck_invasion') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Rubber duck invasion prank"
        className="fixed inset-0 z-[999999] bg-gradient-to-b from-sky-400 via-sky-300 to-cyan-200 flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none"
      >
        {DUCK_COORDS.map((duck, idx) => (
          <div
            key={idx}
            style={{ top: duck.top, left: duck.left, animationDelay: duck.delay }}
            className={`absolute pointer-events-none animate-sq8-fx-duck ${duck.scale}`}
            aria-hidden="true"
          >
            <svg viewBox="0 0 100 90" className="w-20 h-20 drop-shadow-lg">
              <ellipse cx="48" cy="58" rx="34" ry="24" fill="#facc15" stroke="#ca8a04" strokeWidth="3" />
              <circle cx="62" cy="30" r="19" fill="#facc15" stroke="#ca8a04" strokeWidth="3" />
              <polygon points="79,28 96,33 79,39" fill="#f97316" />
              <circle cx="67" cy="25" r="3.5" fill="#18181b" />
              <path d="M26 52 Q46 66 64 52" stroke="#eab308" strokeWidth="5" fill="none" strokeLinecap="round" />
            </svg>
          </div>
        ))}
        <div className="relative z-10 max-w-md mx-4 rounded-3xl border-4 border-yellow-500 bg-white/95 px-6 py-5 text-center shadow-2xl">
          <Bird className="w-12 h-12 mx-auto text-amber-500 animate-bounce" aria-hidden="true" />
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-black text-amber-600 uppercase">
            {displayHeadline}
          </h1>
          <p className="mt-1 font-mono text-xs sm:text-sm font-bold text-stone-700 uppercase">
            {displayMessage}
          </p>
        </div>
        <span className="absolute bottom-5 text-[11px] font-mono font-bold text-sky-900">
          Tap anywhere to shoo the ducks
        </span>
      </div>
    );
  }

  if (effectId === 'mosquito_buzz') {
    return (
      <div
        onClick={onDismiss}
        role="alertdialog"
        aria-modal="true"
        aria-label="Phantom mosquito prank"
        className="fixed inset-0 z-[999999] bg-black/15 cursor-crosshair select-none overflow-hidden"
      >
        <div className="absolute top-0 left-0 animate-sq8-fx-mosquito pointer-events-none">
          <div className="relative flex items-center justify-center">
            <span className="absolute -inset-2 rounded-full bg-lime-400/20 blur-md" />
            <Bug className="w-12 h-12 text-stone-950 drop-shadow-[0_0_8px_rgba(255,255,255,0.95)]" aria-hidden="true" />
          </div>
        </div>
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 rounded-2xl border border-lime-400/60 bg-stone-950/90 px-5 py-3 text-center text-white shadow-xl">
          <div className="font-mono text-sm font-bold text-lime-300 uppercase">
            {displayHeadline}
          </div>
          <div className="text-[11px] text-stone-300">{displayMessage}</div>
        </div>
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
      className="fixed inset-0 z-[999999] bg-black flex flex-col items-center justify-end pb-14 sm:pb-16 overflow-hidden cursor-pointer select-none animate-sq8-fx-shake"
    >
      <img
        src={scareSkullImg}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-center contrast-135 brightness-110 animate-sq8-fx-horror-slam"
      />
      <div className="pointer-events-none absolute inset-0 z-[1] bg-red-700/35 mix-blend-color-dodge animate-pulse" />
      <div className="pointer-events-none absolute inset-0 z-[1] opacity-20 animate-sq8-fx-strobe-red" />
      <HorrorAtmosphere
        tintClass="bg-[radial-gradient(circle_at_center,transparent_20%,rgba(127,29,29,0.68)_70%,rgba(0,0,0,0.98)_100%)]"
        invertColorClass="bg-white"
      />
      <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
        <h1 className="font-mono text-3xl sm:text-5xl font-black tracking-[0.22em] text-red-500 uppercase animate-sq8-fx-chromatic">
          {displayHeadline}
        </h1>
        <p className="mt-2 font-mono text-sm sm:text-lg text-white font-bold tracking-widest uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,1)]">
          {displayMessage}
        </p>
      </div>
      {showDismissHint && (
        <span className="absolute bottom-4 z-10 text-[11px] font-mono text-white/40 tracking-wider">
          Tap anywhere to close
        </span>
      )}
    </div>
  );
};
