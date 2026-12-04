import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  Check,
  Copy,
  Globe,
  Laptop,
  Loader2,
  LogIn,
  LogOut,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { firebaseConfig } from '../firebase';
import {
  ADMIN_OWNER_EMAIL,
  addAdminModerator,
  adminAbortRoom,
  adminCleanupFinishedRooms,
  adminDeleteRoom,
  adminPruneStalePresence,
  adminRemovePresence,
  cancelUpdateMode,
  removeAdminModerator,
  saveGlobalArcadeConfig,
  subscribeToAdminChessRooms,
  subscribeToAdminDriftRooms,
  subscribeToAdminMembers,
  subscribeToAdminPoolRooms,
  subscribeToOnlinePresence,
  triggerUpdateMode,
} from '../engine/adminService';
import {
  ADMIN_CONTROLLED_GAMES,
  DEFAULT_ARCADE_CONFIG,
  DEFAULT_UPDATE_MESSAGE,
  type AdminActiveArea,
  type AdminBannerTone,
  type AdminControlledGameId,
  type AdminFeaturedGame,
  type AdminForceTheme,
  type AdminMemberRecord,
  type AdminRoomGameType,
  type AdminRoomSummary,
  type ArcadeGlobalConfig,
  type OnlinePresenceRecord,
} from '../types/admin';

interface AdminPanelModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  adminStatus: {
    isAdmin: boolean;
    isOwner: boolean;
    role: 'owner' | 'moderator' | null;
  };
  globalConfig: ArcadeGlobalConfig;
  updateRemainingSeconds: number | null;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

type AdminTab = 'controls' | 'presence' | 'rooms' | 'access';

const XP_OPTIONS = [1, 1.5, 2, 3];
const UPDATE_DURATION_OPTIONS = [30, 60, 120];
const ONLINE_WINDOW_MS = 120_000;

const AREA_LABELS: Record<AdminActiveArea, string> = {
  hub: 'Arcade Hub',
  chess: 'Chess',
  drift: 'Apex GT 3D',
  ski: 'Cork7 Ski',
  pool: 'Pool 2.0',
  heist: 'Metro Heist',
};

function formatRelativeSeconds(lastSeenMs: number, nowMs: number): string {
  if (!lastSeenMs) return 'Syncing…';
  const diffSec = Math.max(0, Math.floor((nowMs - lastSeenMs) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

function formatClockSeconds(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  open,
  onClose,
  user,
  adminStatus,
  globalConfig,
  updateRemainingSeconds,
  onSignInGoogle,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('controls');
  const [draft, setDraft] = useState<ArcadeGlobalConfig>(globalConfig);
  const [authBusy, setAuthBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [presenceList, setPresenceList] = useState<OnlinePresenceRecord[]>([]);
  const [presenceSearch, setPresenceSearch] = useState('');
  const [presenceAreaFilter, setPresenceAreaFilter] = useState<'all' | AdminActiveArea>('all');
  const [presenceBusyId, setPresenceBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [chessRooms, setChessRooms] = useState<AdminRoomSummary[]>([]);
  const [poolRooms, setPoolRooms] = useState<AdminRoomSummary[]>([]);
  const [driftRooms, setDriftRooms] = useState<AdminRoomSummary[]>([]);
  const [roomFilter, setRoomFilter] = useState<'all' | AdminRoomGameType>('all');
  const [roomBusyId, setRoomBusyId] = useState<string | null>(null);

  const [adminMembers, setAdminMembers] = useState<AdminMemberRecord[]>([]);
  const [newModUid, setNewModUid] = useState('');
  const [newModEmail, setNewModEmail] = useState('');
  const [modBusy, setModBusy] = useState(false);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  useEffect(() => {
    setDraft(globalConfig);
  }, [globalConfig, open]);

  // Refresh relative timestamps smoothly while modal is open
  useEffect(() => {
    if (!open || !adminStatus.isAdmin) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [adminStatus.isAdmin, open]);

  // Subscribe to online presence for the primary owner while Admin Console is open
  useEffect(() => {
    if (!open || !adminStatus.isAdmin || !adminStatus.isOwner) {
      return;
    }
    const unsub = subscribeToOnlinePresence(
      (list) => setPresenceList(list),
      () => {}
    );
    return () => unsub();
  }, [adminStatus.isAdmin, adminStatus.isOwner, open]);

  // Attach real-time room monitors when owner views overview or Live Rooms
  useEffect(() => {
    if (!open || !adminStatus.isAdmin || !adminStatus.isOwner) {
      return;
    }
    const unsubChess = subscribeToAdminChessRooms(
      (list) => setChessRooms(list),
      () => {}
    );
    const unsubPool = subscribeToAdminPoolRooms(
      (list) => setPoolRooms(list),
      () => {}
    );
    const unsubDrift = subscribeToAdminDriftRooms(
      (list) => setDriftRooms(list),
      () => {}
    );
    return () => {
      unsubChess();
      unsubPool();
      unsubDrift();
    };
  }, [adminStatus.isAdmin, adminStatus.isOwner, open]);

  // Attach moderator roster listener only on Access tab when owner
  useEffect(() => {
    if (!open || !adminStatus.isAdmin || !adminStatus.isOwner || activeTab !== 'access') {
      return;
    }
    const unsub = subscribeToAdminMembers(
      (members) => setAdminMembers(members),
      () => {}
    );
    return () => unsub();
  }, [activeTab, adminStatus.isAdmin, adminStatus.isOwner, open]);

  const allRooms = useMemo(() => {
    const merged = [...chessRooms, ...poolRooms, ...driftRooms];
    merged.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    if (roomFilter === 'all') return merged;
    return merged.filter((r) => r.gameType === roomFilter);
  }, [chessRooms, driftRooms, poolRooms, roomFilter]);

  const activeRoomsCount = useMemo(() => {
    return [...chessRooms, ...poolRooms, ...driftRooms].filter(
      (r) => r.status === 'open' || r.status === 'active'
    ).length;
  }, [chessRooms, driftRooms, poolRooms]);

  const onlineNowRecords = useMemo(() => {
    return presenceList.filter(
      (p) => p.lastSeenAtMs > 0 && nowMs - p.lastSeenAtMs <= ONLINE_WINDOW_MS
    );
  }, [nowMs, presenceList]);

  const filteredPresence = useMemo(() => {
    const q = presenceSearch.trim().toLowerCase();
    return presenceList.filter((rec) => {
      if (presenceAreaFilter !== 'all' && rec.activeGame !== presenceAreaFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.nickname.toLowerCase().includes(q) ||
        rec.host.toLowerCase().includes(q) ||
        rec.uid.toLowerCase().includes(q)
      );
    });
  }, [presenceAreaFilter, presenceList, presenceSearch]);

  const hostBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of onlineNowRecords) {
      map.set(r.host, (map.get(r.host) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [onlineNowRecords]);

  const isDirty = useMemo(() => {
    return (
      draft.bannerEnabled !== globalConfig.bannerEnabled ||
      draft.bannerTone !== globalConfig.bannerTone ||
      draft.bannerTitle !== globalConfig.bannerTitle ||
      draft.bannerMessage !== globalConfig.bannerMessage ||
      draft.maintenanceMode !== globalConfig.maintenanceMode ||
      draft.maintenanceMessage !== globalConfig.maintenanceMessage ||
      draft.publicLobbiesEnabled !== globalConfig.publicLobbiesEnabled ||
      draft.xpMultiplier !== globalConfig.xpMultiplier ||
      draft.updateCountdownSeconds !== globalConfig.updateCountdownSeconds ||
      draft.updateMessage !== globalConfig.updateMessage ||
      draft.guestPlayEnabled !== globalConfig.guestPlayEnabled ||
      draft.featuredGame !== globalConfig.featuredGame ||
      draft.forceTheme !== globalConfig.forceTheme ||
      JSON.stringify([...draft.disabledGames].sort()) !==
        JSON.stringify([...globalConfig.disabledGames].sort())
    );
  }, [draft, globalConfig]);

  if (!open) return null;

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  const handleToggleGameDisabled = (gameId: AdminControlledGameId) => {
    setDraft((prev) => {
      const exists = prev.disabledGames.includes(gameId);
      return {
        ...prev,
        disabledGames: exists
          ? prev.disabledGames.filter((g) => g !== gameId)
          : [...prev.disabledGames, gameId],
      };
    });
  };

  const handleSave = async () => {
    if (!user || !adminStatus.isAdmin) return;
    setSaveBusy(true);
    setFeedback(null);
    try {
      await saveGlobalArcadeConfig(user, draft);
      setFeedback({
        tone: 'ok',
        text: 'Published live across all SquareEight sites.',
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to publish config.',
      });
    } finally {
      setSaveBusy(false);
    }
  };

  const handleActivateUpdateMode = async () => {
    if (!user || !adminStatus.isAdmin) return;
    setUpdateBusy(true);
    setFeedback(null);
    try {
      await triggerUpdateMode(
        user,
        draft,
        draft.updateCountdownSeconds || 60,
        draft.updateMessage || DEFAULT_UPDATE_MESSAGE
      );
      setFeedback({
        tone: 'ok',
        text: `Update countdown started (${draft.updateCountdownSeconds}s). All connected browsers will auto-refresh at 0:00.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to start update countdown.',
      });
    } finally {
      setUpdateBusy(false);
    }
  };

  const handleCancelUpdateMode = async () => {
    if (!user || !adminStatus.isAdmin) return;
    setUpdateBusy(true);
    setFeedback(null);
    try {
      await cancelUpdateMode(user, draft);
      setFeedback({
        tone: 'ok',
        text: 'Update countdown cancelled.',
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to cancel update mode.',
      });
    } finally {
      setUpdateBusy(false);
    }
  };

  const handleApplyQuickPreset = async (preset: 'xp2' | 'invite-only' | 'reset') => {
    if (!user || !adminStatus.isAdmin) return;
    setSaveBusy(true);
    setFeedback(null);
    try {
      let next: ArcadeGlobalConfig;
      let msg: string;
      if (preset === 'xp2') {
        next = {
          ...draft,
          xpMultiplier: 2,
          bannerEnabled: true,
          bannerTone: 'event',
          bannerTitle: '2x XP Event Live',
          bannerMessage: 'Double Arcade XP is active across all five SquareEight games.',
        };
        msg = 'Activated 2x XP Weekend preset live.';
      } else if (preset === 'invite-only') {
        next = {
          ...draft,
          publicLobbiesEnabled: false,
        };
        msg = 'Switched matchmaking to invite-only friend links.';
      } else {
        next = DEFAULT_ARCADE_CONFIG;
        msg = 'Restored all default cross-site settings.';
      }
      await saveGlobalArcadeConfig(user, next);
      setDraft(next);
      setFeedback({ tone: 'ok', text: msg });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Preset update failed.',
      });
    } finally {
      setSaveBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setFeedback(null);
    try {
      await onSignInGoogle();
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Google Sign-In failed.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRemovePresence = async (uid: string) => {
    setPresenceBusyId(uid);
    setFeedback(null);
    try {
      await adminRemovePresence(uid);
      setFeedback({ tone: 'ok', text: 'Removed player presence record.' });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove presence.',
      });
    } finally {
      setPresenceBusyId(null);
    }
  };

  const handlePruneStalePresence = async () => {
    setPresenceBusyId('prune');
    setFeedback(null);
    try {
      const removed = await adminPruneStalePresence(presenceList);
      setFeedback({
        tone: 'ok',
        text: removed > 0 ? `Cleaned up ${removed} stale presence sessions.` : 'No stale sessions to prune.',
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to prune stale sessions.',
      });
    } finally {
      setPresenceBusyId(null);
    }
  };

  const handleAbortRoom = async (room: AdminRoomSummary) => {
    const key = `${room.gameType}-${room.id}`;
    setRoomBusyId(key);
    setFeedback(null);
    try {
      await adminAbortRoom(room.gameType, room.id);
      setFeedback({ tone: 'ok', text: `Aborted room ${room.id}.` });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to abort room.',
      });
    } finally {
      setRoomBusyId(null);
    }
  };

  const handleDeleteRoom = async (room: AdminRoomSummary) => {
    const key = `${room.gameType}-${room.id}`;
    setRoomBusyId(key);
    setFeedback(null);
    try {
      await adminDeleteRoom(room.gameType, room.id);
      setFeedback({ tone: 'ok', text: `Deleted room ${room.id}.` });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete room.',
      });
    } finally {
      setRoomBusyId(null);
    }
  };

  const handleCleanupFinished = async () => {
    setRoomBusyId('cleanup');
    setFeedback(null);
    try {
      const removed = await adminCleanupFinishedRooms(allRooms);
      setFeedback({
        tone: 'ok',
        text: removed > 0 ? `Cleaned up ${removed} finished rooms.` : 'No finished rooms to remove.',
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Cleanup failed.',
      });
    } finally {
      setRoomBusyId(null);
    }
  };

  const handleAddMod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !adminStatus.isOwner) return;
    setModBusy(true);
    setFeedback(null);
    try {
      await addAdminModerator(user, newModUid, newModEmail);
      setNewModUid('');
      setNewModEmail('');
      setFeedback({ tone: 'ok', text: 'Moderator access granted.' });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to add moderator.',
      });
    } finally {
      setModBusy(false);
    }
  };

  const handleRemoveMod = async (uid: string) => {
    setModBusy(true);
    setFeedback(null);
    try {
      await removeAdminModerator(uid);
      setFeedback({ tone: 'ok', text: 'Moderator access revoked.' });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to remove moderator.',
      });
    } finally {
      setModBusy(false);
    }
  };

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(uid);
      window.setTimeout(() => setCopiedUid((prev) => (prev === uid ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-console-title"
        className="w-full max-w-3xl rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] shadow-2xl overflow-hidden my-auto animate-chess-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-stone-200/80 dark:border-stone-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="admin-console-title"
                className="font-display text-base font-bold text-stone-900 dark:text-stone-100 truncate"
              >
                SquareEight Cross-Site Admin
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                Firestore live config · {currentHost}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user && !user.isAnonymous && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin Console"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Auth Gate when not signed in as verified Admin */}
        {!adminStatus.isAdmin ? (
          <div className="p-6 space-y-5">
            <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/60 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-stone-100">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>Verified Administrator Required</span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                Sign in with your verified Google admin account (<span className="font-mono font-semibold">{ADMIN_OWNER_EMAIL}</span>) or an owner-approved moderator account. Rules are enforced server-side in Firestore.
              </p>
            </div>

            {user && !user.isAnonymous && (
              <div className="rounded-xl border border-amber-300/70 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2 text-xs">
                <div className="font-semibold text-amber-900 dark:text-amber-200">
                  Signed in as {user.email ?? 'Google User'} (Not Authorized)
                </div>
                <p className="text-amber-800 dark:text-amber-300">
                  Switch to <span className="font-mono">{ADMIN_OWNER_EMAIL}</span>, or share this UID with the owner to grant moderator access:
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <code className="flex-1 truncate rounded-lg bg-white/80 dark:bg-stone-900 px-2.5 py-1.5 font-mono text-[11px] text-stone-800 dark:text-stone-200 border border-amber-200 dark:border-amber-900">
                    {user.uid}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyUid(user.uid)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 dark:text-stone-200 hover:bg-stone-50"
                  >
                    {copiedUid === user.uid ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUid === user.uid ? 'Copied' : 'Copy UID'}</span>
                  </button>
                </div>
              </div>
            )}

            {feedback && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
              >
                {feedback.text}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                <span>Sign in with Google Admin</span>
              </button>

              <span className="text-[11px] text-stone-500 dark:text-stone-400">
                Shortcut: add <code className="font-mono">?admin=1</code> to any site URL
              </span>
            </div>
          </div>
        ) : (
          /* Authenticated Admin Console */
          <div>
            {/* Navigation Tabs */}
            <div className="flex items-center justify-between gap-4 px-6 border-b border-stone-200/80 dark:border-stone-800/80 bg-stone-50/70 dark:bg-stone-900/50 overflow-x-auto">
              <nav aria-label="Admin sections" className="flex items-center gap-5 shrink-0">
                {(
                  [
                    { id: 'controls', label: 'Controls' },
                    {
                      id: 'presence',
                      label: adminStatus.isOwner ? `Online Users (${onlineNowRecords.length})` : 'Online Users',
                    },
                    {
                      id: 'rooms',
                      label: adminStatus.isOwner ? `Live Rooms (${activeRoomsCount})` : 'Live Rooms',
                    },
                    { id: 'access', label: 'Access & Sites' },
                  ] as { id: AdminTab; label: string }[]
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setFeedback(null);
                      }}
                      className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap tabular-nums ${
                        active
                          ? 'border-emerald-700 dark:border-emerald-400 text-stone-900 dark:text-stone-100'
                          : 'border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </nav>

              <span className="hidden md:inline font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold truncate">
                {adminStatus.role === 'owner' ? 'Owner' : 'Moderator'} · {user?.email}
              </span>
            </div>

            {/* Live Overview Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200/70 dark:divide-stone-800/70 border-b border-stone-200/80 dark:border-stone-800/80 bg-stone-50/40 dark:bg-stone-900/30">
              <div className="px-5 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Online Now
                </div>
                <div className="font-mono text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {adminStatus.isOwner ? onlineNowRecords.length : '—'}
                </div>
              </div>
              <div className="px-5 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Active Rooms
                </div>
                <div className="font-mono text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {adminStatus.isOwner ? activeRoomsCount : '—'}
                </div>
              </div>
              <div className="px-5 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  XP Rate
                </div>
                <div className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {globalConfig.xpMultiplier}x
                </div>
              </div>
              <div className="px-5 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Update Mode
                </div>
                <div
                  className={`font-mono text-sm font-bold tabular-nums ${
                    updateRemainingSeconds !== null
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-stone-700 dark:text-stone-300'
                  }`}
                >
                  {updateRemainingSeconds !== null
                    ? `${formatClockSeconds(updateRemainingSeconds)} left`
                    : globalConfig.updateModeActive
                      ? 'Completed'
                      : 'Idle'}
                </div>
              </div>
            </div>

            {feedback && (
              <div
                role="status"
                className={`mx-6 mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  feedback.tone === 'ok'
                    ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* Tab 1: Cross-Site Controls */}
            {activeTab === 'controls' && (
              <div className="p-6 space-y-6 max-h-[68vh] overflow-y-auto">
                {/* 1-Click Site Update & Auto-Refresh Rollout */}
                <section className="rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <RefreshCw
                        className={`w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0 ${
                          updateRemainingSeconds !== null ? 'animate-spin' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                          Site Update Mode (Auto-Refresh Countdown)
                        </h3>
                        <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                          Starts a live countdown banner across every SquareEight site informing players an update is deploying and auto-refreshing their browser at 0:00.
                        </p>
                      </div>
                    </div>

                    {updateRemainingSeconds !== null ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                          {formatClockSeconds(updateRemainingSeconds)}
                        </span>
                        <button
                          type="button"
                          disabled={updateBusy}
                          onClick={() => void handleCancelUpdateMode()}
                          className="rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 whitespace-nowrap"
                        >
                          Cancel Update
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 shrink-0">
                        {globalConfig.updateModeActive && (
                          <button
                            type="button"
                            disabled={updateBusy}
                            onClick={() => void handleCancelUpdateMode()}
                            className="rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
                          >
                            Clear Flag
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={updateBusy}
                          onClick={() => void handleActivateUpdateMode()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          {updateBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            Activate {draft.updateCountdownSeconds === 60 ? '1-Min' : `${draft.updateCountdownSeconds}s`} Update Mode
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <div className="sm:col-span-4 grid grid-cols-3 gap-1 rounded-lg bg-white/80 dark:bg-stone-900 p-1 border border-amber-200/80 dark:border-amber-900/60">
                      {UPDATE_DURATION_OPTIONS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, updateCountdownSeconds: sec }))}
                          className={`rounded-md py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                            draft.updateCountdownSeconds === sec
                              ? 'bg-amber-600 text-white'
                              : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                          }`}
                        >
                          {sec === 60 ? '1 min' : `${sec}s`}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={draft.updateMessage}
                      maxLength={180}
                      onChange={(e) => setDraft((p) => ({ ...p, updateMessage: e.target.value }))}
                      placeholder={DEFAULT_UPDATE_MESSAGE}
                      className="sm:col-span-8 rounded-lg border border-amber-200 dark:border-amber-900/70 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-amber-600"
                    />
                  </div>
                </section>

                {/* Quick Live Presets */}
                <section className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-stone-200/70 dark:border-stone-800/70">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                    One-Click Live Presets
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saveBusy}
                      onClick={() => void handleApplyQuickPreset('xp2')}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 hover:border-emerald-400 transition-colors whitespace-nowrap"
                    >
                      Launch 2x XP Weekend
                    </button>
                    <button
                      type="button"
                      disabled={saveBusy}
                      onClick={() => void handleApplyQuickPreset('invite-only')}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-amber-50 dark:hover:bg-amber-950/30 hover:border-amber-400 transition-colors whitespace-nowrap"
                    >
                      Invite-Only Lobbies
                    </button>
                    <button
                      type="button"
                      disabled={saveBusy}
                      onClick={() => void handleApplyQuickPreset('reset')}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Reset All</span>
                    </button>
                  </div>
                </section>

                {/* Live Announcement Banner */}
                <section className="space-y-3 pb-5 border-b border-stone-200/70 dark:border-stone-800/70">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      <div>
                        <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                          Cross-Site Announcement Banner
                        </h3>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Instant live banner across every hosted copy of SquareEight.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({ ...p, bannerEnabled: !p.bannerEnabled }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        draft.bannerEnabled
                          ? 'bg-emerald-700 text-white'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {draft.bannerEnabled ? 'Active' : 'Off'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                    {(['event', 'info', 'warning'] as AdminBannerTone[]).map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, bannerTone: tone }))}
                        className={`rounded-md py-1.5 text-xs font-semibold capitalize transition-colors ${
                          draft.bannerTone === tone
                            ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                            : 'text-stone-600 dark:text-stone-400'
                        }`}
                      >
                        {tone}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={draft.bannerTitle}
                      maxLength={80}
                      onChange={(e) => setDraft((p) => ({ ...p, bannerTitle: e.target.value }))}
                      placeholder="Short headline (e.g. Weekend 2x XP)"
                      className="sm:col-span-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                    />
                    <input
                      type="text"
                      value={draft.bannerMessage}
                      maxLength={220}
                      onChange={(e) => setDraft((p) => ({ ...p, bannerMessage: e.target.value }))}
                      placeholder="Details shown in the site-wide announcement strip..."
                      className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                    />
                  </div>
                </section>

                {/* Live XP Multiplier, Lobbies & Guest Play */}
                <section className="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-5 border-b border-stone-200/70 dark:border-stone-800/70">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-stone-900 dark:text-stone-100">
                      <Sparkles className="w-4 h-4 text-amber-500" aria-hidden="true" />
                      <span>Arcade XP Event Multiplier</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                      {XP_OPTIONS.map((mult) => (
                        <button
                          key={mult}
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, xpMultiplier: mult }))}
                          className={`rounded-md py-1.5 font-mono text-xs font-semibold tabular-nums transition-colors ${
                            draft.xpMultiplier === mult
                              ? 'bg-emerald-700 text-white shadow-xs'
                              : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                          }`}
                        >
                          {mult}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-stone-900 dark:text-stone-100">
                      <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                      <span>Public Matchmaking Lobbies</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          publicLobbiesEnabled: !p.publicLobbiesEnabled,
                        }))
                      }
                      className={`w-full rounded-lg px-3 py-2 text-xs font-semibold text-left flex items-center justify-between transition-colors ${
                        draft.publicLobbiesEnabled
                          ? 'border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                          : 'border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      <span>
                        {draft.publicLobbiesEnabled
                          ? 'Open Lobbies Allowed'
                          : 'Public Lobbies Paused (Invite Links Only)'}
                      </span>
                      <span className="font-mono">{draft.publicLobbiesEnabled ? 'ON' : 'PAUSED'}</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-stone-900 dark:text-stone-100">
                      <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      <span>Online Guest Accounts</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          guestPlayEnabled: !p.guestPlayEnabled,
                        }))
                      }
                      className={`w-full rounded-lg px-3 py-2 text-xs font-semibold text-left flex items-center justify-between transition-colors ${
                        draft.guestPlayEnabled
                          ? 'border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                          : 'border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      <span>
                        {draft.guestPlayEnabled
                          ? 'Guest Online Play Enabled'
                          : 'Google Sign-In Required Online'}
                      </span>
                      <span className="font-mono">{draft.guestPlayEnabled ? 'OPEN' : 'GOOGLE'}</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-stone-900 dark:text-stone-100">
                      <span>Global Theme Override</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                      {(
                        [
                          { id: 'user', label: 'User' },
                          { id: 'dark', label: 'Dark' },
                          { id: 'light', label: 'Light' },
                        ] as { id: AdminForceTheme; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, forceTheme: opt.id }))}
                          className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                            draft.forceTheme === opt.id
                              ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                              : 'text-stone-600 dark:text-stone-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Hub Hero Spotlight Control */}
                <section className="space-y-2.5 pb-5 border-b border-stone-200/70 dark:border-stone-800/70">
                  <div>
                    <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      Hub Hero Spotlight Game
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Choose which game leads the hero card when visitors arrive on the SquareEight Arcade hub.
                    </p>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                    {(
                      [
                        { id: 'default', label: 'Default' },
                        { id: 'drift', label: 'Apex GT' },
                        { id: 'chess', label: 'Chess' },
                        { id: 'ski', label: 'Cork7 Ski' },
                        { id: 'pool', label: 'Pool 2.0' },
                        { id: 'heist', label: 'Heist' },
                      ] as { id: AdminFeaturedGame; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, featuredGame: opt.id }))}
                        className={`rounded-md py-1.5 px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          draft.featuredGame === opt.id
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Maintenance Mode */}
                <section className="space-y-3 pb-5 border-b border-stone-200/70 dark:border-stone-800/70">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                      <div>
                        <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                          Global Maintenance Lock
                        </h3>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Shows a maintenance screen to players across all domains (admins bypass).
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({ ...p, maintenanceMode: !p.maintenanceMode }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        draft.maintenanceMode
                          ? 'bg-rose-600 text-white'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {draft.maintenanceMode ? 'Locked' : 'Online'}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={draft.maintenanceMessage}
                    maxLength={220}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))
                    }
                    placeholder="Message displayed to visitors during maintenance..."
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </section>

                {/* Per-Game Enable / Disable Switches */}
                <section className="space-y-2.5">
                  <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                    Game Availability Across All Sites
                  </h3>
                  <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                    {ADMIN_CONTROLLED_GAMES.map((game) => {
                      const disabled = draft.disabledGames.includes(game.id);
                      return (
                        <div
                          key={game.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-stone-50/40 dark:bg-stone-900/30"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                              {game.label}
                            </div>
                            <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                              {game.subtitle}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleGameDisabled(game.id)}
                            className={`rounded-lg px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              disabled
                                ? 'bg-rose-600 text-white'
                                : 'bg-emerald-700 text-white'
                            }`}
                          >
                            {disabled ? 'Disabled' : 'Live'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Save Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-200/80 dark:border-stone-800/80">
                  <button
                    type="button"
                    disabled={saveBusy}
                    onClick={() => void handleApplyQuickPreset('reset')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 px-3.5 py-2 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset Defaults</span>
                  </button>

                  <button
                    type="button"
                    disabled={saveBusy || !isDirty}
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-45 transition-colors whitespace-nowrap"
                  >
                    {saveBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isDirty ? 'Publish Live Across All Sites' : 'Published & Up to Date'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Live Online Users Tracker */}
            {activeTab === 'presence' && (
              <div className="p-6 space-y-4 max-h-[68vh] overflow-y-auto">
                {!adminStatus.isOwner ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-4 text-xs text-stone-600 dark:text-stone-300">
                    Live user presence listing is restricted to the primary owner account (<span className="font-mono">{ADMIN_OWNER_EMAIL}</span>).
                  </div>
                ) : (
                  <>
                    {/* Active Host Breakdown & Stale Cleanup */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-300 tabular-nums">
                        <span>
                          <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                            {onlineNowRecords.length}
                          </strong>{' '}
                          online now
                        </span>
                        <span aria-hidden="true" className="text-stone-400">·</span>
                        <span>
                          <strong className="font-mono">{presenceList.length}</strong> recent records
                        </span>
                        {hostBreakdown.length > 0 && (
                          <>
                            <span aria-hidden="true" className="text-stone-400">·</span>
                            <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                              {hostBreakdown.map(([h, count]) => `${h} (${count})`).join(' · ')}
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={presenceBusyId === 'prune'}
                        onClick={() => void handlePruneStalePresence()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Prune Stale</span>
                      </button>
                    </div>

                    {/* Search + Active Game Filter */}
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={presenceSearch}
                          onChange={(e) => setPresenceSearch(e.target.value)}
                          placeholder="Search player name, site host, or UID..."
                          className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 pl-8 pr-3 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                        />
                      </div>

                      <div className="inline-flex items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1 overflow-x-auto">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'hub', label: 'Hub' },
                            { id: 'chess', label: 'Chess' },
                            { id: 'drift', label: 'Apex GT' },
                            { id: 'ski', label: 'Ski' },
                            { id: 'pool', label: 'Pool' },
                            { id: 'heist', label: 'Heist' },
                          ] as { id: 'all' | AdminActiveArea; label: string }[]
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setPresenceAreaFilter(f.id)}
                            className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              presenceAreaFilter === f.id
                                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                                : 'text-stone-600 dark:text-stone-400'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {presenceList.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 py-8 text-center text-xs text-stone-500 dark:text-stone-400">
                        No active player heartbeats yet. Connected sessions appear automatically within a few seconds.
                      </div>
                    ) : filteredPresence.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 py-8 text-center text-xs text-stone-500 dark:text-stone-400">
                        No players match your current filter.
                      </div>
                    ) : (
                      <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                        {filteredPresence.map((rec) => {
                          const isOnline =
                            rec.lastSeenAtMs > 0 && nowMs - rec.lastSeenAtMs <= ONLINE_WINDOW_MS;
                          const isSelf = user?.uid === rec.uid;
                          const busy = presenceBusyId === rec.uid;
                          return (
                            <div
                              key={rec.uid}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-stone-900 dark:text-stone-100">
                                    {rec.nickname}
                                  </span>
                                  {isSelf && (
                                    <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                      (You)
                                    </span>
                                  )}
                                  <span aria-hidden="true" className="text-stone-400">·</span>
                                  <span className="font-mono text-[11px] font-medium text-stone-700 dark:text-stone-300">
                                    {AREA_LABELS[rec.activeGame]}
                                  </span>
                                  <span aria-hidden="true" className="text-stone-400">·</span>
                                  <span
                                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                                      isOnline
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-stone-400 dark:text-stone-500'
                                    }`}
                                  >
                                    {isOnline ? 'Online' : 'Idle'} · {formatRelativeSeconds(rec.lastSeenAtMs, nowMs)}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                                  <span className="inline-flex items-center gap-1 font-mono">
                                    {rec.userAgentKind === 'mobile' ? (
                                      <Smartphone className="w-3 h-3" aria-hidden="true" />
                                    ) : (
                                      <Laptop className="w-3 h-3" aria-hidden="true" />
                                    )}
                                    <span>{rec.host}</span>
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="uppercase font-mono text-[10px]">
                                    {rec.accountType}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-[10px] truncate max-w-[160px]">
                                    {rec.uid}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyUid(rec.uid)}
                                  className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                                >
                                  {copiedUid === rec.uid ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  <span>{copiedUid === rec.uid ? 'Copied' : 'UID'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleRemovePresence(rec.uid)}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-900 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Remove</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Tab 3: Live Room Moderator */}
            {activeTab === 'rooms' && (
              <div className="p-6 space-y-4 max-h-[68vh] overflow-y-auto">
                {!adminStatus.isOwner ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-4 text-xs text-stone-600 dark:text-stone-300">
                    Full room directory listing is restricted to the primary owner account (<span className="font-mono">{ADMIN_OWNER_EMAIL}</span>).
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                        {(
                          [
                            { id: 'all', label: `All (${chessRooms.length + poolRooms.length + driftRooms.length})` },
                            { id: 'chess', label: `Chess (${chessRooms.length})` },
                            { id: 'pool', label: `Pool (${poolRooms.length})` },
                            { id: 'drift', label: `Apex GT (${driftRooms.length})` },
                          ] as { id: 'all' | AdminRoomGameType; label: string }[]
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setRoomFilter(f.id)}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                              roomFilter === f.id
                                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                                : 'text-stone-600 dark:text-stone-400'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={roomBusyId === 'cleanup'}
                        onClick={() => void handleCleanupFinished()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Clean Finished</span>
                      </button>
                    </div>

                    {allRooms.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 py-8 text-center text-xs text-stone-500 dark:text-stone-400">
                        No active or recent multiplayer rooms found.
                      </div>
                    ) : (
                      <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                        {allRooms.map((room) => {
                          const key = `${room.gameType}-${room.id}`;
                          const busy = roomBusyId === key;
                          const canAbort = room.status === 'open' || room.status === 'active';
                          return (
                            <div
                              key={key}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                                    {room.id}
                                  </span>
                                  <span className="uppercase font-mono text-[10px] font-semibold text-stone-500 dark:text-stone-400">
                                    {room.gameType}
                                  </span>
                                  <span aria-hidden="true" className="text-stone-400">·</span>
                                  <span
                                    className={`font-mono text-[11px] font-semibold ${
                                      room.status === 'active'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : room.status === 'open'
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-stone-500 dark:text-stone-400'
                                    }`}
                                  >
                                    {room.status} ({room.visibility})
                                  </span>
                                </div>
                                <div className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                                  {room.hostName} vs {room.guestName || 'Waiting…'} · {room.detail}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {canAbort && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleAbortRoom(room)}
                                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-40"
                                  >
                                    <Ban className="w-3 h-3" />
                                    <span>Abort</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteRoom(room)}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-900 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Tab 4: Cross-Site Sync & Moderators */}
            {activeTab === 'access' && (
              <div className="p-6 space-y-6 max-h-[68vh] overflow-y-auto text-xs">
                <section className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/50 p-4 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-stone-900 dark:text-stone-100">
                    <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <span>Shared Cross-Site Backend</span>
                  </div>
                  <p className="text-stone-600 dark:text-stone-300 leading-relaxed">
                    Every deployment using this Firebase config—including <span className="font-mono">squareeight.runs-on.dev</span>, preview mirrors, and localhost—reads <span className="font-mono">arcadeConfig/global</span> and writes live sessions to <span className="font-mono">onlinePresence</span> in real time. To ensure Google Admin sign-in works on a new domain, verify that domain is listed in Firebase Authentication → Settings → Authorized domains.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono text-[11px] text-stone-600 dark:text-stone-400">
                    <div className="truncate">Project: {firebaseConfig.projectId}</div>
                    <div className="truncate">Host: {currentHost}</div>
                  </div>
                </section>

                {adminStatus.isOwner && (
                  <section className="space-y-3">
                    <div>
                      <h3 className="font-bold text-stone-900 dark:text-stone-100">
                        Delegated Moderators
                      </h3>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Primary Owner: <span className="font-mono">{ADMIN_OWNER_EMAIL}</span>. Add additional verified Google UIDs here to edit site controls.
                      </p>
                    </div>

                    <form onSubmit={(e) => void handleAddMod(e)} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                      <input
                        type="text"
                        value={newModUid}
                        onChange={(e) => setNewModUid(e.target.value)}
                        placeholder="Firebase UID"
                        className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 font-mono text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                      />
                      <input
                        type="email"
                        value={newModEmail}
                        onChange={(e) => setNewModEmail(e.target.value)}
                        placeholder="Verified Google email"
                        className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                      />
                      <button
                        type="submit"
                        disabled={modBusy || !newModUid.trim() || !newModEmail.trim()}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-45 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </form>

                    <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                      {adminMembers.length === 0 ? (
                        <div className="px-4 py-4 text-center text-[11px] text-stone-500 dark:text-stone-400">
                          Only the primary owner currently has admin access.
                        </div>
                      ) : (
                        adminMembers.map((m) => (
                          <div
                            key={m.uid}
                            className="flex items-center justify-between gap-3 px-4 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                {m.email}
                              </div>
                              <div className="font-mono text-[10px] text-stone-500 dark:text-stone-400 truncate">
                                {m.uid} · {m.role}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={modBusy}
                              onClick={() => void handleRemoveMod(m.uid)}
                              className="rounded-md border border-rose-200 dark:border-rose-900 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              Revoke
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
