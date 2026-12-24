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
  getPreviousEloOverrideForNickname,
  loadPreviousLocalElos,
  loadPreviousPlayerElosMap,
  loadPuzzleState,
  markElo400CloudSyncedForUid,
  recordPreviousPlayerElos,
  resetMyElosTo400,
  type PreviousPlayerEloSnapshot,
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
  const [previousPlayerElos, setPreviousPlayerElos] = useState<Record<string, PreviousPlayerEloSnapshot>>(() =>
    loadPreviousPlayerElosMap()
  );
  const [prevEloNonce, setPrevEloNonce] = useState(0);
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
  const previousLocalElos = useMemo(() => loadPreviousLocalElos(), [chessElo, prevEloNonce]);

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

        const updatedPrevMap = recordPreviousPlayerElos(rows);
        setPreviousPlayerElos(updatedPrevMap);
        setPrevEloNonce((n) => n + 1);
        setEntries(rows);
        setSource(res.source);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load previous Elos.');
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

  const getPreviousEloForRow = useCallback(
    (entry: LeaderboardEntry): number | null => {
      const override = getPreviousEloOverrideForNickname(entry.nickname);
      if (override !== null) {
        return override;
      }
      const saved = previousPlayerElos[entry.uid];
      if (saved && saved.previousRating > 0 && saved.previousRating !== DEFAULT_CHESS_ELO) {
        return saved.previousRating;
      }
      if (firebaseUser?.uid === entry.uid && previousLocalElos?.chessRating && previousLocalElos.chessRating !== DEFAULT_CHESS_ELO) {
        return previousLocalElos.chessRating;
      }
      if (entry.chessRating > 0 && entry.chessRating !== DEFAULT_CHESS_ELO) {
        return entry.chessRating;
      }
      return null;
    },
    [firebaseUser?.uid, previousLocalElos, previousPlayerElos]
  );

  const stats = useMemo(() => {
    const total = entries.length;
    let at400 = 0;
    let not400 = 0;
    let withPrev = 0;
    let highestPrev = 0;
    for (const e of entries) {
      if (e.chessRating === DEFAULT_CHESS_ELO) at400 += 1;
      else not400 += 1;
      const prev = getPreviousEloForRow(e);
      if (prev !== null) {
        withPrev += 1;
        if (prev > highestPrev) highestPrev = prev;
      }
    }
    return { total, at400, not400, withPrev, highestPrev };
  }, [entries, getPreviousEloForRow]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries
      .map((entry) => ({
        entry,
        prevElo: getPreviousEloForRow(entry),
      }))
      .filter(({ entry }) => {
        if (filterMode === 'at-400' && entry.chessRating !== DEFAULT_CHESS_ELO) return false;
        if (filterMode === 'not-400' && entry.chessRating === DEFAULT_CHESS_ELO) return false;
        if (!q) return true;
        return (
          entry.nickname.toLowerCase().includes(q) ||
          entry.uid.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aVal = a.prevElo ?? -1;
        const bVal = b.prevElo ?? -1;
        if (bVal !== aVal) return bVal - aVal;
        return b.entry.chessRating - a.entry.chessRating || b.entry.chessWins - a.entry.chessWins;
      });
  }, [entries, filterMode, getPreviousEloForRow, searchQuery]);

  const myNameOverride = getPreviousEloOverrideForNickname(
    myCloudEntry?.nickname ?? playerNickname
  );

  const savedMyPrevCloud =
    firebaseUser?.uid &&
    previousPlayerElos[firebaseUser.uid]?.previousRating &&
    previousPlayerElos[firebaseUser.uid].previousRating !== DEFAULT_CHESS_ELO
      ? previousPlayerElos[firebaseUser.uid].previousRating
      : null;

  const myPreviousChessElo =
    myNameOverride ??
    (previousLocalElos?.chessRating && previousLocalElos.chessRating !== DEFAULT_CHESS_ELO
      ? previousLocalElos.chessRating
      : null) ??
    savedMyPrevCloud ??
    (myCloudEntry && myCloudEntry.chessRating !== DEFAULT_CHESS_ELO ? myCloudEntry.chessRating : null) ??
    chessElo.rating;

  const myPreviousTacticalElo =
    previousLocalElos?.tacticalRating && previousLocalElos.tacticalRating !== DEFAULT_TACTICAL_ELO
      ? previousLocalElos.tacticalRating
      : tacticalElo;

  const myPreviousCloudElo =
    myNameOverride ??
    savedMyPrevCloud ??
    (myCloudEntry && myCloudEntry.chessRating !== DEFAULT_CHESS_ELO ? myCloudEntry.chessRating : null) ??
    (myCloudEntry ? myCloudEntry.chessRating : null);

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
              Previous Chess Elos
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
              Saved Elos from before the reset to <span className="font-mono font-semibold text-stone-900 dark:text-stone-200">400</span>. Your previous ratings and player archive are shown below next to the current Elo.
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

        {/* My Previous Elos Grid */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 p-3.5">
            <div className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
              Your Previous Chess Elo
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                {myPreviousChessElo}
              </span>
              <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
                {getChessRankTitle(myPreviousChessElo)}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              Now: {chessElo.rating} · Peak {previousLocalElos?.peakRating ?? chessElo.peakRating}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Previous Tactical Puzzle Elo
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-cyan-700 dark:text-cyan-400 tabular-nums">
                {myPreviousTacticalElo}
              </span>
              <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
                Puzzles
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              Now: {tacticalElo} · {puzzleState.solvedIds.length} solved
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Previous Cloud Elo
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                {myPreviousCloudElo !== null ? myPreviousCloudElo : '—'}
              </span>
              <span className="text-xs font-medium text-stone-500 dark:text-stone-400 truncate">
                {myCloudEntry ? myCloudEntry.nickname : playerNickname}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-stone-500 dark:text-stone-400 truncate">
              Now: {myCloudEntry ? myCloudEntry.chessRating : '—'} · UID: {firebaseUser?.uid ?? 'local'}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Current Reset Baseline
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {DEFAULT_CHESS_ELO}
              </span>
              <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
                After Reset
              </span>
            </div>
            <div className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
              {stats.withPrev} saved previous rating{stats.withPrev === 1 ? '' : 's'}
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
              Previous Player Elos (Before Bug Fixes)
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {stats.total} players · {stats.withPrev} with previous Elo saved · Max previous {stats.highestPrev > 0 ? `${stats.highestPrev} Elo` : '—'} · {stats.at400} now at 400 ({source === 'live' ? 'live Firestore' : 'cached'})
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
                  <th className="py-2.5 px-3 text-right">Previous Elo</th>
                  <th className="py-2.5 px-3 text-right">Current Elo</th>
                  <th className="py-2.5 px-3">Previous Rank</th>
                  <th className="py-2.5 px-3 text-right">Wins</th>
                  <th className="py-2.5 px-3 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/80 dark:divide-stone-800/80">
                {filteredEntries.map(({ entry, prevElo }, idx) => {
                  const isMe = firebaseUser?.uid === entry.uid;
                  const isAt400 = entry.chessRating === DEFAULT_CHESS_ELO;
                  const rankBasis = prevElo ?? entry.chessRating;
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
                        {prevElo !== null ? (
                          <span className="text-amber-700 dark:text-amber-300">
                            {prevElo}
                          </span>
                        ) : (
                          <span className="text-stone-400 dark:text-stone-500 font-normal">
                            —
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                        <span
                          className={
                            isAt400
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-stone-700 dark:text-stone-300'
                          }
                        >
                          {entry.chessRating}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-stone-600 dark:text-stone-300">
                        {getChessRankTitle(rankBasis)}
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
