export type BrawlFighterId = 'vanguard' | 'volt' | 'kaze' | 'titan' | 'pyra';

export type BrawlStageId = 'sanctum' | 'colosseum' | 'skyship' | 'foundry';

export type BrawlBotDifficulty = 'rookie' | 'brawler' | 'veteran' | 'ace';

export type BrawlMatchMode = '1v1' | 'ffa3' | 'ffa4' | 'team2v2';

export interface BrawlSpecialKit {
  neutralName: string;
  neutralDesc: string;
  sideName: string;
  sideDesc: string;
  upName: string;
  upDesc: string;
  downName: string;
  downDesc: string;
}

export interface BrawlFighterDef {
  id: BrawlFighterId;
  name: string;
  title: string;
  archetype: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  weaponKind: 'sword' | 'gauntlets' | 'daggers' | 'hammer' | 'orbs';
  weight: number; // 100 = standard, higher = harder to launch
  walkSpeed: number; // px/s
  airSpeed: number; // px/s
  jumpVel: number; // negative upward px/s
  doubleJumpVel: number;
  maxJumps: number;
  gravity: number;
  fastFallMult: number;
  damageMult: number;
  knockbackMult: number;
  width: number;
  height: number;
  stats: {
    speed: number; // 1-10
    power: number; // 1-10
    weight: number; // 1-10
    recovery: number; // 1-10
  };
  specials: BrawlSpecialKit;
}

export interface BrawlPlatformDef {
  id: string;
  x: number; // center X in arena world coords (-800..800)
  y: number; // top surface Y (0 = main floor baseline)
  width: number;
  thickness: number;
  passThrough: boolean; // true = thin platform you can jump through & drop down
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  moveSpeed?: number;
  movePhase?: number;
}

export interface BrawlStageDef {
  id: BrawlStageId;
  name: string;
  subtitle: string;
  description: string;
  skyTop: string;
  skyBottom: string;
  accentGlow: string;
  deckColor: string;
  deckTrimColor: string;
  platformColor: string;
  blastZone: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
  spawnPoints: { x: number; y: number; facing: 1 | -1 }[];
  platforms: BrawlPlatformDef[];
}

export interface BrawlSlotConfig {
  id: string;
  isHuman: boolean;
  team: 1 | 2;
  fighterId: BrawlFighterId;
  difficulty: BrawlBotDifficulty;
  label: string;
}

export interface BrawlMatchConfig {
  mode: BrawlMatchMode;
  stageId: BrawlStageId;
  stocks: number;
  timeLimitSec: number; // 0 = Stock Only (no timer)
  botDifficulty: BrawlBotDifficulty;
  slots: BrawlSlotConfig[];
}

export interface BrawlFighterSummary {
  slotId: string;
  label: string;
  fighterId: BrawlFighterId;
  isHuman: boolean;
  team: 1 | 2;
  kos: number;
  falls: number;
  damageDealt: number;
  remainingStocks: number;
  damagePercent: number;
  placement: number;
}

export interface BrawlMatchResult {
  winnerSlotId: string | null;
  winnerTeam: 1 | 2 | null;
  humanWon: boolean;
  humanKos: number;
  humanDamageDealt: number;
  durationSec: number;
  mode: BrawlMatchMode;
  stageId: BrawlStageId;
  botDifficulty: BrawlBotDifficulty;
  standings: BrawlFighterSummary[];
}

export interface BrawlLiveFighterHud {
  slotId: string;
  label: string;
  fighterId: BrawlFighterId;
  isHuman: boolean;
  team: 1 | 2;
  stocks: number;
  damagePercent: number;
  kos: number;
  eliminated: boolean;
  shieldHealth: number;
}

export interface StoredBrawlProgress {
  selectedFighterId: BrawlFighterId;
  selectedStageId: BrawlStageId;
  selectedMode: BrawlMatchMode;
  selectedDifficulty: BrawlBotDifficulty;
  selectedStocks: number;
  matchesPlayed: number;
  wins: number;
  totalKos: number;
  highestDamageMatch: number;
  bestAceStreak: number;
  currentAceStreak: number;
}
