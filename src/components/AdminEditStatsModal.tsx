import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Loader2, RotateCcw, Save, Search, SlidersHorizontal, X } from 'lucide-react';
import { adminSetPlayerStats } from '../engine/adminService';
import {
  createDefaultLeaderboardEntry,
  fetchLeaderboardEntryByUid,
  LEADERBOARD_STAT_FIELD_DEFS,
  type LeaderboardEntry,
  type LeaderboardNumericField,
  type LeaderboardStatFieldDef,
} from '../engine/leaderboardService';

interface AdminEditStatsModalProps {
  open: boolean;
  adminUser: User | null;
  targetUid: string;
  initialEntry?: LeaderboardEntry | null;
  initialNickname?: string;
  onClose: () => void;
  onSaved: (updated: LeaderboardEntry) => void;
}

function parseActionError(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (typeof parsed?.error === 'string' && parsed.error.trim()) {
        return parsed.error;
      }
    } catch {
      // plain string
    }
    if (err.message.trim()) return err.message;
  }
  return 'Failed to save player stats.';
}

export const AdminEditStatsModal: React.FC<AdminEditStatsModalProps> = ({
  open,
  adminUser,
  targetUid,
  initialEntry = null,
  initialNickname = 'Player',
  onClose,
  onSaved,
}) => {
  const [draft, setDraft] = useState<LeaderboardEntry>(() =>
    initialEntry ?? createDefaultLeaderboardEntry(targetUid, initialNickname)
  );
  const [loadingEntry, setLoadingEntry] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statFilter, setStatFilter] = useState('');

  useEffect(() => {
    if (!open || !targetUid) return;
    setErrorText(null);
    setStatFilter('');
    if (initialEntry && initialEntry.uid === targetUid) {
      setDraft(initialEntry);
      setLoadingEntry(false);
      return;
    }
    let cancelled = false;
    setDraft(createDefaultLeaderboardEntry(targetUid, initialNickname));
    setLoadingEntry(true);
    void fetchLeaderboardEntryByUid(targetUid)
      .then((found) => {
        if (cancelled) return;
        if (found) {
          setDraft(found);
        } else {
          setDraft(createDefaultLeaderboardEntry(targetUid, initialNickname));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDraft(createDefaultLeaderboardEntry(targetUid, initialNickname));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingEntry(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialEntry, initialNickname, open, targetUid]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open, saving]);

  const groupedFields = useMemo(() => {
    const q = statFilter.trim().toLowerCase();
    const groups = new Map<string, LeaderboardStatFieldDef[]>();
    for (const def of LEADERBOARD_STAT_FIELD_DEFS) {
      if (
        q &&
        !def.label.toLowerCase().includes(q) &&
        !def.group.toLowerCase().includes(q) &&
        !def.field.toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = groups.get(def.group) ?? [];
      list.push(def);
      groups.set(def.group, list);
    }
    return Array.from(groups.entries());
  }, [statFilter]);

  if (!open) return null;

  const updateNumericField = (field: LeaderboardNumericField, rawVal: string, def: LeaderboardStatFieldDef) => {
    const parsed = rawVal === '' ? def.min : Number(rawVal);
    const nextVal = Number.isFinite(parsed)
      ? Math.max(def.min, Math.min(def.max, Math.round(parsed)))
      : def.min;
    setDraft((prev) => ({ ...prev, [field]: nextVal }));
  };

  const handleZeroAll = () => {
    const base = createDefaultLeaderboardEntry(draft.uid, draft.nickname, draft.accountType);
    setDraft({
      ...base,
      title: draft.title,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser) {
      setErrorText('Admin authentication is required.');
      return;
    }
    setSaving(true);
    setErrorText(null);
    try {
      const saved = await adminSetPlayerStats({
        adminUser,
        targetUid: draft.uid,
        stats: draft,
        accountType: draft.accountType,
      });
      onSaved(saved);
      onClose();
    } catch (err) {
      setErrorText(parseActionError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-player-stats-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="edit-player-stats-title"
              className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2"
            >
              <SlidersHorizontal className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Edit Player Stats</span>
            </h2>
            <p className="text-[11px] font-mono text-stone-500 dark:text-stone-400 truncate mt-0.5">
              UID: {targetUid}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close stat editor"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {loadingEntry && (
              <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 px-3.5 py-2.5 text-xs text-stone-600 dark:text-stone-300 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Loading existing leaderboard stats…</span>
              </div>
            )}

            {errorText && (
              <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
                {errorText}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-stone-700 dark:text-stone-300">Nickname</span>
                <input
                  type="text"
                  maxLength={32}
                  required
                  value={draft.nickname}
                  onChange={(e) => setDraft((p) => ({ ...p, nickname: e.target.value }))}
                  className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-stone-700 dark:text-stone-300">
                  Equipped Title (optional)
                </span>
                <input
                  type="text"
                  maxLength={32}
                  value={draft.title}
                  onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                  placeholder="None"
                  className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={statFilter}
                  onChange={(e) => setStatFilter(e.target.value)}
                  placeholder="Filter stats by game or metric…"
                  className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 pl-8 pr-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <button
                type="button"
                onClick={handleZeroAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Values to 0</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {groupedFields.map(([groupName, fields]) => (
                <div
                  key={groupName}
                  className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/30 p-3.5 space-y-2.5"
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {groupName}
                  </div>
                  <div className="space-y-2">
                    {fields.map((def) => (
                      <label
                        key={def.field}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="text-stone-700 dark:text-stone-300 truncate">
                          {def.label}
                        </span>
                        <input
                          type="number"
                          min={def.min}
                          max={def.max}
                          step={1}
                          value={draft[def.field]}
                          onChange={(e) => updateNumericField(def.field, e.target.value, def)}
                          className="w-32 shrink-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-right font-mono text-xs text-stone-900 dark:text-stone-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 dark:border-stone-800 px-5 py-3.5 bg-stone-50/70 dark:bg-stone-900/40">
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Updates both public leaderboards and the player&apos;s local progress.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-xl border border-stone-200 dark:border-stone-700 px-3.5 py-2 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || loadingEntry}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition-colors"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{saving ? 'Saving…' : 'Save & Apply Stats'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
