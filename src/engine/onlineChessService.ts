import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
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
  TIME_CONTROLS,
  type CrazyhouseSetupMode,
  type GameEndReason,
  type GameResult,
  type GameVariant,
  type MoveRecord,
  type PlayerColor,
  type SideChoice,
  type TimeControlId,
} from '../types/chess';
import { generateVariantStartFen } from '../utils/variants';

export type OnlineGameStatus = 'open' | 'active' | 'finished' | 'aborted';
export type OnlineVisibility = 'public' | 'link';

export interface OnlineChessGame {
  id: string;
  status: OnlineGameStatus;
  visibility: OnlineVisibility;
  hostUid: string;
  hostName: string;
  guestUid: string;
  guestName: string;
  hostColor: PlayerColor;
  whiteUid: string;
  blackUid: string;
  variant: GameVariant;
  crazyhouseSetup: CrazyhouseSetupMode;
  timeControlId: TimeControlId;
  baseMs: number;
  incrementMs: number;
  perMove: boolean;
  startFen: string;
  fen: string;
  turn: PlayerColor;
  ply: number;
  lastMoveSan: string;
  lastMoveLan: string;
  lastMoveFrom: string;
  lastMoveTo: string;
  lastMoveColor: '' | PlayerColor;
  lastMoveIsCheck: boolean;
  lastMoveIsCheckmate: boolean;
  lastMoveIsCapture: boolean;
  lastMoveIsCastle: boolean;
  lastMoveIsPromotion: boolean;
  moves: string[];
  whiteClockMs: number;
  blackClockMs: number;
  drawOfferBy: '' | PlayerColor;
  winner: '' | PlayerColor | 'draw';
  endReason: '' | GameEndReason | 'aborted';
  endHeadline: string;
  endDetail: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

let activeBlockedWords: string[] = [];

export function setActiveBlockedWords(words: string[]): void {
  activeBlockedWords = words
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 2)
    .slice(0, 30);
}

export function getActiveBlockedWords(): string[] {
  return activeBlockedWords;
}

export function sanitizeRoomCode(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32).toUpperCase();
}

export function maskBlockedText(raw: string): string {
  let cleaned = raw.trim().replace(/\s+/g, ' ');
  if (cleaned && activeBlockedWords.length > 0) {
    const lower = cleaned.toLowerCase();
    for (const term of activeBlockedWords) {
      if (lower.includes(term)) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        cleaned = cleaned.replace(new RegExp(escaped, 'gi'), '***').trim();
      }
    }
  }
  return cleaned;
}

export function sanitizeNickname(raw: string, fallback = 'Player'): string {
  let cleaned = maskBlockedText(raw).slice(0, 32);
  if (/^\*+$/.test(cleaned.replace(/\s+/g, ''))) {
    cleaned = '';
  }
  return cleaned.length >= 1 ? cleaned.slice(0, 32) : fallback.slice(0, 32) || 'Player';
}

function safeClockMs(value: number, fallback = 300000): number {
  const num = Number.isFinite(value) ? value : fallback;
  return Math.min(3600000, Math.max(0, Math.round(num)));
}

export function buildChallengeInviteUrl(gameId: string): string {
  if (typeof window === 'undefined') return `?room=${gameId}`;
  const url = new URL(window.location.href);
  url.search = `?room=${encodeURIComponent(gameId)}`;
  return url.toString();
}

export function encodeMoveRecordToken(m: MoveRecord): string {
  const flags = [
    m.isCheck ? '1' : '0',
    m.isCheckmate ? '1' : '0',
    m.isCapture ? '1' : '0',
    m.isCastle ? '1' : '0',
    m.isPromotion ? '1' : '0',
  ].join('');
  return `${m.ply}|${m.san}|${m.lan}|${m.from}|${m.to}|${m.fen}|${m.color}|${flags}`;
}

export function decodeMoveRecordToken(token: string): MoveRecord {
  const parts = token.split('|');
  const flags = parts[7] || '00000';
  return {
    ply: Number(parts[0]) || 1,
    san: parts[1] || '',
    lan: parts[2] || '',
    from: parts[3] || '',
    to: parts[4] || '',
    fen: parts[5] || '',
    color: (parts[6] === 'b' ? 'b' : 'w') as PlayerColor,
    isCheck: flags[0] === '1',
    isCheckmate: flags[1] === '1',
    isCapture: flags[2] === '1',
    isCastle: flags[3] === '1',
    isPromotion: flags[4] === '1',
  };
}

function toTimestampMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function docToOnlineGame(data: Record<string, unknown>): OnlineChessGame {
  return {
    id: String(data.id ?? ''),
    status: (data.status as OnlineGameStatus) ?? 'open',
    visibility: (data.visibility as OnlineVisibility) ?? 'link',
    hostUid: String(data.hostUid ?? ''),
    hostName: String(data.hostName ?? 'Host'),
    guestUid: String(data.guestUid ?? ''),
    guestName: String(data.guestName ?? ''),
    hostColor: data.hostColor === 'b' ? 'b' : 'w',
    whiteUid: String(data.whiteUid ?? ''),
    blackUid: String(data.blackUid ?? ''),
    variant: (data.variant as GameVariant) ?? 'standard',
    crazyhouseSetup: (data.crazyhouseSetup as CrazyhouseSetupMode) ?? 'classic',
    timeControlId: (data.timeControlId as TimeControlId) ?? 'blitz-5',
    baseMs: Number(data.baseMs ?? 300000),
    incrementMs: Number(data.incrementMs ?? 0),
    perMove: Boolean(data.perMove),
    startFen: String(data.startFen ?? ''),
    fen: String(data.fen ?? ''),
    turn: data.turn === 'b' ? 'b' : 'w',
    ply: Number(data.ply ?? 0),
    lastMoveSan: String(data.lastMoveSan ?? ''),
    lastMoveLan: String(data.lastMoveLan ?? ''),
    lastMoveFrom: String(data.lastMoveFrom ?? ''),
    lastMoveTo: String(data.lastMoveTo ?? ''),
    lastMoveColor: (data.lastMoveColor === 'w' || data.lastMoveColor === 'b'
      ? data.lastMoveColor
      : '') as '' | PlayerColor,
    lastMoveIsCheck: Boolean(data.lastMoveIsCheck),
    lastMoveIsCheckmate: Boolean(data.lastMoveIsCheckmate),
    lastMoveIsCapture: Boolean(data.lastMoveIsCapture),
    lastMoveIsCastle: Boolean(data.lastMoveIsCastle),
    lastMoveIsPromotion: Boolean(data.lastMoveIsPromotion),
    moves: Array.isArray(data.moves) ? data.moves.map(String) : [],
    whiteClockMs: Number(data.whiteClockMs ?? 300000),
    blackClockMs: Number(data.blackClockMs ?? 300000),
    drawOfferBy: (data.drawOfferBy === 'w' || data.drawOfferBy === 'b'
      ? data.drawOfferBy
      : '') as '' | PlayerColor,
    winner: (data.winner as OnlineChessGame['winner']) ?? '',
    endReason: (data.endReason as OnlineChessGame['endReason']) ?? '',
    endHeadline: String(data.endHeadline ?? ''),
    endDetail: String(data.endDetail ?? ''),
    createdAtMs: toTimestampMs(data.createdAt),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

const LOCAL_NICK_KEY = 'squareeight_online_nickname';
const LOCAL_NICK_CUSTOM_KEY = 'squareeight_nickname_saved_v1';

export function isDefaultNickname(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return /^(player|bot|guest)([ _-][a-z0-9]{1,8}|\d{1,8})?$/i.test(trimmed);
}

export function loadLocalSavedNickname(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem(LOCAL_NICK_KEY);
    if (stored && stored.trim().length > 0) {
      return stored.trim().slice(0, 32);
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function hasSavedDeviceNickname(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const flag = localStorage.getItem(LOCAL_NICK_CUSTOM_KEY) === '1';
    const stored = loadLocalSavedNickname();
    return flag && Boolean(stored) && !isDefaultNickname(stored ?? '');
  } catch {
    return false;
  }
}

export async function saveUserNickname(
  user: User | null,
  nickname: string,
  options?: { markCustom?: boolean }
): Promise<string> {
  const fallback = user
    ? user.displayName || `Guest_${user.uid.slice(0, 4)}`
    : 'Player';
  const safeName = sanitizeNickname(nickname, fallback).slice(0, 32);
  const shouldMarkCustom =
    options?.markCustom !== undefined
      ? options.markCustom
      : !isDefaultNickname(safeName);

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LOCAL_NICK_KEY, safeName);
      if (shouldMarkCustom) {
        localStorage.setItem(LOCAL_NICK_CUSTOM_KEY, '1');
      } else {
        localStorage.removeItem(LOCAL_NICK_CUSTOM_KEY);
      }
    } catch {
      // ignore
    }
  }

  if (user) {
    try {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        nickname: safeName,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      // If Firestore users write fails, local nickname is still permanently saved on this device
      console.warn('Could not persist nickname to Firestore:', err);
    }
  }
  return safeName;
}

export async function loadUserNickname(user: User): Promise<string> {
  const localCustom = hasSavedDeviceNickname() ? loadLocalSavedNickname() : null;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      const nick = snap.data()?.nickname;
      if (typeof nick === 'string' && nick.trim().length > 0) {
        const clean = nick.trim().slice(0, 32);
        if (!isDefaultNickname(clean) || !localCustom) {
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(LOCAL_NICK_KEY, clean);
              if (!isDefaultNickname(clean)) {
                localStorage.setItem(LOCAL_NICK_CUSTOM_KEY, '1');
              }
            } catch {
              // ignore
            }
          }
          return clean;
        }
      }
    }
  } catch {
    // Fall back to local cache if offline or read fails
  }
  const stored = loadLocalSavedNickname();
  if (stored) {
    return stored;
  }
  return sanitizeNickname(
    user.displayName || (user.isAnonymous ? `Guest_${user.uid.slice(0, 4)}` : 'Player'),
    'Player'
  ).slice(0, 32);
}

export async function createOnlineChallenge(params: {
  user: User;
  nickname: string;
  visibility: OnlineVisibility;
  sideChoice: SideChoice;
  variant: GameVariant;
  crazyhouseSetup: CrazyhouseSetupMode;
  timeControlId: TimeControlId;
  customId?: string;
}): Promise<OnlineChessGame> {
  const gameId = params.customId
    ? params.customId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
    : generateRoomCode(6);
  const hostColor: PlayerColor =
    params.sideChoice === 'random'
      ? Math.random() < 0.5
        ? 'w'
        : 'b'
      : params.sideChoice;

  const tc =
    TIME_CONTROLS.find((t) => t.id === params.timeControlId) ?? TIME_CONTROLS[4];
  const baseMs = Math.min(3600000, Math.max(0, tc.baseSeconds * 1000));
  const incrementMs = Math.min(120000, Math.max(0, tc.incrementSeconds * 1000));
  const { fen: startFen } = generateVariantStartFen(
    params.variant,
    hostColor,
    params.crazyhouseSetup
  );
  const hostName = sanitizeNickname(params.nickname, params.user.displayName || 'Host').slice(0, 40);

  const payload = {
    id: gameId,
    status: 'open' as const,
    visibility: params.visibility,
    hostUid: params.user.uid,
    hostName,
    guestUid: '',
    guestName: '',
    hostColor,
    whiteUid: hostColor === 'w' ? params.user.uid : '',
    blackUid: hostColor === 'b' ? params.user.uid : '',
    variant: params.variant.slice(0, 32),
    crazyhouseSetup: params.crazyhouseSetup,
    timeControlId: tc.id.slice(0, 24),
    baseMs,
    incrementMs,
    perMove: Boolean(tc.perMove),
    startFen: startFen.slice(0, 160),
    fen: startFen.slice(0, 160),
    turn: 'w' as const,
    ply: 0,
    lastMoveSan: '',
    lastMoveLan: '',
    lastMoveFrom: '',
    lastMoveTo: '',
    lastMoveColor: '',
    lastMoveIsCheck: false,
    lastMoveIsCheckmate: false,
    lastMoveIsCapture: false,
    lastMoveIsCastle: false,
    lastMoveIsPromotion: false,
    moves: [] as string[],
    whiteClockMs: baseMs,
    blackClockMs: baseMs,
    drawOfferBy: '',
    winner: '',
    endReason: '',
    endHeadline: '',
    endDetail: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `chessGames/${gameId}`;
  try {
    await setDoc(doc(db, 'chessGames', gameId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return docToOnlineGame({
    ...payload,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
}

export class OnlineSyncConflictError extends Error {
  serverGame: OnlineChessGame | null;
  constructor(message: string, serverGame: OnlineChessGame | null = null) {
    super(message);
    this.name = 'OnlineSyncConflictError';
    this.serverGame = serverGame;
  }
}

export async function fetchOnlineGameById(rawCode: string): Promise<OnlineChessGame | null> {
  const gameId = rawCode.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  if (gameId.length < 4) return null;
  const path = `chessGames/${gameId}`;
  try {
    const snap = await getDoc(doc(db, 'chessGames', gameId));
    if (!snap.exists()) return null;
    return docToOnlineGame(snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchOnlineGameFromServer(rawCode: string): Promise<OnlineChessGame | null> {
  const gameId = rawCode.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  if (gameId.length < 4) return null;
  const path = `chessGames/${gameId}`;
  try {
    const snap = await getDocFromServer(doc(db, 'chessGames', gameId));
    if (!snap.exists()) return null;
    return docToOnlineGame(snap.data() as Record<string, unknown>);
  } catch (err) {
    // Fallback to cached getDoc if server is temporarily unreachable
    try {
      const fallbackSnap = await getDoc(doc(db, 'chessGames', gameId));
      if (!fallbackSnap.exists()) return null;
      return docToOnlineGame(fallbackSnap.data() as Record<string, unknown>);
    } catch {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }
}

export async function joinOnlineChallenge(
  gameId: string,
  user: User,
  nickname: string,
  options?: { allowOwnOpenRoom?: boolean }
): Promise<OnlineChessGame> {
  const path = `chessGames/${gameId}`;
  const ref = doc(db, 'chessGames', gameId);
  const guestName = sanitizeNickname(nickname, user.displayName || 'Challenger').slice(0, 40);

  try {
    const joined = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new OnlineSyncConflictError('Challenge room not found or expired.');
      }
      const existingGame = docToOnlineGame(snap.data() as Record<string, unknown>);

      if (existingGame.hostUid === user.uid) {
        if (existingGame.status === 'open' && existingGame.guestUid === '' && !options?.allowOwnOpenRoom) {
          throw new OnlineSyncConflictError(
            'You created this room with your current account. Share the code with another player or open a Private/Incognito window to join as your opponent.',
            existingGame
          );
        }
        return existingGame;
      }

      if (existingGame.guestUid === user.uid) {
        return existingGame;
      }

      if (existingGame.status !== 'open' || existingGame.guestUid !== '') {
        throw new OnlineSyncConflictError(
          'This challenge has already been accepted by another player.',
          existingGame
        );
      }

      const whiteUid =
        existingGame.hostColor === 'w' ? existingGame.hostUid : user.uid;
      const blackUid =
        existingGame.hostColor === 'b' ? existingGame.hostUid : user.uid;

      tx.update(ref, {
        guestUid: user.uid,
        guestName,
        whiteUid,
        blackUid,
        status: 'active',
        updatedAt: serverTimestamp(),
      });

      return {
        ...existingGame,
        guestUid: user.uid,
        guestName,
        whiteUid,
        blackUid,
        status: 'active' as const,
        updatedAtMs: Date.now(),
      };
    });
    return joined;
  } catch (err) {
    if (err instanceof OnlineSyncConflictError) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function cancelOnlineChallenge(gameId: string): Promise<void> {
  const path = `chessGames/${gameId}`;
  const ref = doc(db, 'chessGames', gameId);
  const callerUid = auth.currentUser?.uid;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const serverGame = docToOnlineGame(snap.data() as Record<string, unknown>);
      if (callerUid && serverGame.hostUid !== callerUid) {
        throw new OnlineSyncConflictError('Only the host can cancel this challenge.', serverGame);
      }
      if (serverGame.status !== 'open') {
        throw new OnlineSyncConflictError(
          'An opponent already joined this match — cannot cancel an active challenge.',
          serverGame
        );
      }
      tx.delete(ref);
    });
  } catch (err) {
    if (err instanceof OnlineSyncConflictError) {
      throw err;
    }
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitOnlineMove(params: {
  game: OnlineChessGame;
  callerUid: string;
  expectedPly: number;
  move: MoveRecord;
  nextFen: string;
  nextTurn: PlayerColor;
  whiteClockMs: number;
  blackClockMs: number;
  result: GameResult | null;
}): Promise<OnlineChessGame> {
  const { game, callerUid, expectedPly, move, nextFen, nextTurn, whiteClockMs, blackClockMs, result } = params;
  const path = `chessGames/${game.id}`;
  const ref = doc(db, 'chessGames', game.id);
  const safeWhiteMs = safeClockMs(whiteClockMs, game.baseMs);
  const safeBlackMs = safeClockMs(blackClockMs, game.baseMs);

  try {
    const committed = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new OnlineSyncConflictError('This match room no longer exists.');
      }

      const serverGame = docToOnlineGame(snap.data() as Record<string, unknown>);
      if (serverGame.status !== 'active') {
        throw new OnlineSyncConflictError('Match is no longer active — synced latest state.', serverGame);
      }

      const expectedActiveUid =
        serverGame.turn === 'w' ? serverGame.whiteUid : serverGame.blackUid;
      if (expectedActiveUid !== callerUid) {
        throw new OnlineSyncConflictError('Board updated by opponent — resyncing.', serverGame);
      }

      if (serverGame.ply !== expectedPly || serverGame.moves.length !== expectedPly) {
        throw new OnlineSyncConflictError('Board out of sync with server — resynced to latest move.', serverGame);
      }

      if (serverGame.ply >= 500) {
        throw new OnlineSyncConflictError('Maximum 500-ply move limit reached — agree to a draw.', serverGame);
      }

      const nextMoves = [...serverGame.moves, encodeMoveRecordToken(move)].slice(0, 500);
      const nextPly = serverGame.ply + 1;
      const nextStatus: OnlineGameStatus = result ? 'finished' : 'active';
      const nextWinner: OnlineChessGame['winner'] = result ? result.winner : '';
      const nextEndReason: OnlineChessGame['endReason'] = result ? result.reason : '';
      const nextEndHeadline = result ? result.headline.slice(0, 100) : '';
      const nextEndDetail = result ? result.detail.slice(0, 180) : '';

      tx.update(ref, {
        fen: nextFen.slice(0, 160),
        turn: nextTurn,
        ply: nextPly,
        moves: nextMoves,
        lastMoveSan: move.san.slice(0, 32),
        lastMoveLan: move.lan.slice(0, 20),
        lastMoveFrom: move.from.slice(0, 4),
        lastMoveTo: move.to.slice(0, 4),
        lastMoveColor: move.color,
        lastMoveIsCheck: move.isCheck,
        lastMoveIsCheckmate: move.isCheckmate,
        lastMoveIsCapture: move.isCapture,
        lastMoveIsCastle: move.isCastle,
        lastMoveIsPromotion: Boolean(move.isPromotion),
        whiteClockMs: safeWhiteMs,
        blackClockMs: safeBlackMs,
        drawOfferBy: '',
        status: nextStatus,
        winner: nextWinner,
        endReason: nextEndReason,
        endHeadline: nextEndHeadline,
        endDetail: nextEndDetail,
        updatedAt: serverTimestamp(),
      });

      return {
        ...serverGame,
        fen: nextFen.slice(0, 160),
        turn: nextTurn,
        ply: nextPly,
        moves: nextMoves,
        lastMoveSan: move.san.slice(0, 32),
        lastMoveLan: move.lan.slice(0, 20),
        lastMoveFrom: move.from.slice(0, 4),
        lastMoveTo: move.to.slice(0, 4),
        lastMoveColor: move.color,
        lastMoveIsCheck: move.isCheck,
        lastMoveIsCheckmate: move.isCheckmate,
        lastMoveIsCapture: move.isCapture,
        lastMoveIsCastle: move.isCastle,
        lastMoveIsPromotion: Boolean(move.isPromotion),
        whiteClockMs: safeWhiteMs,
        blackClockMs: safeBlackMs,
        drawOfferBy: '' as const,
        status: nextStatus,
        winner: nextWinner,
        endReason: nextEndReason,
        endHeadline: nextEndHeadline,
        endDetail: nextEndDetail,
        updatedAtMs: Date.now(),
      };
    });
    return committed;
  } catch (err) {
    if (err instanceof OnlineSyncConflictError) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function sendOnlineDrawOffer(
  gameId: string,
  color: '' | PlayerColor
): Promise<void> {
  const path = `chessGames/${gameId}`;
  const ref = doc(db, 'chessGames', gameId);
  const callerUid = auth.currentUser?.uid;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const serverGame = docToOnlineGame(snap.data() as Record<string, unknown>);
      if (serverGame.status !== 'active') return;
      if (callerUid && serverGame.whiteUid !== callerUid && serverGame.blackUid !== callerUid) {
        throw new OnlineSyncConflictError('Only match participants can offer or respond to a draw.', serverGame);
      }
      if (serverGame.drawOfferBy === color) return;
      tx.update(ref, {
        drawOfferBy: color,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof OnlineSyncConflictError) throw err;
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function finishOnlineGame(params: {
  gameId: string;
  winner: PlayerColor | 'draw';
  reason: 'resignation' | 'agreement' | 'timeout';
  headline: string;
  detail: string;
  whiteClockMs: number;
  blackClockMs: number;
  loserColor?: PlayerColor;
}): Promise<OnlineChessGame | null> {
  const path = `chessGames/${params.gameId}`;
  const ref = doc(db, 'chessGames', params.gameId);
  const safeWhiteMs = safeClockMs(params.whiteClockMs);
  const safeBlackMs = safeClockMs(params.blackClockMs);
  const callerUid = auth.currentUser?.uid;
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return null;
      const serverGame = docToOnlineGame(snap.data() as Record<string, unknown>);
      if (serverGame.status !== 'active') {
        return serverGame;
      }
      if (callerUid && serverGame.whiteUid !== callerUid && serverGame.blackUid !== callerUid) {
        throw new OnlineSyncConflictError('Only match participants can end this online match.', serverGame);
      }
      if (params.reason === 'timeout' && params.loserColor && serverGame.turn !== params.loserColor) {
        return serverGame;
      }
      const nextHeadline = params.headline.slice(0, 100);
      const nextDetail = params.detail.slice(0, 180);
      tx.update(ref, {
        status: 'finished',
        winner: params.winner,
        endReason: params.reason,
        endHeadline: nextHeadline,
        endDetail: nextDetail,
        drawOfferBy: '',
        whiteClockMs: safeWhiteMs,
        blackClockMs: safeBlackMs,
        updatedAt: serverTimestamp(),
      });
      return {
        ...serverGame,
        status: 'finished' as const,
        winner: params.winner,
        endReason: params.reason,
        endHeadline: nextHeadline,
        endDetail: nextDetail,
        drawOfferBy: '' as const,
        whiteClockMs: safeWhiteMs,
        blackClockMs: safeBlackMs,
        updatedAtMs: Date.now(),
      };
    });
  } catch (err) {
    if (err instanceof OnlineSyncConflictError) throw err;
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function getDeterministicRematchId(gameId: string): string {
  const cleaned = gameId.replace(/[^a-zA-Z0-9_-]/g, '');
  const base = cleaned.replace(/^rm_/i, '');
  return `RM_${base}`.slice(0, 32).toUpperCase();
}

export async function requestOrJoinRematch(
  previousGame: OnlineChessGame,
  user: User,
  nickname: string
): Promise<OnlineChessGame> {
  const rematchId = getDeterministicRematchId(previousGame.id);
  const existing = await fetchOnlineGameFromServer(rematchId);
  if (existing) {
    if (existing.status === 'open' && existing.hostUid !== user.uid) {
      return joinOnlineChallenge(rematchId, user, nickname);
    }
    return existing;
  }

  const prevColor: PlayerColor = previousGame.whiteUid === user.uid ? 'w' : 'b';
  const nextSide: PlayerColor = prevColor === 'w' ? 'b' : 'w';
  return createOnlineChallenge({
    user,
    nickname,
    visibility: 'link',
    sideChoice: nextSide,
    variant: previousGame.variant,
    crazyhouseSetup: previousGame.crazyhouseSetup,
    timeControlId: previousGame.timeControlId,
    customId: rematchId,
  });
}

export interface SnapshotMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

export function subscribeToOnlineGame(
  gameId: string,
  onData: (game: OnlineChessGame | null, meta: SnapshotMeta) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'chessGames', gameId),
    { includeMetadataChanges: true },
    (snap) => {
      const meta: SnapshotMeta = {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      };
      if (!snap.exists()) {
        onData(null, meta);
        return;
      }
      onData(docToOnlineGame(snap.data() as Record<string, unknown>), meta);
    },
    (error) => {
      console.warn(`Online room listener notice (${gameId}):`, error.message);
      if (onError) onError(error);
    }
  );
}

export function subscribeToOpenLobby(
  onData: (games: OnlineChessGame[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'chessGames'),
    where('visibility', '==', 'public'),
    where('status', '==', 'open'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => docToOnlineGame(d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      console.warn('Open lobby listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export function subscribeToMyOnlineGames(
  uid: string,
  onData: (games: OnlineChessGame[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  let hosted: OnlineChessGame[] = [];
  let joined: OnlineChessGame[] = [];

  const emit = () => {
    const map = new Map<string, OnlineChessGame>();
    for (const g of [...hosted, ...joined]) {
      map.set(g.id, g);
    }
    const merged = Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    onData(merged);
  };

  const unsubHost = onSnapshot(
    query(collection(db, 'chessGames'), where('hostUid', '==', uid), limit(12)),
    (snap) => {
      hosted = snap.docs.map((d) => docToOnlineGame(d.data() as Record<string, unknown>));
      emit();
    },
    (error) => {
      console.warn('My hosted games listener notice:', error.message);
      if (onError) onError(error);
    }
  );

  const unsubGuest = onSnapshot(
    query(collection(db, 'chessGames'), where('guestUid', '==', uid), limit(12)),
    (snap) => {
      joined = snap.docs.map((d) => docToOnlineGame(d.data() as Record<string, unknown>));
      emit();
    },
    (error) => {
      console.warn('My joined games listener notice:', error.message);
      if (onError) onError(error);
    }
  );

  return () => {
    unsubHost();
    unsubGuest();
  };
}

export interface OnlineChessChatMessage {
  id: string;
  gameId: string;
  senderUid: string;
  senderName: string;
  senderColor: PlayerColor;
  text: string;
  createdAtMs: number;
}

function generateChatMessageId(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `MSG_${ts}_${rnd}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
}

export function subscribeToOnlineChessChat(
  gameId: string,
  onData: (messages: OnlineChessChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'chessGames', gameId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs: OnlineChessChatMessage[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id ?? d.id),
          gameId: String(data.gameId ?? gameId),
          senderUid: String(data.senderUid ?? ''),
          senderName: String(data.senderName ?? 'Player'),
          senderColor: data.senderColor === 'b' ? 'b' : 'w',
          text: String(data.text ?? ''),
          createdAtMs: toTimestampMs(data.createdAt),
        };
      });
      onData(msgs);
    },
    (error) => {
      console.warn(`Online chat listener notice (${gameId}):`, error.message);
      if (onError) onError(error);
    }
  );
}

export async function sendOnlineChessChatMessage(params: {
  game: OnlineChessGame;
  user: User;
  nickname: string;
  text: string;
}): Promise<void> {
  const { game, user, nickname, text } = params;
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) {
    throw new Error('Authentication updated — please try sending again.');
  }
  const senderColor: PlayerColor | null =
    game.whiteUid === user.uid ? 'w' : game.blackUid === user.uid ? 'b' : null;
  if (!senderColor) {
    throw new Error('Only match participants can chat in this room.');
  }
  if (game.status === 'aborted') {
    throw new Error('Chat is closed because this room was aborted.');
  }
  const cleanText = maskBlockedText(text).slice(0, 240);
  if (!cleanText) {
    throw new Error('Enter a message first.');
  }
  const msgId = generateChatMessageId();
  const senderName = sanitizeNickname(nickname, user.displayName || 'Player').slice(0, 40);
  const path = `chessGames/${game.id}/messages/${msgId}`;
  try {
    const parentSnap = await getDoc(doc(db, 'chessGames', game.id));
    if (!parentSnap.exists()) {
      throw new Error('This room is no longer available.');
    }
    const fresh = docToOnlineGame(parentSnap.data() as Record<string, unknown>);
    if (fresh.status === 'aborted') {
      throw new Error('Chat is closed because this room was aborted.');
    }
    if (fresh.whiteUid !== user.uid && fresh.blackUid !== user.uid) {
      throw new Error('Only match participants can chat in this room.');
    }
    await setDoc(doc(db, 'chessGames', game.id, 'messages', msgId), {
      id: msgId,
      gameId: game.id,
      senderUid: user.uid,
      senderName,
      senderColor: fresh.whiteUid === user.uid ? 'w' : 'b',
      text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('no longer available') ||
        err.message.includes('Chat is closed') ||
        err.message.includes('Only match participants'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
