import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  generateRoomCode,
  sanitizeNickname,
  sanitizeRoomCode,
  type OnlineGameStatus,
  type OnlineVisibility,
} from './onlineChessService';

export type OnlinePoolMode = '8-ball' | '9-ball';
export type OnlinePoolGroup = 'solid' | 'stripe' | '';

export interface PoolBallState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  potted: boolean;
}

export interface OnlinePoolGame {
  id: string;
  status: OnlineGameStatus;
  visibility: OnlineVisibility;
  mode: OnlinePoolMode;
  hostUid: string;
  hostName: string;
  guestUid: string;
  guestName: string;
  hostPlayer: 1 | 2;
  p1Uid: string;
  p2Uid: string;
  turn: 1 | 2;
  shotCount: number;
  p1Group: OnlinePoolGroup;
  p2Group: OnlinePoolGroup;
  ballInHand: boolean;
  balls: string[];
  lastStatusText: string;
  winner: '' | '1' | '2';
  endReason: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function encodePoolBallToken(b: PoolBallState): string {
  return `${b.id}:${b.x.toFixed(1)}:${b.y.toFixed(1)}:${b.potted ? 1 : 0}`;
}

export function decodePoolBallToken(token: string): PoolBallState {
  const [idStr, xStr, yStr, potStr] = token.split(':');
  return {
    id: Number(idStr) || 0,
    x: Number(xStr) || 0,
    y: Number(yStr) || 0,
    vx: 0,
    vy: 0,
    potted: potStr === '1',
  };
}

export function buildPoolInviteUrl(gameId: string): string {
  if (typeof window === 'undefined') return `?poolRoom=${gameId}`;
  const url = new URL(window.location.href);
  url.search = `?poolRoom=${encodeURIComponent(gameId)}`;
  return url.toString();
}

function toTimestampMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function docToOnlinePoolGame(data: Record<string, unknown>): OnlinePoolGame {
  return {
    id: String(data.id ?? ''),
    status: (data.status as OnlineGameStatus) ?? 'open',
    visibility: (data.visibility as OnlineVisibility) ?? 'link',
    mode: data.mode === '9-ball' ? '9-ball' : '8-ball',
    hostUid: String(data.hostUid ?? ''),
    hostName: String(data.hostName ?? 'Host'),
    guestUid: String(data.guestUid ?? ''),
    guestName: String(data.guestName ?? ''),
    hostPlayer: data.hostPlayer === 2 ? 2 : 1,
    p1Uid: String(data.p1Uid ?? ''),
    p2Uid: String(data.p2Uid ?? ''),
    turn: data.turn === 2 ? 2 : 1,
    shotCount: Number(data.shotCount ?? 0),
    p1Group: (data.p1Group === 'solid' || data.p1Group === 'stripe' ? data.p1Group : '') as OnlinePoolGroup,
    p2Group: (data.p2Group === 'solid' || data.p2Group === 'stripe' ? data.p2Group : '') as OnlinePoolGroup,
    ballInHand: Boolean(data.ballInHand),
    balls: Array.isArray(data.balls) ? data.balls.map(String) : [],
    lastStatusText: String(data.lastStatusText ?? ''),
    winner: (data.winner === '1' || data.winner === '2' ? data.winner : '') as '' | '1' | '2',
    endReason: String(data.endReason ?? ''),
    createdAtMs: toTimestampMs(data.createdAt),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export async function createOnlinePoolRoom(params: {
  user: User;
  nickname: string;
  visibility: OnlineVisibility;
  mode: OnlinePoolMode;
  initialBalls: PoolBallState[];
}): Promise<OnlinePoolGame> {
  const gameId = generateRoomCode(6);
  const hostName = sanitizeNickname(params.nickname, params.user.displayName || 'Host').slice(0, 40);
  const encodedBalls = params.initialBalls.slice(0, 16).map(encodePoolBallToken);

  const payload = {
    id: gameId,
    status: 'open' as const,
    visibility: params.visibility,
    mode: params.mode,
    hostUid: params.user.uid,
    hostName,
    guestUid: '',
    guestName: '',
    hostPlayer: 1,
    p1Uid: params.user.uid,
    p2Uid: '',
    turn: 1,
    shotCount: 0,
    p1Group: '',
    p2Group: '',
    ballInHand: false,
    balls: encodedBalls,
    lastStatusText: `${hostName} racked ${params.mode === '9-ball' ? '9-Ball' : '8-Ball'} · Waiting for opponent`,
    winner: '',
    endReason: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `poolGames/${gameId}`;
  try {
    await setDoc(doc(db, 'poolGames', gameId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return docToOnlinePoolGame({
    ...payload,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
}

export async function fetchOnlinePoolGameById(rawCode: string): Promise<OnlinePoolGame | null> {
  const gameId = sanitizeRoomCode(rawCode);
  if (gameId.length < 4) return null;
  const path = `poolGames/${gameId}`;
  try {
    const snap = await getDoc(doc(db, 'poolGames', gameId));
    if (!snap.exists()) return null;
    return docToOnlinePoolGame(snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function joinOnlinePoolRoom(
  rawCode: string,
  user: User,
  nickname: string
): Promise<OnlinePoolGame> {
  const gameId = sanitizeRoomCode(rawCode);
  if (gameId.length < 4) {
    throw new Error('Enter a valid Pool room code.');
  }
  const path = `poolGames/${gameId}`;
  const roomRef = doc(db, 'poolGames', gameId);
  const guestName = sanitizeNickname(nickname, user.displayName || 'Challenger').slice(0, 40);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error('Pool room not found or expired.');
      }
      const existingGame = docToOnlinePoolGame(snap.data() as Record<string, unknown>);
      if (existingGame.hostUid === user.uid || existingGame.guestUid === user.uid) {
        return existingGame;
      }
      if (existingGame.status !== 'open' || existingGame.guestUid !== '') {
        throw new Error('This pool table already has two players.');
      }

      const p1Uid = existingGame.hostPlayer === 1 ? existingGame.hostUid : user.uid;
      const p2Uid = existingGame.hostPlayer === 2 ? existingGame.hostUid : user.uid;
      const statusText = `${guestName} joined · ${existingGame.hostName} breaks`.slice(0, 140);

      tx.update(roomRef, {
        guestUid: user.uid,
        guestName,
        p1Uid,
        p2Uid,
        status: 'active',
        lastStatusText: statusText,
        updatedAt: serverTimestamp(),
      });

      return {
        ...existingGame,
        guestUid: user.uid,
        guestName,
        p1Uid,
        p2Uid,
        status: 'active',
        lastStatusText: statusText,
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Pool room not found') || err.message.includes('already has two players'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cancelOnlinePoolRoom(gameId: string): Promise<void> {
  const cleanId = sanitizeRoomCode(gameId);
  if (cleanId.length < 4) return;
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `poolGames/${cleanId}`;
  const roomRef = doc(db, 'poolGames', cleanId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToOnlinePoolGame(snap.data() as Record<string, unknown>);
      if (fresh.status !== 'open' || fresh.hostUid !== uid) return;
      tx.delete(roomRef);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitPoolShotState(params: {
  game: OnlinePoolGame;
  turn: 1 | 2;
  p1Group: OnlinePoolGroup;
  p2Group: OnlinePoolGroup;
  ballInHand: boolean;
  balls: PoolBallState[];
  statusText: string;
  winner: '' | '1' | '2';
  endReason: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `poolGames/${params.game.id}`;
  const roomRef = doc(db, 'poolGames', params.game.id);
  const isFinished = params.winner === '1' || params.winner === '2';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToOnlinePoolGame(snap.data() as Record<string, unknown>);
      if (fresh.status !== 'active') return;
      if (fresh.shotCount !== params.game.shotCount) return;
      const expectedShooter = fresh.turn === 1 ? fresh.p1Uid : fresh.p2Uid;
      if (uid !== expectedShooter) return;

      tx.update(roomRef, {
        turn: params.turn,
        shotCount: fresh.shotCount + 1,
        p1Group: params.p1Group,
        p2Group: params.p2Group,
        ballInHand: params.ballInHand,
        balls: params.balls.slice(0, 16).map(encodePoolBallToken),
        lastStatusText: params.statusText.slice(0, 140),
        status: isFinished ? 'finished' : 'active',
        winner: params.winner,
        endReason: isFinished ? (params.endReason || 'Match complete').slice(0, 140) : '',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function forfeitOnlinePoolRoom(params: {
  gameId: string;
  winner: '1' | '2';
  reason: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `poolGames/${params.gameId}`;
  const roomRef = doc(db, 'poolGames', params.gameId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToOnlinePoolGame(snap.data() as Record<string, unknown>);
      if (fresh.status !== 'active') return;
      if (uid !== fresh.p1Uid && uid !== fresh.p2Uid) return;

      tx.update(roomRef, {
        status: 'finished',
        winner: params.winner,
        endReason: params.reason.slice(0, 140),
        lastStatusText: params.reason.slice(0, 140),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeToOnlinePoolRoom(
  gameId: string,
  onData: (game: OnlinePoolGame | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'poolGames', gameId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(docToOnlinePoolGame(snap.data() as Record<string, unknown>));
    },
    (error) => {
      console.warn(`Online pool room listener notice (${gameId}):`, error.message);
      onError?.(error);
    }
  );
}

export function subscribeToOpenPoolLobby(
  onData: (games: OnlinePoolGame[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'poolGames'),
    where('visibility', '==', 'public'),
    where('status', '==', 'open'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToOnlinePoolGame(d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      console.warn('Open pool lobby listener notice:', error.message);
      onError?.(error);
    }
  );
}
