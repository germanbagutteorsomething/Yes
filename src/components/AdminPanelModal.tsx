import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  Flag,
  Gift,
  Globe,
  Inbox,
  Laptop,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  Smartphone,
  Snowflake,
  Sparkles,
  Trash2,
  Trophy,
  Skull,
  UserCheck,
  UserMinus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { DRIFT_TRACKS } from '../data/driftTracks';
import { SKI_MAPS } from '../data/skiMaps';
import { firebaseConfig } from '../firebase';
import { useStaffBadges } from '../hooks/useStaffBadges';
import { StaffBadge, getStaffRowClasses } from './StaffBadge';
import { Chess, type Square } from 'chess.js';
import {
  ADMIN_OWNER_EMAIL,
  EMPTY_ADMIN_PERMISSIONS,
  adminAbortRoom,
  adminBanUser,
  adminCleanupFinishedRooms,
  adminDeleteFeedbackReport,
  adminDeleteLiveArcadeSession,
  adminDeletePlayerAlert,
  adminDeletePmThread,
  adminDeleteRoom,
  adminDeleteSingleplayerMatch,
  adminFetchRoomPreview,
  adminPruneStalePresence,
  adminRemoveFromLeaderboard,
  adminRemoveGuestAndPlayerEntries,
  adminRemovePresence,
  isGuestOrPlayerNickname,
  adminResetAllPlayersXp,
  adminResetPlayerXp,
  adminResetUserNickname,
  adminSendPlayerAlert,
  adminSetPmStatus,
  adminStartOrOpenPm,
  adminUnbanUser,
  adminUpdateReportStatus,
  cancelUpdateMode,
  canUserAccessJumpscares,
  deleteAdminRole,
  isBanActive,
  markAdminPmRead,
  removeAdminModerator,
  saveAdminMember,
  saveAdminRole,
  saveGlobalArcadeConfig,
  sendAdminPmMessage,
  subscribeToAdminAuditLogs,
  subscribeToAdminChessRooms,
  subscribeToAdminDriftRooms,
  subscribeToAdminLiveArcadeSessions,
  subscribeToAdminMembers,
  subscribeToAdminPmMessages,
  subscribeToAdminPms,
  subscribeToAdminPoolRooms,
  subscribeToAdminRoles,
  subscribeToAdminSingleplayerGames,
  subscribeToAdminSketchRooms,
  subscribeToBannedUsersAdmin,
  subscribeToFeedbackReportsAdmin,
  subscribeToLiveArcadeSession,
  subscribeToOnlinePresence,
  subscribeToPlayerAlertsAdmin,
  subscribeToSingleplayerGameMatch,
  type AdminUserStatus,
  type SingleplayerMatchRecord,
  triggerUpdateMode,
} from '../engine/adminService';
import {
  applyManualStatsToLocalStorage,
  fetchAllLeaderboardEntriesForModeration,
  isHiddenLeaderboardNickname,
  type LeaderboardEntry,
} from '../engine/leaderboardService';
import {
  isDefaultNickname,
  loadLocalSavedNickname,
} from '../engine/onlineChessService';
import {
  fetchDrawerSecret,
  subscribeToSketchMessages,
  subscribeToSketchPlayers,
  subscribeToSketchRoom,
  subscribeToSketchStrokes,
} from '../engine/onlineSketchService';
import {
  ADMIN_CONTROLLED_GAMES,
  ADMIN_PERMISSION_DEFINITIONS,
  ADMIN_ROLE_PRESETS,
  DEFAULT_ARCADE_CONFIG,
  DEFAULT_MODERATOR_PERMISSIONS,
  DEFAULT_UPDATE_MESSAGE,
  OWNER_FULL_PERMISSIONS,
  type AdminActiveArea,
  type AdminAuditLogRecord,
  type AdminBannerTone,
  type AdminChatMessageRecord,
  type AdminChatThreadRecord,
  type AdminControlledGameId,
  type AdminFeaturedGame,
  type AdminForceTheme,
  type AdminMemberRecord,
  type AdminPermissionKey,
  type AdminPermissionsMap,
  type AdminRoleColor,
  type AdminRoleRecord,
  type AdminRoomGameType,
  type AdminRoomPreviewData,
  type AdminRoomSummary,
  type ArcadeGlobalConfig,
  type BannedUserRecord,
  type FeedbackReportRecord,
  type FeedbackReportStatus,
  type LiveArcadeSessionRecord,
  type OnlinePresenceRecord,
  type PlayerAlertRecord,
} from '../types/admin';
import type { DailyChallengeMetric } from '../types/arcade';
import { GAME_VARIANTS } from '../types/chess';
import type {
  SketchDrawerSecret,
  SketchMessage,
  SketchPlayer,
  SketchRoom,
  SketchStroke,
} from '../types/sketch';
import {
  PRANK_EFFECTS,
  getPrankEffectDef,
  parsePrankEffectFromAlert,
  type ActivePrankPayload,
  type PrankEffectId,
} from '../types/prankFx';
import { AdminEditStatsModal } from './AdminEditStatsModal';
import { AdminLiveSpectatorView } from './AdminLiveSpectatorView';
import { AdminSendPrankModal } from './AdminSendPrankModal';
import { ChessBoard } from './ChessBoard';
import { SketchCanvasBoard } from './SketchCanvasBoard';

interface AdminPanelModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  playerNickname?: string;
  adminStatus: AdminUserStatus;
  globalConfig: ArcadeGlobalConfig;
  updateRemainingSeconds: number | null;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onResetLocalXp?: (alsoResetUnlocks: boolean) => void;
  onTriggerJumpscare?: () => void;
  onTriggerPrank?: (payload: ActivePrankPayload) => void;
}

type AdminTab =
  | 'controls'
  | 'presence'
  | 'rooms'
  | 'inbox'
  | 'pms'
  | 'audit'
  | 'access'
  | 'singleplayer';

const ROLE_COLOR_CLASSES: Record<
  AdminRoleColor,
  { badge: string; dot: string; ring: string; label: string }
> = {
  emerald: {
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-500',
    ring: 'ring-emerald-500',
    label: 'Emerald',
  },
  sky: {
    badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    dot: 'bg-sky-500',
    ring: 'ring-sky-500',
    label: 'Sky',
  },
  amber: {
    badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    dot: 'bg-amber-500',
    ring: 'ring-amber-500',
    label: 'Amber',
  },
  violet: {
    badge: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
    dot: 'bg-violet-500',
    ring: 'ring-violet-500',
    label: 'Violet',
  },
  rose: {
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    dot: 'bg-rose-500',
    ring: 'ring-rose-500',
    label: 'Rose',
  },
  stone: {
    badge: 'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30',
    dot: 'bg-stone-500',
    ring: 'ring-stone-500',
    label: 'Stone',
  },
};

const PERMISSION_CATEGORIES = [
  'Site & Economy',
  'Players & Moderation',
  'Games & Rooms',
  'Support & Logs',
] as const;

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
  brawl: 'Skybound Brawl',
  striker: 'Striker 3D',
  referee: 'Referee Sim',
  sketch: 'SketchRush Online',
  hookshot: 'Hookshot Courier',
  autobahn: 'Autobahn Sim',
  batcave: 'Bat Cave',
  blockblast: 'Block Blast',
  brickblitz: 'Brick Blitz',
  dinorunner: 'Dino Runner',
  casino: 'Grand Salon Casino',
  pixelpfad: "Pixelpfad (Jump'n'Run)",
  metrodash: 'Metro Dash 3D',
  crownclash: 'Crown Clash 3D',
};

const QUEST_METRICS_BY_GAME: Record<
  AdminControlledGameId,
  { id: DailyChallengeMetric; label: string }[]
> = {
  chess: [
    { id: 'chessWins', label: 'Chess Wins' },
    { id: 'puzzlesSolved', label: 'Chess Puzzles Solved' },
  ],
  drift: [
    { id: 'driftRaces', label: 'Apex GT Races Finished' },
    { id: 'driftBestScore', label: 'Apex GT Single-Run Score' },
  ],
  ski: [
    { id: 'skiRuns', label: 'Cork7 Ski Runs' },
    { id: 'skiBestScore', label: 'Cork7 Single-Run Score' },
  ],
  pool: [
    { id: 'poolWins', label: 'Pool 2.0 Wins' },
    { id: 'poolBallsPotted', label: 'Pool Object Balls Potted' },
  ],
  heist: [
    { id: 'heistRuns', label: 'Metro Heist Runs' },
    { id: 'heistBestScore', label: 'Metro Heist Single-Run Score' },
  ],
  brawl: [
    { id: 'brawlWins', label: 'Skybound Brawl Wins' },
    { id: 'brawlKos', label: 'Skybound Brawl KOs' },
  ],
  striker: [
    { id: 'strikerGoals', label: 'Striker 3D Goals Scored' },
    { id: 'strikerWins', label: 'Striker 3D Penalty Duel Wins' },
  ],
  referee: [
    { id: 'refereeAccurateCalls', label: 'Referee Sim Accurate Calls' },
    { id: 'refereeMatches', label: 'Referee Sim Matches Officiated' },
  ],
  sketch: [
    { id: 'sketchGuesses', label: 'SketchRush Words Guessed' },
    { id: 'sketchWins', label: 'SketchRush Party Wins' },
  ],
  hookshot: [
    { id: 'hookshotDeliveries', label: 'Hookshot Rooftop Deliveries' },
    { id: 'hookshotMedals', label: 'Hookshot Medals Earned' },
  ],
  autobahn: [
    { id: 'autobahnKm', label: 'Autobahn Kilometers Driven' },
    { id: 'autobahnQuests', label: 'Autobahn Side Quests Completed' },
  ],
  batcave: [
    { id: 'batcaveRuns', label: 'Bat Cave Flights Completed' },
    { id: 'batcaveBestScore', label: 'Bat Cave Single-Run Score' },
  ],
  blockblast: [
    { id: 'blockblastLines', label: 'Block Blast Lines Cleared' },
    { id: 'blockblastBestScore', label: 'Block Blast Single-Run Score' },
  ],
  brickblitz: [
    { id: 'brickblitzBricks', label: 'Brick Blitz Bricks Broken' },
    { id: 'brickblitzBestScore', label: 'Brick Blitz Single-Run Score' },
  ],
  dinorunner: [
    { id: 'dinorunnerRuns', label: 'Dino Runner Runs Completed' },
    { id: 'dinorunnerBestScore', label: 'Dino Runner Single-Run Score' },
  ],
  casino: [
    { id: 'casinoRounds', label: 'Grand Salon Casino Rounds Played' },
    { id: 'casinoBestWin', label: 'Grand Salon Best Single Win (€)' },
  ],
  pixelpfad: [
    { id: 'dinorunnerRuns', label: 'Pixelpfad Runs Completed' },
    { id: 'dinorunnerBestScore', label: 'Pixelpfad Best Score' },
  ],
  metrodash: [
    { id: 'dinorunnerRuns', label: 'Metro Dash Runs Completed' },
    { id: 'dinorunnerBestScore', label: 'Metro Dash Best Score' },
  ],
  crownclash: [
    { id: 'chessWins', label: 'Crown Clash Wins' },
    { id: 'puzzlesSolved', label: 'Crown Clash Trophies' },
  ],
};

function formatRelativeSeconds(tsMs: number, nowMs: number): string {
  if (!tsMs) return 'Syncing…';
  const diffSec = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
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
  playerNickname,
  adminStatus,
  globalConfig,
  updateRemainingSeconds,
  onSignInGoogle,
  onSignOut,
  onResetLocalXp,
  onTriggerJumpscare,
  onTriggerPrank,
}) => {
  const staffBadges = useStaffBadges(user, adminStatus);
  const [activeTab, setActiveTab] = useState<AdminTab>('controls');
  const [draft, setDraft] = useState<ArcadeGlobalConfig>(globalConfig);
  const [blockedWordsInput, setBlockedWordsInput] = useState(
    globalConfig.blockedWords.join(', ')
  );
  const [authBusy, setAuthBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [gameToggleBusyId, setGameToggleBusyId] = useState<AdminControlledGameId | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Arcade XP & Unlock Reset State
  const [alsoResetUnlocks, setAlsoResetUnlocks] = useState(false);
  const [xpResetBusy, setXpResetBusy] = useState(false);
  const [confirmGlobalReset, setConfirmGlobalReset] = useState(false);
  const [directResetUid, setDirectResetUid] = useState('');

  // Online Users, Bans & Leaderboard Moderation
  const [presenceList, setPresenceList] = useState<OnlinePresenceRecord[]>([]);
  const [presenceSearch, setPresenceSearch] = useState('');
  const [presenceAreaFilter, setPresenceAreaFilter] = useState<'all' | AdminActiveArea>('all');
  const [presenceBusyId, setPresenceBusyId] = useState<string | null>(null);
  const [bansList, setBansList] = useState<BannedUserRecord[]>([]);
  const [banTargetUid, setBanTargetUid] = useState<string | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banHours, setBanHours] = useState<number>(24);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardLoaded, setLeaderboardLoaded] = useState(false);
  const [leaderboardSearch, setLeaderboardSearch] = useState('');
  const [directRemoveLbUid, setDirectRemoveLbUid] = useState('');
  const [confirmRemoveLbUid, setConfirmRemoveLbUid] = useState<string | null>(null);
  const [removingLbUid, setRemovingLbUid] = useState<string | null>(null);
  const [confirmPurgeGuests, setConfirmPurgeGuests] = useState(false);
  const [purgingGuests, setPurgingGuests] = useState(false);
  const [editStatsTarget, setEditStatsTarget] = useState<{
    uid: string;
    nickname?: string;
    entry?: LeaderboardEntry | null;
  } | null>(null);

  // Direct Alerts & Broadcast Alerts
  const [alertsList, setAlertsList] = useState<PlayerAlertRecord[]>([]);
  const [alertTargetUid, setAlertTargetUid] = useState('');
  const [alertTargetGame, setAlertTargetGame] = useState<'all' | AdminActiveArea>('all');
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMessage, setAlertMessage] = useState('');
  const [alertTone, setAlertTone] = useState<'info' | 'warning'>('info');
  const [alertBusy, setAlertBusy] = useState(false);
  const [prankTarget, setPrankTarget] = useState<{
    uid?: string;
    nickname?: string;
    effectId?: PrankEffectId;
  } | null>(null);

  // Live Rooms & Match Preview
  const [chessRooms, setChessRooms] = useState<AdminRoomSummary[]>([]);
  const [poolRooms, setPoolRooms] = useState<AdminRoomSummary[]>([]);
  const [driftRooms, setDriftRooms] = useState<AdminRoomSummary[]>([]);
  const [sketchRooms, setSketchRooms] = useState<AdminRoomSummary[]>([]);
  const [roomFilter, setRoomFilter] = useState<'all' | AdminRoomGameType>('all');
  const [roomBusyId, setRoomBusyId] = useState<string | null>(null);
  const [inspectedRoom, setInspectedRoom] = useState<AdminRoomPreviewData | null>(null);
  const [inspectLoadingKey, setInspectLoadingKey] = useState<string | null>(null);
  const [liveSketchRoom, setLiveSketchRoom] = useState<SketchRoom | null>(null);
  const [liveSketchPlayers, setLiveSketchPlayers] = useState<SketchPlayer[]>([]);
  const [liveSketchStrokes, setLiveSketchStrokes] = useState<SketchStroke[]>([]);
  const [liveSketchMessages, setLiveSketchMessages] = useState<SketchMessage[]>([]);
  const [liveSketchSecret, setLiveSketchSecret] = useState<SketchDrawerSecret | null>(null);

  // Inbox Reports
  const [reportsList, setReportsList] = useState<FeedbackReportRecord[]>([]);
  const [reportFilter, setReportFilter] = useState<'all' | FeedbackReportStatus>('open');
  const [reportBusyId, setReportBusyId] = useState<string | null>(null);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [auditSearch, setAuditSearch] = useState('');

  // Roles, Moderators Access & Custom Permissions
  const [adminRoles, setAdminRoles] = useState<AdminRoleRecord[]>([]);
  const [roleEditorOpen, setRoleEditorOpen] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleNameInput, setRoleNameInput] = useState('');
  const [roleDescInput, setRoleDescInput] = useState('');
  const [roleColorInput, setRoleColorInput] = useState<AdminRoleColor>('emerald');
  const [rolePermsDraft, setRolePermsDraft] = useState<AdminPermissionsMap>({
    ...DEFAULT_MODERATOR_PERMISSIONS,
  });
  const [roleBusy, setRoleBusy] = useState(false);

  const [adminMembers, setAdminMembers] = useState<AdminMemberRecord[]>([]);
  const [newModUid, setNewModUid] = useState('');
  const [newModEmail, setNewModEmail] = useState('');
  const [newModRoleId, setNewModRoleId] = useState<string>('custom');
  const [newModPermsDraft, setNewModPermsDraft] = useState<AdminPermissionsMap>({
    ...DEFAULT_MODERATOR_PERMISSIONS,
  });
  const [editingMemberUid, setEditingMemberUid] = useState<string | null>(null);
  const [editMemberRoleId, setEditMemberRoleId] = useState<string>('custom');
  const [editMemberPermsDraft, setEditMemberPermsDraft] = useState<AdminPermissionsMap>({
    ...DEFAULT_MODERATOR_PERMISSIONS,
  });
  const [modBusy, setModBusy] = useState(false);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  // Singleplayer & Bot Live Games (Chess + Arcade)
  const [singleplayerMatches, setSingleplayerMatches] = useState<SingleplayerMatchRecord[]>([]);
  const [singleplayerFilterMode, setSingleplayerFilterMode] = useState<string>('all');
  const [inspectingMatch, setInspectingMatch] = useState<SingleplayerMatchRecord | null>(null);
  const [liveChessPlyView, setLiveChessPlyView] = useState<number | null>(null);
  const [matchBusyId, setMatchBusyId] = useState<string | null>(null);
  const [liveArcadeSessions, setLiveArcadeSessions] = useState<LiveArcadeSessionRecord[]>([]);
  const [liveGameFilter, setLiveGameFilter] = useState<'all' | AdminControlledGameId>('all');
  const [spectatingArcadeSession, setSpectatingArcadeSession] =
    useState<LiveArcadeSessionRecord | null>(null);

  // Admin Private Messages (1-on-1 direct chats)
  const [pmThreads, setPmThreads] = useState<AdminChatThreadRecord[]>([]);
  const [selectedPmChatId, setSelectedPmChatId] = useState<string | null>(null);
  const [pmMessages, setPmMessages] = useState<AdminChatMessageRecord[]>([]);
  const [pmReplyDraft, setPmReplyDraft] = useState('');
  const [pmStartUid, setPmStartUid] = useState('');
  const [pmStartName, setPmStartName] = useState('');
  const [pmStartInitialMsg, setPmStartInitialMsg] = useState('');
  const [pmBusy, setPmBusy] = useState(false);

  const perms: AdminPermissionsMap = useMemo(
    () =>
      adminStatus.isOwner
        ? OWNER_FULL_PERMISSIONS
        : adminStatus.permissions ?? EMPTY_ADMIN_PERMISSIONS,
    [adminStatus.isOwner, adminStatus.permissions]
  );

  const canViewAnyControls =
    perms.manageSiteControls || perms.manageXpResets || perms.sendAlerts;
  const canUseJumpscares = canUserAccessJumpscares(user);

  const tabAllowedMap: Record<AdminTab, boolean> = useMemo(
    () => ({
      controls: canViewAnyControls,
      presence: perms.viewOnlineUsers || perms.moderateUsers,
      rooms: perms.manageLiveRooms,
      inbox: perms.manageInbox,
      pms: perms.managePms,
      audit: perms.viewAuditLog,
      access: true,
      singleplayer: perms.spectateSolo,
    }),
    [canViewAnyControls, perms]
  );

  // Auto-switch away from restricted tabs when opening the modal as a delegated admin
  useEffect(() => {
    if (!open || !adminStatus.isAdmin) return;
    if (tabAllowedMap[activeTab]) return;
    const order: AdminTab[] = [
      'controls',
      'presence',
      'rooms',
      'inbox',
      'pms',
      'singleplayer',
      'audit',
      'access',
    ];
    const firstAllowed = order.find((t) => tabAllowedMap[t]) ?? 'access';
    setActiveTab(firstAllowed);
  }, [activeTab, adminStatus.isAdmin, open, tabAllowedMap]);

  useEffect(() => {
    if (!open || !adminStatus.isAdmin || !perms.spectateSolo) {
      setSingleplayerMatches([]);
      setLiveArcadeSessions([]);
      return;
    }
    const unsubChessSolo = subscribeToAdminSingleplayerGames(setSingleplayerMatches, () => {});
    const unsubArcadeLive = subscribeToAdminLiveArcadeSessions(setLiveArcadeSessions, () => {});
    return () => {
      unsubChessSolo();
      unsubArcadeLive();
    };
  }, [adminStatus.isAdmin, open, perms.spectateSolo]);

  // Real-time document subscription while spectating an open Chess match
  const inspectingMatchId = inspectingMatch?.id ?? null;
  useEffect(() => {
    if (!open || !adminStatus.isAdmin || !perms.spectateSolo || !inspectingMatchId) return;
    return subscribeToSingleplayerGameMatch(
      inspectingMatchId,
      (updated) => {
        if (updated) setInspectingMatch(updated);
      },
      () => {}
    );
  }, [adminStatus.isAdmin, inspectingMatchId, open, perms.spectateSolo]);

  // Real-time document subscription while spectating an open Arcade singleplayer/bot session
  const spectatingArcadeId = spectatingArcadeSession?.id ?? null;
  useEffect(() => {
    if (!open || !adminStatus.isAdmin || !perms.spectateSolo || !spectatingArcadeId) return;
    return subscribeToLiveArcadeSession(
      spectatingArcadeId,
      (updated) => {
        if (updated) setSpectatingArcadeSession(updated);
      },
      () => {}
    );
  }, [adminStatus.isAdmin, open, perms.spectateSolo, spectatingArcadeId]);

  const liveChessMatches = useMemo(
    () => singleplayerMatches.filter((m) => m.status === 'live'),
    [singleplayerMatches]
  );

  const completedChessMatches = useMemo(() => {
    const completed = singleplayerMatches.filter((m) => m.status !== 'live');
    if (singleplayerFilterMode === 'all') return completed;
    return completed.filter((m) => m.mode === singleplayerFilterMode);
  }, [singleplayerFilterMode, singleplayerMatches]);

  const activeLiveArcadeSessions = useMemo(
    () => liveArcadeSessions.filter((s) => s.status === 'live'),
    [liveArcadeSessions]
  );

  const recentEndedArcadeSessions = useMemo(
    () => liveArcadeSessions.filter((s) => s.status !== 'live').slice(0, 12),
    [liveArcadeSessions]
  );

  const activeSingleplayerCount = liveChessMatches.length + activeLiveArcadeSessions.length;

  const liveTargetByUid = useMemo(() => {
    const map = new Map<
      string,
      | { type: 'chess'; match: SingleplayerMatchRecord }
      | { type: 'arcade'; session: LiveArcadeSessionRecord }
      | { type: 'room'; room: AdminRoomSummary }
    >();
    for (const s of activeLiveArcadeSessions) {
      if (!s.uid) continue;
      if (s.updatedAtMs > 0 && nowMs - s.updatedAtMs > 180_000) continue;
      if (!map.has(s.uid)) {
        map.set(s.uid, { type: 'arcade', session: s });
      }
    }
    for (const m of liveChessMatches) {
      if (!m.uid) continue;
      const ts = m.updatedAtMs || m.playedAtMs;
      if (ts > 0 && nowMs - ts > 600_000) continue;
      if (!map.has(m.uid)) {
        map.set(m.uid, { type: 'chess', match: m });
      }
    }
    const allOnlineRooms = [...sketchRooms, ...chessRooms, ...poolRooms, ...driftRooms];
    for (const r of allOnlineRooms) {
      if (r.status !== 'open' && r.status !== 'active') continue;
      for (const uid of r.playerUids ?? []) {
        if (!uid || map.has(uid)) continue;
        map.set(uid, { type: 'room', room: r });
      }
    }
    return map;
  }, [
    activeLiveArcadeSessions,
    chessRooms,
    driftRooms,
    liveChessMatches,
    nowMs,
    poolRooms,
    sketchRooms,
  ]);

  const inspectedChessState = useMemo(() => {
    if (!inspectingMatch) return null;
    const baseStart =
      inspectingMatch.startFen ||
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const allMoves = inspectingMatch.moves ?? [];
    const targetPly =
      liveChessPlyView === null
        ? allMoves.length
        : Math.max(0, Math.min(allMoves.length, liveChessPlyView));
    const isAtLiveEdge = targetPly === allMoves.length;

    let displayFen = isAtLiveEdge && inspectingMatch.currentFen ? inspectingMatch.currentFen : baseStart;
    let displayTurn: 'w' | 'b' = inspectingMatch.turn === 'b' ? 'b' : 'w';
    let lastMove: { from: string; to: string; isCapture?: boolean } | null = null;
    let checkedKingSquare: Square | null = null;

    try {
      const replay = new Chess(baseStart);
      for (let i = 0; i < targetPly; i++) {
        const res = replay.move(allMoves[i]);
        if (i === targetPly - 1) {
          lastMove = {
            from: res.from,
            to: res.to,
            isCapture: res.isCapture(),
          };
        }
      }
      displayFen = isAtLiveEdge && inspectingMatch.currentFen ? inspectingMatch.currentFen : replay.fen();
      displayTurn = replay.turn();
      if (replay.isCheck()) {
        const board = replay.board();
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = board[r][c];
            if (p && p.type === 'k' && p.color === displayTurn) {
              checkedKingSquare = p.square;
            }
          }
        }
      }
    } catch {
      // Variant or custom position fallback: parse currentFen directly
      if (inspectingMatch.currentFen) {
        displayFen = inspectingMatch.currentFen;
        try {
          const checkBoard = new Chess(displayFen);
          displayTurn = checkBoard.turn();
          if (checkBoard.isCheck()) {
            const board = checkBoard.board();
            for (let r = 0; r < 8; r++) {
              for (let c = 0; c < 8; c++) {
                const p = board[r][c];
                if (p && p.type === 'k' && p.color === displayTurn) {
                  checkedKingSquare = p.square;
                }
              }
            }
          }
        } catch {
          // ignore invalid FEN
        }
      }
    }

    return {
      fen: displayFen,
      turn: displayTurn,
      lastMove,
      checkedKingSquare,
      targetPly,
      totalPlies: allMoves.length,
      isReviewingHistory: !isAtLiveEdge && allMoves.length > 0,
    };
  }, [inspectingMatch, liveChessPlyView]);

  const handleOpenChessSpectate = (match: SingleplayerMatchRecord) => {
    setLiveChessPlyView(null);
    setInspectingMatch(match);
  };

  const handleDeleteSingleplayerMatch = async (matchId: string) => {
    if (!perms.spectateSolo) return;
    setMatchBusyId(matchId);
    setFeedback(null);
    try {
      await adminDeleteSingleplayerMatch(matchId, user ?? undefined);
      setFeedback({ tone: 'ok', text: `Deleted singleplayer match record ${matchId}.` });
      if (inspectingMatch?.id === matchId) setInspectingMatch(null);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete match record.',
      });
    } finally {
      setMatchBusyId(null);
    }
  };

  const handleDeleteLiveArcadeSession = async (sessionId: string) => {
    if (!perms.spectateSolo) return;
    setMatchBusyId(sessionId);
    setFeedback(null);
    try {
      await adminDeleteLiveArcadeSession(sessionId, user ?? undefined);
      setFeedback({ tone: 'ok', text: `Removed live telemetry session ${sessionId}.` });
      if (spectatingArcadeSession?.id === sessionId) setSpectatingArcadeSession(null);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove live session.',
      });
    } finally {
      setMatchBusyId(null);
    }
  };

  useEffect(() => {
    setDraft(globalConfig);
    setBlockedWordsInput(globalConfig.blockedWords.join(', '));
  }, [globalConfig, open]);

  useEffect(() => {
    if (!open || !adminStatus.isAdmin) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [adminStatus.isAdmin, open]);

  const reportSubError = (label: string) => (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
    console.warn(`[Admin] ${label} listener error:`, msg);
    setFeedback((prev) =>
      prev && prev.tone === 'err'
        ? prev
        : { tone: 'err', text: `Unable to load ${label} from Firestore: ${msg}` }
    );
  };

  // Permission-gated subscriptions: only subscribe to collections allowed by the admin's role
  useEffect(() => {
    if (!open || !adminStatus.isAdmin) return;
    const unsubs: (() => void)[] = [];

    if (perms.viewOnlineUsers) {
      unsubs.push(subscribeToOnlinePresence(setPresenceList, reportSubError('online players')));
    } else {
      setPresenceList([]);
    }

    if (perms.viewOnlineUsers || perms.moderateUsers) {
      unsubs.push(subscribeToBannedUsersAdmin(setBansList, reportSubError('bans')));
    } else {
      setBansList([]);
    }

    if (perms.viewOnlineUsers || perms.sendAlerts) {
      unsubs.push(subscribeToPlayerAlertsAdmin(setAlertsList, reportSubError('player alerts')));
    } else {
      setAlertsList([]);
    }

    if (perms.manageLiveRooms) {
      unsubs.push(subscribeToAdminChessRooms(setChessRooms, reportSubError('chess rooms')));
      unsubs.push(subscribeToAdminPoolRooms(setPoolRooms, reportSubError('pool rooms')));
      unsubs.push(subscribeToAdminDriftRooms(setDriftRooms, reportSubError('drift rooms')));
      unsubs.push(subscribeToAdminSketchRooms(setSketchRooms, reportSubError('SketchRush rooms')));
    } else {
      setChessRooms([]);
      setPoolRooms([]);
      setDriftRooms([]);
      setSketchRooms([]);
    }

    if (perms.manageInbox) {
      unsubs.push(subscribeToFeedbackReportsAdmin(setReportsList, reportSubError('feedback reports')));
    } else {
      setReportsList([]);
    }

    if (perms.managePms) {
      unsubs.push(subscribeToAdminPms(setPmThreads, reportSubError('direct messages')));
    } else {
      setPmThreads([]);
    }

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [
    adminStatus.isAdmin,
    open,
    perms.manageInbox,
    perms.manageLiveRooms,
    perms.managePms,
    perms.moderateUsers,
    perms.sendAlerts,
    perms.viewOnlineUsers,
  ]);

  // Real-time SketchRush room, players, chat & secret word subscriptions when inspecting a SketchRush room
  const inspectedSketchId =
    open && adminStatus.isAdmin && perms.manageLiveRooms && inspectedRoom?.gameType === 'sketch'
      ? inspectedRoom.id
      : null;

  useEffect(() => {
    if (!inspectedSketchId) {
      setLiveSketchRoom(null);
      setLiveSketchPlayers([]);
      setLiveSketchMessages([]);
      setLiveSketchSecret(null);
      return;
    }
    const unsubRoom = subscribeToSketchRoom(inspectedSketchId, setLiveSketchRoom, () => {});
    const unsubPlayers = subscribeToSketchPlayers(inspectedSketchId, setLiveSketchPlayers, () => {});
    const unsubMsgs = subscribeToSketchMessages(inspectedSketchId, setLiveSketchMessages, () => {});
    return () => {
      unsubRoom();
      unsubPlayers();
      unsubMsgs();
    };
  }, [inspectedSketchId]);

  const inspectedSketchTurnSeq = liveSketchRoom?.turnSeq ?? inspectedRoom?.sketch?.turnSeq ?? 0;
  const inspectedSketchPhase = liveSketchRoom?.phase ?? inspectedRoom?.sketch?.phase ?? '';

  useEffect(() => {
    if (!inspectedSketchId || inspectedSketchTurnSeq <= 0) {
      setLiveSketchStrokes([]);
      return;
    }
    return subscribeToSketchStrokes(
      inspectedSketchId,
      inspectedSketchTurnSeq,
      setLiveSketchStrokes,
      () => {}
    );
  }, [inspectedSketchId, inspectedSketchTurnSeq]);

  useEffect(() => {
    if (!inspectedSketchId || inspectedSketchTurnSeq <= 0) {
      setLiveSketchSecret(null);
      return;
    }
    let cancelled = false;
    void fetchDrawerSecret(inspectedSketchId)
      .then((sec) => {
        if (!cancelled) setLiveSketchSecret(sec);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [inspectedSketchId, inspectedSketchPhase, inspectedSketchTurnSeq]);

  useEffect(() => {
    if (!open || !adminStatus.isAdmin || !perms.managePms || activeTab !== 'pms') return;
    if (!selectedPmChatId && pmThreads.length > 0) {
      setSelectedPmChatId(pmThreads[0].id);
    }
  }, [activeTab, adminStatus.isAdmin, open, perms.managePms, pmThreads, selectedPmChatId]);

  useEffect(() => {
    if (
      !open ||
      !adminStatus.isAdmin ||
      !perms.managePms ||
      activeTab !== 'pms' ||
      !selectedPmChatId
    ) {
      setPmMessages([]);
      return;
    }
    return subscribeToAdminPmMessages(selectedPmChatId, setPmMessages, () => {});
  }, [activeTab, adminStatus.isAdmin, open, perms.managePms, selectedPmChatId]);

  const selectedPmThread = useMemo(
    () => pmThreads.find((t) => t.id === selectedPmChatId) ?? null,
    [pmThreads, selectedPmChatId]
  );

  useEffect(() => {
    if (
      !open ||
      !adminStatus.isAdmin ||
      !perms.managePms ||
      activeTab !== 'pms' ||
      !selectedPmThread ||
      selectedPmThread.unreadForAdmin <= 0
    ) {
      return;
    }
    void markAdminPmRead({ chatId: selectedPmThread.id, role: 'admin' });
  }, [activeTab, adminStatus.isAdmin, open, perms.managePms, selectedPmThread, pmMessages.length]);

  useEffect(() => {
    if (!open || !adminStatus.isAdmin || !perms.viewAuditLog || activeTab !== 'audit') return;
    return subscribeToAdminAuditLogs(setAuditLogs, reportSubError('audit logs'));
  }, [activeTab, adminStatus.isAdmin, open, perms.viewAuditLog]);

  useEffect(() => {
    if (!open || !adminStatus.isAdmin || !adminStatus.isOwner || activeTab !== 'access') return;
    const unsubMembers = subscribeToAdminMembers(setAdminMembers, reportSubError('admin roster'));
    const unsubRoles = subscribeToAdminRoles(setAdminRoles, reportSubError('admin roles'));
    return () => {
      unsubMembers();
      unsubRoles();
    };
  }, [activeTab, adminStatus.isAdmin, adminStatus.isOwner, open]);

  const allRooms = useMemo(() => {
    const merged = [...chessRooms, ...poolRooms, ...driftRooms, ...sketchRooms];
    merged.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    if (roomFilter === 'all') return merged;
    return merged.filter((r) => r.gameType === roomFilter);
  }, [chessRooms, driftRooms, poolRooms, roomFilter, sketchRooms]);

  const activeRoomsCount = useMemo(() => {
    return [...chessRooms, ...poolRooms, ...driftRooms, ...sketchRooms].filter(
      (r) => r.status === 'open' || r.status === 'active'
    ).length;
  }, [chessRooms, driftRooms, poolRooms, sketchRooms]);

  const visiblePresenceList = useMemo(
    () => presenceList.filter((rec) => !isHiddenLeaderboardNickname(rec.nickname)),
    [presenceList]
  );

  const onlineNowRecords = useMemo(() => {
    return visiblePresenceList.filter(
      (p) => p.lastSeenAtMs > 0 && nowMs - p.lastSeenAtMs <= ONLINE_WINDOW_MS
    );
  }, [nowMs, visiblePresenceList]);

  const openReportsCount = useMemo(
    () => reportsList.filter((r) => r.status === 'open').length,
    [reportsList]
  );

  const unreadAdminPmsCount = useMemo(
    () => pmThreads.reduce((sum, t) => sum + t.unreadForAdmin, 0),
    [pmThreads]
  );

  const activeBansMap = useMemo(() => {
    const map = new Map<string, BannedUserRecord>();
    for (const b of bansList) {
      if (isBanActive(b, nowMs)) {
        map.set(b.uid, b);
      }
    }
    return map;
  }, [bansList, nowMs]);

  const filteredPresence = useMemo(() => {
    const q = presenceSearch.trim().toLowerCase();
    return visiblePresenceList.filter((rec) => {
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
  }, [presenceAreaFilter, visiblePresenceList, presenceSearch]);

  const filteredLeaderboardEntries = useMemo(() => {
    const q = leaderboardSearch.trim().toLowerCase();
    if (!q) return leaderboardEntries;
    return leaderboardEntries.filter(
      (e) =>
        e.nickname.toLowerCase().includes(q) ||
        e.uid.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q)
    );
  }, [leaderboardEntries, leaderboardSearch]);

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return reportsList;
    return reportsList.filter((r) => r.status === reportFilter);
  }, [reportFilter, reportsList]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.target.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const hostBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of onlineNowRecords) {
      map.set(r.host, (map.get(r.host) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [onlineNowRecords]);

  const parsedBlockedWords = useMemo(
    () =>
      Array.from(
        new Set(
          blockedWordsInput
            .split(',')
            .map((w) => w.trim().toLowerCase().slice(0, 24))
            .filter((w) => w.length >= 2)
        )
      ).slice(0, 30),
    [blockedWordsInput]
  );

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
      draft.multiplayerFrozen !== globalConfig.multiplayerFrozen ||
      draft.featuredChessVariant !== globalConfig.featuredChessVariant ||
      draft.featuredDriftTrackId !== globalConfig.featuredDriftTrackId ||
      draft.featuredSkiMapId !== globalConfig.featuredSkiMapId ||
      draft.bonusQuestEnabled !== globalConfig.bonusQuestEnabled ||
      draft.bonusQuestTitle !== globalConfig.bonusQuestTitle ||
      draft.bonusQuestDescription !== globalConfig.bonusQuestDescription ||
      draft.bonusQuestGame !== globalConfig.bonusQuestGame ||
      draft.bonusQuestMetric !== globalConfig.bonusQuestMetric ||
      draft.bonusQuestTarget !== globalConfig.bonusQuestTarget ||
      draft.bonusQuestRewardXp !== globalConfig.bonusQuestRewardXp ||
      draft.promoActive !== globalConfig.promoActive ||
      draft.promoCode !== globalConfig.promoCode ||
      draft.promoRewardXp !== globalConfig.promoRewardXp ||
      draft.tournamentActive !== globalConfig.tournamentActive ||
      draft.tournamentTitle !== globalConfig.tournamentTitle ||
      draft.tournamentGame !== globalConfig.tournamentGame ||
      draft.tournamentStatus !== globalConfig.tournamentStatus ||
      draft.tournamentPrizeXp !== globalConfig.tournamentPrizeXp ||
      draft.pollActive !== globalConfig.pollActive ||
      draft.pollQuestion !== globalConfig.pollQuestion ||
      draft.pollOptionA !== globalConfig.pollOptionA ||
      draft.pollOptionB !== globalConfig.pollOptionB ||
      draft.pollOptionC !== globalConfig.pollOptionC ||
      JSON.stringify(parsedBlockedWords) !== JSON.stringify(globalConfig.blockedWords) ||
      JSON.stringify([...draft.disabledGames].sort()) !==
        JSON.stringify([...globalConfig.disabledGames].sort())
    );
  }, [draft, globalConfig, parsedBlockedWords]);

  if (!open) return null;

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  const handleToggleGameDisabled = async (gameId: AdminControlledGameId) => {
    if (!user || !adminStatus.isAdmin || !perms.manageSiteControls) return;
    const prevDisabled = draft.disabledGames;
    const exists = prevDisabled.includes(gameId);
    const nextDisabled = exists
      ? prevDisabled.filter((g) => g !== gameId)
      : [...prevDisabled, gameId];
    setDraft((prev) => ({
      ...prev,
      disabledGames: nextDisabled,
    }));
    setGameToggleBusyId(gameId);
    setFeedback(null);
    try {
      const gameLabel = AREA_LABELS[gameId] || gameId;
      await saveGlobalArcadeConfig(
        user,
        {
          ...globalConfig,
          disabledGames: nextDisabled,
        },
        exists ? 'GAME_ONLINE' : 'GAME_OFFLINE',
        exists
          ? `Set ${gameLabel} back online for players`
          : `Set ${gameLabel} offline (hidden from non-admins)`
      );
      setFeedback({
        tone: 'ok',
        text: exists
          ? `${gameLabel} is now Live for all players.`
          : `${gameLabel} is now Offline — completely hidden for non-admins.`,
      });
    } catch (err) {
      setDraft((prev) => ({ ...prev, disabledGames: prevDisabled }));
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to update game availability.',
      });
    } finally {
      setGameToggleBusyId(null);
    }
  };

  const handleSave = async () => {
    if (!user || !adminStatus.isAdmin || !perms.manageSiteControls) return;
    setSaveBusy(true);
    setFeedback(null);
    try {
      await saveGlobalArcadeConfig(user, {
        ...draft,
        blockedWords: parsedBlockedWords,
      });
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

  const handleToggleMultiplayerFreezeImmediate = async () => {
    if (!user || !adminStatus.isAdmin || !perms.manageSiteControls) return;
    setSaveBusy(true);
    setFeedback(null);
    const nextFrozen = !draft.multiplayerFrozen;
    try {
      await saveGlobalArcadeConfig(
        user,
        {
          ...draft,
          blockedWords: parsedBlockedWords,
          multiplayerFrozen: nextFrozen,
        },
        nextFrozen ? 'MP_FREEZE_ON' : 'MP_FREEZE_OFF',
        nextFrozen
          ? 'Activated emergency multiplayer room freeze'
          : 'Lifted emergency multiplayer room freeze'
      );
      setDraft((p) => ({ ...p, multiplayerFrozen: nextFrozen }));
      setFeedback({
        tone: 'ok',
        text: nextFrozen
          ? 'Emergency Multiplayer Freeze ON — new room creation & joining paused across Chess, Pool, Apex GT, and SketchRush.'
          : 'Multiplayer Freeze lifted — online matchmaking resumed.',
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to toggle multiplayer freeze.',
      });
    } finally {
      setSaveBusy(false);
    }
  };

  const handleActivateUpdateMode = async () => {
    if (!user || !adminStatus.isAdmin || !perms.manageSiteControls) return;
    setUpdateBusy(true);
    setFeedback(null);
    try {
      await triggerUpdateMode(
        user,
        { ...draft, blockedWords: parsedBlockedWords },
        draft.updateCountdownSeconds || 60,
        draft.updateMessage || DEFAULT_UPDATE_MESSAGE
      );
      setFeedback({
        tone: 'ok',
        text: `Update countdown started (${draft.updateCountdownSeconds}s). Connected browsers will auto-refresh at 0:00.`,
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
    if (!user || !adminStatus.isAdmin || !perms.manageSiteControls) return;
    setUpdateBusy(true);
    setFeedback(null);
    try {
      await cancelUpdateMode(user, { ...draft, blockedWords: parsedBlockedWords });
      setFeedback({ tone: 'ok', text: 'Update countdown cancelled.' });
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
    if (!user || !adminStatus.isAdmin || !perms.manageSiteControls) return;
    setSaveBusy(true);
    setFeedback(null);
    try {
      let next: ArcadeGlobalConfig;
      let msg: string;
      if (preset === 'xp2') {
        next = {
          ...draft,
          blockedWords: parsedBlockedWords,
          xpMultiplier: 2,
          bannerEnabled: true,
          bannerTone: 'event',
          bannerTitle: '2x XP Event Live',
          bannerMessage: 'Double Arcade XP is active across all SquareEight games.',
        };
        msg = 'Activated 2x XP Weekend preset live.';
      } else if (preset === 'invite-only') {
        next = {
          ...draft,
          blockedWords: parsedBlockedWords,
          publicLobbiesEnabled: false,
        };
        msg = 'Switched matchmaking to invite-only friend links.';
      } else {
        next = {
          ...DEFAULT_ARCADE_CONFIG,
          xpResetEpoch: draft.xpResetEpoch || globalConfig.xpResetEpoch || 0,
          xpResetUnlocks: draft.xpResetUnlocks || false,
        };
        setBlockedWordsInput('');
        msg = 'Restored all default cross-site settings.';
      }
      await saveGlobalArcadeConfig(user, next, 'PRESET_APPLY', msg);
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

  const handleResetLocalXp = () => {
    if (!onResetLocalXp) return;
    try {
      onResetLocalXp(alsoResetUnlocks);
      setFeedback({
        tone: 'ok',
        text: `Reset own local browser Arcade XP to 0${alsoResetUnlocks ? ' and cleared Locker unlocks' : ''}.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to reset local XP.',
      });
    }
  };

  const handleResetAllPlayersXp = async () => {
    if (!user || !adminStatus.isAdmin || !perms.manageXpResets) return;
    if (!confirmGlobalReset) {
      setConfirmGlobalReset(true);
      return;
    }
    setXpResetBusy(true);
    setFeedback(null);
    try {
      await adminResetAllPlayersXp({
        adminUser: user,
        currentConfig: globalConfig,
        resetUnlocks: alsoResetUnlocks,
      });
      setConfirmGlobalReset(false);
      setFeedback({
        tone: 'ok',
        text: `Globally reset XP for all connected players${alsoResetUnlocks ? ' and wiped unlockable items' : ''}.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Global XP reset failed.',
      });
    } finally {
      setXpResetBusy(false);
    }
  };

  const handleResetPlayerXp = async (targetUid: string) => {
    if (!user || !adminStatus.isAdmin || !perms.manageXpResets) return;
    const cleanUid = targetUid.trim();
    if (!cleanUid) {
      setFeedback({ tone: 'err', text: 'Please enter a valid player UID.' });
      return;
    }
    setXpResetBusy(true);
    setFeedback(null);
    try {
      await adminResetPlayerXp({
        adminUser: user,
        targetUid: cleanUid,
        resetUnlocks: alsoResetUnlocks,
      });
      setDirectResetUid('');
      setFeedback({
        tone: 'ok',
        text: `Dispatched XP reset to player ${cleanUid}${alsoResetUnlocks ? ' (wiped unlocks)' : ''}.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to reset player XP.',
      });
    } finally {
      setXpResetBusy(false);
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
    if (!perms.moderateUsers) return;
    setPresenceBusyId(uid);
    setFeedback(null);
    try {
      await adminRemovePresence(uid, user ?? undefined);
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

  const handleResetNickname = async (uid: string) => {
    if (!user || !perms.moderateUsers) return;
    setPresenceBusyId(uid);
    setFeedback(null);
    try {
      await adminResetUserNickname(user, uid);
      setFeedback({ tone: 'ok', text: `Reset nickname for ${uid} to "Player".` });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to reset nickname.',
      });
    } finally {
      setPresenceBusyId(null);
    }
  };

  const handlePruneStalePresence = async () => {
    if (!perms.moderateUsers) return;
    setPresenceBusyId('prune');
    setFeedback(null);
    try {
      const removed = await adminPruneStalePresence(
        presenceList,
        150_000,
        user ?? undefined
      );
      setFeedback({
        tone: 'ok',
        text:
          removed > 0
            ? `Cleaned up ${removed} stale presence sessions.`
            : 'No stale sessions to prune.',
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

  const handleBanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !banTargetUid || !perms.moderateUsers) return;
    setPresenceBusyId(banTargetUid);
    setFeedback(null);
    try {
      await adminBanUser({
        adminUser: user,
        targetUid: banTargetUid,
        reason: banReason || 'Unsportsmanlike conduct',
        durationHours: banHours,
      });
      setFeedback({
        tone: 'ok',
        text: `Suspended ${banTargetUid} from multiplayer (${banHours === 0 ? 'Permanent' : `${banHours}h`}).`,
      });
      setBanTargetUid(null);
      setBanReason('');
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to suspend player.',
      });
    } finally {
      setPresenceBusyId(null);
    }
  };

  const handleUnban = async (uid: string) => {
    if (!user || !perms.moderateUsers) return;
    setPresenceBusyId(uid);
    setFeedback(null);
    try {
      await adminUnbanUser(user, uid);
      setFeedback({ tone: 'ok', text: `Lifted suspension for ${uid}.` });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to lift ban.',
      });
    } finally {
      setPresenceBusyId(null);
    }
  };

  const handleLoadLeaderboardEntries = async () => {
    if (!perms.moderateUsers) return;
    setLeaderboardLoading(true);
    try {
      const list = await fetchAllLeaderboardEntriesForModeration(200);
      setLeaderboardEntries(list);
      setLeaderboardLoaded(true);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to load leaderboard entries.',
      });
    } finally {
      setLeaderboardLoading(false);
    }
  };

  useEffect(() => {
    if (
      !open ||
      !adminStatus.isAdmin ||
      !perms.moderateUsers ||
      activeTab !== 'presence' ||
      leaderboardLoaded ||
      leaderboardLoading
    ) {
      return;
    }
    void handleLoadLeaderboardEntries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, adminStatus.isAdmin, leaderboardLoaded, open, perms.moderateUsers]);

  const handleAdminRemoveFromLeaderboard = async (targetUid: string, nickname?: string) => {
    if (!user || !perms.moderateUsers) return;
    const cleanUid = targetUid.trim();
    if (!cleanUid) return;
    setRemovingLbUid(cleanUid);
    setFeedback(null);
    try {
      await adminRemoveFromLeaderboard({
        adminUser: user,
        targetUid: cleanUid,
        nickname,
      });
      setLeaderboardEntries((prev) => prev.filter((item) => item.uid !== cleanUid));
      setConfirmRemoveLbUid(null);
      if (directRemoveLbUid.trim() === cleanUid) {
        setDirectRemoveLbUid('');
      }
      setFeedback({
        tone: 'ok',
        text: nickname?.trim()
          ? `Removed "${nickname.trim()}" (${cleanUid}) from leaderboards.`
          : `Removed ${cleanUid} from leaderboards.`,
      });
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Failed to remove player from leaderboards.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (typeof parsed?.error === 'string' && parsed.error.trim()) {
          msg = parsed.error;
        }
      } catch {
        // plain string
      }
      setFeedback({ tone: 'err', text: msg });
    } finally {
      setRemovingLbUid(null);
    }
  };

  const guestPlayerLbCount = useMemo(
    () =>
      leaderboardEntries.filter(
        (entry) => entry.uid !== user?.uid && isGuestOrPlayerNickname(entry.nickname)
      ).length,
    [leaderboardEntries, user?.uid]
  );

  const handlePurgeGuestAndPlayerEntries = async () => {
    if (!user || !perms.moderateUsers) return;
    setPurgingGuests(true);
    setFeedback(null);
    try {
      const res = await adminRemoveGuestAndPlayerEntries({ adminUser: user });
      if (res.removedUids.length > 0) {
        const uidSet = new Set(res.removedUids);
        setLeaderboardEntries((prev) => prev.filter((item) => !uidSet.has(item.uid)));
      }
      setConfirmPurgeGuests(false);
      setFeedback({
        tone: res.failedCount > 0 && res.removedLeaderboards === 0 ? 'err' : 'ok',
        text: `Removed Guest/Player entries — Leaderboards: ${res.removedLeaderboards}, Presence: ${res.removedPresence}, Speedruns: ${res.removedSpeedruns}${res.failedCount > 0 ? ` (${res.failedCount} failed)` : ''}.`,
      });
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Failed to purge Guest/Player entries.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (typeof parsed?.error === 'string' && parsed.error.trim()) {
          msg = parsed.error;
        }
      } catch {
        // plain string
      }
      setFeedback({ tone: 'err', text: msg });
    } finally {
      setPurgingGuests(false);
    }
  };

  const handleSendAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !perms.sendAlerts) return;
    setAlertBusy(true);
    setFeedback(null);
    try {
      await adminSendPlayerAlert({
        adminUser: user,
        targetUid: alertTargetUid,
        targetGame: alertTargetGame,
        title: alertTitle,
        message: alertMessage,
        tone: alertTone,
      });
      setFeedback({
        tone: 'ok',
        text: alertTargetUid
          ? `Sent direct alert to ${alertTargetUid}.`
          : `Sent live popup alert to ${alertTargetGame === 'all' ? 'all players' : AREA_LABELS[alertTargetGame]}.`,
      });
      setAlertTitle('');
      setAlertMessage('');
      setAlertTargetUid('');
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to send alert.',
      });
    } finally {
      setAlertBusy(false);
    }
  };

  const handleDeleteAlert = async (id: string) => {
    if (!user || !perms.sendAlerts) return;
    try {
      await adminDeletePlayerAlert(user, id);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete alert.',
      });
    }
  };

  const handleInspectRoom = async (room: AdminRoomSummary) => {
    if (!perms.manageLiveRooms) return;
    const key = `${room.gameType}-${room.id}`;
    if (inspectedRoom && `${inspectedRoom.gameType}-${inspectedRoom.id}` === key) {
      setInspectedRoom(null);
      return;
    }
    setInspectLoadingKey(key);
    setFeedback(null);
    try {
      const preview = await adminFetchRoomPreview(room.gameType, room.id);
      if (!preview) {
        setFeedback({ tone: 'err', text: `Room ${room.id} no longer exists.` });
        setInspectedRoom(null);
      } else {
        setInspectedRoom(preview);
      }
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to inspect room.',
      });
    } finally {
      setInspectLoadingKey(null);
    }
  };

  const handleAbortRoom = async (room: AdminRoomSummary) => {
    if (!perms.manageLiveRooms) return;
    const key = `${room.gameType}-${room.id}`;
    setRoomBusyId(key);
    setFeedback(null);
    try {
      await adminAbortRoom(room.gameType, room.id, user ?? undefined);
      setFeedback({ tone: 'ok', text: `Aborted room ${room.id}.` });
      if (inspectedRoom?.id === room.id) {
        const refreshed = await adminFetchRoomPreview(room.gameType, room.id);
        setInspectedRoom(refreshed);
      }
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
    if (!perms.manageLiveRooms) return;
    const key = `${room.gameType}-${room.id}`;
    setRoomBusyId(key);
    setFeedback(null);
    try {
      await adminDeleteRoom(room.gameType, room.id, user ?? undefined);
      if (inspectedRoom?.id === room.id) {
        setInspectedRoom(null);
      }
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
    if (!perms.manageLiveRooms) return;
    setRoomBusyId('cleanup');
    setFeedback(null);
    try {
      const removed = await adminCleanupFinishedRooms(allRooms, user ?? undefined);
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

  const handleTriageReport = async (reportId: string, status: FeedbackReportStatus) => {
    if (!user || !perms.manageInbox) return;
    setReportBusyId(reportId);
    setFeedback(null);
    try {
      await adminUpdateReportStatus(user, reportId, status);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to update report status.',
      });
    } finally {
      setReportBusyId(null);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    if (!user || !perms.manageInbox) return;
    setReportBusyId(reportId);
    setFeedback(null);
    try {
      await adminDeleteFeedbackReport(user, reportId);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete report.',
      });
    } finally {
      setReportBusyId(null);
    }
  };

  const handleStartNewRole = () => {
    setEditingRoleId(null);
    setRoleNameInput('');
    setRoleDescInput('');
    setRoleColorInput('emerald');
    setRolePermsDraft({ ...DEFAULT_MODERATOR_PERMISSIONS });
    setRoleEditorOpen(true);
  };

  const handleEditRole = (role: AdminRoleRecord) => {
    setEditingRoleId(role.id);
    setRoleNameInput(role.name);
    setRoleDescInput(role.description);
    setRoleColorInput(role.color);
    setRolePermsDraft({ ...role.permissions });
    setRoleEditorOpen(true);
  };

  const handleLoadRolePreset = (presetId: string) => {
    const preset = ADMIN_ROLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setEditingRoleId(null);
    setRoleNameInput(preset.name);
    setRoleDescInput(preset.description);
    setRoleColorInput(preset.color);
    setRolePermsDraft({ ...preset.permissions });
    setRoleEditorOpen(true);
  };

  const handleSaveRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !adminStatus.isOwner) return;
    setRoleBusy(true);
    setFeedback(null);
    try {
      const wasEdit = Boolean(editingRoleId);
      await saveAdminRole(
        user,
        {
          id: editingRoleId ?? undefined,
          name: roleNameInput,
          description: roleDescInput,
          color: roleColorInput,
          permissions: rolePermsDraft,
        },
        adminMembers
      );
      setRoleEditorOpen(false);
      setEditingRoleId(null);
      setFeedback({
        tone: 'ok',
        text: wasEdit
          ? `Updated role "${roleNameInput.trim()}" and synced assigned admins.`
          : `Created custom role "${roleNameInput.trim()}".`,
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to save admin role.',
      });
    } finally {
      setRoleBusy(false);
    }
  };

  const handleDeleteRole = async (role: AdminRoleRecord) => {
    if (!user || !adminStatus.isOwner) return;
    setRoleBusy(true);
    setFeedback(null);
    try {
      await deleteAdminRole(role.id, user, role.name);
      if (editingRoleId === role.id) {
        setRoleEditorOpen(false);
        setEditingRoleId(null);
      }
      if (newModRoleId === role.id) {
        setNewModRoleId('custom');
      }
      setFeedback({
        tone: 'ok',
        text: `Deleted role "${role.name}". Existing members keep their current permissions as Custom.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete admin role.',
      });
    } finally {
      setRoleBusy(false);
    }
  };

  const handleSelectNewModRole = (roleId: string) => {
    setNewModRoleId(roleId);
    if (roleId === 'custom') return;
    const found = adminRoles.find((r) => r.id === roleId);
    if (found) {
      setNewModPermsDraft({ ...found.permissions });
    }
  };

  const handleAddMod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !adminStatus.isOwner) return;
    setModBusy(true);
    setFeedback(null);
    try {
      const selectedRole = adminRoles.find((r) => r.id === newModRoleId);
      await saveAdminMember(user, {
        uid: newModUid,
        email: newModEmail,
        roleId: selectedRole ? selectedRole.id : 'custom',
        roleName: selectedRole ? selectedRole.name : 'Custom Role',
        roleColor: selectedRole ? selectedRole.color : 'violet',
        permissions: newModPermsDraft,
        isUpdate: false,
      });
      setNewModUid('');
      setNewModEmail('');
      setFeedback({
        tone: 'ok',
        text: `Admin access granted (${selectedRole ? selectedRole.name : 'Custom Role'}).`,
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to add admin member.',
      });
    } finally {
      setModBusy(false);
    }
  };

  const handleStartEditMember = (member: AdminMemberRecord) => {
    if (editingMemberUid === member.uid) {
      setEditingMemberUid(null);
      return;
    }
    setEditingMemberUid(member.uid);
    const matchingRole = adminRoles.find((r) => r.id === member.roleId);
    setEditMemberRoleId(matchingRole ? matchingRole.id : 'custom');
    setEditMemberPermsDraft({ ...member.permissions });
  };

  const handleSelectEditMemberRole = (roleId: string) => {
    setEditMemberRoleId(roleId);
    if (roleId === 'custom') return;
    const found = adminRoles.find((r) => r.id === roleId);
    if (found) {
      setEditMemberPermsDraft({ ...found.permissions });
    }
  };

  const handleSaveMemberEdit = async (member: AdminMemberRecord) => {
    if (!user || !adminStatus.isOwner) return;
    setModBusy(true);
    setFeedback(null);
    try {
      const matchedRole = adminRoles.find((r) => r.id === editMemberRoleId);
      await saveAdminMember(user, {
        uid: member.uid,
        email: member.email,
        roleId: matchedRole ? matchedRole.id : 'custom',
        roleName: matchedRole ? matchedRole.name : 'Custom Role',
        roleColor: matchedRole ? matchedRole.color : 'violet',
        permissions: editMemberPermsDraft,
        isUpdate: true,
      });
      setEditingMemberUid(null);
      setFeedback({
        tone: 'ok',
        text: `Updated permissions for ${member.email}.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to update member permissions.',
      });
    } finally {
      setModBusy(false);
    }
  };

  const handleRemoveMod = async (uid: string) => {
    if (!adminStatus.isOwner) return;
    setModBusy(true);
    setFeedback(null);
    try {
      await removeAdminModerator(uid, user ?? undefined);
      if (editingMemberUid === uid) setEditingMemberUid(null);
      setFeedback({ tone: 'ok', text: 'Admin access revoked.' });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to remove admin member.',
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

  const resolveModeratorSenderName = (): string => {
    if (playerNickname && playerNickname.trim() && !isDefaultNickname(playerNickname)) {
      return playerNickname.trim();
    }
    const localNick = loadLocalSavedNickname();
    if (localNick && !isDefaultNickname(localNick)) {
      return localNick;
    }
    return user?.displayName || user?.email?.split('@')[0] || playerNickname?.trim() || 'Moderator';
  };

  const handleOpenPmForUser = async (
    targetUid: string,
    targetName?: string,
    initialMessage?: string
  ) => {
    if (!user || !perms.managePms) return;
    setPmBusy(true);
    setFeedback(null);
    try {
      const chatId = await adminStartOrOpenPm({
        adminUser: user,
        adminName: resolveModeratorSenderName(),
        playerUid: targetUid,
        playerName: targetName,
        initialMessage,
      });
      setSelectedPmChatId(chatId);
      setActiveTab('pms');
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to start private chat.',
      });
    } finally {
      setPmBusy(false);
    }
  };

  const handleStartManualPm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !perms.managePms || !pmStartUid.trim()) return;
    await handleOpenPmForUser(
      pmStartUid.trim(),
      pmStartName.trim() || undefined,
      pmStartInitialMsg.trim() || undefined
    );
    setPmStartUid('');
    setPmStartName('');
    setPmStartInitialMsg('');
  };

  const handleSendAdminPmReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !perms.managePms || !selectedPmThread || !pmReplyDraft.trim()) return;
    setPmBusy(true);
    setFeedback(null);
    try {
      const senderName = resolveModeratorSenderName();
      await sendAdminPmMessage({
        chatId: selectedPmThread.id,
        user,
        senderName,
        senderRole: 'admin',
        text: pmReplyDraft,
      });
      setPmReplyDraft('');
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to send private message.',
      });
    } finally {
      setPmBusy(false);
    }
  };

  const handleTogglePmStatus = async (chatId: string, nextStatus: 'open' | 'closed') => {
    if (!user || !perms.managePms) return;
    setPmBusy(true);
    setFeedback(null);
    try {
      await adminSetPmStatus({ adminUser: user, chatId, status: nextStatus });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to update thread status.',
      });
    } finally {
      setPmBusy(false);
    }
  };

  const handleDeletePmThread = async (chatId: string) => {
    if (!user || !perms.managePms) return;
    setPmBusy(true);
    setFeedback(null);
    try {
      await adminDeletePmThread({ adminUser: user, chatId });
      if (selectedPmChatId === chatId) {
        setSelectedPmChatId(null);
      }
      setFeedback({ tone: 'ok', text: 'Deleted private chat thread.' });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete private chat thread.',
      });
    } finally {
      setPmBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-console-title"
        className="w-full max-w-4xl rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] shadow-2xl overflow-hidden my-auto animate-chess-modal"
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

        {/* Auth Gate */}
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
          <div>
            {/* Navigation Tabs */}
            <div className="flex items-center justify-between gap-4 px-6 border-b border-stone-200/80 dark:border-stone-800/80 bg-stone-50/70 dark:bg-stone-900/50 overflow-x-auto sq8-no-scrollbar">
              <nav aria-label="Admin sections" className="flex items-center gap-5 shrink-0">
                {(
                  [
                    { id: 'controls', label: 'Controls', allowed: tabAllowedMap.controls },
                    {
                      id: 'presence',
                      label: perms.viewOnlineUsers
                        ? `Online Users (${onlineNowRecords.length})`
                        : 'Online Users',
                      allowed: tabAllowedMap.presence,
                    },
                    {
                      id: 'rooms',
                      label: perms.manageLiveRooms
                        ? `Live Rooms (${activeRoomsCount})`
                        : 'Live Rooms',
                      allowed: tabAllowedMap.rooms,
                    },
                    {
                      id: 'inbox',
                      label: perms.manageInbox ? `Inbox (${openReportsCount})` : 'Inbox',
                      allowed: tabAllowedMap.inbox,
                    },
                    {
                      id: 'pms',
                      label:
                        perms.managePms && unreadAdminPmsCount > 0
                          ? `PMs (${unreadAdminPmsCount})`
                          : 'PMs',
                      allowed: tabAllowedMap.pms,
                    },
                    { id: 'audit', label: 'Audit Log', allowed: tabAllowedMap.audit },
                    {
                      id: 'access',
                      label: adminStatus.isOwner ? 'Roles & Access' : 'My Access',
                      allowed: tabAllowedMap.access,
                    },
                    {
                      id: 'singleplayer',
                      label: !perms.spectateSolo
                        ? 'Live & Solo'
                        : activeSingleplayerCount > 0
                          ? `Live & Solo (${activeSingleplayerCount})`
                          : `Singleplayer (${singleplayerMatches.length})`,
                      allowed: tabAllowedMap.singleplayer,
                    },
                  ] as { id: AdminTab; label: string; allowed: boolean }[]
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
                      className={`inline-flex items-center gap-1 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap tabular-nums ${
                        active
                          ? 'border-emerald-700 dark:border-emerald-400 text-stone-900 dark:text-stone-100'
                          : tab.allowed
                            ? 'border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                            : 'border-transparent text-stone-400 dark:text-stone-600 hover:text-stone-500'
                      }`}
                    >
                      {!tab.allowed && <Lock className="w-3 h-3 opacity-70" aria-hidden="true" />}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>

              <span className="hidden lg:inline font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold truncate">
                {adminStatus.roleName || (adminStatus.isOwner ? 'Owner' : 'Moderator')} · {user?.email}
              </span>
            </div>

            {/* Live Overview Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-stone-200/70 dark:bg-stone-800/70 border-b border-stone-200/80 dark:border-stone-800/80">
              <div className="bg-stone-50/80 dark:bg-[#191916] px-5 py-3">
                <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Online Now
                </div>
                <div className="font-mono text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {perms.viewOnlineUsers ? onlineNowRecords.length : 'Restricted'}
                </div>
              </div>
              <div className="bg-stone-50/80 dark:bg-[#191916] px-5 py-3">
                <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Active Rooms
                </div>
                <div className="font-mono text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {perms.manageLiveRooms ? activeRoomsCount : 'Restricted'}
                </div>
              </div>
              <div className="bg-stone-50/80 dark:bg-[#191916] px-5 py-3">
                <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Matchmaking
                </div>
                <div
                  className={`font-mono text-sm font-bold tabular-nums ${
                    globalConfig.multiplayerFrozen
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {globalConfig.multiplayerFrozen ? 'Frozen' : `${globalConfig.xpMultiplier}x XP`}
                </div>
              </div>
              <div className="bg-stone-50/80 dark:bg-[#191916] px-5 py-3">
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
                {!canViewAnyControls ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-4 flex items-start gap-3 text-xs text-stone-600 dark:text-stone-300">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      Site Controls, Broadcast Alerts, and Global XP Resets are restricted by your current role (<span className="font-semibold">{adminStatus.roleName || 'Moderator'}</span>).
                    </div>
                  </div>
                ) : (
                  <>
                    {!perms.manageSiteControls && (
                      <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Global site settings are read-only for your role (<span className="font-semibold">{adminStatus.roleName}</span>).
                        </span>
                      </div>
                    )}
                    <fieldset disabled={!perms.manageSiteControls} className="space-y-6 disabled:opacity-55">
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

                {/* Quick Live Presets + Emergency Multiplayer Freeze */}
                <section className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-stone-200/70 dark:border-stone-800/70">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                    One-Click Safety & Presets
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saveBusy}
                      onClick={() => void handleToggleMultiplayerFreezeImmediate()}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        draft.multiplayerFrozen
                          ? 'bg-rose-600 text-white hover:bg-rose-700'
                          : 'border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60'
                      }`}
                    >
                      <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {draft.multiplayerFrozen
                          ? 'Multiplayer Frozen (Click to Unfreeze)'
                          : 'Emergency Multiplayer Freeze'}
                      </span>
                    </button>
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
                          Instant top banner across every hosted copy of SquareEight.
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

                {/* Live XP Multiplier, Lobbies, Guest Play, Theme */}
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
                    <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      Global Theme Override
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

                {/* Featured Spotlight & Game Event Rules */}
                <section className="space-y-4 pb-5 border-b border-stone-200/70 dark:border-stone-800/70">
                  <div>
                    <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      Hub Spotlight &amp; Featured Event Rules
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Pin a featured game on the Hub hero and optionally highlight or pre-select event variants, tracks, and runs.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl bg-stone-100 dark:bg-stone-900 p-1.5">
                    {(
                      [
                        { id: 'default', label: 'Default' },
                        { id: 'drift', label: 'Apex GT' },
                        { id: 'chess', label: 'Chess' },
                        { id: 'ski', label: 'Cork7 Ski' },
                        { id: 'pool', label: 'Pool 2.0' },
                        { id: 'heist', label: 'Heist' },
                        { id: 'brawl', label: 'Brawl' },
                        { id: 'striker', label: 'Striker' },
                        { id: 'referee', label: 'Referee' },
                        { id: 'sketch', label: 'SketchRush' },
                        { id: 'hookshot', label: 'Hookshot' },
                        { id: 'autobahn', label: 'Autobahn' },
                        { id: 'batcave', label: 'Bat Cave' },
                        { id: 'blockblast', label: 'Block Blast' },
                        { id: 'brickblitz', label: 'Brick Blitz' },
                        { id: 'dinorunner', label: 'Dino Runner' },
                        { id: 'pixelpfad', label: 'Pixelpfad' },
                        { id: 'metrodash', label: 'Metro Dash 3D' },
                        { id: 'crownclash', label: 'Crown Clash' },
                        { id: 'casino', label: 'Grand Salon' },
                      ] as { id: AdminFeaturedGame; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, featuredGame: opt.id }))}
                        className={`rounded-lg py-2 px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap truncate ${
                          draft.featuredGame === opt.id
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'text-stone-600 dark:text-stone-400 hover:bg-white/70 dark:hover:bg-stone-800/80 hover:text-stone-900 dark:hover:text-stone-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="block font-semibold text-stone-700 dark:text-stone-300">
                        Featured Chess Variant
                      </label>
                      <select
                        value={draft.featuredChessVariant}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, featuredChessVariant: e.target.value }))
                        }
                        className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                      >
                        <option value="none">None (User Choice)</option>
                        {GAME_VARIANTS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block font-semibold text-stone-700 dark:text-stone-300">
                        Featured Apex GT Track
                      </label>
                      <select
                        value={draft.featuredDriftTrackId}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, featuredDriftTrackId: e.target.value }))
                        }
                        className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                      >
                        <option value="">None (User Choice)</option>
                        {DRIFT_TRACKS.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block font-semibold text-stone-700 dark:text-stone-300">
                        Featured Cork7 Ski Run
                      </label>
                      <select
                        value={draft.featuredSkiMapId}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, featuredSkiMapId: e.target.value }))
                        }
                        className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                      >
                        <option value="">None (User Choice)</option>
                        {SKI_MAPS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </section>

                {/* Bonus Admin Quest */}
                <section className="space-y-3 pb-5 border-b border-stone-200/70 dark:border-stone-800/70">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                        Bonus Live Community Quest
                      </h3>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Appears pinned inside Daily Challenges on the Hub and auto-claims bonus XP when completed.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({ ...p, bonusQuestEnabled: !p.bonusQuestEnabled }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        draft.bonusQuestEnabled
                          ? 'bg-emerald-700 text-white'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {draft.bonusQuestEnabled ? 'Live Quest ON' : 'Off'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <select
                      value={draft.bonusQuestGame}
                      onChange={(e) => {
                        const nextGame = e.target.value as AdminControlledGameId;
                        const firstMetric = QUEST_METRICS_BY_GAME[nextGame][0].id;
                        setDraft((p) => ({
                          ...p,
                          bonusQuestGame: nextGame,
                          bonusQuestMetric: firstMetric,
                        }));
                      }}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    >
                      {ADMIN_CONTROLLED_GAMES.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={draft.bonusQuestMetric}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          bonusQuestMetric: e.target.value as DailyChallengeMetric,
                        }))
                      }
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    >
                      {QUEST_METRICS_BY_GAME[draft.bonusQuestGame].map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={draft.bonusQuestTitle}
                      maxLength={60}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, bonusQuestTitle: e.target.value }))
                      }
                      placeholder="Quest Title"
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    />
                    <input
                      type="text"
                      value={draft.bonusQuestDescription}
                      maxLength={140}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, bonusQuestDescription: e.target.value }))
                      }
                      placeholder="Short objective description"
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    />
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 shrink-0">
                        Goal Target
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={100000}
                        value={draft.bonusQuestTarget}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            bonusQuestTarget: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 font-mono text-xs text-stone-900 dark:text-stone-100"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 shrink-0">
                        XP Reward
                      </span>
                      <input
                        type="number"
                        min={10}
                        max={2000}
                        step={10}
                        value={draft.bonusQuestRewardXp}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            bonusQuestRewardXp: Math.max(10, Math.min(2000, Number(e.target.value) || 10)),
                          }))
                        }
                        className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 font-mono text-xs text-stone-900 dark:text-stone-100"
                      />
                    </div>
                  </div>
                </section>

                {/* Promo Code Drop & Word Filter */}
                <section className="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-5 border-b border-stone-200/70 dark:border-stone-800/70 text-xs">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-stone-900 dark:text-stone-100">
                        <Gift className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                        <span>Promo Code XP Drop</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, promoActive: !p.promoActive }))}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                          draft.promoActive
                            ? 'bg-emerald-700 text-white'
                            : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {draft.promoActive ? 'Redeemable' : 'Inactive'}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={draft.promoCode}
                        maxLength={24}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            promoCode: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                          }))
                        }
                        placeholder="WEEKEND200"
                        className="col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 font-mono text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                      />
                      <input
                        type="number"
                        min={0}
                        max={2000}
                        step={25}
                        value={draft.promoRewardXp}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            promoRewardXp: Math.max(0, Math.min(2000, Number(e.target.value) || 0)),
                          }))
                        }
                        placeholder="XP"
                        className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-2 font-mono text-xs text-stone-900 dark:text-stone-100"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-bold text-stone-900 dark:text-stone-100">
                      Nickname Word Filter
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Comma-separated blocked terms masked automatically across Chess, Pool, and Apex GT.
                    </p>
                    <input
                      type="text"
                      value={blockedWordsInput}
                      onChange={(e) => setBlockedWordsInput(e.target.value)}
                      placeholder="spamword1, spamword2"
                      className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                    />
                  </div>
                </section>

                {/* Global Tournaments & Community Polls (Feature 1 & 5) */}
                <section className="space-y-4 pb-5 border-b border-stone-200/70 dark:border-stone-800/70 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <div>
                        <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                          Global Tournament Bracket Manager
                        </h3>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Configure live tournament brackets for Chess, Pool, or Drift with custom prize XP pools.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, tournamentActive: !p.tournamentActive }))}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        draft.tournamentActive
                          ? 'bg-amber-700 text-white'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {draft.tournamentActive ? 'Tournament LIVE' : 'Off'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={draft.tournamentTitle}
                      maxLength={60}
                      onChange={(e) => setDraft((p) => ({ ...p, tournamentTitle: e.target.value }))}
                      placeholder="Tournament Title"
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    />
                    <select
                      value={draft.tournamentGame}
                      onChange={(e) => setDraft((p) => ({ ...p, tournamentGame: e.target.value as AdminControlledGameId }))}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    >
                      {ADMIN_CONTROLLED_GAMES.map((g) => (
                        <option key={g.id} value={g.id}>{g.label}</option>
                      ))}
                    </select>
                    <select
                      value={draft.tournamentStatus}
                      onChange={(e) => setDraft((p) => ({ ...p, tournamentStatus: e.target.value as any }))}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    >
                      <option value="upcoming">Status: Upcoming</option>
                      <option value="registering">Status: Registering</option>
                      <option value="active">Status: Active</option>
                      <option value="completed">Status: Completed</option>
                    </select>
                  </div>

                  <div className="pt-3 border-t border-stone-200/50 dark:border-stone-800/50 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <div>
                        <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                          In-Hub Community Poll & Feature Voting
                        </h3>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Publish an interactive voting card inside the Arcade Hub for upcoming features.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, pollActive: !p.pollActive }))}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        draft.pollActive
                          ? 'bg-emerald-700 text-white'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {draft.pollActive ? 'Poll LIVE' : 'Off'}
                    </button>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      value={draft.pollQuestion}
                      maxLength={100}
                      onChange={(e) => setDraft((p) => ({ ...p, pollQuestion: e.target.value }))}
                      placeholder="Poll Question"
                      className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={draft.pollOptionA}
                        maxLength={50}
                        onChange={(e) => setDraft((p) => ({ ...p, pollOptionA: e.target.value }))}
                        placeholder="Option A"
                        className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                      />
                      <input
                        type="text"
                        value={draft.pollOptionB}
                        maxLength={50}
                        onChange={(e) => setDraft((p) => ({ ...p, pollOptionB: e.target.value }))}
                        placeholder="Option B"
                        className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                      />
                      <input
                        type="text"
                        value={draft.pollOptionC}
                        maxLength={50}
                        onChange={(e) => setDraft((p) => ({ ...p, pollOptionC: e.target.value }))}
                        placeholder="Option C"
                        className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                      />
                    </div>
                  </div>
                </section>

                {/* Send Instant Broadcast Popup Alert */}
                </fieldset>
                {perms.sendAlerts ? (
                <section className="space-y-3 pb-5 border-b border-stone-200/70 dark:border-stone-800/70">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    <div>
                      <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                        Instant Popup Alert (Channel or Direct)
                      </h3>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Push a dismissible modal notice immediately without altering the top banner.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={(e) => void handleSendAlert(e)} className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs">
                    <select
                      value={alertTargetGame}
                      onChange={(e) =>
                        setAlertTargetGame(e.target.value as 'all' | AdminActiveArea)
                      }
                      className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                    >
                      <option value="all">All Connected Players</option>
                      <option value="hub">Arcade Hub Only</option>
                      <option value="chess">SquareEight Chess Only</option>
                      <option value="drift">Apex GT 3D Only</option>
                      <option value="ski">Cork7 Ski Only</option>
                      <option value="pool">Pool 2.0 Only</option>
                      <option value="heist">Metro Heist Only</option>
                      <option value="brawl">Skybound Brawl Only</option>
                      <option value="striker">Striker Shootout 3D Only</option>
                      <option value="referee">Pitch Official Referee Sim Only</option>
                      <option value="sketch">SketchRush Online Only</option>
                      <option value="hookshot">Hookshot Courier Only</option>
                      <option value="autobahn">Autobahn Sim Only</option>
                      <option value="batcave">Bat Cave Only</option>
                      <option value="blockblast">Block Blast Only</option>
                      <option value="brickblitz">Brick Blitz Only</option>
                      <option value="dinorunner">Dino Runner Only</option>
                      <option value="casino">Grand Salon Casino Only</option>
                    </select>
                    <input
                      type="text"
                      value={alertTargetUid}
                      onChange={(e) => setAlertTargetUid(e.target.value)}
                      placeholder="Optional UID (leave blank for all)"
                      className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 font-mono text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                    />
                    <select
                      value={alertTone}
                      onChange={(e) => setAlertTone(e.target.value as 'info' | 'warning')}
                      className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                    >
                      <option value="info">Info Notice</option>
                      <option value="warning">Warning Alert</option>
                    </select>
                    <input
                      type="text"
                      value={alertTitle}
                      maxLength={80}
                      onChange={(e) => setAlertTitle(e.target.value)}
                      placeholder="Alert title"
                      className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    />
                    <input
                      type="text"
                      value={alertMessage}
                      maxLength={240}
                      onChange={(e) => setAlertMessage(e.target.value)}
                      placeholder="Short popup message for recipients..."
                      className="sm:col-span-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                    />
                    <button
                      type="submit"
                      disabled={alertBusy || !alertTitle.trim() || !alertMessage.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-45 whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </form>

                  {alertsList.filter((al) => canUseJumpscares || !parsePrankEffectFromAlert(al)).length > 0 && (
                    <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                      {alertsList
                        .filter((al) => canUseJumpscares || !parsePrankEffectFromAlert(al))
                        .slice(0, 8)
                        .map((al) => {
                        const fx = parsePrankEffectFromAlert(al);
                        const fxDef = fx ? getPrankEffectDef(fx.effectId) : null;
                        return (
                        <div
                          key={al.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            {fxDef && (
                              <span className="mr-1.5 inline-flex items-center gap-1 rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-400">
                                <Skull className="w-2.5 h-2.5" aria-hidden="true" />
                                {fxDef.name}
                              </span>
                            )}
                            <span className="font-semibold text-stone-900 dark:text-stone-100">
                              {fx ? fx.headline : al.title}
                            </span>{' '}
                            <span className="text-stone-500 dark:text-stone-400">
                              → {al.targetUid ? `UID ${al.targetUid.slice(0, 8)}…` : al.targetGame === 'all' ? 'All Players' : AREA_LABELS[al.targetGame]} · {fx ? fx.message : al.message}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAlert(al.id)}
                            className="shrink-0 rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[10px] font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                          >
                            Remove
                          </button>
                        </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Live Jumpscares & Prank Effects Studio (exclusive to thongbamrungsukanya@gmail.com) */}
                  {canUseJumpscares && (
                  <div className="rounded-xl border border-red-200/80 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Skull className="w-4 h-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                        <div>
                          <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                            Jumpscares &amp; Live Prank Effects
                          </h4>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400">
                            Send full-screen jumpscares, spiders, fake crashes, or glitch pranks to a specific person or channel.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPrankTarget({})}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors whitespace-nowrap"
                      >
                        <Skull className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Send to Person</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {PRANK_EFFECTS.map((fx) => (
                        <button
                          key={fx.id}
                          type="button"
                          onClick={() => setPrankTarget({ effectId: fx.id })}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:border-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors"
                        >
                          <span>{fx.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  )}
                </section>
                ) : (
                  <section className="rounded-xl border border-stone-200/70 dark:border-stone-800/70 bg-stone-50/50 dark:bg-stone-900/30 px-4 py-3 flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Sending broadcast &amp; direct player alerts is restricted by your role.</span>
                  </section>
                )}

                <fieldset disabled={!perms.manageSiteControls} className="space-y-5 disabled:opacity-55">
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
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      Game Availability Across All Sites
                    </h3>
                    <span className="text-[11px] text-stone-500 dark:text-stone-400">
                      Saves immediately · Offline games are hidden from non-admins
                    </span>
                  </div>
                  <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                    {ADMIN_CONTROLLED_GAMES.map((game) => {
                      const disabled = draft.disabledGames.includes(game.id);
                      const busyRow = gameToggleBusyId === game.id;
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
                            disabled={busyRow}
                            onClick={() => void handleToggleGameDisabled(game.id)}
                            className={`rounded-lg px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                              disabled
                                ? 'bg-rose-600 text-white hover:bg-rose-700'
                                : 'bg-emerald-700 text-white hover:bg-emerald-800'
                            }`}
                          >
                            {busyRow ? 'Saving…' : disabled ? 'Offline' : 'Live'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Arcade XP & Unlock Reset Controls */}
                </fieldset>
                <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <RotateCcw className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                      <div>
                        <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                          <span>Arcade XP & Unlock Management</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                            Season Epoch: {globalConfig.xpResetEpoch || 0}
                          </span>
                        </h3>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Reset your local XP for testing, dispatch resets to specific player accounts, or trigger a global cross-site reset synced in real time.
                        </p>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer text-xs select-none bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 px-3 py-1.5 rounded-lg">
                      <input
                        type="checkbox"
                        checked={alsoResetUnlocks}
                        onChange={(e) => setAlsoResetUnlocks(e.target.checked)}
                        className="rounded border-stone-300 dark:border-stone-600 dark:bg-stone-900 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="font-medium text-stone-800 dark:text-stone-200 text-[11px]">
                        Also wipe unlocked Locker cosmetics (themes, felts, cues, liveries)
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleResetLocalXp}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3.5 py-1.5 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-stone-500" />
                      <span>Reset My Local Browser XP</span>
                    </button>

                    {perms.manageXpResets ? (
                      <>
                        <button
                          type="button"
                          disabled={xpResetBusy}
                          onClick={() => void handleResetAllPlayersXp()}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                            confirmGlobalReset
                              ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                              : 'border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40'
                          }`}
                        >
                          {xpResetBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {confirmGlobalReset
                              ? 'Confirm: Wipe All Players XP Globally?'
                              : 'Trigger Global XP Reset (All Players)'}
                          </span>
                        </button>

                        {confirmGlobalReset && (
                          <button
                            type="button"
                            onClick={() => setConfirmGlobalReset(false)}
                            className="text-stone-500 dark:text-stone-400 hover:underline text-xs"
                          >
                            Cancel
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400">
                        <Lock className="w-3 h-3" />
                        <span>Global player XP resets restricted by role</span>
                      </span>
                    )}
                  </div>
                </section>

                {/* Save Footer */}
                {perms.manageSiteControls && (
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
                )}
                  </>
                )}
              </div>
            )}

            {/* Tab 2: Live Online Users Tracker & Moderation */}
            {activeTab === 'presence' && (
              <div className="p-6 space-y-5 max-h-[68vh] overflow-y-auto">
                {!perms.viewOnlineUsers && !perms.moderateUsers ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-4 flex items-start gap-3 text-xs text-stone-600 dark:text-stone-300">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      Viewing online users &amp; live player tracking is restricted for your role (<span className="font-semibold">{adminStatus.roleName || 'Moderator'}</span>).
                    </div>
                  </div>
                ) : (
                  <>
                    {!perms.viewOnlineUsers && perms.moderateUsers && (
                      <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                        <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Live online list is restricted for your role, but you can still edit player titles, XP, and stats below.
                        </span>
                      </div>
                    )}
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
                          <strong className="font-mono">{visiblePresenceList.length}</strong> recent records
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

                      {perms.moderateUsers && (
                        <button
                          type="button"
                          disabled={presenceBusyId === 'prune'}
                          onClick={() => void handlePruneStalePresence()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Prune Stale</span>
                        </button>
                      )}
                    </div>

                    {/* Inline Ban Composer when Ban button clicked */}
                    {banTargetUid && perms.moderateUsers && (
                      <form
                        onSubmit={(e) => void handleBanSubmit(e)}
                        className="rounded-xl border border-rose-300/80 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/30 p-4 space-y-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-rose-900 dark:text-rose-200">
                            Suspend UID <code className="font-mono">{banTargetUid}</code>
                          </span>
                          <button
                            type="button"
                            onClick={() => setBanTargetUid(null)}
                            className="text-rose-700 dark:text-rose-300 hover:underline"
                          >
                            Cancel
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                          <select
                            value={banHours}
                            onChange={(e) => setBanHours(Number(e.target.value))}
                            className="sm:col-span-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                          >
                            <option value={1}>1 Hour Timeout</option>
                            <option value={24}>24 Hour Ban</option>
                            <option value={168}>7 Day Ban</option>
                            <option value={0}>Permanent Ban</option>
                          </select>
                          <input
                            type="text"
                            required
                            maxLength={160}
                            value={banReason}
                            onChange={(e) => setBanReason(e.target.value)}
                            placeholder="Reason shown to player..."
                            className="sm:col-span-3 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                          />
                          <button
                            type="submit"
                            disabled={presenceBusyId === banTargetUid}
                            className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                          >
                            Confirm Ban
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Direct Player XP Reset Bar */}
                    {perms.manageXpResets && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/30 text-xs">
                        <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300 shrink-0 font-medium text-[11px]">
                          <RotateCcw className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Reset Player by UID:</span>
                        </div>
                        <input
                          type="text"
                          value={directResetUid}
                          onChange={(e) => setDirectResetUid(e.target.value)}
                          placeholder="Paste UID to reset XP..."
                          className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 font-mono text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                        />
                        <button
                          type="button"
                          disabled={xpResetBusy || !directResetUid.trim()}
                          onClick={() => void handleResetPlayerXp(directResetUid)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-800 dark:bg-stone-700 hover:bg-stone-900 dark:hover:bg-stone-600 px-3.5 py-1.5 font-semibold text-white text-xs disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          {xpResetBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          <span>Reset Player XP</span>
                        </button>
                      </div>
                    )}

                    {/* Search + Active Game Filter */}
                    <div className="flex flex-col gap-2.5">
                      <div className="relative w-full">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={presenceSearch}
                          onChange={(e) => setPresenceSearch(e.target.value)}
                          placeholder="Search player name, site host, or UID..."
                          className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 pl-8 pr-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1 rounded-xl bg-stone-100 dark:bg-stone-900 p-1.5">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'hub', label: 'Hub' },
                            { id: 'chess', label: 'Chess' },
                            { id: 'drift', label: 'Apex GT' },
                            { id: 'ski', label: 'Ski' },
                            { id: 'pool', label: 'Pool' },
                            { id: 'heist', label: 'Heist' },
                            { id: 'brawl', label: 'Brawl' },
                            { id: 'striker', label: 'Striker' },
                            { id: 'referee', label: 'Referee' },
                            { id: 'sketch', label: 'Sketch' },
                            { id: 'hookshot', label: 'Hookshot' },
                            { id: 'autobahn', label: 'Autobahn' },
                            { id: 'batcave', label: 'Bat Cave' },
                            { id: 'blockblast', label: 'Block Blast' },
                            { id: 'brickblitz', label: 'Brick Blitz' },
                            { id: 'dinorunner', label: 'Dino Runner' },
                            { id: 'casino', label: 'Grand Salon' },
                          ] as { id: 'all' | AdminActiveArea; label: string }[]
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setPresenceAreaFilter(f.id)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              presenceAreaFilter === f.id
                                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                                : 'text-stone-600 dark:text-stone-400 hover:bg-white/60 dark:hover:bg-stone-800/60 hover:text-stone-900 dark:hover:text-stone-100'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {visiblePresenceList.length === 0 ? (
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
                          const isBanned = activeBansMap.has(rec.uid);
                          const recStaffBadge = rec.uid ? staffBadges.get(rec.uid) ?? null : null;
                          return (
                            <div
                              key={rec.uid}
                              className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs ${
                                recStaffBadge ? getStaffRowClasses(recStaffBadge) : ''
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-stone-900 dark:text-stone-100">
                                    {rec.nickname}
                                  </span>
                                  <StaffBadge badge={recStaffBadge} size="xs" />
                                  {isSelf && (
                                    <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                      (You)
                                    </span>
                                  )}
                                  {isBanned && (
                                    <span className="font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                      [BANNED]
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
                                  <span className="font-mono text-[10px] truncate max-w-[150px]">
                                    {rec.uid}
                                  </span>
                                </div>
                              </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {(() => {
                                  const liveTarget = liveTargetByUid.get(rec.uid);
                                  if (!liveTarget) return null;
                                  const canSpectateTarget =
                                    liveTarget.type === 'room' ? perms.manageLiveRooms : perms.spectateSolo;
                                  if (!canSpectateTarget) return null;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (liveTarget.type === 'chess') {
                                          handleOpenChessSpectate(liveTarget.match);
                                        } else if (liveTarget.type === 'arcade') {
                                          setSpectatingArcadeSession(liveTarget.session);
                                        } else {
                                          setActiveTab('rooms');
                                          setRoomFilter(liveTarget.room.gameType);
                                          void adminFetchRoomPreview(
                                            liveTarget.room.gameType,
                                            liveTarget.room.id
                                          ).then((preview) => {
                                            if (preview) setInspectedRoom(preview);
                                          });
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>Spectate Live</span>
                                    </button>
                                  );
                                })()}
                                {perms.managePms && (
                                  <button
                                    type="button"
                                    disabled={pmBusy || busy}
                                    onClick={() => void handleOpenPmForUser(rec.uid, rec.nickname)}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-800 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-40"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    <span>PM</span>
                                  </button>
                                )}
                                {perms.sendAlerts && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAlertTargetUid(rec.uid);
                                        setAlertTargetGame('all');
                                        setActiveTab('controls');
                                      }}
                                      className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                                    >
                                      <Bell className="w-3 h-3" />
                                      <span>Alert</span>
                                    </button>
                                    {canUseJumpscares && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPrankTarget({
                                            uid: rec.uid,
                                            nickname: rec.nickname,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/35 px-2 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50"
                                        title="Send a jumpscare or prank effect to this player"
                                      >
                                        <Skull className="w-3 h-3" />
                                        <span>Scare</span>
                                      </button>
                                    )}
                                  </>
                                )}
                                {perms.moderateUsers && (
                                  <button
                                    type="button"
                                    disabled={busy || rec.nickname === 'Player'}
                                    onClick={() => void handleResetNickname(rec.uid)}
                                    className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                                  >
                                    <UserX className="w-3 h-3" />
                                    <span>Reset Name</span>
                                  </button>
                                )}
                                {perms.manageXpResets && (
                                  <button
                                    type="button"
                                    disabled={busy || xpResetBusy}
                                    onClick={() => void handleResetPlayerXp(rec.uid)}
                                    className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40"
                                    title="Reset XP for this user"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Reset XP</span>
                                  </button>
                                )}
                                {perms.moderateUsers && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      setEditStatsTarget({ uid: rec.uid, nickname: rec.nickname })
                                    }
                                    className="inline-flex items-center gap-1 rounded-md border border-indigo-200 dark:border-indigo-900 px-2 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 disabled:opacity-40"
                                    title="Edit nickname, title, XP & all game stats for this player"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit Title &amp; XP</span>
                                  </button>
                                )}
                                {perms.moderateUsers && (
                                  confirmRemoveLbUid === `online:${rec.uid}` ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={busy || removingLbUid === rec.uid}
                                        onClick={() => void handleAdminRemoveFromLeaderboard(rec.uid, rec.nickname)}
                                        className="inline-flex items-center gap-1 rounded-md bg-rose-600 hover:bg-rose-700 px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                                      >
                                        {removingLbUid === rec.uid ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Trash2 className="w-3 h-3" />
                                        )}
                                        <span>Confirm</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={removingLbUid === rec.uid}
                                        onClick={() => setConfirmRemoveLbUid(null)}
                                        className="rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-300"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={busy || removingLbUid === rec.uid}
                                      onClick={() => setConfirmRemoveLbUid(`online:${rec.uid}`)}
                                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-900 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40"
                                      title="Remove player from public leaderboards"
                                    >
                                      <UserMinus className="w-3 h-3" />
                                      <span>Remove Board</span>
                                    </button>
                                  )
                                )}
                                {perms.moderateUsers && !isSelf && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setBanTargetUid(rec.uid);
                                      setBanReason('');
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-40"
                                  >
                                    <Ban className="w-3 h-3" />
                                    <span>Ban</span>
                                  </button>
                                )}
                                {perms.moderateUsers && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleRemovePresence(rec.uid)}
                                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-900 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Active Multiplayer Suspensions */}
                    <section className="space-y-2 pt-2">
                      <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                        Active &amp; Recent Multiplayer Bans ({bansList.length})
                      </h3>
                      {bansList.length === 0 ? (
                        <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 px-4 py-3 text-[11px] text-stone-500 dark:text-stone-400">
                          No players currently banned from multiplayer rooms.
                        </div>
                      ) : (
                        <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                          {bansList.map((ban) => {
                            const active = isBanActive(ban, nowMs);
                            return (
                              <div
                                key={ban.uid}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                                      {ban.uid}
                                    </span>
                                    <span
                                      className={`font-mono text-[10px] font-semibold ${
                                        active
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-stone-400'
                                      }`}
                                    >
                                      {ban.expiresAtMs === 0
                                        ? 'Permanent'
                                        : active
                                          ? `Expires ${new Date(ban.expiresAtMs).toLocaleString()}`
                                          : 'Expired'}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                                    Reason: {ban.reason}
                                  </div>
                                </div>
                                {perms.moderateUsers && (
                                  <button
                                    type="button"
                                    disabled={presenceBusyId === ban.uid}
                                    onClick={() => void handleUnban(ban.uid)}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                  >
                                    <ShieldOff className="w-3 h-3" />
                                    <span>Unban</span>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* Public Leaderboard Entries Moderation */}
                    {perms.moderateUsers && (
                      <section className="space-y-3 pt-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Trophy className="w-3.5 h-3.5 text-amber-500" />
                            <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                              Public Leaderboard Entries ({leaderboardEntries.length})
                            </h3>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {confirmPurgeGuests ? (
                              <>
                                <button
                                  type="button"
                                  disabled={purgingGuests}
                                  onClick={() => void handlePurgeGuestAndPlayerEntries()}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50 whitespace-nowrap"
                                >
                                  {purgingGuests ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3 h-3" />
                                  )}
                                  <span>Confirm Delete ({guestPlayerLbCount})</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={purgingGuests}
                                  onClick={() => setConfirmPurgeGuests(false)}
                                  className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={purgingGuests || leaderboardLoading}
                                onClick={() => setConfirmPurgeGuests(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/35 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-50 whitespace-nowrap"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>
                                  Delete Guest / Player{guestPlayerLbCount > 0 ? ` (${guestPlayerLbCount})` : ''}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={leaderboardLoading}
                              onClick={() => void handleLoadLeaderboardEntries()}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap"
                            >
                              {leaderboardLoading ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3 h-3" />
                              )}
                              <span>{leaderboardLoaded ? 'Refresh Entries' : 'Load Entries'}</span>
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/30 text-xs">
                          <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300 shrink-0 font-medium text-[11px]">
                            <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            <span>Target UID:</span>
                          </div>
                          <input
                            type="text"
                            value={directRemoveLbUid}
                            onChange={(e) => setDirectRemoveLbUid(e.target.value)}
                            placeholder="Paste UID to edit stats or remove from leaderboards..."
                            className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 font-mono text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-rose-500"
                          />
                          <button
                            type="button"
                            disabled={!directRemoveLbUid.trim()}
                            onClick={() =>
                              setEditStatsTarget({ uid: directRemoveLbUid.trim() })
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 px-3.5 py-1.5 font-semibold text-indigo-700 dark:text-indigo-300 text-xs disabled:opacity-40 transition-colors whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit Title &amp; XP</span>
                          </button>
                          {perms.sendAlerts && canUseJumpscares && (
                            <button
                              type="button"
                              disabled={!directRemoveLbUid.trim()}
                              onClick={() =>
                                setPrankTarget({ uid: directRemoveLbUid.trim() })
                              }
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 px-3.5 py-1.5 font-semibold text-red-700 dark:text-red-300 text-xs disabled:opacity-40 transition-colors whitespace-nowrap"
                            >
                              <Skull className="w-3.5 h-3.5" />
                              <span>Scare</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!directRemoveLbUid.trim() || removingLbUid === directRemoveLbUid.trim()}
                            onClick={() => void handleAdminRemoveFromLeaderboard(directRemoveLbUid)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-1.5 font-semibold text-white text-xs disabled:opacity-40 transition-colors whitespace-nowrap"
                          >
                            {removingLbUid === directRemoveLbUid.trim() ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>Remove Entry</span>
                          </button>
                        </div>

                        <div className="relative w-full">
                          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={leaderboardSearch}
                            onChange={(e) => setLeaderboardSearch(e.target.value)}
                            placeholder="Search leaderboard entries by nickname, title, or UID..."
                            className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 pl-8 pr-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                          />
                        </div>

                        {leaderboardLoading && leaderboardEntries.length === 0 ? (
                          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 px-4 py-6 text-center text-xs text-stone-500 dark:text-stone-400 flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Loading leaderboard entries…</span>
                          </div>
                        ) : filteredLeaderboardEntries.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 px-4 py-5 text-center text-[11px] text-stone-500 dark:text-stone-400">
                            {leaderboardEntries.length === 0
                              ? 'No public leaderboard entries found.'
                              : 'No leaderboard entries match your search.'}
                          </div>
                        ) : (
                          <div className="max-h-72 overflow-y-auto divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800">
                            {filteredLeaderboardEntries.map((entry, idx) => {
                              const entryStaffBadge = entry.uid ? staffBadges.get(entry.uid) ?? null : null;
                              return (
                              <div
                                key={entry.uid}
                                className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs ${
                                  entryStaffBadge ? getStaffRowClasses(entryStaffBadge) : ''
                                }`}
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-[11px] text-stone-400 dark:text-stone-500">
                                      #{idx + 1}
                                    </span>
                                    <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                      {entry.nickname}
                                    </span>
                                    <StaffBadge badge={entryStaffBadge} size="xs" />
                                    {entry.title && (
                                      <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                                        &ldquo;{entry.title}&rdquo;
                                      </span>
                                    )}
                                    <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                      {entry.xp.toLocaleString()} XP
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-stone-500 dark:text-stone-400">
                                    <span className="truncate max-w-[200px]">{entry.uid}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="uppercase">{entry.accountType}</span>
                                    {entry.updatedAtMs > 0 && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{new Date(entry.updatedAtMs).toLocaleDateString()}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                <div className="shrink-0 flex items-center gap-1.5">
                                  {confirmRemoveLbUid === entry.uid ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={removingLbUid === entry.uid}
                                        onClick={() =>
                                          void handleAdminRemoveFromLeaderboard(entry.uid, entry.nickname)
                                        }
                                        className="inline-flex items-center gap-1 rounded-md bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                                      >
                                        {removingLbUid === entry.uid ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Trash2 className="w-3 h-3" />
                                        )}
                                        <span>Confirm</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={removingLbUid === entry.uid}
                                        onClick={() => setConfirmRemoveLbUid(null)}
                                        className="rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-300"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <>
                                      {perms.sendAlerts && canUseJumpscares && (
                                        <button
                                          type="button"
                                          disabled={removingLbUid === entry.uid}
                                          onClick={() =>
                                            setPrankTarget({
                                              uid: entry.uid,
                                              nickname: entry.nickname,
                                            })
                                          }
                                          className="inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/35 px-2.5 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 disabled:opacity-40"
                                        >
                                          <Skull className="w-3 h-3" />
                                          <span>Scare</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={removingLbUid === entry.uid}
                                        onClick={() =>
                                          setEditStatsTarget({
                                            uid: entry.uid,
                                            nickname: entry.nickname,
                                            entry,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200 dark:border-indigo-900 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-40"
                                      >
                                        <Pencil className="w-3 h-3" />
                                        <span>Edit Title &amp; XP</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={removingLbUid === entry.uid}
                                        onClick={() => setConfirmRemoveLbUid(entry.uid)}
                                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-900 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40"
                                      >
                                        <UserMinus className="w-3 h-3" />
                                        <span>Remove</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Tab 3: Live Room Moderator & Match Preview */}
            {activeTab === 'rooms' && (
              <div className="p-6 space-y-4 max-h-[68vh] overflow-y-auto">
                {!perms.manageLiveRooms ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-4 flex items-start gap-3 text-xs text-stone-600 dark:text-stone-300">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      Live room moderation &amp; inspection is restricted for your role (<span className="font-semibold">{adminStatus.roleName || 'Moderator'}</span>).
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1 overflow-x-auto sq8-no-scrollbar max-w-full">
                        {(
                          [
                            {
                              id: 'all',
                              label: `All (${chessRooms.length + poolRooms.length + driftRooms.length + sketchRooms.length})`,
                            },
                            { id: 'chess', label: `Chess (${chessRooms.length})` },
                            { id: 'pool', label: `Pool (${poolRooms.length})` },
                            { id: 'drift', label: `Apex GT (${driftRooms.length})` },
                            { id: 'sketch', label: `SketchRush (${sketchRooms.length})` },
                          ] as { id: 'all' | AdminRoomGameType; label: string }[]
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setRoomFilter(f.id)}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                              roomFilter === f.id
                                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                                : 'text-stone-600 dark:text-stone-400 hover:bg-white/60 dark:hover:bg-stone-800/60 hover:text-stone-900 dark:hover:text-stone-100'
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

                    {/* Live Match Preview Drawer */}
                    {inspectedRoom && (
                      <div className="rounded-xl border border-emerald-300/80 dark:border-emerald-800/70 bg-stone-50/80 dark:bg-stone-900/70 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                            Live Match Preview ·{' '}
                            <span className="font-mono">{inspectedRoom.id}</span> (
                            {inspectedRoom.gameType.toUpperCase()})
                          </div>
                          <button
                            type="button"
                            onClick={() => setInspectedRoom(null)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Close Preview</span>
                          </button>
                        </div>

                        {inspectedRoom.gameType === 'chess' && inspectedRoom.chess && (
                          <div className="flex flex-col sm:flex-row gap-4 items-start">
                            <div className="w-[190px] shrink-0">
                              <ChessBoard
                                fen={inspectedRoom.chess.fen}
                                flipped={false}
                                canInteract={false}
                                activeTurn={inspectedRoom.chess.turn}
                                humanColor="w"
                                lastMove={null}
                                checkedKingSquare={null}
                                theme="tournament"
                                pieceSet="classic"
                                soundEnabled={false}
                                pendingPromotion={null}
                                onAttemptMove={() => {}}
                                onSelectPromotion={() => {}}
                                onCancelPromotion={() => {}}
                                isReviewingHistory={false}
                                onJumpToLive={() => {}}
                              />
                            </div>
                            <div className="space-y-1.5 text-xs min-w-0 flex-1">
                              <div className="font-semibold text-stone-900 dark:text-stone-100">
                                {inspectedRoom.hostName} vs {inspectedRoom.guestName || 'Open Seat'}
                              </div>
                              <div className="font-mono text-[11px] text-stone-600 dark:text-stone-300 tabular-nums">
                                Variant: {inspectedRoom.chess.variant} · Turn:{' '}
                                {inspectedRoom.chess.turn === 'w' ? 'White' : 'Black'} · Ply{' '}
                                {inspectedRoom.chess.ply}
                              </div>
                              <div className="font-mono text-[11px] text-stone-600 dark:text-stone-300 tabular-nums">
                                White Clock: {Math.round(inspectedRoom.chess.whiteClockMs / 1000)}s · Black Clock:{' '}
                                {Math.round(inspectedRoom.chess.blackClockMs / 1000)}s
                              </div>
                              {inspectedRoom.chess.lastMoveSan && (
                                <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                                  Last Move: {inspectedRoom.chess.lastMoveSan}
                                </div>
                              )}
                              {inspectedRoom.chess.endHeadline && (
                                <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                  {inspectedRoom.chess.endHeadline}
                                </div>
                              )}
                              <div className="font-mono text-[10px] text-stone-400 break-all">
                                FEN: {inspectedRoom.chess.fen}
                              </div>
                            </div>
                          </div>
                        )}

                        {inspectedRoom.gameType === 'pool' && inspectedRoom.pool && (
                          <div className="space-y-1 text-xs text-stone-700 dark:text-stone-300">
                            <div className="font-semibold text-stone-900 dark:text-stone-100">
                              {inspectedRoom.hostName} vs {inspectedRoom.guestName || 'Open Table'} ({inspectedRoom.pool.mode})
                            </div>
                            <div className="font-mono text-[11px] tabular-nums">
                              Turn: Player {inspectedRoom.pool.turn} · Shots: {inspectedRoom.pool.shotCount} · Balls on Table: {inspectedRoom.pool.activeBallCount} · Ball in Hand: {inspectedRoom.pool.ballInHand ? 'Yes' : 'No'}
                            </div>
                            <div className="text-[11px] text-stone-600 dark:text-stone-400">
                              Table status: {inspectedRoom.pool.lastStatusText || 'Waiting'}
                            </div>
                          </div>
                        )}

                        {inspectedRoom.gameType === 'drift' && inspectedRoom.drift && (
                          <div className="space-y-1 text-xs text-stone-700 dark:text-stone-300">
                            <div className="font-semibold text-stone-900 dark:text-stone-100">
                              {inspectedRoom.hostName} vs {inspectedRoom.guestName || 'Open Grid'}
                            </div>
                            <div className="font-mono text-[11px] tabular-nums">
                              Circuit: {inspectedRoom.drift.trackId} · Laps: {inspectedRoom.drift.laps} · Classes: {inspectedRoom.drift.hostCarClass || '—'} vs {inspectedRoom.drift.guestCarClass || '—'}
                            </div>
                            {inspectedRoom.drift.winnerName && (
                              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                Winner: {inspectedRoom.drift.winnerName} ({inspectedRoom.drift.endReason})
                              </div>
                            )}
                          </div>
                        )}
                        {inspectedRoom.gameType === 'sketch' &&
                          inspectedRoom.sketch &&
                          (() => {
                            const sk = liveSketchRoom ?? {
                              id: inspectedRoom.id,
                              status: inspectedRoom.status,
                              visibility: inspectedRoom.visibility,
                              hostUid: inspectedRoom.hostUid,
                              hostName: inspectedRoom.hostName,
                              ...inspectedRoom.sketch,
                            };
                            const secRemaining =
                              sk.turnEndsAtMs > 0
                                ? Math.max(0, Math.ceil((sk.turnEndsAtMs - nowMs) / 1000))
                                : 0;
                            const secretWord =
                              liveSketchSecret &&
                              liveSketchSecret.turnSeq === sk.turnSeq &&
                              liveSketchSecret.chosenWord
                                ? liveSketchSecret.chosenWord
                                : '';
                            return (
                              <div className="space-y-3 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="font-semibold text-stone-900 dark:text-stone-100">
                                    Host: {sk.hostName} · {sk.playerCount}/{sk.maxPlayers} players · Pack:{' '}
                                    <span className="uppercase font-mono">{sk.wordPack}</span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                                    <span className="rounded bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                      Round {sk.currentRound}/{sk.totalRounds} · {sk.phase}
                                    </span>
                                    {(sk.phase === 'choosing' ||
                                      sk.phase === 'drawing' ||
                                      sk.phase === 'round-end') && (
                                      <span className="rounded bg-stone-200 dark:bg-stone-800 px-2 py-0.5 font-bold text-stone-800 dark:text-stone-200">
                                        {secRemaining}s
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {(secretWord || sk.wordHint || sk.wordReveal) && (
                                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 px-3 py-2 font-mono text-[11px]">
                                    {secretWord && (
                                      <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                        Secret Word: {secretWord.toUpperCase()}
                                      </span>
                                    )}
                                    {sk.wordHint && (
                                      <span className="text-stone-600 dark:text-stone-300 tracking-widest">
                                        Hint: {sk.wordHint}
                                      </span>
                                    )}
                                    {sk.wordReveal && (
                                      <span className="text-sky-700 dark:text-sky-400 font-bold">
                                        Revealed: {sk.wordReveal.toUpperCase()}
                                      </span>
                                    )}
                                    {sk.drawerName && (
                                      <span className="text-stone-500 dark:text-stone-400 ml-auto">
                                        Drawer: {sk.drawerName}
                                      </span>
                                    )}
                                  </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                                  <div className="md:col-span-7">
                                    <SketchCanvasBoard
                                      canDraw={false}
                                      compactSpectator
                                      strokes={liveSketchStrokes}
                                      clearSeq={sk.clearSeq}
                                      turnSeq={sk.turnSeq}
                                      onCommitStroke={() => {}}
                                      statusBanner={sk.lastStatusText || null}
                                    />
                                  </div>

                                  <div className="md:col-span-5 space-y-2.5">
                                    <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 overflow-hidden">
                                      <div className="px-3 py-1.5 border-b border-stone-200/70 dark:border-stone-800/70 font-mono text-[10px] font-bold uppercase text-stone-500 dark:text-stone-400">
                                        Players ({liveSketchPlayers.length})
                                      </div>
                                      <div className="divide-y divide-stone-200/60 dark:divide-stone-800/60 max-h-36 overflow-y-auto">
                                        {liveSketchPlayers.length === 0 ? (
                                          <div className="px-3 py-2 text-[11px] text-stone-400">
                                            No active player seats
                                          </div>
                                        ) : (
                                          liveSketchPlayers.map((p) => {
                                            const pDraw =
                                              sk.status === 'active' && sk.drawerUid === p.uid;
                                            const pSolved = sk.guessedUids.includes(p.uid);
                                            return (
                                              <div
                                                key={p.uid}
                                                className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]"
                                              >
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                  <span
                                                    className="h-2.5 w-2.5 rounded-full shrink-0"
                                                    style={{ backgroundColor: p.avatarColor }}
                                                  />
                                                  <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                                    {p.nickname}
                                                  </span>
                                                  {pDraw && (
                                                    <span className="font-mono text-[9px] font-bold text-amber-600 dark:text-amber-400">
                                                      DRAW
                                                    </span>
                                                  )}
                                                  {pSolved && (
                                                    <span className="font-mono text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                                                      SOLVED
                                                    </span>
                                                  )}
                                                </div>
                                                <span className="font-mono font-bold text-stone-700 dark:text-stone-300 tabular-nums">
                                                  {p.score}
                                                </span>
                                              </div>
                                            );
                                          })
                                        )}
                                      </div>
                                    </div>

                                    <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 overflow-hidden">
                                      <div className="px-3 py-1.5 border-b border-stone-200/70 dark:border-stone-800/70 font-mono text-[10px] font-bold uppercase text-stone-500 dark:text-stone-400">
                                        Live Guesses &amp; Chat
                                      </div>
                                      <div className="p-2 space-y-1 max-h-36 overflow-y-auto text-[11px]">
                                        {liveSketchMessages.length === 0 ? (
                                          <div className="text-stone-400 px-1 py-2 text-center">
                                            No messages yet
                                          </div>
                                        ) : (
                                          liveSketchMessages.slice(-16).map((m) => (
                                            <div
                                              key={m.id}
                                              className={`rounded px-2 py-0.5 break-words ${
                                                m.kind === 'correct'
                                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                                  : m.kind === 'system'
                                                    ? 'text-stone-400 italic'
                                                    : 'text-stone-700 dark:text-stone-300'
                                              }`}
                                            >
                                              {m.kind === 'chat' ? `${m.senderName}: ${m.text}` : m.text}
                                            </div>
                                          ))
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                      </div>
                    )}

                    {allRooms.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 py-8 text-center text-xs text-stone-500 dark:text-stone-400">
                        No active or recent multiplayer rooms found.
                      </div>
                    ) : (
                      <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                        {allRooms.map((room) => {
                          const key = `${room.gameType}-${room.id}`;
                          const busy = roomBusyId === key;
                          const inspecting = inspectLoadingKey === key;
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
                                  {room.gameType === 'sketch'
                                    ? `${room.hostName} · ${room.guestName} · ${room.detail}`
                                    : `${room.hostName} vs ${room.guestName || 'Waiting…'} · ${room.detail}`}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={inspecting}
                                  onClick={() => void handleInspectRoom(room)}
                                  className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                                >
                                  {inspecting ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Eye className="w-3 h-3" />
                                  )}
                                  <span>Preview</span>
                                </button>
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

            {/* Tab 4: Player Feedback & Bug/Abuse Inbox */}
            {activeTab === 'inbox' && (
              <div className="p-6 space-y-4 max-h-[68vh] overflow-y-auto">
                {!perms.manageInbox ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-4 flex items-start gap-3 text-xs text-stone-600 dark:text-stone-300">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      Player report &amp; bug inbox triage is restricted for your role (<span className="font-semibold">{adminStatus.roleName || 'Moderator'}</span>).
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs font-bold text-stone-900 dark:text-stone-100">
                        <Inbox className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                        <span>Player Reports &amp; Feedback Inbox</span>
                      </div>

                      <div className="inline-flex items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                        {(
                          [
                            { id: 'open', label: `Open (${openReportsCount})` },
                            { id: 'resolved', label: 'Resolved' },
                            { id: 'dismissed', label: 'Dismissed' },
                            { id: 'all', label: `All (${reportsList.length})` },
                          ] as { id: 'all' | FeedbackReportStatus; label: string }[]
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setReportFilter(f.id)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap tabular-nums ${
                              reportFilter === f.id
                                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                                : 'text-stone-600 dark:text-stone-400'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredReports.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 py-10 text-center text-xs text-stone-500 dark:text-stone-400">
                        No reports in this folder right now.
                      </div>
                    ) : (
                      <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                        {filteredReports.map((rep) => {
                          const busy = reportBusyId === rep.id;
                          const isAutoAbuse = rep.subject.startsWith('[AUTO-ABUSE]');
                          return (
                            <div
                              key={rep.id}
                              className={`p-4 space-y-2 text-xs ${
                                isAutoAbuse
                                  ? 'bg-rose-50/70 dark:bg-rose-950/25 border-l-4 border-l-rose-500'
                                  : ''
                              }`}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {isAutoAbuse ? (
                                      <span className="font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-600 text-white">
                                        AUTO-ABUSE
                                      </span>
                                    ) : (
                                      <span className="font-mono text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                                        {rep.category}
                                      </span>
                                    )}
                                    <span aria-hidden="true" className="text-stone-400">·</span>
                                    <span className="font-bold text-stone-900 dark:text-stone-100">
                                      {rep.subject}
                                    </span>
                                    <span aria-hidden="true" className="text-stone-400">·</span>
                                    <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                                      {AREA_LABELS[rep.gameArea]}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                                    From {rep.reporterName} ({rep.reporterUid.slice(0, 8)}…) on {rep.host} · {formatRelativeSeconds(rep.createdAtMs, nowMs)}
                                    {rep.reportedUid && ` · Ref: ${rep.reportedUid}`}
                                  </div>
                                </div>

                                <span
                                  className={`font-mono text-[10px] font-bold uppercase ${
                                    rep.status === 'open'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : rep.status === 'resolved'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-stone-400'
                                  }`}
                                >
                                  {rep.status}
                                </span>
                              </div>

                              <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-wrap">
                                {rep.message}
                              </p>

                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {rep.status !== 'resolved' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleTriageReport(rep.id, 'resolved')}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Resolve</span>
                                  </button>
                                )}
                                {rep.status !== 'dismissed' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleTriageReport(rep.id, 'dismissed')}
                                    className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                                  >
                                    <Flag className="w-3 h-3" />
                                    <span>Dismiss</span>
                                  </button>
                                )}
                                {perms.managePms && (
                                  <button
                                    type="button"
                                    disabled={pmBusy || busy}
                                    onClick={() =>
                                      void handleOpenPmForUser(rep.reporterUid, rep.reporterName)
                                    }
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-40"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    <span>PM Reporter</span>
                                  </button>
                                )}
                                {perms.moderateUsers && rep.reporterUid && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      setEditStatsTarget({
                                        uid: rep.reporterUid,
                                        nickname: rep.reporterName,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-md border border-indigo-200 dark:border-indigo-900 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 disabled:opacity-40 whitespace-nowrap"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit Reporter</span>
                                  </button>
                                )}
                                {rep.reportedUid && (
                                  <>
                                    {perms.sendAlerts && canUseJumpscares && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          setPrankTarget({
                                            uid: rep.reportedUid,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/35 px-2.5 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 disabled:opacity-40 whitespace-nowrap"
                                      >
                                        <Skull className="w-3 h-3" />
                                        <span>Scare Reported</span>
                                      </button>
                                    )}
                                    {perms.moderateUsers && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          setEditStatsTarget({
                                            uid: rep.reportedUid,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200 dark:border-indigo-900 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 disabled:opacity-40 whitespace-nowrap"
                                      >
                                        <Pencil className="w-3 h-3" />
                                        <span>Edit Reported</span>
                                      </button>
                                    )}
                                    {perms.managePms && (
                                      <button
                                        type="button"
                                        disabled={pmBusy || busy}
                                        onClick={() => void handleOpenPmForUser(rep.reportedUid)}
                                        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-40"
                                      >
                                        <MessageSquare className="w-3 h-3" />
                                        <span>PM Reported</span>
                                      </button>
                                    )}
                                    {perms.viewOnlineUsers && perms.moderateUsers && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setBanTargetUid(rep.reportedUid);
                                          setActiveTab('presence');
                                        }}
                                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                      >
                                        <Ban className="w-3 h-3" />
                                        <span>Inspect UID</span>
                                      </button>
                                    )}
                                  </>
                                )}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteReport(rep.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-900 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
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

            {/* Tab 4b: Private Messages (1-on-1 Direct Chats) */}
            {activeTab === 'pms' && (
              <div className="p-6 space-y-4 max-h-[68vh] overflow-y-auto text-xs">
                {!perms.managePms ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-4 flex items-start gap-3 text-xs text-stone-600 dark:text-stone-300">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      Private admin-to-player support threads are restricted for your role (<span className="font-semibold">{adminStatus.roleName || 'Moderator'}</span>).
                    </div>
                  </div>
                ) : (
                  <>
                    <form
                      onSubmit={(e) => void handleStartManualPm(e)}
                      className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center gap-2 font-bold text-stone-900 dark:text-stone-100">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                        <span>Start New PM by UID</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                        <input
                          type="text"
                          value={pmStartUid}
                          onChange={(e) => setPmStartUid(e.target.value)}
                          placeholder="Player Firebase UID"
                          className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 font-mono text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                        />
                        <input
                          type="text"
                          value={pmStartName}
                          onChange={(e) => setPmStartName(e.target.value)}
                          placeholder="Nickname (optional)"
                          className="sm:col-span-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                        />
                        <input
                          type="text"
                          value={pmStartInitialMsg}
                          onChange={(e) => setPmStartInitialMsg(e.target.value)}
                          placeholder="Opening message (optional)"
                          className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                        />
                        <button
                          type="submit"
                          disabled={pmBusy || !pmStartUid.trim()}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Open PM</span>
                        </button>
                      </div>
                    </form>

                    {pmThreads.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 py-10 text-center text-xs text-stone-500 dark:text-stone-400">
                        No private admin-to-player threads yet. Click <span className="font-semibold">PM</span> next to any player in Online Users or Inbox, or enter a UID above.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-5 divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden bg-white dark:bg-stone-900 max-h-[420px] overflow-y-auto">
                          {pmThreads.map((t) => {
                            const selected = t.id === selectedPmChatId;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setSelectedPmChatId(t.id)}
                                className={`w-full text-left px-3.5 py-3 transition-colors space-y-1 ${
                                  selected
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                                    : 'hover:bg-stone-50 dark:hover:bg-stone-800/50'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                    {t.playerName}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {t.unreadForAdmin > 0 && (
                                      <span className="rounded bg-emerald-700 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                                        {t.unreadForAdmin} new
                                      </span>
                                    )}
                                    <span
                                      className={`font-mono text-[10px] font-bold uppercase ${
                                        t.status === 'open'
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-stone-400'
                                      }`}
                                    >
                                      {t.status}
                                    </span>
                                  </div>
                                </div>
                                <div className="text-[11px] text-stone-600 dark:text-stone-300 truncate">
                                  {t.lastMessageText || 'No messages yet'}
                                </div>
                                <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-stone-400">
                                  <span className="truncate">{t.playerUid.slice(0, 12)}…</span>
                                  <span className="tabular-nums shrink-0">
                                    {formatRelativeSeconds(t.updatedAtMs, nowMs)}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        <div className="md:col-span-7 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col">
                          {!selectedPmThread ? (
                            <div className="p-8 text-center text-stone-500 dark:text-stone-400">
                              Select a conversation from the left.
                            </div>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-stone-200/80 dark:border-stone-800/80 bg-stone-50/70 dark:bg-stone-900/60">
                                <div className="min-w-0">
                                  <div className="font-bold text-stone-900 dark:text-stone-100 truncate">
                                    {selectedPmThread.playerName}
                                  </div>
                                  <div className="font-mono text-[10px] text-stone-500 dark:text-stone-400 truncate">
                                    UID: {selectedPmThread.playerUid}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {perms.moderateUsers && (
                                    <button
                                      type="button"
                                      disabled={pmBusy}
                                      onClick={() =>
                                        setEditStatsTarget({
                                          uid: selectedPmThread.playerUid,
                                          nickname: selectedPmThread.playerName,
                                        })
                                      }
                                      title="Edit nickname, title, XP & stats"
                                      className="inline-flex items-center gap-1 rounded-md border border-indigo-200 dark:border-indigo-900 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 disabled:opacity-45 whitespace-nowrap"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      <span>Edit Player</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={pmBusy}
                                    onClick={() =>
                                      void handleTogglePmStatus(
                                        selectedPmThread.id,
                                        selectedPmThread.status === 'open' ? 'closed' : 'open'
                                      )
                                    }
                                    className="rounded-md border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-45"
                                  >
                                    {selectedPmThread.status === 'open' ? 'Close Thread' : 'Reopen'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={pmBusy}
                                    onClick={() => void handleDeletePmThread(selectedPmThread.id)}
                                    aria-label="Delete PM thread"
                                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-900 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-45"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              <div className="p-4 space-y-2.5 h-64 overflow-y-auto bg-stone-50/40 dark:bg-stone-950/30">
                                {pmMessages.length === 0 ? (
                                  <div className="h-full flex items-center justify-center text-center text-stone-400 dark:text-stone-500">
                                    No messages sent yet. Type below to message {selectedPmThread.playerName}.
                                  </div>
                                ) : (
                                  pmMessages.map((m) => {
                                    const isAdminMsg = m.senderRole === 'admin';
                                    return (
                                      <div
                                        key={m.id}
                                        className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}
                                      >
                                        <div className="flex items-center gap-1.5 mb-0.5 text-[10px] text-stone-500 dark:text-stone-400">
                                          <span className="font-semibold text-stone-700 dark:text-stone-300">
                                            {isAdminMsg ? `${m.senderName} (Admin)` : m.senderName}
                                          </span>
                                          {m.createdAtMs > 0 && (
                                            <>
                                              <span aria-hidden="true">·</span>
                                              <span className="font-mono tabular-nums">
                                                {formatRelativeSeconds(m.createdAtMs, nowMs)}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                        <div
                                          className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed break-words ${
                                            isAdminMsg
                                              ? 'bg-emerald-700 text-white'
                                              : 'border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100'
                                          }`}
                                        >
                                          {m.text}
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                              </div>

                              <form
                                onSubmit={(e) => void handleSendAdminPmReply(e)}
                                className="p-3 border-t border-stone-200/80 dark:border-stone-800/80 flex items-center gap-2 bg-white dark:bg-stone-900"
                              >
                                <input
                                  type="text"
                                  value={pmReplyDraft}
                                  maxLength={500}
                                  disabled={pmBusy}
                                  onChange={(e) => setPmReplyDraft(e.target.value)}
                                  placeholder={`Message ${selectedPmThread.playerName}…`}
                                  className="flex-1 min-w-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                                />
                                <button
                                  type="submit"
                                  disabled={pmBusy || !pmReplyDraft.trim()}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-45 whitespace-nowrap shrink-0"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>Send</span>
                                </button>
                              </form>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Tab 5: Immutable Admin Audit Log */}
            {activeTab === 'audit' && (
              <div className="p-6 space-y-4 max-h-[68vh] overflow-y-auto">
                {!perms.viewAuditLog ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-4 flex items-start gap-3 text-xs text-stone-600 dark:text-stone-300">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      Viewing the immutable admin audit log is restricted for your role (<span className="font-semibold">{adminStatus.roleName || 'Moderator'}</span>).
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-stone-900 dark:text-stone-100">
                        <ClipboardList className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                        <span>Immutable Moderation &amp; Live-Ops Log</span>
                      </div>

                      <div className="relative sm:w-64">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={auditSearch}
                          onChange={(e) => setAuditSearch(e.target.value)}
                          placeholder="Filter action, target, or actor..."
                          className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 pl-8 pr-3 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                        />
                      </div>
                    </div>

                    {filteredAuditLogs.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 py-8 text-center text-xs text-stone-500 dark:text-stone-400">
                        No admin audit entries recorded yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                        {filteredAuditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                  {log.action}
                                </span>
                                {log.target && (
                                  <>
                                    <span aria-hidden="true" className="text-stone-400">→</span>
                                    <span className="font-mono text-[11px] text-stone-800 dark:text-stone-200">
                                      {log.target}
                                    </span>
                                  </>
                                )}
                              </div>
                              <div className="text-[11px] text-stone-600 dark:text-stone-400">
                                {log.detail}
                              </div>
                            </div>

                            <div className="text-right font-mono text-[10px] text-stone-500 dark:text-stone-400 tabular-nums shrink-0">
                              <div>{log.actorEmail}</div>
                              <div>
                                {log.createdAtMs
                                  ? formatRelativeSeconds(log.createdAtMs, nowMs)
                                  : 'Just now'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Tab 6: Admin Roles, Permissions & Cross-Site Sync */}
            {activeTab === 'access' && (
              <div className="p-6 space-y-6 max-h-[68vh] overflow-y-auto text-xs">
                {/* Signed-in Role Summary for non-owner delegated admins */}
                {!adminStatus.isOwner && (
                  <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/60 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-stone-900 dark:text-stone-100">
                        <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                        <span>Your Role: {adminStatus.roleName || 'Moderator'}</span>
                      </div>
                      <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                        {Object.values(perms).filter(Boolean).length}/{ADMIN_PERMISSION_DEFINITIONS.length} permissions enabled
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      The site owner controls what your role can and cannot access. Disabled capabilities are enforced both here and in Firestore rules.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ADMIN_PERMISSION_DEFINITIONS.map((def) => {
                        const allowed = perms[def.key];
                        return (
                          <div
                            key={def.key}
                            className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 ${
                              allowed
                                ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/25'
                                : 'border-stone-200/80 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 opacity-75'
                            }`}
                          >
                            {allowed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                                <span>{def.label}</span>
                                <span
                                  className={`font-mono text-[9px] uppercase ${
                                    allowed
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-stone-400'
                                  }`}
                                >
                                  {allowed ? 'Allowed' : 'Blocked'}
                                </span>
                              </div>
                              <div className="text-[10px] text-stone-500 dark:text-stone-400 leading-snug">
                                {def.description}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {adminStatus.isOwner && (
                  <>
                    {/* Owner Section 1: Custom Admin Roles Builder */}
                    <section className="space-y-3.5 pb-6 border-b border-stone-200/80 dark:border-stone-800/80">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 font-bold text-stone-900 dark:text-stone-100">
                            <SlidersHorizontal className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                            <span>Custom Admin Roles</span>
                          </div>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                            Create reusable roles defining exactly what delegated admins can and cannot do. Updating a role automatically syncs every member assigned to it.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={roleEditorOpen ? () => setRoleEditorOpen(false) : handleStartNewRole}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                        >
                          {roleEditorOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          <span>{roleEditorOpen ? 'Close Builder' : 'Create Custom Role'}</span>
                        </button>
                      </div>

                      {/* Quick Role Templates */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 mr-1">
                          Quick Templates:
                        </span>
                        {ADMIN_ROLE_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleLoadRolePreset(preset.id)}
                            className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                          >
                            + {preset.name}
                          </button>
                        ))}
                      </div>

                      {/* Role Builder Form */}
                      {roleEditorOpen && (
                        <form
                          onSubmit={(e) => void handleSaveRoleSubmit(e)}
                          className="rounded-xl border border-emerald-300/80 dark:border-emerald-800/70 bg-stone-50/80 dark:bg-stone-900/70 p-4 space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-stone-900 dark:text-stone-100">
                              {editingRoleId ? `Edit Role: ${roleNameInput}` : 'New Custom Admin Role'}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setRolePermsDraft({ ...OWNER_FULL_PERMISSIONS })}
                                className="rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-2 py-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                              >
                                Allow All
                              </button>
                              <button
                                type="button"
                                onClick={() => setRolePermsDraft({ ...EMPTY_ADMIN_PERMISSIONS })}
                                className="rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-2 py-1 text-[10px] font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700"
                              >
                                Block All
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                            <input
                              type="text"
                              required
                              maxLength={40}
                              value={roleNameInput}
                              onChange={(e) => setRoleNameInput(e.target.value)}
                              placeholder="Role name (e.g. Support Agent)"
                              className="sm:col-span-4 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                            />
                            <input
                              type="text"
                              maxLength={160}
                              value={roleDescInput}
                              onChange={(e) => setRoleDescInput(e.target.value)}
                              placeholder="Short description of what this role handles..."
                              className="sm:col-span-5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                            />
                            <div className="sm:col-span-3 flex items-center justify-between gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5">
                              <span className="text-[10px] font-medium text-stone-500">Badge</span>
                              <div className="flex items-center gap-1.5">
                                {(Object.keys(ROLE_COLOR_CLASSES) as AdminRoleColor[]).map((col) => (
                                  <button
                                    key={col}
                                    type="button"
                                    aria-label={ROLE_COLOR_CLASSES[col].label}
                                    onClick={() => setRoleColorInput(col)}
                                    className={`w-4 h-4 rounded-full ${ROLE_COLOR_CLASSES[col].dot} transition-transform ${
                                      roleColorInput === col
                                        ? `ring-2 ring-offset-2 ring-offset-white dark:ring-offset-stone-900 ${ROLE_COLOR_CLASSES[col].ring} scale-110`
                                        : 'opacity-55 hover:opacity-100'
                                    }`}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Grouped Can / Cannot Matrix */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {PERMISSION_CATEGORIES.map((category) => {
                              const items = ADMIN_PERMISSION_DEFINITIONS.filter(
                                (d) => d.category === category
                              );
                              return (
                                <div
                                  key={category}
                                  className="rounded-lg border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-950/60 p-3 space-y-2"
                                >
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                    {category}
                                  </div>
                                  <div className="space-y-1.5">
                                    {items.map((def) => {
                                      const enabled = rolePermsDraft[def.key];
                                      return (
                                        <button
                                          key={def.key}
                                          type="button"
                                          onClick={() =>
                                            setRolePermsDraft((prev) => ({
                                              ...prev,
                                              [def.key]: !prev[def.key],
                                            }))
                                          }
                                          className={`w-full text-left flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                                            enabled
                                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25'
                                              : 'border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/40'
                                          }`}
                                        >
                                          <div className="min-w-0">
                                            <div className="font-semibold text-[11px] text-stone-900 dark:text-stone-100">
                                              {def.label}
                                            </div>
                                            <div className="text-[10px] text-stone-500 dark:text-stone-400 leading-snug">
                                              {def.description}
                                            </div>
                                          </div>
                                          <span
                                            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                                              enabled
                                                ? 'bg-emerald-600 text-white'
                                                : 'bg-stone-200 dark:bg-stone-800 text-stone-500 dark:text-stone-400'
                                            }`}
                                          >
                                            {enabled ? 'CAN' : 'CANNOT'}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setRoleEditorOpen(false);
                                setEditingRoleId(null);
                              }}
                              className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={roleBusy || !roleNameInput.trim()}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                            >
                              {roleBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              <span>{editingRoleId ? 'Save Role & Sync Members' : 'Save Role'}</span>
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Saved Custom Roles List */}
                      {adminRoles.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 px-4 py-5 text-center text-[11px] text-stone-500 dark:text-stone-400">
                          No custom roles created yet. Click a Quick Template or <span className="font-semibold">Create Custom Role</span> above to define fine-grained admin roles.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {adminRoles.map((role) => {
                            const style = ROLE_COLOR_CLASSES[role.color] ?? ROLE_COLOR_CLASSES.emerald;
                            const allowedList = ADMIN_PERMISSION_DEFINITIONS.filter(
                              (d) => role.permissions[d.key]
                            );
                            const blockedCount =
                              ADMIN_PERMISSION_DEFINITIONS.length - allowedList.length;
                            const assignedCount = adminMembers.filter(
                              (m) => m.roleId === role.id
                            ).length;

                            return (
                              <div
                                key={role.id}
                                className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900/50 p-3.5 flex flex-col justify-between gap-2.5"
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                                      <span
                                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${style.badge}`}
                                      >
                                        <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                                        <span>{role.name}</span>
                                      </span>
                                      <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
                                        {assignedCount} {assignedCount === 1 ? 'admin' : 'admins'}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        disabled={roleBusy}
                                        onClick={() => handleEditRole(role)}
                                        className="rounded-md border border-stone-200 dark:border-stone-700 p-1 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                                        title="Edit role permissions"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={roleBusy}
                                        onClick={() => void handleDeleteRole(role)}
                                        className="rounded-md border border-rose-200 dark:border-rose-900 p-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                        title="Delete role"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>

                                  {role.description && (
                                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                                      {role.description}
                                    </p>
                                  )}

                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {allowedList.length === 0 ? (
                                      <span className="text-[10px] font-mono text-rose-600 dark:text-rose-400">
                                        0/10 permissions allowed
                                      </span>
                                    ) : (
                                      allowedList.map((d) => (
                                        <span
                                          key={d.key}
                                          className="rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                                        >
                                          {d.label}
                                        </span>
                                      ))
                                    )}
                                    {blockedCount > 0 && (
                                      <span className="rounded bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 text-[10px] font-mono text-stone-500 dark:text-stone-400">
                                        {blockedCount} blocked
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* Owner Section 2: Delegated Admin Members & Per-Member Permission Overrides */}
                    <section className="space-y-3.5 pb-4 border-b border-stone-200/80 dark:border-stone-800/80">
                      <div>
                        <h3 className="font-bold text-stone-900 dark:text-stone-100">
                          Delegated Admin Team &amp; Restrictions
                        </h3>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Primary Owners: <span className="font-mono">{ADMIN_OWNER_EMAIL}</span>. Assign any user a custom role or pick exact Can / Cannot permissions for them.
                        </p>
                      </div>

                      <form
                        onSubmit={(e) => void handleAddMod(e)}
                        className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-3.5 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <input
                            type="text"
                            value={newModUid}
                            onChange={(e) => setNewModUid(e.target.value)}
                            placeholder="Firebase UID"
                            className="sm:col-span-4 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 font-mono text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                          />
                          <input
                            type="email"
                            value={newModEmail}
                            onChange={(e) => setNewModEmail(e.target.value)}
                            placeholder="Verified Google email"
                            className="sm:col-span-4 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                          />
                          <select
                            value={newModRoleId}
                            onChange={(e) => handleSelectNewModRole(e.target.value)}
                            className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                          >
                            <option value="custom">Custom Permissions</option>
                            {adminRoles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="submit"
                            disabled={modBusy || !newModUid.trim() || !newModEmail.trim()}
                            className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-45 whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Grant</span>
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                            <span>
                              Permissions preview ({Object.values(newModPermsDraft).filter(Boolean).length}/10 allowed — toggle any item to override):
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setNewModRoleId('custom');
                                setNewModPermsDraft({ ...EMPTY_ADMIN_PERMISSIONS });
                              }}
                              className="text-[10px] font-semibold hover:underline"
                            >
                              Clear all
                            </button>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                            {ADMIN_PERMISSION_DEFINITIONS.map((def) => {
                              const on = newModPermsDraft[def.key];
                              return (
                                <button
                                  key={def.key}
                                  type="button"
                                  onClick={() => {
                                    setNewModRoleId('custom');
                                    setNewModPermsDraft((prev) => ({
                                      ...prev,
                                      [def.key]: !prev[def.key],
                                    }));
                                  }}
                                  className={`rounded-md border px-2 py-1.5 text-left text-[10px] font-semibold transition-colors flex items-center justify-between gap-1 ${
                                    on
                                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                                      : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-500 dark:text-stone-400'
                                  }`}
                                >
                                  <span className="truncate">{def.label}</span>
                                  {on ? (
                                    <Check className="w-3 h-3 shrink-0" />
                                  ) : (
                                    <Lock className="w-2.5 h-2.5 shrink-0 opacity-60" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </form>

                      <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden bg-white dark:bg-stone-900/40">
                        {adminMembers.length === 0 ? (
                          <div className="px-4 py-5 text-center text-[11px] text-stone-500 dark:text-stone-400">
                            Only the primary owners currently have admin access.
                          </div>
                        ) : (
                          adminMembers.map((m) => {
                            const matchedRole = adminRoles.find((r) => r.id === m.roleId);
                            const roleStyle = matchedRole
                              ? ROLE_COLOR_CLASSES[matchedRole.color]
                              : ROLE_COLOR_CLASSES.stone;
                            const allowedDefs = ADMIN_PERMISSION_DEFINITIONS.filter(
                              (d) => m.permissions[d.key]
                            );
                            const isEditing = editingMemberUid === m.uid;

                            return (
                              <div key={m.uid} className="p-3.5 space-y-3">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                        {m.email}
                                      </span>
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${roleStyle.badge}`}
                                      >
                                        <span>{matchedRole ? matchedRole.name : m.roleName}</span>
                                      </span>
                                      <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
                                        {allowedDefs.length}/10 allowed
                                      </span>
                                    </div>
                                    <div className="font-mono text-[10px] text-stone-500 dark:text-stone-400 truncate">
                                      UID: {m.uid}
                                    </div>
                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                      {allowedDefs.length === 0 ? (
                                        <span className="text-[10px] text-rose-600 dark:text-rose-400 font-mono">
                                          All permissions blocked (view-only shell)
                                        </span>
                                      ) : (
                                        allowedDefs.map((d) => (
                                          <span
                                            key={d.key}
                                            className="rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                                          >
                                            {d.label}
                                          </span>
                                        ))
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={modBusy}
                                      onClick={() => handleStartEditMember(m)}
                                      className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                                    >
                                      <SlidersHorizontal className="w-3 h-3" />
                                      <span>{isEditing ? 'Close' : 'Permissions'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={modBusy}
                                      onClick={() => void handleRemoveMod(m.uid)}
                                      className="rounded-md border border-rose-200 dark:border-rose-900 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                    >
                                      Revoke
                                    </button>
                                  </div>
                                </div>

                                {isEditing && (
                                  <div className="rounded-lg border border-emerald-300/70 dark:border-emerald-800/70 bg-stone-50 dark:bg-stone-950/50 p-3 space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-2">
                                        <span className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                                          Assign Role:
                                        </span>
                                        <select
                                          value={editMemberRoleId}
                                          onChange={(e) => handleSelectEditMemberRole(e.target.value)}
                                          className="rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1 text-xs text-stone-900 dark:text-stone-100"
                                        >
                                          <option value="custom">Custom Permissions</option>
                                          {adminRoles.map((r) => (
                                            <option key={r.id} value={r.id}>
                                              {r.name}
                                            </option>
                                          ))}
                                        </select>
                                      </div>

                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditMemberRoleId('custom');
                                            setEditMemberPermsDraft({ ...OWNER_FULL_PERMISSIONS });
                                          }}
                                          className="rounded border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
                                        >
                                          All
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditMemberRoleId('custom');
                                            setEditMemberPermsDraft({ ...EMPTY_ADMIN_PERMISSIONS });
                                          }}
                                          className="rounded border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-2 py-0.5 text-[10px] font-semibold text-stone-500"
                                        >
                                          None
                                        </button>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                                      {ADMIN_PERMISSION_DEFINITIONS.map((def) => {
                                        const allowed = editMemberPermsDraft[def.key];
                                        return (
                                          <button
                                            key={def.key}
                                            type="button"
                                            onClick={() => {
                                              setEditMemberRoleId('custom');
                                              setEditMemberPermsDraft((prev) => ({
                                                ...prev,
                                                [def.key]: !prev[def.key],
                                              }));
                                            }}
                                            className={`rounded-md border px-2 py-1.5 text-left text-[10px] font-semibold transition-colors flex items-center justify-between gap-1 ${
                                              allowed
                                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                                                : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-500 dark:text-stone-400'
                                            }`}
                                          >
                                            <span className="truncate">{def.label}</span>
                                            {allowed ? (
                                              <Check className="w-3 h-3 shrink-0" />
                                            ) : (
                                              <Lock className="w-2.5 h-2.5 shrink-0 opacity-60" />
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>

                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setEditingMemberUid(null)}
                                        className="rounded-md border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-600 dark:text-stone-300"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        disabled={modBusy}
                                        onClick={() => void handleSaveMemberEdit(m)}
                                        className="inline-flex items-center gap-1 rounded-md bg-emerald-700 hover:bg-emerald-800 px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-45"
                                      >
                                        {modBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                                        <span>Save Permissions</span>
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </section>
                  </>
                )}

                <section className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/50 p-4 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-stone-900 dark:text-stone-100">
                    <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <span>Shared Cross-Site Backend</span>
                  </div>
                  <p className="text-stone-600 dark:text-stone-300 leading-relaxed">
                    Every deployment using this Firebase config—including <span className="font-mono">squareeight.runs-on.dev</span>, preview mirrors, and localhost—reads <span className="font-mono">arcadeConfig/global</span> and enforces suspensions, alerts, role restrictions, and inbox triage in real time. Verify your domain in Firebase Authentication → Settings → Authorized domains for Google Admin sign-in.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono text-[11px] text-stone-600 dark:text-stone-400">
                    <div className="truncate">Project: {firebaseConfig.projectId}</div>
                    <div className="truncate">Host: {currentHost}</div>
                  </div>
                </section>
              </div>
            )}

            {/* Tab 7: Live Singleplayer, Bot Games & Chess History */}
            {activeTab === 'singleplayer' && (
              <div className="p-6 space-y-6 max-h-[68vh] overflow-y-auto text-xs">
                {!perms.spectateSolo ? (
                  <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-4 flex items-start gap-3 text-xs text-stone-600 dark:text-stone-300">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      Spectating live singleplayer &amp; bot sessions is restricted for your role (<span className="font-semibold">{adminStatus.roleName || 'Moderator'}</span>).
                    </div>
                  </div>
                ) : (
                  <>
                {/* Live Singleplayer & Bot Games Feed */}
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <h3 className="font-bold text-stone-900 dark:text-stone-100">
                        Live Singleplayer &amp; Bot Games ({activeSingleplayerCount})
                      </h3>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Spectate active solo runs and AI bot matches across Chess and every Arcade game in real time.
                      </p>
                    </div>

                    <select
                      value={liveGameFilter}
                      onChange={(e) => setLiveGameFilter(e.target.value as 'all' | AdminControlledGameId)}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-800 dark:text-stone-200"
                    >
                      <option value="all">All Games</option>
                      {ADMIN_CONTROLLED_GAMES.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(() => {
                    const filteredLiveChess =
                      liveGameFilter === 'all' || liveGameFilter === 'chess' ? liveChessMatches : [];
                    const filteredLiveArcade =
                      liveGameFilter === 'all'
                        ? activeLiveArcadeSessions
                        : activeLiveArcadeSessions.filter((s) => s.gameId === liveGameFilter);

                    if (filteredLiveChess.length === 0 && filteredLiveArcade.length === 0) {
                      return (
                        <div className="rounded-xl border border-dashed border-stone-200 dark:border-stone-800 px-6 py-8 text-center text-xs text-stone-500 dark:text-stone-400">
                          No singleplayer or bot games are currently active. Active sessions appear automatically as players start playing.
                        </div>
                      );
                    }

                    return (
                      <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-emerald-300/70 dark:border-emerald-800/70 overflow-hidden bg-white dark:bg-stone-900">
                        {filteredLiveChess.map((m) => {
                          const updatedTs = m.updatedAtMs || m.playedAtMs;
                          return (
                            <div
                              key={m.id}
                              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-emerald-50/30 dark:bg-emerald-950/15"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase bg-emerald-600 text-white">
                                    LIVE
                                  </span>
                                  <span className="rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-700 dark:text-stone-300">
                                    Chess
                                  </span>
                                  <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                    {m.nickname} vs {m.opponentLabel}
                                  </span>
                                  <span className="text-stone-400">·</span>
                                  <span className="font-mono text-[11px] text-stone-600 dark:text-stone-300 tabular-nums">
                                    {Math.ceil(m.movesCount / 2)} moves · {m.turn === 'w' ? 'White' : 'Black'} to move
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                                  <span>Mode: {m.mode}</span>
                                  {m.lastMoveSan && (
                                    <>
                                      <span>·</span>
                                      <span>Last: {m.lastMoveSan}</span>
                                    </>
                                  )}
                                  <span>·</span>
                                  <span>{formatRelativeSeconds(updatedTs, nowMs)}</span>
                                  <span>·</span>
                                  <span className="text-stone-400">UID: {m.uid.slice(0, 8)}…</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenChessSpectate(m)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Spectate Live</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={matchBusyId === m.id}
                                  onClick={() => void handleDeleteSingleplayerMatch(m.id)}
                                  className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                  title="Remove session record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {filteredLiveArcade.map((s) => (
                          <div
                            key={s.id}
                            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-emerald-50/30 dark:bg-emerald-950/15"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase bg-emerald-600 text-white">
                                  LIVE
                                </span>
                                <span className="rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-700 dark:text-stone-300">
                                  {AREA_LABELS[s.gameId]}
                                </span>
                                <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                  {s.nickname} vs {s.opponentLabel}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                                <span>{s.modeLabel}</span>
                                <span>·</span>
                                <span className="text-stone-700 dark:text-stone-300">{s.headline}</span>
                                <span>·</span>
                                <span>{formatRelativeSeconds(s.updatedAtMs, nowMs)}</span>
                                <span>·</span>
                                <span className="text-stone-400">UID: {s.uid.slice(0, 8)}…</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setSpectatingArcadeSession(s)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Spectate Live</span>
                              </button>
                              <button
                                type="button"
                                disabled={matchBusyId === s.id}
                                onClick={() => void handleDeleteLiveArcadeSession(s.id)}
                                className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                title="Remove session telemetry"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </section>

                {/* Recent Completed Arcade Solo / Bot Sessions */}
                {recentEndedArcadeSessions.length > 0 && (
                  <section className="space-y-2.5">
                    <h3 className="font-bold text-stone-900 dark:text-stone-100">
                      Recent Arcade Solo &amp; Bot Runs ({recentEndedArcadeSessions.length})
                    </h3>
                    <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden bg-white dark:bg-stone-900">
                      {recentEndedArcadeSessions
                        .filter((s) => liveGameFilter === 'all' || s.gameId === liveGameFilter)
                        .map((s) => (
                          <div
                            key={s.id}
                            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-700 dark:text-stone-300">
                                  {AREA_LABELS[s.gameId]}
                                </span>
                                <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                  {s.nickname} vs {s.opponentLabel}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                                <span>{s.modeLabel}</span>
                                <span>·</span>
                                <span>{s.headline}</span>
                                <span>·</span>
                                <span>{formatRelativeSeconds(s.updatedAtMs, nowMs)}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setSpectatingArcadeSession(s)}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                                <span>View Snapshot</span>
                              </button>
                              <button
                                type="button"
                                disabled={matchBusyId === s.id}
                                onClick={() => void handleDeleteLiveArcadeSession(s.id)}
                                className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                title="Delete snapshot"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </section>
                )}

                {/* Completed Singleplayer Chess History */}
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <h3 className="font-bold text-stone-900 dark:text-stone-100">
                        Singleplayer Chess History ({completedChessMatches.length})
                      </h3>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Completed singleplayer, bot, and Stockfish chess games across all sites.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={singleplayerFilterMode}
                        onChange={(e) => setSingleplayerFilterMode(e.target.value)}
                        className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-800 dark:text-stone-200"
                      >
                        <option value="all">All Modes</option>
                        <option value="stockfish">Stockfish / Bot</option>
                        <option value="two-player">Two-Player Local</option>
                      </select>
                    </div>
                  </div>

                  <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden bg-white dark:bg-stone-900">
                    {completedChessMatches.length === 0 ? (
                      <div className="px-6 py-10 text-center text-xs text-stone-500 dark:text-stone-400">
                        No completed singleplayer chess games recorded yet.
                      </div>
                    ) : (
                      completedChessMatches.map((m) => {
                        const timeLabel = formatRelativeSeconds(m.playedAtMs, nowMs);
                        const outcome =
                          m.winner === 'draw'
                            ? 'Draw'
                            : m.winner === m.humanColor
                              ? 'Victory'
                              : 'Defeat';

                        return (
                          <div key={m.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4">
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`font-semibold ${
                                    outcome === 'Victory'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : outcome === 'Defeat'
                                        ? 'text-red-600 dark:text-red-400'
                                        : 'text-stone-700 dark:text-stone-300'
                                  }`}
                                >
                                  {outcome}
                                </span>
                                <span className="text-stone-400">·</span>
                                <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                  {m.nickname} vs {m.opponentLabel}
                                </span>
                                <span className="text-stone-400">·</span>
                                <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                                  {Math.ceil(m.movesCount / 2)} moves
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                                <span>Mode: {m.mode}</span>
                                <span>·</span>
                                <span>{timeLabel}</span>
                                <span>·</span>
                                <span className="text-stone-400">UID: {m.uid.slice(0, 8)}…</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenChessSpectate(m)}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                                <span>Inspect Board</span>
                              </button>
                              <button
                                type="button"
                                disabled={matchBusyId === m.id}
                                onClick={() => void handleDeleteSingleplayerMatch(m.id)}
                                className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                title="Delete record"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
                  </>
                )}
              </div>
            )}

            {/* Live Chess Spectate / Replay Board Modal */}
            {inspectingMatch && inspectedChessState && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
                <div className="w-full max-w-lg rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            inspectingMatch.status === 'live'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {inspectingMatch.status === 'live' ? 'LIVE SPECTATE' : 'COMPLETED'}
                        </span>
                        <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                          {inspectedChessState.turn === 'w' ? 'White' : 'Black'} to move
                          {inspectingMatch.lastMoveSan ? ` · Last: ${inspectingMatch.lastMoveSan}` : ''}
                        </span>
                      </div>
                      <div className="font-display font-bold text-stone-900 dark:text-stone-100 text-sm truncate">
                        {inspectingMatch.nickname} vs {inspectingMatch.opponentLabel}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectingMatch(null);
                        setLiveChessPlyView(null);
                      }}
                      className="rounded-lg p-1 text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="w-72 max-w-full mx-auto aspect-square">
                    <ChessBoard
                      fen={inspectedChessState.fen}
                      flipped={inspectingMatch.humanColor === 'b'}
                      canInteract={false}
                      activeTurn={inspectedChessState.turn}
                      humanColor={inspectingMatch.humanColor === 'b' ? 'b' : 'w'}
                      lastMove={inspectedChessState.lastMove}
                      checkedKingSquare={inspectedChessState.checkedKingSquare}
                      theme="tournament"
                      pieceSet="classic"
                      soundEnabled={false}
                      pendingPromotion={null}
                      onAttemptMove={() => {}}
                      onSelectPromotion={() => {}}
                      onCancelPromotion={() => {}}
                      isReviewingHistory={inspectedChessState.isReviewingHistory}
                      onJumpToLive={() => setLiveChessPlyView(null)}
                    />
                  </div>

                  {/* Ply Navigation Controls */}
                  <div className="flex items-center justify-center gap-2 font-mono text-xs tabular-nums">
                    <button
                      type="button"
                      disabled={inspectedChessState.targetPly <= 0}
                      onClick={() => setLiveChessPlyView(0)}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                    >
                      Start
                    </button>
                    <button
                      type="button"
                      disabled={inspectedChessState.targetPly <= 0}
                      onClick={() => setLiveChessPlyView(Math.max(0, inspectedChessState.targetPly - 1))}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <span className="px-2 text-[11px] text-stone-500 dark:text-stone-400">
                      Ply {inspectedChessState.targetPly} / {inspectedChessState.totalPlies}
                    </span>
                    <button
                      type="button"
                      disabled={inspectedChessState.targetPly >= inspectedChessState.totalPlies}
                      onClick={() => {
                        const next = inspectedChessState.targetPly + 1;
                        setLiveChessPlyView(
                          next >= inspectedChessState.totalPlies ? null : next
                        );
                      }}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                    >
                      Next
                    </button>
                    <button
                      type="button"
                      disabled={!inspectedChessState.isReviewingHistory}
                      onClick={() => setLiveChessPlyView(null)}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 font-semibold text-white disabled:opacity-40"
                    >
                      Live
                    </button>
                  </div>

                  <div className="font-mono text-xs text-stone-600 dark:text-stone-300 bg-stone-50 dark:bg-stone-800 p-3 rounded-lg max-h-36 overflow-y-auto space-y-1">
                    <div className="font-bold text-stone-900 dark:text-stone-100 mb-1">
                      Move List ({inspectingMatch.movesCount}):
                    </div>
                    {inspectingMatch.moves.length === 0 ? (
                      <div className="text-[11px] text-stone-400">Waiting for opening move…</div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {inspectingMatch.moves.map((m, idx) => {
                          const isCurrent = idx + 1 === inspectedChessState.targetPly;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                setLiveChessPlyView(
                                  idx + 1 === inspectingMatch.moves.length ? null : idx + 1
                                )
                              }
                              className={`px-1.5 py-0.5 rounded border text-xs transition-colors ${
                                isCurrent
                                  ? 'bg-emerald-600 border-emerald-600 text-white font-bold'
                                  : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-emerald-500'
                              }`}
                            >
                              {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                              {m}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Live Arcade Singleplayer & Bot Spectator Modal */}
            {spectatingArcadeSession && (
              <AdminLiveSpectatorView
                session={spectatingArcadeSession}
                nowMs={nowMs}
                onClose={() => setSpectatingArcadeSession(null)}
              />
            )}
          </div>
        )}

        <AdminEditStatsModal
          open={Boolean(editStatsTarget)}
          adminUser={user}
          targetUid={editStatsTarget?.uid ?? ''}
          initialEntry={editStatsTarget?.entry ?? null}
          initialNickname={editStatsTarget?.nickname ?? 'Player'}
          onClose={() => setEditStatsTarget(null)}
          onSaved={(updated) => {
            if (user && updated.uid === user.uid) {
              applyManualStatsToLocalStorage(updated);
            }
            setLeaderboardEntries((prev) => {
              const next = prev.some((e) => e.uid === updated.uid)
                ? prev.map((e) => (e.uid === updated.uid ? updated : e))
                : [updated, ...prev];
              return [...next].sort((a, b) => b.xp - a.xp);
            });
            setFeedback({
              tone: 'ok',
              text: `Updated "${updated.nickname}" (Title, XP & stats).`,
            });
          }}
        />

        {canUseJumpscares && (
        <AdminSendPrankModal
          open={Boolean(prankTarget)}
          adminUser={user}
          initialTargetUid={prankTarget?.uid}
          initialTargetNickname={prankTarget?.nickname}
          initialEffectId={prankTarget?.effectId}
          onlinePlayers={presenceList}
          leaderboardEntries={leaderboardEntries}
          onClose={() => setPrankTarget(null)}
          onPreview={(payload) => {
            if (onTriggerPrank) {
              onTriggerPrank(payload);
            } else if (onTriggerJumpscare) {
              onTriggerJumpscare();
            }
          }}
          onSent={(summary) => {
            setFeedback({
              tone: 'ok',
              text: summary,
            });
          }}
        />
        )}
      </div>
    </div>
  );
};
