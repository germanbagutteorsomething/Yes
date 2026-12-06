import { Chess, type Square } from 'chess.js';
import type { MoveClassification, PositionEval } from '../types/chess';

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const CENTER_SQUARES = new Set<Square>(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set<Square>(['c4', 'd4', 'e4', 'f4', 'c5', 'd5', 'e5', 'f5']);

export interface MoveExplanation {
  tacticalTheme: string;
  whatWentWrong?: string;
  whatWasBetter: string;
  whyBetter: string;
  summary: string;
}

export interface EstimatedEloResult {
  elo: number;
  title: string;
  tierColor: string;
  badgeBg: string;
}

/**
 * Computes a calibrated performance rating (Estimated Elo) for a side in a completed game.
 */
export function calculateEstimatedElo(
  accuracy: number,
  acpl: number,
  blunders: number,
  mistakes: number,
  brilliants: number,
  totalMoves: number
): EstimatedEloResult {
  if (totalMoves === 0) {
    return {
      elo: 1200,
      title: 'Even Play',
      tierColor: 'text-stone-500',
      badgeBg: 'bg-stone-500/10 text-stone-700 dark:text-stone-300',
    };
  }

  // Base Elo derived from accuracy (smooth sigmoid-like exponential mapping)
  // Accuracy 100 -> ~2750, 90 -> ~2250, 80 -> ~1800, 70 -> ~1450, 55 -> ~1000, 35 -> ~600
  const normAcc = Math.max(0, Math.min(100, accuracy));
  let baseElo = 350 + Math.pow(normAcc / 100, 1.95) * 2380;

  // ACPL penalty: 0-25 has minimal penalty, higher ACPL pulls rating down
  const acplPenalty = Math.min(300, acpl) * 2.2;
  baseElo -= acplPenalty;

  // Blunder penalty weighted by move count
  const blunderRate = blunders / Math.max(totalMoves, 5);
  const blunderPenalty = blunderRate * 750;
  baseElo -= blunderPenalty;

  // Mistake penalty
  const mistakeRate = mistakes / Math.max(totalMoves, 5);
  const mistakePenalty = mistakeRate * 280;
  baseElo -= mistakePenalty;

  // Brilliant bonus
  baseElo += Math.min(120, brilliants * 45);

  const finalElo = Math.round(Math.max(300, Math.min(2850, baseElo)));

  if (finalElo >= 2500) {
    return {
      elo: finalElo,
      title: 'Grandmaster Level',
      tierColor: 'text-amber-500 dark:text-amber-400',
      badgeBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    };
  }
  if (finalElo >= 2200) {
    return {
      elo: finalElo,
      title: 'Master Level',
      tierColor: 'text-purple-600 dark:text-purple-400',
      badgeBg: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
    };
  }
  if (finalElo >= 1900) {
    return {
      elo: finalElo,
      title: 'Expert Level',
      tierColor: 'text-indigo-600 dark:text-indigo-400',
      badgeBg: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    };
  }
  if (finalElo >= 1600) {
    return {
      elo: finalElo,
      title: 'Strong Club',
      tierColor: 'text-blue-600 dark:text-blue-400',
      badgeBg: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
    };
  }
  if (finalElo >= 1300) {
    return {
      elo: finalElo,
      title: 'Intermediate',
      tierColor: 'text-emerald-600 dark:text-emerald-400',
      badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    };
  }
  if (finalElo >= 950) {
    return {
      elo: finalElo,
      title: 'Developing Club',
      tierColor: 'text-teal-600 dark:text-teal-400',
      badgeBg: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
    };
  }
  if (finalElo >= 650) {
    return {
      elo: finalElo,
      title: 'Casual Player',
      tierColor: 'text-stone-600 dark:text-stone-400',
      badgeBg: 'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30',
    };
  }
  return {
    elo: finalElo,
    title: 'Novice',
    tierColor: 'text-stone-500 dark:text-stone-400',
    badgeBg: 'bg-stone-400/15 text-stone-600 dark:text-stone-400 border-stone-400/30',
  };
}

function detectForkAfterMove(
  chessAfterMove: Chess,
  landingSquare: Square,
  moverColor: 'w' | 'b'
): string[] {
  try {
    const movedPiece = chessAfterMove.get(landingSquare);
    if (!movedPiece || movedPiece.color !== moverColor) return [];
    const oppColor = moverColor === 'w' ? 'b' : 'w';
    const fenParts = chessAfterMove.fen().split(' ');
    fenParts[1] = moverColor;
    fenParts[3] = '-';
    const probe = new Chess(fenParts.join(' '));
    const attacks = probe
      .moves({ verbose: true })
      .filter((m) => m.from === landingSquare && m.captured);
    const highValueTargets: string[] = [];
    for (const att of attacks) {
      const targetPiece = chessAfterMove.get(att.to);
      if (targetPiece && targetPiece.color === oppColor) {
        const val = PIECE_VALUES[targetPiece.type] ?? 0;
        if (val >= 3 || targetPiece.type === 'k') {
          highValueTargets.push(
            targetPiece.type === 'k'
              ? 'king'
              : `${PIECE_NAMES[targetPiece.type]} on ${att.to}`
          );
        }
      }
    }
    return highValueTargets;
  } catch {
    return [];
  }
}

/**
 * Analyzes the board position before and after a move to generate concrete,
 * human-readable explanations of:
 * 1. What went wrong with the played move (including the opponent's strongest refutation).
 * 2. What would have been better (best engine move & continuation).
 * 3. Why the best move is superior (forks, hanging pieces, mate threats, promotion, king safety, center).
 */
export function explainMove(
  fenBefore: string,
  playedLan: string,
  bestLan: string,
  bestSan: string,
  evalBefore: PositionEval,
  evalAfter: PositionEval,
  classification: MoveClassification,
  moverColor: 'w' | 'b',
  opponentBestReplyUci?: string,
  pvSan?: string[]
): MoveExplanation {
  const moverSign = moverColor === 'w' ? 1 : -1;
  const isTopChoice = playedLan === bestLan || classification === 'best';
  const lineSuffix =
    pvSan && pvSan.length >= 2 ? ` Key continuation: ${pvSan.slice(0, 4).join(' ')}.` : '';

  try {
    const gameBefore = new Chess(fenBefore);
    const fromSquare = playedLan.slice(0, 2) as Square;
    const toSquare = playedLan.slice(2, 4) as Square;
    const promoChar = playedLan.slice(4, 5);

    const movedPieceObj = gameBefore.get(fromSquare);
    const movedPieceType = movedPieceObj?.type ?? 'p';
    const movedPieceName = PIECE_NAMES[movedPieceType] || 'piece';

    // Simulate played move
    const gameAfterPlayed = new Chess(fenBefore);
    let playedMoveObj;
    try {
      playedMoveObj = gameAfterPlayed.move({
        from: fromSquare,
        to: toSquare,
        promotion: (promoChar as 'q' | 'r' | 'b' | 'n') || undefined,
      });
    } catch {
      playedMoveObj = null;
    }

    // Simulate opponent's best refutation after the played move (if known)
    let oppReplyObj: ReturnType<Chess['move']> | null = null;
    if (opponentBestReplyUci && opponentBestReplyUci.length >= 4 && playedMoveObj) {
      try {
        const simReply = new Chess(gameAfterPlayed.fen());
        oppReplyObj = simReply.move({
          from: opponentBestReplyUci.slice(0, 2) as Square,
          to: opponentBestReplyUci.slice(2, 4) as Square,
          promotion: (opponentBestReplyUci.slice(4, 5) as 'q' | 'r' | 'b' | 'n') || undefined,
        });
      } catch {
        oppReplyObj = null;
      }
    }

    // Simulate best move
    const bestFrom = bestLan.slice(0, 2) as Square;
    const bestTo = bestLan.slice(2, 4) as Square;
    const bestPromo = bestLan.slice(4, 5);

    const bestPieceObj = gameBefore.get(bestFrom);
    const bestPieceType = bestPieceObj?.type ?? 'p';
    const bestPieceName = PIECE_NAMES[bestPieceType] || 'piece';

    const gameAfterBest = new Chess(fenBefore);
    let bestMoveObj;
    try {
      bestMoveObj = gameAfterBest.move({
        from: bestFrom,
        to: bestTo,
        promotion: (bestPromo as 'q' | 'r' | 'b' | 'n') || undefined,
      });
    } catch {
      bestMoveObj = null;
    }

    const playedForkTargets = playedMoveObj
      ? detectForkAfterMove(gameAfterPlayed, toSquare, moverColor)
      : [];
    const bestForkTargets = bestMoveObj
      ? detectForkAfterMove(gameAfterBest, bestTo, moverColor)
      : [];

    // 1. Brilliant Move
    if (classification === 'brilliant') {
      return {
        tacticalTheme: 'Tactical Sacrifice',
        whatWasBetter: `Your move ${playedMoveObj?.san || playedLan} was brilliant!`,
        whyBetter: `A sharp sacrifice of the ${movedPieceName} that shatters the opponent's defensive coordination and forces decisive compensation.${lineSuffix}`,
        summary: `Brilliant sacrifice of the ${movedPieceName} creating unstoppable tactical threats.`,
      };
    }

    // 2. Great Move
    if (classification === 'great') {
      return {
        tacticalTheme: 'Critical Find',
        whatWasBetter: `Precision find with ${playedMoveObj?.san || playedLan}!`,
        whyBetter: `The only critical move that preserves your advantage under pressure. Other alternatives surrendered control, while this keeps full command.${lineSuffix}`,
        summary: `Crucial only-move that seizes control and keeps the initiative.`,
      };
    }

    // 3. Opening Book Move
    if (classification === 'book') {
      return {
        tacticalTheme: 'Opening Theory',
        whatWasBetter: `${playedMoveObj?.san || playedLan} follows established opening theory.`,
        whyBetter: `Sound grandmaster preparation that develops your ${movedPieceName} harmoniously and contests key central squares.`,
        summary: `Adheres to established master-level opening principles.`,
      };
    }

    // 4. Best or Excellent Move
    if (isTopChoice || classification === 'excellent') {
      let positiveTheme = 'Piece Harmony';
      let positiveWhy = `Accurately coordinates your ${movedPieceName} to maximize board influence while keeping your structure completely sound.`;

      if (playedMoveObj?.san.includes('#')) {
        positiveTheme = 'Checkmate';
        positiveWhy = `Delivers a lethal checkmate to the enemy king, ending the game on the spot!`;
      } else if (playedForkTargets.length >= 2) {
        positiveTheme = 'Double Attack / Fork';
        positiveWhy = `Cleverly attacks both the ${playedForkTargets[0]} and ${playedForkTargets[1]} simultaneously!`;
      } else if (playedMoveObj?.promotion) {
        positiveTheme = 'Pawn Promotion';
        positiveWhy = `Promotes your passed pawn into a decisive major piece on ${toSquare}.`;
      } else if (playedMoveObj?.captured) {
        positiveTheme = 'Material Capture';
        const capturedName = PIECE_NAMES[playedMoveObj.captured] || 'piece';
        positiveWhy = `Cleanly captures the enemy ${capturedName} on ${toSquare} while maintaining defensive stability.`;
      } else if (playedMoveObj?.san.includes('+')) {
        positiveTheme = 'Forcing Check';
        positiveWhy = `Checks the enemy king with tempo, disrupting coordination and seizing the initiative.`;
      } else if (CENTER_SQUARES.has(toSquare) || EXTENDED_CENTER.has(toSquare)) {
        positiveTheme = 'Center Control';
        positiveWhy = `Claims key central space on ${toSquare}, restricting opponent piece activity.`;
      } else if (playedMoveObj?.flags.includes('k') || playedMoveObj?.flags.includes('q')) {
        positiveTheme = 'King Safety';
        positiveWhy = `Tucks your king safely away while bringing your rook into play.`;
      }

      return {
        tacticalTheme: positiveTheme,
        whatWasBetter: `Playing ${playedMoveObj?.san || playedLan} was top engine choice.`,
        whyBetter: positiveWhy,
        summary: `Optimal move preserving maximum positional advantage and pressure.`,
      };
    }

    if (classification === 'good') {
      return {
        tacticalTheme: 'Solid Play',
        whatWasBetter: `Slightly stronger was ${bestSan} (${bestPieceName} to ${bestTo}).`,
        whyBetter: `${bestSan} applies a bit more active pressure.${lineSuffix}`,
        summary: `Solid choice, though ${bestSan} offered a slightly sharper edge.`,
      };
    }

    // 5. Blunders, Mistakes, and Inaccuracies
    let tacticalTheme = 'Positional Concession';
    let whatWentWrong = '';
    let whyBetter = '';

    const walkedIntoMate =
      evalAfter.mate !== null &&
      evalAfter.mate * moverSign < 0 &&
      !(evalBefore.mate !== null && evalBefore.mate * moverSign < 0);

    const missedForcedMate =
      evalBefore.mate !== null &&
      evalBefore.mate * moverSign > 0 &&
      !(evalAfter.mate !== null && evalAfter.mate * moverSign > 0);

    if (walkedIntoMate) {
      const mateCount = Math.abs(evalAfter.mate!);
      tacticalTheme = 'Walked into Checkmate';
      whatWentWrong = `Compromises your king's shelter and allows a forced checkmate in ${mateCount} move${mateCount === 1 ? '' : 's'}${oppReplyObj ? ` starting with ${oppReplyObj.san}` : ''}.`;
      whyBetter = `${bestSan} kept your defensive perimeter intact and prevented the mating net.${lineSuffix}`;
    } else if (missedForcedMate) {
      tacticalTheme = 'Missed Checkmate';
      whatWentWrong = `Overlooked a forced checkmate sequence that won immediately.`;
      whyBetter = `${bestSan} initiated a forced mating attack against the exposed enemy king.${lineSuffix}`;
    } else {
      let movedPieceHanging = false;
      let pieceHangingName = '';
      let hangingSquare = toSquare;

      if (playedMoveObj) {
        const oppReplies = gameAfterPlayed.moves({ verbose: true });
        const directCapture = oppReplies.find((r) => r.to === toSquare);
        if (directCapture) {
          const capValue = PIECE_VALUES[directCapture.piece];
          const movedValue = PIECE_VALUES[movedPieceType];
          if (movedValue > capValue || (movedValue === capValue && movedValue >= 3)) {
            const sim = new Chess(gameAfterPlayed.fen());
            sim.move(directCapture);
            const recaptures = sim.moves({ verbose: true }).filter((r) => r.to === toSquare);
            if (recaptures.length === 0) {
              movedPieceHanging = true;
              pieceHangingName = movedPieceName;
              hangingSquare = toSquare;
            }
          }
        }

        if (!movedPieceHanging) {
          for (const oppMove of oppReplies) {
            if (oppMove.captured && PIECE_VALUES[oppMove.captured] >= 3 && oppMove.to !== toSquare) {
              const sim = new Chess(gameAfterPlayed.fen());
              sim.move(oppMove);
              const recaps = sim.moves({ verbose: true }).filter((r) => r.to === oppMove.to);
              if (recaps.length === 0) {
                movedPieceHanging = true;
                pieceHangingName = PIECE_NAMES[oppMove.captured] || 'piece';
                hangingSquare = oppMove.to;
                break;
              }
            }
          }
        }
      }

      const bestCaptures = bestMoveObj?.captured;
      const bestDeliversCheck = bestMoveObj?.san.includes('+');
      const bestIsCastle = bestMoveObj?.flags.includes('k') || bestMoveObj?.flags.includes('q');
      const bestIsPromo = Boolean(bestMoveObj?.promotion);

      if (movedPieceHanging) {
        tacticalTheme = 'Hanging Piece';
        whatWentWrong = `Leaves your ${pieceHangingName} on ${hangingSquare} undefended${oppReplyObj ? `, allowing ${oppReplyObj.san}` : ''}.`;
        if (bestCaptures) {
          const capName = PIECE_NAMES[bestCaptures] || 'piece';
          whyBetter = `${bestSan} wins the enemy ${capName} on ${bestTo} instead of dropping material.${lineSuffix}`;
        } else {
          whyBetter = `${bestSan} keeps your pieces protected and maintains structural balance.${lineSuffix}`;
        }
      } else if (bestForkTargets.length >= 2) {
        tacticalTheme = 'Missed Fork';
        whatWentWrong = `Missed a clean double attack that would have won material.`;
        whyBetter = `${bestSan} simultaneously threatens the ${bestForkTargets[0]} and ${bestForkTargets[1]}.${lineSuffix}`;
      } else if (bestIsPromo) {
        tacticalTheme = 'Missed Promotion';
        whatWentWrong = `Delayed promoting your passed pawn when the promotion square was available.`;
        whyBetter = `${bestSan} promotes immediately and converts your pawn into decisive force.${lineSuffix}`;
      } else if (bestCaptures) {
        tacticalTheme = 'Missed Material';
        const capName = PIECE_NAMES[bestCaptures] || 'piece';
        whatWentWrong = `Overlooked winning the enemy ${capName} on ${bestTo}.`;
        whyBetter = `${bestSan} captures the loose ${capName} on ${bestTo}, securing a decisive edge.${lineSuffix}`;
      } else if (oppReplyObj?.captured) {
        tacticalTheme = 'Tactical Refutation';
        const capName = PIECE_NAMES[oppReplyObj.captured] || 'piece';
        whatWentWrong = `Allows your opponent to play ${oppReplyObj.san}, winning your ${capName} on ${oppReplyObj.to}.`;
        whyBetter = `${bestSan} neutralizes that tactic and keeps your pieces coordinated.${lineSuffix}`;
      } else if (oppReplyObj?.san.includes('+')) {
        tacticalTheme = 'Exposed to Counter-Check';
        whatWentWrong = `Allows the forcing reply ${oppReplyObj.san}, surrendering the initiative.`;
        whyBetter = `${bestSan} seals the checking lines and maintains control.${lineSuffix}`;
      } else if (bestDeliversCheck) {
        tacticalTheme = 'Missed Forcing Check';
        whatWentWrong = `Relinquishes attacking momentum and lets the opponent consolidate.`;
        whyBetter = `${bestSan} delivers check with tempo and keeps the enemy king under fire.${lineSuffix}`;
      } else if (bestIsCastle) {
        tacticalTheme = 'King Safety';
        whatWentWrong = `Leaves your king exposed in the center while delaying rook activation.`;
        whyBetter = `${bestSan} castles safely and brings your rook toward the open files.${lineSuffix}`;
      } else if (CENTER_SQUARES.has(bestTo) && !CENTER_SQUARES.has(toSquare)) {
        tacticalTheme = 'Loss of Center Control';
        whatWentWrong = `Concedes key central squares, letting the opponent dictate the middlegame.`;
        whyBetter = `${bestSan} anchors your ${bestPieceName} on ${bestTo} with strong central pressure.${lineSuffix}`;
      } else if (movedPieceType === 'k') {
        tacticalTheme = 'King Exposure';
        whatWentWrong = `Stepping out with the king exposes it to attacking lines and forfeits shelter.`;
        whyBetter = `${bestSan} keeps your king protected while improving piece activity.${lineSuffix}`;
      } else {
        tacticalTheme = classification === 'blunder' ? 'Tactical Oversight' : 'Positional Inaccuracy';
        whatWentWrong = oppReplyObj
          ? `Weakens coordination and invites ${oppReplyObj.san} with strong counterplay.`
          : `A passive choice that weakens piece coordination and hands over the initiative.`;
        whyBetter = `${bestSan} (${bestPieceName} to ${bestTo}) activates your forces and maintains tighter control.${lineSuffix}`;
      }
    }

    return {
      tacticalTheme,
      whatWentWrong,
      whatWasBetter: `Best was ${bestSan} (${bestPieceName} to ${bestTo})`,
      whyBetter,
      summary: whatWentWrong
        ? `${tacticalTheme}: ${whatWentWrong}`
        : `Better was ${bestSan}: ${whyBetter}`,
    };
  } catch {
    return {
      tacticalTheme: classification === 'blunder' ? 'Blunder' : 'Inaccuracy',
      whatWentWrong: classification === 'blunder' ? 'Major tactical concession.' : undefined,
      whatWasBetter: `Best was ${bestSan || bestLan}`,
      whyBetter: `Stockfish found ${bestSan || bestLan} offers stronger piece activity and safety.${lineSuffix}`,
      summary: `Best move was ${bestSan || bestLan}.`,
    };
  }
}
