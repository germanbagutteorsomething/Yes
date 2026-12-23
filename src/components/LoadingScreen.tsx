import React, { useState } from 'react';
import {
  Anchor,
  Archive,
  Blocks,
  CarFront,
  CircleDot,
  ClipboardCheck,
  Crosshair,
  Crown,
  Gauge,
  GraduationCap,
  LayoutGrid,
  Loader2,
  Moon,
  Mountain,
  Palette,
  Puzzle,
  Rocket,
  Spade,
  Swords,
  Target,
  TrainFront,
  Zap,
} from 'lucide-react';

export type LoadingSceneKey =
  | 'chess'
  | 'puzzles'
  | 'learn'
  | 'endgames'
  | 'archive'
  | 'ski'
  | 'pool'
  | 'heist'
  | 'drift'
  | 'brawl'
  | 'striker'
  | 'referee'
  | 'sketch'
  | 'hookshot'
  | 'autobahn'
  | 'batcave'
  | 'blockblast'
  | 'brickblitz'
  | 'dinorunner'
  | 'pixelpfad'
  | 'metrodash'
  | 'crownclash'
  | 'casino'
  | 'default';

const SCENE_META: Record<
  LoadingSceneKey,
  {
    title: string;
    subtitle: string;
    accentBg: string;
    barClass: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  chess: {
    title: 'SquareEight Chess',
    subtitle: 'Preparing the board and engine…',
    accentBg: 'bg-emerald-700/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    barClass: 'bg-emerald-700 dark:bg-emerald-400',
    Icon: Swords,
  },
  puzzles: {
    title: 'Chess Puzzles',
    subtitle: 'Loading tactical positions and streaks…',
    accentBg: 'bg-amber-600/12 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    Icon: Puzzle,
  },
  learn: {
    title: 'Chess Academy',
    subtitle: 'Loading interactive lessons and drills…',
    accentBg: 'bg-sky-600/12 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    barClass: 'bg-sky-600 dark:bg-sky-400',
    Icon: GraduationCap,
  },
  endgames: {
    title: 'Endgame Drills',
    subtitle: 'Setting up endgame sparring tables…',
    accentBg: 'bg-emerald-700/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    barClass: 'bg-emerald-700 dark:bg-emerald-400',
    Icon: Crown,
  },
  archive: {
    title: 'Match Archive',
    subtitle: 'Loading saved games and progress…',
    accentBg: 'bg-stone-500/12 text-stone-700 dark:bg-stone-400/15 dark:text-stone-200',
    barClass: 'bg-stone-700 dark:bg-stone-300',
    Icon: Archive,
  },
  ski: {
    title: 'Cork7 Alpine Ski 3D',
    subtitle: 'Preparing mountain slopes and 3D lighting…',
    accentBg: 'bg-sky-600/12 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    barClass: 'bg-sky-600 dark:bg-sky-400',
    Icon: Mountain,
  },
  pool: {
    title: 'Pool 2.0 Billiards',
    subtitle: 'Racking balls and table physics…',
    accentBg: 'bg-emerald-700/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    barClass: 'bg-emerald-700 dark:bg-emerald-400',
    Icon: CircleDot,
  },
  heist: {
    title: 'Metro Heist 3D',
    subtitle: 'Loading city blocks and getaway fleet…',
    accentBg: 'bg-rose-600/12 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    barClass: 'bg-rose-600 dark:bg-rose-400',
    Icon: Crosshair,
  },
  drift: {
    title: 'Apex GT Racing 3D',
    subtitle: 'Warming up circuits, rivals, and physics…',
    accentBg: 'bg-emerald-700/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    barClass: 'bg-emerald-700 dark:bg-emerald-400',
    Icon: Gauge,
  },
  brawl: {
    title: 'Skybound Brawl',
    subtitle: 'Loading arenas and fighter movesets…',
    accentBg: 'bg-amber-600/12 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    Icon: Zap,
  },
  striker: {
    title: 'Neon Striker',
    subtitle: 'Prepping stadium pitch and keepers…',
    accentBg: 'bg-emerald-700/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    barClass: 'bg-emerald-700 dark:bg-emerald-400',
    Icon: Target,
  },
  referee: {
    title: 'Match Official',
    subtitle: 'Loading live referee scenarios…',
    accentBg: 'bg-stone-500/12 text-stone-700 dark:bg-stone-400/15 dark:text-stone-200',
    barClass: 'bg-stone-800 dark:bg-stone-200',
    Icon: ClipboardCheck,
  },
  sketch: {
    title: 'SketchRush Online',
    subtitle: 'Opening canvas board and live rooms…',
    accentBg: 'bg-amber-600/12 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    Icon: Palette,
  },
  hookshot: {
    title: 'Hookshot Courier',
    subtitle: 'Preparing rooftops, anchors, and wind physics…',
    accentBg: 'bg-amber-600/12 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    Icon: Anchor,
  },
  autobahn: {
    title: 'Autobahn Sim',
    subtitle: 'Loading German highway, cockpit, and traffic…',
    accentBg: 'bg-amber-600/12 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    Icon: CarFront,
  },
  batcave: {
    title: 'Bat Cave',
    subtitle: 'Höhle und Hindernisse werden geladen…',
    accentBg: 'bg-purple-600/12 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
    barClass: 'bg-purple-600 dark:bg-purple-400',
    Icon: Moon,
  },
  blockblast: {
    title: 'Block Blast',
    subtitle: '8×8-Spielfeld und Blöcke werden geladen…',
    accentBg: 'bg-orange-600/12 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
    barClass: 'bg-orange-600 dark:bg-orange-400',
    Icon: LayoutGrid,
  },
  brickblitz: {
    title: 'Brick Blitz',
    subtitle: 'Arena, Power-Ups und 12 Level werden geladen…',
    accentBg: 'bg-sky-600/12 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    barClass: 'bg-sky-600 dark:bg-sky-400',
    Icon: Blocks,
  },
  dinorunner: {
    title: 'Dino Runner',
    subtitle: 'T-Rex, Flieger & Rakete werden gestartet…',
    accentBg: 'bg-emerald-600/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    barClass: 'bg-emerald-600 dark:bg-emerald-400',
    Icon: Rocket,
  },
  pixelpfad: {
    title: 'Pixelpfad',
    subtitle: '2D-Pixelart-Welten, Münzen & Touch-Steuerung werden geladen…',
    accentBg: 'bg-emerald-600/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    barClass: 'bg-emerald-600 dark:bg-emerald-400',
    Icon: Mountain,
  },
  metrodash: {
    title: 'Metro Dash 3D',
    subtitle: '3D-Gleise, Züge, Hoverboards & Power-ups werden geladen…',
    accentBg: 'bg-sky-600/12 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    barClass: 'bg-sky-600 dark:bg-sky-400',
    Icon: TrainFront,
  },
  crownclash: {
    title: 'Crown Clash',
    subtitle: 'Arena, Karten-Deck, Türme & Elixier werden vorbereitet…',
    accentBg: 'bg-amber-600/12 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    Icon: Crown,
  },
  casino: {
    title: 'Grand Salon Casino',
    subtitle: 'Spielautomat, Blackjack & Roulette werden geöffnet…',
    accentBg: 'bg-amber-600/12 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    Icon: Spade,
  },
  default: {
    title: 'SquareEight',
    subtitle: 'Loading workspace…',
    accentBg: 'bg-emerald-700/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    barClass: 'bg-emerald-700 dark:bg-emerald-400',
    Icon: Swords,
  },
};

interface GameLoadingScreenProps {
  scene: LoadingSceneKey;
  titleOverride?: string;
  subtitleOverride?: string;
}

export const GameLoadingScreen: React.FC<GameLoadingScreenProps> = ({
  scene,
  titleOverride,
  subtitleOverride,
}) => {
  const meta = SCENE_META[scene] ?? SCENE_META.default;
  const { Icon } = meta;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[56vh] w-full items-center justify-center px-4 py-12"
    >
      <div className="w-full max-w-md rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-8 text-center space-y-5">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${meta.accentBg}`}
        >
          <Icon className="h-7 w-7" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            {titleOverride ?? meta.title}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {subtitleOverride ?? meta.subtitle}
          </p>
        </div>

        <div
          className="mx-auto h-1.5 w-48 overflow-hidden rounded-full bg-stone-200/90 dark:bg-stone-800"
          aria-hidden="true"
        >
          <div className={`h-full w-2/5 rounded-full animate-sq8-sweep ${meta.barClass}`} />
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2" aria-hidden="true">
          <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800/80" />
          <div className="h-2 rounded-full bg-stone-200/70 dark:bg-stone-800" />
          <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800/80" />
        </div>
      </div>
    </div>
  );
};

interface ModalLoadingScreenProps {
  label?: string;
}

export const ModalLoadingScreen: React.FC<ModalLoadingScreenProps> = ({
  label = 'Loading…',
}) => (
  <div
    role="status"
    aria-live="polite"
    className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 p-4 backdrop-blur-xs"
  >
    <div className="flex items-center gap-3 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] px-5 py-3.5 text-xs font-semibold text-stone-800 dark:text-stone-100 shadow-xl">
      <Loader2
        className="h-4 w-4 animate-spin text-emerald-700 dark:text-emerald-400 shrink-0"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  </div>
);

interface ProgressiveCoverImageProps {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  onError?: () => void;
}

export const ProgressiveCoverImage: React.FC<ProgressiveCoverImageProps> = ({
  src,
  alt,
  className = '',
  priority = false,
  onError,
}) => {
  const [loaded, setLoaded] = useState(false);

  return (
    <>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden bg-stone-800 dark:bg-stone-900"
        >
          <div className="h-full w-full bg-gradient-to-r from-transparent via-white/10 to-transparent animate-sq8-shimmer" />
        </div>
      )}
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onLoad={() => setLoaded(true)}
        onError={onError}
        className={`${className} transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </>
  );
};
