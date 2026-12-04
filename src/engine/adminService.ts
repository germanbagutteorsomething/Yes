import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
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

export const ADMIN_OWNER_EMAIL = 'anadas.2013marokko@gmail.com';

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
]);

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
  if (!user || user.isAnonymous || !user.emailVerified || !user.email) return false;
  return user.email.toLowerCase() === ADMIN_OWNER_EMAIL;
}

export async function checkIsUserAdmin(user: User | null): Promise<{
  isAdmin: boolean;
  isOwner: boolean;
  role: 'owner' | 'moderator' | null;
}> {
  if (!user || user.isAnonymous || !user.emailVerified) {
    return { isAdmin: false, isOwner: false, role: null };
  }
  if (isOwnerAdminUser(user)) {
    return { isAdmin: true, isOwner: true, role: 'owner' };
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (snap.exists()) {
      const role = snap.data()?.role === 'owner' ? 'owner' : 'moderator';
      return { isAdmin: true, isOwner: role === 'owner', role };
    }
  } catch {
    // Fail closed if lookup denied or offline
  }
  return { isAdmin: false, isOwner: false, role: null };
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

function parseArcadeConfig(data: Record<string, unknown>): ArcadeGlobalConfig {
  const rawDisabled = Array.isArray(data.disabledGames) ? data.disabledGames : [];
  const disabledGames = rawDisabled
    .map((x) => String(x) as AdminControlledGameId)
    .filter((x) => VALID_GAME_IDS.has(x))
    .slice(0, 5);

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
    updatedByUid: String(data.updatedByUid ?? ''),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export function subscribeToGlobalArcadeConfig(
  onData: (config: ArcadeGlobalConfig) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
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

export async function saveGlobalArcadeConfig(
  user: User,
  draft: Omit<ArcadeGlobalConfig, 'id' | 'updatedByUid' | 'updatedAtMs'>
): Promise<void> {
  const path = 'arcadeConfig/global';
  try {
    const cleanDisabled = Array.from(
      new Set(draft.disabledGames.filter((g) => VALID_GAME_IDS.has(g)))
    ).slice(0, 5);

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
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'arcadeConfig', 'global'), payload);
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
  await saveGlobalArcadeConfig(user, {
    ...currentConfig,
    updateModeActive: true,
    updateCountdownSeconds: clampUpdateCountdown(seconds),
    updateMessage: (customMessage ?? currentConfig.updateMessage).trim() || DEFAULT_UPDATE_MESSAGE,
  });
}

export async function cancelUpdateMode(
  user: User,
  currentConfig: ArcadeGlobalConfig
): Promise<void> {
  await saveGlobalArcadeConfig(user, {
    ...currentConfig,
    updateModeActive: false,
  });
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
  const cleanNick = nickname.trim().slice(0, 40) || (user.isAnonymous ? 'Guest Player' : 'Player');
  const safeArea: AdminActiveArea = VALID_ACTIVE_AREAS.has(activeGame) ? activeGame : 'hub';
  const rawHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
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

export async function adminRemovePresence(uid: string): Promise<void> {
  const cleanUid = uid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) return;
  const path = `onlinePresence/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'onlinePresence', cleanUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminPruneStalePresence(
  records: OnlinePresenceRecord[],
  staleAfterMs = 150_000
): Promise<number> {
  const now = Date.now();
  const targets = records
    .filter((r) => r.lastSeenAtMs === 0 || now - r.lastSeenAtMs > staleAfterMs)
    .slice(0, 30);
  await Promise.all(targets.map((r) => adminRemovePresence(r.uid)));
  return targets.length;
}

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
        return {
          gameType: 'chess',
          id: String(data.id ?? d.id),
          status: (data.status as AdminRoomSummary['status']) ?? 'open',
          visibility: (data.visibility as AdminRoomSummary['visibility']) ?? 'link',
          hostName: String(data.hostName ?? 'Host'),
          guestName: String(data.guestName ?? ''),
          detail: `${String(data.variant ?? 'standard')} · ply ${Number(data.ply ?? 0)}`,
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
        return {
          gameType: 'pool',
          id: String(data.id ?? d.id),
          status: (data.status as AdminRoomSummary['status']) ?? 'open',
          visibility: (data.visibility as AdminRoomSummary['visibility']) ?? 'link',
          hostName: String(data.hostName ?? 'Host'),
          guestName: String(data.guestName ?? ''),
          detail: `${String(data.mode ?? '8-ball')} · ${Number(data.shotCount ?? 0)} shots`,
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
        return {
          gameType: 'drift',
          id: String(data.id ?? d.id),
          status: (data.status as AdminRoomSummary['status']) ?? 'open',
          visibility: (data.visibility as AdminRoomSummary['visibility']) ?? 'link',
          hostName: String(data.hostName ?? 'Host'),
          guestName: String(data.guestName ?? ''),
          detail: `${String(data.trackId ?? 'circuit')} · ${Number(data.laps ?? 2)} laps`,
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
  return 'driftRooms';
}

export async function adminAbortRoom(
  gameType: AdminRoomGameType,
  roomId: string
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
    } else {
      await updateDoc(doc(db, col, roomId), {
        status: 'aborted',
        endReason: 'Closed by Admin',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteRoom(
  gameType: AdminRoomGameType,
  roomId: string
): Promise<void> {
  const col = getCollectionForGameType(gameType);
  const path = `${col}/${roomId}`;
  try {
    await deleteDoc(doc(db, col, roomId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminCleanupFinishedRooms(rooms: AdminRoomSummary[]): Promise<number> {
  const targets = rooms
    .filter((r) => r.status === 'finished' || r.status === 'aborted')
    .slice(0, 25);
  await Promise.all(targets.map((r) => adminDeleteRoom(r.gameType, r.id)));
  return targets.length;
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
        return {
          uid: String(data.uid ?? d.id),
          email: String(data.email ?? ''),
          role: data.role === 'owner' ? 'owner' : 'moderator',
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

export async function addAdminModerator(
  ownerUser: User,
  targetUid: string,
  targetEmail: string
): Promise<void> {
  const cleanUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanEmail = targetEmail.trim().toLowerCase().slice(0, 160);
  if (!cleanUid || cleanEmail.length < 3 || !cleanEmail.includes('@')) {
    throw new Error('Provide a valid Firebase UID and verified email address.');
  }
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      role: 'moderator',
      addedByUid: ownerUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeAdminModerator(targetUid: string): Promise<void> {
  const cleanUid = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) return;
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
