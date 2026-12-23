import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Anchor,
  Crown,
  Footprints,
  Gauge,
  Loader2,
  Play,
  RefreshCw,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  fetchSpeedrunLeaderboard,
  formatSpeedrunTime,
  getStageEntries,
  removeSpeedrunEntry,
  SPEEDRUN_GAME_MAP,
  SPEEDRUN_GAMES,
  syncMySpeedrunRecords,
  type SpeedrunEntry,
  type SpeedrunGameId,
} from '../engine/speedrunService';
import type { AdminUserStatus } from '../engine/adminService';
import { useStaffBadges } from '../hooks/useStaffBadges';
import type { ArcadeGameId } from '../types/arcade';
import {
  getStaffAvatarClasses,
  getStaffRowClasses,
  StaffBadge,
} from './StaffBadge';

interface SpeedrunLeaderboardPanelProps {
  firebaseUser: User | null;
  playerNickname: string;
  canModerateLeaderboard?: boolean;
  adminStatus?: AdminUserStatus | null;
  onLaunchGame: (game: ArcadeGameId) => void;
}

const GAME_ICON: Record<SpeedrunGameId, React.ReactNode> = {
  hookshot: <Anchor className="w-3.5 h-3.5" aria-hidden="true" />,
  drift: <Gauge className="w-3.5 h-3.5" aria-hidden="true" />,
  pixelpfad: <Footprints className="w-3.5 h-3.5" aria-hidden="true" />,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export const SpeedrunLeaderboardPanel: React.FC<SpeedrunLeaderboardPanelProps> = ({
  firebaseUser,
  playerNickname,
  canModerateLeaderboard = false,
  adminStatus = null,
  onLaunchGame,
}) => {
  const staffBadges = useStaffBadges(firebaseUser, adminStatus);
  const [selectedGame, setSelectedGame] = useState<SpeedrunGameId>('hookshot');
  const [selectedStageId, setSelectedStageId] = useState<string>(SPEEDRUN_GAMES[0].stages[0].stageId);
  const [entries, setEntries] = useState<SpeedrunEntry[]>([]);
  const [source, setSource] = useState<'live' | 'local'>('local');
  const [permissionPending, setPermissionPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const gameMeta = useMemo(
    () => SPEEDRUN_GAME_MAP.get(selectedGame) ?? SPEEDRUN_GAMES[0],
    [selectedGame]
  );

  const stageMeta = useMemo(
    () => gameMeta.stages.find((s) => s.stageId === selectedStageId) ?? gameMeta.stages[0],
    [gameMeta, selectedStageId]
  );

  useEffect(() => {
    if (!gameMeta.stages.some((s) => s.stageId === selectedStageId)) {
      setSelectedStageId(gameMeta.stages[0].stageId);
    }
  }, [gameMeta, selectedStageId]);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    const res = await fetchSpeedrunLeaderboard(firebaseUser, playerNickname);
    setEntries(res.entries);
    setSource(res.source);
    setPermissionPending(res.permissionPending);
    setLoading(false);
  }, [firebaseUser, playerNickname]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    setSyncNote(null);
    const res = await syncMySpeedrunRecords(firebaseUser, playerNickname);
    setEntries(res.entries);
    setSource(res.source);
    setPermissionPending(res.permissionPending);
    if (res.permissionPending) {
      setSyncNote('Saved locally — deploy firestore.rules to share speedruns globally.');
    } else if (!firebaseUser) {
      setSyncNote('Saved locally on this device.');
    } else {
      setSyncNote(
        res.syncedCount > 0
          ? `Synced ${res.syncedCount} personal best${res.syncedCount === 1 ? '' : 's'}.`
          : 'All speedrun times up to date.'
      );
    }
    setSyncing(false);
  }, [firebaseUser, playerNickname]);

  const handleRemove = useCallback(
    async (recordId: string) => {
      setRemovingId(recordId);
      try {
        await removeSpeedrunEntry(recordId);
        setEntries((prev) => prev.filter((e) => e.recordId !== recordId));
      } catch {
        setSyncNote('Unable to remove record right now.');
      } finally {
        setRemovingId(null);
      }
    },
    []
  );

  const stageEntries = useMemo(
    () => getStageEntries(entries, selectedGame, stageMeta.stageId),
    [entries, selectedGame, stageMeta.stageId]
  );

  const worldRecordMs = stageEntries[0]?.timeMs ?? null;
  const myUid = firebaseUser?.uid ?? 'local';

  const myBestByStage = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      if (e.gameId === selectedGame && e.uid === myUid) {
        const cur = map.get(e.stageId);
        if (cur === undefined || e.timeMs < cur) map.set(e.stageId, e.timeMs);
      }
    }
    return map;
  }, [entries, selectedGame, myUid]);

  const myRank = useMemo(() => {
    const idx = stageEntries.findIndex((e) => e.uid === myUid);
    return idx >= 0 ? idx + 1 : null;
  }, [stageEntries, myUid]);

  return (
    <div className="space-y-5">
      {/* Header & Game Tabs */}
      <section className="rounded-3xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
              <Timer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{source === 'live' ? 'Global Speedrun Times' : 'Local Speedrun Times'}</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
              {gameMeta.label} — Speedrun Board
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
              {gameMeta.subtitle}. Fastest run takes #1.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedGame !== 'pixelpfad' && (
              <button
                type="button"
                onClick={() => onLaunchGame(selectedGame)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 text-emerald-600 fill-current" aria-hidden="true" />
                <span>Play {gameMeta.label}</span>
              </button>
            )}
            <button
              type="button"
              disabled={syncing || loading}
              onClick={() => void handleSync()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-stone-950 transition-colors whitespace-nowrap"
            >
              {syncing || loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{syncing ? 'Syncing…' : 'Sync Times'}</span>
            </button>
          </div>
        </div>

        {(syncNote || permissionPending) && (
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
            {syncNote ??
              'Global speedrun sync is waiting on firestore.rules deployment — showing saved times from this device.'}
          </div>
        )}

        {/* Game Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {SPEEDRUN_GAMES.map((g) => {
            const active = selectedGame === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGame(g.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                    : 'border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/60 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                {GAME_ICON[g.id]}
                <span>{g.label}</span>
              </button>
            );
          })}
        </div>

        {/* Stage / District / Track Picker */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {gameMeta.stages.map((st) => {
            const active = stageMeta.stageId === st.stageId;
            const myTime = myBestByStage.get(st.stageId);
            return (
              <button
                key={st.stageId}
                type="button"
                onClick={() => setSelectedStageId(st.stageId)}
                className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35'
                    : 'border-stone-200/80 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/50 hover:bg-stone-100 dark:hover:bg-stone-900'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-mono text-[10px] font-semibold text-stone-500 dark:text-stone-400">
                  <span>{st.shortLabel}</span>
                  {st.isSpeedrun && (
                    <span className="inline-flex items-center gap-0.5 font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                      <Timer className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>Speedrun</span>
                    </span>
                  )}
                </div>
                <div className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                  {st.stageName}
                </div>
                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400">
                  {myTime !== undefined ? formatSpeedrunTime(myTime) : '—'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Stage Leaderboard Table */}
      <section className="rounded-3xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                {stageMeta.stageName}
              </h3>
              {stageMeta.isSpeedrun && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Speedrun Trial</span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums">
              <span>{stageEntries.length} ranked</span>
              {stageMeta.targetGoldMs && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-yellow-600 dark:text-yellow-400">
                    Gold {formatSpeedrunTime(stageMeta.targetGoldMs)}
                  </span>
                </>
              )}
              {stageMeta.targetPlatinumMs && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-cyan-600 dark:text-cyan-300">
                    Platinum {formatSpeedrunTime(stageMeta.targetPlatinumMs)}
                  </span>
                </>
              )}
              {stageMeta.targetDiamondMs && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-violet-600 dark:text-violet-300">
                    Diamond {formatSpeedrunTime(stageMeta.targetDiamondMs)}
                  </span>
                </>
              )}
            </div>
          </div>

          {myRank !== null && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 px-3 py-1.5 font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
              Your Rank #{myRank}
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-stone-500 dark:text-stone-400 inline-flex w-full items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Loading speedruns…</span>
          </div>
        ) : stageEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 py-10 px-4 text-center space-y-2">
            <Timer className="w-7 h-7 mx-auto text-stone-400" aria-hidden="true" />
            <div className="text-sm font-semibold text-stone-800 dark:text-stone-200">
              No times recorded for {stageMeta.stageName} yet
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Complete a run in {gameMeta.label} and press Sync Times to claim #1!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200/80 dark:border-stone-800 text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  <th className="py-2.5 pr-3 w-14">Rank</th>
                  <th className="py-2.5 px-3">Runner</th>
                  <th className="py-2.5 px-3 text-right">Time</th>
                  <th className="py-2.5 pl-3 text-right">vs #1</th>
                  {canModerateLeaderboard && <th className="py-2.5 pl-3 w-12 text-right" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                {stageEntries.map((entry, idx) => {
                  const rank = idx + 1;
                  const deltaMs = worldRecordMs !== null ? entry.timeMs - worldRecordMs : 0;
                  const isMe = entry.uid === myUid;
                  const staff = staffBadges.get(entry.uid) ?? null;
                  return (
                    <tr
                      key={entry.recordId}
                      className={`${
                        staff ? getStaffRowClasses(staff) : isMe ? 'bg-emerald-50/60 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      <td className="py-3 pr-3 font-mono text-sm font-bold tabular-nums">
                        {rank === 1 ? (
                          <span className="inline-flex items-center gap-1 text-amber-500">
                            <Crown className="w-4 h-4" aria-hidden="true" />
                            <span>1</span>
                          </span>
                        ) : (
                          <span
                            className={
                              rank === 2
                                ? 'text-slate-500 dark:text-slate-300'
                                : rank === 3
                                  ? 'text-amber-700 dark:text-amber-500'
                                  : 'text-stone-500 dark:text-stone-400'
                            }
                          >
                            #{rank}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                              staff
                                ? getStaffAvatarClasses(staff)
                                : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
                            }`}
                          >
                            {getInitials(entry.nickname)}
                          </span>
                          <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                              {entry.nickname}
                            </span>
                            {isMe && (
                              <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                (You)
                              </span>
                            )}
                            {staff && <StaffBadge badge={staff} size="sm" />}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums whitespace-nowrap">
                        {formatSpeedrunTime(entry.timeMs)}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        {rank === 1 ? (
                          <span className="font-bold text-amber-600 dark:text-amber-400">WR</span>
                        ) : (
                          <span className="text-stone-500 dark:text-stone-400">
                            +{formatSpeedrunTime(deltaMs)}
                          </span>
                        )}
                      </td>
                      {canModerateLeaderboard && (
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            disabled={removingId === entry.recordId}
                            onClick={() => void handleRemove(entry.recordId)}
                            title="Remove speedrun entry"
                            className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
