import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type {
  BrilliantEditEffect,
  MontageStyleTheme,
  PieceSet,
  PlayerColor,
} from '../types/chess';
import { loadPreferences } from '../utils/storage';
import { ChessPieceSvg } from './ChessPieceSvg';

interface BrilliantMontageOverlayProps {
  effect: BrilliantEditEffect;
  fallbackFen: string;
  flipped: boolean;
  pieceSet?: PieceSet;
  onDismiss?: () => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const MONTAGE_DURATION_MS = 7714; // 18 beats @ 140 BPM (2 buildup + 16 drop beats)
const BEAT_MS = 60000 / 140; // ~428.57ms
const DROP_1_MS = BEAT_MS * 2; // ~857.14ms
const DROP_2_MS = BEAT_MS * 10; // ~4285.71ms

function squareToPercent(sq: Square | undefined, flipped: boolean): { x: number; y: number } {
  if (!sq || sq.length < 2) return { x: 50, y: 50 };
  const fIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rIdx = RANKS.indexOf(sq[1] as (typeof RANKS)[number]);
  if (fIdx < 0 || rIdx < 0) return { x: 50, y: 50 };
  const col = flipped ? 7 - fIdx : fIdx;
  const row = flipped ? 7 - rIdx : rIdx;
  return {
    x: (col + 0.5) * 12.5,
    y: (row + 0.5) * 12.5,
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function parseBoardSquares(fen: string): Map<Square, { type: PieceSymbol; color: PlayerColor }> {
  const map = new Map<Square, { type: PieceSymbol; color: PlayerColor }>();
  const chess = new Chess();
  try {
    chess.load(fen, { skipValidation: true });
  } catch {
    return map;
  }
  for (const r of RANKS) {
    for (const f of FILES) {
      const sq = `${f}${r}` as Square;
      const p = chess.get(sq);
      if (p) map.set(sq, { type: p.type, color: p.color });
    }
  }
  return map;
}

function getClipId(elapsedMs: number): number {
  if (elapsedMs < BEAT_MS) return 0; // Setup
  if (elapsedMs < DROP_1_MS) return 1; // Wind-up slide
  if (elapsedMs < DROP_1_MS + BEAT_MS * 2) return 2; // Drop 1 impact
  if (elapsedMs < DROP_1_MS + BEAT_MS * 4) return 3; // Aftershock
  if (elapsedMs < DROP_1_MS + BEAT_MS * 5) return 4; // Negative flash cut
  if (elapsedMs < DROP_1_MS + BEAT_MS * 6) return 5; // Hero spotlight
  if (elapsedMs < DROP_1_MS + BEAT_MS * 7) return 6; // Noir sweep
  if (elapsedMs < DROP_2_MS) return 7; // RGB overload
  if (elapsedMs < DROP_2_MS + BEAT_MS * 4) return 8; // Drop 2 overdrive
  return 9; // Grand finale
}

interface ClipStaticMeta {
  label: string;
  eyebrow: string;
  headline: string;
  useBeforeBoard: boolean;
  hideOriginPiece: boolean;
  showBoard: boolean;
  showArrow: boolean;
  showBrilliantBadge: boolean;
  showHeroPiece: boolean;
  filterCss: string;
  evalLabel: string;
  evalScale: number;
}

function getClipMeta(clipId: number, effect: BrilliantEditEffect): ClipStaticMeta {
  switch (clipId) {
    case 0:
      return {
        label: 'CLIP 01 // THE SETUP',
        eyebrow: 'WAIT A SECOND...',
        headline: effect.isRookSacrifice ? 'HE SACRIFICES...' : 'WAIT FOR IT...',
        useBeforeBoard: true,
        hideOriginPiece: false,
        showBoard: true,
        showArrow: true,
        showBrilliantBadge: false,
        showHeroPiece: false,
        filterCss: 'contrast(1.25) saturate(0.55)',
        evalLabel: '+0.3',
        evalScale: 0.52,
      };
    case 1:
      return {
        label: 'CLIP 02 // WIND-UP',
        eyebrow: effect.isRookSacrifice ? 'THE ROOK?!' : 'HE DID NOT JUST...',
        headline: effect.san,
        useBeforeBoard: true,
        hideOriginPiece: true,
        showBoard: true,
        showArrow: true,
        showBrilliantBadge: false,
        showHeroPiece: false,
        filterCss: 'contrast(1.4) saturate(0.35)',
        evalLabel: '+2.4',
        evalScale: 0.68,
      };
    case 2:
      return {
        label: 'CLIP 03 // BEAT DROP 1',
        eyebrow: effect.isRookSacrifice ? 'AND HE SACRIFICES' : 'BRILLIANT MOVE !!',
        headline: effect.isRookSacrifice ? 'THE ROOK!!' : 'BRILLIANT!!',
        useBeforeBoard: false,
        hideOriginPiece: false,
        showBoard: true,
        showArrow: false,
        showBrilliantBadge: true,
        showHeroPiece: false,
        filterCss: 'contrast(1.35) saturate(1.3)',
        evalLabel: '!! WIN',
        evalScale: 0.94,
      };
    case 3:
      return {
        label: 'CLIP 04 // AFTERSHOCK',
        eyebrow: `${effect.san} !!`,
        headline: 'UNSTOPPABLE',
        useBeforeBoard: false,
        hideOriginPiece: false,
        showBoard: true,
        showArrow: false,
        showBrilliantBadge: true,
        showHeroPiece: false,
        filterCss: 'contrast(1.25) saturate(1.2)',
        evalLabel: '!! +9.9',
        evalScale: 0.96,
      };
    case 4:
      return {
        label: 'CLIP 05 // NEGATIVE CUT',
        eyebrow: `${effect.san} !!`,
        headline: 'NO MERCY',
        useBeforeBoard: false,
        hideOriginPiece: false,
        showBoard: true,
        showArrow: false,
        showBrilliantBadge: true,
        showHeroPiece: false,
        filterCss: 'invert(0.92) contrast(1.6)',
        evalLabel: '!! +9.9',
        evalScale: 0.97,
      };
    case 5:
      return {
        label: 'CLIP 06 // SPOTLIGHT',
        eyebrow: effect.isRookSacrifice ? 'THE SACRIFICE' : 'TACTICAL GENIUS',
        headline: effect.isRookSacrifice ? 'THE ROOK!!' : 'GENIUS!!',
        useBeforeBoard: false,
        hideOriginPiece: false,
        showBoard: false,
        showArrow: false,
        showBrilliantBadge: false,
        showHeroPiece: true,
        filterCss: 'none',
        evalLabel: '!! +9.9',
        evalScale: 0.98,
      };
    case 6:
      return {
        label: 'CLIP 07 // NOIR SWEEP',
        eyebrow: 'ENGINE VERDICT',
        headline: 'CALCULATED',
        useBeforeBoard: false,
        hideOriginPiece: false,
        showBoard: true,
        showArrow: false,
        showBrilliantBadge: true,
        showHeroPiece: false,
        filterCss: 'grayscale(1) contrast(1.75)',
        evalLabel: '!! BEST',
        evalScale: 0.98,
      };
    case 7:
      return {
        label: 'CLIP 08 // RGB OVERLOAD',
        eyebrow: `${effect.san} !!`,
        headline: 'ABSOLUTE CINEMA',
        useBeforeBoard: false,
        hideOriginPiece: false,
        showBoard: false,
        showArrow: false,
        showBrilliantBadge: false,
        showHeroPiece: true,
        filterCss: 'none',
        evalLabel: '!! M#',
        evalScale: 0.99,
      };
    case 8:
      return {
        label: 'CLIP 09 // DROP 2 OVERDRIVE',
        eyebrow: effect.isRookSacrifice ? 'ROOK SACRIFICE !!' : 'BRILLIANT SACRIFICE !!',
        headline: effect.isRookSacrifice ? 'THE ROOK!!' : 'BRILLIANT!!',
        useBeforeBoard: false,
        hideOriginPiece: false,
        showBoard: true,
        showArrow: false,
        showBrilliantBadge: true,
        showHeroPiece: true,
        filterCss: 'contrast(1.3) saturate(1.35)',
        evalLabel: '!! M#',
        evalScale: 1,
      };
    default:
      return {
        label: 'CLIP 10 // GRAND FINALE',
        eyebrow: `${effect.san} !!`,
        headline: effect.isRookSacrifice ? 'THE ROOK!!' : 'BRILLIANT!!',
        useBeforeBoard: false,
        hideOriginPiece: false,
        showBoard: true,
        showArrow: false,
        showBrilliantBadge: true,
        showHeroPiece: true,
        filterCss: 'grayscale(0.55) contrast(1.4)',
        evalLabel: '!!',
        evalScale: 1,
      };
  }
}

interface MiniBoardProps {
  pieces: Map<Square, { type: PieceSymbol; color: PlayerColor }>;
  displayFiles: readonly (typeof FILES)[number][];
  displayRanks: readonly (typeof RANKS)[number][];
  fromSq?: Square;
  toSq: Square;
  hideFromPiece: boolean;
  showArrow: boolean;
  fromPos: { x: number; y: number };
  toPos: { x: number; y: number };
  showBrilliantBadge: boolean;
  pieceSet: PieceSet;
  arrowId: string;
}

const MontageMiniBoard = React.memo<MiniBoardProps>(
  ({
    pieces,
    displayFiles,
    displayRanks,
    fromSq,
    toSq,
    hideFromPiece,
    showArrow,
    fromPos,
    toPos,
    showBrilliantBadge,
    pieceSet,
    arrowId,
  }) => {
    return (
      <div className="relative h-full w-full">
        <div className="grid h-full w-full grid-cols-8 grid-rows-8">
          {displayRanks.map((rank) =>
            displayFiles.map((file) => {
              const sq = `${file}${rank}` as Square;
              const fIdx = FILES.indexOf(file);
              const rNum = Number(rank);
              const isLight = (fIdx + rNum) % 2 === 1;
              const isFrom = fromSq === sq;
              const isTo = toSq === sq;
              const piece = hideFromPiece && isFrom ? undefined : pieces.get(sq);

              let bg = isLight ? '#E2E8F0' : '#334155';
              if (isFrom || isTo) {
                bg = isLight ? '#67E8F9' : '#0E7490';
              }

              return (
                <div
                  key={sq}
                  style={{ backgroundColor: bg }}
                  className="relative flex items-center justify-center"
                >
                  {piece && (
                    <div className="h-[84%] w-[84%]">
                      <ChessPieceSvg type={piece.type} color={piece.color} pieceSet={pieceSet} />
                    </div>
                  )}
                  {showBrilliantBadge && isTo && (
                    <div className="pointer-events-none absolute -top-1 -right-1 z-20 flex h-[34%] w-[34%] items-center justify-center rounded-full bg-[#26C2A3] text-[10px] sm:text-xs font-mono font-black text-white ring-2 ring-white shadow-md">
                      !!
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {showArrow && fromSq && (
          <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 z-10 h-full w-full">
            <defs>
              <marker
                id={arrowId}
                markerWidth="5"
                markerHeight="5"
                refX="3.5"
                refY="2.5"
                orient="auto"
              >
                <polygon points="0 0, 5 2.5, 0 5" fill="#22D3EE" />
              </marker>
            </defs>
            <line
              x1={fromPos.x}
              y1={fromPos.y}
              x2={toPos.x}
              y2={toPos.y}
              stroke="#22D3EE"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeOpacity="0.9"
              markerEnd={`url(#${arrowId})`}
            />
          </svg>
        )}
      </div>
    );
  }
);
MontageMiniBoard.displayName = 'MontageMiniBoard';

interface MontagePalette {
  accentHex: string;
  secondaryHex: string;
  borderClass: string;
  accentTextClass: string;
  badgeBgClass: string;
  flashBgClass: string;
  gradientBarClass: string;
  eqEvenClass: string;
  eqOddClass: string;
  textShadowHeadline: string;
  textShadowSub: string;
  styleLabel: string;
}

const MONTAGE_PALETTES: Record<MontageStyleTheme, MontagePalette> = {
  classic: {
    accentHex: '#22D3EE',
    secondaryHex: '#F43F5E',
    borderClass: 'border-cyan-400/50',
    accentTextClass: 'text-cyan-300',
    badgeBgClass: 'bg-[#26C2A3]',
    flashBgClass: 'bg-cyan-50',
    gradientBarClass: 'from-cyan-400 via-white to-rose-500',
    eqEvenClass: 'bg-cyan-400',
    eqOddClass: 'bg-rose-400',
    textShadowHeadline:
      '-4px 0 0 rgba(34, 211, 238, 0.95), 4px 0 0 rgba(244, 63, 94, 0.92), 0 10px 28px rgba(0, 0, 0, 0.98)',
    textShadowSub:
      '-2px 0 0 rgba(34,211,238,0.88), 2px 0 0 rgba(244,63,94,0.85), 0 4px 12px rgba(0,0,0,0.98)',
    styleLabel: 'SquareEight Montage · 140 BPM Phonk',
  },
  'cyberpunk-neon': {
    accentHex: '#06B6D4',
    secondaryHex: '#C084FC',
    borderClass: 'border-fuchsia-400/60',
    accentTextClass: 'text-fuchsia-300',
    badgeBgClass: 'bg-fuchsia-500',
    flashBgClass: 'bg-fuchsia-100',
    gradientBarClass: 'from-cyan-400 via-fuchsia-400 to-lime-400',
    eqEvenClass: 'bg-fuchsia-400',
    eqOddClass: 'bg-cyan-400',
    textShadowHeadline:
      '-4px 0 0 rgba(6, 182, 212, 0.95), 4px 0 0 rgba(192, 132, 252, 0.95), 0 10px 28px rgba(0, 0, 0, 0.98)',
    textShadowSub:
      '-2px 0 0 rgba(6,182,212,0.88), 2px 0 0 rgba(192,132,252,0.88), 0 4px 12px rgba(0,0,0,0.98)',
    styleLabel: 'Cyberpunk Neon Edit · 140 BPM',
  },
  'noir-gold': {
    accentHex: '#FACC15',
    secondaryHex: '#F59E0B',
    borderClass: 'border-amber-400/60',
    accentTextClass: 'text-amber-300',
    badgeBgClass: 'bg-amber-500',
    flashBgClass: 'bg-amber-50',
    gradientBarClass: 'from-amber-200 via-yellow-400 to-amber-600',
    eqEvenClass: 'bg-amber-400',
    eqOddClass: 'bg-stone-200',
    textShadowHeadline:
      '-3px 0 0 rgba(250, 204, 21, 0.95), 3px 0 0 rgba(217, 119, 6, 0.92), 0 10px 28px rgba(0, 0, 0, 0.98)',
    textShadowSub:
      '-2px 0 0 rgba(250,204,21,0.85), 2px 0 0 rgba(245,158,11,0.85), 0 4px 12px rgba(0,0,0,0.98)',
    styleLabel: 'Noir 24K Gold Edition · 140 BPM',
  },
  'crimson-heat': {
    accentHex: '#FB923C',
    secondaryHex: '#EF4444',
    borderClass: 'border-rose-500/60',
    accentTextClass: 'text-orange-300',
    badgeBgClass: 'bg-rose-600',
    flashBgClass: 'bg-orange-100',
    gradientBarClass: 'from-amber-400 via-orange-500 to-red-600',
    eqEvenClass: 'bg-orange-400',
    eqOddClass: 'bg-rose-500',
    textShadowHeadline:
      '-4px 0 0 rgba(251, 146, 60, 0.95), 4px 0 0 rgba(239, 68, 68, 0.95), 0 10px 28px rgba(0, 0, 0, 0.98)',
    textShadowSub:
      '-2px 0 0 rgba(251,146,60,0.88), 2px 0 0 rgba(239,68,68,0.88), 0 4px 12px rgba(0,0,0,0.98)',
    styleLabel: 'Crimson Overdrive · 140 BPM',
  },
};

const SpeedLinesSvg = React.memo<{ accentHex: string; secondaryHex: string }>(
  ({ accentHex, secondaryHex }) => (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      {Array.from({ length: 32 }, (_, idx) => {
        const angle = (idx * 11.25 * Math.PI) / 180;
        const innerR = idx % 2 === 0 ? 18 : 28;
        const outerR = 100;
        return (
          <line
            key={idx}
            x1={100 + Math.cos(angle) * innerR}
            y1={100 + Math.sin(angle) * innerR}
            x2={100 + Math.cos(angle) * outerR}
            y2={100 + Math.sin(angle) * outerR}
            stroke={
              idx % 4 === 0
                ? accentHex
                : idx % 4 === 2
                  ? secondaryHex
                  : 'rgba(255, 255, 255, 0.35)'
            }
            strokeOpacity={idx % 4 === 0 ? 0.68 : idx % 4 === 2 ? 0.45 : 0.35}
            strokeWidth={idx % 3 === 0 ? 1.6 : 0.85}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  )
);
SpeedLinesSvg.displayName = 'SpeedLinesSvg';

export const BrilliantMontageOverlay: React.FC<BrilliantMontageOverlayProps> = ({
  effect,
  fallbackFen,
  flipped,
  pieceSet = 'classic',
  onDismiss,
}) => {
  const [clipId, setClipId] = useState<number>(0);

  const activeStyle: MontageStyleTheme = useMemo(() => {
    if (effect.montageStyle) return effect.montageStyle;
    return loadPreferences().equippedMontageStyle ?? 'classic';
  }, [effect.montageStyle]);
  const palette = MONTAGE_PALETTES[activeStyle] ?? MONTAGE_PALETTES.classic;

  // Direct-DOM GPU animation refs (zero 60fps React re-renders!)
  const rootRef = useRef<HTMLDivElement>(null);
  const quakeRef = useRef<HTMLDivElement>(null);
  const speedLinesRef = useRef<HTMLDivElement>(null);
  const boardCameraRef = useRef<HTMLDivElement>(null);
  const slidePieceRef = useRef<HTMLDivElement>(null);
  const ghost1Ref = useRef<HTMLDivElement>(null);
  const ghost2Ref = useRef<HTMLDivElement>(null);
  const shockwaveRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const rgbCyanRef = useRef<HTMLDivElement>(null);
  const rgbRoseRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const timecodeRef = useRef<HTMLSpanElement>(null);
  const eqBarsRef = useRef<(HTMLSpanElement | null)[]>([]);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const fenBefore = effect.fenBefore || fallbackFen;
  const fenAfter = effect.fenAfter || fallbackFen;

  const beforePieces = useMemo(() => parseBoardSquares(fenBefore), [fenBefore]);
  const afterPieces = useMemo(() => parseBoardSquares(fenAfter), [fenAfter]);

  const displayFiles = useMemo(() => (flipped ? [...FILES].reverse() : [...FILES]), [flipped]);
  const displayRanks = useMemo(() => (flipped ? [...RANKS].reverse() : [...RANKS]), [flipped]);

  const fromPos = useMemo(() => squareToPercent(effect.from, flipped), [effect.from, flipped]);
  const toPos = useMemo(() => squareToPercent(effect.square, flipped), [effect.square, flipped]);

  const movingPiece = useMemo(
    () => (effect.from ? beforePieces.get(effect.from) : undefined),
    [beforePieces, effect.from]
  );

  const heroPieceType: PieceSymbol = useMemo(() => {
    if (effect.pieceType) return effect.pieceType;
    const afterP = afterPieces.get(effect.square);
    if (afterP) return afterP.type;
    if (movingPiece) return movingPiece.type;
    return effect.isRookSacrifice ? 'r' : 'q';
  }, [afterPieces, effect.isRookSacrifice, effect.pieceType, effect.square, movingPiece]);

  const heroPieceColor: PlayerColor = useMemo(() => {
    if (effect.pieceColor) return effect.pieceColor;
    const afterP = afterPieces.get(effect.square);
    if (afterP) return afterP.color;
    if (movingPiece) return movingPiece.color;
    return 'w';
  }, [afterPieces, effect.pieceColor, effect.square, movingPiece]);

  // Escape key to dismiss montage
  useEffect(() => {
    if (!onDismiss) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onDismiss]);

  // 60/120fps pure-GPU direct DOM animation loop (zero setState except ~10 clip transitions!)
  useEffect(() => {
    setClipId(0);
    let currentClip = 0;
    let rafId = 0;
    const start = performance.now();
    const totalStr = (MONTAGE_DURATION_MS / 1000).toFixed(2);
    const eqWeights = [0.65, 1.0, 0.8, 0.95, 0.55, 0.9, 0.7];

    const stepFrame = (now: number) => {
      const elapsedMs = Math.min(MONTAGE_DURATION_MS, now - start);
      const nextClip = prefersReducedMotion ? 2 : getClipId(elapsedMs);
      if (nextClip !== currentClip) {
        currentClip = nextClip;
        setClipId(nextClip);
      }

      const beatFloat = elapsedMs / BEAT_MS;
      const beatPhase = beatFloat - Math.floor(beatFloat);
      const beatPulse = Math.pow(1 - beatPhase, 3);
      const isPreDrop = elapsedMs < DROP_1_MS;

      // Compute camera & kinetic parameters per clip
      let cameraScale = 1.18;
      let cameraX = 50;
      let cameraY = 50;
      let rotX = 0;
      let rotZ = 0;
      let shakeX = 0;
      let shakeY = 0;
      let flashOpacity = 0;
      let rgbSplitPx = 3;
      let slideProgress = -1;

      if (prefersReducedMotion) {
        cameraScale = 1.05;
        rgbSplitPx = 2;
      } else if (nextClip === 0) {
        // Clip 0: Setup
        const t = clamp01(elapsedMs / BEAT_MS);
        cameraX = effect.from ? fromPos.x : toPos.x;
        cameraY = effect.from ? fromPos.y : toPos.y;
        cameraScale = 1.65 + easeInOutQuad(t) * 0.45;
        rotZ = -4 + t * 2;
        flashOpacity = t < 0.14 ? (1 - t / 0.14) * 0.5 : 0;
      } else if (nextClip === 1) {
        // Clip 1: Wind-up slide
        const t = clamp01((elapsedMs - BEAT_MS) / BEAT_MS);
        slideProgress = easeInOutQuad(Math.min(1, t / 0.88));
        cameraX = fromPos.x + (toPos.x - fromPos.x) * slideProgress;
        cameraY = fromPos.y + (toPos.y - fromPos.y) * slideProgress;
        cameraScale = 2.0 + t * 0.65;
        rotX = 22;
        rotZ = 9 - t * 4;
        flashOpacity = t < 0.1 ? 0.35 : t > 0.88 ? 0.14 : 0;
      } else if (nextClip === 2) {
        // Clip 2: Drop 1 Impact
        const t = clamp01((elapsedMs - DROP_1_MS) / (BEAT_MS * 2));
        cameraX = toPos.x;
        cameraY = toPos.y;
        cameraScale = 2.48 - easeOutCubic(t) * 0.7 + beatPulse * 0.16;
        rotX = 8 * (1 - t);
        rotZ = -7 + easeOutCubic(t) * 7;
        const amp = t < 0.3 ? (1 - t / 0.3) * 14 : beatPulse * 7;
        shakeX = Math.sin(elapsedMs * 0.085) * amp;
        shakeY = Math.cos(elapsedMs * 0.097) * amp * 0.75;
        flashOpacity = t < 0.08 ? (1 - t / 0.08) * 0.92 : beatPulse * 0.34;
        rgbSplitPx = 4 + beatPulse * 8;
      } else if (nextClip === 3) {
        // Clip 3: Aftershock
        const t = clamp01((elapsedMs - (DROP_1_MS + BEAT_MS * 2)) / (BEAT_MS * 2));
        cameraX = 50 + (toPos.x - 50) * 0.55;
        cameraY = 50 + (toPos.y - 50) * 0.55;
        cameraScale = 1.65 - t * 0.3 + beatPulse * 0.12;
        rotX = 20;
        rotZ = -10 + t * 14;
        const amp = beatPulse * 9;
        shakeX = Math.sin(elapsedMs * 0.08) * amp;
        shakeY = Math.cos(elapsedMs * 0.092) * amp * 0.75;
        flashOpacity = t < 0.1 ? (1 - t / 0.1) * 0.65 : beatPulse * 0.28;
        rgbSplitPx = 4 + beatPulse * 6;
      } else if (nextClip === 4) {
        // Clip 4: Negative cut
        const t = clamp01((elapsedMs - (DROP_1_MS + BEAT_MS * 4)) / BEAT_MS);
        cameraX = toPos.x;
        cameraY = toPos.y;
        cameraScale = 2.5 + t * 0.35;
        rotX = 14;
        rotZ = -14;
        flashOpacity = t < 0.16 ? (1 - t / 0.16) * 0.7 : 0;
        rgbSplitPx = 7 + (1 - t) * 7;
      } else if (nextClip === 5) {
        // Clip 5: Hero spotlight
        const t = clamp01((elapsedMs - (DROP_1_MS + BEAT_MS * 5)) / BEAT_MS);
        flashOpacity = t < 0.16 ? (1 - t / 0.16) * 0.65 : 0;
        rgbSplitPx = 6 + (1 - t) * 8;
      } else if (nextClip === 6) {
        // Clip 6: Noir sweep
        const t = clamp01((elapsedMs - (DROP_1_MS + BEAT_MS * 6)) / BEAT_MS);
        cameraX = (fromPos.x + toPos.x) / 2;
        cameraY = (fromPos.y + toPos.y) / 2;
        cameraScale = 1.85 + t * 0.32;
        rotX = 32;
        rotZ = 14;
        flashOpacity = t < 0.16 ? (1 - t / 0.16) * 0.62 : 0;
        rgbSplitPx = 5;
      } else if (nextClip === 7) {
        // Clip 7: RGB overload before Drop 2
        const t = clamp01((elapsedMs - (DROP_1_MS + BEAT_MS * 7)) / BEAT_MS);
        flashOpacity = t < 0.16 ? (1 - t / 0.16) * 0.65 : t > 0.86 ? 0.25 : 0;
        rgbSplitPx = 8 + t * 8;
      } else if (nextClip === 8) {
        // Clip 8: Drop 2 Overdrive (Bar 3)
        const t = clamp01((elapsedMs - DROP_2_MS) / (BEAT_MS * 4));
        cameraX = 50 + (toPos.x - 50) * (1 - easeOutCubic(t));
        cameraY = 50 + (toPos.y - 50) * (1 - easeOutCubic(t));
        cameraScale = 1.9 - easeOutCubic(t) * 0.65 + beatPulse * 0.1;
        rotX = 18 * (1 - easeOutCubic(t) * 0.5);
        rotZ = -10 * (1 - easeOutCubic(t)) + Math.sin(t * Math.PI * 2) * 3;
        const amp = beatPulse * 11;
        shakeX = Math.sin(elapsedMs * 0.085) * amp;
        shakeY = Math.cos(elapsedMs * 0.095) * amp * 0.75;
        flashOpacity = t < 0.06 ? (1 - t / 0.06) * 0.92 : beatPulse * 0.28;
        rgbSplitPx = 4 + beatPulse * 7;
      } else {
        // Clip 9: Grand Finale (Bar 4)
        const t = clamp01((elapsedMs - (DROP_2_MS + BEAT_MS * 4)) / (BEAT_MS * 4));
        cameraX = 50;
        cameraY = 50;
        cameraScale = 1.24 - t * 0.14 + beatPulse * 0.05;
        rotX = 6 * (1 - t);
        rotZ = 0;
        flashOpacity = t < 0.06 ? (1 - t / 0.06) * 0.55 : beatPulse * 0.16;
        rgbSplitPx = 4 * (1 - t * 0.5);
      }

      // Fade envelope
      const masterOpacity =
        elapsedMs > MONTAGE_DURATION_MS - 300
          ? clamp01((MONTAGE_DURATION_MS - elapsedMs) / 300)
          : elapsedMs < 85
            ? clamp01(elapsedMs / 85)
            : 1;

      if (rootRef.current) {
        rootRef.current.style.opacity = String(masterOpacity);
      }
      if (quakeRef.current) {
        quakeRef.current.style.transform = `translate3d(${shakeX.toFixed(1)}px, ${shakeY.toFixed(1)}px, 0)`;
      }
      if (speedLinesRef.current) {
        const deg = (elapsedMs * 0.032) % 360;
        const sc = 1.05 + beatPulse * 0.14;
        speedLinesRef.current.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
        speedLinesRef.current.style.opacity = isPreDrop ? '0.26' : '0.72';
      }
      if (boardCameraRef.current) {
        const tx = (50 - cameraX) * (cameraScale - 1) * 0.55;
        const ty = (50 - cameraY) * (cameraScale - 1) * 0.55;
        boardCameraRef.current.style.transform = `perspective(1100px) rotateX(${rotX.toFixed(1)}deg) rotateZ(${rotZ.toFixed(1)}deg) scale(${cameraScale.toFixed(3)}) translate3d(${tx.toFixed(2)}%, ${ty.toFixed(2)}%, 0)`;
      }
      if (slidePieceRef.current && slideProgress >= 0 && effect.from) {
        const curX = fromPos.x + (toPos.x - fromPos.x) * slideProgress;
        const curY = fromPos.y + (toPos.y - fromPos.y) * slideProgress;
        const pScale = 1.18 + slideProgress * 0.22;
        slidePieceRef.current.style.opacity = '1';
        slidePieceRef.current.style.transform = `translate3d(${((curX - 6.25) * 8).toFixed(1)}%, ${((curY - 6.25) * 8).toFixed(1)}%, 0) scale(${pScale.toFixed(3)})`;

        if (ghost1Ref.current) {
          const g1P = Math.max(0, slideProgress - 0.14);
          const g1X = fromPos.x + (toPos.x - fromPos.x) * g1P;
          const g1Y = fromPos.y + (toPos.y - fromPos.y) * g1P;
          ghost1Ref.current.style.opacity = '0.45';
          ghost1Ref.current.style.transform = `translate3d(${((g1X - 6.25) * 8).toFixed(1)}%, ${((g1Y - 6.25) * 8).toFixed(1)}%, 0) scale(${(pScale * 0.94).toFixed(3)})`;
        }
        if (ghost2Ref.current) {
          const g2P = Math.max(0, slideProgress - 0.28);
          const g2X = fromPos.x + (toPos.x - fromPos.x) * g2P;
          const g2Y = fromPos.y + (toPos.y - fromPos.y) * g2P;
          ghost2Ref.current.style.opacity = '0.22';
          ghost2Ref.current.style.transform = `translate3d(${((g2X - 6.25) * 8).toFixed(1)}%, ${((g2Y - 6.25) * 8).toFixed(1)}%, 0) scale(${(pScale * 0.88).toFixed(3)})`;
        }
      } else {
        if (slidePieceRef.current) slidePieceRef.current.style.opacity = '0';
        if (ghost1Ref.current) ghost1Ref.current.style.opacity = '0';
        if (ghost2Ref.current) ghost2Ref.current.style.opacity = '0';
      }
      if (shockwaveRef.current) {
        if (!isPreDrop && beatPhase < 0.75) {
          const swScale = 0.6 + (1 - beatPhase) * 3.8;
          const swOp = (1 - beatPhase / 0.75) * 0.9;
          shockwaveRef.current.style.transform = `translate(-50%, -50%) scale(${swScale.toFixed(2)})`;
          shockwaveRef.current.style.opacity = swOp.toFixed(2);
        } else {
          shockwaveRef.current.style.opacity = '0';
        }
      }
      if (heroRef.current) {
        const hRot = beatPulse * (Math.floor(beatFloat) % 2 === 0 ? -5 : 5);
        const hScale = 0.98 + beatPulse * 0.18;
        heroRef.current.style.transform = `scale(${hScale.toFixed(3)}) rotate(${hRot.toFixed(1)}deg)`;
      }
      if (rgbCyanRef.current) {
        rgbCyanRef.current.style.transform = `translate3d(${(-rgbSplitPx * 2.1).toFixed(1)}px, ${(-rgbSplitPx * 0.55).toFixed(1)}px, 0)`;
      }
      if (rgbRoseRef.current) {
        rgbRoseRef.current.style.transform = `translate3d(${(rgbSplitPx * 2.1).toFixed(1)}px, ${(rgbSplitPx * 0.55).toFixed(1)}px, 0)`;
      }
      if (flashRef.current) {
        flashRef.current.style.opacity = flashOpacity.toFixed(3);
      }
      if (captionRef.current) {
        captionRef.current.style.transform = `scale(${(1 + beatPulse * 0.1).toFixed(3)}) skewX(-6deg)`;
      }
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${clamp01(elapsedMs / MONTAGE_DURATION_MS).toFixed(4)})`;
      }
      if (timecodeRef.current) {
        timecodeRef.current.textContent = `${(elapsedMs / 1000).toFixed(2).padStart(4, '0')}s / ${totalStr}s`;
      }
      for (let i = 0; i < eqWeights.length; i++) {
        const bar = eqBarsRef.current[i];
        if (!bar) continue;
        const val = isPreDrop
          ? 0.25 + (elapsedMs / DROP_1_MS) * 0.55 * eqWeights[i]
          : 0.25 + beatPulse * 0.72 * eqWeights[i] + Math.abs(Math.sin(elapsedMs * 0.018 + i)) * 0.18;
        bar.style.transform = `scaleY(${Math.min(1, val).toFixed(2)})`;
      }

      if (elapsedMs < MONTAGE_DURATION_MS) {
        rafId = window.requestAnimationFrame(stepFrame);
      }
    };

    rafId = window.requestAnimationFrame(stepFrame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [effect.from, effect.key, fromPos.x, fromPos.y, prefersReducedMotion, toPos.x, toPos.y]);

  if (typeof document === 'undefined') return null;

  const meta = getClipMeta(clipId, effect);

  return createPortal(
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[130] overflow-hidden select-none bg-stone-950/94"
      style={{ willChange: 'opacity' }}
    >
      {/* Dynamic Camera Quake Container */}
      <div
        ref={quakeRef}
        className="relative flex h-full w-full items-center justify-center overflow-hidden"
        style={{ willChange: 'transform' }}
      >
        {/* Background Radial Speed Lines (Memoized static SVG rotated via GPU) */}
        <div
          ref={speedLinesRef}
          className="absolute left-1/2 top-1/2 h-[185vmax] w-[185vmax]"
          style={{ willChange: 'transform, opacity' }}
        >
          <SpeedLinesSvg accentHex={palette.accentHex} secondaryHex={palette.secondaryHex} />
        </div>

        {/* Video Clip Stage: Live 3D Perspective Chessboard Replay + Eval Bar */}
        <div
          style={{
            display: meta.showBoard ? 'flex' : 'none',
            filter: activeStyle === 'noir-gold' && clipId >= 2 ? `grayscale(0.82) contrast(1.45) ${meta.filterCss}` : meta.filterCss,
          }}
          className="relative items-center justify-center gap-2.5 sm:gap-5 px-3"
        >
          {/* Mini Animated Eval Bar (visible on mobile + desktop) */}
          <div className="flex flex-col items-center gap-1.5">
            <div className={`relative h-[56vmin] max-h-[460px] w-3.5 sm:w-5 overflow-hidden rounded-md border ${palette.borderClass} bg-stone-900`}>
              <div
                style={{
                  transform: `scaleY(${meta.evalScale})`,
                  transformOrigin: 'bottom',
                  transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                className={`h-full w-full bg-gradient-to-t ${palette.gradientBarClass}`}
              />
            </div>
            <span className={`font-mono text-[9px] sm:text-[10px] font-black tracking-wider ${palette.accentTextClass}`}>
              {meta.evalLabel}
            </span>
          </div>

          {/* 3D Camera Transformed Live Position Clip */}
          <div
            ref={boardCameraRef}
            className={`relative aspect-square w-[70vmin] sm:w-[74vmin] max-w-[520px] overflow-hidden rounded-2xl border-2 ${palette.borderClass} bg-stone-900 shadow-2xl`}
            style={{ willChange: 'transform' }}
          >
            {/* Pre-move Board Snapshot (kept mounted, toggled via display for zero SVG churn) */}
            <div
              className="absolute inset-0"
              style={{ display: meta.useBeforeBoard ? 'block' : 'none' }}
            >
              <MontageMiniBoard
                pieces={beforePieces}
                displayFiles={displayFiles}
                displayRanks={displayRanks}
                fromSq={effect.from}
                toSq={effect.square}
                hideFromPiece={meta.hideOriginPiece}
                showArrow={meta.showArrow}
                fromPos={fromPos}
                toPos={toPos}
                showBrilliantBadge={false}
                pieceSet={pieceSet}
                arrowId={`montage-arrow-${effect.key}`}
              />
            </div>

            {/* Post-move Board Snapshot */}
            <div
              className="absolute inset-0"
              style={{ display: meta.useBeforeBoard ? 'none' : 'block' }}
            >
              <MontageMiniBoard
                pieces={afterPieces}
                displayFiles={displayFiles}
                displayRanks={displayRanks}
                fromSq={effect.from}
                toSq={effect.square}
                hideFromPiece={false}
                showArrow={false}
                fromPos={fromPos}
                toPos={toPos}
                showBrilliantBadge={meta.showBrilliantBadge}
                pieceSet={pieceSet}
                arrowId={`montage-arrow-after-${effect.key}`}
              />
            </div>

            {/* Sliding Piece + Wind-Up Ghost Trails for Clip 1 */}
            {movingPiece && effect.from && (
              <>
                <div
                  ref={ghost2Ref}
                  style={{
                    width: '12.5%',
                    height: '12.5%',
                    opacity: 0,
                    filter: 'blur(2px) brightness(1.4)',
                    willChange: 'transform, opacity',
                  }}
                  className="pointer-events-none absolute top-0 left-0 z-15 flex items-center justify-center"
                >
                  <div className="h-[86%] w-[86%]">
                    <ChessPieceSvg
                      type={movingPiece.type}
                      color={movingPiece.color}
                      pieceSet={pieceSet}
                    />
                  </div>
                </div>
                <div
                  ref={ghost1Ref}
                  style={{
                    width: '12.5%',
                    height: '12.5%',
                    opacity: 0,
                    filter: 'blur(1px) brightness(1.2)',
                    willChange: 'transform, opacity',
                  }}
                  className="pointer-events-none absolute top-0 left-0 z-15 flex items-center justify-center"
                >
                  <div className="h-[86%] w-[86%]">
                    <ChessPieceSvg
                      type={movingPiece.type}
                      color={movingPiece.color}
                      pieceSet={pieceSet}
                    />
                  </div>
                </div>
                <div
                  ref={slidePieceRef}
                  style={{
                    width: '12.5%',
                    height: '12.5%',
                    opacity: 0,
                    willChange: 'transform, opacity',
                  }}
                  className="pointer-events-none absolute top-0 left-0 z-20 flex items-center justify-center"
                >
                  <div className="h-[86%] w-[86%]">
                    <ChessPieceSvg
                      type={movingPiece.type}
                      color={movingPiece.color}
                      pieceSet={pieceSet}
                    />
                  </div>
                </div>
              </>
            )}

            {/* Impact Shockwave Ring + Debris Sparks on Target Square */}
            <div
              ref={shockwaveRef}
              style={{
                left: `${toPos.x}%`,
                top: `${toPos.y}%`,
                opacity: 0,
                borderColor: palette.accentHex,
                willChange: 'transform, opacity',
              }}
              className="pointer-events-none absolute z-15 h-[14%] w-[14%] rounded-full border-[3px]"
            />
            {clipId >= 2 && (
              <div
                style={{ left: `${toPos.x}%`, top: `${toPos.y}%` }}
                className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
              >
                {Array.from({ length: 8 }, (_, idx) => {
                  const angle = (idx * 45 * Math.PI) / 180;
                  return (
                    <span
                      key={idx}
                      style={{
                        transform: `translate(${Math.cos(angle) * 26}px, ${Math.sin(angle) * 26}px)`,
                        backgroundColor: idx % 2 === 0 ? palette.accentHex : palette.secondaryHex,
                      }}
                      className="absolute h-1.5 w-1.5 rounded-full animate-chess-sparkle"
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Giant Hero Piece Spotlight (Clips 5, 7, 8, 9) */}
        <div
          ref={heroRef}
          style={{
            display: meta.showHeroPiece ? 'flex' : 'none',
            willChange: 'transform',
          }}
          className="pointer-events-none absolute inset-0 items-center justify-center pb-14"
        >
          <div className="relative flex items-center justify-center">
            <div
              ref={rgbCyanRef}
              className="absolute h-36 w-36 sm:h-52 sm:w-52 opacity-60"
              style={{ willChange: 'transform' }}
            >
              <ChessPieceSvg type={heroPieceType} color={heroPieceColor} pieceSet={pieceSet} />
            </div>
            <div
              ref={rgbRoseRef}
              className="absolute h-36 w-36 sm:h-52 sm:w-52 opacity-60"
              style={{ willChange: 'transform' }}
            >
              <ChessPieceSvg type={heroPieceType} color={heroPieceColor} pieceSet={pieceSet} />
            </div>
            <div className="relative h-36 w-36 sm:h-52 sm:w-52">
              <ChessPieceSvg type={heroPieceType} color={heroPieceColor} pieceSet={pieceSet} />
            </div>
            <div className={`absolute -top-2 -right-2 flex h-14 w-14 sm:h-18 sm:w-18 items-center justify-center rounded-full ${palette.badgeBgClass} text-white font-mono text-2xl sm:text-3xl font-black ring-4 ring-white shadow-xl animate-bounce`}>
              !!
            </div>
          </div>
        </div>

        {/* Static Edge Vignette */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, transparent 45%, rgba(2, 6, 14, 0.85) 100%)',
          }}
        />

        {/* Hard Beat-Cut Flash */}
        <div
          ref={flashRef}
          style={{ opacity: 0, willChange: 'opacity' }}
          className={`pointer-events-none absolute inset-0 ${palette.flashBgClass}`}
        />

        {/* Giant Kinetic TikTok Typography Overlay */}
        <div
          ref={captionRef}
          style={{ willChange: 'transform' }}
          className="pointer-events-none fixed inset-x-4 bottom-[13vh] sm:bottom-[14vh] z-30 flex flex-col items-center text-center"
        >
          <div
            className={`font-mono text-xs sm:text-sm font-black uppercase tracking-[0.38em] ${palette.accentTextClass}`}
            style={{ textShadow: '0 2px 10px rgba(0,0,0,0.98)' }}
          >
            {meta.eyebrow}
          </div>
          <div
            className="mt-1 font-display text-5xl sm:text-7xl md:text-8xl font-black italic uppercase tracking-tight text-white leading-[0.9]"
            style={{ textShadow: palette.textShadowHeadline }}
          >
            {meta.headline}
          </div>
          <div
            className="mt-2 font-mono text-sm sm:text-lg font-extrabold tracking-[0.26em] uppercase text-white"
            style={{ textShadow: palette.textShadowSub }}
          >
            {effect.san} !! · {effect.isRookSacrifice ? 'ROOK SACRIFICE' : 'TACTICAL GENIUS'}
          </div>
        </div>
      </div>

      {/* Top Widescreen Cinema Bar + Video Timecode + Skip */}
      <div className={`fixed inset-x-0 top-0 z-40 flex h-[8.5vh] sm:h-[10.5vh] items-end justify-between border-b ${palette.borderClass} bg-stone-950/96 px-4 sm:px-8 pb-2.5`}>
        <div className="flex items-center gap-2.5 font-mono text-[10px] sm:text-xs font-bold tracking-[0.22em]">
          <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
          <span className="text-rose-400">REC</span>
          <span className="text-stone-400 hidden sm:inline">·</span>
          <span className={palette.accentTextClass}>{meta.label}</span>
        </div>
        <div className="flex items-center gap-3">
          <span
            ref={timecodeRef}
            className="font-mono text-[10px] sm:text-xs font-semibold tracking-wider text-stone-300"
          >
            0.00s / {(MONTAGE_DURATION_MS / 1000).toFixed(2)}s
          </span>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="pointer-events-auto rounded-md border border-stone-700 bg-stone-900/90 px-2.5 py-1 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-stone-200 hover:border-cyan-400 hover:text-cyan-200 transition-colors"
            >
              Skip (Esc)
            </button>
          )}
        </div>
      </div>

      {/* Bottom Widescreen Cinema Bar + Audio Spectrum + Timeline Scrub */}
      <div className={`fixed inset-x-0 bottom-0 z-40 flex h-[8.5vh] sm:h-[10.5vh] flex-col justify-start border-t ${palette.borderClass} bg-stone-950/96 px-4 sm:px-8 pt-2`}>
        <div className="h-1 w-full overflow-hidden rounded-full bg-stone-800">
          <div
            ref={progressRef}
            style={{
              transform: 'scaleX(0)',
              transformOrigin: 'left',
              willChange: 'transform',
            }}
            className={`h-full w-full bg-gradient-to-r ${palette.gradientBarClass}`}
          />
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span className="font-mono text-[10px] sm:text-xs font-bold tracking-[0.2em] text-stone-400 uppercase">
            {palette.styleLabel}
          </span>
          <div className="flex items-end gap-1 h-4">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <span
                key={i}
                ref={(el) => {
                  eqBarsRef.current[i] = el;
                }}
                style={{
                  height: '100%',
                  transform: 'scaleY(0.3)',
                  transformOrigin: 'bottom',
                  willChange: 'transform',
                }}
                className={`w-1 rounded-full ${i % 2 === 0 ? palette.eqEvenClass : palette.eqOddClass}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
