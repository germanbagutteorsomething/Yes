import type { PieceSymbol } from 'chess.js';

export interface MatePatternLesson {
  id: string;
  title: string;
  patternName: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  fen: string;
  solution: string[];
  description: string;
  recognitionCue: string;
}

export interface VisionDrill {
  id: string;
  kind: 'hanging' | 'fork';
  title: string;
  fen: string;
  prompt: string;
  targetSquare: string;
  highlightPiece?: { type: PieceSymbol; color: 'w' | 'b' };
  explanation: string;
}

export interface PrincipleLesson {
  id: string;
  category: 'Opening' | 'Middlegame' | 'King Safety' | 'Endgame';
  title: string;
  principle: string;
  fen: string;
  acceptedMoves: string[];
  bestSan: string;
  prompt: string;
  explanation: string;
}

export const MATE_PATTERN_LESSONS: MatePatternLesson[] = [
  {
    id: 'learn-mate-back-rank',
    title: 'Back-Rank Corridor',
    patternName: 'Back-Rank Mate',
    difficulty: 'Easy',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solution: ['d1d8'],
    description:
      'Black’s unmoved pawns form a wall on f7, g7, and h7, trapping the king along the 8th rank.',
    recognitionCue: 'Spot a castled king with no escape square ("luft") and strike the 8th rank.',
  },
  {
    id: 'learn-mate-arabian',
    title: 'Rook & Knight Corner Net',
    patternName: 'Arabian Mate',
    difficulty: 'Easy',
    fen: '7k/8/5N2/8/8/8/7R/6K1 w - - 0 1',
    solution: ['h2h7'],
    description:
      'A knight two squares diagonally from the cornered king guards the mating rook while cutting off g8.',
    recognitionCue: 'Knight on f6 + cornered king on h8 = check whether Rh7 is checkmate.',
  },
  {
    id: 'learn-mate-epaulette',
    title: 'Trapped Between Twin Rooks',
    patternName: 'Epaulette Mate',
    difficulty: 'Easy',
    fen: '3rkr2/8/8/8/8/8/4Q1PP/6K1 w - - 0 1',
    solution: ['e2e6'],
    description:
      'Black’s own rooks stand like shoulder pads on d8 and f8, leaving the king zero sideways escape squares.',
    recognitionCue: 'When two enemy pieces flank their king, a central queen check along the file mates.',
  },
  {
    id: 'learn-mate-opera',
    title: 'Bishop-Guarded Back Rank',
    patternName: 'Opera Mate',
    difficulty: 'Medium',
    fen: '3rk3/5ppp/8/6B1/8/8/5PPP/3R2K1 w - - 0 1',
    solution: ['d1d8'],
    description:
      'Paul Morphy’s signature checkmate: a rook lands on d8 protected diagonally by the bishop on g5.',
    recognitionCue: 'A bishop eyeing d8 makes Rd8 checkmate even if the king stands on e8.',
  },
  {
    id: 'learn-mate-anastasia',
    title: 'Edge File Sacrifice',
    patternName: "Anastasia's Mate",
    difficulty: 'Medium',
    fen: '5bk1/4N1pp/8/8/8/5R1Q/6PP/6K1 w - - 0 1',
    solution: ['h3h7', 'g8h7', 'f3h3'],
    description:
      'White’s knight on e7 already covers g8 and g6, so sacrificing the queen on h7 clears the h-file for the rook.',
    recognitionCue: 'Knight on e7 facing a pawn on g7? Look for an h7 queen sacrifice followed by Rh-file mate.',
  },
  {
    id: 'learn-mate-bodens',
    title: 'Criss-Crossing Bishops',
    patternName: "Boden's Mate",
    difficulty: 'Medium',
    fen: '2kr4/pp1n1ppp/2p5/8/5B2/2Q5/PP2BPPP/6K1 w - - 0 1',
    solution: ['c3c6', 'b7c6', 'e2a6'],
    description:
      'Shatter the queenside shelter with Qxc6+, then let your dark- and light-squared bishops slice diagonally across the king.',
    recognitionCue: 'Opposite-side castled king behind b7/c6? Sacrifice the queen on c6 to clear the bishop diagonal.',
  },
  {
    id: 'learn-mate-smothered',
    title: 'Suffocation Legacy',
    patternName: 'Smothered Mate',
    difficulty: 'Hard',
    fen: 'r4rk1/5Npp/8/3Q4/8/8/6PP/6K1 w - - 0 1',
    solution: ['f7h6', 'g8h8', 'd5g8', 'f8g8', 'h6f7'],
    description:
      'A classic 3-move sequence: double check forces the king to the corner, Qg8+ forces Rxg8, and Nf7# suffocates the king.',
    recognitionCue: 'Queen + Knight eyeing f7/h6 against a boxed corner king? Check the Qg8+ sacrifice.',
  },
  {
    id: 'learn-mate-blind-swine',
    title: 'Twin Rooks on the Seventh',
    patternName: 'Blind Swine Mate',
    difficulty: 'Medium',
    fen: '5rk1/1RR3pp/8/8/8/8/6PP/6K1 w - - 0 1',
    solution: ['c7g7', 'g8h8', 'g7h7', 'h8g8', 'b7g7'],
    description:
      'Two connected rooks on the 7th rank sweep the castled king’s pawn shield off the board and mate on g7.',
    recognitionCue: 'Doubled rooks on the 7th rank against a g7/h7 shield? Sweep Rxg7+, Rxh7+, and Rbg7#.',
  },
];

export const VISION_DRILLS: VisionDrill[] = [
  {
    id: 'vis-hang-knight-c6',
    kind: 'hanging',
    title: 'Undefended Center Pawn',
    fen: 'r1bqkb1r/pp1p1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    prompt: 'Spot the central Black pawn currently left completely undefended.',
    targetSquare: 'e5',
    explanation: 'Black’s e5 pawn has zero defenders right now—Ng5 or Nxe5 immediately puts pressure on it.',
  },
  {
    id: 'vis-hang-bishop-b4',
    kind: 'hanging',
    title: 'Loose Bishop Outside the Pawns',
    fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/1b2P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4',
    prompt: 'Click the undefended dark-squared minor piece that drifted out without pawn cover.',
    targetSquare: 'c5',
    explanation: 'The c5 bishop is completely loose (Black’s b6/d6 pawns haven’t backed it up).',
  },
  {
    id: 'vis-hang-queen-h4',
    kind: 'hanging',
    title: 'Overextended Queen',
    fen: 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 3',
    prompt: 'Click the enemy heavy piece sitting unprotected on White’s kingside.',
    targetSquare: 'h4',
    explanation: 'Black’s queen on h4 has no defender—chasing it with tempo gains development.',
  },
  {
    id: 'vis-hang-rook-a8',
    kind: 'hanging',
    title: 'Unconnected Corner Rook',
    fen: 'r3k2r/pppbqppp/2np1n2/4p3/2B1P3/2NP1N2/PPP1QPPP/R1B2RK1 b kq - 2 8',
    prompt: 'Spot the Black rook sitting completely undefended in the corner.',
    targetSquare: 'a8',
    explanation: 'Wait until your pieces move off the back rank before castling—until then, a8 is unguarded!',
  },
  {
    id: 'vis-hang-pawn-g7',
    kind: 'hanging',
    title: 'Exposed Bishop Flank Pawn',
    fen: 'rn1qkbnr/ppp1pppp/3p4/8/4P1b1/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
    prompt: 'Once the light-squared bishop stepped to g4, which Black pawn became undefended?',
    targetSquare: 'b7',
    explanation: 'When a queen’s bishop develops early to g4/f5, always scan b7/b2 for hanging pawn targets!',
  },
  {
    id: 'vis-hang-knight-f6',
    kind: 'hanging',
    title: 'Loose Kingside Knight',
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 b kq - 0 5',
    prompt: 'Find the White minor piece that currently has zero defenders.',
    targetSquare: 'c4',
    explanation: 'White’s light-squared bishop on c4 is undefended—Black must check for fork tactics against it.',
  },
  {
    id: 'vis-fork-nc7',
    kind: 'fork',
    title: 'Classic Royal & Rook Fork',
    fen: 'r3k3/8/8/1N6/8/8/8/6K1 w - - 0 1',
    prompt: 'Click the square where White’s knight forks both Black’s King and Rook.',
    targetSquare: 'c7',
    highlightPiece: { type: 'n', color: 'w' },
    explanation: 'Nc7+ attacks e8 (King) and a8 (Rook) simultaneously!',
  },
  {
    id: 'vis-fork-nd6',
    kind: 'fork',
    title: 'Queen & King Knight Fork',
    fen: '8/5k2/2q5/8/8/3N4/8/6K1 w - - 0 1',
    prompt: 'Click the square where White’s knight jumps to fork Black’s King and Queen.',
    targetSquare: 'e5',
    highlightPiece: { type: 'n', color: 'w' },
    explanation: 'Ne5+ attacks f7 (King) and c6 (Queen) at the exact same time.',
  },
  {
    id: 'vis-fork-qd5',
    kind: 'fork',
    title: 'Queen Diagonal Check & Win',
    fen: 'r5k1/6pp/8/8/8/3Q4/5PPP/6K1 w - - 0 1',
    prompt: 'Click the central square where White’s queen gives check and attacks Black’s rook.',
    targetSquare: 'd5',
    highlightPiece: { type: 'q', color: 'w' },
    explanation: 'Qd5+ checks Black’s king along the a2–g8 diagonal while lining up the unprotected rook on a8.',
  },
  {
    id: 'vis-fork-pf4',
    kind: 'fork',
    title: 'Pawn Fork Ambush',
    fen: '6k1/8/8/2b1n3/8/3P4/8/6K1 w - - 0 1',
    prompt: 'Click the square where White’s d-pawn advances to fork both Black pieces.',
    targetSquare: 'd4',
    highlightPiece: { type: 'p', color: 'w' },
    explanation: 'Never overlook a humble pawn push—d4 forks both the bishop on c5 and knight on e5!',
  },
];

export const PRINCIPLE_LESSONS: PrincipleLesson[] = [
  {
    id: 'prin-center-control',
    category: 'Opening',
    title: 'Claim the Center First',
    principle: 'Control central squares (e4, d4, e5, d5) before launching flank attacks.',
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    acceptedMoves: ['g1f3', 'f1c4', 'd2d4'],
    bestSan: 'Nf3',
    prompt: 'Develop a piece with tempo toward the center rather than moving pawns aimlessly.',
    explanation: 'Nf3 develops a knight toward e5 and d4 while preparing quick kingside castling.',
  },
  {
    id: 'prin-castle-early',
    category: 'King Safety',
    title: 'Tuck the King Away',
    principle: 'Castle out of an open center before opening files against the enemy king.',
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 4 5',
    acceptedMoves: ['e1g1'],
    bestSan: 'O-O',
    prompt: 'White’s minor pieces are developed. What is the highest-priority safety move?',
    explanation: 'Castling puts the king safely behind three pawns and connects your rooks.',
  },
  {
    id: 'prin-develop-before-queen',
    category: 'Opening',
    title: 'No Early Queen Adventures',
    principle: 'Develop knights and bishops rather than defending or pushing with your queen.',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
    acceptedMoves: ['f1b5', 'f1c4', 'd2d4'],
    bestSan: 'Bb5',
    prompt: 'White has a knight on f3. Choose a principled developing move instead of bringing out the queen.',
    explanation: 'Bb5 (Spanish) or Bc4 (Italian) develops the bishop and gets you one step from castling.',
  },
  {
    id: 'prin-open-file-rook',
    category: 'Middlegame',
    title: 'Rooks Belong on Open Files',
    principle: 'Place rooks on open or half-open files where no friendly pawn blocks their sight.',
    fen: 'r2q1rk1/ppp2ppp/2n2n2/3p4/3P4/2NB1N2/PPP2PPP/R2QR1K1 b - - 0 10',
    acceptedMoves: ['f8e8', 'a8c8'],
    bestSan: 'Re8',
    prompt: 'Black’s pieces are castled. Contest the open e-file with a heavy piece.',
    explanation: 'Re8 challenges White’s rook on the only fully open file on the board.',
  },
  {
    id: 'prin-knight-outpost',
    category: 'Middlegame',
    title: 'Plant a Knight on an Outpost',
    principle: 'Use a pawn-supported central square that cannot be attacked by enemy pawns.',
    fen: 'r2q1rk1/pp2bppp/2p1bn2/3p4/3PP3/2N1BN2/PP2BPPP/R2Q1RK1 w - - 0 10',
    acceptedMoves: ['e4e5'],
    bestSan: 'e5',
    prompt: 'Gain central space and kick Black’s knight back in one move.',
    explanation: 'e5 gains space, kicks the f6 knight off its best square, and fixes central tension in your favor.',
  },
  {
    id: 'prin-create-luft',
    category: 'King Safety',
    title: 'Open a Breathing Square (Luft)',
    principle: 'When rooks and queens disappear onto open files, make a safe escape square for your king.',
    fen: '3r2k1/5ppp/8/8/8/8/3Q1PPP/4R1K1 w - - 0 28',
    acceptedMoves: ['g2g3', 'h2h3'],
    bestSan: 'h3',
    prompt: 'White’s queen and rook can trade into an exposed back rank. Give the king breathing room.',
    explanation: 'Pushing h3 or g3 prevents sudden back-rank mates before entering the endgame.',
  },
  {
    id: 'prin-rook-behind-pawn',
    category: 'Endgame',
    title: 'Tarrasch Rule: Rook Behind the Passer',
    principle: 'Put your rook behind a passed pawn so it controls the promotion square without blocking itself.',
    fen: '2R5/5pkp/6p1/8/8/p7/5PPP/6K1 w - - 0 38',
    acceptedMoves: ['c8a8'],
    bestSan: 'Ra8',
    prompt: 'Black’s a3 pawn threatens to race down the board. Place your rook behind the passer cleanly.',
    explanation: 'Ra8 puts your rook behind Black’s passed pawn so you control every square in front of it including a1.',
  },
  {
    id: 'prin-king-activity',
    category: 'Endgame',
    title: 'Activate Your King in Endgames',
    principle: 'Once queens leave the board, the king transforms from a liability into an attacking piece.',
    fen: '8/4kpp1/4p3/3pP3/3P4/8/5PPP/6K1 w - - 0 32',
    acceptedMoves: ['g1f1'],
    bestSan: 'Kf1',
    prompt: 'Queens are gone. Bring your strongest endgame piece toward the center.',
    explanation: 'Marching the king via Kf1–e2–d3 lets it invade queenside weaknesses.',
  },
];
