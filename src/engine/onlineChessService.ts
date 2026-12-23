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
import { Chess, type Square } from 'chess.js';
import {
  TIME_CONTROLS,
  type CrazyhouseSetupMode,
  type GameEndReason,
  type GameResult,
  type GameVariant,
  type MoveRecord,
  type PlayerColor,
  type PromotionPiece,
  type SideChoice,
  type TimeControlId,
} from '../types/chess';
import { buildAppInviteUrl } from '../utils/appUrl';
import { executeBombMoveOnChess } from '../utils/bombChess';
import { recordChessBugAbuseAttempt } from '../utils/chessAbuseMonitor';
import {
  computeCrazyhouseState,
  executeCrazyhouseDropOnChess,
  parseCrazyhouseDropNotation,
} from '../utils/crazyhouse';
import {
  evaluateVariantGameEnd,
  generateVariantStartFen,
  isVariantMoveLegal,
} from '../utils/variants';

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
  return buildAppInviteUrl('room', gameId);
}

function sanitizeTokenField(val: string, maxLen: number): string {
  return String(val ?? '').replace(/\|/g, '').trim().slice(0, maxLen);
}

export function encodeMoveRecordToken(m: MoveRecord): string {
  const flags = [
    m.isCheck ? '1' : '0',
    m.isCheckmate ? '1' : '0',
    m.isCapture ? '1' : '0',
    m.isCastle ? '1' : '0',
    m.isPromotion ? '1' : '0',
  ].join('');
  return [
    m.ply,
    sanitizeTokenField(m.san, 32),
    sanitizeTokenField(m.lan, 20),
    sanitizeTokenField(m.from, 4),
    sanitizeTokenField(m.to, 4),
    sanitizeTokenField(m.fen, 160),
    m.color === 'b' ? 'b' : 'w',
    flags,
  ].join('|');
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
export const NICKNAME_CHANGED_EVENT = 'sq8-nickname-changed';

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
      window.dispatchEvent(
        new CustomEvent(NICKNAME_CHANGED_EVENT, { detail: { nickname: safeName } })
      );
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
  if (localCustom) {
    return localCustom;
  }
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

const CLOCK_DRIFT_TOLERANCE_MS = 1500;
const TIMEOUT_GRACE_MS = 3500;

function getCallerColor(game: OnlineChessGame, uid: string | undefined): PlayerColor | null {
  if (!uid) return null;
  if (game.whiteUid === uid) return 'w';
  if (game.blackUid === uid) return 'b';
  return null;
}

function getPlayerNameForUid(game: OnlineChessGame, uid: string): string {
  if (game.hostUid === uid) return game.hostName;
  if (game.guestUid === uid) return game.guestName;
  return 'Player';
}

function validateAndComputeOnlineMove(
  serverGame: OnlineChessGame,
  move: MoveRecord,
  nextFen: string,
  nextTurn: PlayerColor,
  result: GameResult | null
): {
  ok: true;
  authoritativeFen: string;
  authoritativeTurn: PlayerColor;
  authoritativeMove: MoveRecord;
  authoritativeResult: GameResult | null;
} | {
  ok: false;
  code: 'illegal-move' | 'out-of-pocket-drop' | 'fake-result' | 'turn-skip-attempt';
  reason: string;
} {
  const expectedColor = serverGame.turn;
  const expectedOpp: PlayerColor = expectedColor === 'w' ? 'b' : 'w';
  if (move.color !== expectedColor || nextTurn !== expectedOpp || move.ply !== serverGame.ply + 1) {
    return {
      ok: false,
      code: 'turn-skip-attempt',
      reason: 'Move color, turn, or ply does not match server state.',
    };
  }

  const decodedHistory = serverGame.moves.map(decodeMoveRecordToken);
  const sim = new Chess();
  try {
    sim.load(serverGame.fen, { skipValidation: true });
  } catch {
    return {
      ok: false,
      code: 'illegal-move',
      reason: 'Server board position could not be loaded for validation.',
    };
  }

  let validatedMove: MoveRecord;

  if (serverGame.variant === 'crazyhouse') {
    const drop = parseCrazyhouseDropNotation(move.lan || move.san);
    if (drop) {
      const chState = computeCrazyhouseState(
        serverGame.startFen,
        decodedHistory,
        serverGame.crazyhouseSetup
      );
      if ((chState[expectedColor][drop.piece] ?? 0) <= 0) {
        return {
          ok: false,
          code: 'out-of-pocket-drop',
          reason: `Attempted Crazyhouse drop @${drop.piece}${drop.to} without piece in pocket.`,
        };
      }
      const dropped = executeCrazyhouseDropOnChess(sim, drop.piece, drop.to, chState[expectedOpp]);
      if (!dropped) {
        return {
          ok: false,
          code: 'illegal-move',
          reason: `Illegal Crazyhouse drop ${move.lan} rejected.`,
        };
      }
      validatedMove = {
        ply: serverGame.ply + 1,
        san: dropped.san,
        lan: dropped.lan,
        from: drop.to,
        to: drop.to,
        fen: dropped.fen,
        color: dropped.color,
        isCheck: dropped.isCheck,
        isCheckmate: dropped.isCheckmate,
        isCapture: false,
        isCastle: false,
        isPromotion: false,
      };
    } else {
      const from = move.from as Square;
      const to = move.to as Square;
      const promo = move.lan.length === 5 ? (move.lan[4] as PromotionPiece) : undefined;
      const legal = isVariantMoveLegal(sim, from, to, 'crazyhouse');
      if (legal.length === 0) {
        return {
          ok: false,
          code: 'illegal-move',
          reason: `Illegal Crazyhouse move ${move.lan} rejected.`,
        };
      }
      const executed = sim.move({ from, to, promotion: promo });
      validatedMove = {
        ply: serverGame.ply + 1,
        san: executed.san,
        lan: executed.lan,
        from: executed.from,
        to: executed.to,
        fen: sim.fen(),
        color: executed.color,
        isCheck: sim.isCheck(),
        isCheckmate: sim.isCheckmate(),
        isCapture: executed.isCapture(),
        isCastle: executed.isKingsideCastle() || executed.isQueensideCastle(),
        isPromotion: executed.isPromotion(),
      };
    }
  } else if (serverGame.variant === 'bomb') {
    const promo = move.lan.length === 5 ? (move.lan[4] as PromotionPiece) : undefined;
    const bombExec = executeBombMoveOnChess(sim, {
      from: move.from as Square,
      to: move.to as Square,
      promotion: promo,
    });
    if (!bombExec) {
      return {
        ok: false,
        code: 'illegal-move',
        reason: `Illegal Bomb Chess move ${move.lan} rejected.`,
      };
    }
    validatedMove = {
      ply: serverGame.ply + 1,
      san: bombExec.san,
      lan: bombExec.move.lan,
      from: bombExec.move.from,
      to: bombExec.move.to,
      fen: sim.fen(),
      color: bombExec.move.color,
      isCheck: bombExec.isCheck,
      isCheckmate: bombExec.isCheckmate,
      isCapture: bombExec.move.isCapture(),
      isCastle: bombExec.move.isKingsideCastle() || bombExec.move.isQueensideCastle(),
      isPromotion: bombExec.move.isPromotion(),
    };
  } else {
    const from = move.from as Square;
    const to = move.to as Square;
    const promo = move.lan.length === 5 ? (move.lan[4] as PromotionPiece) : undefined;
    const legal = isVariantMoveLegal(sim, from, to, serverGame.variant);
    if (legal.length === 0) {
      return {
        ok: false,
        code: 'illegal-move',
        reason: `Illegal move ${move.lan || move.san} rejected for ${serverGame.variant}.`,
      };
    }
    let executed;
    try {
      executed = sim.move({ from, to, promotion: promo });
    } catch {
      return {
        ok: false,
        code: 'illegal-move',
        reason: `Invalid move specification ${move.lan || move.san}.`,
      };
    }
    validatedMove = {
      ply: serverGame.ply + 1,
      san: executed.san,
      lan: executed.lan,
      from: executed.from,
      to: executed.to,
      fen: sim.fen(),
      color: executed.color,
      isCheck: sim.isCheck(),
      isCheckmate: sim.isCheckmate(),
      isCapture: executed.isCapture(),
      isCastle: executed.isKingsideCastle() || executed.isQueensideCastle(),
      isPromotion: executed.isPromotion(),
    };
  }

  const authoritativeFen = sim.fen().slice(0, 160);
  const authPlacement = authoritativeFen.split(' ')[0];
  const clientPlacement = nextFen.trim().split(' ')[0];
  if (clientPlacement !== authPlacement) {
    return {
      ok: false,
      code: 'illegal-move',
      reason: 'Submitted board FEN does not match legal move result.',
    };
  }

  const nextHistory = [...decodedHistory, validatedMove];
  const authoritativeResult = evaluateVariantGameEnd(
    sim,
    serverGame.variant,
    nextHistory,
    undefined,
    serverGame.startFen,
    serverGame.crazyhouseSetup
  );

  // Reject forged win/draw claims when authoritative evaluation disagrees
  if (result && (!authoritativeResult || result.winner !== authoritativeResult.winner)) {
    return {
      ok: false,
      code: 'fake-result',
      reason: `Forged end result (${result.winner}/${result.reason}) rejected.`,
    };
  }

  return {
    ok: true,
    authoritativeFen,
    authoritativeTurn: sim.turn(),
    authoritativeMove: validatedMove,
    authoritativeResult,
  };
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
        if (serverGame.whiteUid === callerUid || serverGame.blackUid === callerUid) {
          recordChessBugAbuseAttempt({
            code: 'turn-skip-attempt',
            reportedUid: callerUid,
            reportedName: getPlayerNameForUid(serverGame, callerUid),
            gameId: serverGame.id,
            detail: `Tried to move on ply ${expectedPly} while turn belongs to ${serverGame.turn}.`,
          });
        }
        throw new OnlineSyncConflictError('Board updated by opponent — resyncing.', serverGame);
      }

      if (serverGame.ply !== expectedPly || serverGame.moves.length !== expectedPly) {
        throw new OnlineSyncConflictError('Board out of sync with server — resynced to latest move.', serverGame);
      }

      if (serverGame.ply >= 500) {
        throw new OnlineSyncConflictError('Maximum 500-ply move limit reached — agree to a draw.', serverGame);
      }

      const validation = validateAndComputeOnlineMove(
        serverGame,
        move,
        nextFen,
        nextTurn,
        result
      );
      if (!validation.ok) {
        recordChessBugAbuseAttempt({
          code: validation.code,
          reportedUid: callerUid,
          reportedName: getPlayerNameForUid(serverGame, callerUid),
          gameId: serverGame.id,
          detail: validation.reason,
        });
        throw new OnlineSyncConflictError(`Move rejected: ${validation.reason}`, serverGame);
      }

      // Clamp & validate clock monotonicity against server timestamps
      let committedWhiteMs = safeWhiteMs;
      let committedBlackMs = safeBlackMs;
      if (serverGame.baseMs > 0) {
        const mover = serverGame.turn;
        const maxMoverMs = serverGame.perMove
          ? Math.min(3600000, serverGame.baseMs + CLOCK_DRIFT_TOLERANCE_MS)
          : Math.min(
              3600000,
              (mover === 'w' ? serverGame.whiteClockMs : serverGame.blackClockMs) +
                serverGame.incrementMs +
                CLOCK_DRIFT_TOLERANCE_MS
            );
        const maxOppMs =
          (mover === 'w' ? serverGame.blackClockMs : serverGame.whiteClockMs) +
          CLOCK_DRIFT_TOLERANCE_MS;

        const submittedMoverMs = mover === 'w' ? safeWhiteMs : safeBlackMs;
        const submittedOppMs = mover === 'w' ? safeBlackMs : safeWhiteMs;

        if (submittedMoverMs > maxMoverMs || submittedOppMs > maxOppMs) {
          recordChessBugAbuseAttempt({
            code: 'clock-inflation',
            reportedUid: callerUid,
            reportedName: getPlayerNameForUid(serverGame, callerUid),
            gameId: serverGame.id,
            detail: `Clock jump W:${serverGame.whiteClockMs}->${safeWhiteMs} B:${serverGame.blackClockMs}->${safeBlackMs}`,
          });
          committedWhiteMs = Math.min(safeWhiteMs, mover === 'w' ? maxMoverMs : maxOppMs);
          committedBlackMs = Math.min(safeBlackMs, mover === 'b' ? maxMoverMs : maxOppMs);
        }
        // Keep opponent's server clock authoritative when mover plays
        if (mover === 'w') {
          committedBlackMs = serverGame.blackClockMs;
          committedWhiteMs = Math.min(committedWhiteMs, serverGame.perMove ? serverGame.baseMs : serverGame.whiteClockMs + serverGame.incrementMs);
        } else {
          committedWhiteMs = serverGame.whiteClockMs;
          committedBlackMs = Math.min(committedBlackMs, serverGame.perMove ? serverGame.baseMs : serverGame.blackClockMs + serverGame.incrementMs);
        }
      }

      const authMove = validation.authoritativeMove;
      const authResult = validation.authoritativeResult;
      const nextMoves = [...serverGame.moves, encodeMoveRecordToken(authMove)].slice(0, 500);
      const nextPly = serverGame.ply + 1;
      const nextStatus: OnlineGameStatus = authResult ? 'finished' : 'active';
      const nextWinner: OnlineChessGame['winner'] = authResult ? authResult.winner : '';
      const nextEndReason: OnlineChessGame['endReason'] = authResult ? authResult.reason : '';
      const nextEndHeadline = authResult ? authResult.headline.slice(0, 100) : '';
      const nextEndDetail = authResult ? authResult.detail.slice(0, 180) : '';

      tx.update(ref, {
        fen: validation.authoritativeFen,
        turn: validation.authoritativeTurn,
        ply: nextPly,
        moves: nextMoves,
        lastMoveSan: authMove.san.slice(0, 32),
        lastMoveLan: authMove.lan.slice(0, 20),
        lastMoveFrom: authMove.from.slice(0, 4),
        lastMoveTo: authMove.to.slice(0, 4),
        lastMoveColor: authMove.color,
        lastMoveIsCheck: authMove.isCheck,
        lastMoveIsCheckmate: authMove.isCheckmate,
        lastMoveIsCapture: authMove.isCapture,
        lastMoveIsCastle: authMove.isCastle,
        lastMoveIsPromotion: Boolean(authMove.isPromotion),
        whiteClockMs: Math.max(0, Math.round(committedWhiteMs)),
        blackClockMs: Math.max(0, Math.round(committedBlackMs)),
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
        fen: validation.authoritativeFen,
        turn: validation.authoritativeTurn,
        ply: nextPly,
        moves: nextMoves,
        lastMoveSan: authMove.san.slice(0, 32),
        lastMoveLan: authMove.lan.slice(0, 20),
        lastMoveFrom: authMove.from.slice(0, 4),
        lastMoveTo: authMove.to.slice(0, 4),
        lastMoveColor: authMove.color,
        lastMoveIsCheck: authMove.isCheck,
        lastMoveIsCheckmate: authMove.isCheckmate,
        lastMoveIsCapture: authMove.isCapture,
        lastMoveIsCastle: authMove.isCastle,
        lastMoveIsPromotion: Boolean(authMove.isPromotion),
        whiteClockMs: Math.max(0, Math.round(committedWhiteMs)),
        blackClockMs: Math.max(0, Math.round(committedBlackMs)),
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
      const callerColor = getCallerColor(serverGame, callerUid);
      if (!callerColor) {
        throw new OnlineSyncConflictError('Only match participants can offer or respond to a draw.', serverGame);
      }
      if (color !== '' && color !== callerColor) {
        recordChessBugAbuseAttempt({
          code: 'unilateral-draw',
          reportedUid: callerUid,
          reportedName: callerUid ? getPlayerNameForUid(serverGame, callerUid) : 'Player',
          gameId: serverGame.id,
          detail: `Tried to send drawOfferBy=${color} as ${callerColor}.`,
        });
        throw new OnlineSyncConflictError('Invalid draw offer side.', serverGame);
      }
      if (color === callerColor) {
        recordChessBugAbuseAttempt({
          code: 'draw-offer-spam',
          reportedUid: callerUid,
          reportedName: callerUid ? getPlayerNameForUid(serverGame, callerUid) : 'Player',
          gameId: serverGame.id,
          detail: 'Repeated rapid draw offers.',
        });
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
  const callerUid = auth.currentUser?.uid;
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return null;
      const serverGame = docToOnlineGame(snap.data() as Record<string, unknown>);
      if (serverGame.status !== 'active') {
        return serverGame;
      }
      const callerColor = getCallerColor(serverGame, callerUid);
      if (!callerColor) {
        throw new OnlineSyncConflictError('Only match participants can end this online match.', serverGame);
      }
      const oppColor: PlayerColor = callerColor === 'w' ? 'b' : 'w';

      if (params.reason === 'resignation') {
        // Players may only resign their own side
        if (params.winner !== oppColor) {
          recordChessBugAbuseAttempt({
            code: 'forced-resign',
            reportedUid: callerUid,
            reportedName: callerUid ? getPlayerNameForUid(serverGame, callerUid) : 'Player',
            gameId: serverGame.id,
            detail: `Caller (${callerColor}) attempted resignation with winner=${params.winner}.`,
          });
          throw new OnlineSyncConflictError('You can only resign your own side.', serverGame);
        }
      } else if (params.reason === 'agreement') {
        if (params.winner !== 'draw' || serverGame.drawOfferBy !== oppColor) {
          recordChessBugAbuseAttempt({
            code: 'unilateral-draw',
            reportedUid: callerUid,
            reportedName: callerUid ? getPlayerNameForUid(serverGame, callerUid) : 'Player',
            gameId: serverGame.id,
            detail: `Caller (${callerColor}) tried draw agreement while drawOfferBy='${serverGame.drawOfferBy}'.`,
          });
          throw new OnlineSyncConflictError('No active draw offer from your opponent.', serverGame);
        }
      } else if (params.reason === 'timeout') {
        if (serverGame.baseMs <= 0 || serverGame.ply === 0) {
          recordChessBugAbuseAttempt({
            code: 'premature-timeout',
            reportedUid: callerUid,
            reportedName: callerUid ? getPlayerNameForUid(serverGame, callerUid) : 'Player',
            gameId: serverGame.id,
            detail: `Timeout claimed in untimed/unstarted game (baseMs=${serverGame.baseMs}, ply=${serverGame.ply}).`,
          });
          throw new OnlineSyncConflictError('Cannot claim timeout before the clock starts.', serverGame);
        }
        const loserColor = params.loserColor ?? serverGame.turn;
        if (serverGame.turn !== loserColor) {
          return serverGame;
        }
        const remainingMs =
          loserColor === 'w' ? serverGame.whiteClockMs : serverGame.blackClockMs;
        const elapsedMs = Math.max(0, Date.now() - serverGame.updatedAtMs);
        if (remainingMs - elapsedMs > TIMEOUT_GRACE_MS) {
          if (remainingMs - elapsedMs > 15_000) {
            recordChessBugAbuseAttempt({
              code: 'premature-timeout',
              reportedUid: callerUid,
              reportedName: callerUid ? getPlayerNameForUid(serverGame, callerUid) : 'Player',
              gameId: serverGame.id,
              detail: `Timeout claimed with ~${Math.round((remainingMs - elapsedMs) / 1000)}s remaining.`,
            });
          }
          throw new OnlineSyncConflictError('Opponent still has time remaining on the server clock.', serverGame);
        }
        const expectedTimeoutWinner: PlayerColor = loserColor === 'w' ? 'b' : 'w';
        if (params.winner !== expectedTimeoutWinner && params.winner !== 'draw') {
          recordChessBugAbuseAttempt({
            code: 'fake-result',
            reportedUid: callerUid,
            reportedName: callerUid ? getPlayerNameForUid(serverGame, callerUid) : 'Player',
            gameId: serverGame.id,
            detail: `Invalid timeout winner=${params.winner} for loser=${loserColor}.`,
          });
          throw new OnlineSyncConflictError('Invalid timeout result.', serverGame);
        }
      }

      const safeWhiteMs =
        params.reason === 'timeout' && (params.loserColor ?? serverGame.turn) === 'w'
          ? 0
          : safeClockMs(serverGame.whiteClockMs, serverGame.baseMs);
      const safeBlackMs =
        params.reason === 'timeout' && (params.loserColor ?? serverGame.turn) === 'b'
          ? 0
          : safeClockMs(serverGame.blackClockMs, serverGame.baseMs);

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
