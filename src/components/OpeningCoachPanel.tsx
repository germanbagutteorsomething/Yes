import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  Play,
  RotateCcw,
  Sparkles,
  Undo2,
  AlertTriangle,
} from 'lucide-react';
import { OPENING_COACH_LINES, OpeningCoachLine } from '../data/openingCoach';
import { MoveRecord, PlayerColor } from '../types/chess';

interface OpeningCoachPanelProps {
  activeLineId: string | null;
  moves: MoveRecord[];
  turn: PlayerColor;
  humanColor: PlayerColor;
  coachAutoReply: boolean;
  coachShowArrow: boolean;
  coachDeviatedAtPly: number | null;
  onSelectLine: (line: OpeningCoachLine) => void;
  onExitCoach: () => void;
  onResetLine: () => void;
  onUndoDeviation: () => void;
  onToggleAutoReply: () => void;
  onToggleShowArrow: () => void;
  onPlayNextBookMove: () => void;
}

export const OpeningCoachPanel: React.FC<OpeningCoachPanelProps> = ({
  activeLineId,
  moves,
  turn,
  humanColor,
  coachAutoReply,
  coachShowArrow,
  coachDeviatedAtPly,
  onSelectLine,
  onExitCoach,
  onResetLine,
  onUndoDeviation,
  onToggleAutoReply,
  onToggleShowArrow,
  onPlayNextBookMove,
}) => {
  const activeLine = activeLineId
    ? OPENING_COACH_LINES.find((l) => l.id === activeLineId) ?? null
    : null;

  const whiteLines = OPENING_COACH_LINES.filter((l) => l.side === 'w');
  const blackLines = OPENING_COACH_LINES.filter((l) => l.side === 'b');

  if (!activeLine) {
    return (
      <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Opening Explorer &amp; Coach
              </h3>
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
              Drill 14 classic lines move-by-move with live arrow hints, opponent auto-replies, and tactical explanations.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                White Repertoire ({whiteLines.length})
              </span>
            </div>
            <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
              {whiteLines.map((line) => (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => onSelectLine(line)}
                  className="w-full text-left rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/50 hover:border-emerald-600/60 dark:hover:border-emerald-500/60 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 px-3 py-2 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                      {line.name}
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {line.eco} · {line.difficulty}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1 mt-0.5">
                    {line.summary}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Black Repertoire ({blackLines.length})
              </span>
            </div>
            <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
              {blackLines.map((line) => (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => onSelectLine(line)}
                  className="w-full text-left rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/50 hover:border-emerald-600/60 dark:hover:border-emerald-500/60 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 px-3 py-2 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                      {line.name}
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                      {line.eco} · {line.difficulty}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1 mt-0.5">
                    {line.summary}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const totalSteps = activeLine.steps.length;
  let matchedCount = 0;
  for (let i = 0; i < Math.min(moves.length, totalSteps); i++) {
    const step = activeLine.steps[i];
    if (moves[i].lan === step.lan || moves[i].san === step.san) {
      matchedCount++;
    } else {
      break;
    }
  }

  const isDeviated = coachDeviatedAtPly !== null || (moves.length > matchedCount && matchedCount < totalSteps);
  const isCompleted = !isDeviated && matchedCount >= totalSteps;
  const nextStep = !isDeviated && !isCompleted ? activeLine.steps[matchedCount] : null;
  const isMyTurnInLine = turn === humanColor;

  return (
    <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
              {activeLine.eco} · Playing {activeLine.side === 'w' ? 'White' : 'Black'}
            </span>
          </div>
          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate mt-0.5">
            {activeLine.name}
          </h3>
        </div>
        <button
          type="button"
          onClick={onExitCoach}
          className="rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 shrink-0"
        >
          Change
        </button>
      </div>

      {/* Progress Bar */}
      <div>
        <div className="flex items-center justify-between text-[11px] mb-1">
          <span className="font-medium text-stone-600 dark:text-stone-400">
            Theory Progress
          </span>
          <span className="font-mono font-semibold text-stone-800 dark:text-stone-200 tabular-nums">
            {matchedCount} / {totalSteps} plies
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              isDeviated
                ? 'bg-amber-500'
                : isCompleted
                  ? 'bg-emerald-500'
                  : 'bg-emerald-600'
            }`}
            style={{ width: `${Math.round((matchedCount / totalSteps) * 100)}%` }}
          />
        </div>
      </div>

      {/* Status Card */}
      {isDeviated ? (
        <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Left Opening Theory
            </span>
            {activeLine.steps[matchedCount] && (
              <span className="font-mono text-[11px] font-bold text-amber-900 dark:text-amber-200">
                Book: {activeLine.steps[matchedCount].san}
              </span>
            )}
          </div>
          {activeLine.steps[matchedCount] && (
            <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
              {activeLine.steps[matchedCount].tip}
            </p>
          )}
          <button
            type="button"
            onClick={onUndoDeviation}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white py-1.5 px-3 text-xs font-semibold transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo &amp; Try Book Move</span>
          </button>
        </div>
      ) : isCompleted ? (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Line Mastered! Free Play vs Engine</span>
          </div>
          <p className="text-[11px] text-emerald-900/85 dark:text-emerald-200/85 leading-relaxed">
            You followed all {totalSteps} plies cleanly. Continue playing out the middlegame against Stockfish or restart the drill.
          </p>
        </div>
      ) : (
        nextStep && (
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-800/50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                <Sparkles className="w-3.5 h-3.5" />
                {isMyTurnInLine ? 'Your Book Move' : 'Opponent Book Reply'}
              </span>
              <span className="font-mono text-xs font-bold text-stone-900 dark:text-stone-100">
                {coachShowArrow || !isMyTurnInLine ? nextStep.san : 'Find the move'}
              </span>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
              {nextStep.tip}
            </p>
            {isMyTurnInLine && (
              <button
                type="button"
                onClick={onPlayNextBookMove}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-600/40 bg-emerald-700 hover:bg-emerald-600 text-white py-1.5 px-3 text-xs font-semibold transition-colors"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Play Book Move ({nextStep.san})</span>
              </button>
            )}
          </div>
        )
      )}

      {/* Move Checklist */}
      <div className="flex flex-wrap gap-1">
        {activeLine.steps.map((step, idx) => {
          const isDone = idx < matchedCount;
          const isCurrent = !isDeviated && idx === matchedCount;
          const isMistake = isDeviated && idx === matchedCount;
          const showLabel = isDone || coachShowArrow || isMistake;
          return (
            <span
              key={`${step.lan}-${idx}`}
              className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold border ${
                isDone
                  ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                  : isMistake
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                    : isCurrent
                      ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300'
                      : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/50 text-stone-400 dark:text-stone-500'
              }`}
            >
              <span>{Math.floor(idx / 2) + 1}{idx % 2 === 0 ? '.' : '…'}</span>
              <span>{showLabel ? step.san : '?'}</span>
            </span>
          );
        })}
      </div>

      {/* Controls */}
      <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-stone-200 dark:border-stone-800">
        <button
          type="button"
          onClick={onToggleShowArrow}
          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
            coachShowArrow
              ? 'border-emerald-600/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
              : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{coachShowArrow ? 'Arrow: On' : 'Arrow: Off'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleAutoReply}
          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
            coachAutoReply
              ? 'border-emerald-600/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
              : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
          }`}
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>{coachAutoReply ? 'Auto-Reply' : 'Manual Reply'}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onResetLine}
        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/70 hover:bg-stone-100 dark:hover:bg-stone-800 py-1.5 text-[11px] font-semibold text-stone-700 dark:text-stone-200 transition-colors"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Restart Drill</span>
      </button>
    </section>
  );
};
