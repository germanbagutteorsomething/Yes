import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Anchor,
  ArrowLeft,
  Award,
  Blocks,
  BookmarkCheck,
  CarFront,
  CircleDot,
  ClipboardCheck,
  Crosshair,
  Crown,
  Gamepad2,
  Gauge,
  LayoutGrid,
  Loader2,
  Medal,
  Moon,
  Mountain,
  Palette,
  Pencil,
  Play,
  RefreshCw,
  Rocket,
  Search,
  Spade,
  Sparkles,
  Swords,
  Target,
  Timer,
  Trash2,
  Trophy,
  UserMinus,
  Wrench,
  X,
  Zap,
  TrainFront,
} from 'lucide-react';
import { AdminEditStatsModal } from './AdminEditStatsModal';
import { GameLoadingScreen } from './LoadingScreen';
import { SpeedrunLeaderboardPanel } from './SpeedrunLeaderboardPanel';
import {
  StaffBadge,
  getStaffAvatarClasses,
  getStaffRowClasses,
  getStaffTileClasses,
} from './StaffBadge';
import {
  adminRemoveFromLeaderboard,
  CHESS_ELO_400_GLOBAL_SYNCED_EVENT,
  ensureAdminChessElo400GlobalReset,
  type AdminUserStatus,
} from '../engine/adminService';
import { useStaffBadges } from '../hooks/useStaffBadges';
import {
  applyManualStatsToLocalStorage,
  buildLocalLeaderboardEntry,
  fetchLeaderboard,
  isLeaderboardSelfHidden,
  LEADERBOARD_CATEGORIES,
  LEADERBOARD_CATEGORY_MAP,
  loadSavedChampion,
  removeLeaderboardEntry,
  syncMyLeaderboardEntry,
  type LeaderboardCategoryId,
  type LeaderboardChampionRecord,
  type LeaderboardEntry,
  type LeaderboardSyncErrorKind,
} from '../engine/leaderboardService';
import type { ArcadeGameId } from '../types/arcade';
import type { AdminControlledGameId } from '../types/admin';
import type { StoredChessElo } from '../types/chess';
import type { LichessAccount } from '../types/lichess';
import { chunkLoaders } from '../utils/lazyChunks';
import { loadChessElo } from '../utils/storage';

const ChessBugFixesWorkspace = lazy(() =>
  chunkLoaders['bug-fixes']().then((m) => ({ default: m.ChessBugFixesWorkspace }))
);

interface LeaderboardWorkspaceProps {
  firebaseUser: User | null;
  playerNickname: string;
  initialCategory?: LeaderboardCategoryId;
  chessElo?: StoredChessElo;
  lichessAccount?: LichessAccount | null;
  onElosUpdated?: () => void;
  canModerateLeaderboard?: boolean;
  adminStatus?: AdminUserStatus | null;
  disabledGames?: AdminControlledGameId[];
  onBackToHub: () => void;
  onLaunchGame: (game: ArcadeGameId) => void;
  onRequestGoogleSignIn?: () => void | Promise<void>;
}

const CATEGORY_ICONS: Record<LeaderboardCategoryId, React.ReactNode> = {
  xp: <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />,
  chess: <Swords className="w-3.5 h-3.5" aria-hidden="true" />,
  drift: <Gauge className="w-3.5 h-3.5" aria-hidden="true" />,
  ski: <Mountain className="w-3.5 h-3.5" aria-hidden="true" />,
  pool: <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />,
  heist: <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />,
  brawl: <Zap className="w-3.5 h-3.5" aria-hidden="true" />,
  striker: <Target className="w-3.5 h-3.5" aria-hidden="true" />,
  referee: <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />,
  sketch: <Palette className="w-3.5 h-3.5" aria-hidden="true" />,
  hookshot: <Anchor className="w-3.5 h-3.5" aria-hidden="true" />,
  autobahn: <CarFront className="w-3.5 h-3.5" aria-hidden="true" />,
  batcave: <Moon className="w-3.5 h-3.5" aria-hidden="true" />,
  blockblast: <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />,
  brickblitz: <Blocks className="w-3.5 h-3.5" aria-hidden="true" />,
  dinorunner: <Rocket className="w-3.5 h-3.5" aria-hidden="true" />,
  casino: <Spade className="w-3.5 h-3.5" aria-hidden="true" />,
  pixelpfad: <Mountain className="w-3.5 h-3.5" aria-hidden="true" />,
  metrodash: <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />,
  crownclash: <Crown className="w-3.5 h-3.5" aria-hidden="true" />,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function formatRelativeTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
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

function parseRemoveError(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (typeof parsed?.error === 'string' && parsed.error.trim()) {
        return parsed.error;
      }
    } catch {
      // plain error message
    }
    if (err.message.trim()) return err.message;
  }
  return 'Unable to remove leaderboard entry.';
}

export const LeaderboardWorkspace: React.FC<LeaderboardWorkspaceProps> = ({
  firebaseUser,
  playerNickname,
  initialCategory = 'xp',
  chessElo,
  lichessAccount = null,
  onElosUpdated,
  canModerateLeaderboard = false,
  adminStatus = null,
  disabledGames = [],
  onBackToHub,
  onLaunchGame,
  onRequestGoogleSignIn,
}) => {
  const staffBadges = useStaffBadges(firebaseUser, adminStatus);
  const [selectedCategory, setSelectedCategory] = useState<LeaderboardCategoryId>(initialCategory);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [champion, setChampion] = useState<LeaderboardChampionRecord | null>(() =>
    loadSavedChampion(initialCategory)
  );
  const [dataSource, setDataSource] = useState<'live' | 'saved'>('saved');
  const [cloudErrorKind, setCloudErrorKind] = useState<LeaderboardSyncErrorKind>('none');
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncedEntry, setSyncedEntry] = useState<LeaderboardEntry | null>(null);
  const [selfHidden, setSelfHidden] = useState<boolean>(() =>
    Boolean(firebaseUser?.uid && isLeaderboardSelfHidden(firebaseUser.uid))
  );
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [editStatsTarget, setEditStatsTarget] = useState<LeaderboardEntry | null>(null);
  const [viewMode, setViewMode] = useState<'rankings' | 'speedruns'>('rankings');
  const [showBugFixes, setShowBugFixes] = useState<boolean>(false);
  const [localEloRefreshNonce, setLocalEloRefreshNonce] = useState<number>(0);

  const resolvedChessElo = useMemo(
    () => chessElo ?? loadChessElo(),
    [chessElo, localEloRefreshNonce]
  );

  const meta = useMemo(
    () => LEADERBOARD_CATEGORY_MAP.get(selectedCategory) ?? LEADERBOARD_CATEGORIES[0],
    [selectedCategory]
  );

  const localEntry = useMemo(() => {
    const base = buildLocalLeaderboardEntry(
      firebaseUser?.uid ?? 'local',
      playerNickname,
      firebaseUser && !firebaseUser.isAnonymous ? 'google' : 'guest'
    );
    if (syncedEntry && syncedEntry.uid === base.uid) {
      return syncedEntry;
    }
    return base;
  }, [firebaseUser, playerNickname, syncedEntry]);

  useEffect(() => {
    setSelfHidden(Boolean(firebaseUser?.uid && isLeaderboardSelfHidden(firebaseUser.uid)));
    setConfirmRemoveUid(null);
    setRemoveError(null);
  }, [firebaseUser?.uid]);

  const loadCategory = useCallback(
    async (
      categoryId: LeaderboardCategoryId,
      forceRefresh = false,
      myOverride?: LeaderboardEntry | null,
      priorErrorKind: LeaderboardSyncErrorKind = 'none'
    ) => {
      setLoading(true);
      try {
        const effectiveMyEntry =
          myOverride === undefined ? (selfHidden ? null : localEntry) : myOverride;
        const res = await fetchLeaderboard(categoryId, {
          forceRefresh,
          myEntry: effectiveMyEntry,
        });
        setEntries(res.entries);
        setChampion(res.champion);
        setDataSource(res.source);
        setCloudErrorKind(res.syncedToCloud ? 'none' : res.errorKind !== 'none' ? res.errorKind : priorErrorKind);
        setLastUpdatedLabel(
          new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
        );
      } finally {
        setLoading(false);
      }
    },
    [localEntry, selfHidden]
  );

  useEffect(() => {
    let cancelled = false;
    if (firebaseUser && adminStatus?.isAdmin && adminStatus.permissions?.moderateUsers) {
      void ensureAdminChessElo400GlobalReset(firebaseUser, adminStatus.permissions).then((res) => {
        if (!cancelled && res && res.updatedCount > 0) {
          setSyncMessage(
            `Set all ${res.updatedCount} Chess leaderboard player${res.updatedCount === 1 ? '' : 's'} to 400 Elo.`
          );
          setLocalEloRefreshNonce((n) => n + 1);
          void loadCategory('chess', true);
        }
      });
    }
    const handleGlobalSynced = () => {
      setLocalEloRefreshNonce((n) => n + 1);
      if (selectedCategory === 'chess') {
        void loadCategory('chess', true);
      }
    };
    window.addEventListener(CHESS_ELO_400_GLOBAL_SYNCED_EVENT, handleGlobalSynced);
    return () => {
      cancelled = true;
      window.removeEventListener(CHESS_ELO_400_GLOBAL_SYNCED_EVENT, handleGlobalSynced);
    };
  }, [adminStatus, firebaseUser, loadCategory, selectedCategory]);

  // Sync own scores & backfill old history first, then fetch rankings for the active category cleanly (no race)
  const lastSyncedIdentityRef = React.useRef<string>('');
  useEffect(() => {
    let cancelled = false;
    setChampion(loadSavedChampion(selectedCategory));
    const identityKey = `${firebaseUser?.uid ?? 'local'}|${playerNickname}`;

    const run = async () => {
      if (!firebaseUser) {
        if (!cancelled) {
          await loadCategory(selectedCategory, false, localEntry);
        }
        return;
      }

      const hiddenNow = isLeaderboardSelfHidden(firebaseUser.uid);
      if (lastSyncedIdentityRef.current !== identityKey) {
        setLoading(true);
        const { entry, syncedToCloud, errorKind } = await syncMyLeaderboardEntry({
          user: firebaseUser,
          nickname: playerNickname,
        });
        if (cancelled) return;
        lastSyncedIdentityRef.current = identityKey;
        if (entry) {
          setSyncedEntry(entry);
        }
        await loadCategory(
          selectedCategory,
          syncedToCloud,
          entry ?? (hiddenNow ? null : localEntry),
          errorKind
        );
      } else {
        await loadCategory(selectedCategory, false, hiddenNow ? null : localEntry);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser?.uid, playerNickname, selectedCategory]);

  const handleSyncAndRefresh = async () => {
    setSyncing(true);
    setSyncMessage(null);
    setRemoveError(null);
    try {
      if (firebaseUser) {
        const { entry, syncedToCloud, errorKind } = await syncMyLeaderboardEntry({
          user: firebaseUser,
          nickname: playerNickname,
          force: true,
        });
        setSelfHidden(false);
        if (entry) {
          setSyncedEntry(entry);
        }
        await loadCategory(selectedCategory, true, entry ?? localEntry, errorKind);
        setSyncMessage(
          syncedToCloud
            ? 'Scores, old history & #1 records synced globally.'
            : errorKind === 'permission-denied'
              ? 'Saved on this device — deploy firestore.rules to enable global cloud sync.'
              : 'Saved locally — rankings & #1 spot are preserved.'
        );
      } else {
        await loadCategory(selectedCategory, true, localEntry);
        setSyncMessage('Saved locally on this device.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleRemoveEntry = async (entry: LeaderboardEntry, mode: 'admin' | 'self') => {
    setRemovingUid(entry.uid);
    setRemoveError(null);
    setSyncMessage(null);
    try {
      if (mode === 'admin' && entry.uid !== myUid) {
        if (!firebaseUser || !canModerateLeaderboard) {
          throw new Error('Moderator permission required.');
        }
        await adminRemoveFromLeaderboard({
          adminUser: firebaseUser,
          targetUid: entry.uid,
          nickname: entry.nickname,
        });
      } else {
        await removeLeaderboardEntry(entry.uid, { isSelf: entry.uid === myUid });
        if (entry.uid === myUid) {
          setSelfHidden(true);
          setSyncedEntry(null);
        }
      }
      setEntries((prev) => prev.filter((item) => item.uid !== entry.uid));
      setChampion(loadSavedChampion(selectedCategory));
      setConfirmRemoveUid(null);
      setSyncMessage(
        entry.uid === myUid
          ? 'Removed your leaderboard entry. Click Sync & Save anytime to rejoin.'
          : `Removed "${entry.nickname}" from public leaderboards.`
      );
    } catch (err) {
      setRemoveError(parseRemoveError(err));
    } finally {
      setRemovingUid(null);
    }
  };

  useEffect(() => {
    if (!syncMessage) return;
    const t = window.setTimeout(() => setSyncMessage(null), 4500);
    return () => window.clearTimeout(t);
  }, [syncMessage]);

  const rankedEntries = useMemo(
    () => entries.map((entry, idx) => ({ entry, rank: idx + 1 })),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rankedEntries;
    return rankedEntries.filter(
      ({ entry }) =>
        entry.nickname.toLowerCase().includes(q) || entry.title.toLowerCase().includes(q)
    );
  }, [rankedEntries, searchQuery]);

  const myUid = firebaseUser?.uid ?? 'local';
  const myRanked = useMemo(
    () => rankedEntries.find(({ entry }) => entry.uid === myUid) ?? null,
    [myUid, rankedEntries]
  );

  const myScoreValue = myRanked
    ? myRanked.entry[meta.metricField]
    : localEntry[meta.metricField];
  const mySecondaryText = myRanked
    ? meta.formatSecondary(myRanked.entry)
    : meta.formatSecondary(localEntry);

  const isSearching = Boolean(searchQuery.trim());
  const showPodium = !loading && !isSearching && rankedEntries.length >= 1;
  const podiumCount = showPodium ? Math.min(3, rankedEntries.length) : 0;
  const podiumEntries = showPodium ? rankedEntries.slice(0, podiumCount) : [];
  const tableRows = showPodium ? filteredEntries.slice(podiumCount) : filteredEntries;

  const podiumOrdered =
    podiumCount === 3
      ? [podiumEntries[1], podiumEntries[0], podiumEntries[2]]
      : podiumEntries;

  const podiumGridCls =
    podiumCount === 1
      ? 'grid-cols-1 max-w-md mx-auto w-full'
      : podiumCount === 2
        ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto w-full'
        : 'grid-cols-1 md:grid-cols-3 md:items-end';

  return (
    <div className="space-y-6 pb-10">
      {/* Header Band */}
      <section className="rounded-3xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBackToHub}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Arcade Hub</span>
              </button>
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {dataSource === 'live' ? 'Global Rankings' : 'Saved Rankings'}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100 flex items-center gap-2.5">
              <Trophy className="w-6 h-6 sm:w-7 sm:h-7 text-amber-500 shrink-0" aria-hidden="true" />
              <span>Leaderboards</span>
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400">
              Top players across{' '}
              <span className="font-semibold text-stone-800 dark:text-stone-200">Most XP</span> and all{' '}
              <span className="font-semibold text-stone-800 dark:text-stone-200">16 SquareEight games</span>.
              High scores and #1 champions are saved automatically so your top spot is never lost.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 p-1">
              <button
                type="button"
                onClick={() => setViewMode('rankings')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'rankings'
                    ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Rankings</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('speedruns');
                  setShowBugFixes(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'speedruns'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Speedruns</span>
              </button>
            </div>

            {firebaseUser?.isAnonymous && onRequestGoogleSignIn && (
              <button
                type="button"
                onClick={onRequestGoogleSignIn}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>Sign in with Google</span>
              </button>
            )}
            {viewMode === 'rankings' && (
              <button
                type="button"
                disabled={syncing || loading}
                onClick={() => void handleSyncAndRefresh()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                {syncing || loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{syncing ? 'Saving…' : 'Sync & Save'}</span>
              </button>
            )}
          </div>
        </div>

        {viewMode === 'speedruns' ? null : (
        <>

        {syncMessage && (
          <div className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{syncMessage}</span>
          </div>
        )}

        {removeError && (
          <div className="mt-3 rounded-xl border border-rose-300/70 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-2 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
            <span>{removeError}</span>
            <button
              type="button"
              onClick={() => setRemoveError(null)}
              aria-label="Dismiss error"
              className="p-0.5 rounded hover:bg-rose-200/50 dark:hover:bg-rose-900/50"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!loading && dataSource === 'saved' && cloudErrorKind !== 'none' && (
          <div className="mt-3 rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
            {cloudErrorKind === 'permission-denied' ? (
              <span>
                Global cross-player sync is waiting on Firestore rules deployment for this Firebase project. Your local &amp; recovered scores are saved on this device — deploy <span className="font-mono font-semibold">firestore.rules</span> to share rankings with all logged-in players.
              </span>
            ) : cloudErrorKind === 'quota' ? (
              <span>
                Daily Firestore quota reached — showing saved rankings until quota resets.
              </span>
            ) : (
              <span>
                Unable to reach Firestore right now — showing saved rankings from this device.
              </span>
            )}
          </div>
        )}

        {/* Category Tabs: Most XP + All Games (with Before Bug Fixes directly under Chess) */}
        <div
          role="tablist"
          aria-label="Leaderboard categories"
          className="mt-6 flex items-start gap-1.5 overflow-x-auto pb-1 sq8-no-scrollbar"
        >
          {LEADERBOARD_CATEGORIES.map((cat) => {
            if (
              cat.id !== 'xp' &&
              disabledGames?.includes(cat.id as AdminControlledGameId) &&
              !adminStatus?.isAdmin
            ) {
              return null;
            }
            const isChess = cat.id === 'chess';
            const isBugFixesActive = isChess && selectedCategory === 'chess' && showBugFixes;
            const active = selectedCategory === cat.id && !isBugFixesActive;
            const isXp = cat.id === 'xp';
            const tabButton = (
              <button
                key={isChess ? undefined : cat.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setShowBugFixes(false);
                  setSearchQuery('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? isXp
                      ? 'border-amber-500/70 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                      : 'border-emerald-600/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : 'border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/60 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:border-stone-300 dark:hover:border-stone-700'
                }`}
              >
                <span
                  className={
                    active
                      ? isXp
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                      : 'text-stone-400 dark:text-stone-500'
                  }
                >
                  {CATEGORY_ICONS[cat.id]}
                </span>
                <span>{cat.label}</span>
              </button>
            );

            if (!isChess) {
              return tabButton;
            }

            return (
              <div key={cat.id} role="presentation" className="flex flex-col items-start gap-1.5 shrink-0">
                {tabButton}
                <button
                  type="button"
                  aria-pressed={isBugFixesActive}
                  onClick={() => {
                    setSelectedCategory('chess');
                    setViewMode('rankings');
                    setShowBugFixes(true);
                    setSearchQuery('');
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    isBugFixesActive
                      ? 'border-amber-500/80 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 shadow-xs'
                      : 'border-amber-300/70 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-950/45'
                  }`}
                >
                  <Wrench className="w-3 h-3" aria-hidden="true" />
                  <span>Before Bug Fixes</span>
                </button>
              </div>
            );
          })}
        </div>
        </>
        )}
      </section>

      {viewMode === 'speedruns' && (
        <SpeedrunLeaderboardPanel
          firebaseUser={firebaseUser}
          playerNickname={playerNickname}
          canModerateLeaderboard={canModerateLeaderboard}
          adminStatus={adminStatus}
          onLaunchGame={onLaunchGame}
        />
      )}

      {viewMode === 'rankings' && selectedCategory === 'chess' && showBugFixes && (
        <Suspense fallback={<GameLoadingScreen scene="chess" />}>
          <ChessBugFixesWorkspace
            firebaseUser={firebaseUser}
            playerNickname={playerNickname}
            chessElo={resolvedChessElo}
            adminStatus={adminStatus}
            lichessAccount={lichessAccount}
            onElosUpdated={() => {
              setLocalEloRefreshNonce((n) => n + 1);
              onElosUpdated?.();
              void loadCategory('chess', true);
            }}
          />
        </Suspense>
      )}

      {viewMode === 'rankings' && !(selectedCategory === 'chess' && showBugFixes) && (
      <>
      {/* Player's Personal Standing */}
      {(() => {
        const myStaffBadge = myUid ? staffBadges.get(myUid) ?? null : null;
        return (
      <section
        className={`rounded-2xl border p-4 sm:p-5 ${
          myStaffBadge
            ? getStaffTileClasses(myStaffBadge)
            : 'border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`h-11 w-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                myStaffBadge
                  ? getStaffAvatarClasses(myStaffBadge)
                  : myRanked?.rank === 1
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300/80 dark:border-amber-700/70'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/70 dark:border-emerald-800/60'
              }`}
            >
              <span
                className={`font-display text-sm font-bold ${
                  myStaffBadge
                    ? ''
                    : myRanked?.rank === 1
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {myRanked ? `#${myRanked.rank}` : '—'}
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm text-stone-900 dark:text-stone-100 truncate">
                  {playerNickname || 'Player'}
                </span>
                <StaffBadge badge={myStaffBadge} size="sm" />
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wide ${
                    myRanked?.rank === 1
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {myRanked?.rank === 1
                    ? 'Current #1 · Saved'
                    : selfHidden && !myRanked
                      ? 'Hidden from Rankings'
                      : 'Your Standing'}
                </span>
                {localEntry.title && (
                  <span className="text-xs text-stone-500 dark:text-stone-400 truncate">
                    &ldquo;{localEntry.title}&rdquo;
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                {selfHidden && !myRanked
                  ? 'You removed yourself from public rankings — click Sync & Save anytime to rejoin.'
                  : myRanked !== null || myScoreValue > 0
                    ? `${meta.formatPrimary(myScoreValue)} · ${mySecondaryText}`
                    : `No ${meta.shortLabel} score posted yet — play to claim a spot!`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {myRanked && (
              confirmRemoveUid === `self:${myUid}` ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={removingUid === myUid}
                    onClick={() => void handleRemoveEntry(myRanked.entry, 'self')}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    {removingUid === myUid ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Confirm Remove</span>
                  </button>
                  <button
                    type="button"
                    disabled={removingUid === myUid}
                    onClick={() => setConfirmRemoveUid(null)}
                    className="inline-flex items-center rounded-xl border border-stone-200 dark:border-stone-700 px-2.5 py-2 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRemoveUid(`self:${myUid}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/20 hover:bg-rose-100/70 dark:hover:bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors whitespace-nowrap"
                >
                  <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Leave Board</span>
                </button>
              )
            )}
            {selectedCategory !== 'xp' ? (
              <button
                type="button"
                onClick={() => onLaunchGame(selectedCategory)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Play {meta.label}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onBackToHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Earn XP</span>
              </button>
            )}
          </div>
        </div>
      </section>
        );
      })()}

      {/* Champion Spotlight / Top 1–3 Podium */}
      {showPodium && (
        <section aria-label="Top players" className={`grid gap-3 ${podiumGridCls}`}>
          {podiumOrdered.map((item) => {
            if (!item) return null;
            const { entry, rank } = item;
            const isMe = entry.uid === myUid;
            const staffBadge = staffBadges.get(entry.uid) ?? null;
            const isFirst = rank === 1;
            const isSecond = rank === 2;
            const orderCls = isFirst
              ? podiumCount === 3
                ? 'md:order-2 md:py-7'
                : ''
              : isSecond
                ? podiumCount === 3
                  ? 'md:order-1'
                  : ''
                : podiumCount === 3
                  ? 'md:order-3'
                  : '';
            const borderCls = isFirst
              ? `border-amber-400/70 dark:border-amber-500/50 bg-gradient-to-b from-amber-50/70 to-white dark:from-amber-950/25 dark:to-[#161614] ${orderCls}`
              : staffBadge
                ? `${getStaffTileClasses(staffBadge)} ${orderCls}`
                : isSecond
                  ? `border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161614] ${orderCls}`
                  : `border-orange-300/70 dark:border-orange-800/60 bg-white dark:bg-[#161614] ${orderCls}`;

            const crownedLabel =
              isFirst && champion && champion.uid === entry.uid
                ? `Saved ${formatRelativeTime(champion.crownedAtMs)}`
                : null;

            return (
              <div
                key={entry.uid}
                className={`rounded-2xl border p-5 flex flex-col items-center text-center transition-colors ${borderCls} ${
                  isMe ? 'ring-2 ring-emerald-500/50' : ''
                }`}
              >
                <div className="mb-3 flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase">
                  {isFirst ? (
                    <>
                      <Crown className="w-4 h-4 text-amber-500" aria-hidden="true" />
                      <span className="text-amber-700 dark:text-amber-400">
                        {podiumCount === 1 ? '#1 Champion' : '1st Place'}
                      </span>
                    </>
                  ) : isSecond ? (
                    <>
                      <Medal className="w-4 h-4 text-stone-400" aria-hidden="true" />
                      <span className="text-stone-600 dark:text-stone-300">2nd Place</span>
                    </>
                  ) : (
                    <>
                      <Medal className="w-4 h-4 text-orange-500" aria-hidden="true" />
                      <span className="text-orange-700 dark:text-orange-400">3rd Place</span>
                    </>
                  )}
                </div>
                <div
                  className={`h-12 w-12 rounded-2xl flex items-center justify-center font-display text-sm font-bold mb-2.5 border ${
                    staffBadge
                      ? getStaffAvatarClasses(staffBadge)
                      : isFirst
                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-400/40'
                        : isSecond
                          ? 'bg-stone-200/70 dark:bg-stone-800 border-transparent text-stone-700 dark:text-stone-200'
                          : 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-400/35'
                  }`}
                >
                  {getInitials(entry.nickname)}
                </div>
                <div className="font-display font-bold text-base text-stone-900 dark:text-stone-100 max-w-full truncate">
                  {entry.nickname}
                  {isMe && (
                    <span className="ml-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      (You)
                    </span>
                  )}
                </div>
                {staffBadge && (
                  <div className="mt-1 flex justify-center">
                    <StaffBadge badge={staffBadge} size="sm" />
                  </div>
                )}
                {entry.title && (
                  <div className="text-xs text-stone-500 dark:text-stone-400 truncate max-w-full mt-0.5">
                    &ldquo;{entry.title}&rdquo;
                  </div>
                )}
                <div className="mt-3 font-mono text-xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {meta.formatPrimary(entry[meta.metricField])}
                </div>
                <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 flex items-center gap-1.5">
                  <span>{meta.formatSecondary(entry)}</span>
                  {crownedLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <BookmarkCheck className="w-3 h-3" aria-hidden="true" />
                        <span>{crownedLabel}</span>
                      </span>
                    </>
                  )}
                </div>
                {canModerateLeaderboard && (
                  <div className="mt-3 pt-2.5 border-t border-stone-200/60 dark:border-stone-800/60 w-full flex items-center justify-center gap-1.5">
                    {confirmRemoveUid === entry.uid ? (
                      <>
                        <button
                          type="button"
                          disabled={removingUid === entry.uid}
                          onClick={() => void handleRemoveEntry(entry, isMe ? 'self' : 'admin')}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors"
                        >
                          {removingUid === entry.uid ? (
                            <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>Confirm</span>
                        </button>
                        <button
                          type="button"
                          disabled={removingUid === entry.uid}
                          onClick={() => setConfirmRemoveUid(null)}
                          className="rounded-lg border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditStatsTarget(entry)}
                          title="Edit nickname, title, XP & stats"
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200/80 dark:border-indigo-900/70 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 transition-colors whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveUid(entry.uid)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200/80 dark:border-rose-900/70 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                        >
                          <UserMinus className="w-3 h-3" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Full Rankings Table */}
      <section className="rounded-3xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/70 dark:border-stone-800/70 px-4 sm:px-6 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <span
                className={
                  selectedCategory === 'xp'
                    ? 'text-amber-500'
                    : 'text-emerald-700 dark:text-emerald-400'
                }
              >
                {CATEGORY_ICONS[selectedCategory]}
              </span>
              <span>
                {meta.label} Rankings
                {!loading && rankedEntries.length > 3 && !isSearching
                  ? ` · #4 to #${rankedEntries.length}`
                  : ''}
              </span>
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {meta.description}
              {!loading && rankedEntries.length > 0
                ? ` · ${rankedEntries.length} ${rankedEntries.length === 1 ? 'player' : 'players'} ranked`
                : ''}
              {lastUpdatedLabel ? ` · Updated ${lastUpdatedLabel}` : ''}
              {dataSource === 'saved' ? ' · Showing saved rankings' : ''}
            </p>
          </div>
          <div className="relative w-full sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find player…"
              aria-label="Filter leaderboard by player name"
              className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 pl-8 pr-3 py-1.5 text-xs text-stone-800 dark:text-stone-200 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-stone-100 dark:divide-stone-800/70 p-4 sm:px-6 space-y-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between py-3 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="h-5 w-7 rounded bg-stone-200 dark:bg-stone-800" />
                  <div className="h-8 w-8 rounded-xl bg-stone-200 dark:bg-stone-800" />
                  <div className="h-4 w-32 rounded bg-stone-200 dark:bg-stone-800" />
                </div>
                <div className="h-4 w-20 rounded bg-stone-200 dark:bg-stone-800" />
              </div>
            ))}
          </div>
        ) : rankedEntries.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            <div className="mx-auto h-11 w-11 rounded-2xl bg-stone-100 dark:bg-stone-800/80 flex items-center justify-center text-stone-400">
              <Trophy className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                No {meta.label} rankings yet
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
                Be the first player to claim #1! Set a score in {meta.label} and click Sync &amp; Save.
              </p>
            </div>
            {selectedCategory !== 'xp' && (
              <button
                type="button"
                onClick={() => onLaunchGame(selectedCategory)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-4 py-2 text-xs font-semibold transition-colors"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Play {meta.label}</span>
              </button>
            )}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-stone-500 dark:text-stone-400">
            No players matched &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : tableRows.length === 0 && showPodium ? (
          <div className="px-6 py-6 text-center text-xs text-stone-500 dark:text-stone-400 flex items-center justify-center gap-1.5">
            <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>
              {podiumCount === 1
                ? `1 player ranked so far (shown on #1 above). Ranks #4 to last will appear here as more players post ${meta.shortLabel} scores.`
                : `All ${podiumCount} ranked players are on the podium above. Ranks #4 to the last player will appear here once more players post ${meta.shortLabel} scores.`}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200/70 dark:border-stone-800/70 bg-stone-50/70 dark:bg-stone-900/40 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  <th className="py-2.5 pl-4 sm:pl-6 pr-2 w-14">Rank</th>
                  <th className="py-2.5 px-2">Player</th>
                  <th className="py-2.5 px-2 hidden sm:table-cell">Details</th>
                  <th
                    className={`py-2.5 text-right ${
                      canModerateLeaderboard ? 'px-2' : 'pl-2 pr-4 sm:pr-6'
                    }`}
                  >
                    {meta.metricLabel}
                  </th>
                  {canModerateLeaderboard && (
                    <th className="py-2.5 pl-2 pr-4 sm:pr-6 text-right w-44">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800/60">
                {tableRows.map(({ entry, rank }) => {
                  const isMe = entry.uid === myUid;
                  const staffBadge = staffBadges.get(entry.uid) ?? null;
                  const medalTone =
                    rank === 1
                      ? 'text-amber-600 dark:text-amber-400 font-bold'
                      : rank === 2
                        ? 'text-stone-500 dark:text-stone-300 font-bold'
                        : rank === 3
                          ? 'text-orange-600 dark:text-orange-400 font-bold'
                          : 'text-stone-400 dark:text-stone-500 font-medium';
                  return (
                    <tr
                      key={entry.uid}
                      className={`transition-colors ${
                        staffBadge
                          ? `${getStaffRowClasses(staffBadge)} ${isMe ? 'ring-1 ring-inset ring-emerald-500/40' : ''}`
                          : isMe
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                            : 'hover:bg-stone-50/80 dark:hover:bg-stone-900/40'
                      }`}
                    >
                      <td className={`py-3 pl-4 sm:pl-6 pr-2 font-mono text-xs tabular-nums ${medalTone}`}>
                        #{rank}
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`h-8 w-8 rounded-xl border flex items-center justify-center font-display text-[11px] font-bold shrink-0 ${
                              staffBadge
                                ? getStaffAvatarClasses(staffBadge)
                                : isMe
                                  ? 'border-transparent bg-emerald-700 text-white dark:bg-emerald-500 dark:text-stone-950'
                                  : 'border-transparent bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            {getInitials(entry.nickname)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate max-w-[160px] sm:max-w-[240px]">
                                {entry.nickname}
                              </span>
                              <StaffBadge badge={staffBadge} size="xs" />
                              {isMe && (
                                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-stone-500 dark:text-stone-400 sm:hidden truncate">
                              {entry.title ? `“${entry.title}” · ` : ''}
                              {meta.formatSecondary(entry)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2 hidden sm:table-cell text-xs text-stone-500 dark:text-stone-400">
                        <span className="truncate">
                          {entry.title ? `“${entry.title}” · ` : ''}
                          {meta.formatSecondary(entry)}
                          {entry.updatedAtMs > 0 ? ` · ${formatRelativeTime(entry.updatedAtMs)}` : ''}
                        </span>
                      </td>
                      <td
                        className={`py-3 text-right font-mono text-sm font-semibold text-stone-900 dark:text-stone-100 tabular-nums whitespace-nowrap ${
                          canModerateLeaderboard ? 'px-2' : 'pl-2 pr-4 sm:pr-6'
                        }`}
                      >
                        {meta.formatPrimary(entry[meta.metricField])}
                      </td>
                      {canModerateLeaderboard && (
                        <td className="py-3 pl-2 pr-4 sm:pr-6 text-right whitespace-nowrap">
                          {confirmRemoveUid === entry.uid ? (
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={removingUid === entry.uid}
                                onClick={() => void handleRemoveEntry(entry, isMe ? 'self' : 'admin')}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-2 py-1 text-[11px] font-semibold text-white transition-colors"
                              >
                                {removingUid === entry.uid ? (
                                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                )}
                                <span>Confirm</span>
                              </button>
                              <button
                                type="button"
                                disabled={removingUid === entry.uid}
                                onClick={() => setConfirmRemoveUid(null)}
                                className="rounded-lg border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditStatsTarget(entry)}
                                title="Edit nickname, title, XP & stats"
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200/80 dark:border-indigo-900/70 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 transition-colors whitespace-nowrap"
                              >
                                <Pencil className="w-3 h-3" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveUid(entry.uid)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200/80 dark:border-rose-900/70 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                              >
                                <UserMinus className="w-3 h-3" aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            </div>
                          )}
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
      </>
      )}

      <AdminEditStatsModal
        open={Boolean(editStatsTarget)}
        adminUser={firebaseUser}
        targetUid={editStatsTarget?.uid ?? ''}
        initialEntry={editStatsTarget}
        initialNickname={editStatsTarget?.nickname ?? 'Player'}
        onClose={() => setEditStatsTarget(null)}
        onSaved={(updated) => {
          setSyncMessage(`Updated "${updated.nickname}" (Title, XP & stats).`);
          if (updated.uid === myUid) {
            applyManualStatsToLocalStorage(updated);
            setSyncedEntry(updated);
            setSelfHidden(false);
          }
          void loadCategory(
            selectedCategory,
            true,
            updated.uid === myUid ? updated : undefined
          );
        }}
      />
    </div>
  );
};
