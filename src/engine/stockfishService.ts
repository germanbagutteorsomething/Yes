import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type {
  DroppablePiece,
  MatchAnalysisResult,
  MoveAnalysis,
  MoveClassification,
  MoveRecord,
  PositionEval,
  PromotionPiece,
  SideAccuracySummary,
  StockfishLevelConfig,
} from '../types/chess';
import { calculateEstimatedElo, explainMove } from '../utils/chessMoveExplainer';

export interface EngineBestMove {
  from: string;
  to: string;
  promotion?: PromotionPiece;
  dropPiece?: DroppablePiece;
}

export interface CandidateMove {
  uci: string;
  cp: number;
  mate: number | null;
  pv?: string[];
}

const PIECE_VAL: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

function scoreToCpEquivalent(evalObj: PositionEval): number {
  if (evalObj.mate !== null) {
    const sign = evalObj.mate > 0 ? 1 : -1;
    return sign * (10000 - Math.min(Math.abs(evalObj.mate), 99) * 10);
  }
  return evalObj.cp;
}

function secondBestToCpEquivalent(evalObj: PositionEval): number | null {
  if (evalObj.secondBestMate !== undefined && evalObj.secondBestMate !== null) {
    const sign = evalObj.secondBestMate > 0 ? 1 : -1;
    return sign * (10000 - Math.min(Math.abs(evalObj.secondBestMate), 99) * 10);
  }
  if (evalObj.secondBestCp !== undefined && evalObj.secondBestCp !== null) {
    return evalObj.secondBestCp;
  }
  return null;
}

function evalToWinPercent(evalObj: PositionEval, perspective: 'w' | 'b'): number {
  const sign = perspective === 'w' ? 1 : -1;
  if (evalObj.mate !== null) {
    const m = evalObj.mate * sign;
    if (m === 0) return evalObj.mate >= 0 ? (perspective === 'w' ? 100 : 0) : perspective === 'b' ? 100 : 0;
    return m > 0 ? Math.max(95, 100 - Math.abs(m) * 0.25) : Math.min(5, Math.abs(m) * 0.25);
  }
  const cp = Math.max(-1800, Math.min(1800, evalObj.cp * sign));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

function uciToSan(fen: string, uci: string): string {
  if (!uci || uci.length < 4) return '';
  try {
    const chess = new Chess(fen);
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const promo = uci.slice(4, 5) as PromotionPiece | '';
    const move = chess.move({
      from,
      to,
      promotion:
        promo === 'q' || promo === 'r' || promo === 'b' || promo === 'n' ? promo : undefined,
    });
    return move.san;
  } catch {
    return uci;
  }
}

function pvToSanLine(fen: string, pvUci?: string[], maxMoves = 5): string[] {
  if (!pvUci || pvUci.length === 0) return [];
  const result: string[] = [];
  try {
    const chess = new Chess(fen);
    for (const uci of pvUci.slice(0, maxMoves)) {
      if (!uci || uci.length < 4) break;
      const from = uci.slice(0, 2) as Square;
      const to = uci.slice(2, 4) as Square;
      const promo = uci.slice(4, 5) as PromotionPiece | '';
      const mv = chess.move({
        from,
        to,
        promotion:
          promo === 'q' || promo === 'r' || promo === 'b' || promo === 'n' ? promo : undefined,
      });
      result.push(mv.san);
    }
  } catch {
    // Stop cleanly if PV truncates or diverges
  }
  return result;
}

/**
 * Checks if playing `playedLan` from `fenBefore` offers a genuine tactical sacrifice
 * (either the moved piece can be captured for net material loss on its destination square,
 * or a valuable friendly piece is intentionally left hanging for tactical compensation).
 */
export function isTacticalSacrifice(fenBefore: string, playedLan: string): boolean {
  try {
    const before = new Chess(fenBefore);
    const moverColor = before.turn();
    const from = playedLan.slice(0, 2) as Square;
    const to = playedLan.slice(2, 4) as Square;
    const promo = playedLan.slice(4, 5) as PromotionPiece | '';

    const after = new Chess(fenBefore);
    const moveObj = after.move({
      from,
      to,
      promotion:
        promo === 'q' || promo === 'r' || promo === 'b' || promo === 'n' ? promo : undefined,
    });

    // Direct checkmate isn't a sacrifice puzzle unless it already occurred; usually just mate
    if (after.isCheckmate()) return false;

    const capturedVal = moveObj.captured ? PIECE_VAL[moveObj.captured] : 0;
    const movedVal = PIECE_VAL[moveObj.piece];
    const oppReplies = after.moves({ verbose: true });

    // Check 1: Did the moved piece land on a square where the opponent can capture it for a gain?
    const capturesOnDest = oppReplies.filter((r) => r.to === moveObj.to);
    if (capturesOnDest.length > 0 && movedVal >= 3) {
      // Find whether `moveObj.to` is defended by mover after opponent's cheapest capture
      let minOppRecaptureLoss = Infinity;
      for (const cap of capturesOnDest) {
        const sim = new Chess(after.fen());
        sim.move(cap);
        const moverRecaptures = sim
          .moves({ verbose: true })
          .filter((r) => r.to === moveObj.to);

        // Net material gained by mover if opponent captures on destination:
        // capturedVal - movedVal + (cheapest defender recapture if defended)
        const cheapestOppPiece = PIECE_VAL[cap.piece];
        const canDefend = moverRecaptures.length > 0;
        const netMoverDelta = canDefend
          ? capturedVal - movedVal + cheapestOppPiece
          : capturedVal - movedVal;

        if (netMoverDelta < minOppRecaptureLoss) {
          minOppRecaptureLoss = netMoverDelta;
        }
      }

      if (
        minOppRecaptureLoss <= -2 ||
        (capturedVal < movedVal && minOppRecaptureLoss <= -1)
      ) {
        return true;
      }
    }

    // Check 2: Did the mover leave another valuable non-pawn piece (>= 3) newly hanging?
    if (moveObj.piece !== 'k') {
      // Check what opponent's best capture was BEFORE this move
      let maxHangingBefore = 0;
      const beforeOppView = fenBefore.split(' ');
      if (beforeOppView.length >= 2) {
        beforeOppView[1] = moverColor === 'w' ? 'b' : 'w';
        beforeOppView[3] = '-';
        try {
          const oppBefore = new Chess(beforeOppView.join(' '));
          for (const r of oppBefore.moves({ verbose: true })) {
            if (r.captured && PIECE_VAL[r.captured] >= 3) {
              maxHangingBefore = Math.max(maxHangingBefore, PIECE_VAL[r.captured]);
            }
          }
        } catch {
          // Ignore invalid flipped turn FEN when king is in check
        }
      }

      for (const r of oppReplies) {
        if (r.to === moveObj.to || !r.captured) continue;
        const targetVal = PIECE_VAL[r.captured];
        if (targetVal < 3 || targetVal <= maxHangingBefore) continue;

        const sim = new Chess(after.fen());
        sim.move(r);
        const defended = sim.moves({ verbose: true }).some((rec) => rec.to === r.to);
        const netLoss = defended ? targetVal - PIECE_VAL[r.piece] : targetVal;
        if (netLoss - capturedVal >= 2) {
          return true;
        }
      }
    }

    return false;
  } catch {
    return false;
  }
}

function classifyMove(
  fenBefore: string,
  playedLan: string,
  bestLan: string,
  cpLoss: number,
  winProbLoss: number,
  evalBefore: PositionEval,
  evalAfter: PositionEval,
  moverColor: 'w' | 'b',
  isOpeningBookMove = false
): MoveClassification {
  if (isOpeningBookMove && winProbLoss <= 2.4 && cpLoss <= 36) {
    return 'book';
  }

  const moverSign = moverColor === 'w' ? 1 : -1;
  const beforeMover = scoreToCpEquivalent(evalBefore) * moverSign;
  const afterMover = scoreToCpEquivalent(evalAfter) * moverSign;

  const secondBestRaw = secondBestToCpEquivalent(evalBefore);
  const secondBestMover = secondBestRaw !== null ? secondBestRaw * moverSign : null;
  const secondBestGap =
    secondBestMover !== null ? Math.max(0, beforeMover - secondBestMover) : 0;

  const isTopChoice = playedLan === bestLan || (cpLoss <= 12 && winProbLoss <= 0.8);

  const isForcedMatingSacrifice =
    evalBefore.mate !== null &&
    evalBefore.mate * moverSign > 0 &&
    Math.abs(evalBefore.mate) >= 2 &&
    secondBestGap >= 45;

  // Brilliant (!!): Top move offering a genuine sacrifice in a non-trivial position
  if (
    isTopChoice &&
    (beforeMover < 650 || isForcedMatingSacrifice) &&
    afterMover >= -25 &&
    isTacticalSacrifice(fenBefore, playedLan) &&
    (secondBestGap >= 45 || afterMover >= beforeMover - 5)
  ) {
    return 'brilliant';
  }

  // Great (!): Critical only-move or decisive tactical swing
  if (
    isTopChoice &&
    beforeMover > -500 &&
    beforeMover < 650 &&
    secondBestGap >= 110
  ) {
    return 'great';
  }

  if (playedLan === bestLan) return 'best';

  const hadMate = evalBefore.mate !== null && evalBefore.mate * moverSign > 0;
  const keptMate = evalAfter.mate !== null && evalAfter.mate * moverSign > 0;
  const walkedIntoMate =
    evalAfter.mate !== null &&
    evalAfter.mate * moverSign < 0 &&
    !(evalBefore.mate !== null && evalBefore.mate * moverSign < 0);

  if (walkedIntoMate) return 'blunder';
  if (hadMate && !keptMate && winProbLoss > 6) return 'blunder';

  // Hybrid win-probability + centipawn classification (avoids false blunders in +8/+10 winning endgames)
  if (winProbLoss <= 0.7 && cpLoss <= 12) return 'best';
  if (winProbLoss <= 2.2 && cpLoss <= 35) return 'excellent';
  if (winProbLoss <= 5.2 && cpLoss <= 75) return 'good';
  if (winProbLoss <= 10.5) return 'inaccuracy';
  if (winProbLoss <= 21.0) return 'mistake';
  return 'blunder';
}

/**
 * Returns true if `playedLan` from `fenBefore` offers a rook sacrifice
 * (either moving a rook onto a square where it loses material, or leaving a friendly rook hanging).
 */
export function isRookSacrifice(fenBefore: string, playedLan: string): boolean {
  if (!fenBefore || !playedLan || playedLan.length < 4) return false;
  try {
    const from = playedLan.slice(0, 2) as Square;
    const to = playedLan.slice(2, 4) as Square;
    const promo = playedLan.slice(4, 5) as PromotionPiece | '';

    const after = new Chess(fenBefore);
    const moveObj = after.move({
      from,
      to,
      promotion:
        promo === 'q' || promo === 'r' || promo === 'b' || promo === 'n' ? promo : undefined,
    });

    if (after.isCheckmate()) return false;

    const capturedVal = moveObj.captured ? PIECE_VAL[moveObj.captured] : 0;
    const movedVal = PIECE_VAL[moveObj.piece];
    const oppReplies = after.moves({ verbose: true });

    // 1. Moved rook can be captured on destination for net material loss (including exchange sac)
    if (moveObj.piece === 'r' && capturedVal < 5) {
      const capturesOnDest = oppReplies.filter((r) => r.to === moveObj.to);
      for (const cap of capturesOnDest) {
        const sim = new Chess(after.fen());
        sim.move(cap);
        const moverRecaptures = sim
          .moves({ verbose: true })
          .filter((r) => r.to === moveObj.to);
        const canDefend = moverRecaptures.length > 0;
        const netMoverDelta = canDefend
          ? capturedVal - movedVal + PIECE_VAL[cap.piece]
          : capturedVal - movedVal;
        if (netMoverDelta <= -1) {
          return true;
        }
      }
    }

    // 2. Non-king move leaves a friendly rook hanging for net material gain >= 2
    if (moveObj.piece !== 'k') {
      for (const r of oppReplies) {
        if (r.to === moveObj.to || r.captured !== 'r') continue;
        const sim = new Chess(after.fen());
        sim.move(r);
        const defended = sim.moves({ verbose: true }).some((rec) => rec.to === r.to);
        const netLoss = defended ? 5 - PIECE_VAL[r.piece] : 5;
        if (netLoss - capturedVal >= 2) {
          return true;
        }
      }
    }

    return false;
  } catch {
    return false;
  }
}

export function checkMoveIsBrilliant(params: {
  fenBefore: string;
  playedLan: string;
  evalBefore: PositionEval;
  evalAfter: PositionEval;
  color: 'w' | 'b';
}): boolean {
  const { fenBefore, playedLan, evalBefore, evalAfter, color } = params;
  const moverSign = color === 'w' ? 1 : -1;
  const beforeMover = scoreToCpEquivalent(evalBefore) * moverSign;
  const afterMover = scoreToCpEquivalent(evalAfter) * moverSign;
  const cpLoss = Math.max(0, Math.round(beforeMover - afterMover));
  const wpBefore = evalToWinPercent(evalBefore, color);
  const wpAfter = evalToWinPercent(evalAfter, color);
  const winProbLoss = Math.max(0, wpBefore - wpAfter);

  return (
    classifyMove(
      fenBefore,
      playedLan,
      evalBefore.bestMove,
      cpLoss,
      winProbLoss,
      evalBefore,
      evalAfter,
      color,
      false
    ) === 'brilliant'
  );
}

export function evaluatePlayedMoveQuality(params: {
  fenBefore: string;
  playedLan: string;
  evalBefore: PositionEval;
  evalAfter: PositionEval;
  color: 'w' | 'b';
  isOpeningBookMove?: boolean;
}): {
  classification: MoveClassification;
  cpLoss: number;
  winProbLoss: number;
  bestLan: string;
  bestSan: string;
  pvSan: string[];
} {
  const {
    fenBefore,
    playedLan,
    evalBefore,
    evalAfter,
    color,
    isOpeningBookMove = false,
  } = params;
  const moverSign = color === 'w' ? 1 : -1;
  const beforeMover = scoreToCpEquivalent(evalBefore) * moverSign;
  const afterMover = scoreToCpEquivalent(evalAfter) * moverSign;
  const cpLoss = Math.max(0, Math.round(beforeMover - afterMover));
  const wpBefore = evalToWinPercent(evalBefore, color);
  const wpAfter = evalToWinPercent(evalAfter, color);
  const winProbLoss = Math.max(0, wpBefore - wpAfter);
  const bestLan = evalBefore.bestMove || playedLan;
  const bestSan = uciToSan(fenBefore, bestLan);
  const pvSan = pvToSanLine(fenBefore, evalBefore.pvUci, 5);
  const classification = classifyMove(
    fenBefore,
    playedLan,
    bestLan,
    cpLoss,
    winProbLoss,
    evalBefore,
    evalAfter,
    color,
    isOpeningBookMove
  );
  return {
    classification,
    cpLoss,
    winProbLoss,
    bestLan,
    bestSan,
    pvSan,
  };
}

function computeSideSummary(analyses: MoveAnalysis[]): SideAccuracySummary {
  const counts = {
    book: 0,
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };

  if (analyses.length === 0) {
    const eloInfo = calculateEstimatedElo(100, 0, 0, 0, 0, 0);
    return {
      accuracy: 100,
      acpl: 0,
      estimatedElo: eloInfo.elo,
      performanceTitle: eloInfo.title,
      ...counts,
    };
  }

  let totalCpl = 0;
  let totalMoveAcc = 0;
  for (const item of analyses) {
    counts[item.classification] += 1;
    totalCpl += Math.min(item.cpLoss, 500);
    const wpBefore = evalToWinPercent(item.evalBefore, item.color);
    const wpAfter = evalToWinPercent(item.evalAfter, item.color);
    const wpLoss = Math.max(0, wpBefore - wpAfter);
    const moveAcc = Math.min(
      100,
      Math.max(0, 103.1668 * Math.exp(-0.04354 * wpLoss) - 3.1669)
    );
    totalMoveAcc += moveAcc;
  }

  const acpl = Math.round(totalCpl / analyses.length);
  const accuracy = Math.max(
    0,
    Math.min(100, Math.round((totalMoveAcc / analyses.length) * 10) / 10)
  );

  const eloInfo = calculateEstimatedElo(
    accuracy,
    acpl,
    counts.blunder,
    counts.mistake,
    counts.brilliant,
    analyses.length
  );

  return {
    accuracy,
    acpl,
    estimatedElo: eloInfo.elo,
    performanceTitle: eloInfo.title,
    ...counts,
  };
}

interface SearchJobOptions {
  skillLevel: number;
  depth?: number;
  movetime: number;
  multiPv?: number;
  startFen?: string;
}

interface SearchResult {
  bestMove: string;
  cp: number;
  mate: number | null;
  candidates: CandidateMove[];
}

interface ActiveSearchHandle {
  id: number;
  aborted: boolean;
  abort: (reason?: string) => void;
  onBestMove: (uciMove: string) => void;
  onWorkerFatal: (err: Error) => void;
}

class StockfishEngineService {
  private worker: Worker | null = null;
  private workerBlobUrl: string | null = null;
  private readyPromise: Promise<void> | null = null;
  private isReady = false;
  private isSearching = false;
  private lastMultiPv: number | null = null;
  private lastSkillLevel: number | null = null;

  private searchQueueTail: Promise<void> = Promise.resolve();
  private nextSearchId = 0;
  private cancelAllBeforeId = 0;

  private activeSearch: ActiveSearchHandle | null = null;
  private drainWaiter: ((kind: 'bestmove' | 'readyok' | 'reset') => void) | null = null;

  private lastInfoScore: { cp: number; mate: number | null } = { cp: 0, mate: null };
  private multiPvMap: Map<number, CandidateMove> = new Map();

  private createWorker(): Worker {
    const baseHref =
      typeof document !== 'undefined' && document.baseURI
        ? document.baseURI
        : window.location.href;
    const workerUrl = new URL('./stockfish/stockfish-19-lite-single.js', baseHref).toString();
    return new Worker(workerUrl);
  }

  private resetWorkerState(): void {
    const active = this.activeSearch;
    this.activeSearch = null;
    if (active && !active.aborted) {
      active.onWorkerFatal(new Error('Stockfish worker reset'));
    }

    this.drainWaiter?.('reset');
    this.drainWaiter = null;

    this.isSearching = false;
    this.lastMultiPv = null;
    this.lastSkillLevel = null;

    if (this.worker) {
      try {
        this.worker.onmessage = null;
        this.worker.onerror = null;
        this.worker.onmessageerror = null;
        this.worker.terminate();
      } catch {
        // Ignore worker termination failures
      }
      this.worker = null;
    }

    if (this.workerBlobUrl) {
      URL.revokeObjectURL(this.workerBlobUrl);
      this.workerBlobUrl = null;
    }

    this.isReady = false;
    this.readyPromise = null;
  }

  private waitForWorkerDrain(worker: Worker): Promise<void> {
    if (this.worker !== worker) {
      return Promise.resolve();
    }

    const waitForLine = (
      expected: 'bestmove' | 'readyok',
      timeoutMs: number
    ): Promise<boolean> =>
      new Promise<boolean>((resolve) => {
        if (this.worker !== worker) {
          resolve(false);
          return;
        }
        const timer = window.setTimeout(() => {
          if (this.drainWaiter === handler) {
            this.drainWaiter = null;
          }
          resolve(false);
        }, timeoutMs);

        const handler = (kind: 'bestmove' | 'readyok' | 'reset') => {
          if (kind === 'reset') {
            window.clearTimeout(timer);
            if (this.drainWaiter === handler) {
              this.drainWaiter = null;
            }
            resolve(false);
            return;
          }
          if (kind !== expected) return;
          window.clearTimeout(timer);
          if (this.drainWaiter === handler) {
            this.drainWaiter = null;
          }
          resolve(true);
        };

        this.drainWaiter = handler;
      });

    return (async () => {
      if (this.isSearching) {
        try {
          worker.postMessage('stop');
        } catch {
          this.resetWorkerState();
          return;
        }
        const gotBestMove = await waitForLine('bestmove', 1200);
        if (!gotBestMove || this.worker !== worker) {
          this.resetWorkerState();
          return;
        }
      }

      // Send isready ONLY after bestmove has arrived so readyok cannot arrive before bestmove
      try {
        const readyWait = waitForLine('readyok', 800);
        worker.postMessage('isready');
        const gotReadyOk = await readyWait;
        if (!gotReadyOk && this.worker === worker) {
          this.resetWorkerState();
        }
      } catch {
        this.resetWorkerState();
      }
    })();
  }

  private init(): Promise<void> {
    if (this.isReady && this.worker) {
      return Promise.resolve();
    }
    if (this.readyPromise) {
      return this.readyPromise;
    }

    const readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = this.createWorker();
        this.worker = worker;
        this.lastMultiPv = null;
        this.lastSkillLevel = null;

        let uciOk = false;
        let settled = false;

        const timeout = window.setTimeout(() => {
          if (settled || this.worker !== worker) return;
          settled = true;
          this.resetWorkerState();
          reject(new Error('Stockfish engine timed out while initializing.'));
        }, 15000);

        worker.onmessage = (event: MessageEvent<unknown>) => {
          if (this.worker !== worker) return;
          const line = typeof event.data === 'string' ? event.data.trim() : '';
          if (!line) return;

          if (line === 'uciok' && !uciOk) {
            uciOk = true;
            worker.postMessage('isready');
            return;
          }

          if (line === 'readyok') {
            if (!this.isReady) {
              this.isReady = true;
              settled = true;
              window.clearTimeout(timeout);
              resolve();
              return;
            }
            this.drainWaiter?.('readyok');
            return;
          }

          if (this.drainWaiter) {
            if (line.startsWith('bestmove ')) {
              this.isSearching = false;
              this.drainWaiter('bestmove');
            }
            return;
          }

          if (line.startsWith('info ') && line.includes(' score ')) {
            const mateMatch = line.match(/\bscore mate (-?\d+)/);
            const cpMatch = line.match(/\bscore cp (-?\d+)/);
            const mpvMatch = line.match(/\bmultipv (\d+)/);
            const pvLineMatch = line.match(/\bpv\s+(.+)$/);
            const pvMoves = pvLineMatch
              ? pvLineMatch[1]
                  .trim()
                  .split(/\s+/)
                  .filter((tok) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(tok))
                  .slice(0, 6)
              : [];

            const cpVal = cpMatch ? parseInt(cpMatch[1], 10) : 0;
            const mateVal = mateMatch ? parseInt(mateMatch[1], 10) : null;
            const mpvIdx = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;

            if (mpvIdx === 1) {
              this.lastInfoScore = { cp: cpVal, mate: mateVal };
            }
            if (pvMoves.length > 0) {
              this.multiPvMap.set(mpvIdx, {
                uci: pvMoves[0],
                cp: cpVal,
                mate: mateVal,
                pv: pvMoves,
              });
            }
            return;
          }

          if (line.startsWith('bestmove ')) {
            this.isSearching = false;
            const parts = line.split(/\s+/);
            const uciMove = parts[1] ?? '';
            const current = this.activeSearch;
            if (current && !current.aborted) {
              current.onBestMove(uciMove);
            }
          }
        };

        const handleWorkerFailure = (msg: string) => {
          if (this.worker !== worker) return;
          window.clearTimeout(timeout);
          const error = new Error(msg);
          const wasInitPending = !settled;
          settled = true;
          const active = this.activeSearch;
          this.activeSearch = null;
          this.resetWorkerState();
          if (wasInitPending) {
            reject(error);
          }
          if (active && !active.aborted) {
            active.onWorkerFatal(error);
          }
        };

        worker.onerror = (err) => {
          handleWorkerFailure(err.message || 'Stockfish worker error');
        };

        worker.onmessageerror = () => {
          handleWorkerFailure('Stockfish worker message decoding error');
        };

        worker.postMessage('uci');
      } catch (err) {
        this.readyPromise = null;
        reject(err instanceof Error ? err : new Error('Failed to start Stockfish worker'));
      }
    });

    this.readyPromise = readyPromise;
    return readyPromise;
  }

  private async executeSingleSearchAttempt(
    jobId: number,
    lanHistory: string[],
    options: SearchJobOptions,
    signal?: AbortSignal
  ): Promise<SearchResult> {
    await new Promise<void>((resolve, reject) => {
      if (signal?.aborted || jobId <= this.cancelAllBeforeId) {
        reject(new Error('Search cancelled'));
        return;
      }
      let done = false;
      const onAbort = () => {
        if (done) return;
        done = true;
        reject(new Error('Search cancelled'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      this.init()
        .then(() => {
          signal?.removeEventListener('abort', onAbort);
          if (done) return;
          done = true;
          if (signal?.aborted || jobId <= this.cancelAllBeforeId) {
            reject(new Error('Search cancelled'));
          } else {
            resolve();
          }
        })
        .catch((err) => {
          signal?.removeEventListener('abort', onAbort);
          if (done) return;
          done = true;
          reject(err instanceof Error ? err : new Error('Failed to initialize Stockfish'));
        });
    });

    const worker = this.worker;
    if (!worker || !this.isReady) {
      throw new Error('Stockfish worker unavailable');
    }

    if (this.isSearching) {
      await this.waitForWorkerDrain(worker);
      if (signal?.aborted || jobId <= this.cancelAllBeforeId) {
        throw new Error('Search cancelled');
      }
      if (this.worker !== worker || !this.isReady) {
        throw new Error('Stockfish worker restarted');
      }
    }

    this.lastInfoScore = { cp: 0, mate: null };
    this.multiPvMap.clear();

    const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const basePosition =
      options.startFen && options.startFen !== INITIAL_FEN
        ? `position fen ${options.startFen}`
        : 'position startpos';

    let drainAfterAbortPromise: Promise<void> | null = null;

    try {
      const result = await new Promise<SearchResult>((resolve, reject) => {
        if (signal?.aborted || jobId <= this.cancelAllBeforeId) {
          reject(new Error('Search cancelled'));
          return;
        }

        let settled = false;
        let watchdogTimer: number | null = null;

        const cleanupTimersAndListeners = () => {
          if (watchdogTimer !== null) {
            window.clearTimeout(watchdogTimer);
            watchdogTimer = null;
          }
          signal?.removeEventListener('abort', onAbort);
          if (this.activeSearch === handle) {
            this.activeSearch = null;
          }
        };

        const abortSearch = (reason = 'Search cancelled') => {
          if (settled) return;
          settled = true;
          handle.aborted = true;
          cleanupTimersAndListeners();
          if (this.isSearching && this.worker === worker) {
            drainAfterAbortPromise = this.waitForWorkerDrain(worker);
          }
          reject(new Error(reason));
        };

        const onAbort = () => {
          abortSearch('Search cancelled');
        };

        const handle: ActiveSearchHandle = {
          id: jobId,
          aborted: false,
          abort: abortSearch,
          onBestMove: (uciMove: string) => {
            if (settled) return;
            settled = true;
            const capturedScore = { ...this.lastInfoScore };
            const candidates = Array.from(this.multiPvMap.entries())
              .sort((a, b) => a[0] - b[0])
              .map((entry) => entry[1]);
            cleanupTimersAndListeners();

            if (!uciMove || uciMove === '(none)') {
              reject(new Error('Stockfish returned no legal move.'));
              return;
            }

            resolve({
              bestMove: uciMove,
              cp: capturedScore.cp,
              mate: capturedScore.mate,
              candidates,
            });
          },
          onWorkerFatal: (err: Error) => {
            if (settled) return;
            settled = true;
            cleanupTimersAndListeners();
            reject(err);
          },
        };

        this.activeSearch = handle;
        signal?.addEventListener('abort', onAbort, { once: true });

        const watchdogMs = Math.max(5000, options.movetime * 4 + 3500);
        watchdogTimer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          handle.aborted = true;
          cleanupTimersAndListeners();
          if (this.worker === worker) {
            this.resetWorkerState();
          }
          reject(new Error('Stockfish search timed out.'));
        }, watchdogMs);

        try {
          const targetMultiPv = options.multiPv ?? 1;
          if (this.lastMultiPv !== targetMultiPv) {
            this.lastMultiPv = targetMultiPv;
            worker.postMessage(`setoption name MultiPV value ${targetMultiPv}`);
          }
          if (this.lastSkillLevel !== options.skillLevel) {
            this.lastSkillLevel = options.skillLevel;
            worker.postMessage(`setoption name Skill Level value ${options.skillLevel}`);
          }
          if (lanHistory.length > 0) {
            worker.postMessage(`${basePosition} moves ${lanHistory.join(' ')}`);
          } else {
            worker.postMessage(basePosition);
          }

          this.isSearching = true;
          const goCmd = options.depth
            ? `go depth ${options.depth} movetime ${options.movetime}`
            : `go movetime ${options.movetime}`;
          worker.postMessage(goCmd);
        } catch (err) {
          if (!settled) {
            settled = true;
            cleanupTimersAndListeners();
            this.resetWorkerState();
            reject(err instanceof Error ? err : new Error('Failed to post Stockfish command'));
          }
        }
      });

      return result;
    } finally {
      if (drainAfterAbortPromise) {
        await drainAfterAbortPromise;
      }
    }
  }

  private async executeSerializedSearch(
    jobId: number,
    lanHistory: string[],
    options: SearchJobOptions,
    signal?: AbortSignal
  ): Promise<SearchResult> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (signal?.aborted || jobId <= this.cancelAllBeforeId) {
        throw new Error('Search cancelled');
      }
      try {
        return await this.executeSingleSearchAttempt(jobId, lanHistory, options, signal);
      } catch (err) {
        if (signal?.aborted || jobId <= this.cancelAllBeforeId) {
          throw new Error('Search cancelled');
        }
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'Search cancelled' || msg === 'Stockfish returned no legal move.') {
          throw err;
        }
        if (attempt === 0) {
          this.resetWorkerState();
          continue;
        }
        throw err instanceof Error ? err : new Error('Stockfish search failed');
      }
    }
    throw new Error('Stockfish search failed');
  }

  private async runSearch(
    lanHistory: string[],
    options: SearchJobOptions,
    signal?: AbortSignal
  ): Promise<SearchResult> {
    const jobId = ++this.nextSearchId;
    if (signal?.aborted || jobId <= this.cancelAllBeforeId) {
      throw new Error('Search cancelled');
    }

    let releaseTurn!: () => void;
    const myTurnDone = new Promise<void>((resolve) => {
      releaseTurn = resolve;
    });

    const prevTail = this.searchQueueTail;
    this.searchQueueTail = myTurnDone;

    let turnAcquired = false;
    try {
      await new Promise<void>((resolve, reject) => {
        if (signal?.aborted || jobId <= this.cancelAllBeforeId) {
          reject(new Error('Search cancelled'));
          return;
        }
        let settled = false;
        const onAbort = () => {
          if (settled) return;
          settled = true;
          reject(new Error('Search cancelled'));
        };
        signal?.addEventListener('abort', onAbort, { once: true });

        prevTail
          .catch(() => {})
          .finally(() => {
            signal?.removeEventListener('abort', onAbort);
            if (settled) return;
            settled = true;
            if (signal?.aborted || jobId <= this.cancelAllBeforeId) {
              reject(new Error('Search cancelled'));
            } else {
              resolve();
            }
          });
      });

      turnAcquired = true;
      return await this.executeSerializedSearch(jobId, lanHistory, options, signal);
    } finally {
      if (turnAcquired) {
        releaseTurn();
      } else {
        void prevTail.catch(() => {}).finally(() => releaseTurn());
      }
    }
  }

  public async getBestMove(
    lanHistory: string[],
    levelConfig: Pick<StockfishLevelConfig, 'skillLevel' | 'depth' | 'movetime'>,
    signal?: AbortSignal,
    startFen?: string
  ): Promise<EngineBestMove> {
    const res = await this.runSearch(
      lanHistory,
      {
        skillLevel: levelConfig.skillLevel,
        depth: levelConfig.depth,
        movetime: levelConfig.movetime,
        multiPv: 1,
        startFen,
      },
      signal
    );

    return this.parseUciMove(res.bestMove);
  }

  public async getHintMove(
    lanHistory: string[],
    startFen?: string,
    signal?: AbortSignal
  ): Promise<EngineBestMove> {
    const res = await this.runSearch(
      lanHistory,
      {
        skillLevel: 20,
        depth: 12,
        movetime: 320,
        multiPv: 1,
        startFen,
      },
      signal
    );

    return this.parseUciMove(res.bestMove);
  }

  public async getTopCandidates(
    lanHistory: string[],
    options: {
      skillLevel: number;
      depth: number;
      movetime: number;
      multiPv?: number;
      startFen?: string;
    },
    signal?: AbortSignal
  ): Promise<CandidateMove[]> {
    const res = await this.runSearch(
      lanHistory,
      {
        skillLevel: options.skillLevel,
        depth: options.depth,
        movetime: options.movetime,
        multiPv: options.multiPv ?? 3,
        startFen: options.startFen,
      },
      signal
    );
    if (res.candidates.length > 0) {
      return res.candidates;
    }
    return [{ uci: res.bestMove, cp: res.cp, mate: res.mate }];
  }

  public parseUciMove(uci: string): EngineBestMove {
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promoChar = uci.slice(4, 5) as PromotionPiece | '';
    const promotion =
      promoChar === 'q' || promoChar === 'r' || promoChar === 'b' || promoChar === 'n'
        ? promoChar
        : undefined;
    return { from, to, promotion };
  }

  public async evaluatePosition(
    lanHistory: string[],
    sideToMove: 'w' | 'b',
    movetime = 140,
    signal?: AbortSignal,
    startFen?: string,
    depth = 13
  ): Promise<PositionEval> {
    const res = await this.runSearch(
      lanHistory,
      { skillLevel: 20, depth, movetime, multiPv: 2, startFen },
      signal
    );

    const sign = sideToMove === 'w' ? 1 : -1;
    const top = res.candidates[0];
    const second = res.candidates[1];

    return {
      cp: res.cp * sign,
      mate: res.mate !== null ? res.mate * sign : null,
      bestMove: res.bestMove,
      pvUci: top?.pv && top.pv.length > 0 ? top.pv : [res.bestMove],
      secondBestCp: second ? second.cp * sign : null,
      secondBestMate: second && second.mate !== null ? second.mate * sign : null,
    };
  }

  public async analyzeMatch(
    moves: MoveRecord[],
    onProgress: (completed: number, total: number) => void,
    signal?: AbortSignal,
    options?: { startFen?: string; bookPlies?: number }
  ): Promise<MatchAnalysisResult> {
    const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const startFen = options?.startFen || INITIAL_FEN;
    const bookPlies = options?.bookPlies ?? 0;
    const initialTurn: 'w' | 'b' = startFen.split(' ')[1] === 'b' ? 'b' : 'w';

    const totalPositions = moves.length + 1;
    const evals: PositionEval[] = [];

    for (let i = 0; i < totalPositions; i++) {
      if (signal?.aborted) throw new Error('Analysis cancelled');

      const lanSlice = moves.slice(0, i).map((m) => m.lan);
      const sideToMove: 'w' | 'b' =
        i === 0 ? initialTurn : moves[i - 1].color === 'w' ? 'b' : 'w';

      if (i > 0 && moves[i - 1].isCheckmate) {
        const winnerSign = moves[i - 1].color === 'w' ? 1 : -1;
        evals.push({
          cp: winnerSign * 10000,
          mate: winnerSign * 0,
          bestMove: '',
        });
      } else {
        try {
          const ev = await this.evaluatePosition(lanSlice, sideToMove, 150, signal, startFen, 14);
          evals.push(ev);
        } catch (err) {
          if (signal?.aborted) throw err;
          evals.push({ cp: 0, mate: null, bestMove: '' });
        }
      }

      onProgress(i + 1, totalPositions);
    }

    const moveAnalyses: MoveAnalysis[] = [];
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const fenBefore = i === 0 ? startFen : moves[i - 1].fen;
      const evalBefore = evals[i];
      const evalAfter = evals[i + 1];

      const moverSign = m.color === 'w' ? 1 : -1;
      const beforeMover = scoreToCpEquivalent(evalBefore) * moverSign;
      const afterMover = scoreToCpEquivalent(evalAfter) * moverSign;
      const cpLoss = Math.max(0, Math.round(beforeMover - afterMover));

      const wpBefore = evalToWinPercent(evalBefore, m.color);
      const wpAfter = evalToWinPercent(evalAfter, m.color);
      const winProbLoss = Math.max(0, wpBefore - wpAfter);

      const isBook = startFen === INITIAL_FEN && i < bookPlies;

      const classification = classifyMove(
        fenBefore,
        m.lan,
        evalBefore.bestMove,
        cpLoss,
        winProbLoss,
        evalBefore,
        evalAfter,
        m.color,
        isBook
      );

      const bestSan = uciToSan(fenBefore, evalBefore.bestMove);
      const pvSan = pvToSanLine(fenBefore, evalBefore.pvUci, 5);
      const expl = explainMove(
        fenBefore,
        m.lan,
        evalBefore.bestMove,
        bestSan,
        evalBefore,
        evalAfter,
        classification,
        m.color,
        evalAfter.bestMove,
        pvSan
      );

      moveAnalyses.push({
        ply: m.ply,
        san: m.san,
        color: m.color,
        to: m.to as Square,
        playedLan: m.lan,
        bestLan: evalBefore.bestMove,
        bestSan,
        pvSan,
        evalBefore,
        evalAfter,
        cpLoss,
        classification,
        tacticalTheme: expl.tacticalTheme,
        whatWentWrong: expl.whatWentWrong,
        whatWasBetter: expl.whatWasBetter,
        whyBetter: expl.whyBetter,
        explanation: expl.summary,
      });
    }

    const whiteMoves = moveAnalyses.filter((m) => m.color === 'w');
    const blackMoves = moveAnalyses.filter((m) => m.color === 'b');

    return {
      moves: moveAnalyses,
      white: computeSideSummary(whiteMoves),
      black: computeSideSummary(blackMoves),
      startEval: evals[0] ?? { cp: 15, mate: null, bestMove: 'e2e4' },
    };
  }

  public cancelPending() {
    this.cancelAllBeforeId = Math.max(this.cancelAllBeforeId, this.nextSearchId);
    const active = this.activeSearch;
    if (active && !active.aborted) {
      active.abort('Search cancelled');
    }
  }

  public terminate() {
    this.cancelAllBeforeId = Math.max(this.cancelAllBeforeId, this.nextSearchId);
    const active = this.activeSearch;
    this.activeSearch = null;
    if (active && !active.aborted) {
      active.abort('Search cancelled');
    }
    this.resetWorkerState();
  }
}

export const stockfishService = new StockfishEngineService();
