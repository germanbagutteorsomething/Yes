import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { BrilliantEditEffect, PieceSet, PlayerColor } from '../types/chess';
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

export const MONTAGE_DURATION_MS = 4285;
const BEAT_MS = 60000 / 140; // ~428.57ms
const DROP_MS = BEAT_MS * 2; // ~857.14ms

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

export const BrilliantMontageOverlay: React.FC<BrilliantMontageOverlayProps> = ({
  effect,
  fallbackFen,
  flipped,
  pieceSet = 'classic',
  onDismiss,
}) => {
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  // Check reduced motion preference
  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // 60fps montage timeline synchronized to the 140 BPM audio track
  useEffect(() => {
    setElapsedMs(0);
    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.min(MONTAGE_DURATION_MS, now - start);
      setElapsedMs(elapsed);
      if (elapsed < MONTAGE_DURATION_MS) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [effect.key]);

  // Allow Escape to skip the montage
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

  const fenBefore = effect.fenBefore || fallbackFen;
  const fenAfter = effect.fenAfter || fallbackFen;

  const beforePieces = useMemo(() => parseBoardSquares(fenBefore), [fenBefore]);
  const afterPieces = useMemo(() => parseBoardSquares(fenAfter), [fenAfter]);

  const displayFiles = useMemo(() => (flipped ? [...FILES].reverse() : [...FILES]), [flipped]);
  const displayRanks = useMemo(() => (flipped ? [...RANKS].reverse() : [...RANKS]), [flipped]);

  const fromPos = useMemo(() => squareToPercent(effect.from, flipped), [effect.from, flipped]);
  const toPos = useMemo(() => squareToPercent(effect.square, flipped), [effect.square, flipped]);

  const heroPieceType: PieceSymbol = useMemo(() => {
    if (effect.pieceType) return effect.pieceType;
    const afterP = afterPieces.get(effect.square);
    if (afterP) return afterP.type;
    const beforeP = effect.from ? beforePieces.get(effect.from) : undefined;
    if (beforeP) return beforeP.type;
    return effect.isRookSacrifice ? 'r' : 'q';
  }, [afterPieces, beforePieces, effect.from, effect.isRookSacrifice, effect.pieceType, effect.square]);

  const heroPieceColor: PlayerColor = useMemo(() => {
    if (effect.pieceColor) return effect.pieceColor;
    const afterP = afterPieces.get(effect.square);
    if (afterP) return afterP.color;
    const beforeP = effect.from ? beforePieces.get(effect.from) : undefined;
    if (beforeP) return beforeP.color;
    return 'w';
  }, [afterPieces, beforePieces, effect.from, effect.pieceColor, effect.square]);

  if (typeof document === 'undefined') return null;

  // Determine exact video clip & beat metrics
  const beatIndexFloat = elapsedMs / BEAT_MS;
  const beatPhase = beatIndexFloat - Math.floor(beatIndexFloat); // 0 -> 1 inside current beat
  const beatPulse = Math.pow(1 - beatPhase, 3); // sharp transient spike on every beat!

  const isPreDrop = elapsedMs < DROP_MS;
  const clipLabel =
    elapsedMs < BEAT_MS
      ? 'CLIP 01 // THE SETUP'
      : elapsedMs < DROP_MS
        ? 'CLIP 02 // WIND-UP'
        : elapsedMs < DROP_MS + BEAT_MS * 2
          ? 'CLIP 03 // BEAT DROP'
          : elapsedMs < DROP_MS + BEAT_MS * 4
            ? 'CLIP 04 // FLASH CUTS'
            : elapsedMs < DROP_MS + BEAT_MS * 6
              ? 'CLIP 05 // CLIMAX'
              : 'CLIP 06 // FINALE';

  // Scene state computation
  let activePieces = afterPieces;
  let showMoveArrow = false;
  let showHeroPieceOverlay = false;
  let showBrilliantOnSquare = true;
  let showBoard = true;
  let filterCss = 'contrast(1.18) saturate(1.1)';
  let cameraScale = 1.15;
  let cameraX = 50;
  let cameraY = 50;
  let rotX = 0;
  let rotZ = 0;
  let flashOpacity = 0;
  let shakeX = 0;
  let shakeY = 0;
  let rgbSplitPx = 3;
  let headline = effect.isRookSacrifice ? 'THE ROOK!!' : 'BRILLIANT!!';
  let eyebrow = effect.isRookSacrifice ? 'AND HE SACRIFICES...' : 'STOCKFISH BRILLIANT MOVE';
  let evalHeightPct = 92;
  let evalLabel = '!! +9.9';
  let slidingProgress: number | null = null;

  if (prefersReducedMotion) {
    activePieces = afterPieces;
    showHeroPieceOverlay = true;
    showBrilliantOnSquare = true;
    cameraScale = 1.05;
    rgbSplitPx = 2;
  } else if (elapsedMs < BEAT_MS) {
    // SCENE 1 (0 -> 428ms): THE SETUP — zoom slow into fenBefore around origin square
    const t = clamp01(elapsedMs / BEAT_MS);
    activePieces = beforePieces;
    showMoveArrow = true;
    showBrilliantOnSquare = false;
    cameraX = effect.from ? fromPos.x : toPos.x;
    cameraY = effect.from ? fromPos.y : toPos.y;
    cameraScale = 1.65 + easeInOutQuad(t) * 0.45;
    rotZ = -4 + t * 2;
    filterCss = 'contrast(1.35) saturate(0.45) brightness(0.9)';
    eyebrow = 'WAIT A SECOND...';
    headline = effect.isRookSacrifice ? 'HE SACRIFICES...' : 'WAIT FOR IT...';
    evalHeightPct = 52;
    evalLabel = '+0.3';
    flashOpacity = t < 0.14 ? (1 - t / 0.14) * 0.55 : 0;
  } else if (elapsedMs < DROP_MS) {
    // SCENE 2 (428ms -> 857ms): WIND-UP — tilted 3D push-in + piece sliding from `from` -> `to`
    const t = clamp01((elapsedMs - BEAT_MS) / BEAT_MS);
    activePieces = beforePieces;
    showMoveArrow = true;
    showBrilliantOnSquare = false;
    slidingProgress = easeInOutQuad(Math.min(1, t / 0.88));
    cameraX = fromPos.x + (toPos.x - fromPos.x) * slidingProgress;
    cameraY = fromPos.y + (toPos.y - fromPos.y) * slidingProgress;
    cameraScale = 2.0 + t * 0.65;
    rotX = 24;
    rotZ = 9 - t * 4;
    filterCss = `contrast(${1.45 + t * 0.45}) saturate(${0.35 - t * 0.25}) brightness(${0.92 + t * 0.22})`;
    eyebrow = effect.isRookSacrifice ? 'THE ROOK?!' : 'HE DID NOT JUST...';
    headline = effect.san;
    evalHeightPct = 54 + t * 18;
    evalLabel = '+2.1';
    flashOpacity = t > 0.88 ? 0.15 : t < 0.1 ? 0.35 : 0;
  } else if (elapsedMs < DROP_MS + BEAT_MS * 2) {
    // SCENE 3 (857ms -> 1714ms): BEAT DROP #1 — HARD CUT ON THE DROP!
    const t = clamp01((elapsedMs - DROP_MS) / (BEAT_MS * 2));
    activePieces = afterPieces;
    showBrilliantOnSquare = true;
    cameraX = toPos.x;
    cameraY = toPos.y;
    cameraScale = 2.5 - easeOutCubic(t) * 0.72 + beatPulse * 0.16;
    rotX = 8 * (1 - t);
    rotZ = -7 + easeOutCubic(t) * 7;
    const hitShake = t < 0.35 ? (1 - t / 0.35) * 14 : beatPulse * 6;
    shakeX = Math.sin(elapsedMs * 0.085) * hitShake;
    shakeY = Math.cos(elapsedMs * 0.097) * hitShake * 0.75;
    filterCss = t < 0.22 ? 'contrast(1.85) saturate(0.08) brightness(1.18)' : 'contrast(1.38) saturate(1.35) brightness(1.04)';
    flashOpacity = t < 0.08 ? (1 - t / 0.08) * 0.96 : beatPulse * 0.38;
    rgbSplitPx = 4 + beatPulse * 8;
    evalHeightPct = 72 + easeOutCubic(Math.min(1, t * 2)) * 24;
    evalLabel = '!! WIN';
    eyebrow = effect.isRookSacrifice ? 'AND HE SACRIFICES' : 'BRILLIANT MOVE !!';
    headline = effect.isRookSacrifice ? 'THE ROOK!!' : 'BRILLIANT!!';
  } else if (elapsedMs < DROP_MS + BEAT_MS * 4) {
    // SCENE 4 (1714ms -> 2571ms): 4 RAPID-FIRE 214ms MONTAGE CUTS!
    const subMs = elapsedMs - (DROP_MS + BEAT_MS * 2);
    const halfBeatMs = BEAT_MS / 2; // ~214.3ms
    const cutIdx = Math.min(3, Math.floor(subMs / halfBeatMs));
    const cutT = clamp01((subMs - cutIdx * halfBeatMs) / halfBeatMs);
    flashOpacity = cutT < 0.22 ? (1 - cutT / 0.22) * 0.72 : 0;
    rgbSplitPx = 6 + (1 - cutT) * 9;
    evalHeightPct = 96;
    evalLabel = '!! +9.9';

    if (cutIdx === 0) {
      // Cut 4A: Negative/Invert extreme angled board close-up
      activePieces = afterPieces;
      cameraX = toPos.x;
      cameraY = toPos.y;
      cameraScale = 2.6 + cutT * 0.35;
      rotX = 16;
      rotZ = -16;
      filterCss = 'invert(0.92) contrast(1.85) saturate(1.3)';
      eyebrow = `${effect.san} !!`;
      headline = 'NO MERCY';
    } else if (cutIdx === 1) {
      // Cut 4B: Fullscreen Hero Piece Spotlight (Board tucked into dark backdrop)
      showBoard = false;
      showHeroPieceOverlay = true;
      cameraScale = 1.1 + cutT * 0.2;
      filterCss = 'contrast(1.45) saturate(1.4)';
      eyebrow = effect.isRookSacrifice ? 'THE SACRIFICE' : 'TACTICAL GENIUS';
      headline = effect.isRookSacrifice ? 'THE ROOK!!' : 'GENIUS!!';
    } else if (cutIdx === 2) {
      // Cut 4C: Dramatic 3D low-angle monochrome board sweep
      activePieces = afterPieces;
      cameraX = (fromPos.x + toPos.x) / 2;
      cameraY = (fromPos.y + toPos.y) / 2;
      cameraScale = 1.9 + cutT * 0.3;
      rotX = 34;
      rotZ = 14;
      filterCss = 'grayscale(1) contrast(1.9) brightness(1.08)';
      eyebrow = 'ENGINE VERDICT';
      headline = 'CALCULATED';
    } else {
      // Cut 4D: Hero piece RGB chromatic split slam
      showBoard = false;
      showHeroPieceOverlay = true;
      cameraScale = 1.25 - cutT * 0.1;
      filterCss = 'contrast(1.6) saturate(1.5)';
      eyebrow = `${effect.san} !!`;
      headline = 'CINEMA';
    }
  } else if (elapsedMs < DROP_MS + BEAT_MS * 6) {
    // SCENE 5 (2571ms -> 3428ms): BAR 2 CLIMAX — Slow-mo velocity 3D pull-back + Hero piece + Giant Title
    const t = clamp01((elapsedMs - (DROP_MS + BEAT_MS * 4)) / (BEAT_MS * 2));
    activePieces = afterPieces;
    showHeroPieceOverlay = true;
    cameraX = 50 + (toPos.x - 50) * (1 - easeOutCubic(t));
    cameraY = 50 + (toPos.y - 50) * (1 - easeOutCubic(t));
    cameraScale = 1.95 - easeOutCubic(t) * 0.72 + beatPulse * 0.09;
    rotX = 18 * (1 - easeOutCubic(t) * 0.45);
    rotZ = -9 * (1 - easeOutCubic(t));
    const hitShake = beatPulse * 10;
    shakeX = Math.sin(elapsedMs * 0.08) * hitShake;
    shakeY = Math.cos(elapsedMs * 0.09) * hitShake * 0.7;
    filterCss = 'contrast(1.32) saturate(1.35) brightness(0.95)';
    flashOpacity = t < 0.08 ? (1 - t / 0.08) * 0.9 : beatPulse * 0.25;
    rgbSplitPx = 4 + beatPulse * 6;
    evalHeightPct = 98;
    evalLabel = '!! M#';
    eyebrow = effect.isRookSacrifice ? 'ROOK SACRIFICE !!' : 'BRILLIANT SACRIFICE !!';
    headline = effect.isRookSacrifice ? 'THE ROOK!!' : 'BRILLIANT!!';
  } else {
    // SCENE 6 (3428ms -> 4285ms): OUTRO FREEZE-FRAME & FADE BACK TO LIVE GAME
    const t = clamp01((elapsedMs - (DROP_MS + BEAT_MS * 6)) / (MONTAGE_DURATION_MS - (DROP_MS + BEAT_MS * 6)));
    activePieces = afterPieces;
    showHeroPieceOverlay = true;
    cameraX = 50;
    cameraY = 50;
    cameraScale = 1.22 - t * 0.14;
    rotX = 6 * (1 - t);
    rotZ = 0;
    filterCss = `grayscale(${0.35 + t * 0.5}) contrast(1.45) brightness(${0.92 - t * 0.2})`;
    flashOpacity = t < 0.07 ? 0.3 : 0;
    rgbSplitPx = 3 * (1 - t);
    evalHeightPct = 98;
    evalLabel = '!!';
    eyebrow = `${effect.san} !!`;
    headline = effect.isRookSacrifice ? 'THE ROOK!!' : 'BRILLIANT!!';
  }

  // Overall outro fade in the last 260ms
  const masterOpacity =
    elapsedMs > MONTAGE_DURATION_MS - 260
      ? clamp01((MONTAGE_DURATION_MS - elapsedMs) / 260)
      : elapsedMs < 90
        ? clamp01(elapsedMs / 90)
        : 1;

  const progressPct = clamp01(elapsedMs / MONTAGE_DURATION_MS) * 100;
  const formattedTime = (elapsedMs / 1000).toFixed(2).padStart(5, '0');
  const totalTimeFormatted = (MONTAGE_DURATION_MS / 1000).toFixed(2);

  // Compute virtual camera translation so `(cameraX%, cameraY%)` stays centered in the board frame
  const translatePctX = (50 - cameraX) * (cameraScale - 1) * 0.55;
  const translatePctY = (50 - cameraY) * (cameraScale - 1) * 0.55;

  // Moving piece vector for Scene 2 slide
  const movingPiece = effect.from ? beforePieces.get(effect.from) : undefined;

  return createPortal(
    <div
      aria-hidden="true"
      style={{ opacity: masterOpacity }}
      className="pointer-events-none fixed inset-0 z-[130] overflow-hidden select-none bg-stone-950/88 backdrop-blur-sm"
    >
      {/* Dynamic Camera Quake Container */}
      <div
        style={{
          transform: `translate3d(${shakeX}px, ${shakeY}px, 0)`,
        }}
        className="relative flex h-full w-full items-center justify-center overflow-hidden"
      >
        {/* Background Radial Speed Lines */}
        <svg
          viewBox="0 0 200 200"
          style={{
            transform: `translate(-50%, -50%) rotate(${(elapsedMs * 0.03) % 360}deg) scale(${1.05 + beatPulse * 0.14})`,
            opacity: isPreDrop ? 0.25 : 0.72,
          }}
          className="absolute left-1/2 top-1/2 h-[185vmax] w-[185vmax]"
        >
          {Array.from({ length: 36 }, (_, idx) => {
            const angle = (idx * 10 * Math.PI) / 180;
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
                    ? 'rgba(34, 211, 238, 0.65)'
                    : idx % 4 === 2
                      ? 'rgba(244, 63, 94, 0.45)'
                      : 'rgba(255, 255, 255, 0.35)'
                }
                strokeWidth={idx % 3 === 0 ? 1.6 : 0.8}
                strokeLinecap="round"
              />
            );
          })}
        </svg>

        {/* Video Clip Stage: Live 3D Perspective Chessboard Replay + Eval Bar */}
        {showBoard && (
          <div
            style={{
              perspective: '1100px',
              filter: filterCss,
            }}
            className="relative flex items-center justify-center gap-3 sm:gap-5 px-4"
          >
            {/* Mini Animated Eval Bar */}
            <div className="hidden sm:flex flex-col items-center gap-1.5">
              <div className="relative h-[58vmin] max-h-[460px] w-5 overflow-hidden rounded-md border border-cyan-400/50 bg-stone-900 shadow-[0_0_24px_rgba(34,211,238,0.3)]">
                <div
                  style={{
                    height: `${evalHeightPct}%`,
                    transition: 'height 120ms ease-out',
                  }}
                  className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-emerald-400 via-cyan-300 to-white"
                />
              </div>
              <span className="font-mono text-[10px] font-black tracking-wider text-cyan-300">
                {evalLabel}
              </span>
            </div>

            {/* 3D Camera Transformed Live Position Clip */}
            <div
              style={{
                transform: `rotateX(${rotX}deg) rotateZ(${rotZ}deg) scale(${cameraScale}) translate3d(${translatePctX}%, ${translatePctY}%, 0)`,
                boxShadow:
                  '0 28px 90px rgba(0, 0, 0, 0.9), 0 0 60px rgba(34, 211, 238, 0.35)',
              }}
              className="relative aspect-square w-[74vmin] max-w-[520px] overflow-hidden rounded-2xl border-2 border-cyan-300/80 bg-stone-900"
            >
              <div className="grid h-full w-full grid-cols-8 grid-rows-8">
                {displayRanks.map((rank) =>
                  displayFiles.map((file) => {
                    const sq = `${file}${rank}` as Square;
                    const fIdx = FILES.indexOf(file);
                    const rNum = Number(rank);
                    const isLight = (fIdx + rNum) % 2 === 1;
                    const isFromSq = effect.from === sq;
                    const isToSq = effect.square === sq;
                    const hideOriginForSlide = slidingProgress !== null && isFromSq;
                    const piece = hideOriginForSlide ? undefined : activePieces.get(sq);

                    let bg = isLight ? '#E2E8F0' : '#334155';
                    if (isFromSq || isToSq) {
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
                            <ChessPieceSvg
                              type={piece.type}
                              color={piece.color}
                              pieceSet={pieceSet}
                            />
                          </div>
                        )}
                        {showBrilliantOnSquare && isToSq && (
                          <div
                            style={{
                              transform: `scale(${1 + beatPulse * 0.25})`,
                            }}
                            className="absolute -top-1 -right-1 z-20 flex h-[34%] w-[34%] items-center justify-center rounded-full bg-[#26C2A3] text-[10px] sm:text-xs font-mono font-black text-white ring-2 ring-white shadow-[0_0_16px_rgba(38,194,163,0.95)]"
                          >
                            !!
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Trajectory Arrow during Scene 1 & Scene 2 */}
              {showMoveArrow && effect.from && (
                <svg
                  viewBox="0 0 100 100"
                  className="pointer-events-none absolute inset-0 z-10 h-full w-full"
                >
                  <defs>
                    <marker
                      id={`montage-arrow-${effect.key}`}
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
                    strokeOpacity="0.88"
                    markerEnd={`url(#montage-arrow-${effect.key})`}
                  />
                </svg>
              )}

              {/* Sliding Piece Animation in Scene 2 */}
              {slidingProgress !== null && movingPiece && effect.from && (
                <div
                  style={{
                    left: `${fromPos.x + (toPos.x - fromPos.x) * slidingProgress}%`,
                    top: `${fromPos.y + (toPos.y - fromPos.y) * slidingProgress}%`,
                    width: '12.5%',
                    height: '12.5%',
                    transform: `translate(-50%, -50%) scale(${1.18 + slidingProgress * 0.22})`,
                    filter: 'drop-shadow(0 0 14px rgba(34, 211, 238, 0.95))',
                  }}
                  className="pointer-events-none absolute z-20 flex items-center justify-center"
                >
                  <div className="h-[86%] w-[86%]">
                    <ChessPieceSvg
                      type={movingPiece.type}
                      color={movingPiece.color}
                      pieceSet={pieceSet}
                    />
                  </div>
                </div>
              )}

              {/* Impact Shockwave Ring on Target Square */}
              {!isPreDrop && showBrilliantOnSquare && (
                <div
                  style={{
                    left: `${toPos.x}%`,
                    top: `${toPos.y}%`,
                    transform: `translate(-50%, -50%) scale(${0.6 + (1 - beatPhase) * 3.8})`,
                    opacity: beatPhase < 0.75 ? (1 - beatPhase / 0.75) * 0.9 : 0,
                  }}
                  className="pointer-events-none absolute z-15 h-[14%] w-[14%] rounded-full border-[3px] border-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.9)]"
                />
              )}
            </div>
          </div>
        )}

        {/* Giant Hero Piece Spotlight (Scenes 4B, 4D, 5, 6) */}
        {showHeroPieceOverlay && (
          <div
            style={{
              transform: `scale(${0.98 + beatPulse * 0.18}) rotate(${
                beatPulse * (Math.floor(beatIndexFloat) % 2 === 0 ? -5 : 5)
              }deg)`,
            }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center pb-14"
          >
            <div className="relative flex items-center justify-center">
              <div className="absolute h-52 w-52 sm:h-72 sm:w-72 rounded-full bg-cyan-400/35 blur-3xl" />
              <div
                style={{
                  transform: `translate3d(${-rgbSplitPx * 2.2}px, ${-rgbSplitPx * 0.6}px, 0)`,
                  filter: 'drop-shadow(0 0 22px rgba(34,211,238,0.95)) opacity(0.68)',
                }}
                className="absolute h-36 w-36 sm:h-52 sm:w-52"
              >
                <ChessPieceSvg type={heroPieceType} color={heroPieceColor} pieceSet={pieceSet} />
              </div>
              <div
                style={{
                  transform: `translate3d(${rgbSplitPx * 2.2}px, ${rgbSplitPx * 0.6}px, 0)`,
                  filter: 'drop-shadow(0 0 22px rgba(244,63,94,0.95)) opacity(0.68)',
                }}
                className="absolute h-36 w-36 sm:h-52 sm:w-52"
              >
                <ChessPieceSvg type={heroPieceType} color={heroPieceColor} pieceSet={pieceSet} />
              </div>
              <div
                style={{ filter: 'drop-shadow(0 20px 40px rgba(0,0,0,0.9))' }}
                className="relative h-36 w-36 sm:h-52 sm:w-52"
              >
                <ChessPieceSvg type={heroPieceType} color={heroPieceColor} pieceSet={pieceSet} />
              </div>
              <div className="absolute -top-2 -right-2 flex h-14 w-14 sm:h-18 sm:w-18 items-center justify-center rounded-full bg-[#26C2A3] text-white font-mono text-2xl sm:text-3xl font-black ring-4 ring-white shadow-[0_0_36px_rgba(38,194,163,0.98)]">
                !!
              </div>
            </div>
          </div>
        )}

        {/* CRT / VHS Film Grain & Scanlines */}
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0px, transparent 3px, rgba(255,255,255,0.06) 4px)',
          }}
        />

        {/* Edge Neon Vignette */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: `inset 0 0 ${90 + beatPulse * 70}px rgba(34,211,238,${0.32 + beatPulse * 0.35}), inset 0 0 200px rgba(0,0,0,0.85)`,
          }}
        />

        {/* Hard Beat-Cut White/Cyan Flash */}
        {flashOpacity > 0.01 && (
          <div
            style={{ opacity: flashOpacity }}
            className="pointer-events-none absolute inset-0 bg-cyan-50"
          />
        )}

        {/* Giant Kinetic TikTok Typography Overlay */}
        <div
          style={{
            transform: `scale(${1 + beatPulse * 0.11}) skewX(-6deg)`,
          }}
          className="pointer-events-none fixed inset-x-4 bottom-[14vh] sm:bottom-[15vh] z-30 flex flex-col items-center text-center"
        >
          <div
            className="font-mono text-xs sm:text-sm font-black uppercase tracking-[0.38em] text-cyan-300"
            style={{ textShadow: '0 2px 12px rgba(0,0,0,0.98)' }}
          >
            {eyebrow}
          </div>
          <div
            className="mt-1 font-display text-5xl sm:text-7xl md:text-8xl font-black italic uppercase tracking-tight text-white leading-[0.9]"
            style={{
              textShadow: `${-rgbSplitPx}px 0 0 rgba(34, 211, 238, 0.98), ${rgbSplitPx}px 0 0 rgba(244, 63, 94, 0.96), 0 12px 36px rgba(0, 0, 0, 0.98)`,
            }}
          >
            {headline}
          </div>
          <div
            className="mt-2 font-mono text-sm sm:text-lg font-extrabold tracking-[0.26em] uppercase text-white"
            style={{
              textShadow: '-2px 0 0 rgba(34,211,238,0.9), 2px 0 0 rgba(244,63,94,0.85), 0 4px 14px rgba(0,0,0,0.98)',
            }}
          >
            {effect.san} !! · {effect.isRookSacrifice ? 'ROOK SACRIFICE' : 'TACTICAL GENIUS'}
          </div>
        </div>
      </div>

      {/* Top Widescreen Cinema Bar + Video Timecode + Skip */}
      <div className="fixed inset-x-0 top-0 z-40 flex h-[9vh] sm:h-[11vh] items-end justify-between border-b border-cyan-400/50 bg-stone-950/96 px-4 sm:px-8 pb-2.5">
        <div className="flex items-center gap-2.5 font-mono text-[10px] sm:text-xs font-bold tracking-[0.22em]">
          <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
          <span className="text-rose-400">REC</span>
          <span className="text-stone-400 hidden sm:inline">·</span>
          <span className="text-cyan-300">{clipLabel}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-[10px] sm:text-xs font-semibold tracking-wider text-stone-300">
            {formattedTime}s / {totalTimeFormatted}s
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
      <div className="fixed inset-x-0 bottom-0 z-40 flex h-[9vh] sm:h-[11vh] flex-col justify-start border-t border-cyan-400/50 bg-stone-950/96 px-4 sm:px-8 pt-2">
        {/* Progress bar */}
        <div className="h-1 w-full overflow-hidden rounded-full bg-stone-800">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-gradient-to-r from-cyan-400 via-white to-rose-500"
          />
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span className="font-mono text-[10px] sm:text-xs font-bold tracking-[0.2em] text-stone-400 uppercase">
            SquareEight Montage · 140 BPM Phonk
          </span>
          {/* Live beat-reactive mini equalizer */}
          <div className="flex items-end gap-1 h-4">
            {[0.65, 1.0, 0.8, 0.95, 0.55, 0.9, 0.7].map((weight, i) => {
              const barH = isPreDrop
                ? 25 + ((elapsedMs / DROP_MS) * 55 * weight)
                : 25 + beatPulse * 75 * weight + Math.abs(Math.sin(elapsedMs * 0.018 + i)) * 20;
              return (
                <span
                  key={i}
                  style={{ height: `${Math.min(100, barH)}%` }}
                  className={`w-1 rounded-full ${
                    i % 2 === 0 ? 'bg-cyan-400' : 'bg-rose-400'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
