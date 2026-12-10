import type {
  CardSanction,
  FoulDecision,
  IncidentCategory,
  PitchIncident,
  RefereeDifficulty,
  RefereeMode,
  ReplayFrame,
  SimPlayer,
} from '../types/referee';

const HOME_SURNAMES = [
  'Henderson',
  'Silva',
  'Kovacic',
  'Barella',
  'Gvardiol',
  'Walker',
  'Saka',
  'Osimhen',
  'Fernandes',
  'Saliba',
  'Alisson',
];

const AWAY_SURNAMES = [
  'Courtois',
  'Hakimi',
  'Rudiger',
  'Camavinga',
  'Valverde',
  'Hernandez',
  'Leao',
  'Martinez',
  'Musiala',
  'Vini Jr',
  'Bastoni',
];

const FORMATION_433: { role: SimPlayer['role']; nx: number; ny: number; num: number }[] = [
  { role: 'gk', nx: 4.5, ny: 34, num: 1 },
  { role: 'def', nx: 20, ny: 12, num: 2 },
  { role: 'def', nx: 18, ny: 26, num: 4 },
  { role: 'def', nx: 18, ny: 42, num: 5 },
  { role: 'def', nx: 20, ny: 56, num: 3 },
  { role: 'mid', nx: 38, ny: 18, num: 8 },
  { role: 'mid', nx: 35, ny: 34, num: 6 },
  { role: 'mid', nx: 38, ny: 50, num: 10 },
  { role: 'fwd', nx: 62, ny: 14, num: 7 },
  { role: 'fwd', nx: 68, ny: 34, num: 9 },
  { role: 'fwd', nx: 62, ny: 54, num: 11 },
];

export function createInitialPlayers(): SimPlayer[] {
  const players: SimPlayer[] = [];
  FORMATION_433.forEach((slot, idx) => {
    players.push({
      id: `home-${idx}`,
      team: 'home',
      number: slot.num,
      name: HOME_SURNAMES[idx] ?? `Home #${slot.num}`,
      role: slot.role,
      x: slot.nx,
      y: slot.ny,
      homeX: slot.nx,
      homeY: slot.ny,
      vx: 0,
      vy: 0,
      yellowCards: 0,
      redCarded: false,
      frustration: 12,
      diveFlash: 0,
    });

    const awayX = 105 - slot.nx;
    const awayY = 68 - slot.ny;
    players.push({
      id: `away-${idx}`,
      team: 'away',
      number: slot.num,
      name: AWAY_SURNAMES[idx] ?? `Away #${slot.num}`,
      role: slot.role,
      x: awayX,
      y: awayY,
      homeX: awayX,
      homeY: awayY,
      vx: 0,
      vy: 0,
      yellowCards: 0,
      redCarded: false,
      frustration: 14,
      diveFlash: 0,
    });
  });
  return players;
}

export function isPointInPenaltyBox(x: number, y: number): boolean {
  const inY = y >= 13.84 && y <= 54.16;
  return inY && (x <= 16.5 || x >= 88.5);
}

export function generateFlashpointIncident(params: {
  id: string;
  minute: number;
  mode: RefereeMode;
  players: SimPlayer[];
  refX: number;
  refY: number;
  half: 1 | 2;
  homeHeat: number;
  awayHeat: number;
  ballX?: number;
  ballY?: number;
  possessorId?: string | null;
}): PitchIncident {
  const { id, minute, mode, players, refX, refY, half, homeHeat, awayHeat, ballX, ballY, possessorId } = params;

  const activeHome = players.filter((p) => p.team === 'home' && !p.redCarded && p.role !== 'gk');
  const activeAway = players.filter((p) => p.team === 'away' && !p.redCarded && p.role !== 'gk');

  const carrier =
    mode !== 'var-gauntlet' && possessorId
      ? players.find((p) => p.id === possessorId && !p.redCarded && p.role !== 'gk')
      : undefined;

  let faultTeam: 'home' | 'away' = Math.random() < 0.5 ? 'home' : 'away';
  let victimTeam: 'home' | 'away' = faultTeam === 'home' ? 'away' : 'home';
  let victim =
    (victimTeam === 'home' ? activeHome : activeAway)[
      Math.floor(Math.random() * Math.max(1, (victimTeam === 'home' ? activeHome : activeAway).length))
    ] ?? players[0];

  if (carrier) {
    victim = carrier;
    victimTeam = carrier.team;
    faultTeam = carrier.team === 'home' ? 'away' : 'home';
  }

  const faultPool = faultTeam === 'home' ? activeHome : activeAway;
  const offender =
    carrier && faultPool.length > 0
      ? faultPool.reduce((best, p) => {
          const db = Math.hypot(best.x - victim.x, best.y - victim.y);
          const dp = Math.hypot(p.x - victim.x, p.y - victim.y);
          return dp < db ? p : best;
        }, faultPool[0])
      : faultPool[Math.floor(Math.random() * Math.max(1, faultPool.length))] ?? players[1];

  const liveX = ballX ?? victim.x;
  const liveY = ballY ?? victim.y;
  const nearBox = liveX < 25 || liveX > 80;

  // Pick incident category weighted by live pitch zone, mode, and team heat
  const roll = Math.random();
  let category: IncidentCategory = 'tackle';
  if (mode === 'var-gauntlet') {
    const cats: IncidentCategory[] = [
      'offside',
      'penalty-box',
      'handball',
      'tactical-foul',
      'simulation',
      'tackle',
    ];
    category = cats[Math.floor(Math.random() * cats.length)];
  } else if ((homeHeat > 68 || awayHeat > 68) && roll < 0.14) {
    category = 'dissent';
  } else if (nearBox) {
    if (roll < 0.36) category = 'penalty-box';
    else if (roll < 0.6) category = 'offside';
    else if (roll < 0.78) category = 'handball';
    else if (roll < 0.9) category = 'simulation';
    else category = 'tackle';
  } else {
    if (roll < 0.42) category = 'tackle';
    else if (roll < 0.68) category = 'tactical-foul';
    else if (roll < 0.84) category = 'handball';
    else category = 'offside';
  }

  // Attacking direction for victimTeam (Left->Right for home in H1, vice versa)
  const victimAttacksRight =
    (victimTeam === 'home' && half === 1) || (victimTeam === 'away' && half === 2);

  let ix = Math.max(12, Math.min(93, liveX));
  let iy = Math.max(10, Math.min(58, liveY));
  let title = '';
  let subtitle = '';
  let trueFoul: FoulDecision = 'free-kick';
  let trueCard: CardSanction = 'none';
  let ballTouchedFirst = false;
  let contactSeverity = 55;
  let isLastDefenderDogso = false;
  let offsideMarginCm = 0;
  let handballUnnaturalArm = false;
  let isSimulationDive = false;

  if (category === 'dissent') {
    ix = 52.5 + (Math.random() - 0.5) * 16;
    iy = 64.5;
    title = `${faultTeam === 'home' ? 'Home' : 'Away'} Touchline Eruption!`;
    subtitle = `Players & manager surround you screaming over tempo — establish authority!`;
    trueFoul = 'play-on';
    const severe = mode === 'derby' ? Math.random() < 0.4 : Math.random() < 0.2;
    trueCard = severe ? 'red' : Math.random() < 0.72 ? 'yellow' : 'warning';
    contactSeverity = severe ? 88 : 52;
  } else if (category === 'offside') {
    const defGoalX = victimAttacksRight ? 105 : 0;
    const defLineX = victimAttacksRight ? 84 : 21;
    const isActuallyOffside = Math.random() < 0.54;
    offsideMarginCm = isActuallyOffside
      ? Math.round(14 + Math.random() * 52)
      : -Math.round(14 + Math.random() * 48);
    ix = defLineX + (victimAttacksRight ? offsideMarginCm * 0.035 : -offsideMarginCm * 0.035);
    iy = carrier ? Math.max(16, Math.min(52, liveY)) : 20 + Math.random() * 28;
    title = `Tight Offside & Breakaway Shot!`;
    subtitle = `Linesman raises flag late as ${victim.name} (#${victim.number}) bursts toward goal (${Math.round(defGoalX)}m end).`;
    trueFoul = isActuallyOffside ? 'offside-flag' : 'goal-stands';
    trueCard = 'none';
    ballTouchedFirst = true;
    contactSeverity = 20;
  } else if (category === 'penalty-box') {
    ix = victimAttacksRight ? 92 + Math.random() * 6 : 7 + Math.random() * 6;
    iy = carrier ? Math.max(18, Math.min(50, liveY)) : 20 + Math.random() * 28;
    const cleanWin = Math.random() < 0.34;
    if (cleanWin) {
      ballTouchedFirst = true;
      contactSeverity = 36;
      title = `Box Challenge on ${victim.name}`;
      subtitle = `${offender.name} (#${offender.number}) lunges inside the 18-yard box — did they get the ball?`;
      trueFoul = 'play-on';
      trueCard = 'none';
    } else {
      ballTouchedFirst = false;
      const dogso = Math.random() < 0.24;
      isLastDefenderDogso = dogso;
      contactSeverity = dogso ? 82 : 66;
      title = `18-Yard Box Collision!`;
      subtitle = `${offender.name} (#${offender.number}) clips ${victim.name} near the penalty spot!`;
      trueFoul = 'penalty';
      trueCard = dogso ? 'red' : Math.random() < 0.58 ? 'yellow' : 'none';
    }
  } else if (category === 'simulation') {
    ix = victimAttacksRight ? 91 + Math.random() * 6 : 8 + Math.random() * 6;
    iy = carrier ? Math.max(20, Math.min(48, liveY)) : 22 + Math.random() * 24;
    isSimulationDive = true;
    ballTouchedFirst = false;
    contactSeverity = 12;
    title = `Penalty Appeal — Contact or Dive?`;
    subtitle = `${victim.name} (#${victim.number}) hits the turf dramatically inside the box!`;
    trueFoul = 'free-kick';
    trueCard = 'yellow';
  } else if (category === 'handball') {
    const inside = nearBox && Math.random() < 0.65;
    ix = inside
      ? victimAttacksRight
        ? 93 + Math.random() * 5
        : 7 + Math.random() * 5
      : Math.max(24, Math.min(81, liveX));
    iy = carrier ? Math.max(18, Math.min(50, liveY)) : 22 + Math.random() * 24;
    handballUnnaturalArm = Math.random() < 0.62;
    title = inside ? `Box Handball Shout!` : `Midfield Handball Appeal!`;
    subtitle = `Shot strikes ${offender.name} (#${offender.number}) near the torso — arm tucked or raised?`;
    if (handballUnnaturalArm) {
      trueFoul = inside ? 'penalty' : 'free-kick';
      trueCard = inside && Math.random() < 0.55 ? 'yellow' : 'none';
      contactSeverity = 65;
    } else {
      trueFoul = 'play-on';
      trueCard = 'none';
      contactSeverity = 18;
    }
  } else if (category === 'tactical-foul') {
    ix = carrier ? Math.max(24, Math.min(81, liveX)) : victimAttacksRight ? 68 + Math.random() * 14 : 23 + Math.random() * 14;
    iy = carrier ? Math.max(14, Math.min(54, liveY)) : 16 + Math.random() * 36;
    const isDogso = Math.random() < 0.3;
    isLastDefenderDogso = isDogso;
    contactSeverity = isDogso ? 84 : 62;
    title = isDogso ? `Last-Man Pull Down!` : `Counter-Attack Shirt Pull!`;
    subtitle = `${offender.name} (#${offender.number}) hauls back ${victim.name} breaking into open space!`;
    trueFoul = 'free-kick';
    trueCard = isDogso ? 'red' : 'yellow';
  } else {
    // Open-play slide tackle right around live ball coordinates
    ix = carrier ? Math.max(22, Math.min(83, liveX)) : 28 + Math.random() * 49;
    iy = carrier ? Math.max(12, Math.min(56, liveY)) : 12 + Math.random() * 44;
    const tackleTypeRoll = Math.random();
    if (tackleTypeRoll < 0.25) {
      ballTouchedFirst = true;
      contactSeverity = 32;
      title = `Crunch Slide Tackle in Midfield`;
      subtitle = `${offender.name} (#${offender.number}) slides hard at ${victim.name} — ball or player?`;
      trueFoul = 'play-on';
      trueCard = 'none';
    } else if (tackleTypeRoll < 0.55) {
      ballTouchedFirst = false;
      contactSeverity = 52;
      title = `Clumsy Midfield Trip`;
      subtitle = `${offender.name} (#${offender.number}) clips ${victim.name}'s heels on the turn.`;
      trueFoul = 'free-kick';
      trueCard = 'none';
    } else if (tackleTypeRoll < 0.85) {
      ballTouchedFirst = false;
      contactSeverity = 74;
      title = `Reckless Late Lunge!`;
      subtitle = `${offender.name} (#${offender.number}) flies in late with studs showing!`;
      trueFoul = 'free-kick';
      trueCard = 'yellow';
    } else {
      ballTouchedFirst = false;
      contactSeverity = 94;
      title = `Dangerous Two-Footed Challenge!`;
      subtitle = `Studs-up high impact by ${offender.name} (#${offender.number}) — players furious!`;
      trueFoul = 'free-kick';
      trueCard = 'red';
    }
  }

  // Synthesize crisp 40-frame replay sequence centered around exact physics positions
  const totalFrames = 40;
  const passFrameOffset = 14;
  const impactFrameOffset = 26;
  const replaySnapshot: ReplayFrame[] = [];
  const dir = victimAttacksRight ? 1 : -1;

  for (let f = 0; f < totalFrames; f++) {
    const progress = f / (totalFrames - 1);
    const tFromImpact = (f - impactFrameOffset) / 14;

    const framePlayers = players.map((p) => {
      let px = p.x;
      let py = p.y;

      if (category === 'offside') {
        const defLineX = victimAttacksRight ? 84 : 21;
        if (p.id === victim.id) {
          const passOffsetMeters = offsideMarginCm * 0.035;
          const tFromPass = (f - passFrameOffset) / 12;
          px = defLineX + dir * (passOffsetMeters + tFromPass * 4.2);
          py = iy;
        } else if (p.id === offender.id) {
          px = defLineX - dir * ((f - passFrameOffset) * 0.08);
          py = iy + 2.8;
        } else {
          px = p.x + Math.sin(f * 0.1 + p.number) * 0.6;
          py = p.y;
        }
      } else if (category === 'simulation') {
        if (p.id === victim.id) {
          px =
            ix +
            (f <= impactFrameOffset
              ? tFromImpact * 4.5 * dir
              : Math.min(1.8, (f - impactFrameOffset) * 0.16) * dir);
          py = iy;
        } else if (p.id === offender.id) {
          // Defender clearly pulls legs back ~1.1m short of attacker!
          const approach = Math.min(0, tFromImpact);
          px = ix - dir * 1.15 - approach * 2.4 * dir;
          py = iy - 0.85 - approach * 1.6;
        } else {
          px = p.x + (ix - p.x) * 0.12 * progress;
          py = p.y + (iy - p.y) * 0.12 * progress;
        }
      } else if (category === 'tactical-foul') {
        if (p.id === victim.id) {
          px = ix + (f <= impactFrameOffset ? tFromImpact * 5.0 * dir : 0.25 * dir);
          py = iy;
        } else if (p.id === offender.id) {
          // Chasing closely behind and grabbing shirt at impact
          px =
            ix -
            dir * 0.85 +
            (f <= impactFrameOffset ? tFromImpact * 4.4 * dir : 0.15 * dir);
          py = iy + 0.22;
        } else {
          px = p.x + (ix - p.x) * 0.12 * progress;
          py = p.y + (iy - p.y) * 0.12 * progress;
        }
      } else if (category === 'handball') {
        if (p.id === offender.id) {
          px = ix + dir * 0.4;
          py = iy;
        } else if (p.id === victim.id) {
          px = ix - dir * 3.8;
          py = iy - 0.5;
        } else {
          px = p.x + (ix - p.x) * 0.12 * progress;
          py = p.y + (iy - p.y) * 0.12 * progress;
        }
      } else {
        // Slide tackle / box challenge
        if (p.id === victim.id) {
          px =
            ix +
            (f <= impactFrameOffset
              ? tFromImpact * 4.8 * dir
              : Math.min(1.4, (f - impactFrameOffset) * 0.12) * dir);
          py = iy + (f > impactFrameOffset ? Math.sin((f - impactFrameOffset) * 0.25) * 0.35 : 0);
        } else if (p.id === offender.id) {
          const approach = Math.min(0, tFromImpact);
          px =
            ix -
            approach * 4.2 +
            (f > impactFrameOffset ? Math.min(1.2, (f - impactFrameOffset) * 0.11) : 0);
          py = iy - approach * 2.4;
        } else {
          px = p.x + (ix - p.x) * 0.12 * progress;
          py = p.y + (iy - p.y) * 0.12 * progress;
        }
      }

      return {
        id: p.id,
        team: p.team,
        number: p.number,
        x: Math.max(1, Math.min(104, px)),
        y: Math.max(1, Math.min(67, py)),
        redCarded: p.redCarded,
        yellowCards: p.yellowCards,
      };
    });

    // Ball track + vertical height Z
    let bx = ix;
    let by = iy;
    let bz = 0;
    if (category === 'offside') {
      if (f <= passFrameOffset) {
        bx = ix - dir * 16;
        by = iy + 5;
        bz = 0;
      } else {
        const u = Math.min(1, (f - passFrameOffset) / 14);
        bx = ix - dir * 16 * (1 - u) + dir * u * 3.2;
        by = iy + 5 * (1 - u);
        bz = Math.sin(u * Math.PI) * 0.85;
      }
    } else if (category === 'handball') {
      if (f <= impactFrameOffset) {
        const u = f / impactFrameOffset;
        bx = ix - dir * 8.5 * (1 - u) + dir * 0.35 * u;
        by = iy - 0.6 * (1 - u) + (handballUnnaturalArm ? 0.55 * u : 0);
        bz = 0.2 + Math.sin(u * Math.PI * 0.65) * 1.25;
      } else {
        const u = (f - impactFrameOffset) / 13;
        bx = ix + dir * 0.35 - dir * u * 3.6;
        by = iy + (handballUnnaturalArm ? 0.55 + u * 2.2 : -u * 1.4);
        bz = Math.max(0, 1.38 * (1 - u * 0.85));
      }
    } else if (f > impactFrameOffset) {
      const post = (f - impactFrameOffset) / 13;
      bx = ix + (ballTouchedFirst ? 4.8 * dir : 1.3 * dir) * post;
      by = iy + (ballTouchedFirst ? -1.4 : -0.35) * post;
      bz = ballTouchedFirst ? Math.sin(Math.min(1, post) * Math.PI) * 0.45 : 0;
    } else {
      bx = ix + tFromImpact * 4.5 * dir;
      by = iy;
      bz = 0;
    }

    replaySnapshot.push({
      tick: f,
      matchClockSec: minute * 60 + f * 0.08,
      ballX: Math.max(1, Math.min(104, bx)),
      ballY: Math.max(1, Math.min(67, by)),
      ballZ: bz,
      players: framePlayers,
      refX,
      refY,
    });
  }

  return {
    id,
    minute,
    category,
    title,
    subtitle,
    teamAtFault: category === 'offside' ? victimTeam : faultTeam,
    offenderId: category === 'offside' ? victim.id : offender.id,
    offenderName: category === 'offside' ? victim.name : offender.name,
    offenderNumber: category === 'offside' ? victim.number : offender.number,
    victimId: category === 'offside' ? offender.id : victim.id,
    victimName: victim.name,
    victimAttacksRight,
    x: ix,
    y: iy,
    inPenaltyBox: isPointInPenaltyBox(ix, iy),
    trueFoul,
    trueCard,
    evidence: {
      ballTouchedFirst,
      contactSeverity,
      isLastDefenderDogso,
      offsideMarginCm,
      handballUnnaturalArm,
      isSimulationDive,
      passFrameOffset,
      impactFrameOffset,
    },
    replaySnapshot,
    resolved: false,
  };
}

export function formatCallLabel(call: FoulDecision, card: CardSanction): string {
  const callTxt =
    call === 'play-on'
      ? 'Play On'
      : call === 'advantage'
      ? 'Advantage'
      : call === 'free-kick'
      ? 'Free Kick'
      : call === 'penalty'
      ? 'Penalty'
      : call === 'offside-flag'
      ? 'Offside'
      : call === 'goal-stands'
      ? 'Goal Stands'
      : 'Disallow Goal';

  if (card === 'none') return callTxt;
  const cardTxt =
    card === 'warning' ? 'Warning' : card === 'yellow' ? 'Yellow Card' : 'Red Card';
  return `${callTxt} + ${cardTxt}`;
}

export function evaluateRefereeDecision(params: {
  incident: PitchIncident;
  call: FoulDecision;
  card: CardSanction;
  usedVar: boolean;
  difficulty: RefereeDifficulty;
  distanceMeters: number;
}): {
  verdict: 'spot-on' | 'acceptable' | 'lenient' | 'harsh' | 'missed';
  pointsDelta: number;
  crowdDelta: number;
  credibilityDelta: number;
  heatDelta: number;
  note: string;
} {
  const { incident, call, card, usedVar, distanceMeters } = params;
  const trueCall = incident.trueFoul;
  const trueCard = incident.trueCard;

  const isGoalCallEquivalent =
    (call === 'goal-stands' && trueCall === 'play-on') ||
    (call === 'play-on' && trueCall === 'goal-stands') ||
    (call === 'disallow-goal' && trueCall === 'offside-flag') ||
    (call === 'offside-flag' && trueCall === 'disallow-goal');

  const isAdvantageValid =
    call === 'advantage' &&
    trueCall === 'free-kick' &&
    !incident.inPenaltyBox &&
    trueCard !== 'red';

  const foulExact = call === trueCall || isGoalCallEquivalent;
  const foulClose = foulExact || isAdvantageValid;

  const posBonus = distanceMeters <= 16 ? 4 : distanceMeters <= 24 ? 2 : 0;
  const varNote = usedVar ? ' (VAR Confirmed)' : '';

  if (foulExact && card === trueCard) {
    return {
      verdict: 'spot-on',
      pointsDelta: 100 + posBonus + (usedVar ? 15 : 0),
      crowdDelta: 5,
      credibilityDelta: 4,
      heatDelta: -8,
      note: `Textbook FIFA call${varNote}!`,
    };
  }

  if (foulClose) {
    // Call right, check card tolerance
    const cardTier = (c: CardSanction) =>
      c === 'none' ? 0 : c === 'warning' ? 1 : c === 'yellow' ? 2 : 3;
    const diff = cardTier(card) - cardTier(trueCard);

    if (Math.abs(diff) <= 1 && !(trueCard === 'red' && card !== 'red')) {
      return {
        verdict: 'acceptable',
        pointsDelta: 72 + posBonus,
        crowdDelta: 2,
        credibilityDelta: 1,
        heatDelta: -2,
        note:
          diff < 0
            ? `Right foul decision${varNote}, slightly lenient on the card.`
            : `Right foul decision${varNote}, strict management.`,
      };
    }

    if (diff < 0) {
      return {
        verdict: 'lenient',
        pointsDelta: 35,
        crowdDelta: -4,
        credibilityDelta: -5,
        heatDelta: 14,
        note: `Correct restart, but missed a mandatory ${trueCard.toUpperCase()} card!`,
      };
    }

    return {
      verdict: 'harsh',
      pointsDelta: 30,
      crowdDelta: -6,
      credibilityDelta: -6,
      heatDelta: 16,
      note: `Foul was right, but flashing a ${card.toUpperCase()} card was overly harsh.`,
    };
  }

  // Wrong foul restart (e.g., gave Penalty for dive, or waved play-on for stonewall penalty)
  return {
    verdict: 'missed',
    pointsDelta: 0,
    crowdDelta: -11,
    credibilityDelta: -12,
    heatDelta: 24,
    note: `Key match error: true call was ${formatCallLabel(trueCall, trueCard)}.`,
  };
}
