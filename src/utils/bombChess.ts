import { Chess, type Move, type Square } from 'chess.js';
import type { MoveRecord, PlayerColor, PromotionPiece } from '../types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export function squareCoords(sq: Square): { f: number; r: number } {
  return {
    f: FILES.indexOf(sq[0] as (typeof FILES)[number]),
    r: RANKS.indexOf(sq[1] as (typeof RANKS)[number]),
  };
}

export function isAdjacentOrSameSquare(a: Square, b: Square): boolean {
  const ca = squareCoords(a);
  const cb = squareCoords(b);
  return Math.abs(ca.f - cb.f) <= 1 && Math.abs(ca.r - cb.r) <= 1;
}

export function getBombExplosionSquares(center: Square): Square[] {
  const { f, r } = squareCoords(center);
  if (f < 0 || r < 0) return [center];
  const out: Square[] = [];
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      const nf = f + df;
      const nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        out.push(`${FILES[nf]}${RANKS[nr]}` as Square);
      }
    }
  }
  return out;
}

export function findKingSquareSafe(chess: Chess, color: PlayerColor): Square | null {
  const board = chess.board();
  for (const row of board) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return null;
}

export function hasBothKings(chess: Chess): boolean {
  return findKingSquareSafe(chess, 'w') !== null && findKingSquareSafe(chess, 'b') !== null;
}

export function safeIsCheck(chess: Chess): boolean {
  if (!hasBothKings(chess)) return false;
  try {
    return chess.isCheck();
  } catch {
    return false;
  }
}

function sanitizeFenCastling(chess: Chess): string {
  const fen = chess.fen();
  const parts = fen.split(' ');
  const currentCastling = parts[2] || '-';
  if (currentCastling === '-') return fen;

  const e1 = chess.get('e1');
  const h1 = chess.get('h1');
  const a1 = chess.get('a1');
  const e8 = chess.get('e8');
  const h8 = chess.get('h8');
  const a8 = chess.get('a8');

  let next = '';
  if (currentCastling.includes('K') && e1?.type === 'k' && e1.color === 'w' && h1?.type === 'r' && h1.color === 'w') {
    next += 'K';
  }
  if (currentCastling.includes('Q') && e1?.type === 'k' && e1.color === 'w' && a1?.type === 'r' && a1.color === 'w') {
    next += 'Q';
  }
  if (currentCastling.includes('k') && e8?.type === 'k' && e8.color === 'b' && h8?.type === 'r' && h8.color === 'b') {
    next += 'k';
  }
  if (currentCastling.includes('q') && e8?.type === 'k' && e8.color === 'b' && a8?.type === 'r' && a8.color === 'b') {
    next += 'q';
  }

  parts[2] = next || '-';
  return parts.join(' ');
}

function applyExplosionAfterMove(
  chess: Chess,
  to: Square
): {
  explodedSquares: Square[];
  blastedWhiteKing: boolean;
  blastedBlackKing: boolean;
} {
  const blastSquares = getBombExplosionSquares(to);
  const explodedSquares: Square[] = [];
  let blastedWhiteKing = false;
  let blastedBlackKing = false;

  // Always destroy the capturing piece on `to` (and anything on `to`)
  const onCenter = chess.get(to);
  if (onCenter) {
    if (onCenter.type === 'k') {
      if (onCenter.color === 'w') blastedWhiteKing = true;
      else blastedBlackKing = true;
    }
    chess.remove(to);
    explodedSquares.push(to);
  }

  // Destroy all surrounding non-pawn pieces within 3x3 blast radius
  for (const sq of blastSquares) {
    if (sq === to) continue;
    const target = chess.get(sq);
    if (!target || target.type === 'p') continue;
    if (target.type === 'k') {
      if (target.color === 'w') blastedWhiteKing = true;
      else blastedBlackKing = true;
    }
    chess.remove(sq);
    explodedSquares.push(sq);
  }

  const repairedFen = sanitizeFenCastling(chess);
  if (repairedFen !== chess.fen()) {
    chess.load(repairedFen, { skipValidation: true });
  }

  return {
    explodedSquares,
    blastedWhiteKing,
    blastedBlackKing,
  };
}

/**
 * Computes legal moves in Bomb Chess (Atomic):
 * - Non-captures work as standard moves.
 * - Kings may never capture (a capturing King explodes itself).
 * - Captures whose 3x3 blast hits the mover's own King are illegal.
 * - Captures whose blast exposes the mover's own King to check are illegal,
 *   unless the blast simultaneously destroys the opposing King.
 */
export function getBombLegalMoves(chess: Chess, square?: Square): Move[] {
  if (!hasBothKings(chess)) return [];

  const mover = chess.turn();
  const opp: PlayerColor = mover === 'w' ? 'b' : 'w';
  const ownKing = findKingSquareSafe(chess, mover);
  const oppKing = findKingSquareSafe(chess, opp);

  let baseMoves: Move[];
  try {
    baseMoves = square
      ? chess.moves({ square, verbose: true })
      : chess.moves({ verbose: true });
  } catch {
    return [];
  }

  const baseFen = chess.fen();

  return baseMoves.filter((m) => {
    if (!m.isCapture()) return true;
    if (m.piece === 'k') return false;
    if (ownKing && isAdjacentOrSameSquare(m.to, ownKing)) return false;
    if (oppKing && isAdjacentOrSameSquare(m.to, oppKing)) return true;
    if (!ownKing) return true;

    // Verify own King isn't left in check after the 3x3 blast removes pieces
    const sim = new Chess();
    try {
      sim.load(baseFen, { skipValidation: true });
      sim.move({ from: m.from, to: m.to, promotion: m.promotion });
      applyExplosionAfterMove(sim, m.to);
      const survivingOwnKing = findKingSquareSafe(sim, mover);
      if (!survivingOwnKing) return false;
      return !sim.isAttacked(survivingOwnKing, opp);
    } catch {
      return false;
    }
  });
}

export interface BombMoveExecutionResult {
  move: Move;
  san: string;
  explodedSquares: Square[];
  blastedWhiteKing: boolean;
  blastedBlackKing: boolean;
  isCheck: boolean;
  isCheckmate: boolean;
}

/**
 * Executes a validated Bomb Chess move in place on `chess`, applying 3x3 explosion
 * cleanup and accurate post-blast check/checkmate flags.
 */
export function executeBombMoveOnChess(
  chess: Chess,
  moveSpec: { from: Square; to: Square; promotion?: PromotionPiece }
): BombMoveExecutionResult | null {
  const legal = getBombLegalMoves(chess, moveSpec.from).filter(
    (m) =>
      m.to === moveSpec.to &&
      (moveSpec.promotion ? m.promotion === moveSpec.promotion : true)
  );
  if (legal.length === 0) return null;

  const chosenSpec = moveSpec.promotion
    ? moveSpec
    : legal[0].promotion
      ? { ...moveSpec, promotion: legal[0].promotion as PromotionPiece }
      : moveSpec;

  const move = chess.move(chosenSpec);
  let explodedSquares: Square[] = [];
  let blastedWhiteKing = false;
  let blastedBlackKing = false;

  if (move.isCapture()) {
    const blast = applyExplosionAfterMove(chess, move.to);
    explodedSquares = blast.explodedSquares;
    blastedWhiteKing = blast.blastedWhiteKing;
    blastedBlackKing = blast.blastedBlackKing;
  }

  const bothKingsAlive = hasBothKings(chess);
  const isCheck = bothKingsAlive ? safeIsCheck(chess) : false;
  const isCheckmate = bothKingsAlive && isCheck && getBombLegalMoves(chess).length === 0;

  const baseSan = move.san.replace(/[+#]+$/g, '');
  const san = `${baseSan}${isCheckmate ? '#' : isCheck ? '+' : ''}`;

  return {
    move,
    san,
    explodedSquares,
    blastedWhiteKing,
    blastedBlackKing,
    isCheck,
    isCheckmate,
  };
}

export function replayBombChess(startFen: string, moves: MoveRecord[]): Chess {
  const chess = new Chess();
  try {
    chess.load(startFen, { skipValidation: true });
  } catch {
    chess.reset();
  }

  for (const m of moves) {
    const promo =
      m.lan && m.lan.length === 5
        ? (m.lan[4] as PromotionPiece)
        : undefined;
    const res = executeBombMoveOnChess(chess, {
      from: m.from as Square,
      to: m.to as Square,
      promotion: promo,
    });
    if (!res) {
      try {
        chess.load(m.fen, { skipValidation: true });
      } catch {
        break;
      }
    }
  }

  return chess;
}
