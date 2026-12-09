import { PlayerColor } from '../types/chess';

export interface OpeningCoachStep {
  san: string;
  lan: string;
  tip: string;
}

export interface OpeningCoachLine {
  id: string;
  eco: string;
  name: string;
  side: PlayerColor;
  difficulty: 'Beginner' | 'Club' | 'Sharp';
  summary: string;
  steps: OpeningCoachStep[];
}

export const OPENING_COACH_LINES: OpeningCoachLine[] = [
  {
    id: 'italian-giuoco',
    eco: 'C50',
    name: 'Italian Game: Giuoco Piano',
    side: 'w',
    difficulty: 'Beginner',
    summary: 'Classical open development targeting the vulnerable f7 square while fighting for the center.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'Claim the center immediately and open lines for your queen and light-squared bishop.' },
      { san: 'e5', lan: 'e7e5', tip: 'Black mirrors the central claim to contest d4 and hold equal space.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'Develop a knight with tempo by attacking Black’s e5 pawn.' },
      { san: 'Nc6', lan: 'b8c6', tip: 'Black defends e5 naturally while developing toward the center.' },
      { san: 'Bc4', lan: 'f1c4', tip: 'Put the bishop on its sharpest active diagonal, eyeing f7.' },
      { san: 'Bc5', lan: 'f8c5', tip: 'Black mirrors development to eye f2 and prepare castling.' },
      { san: 'c3', lan: 'c2c3', tip: 'Prepare a strong d4 push while giving your bishop an escape square on b3.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Black counter-attacks e4 and accelerates kingside castling.' },
      { san: 'd4', lan: 'd2d4', tip: 'Strike the center with tempo, forcing open central files for your pieces.' },
    ],
  },
  {
    id: 'fried-liver',
    eco: 'C57',
    name: 'Italian: Knight Attack (Ng5)',
    side: 'w',
    difficulty: 'Sharp',
    summary: 'Aggressive double-attack on f7 right out of the opening against the Two Knights Defense.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'Open with the King’s Pawn to seize central space.' },
      { san: 'e5', lan: 'e7e5', tip: 'Black establishes a symmetrical pawn in the center.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'Attack e5 immediately.' },
      { san: 'Nc6', lan: 'b8c6', tip: 'Standard defense of the e5 pawn.' },
      { san: 'Bc4', lan: 'f1c4', tip: 'Aim directly at f7 — the weakest point around Black’s king.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Black chooses the Two Knights Defense, counter-attacking e4.' },
      { san: 'Ng5', lan: 'f3g5', tip: 'Launch the Knight Attack: both your knight and bishop pressure f7!' },
      { san: 'd5', lan: 'd7d5', tip: 'Black sacrifices a pawn to block the c4 bishop’s diagonal.' },
      { san: 'exd5', lan: 'e4d5', tip: 'Capture the pawn and force Black to avoid Nxd5 (Fried Liver) or enter sharp lines.' },
    ],
  },
  {
    id: 'ruy-lopez',
    eco: 'C65',
    name: 'Ruy Lopez: Morphy Defense',
    side: 'w',
    difficulty: 'Club',
    summary: 'The Spanish Torture — putting enduring pressure on e5 by pinning or challenging the Nc6 defender.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'Control d5 and f5 while freeing your pieces.' },
      { san: 'e5', lan: 'e7e5', tip: 'Black stakes an equal share of the center.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'Develop toward the kingside and pressure e5.' },
      { san: 'Nc6', lan: 'b8c6', tip: 'Defend e5 and develop a queenside piece.' },
      { san: 'Bb5', lan: 'f1b5', tip: 'Enter the Ruy Lopez: put indirect pressure on e5 through Nc6.' },
      { san: 'a6', lan: 'a7a6', tip: 'Black asks the bishop the question immediately (Morphy Defense).' },
      { san: 'Ba4', lan: 'b5a4', tip: 'Keep the pin/pressure alive while retaining the bishop pair.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Black develops and targets e4.' },
      { san: 'O-O', lan: 'e1g1', tip: 'Castle early so your rook can support e4 from e1 and your king is safe.' },
    ],
  },
  {
    id: 'vienna-gambit',
    eco: 'C29',
    name: 'Vienna Game & Gambit',
    side: 'w',
    difficulty: 'Sharp',
    summary: 'Flexible King’s Pawn system aiming for an explosive f4 kingside break without allowing Nf6 tricks.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'Claim central space.' },
      { san: 'e5', lan: 'e7e5', tip: 'Symmetrical reply.' },
      { san: 'Nc3', lan: 'b1c3', tip: 'Play the Vienna: guard e4 and keep the f-pawn free to advance.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Black attacks e4, walking into the Vienna Gambit.' },
      { san: 'f4', lan: 'f2f4', tip: 'Strike with f4! If Black captures exf4, e5 drives the knight away.' },
      { san: 'd5', lan: 'd7d5', tip: 'Black’s best counter is striking the center with d5.' },
      { san: 'fxe5', lan: 'f4e5', tip: 'Capture e5 and kick Black’s knight while seizing kingside initiative.' },
      { san: 'Nxe4', lan: 'f6e4', tip: 'Black wins back a pawn centrally.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'Develop and contest the strong central knight on e4.' },
    ],
  },
  {
    id: 'queens-gambit',
    eco: 'D30',
    name: "Queen's Gambit Declined",
    side: 'w',
    difficulty: 'Club',
    summary: 'Use the c-pawn to undermine Black’s d5 stronghold and achieve a deep positional squeeze.',
    steps: [
      { san: 'd4', lan: 'd2d4', tip: 'Open with the Queen’s Pawn for a rock-solid central structure.' },
      { san: 'd5', lan: 'd7d5', tip: 'Black stops e4 and anchors a strong center.' },
      { san: 'c4', lan: 'c2c4', tip: 'Challenge Black’s d5 pawn from the flank — White gets the pawn back easily if taken.' },
      { san: 'e6', lan: 'e7e6', tip: 'Black reinforces d5 solidly (Queen’s Gambit Declined).' },
      { san: 'Nc3', lan: 'b1c3', tip: 'Increase pressure against d5 and control e4.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Black strengthens d5 and develops toward castling.' },
      { san: 'Bg5', lan: 'c1g5', tip: 'Pin the f6 knight to indirect pressure on d5 before playing e3.' },
      { san: 'Be7', lan: 'f8e7', tip: 'Black unpins cleanly and prepares O-O.' },
      { san: 'e3', lan: 'e2e3', tip: 'Solidify the d4 pawn and open the diagonal for your f1 bishop.' },
    ],
  },
  {
    id: 'london-system',
    eco: 'D02',
    name: 'London System',
    side: 'w',
    difficulty: 'Beginner',
    summary: 'Reliable, intuitive triangle setup with Bf4 and e3–c3 that resists almost any Black response.',
    steps: [
      { san: 'd4', lan: 'd2d4', tip: 'Stake out the d4 square and open your dark-squared bishop.' },
      { san: 'd5', lan: 'd7d5', tip: 'Black claims equal central footing.' },
      { san: 'Bf4', lan: 'c1f4', tip: 'Bring your dark-squared bishop outside the pawn chain BEFORE playing e3!' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Black develops a kingside knight.' },
      { san: 'e3', lan: 'e2e3', tip: 'Build the pawn pyramid, cementing d4 and freeing the light bishop.' },
      { san: 'e6', lan: 'e7e6', tip: 'Black mirrors with solid development.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'Control e5 and prepare kingside castling.' },
      { san: 'c5', lan: 'c7c5', tip: 'Black challenges d4.' },
      { san: 'c3', lan: 'c2c3', tip: 'Complete the unbreakable London pawn pyramid — d4 stays rock-solid.' },
    ],
  },
  {
    id: 'catalan',
    eco: 'E04',
    name: 'Catalan Opening',
    side: 'w',
    difficulty: 'Club',
    summary: 'Combine Queen’s Gambit pressure with a fianchettoed g2 bishop raking across the whole board.',
    steps: [
      { san: 'd4', lan: 'd2d4', tip: 'Start with d4 to guide a queenside-focused game.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Black keeps central flexibility.' },
      { san: 'c4', lan: 'c2c4', tip: 'Claim queenside space and prepare Nc3 or Nf3.' },
      { san: 'e6', lan: 'e7e6', tip: 'Black secures d5 and opens the dark bishop.' },
      { san: 'g3', lan: 'g2g3', tip: 'Signal the Catalan! Prepare to put the bishop on the h1–a8 monster diagonal.' },
      { san: 'd5', lan: 'd7d5', tip: 'Black establishes a classical center.' },
      { san: 'Bg2', lan: 'f1g2', tip: 'Place the Catalan bishop where it X-rays Black’s queenside all game.' },
      { san: 'Be7', lan: 'f8e7', tip: 'Black prepares to castle.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'Develop smoothly and prepare O-O.' },
    ],
  },
  {
    id: 'sicilian-najdorf',
    eco: 'B90',
    name: 'Sicilian Defense: Najdorf',
    side: 'b',
    difficulty: 'Sharp',
    summary: 'Bobby Fischer & Garry Kasparov’s premier fighting weapon against 1.e4 with dynamic queenside counterplay.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'White claims the center.' },
      { san: 'c5', lan: 'c7c5', tip: 'Strike d4 asymmetrically from the flank — imbalance brings winning chances.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'White prepares d4.' },
      { san: 'd6', lan: 'd7d6', tip: 'Control e5 and guard against e5 pushes while keeping knight options flexible.' },
      { san: 'd4', lan: 'd2d4', tip: 'White opens the center.' },
      { san: 'cxd4', lan: 'c5d4', tip: 'Trade your wing c-pawn for White’s central d-pawn! You gain the open c-file.' },
      { san: 'Nxd4', lan: 'f3d4', tip: 'White recaptures in the center.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Develop with tempo by attacking White’s undefended e4 pawn.' },
      { san: 'Nc3', lan: 'b1c3', tip: 'White defends e4.' },
      { san: 'a6', lan: 'a7a6', tip: 'The signature Najdorf move! Stop Bb5/Ndb5 and prepare ...e5 or ...b5 expansion.' },
    ],
  },
  {
    id: 'sicilian-dragon',
    eco: 'B70',
    name: 'Sicilian Defense: Dragon',
    side: 'b',
    difficulty: 'Sharp',
    summary: 'Unleash a ferocious fianchettoed g7 bishop sweeping down the long dark-square diagonal.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'White opens with e4.' },
      { san: 'c5', lan: 'c7c5', tip: 'Fight for dark squares asymmetrically with the Sicilian.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'White develops toward d4.' },
      { san: 'd6', lan: 'd7d6', tip: 'Stop e5 ideas and open the c8 bishop.' },
      { san: 'd4', lan: 'd2d4', tip: 'White challenges the center.' },
      { san: 'cxd4', lan: 'c5d4', tip: 'Trade wing pawn for center pawn and claim the semi-open c-file.' },
      { san: 'Nxd4', lan: 'f3d4', tip: 'White centralizes the knight.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Attack e4 immediately.' },
      { san: 'Nc3', lan: 'b1c3', tip: 'White guards e4.' },
      { san: 'g6', lan: 'g7g6', tip: 'Enter the Dragon! Prepare ...Bg7 to blast down the a1–h8 diagonal.' },
    ],
  },
  {
    id: 'caro-kann',
    eco: 'B12',
    name: 'Caro-Kann Defense: Advance',
    side: 'b',
    difficulty: 'Beginner',
    summary: 'Ultra-solid defense to 1.e4 that solves the light-squared bishop problem cleanly.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'White opens centrally.' },
      { san: 'c6', lan: 'c7c6', tip: 'Prepare ...d5 without locking your c8 bishop behind e6.' },
      { san: 'd4', lan: 'd2d4', tip: 'White grabs full central space.' },
      { san: 'd5', lan: 'd7d5', tip: 'Challenge e4 right away with solid pawn support on c6.' },
      { san: 'e5', lan: 'e4e5', tip: 'White gains space with the Advance Variation.' },
      { san: 'Bf5', lan: 'c8f5', tip: 'Get your light-squared bishop OUTSIDE the pawn chain before playing ...e6!' },
      { san: 'Nf3', lan: 'g1f3', tip: 'White develops smoothly.' },
      { san: 'e6', lan: 'e7e6', tip: 'Close the door behind your bishop and prepare ...c5 to undermine White’s center.' },
    ],
  },
  {
    id: 'french-defense',
    eco: 'C02',
    name: 'French Defense: Advance',
    side: 'b',
    difficulty: 'Club',
    summary: 'Counterattack White’s central pawn chain at its base with ...c5 and ...Qb6 pressure on d4.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'White takes the center.' },
      { san: 'e6', lan: 'e7e6', tip: 'Prepare ...d5 while keeping kingside safety fast.' },
      { san: 'd4', lan: 'd2d4', tip: 'White builds the ideal pawn duo.' },
      { san: 'd5', lan: 'd7d5', tip: 'Strike White’s e4 pawn immediately.' },
      { san: 'e5', lan: 'e4e5', tip: 'White fixes the pawn chain, claiming kingside space.' },
      { san: 'c5', lan: 'c7c5', tip: 'Immediately attack the base of White’s pawn chain on d4!' },
      { san: 'c3', lan: 'c2c3', tip: 'White reinforces d4.' },
      { san: 'Nc6', lan: 'b8c6', tip: 'Pile more pressure onto the d4 anchor square.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'White holds d4.' },
      { san: 'Qb6', lan: 'd8b6', tip: 'Triple-target d4 and eye b2 — classic French counterplay.' },
    ],
  },
  {
    id: 'kings-indian',
    eco: 'E62',
    name: "King's Indian Defense",
    side: 'b',
    difficulty: 'Sharp',
    summary: 'Hypermodern counterattack: yield the center early, fianchetto on g7, then launch a lethal ...e5/...f5 break.',
    steps: [
      { san: 'd4', lan: 'd2d4', tip: 'White opens with the Queen’s Pawn.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Prevent e4 for now and develop flexibly.' },
      { san: 'c4', lan: 'c2c4', tip: 'White takes queenside territory.' },
      { san: 'g6', lan: 'g7g6', tip: 'Prepare ...Bg7 to fire at the center from afar.' },
      { san: 'Nc3', lan: 'b1c3', tip: 'White reinforces e4.' },
      { san: 'Bg7', lan: 'f8g7', tip: 'Complete the fianchetto and keep castling ready.' },
      { san: 'e4', lan: 'e2e4', tip: 'White builds a broad central pawn front.' },
      { san: 'd6', lan: 'd7d6', tip: 'Anchor e5 — essential before castling and attacking.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'White finishes minor piece prep.' },
      { san: 'O-O', lan: 'e8g8', tip: 'Tuck the king away cleanly, ready for ...e5 next move.' },
    ],
  },
  {
    id: 'petrov-defense',
    eco: 'C42',
    name: "Petrov's Defense",
    side: 'b',
    difficulty: 'Beginner',
    summary: 'Avoid Ruy Lopez & Italian traps altogether by counter-attacking e4 on move two.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'White opens centrally.' },
      { san: 'e5', lan: 'e7e5', tip: 'Match White in the center.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'White hits e5.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Counter-attack e4 instead of defending e5 — rock solid!' },
      { san: 'Nxe5', lan: 'f3e5', tip: 'White grabs the e5 pawn.' },
      { san: 'd6', lan: 'd7d6', tip: 'Crucial! Kick White’s knight BEFORE recapturing e4 (never ...Nxe4 right away due to Qe2!).' },
      { san: 'Nf3', lan: 'e5f3', tip: 'White retreats.' },
      { san: 'Nxe4', lan: 'f6e4', tip: 'Now safely win back the pawn with a clean, symmetrical position.' },
    ],
  },
  {
    id: 'scandinavian',
    eco: 'B01',
    name: 'Scandinavian: Qa5 Line',
    side: 'b',
    difficulty: 'Beginner',
    summary: 'Force an immediate central trade on move 1 so you dictate the structure cleanly.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'White pushes the King’s Pawn.' },
      { san: 'd5', lan: 'd7d5', tip: 'Immediately challenge e4 on turn one.' },
      { san: 'exd5', lan: 'e4d5', tip: 'White accepts the central trade.' },
      { san: 'Qxd5', lan: 'd8d5', tip: 'Recapture centrally with the queen.' },
      { san: 'Nc3', lan: 'b1c3', tip: 'White attacks the queen with tempo.' },
      { san: 'Qa5', lan: 'd5a5', tip: 'Slide the queen to safety on a5, pinning c3 later and preparing ...c6 and ...Bf5.' },
      { san: 'd4', lan: 'd2d4', tip: 'White takes central space.' },
      { san: 'c6', lan: 'c7c6', tip: 'Give the queen an escape route back to c7 and blunt d4.' },
    ],
  },
  {
    id: 'scotch-game',
    eco: 'C45',
    name: 'Scotch Game: Classical',
    side: 'w',
    difficulty: 'Beginner',
    summary: 'Break open the center on move 3 to unleash fast piece activity and open diagonals.',
    steps: [
      { san: 'e4', lan: 'e2e4', tip: 'Stake out central space right away.' },
      { san: 'e5', lan: 'e7e5', tip: 'Black mirrors your central claim.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'Develop a knight and target e5.' },
      { san: 'Nc6', lan: 'b8c6', tip: 'Black defends e5 naturally.' },
      { san: 'd4', lan: 'd2d4', tip: 'Launch the Scotch! Force immediate central clarity before Black builds a slow fortress.' },
      { san: 'exd4', lan: 'e5d4', tip: 'Black captures to avoid conceding a huge pawn center.' },
      { san: 'Nxd4', lan: 'f3d4', tip: 'Recapture centrally with great piece scope.' },
      { san: 'Bc5', lan: 'f8c5', tip: 'Black counter-attacks the centralized knight on d4.' },
      { san: 'Be3', lan: 'c1e3', tip: 'Defend d4 with a piece while challenging Black’s active bishop.' },
    ],
  },
  {
    id: 'english-opening',
    eco: 'A20',
    name: 'English Opening: Reversed Sicilian',
    side: 'w',
    difficulty: 'Club',
    summary: 'Control d5 from the flank first, keeping flexible options against any setup.',
    steps: [
      { san: 'c4', lan: 'c2c4', tip: 'Play the English: clamp down on d5 asymmetrically right from move one.' },
      { san: 'e5', lan: 'e7e5', tip: 'Black claims the center, creating a Reversed Sicilian structure.' },
      { san: 'Nc3', lan: 'b1c3', tip: 'Develop naturally and tighten your grip on d5.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Black develops toward the center.' },
      { san: 'g3', lan: 'g2g3', tip: 'Prepare Bg2 so your bishop radiates pressure down the h1–a8 diagonal.' },
      { san: 'd5', lan: 'd7d5', tip: 'Black challenges c4 immediately.' },
      { san: 'cxd5', lan: 'c4d5', tip: 'Trade wing pawn for center pawn to gain an extra central pawn.' },
      { san: 'Nxd5', lan: 'f6d5', tip: 'Black recaptures centrally.' },
      { san: 'Bg2', lan: 'f1g2', tip: 'Bring your Catalan-style bishop online with tempo against d5!' },
    ],
  },
  {
    id: 'qga-defense',
    eco: 'D20',
    name: "Queen's Gambit Accepted",
    side: 'b',
    difficulty: 'Club',
    summary: 'Accept White’s c4 pawn temporarily, develop rapidly, and strike back with ...c5.',
    steps: [
      { san: 'd4', lan: 'd2d4', tip: 'White claims d4.' },
      { san: 'd5', lan: 'd7d5', tip: 'Anchor d5 cleanly.' },
      { san: 'c4', lan: 'c2c4', tip: 'White offers the Queen’s Gambit.' },
      { san: 'dxc4', lan: 'd5c4', tip: 'Accept the pawn! Don’t cling to it stubbornly—use the extra tempo for ...c5 development.' },
      { san: 'Nf3', lan: 'g1f3', tip: 'White stops ...e5 and prepares e3/Bxc4.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Develop smoothly and control e4.' },
      { san: 'e3', lan: 'e2e3', tip: 'White prepares to win back c4.' },
      { san: 'e6', lan: 'e7e6', tip: 'Open your dark-squared bishop and prepare ...c5.' },
      { san: 'Bxc4', lan: 'f1c4', tip: 'White recaptures the pawn.' },
      { san: 'c5', lan: 'c7c5', tip: 'Strike White’s center right away—equalizing with effortless piece play!' },
    ],
  },
  {
    id: 'nimzo-indian',
    eco: 'E20',
    name: 'Nimzo-Indian Defense',
    side: 'b',
    difficulty: 'Club',
    summary: 'Pin White’s c3 knight before playing ...d5 to fight for dark squares and e4.',
    steps: [
      { san: 'd4', lan: 'd2d4', tip: 'White opens with the Queen’s Pawn.' },
      { san: 'Nf6', lan: 'g8f6', tip: 'Stop e4 and develop flexibly.' },
      { san: 'c4', lan: 'c2c4', tip: 'White expands on the queenside.' },
      { san: 'e6', lan: 'e7e6', tip: 'Open the f8 bishop to prepare ...Bb4.' },
      { san: 'Nc3', lan: 'b1c3', tip: 'White prepares e4.' },
      { san: 'Bb4', lan: 'f8b4', tip: 'The Nimzo-Indian! Pin Nc3 to fight for control over e4 and speed up castling.' },
      { san: 'e3', lan: 'e2e3', tip: 'White develops solidly (Rubinstein Variation).' },
      { san: 'O-O', lan: 'e8g8', tip: 'Castle fast before deciding whether to strike with ...c5 or ...d5.' },
    ],
  },
];

export function evaluateCoachMove(
  line: OpeningCoachLine,
  plyIndex: number,
  playedLan: string,
  playedSan: string
): {
  status: 'in-book' | 'completed' | 'deviated';
  expectedStep?: OpeningCoachStep;
  tip?: string;
} {
  const expected = line.steps[plyIndex];
  if (!expected) {
    return { status: 'completed' };
  }
  const matches = playedLan === expected.lan || playedSan === expected.san;
  if (!matches) {
    return {
      status: 'deviated',
      expectedStep: expected,
      tip: expected.tip,
    };
  }
  if (plyIndex + 1 >= line.steps.length) {
    return { status: 'completed', expectedStep: expected, tip: expected.tip };
  }
  return { status: 'in-book', expectedStep: expected, tip: expected.tip };
}
