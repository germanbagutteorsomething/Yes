import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  buildWordBlankMask,
  hashSketchWord,
  normalizeSketchWord,
  pickThreeWordChoices,
} from '../data/sketchWords';
import type {
  SketchDrawerSecret,
  SketchMessage,
  SketchPlayer,
  SketchRoom,
  SketchRoomPhase,
  SketchRoomStatus,
  SketchStroke,
  SketchTool,
  SketchVisibility,
  SketchWordPack,
} from '../types/sketch';
import {
  generateRoomCode,
  maskBlockedText,
  sanitizeNickname,
  sanitizeRoomCode,
} from './onlineChessService';

export const SKETCH_AVATAR_COLORS = [
  '#059669',
  '#0284C7',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#DB2777',
  '#0D9488',
  '#4F46E5',
];

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return SKETCH_AVATAR_COLORS[hash % SKETCH_AVATAR_COLORS.length];
}

function makeItemId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.slice(0, 44);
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
  return Date.now();
}

function clampInt(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function sanitizeHexColor(color: string): string {
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  return '#18181B';
}

export function buildSketchInviteUrl(roomId: string): string {
  if (typeof window === 'undefined') return `?sketchRoom=${roomId}`;
  const url = new URL(window.location.href);
  url.search = `?sketchRoom=${encodeURIComponent(roomId)}`;
  return url.toString();
}

function docToSketchRoom(data: Record<string, unknown>): SketchRoom {
  const pack = String(data.wordPack ?? 'mixed');
  const validPack: SketchWordPack =
    pack === 'classic' ||
    pack === 'animals' ||
    pack === 'food' ||
    pack === 'sports' ||
    pack === 'objects'
      ? pack
      : 'mixed';

  return {
    id: String(data.id ?? ''),
    status: (data.status as SketchRoomStatus) ?? 'open',
    visibility: (data.visibility as SketchVisibility) ?? 'link',
    hostUid: String(data.hostUid ?? ''),
    hostName: String(data.hostName ?? 'Host'),
    wordPack: validPack,
    maxPlayers: clampInt(Number(data.maxPlayers ?? 6), 2, 8, 6),
    totalRounds: clampInt(Number(data.totalRounds ?? 3), 1, 6, 3),
    drawTimeSec: clampInt(Number(data.drawTimeSec ?? 75), 30, 120, 75),
    playerCount: clampInt(Number(data.playerCount ?? 0), 0, 8, 0),
    playerUids: Array.isArray(data.playerUids) ? data.playerUids.map(String) : [],
    turnOrder: Array.isArray(data.turnOrder) ? data.turnOrder.map(String) : [],
    turnIndex: clampInt(Number(data.turnIndex ?? 0), 0, 64, 0),
    turnSeq: clampInt(Number(data.turnSeq ?? 0), 0, 200, 0),
    currentRound: clampInt(Number(data.currentRound ?? 1), 1, 6, 1),
    phase: (data.phase as SketchRoomPhase) ?? 'lobby',
    drawerUid: String(data.drawerUid ?? ''),
    drawerName: String(data.drawerName ?? ''),
    wordHash: String(data.wordHash ?? ''),
    wordLength: clampInt(Number(data.wordLength ?? 0), 0, 40, 0),
    wordHint: String(data.wordHint ?? ''),
    wordReveal: String(data.wordReveal ?? ''),
    guessedUids: Array.isArray(data.guessedUids) ? data.guessedUids.map(String) : [],
    clearSeq: clampInt(Number(data.clearSeq ?? 0), 0, 500, 0),
    turnEndsAtMs: Math.max(0, Math.round(Number(data.turnEndsAtMs ?? 0))),
    winnerUid: String(data.winnerUid ?? ''),
    winnerName: String(data.winnerName ?? ''),
    lastStatusText: String(data.lastStatusText ?? ''),
    createdAtMs: toTimestampMs(data.createdAt),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

function docToSketchPlayer(data: Record<string, unknown>): SketchPlayer {
  return {
    uid: String(data.uid ?? ''),
    roomId: String(data.roomId ?? ''),
    nickname: String(data.nickname ?? 'Player'),
    avatarColor: sanitizeHexColor(String(data.avatarColor ?? '#059669')),
    score: clampInt(Number(data.score ?? 0), 0, 100000, 0),
    roundDelta: clampInt(Number(data.roundDelta ?? 0), 0, 5000, 0),
    streak: clampInt(Number(data.streak ?? 0), 0, 100, 0),
    guessedTurnSeq: clampInt(Number(data.guessedTurnSeq ?? -1), -1, 200, -1),
    joinedAtMs: Math.max(0, Math.round(Number(data.joinedAtMs ?? Date.now()))),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

function docToSketchStroke(data: Record<string, unknown>): SketchStroke {
  const tool = String(data.tool ?? 'pen');
  const validTool: SketchTool =
    tool === 'eraser' || tool === 'fill' || tool === 'line' || tool === 'rect' || tool === 'circle'
      ? tool
      : 'pen';
  return {
    id: String(data.id ?? ''),
    roomId: String(data.roomId ?? ''),
    authorUid: String(data.authorUid ?? ''),
    turnSeq: clampInt(Number(data.turnSeq ?? 0), 0, 200, 0),
    seq: clampInt(Number(data.seq ?? 0), 0, 2000, 0),
    tool: validTool,
    color: sanitizeHexColor(String(data.color ?? '#18181B')),
    size: clampInt(Number(data.size ?? 6), 1, 48, 6),
    data: String(data.data ?? ''),
    createdAtMs: toTimestampMs(data.createdAt),
  };
}

function docToSketchMessage(data: Record<string, unknown>): SketchMessage {
  const k = String(data.kind ?? 'chat');
  const kind: SketchMessage['kind'] = k === 'correct' || k === 'system' ? k : 'chat';
  return {
    id: String(data.id ?? ''),
    roomId: String(data.roomId ?? ''),
    senderUid: String(data.senderUid ?? ''),
    senderName: String(data.senderName ?? 'Player'),
    kind,
    text: String(data.text ?? ''),
    turnSeq: clampInt(Number(data.turnSeq ?? 0), -1, 200, 0),
    createdAtMs: toTimestampMs(data.createdAt),
  };
}

function docToDrawerSecret(data: Record<string, unknown>): SketchDrawerSecret {
  return {
    id: 'current',
    roomId: String(data.roomId ?? ''),
    drawerUid: String(data.drawerUid ?? ''),
    turnSeq: clampInt(Number(data.turnSeq ?? 0), 0, 200, 0),
    wordChoices: Array.isArray(data.wordChoices) ? data.wordChoices.map(String).slice(0, 3) : [],
    chosenWord: String(data.chosenWord ?? ''),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export function subscribeToOpenSketchLobby(
  onRooms: (rooms: SketchRoom[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const openMap = new Map<string, SketchRoom>();
  const activeMap = new Map<string, SketchRoom>();

  const emitMerged = () => {
    const merged = new Map<string, SketchRoom>();
    openMap.forEach((r, id) => merged.set(id, r));
    activeMap.forEach((r, id) => merged.set(id, r));
    const list = Array.from(merged.values())
      .filter((r) => r.playerCount < r.maxPlayers && r.phase !== 'game-over')
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    onRooms(list);
  };

  const qOpen = query(
    collection(db, 'sketchRooms'),
    where('visibility', '==', 'public'),
    where('status', '==', 'open'),
    limit(20)
  );
  const qActive = query(
    collection(db, 'sketchRooms'),
    where('visibility', '==', 'public'),
    where('status', '==', 'active'),
    limit(20)
  );

  const unsubOpen = onSnapshot(
    qOpen,
    (snap) => {
      openMap.clear();
      snap.docs.forEach((d) => {
        const room = docToSketchRoom(d.data() as Record<string, unknown>);
        openMap.set(room.id, room);
      });
      emitMerged();
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );

  const unsubActive = onSnapshot(
    qActive,
    (snap) => {
      activeMap.clear();
      snap.docs.forEach((d) => {
        const room = docToSketchRoom(d.data() as Record<string, unknown>);
        activeMap.set(room.id, room);
      });
      emitMerged();
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );

  return () => {
    unsubOpen();
    unsubActive();
  };
}

export function subscribeToSketchRoom(
  roomId: string,
  onRoom: (room: SketchRoom | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanId = sanitizeRoomCode(roomId);
  return onSnapshot(
    doc(db, 'sketchRooms', cleanId),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      onRoom(docToSketchRoom(snap.data() as Record<string, unknown>));
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export function subscribeToSketchPlayers(
  roomId: string,
  onPlayers: (players: SketchPlayer[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanId = sanitizeRoomCode(roomId);
  const q = query(collection(db, 'sketchRooms', cleanId, 'players'), limit(12));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToSketchPlayer(d.data() as Record<string, unknown>))
        .sort((a, b) => b.score - a.score || a.joinedAtMs - b.joinedAtMs);
      onPlayers(list);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export function subscribeToSketchStrokes(
  roomId: string,
  turnSeq: number,
  onStrokes: (strokes: SketchStroke[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanId = sanitizeRoomCode(roomId);
  const q = query(
    collection(db, 'sketchRooms', cleanId, 'strokes'),
    where('turnSeq', '==', turnSeq),
    limit(250)
  );
  return onSnapshot(
    q,
    (snap) => {
      const strokes = snap.docs
        .map((d) => docToSketchStroke(d.data() as Record<string, unknown>))
        .sort((a, b) => a.seq - b.seq || a.createdAtMs - b.createdAtMs);
      onStrokes(strokes);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export function subscribeToSketchMessages(
  roomId: string,
  onMessages: (messages: SketchMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanId = sanitizeRoomCode(roomId);
  const q = query(
    collection(db, 'sketchRooms', cleanId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs
        .map((d) => docToSketchMessage(d.data() as Record<string, unknown>))
        .reverse();
      onMessages(msgs);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export async function fetchSketchRoomById(rawCode: string): Promise<SketchRoom | null> {
  const roomId = sanitizeRoomCode(rawCode);
  if (roomId.length < 4) return null;
  const path = `sketchRooms/${roomId}`;
  try {
    const snap = await getDoc(doc(db, 'sketchRooms', roomId));
    if (!snap.exists()) return null;
    return docToSketchRoom(snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchDrawerSecret(roomId: string): Promise<SketchDrawerSecret | null> {
  const cleanId = sanitizeRoomCode(roomId);
  const path = `sketchRooms/${cleanId}/drawerSecret/current`;
  try {
    const snap = await getDoc(doc(db, 'sketchRooms', cleanId, 'drawerSecret', 'current'));
    if (!snap.exists()) return null;
    return docToDrawerSecret(snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchDrawerSecretForTurn(
  roomId: string,
  user: User,
  expectedTurnSeq: number
): Promise<SketchDrawerSecret | null> {
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) return null;
  const cleanId = sanitizeRoomCode(roomId);
  const roomRef = doc(db, 'sketchRooms', cleanId);
  const secretRef = doc(db, 'sketchRooms', cleanId, 'drawerSecret', 'current');
  const path = `sketchRooms/${cleanId}/drawerSecret/current`;

  try {
    return await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return null;
      const fresh = docToSketchRoom(roomSnap.data() as Record<string, unknown>);
      if (
        fresh.status !== 'active' ||
        !fresh.playerUids.includes(user.uid) ||
        fresh.drawerUid !== user.uid ||
        fresh.turnSeq !== expectedTurnSeq
      ) {
        return null;
      }
      const secretSnap = await tx.get(secretRef);
      if (!secretSnap.exists()) return null;
      return docToDrawerSecret(secretSnap.data() as Record<string, unknown>);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createSketchRoom(params: {
  user: User;
  nickname: string;
  visibility: SketchVisibility;
  wordPack: SketchWordPack;
  maxPlayers: number;
  totalRounds: number;
  drawTimeSec: number;
}): Promise<SketchRoom> {
  const roomId = generateRoomCode(6);
  const hostName = sanitizeNickname(params.nickname, params.user.displayName || 'Artist').slice(0, 40);
  const maxPlayers = clampInt(params.maxPlayers, 2, 8, 6);
  const totalRounds = clampInt(params.totalRounds, 1, 6, 3);
  const drawTimeSec = clampInt(params.drawTimeSec, 30, 120, 75);
  const joinedAtMs = Date.now();
  const statusText = `${hostName} opened a SketchRush room · Waiting for players`;

  const roomPayload = {
    id: roomId,
    status: 'open' as const,
    visibility: params.visibility,
    hostUid: params.user.uid,
    hostName,
    wordPack: params.wordPack,
    maxPlayers,
    totalRounds,
    drawTimeSec,
    playerCount: 1,
    playerUids: [params.user.uid],
    turnOrder: [] as string[],
    turnIndex: 0,
    turnSeq: 0,
    currentRound: 1,
    phase: 'lobby' as const,
    drawerUid: '',
    drawerName: '',
    wordHash: '',
    wordLength: 0,
    wordHint: '',
    wordReveal: '',
    guessedUids: [] as string[],
    clearSeq: 0,
    turnEndsAtMs: 0,
    winnerUid: '',
    winnerName: '',
    lastStatusText: statusText.slice(0, 140),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const playerPayload = {
    uid: params.user.uid,
    roomId,
    nickname: hostName,
    avatarColor: pickAvatarColor(params.user.uid),
    score: 0,
    roundDelta: 0,
    streak: 0,
    guessedTurnSeq: -1,
    joinedAtMs,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'sketchRooms', roomId), roomPayload);
  batch.set(doc(db, 'sketchRooms', roomId, 'players', params.user.uid), playerPayload);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sketchRooms/${roomId}`);
  }

  void postSketchSystemMessage(roomId, params.user, hostName, `${hostName} created room ${roomId}.`, 0).catch(
    () => {}
  );

  return docToSketchRoom({
    ...roomPayload,
    createdAt: joinedAtMs,
    updatedAt: joinedAtMs,
  });
}

export async function joinSketchRoom(
  rawCode: string,
  user: User,
  nickname: string
): Promise<SketchRoom> {
  const roomId = sanitizeRoomCode(rawCode);
  if (roomId.length < 4) {
    throw new Error('Enter a valid SketchRush room code.');
  }
  const path = `sketchRooms/${roomId}`;
  const roomRef = doc(db, 'sketchRooms', roomId);
  const playerRef = doc(db, 'sketchRooms', roomId, 'players', user.uid);
  const cleanNick = sanitizeNickname(nickname, user.displayName || 'Player').slice(0, 40);

  let joinedRoom: SketchRoom | null = null;
  let newlyJoined = false;

  try {
    joinedRoom = await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error('SketchRush room not found or already closed.');
      }
      const fresh = docToSketchRoom(snap.data() as Record<string, unknown>);

      if (fresh.playerUids.includes(user.uid)) {
        const playerSnap = await tx.get(playerRef);
        if (!playerSnap.exists()) {
          tx.set(playerRef, {
            uid: user.uid,
            roomId,
            nickname: cleanNick,
            avatarColor: pickAvatarColor(user.uid),
            score: 0,
            roundDelta: 0,
            streak: 0,
            guessedTurnSeq: -1,
            joinedAtMs: Date.now(),
            updatedAt: serverTimestamp(),
          });
        }
        return fresh;
      }

      if (fresh.status === 'finished' || fresh.status === 'aborted' || fresh.phase === 'game-over') {
        throw new Error('This SketchRush room has already ended.');
      }
      if (fresh.playerCount >= fresh.maxPlayers || fresh.playerUids.length >= fresh.maxPlayers) {
        throw new Error(`This SketchRush room is full (${fresh.maxPlayers}/${fresh.maxPlayers}).`);
      }

      const nextUids = [...fresh.playerUids, user.uid];
      const nextTurnOrder =
        fresh.status === 'active' && !fresh.turnOrder.includes(user.uid)
          ? [...fresh.turnOrder, user.uid].slice(0, 8)
          : fresh.turnOrder;
      const statusText = `${cleanNick} joined the studio (${nextUids.length}/${fresh.maxPlayers})`.slice(0, 140);

      tx.update(roomRef, {
        playerCount: nextUids.length,
        playerUids: nextUids,
        turnOrder: nextTurnOrder,
        lastStatusText: statusText,
        updatedAt: serverTimestamp(),
      });
      tx.set(playerRef, {
        uid: user.uid,
        roomId,
        nickname: cleanNick,
        avatarColor: pickAvatarColor(user.uid),
        score: 0,
        roundDelta: 0,
        streak: 0,
        guessedTurnSeq: -1,
        joinedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });

      newlyJoined = true;
      return {
        ...fresh,
        playerCount: nextUids.length,
        playerUids: nextUids,
        turnOrder: nextTurnOrder,
        lastStatusText: statusText,
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('SketchRush room not found') ||
        err.message.includes('already ended') ||
        err.message.includes('is full'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  if (newlyJoined && joinedRoom) {
    void postSketchSystemMessage(
      roomId,
      user,
      cleanNick,
      `${cleanNick} joined the room.`,
      joinedRoom.turnSeq
    ).catch(() => {});
  }

  return joinedRoom!;
}

export async function leaveSketchRoom(params: {
  room: SketchRoom;
  user: User;
  players: SketchPlayer[];
  leavingName: string;
}): Promise<void> {
  const { room, user, players } = params;
  const path = `sketchRooms/${room.id}`;
  const roomRef = doc(db, 'sketchRooms', room.id);
  const playerRef = doc(db, 'sketchRooms', room.id, 'players', user.uid);
  const cleanLeavingName = sanitizeNickname(params.leavingName, 'Player').slice(0, 40);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      tx.delete(playerRef);
      if (!snap.exists()) return;

      const fresh = docToSketchRoom(snap.data() as Record<string, unknown>);
      if (
        fresh.status === 'finished' ||
        fresh.status === 'aborted' ||
        fresh.phase === 'game-over' ||
        !fresh.playerUids.includes(user.uid)
      ) {
        return;
      }

      const remainingUids = fresh.playerUids.filter((uid) => uid !== user.uid);
      const remainingOrder = fresh.turnOrder.filter((uid) => uid !== user.uid);

      if (remainingUids.length === 0) {
        tx.update(roomRef, {
          playerCount: 0,
          playerUids: [],
          turnOrder: [],
          status: 'aborted',
          phase: 'game-over',
          lastStatusText: 'Everyone left · Room closed',
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const nextHostUid = user.uid === fresh.hostUid ? remainingUids[0] : fresh.hostUid;
      const nextHostPlayer = players.find((p) => p.uid === nextHostUid);
      const nextHostName =
        user.uid === fresh.hostUid
          ? sanitizeNickname(nextHostPlayer?.nickname || 'Host', 'Host').slice(0, 40)
          : fresh.hostName;

      let nextStatus: SketchRoomStatus = fresh.status;
      let nextPhase: SketchRoomPhase = fresh.phase;
      let nextEndsAt = fresh.turnEndsAtMs;
      let nextWinnerUid = fresh.winnerUid;
      let nextWinnerName = fresh.winnerName;
      let statusText = `${cleanLeavingName} left the room`;

      if (fresh.status === 'active' && remainingUids.length === 1) {
        const lastUid = remainingUids[0];
        const lastPlayer = players.find((p) => p.uid === lastUid);
        nextStatus = 'finished';
        nextPhase = 'game-over';
        nextWinnerUid = lastUid;
        nextWinnerName = sanitizeNickname(lastPlayer?.nickname || nextHostName, 'Player').slice(0, 40);
        statusText = `${cleanLeavingName} left · ${nextWinnerName} wins!`;
      } else if (
        fresh.status === 'active' &&
        (fresh.phase === 'choosing' || fresh.phase === 'drawing') &&
        fresh.drawerUid === user.uid
      ) {
        nextPhase = 'round-end';
        nextEndsAt = Math.round(Date.now() + 3500);
        statusText = `${cleanLeavingName} (drawer) left · Turn ended`;
      }

      tx.update(roomRef, {
        playerCount: remainingUids.length,
        playerUids: remainingUids,
        turnOrder: remainingOrder,
        hostUid: nextHostUid,
        hostName: nextHostName,
        status: nextStatus,
        phase: nextPhase,
        turnEndsAtMs: Math.max(0, Math.round(nextEndsAt)),
        winnerUid: nextWinnerUid,
        winnerName: nextWinnerName,
        lastStatusText: statusText.slice(0, 140),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function startSketchGame(room: SketchRoom, players: SketchPlayer[]): Promise<void> {
  const path = `sketchRooms/${room.id}`;
  const roomRef = doc(db, 'sketchRooms', room.id);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToSketchRoom(snap.data() as Record<string, unknown>);
      const uid = auth.currentUser?.uid;
      if (fresh.status !== 'open' || fresh.phase !== 'lobby') return;
      if (fresh.playerCount < 2 || fresh.playerUids.length < 2) return;
      if (!uid || fresh.hostUid !== uid) return;

      const shuffled = [...fresh.playerUids];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const firstDrawerUid = shuffled[0];
      const firstDrawer = players.find((p) => p.uid === firstDrawerUid);
      const drawerName = sanitizeNickname(firstDrawer?.nickname || fresh.hostName, 'Artist').slice(0, 40);

      tx.update(roomRef, {
        status: 'active',
        phase: 'choosing',
        turnOrder: shuffled,
        turnIndex: 0,
        turnSeq: 1,
        currentRound: 1,
        drawerUid: firstDrawerUid,
        drawerName,
        wordHash: '',
        wordLength: 0,
        wordHint: '',
        wordReveal: '',
        guessedUids: [],
        clearSeq: fresh.clearSeq,
        turnEndsAtMs: Math.round(Date.now() + 16000),
        lastStatusText: `Round 1/${fresh.totalRounds} · ${drawerName} is picking a word`.slice(0, 140),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function ensureDrawerWordChoices(
  room: SketchRoom,
  user: User,
  recentlyUsed: string[] = []
): Promise<SketchDrawerSecret | null> {
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) return null;
  const roomRef = doc(db, 'sketchRooms', room.id);
  const secretRef = doc(db, 'sketchRooms', room.id, 'drawerSecret', 'current');
  const path = `sketchRooms/${room.id}/drawerSecret/current`;

  try {
    return await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return null;
      const fresh = docToSketchRoom(roomSnap.data() as Record<string, unknown>);
      if (
        fresh.status !== 'active' ||
        fresh.phase !== 'choosing' ||
        fresh.turnSeq !== room.turnSeq ||
        !fresh.playerUids.includes(user.uid) ||
        fresh.drawerUid !== user.uid
      ) {
        return null;
      }

      const secretSnap = await tx.get(secretRef);
      if (secretSnap.exists()) {
        const existing = docToDrawerSecret(secretSnap.data() as Record<string, unknown>);
        if (
          existing.drawerUid === user.uid &&
          existing.turnSeq === fresh.turnSeq &&
          existing.wordChoices.length === 3
        ) {
          return existing;
        }
      }

      const wordChoices = pickThreeWordChoices(fresh.wordPack, recentlyUsed).map((w) => w.slice(0, 40));
      tx.set(secretRef, {
        id: 'current',
        roomId: room.id,
        drawerUid: user.uid,
        turnSeq: fresh.turnSeq,
        wordChoices,
        chosenWord: '',
        updatedAt: serverTimestamp(),
      });

      return {
        id: 'current',
        roomId: room.id,
        drawerUid: user.uid,
        turnSeq: fresh.turnSeq,
        wordChoices,
        chosenWord: '',
        updatedAtMs: Date.now(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function selectSketchWord(params: {
  room: SketchRoom;
  user: User;
  word: string;
  wordChoices: string[];
}): Promise<void> {
  const { room, user, word, wordChoices } = params;
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) return;
  const cleanWord = normalizeSketchWord(word).slice(0, 40);
  if (!cleanWord) return;
  const wordHash = await hashSketchWord(room.id, cleanWord);
  const wordHint = buildWordBlankMask(cleanWord, []);
  const path = `sketchRooms/${room.id}`;
  const roomRef = doc(db, 'sketchRooms', room.id);
  const secretRef = doc(db, 'sketchRooms', room.id, 'drawerSecret', 'current');

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToSketchRoom(snap.data() as Record<string, unknown>);
      if (fresh.status !== 'active' || fresh.phase !== 'choosing') return;
      if (fresh.turnSeq !== room.turnSeq) return;
      if (!fresh.playerUids.includes(user.uid) || fresh.drawerUid !== user.uid) return;

      tx.set(secretRef, {
        id: 'current',
        roomId: room.id,
        drawerUid: user.uid,
        turnSeq: fresh.turnSeq,
        wordChoices: wordChoices.slice(0, 3).map((w) => w.slice(0, 40)),
        chosenWord: cleanWord,
        updatedAt: serverTimestamp(),
      });
      tx.update(roomRef, {
        phase: 'drawing',
        wordHash,
        wordLength: cleanWord.length,
        wordHint: wordHint.slice(0, 80),
        wordReveal: '',
        guessedUids: [],
        clearSeq: Math.min(500, fresh.clearSeq + 1),
        turnEndsAtMs: Math.round(Date.now() + fresh.drawTimeSec * 1000),
        lastStatusText: `${fresh.drawerName} is drawing!`.slice(0, 140),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function submitSketchStroke(params: {
  roomId: string;
  user: User;
  turnSeq: number;
  seq: number;
  tool: SketchTool;
  color: string;
  size: number;
  data: string;
}): Promise<string> {
  const strokeId = makeItemId('st');
  const cleanData = params.data.trim().slice(0, 4096) || '@0|p:0,0';
  const targetTurnSeq = clampInt(params.turnSeq, 0, 200, 0);
  const payload = {
    id: strokeId,
    roomId: params.roomId,
    authorUid: params.user.uid,
    turnSeq: targetTurnSeq,
    seq: clampInt(params.seq, 0, 2000, 0),
    tool: params.tool,
    color: sanitizeHexColor(params.color),
    size: clampInt(params.size, 1, 48, 6),
    data: cleanData,
    createdAt: serverTimestamp(),
  };
  const roomRef = doc(db, 'sketchRooms', params.roomId);
  const strokeRef = doc(db, 'sketchRooms', params.roomId, 'strokes', strokeId);
  const path = `sketchRooms/${params.roomId}/strokes/${strokeId}`;
  try {
    let saved = false;
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const fresh = docToSketchRoom(roomSnap.data() as Record<string, unknown>);
      if (
        fresh.status !== 'active' ||
        fresh.phase !== 'drawing' ||
        fresh.drawerUid !== params.user.uid ||
        fresh.turnSeq !== targetTurnSeq
      ) {
        return;
      }
      tx.set(strokeRef, payload);
      saved = true;
    });
    return saved ? strokeId : '';
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSketchStroke(roomId: string, strokeId: string): Promise<void> {
  const path = `sketchRooms/${roomId}/strokes/${strokeId}`;
  const roomRef = doc(db, 'sketchRooms', roomId);
  const strokeRef = doc(db, 'sketchRooms', roomId, 'strokes', strokeId);
  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const fresh = docToSketchRoom(roomSnap.data() as Record<string, unknown>);
      const uid = auth.currentUser?.uid;
      if (fresh.status !== 'active' || fresh.phase !== 'drawing') return;
      if (!uid || fresh.drawerUid !== uid) return;
      tx.delete(strokeRef);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearSketchBoard(room: SketchRoom): Promise<void> {
  const path = `sketchRooms/${room.id}`;
  const roomRef = doc(db, 'sketchRooms', room.id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToSketchRoom(snap.data() as Record<string, unknown>);
      const uid = auth.currentUser?.uid;
      if (fresh.status !== 'active' || fresh.phase !== 'drawing') return;
      if (fresh.turnSeq !== room.turnSeq) return;
      if (!uid || fresh.drawerUid !== uid) return;

      tx.update(roomRef, {
        wordHint: fresh.wordHint,
        clearSeq: Math.min(500, fresh.clearSeq + 1),
        lastStatusText: `${fresh.drawerName} cleared the canvas`.slice(0, 140),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function revealSketchHintChar(room: SketchRoom, newHint: string): Promise<void> {
  const path = `sketchRooms/${room.id}`;
  const roomRef = doc(db, 'sketchRooms', room.id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToSketchRoom(snap.data() as Record<string, unknown>);
      const uid = auth.currentUser?.uid;
      if (fresh.status !== 'active' || fresh.phase !== 'drawing') return;
      if (fresh.turnSeq !== room.turnSeq) return;
      if (!uid || fresh.drawerUid !== uid) return;

      tx.update(roomRef, {
        wordHint: newHint.slice(0, 80),
        clearSeq: fresh.clearSeq,
        lastStatusText: 'A hint letter was revealed!',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function postSketchSystemMessage(
  roomId: string,
  user: User,
  senderName: string,
  text: string,
  turnSeq: number
): Promise<void> {
  const msgId = makeItemId('msg');
  const cleanText = text.trim().slice(0, 160);
  if (!cleanText) return;
  const payload = {
    id: msgId,
    roomId,
    senderUid: user.uid,
    senderName: sanitizeNickname(senderName, 'Player').slice(0, 40),
    kind: 'system' as const,
    text: cleanText,
    turnSeq: clampInt(turnSeq, -1, 200, 0),
    createdAt: serverTimestamp(),
  };
  const roomRef = doc(db, 'sketchRooms', roomId);
  const msgRef = doc(db, 'sketchRooms', roomId, 'messages', msgId);
  const path = `sketchRooms/${roomId}/messages/${msgId}`;
  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const fresh = docToSketchRoom(roomSnap.data() as Record<string, unknown>);
      if (!fresh.playerUids.includes(user.uid)) return;
      tx.set(msgRef, payload);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitSketchGuessOrMessage(params: {
  room: SketchRoom;
  user: User;
  player: SketchPlayer | undefined;
  nickname: string;
  rawText: string;
}): Promise<{ matched: boolean; points: number; blockedSpoiler?: boolean }> {
  const { room, user, player, nickname, rawText } = params;
  const trimmed = rawText.trim().slice(0, 150);
  if (!trimmed) return { matched: false, points: 0 };

  const cleanNick = sanitizeNickname(nickname, user.displayName || 'Player').slice(0, 40);
  const isDrawer = room.drawerUid === user.uid;
  const alreadyGuessed = room.guessedUids.includes(user.uid);
  const canAttemptGuess =
    room.status === 'active' && room.phase === 'drawing' && !isDrawer && !alreadyGuessed && room.wordHash.length >= 16;

  if (room.phase === 'drawing' && (isDrawer || alreadyGuessed) && room.wordHash.length >= 16) {
    const checkHash = await hashSketchWord(room.id, trimmed);
    if (checkHash === room.wordHash) {
      return { matched: false, points: 0, blockedSpoiler: true };
    }
  }

  if (canAttemptGuess) {
    const candidateHash = await hashSketchWord(room.id, trimmed);
    if (candidateHash === room.wordHash) {
      const roomRef = doc(db, 'sketchRooms', room.id);
      const playerRef = doc(db, 'sketchRooms', room.id, 'players', user.uid);
      const msgId = makeItemId('msg');
      const msgRef = doc(db, 'sketchRooms', room.id, 'messages', msgId);
      let matchedResult: { matched: boolean; points: number } | null = null;

      try {
        await runTransaction(db, async (tx) => {
          const [roomSnap, playerSnap] = await Promise.all([tx.get(roomRef), tx.get(playerRef)]);
          if (!roomSnap.exists() || !playerSnap.exists()) return;
          const fresh = docToSketchRoom(roomSnap.data() as Record<string, unknown>);
          if (
            fresh.status !== 'active' ||
            fresh.phase !== 'drawing' ||
            fresh.turnSeq !== room.turnSeq ||
            fresh.drawerUid === user.uid ||
            fresh.guessedUids.includes(user.uid) ||
            fresh.wordHash !== candidateHash
          ) {
            return;
          }

          const freshPlayer = docToSketchPlayer(playerSnap.data() as Record<string, unknown>);
          const msLeft = Math.max(0, fresh.turnEndsAtMs - Date.now());
          const ratio = Math.min(1, msLeft / Math.max(1000, fresh.drawTimeSec * 1000));
          const orderPenalty = fresh.guessedUids.length * 40;
          const points = Math.max(120, Math.round(180 + ratio * 320 - orderPenalty));

          const nextGuessed = [...fresh.guessedUids, user.uid];
          const avatarColor = freshPlayer.avatarColor || player?.avatarColor || pickAvatarColor(user.uid);

          tx.update(roomRef, {
            guessedUids: nextGuessed,
            lastStatusText: `${cleanNick} guessed the word!`.slice(0, 140),
            updatedAt: serverTimestamp(),
          });
          tx.update(playerRef, {
            nickname: cleanNick,
            avatarColor,
            score: Math.min(100000, freshPlayer.score + points),
            roundDelta: Math.min(5000, points),
            streak: Math.min(100, freshPlayer.streak + 1),
            guessedTurnSeq: fresh.turnSeq,
            updatedAt: serverTimestamp(),
          });
          tx.set(msgRef, {
            id: msgId,
            roomId: room.id,
            senderUid: user.uid,
            senderName: cleanNick,
            kind: 'correct',
            text: `${cleanNick} guessed the word! (+${points} pts)`.slice(0, 160),
            turnSeq: fresh.turnSeq,
            createdAt: serverTimestamp(),
          });
          matchedResult = { matched: true, points };
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `sketchRooms/${room.id}`);
      }
      if (matchedResult) return matchedResult;
      return { matched: false, points: 0 };
    }
  }

  const sanitizedChat = maskBlockedText(trimmed).slice(0, 150);
  if (!sanitizedChat) return { matched: false, points: 0 };

  const msgId = makeItemId('msg');
  const roomRef = doc(db, 'sketchRooms', room.id);
  const msgRef = doc(db, 'sketchRooms', room.id, 'messages', msgId);
  const path = `sketchRooms/${room.id}/messages/${msgId}`;
  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const fresh = docToSketchRoom(roomSnap.data() as Record<string, unknown>);
      if (!fresh.playerUids.includes(user.uid)) return;
      tx.set(msgRef, {
        id: msgId,
        roomId: room.id,
        senderUid: user.uid,
        senderName: cleanNick,
        kind: 'chat',
        text: sanitizedChat,
        turnSeq: fresh.turnSeq,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return { matched: false, points: 0 };
}

export async function claimDrawerBonusScore(params: {
  room: SketchRoom;
  player: SketchPlayer;
  bonusPoints: number;
}): Promise<void> {
  const delta = clampInt(params.bonusPoints, 1, 2000, 85);
  const roomRef = doc(db, 'sketchRooms', params.room.id);
  const playerRef = doc(db, 'sketchRooms', params.room.id, 'players', params.player.uid);
  const path = `sketchRooms/${params.room.id}/players/${params.player.uid}`;
  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const freshRoom = docToSketchRoom(roomSnap.data() as Record<string, unknown>);
      if (
        !freshRoom.playerUids.includes(params.player.uid) ||
        freshRoom.status !== 'active' ||
        freshRoom.phase !== 'drawing' ||
        freshRoom.drawerUid !== params.player.uid ||
        freshRoom.turnSeq !== params.room.turnSeq
      ) {
        return;
      }
      const playerSnap = await tx.get(playerRef);
      if (!playerSnap.exists()) return;
      const freshPlayer = docToSketchPlayer(playerSnap.data() as Record<string, unknown>);
      tx.update(playerRef, {
        score: Math.min(100000, freshPlayer.score + delta),
        roundDelta: Math.min(5000, delta),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function endSketchTurn(params: {
  room: SketchRoom;
  wordReveal: string;
  reasonText: string;
}): Promise<void> {
  const { room, wordReveal, reasonText } = params;
  const path = `sketchRooms/${room.id}`;
  const roomRef = doc(db, 'sketchRooms', room.id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToSketchRoom(snap.data() as Record<string, unknown>);
      const uid = auth.currentUser?.uid;
      if (fresh.status !== 'active') return;
      if (fresh.phase !== 'choosing' && fresh.phase !== 'drawing') return;
      if (fresh.turnSeq !== room.turnSeq) return;
      if (!uid || (uid !== fresh.drawerUid && uid !== fresh.hostUid)) return;

      tx.update(roomRef, {
        phase: 'round-end',
        wordReveal: wordReveal.slice(0, 40),
        turnEndsAtMs: Math.round(Date.now() + 5500),
        lastStatusText: reasonText.slice(0, 140),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function advanceSketchTurn(params: {
  room: SketchRoom;
  players: SketchPlayer[];
}): Promise<void> {
  const { room, players } = params;
  const path = `sketchRooms/${room.id}`;
  const roomRef = doc(db, 'sketchRooms', room.id);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToSketchRoom(snap.data() as Record<string, unknown>);
      const uid = auth.currentUser?.uid;
      if (fresh.status !== 'active' || fresh.phase !== 'round-end') return;
      if (fresh.turnSeq !== room.turnSeq) return;
      if (!uid || (uid !== fresh.drawerUid && uid !== fresh.hostUid)) return;

      const activeSet = new Set(fresh.playerUids);
      const activeOrder = fresh.turnOrder.filter((id) => activeSet.has(id));
      for (const id of fresh.playerUids) {
        if (!activeOrder.includes(id)) activeOrder.push(id);
      }

      let nextTurnIndex = fresh.turnIndex + 1;
      let nextRound = fresh.currentRound;
      if (nextTurnIndex >= activeOrder.length) {
        nextTurnIndex = 0;
        nextRound += 1;
      }

      if (nextRound > fresh.totalRounds || activeOrder.length < 2) {
        const activePlayers = players.filter((p) => activeSet.has(p.uid));
        const sorted = [...activePlayers].sort((a, b) => b.score - a.score || a.joinedAtMs - b.joinedAtMs);
        const champ = sorted[0];
        const winnerUid = champ?.uid || fresh.hostUid;
        const winnerName = sanitizeNickname(champ?.nickname || fresh.hostName, 'Winner').slice(0, 40);

        tx.update(roomRef, {
          status: 'finished',
          phase: 'game-over',
          turnOrder: activeOrder,
          turnIndex: fresh.turnIndex,
          turnSeq: fresh.turnSeq,
          currentRound: fresh.currentRound,
          drawerUid: fresh.drawerUid,
          drawerName: fresh.drawerName,
          wordHash: fresh.wordHash,
          wordLength: fresh.wordLength,
          wordHint: fresh.wordHint,
          wordReveal: fresh.wordReveal,
          guessedUids: fresh.guessedUids,
          clearSeq: fresh.clearSeq,
          turnEndsAtMs: Math.round(Date.now()),
          winnerUid,
          winnerName,
          lastStatusText: `${winnerName} wins SketchRush (${champ?.score ?? 0} pts)!`.slice(0, 140),
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const nextDrawerUid = activeOrder[nextTurnIndex];
      const nextDrawer = players.find((p) => p.uid === nextDrawerUid);
      const nextDrawerName = sanitizeNickname(nextDrawer?.nickname || 'Artist', 'Artist').slice(0, 40);
      const nextTurnSeq = fresh.turnSeq + 1;

      tx.update(roomRef, {
        status: 'active',
        phase: 'choosing',
        turnOrder: activeOrder,
        turnIndex: nextTurnIndex,
        turnSeq: nextTurnSeq,
        currentRound: nextRound,
        drawerUid: nextDrawerUid,
        drawerName: nextDrawerName,
        wordHash: '',
        wordLength: 0,
        wordHint: '',
        wordReveal: '',
        guessedUids: [],
        clearSeq: Math.min(500, fresh.clearSeq + 1),
        turnEndsAtMs: Math.round(Date.now() + 16000),
        winnerUid: '',
        winnerName: '',
        lastStatusText: `Round ${nextRound}/${fresh.totalRounds} · ${nextDrawerName} is picking a word`.slice(0, 140),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateMySketchNickname(params: {
  roomId: string;
  user: User;
  player: SketchPlayer;
  nickname: string;
}): Promise<void> {
  const cleanNick = sanitizeNickname(params.nickname, params.user.displayName || 'Player').slice(0, 40);
  const roomRef = doc(db, 'sketchRooms', params.roomId);
  const playerRef = doc(db, 'sketchRooms', params.roomId, 'players', params.user.uid);
  const path = `sketchRooms/${params.roomId}/players/${params.user.uid}`;
  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const freshRoom = docToSketchRoom(roomSnap.data() as Record<string, unknown>);
      if (!freshRoom.playerUids.includes(params.user.uid)) return;
      const playerSnap = await tx.get(playerRef);
      if (!playerSnap.exists()) return;
      const freshPlayer = docToSketchPlayer(playerSnap.data() as Record<string, unknown>);
      tx.update(playerRef, {
        nickname: cleanNick,
        avatarColor: freshPlayer.avatarColor,
        score: freshPlayer.score,
        roundDelta: freshPlayer.roundDelta,
        streak: freshPlayer.streak,
        guessedTurnSeq: freshPlayer.guessedTurnSeq,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
