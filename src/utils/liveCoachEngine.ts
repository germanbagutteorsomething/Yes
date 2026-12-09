import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { evaluatePlayedMoveQuality } from '../engine/stockfishService';
import type {
  CoachProfile,
  LiveCoachComment,
  MoveClassification,
  MoveRecord,
  PlayerColor,
  PositionEval,
} from '../types/chess';
import { explainMove } from './chessMoveExplainer';

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

function formatMoveLabel(ply: number, color: PlayerColor, san: string): string {
  const moveNum = Math.floor((ply - 1) / 2) + 1;
  return color === 'w' ? `${moveNum}. ${san}` : `${moveNum}... ${san}`;
}

function getHangingPlayerPieces(fen: string, targetColor: PlayerColor): { piece: string; square: Square }[] {
  const found: { piece: string; square: Square }[] = [];
  try {
    const board = new Chess(fen);
    if (board.turn() === targetColor) {
      // Flip turn carefully if valid just to inspect enemy captures
      const parts = fen.split(' ');
      parts[1] = targetColor === 'w' ? 'b' : 'w';
      parts[3] = '-';
      try {
        const flipped = new Chess(parts.join(' '));
        return getHangingPlayerPieces(flipped.fen(), targetColor);
      } catch {
        return found;
      }
    }

    const oppMoves = board.moves({ verbose: true });
    const seenSquares = new Set<string>();
    for (const mv of oppMoves) {
      if (!mv.captured || PIECE_VALUES[mv.captured] < 3) continue;
      if (seenSquares.has(mv.to)) continue;
      const sim = new Chess(fen);
      sim.move(mv);
      const recaptures = sim.moves({ verbose: true }).filter((r) => r.to === mv.to);
      if (recaptures.length === 0 || PIECE_VALUES[mv.piece] < PIECE_VALUES[mv.captured]) {
        seenSquares.add(mv.to);
        found.push({
          piece: PIECE_NAMES[mv.captured],
          square: mv.to,
        });
      }
    }
  } catch {
    // Ignore malformed variant FENs
  }
  return found;
}

function detectOpeningHabitNote(
  fenBefore: string,
  moveRecord: MoveRecord,
  movesHistory: MoveRecord[],
  classification: MoveClassification
): string | null {
  if (moveRecord.ply > 18) return null;
  if (classification === 'blunder' || classification === 'mistake') return null;

  try {
    const chessBefore = new Chess(fenBefore);
    const movedPiece = chessBefore.get(moveRecord.from as Square);
    if (!movedPiece) return null;

    // Early queen sortie before minor piece development
    if (
      movedPiece.type === 'q' &&
      moveRecord.ply <= 10 &&
      !moveRecord.isCapture &&
      !moveRecord.isCheck
    ) {
      return 'Tip: Bringing the queen out very early can cost time if your opponent develops knights and bishops with attacks against her.';
    }

    // Moving the same non-pawn piece twice before move 8 without capturing
    const priorMovesSamePiece = movesHistory
      .slice(0, -1)
      .filter((m) => m.color === moveRecord.color && m.to === moveRecord.from);
    if (
      priorMovesSamePiece.length >= 1 &&
      movedPiece.type !== 'p' &&
      movedPiece.type !== 'k' &&
      !moveRecord.isCapture &&
      !moveRecord.isCastle &&
      moveRecord.ply <= 14
    ) {
      return 'Principle check: Moving the same piece twice in the opening can slow down development—try bringing another knight or bishop into play.';
    }

    // Encourage castling if king is still uncastled around ply 12–18
    if (moveRecord.ply >= 12 && !moveRecord.isCastle) {
      const hasCastled = movesHistory.some(
        (m) => m.color === moveRecord.color && m.isCastle
      );
      if (!hasCastled) {
        const after = new Chess(moveRecord.fen);
        const canStillCastle = after
          .moves({ verbose: true })
          .some((m) => m.flags.includes('k') || m.flags.includes('q'));
        if (canStillCastle) {
          return 'King safety reminder: Castling is available right now—tuck your king away soon and connect your rooks.';
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function buildHumanMoveCoachComment(params: {
  coach: CoachProfile;
  fenBefore: string;
  fenAfter: string;
  moveRecord: MoveRecord;
  movesHistory: MoveRecord[];
  evalBefore: PositionEval;
  evalAfter: PositionEval;
  openingName?: string;
  isOpeningBookMove?: boolean;
}): LiveCoachComment {
  const {
    coach,
    fenBefore,
    fenAfter,
    moveRecord,
    movesHistory,
    evalBefore,
    evalAfter,
    openingName,
    isOpeningBookMove = false,
  } = params;

  const quality = evaluatePlayedMoveQuality({
    fenBefore,
    playedLan: moveRecord.lan,
    evalBefore,
    evalAfter,
    color: moveRecord.color,
    isOpeningBookMove,
  });

  const explainer = explainMove(
    fenBefore,
    moveRecord.lan,
    quality.bestLan,
    quality.bestSan,
    evalBefore,
    evalAfter,
    quality.classification,
    moveRecord.color,
    evalAfter.bestMove,
    quality.pvSan
  );

  const label = formatMoveLabel(moveRecord.ply, moveRecord.color, moveRecord.san);
  const habitNote = detectOpeningHabitNote(
    fenBefore,
    moveRecord,
    movesHistory,
    quality.classification
  );

  let headline = '';
  let body = '';

  switch (quality.classification) {
    case 'brilliant':
      headline = `${label} — Brilliant sacrifice!`;
      body = explainer.whyBetter || explainer.summary;
      break;
    case 'great':
      headline = `${label} — Great find!`;
      body = explainer.whyBetter || 'You spotted the critical forcing move in a sharp moment.';
      break;
    case 'book':
      headline = `${label} — Book theory`;
      body = openingName
        ? `Solid ${openingName} theory—keeps your pieces harmonized toward the center.`
        : explainer.whyBetter;
      break;
    case 'best':
      headline = `${label} — Best move`;
      body = explainer.whyBetter || explainer.summary;
      break;
    case 'excellent':
      headline = `${label} — Strong move`;
      body = explainer.whyBetter || explainer.summary;
      break;
    case 'good':
      headline = `${label} — Solid choice`;
      body =
        quality.bestSan && quality.bestSan !== moveRecord.san
          ? `Playable and solid. ${quality.bestSan} was slightly sharper: ${explainer.whyBetter}`
          : explainer.summary;
      break;
    case 'inaccuracy':
      headline = `${label}?! — Small inaccuracy`;
      body = `${explainer.whatWentWrong || 'Gives up a small edge.'} ${explainer.whyBetter}`;
      break;
    case 'mistake':
      headline = `${label}? — Mistake`;
      body = `${explainer.whatWentWrong || 'Misses a stronger continuation.'} ${explainer.whyBetter}`;
      break;
    case 'blunder':
      headline = `${label}?? — Watch out!`;
      body = `${explainer.whatWentWrong || 'Allows a major tactical swing.'} ${explainer.whyBetter}`;
      break;
  }

  if (habitNote && (quality.classification === 'good' || quality.classification === 'best' || quality.classification === 'excellent')) {
    body = `${body} ${habitNote}`;
  }

  // Coach Maya softens overly dense evaluation jargon for beginners
  if (coach.id === 'maya' && quality.classification === 'inaccuracy' && quality.bestSan) {
    body = `${explainer.whatWentWrong || 'A bit passive.'} Next time look at ${quality.bestSan} to keep your pieces active.`;
  }

  return {
    id: `coach-h-${moveRecord.ply}-${Date.now()}`,
    ply: moveRecord.ply,
    speaker: 'coach-review',
    moverColor: moveRecord.color,
    san: moveRecord.san,
    fenBefore,
    fenAfter,
    classification: quality.classification,
    headline,
    body,
    bestSan: quality.bestSan !== moveRecord.san ? quality.bestSan : undefined,
    bestLan: quality.bestLan !== moveRecord.lan ? quality.bestLan : undefined,
    whyBetter: explainer.whyBetter,
    tacticalTheme: explainer.tacticalTheme,
    cpLoss: quality.cpLoss,
  };
}

export function buildCoachReplyComment(params: {
  coach: CoachProfile;
  fenBefore: string;
  fenAfter: string;
  moveRecord: MoveRecord;
  humanColor: PlayerColor;
}): LiveCoachComment | null {
  const { coach, fenBefore, fenAfter, moveRecord, humanColor } = params;
  const label = formatMoveLabel(moveRecord.ply, moveRecord.color, moveRecord.san);

  try {
    const after = new Chess(fenAfter);
    if (after.isCheckmate()) {
      return {
        id: `coach-m-${moveRecord.ply}-${Date.now()}`,
        ply: moveRecord.ply,
        speaker: 'coach-move',
        moverColor: moveRecord.color,
        san: moveRecord.san,
        fenBefore,
        fenAfter,
        headline: `${label} — Checkmate`,
        body: 'That seals the king in. Hit "Retry From Here" on an earlier turn to see how to defend!',
      };
    }

    // Inspect hanging player pieces that Coach's move just attacked
    const threatenedPieces = getHangingPlayerPieces(fenAfter, humanColor);

    if (moveRecord.isCheck) {
      return {
        id: `coach-m-${moveRecord.ply}-${Date.now()}`,
        ply: moveRecord.ply,
        speaker: 'coach-move',
        moverColor: moveRecord.color,
        san: moveRecord.san,
        fenBefore,
        fenAfter,
        headline: `${label} — Check!`,
        body: 'Handle the check carefully—check whether you can block while developing or step your king to safety.',
      };
    }

    if (threatenedPieces.length >= 2) {
      return {
        id: `coach-m-${moveRecord.ply}-${Date.now()}`,
        ply: moveRecord.ply,
        speaker: 'coach-move',
        moverColor: moveRecord.color,
        san: moveRecord.san,
        fenBefore,
        fenAfter,
        headline: `${label} — Double threat!`,
        body: `Careful—both your ${threatenedPieces[0].piece} on ${threatenedPieces[0].square} and ${threatenedPieces[1].piece} on ${threatenedPieces[1].square} are under pressure.`,
      };
    }

    if (threatenedPieces.length === 1) {
      const target = threatenedPieces[0];
      return {
        id: `coach-m-${moveRecord.ply}-${Date.now()}`,
        ply: moveRecord.ply,
        speaker: 'coach-move',
        moverColor: moveRecord.color,
        san: moveRecord.san,
        fenBefore,
        fenAfter,
        headline: `${label} — Threat on ${target.square}`,
        body: `Watch out: my move targets your ${target.piece} on ${target.square}. Defend it, move it, or create a stronger counter-threat.`,
      };
    }

    if (moveRecord.isCastle) {
      return {
        id: `coach-m-${moveRecord.ply}-${Date.now()}`,
        ply: moveRecord.ply,
        speaker: 'coach-move',
        moverColor: moveRecord.color,
        san: moveRecord.san,
        fenBefore,
        fenAfter,
        headline: `${label} — Castled to safety`,
        body: 'My king is tucked away and my rook joins the fight. Focus on central control and activating your pieces.',
      };
    }

    if (coach.id === 'elena' && moveRecord.ply >= 20) {
      return null; // Master coach keeps quiet on routine moves so feed stays focused
    }
    if (moveRecord.ply > 12 && !moveRecord.isCapture) {
      return null;
    }

    const pieceName = (() => {
      try {
        const before = new Chess(fenBefore);
        const p = before.get(moveRecord.from as Square);
        return p ? PIECE_NAMES[p.type] : 'piece';
      } catch {
        return 'piece';
      }
    })();

    return {
      id: `coach-m-${moveRecord.ply}-${Date.now()}`,
      ply: moveRecord.ply,
      speaker: 'coach-move',
      moverColor: moveRecord.color,
      san: moveRecord.san,
      fenBefore,
      fenAfter,
      headline: `${label} — ${coach.name}'s reply`,
      body: moveRecord.isCapture
        ? `I captured on ${moveRecord.to} to simplify the position. Look for active recaptures or intermediate threats!`
        : `Developing my ${pieceName} toward ${moveRecord.to} to contest key squares. Keep building your coordination.`,
    };
  } catch {
    return null;
  }
}

export function buildCoachPositionPlanTip(params: {
  coach: CoachProfile;
  fen: string;
  humanColor: PlayerColor;
  evalResult: PositionEval;
  movesCount: number;
}): LiveCoachComment {
  const { coach, fen, humanColor, evalResult, movesCount } = params;
  const bestLan = evalResult.bestMove || '';
  let bestSan = bestLan;
  let whyPlan = 'Look for active piece placement and king safety.';

  try {
    const chess = new Chess(fen);
    if (bestLan.length >= 4) {
      const mv = chess.move({
        from: bestLan.slice(0, 2) as Square,
        to: bestLan.slice(2, 4) as Square,
        promotion: (bestLan[4] as 'q' | 'r' | 'b' | 'n' | undefined) || undefined,
      });
      bestSan = mv.san;

      if (chess.isCheck()) {
        whyPlan = `${bestSan} delivers a forcing check that keeps the initiative.`;
      } else if (mv.captured) {
        whyPlan = `${bestSan} wins material on ${mv.to}.`;
      } else if (mv.isKingsideCastle() || mv.isQueensideCastle()) {
        whyPlan = `${bestSan} gets your king to safety and brings your rook into play.`;
      } else {
        whyPlan = `Try advancing your plan around ${bestSan} to improve piece harmony and control key squares.`;
      }
    }
  } catch {
    // ignore
  }

  return {
    id: `coach-tip-${movesCount}-${Date.now()}`,
    ply: movesCount,
    speaker: 'coach-tip',
    moverColor: humanColor,
    san: bestSan,
    fenBefore: fen,
    fenAfter: fen,
    headline: `${coach.name}’s Position Plan: ${bestSan || 'Evaluate threats'}`,
    body: whyPlan,
    bestLan: bestLan.length >= 4 ? bestLan : undefined,
    bestSan,
  };
}
