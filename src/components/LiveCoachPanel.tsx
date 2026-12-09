import React from 'react';
import {
  ArrowUpRight,
  Compass,
  GraduationCap,
  Lightbulb,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type {
  CoachProfile,
  LiveCoachComment,
  MoveClassification,
} from '../types/chess';

interface LiveCoachPanelProps {
  coach: CoachProfile;
  comments: LiveCoachComment[];
  isEvaluatingMove: boolean;
  isFetchingPlan: boolean;
  warnOnBlunder: boolean;
  canAskPlan: boolean;
  canUndoToPly: boolean;
  openingName?: string;
  onToggleWarnOnBlunder: () => void;
  onAskPositionPlan: () => void;
  onShowBestMoveArrow: (bestLan: string) => void;
  onRetryFromPly: (plyBeforeZeroBased: number) => void;
  onChangeCoachSetup: () => void;
}

const CLASSIFICATION_STYLES: Record<
  MoveClassification,
  { badge: string; label: string; tone: string }
> = {
  brilliant: {
    badge: '!!',
    label: 'Brilliant',
    tone: 'text-teal-700 dark:text-teal-300 border-teal-500/40 bg-teal-50/70 dark:bg-teal-950/40',
  },
  great: {
    badge: '!',
    label: 'Great',
    tone: 'text-sky-700 dark:text-sky-300 border-sky-500/40 bg-sky-50/70 dark:bg-sky-950/40',
  },
  book: {
    badge: 'Book',
    label: 'Theory',
    tone: 'text-amber-800 dark:text-amber-300 border-amber-500/35 bg-amber-50/60 dark:bg-amber-950/30',
  },
  best: {
    badge: 'Best',
    label: 'Best',
    tone: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/40',
  },
  excellent: {
    badge: 'Exc',
    label: 'Strong',
    tone: 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/30',
  },
  good: {
    badge: 'Good',
    label: 'Solid',
    tone: 'text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60',
  },
  inaccuracy: {
    badge: '?!',
    label: 'Inaccuracy',
    tone: 'text-amber-800 dark:text-amber-300 border-amber-400/60 bg-amber-50/80 dark:bg-amber-950/40',
  },
  mistake: {
    badge: '?',
    label: 'Mistake',
    tone: 'text-orange-800 dark:text-orange-300 border-orange-400/60 bg-orange-50/80 dark:bg-orange-950/40',
  },
  blunder: {
    badge: '??',
    label: 'Blunder',
    tone: 'text-red-800 dark:text-red-300 border-red-400/70 bg-red-50/85 dark:bg-red-950/50',
  },
};

export const LiveCoachPanel: React.FC<LiveCoachPanelProps> = ({
  coach,
  comments,
  isEvaluatingMove,
  isFetchingPlan,
  warnOnBlunder,
  canAskPlan,
  canUndoToPly,
  openingName,
  onToggleWarnOnBlunder,
  onAskPositionPlan,
  onShowBestMoveArrow,
  onRetryFromPly,
  onChangeCoachSetup,
}) => {
  const orderedComments = [...comments].reverse();

  return (
    <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3.5">
      {/* Coach Identity Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{coach.name}</span>
            <span className="text-stone-400" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{coach.eloLabel}</span>
          </div>
          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 truncate">
            {openingName ? `${openingName} · ${coach.title}` : coach.tagline}
          </p>
        </div>
        <button
          type="button"
          onClick={onChangeCoachSetup}
          className="rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 shrink-0 whitespace-nowrap"
        >
          Switch Coach
        </button>
      </div>

      {/* Live Coach Quick Controls */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={!canAskPlan || isFetchingPlan}
          onClick={onAskPositionPlan}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:pointer-events-none px-2.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
        >
          {isFetchingPlan ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>Coach Plan</span>
        </button>

        <button
          type="button"
          onClick={onToggleWarnOnBlunder}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            warnOnBlunder
              ? 'border-amber-600/60 bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
              : 'border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/60 text-stone-600 dark:text-stone-300'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{warnOnBlunder ? 'Blunder Guard: On' : 'Guard: Off'}</span>
        </button>
      </div>

      {/* Live Status Indicator when Evaluating */}
      {isEvaluatingMove && (
        <div className="flex items-center gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 px-3 py-2 text-xs text-stone-600 dark:text-stone-300">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{coach.name} is reviewing your move…</span>
        </div>
      )}

      {/* Commentary Feed */}
      <div className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
        {orderedComments.length === 0 ? (
          <div className="rounded-lg border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3 text-xs text-stone-600 dark:text-stone-300 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-stone-900 dark:text-stone-100">
              <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span>Ready to spar &amp; learn</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              Make your first move! After every turn I’ll rate your idea, point out tactics or hanging pieces, and let you rewind mistakes immediately.
            </p>
          </div>
        ) : (
          orderedComments.map((item) => {
            const clsStyle = item.classification
              ? CLASSIFICATION_STYLES[item.classification]
              : null;
            const showRetryAction =
              canUndoToPly &&
              item.speaker === 'coach-review' &&
              (item.classification === 'inaccuracy' ||
                item.classification === 'mistake' ||
                item.classification === 'blunder');

            return (
              <div
                key={item.id}
                className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                  clsStyle
                    ? clsStyle.tone
                    : item.speaker === 'coach-tip'
                      ? 'border-sky-300/70 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/35 text-sky-950 dark:text-sky-100'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/50 text-stone-700 dark:text-stone-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold leading-snug">{item.headline}</span>
                  {item.tacticalTheme && (
                    <span className="font-mono text-[10px] opacity-80 shrink-0">
                      {item.tacticalTheme}
                    </span>
                  )}
                </div>

                <p className="text-[11px] leading-relaxed opacity-95">{item.body}</p>

                {(item.bestLan || showRetryAction) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {item.bestLan && (
                      <button
                        type="button"
                        onClick={() => onShowBestMoveArrow(item.bestLan!)}
                        className="inline-flex items-center gap-1 rounded-md border border-current/25 bg-white/80 dark:bg-stone-900/70 px-2 py-1 text-[11px] font-semibold hover:bg-white dark:hover:bg-stone-900 transition-colors"
                      >
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        <span>
                          Show {item.bestSan || 'Best'}
                        </span>
                      </button>
                    )}

                    {showRetryAction && (
                      <button
                        type="button"
                        onClick={() => onRetryFromPly(Math.max(0, item.ply - 1))}
                        className="inline-flex items-center gap-1 rounded-md bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-2 py-1 text-[11px] font-semibold hover:opacity-90 transition-opacity"
                      >
                        <Undo2 className="w-3 h-3" aria-hidden="true" />
                        <span>Retry Move</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer Reminder */}
      {comments.some((c) => c.speaker === 'coach-review') && (
        <div className="border-t border-stone-200 dark:border-stone-800 pt-2.5 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
          <span className="inline-flex items-center gap-1">
            <Lightbulb className="w-3 h-3 text-amber-500" aria-hidden="true" />
            <span>Unrated coaching session</span>
          </span>
          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Unlimited takebacks</span>
          </span>
        </div>
      )}
    </section>
  );
};
