export type StrikerMode = 'duel' | 'freekick' | 'blitz' | 'pass-and-play';

export type StrikerDifficulty = 'amateur' | 'club' | 'pro' | 'world-class';

export type StrikerStadiumTheme =
  | 'night-floodlights'
  | 'golden-hour'
  | 'daylight-cup'
  | 'aurora-night'
  | 'midnight-violet'
  | 'winter-frost';

export type StrikerBallId =
  | 'classic-telstar'
  | 'hyper-emerald'
  | 'solar-pro'
  | 'obsidian-gold'
  | 'imperial-ruby'
  | 'arctic-glacier'
  | 'neon-prism'
  | 'gold-trophy'
  | 'emerald-viper';

export type StrikerCameraMode = 'striker' | 'broadcast' | 'keeper';

export type DiveZone =
  | 'top-left'
  | 'bottom-left'
  | 'center'
  | 'top-right'
  | 'bottom-right';

export type StrikerPhase =
  | 'setup'
  | 'aiming'
  | 'keeper-ready'
  | 'ball-in-flight'
  | 'shot-result'
  | 'replay'
  | 'finished';

export type StrikerTurnRole = 'player-shoot' | 'player-keep' | 'p2-shoot' | 'p2-keep';

export type KickOutcome = 'goal' | 'top-bins' | 'saved' | 'post-out' | 'missed';

export interface StrikerBallSpec {
  id: StrikerBallId;
  name: string;
  subtitle: string;
  primaryHex: string;
  panelHex: string;
  accentHex: string;
  seamHex: string;
  unlockCostXp?: number;
}

export const STRIKER_BALLS: StrikerBallSpec[] = [
  {
    id: 'classic-telstar',
    name: 'Classic Matchday',
    subtitle: 'Crisp white & obsidian pentagons',
    primaryHex: '#f8fafc',
    panelHex: '#18181b',
    accentHex: '#10b981',
    seamHex: '#cbd5e1',
  },
  {
    id: 'hyper-emerald',
    name: 'SquareEight Pro',
    subtitle: 'Tournament pearl & emerald chevrons',
    primaryHex: '#f1f5f9',
    panelHex: '#047857',
    accentHex: '#34d399',
    seamHex: '#064e3b',
  },
  {
    id: 'solar-pro',
    name: 'Cup Final Solar',
    subtitle: 'High-visibility amber & crimson flight',
    primaryHex: '#fef3c7',
    panelHex: '#dc2626',
    accentHex: '#f59e0b',
    seamHex: '#78350f',
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    subtitle: 'Night cup matte carbon & 24k trim',
    primaryHex: '#1c1917',
    panelHex: '#d97706',
    accentHex: '#fde047',
    seamHex: '#f59e0b',
  },
  {
    id: 'imperial-ruby',
    name: 'Imperial Ruby',
    subtitle: 'Crimson velvet & champagne gold trim',
    primaryHex: '#fff1f2',
    panelHex: '#9f1239',
    accentHex: '#fbbf24',
    seamHex: '#4c0519',
    unlockCostXp: 140,
  },
  {
    id: 'arctic-glacier',
    name: 'Arctic Glacier',
    subtitle: 'Frosted pearl & ice-blue tracer seams',
    primaryHex: '#f0f9ff',
    panelHex: '#0369a1',
    accentHex: '#38bdf8',
    seamHex: '#0c4a6e',
    unlockCostXp: 210,
  },
  {
    id: 'neon-prism',
    name: 'Cyber Prism Pro',
    subtitle: 'Stealth carbon & electric cyan-rose rings',
    primaryHex: '#0f172a',
    panelHex: '#22d3ee',
    accentHex: '#f472b6',
    seamHex: '#38bdf8',
    unlockCostXp: 300,
  },
  {
    id: 'gold-trophy',
    name: 'Championship Gold',
    subtitle: '24k metallic trophy gold & ivory leather',
    primaryHex: '#fef9c3',
    panelHex: '#ca8a04',
    accentHex: '#facc15',
    seamHex: '#713f12',
    unlockCostXp: 260,
  },
  {
    id: 'emerald-viper',
    name: 'Emerald Viper Pro',
    subtitle: 'Matte slate leather & razor emerald fins',
    primaryHex: '#0f172a',
    panelHex: '#10b981',
    accentHex: '#6ee7b7',
    seamHex: '#064e3b',
    unlockCostXp: 340,
  },
];

export const STRIKER_STADIUM_THEMES: {
  id: StrikerStadiumTheme;
  label: string;
  subtitle: string;
  unlockCostXp?: number;
}[] = [
  {
    id: 'night-floodlights',
    label: 'Night Floodlights',
    subtitle: 'Electric stadium towers & crisp turf',
  },
  {
    id: 'golden-hour',
    label: 'Golden Hour',
    subtitle: 'Warm amber sunset & long shadows',
  },
  {
    id: 'daylight-cup',
    label: 'Daylight Cup',
    subtitle: 'Clear afternoon sky & high contrast',
  },
  {
    id: 'aurora-night',
    label: 'Aurora Derby Lights',
    subtitle: 'Polar emerald-teal sky & ice floodlights',
    unlockCostXp: 220,
  },
  {
    id: 'midnight-violet',
    label: 'Champions Violet',
    subtitle: 'Deep indigo sky & electric purple stadium lights',
    unlockCostXp: 280,
  },
  {
    id: 'winter-frost',
    label: 'Alpine Snowlights',
    subtitle: 'Crisp icy twilight & bright winter floodlights',
    unlockCostXp: 330,
  },
];

export const STRIKER_DIFFICULTIES: {
  id: StrikerDifficulty;
  label: string;
  keeperSpeed: number;
  keeperReadSkill: number;
  aiShotPower: number;
  aiShotAccuracy: number;
}[] = [
  {
    id: 'amateur',
    label: 'Amateur',
    keeperSpeed: 4.8,
    keeperReadSkill: 0.42,
    aiShotPower: 0.74,
    aiShotAccuracy: 0.56,
  },
  {
    id: 'club',
    label: 'Club',
    keeperSpeed: 6.2,
    keeperReadSkill: 0.62,
    aiShotPower: 0.84,
    aiShotAccuracy: 0.72,
  },
  {
    id: 'pro',
    label: 'Pro',
    keeperSpeed: 7.5,
    keeperReadSkill: 0.79,
    aiShotPower: 0.93,
    aiShotAccuracy: 0.85,
  },
  {
    id: 'world-class',
    label: 'World Class',
    keeperSpeed: 8.8,
    keeperReadSkill: 0.91,
    aiShotPower: 0.99,
    aiShotAccuracy: 0.94,
  },
];

export interface KickTelemetry {
  spotX: number;
  spotZ: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  windX: number;
  windZ: number;
  gkDiveZone: DiveZone;
  gkDiveDelay: number;
  wallCount: number;
  wallX: number;
  wallZ: number;
  targetSide: 'left' | 'right' | null;
  outcome: KickOutcome;
  speedKmh: number;
  curveIndex: number;
  isPlayerShot: boolean;
}

export interface StrikerMatchSummary {
  winner: 'p1' | 'ai' | 'p2' | 'complete';
  headline: string;
  finalScoreText: string;
  goalsScored: number;
  shotsTaken: number;
  savesMade: number;
  topBinsCount: number;
  bestShotSpeedKmh: number;
  freeKickPoints: number;
  bestStreak: number;
  xpEarned: number;
}

export interface StrikerHudSnapshot {
  mode: StrikerMode;
  phase: StrikerPhase;
  turnRole: StrikerTurnRole;
  round: number;
  maxRounds: number;
  isSuddenDeath: boolean;
  p1Score: number;
  aiScore: number;
  p1History: ('goal' | 'miss' | 'pending')[];
  aiHistory: ('goal' | 'miss' | 'pending')[];
  freeKickScore: number;
  freeKickLives: number;
  freeKickStreak: number;
  freeKickLevel: number;
  blitzTimeLeftSec: number;
  blitzGoals: number;
  blitzCombo: number;
  windMps: number;
  windDirLabel: string;
  kickDistanceM: number;
  lastOutcome: KickOutcome | null;
  lastBannerText: string;
  lastSubText: string;
  lastShotSpeedKmh: number;
  lastCurvePts: number;
  aimPreview: {
    isAiming: boolean;
    powerPct: number;
    curvePct: number;
    liftPct: number;
  };
  keeperWindowRemainingSec: number;
  selectedDive: DiveZone | null;
  passAndPlaySecretReady: boolean;
  canReplay: boolean;
  isReplaying: boolean;
  matchSummary: StrikerMatchSummary | null;
}

export interface StoredStrikerProgress {
  selectedMode: StrikerMode;
  selectedDifficulty: StrikerDifficulty;
  selectedTheme: StrikerStadiumTheme;
  selectedBallId: StrikerBallId;
  matchesPlayed: number;
  duelWins: number;
  goalsScored: number;
  topBinsScored: number;
  savesMade: number;
  bestFreeKickScore: number;
  bestBlitzGoals: number;
  bestShotSpeedKmh: number;
  bestStreak: number;
}
