import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { getAppHostLabel } from '../utils/appUrl';
import {
  ADMIN_CONTROLLED_GAMES,
  DEFAULT_ARCADE_CONFIG,
  DEFAULT_MODERATOR_PERMISSIONS,
  DEFAULT_UPDATE_MESSAGE,
  OWNER_FULL_PERMISSIONS,
  type AdminActiveArea,
  type AdminAuditLogRecord,
  type AdminBannerTone,
  type AdminChatMessageRecord,
  type AdminChatSenderRole,
  type AdminChatStatus,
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
  type FeedbackReportCategory,
  type FeedbackReportRecord,
  type FeedbackReportStatus,
  type LiveArcadeSessionRecord,
  type OnlinePresenceRecord,
  type PlayerAlertRecord,
  type StaffBadgeRecord,
  type XpResetCommandRecord,
} from '../types/admin';
import type { DailyChallengeMetric } from '../types/arcade';
import {
  encodePrankEffectTitle,
  getPrankEffectDef,
  type PrankEffectId,
} from '../types/prankFx';
import {
  isDefaultNickname,
  loadLocalSavedNickname,
  sanitizeNickname,
} from './onlineChessService';

export const ADMIN_OWNER_EMAILS: string[] = [
  'anadas.2013marokko@gmail.com',
  'ananasdermehr@gmail.com',
  'felixhalfter@icloud.com',
  'thongbamrungsukanya@gmail.com',
];

export const ADMIN_OWNER_EMAIL = ADMIN_OWNER_EMAILS.join(', ');

export const JUMPSCARE_OWNER_EMAIL = 'thongbamrungsukanya@gmail.com';

export function canUserAccessJumpscares(user: User | null | undefined): boolean {
  const email = (user?.email ?? '').trim().toLowerCase();
  return Boolean(user && !user.isAnonymous && email === JUMPSCARE_OWNER_EMAIL);
}

const VALID_GAME_IDS = new Set<AdminControlledGameId>(
  ADMIN_CONTROLLED_GAMES.map((g) => g.id)
);

const VALID_ACTIVE_AREAS = new Set<AdminActiveArea>([
  'hub',
  'chess',
  'drift',
  'ski',
  'pool',
  'heist',
  'brawl',
  'striker',
  'referee',
  'sketch',
  'hookshot',
  'autobahn',
  'batcave',
  'blockblast',
  'brickblitz',
  'dinorunner',
  'casino',
  'pixelpfad',
  'metrodash',
  'crownclash',
]);

const VALID_QUEST_METRICS = new Set<DailyChallengeMetric>([
  'puzzlesSolved',
  'chessWins',
  'skiRuns',
  'skiBestScore',
  'poolWins',
  'poolBallsPotted',
  'heistRuns',
  'heistBestScore',
  'driftRaces',
  'driftBestScore',
  'brawlWins',
  'brawlKos',
  'strikerGoals',
  'strikerWins',
  'refereeMatches',
  'refereeAccurateCalls',
  'sketchGuesses',
  'sketchWins',
  'hookshotDeliveries',
  'hookshotMedals',
  'autobahnKm',
  'autobahnQuests',
  'batcaveRuns',
  'batcaveBestScore',
  'blockblastLines',
  'blockblastBestScore',
  'brickblitzBricks',
  'brickblitzBestScore',
  'dinorunnerRuns',
  'dinorunnerBestScore',
  'casinoRounds',
  'casinoBestWin',
]);

function generateRecordId(prefix: string): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}_${ts}_${rnd}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
}

export function generateLiveSessionId(prefix = 'SP'): string {
  return generateRecordId(prefix);
}

function toTimestampMs(val: unknown): number {
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function isOwnerAdminUser(user: User | null): boolean {
  if (!user || user.isAnonymous || !user.email) return false;
  const isGoogle = user.providerData?.some((p) => p.providerId === 'google.com');
  if (!user.emailVerified && !isGoogle) return false;
  const userEmail = user.email.toLowerCase();
  return ADMIN_OWNER_EMAILS.some((email) => email.toLowerCase() === userEmail);
}

export const EMPTY_ADMIN_PERMISSIONS: AdminPermissionsMap = {
  manageSiteControls: false,
  manageXpResets: false,
  viewOnlineUsers: false,
  moderateUsers: false,
  sendAlerts: false,
  manageLiveRooms: false,
  manageInbox: false,
  managePms: false,
  spectateSolo: false,
  viewAuditLog: false,
};

const ALL_PERMISSION_KEYS: AdminPermissionKey[] = [
  'manageSiteControls',
  'manageXpResets',
  'viewOnlineUsers',
  'moderateUsers',
  'sendAlerts',
  'manageLiveRooms',
  'manageInbox',
  'managePms',
  'spectateSolo',
  'viewAuditLog',
];

export function normalizeAdminPermissions(
  raw: unknown,
  fallback: AdminPermissionsMap = DEFAULT_MODERATOR_PERMISSIONS
): AdminPermissionsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const out: AdminPermissionsMap = { ...EMPTY_ADMIN_PERMISSIONS };
  for (const key of ALL_PERMISSION_KEYS) {
    out[key] = obj[key] === true;
  }
  return out;
}

function normalizeRoleColor(val: unknown): AdminRoleColor {
  if (
    val === 'emerald' ||
    val === 'sky' ||
    val === 'amber' ||
    val === 'violet' ||
    val === 'rose' ||
    val === 'stone'
  ) {
    return val;
  }
  return 'emerald';
}

export interface AdminUserStatus {
  isAdmin: boolean;
  isOwner: boolean;
  role: 'owner' | 'moderator' | null;
  roleName: string;
  permissions: AdminPermissionsMap;
}

export async function checkIsUserAdmin(user: User | null): Promise<AdminUserStatus> {
  if (!user || user.isAnonymous) {
    return {
      isAdmin: false,
      isOwner: false,
      role: null,
      roleName: '',
      permissions: { ...EMPTY_ADMIN_PERMISSIONS },
    };
  }
  const isGoogle = user.providerData?.some((p) => p.providerId === 'google.com');
  if (!user.emailVerified && !isGoogle) {
    return {
      isAdmin: false,
      isOwner: false,
      role: null,
      roleName: '',
      permissions: { ...EMPTY_ADMIN_PERMISSIONS },
    };
  }
  if (isOwnerAdminUser(user)) {
    return {
      isAdmin: true,
      isOwner: true,
      role: 'owner',
      roleName: 'Owner',
      permissions: { ...OWNER_FULL_PERMISSIONS },
    };
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      const role = data.role === 'owner' ? 'owner' : 'moderator';
      const isRoleOwner = role === 'owner';
      const roleName =
        String(data.roleName ?? (isRoleOwner ? 'Owner' : 'Moderator')).trim().slice(0, 40) ||
        (isRoleOwner ? 'Owner' : 'Moderator');
      const permissions = isRoleOwner
        ? { ...OWNER_FULL_PERMISSIONS }
        : normalizeAdminPermissions(data.permissions, EMPTY_ADMIN_PERMISSIONS);
      return {
        isAdmin: true,
        isOwner: isRoleOwner,
        role,
        roleName,
        permissions,
      };
    }
  } catch {
    // Fail closed if lookup denied or offline
  }
  return {
    isAdmin: false,
    isOwner: false,
    role: null,
    roleName: '',
    permissions: { ...EMPTY_ADMIN_PERMISSIONS },
  };
}

function normalizeBannerTone(tone: unknown): AdminBannerTone {
  if (tone === 'info' || tone === 'event' || tone === 'warning') return tone;
  return 'event';
}

function normalizeFeaturedGame(val: unknown): AdminFeaturedGame {
  if (val === 'default') return 'default';
  if (typeof val === 'string' && VALID_GAME_IDS.has(val as AdminControlledGameId)) {
    return val as AdminControlledGameId;
  }
  return 'default';
}

function normalizeControlledGame(val: unknown): AdminControlledGameId {
  if (typeof val === 'string' && VALID_GAME_IDS.has(val as AdminControlledGameId)) {
    return val as AdminControlledGameId;
  }
  return 'chess';
}

function normalizeQuestMetric(val: unknown): DailyChallengeMetric {
  if (typeof val === 'string' && VALID_QUEST_METRICS.has(val as DailyChallengeMetric)) {
    return val as DailyChallengeMetric;
  }
  return 'chessWins';
}

function normalizeForceTheme(val: unknown): AdminForceTheme {
  if (val === 'dark' || val === 'light' || val === 'user') return val;
  return 'user';
}

function clampXpMultiplier(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 1;
  return Math.min(5, Math.max(1, Math.round(num * 2) / 2));
}

function clampUpdateCountdown(val: unknown): number {
  const num = Math.round(Number(val));
  if (!Number.isFinite(num)) return 60;
  return Math.min(300, Math.max(10, num));
}

function sanitizeBlockedWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    const w = String(item ?? '').trim().toLowerCase().slice(0, 24);
    if (w.length >= 2) {
      unique.add(w);
    }
    if (unique.size >= 30) break;
  }
  return Array.from(unique);
}

function sanitizePromoCode(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

function parseArcadeConfig(data: Record<string, unknown>): ArcadeGlobalConfig {
  const rawDisabled = Array.isArray(data.disabledGames) ? data.disabledGames : [];
  const disabledGames = rawDisabled
    .map((x) => String(x) as AdminControlledGameId)
    .filter((x) => VALID_GAME_IDS.has(x))
    .slice(0, 25);

  const rawQuestTarget = Math.round(Number(data.bonusQuestTarget ?? 2));
  const bonusQuestTarget = Number.isFinite(rawQuestTarget)
    ? Math.min(100000, Math.max(1, rawQuestTarget))
    : 2;

  const rawQuestReward = Math.round(Number(data.bonusQuestRewardXp ?? 150));
  const bonusQuestRewardXp = Number.isFinite(rawQuestReward)
    ? Math.min(2000, Math.max(10, rawQuestReward))
    : 150;

  const rawPromoReward = Math.round(Number(data.promoRewardXp ?? 100));
  const promoRewardXp = Number.isFinite(rawPromoReward)
    ? Math.min(2000, Math.max(0, rawPromoReward))
    : 100;

  return {
    id: 'global',
    bannerEnabled: Boolean(data.bannerEnabled),
    bannerTone: normalizeBannerTone(data.bannerTone),
    bannerTitle: String(data.bannerTitle ?? '').slice(0, 80),
    bannerMessage: String(data.bannerMessage ?? '').slice(0, 220),
    maintenanceMode: Boolean(data.maintenanceMode),
    maintenanceMessage:
      String(data.maintenanceMessage ?? DEFAULT_ARCADE_CONFIG.maintenanceMessage).slice(0, 220),
    publicLobbiesEnabled:
      data.publicLobbiesEnabled === undefined ? true : Boolean(data.publicLobbiesEnabled),
    xpMultiplier: clampXpMultiplier(data.xpMultiplier ?? 1),
    disabledGames,
    updateModeActive: Boolean(data.updateModeActive),
    updateCountdownSeconds: clampUpdateCountdown(data.updateCountdownSeconds ?? 60),
    updateMessage:
      String(data.updateMessage ?? DEFAULT_UPDATE_MESSAGE).slice(0, 180) || DEFAULT_UPDATE_MESSAGE,
    guestPlayEnabled:
      data.guestPlayEnabled === undefined ? true : Boolean(data.guestPlayEnabled),
    featuredGame: normalizeFeaturedGame(data.featuredGame),
    forceTheme: normalizeForceTheme(data.forceTheme),
    multiplayerFrozen: Boolean(data.multiplayerFrozen),
    blockedWords: sanitizeBlockedWords(data.blockedWords),
    featuredChessVariant: String(data.featuredChessVariant ?? 'none').slice(0, 32) || 'none',
    featuredDriftTrackId: String(data.featuredDriftTrackId ?? '').slice(0, 32),
    featuredSkiMapId: String(data.featuredSkiMapId ?? '').slice(0, 32),
    bonusQuestEnabled: Boolean(data.bonusQuestEnabled),
    bonusQuestTitle:
      String(data.bonusQuestTitle ?? DEFAULT_ARCADE_CONFIG.bonusQuestTitle).slice(0, 60) ||
      DEFAULT_ARCADE_CONFIG.bonusQuestTitle,
    bonusQuestDescription:
      String(
        data.bonusQuestDescription ?? DEFAULT_ARCADE_CONFIG.bonusQuestDescription
      ).slice(0, 140) || DEFAULT_ARCADE_CONFIG.bonusQuestDescription,
    bonusQuestGame: normalizeControlledGame(data.bonusQuestGame),
    bonusQuestMetric: normalizeQuestMetric(data.bonusQuestMetric),
    bonusQuestTarget,
    bonusQuestRewardXp,
    promoActive: Boolean(data.promoActive),
    promoCode: sanitizePromoCode(data.promoCode),
    promoRewardXp,
    xpResetEpoch: Math.max(0, Math.round(Number(data.xpResetEpoch ?? 0))),
    xpResetUnlocks: Boolean(data.xpResetUnlocks),
    tournamentActive: Boolean(data.tournamentActive),
    tournamentTitle: String(data.tournamentTitle ?? DEFAULT_ARCADE_CONFIG.tournamentTitle).slice(0, 60),
    tournamentGame: normalizeControlledGame(data.tournamentGame),
    tournamentStatus: ['upcoming', 'registering', 'active', 'completed'].includes(
      String(data.tournamentStatus)
    )
      ? (data.tournamentStatus as ArcadeGlobalConfig['tournamentStatus'])
      : 'upcoming',
    tournamentPrizeXp: Math.min(5000, Math.max(50, Math.round(Number(data.tournamentPrizeXp ?? 500)))),
    pollActive: Boolean(data.pollActive),
    pollQuestion: String(data.pollQuestion ?? DEFAULT_ARCADE_CONFIG.pollQuestion).slice(0, 100),
    pollOptionA: String(data.pollOptionA ?? DEFAULT_ARCADE_CONFIG.pollOptionA).slice(0, 50),
    pollOptionB: String(data.pollOptionB ?? DEFAULT_ARCADE_CONFIG.pollOptionB).slice(0, 50),
    pollOptionC: String(data.pollOptionC ?? DEFAULT_ARCADE_CONFIG.pollOptionC).slice(0, 50),
    pollVotesA: Math.max(0, Math.round(Number(data.pollVotesA ?? 0))),
    pollVotesB: Math.max(0, Math.round(Number(data.pollVotesB ?? 0))),
    pollVotesC: Math.max(0, Math.round(Number(data.pollVotesC ?? 0))),
    updatedByUid: String(data.updatedByUid ?? ''),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export async function appendAdminAuditLog(params: {
  actorUser: User;
  action: string;
  target: string;
  detail: string;
}): Promise<void> {
  const { actorUser, action, target, detail } = params;
  const id = generateRecordId('LOG');
  const email = (actorUser.email || actorUser.uid).slice(0, 160);
  const safeEmail = email.length >= 3 ? email : 'admin@squareeight.local';
  try {
    await setDoc(doc(db, 'adminAuditLogs', id), {
      id,
      actorUid: actorUser.uid,
      actorEmail: safeEmail,
      action: action.trim().slice(0, 64) || 'ADMIN_ACTION',
      target: target.trim().slice(0, 80),
      detail: detail.trim().slice(0, 220) || 'Updated configuration',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit logging never blocks the primary admin operation
  }
}

const LEGACY_ARCADE_CONFIG_LOCAL_KEY = 'squareeight_arcade_config_override_v1';

function clearLegacyLocalConfigOverride(): void {
  try {
    localStorage.removeItem(LEGACY_ARCADE_CONFIG_LOCAL_KEY);
  } catch {
    // ignore storage errors
  }
}

export function subscribeToGlobalArcadeConfig(
  onData: (config: ArcadeGlobalConfig) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  // Remove any stale local override written by older builds so live Firestore sync is always authoritative
  clearLegacyLocalConfigOverride();

  const ref = doc(db, 'arcadeConfig', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_ARCADE_CONFIG);
        return;
      }
      onData(parseArcadeConfig(snap.data() as Record<string, unknown>));
    },
    (err) => {
      onError?.(err);
    }
  );
}

function normalizeTournamentStatus(
  raw: unknown
): ArcadeGlobalConfig['tournamentStatus'] {
  if (raw === 'upcoming' || raw === 'registering' || raw === 'active' || raw === 'completed') {
    return raw;
  }
  return 'upcoming';
}

export async function saveGlobalArcadeConfig(
  user: User,
  draft: Omit<ArcadeGlobalConfig, 'id' | 'updatedByUid' | 'updatedAtMs'>,
  auditLabel = 'CONFIG_PUBLISH',
  auditDetail = 'Published updated cross-site settings'
): Promise<void> {
  const path = 'arcadeConfig/global';
  const cleanDisabled = Array.from(
    new Set(draft.disabledGames.filter((g) => VALID_GAME_IDS.has(g)))
  ).slice(0, 25);

  const questTarget = Math.min(100000, Math.max(1, Math.round(Number(draft.bonusQuestTarget) || 1)));
  const questReward = Math.min(2000, Math.max(10, Math.round(Number(draft.bonusQuestRewardXp) || 50)));
  const promoReward = Math.min(2000, Math.max(0, Math.round(Number(draft.promoRewardXp) || 0)));
  const tournamentPrizeXp = Math.min(
    5000,
    Math.max(50, Math.round(Number(draft.tournamentPrizeXp) || 500))
  );
  const pollVotesA = Math.min(1_000_000, Math.max(0, Math.round(Number(draft.pollVotesA) || 0)));
  const pollVotesB = Math.min(1_000_000, Math.max(0, Math.round(Number(draft.pollVotesB) || 0)));
  const pollVotesC = Math.min(1_000_000, Math.max(0, Math.round(Number(draft.pollVotesC) || 0)));

  const payload = {
    id: 'global',
    bannerEnabled: Boolean(draft.bannerEnabled),
    bannerTone: normalizeBannerTone(draft.bannerTone),
    bannerTitle: draft.bannerTitle.trim().slice(0, 80),
    bannerMessage: draft.bannerMessage.trim().slice(0, 220),
    maintenanceMode: Boolean(draft.maintenanceMode),
    maintenanceMessage:
      (draft.maintenanceMessage.trim() || DEFAULT_ARCADE_CONFIG.maintenanceMessage).slice(0, 220),
    publicLobbiesEnabled: Boolean(draft.publicLobbiesEnabled),
    xpMultiplier: clampXpMultiplier(draft.xpMultiplier),
    disabledGames: cleanDisabled,
    updateModeActive: Boolean(draft.updateModeActive),
    updateCountdownSeconds: clampUpdateCountdown(draft.updateCountdownSeconds),
    updateMessage:
      (draft.updateMessage.trim() || DEFAULT_UPDATE_MESSAGE).slice(0, 180),
    guestPlayEnabled: Boolean(draft.guestPlayEnabled),
    featuredGame: normalizeFeaturedGame(draft.featuredGame),
    forceTheme: normalizeForceTheme(draft.forceTheme),
    multiplayerFrozen: Boolean(draft.multiplayerFrozen),
    blockedWords: sanitizeBlockedWords(draft.blockedWords),
    featuredChessVariant: draft.featuredChessVariant.trim().slice(0, 32) || 'none',
    featuredDriftTrackId: draft.featuredDriftTrackId.trim().slice(0, 32),
    featuredSkiMapId: draft.featuredSkiMapId.trim().slice(0, 32),
    bonusQuestEnabled: Boolean(draft.bonusQuestEnabled),
    bonusQuestTitle:
      (draft.bonusQuestTitle.trim() || DEFAULT_ARCADE_CONFIG.bonusQuestTitle).slice(0, 60),
    bonusQuestDescription:
      (draft.bonusQuestDescription.trim() || DEFAULT_ARCADE_CONFIG.bonusQuestDescription).slice(0, 140),
    bonusQuestGame: normalizeControlledGame(draft.bonusQuestGame),
    bonusQuestMetric: normalizeQuestMetric(draft.bonusQuestMetric),
    bonusQuestTarget: questTarget,
    bonusQuestRewardXp: questReward,
    promoActive: Boolean(draft.promoActive),
    promoCode: sanitizePromoCode(draft.promoCode),
    promoRewardXp: promoReward,
    xpResetEpoch: Math.max(0, Math.round(Number(draft.xpResetEpoch ?? 0))),
    xpResetUnlocks: Boolean(draft.xpResetUnlocks),
    tournamentActive: Boolean(draft.tournamentActive),
    tournamentTitle:
      (draft.tournamentTitle.trim() || DEFAULT_ARCADE_CONFIG.tournamentTitle).slice(0, 60),
    tournamentGame: normalizeControlledGame(draft.tournamentGame),
    tournamentStatus: normalizeTournamentStatus(draft.tournamentStatus),
    tournamentPrizeXp,
    pollActive: Boolean(draft.pollActive),
    pollQuestion: (draft.pollQuestion.trim() || DEFAULT_ARCADE_CONFIG.pollQuestion).slice(0, 100),
    pollOptionA: (draft.pollOptionA.trim() || DEFAULT_ARCADE_CONFIG.pollOptionA).slice(0, 50),
    pollOptionB: (draft.pollOptionB.trim() || DEFAULT_ARCADE_CONFIG.pollOptionB).slice(0, 50),
    pollOptionC: (draft.pollOptionC.trim() || DEFAULT_ARCADE_CONFIG.pollOptionC).slice(0, 50),
    pollVotesA,
    pollVotesB,
    pollVotesC,
    updatedByUid: user.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'arcadeConfig', 'global'), payload);
    clearLegacyLocalConfigOverride();
    void appendAdminAuditLog({
      actorUser: user,
      action: auditLabel,
      target: 'arcadeConfig/global',
      detail: auditDetail,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function triggerUpdateMode(
  user: User,
  currentConfig: ArcadeGlobalConfig,
  seconds = 60,
  customMessage?: string
): Promise<void> {
  const clamped = clampUpdateCountdown(seconds);
  await saveGlobalArcadeConfig(
    user,
    {
      ...currentConfig,
      updateModeActive: true,
      updateCountdownSeconds: clamped,
      updateMessage: (customMessage ?? currentConfig.updateMessage).trim() || DEFAULT_UPDATE_MESSAGE,
    },
    'UPDATE_MODE_START',
    `Triggered ${clamped}s cross-site auto-refresh rollout`
  );
}

export async function cancelUpdateMode(
  user: User,
  currentConfig: ArcadeGlobalConfig
): Promise<void> {
  await saveGlobalArcadeConfig(
    user,
    {
      ...currentConfig,
      updateModeActive: false,
    },
    'UPDATE_MODE_CANCEL',
    'Cancelled active update rollout countdown'
  );
}

function detectUserAgentKind(): 'desktop' | 'mobile' {
  if (typeof navigator === 'undefined') return 'desktop';
  return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
}

export async function publishOnlinePresence(params: {
  user: User;
  nickname: string;
  activeGame: AdminActiveArea;
}): Promise<void> {
  const { user, nickname, activeGame } = params;
  const cleanNick = sanitizeNickname(
    nickname,
    user.isAnonymous ? 'Guest Player' : 'Player'
  ).slice(0, 40);
  const safeArea: AdminActiveArea = VALID_ACTIVE_AREAS.has(activeGame) ? activeGame : 'hub';
  const rawHost = getAppHostLabel();
  const cleanHost = (rawHost || 'localhost').slice(0, 80);

  try {
    await setDoc(doc(db, 'onlinePresence', user.uid), {
      uid: user.uid,
      nickname: cleanNick,
      accountType: user.isAnonymous ? 'guest' : 'google',
      activeGame: safeArea,
      host: cleanHost,
      userAgentKind: detectUserAgentKind(),
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Background presence heartbeat should fail quietly when offline or blocked
  }
}

export async function clearOnlinePresence(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'onlinePresence', uid));
  } catch {
    // Best effort on unload
  }
}

export function subscribeToMyPresenceReset(
  uid: string,
  onNicknameReset: () => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'onlinePresence', uid),
    (snap) => {
      if (!snap.exists()) return;
      const nick = String(snap.data()?.nickname ?? '');
      if (nick === 'Player') {
        onNicknameReset();
      }
    },
    () => {}
  );
}

export function subscribeToOnlinePresence(
  onData: (records: OnlinePresenceRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'onlinePresence'), orderBy('lastSeenAt', 'desc'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const records: OnlinePresenceRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const area = String(data.activeGame ?? 'hub') as AdminActiveArea;
        return {
          uid: String(data.uid ?? d.id),
          nickname: String(data.nickname ?? 'Player').slice(0, 40),
          accountType: data.accountType === 'google' ? 'google' : 'guest',
          activeGame: VALID_ACTIVE_AREAS.has(area) ? area : 'hub',
          host: String(data.host ?? 'localhost').slice(0, 80),
          userAgentKind: data.userAgentKind === 'mobile' ? 'mobile' : 'desktop',
          lastSeenAtMs: toTimestampMs(data.lastSeenAt),
        };
      });
      onData(records);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function adminRemovePresence(uid: string, adminUser?: User): Promise<void> {
  const cleanUid = uid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) return;
  const path = `onlinePresence/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'onlinePresence', cleanUid));
    if (adminUser) {
      void appendAdminAuditLog({
        actorUser: adminUser,
        action: 'PRESENCE_REMOVE',
        target: cleanUid,
        detail: 'Removed active session heartbeat',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminPruneStalePresence(
  records: OnlinePresenceRecord[],
  staleAfterMs = 150_000,
  adminUser?: User
): Promise<number> {
  const now = Date.now();
  const targets = records
    .filter((r) => r.lastSeenAtMs === 0 || now - r.lastSeenAtMs > staleAfterMs)
    .slice(0, 30);
  await Promise.all(targets.map((r) => adminRemovePresence(r.uid)));
  if (adminUser && targets.length > 0) {
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'PRESENCE_PRUNE',
      target: `${targets.length} sessions`,
      detail: `Pruned ${targets.length} stale presence records`,
    });
  }
  return targets.length;
}

export async function adminResetUserNickname(
  adminUser: User,
  targetUid: string
): Promise<void> {
  const cleanUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) throw new Error('Invalid player UID.');

  try {
    const userRef = doc(db, 'users', cleanUid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await updateDoc(userRef, {
        nickname: 'Player',
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // User may not have a saved profile document (e.g. guest)
  }

  try {
    const presRef = doc(db, 'onlinePresence', cleanUid);
    const presSnap = await getDoc(presRef);
    if (presSnap.exists()) {
      await updateDoc(presRef, {
        nickname: 'Player',
        lastSeenAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `onlinePresence/${cleanUid}`);
  }

  void appendAdminAuditLog({
    actorUser: adminUser,
    action: 'NICKNAME_RESET',
    target: cleanUid,
    detail: 'Reset player nickname to "Player"',
  });
}

// ============================================================
// Bans & Multiplayer Suspension
// ============================================================

export function isBanActive(ban: BannedUserRecord | null, nowMs = Date.now()): boolean {
  if (!ban) return false;
  if (ban.expiresAtMs === 0) return true;
  return ban.expiresAtMs > nowMs;
}

export function subscribeToMyBanStatus(
  uid: string,
  onData: (ban: BannedUserRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'bannedUsers', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onData({
        uid: String(d.uid ?? snap.id),
        reason: String(d.reason ?? 'Suspended by moderator'),
        bannedByUid: String(d.bannedByUid ?? ''),
        expiresAtMs: Number(d.expiresAtMs ?? 0),
        updatedAtMs: toTimestampMs(d.updatedAt),
      });
    },
    () => {
      onData(null);
    }
  );
}

export function subscribeToBannedUsersAdmin(
  onData: (bans: BannedUserRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'bannedUsers'), orderBy('updatedAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const bans: BannedUserRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          uid: String(data.uid ?? d.id),
          reason: String(data.reason ?? 'Policy violation'),
          bannedByUid: String(data.bannedByUid ?? ''),
          expiresAtMs: Number(data.expiresAtMs ?? 0),
          updatedAtMs: toTimestampMs(data.updatedAt),
        };
      });
      onData(bans);
    },
    (err) => onError?.(err)
  );
}

export async function adminBanUser(params: {
  adminUser: User;
  targetUid: string;
  reason: string;
  durationHours: number; // 0 = permanent
}): Promise<void> {
  const { adminUser, targetUid, reason, durationHours } = params;
  const cleanUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) throw new Error('Valid target UID is required.');
  if (cleanUid === adminUser.uid) throw new Error('You cannot ban your own admin UID.');
  const cleanReason = reason.trim().slice(0, 160) || 'Multiplayer conduct violation';
  const expiresAtMs =
    durationHours <= 0 ? 0 : Date.now() + Math.round(durationHours * 3600 * 1000);

  const path = `bannedUsers/${cleanUid}`;
  try {
    await setDoc(doc(db, 'bannedUsers', cleanUid), {
      uid: cleanUid,
      reason: cleanReason,
      bannedByUid: adminUser.uid,
      expiresAtMs,
      updatedAt: serverTimestamp(),
    });
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'USER_BAN',
      target: cleanUid,
      detail: `${durationHours <= 0 ? 'Permanent' : `${durationHours}h`} ban: ${cleanReason}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminUnbanUser(adminUser: User, targetUid: string): Promise<void> {
  const cleanUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) return;
  const path = `bannedUsers/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'bannedUsers', cleanUid));
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'USER_UNBAN',
      target: cleanUid,
      detail: 'Lifted multiplayer suspension',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminRemoveFromLeaderboard(params: {
  adminUser: User;
  targetUid: string;
  nickname?: string;
}): Promise<void> {
  const { adminUser, targetUid, nickname } = params;
  const cleanUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid || cleanUid.length > 128) {
    throw new Error('Valid target UID is required.');
  }
  const path = `leaderboards/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'leaderboards', cleanUid));
    const { removeLeaderboardEntryFromCache } = await import('./leaderboardService');
    removeLeaderboardEntryFromCache(cleanUid);
    const label = nickname?.trim() ? `${nickname.trim().slice(0, 32)} (${cleanUid})` : cleanUid;
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'LEADERBOARD_REMOVE',
      target: cleanUid.slice(0, 80),
      detail: `Removed player ${label} from public leaderboards`.slice(0, 220),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

const GUEST_SUBSTRING_RE = /guest/i;
const GENERIC_PLAYER_RE = /^player([\s_\-#]*\d+)?$/i;

export function isGuestOrPlayerNickname(nickname: string | null | undefined): boolean {
  const cleaned = String(nickname ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return false;
  return GUEST_SUBSTRING_RE.test(cleaned) || GENERIC_PLAYER_RE.test(cleaned);
}

export async function adminRemoveGuestAndPlayerEntries(params: {
  adminUser: User;
}): Promise<{
  removedLeaderboards: number;
  removedPresence: number;
  removedSpeedruns: number;
  failedCount: number;
  removedUids: string[];
}> {
  const { adminUser } = params;
  const removedUids = new Set<string>();
  let removedLeaderboards = 0;
  let removedPresence = 0;
  let removedSpeedruns = 0;
  let failedCount = 0;

  const { removeLeaderboardEntryFromCache } = await import('./leaderboardService');

  // 1) Remove matching public leaderboard entries (never removing admin's own UID)
  try {
    const lbSnap = await getDocs(
      query(collection(db, 'leaderboards'), where('visibility', '==', 'public'), limit(500))
    );
    for (const d of lbSnap.docs) {
      if (d.id === adminUser.uid) continue;
      const nick = String(d.data()?.nickname ?? '');
      if (!isGuestOrPlayerNickname(nick)) continue;
      try {
        await deleteDoc(doc(db, 'leaderboards', d.id));
        removeLeaderboardEntryFromCache(d.id);
        removedUids.add(d.id);
        removedLeaderboards += 1;
      } catch {
        failedCount += 1;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leaderboards');
  }

  // 2) Best-effort cleanup of matching onlinePresence docs
  try {
    const presSnap = await getDocs(query(collection(db, 'onlinePresence'), limit(500)));
    for (const d of presSnap.docs) {
      if (d.id === adminUser.uid) continue;
      const nick = String(d.data()?.nickname ?? '');
      if (!isGuestOrPlayerNickname(nick)) continue;
      try {
        await deleteDoc(doc(db, 'onlinePresence', d.id));
        removedPresence += 1;
      } catch {
        failedCount += 1;
      }
    }
  } catch {
    // non-blocking if caller lacks viewOnlineUsers list permission
  }

  // 3) Best-effort cleanup of matching speedrunRecords docs (when deployed)
  try {
    const srSnap = await getDocs(
      query(collection(db, 'speedrunRecords'), where('visibility', '==', 'public'), limit(500))
    );
    for (const d of srSnap.docs) {
      if (String(d.data()?.uid ?? '') === adminUser.uid) continue;
      const nick = String(d.data()?.nickname ?? '');
      if (!isGuestOrPlayerNickname(nick)) continue;
      try {
        await deleteDoc(doc(db, 'speedrunRecords', d.id));
        removedSpeedruns += 1;
      } catch {
        failedCount += 1;
      }
    }
  } catch {
    // speedrunRecords rules may not be deployed yet
  }

  void appendAdminAuditLog({
    actorUser: adminUser,
    action: 'LEADERBOARD_REMOVE',
    target: 'bulk:guest-player',
    detail: `Bulk removed Guest/Player entries (LB: ${removedLeaderboards}, Presence: ${removedPresence}, Speedruns: ${removedSpeedruns}, Failed: ${failedCount})`.slice(0, 220),
  });

  return {
    removedLeaderboards,
    removedPresence,
    removedSpeedruns,
    failedCount,
    removedUids: Array.from(removedUids),
  };
}

// ============================================================
// Direct Player Alerts & Broadcast Notices
// ============================================================

function docToPlayerAlert(id: string, data: Record<string, unknown>): PlayerAlertRecord {
  const area = String(data.targetGame ?? 'all');
  const validTarget =
    area === 'all' || VALID_ACTIVE_AREAS.has(area as AdminActiveArea)
      ? (area as PlayerAlertRecord['targetGame'])
      : 'all';
  return {
    id: String(data.id ?? id),
    targetUid: String(data.targetUid ?? ''),
    targetGame: validTarget,
    title: String(data.title ?? 'Notice'),
    message: String(data.message ?? ''),
    tone: data.tone === 'warning' ? 'warning' : 'info',
    createdByUid: String(data.createdByUid ?? ''),
    createdAtMs: toTimestampMs(data.createdAt),
  };
}

export function subscribeToPlayerAlertsAdmin(
  onData: (alerts: PlayerAlertRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'playerAlerts'), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => docToPlayerAlert(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError?.(err)
  );
}

export function subscribeToMyPlayerAlerts(
  uid: string,
  onData: (alerts: PlayerAlertRecord[]) => void
): Unsubscribe {
  let directAlerts: PlayerAlertRecord[] = [];
  let channelAlerts: PlayerAlertRecord[] = [];

  const emit = () => {
    const map = new Map<string, PlayerAlertRecord>();
    for (const a of [...directAlerts, ...channelAlerts]) {
      map.set(a.id, a);
    }
    const sorted = Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    onData(sorted.slice(0, 15));
  };

  // Single-field filters only (no orderBy) to avoid composite index requirements
  const qDirect = query(collection(db, 'playerAlerts'), where('targetUid', '==', uid), limit(15));
  const qChannel = query(collection(db, 'playerAlerts'), where('targetUid', '==', ''), limit(15));

  const unsub1 = onSnapshot(
    qDirect,
    (snap) => {
      directAlerts = snap.docs.map((d) => docToPlayerAlert(d.id, d.data() as Record<string, unknown>));
      emit();
    },
    () => {}
  );
  const unsub2 = onSnapshot(
    qChannel,
    (snap) => {
      channelAlerts = snap.docs.map((d) => docToPlayerAlert(d.id, d.data() as Record<string, unknown>));
      emit();
    },
    () => {}
  );

  return () => {
    unsub1();
    unsub2();
  };
}

export async function adminSendPlayerAlert(params: {
  adminUser: User;
  targetUid: string; // '' = broadcast
  targetGame: 'all' | AdminActiveArea;
  title: string;
  message: string;
  tone: 'info' | 'warning';
}): Promise<string> {
  const { adminUser, targetUid, targetGame, title, message, tone } = params;
  const cleanTargetUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const cleanTitle = title.trim().slice(0, 80);
  const cleanMessage = message.trim().slice(0, 240);
  if (!cleanTitle || !cleanMessage) {
    throw new Error('Alert title and message are required.');
  }

  const id = generateRecordId('ALR');
  const path = `playerAlerts/${id}`;
  try {
    await setDoc(doc(db, 'playerAlerts', id), {
      id,
      targetUid: cleanTargetUid,
      targetGame,
      title: cleanTitle,
      message: cleanMessage,
      tone: tone === 'warning' ? 'warning' : 'info',
      createdByUid: adminUser.uid,
      createdAt: serverTimestamp(),
    });
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'PLAYER_ALERT_SEND',
      target: cleanTargetUid || `channel:${targetGame}`,
      detail: `${cleanTitle} — ${cleanMessage}`.slice(0, 220),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    return id;
  }
}

export async function adminSendPrankEffect(params: {
  adminUser: User;
  targetUid: string; // '' = broadcast
  targetGame: 'all' | AdminActiveArea;
  effectId: PrankEffectId;
  headline?: string;
  message?: string;
}): Promise<string> {
  const { adminUser, targetUid, targetGame, effectId, headline, message } = params;
  if (!canUserAccessJumpscares(adminUser)) {
    throw new Error('Only thongbamrungsukanya@gmail.com can trigger jumpscares and prank effects.');
  }
  const def = getPrankEffectDef(effectId);
  const cleanTargetUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const encodedTitle = encodePrankEffectTitle(effectId, headline);
  const cleanMessage = ((message ?? '').trim() || def.defaultMessage).slice(0, 240);

  const id = generateRecordId('FX');
  const path = `playerAlerts/${id}`;
  try {
    await setDoc(doc(db, 'playerAlerts', id), {
      id,
      targetUid: cleanTargetUid,
      targetGame,
      title: encodedTitle,
      message: cleanMessage,
      tone: 'warning',
      createdByUid: adminUser.uid,
      createdAt: serverTimestamp(),
    });
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'PLAYER_PRANK_SEND',
      target: (cleanTargetUid || `channel:${targetGame}`).slice(0, 80),
      detail: `[${def.name}] ${cleanMessage}`.slice(0, 220),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    return id;
  }
}

export async function adminDeletePlayerAlert(adminUser: User, alertId: string): Promise<void> {
  const path = `playerAlerts/${alertId}`;
  try {
    await deleteDoc(doc(db, 'playerAlerts', alertId));
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'PLAYER_ALERT_DELETE',
      target: alertId,
      detail: 'Dismissed alert from active delivery',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================
// Player Feedback & Bug/Abuse Reports Inbox
// ============================================================

function docToFeedbackReport(id: string, data: Record<string, unknown>): FeedbackReportRecord {
  const area = String(data.gameArea ?? 'hub') as AdminActiveArea;
  const cat = String(data.category ?? 'bug') as FeedbackReportCategory;
  const st = String(data.status ?? 'open') as FeedbackReportStatus;
  return {
    id: String(data.id ?? id),
    reporterUid: String(data.reporterUid ?? ''),
    reporterName: String(data.reporterName ?? 'Player'),
    reportedUid: String(data.reportedUid ?? ''),
    category: cat === 'player' || cat === 'suggestion' ? cat : 'bug',
    gameArea: VALID_ACTIVE_AREAS.has(area) ? area : 'hub',
    subject: String(data.subject ?? ''),
    message: String(data.message ?? ''),
    host: String(data.host ?? 'localhost'),
    status: st === 'resolved' || st === 'dismissed' ? st : 'open',
    createdAtMs: toTimestampMs(data.createdAt),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export async function submitFeedbackReport(params: {
  user: User;
  reporterName: string;
  reportedUid?: string;
  category: FeedbackReportCategory;
  gameArea: AdminActiveArea;
  subject: string;
  message: string;
}): Promise<string> {
  const { user, reporterName, reportedUid = '', category, gameArea, subject, message } = params;
  const cleanSubject = subject.trim().slice(0, 80);
  const cleanMsg = message.trim().slice(0, 500);
  if (cleanSubject.length < 3 || cleanMsg.length < 5) {
    throw new Error('Please provide a subject (3+ chars) and details (5+ chars).');
  }
  const cleanReporter = sanitizeNickname(
    reporterName,
    user.isAnonymous ? 'Guest' : 'Player'
  ).slice(0, 40);
  const cleanReportedUid = reportedUid.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const rawHost = getAppHostLabel();

  const id = generateRecordId('REP');
  const path = `feedbackReports/${id}`;
  try {
    await setDoc(doc(db, 'feedbackReports', id), {
      id,
      reporterUid: user.uid,
      reporterName: cleanReporter,
      reportedUid: cleanReportedUid,
      category,
      gameArea: VALID_ACTIVE_AREAS.has(gameArea) ? gameArea : 'hub',
      subject: cleanSubject,
      message: cleanMsg,
      host: (rawHost || 'localhost').slice(0, 80),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    return id;
  }
}

export function subscribeToFeedbackReportsAdmin(
  onData: (reports: FeedbackReportRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'feedbackReports'), orderBy('updatedAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => docToFeedbackReport(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError?.(err)
  );
}

export async function adminUpdateReportStatus(
  adminUser: User,
  reportId: string,
  status: FeedbackReportStatus
): Promise<void> {
  const path = `feedbackReports/${reportId}`;
  try {
    await updateDoc(doc(db, 'feedbackReports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'REPORT_TRIAGE',
      target: reportId,
      detail: `Marked report status as ${status}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteFeedbackReport(
  adminUser: User,
  reportId: string
): Promise<void> {
  const path = `feedbackReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'feedbackReports', reportId));
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'REPORT_DELETE',
      target: reportId,
      detail: 'Deleted inbox report',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================
// Admin Audit Log
// ============================================================

export function subscribeToAdminAuditLogs(
  onData: (logs: AdminAuditLogRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const logs: AdminAuditLogRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id ?? d.id),
          actorUid: String(data.actorUid ?? ''),
          actorEmail: String(data.actorEmail ?? ''),
          action: String(data.action ?? ''),
          target: String(data.target ?? ''),
          detail: String(data.detail ?? ''),
          createdAtMs: toTimestampMs(data.createdAt),
        };
      });
      onData(logs);
    },
    (err) => onError?.(err)
  );
}

// ============================================================
// Live Room Monitors & Match Preview Inspector
// ============================================================

export function subscribeToAdminChessRooms(
  onData: (rooms: AdminRoomSummary[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'chessGames'), orderBy('updatedAt', 'desc'), limit(35));
  return onSnapshot(
    q,
    (snap) => {
      const rooms: AdminRoomSummary[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const hostUid = String(data.hostUid ?? '');
        const guestUid = String(data.guestUid ?? '');
        return {
          gameType: 'chess',
          id: String(data.id ?? d.id),
          status: (data.status as AdminRoomSummary['status']) ?? 'open',
          visibility: (data.visibility as AdminRoomSummary['visibility']) ?? 'link',
          hostName: String(data.hostName ?? 'Host'),
          guestName: String(data.guestName ?? ''),
          detail: `${String(data.variant ?? 'standard')} · ply ${Number(data.ply ?? 0)}`,
          playerUids: [hostUid, guestUid].filter(Boolean),
          updatedAtMs: toTimestampMs(data.updatedAt),
        };
      });
      onData(rooms);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeToAdminPoolRooms(
  onData: (rooms: AdminRoomSummary[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'poolGames'), orderBy('updatedAt', 'desc'), limit(35));
  return onSnapshot(
    q,
    (snap) => {
      const rooms: AdminRoomSummary[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const hostUid = String(data.hostUid ?? '');
        const guestUid = String(data.guestUid ?? '');
        return {
          gameType: 'pool',
          id: String(data.id ?? d.id),
          status: (data.status as AdminRoomSummary['status']) ?? 'open',
          visibility: (data.visibility as AdminRoomSummary['visibility']) ?? 'link',
          hostName: String(data.hostName ?? 'Host'),
          guestName: String(data.guestName ?? ''),
          detail: `${String(data.mode ?? '8-ball')} · ${Number(data.shotCount ?? 0)} shots`,
          playerUids: [hostUid, guestUid].filter(Boolean),
          updatedAtMs: toTimestampMs(data.updatedAt),
        };
      });
      onData(rooms);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeToAdminDriftRooms(
  onData: (rooms: AdminRoomSummary[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'driftRooms'), orderBy('updatedAt', 'desc'), limit(35));
  return onSnapshot(
    q,
    (snap) => {
      const rooms: AdminRoomSummary[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const hostUid = String(data.hostUid ?? '');
        const guestUid = String(data.guestUid ?? '');
        return {
          gameType: 'drift',
          id: String(data.id ?? d.id),
          status: (data.status as AdminRoomSummary['status']) ?? 'open',
          visibility: (data.visibility as AdminRoomSummary['visibility']) ?? 'link',
          hostName: String(data.hostName ?? 'Host'),
          guestName: String(data.guestName ?? ''),
          detail: `${String(data.trackId ?? 'circuit')} · ${Number(data.laps ?? 2)} laps`,
          playerUids: [hostUid, guestUid].filter(Boolean),
          updatedAtMs: toTimestampMs(data.updatedAt),
        };
      });
      onData(rooms);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeToAdminSketchRooms(
  onData: (rooms: AdminRoomSummary[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'sketchRooms'), orderBy('updatedAt', 'desc'), limit(35));
  return onSnapshot(
    q,
    (snap) => {
      const rooms: AdminRoomSummary[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const playerCount = Number(data.playerCount ?? 0);
        const maxPlayers = Number(data.maxPlayers ?? 6);
        const drawerName = String(data.drawerName ?? '');
        const phase = String(data.phase ?? 'lobby');
        const currentRound = Number(data.currentRound ?? 1);
        const totalRounds = Number(data.totalRounds ?? 3);
        const playerUids = Array.isArray(data.playerUids) ? data.playerUids.map(String) : [];
        return {
          gameType: 'sketch',
          id: String(data.id ?? d.id),
          status: (data.status as AdminRoomSummary['status']) ?? 'open',
          visibility: (data.visibility as AdminRoomSummary['visibility']) ?? 'link',
          hostName: String(data.hostName ?? 'Host'),
          guestName: `${playerCount}/${maxPlayers} players${
            drawerName && phase !== 'lobby' && phase !== 'game-over' ? ` · Drawing: ${drawerName}` : ''
          }`,
          detail: `Round ${currentRound}/${totalRounds} · ${phase} · ${String(data.wordPack ?? 'mixed')}`,
          playerUids,
          updatedAtMs: toTimestampMs(data.updatedAt),
        };
      });
      onData(rooms);
    },
    (err) => {
      onError?.(err);
    }
  );
}

function getCollectionForGameType(gameType: AdminRoomGameType): string {
  if (gameType === 'chess') return 'chessGames';
  if (gameType === 'pool') return 'poolGames';
  if (gameType === 'sketch') return 'sketchRooms';
  return 'driftRooms';
}

export async function adminFetchRoomPreview(
  gameType: AdminRoomGameType,
  roomId: string
): Promise<AdminRoomPreviewData | null> {
  const col = getCollectionForGameType(gameType);
  const path = `${col}/${roomId}`;
  try {
    const snap = await getDoc(doc(db, col, roomId));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const base: AdminRoomPreviewData = {
      gameType,
      id: String(d.id ?? snap.id),
      status: String(d.status ?? 'open'),
      visibility: String(d.visibility ?? 'link'),
      hostUid: String(d.hostUid ?? ''),
      hostName: String(d.hostName ?? 'Host'),
      guestUid: String(d.guestUid ?? ''),
      guestName: String(d.guestName ?? ''),
      updatedAtMs: toTimestampMs(d.updatedAt),
    };
    if (gameType === 'chess') {
      base.chess = {
        variant: String(d.variant ?? 'standard'),
        fen: String(d.fen ?? ''),
        turn: d.turn === 'b' ? 'b' : 'w',
        ply: Number(d.ply ?? 0),
        timeControlId: String(d.timeControlId ?? 'none'),
        whiteClockMs: Number(d.whiteClockMs ?? 0),
        blackClockMs: Number(d.blackClockMs ?? 0),
        lastMoveSan: String(d.lastMoveSan ?? ''),
        endHeadline: String(d.endHeadline ?? ''),
      };
    } else if (gameType === 'pool') {
      const balls = Array.isArray(d.balls) ? d.balls : [];
      base.pool = {
        mode: String(d.mode ?? '8-ball'),
        turn: Number(d.turn ?? 1),
        shotCount: Number(d.shotCount ?? 0),
        ballInHand: Boolean(d.ballInHand),
        activeBallCount: balls.length,
        lastStatusText: String(d.lastStatusText ?? ''),
        winner: String(d.winner ?? ''),
      };
    } else if (gameType === 'sketch') {
      const playerCount = Number(d.playerCount ?? 0);
      const maxPlayers = Number(d.maxPlayers ?? 6);
      base.guestName = `${playerCount}/${maxPlayers} players`;
      base.sketch = {
        wordPack: String(d.wordPack ?? 'mixed'),
        phase: String(d.phase ?? 'lobby'),
        currentRound: Number(d.currentRound ?? 1),
        totalRounds: Number(d.totalRounds ?? 3),
        drawTimeSec: Number(d.drawTimeSec ?? 75),
        playerCount,
        maxPlayers,
        drawerUid: String(d.drawerUid ?? ''),
        drawerName: String(d.drawerName ?? ''),
        turnSeq: Number(d.turnSeq ?? 0),
        clearSeq: Number(d.clearSeq ?? 0),
        wordLength: Number(d.wordLength ?? 0),
        wordHint: String(d.wordHint ?? ''),
        wordReveal: String(d.wordReveal ?? ''),
        guessedUids: Array.isArray(d.guessedUids) ? d.guessedUids.map(String) : [],
        turnEndsAtMs: Number(d.turnEndsAtMs ?? 0),
        winnerName: String(d.winnerName ?? ''),
        lastStatusText: String(d.lastStatusText ?? ''),
      };
    } else {
      base.drift = {
        trackId: String(d.trackId ?? 'coastal-twilight'),
        laps: Number(d.laps ?? 2),
        hostCarClass: String(d.hostCarClass ?? ''),
        guestCarClass: String(d.guestCarClass ?? ''),
        winnerName: String(d.winnerName ?? ''),
        endReason: String(d.endReason ?? ''),
      };
    }
    return base;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

export async function adminAbortRoom(
  gameType: AdminRoomGameType,
  roomId: string,
  adminUser?: User
): Promise<void> {
  const col = getCollectionForGameType(gameType);
  const path = `${col}/${roomId}`;
  try {
    if (gameType === 'chess') {
      await updateDoc(doc(db, col, roomId), {
        status: 'aborted',
        endReason: 'aborted',
        endHeadline: 'Match Closed by Admin',
        endDetail: 'This online room was closed by a SquareEight administrator.',
        updatedAt: serverTimestamp(),
      });
    } else if (gameType === 'pool') {
      await updateDoc(doc(db, col, roomId), {
        status: 'aborted',
        endReason: 'Closed by Admin',
        lastStatusText: 'Table closed by administrator.',
        updatedAt: serverTimestamp(),
      });
    } else if (gameType === 'sketch') {
      await updateDoc(doc(db, col, roomId), {
        status: 'aborted',
        phase: 'game-over',
        lastStatusText: 'Room closed by administrator.',
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, col, roomId), {
        status: 'aborted',
        endReason: 'Closed by Admin',
        updatedAt: serverTimestamp(),
      });
    }
    if (adminUser) {
      void appendAdminAuditLog({
        actorUser: adminUser,
        action: 'ROOM_ABORT',
        target: `${gameType}/${roomId}`,
        detail: `Aborted live ${gameType} match`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteRoom(
  gameType: AdminRoomGameType,
  roomId: string,
  adminUser?: User
): Promise<void> {
  const col = getCollectionForGameType(gameType);
  const path = `${col}/${roomId}`;
  try {
    await deleteDoc(doc(db, col, roomId));
    if (adminUser) {
      void appendAdminAuditLog({
        actorUser: adminUser,
        action: 'ROOM_DELETE',
        target: `${gameType}/${roomId}`,
        detail: `Deleted ${gameType} room document`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminCleanupFinishedRooms(
  rooms: AdminRoomSummary[],
  adminUser?: User
): Promise<number> {
  const targets = rooms
    .filter((r) => r.status === 'finished' || r.status === 'aborted')
    .slice(0, 25);
  await Promise.all(targets.map((r) => adminDeleteRoom(r.gameType, r.id)));
  if (adminUser && targets.length > 0) {
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'ROOMS_CLEANUP',
      target: `${targets.length} rooms`,
      detail: `Cleaned ${targets.length} finished or aborted rooms`,
    });
  }
  return targets.length;
}

export function subscribeToAdminRoles(
  onData: (roles: AdminRoleRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'adminRoles'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const roles: AdminRoleRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: String(data.id ?? d.id),
            name: String(data.name ?? 'Custom Role').slice(0, 40),
            description: String(data.description ?? '').slice(0, 160),
            color: normalizeRoleColor(data.color),
            permissions: normalizeAdminPermissions(data.permissions, EMPTY_ADMIN_PERMISSIONS),
            createdByUid: String(data.createdByUid ?? ''),
            updatedAtMs: toTimestampMs(data.updatedAt),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(roles);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function saveAdminRole(
  ownerUser: User,
  params: {
    id?: string;
    name: string;
    description: string;
    color: AdminRoleColor;
    permissions: AdminPermissionsMap;
  },
  assignedMembers: AdminMemberRecord[] = []
): Promise<string> {
  const cleanName = params.name.trim().slice(0, 40);
  if (!cleanName) {
    throw new Error('Provide a role name.');
  }
  const cleanDesc = params.description.trim().slice(0, 160);
  const cleanColor = normalizeRoleColor(params.color);
  const cleanPerms = normalizeAdminPermissions(params.permissions, EMPTY_ADMIN_PERMISSIONS);
  const isUpdate = Boolean(params.id);
  const roleId = isUpdate
    ? String(params.id).trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
    : generateRecordId('ROLE');
  if (roleId.length < 4) {
    throw new Error('Invalid role ID.');
  }

  const path = `adminRoles/${roleId}`;
  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'adminRoles', roleId), {
        name: cleanName,
        description: cleanDesc,
        color: cleanColor,
        permissions: cleanPerms,
        updatedAt: serverTimestamp(),
      });

      // Propagate updated role name & permissions to all members assigned this role
      const linkedMembers = assignedMembers.filter((m) => m.roleId === roleId);
      if (linkedMembers.length > 0) {
        const batch = writeBatch(db);
        for (const member of linkedMembers) {
          batch.update(doc(db, 'admins', member.uid), {
            roleName: cleanName,
            permissions: cleanPerms,
            addedByUid: ownerUser.uid,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'staffBadges', member.uid), {
            uid: member.uid,
            role: member.role === 'owner' ? 'owner' : 'moderator',
            roleName: cleanName,
            color: cleanColor,
            visibility: 'public',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } else {
      await setDoc(doc(db, 'adminRoles', roleId), {
        id: roleId,
        name: cleanName,
        description: cleanDesc,
        color: cleanColor,
        permissions: cleanPerms,
        createdByUid: ownerUser.uid,
        updatedAt: serverTimestamp(),
      });
    }

    const allowedCount = Object.values(cleanPerms).filter(Boolean).length;
    void appendAdminAuditLog({
      actorUser: ownerUser,
      action: isUpdate ? 'ROLE_UPDATE' : 'ROLE_CREATE',
      target: roleId,
      detail: `${isUpdate ? 'Updated' : 'Created'} role "${cleanName}" (${allowedCount}/10 permissions)`,
    });
    return roleId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAdminRole(
  roleId: string,
  ownerUser?: User,
  roleName?: string
): Promise<void> {
  const cleanId = roleId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  if (!cleanId) return;
  const path = `adminRoles/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'adminRoles', cleanId));
    if (ownerUser) {
      void appendAdminAuditLog({
        actorUser: ownerUser,
        action: 'ROLE_DELETE',
        target: cleanId,
        detail: `Deleted custom admin role ${roleName ? `"${roleName}"` : cleanId}`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeToAdminMembers(
  onData: (members: AdminMemberRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'admins'), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const members: AdminMemberRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const role = data.role === 'owner' ? 'owner' : 'moderator';
        return {
          uid: String(data.uid ?? d.id),
          email: String(data.email ?? ''),
          role,
          roleId: String(data.roleId ?? 'custom').slice(0, 32) || 'custom',
          roleName:
            String(data.roleName ?? (role === 'owner' ? 'Owner' : 'Moderator')).slice(0, 40) ||
            'Moderator',
          permissions:
            role === 'owner'
              ? { ...OWNER_FULL_PERMISSIONS }
              : normalizeAdminPermissions(data.permissions, EMPTY_ADMIN_PERMISSIONS),
          addedByUid: String(data.addedByUid ?? ''),
          updatedAtMs: toTimestampMs(data.updatedAt),
        };
      });
      onData(members);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function saveAdminMember(
  ownerUser: User,
  params: {
    uid: string;
    email: string;
    roleId?: string;
    roleName?: string;
    roleColor?: AdminRoleColor;
    permissions: AdminPermissionsMap;
    isUpdate?: boolean;
  }
): Promise<void> {
  const cleanUid = params.uid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 160);
  if (!cleanUid || cleanEmail.length < 3 || !cleanEmail.includes('@')) {
    throw new Error('Provide a valid Firebase UID and verified email address.');
  }
  const cleanRoleId =
    (params.roleId ?? 'custom').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'custom';
  const cleanRoleName = (params.roleName ?? 'Moderator').trim().slice(0, 40) || 'Moderator';
  const cleanRoleColor = normalizeRoleColor(params.roleColor);
  const cleanPerms = normalizeAdminPermissions(params.permissions, EMPTY_ADMIN_PERMISSIONS);
  const allowedCount = Object.values(cleanPerms).filter(Boolean).length;

  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      role: 'moderator',
      roleId: cleanRoleId,
      roleName: cleanRoleName,
      permissions: cleanPerms,
      addedByUid: ownerUser.uid,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'staffBadges', cleanUid), {
      uid: cleanUid,
      role: 'moderator',
      roleName: cleanRoleName,
      color: cleanRoleColor,
      visibility: 'public',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    void appendAdminAuditLog({
      actorUser: ownerUser,
      action: params.isUpdate ? 'MOD_PERMS_UPDATE' : 'MOD_GRANT',
      target: cleanUid,
      detail: `${params.isUpdate ? 'Updated' : 'Granted'} "${cleanRoleName}" (${allowedCount}/10 permissions) for ${cleanEmail}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function addAdminModerator(
  ownerUser: User,
  targetUid: string,
  targetEmail: string
): Promise<void> {
  return saveAdminMember(ownerUser, {
    uid: targetUid,
    email: targetEmail,
    roleId: 'default-mod',
    roleName: 'Moderator',
    roleColor: 'emerald',
    permissions: DEFAULT_MODERATOR_PERMISSIONS,
  });
}

export async function removeAdminModerator(
  targetUid: string,
  ownerUser?: User
): Promise<void> {
  const cleanUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) return;
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
    await deleteDoc(doc(db, 'staffBadges', cleanUid)).catch(() => {});
    if (ownerUser) {
      void appendAdminAuditLog({
        actorUser: ownerUser,
        action: 'MOD_REVOKE',
        target: cleanUid,
        detail: 'Revoked moderator privileges',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export interface SingleplayerMatchRecord {
  id: string;
  uid: string;
  nickname: string;
  mode: string;
  opponentLabel: string;
  humanColor: string;
  status: 'live' | 'completed';
  winner: string;
  movesCount: number;
  moves: string[];
  startFen: string;
  currentFen: string;
  turn: 'w' | 'b';
  lastMoveSan: string;
  playedAtMs: number;
  updatedAtMs?: number;
}

const knownLiveSingleplayerOwners = new Map<string, string>();
const completedSingleplayerIds = new Set<string>();
const knownLiveArcadeSessionOwners = new Map<string, string>();
const endedLiveArcadeSessionIds = new Set<string>();

export async function syncLiveSingleplayerMatch(user: User, match: {
  id: string;
  nickname?: string;
  mode: string;
  opponentLabel: string;
  humanColor: string;
  startFen: string;
  currentFen: string;
  turn: 'w' | 'b';
  movesCount: number;
  moves: (string | { san: string })[];
  lastMoveSan?: string;
}): Promise<void> {
  const safeId = match.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || generateRecordId('SP');
  if (completedSingleplayerIds.has(safeId)) return;
  const knownOwner = knownLiveSingleplayerOwners.get(safeId);
  if (knownOwner && knownOwner !== user.uid) return;

  const docRef = doc(db, 'singleplayerChessGames', safeId);
  const resolvedNick = sanitizeNickname(
    match.nickname || user.displayName || user.email || 'Player',
    'Player'
  ).slice(0, 40);
  const payload = {
    nickname: resolvedNick,
    mode: String(match.mode || 'stockfish').slice(0, 24),
    opponentLabel: String(match.opponentLabel || 'Opponent').slice(0, 60),
    humanColor: match.humanColor === 'b' ? 'b' : 'w',
    status: 'live' as const,
    winner: '',
    movesCount: Math.min(1000, Math.max(0, Math.round(Number(match.movesCount) || 0))),
    moves: match.moves.slice(0, 500).map((m) => (typeof m === 'string' ? m : m.san || '').slice(0, 32)),
    startFen: String(match.startFen || '').slice(0, 160),
    currentFen: String(match.currentFen || match.startFen || '').slice(0, 160),
    turn: match.turn === 'b' ? ('b' as const) : ('w' as const),
    lastMoveSan: String(match.lastMoveSan || '').slice(0, 32),
    playedAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (knownOwner === user.uid) {
      await updateDoc(docRef, payload);
      return;
    }
    knownLiveSingleplayerOwners.set(safeId, user.uid);
    await setDoc(docRef, {
      id: safeId,
      uid: user.uid,
      ...payload,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    knownLiveSingleplayerOwners.delete(safeId);
    console.warn('Could not sync live singleplayer match:', err);
  }
}

export async function publishSingleplayerMatch(user: User, match: {
  id: string;
  nickname?: string;
  mode: string;
  opponentLabel: string;
  humanColor: string;
  winner: string;
  movesCount: number;
  moves: (string | { san: string })[];
  startFen: string;
  currentFen?: string;
  turn?: 'w' | 'b';
  lastMoveSan?: string;
  playedAt?: string | number;
  isExistingLiveGame?: boolean;
}): Promise<void> {
  const safeId =
    match.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || generateRecordId('SP');
  if (completedSingleplayerIds.has(safeId)) return;
  const knownOwner = knownLiveSingleplayerOwners.get(safeId);
  if (knownOwner && knownOwner !== user.uid) return;

  try {
    const docRef = doc(db, 'singleplayerChessGames', safeId);
    const resolvedNick = sanitizeNickname(
      match.nickname || user.displayName || user.email || 'Player',
      'Player'
    ).slice(0, 40);
    const body = {
      nickname: resolvedNick,
      mode: String(match.mode || 'stockfish').slice(0, 24),
      opponentLabel: String(match.opponentLabel || 'Opponent').slice(0, 60),
      humanColor: match.humanColor === 'b' ? 'b' : 'w',
      status: 'completed' as const,
      winner:
        match.winner === 'w' || match.winner === 'b' || match.winner === 'draw'
          ? match.winner
          : '',
      movesCount: Math.min(1000, Math.max(0, Math.round(Number(match.movesCount) || 0))),
      moves: match.moves.slice(0, 500).map((m) => (typeof m === 'string' ? m : m.san || '').slice(0, 32)),
      startFen: String(match.startFen || '').slice(0, 160),
      currentFen: String(match.currentFen || match.startFen || '').slice(0, 160),
      turn: match.turn === 'b' ? ('b' as const) : ('w' as const),
      lastMoveSan: String(match.lastMoveSan || '').slice(0, 32),
      playedAt: String(match.playedAt || new Date().toISOString()).slice(0, 40),
      updatedAt: serverTimestamp(),
    };

    if (knownOwner === user.uid || match.isExistingLiveGame) {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        const data = existingSnap.data();
        if (data?.uid !== user.uid || data?.status === 'completed') {
          completedSingleplayerIds.add(safeId);
          return;
        }
        await updateDoc(docRef, body);
      } else {
        await setDoc(docRef, {
          id: safeId,
          uid: user.uid,
          ...body,
          createdAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(docRef, {
        id: safeId,
        uid: user.uid,
        ...body,
        createdAt: serverTimestamp(),
      });
    }
    completedSingleplayerIds.add(safeId);
    knownLiveSingleplayerOwners.delete(safeId);
  } catch (err) {
    console.warn('Could not publish singleplayer match to cloud:', err);
  }
}

export function subscribeToAdminSingleplayerGames(
  onData: (records: SingleplayerMatchRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'singleplayerChessGames'), orderBy('playedAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const records = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const startFen = String(data.startFen ?? '');
        const currentFen = String(data.currentFen ?? startFen);
        const status: 'live' | 'completed' = data.status === 'live' ? 'live' : 'completed';
        const turn: 'w' | 'b' = data.turn === 'b' ? 'b' : 'w';
        return {
          id: String(data.id ?? d.id),
          uid: String(data.uid ?? ''),
          nickname: String(data.nickname ?? 'Player'),
          mode: String(data.mode ?? 'stockfish'),
          opponentLabel: String(data.opponentLabel ?? 'Opponent'),
          humanColor: String(data.humanColor ?? 'w'),
          status,
          winner: String(data.winner ?? ''),
          movesCount: Number(data.movesCount ?? 0),
          moves: Array.isArray(data.moves) ? data.moves.map(String) : [],
          startFen,
          currentFen,
          turn,
          lastMoveSan: String(data.lastMoveSan ?? ''),
          playedAtMs: toTimestampMs(data.playedAt) || Number(data.playedAt ?? Date.now()),
          updatedAtMs: toTimestampMs(data.updatedAt) || undefined,
        };
      });
      records.sort((a, b) => {
        if (a.status === 'live' && b.status !== 'live') return -1;
        if (b.status === 'live' && a.status !== 'live') return 1;
        return (b.updatedAtMs || b.playedAtMs) - (a.updatedAtMs || a.playedAtMs);
      });
      onData(records);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeToSingleplayerGameMatch(
  matchId: string,
  onData: (record: SingleplayerMatchRecord | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanId = matchId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanId) {
    onData(null);
    return () => {};
  }
  const docRef = doc(db, 'singleplayerChessGames', cleanId);
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      const startFen = String(data.startFen ?? '');
      const currentFen = String(data.currentFen ?? startFen);
      const status: 'live' | 'completed' = data.status === 'live' ? 'live' : 'completed';
      const turn: 'w' | 'b' = data.turn === 'b' ? 'b' : 'w';
      onData({
        id: String(data.id ?? snap.id),
        uid: String(data.uid ?? ''),
        nickname: String(data.nickname ?? 'Player'),
        mode: String(data.mode ?? 'stockfish'),
        opponentLabel: String(data.opponentLabel ?? 'Opponent'),
        humanColor: String(data.humanColor ?? 'w'),
        status,
        winner: String(data.winner ?? ''),
        movesCount: Number(data.movesCount ?? 0),
        moves: Array.isArray(data.moves) ? data.moves.map(String) : [],
        startFen,
        currentFen,
        turn,
        lastMoveSan: String(data.lastMoveSan ?? ''),
        playedAtMs: toTimestampMs(data.playedAt) || Number(data.playedAt ?? Date.now()),
        updatedAtMs: toTimestampMs(data.updatedAt) || undefined,
      });
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function adminDeleteSingleplayerMatch(matchId: string, adminUser?: User): Promise<void> {
  const cleanId = matchId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanId) return;
  const path = `singleplayerChessGames/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'singleplayerChessGames', cleanId));
    if (adminUser) {
      void appendAdminAuditLog({
        actorUser: adminUser,
        action: 'SINGLEPLAYER_MATCH_DELETE',
        target: cleanId,
        detail: 'Deleted singleplayer chess match record',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================
// Live Singleplayer & Bot Arcade Sessions (Real-Time Spectating)
// ============================================================

function docToLiveArcadeSession(id: string, data: Record<string, unknown>): LiveArcadeSessionRecord {
  const rawGame = String(data.gameId ?? 'pool') as AdminControlledGameId;
  const gameId: AdminControlledGameId = VALID_GAME_IDS.has(rawGame) ? rawGame : 'pool';
  return {
    id: String(data.id ?? id),
    uid: String(data.uid ?? ''),
    nickname: String(data.nickname ?? 'Player'),
    gameId,
    modeLabel: String(data.modeLabel ?? 'Solo'),
    opponentLabel: String(data.opponentLabel ?? 'Bot'),
    status: data.status === 'ended' ? 'ended' : 'live',
    headline: String(data.headline ?? ''),
    stateJson: String(data.stateJson ?? '{}'),
    startedAtMs: Math.max(0, Number(data.startedAtMs ?? 0)),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export async function syncLiveArcadeSession(
  user: User,
  session: {
    id: string;
    nickname?: string;
    gameId: AdminControlledGameId;
    modeLabel: string;
    opponentLabel: string;
    headline: string;
    stateJson: string;
    startedAtMs: number;
  }
): Promise<void> {
  const safeId = session.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!safeId || endedLiveArcadeSessionIds.has(safeId)) return;
  const knownOwner = knownLiveArcadeSessionOwners.get(safeId);
  if (knownOwner && knownOwner !== user.uid) return;

  const docRef = doc(db, 'liveArcadeSessions', safeId);
  const resolvedNick = sanitizeNickname(
    session.nickname || user.displayName || user.email || 'Player',
    'Player'
  ).slice(0, 40);
  const body = {
    nickname: resolvedNick,
    gameId: VALID_GAME_IDS.has(session.gameId) ? session.gameId : 'pool',
    modeLabel: String(session.modeLabel || 'Solo').slice(0, 48),
    opponentLabel: String(session.opponentLabel || 'Bot').slice(0, 60),
    status: 'live' as const,
    headline: String(session.headline || '').slice(0, 100),
    stateJson: String(session.stateJson || '{}').slice(0, 6100),
    startedAtMs: Math.max(0, Math.round(Number(session.startedAtMs) || Date.now())),
    updatedAt: serverTimestamp(),
  };

  try {
    if (knownOwner === user.uid) {
      await updateDoc(docRef, body);
      return;
    }
    knownLiveArcadeSessionOwners.set(safeId, user.uid);
    await setDoc(docRef, {
      id: safeId,
      uid: user.uid,
      ...body,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    knownLiveArcadeSessionOwners.delete(safeId);
    console.warn('Could not sync live arcade session:', err);
  }
}

export async function endLiveArcadeSession(
  user: User,
  sessionId: string,
  finalPatch?: { headline?: string; stateJson?: string }
): Promise<void> {
  const safeId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!safeId || endedLiveArcadeSessionIds.has(safeId)) return;
  if (knownLiveArcadeSessionOwners.get(safeId) !== user.uid) return;
  endedLiveArcadeSessionIds.add(safeId);
  const docRef = doc(db, 'liveArcadeSessions', safeId);
  try {
    await updateDoc(docRef, {
      status: 'ended',
      ...(finalPatch?.headline !== undefined
        ? { headline: String(finalPatch.headline).slice(0, 100) }
        : {}),
      ...(finalPatch?.stateJson !== undefined
        ? { stateJson: String(finalPatch.stateJson).slice(0, 6100) }
        : {}),
      updatedAt: serverTimestamp(),
    });
    knownLiveArcadeSessionOwners.delete(safeId);
  } catch (err) {
    // Ignore already-ended or deleted sessions
    console.warn('Could not end live arcade session:', user.uid, err);
  }
}

export function subscribeToAdminLiveArcadeSessions(
  onData: (sessions: LiveArcadeSessionRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'liveArcadeSessions'), orderBy('updatedAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) =>
        docToLiveArcadeSession(d.id, d.data() as Record<string, unknown>)
      );
      rows.sort((a, b) => {
        if (a.status === 'live' && b.status !== 'live') return -1;
        if (b.status === 'live' && a.status !== 'live') return 1;
        return b.updatedAtMs - a.updatedAtMs;
      });
      onData(rows);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeToLiveArcadeSession(
  sessionId: string,
  onData: (session: LiveArcadeSessionRecord | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanId = sessionId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanId) {
    onData(null);
    return () => {};
  }
  const docRef = doc(db, 'liveArcadeSessions', cleanId);
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(docToLiveArcadeSession(snap.id, snap.data() as Record<string, unknown>));
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function adminDeleteLiveArcadeSession(
  sessionId: string,
  adminUser?: User
): Promise<void> {
  const cleanId = sessionId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanId) return;
  const path = `liveArcadeSessions/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'liveArcadeSessions', cleanId));
    if (adminUser) {
      void appendAdminAuditLog({
        actorUser: adminUser,
        action: 'LIVE_SESSION_DELETE',
        target: cleanId,
        detail: 'Removed live arcade session telemetry record',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function getAdminChatId(playerUid: string): string {
  const cleanUid = playerUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return `PM_${cleanUid}`.slice(0, 140);
}

function docToAdminChatThread(data: Record<string, unknown>, fallbackId: string): AdminChatThreadRecord {
  return {
    id: String(data.id ?? fallbackId),
    playerUid: String(data.playerUid ?? ''),
    playerName: String(data.playerName ?? 'Player'),
    adminUid: String(data.adminUid ?? ''),
    adminName: String(data.adminName ?? 'Admin'),
    status: data.status === 'closed' ? 'closed' : 'open',
    lastMessageText: String(data.lastMessageText ?? ''),
    lastSenderRole: data.lastSenderRole === 'player' ? 'player' : 'admin',
    unreadForPlayer: Math.max(0, Math.round(Number(data.unreadForPlayer ?? 0))),
    unreadForAdmin: Math.max(0, Math.round(Number(data.unreadForAdmin ?? 0))),
    createdAtMs: toTimestampMs(data.createdAt),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export function subscribeToAdminPms(
  onData: (threads: AdminChatThreadRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'adminChats'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => docToAdminChatThread(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(rows);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeToMyAdminPms(
  playerUid: string,
  onData: (threads: AdminChatThreadRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'adminChats'),
    where('playerUid', '==', playerUid),
    limit(10)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => docToAdminChatThread(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(rows);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeToAdminPmMessages(
  chatId: string,
  onData: (messages: AdminChatMessageRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'adminChats', chatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs: AdminChatMessageRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id ?? d.id),
          chatId: String(data.chatId ?? chatId),
          senderUid: String(data.senderUid ?? ''),
          senderName: String(data.senderName ?? 'User'),
          senderRole: data.senderRole === 'player' ? 'player' : 'admin',
          text: String(data.text ?? ''),
          createdAtMs: toTimestampMs(data.createdAt),
        };
      });
      onData(msgs);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function adminStartOrOpenPm(params: {
  adminUser: User;
  adminName?: string;
  playerUid: string;
  playerName?: string;
  initialMessage?: string;
}): Promise<string> {
  const cleanUid = params.playerUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) {
    throw new Error('Enter a valid player UID.');
  }
  const chatId = getAdminChatId(cleanUid);
  const threadRef = doc(db, 'adminChats', chatId);
  const cleanPlayerName = sanitizeNickname(params.playerName || 'Player', 'Player').slice(0, 40);
  const localNick = loadLocalSavedNickname();
  const preferredAdminName =
    params.adminName?.trim() && !isDefaultNickname(params.adminName)
      ? params.adminName.trim()
      : localNick && !isDefaultNickname(localNick)
        ? localNick
        : params.adminUser.displayName || params.adminUser.email?.split('@')[0] || 'Moderator';
  const adminName = sanitizeNickname(preferredAdminName, 'Moderator').slice(0, 40);
  const cleanMsg = (params.initialMessage || '').trim().slice(0, 500);

  const path = `adminChats/${chatId}`;
  try {
    const existingSnap = await getDoc(threadRef);
    const batch = writeBatch(db);
    if (!existingSnap.exists()) {
      batch.set(threadRef, {
        id: chatId,
        playerUid: cleanUid,
        playerName: cleanPlayerName,
        adminUid: params.adminUser.uid,
        adminName,
        status: 'open' as AdminChatStatus,
        lastMessageText: cleanMsg || 'Moderator opened a private conversation.',
        lastSenderRole: 'admin' as AdminChatSenderRole,
        unreadForPlayer: cleanMsg ? 1 : 0,
        unreadForAdmin: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (cleanMsg) {
        const msgId = generateRecordId('PMMSG');
        batch.set(doc(db, 'adminChats', chatId, 'messages', msgId), {
          id: msgId,
          chatId,
          senderUid: params.adminUser.uid,
          senderName: adminName,
          senderRole: 'admin' as AdminChatSenderRole,
          text: cleanMsg,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      void appendAdminAuditLog({
        actorUser: params.adminUser,
        action: 'PM_START',
        target: cleanUid,
        detail: `Opened PM thread with ${cleanPlayerName}`,
      });
    } else if (cleanMsg) {
      const msgId = generateRecordId('PMMSG');
      batch.set(doc(db, 'adminChats', chatId, 'messages', msgId), {
        id: msgId,
        chatId,
        senderUid: params.adminUser.uid,
        senderName: adminName,
        senderRole: 'admin' as AdminChatSenderRole,
        text: cleanMsg,
        createdAt: serverTimestamp(),
      });
      batch.update(threadRef, {
        playerName: cleanPlayerName,
        adminUid: params.adminUser.uid,
        adminName,
        status: 'open',
        lastMessageText: cleanMsg,
        lastSenderRole: 'admin',
        unreadForPlayer: increment(1),
        unreadForAdmin: 0,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(threadRef, {
        adminUid: params.adminUser.uid,
        adminName,
        status: 'open',
        unreadForAdmin: 0,
        updatedAt: serverTimestamp(),
      });
    }
    return chatId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function sendAdminPmMessage(params: {
  chatId: string;
  user: User;
  senderName: string;
  senderRole: AdminChatSenderRole;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 500);
  if (!cleanText) {
    throw new Error('Enter a message first.');
  }
  const cleanName = sanitizeNickname(params.senderName, params.senderRole === 'admin' ? 'Moderator' : 'Player').slice(0, 40);
  const msgId = generateRecordId('PMMSG');
  const threadRef = doc(db, 'adminChats', params.chatId);
  const msgRef = doc(db, 'adminChats', params.chatId, 'messages', msgId);
  const path = `adminChats/${params.chatId}/messages/${msgId}`;

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      id: msgId,
      chatId: params.chatId,
      senderUid: params.user.uid,
      senderName: cleanName,
      senderRole: params.senderRole,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    if (params.senderRole === 'admin') {
      batch.update(threadRef, {
        adminUid: params.user.uid,
        adminName: cleanName,
        status: 'open',
        lastMessageText: cleanText,
        lastSenderRole: 'admin',
        unreadForPlayer: increment(1),
        unreadForAdmin: 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(threadRef, {
        playerName: cleanName,
        lastMessageText: cleanText,
        lastSenderRole: 'player',
        unreadForPlayer: 0,
        unreadForAdmin: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markAdminPmRead(params: {
  chatId: string;
  role: AdminChatSenderRole;
}): Promise<void> {
  const path = `adminChats/${params.chatId}`;
  try {
    if (params.role === 'admin') {
      await updateDoc(doc(db, 'adminChats', params.chatId), {
        unreadForAdmin: 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'adminChats', params.chatId), {
        unreadForPlayer: 0,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn(`Could not mark PM read (${path}):`, err);
  }
}

export async function adminSetPmStatus(params: {
  adminUser: User;
  chatId: string;
  status: AdminChatStatus;
}): Promise<void> {
  const path = `adminChats/${params.chatId}`;
  try {
    await updateDoc(doc(db, 'adminChats', params.chatId), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    void appendAdminAuditLog({
      actorUser: params.adminUser,
      action: params.status === 'closed' ? 'PM_CLOSE' : 'PM_REOPEN',
      target: params.chatId,
      detail: params.status === 'closed' ? 'Closed private conversation thread' : 'Reopened private conversation thread',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeletePmThread(params: {
  adminUser: User;
  chatId: string;
}): Promise<void> {
  const path = `adminChats/${params.chatId}`;
  try {
    await deleteDoc(doc(db, 'adminChats', params.chatId));
    void appendAdminAuditLog({
      actorUser: params.adminUser,
      action: 'PM_DELETE',
      target: params.chatId,
      detail: 'Deleted admin private message thread',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminResetPlayerXp(params: {
  adminUser: User;
  targetUid: string;
  resetUnlocks?: boolean;
}): Promise<void> {
  const { adminUser, targetUid, resetUnlocks } = params;
  const cleanUid = targetUid.trim();
  if (!cleanUid || cleanUid.length > 128) {
    throw new Error('Invalid player UID');
  }
  const path = `xpResets/${cleanUid}`;
  try {
    await setDoc(doc(db, 'xpResets', cleanUid), {
      uid: cleanUid,
      resetNonceMs: Date.now(),
      resetUnlocks: Boolean(resetUnlocks),
      resetByUid: adminUser.uid,
      updatedAt: serverTimestamp(),
    });
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'XP_RESET_PLAYER',
      target: cleanUid,
      detail: `Reset XP for user ${cleanUid} (wipe unlocks: ${Boolean(resetUnlocks)})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminResetAllPlayersXp(params: {
  adminUser: User;
  currentConfig: ArcadeGlobalConfig;
  resetUnlocks?: boolean;
}): Promise<void> {
  const { adminUser, currentConfig, resetUnlocks } = params;
  const nextEpoch = (currentConfig.xpResetEpoch || 0) + 1;
  const path = 'arcadeConfig/global';
  try {
    const ref = doc(db, 'arcadeConfig', 'global');
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        xpResetEpoch: nextEpoch,
        xpResetUnlocks: Boolean(resetUnlocks),
        updatedByUid: adminUser.uid,
        updatedAt: serverTimestamp(),
      });
      void appendAdminAuditLog({
        actorUser: adminUser,
        action: 'XP_RESET_GLOBAL',
        target: path,
        detail: `Triggered cross-site XP reset epoch ${nextEpoch} (wipe unlocks: ${Boolean(resetUnlocks)})`,
      });
      return;
    }
    await saveGlobalArcadeConfig(
      adminUser,
      {
        ...currentConfig,
        xpResetEpoch: nextEpoch,
        xpResetUnlocks: Boolean(resetUnlocks),
      },
      'XP_RESET_GLOBAL',
      `Triggered cross-site XP reset epoch ${nextEpoch} (wipe unlocks: ${Boolean(resetUnlocks)})`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeToMyXpReset(
  uid: string,
  onCommand: (cmd: XpResetCommandRecord) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanUid = uid.trim();
  if (!cleanUid) {
    return () => {};
  }
  const ref = doc(db, 'xpResets', cleanUid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      const record: XpResetCommandRecord = {
        uid: String(data.uid ?? cleanUid),
        resetNonceMs: Math.max(0, Math.round(Number(data.resetNonceMs ?? 0))),
        resetUnlocks: Boolean(data.resetUnlocks),
        resetByUid: String(data.resetByUid ?? ''),
        updatedAtMs: toTimestampMs(data.updatedAt),
      };
      onCommand(record);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export interface PlayerStatOverrideRecord {
  uid: string;
  overrideNonceMs: number;
  updatedByUid: string;
  nickname: string;
  title: string;
  xp: number;
  streakDays: number;
  chessRating: number;
  chessWins: number;
  skiBestScore: number;
  poolWins: number;
  poolBallsPotted: number;
  heistBestScore: number;
  heistBestCash: number;
  driftBestScore: number;
  driftChampWins: number;
  brawlWins: number;
  brawlTotalKos: number;
  strikerGoals: number;
  strikerBestSpeed: number;
  refereeXp: number;
  refereeBestAcc: number;
  sketchBestScore: number;
  sketchWins: number;
  hookshotParcels: number;
  hookshotBestSpeed: number;
  autobahnKm: number;
  autobahnBestSpeed: number;
  batcaveBestScore: number;
  blockblastBestScore: number;
  blockblastLines: number;
  brickblitzBestScore: number;
  brickblitzBricks: number;
  dinorunnerBestScore: number;
  dinorunnerDistance: number;
  casinoBestProfit: number;
  casinoBestWin: number;
  casinoBestDay: number;
  updatedAtMs: number;
}

const LEADERBOARD_ALLOWED_KEYS = new Set<string>([
  'uid',
  'nickname',
  'title',
  'accountType',
  'visibility',
  'xp',
  'streakDays',
  'chessRating',
  'chessWins',
  'skiBestScore',
  'poolWins',
  'poolBallsPotted',
  'heistBestScore',
  'heistBestCash',
  'driftBestScore',
  'driftChampWins',
  'brawlWins',
  'brawlTotalKos',
  'strikerGoals',
  'strikerBestSpeed',
  'refereeXp',
  'refereeBestAcc',
  'sketchBestScore',
  'sketchWins',
  'hookshotParcels',
  'hookshotBestSpeed',
  'autobahnKm',
  'autobahnBestSpeed',
  'batcaveBestScore',
  'blockblastBestScore',
  'blockblastLines',
  'brickblitzBestScore',
  'brickblitzBricks',
  'dinorunnerBestScore',
  'dinorunnerDistance',
  'casinoBestProfit',
  'casinoBestWin',
  'casinoBestDay',
  'updatedAt',
]);

export async function adminSetPlayerStats(params: {
  adminUser: User;
  targetUid: string;
  stats: Partial<import('./leaderboardService').LeaderboardEntry>;
  accountType?: 'guest' | 'google';
  skipAuditLog?: boolean;
}): Promise<import('./leaderboardService').LeaderboardEntry> {
  const { adminUser, targetUid, stats, accountType, skipAuditLog } = params;
  const trimmedUid = targetUid.trim();
  const cleanUid = trimmedUid.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid || cleanUid !== trimmedUid || cleanUid.length > 128 || cleanUid === 'local') {
    throw new Error('A valid cloud player UID is required.');
  }
  if (adminUser.isAnonymous) {
    throw new Error('Sign in with a verified Google admin account to edit players.');
  }
  const {
    sanitizeLeaderboardStats,
    upsertLeaderboardEntryInCache,
  } = await import('./leaderboardService');

  const lbPath = `leaderboards/${cleanUid}`;
  const lbRef = doc(db, 'leaderboards', cleanUid);
  let resolvedAccountType: 'guest' | 'google' = accountType === 'google' ? 'google' : 'guest';
  let existsOnLb = false;
  let needsRecreate = false;
  let previousNickname = '';
  try {
    const existingSnap = await getDoc(lbRef);
    if (existingSnap.exists()) {
      existsOnLb = true;
      const existingData = existingSnap.data() as Record<string, unknown>;
      if (existingData.accountType === 'google' || existingData.accountType === 'guest') {
        resolvedAccountType = existingData.accountType;
      } else {
        needsRecreate = true;
      }
      if (typeof existingData.nickname === 'string') {
        previousNickname = existingData.nickname;
      }
      if (existingData.uid !== cleanUid || existingData.visibility !== 'public') {
        needsRecreate = true;
      }
      for (const k of Object.keys(existingData)) {
        if (!LEADERBOARD_ALLOWED_KEYS.has(k)) {
          needsRecreate = true;
          break;
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, lbPath);
  }

  const sanitized = sanitizeLeaderboardStats({
    ...stats,
    uid: cleanUid,
    accountType: resolvedAccountType,
  });

  const statFields = {
    nickname: sanitized.nickname,
    title: sanitized.title,
    xp: sanitized.xp,
    streakDays: sanitized.streakDays,
    chessRating: sanitized.chessRating,
    chessWins: sanitized.chessWins,
    skiBestScore: sanitized.skiBestScore,
    poolWins: sanitized.poolWins,
    poolBallsPotted: sanitized.poolBallsPotted,
    heistBestScore: sanitized.heistBestScore,
    heistBestCash: sanitized.heistBestCash,
    driftBestScore: sanitized.driftBestScore,
    driftChampWins: sanitized.driftChampWins,
    brawlWins: sanitized.brawlWins,
    brawlTotalKos: sanitized.brawlTotalKos,
    strikerGoals: sanitized.strikerGoals,
    strikerBestSpeed: sanitized.strikerBestSpeed,
    refereeXp: sanitized.refereeXp,
    refereeBestAcc: sanitized.refereeBestAcc,
    sketchBestScore: sanitized.sketchBestScore,
    sketchWins: sanitized.sketchWins,
    hookshotParcels: sanitized.hookshotParcels,
    hookshotBestSpeed: sanitized.hookshotBestSpeed,
    autobahnKm: sanitized.autobahnKm,
    autobahnBestSpeed: sanitized.autobahnBestSpeed,
    batcaveBestScore: sanitized.batcaveBestScore,
    blockblastBestScore: sanitized.blockblastBestScore,
    blockblastLines: sanitized.blockblastLines,
    brickblitzBestScore: sanitized.brickblitzBestScore,
    brickblitzBricks: sanitized.brickblitzBricks,
    dinorunnerBestScore: sanitized.dinorunnerBestScore,
    dinorunnerDistance: sanitized.dinorunnerDistance,
    casinoBestProfit: sanitized.casinoBestProfit,
    casinoBestWin: sanitized.casinoBestWin,
    casinoBestDay: sanitized.casinoBestDay,
    updatedAt: serverTimestamp(),
  };

  const fullLbDoc = {
    uid: cleanUid,
    accountType: resolvedAccountType,
    visibility: 'public' as const,
    ...statFields,
  };

  try {
    if (existsOnLb && !needsRecreate) {
      try {
        await updateDoc(lbRef, statFields);
      } catch (updateErr) {
        const msg = updateErr instanceof Error ? updateErr.message.toLowerCase() : '';
        if (msg.includes('permission') || msg.includes('insufficient')) {
          await deleteDoc(lbRef);
          await setDoc(lbRef, fullLbDoc);
        } else {
          throw updateErr;
        }
      }
    } else if (existsOnLb && needsRecreate) {
      await deleteDoc(lbRef);
      await setDoc(lbRef, fullLbDoc);
    } else {
      await setDoc(lbRef, fullLbDoc);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, lbPath);
  }

  const overridePath = `statOverrides/${cleanUid}`;
  try {
    await setDoc(doc(db, 'statOverrides', cleanUid), {
      uid: cleanUid,
      overrideNonceMs: Date.now(),
      updatedByUid: adminUser.uid,
      ...statFields,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, overridePath);
  }

  // Best-effort sync of custom nickname to users/{uid} and onlinePresence/{uid}
  if (sanitized.nickname && sanitized.nickname !== previousNickname) {
    void (async () => {
      try {
        const userRef = doc(db, 'users', cleanUid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          await updateDoc(userRef, {
            nickname: sanitized.nickname,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Player may not have a users/{uid} doc (e.g. guest)
      }
      try {
        const presRef = doc(db, 'onlinePresence', cleanUid);
        const presSnap = await getDoc(presRef);
        if (presSnap.exists()) {
          await updateDoc(presRef, {
            nickname: sanitized.nickname,
            lastSeenAt: serverTimestamp(),
          });
        }
      } catch {
        // Player may be offline
      }
    })();
  }

  upsertLeaderboardEntryInCache(sanitized);
  if (!skipAuditLog) {
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'STATS_OVERRIDE',
      target: cleanUid.slice(0, 80),
      detail: `Set stats for ${sanitized.nickname.slice(0, 28)} (Title "${sanitized.title.slice(0, 20)}", XP ${sanitized.xp}, Chess ${sanitized.chessRating})`.slice(0, 220),
    });
  }
  return sanitized;
}

export const CHESS_ELO_400_GLOBAL_SYNCED_EVENT = 'sq8_chess_elo_global_400_synced';

export async function adminResetAllPlayersChessEloTo400(
  adminUser: User
): Promise<{ updatedCount: number; skippedCount: number; failedCount: number }> {
  if (adminUser.isAnonymous) {
    throw new Error('Sign in with a verified Google admin account to reset all player Elos.');
  }
  const { fetchAllPublicLeaderboardEntries, clearLeaderboardCache } = await import('./leaderboardService');
  const {
    markAdminChessElo400GlobalResetDone,
    markElo400CloudSyncedForUid,
    recordPreviousPlayerElos,
    resetMyElosTo400,
  } = await import('../utils/storage');

  resetMyElosTo400();
  const { entries } = await fetchAllPublicLeaderboardEntries({ forceRefresh: true, maxEntries: 5000 });
  // Archive every player's previous Elo BEFORE resetting cloud ratings to 400
  recordPreviousPlayerElos(entries);
  const toUpdate = entries.filter((row) => row.uid && row.uid !== 'local' && row.chessRating !== 400);
  const skippedCount = entries.length - toUpdate.length;
  let updatedCount = 0;
  let failedCount = 0;

  const CHUNK_SIZE = 10;
  for (let i = 0; i < toUpdate.length; i += CHUNK_SIZE) {
    const slice = toUpdate.slice(i, i + CHUNK_SIZE);
    const results = await Promise.allSettled(
      slice.map((row) =>
        adminSetPlayerStats({
          adminUser,
          targetUid: row.uid,
          accountType: row.accountType,
          stats: {
            ...row,
            chessRating: 400,
          },
          skipAuditLog: true,
        })
      )
    );
    for (const r of results) {
      if (r.status === 'fulfilled') updatedCount += 1;
      else failedCount += 1;
    }
  }

  clearLeaderboardCache();
  markElo400CloudSyncedForUid(adminUser.uid);
  if (failedCount === 0) {
    markAdminChessElo400GlobalResetDone();
  }
  if (updatedCount > 0) {
    void appendAdminAuditLog({
      actorUser: adminUser,
      action: 'STATS_OVERRIDE',
      target: 'leaderboards',
      detail: `Reset Chess Elo to 400 for ${updatedCount} players (${skippedCount} already at 400).`.slice(0, 220),
    });
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHESS_ELO_400_GLOBAL_SYNCED_EVENT));
  }
  return { updatedCount, skippedCount, failedCount };
}

let inFlightGlobalChess400Reset: Promise<{
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
} | null> | null = null;

export async function ensureAdminChessElo400GlobalReset(
  adminUser: User | null,
  permissions?: AdminPermissionsMap | null
): Promise<{ updatedCount: number; skippedCount: number; failedCount: number } | null> {
  if (!adminUser || adminUser.isAnonymous || !permissions?.moderateUsers) {
    return null;
  }
  const { hasAdminChessElo400GlobalResetDone } = await import('../utils/storage');
  if (hasAdminChessElo400GlobalResetDone()) {
    return null;
  }
  if (inFlightGlobalChess400Reset) {
    return inFlightGlobalChess400Reset;
  }
  inFlightGlobalChess400Reset = adminResetAllPlayersChessEloTo400(adminUser)
    .catch(() => null)
    .finally(() => {
      inFlightGlobalChess400Reset = null;
    });
  return inFlightGlobalChess400Reset;
}

export function subscribeToMyStatOverride(
  uid: string,
  onCommand: (cmd: PlayerStatOverrideRecord) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanUid = uid.trim();
  if (!cleanUid) {
    return () => {};
  }
  const ref = doc(db, 'statOverrides', cleanUid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      const n = (key: string, fallback = 0) => {
        const v = Number(d[key]);
        return Number.isFinite(v) ? Math.max(0, Math.round(v)) : fallback;
      };
      onCommand({
        uid: String(d.uid ?? cleanUid),
        overrideNonceMs: n('overrideNonceMs'),
        updatedByUid: String(d.updatedByUid ?? ''),
        nickname: typeof d.nickname === 'string' && d.nickname ? d.nickname : 'Player',
        title: typeof d.title === 'string' ? d.title : '',
        xp: n('xp'),
        streakDays: Math.max(1, n('streakDays', 1)),
        chessRating: n('chessRating'),
        chessWins: n('chessWins'),
        skiBestScore: n('skiBestScore'),
        poolWins: n('poolWins'),
        poolBallsPotted: n('poolBallsPotted'),
        heistBestScore: n('heistBestScore'),
        heistBestCash: n('heistBestCash'),
        driftBestScore: n('driftBestScore'),
        driftChampWins: n('driftChampWins'),
        brawlWins: n('brawlWins'),
        brawlTotalKos: n('brawlTotalKos'),
        strikerGoals: n('strikerGoals'),
        strikerBestSpeed: n('strikerBestSpeed'),
        refereeXp: n('refereeXp'),
        refereeBestAcc: n('refereeBestAcc'),
        sketchBestScore: n('sketchBestScore'),
        sketchWins: n('sketchWins'),
        hookshotParcels: n('hookshotParcels'),
        hookshotBestSpeed: n('hookshotBestSpeed'),
        autobahnKm: n('autobahnKm'),
        autobahnBestSpeed: n('autobahnBestSpeed'),
        batcaveBestScore: n('batcaveBestScore'),
        blockblastBestScore: n('blockblastBestScore'),
        blockblastLines: n('blockblastLines'),
        brickblitzBestScore: n('brickblitzBestScore'),
        brickblitzBricks: n('brickblitzBricks'),
        dinorunnerBestScore: n('dinorunnerBestScore'),
        dinorunnerDistance: n('dinorunnerDistance'),
        casinoBestProfit: n('casinoBestProfit'),
        casinoBestWin: n('casinoBestWin'),
        casinoBestDay: n('casinoBestDay'),
        updatedAtMs: toTimestampMs(d.updatedAt),
      });
    },
    (err) => {
      onError?.(err);
    }
  );
}

// ============================================================
// Public Non-PII Staff Badges (/staffBadges/{uid})
// ============================================================

const STAFF_BADGES_CACHE_KEY = 'squareeight_staff_badges_v1';
const syncedStaffBadgeKeys = new Set<string>();

function inferDefaultBadgeColor(role: 'owner' | 'moderator', roleName: string): AdminRoleColor {
  if (role === 'owner') return 'amber';
  const lower = roleName.toLowerCase();
  if (lower.includes('support')) return 'sky';
  if (lower.includes('live-ops') || lower.includes('live ops')) return 'violet';
  if (lower.includes('scout')) return 'amber';
  if (lower.includes('custom')) return 'violet';
  return 'emerald';
}

export function loadCachedStaffBadges(): Map<string, StaffBadgeRecord> {
  const map = new Map<string, StaffBadgeRecord>();
  if (typeof window === 'undefined') return map;
  try {
    const raw = window.localStorage.getItem(STAFF_BADGES_CACHE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return map;
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const d = item as Record<string, unknown>;
      const uid = String(d.uid ?? '').trim();
      if (!uid) continue;
      const role: 'owner' | 'moderator' = d.role === 'owner' ? 'owner' : 'moderator';
      const roleName =
        String(d.roleName ?? (role === 'owner' ? 'Owner' : 'Moderator')).trim().slice(0, 40) ||
        (role === 'owner' ? 'Owner' : 'Moderator');
      map.set(uid, {
        uid,
        role,
        roleName,
        color: normalizeRoleColor(d.color ?? inferDefaultBadgeColor(role, roleName)),
        visibility: 'public',
        updatedAtMs: Math.max(0, Number(d.updatedAtMs ?? 0)),
      });
    }
  } catch {
    // ignore storage errors
  }
  return map;
}

function saveCachedStaffBadges(records: StaffBadgeRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STAFF_BADGES_CACHE_KEY, JSON.stringify(records.slice(0, 100)));
  } catch {
    // ignore storage quota errors
  }
}

export function staffStatusToBadge(
  uid: string,
  status?: AdminUserStatus | null
): StaffBadgeRecord | null {
  if (!uid || !status?.isAdmin) return null;
  const role: 'owner' | 'moderator' = status.isOwner || status.role === 'owner' ? 'owner' : 'moderator';
  const roleName =
    (status.roleName || (role === 'owner' ? 'Owner' : 'Moderator')).trim().slice(0, 40) ||
    (role === 'owner' ? 'Owner' : 'Moderator');
  return {
    uid,
    role,
    roleName,
    color: inferDefaultBadgeColor(role, roleName),
    visibility: 'public',
    updatedAtMs: Date.now(),
  };
}

export async function syncMyStaffBadge(
  user: User | null,
  status: AdminUserStatus
): Promise<void> {
  if (!user || user.isAnonymous || !status.isAdmin) return;
  const role: 'owner' | 'moderator' = status.isOwner || status.role === 'owner' ? 'owner' : 'moderator';
  const roleName =
    (status.roleName || (role === 'owner' ? 'Owner' : 'Moderator')).trim().slice(0, 40) ||
    (role === 'owner' ? 'Owner' : 'Moderator');
  const syncKey = `${user.uid}|${role}|${roleName}`;
  if (syncedStaffBadgeKeys.has(syncKey)) return;
  syncedStaffBadgeKeys.add(syncKey);

  const badgeRef = doc(db, 'staffBadges', user.uid);
  try {
    let color: AdminRoleColor = inferDefaultBadgeColor(role, roleName);
    const existingSnap = await getDoc(badgeRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as Record<string, unknown>;
      const sameRole = existingData.role === role;
      const sameName = String(existingData.roleName ?? '') === roleName;
      if (existingData.color) {
        color = normalizeRoleColor(existingData.color);
      }
      if (sameRole && sameName && existingData.visibility === 'public') {
        return;
      }
    }
    await setDoc(badgeRef, {
      uid: user.uid,
      role,
      roleName,
      color,
      visibility: 'public',
      updatedAt: serverTimestamp(),
    });
  } catch {
    syncedStaffBadgeKeys.delete(syncKey);
  }
}

export function subscribeToStaffBadges(
  onData: (badges: Map<string, StaffBadgeRecord>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'staffBadges'),
    where('visibility', '==', 'public'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const map = new Map<string, StaffBadgeRecord>();
      const list: StaffBadgeRecord[] = [];
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>;
        const uid = String(data.uid ?? d.id).trim();
        if (!uid) continue;
        const role: 'owner' | 'moderator' = data.role === 'owner' ? 'owner' : 'moderator';
        const roleName =
          String(data.roleName ?? (role === 'owner' ? 'Owner' : 'Moderator'))
            .trim()
            .slice(0, 40) || (role === 'owner' ? 'Owner' : 'Moderator');
        const record: StaffBadgeRecord = {
          uid,
          role,
          roleName,
          color: normalizeRoleColor(data.color ?? inferDefaultBadgeColor(role, roleName)),
          visibility: 'public',
          updatedAtMs: toTimestampMs(data.updatedAt),
        };
        map.set(uid, record);
        list.push(record);
      }
      saveCachedStaffBadges(list);
      onData(map);
    },
    (err) => {
      onError?.(err);
    }
  );
}
