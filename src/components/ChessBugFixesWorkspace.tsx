import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import {
  adminResetAllPlayersChessEloTo400,
  CHESS_ELO_400_GLOBAL_SYNCED_EVENT,
  type AdminUserStatus,
} from '../engine/adminService';
import {
  buildLocalLeaderboardEntry,
  fetchAllPublicLeaderboardEntries,
  fetchLeaderboardEntryByUid,
  syncMyLeaderboardEntry,
  type LeaderboardEntry,
} from '../engine/leaderboardService';
import type { LichessAccount } from '../types/lichess';
import type { StoredChessElo } from '../types/chess';
import { DEFAULT_CHESS_ELO, getChessRankTitle } from '../utils/elo';
import {
  DEFAULT_TACTICAL_ELO,
  loadPuzzleState,
  markElo400CloudSyncedForUid,
  resetMyElosTo400,
} from '../utils/storage';

interface ChessBugFixesWorkspaceProps {
  firebaseUser: User | null;
  playerNickname: string;
  chessElo: StoredChessElo;
  adminStatus: AdminUserStatus | null;
  lichessAccount?: LichessAccount | null;
  onElosUpdated: () => void;
}

type EloFilterMode = 'all' | 'not-400' | 'at-400';

function formatShortTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const ChessBugFixesWorkspace: React.FC<ChessBugFixesWorkspaceProps> = ({
  firebaseUser,
  playerNickname,
  chessElo,
  adminStatus,
  lichessAccount,
  onElosUpdated,
}) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [myCloudEntry, setMyCloudEntry] = useState<LeaderboardEntry | null>(null);
  const [source, setSource] = useState<'live' | 'cache'>('cache');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<EloFilterMode>('all');
  const [resettingMine, setResettingMine] = useState(false);
  const [confirmBatchReset, setConfirmBatchReset] = useState(false);
  const [batchResetting, setBatchResetting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const puzzleState = useMemo(() => loadPuzzleState(), [chessElo]);
  const tacticalElo = puzzleState.tacticalRating ?? DEFAULT_TACTICAL_ELO;

  const canBatchResetAll = Boolean(
    adminStatus?.isAdmin && adminStatus.permissions.moderateUsers && firebaseUser && !firebaseUser.isAnonymous
  );

  const loadElos = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchAllPublicLeaderboardEntries({ forceRefresh, maxEntries: 2000 });
        let rows = res.entries;

        if (firebaseUser) {
          const mine = await fetchLeaderboardEntryByUid(firebaseUser.uid).catch(() => null);
          setMyCloudEntry(mine);
          if (mine && !rows.some((r) => r.uid === mine.uid)) {
            rows = [mine, ...rows];
          }
        } else {
          setMyCloudEntry(null);
        }

        if (rows.length === 0) {
          const fallbackUid = firebaseUser?.uid ?? 'local';
          const accountType = firebaseUser && !firebaseUser.isAnonymous ? 'google' : 'guest';
          rows = [buildLocalLeaderboardEntry(fallbackUid, playerNickname, accountType)];
        }

        setEntries(rows);
        setSource(res.source);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load current Elos.');
      } finally {
        setLoading(false);
      }
    },
    [firebaseUser, playerNickname]
  );

  useEffect(() => {
    void loadElos(true);
  }, [loadElos]);

  useEffect(() => {
    const onGlobalSynced = () => {
      onElosUpdated();
      void loadElos(true);
    };
    window.addEventListener(CHESS_ELO_400_GLOBAL_SYNCED_EVENT, onGlobalSynced);
    return () => {
      window.removeEventListener(CHESS_ELO_400_GLOBAL_SYNCED_EVENT, onGlobalSynced);
    };
  }, [loadElos, onElosUpdated]);

  const handleResetMyElos = async () => {
    setResettingMine(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      resetMyElosTo400();
      onElosUpdated();
      if (firebaseUser) {
        const res = await syncMyLeaderboardEntry({
          user: firebaseUser,
          nickname: playerNickname,
          force: true,
          allowDecrease: true,
        });
        if (res.syncedToCloud) {
          markElo400CloudSyncedForUid(firebaseUser.uid);
        }
      }
      setStatusMessage('Your Chess Elo and Tactical Elo were reset to 400.');
      await loadElos(true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not reset local Elo.');
    } finally {
      setResettingMine(false);
    }
  };

  const handleBatchResetAllElos = async () => {
    if (!firebaseUser || !canBatchResetAll) return;
    setBatchResetting(true);
    setConfirmBatchReset(false);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      resetMyElosTo400();
      onElosUpdated();
      const result = await adminResetAllPlayersChessEloTo400(firebaseUser);
      markElo400CloudSyncedForUid(firebaseUser.uid);
      if (result.failedCount > 0) {
        setErrorMessage(
          `Updated ${result.updatedCount} player(s) to 400 Elo, but ${result.failedCount} could not be updated.`
        );
      } else {
        setStatusMessage(
          `Reset ${result.updatedCount} cloud player${result.updatedCount === 1 ? '' : 's'} to 400 Elo (${result.skippedCount} already at 400).`
        );
      }
      await loadElos(true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Batch Elo reset failed.');
    } finally {
      setBatchResetting(false);
    }
  };

  const stats = useMemo(() => {
    const total = entries.length;
    let at400 = 0;
    let not400 = 0;
    let highest = 0;
    for (const e of entries) {
      if (e.chessRating === DEFAULT_CHESS_ELO) at400 += 1;
      else not400 += 1;
      if (e.chessRating > highest) highest = e.chessRating;
    }
    return { total, at400, not400, highest };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (filterMode === 'at-400' && e.chessRating !== DEFAULT_CHESS_ELO) return false;
      if (filterMode === 'not-400' && e.chessRating === DEFAULT_CHESS_ELO) return false;
      if (!q) return true;
      return (
        e.nickname.toLowerCase().includes(q) ||
        e.uid.toLowerCase().includes(q)
      );
    });
  }, [entries, filterMode, searchQuery]);

  const lichessPerfs = useMemo(() => {
    if (!lichessAccount?.perfs) return [];
    const modes: { key: keyof NonNullable<LichessAccount['perfs']>; label: string }[] = [
      { key: 'rapid', label: 'Rapid' },
      { key: 'blitz', label: 'Blitz' },
      { key: 'bullet', label: 'Bullet' },
      { key: 'classical', label: 'Classical' },
    ];
    return modes
      .map((m) => ({
        label: m.label,
        rating: lichessAccount.perfs?.[m.key]?.rating ?? null,
      }))
      .filter((m): m is { label: string; rating: number } => typeof m.rating === 'number');
  }, [lichessAccount]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Before Bug Fixes</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100">
              Current Chess Elos
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
              Starting Elo on join is <span className="font-mono font-semibold text-stone-900 dark:text-stone-200">400</span>. Inspect your local &amp; cloud Elos and all current player ratings below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadElos(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh Elos</span>
            </button>

            <button
              type="button"
              onClick={() => void handleResetMyElos()}
              disabled={resettingMine}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {resettingMine ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Reset My Elos to 400</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-300/80 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-300/80 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* My Current Elos Grid */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Your Chess Elo
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {chessElo.rating}
              </span>
              <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
                {getChessRankTitle(chessElo.rating)}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              Peak {chessElo.peakRating} · {chessElo.wins}W-{chessElo.draws}D-{chessElo.losses}L
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Your Tactical Puzzle Elo
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-cyan-700 dark:text-cyan-400 tabular-nums">
                {tacticalElo}
              </span>
              <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
                Puzzles
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              {puzzleState.solvedIds.length} solved · Best streak {puzzleState.bestStreak}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Your Cloud Leaderboard Elo
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                {myCloudEntry ? myCloudEntry.chessRating : '—'}
              </span>
              <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                {myCloudEntry ? myCloudEntry.nickname : playerNickname}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-stone-500 dark:text-stone-400 truncate">
              UID: {firebaseUser?.uid ?? 'local'}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Join Baseline
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                {DEFAULT_CHESS_ELO}
              </span>
              <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
                Default Elo
              </span>
            </div>
            <div className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
              {chessElo.rating === DEFAULT_CHESS_ELO && tacticalElo === DEFAULT_TACTICAL_ELO
                ? 'Local Elos match 400 baseline'
                : 'Active rated progression'}
            </div>
          </div>
        </div>

        {lichessPerfs.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-800/30 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-stone-700 dark:text-stone-300">
              Lichess ({lichessAccount?.username}):
            </span>
            {lichessPerfs.map((p) => (
              <span
                key={p.label}
                className="font-mono text-stone-600 dark:text-stone-300 tabular-nums"
              >
                {p.label} {p.rating}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* All Players' Current Elos */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
              All Current Player Elos
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {stats.total} players · {stats.at400} at 400 Elo · {stats.not400} different from 400 · Max {stats.highest} Elo ({source === 'live' ? 'live Firestore' : 'cached'})
            </p>
          </div>

          {canBatchResetAll && (
            <div className="flex items-center gap-2">
              {!confirmBatchReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmBatchReset(true)}
                  disabled={batchResetting || stats.not400 === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/70 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Set All Cloud Elos to 400</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleBatchResetAllElos()}
                    disabled={batchResetting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    {batchResetting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>Confirm Reset ({stats.not400})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBatchReset(false)}
                    disabled={batchResetting}
                    className="rounded-xl border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Search + Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search player or UID..."
              className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 pl-8 pr-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/60 p-1">
            {(
              [
                { id: 'all', label: `All (${stats.total})` },
                { id: 'not-400', label: `Not 400 (${stats.not400})` },
                { id: 'at-400', label: `At 400 (${stats.at400})` },
              ] as { id: EloFilterMode; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterMode === tab.id
                    ? 'bg-white dark:bg-stone-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        {loading && entries.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-stone-500 dark:text-stone-400">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" aria-hidden="true" />
            <span>Loading current Elos...</span>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 py-10 text-center text-xs text-stone-500 dark:text-stone-400">
            No matching player Elos found.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/60 text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Player</th>
                  <th className="py-2.5 px-3">Account</th>
                  <th className="py-2.5 px-3 text-right">Chess Elo</th>
                  <th className="py-2.5 px-3">Rank</th>
                  <th className="py-2.5 px-3 text-right">Wins</th>
                  <th className="py-2.5 px-3 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/80 dark:divide-stone-800/80">
                {filteredEntries.map((entry, idx) => {
                  const isMe = firebaseUser?.uid === entry.uid;
                  const isAt400 = entry.chessRating === DEFAULT_CHESS_ELO;
                  return (
                    <tr
                      key={entry.uid}
                      className={
                        isMe
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/25'
                          : 'hover:bg-stone-50/80 dark:hover:bg-stone-800/40'
                      }
                    >
                      <td className="py-2.5 px-3 font-mono text-stone-400 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-stone-900 dark:text-stone-100">
                            {entry.nickname}
                          </span>
                          {isMe && (
                            <span className="rounded bg-emerald-100 dark:bg-emerald-900/60 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                              You
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10px] text-stone-400 truncate max-w-[180px]">
                          {entry.uid}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-stone-600 dark:text-stone-400">
                        {entry.accountType === 'google' ? 'Google' : 'Guest'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                        <span
                          className={
                            isAt400
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-300'
                          }
                        >
                          {entry.chessRating}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-stone-600 dark:text-stone-300">
                        {getChessRankTitle(entry.chessRating)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-stone-600 dark:text-stone-300 tabular-nums">
                        {entry.chessWins}
                      </td>
                      <td className="py-2.5 px-3 text-right text-stone-500 dark:text-stone-400 whitespace-nowrap">
                        {formatShortTime(entry.updatedAtMs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
