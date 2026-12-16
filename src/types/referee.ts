export type RefereeMode = 'standard' | 'derby' | 'cup-final' | 'var-gauntlet';

export type RefereeWeather = 'auto' | 'clear' | 'rain' | 'fog';

export type RefereeDifficulty = 'rookie' | 'league' | 'champions' | 'world-final';

export type RefereePhase = 'lobby' | 'playing' | 'halftime' | 'finished';

export type IncidentCategory =
  | 'tackle'
  | 'penalty-box'
  | 'offside'
  | 'handball'
  | 'tactical-foul'
  | 'simulation'
  | 'dissent';

export type FoulDecision =
  | 'play-on'
  | 'advantage'
  | 'free-kick'
  | 'penalty'
  | 'offside-flag'
  | 'goal-stands'
  | 'disallow-goal';

export type CardSanction = 'none' | 'warning' | 'yellow' | 'red';

export interface SimPlayer {
  id: string;
  team: 'home' | 'away';
  number: number;
  name: string;
  role: 'gk' | 'def' | 'mid' | 'fwd';
  x: number; // pitch coords: 0..105 meters
  y: number; // pitch coords: 0..68 meters
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  yellowCards: number;
  redCarded: boolean;
  frustration: number; // 0..100
  diveFlash: number;
}

export interface ReplayFrame {
  tick: number;
  matchClockSec: number;
  ballX: number;
  ballY: number;
  ballZ: number;
  passerX?: number;
  passerY?: number;
  players: {
    id: string;
    team: 'home' | 'away';
    number: number;
    x: number;
    y: number;
    redCarded: boolean;
    yellowCards: number;
  }[];
  refX: number;
  refY: number;
}

export interface PitchIncident {
  id: string;
  minute: number;
  category: IncidentCategory;
  title: string;
  subtitle: string;
  teamAtFault: 'home' | 'away';
  offenderId: string;
  offenderName: string;
  offenderNumber: number;
  victimId: string;
  victimName: string;
  victimAttacksRight?: boolean;
  x: number; // pitch meter X (0..105)
  y: number; // pitch meter Y (0..68)
  inPenaltyBox: boolean;
  // Ground-truth physics evidence (revealed in VAR / post-match assessor)
  trueFoul: FoulDecision;
  trueCard: CardSanction;
  evidence: {
    ballTouchedFirst: boolean;
    contactSeverity: number; // 0..100
    isLastDefenderDogso: boolean;
    offsideMarginCm: number; // negative = onside, positive = offside
    handballUnnaturalArm: boolean;
    isSimulationDive: boolean;
    passFrameOffset: number; // index inside replaySnapshot
    impactFrameOffset: number;
  };
  replaySnapshot: ReplayFrame[];
  resolved: boolean;
  advantageExpiresAtSec?: number;
  playerDecision?: {
    call: FoulDecision;
    card: CardSanction;
    usedVar: boolean;
    verdict: 'spot-on' | 'acceptable' | 'lenient' | 'harsh' | 'missed';
    pointsDelta: number;
    note: string;
  };
}

export interface MatchIncidentLogEntry {
  id: string;
  minute: number;
  title: string;
  userCallLabel: string;
  trueCallLabel: string;
  verdict: 'spot-on' | 'acceptable' | 'lenient' | 'harsh' | 'missed';
  usedVar: boolean;
  note: string;
}

export interface RefereeHudSnapshot {
  mode: RefereeMode;
  difficulty: RefereeDifficulty;
  weatherActive: 'clear' | 'rain' | 'fog';
  matchMinute: number; // 0..90+
  half: 1 | 2;
  addedTimeMin: number;
  pendingStoppageSec: number;
  homeScore: number;
  awayScore: number;
  homeRedCount: number;
  awayRedCount: number;
  homeHeat: number; // 0..100
  awayHeat: number; // 0..100
  homeManagerMood: 'calm' | 'agitated' | 'furious' | 'sent-off';
  awayManagerMood: 'calm' | 'agitated' | 'furious' | 'sent-off';
  crowdRespect: number; // 0..100
  credibility: number; // 0..100
  refStamina: number; // 0..100
  refDistanceMeters?: number;
  autoTrackRef: boolean;
  activeIncident: PitchIncident | null;
  incidentWindowLeft: number;
  incidentWindowMax: number;
  targetRelativeAngleRad: number;
  radarData?: {
    ballX: number;
    ballY: number;
    refX: number;
    refY: number;
    refYaw: number;
    incX?: number;
    incY?: number;
    homeDots: { x: number; y: number }[];
    awayDots: { x: number; y: number }[];
  };
  advantageActive: boolean;
  advantageTeam: 'home' | 'away' | null;
  advantageSecondsLeft: number;
  whistlePaused: boolean;
  varOpen: boolean;
  varWalkingToBooth: boolean;
  // Interactive Field Referee Mechanics
  freeKickWallPending: boolean;
  sprayApplied: boolean;
  swarmActive: boolean;
  swarmTeam: 'home' | 'away' | null;
  injuredPlayerPending: boolean;
  injuredPlayerName: string | null;
  keeperEncroachedPending: boolean;
  headsetAlert: string | null;
  goalLineAlert: { verdict: 'GOAL' | 'NO GOAL'; marginMm: number } | null;
  shootoutActive: boolean;
  shootoutHome: number;
  shootoutAway: number;
  shootoutRound: number;
  decisionsTotal: number;
  decisionsCorrect: number;
  varOverturns: number;
  yellowsIssued: number;
  redsIssued: number;
  penaltiesAwarded: number;
  gauntletIndex: number;
  gauntletTotal: number;
  liveBanner: string;
  liveSubtext: string;
  incidentLog: MatchIncidentLogEntry[];
}

export interface RefereeMatchSummary {
  mode: RefereeMode;
  difficulty: RefereeDifficulty;
  finalScoreText: string;
  grade: 'S+' | 'A' | 'B' | 'C' | 'D';
  accuracyPct: number;
  decisionsCorrect: number;
  decisionsTotal: number;
  varOverturns: number;
  yellowsIssued: number;
  redsIssued: number;
  penaltiesAwarded: number;
  positioningPct: number;
  crowdRespect: number;
  xpEarned: number;
  incidentLog: MatchIncidentLogEntry[];
}

export type RefereeKitId =
  | 'fifa-yellow'
  | 'obsidian-pro'
  | 'sky-official'
  | 'crimson-elite'
  | 'emerald-gold'
  | 'violet-var'
  | 'frost-silver';

export interface RefereeKitSpec {
  id: RefereeKitId;
  name: string;
  subtitle: string;
  jerseyHex: string;
  jerseyNum: number;
  unlockCostXp?: number;
}

export const REFEREE_KITS: RefereeKitSpec[] = [
  {
    id: 'fifa-yellow',
    name: 'Premier Yellow',
    subtitle: 'Classic high-vis match official jersey',
    jerseyHex: '#FACC15',
    jerseyNum: 0xfacc15,
  },
  {
    id: 'obsidian-pro',
    name: 'Obsidian Pro',
    subtitle: 'Stealth slate tournament kit',
    jerseyHex: '#27272A',
    jerseyNum: 0x27272a,
    unlockCostXp: 110,
  },
  {
    id: 'sky-official',
    name: 'Continental Cyan',
    subtitle: 'European night floodlight blue kit',
    jerseyHex: '#0EA5E9',
    jerseyNum: 0x0ea5e9,
    unlockCostXp: 170,
  },
  {
    id: 'crimson-elite',
    name: 'Champions Crimson',
    subtitle: 'High-stakes derby scarlet jersey',
    jerseyHex: '#DC2626',
    jerseyNum: 0xdc2626,
    unlockCostXp: 230,
  },
  {
    id: 'emerald-gold',
    name: 'World Final Emerald',
    subtitle: 'Prestige emerald official kit',
    jerseyHex: '#059669',
    jerseyNum: 0x059669,
    unlockCostXp: 310,
  },
  {
    id: 'violet-var',
    name: 'VAR Command Violet',
    subtitle: 'High-tech purple & gold official jersey',
    jerseyHex: '#7C3AED',
    jerseyNum: 0x7c3aed,
    unlockCostXp: 200,
  },
  {
    id: 'frost-silver',
    name: 'Champions Silver',
    subtitle: 'Sleek platinum winter matchday kit',
    jerseyHex: '#CBD5E1',
    jerseyNum: 0xcbd5e1,
    unlockCostXp: 270,
  },
];

export interface StoredRefereeProgress {
  selectedMode: RefereeMode;
  selectedDifficulty: RefereeDifficulty;
  selectedKitId?: RefereeKitId;
  matchesOfficiated: number;
  perfectGradeMatches: number;
  totalDecisions: number;
  correctDecisions: number;
  varOverturns: number;
  yellowsIssued: number;
  redsIssued: number;
  penaltiesCalled: number;
  bestAccuracyPct: number;
  xpPoints: number;
}

export const REFEREE_MODE_SPECS: {
  id: RefereeMode;
  title: string;
  badge: string;
  description: string;
  durationLabel: string;
}[] = [
  {
    id: 'standard',
    title: 'Premier League Match',
    badge: '90 Min Sim',
    description:
      'Full two-half match with balanced tempo, offside traps, tactical fouls, advantage play, and stoppage time management.',
    durationLabel: '~3 min',
  },
  {
    id: 'derby',
    title: 'Rivalry Derby Fever',
    badge: 'High Temper',
    description:
      'Heated local derby with aggressive tackles, touchline manager protests, diving simulations, and flaring tempers.',
    durationLabel: '~3 min',
  },
  {
    id: 'cup-final',
    title: 'Champions Cup Final',
    badge: 'Strict Laws',
    description:
      'High-stakes European final under ruthless assessor scrutiny. Zero margin for missed DOGSO reds or penalty calls.',
    durationLabel: '~3.5 min',
  },
  {
    id: 'var-gauntlet',
    title: 'VAR Crisis Gauntlet',
    badge: '10 Flashpoints',
    description:
      'Back-to-back high-pressure VAR & live pitch dilemmas: millimeter offsides, handball silhouettes, dives, and box fouls.',
    durationLabel: '~2 min',
  },
];

export const REFEREE_DIFFICULTIES: {
  id: RefereeDifficulty;
  label: string;
  tempoMul: number;
  decisionWindowSec: number;
  strictness: number;
}[] = [
  {
    id: 'rookie',
    label: 'Academy',
    tempoMul: 0.85,
    decisionWindowSec: 10.0,
    strictness: 0.72,
  },
  {
    id: 'league',
    label: 'League Official',
    tempoMul: 1.0,
    decisionWindowSec: 8.0,
    strictness: 0.86,
  },
  {
    id: 'champions',
    label: 'Continental',
    tempoMul: 1.15,
    decisionWindowSec: 6.5,
    strictness: 0.96,
  },
  {
    id: 'world-final',
    label: 'FIFA Final',
    tempoMul: 1.28,
    decisionWindowSec: 5.2,
    strictness: 1.08,
  },
];
