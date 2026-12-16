import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Crosshair,
  Crown,
  Flame,
  GraduationCap,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import {
  MATE_PATTERN_LESSONS,
  PRINCIPLE_LESSONS,
  VISION_DRILLS,
} from '../data/learnLessons';
import { OPENING_COACH_LINES } from '../data/openingCoach';
import type {
  BoardTheme,
  PendingPromotion,
  PieceSet,
  PromotionPiece,
} from '../types/chess';
import { isRookSacrifice } from '../engine/stockfishService';
import { playChessSound } from '../utils/sound';
import {
  loadLearnProgress,
  markLearnItemCompleted,
  recordLearnVisionResult,
  type StoredLearnProgress,
} from '../utils/storage';
import { ChessBoard } from './ChessBoard';
import { ChessPieceSvg } from './ChessPieceSvg';

type LearnTab = 'mates' | 'vision' | 'principles' | 'openings';

interface LearnWorkspaceProps {
  boardTheme: BoardTheme;
  pieceSet: PieceSet;
  soundEnabled: boolean;
  onOpenOpeningCoach: (lineId?: string) => void;
  onOpenPlayVsCoach: () => void;
  onStatsChange?: () => void;
}

const VISION_BOARD_COLORS: Record<BoardTheme, { light: string; dark: string }> = {
  tournament: { light: '#EEEED2', dark: '#769656' },
  walnut: { light: '#F0D9B5', dark: '#B58863' },
  slate: { light: '#E6E9EE', dark: '#6B7D92' },
  midnight: { light: '#CBD5E1', dark: '#334155' },
  royal: { light: '#F3EFE0', dark: '#1D5C4B' },
  coral: { light: '#F4ECE4', dark: '#B95742' },
  amethyst: { light: '#EFEBF8', dark: '#6D4C9E' },
  obsidian: { light: '#D6D3CD', dark: '#27272A' },
  nordic: { light: '#EBF4FA', dark: '#3B6E8C' },
  sage: { light: '#F2F6EE', dark: '#5B7F5E' },
  mahogany: { light: '#F4E6D3', dark: '#7C2D12' },
  goldleaf: { light: '#FAF5E4', dark: '#9A7422' },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const LearnWorkspace: React.FC<LearnWorkspaceProps> = ({
  boardTheme,
  pieceSet,
  soundEnabled,
  onOpenOpeningCoach,
  onOpenPlayVsCoach,
  onStatsChange,
}) => {
  const [activeTab, setActiveTab] = useState<LearnTab>('mates');
  const [progress, setProgress] = useState<StoredLearnProgress>(() => loadLearnProgress());

  // Mate Patterns State
  const [mateIdx, setMateIdx] = useState<number>(0);
  const mateLesson = MATE_PATTERN_LESSONS[mateIdx] ?? MATE_PATTERN_LESSONS[0];
  const mateChessRef = useRef<Chess>(new Chess(mateLesson.fen));
  const [mateFen, setMateFen] = useState<string>(mateLesson.fen);
  const [mateStepIdx, setMateStepIdx] = useState<number>(0);
  const [mateSolved, setMateSolved] = useState<boolean>(false);
  const [mateFailed, setMateFailed] = useState<boolean>(false);
  const [mateLastMove, setMateLastMove] = useState<{
    from: string;
    to: string;
    isCapture?: boolean;
  } | null>(null);
  const [mateHintArrow, setMateHintArrow] = useState<{ from: string; to: string } | null>(null);
  const [matePromo, setMatePromo] = useState<PendingPromotion | null>(null);
  const replyTimerRef = useRef<number | null>(null);

  // Vision Lab State
  const [visionFilter, setVisionFilter] = useState<'all' | 'hanging' | 'fork'>('all');
  const filteredVision = useMemo(
    () =>
      VISION_DRILLS.filter(
        (d) => visionFilter === 'all' || d.kind === visionFilter
      ),
    [visionFilter]
  );
  const [visionIdx, setVisionIdx] = useState<number>(0);
  const visionDrill = filteredVision[visionIdx % filteredVision.length] ?? VISION_DRILLS[0];
  const [visionPickedSquare, setVisionPickedSquare] = useState<string | null>(null);
  const [visionStatus, setVisionStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');

  // Principles Lab State
  const [principleIdx, setPrincipleIdx] = useState<number>(0);
  const principleLesson = PRINCIPLE_LESSONS[principleIdx] ?? PRINCIPLE_LESSONS[0];
  const prinChessRef = useRef<Chess>(new Chess(principleLesson.fen));
  const [prinFen, setPrinFen] = useState<string>(principleLesson.fen);
  const [prinSolved, setPrinSolved] = useState<boolean>(false);
  const [prinFeedback, setPrinFeedback] = useState<string | null>(null);
  const [prinLastMove, setPrinLastMove] = useState<{
    from: string;
    to: string;
    isCapture?: boolean;
  } | null>(null);
  const [prinHintArrow, setPrinHintArrow] = useState<{ from: string; to: string } | null>(null);
  const [prinPromo, setPrinPromo] = useState<PendingPromotion | null>(null);

  // Opening Coach Catalog State
  const [openingSideFilter, setOpeningSideFilter] = useState<'all' | 'w' | 'b'>('all');

  const clearReplyTimer = useCallback(() => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  }, []);

  const resetMateLesson = useCallback(
    (lesson = mateLesson) => {
      clearReplyTimer();
      mateChessRef.current = new Chess(lesson.fen);
      setMateFen(lesson.fen);
      setMateStepIdx(0);
      setMateSolved(false);
      setMateFailed(false);
      setMateLastMove(null);
      setMateHintArrow(null);
      setMatePromo(null);
    },
    [clearReplyTimer, mateLesson]
  );

  const resetPrincipleLesson = useCallback((lesson = principleLesson) => {
    prinChessRef.current = new Chess(lesson.fen);
    setPrinFen(lesson.fen);
    setPrinSolved(false);
    setPrinFeedback(null);
    setPrinLastMove(null);
    setPrinHintArrow(null);
    setPrinPromo(null);
  }, [principleLesson]);

  useEffect(() => {
    resetMateLesson(mateLesson);
    return clearReplyTimer;
  }, [mateLesson, resetMateLesson, clearReplyTimer]);

  useEffect(() => {
    resetPrincipleLesson(principleLesson);
  }, [principleLesson, resetPrincipleLesson]);

  useEffect(() => {
    setVisionPickedSquare(null);
    setVisionStatus('idle');
  }, [visionDrill.id]);

  // --- Mate Patterns Interaction ---
  const mateBoardChess = useMemo(() => new Chess(mateFen), [mateFen]);
  const mateCheckedKing = useMemo(() => {
    if (!mateBoardChess.isCheck()) return null;
    const t = mateBoardChess.turn();
    for (const row of mateBoardChess.board()) {
      for (const cell of row) {
        if (cell && cell.type === 'k' && cell.color === t) return cell.square;
      }
    }
    return null;
  }, [mateBoardChess]);

  const executeMateAttempt = useCallback(
    (from: Square, to: Square, promotion?: PromotionPiece) => {
      if (mateSolved || mateFailed) return;
      const expectedLan = mateLesson.solution[mateStepIdx];
      if (!expectedLan) return;

      const fenBefore = mateChessRef.current.fen();
      const test = new Chess(fenBefore);
      try {
        const mv = test.move({ from, to, promotion });
        const playedLan = mv.lan;
        if (playedLan === expectedLan) {
          mateChessRef.current.move({ from, to, promotion });
          setMateFen(mateChessRef.current.fen());
          setMateLastMove({ from: mv.from, to: mv.to, isCapture: mv.isCapture() });
          setMateHintArrow(null);

          const nextStep = mateStepIdx + 1;
          if (nextStep >= mateLesson.solution.length) {
            setMateSolved(true);
            setMateStepIdx(nextStep);
            const nextProgress = markLearnItemCompleted(mateLesson.id);
            setProgress(nextProgress);
            onStatsChange?.();
            if (isRookSacrifice(fenBefore, playedLan)) {
              playChessSound('rookSacrifice', soundEnabled);
            } else {
              playChessSound('gameover', soundEnabled);
            }
          } else {
            if (mateChessRef.current.isCheck()) {
              playChessSound('check', soundEnabled);
            } else {
              playChessSound(mv.isCapture() ? 'capture' : 'move', soundEnabled);
            }
            setMateStepIdx(nextStep);
            const replyLan = mateLesson.solution[nextStep];
            replyTimerRef.current = window.setTimeout(() => {
              if (!replyLan) return;
              try {
                const replyMv = mateChessRef.current.move({
                  from: replyLan.slice(0, 2) as Square,
                  to: replyLan.slice(2, 4) as Square,
                  promotion: replyLan[4] as PromotionPiece | undefined,
                });
                setMateFen(mateChessRef.current.fen());
                setMateLastMove({
                  from: replyMv.from,
                  to: replyMv.to,
                  isCapture: replyMv.isCapture(),
                });
                setMateStepIdx(nextStep + 1);
                playChessSound(
                  mateChessRef.current.isCheck()
                    ? 'check'
                    : replyMv.isCapture()
                      ? 'capture'
                      : 'move',
                  soundEnabled
                );
              } catch {
                // Ignore invalid reply fallback
              }
            }, 340);
          }
        } else {
          setMateFailed(true);
          playChessSound('illegal', soundEnabled);
        }
      } catch {
        // Illegal move
      }
    },
    [mateFailed, mateLesson, mateSolved, mateStepIdx, onStatsChange, soundEnabled]
  );

  const handleMateAttemptMove = useCallback(
    (from: Square, to: Square) => {
      if (mateSolved || mateFailed) return;
      const legal = mateChessRef.current.moves({ square: from, verbose: true });
      const matching = legal.filter((m) => m.to === to);
      if (matching.length === 0) return;
      if (matching.some((m) => m.isPromotion())) {
        setMatePromo({ from, to, color: mateChessRef.current.turn() });
        return;
      }
      executeMateAttempt(from, to);
    },
    [executeMateAttempt, mateFailed, mateSolved]
  );

  // --- Principles Interaction ---
  const prinBoardChess = useMemo(() => new Chess(prinFen), [prinFen]);
  const prinCheckedKing = useMemo(() => {
    if (!prinBoardChess.isCheck()) return null;
    const t = prinBoardChess.turn();
    for (const row of prinBoardChess.board()) {
      for (const cell of row) {
        if (cell && cell.type === 'k' && cell.color === t) return cell.square;
      }
    }
    return null;
  }, [prinBoardChess]);

  const executePrincipleMove = useCallback(
    (from: Square, to: Square, promotion?: PromotionPiece) => {
      if (prinSolved) return;
      const test = new Chess(prinChessRef.current.fen());
      try {
        const mv = test.move({ from, to, promotion });
        const playedLan = mv.lan;
        if (principleLesson.acceptedMoves.includes(playedLan)) {
          prinChessRef.current.move({ from, to, promotion });
          setPrinFen(prinChessRef.current.fen());
          setPrinLastMove({ from: mv.from, to: mv.to, isCapture: mv.isCapture() });
          setPrinHintArrow(null);
          setPrinSolved(true);
          setPrinFeedback(`Strong choice (${mv.san})! ${principleLesson.explanation}`);
          const nextProgress = markLearnItemCompleted(principleLesson.id);
          setProgress(nextProgress);
          onStatsChange?.();
          playChessSound(mv.isCapture() ? 'capture' : 'move', soundEnabled);
        } else {
          setPrinFeedback(
            `${mv.san} is legal, but there is a more principled move in this position. Try again or tap Hint.`
          );
          playChessSound('illegal', soundEnabled);
        }
      } catch {
        // Ignore illegal moves
      }
    },
    [onStatsChange, prinSolved, principleLesson, soundEnabled]
  );

  const handlePrincipleAttemptMove = useCallback(
    (from: Square, to: Square) => {
      if (prinSolved) return;
      const legal = prinChessRef.current.moves({ square: from, verbose: true });
      const matching = legal.filter((m) => m.to === to);
      if (matching.length === 0) return;
      if (matching.some((m) => m.isPromotion())) {
        setPrinPromo({ from, to, color: prinChessRef.current.turn() });
        return;
      }
      executePrincipleMove(from, to);
    },
    [executePrincipleMove, prinSolved]
  );

  // --- Vision Board Interaction ---
  const visionBoardChess = useMemo(() => new Chess(visionDrill.fen), [visionDrill.fen]);
  const handleVisionSquareClick = useCallback(
    (sq: string) => {
      if (visionStatus === 'correct') return;
      setVisionPickedSquare(sq);
      const isRight = sq === visionDrill.targetSquare;
      setVisionStatus(isRight ? 'correct' : 'wrong');
      let nextProgress = recordLearnVisionResult(isRight);
      if (isRight) {
        nextProgress = markLearnItemCompleted(visionDrill.id);
        playChessSound('capture', soundEnabled);
      } else {
        playChessSound('illegal', soundEnabled);
      }
      setProgress(nextProgress);
      onStatsChange?.();
    },
    [onStatsChange, soundEnabled, visionDrill.id, visionDrill.targetSquare, visionStatus]
  );

  const totalAcademyItems =
    MATE_PATTERN_LESSONS.length + VISION_DRILLS.length + PRINCIPLE_LESSONS.length;
  const completedCount = progress.completedIds.length;

  const filteredOpenings = useMemo(
    () =>
      OPENING_COACH_LINES.filter(
        (l) => openingSideFilter === 'all' || l.side === openingSideFilter
      ),
    [openingSideFilter]
  );

  const visionPalette = VISION_BOARD_COLORS[boardTheme] ?? VISION_BOARD_COLORS.tournament;

  return (
    <div className="mx-auto max-w-[1160px] space-y-5">
      {/* Academy Header Strip */}
      <section className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {completedCount}/{totalAcademyItems} drills mastered
              </span>
              <span aria-hidden="true">·</span>
              <span>Vision Best Streak {progress.bestVisionStreak}</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
              Chess Academy &amp; Training Labs
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
              Master iconic checkmate motifs, sharpen board vision for hanging pieces and forks, practice core chess principles, or drill openings—then test your skills live against a Chess Coach.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenPlayVsCoach}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <GraduationCap className="w-4 h-4" aria-hidden="true" />
            <span>Play vs Live Coach</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Sub-mode Tab Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(
          [
            {
              id: 'mates',
              label: 'Checkmate Patterns',
              sub: `${MATE_PATTERN_LESSONS.filter((l) => progress.completedIds.includes(l.id)).length}/${MATE_PATTERN_LESSONS.length} done`,
              icon: <Crown className="w-4 h-4" aria-hidden="true" />,
            },
            {
              id: 'vision',
              label: 'Vision & Threats',
              sub: `Streak ${progress.visionStreak}`,
              icon: <Crosshair className="w-4 h-4" aria-hidden="true" />,
            },
            {
              id: 'principles',
              label: 'Chess Principles',
              sub: `${PRINCIPLE_LESSONS.filter((l) => progress.completedIds.includes(l.id)).length}/${PRINCIPLE_LESSONS.length} done`,
              icon: <Compass className="w-4 h-4" aria-hidden="true" />,
            },
            {
              id: 'openings',
              label: 'Openings Library',
              sub: `${OPENING_COACH_LINES.length} Lines`,
              icon: <BookOpen className="w-4 h-4" aria-hidden="true" />,
            },
          ] as { id: LearnTab; label: string; sub: string; icon: React.ReactNode }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/75 dark:bg-emerald-950/45 text-emerald-950 dark:text-emerald-100'
                  : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-900'
              }`}
            >
              <span
                className={
                  active
                    ? 'text-emerald-700 dark:text-emerald-400 shrink-0'
                    : 'text-stone-500 dark:text-stone-400 shrink-0'
                }
              >
                {tab.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold truncate">{tab.label}</span>
                <span className="block font-mono text-[11px] opacity-75 tabular-nums truncate">
                  {tab.sub}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive Learning Content */}
      {activeTab === 'mates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 flex justify-center">
            <div className="w-full max-w-[540px]">
              <ChessBoard
                fen={mateFen}
                flipped={false}
                canInteract={!mateSolved && !mateFailed && mateBoardChess.turn() === 'w'}
                activeTurn={mateBoardChess.turn()}
                humanColor="w"
                lastMove={mateLastMove}
                checkedKingSquare={mateCheckedKing}
                theme={boardTheme}
                pieceSet={pieceSet}
                soundEnabled={soundEnabled}
                pendingPromotion={matePromo}
                onAttemptMove={handleMateAttemptMove}
                onSelectPromotion={(p) => {
                  if (!matePromo) return;
                  const { from, to } = matePromo;
                  setMatePromo(null);
                  executeMateAttempt(from, to, p);
                }}
                onCancelPromotion={() => setMatePromo(null)}
                isReviewingHistory={false}
                onJumpToLive={() => {}}
                hintArrow={mateHintArrow}
              />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    {mateLesson.patternName} · {mateLesson.difficulty}
                  </div>
                  <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                    {mateLesson.title}
                  </h2>
                </div>
                {progress.completedIds.includes(mateLesson.id) && (
                  <CheckCircle2
                    className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0"
                    aria-label="Mastered"
                  />
                )}
              </div>

              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                {mateLesson.description}
              </p>

              <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/75 dark:bg-stone-900/50 p-3 text-xs text-stone-700 dark:text-stone-300">
                <span className="font-semibold text-stone-900 dark:text-stone-100">
                  Recognition Cue:{' '}
                </span>
                {mateLesson.recognitionCue}
              </div>

              {mateSolved && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/40 p-3 text-xs text-emerald-900 dark:text-emerald-200 font-medium">
                  Checkmate delivered! You spotted the {mateLesson.patternName} pattern cleanly.
                </div>
              )}

              {mateFailed && (
                <div className="rounded-xl border border-red-400/50 bg-red-50/80 dark:bg-red-950/40 p-3 text-xs text-red-900 dark:text-red-200 font-medium">
                  Not the forced checkmate move—reset the board and check the pattern cue!
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const lan = mateLesson.solution[mateStepIdx];
                    if (lan) {
                      setMateHintArrow({ from: lan.slice(0, 2), to: lan.slice(2, 4) });
                    }
                  }}
                  disabled={mateSolved || mateFailed}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                  <span>Hint</span>
                </button>

                <button
                  type="button"
                  onClick={() => resetMateLesson(mateLesson)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMateIdx((i) => (i + 1) % MATE_PATTERN_LESSONS.length)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <span>Next Pattern</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="border-t border-stone-200 dark:border-stone-800 pt-3 grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                {MATE_PATTERN_LESSONS.map((item, idx) => {
                  const active = idx === mateIdx;
                  const done = progress.completedIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setMateIdx(idx)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/75 dark:bg-emerald-950/40 font-semibold text-emerald-950 dark:text-emerald-100'
                          : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                      }`}
                    >
                      <span className="truncate">{item.patternName}</span>
                      {done && (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {activeTab === 'vision' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 flex justify-center">
            <div className="w-full max-w-[540px] aspect-square rounded-xl overflow-hidden border border-stone-300 dark:border-stone-700 shadow-sm grid grid-cols-8 grid-rows-8 select-none">
              {RANKS.map((rank, rIdx) =>
                FILES.map((file, fIdx) => {
                  const sq = `${file}${rank}` as Square;
                  const isLight = (rIdx + fIdx) % 2 === 0;
                  const piece = visionBoardChess.get(sq);
                  const isPicked = visionPickedSquare === sq;
                  const isTarget = sq === visionDrill.targetSquare;
                  const showCorrectRing =
                    (visionStatus === 'correct' && isTarget) ||
                    (visionStatus === 'wrong' && isTarget);
                  const showWrongRing = visionStatus === 'wrong' && isPicked && !isTarget;

                  return (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => handleVisionSquareClick(sq)}
                      style={{
                        backgroundColor: isLight
                          ? visionPalette.light
                          : visionPalette.dark,
                      }}
                      className="relative flex items-center justify-center focus:outline-none hover:brightness-95 transition-[filter]"
                      aria-label={`Square ${sq}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
                    >
                      {rIdx === 7 && (
                        <span className="absolute bottom-0.5 right-1 font-mono text-[10px] font-semibold opacity-65 pointer-events-none">
                          {file}
                        </span>
                      )}
                      {fIdx === 0 && (
                        <span className="absolute top-0.5 left-1 font-mono text-[10px] font-semibold opacity-65 pointer-events-none">
                          {rank}
                        </span>
                      )}
                      {piece && (
                        <ChessPieceSvg
                          type={piece.type}
                          color={piece.color}
                          pieceSet={pieceSet}
                          className="w-[82%] h-[82%] pointer-events-none"
                        />
                      )}
                      {showCorrectRing && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 ring-4 ring-inset ring-emerald-500 bg-emerald-400/30 pointer-events-none"
                        />
                      )}
                      {showWrongRing && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 ring-4 ring-inset ring-red-500 bg-red-500/30 pointer-events-none"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'hanging', label: 'Hanging Pieces' },
                      { id: 'fork', label: 'Fork Squares' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setVisionFilter(opt.id);
                        setVisionIdx(0);
                      }}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        visionFilter === opt.id
                          ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <span className="inline-flex items-center gap-1 font-mono text-xs text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
                  <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{progress.visionStreak}</span>
                </span>
              </div>

              <div>
                <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                  {visionDrill.kind === 'hanging' ? 'Threat Scan' : 'Fork Vision'}
                </div>
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                  {visionDrill.title}
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-300 mt-1.5 leading-relaxed">
                  {visionDrill.prompt}
                </p>
              </div>

              {visionStatus === 'correct' && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/40 p-3 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                  <div className="font-semibold">
                    Sharp eyes! Square {visionDrill.targetSquare} is right on target.
                  </div>
                  <p className="opacity-90 leading-relaxed">{visionDrill.explanation}</p>
                </div>
              )}

              {visionStatus === 'wrong' && (
                <div className="rounded-xl border border-red-400/50 bg-red-50/80 dark:bg-red-950/40 p-3 text-xs text-red-900 dark:text-red-200 space-y-1">
                  <div className="font-semibold">
                    Target square was {visionDrill.targetSquare} (highlighted in green).
                  </div>
                  <p className="opacity-90 leading-relaxed">{visionDrill.explanation}</p>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  Drill {(visionIdx % filteredVision.length) + 1}/{filteredVision.length}
                </span>
                <button
                  type="button"
                  onClick={() => setVisionIdx((i) => (i + 1) % filteredVision.length)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <span>Next Drill</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {activeTab === 'principles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 flex justify-center">
            <div className="w-full max-w-[540px]">
              <ChessBoard
                fen={prinFen}
                flipped={prinBoardChess.turn() === 'b' && !prinSolved}
                canInteract={!prinSolved}
                activeTurn={prinBoardChess.turn()}
                humanColor={prinBoardChess.turn()}
                lastMove={prinLastMove}
                checkedKingSquare={prinCheckedKing}
                theme={boardTheme}
                pieceSet={pieceSet}
                soundEnabled={soundEnabled}
                pendingPromotion={prinPromo}
                onAttemptMove={handlePrincipleAttemptMove}
                onSelectPromotion={(p) => {
                  if (!prinPromo) return;
                  const { from, to } = prinPromo;
                  setPrinPromo(null);
                  executePrincipleMove(from, to, p);
                }}
                onCancelPromotion={() => setPrinPromo(null)}
                isReviewingHistory={false}
                onJumpToLive={() => {}}
                hintArrow={prinHintArrow}
              />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    {principleLesson.category} Principle
                  </div>
                  <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                    {principleLesson.title}
                  </h2>
                </div>
                {progress.completedIds.includes(principleLesson.id) && (
                  <CheckCircle2
                    className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0"
                    aria-label="Mastered"
                  />
                )}
              </div>

              <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/75 dark:bg-stone-900/50 p-3 text-xs text-stone-700 dark:text-stone-300 space-y-1">
                <div className="font-semibold text-stone-900 dark:text-stone-100">
                  Core Rule: {principleLesson.principle}
                </div>
                <p className="opacity-90">{principleLesson.prompt}</p>
              </div>

              {prinFeedback && (
                <div
                  className={`rounded-xl border p-3 text-xs font-medium ${
                    prinSolved
                      ? 'border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                      : 'border-amber-400/50 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {prinFeedback}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const lan = principleLesson.acceptedMoves[0];
                    if (lan) {
                      setPrinHintArrow({ from: lan.slice(0, 2), to: lan.slice(2, 4) });
                    }
                  }}
                  disabled={prinSolved}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                  <span>Hint ({principleLesson.bestSan})</span>
                </button>

                <button
                  type="button"
                  onClick={() => resetPrincipleLesson(principleLesson)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPrincipleIdx((i) => (i + 1) % PRINCIPLE_LESSONS.length)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <span>Next Lesson</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="border-t border-stone-200 dark:border-stone-800 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                {PRINCIPLE_LESSONS.map((item, idx) => {
                  const active = idx === principleIdx;
                  const done = progress.completedIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPrincipleIdx(idx)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/75 dark:bg-emerald-950/40 font-semibold text-emerald-950 dark:text-emerald-100'
                          : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                      }`}
                    >
                      <span className="truncate">{item.title}</span>
                      {done && (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {activeTab === 'openings' && (
        <section className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                Opening Coach Repertoire ({filteredOpenings.length})
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Study key opening ideas and launch directly onto the Play board with the Opening Coach active.
              </p>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
              {(
                [
                  { id: 'all', label: 'All Sides' },
                  { id: 'w', label: 'White Openings' },
                  { id: 'b', label: 'Black Defenses' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOpeningSideFilter(opt.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    openingSideFilter === opt.id
                      ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredOpenings.map((line) => (
              <div
                key={line.id}
                className="flex flex-col justify-between rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 p-4 space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-stone-500 dark:text-stone-400">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {line.eco} · {line.side === 'w' ? 'Play White' : 'Play Black'}
                    </span>
                    <span>{line.steps.length} plies</span>
                  </div>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {line.name}
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    {line.summary}
                  </p>
                  <div className="font-mono text-[11px] text-stone-500 dark:text-stone-400 truncate">
                    {line.steps
                      .slice(0, 6)
                      .map((s) => s.san)
                      .join(' ')}
                    {line.steps.length > 6 ? ' …' : ''}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenOpeningCoach(line.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-emerald-600 dark:hover:border-emerald-500 transition-colors whitespace-nowrap"
                >
                  <span>Practice in Live Studio</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
