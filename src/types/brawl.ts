export type BrawlFighterId =
  | 'vanguard'
  | 'volt'
  | 'kaze'
  | 'titan'
  | 'pyra'
  | 'cryo'
  | 'bramble'
  | 'echo';

export type BrawlStageId =
  | 'sanctum'
  | 'colosseum'
  | 'skyship'
  | 'foundry'
  | 'volcano'
  | 'dojo'
  | 'glacier';

export type BrawlBotDifficulty = 'rookie' | 'brawler' | 'veteran' | 'ace';

export type BrawlMatchMode =
  | '1v1'
  | 'ffa3'
  | 'ffa4'
  | 'team2v2'
  | 'arcade'
  | 'koth'
  | 'survival'
  | 'stamina'
  | 'training';

export type BrawlTrainingBotMode = 'stand' | 'jump' | 'shield' | 'attack';

export interface BrawlMutators {
  lowGravity: boolean;
  turboSpeed: boolean;
  giantMode: boolean;
  suddenDeathStart: boolean;
}

export interface BrawlTouchConfig {
  padStyle: 'stick' | 'slide' | 'dpad';
  deckDocked: boolean;
  tapJump: boolean;
  buttonScale: number;
  opacity: number;
  showRecoveryMacro: boolean;
  showGrabButton: boolean;
  showTauntButton: boolean;
}

export interface BrawlFighterPalette {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  unlockType: 'default' | 'kos' | 'wins' | 'arcade';
  unlockTarget: number;
  unlockLabel: string;
}

export interface BrawlSpecialKit {
  neutralName: string;
  neutralDesc: string;
  sideName: string;
  sideDesc: string;
  upName: string;
  upDesc: string;
  downName: string;
  downDesc: string;
  ultimateName: string;
  ultimateDesc: string;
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
  weaponKind:
    | 'sword'
    | 'gauntlets'
    | 'daggers'
    | 'hammer'
    | 'orbs'
    | 'staff'
    | 'whip'
    | 'bow';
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
  hazardKind?: 'lava' | 'walls' | 'ice';
  hazardLabel?: string;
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
  paletteId?: string;
  difficulty: BrawlBotDifficulty;
  label: string;
  isBoss?: boolean;
  scale?: number;
  overrideStocks?: number;
}

export interface BrawlMatchConfig {
  mode: BrawlMatchMode;
  stageId: BrawlStageId;
  stocks: number;
  timeLimitSec: number; // 0 = Stock Only (no timer)
  botDifficulty: BrawlBotDifficulty;
  itemsEnabled: boolean;
  hazardsEnabled: boolean;
  mutators?: BrawlMutators;
  staminaHp?: number;
  arcadeStageIndex?: number; // 1..5
  trainingBotMode?: BrawlTrainingBotMode;
  showHitboxes?: boolean;
  slots: BrawlSlotConfig[];
}

export interface BrawlFighterSummary {
  slotId: string;
  label: string;
  fighterId: BrawlFighterId;
  paletteId?: string;
  isHuman: boolean;
  team: 1 | 2;
  kos: number;
  falls: number;
  damageDealt: number;
  remainingStocks: number;
  damagePercent: number;
  placement: number;
  kothScore?: number;
  staminaHp?: number;
}

export interface BrawlMatchHighlights {
  topDamageLabel: string;
  topDamageValue: number;
  maxLaunchSpeed: number;
  fastestKoSec: number | null;
  ultimatesLanded: number;
  itemsUsed: number;
  suddenDeathTriggered: boolean;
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
  arcadeStageIndex?: number;
  survivalWaveReached?: number;
  highlights: BrawlMatchHighlights;
  standings: BrawlFighterSummary[];
}

export interface BrawlLiveFighterHud {
  slotId: string;
  label: string;
  fighterId: BrawlFighterId;
  paletteId?: string;
  isHuman: boolean;
  isBoss?: boolean;
  team: 1 | 2;
  stocks: number;
  damagePercent: number;
  staminaHp?: number;
  staminaMaxHp?: number;
  kos: number;
  eliminated: boolean;
  shieldHealth: number;
  ultimateCharge: number; // 0..100
  chilledTimer: number;
  kothScore: number;
  survivalWave?: number;
  hasBat?: boolean;
  hasStar?: boolean;
}

export interface BrawlFighterMastery {
  wins: number;
  kos: number;
  damage: number;
  matches: number;
}

export interface StoredBrawlProgress {
  selectedFighterId: BrawlFighterId;
  selectedStageId: BrawlStageId;
  selectedMode: BrawlMatchMode;
  selectedDifficulty: BrawlBotDifficulty;
  selectedStocks: number;
  itemsEnabled: boolean;
  hazardsEnabled: boolean;
  mutators: BrawlMutators;
  touchConfig: BrawlTouchConfig;
  matchesPlayed: number;
  wins: number;
  totalKos: number;
  highestDamageMatch: number;
  bestAceStreak: number;
  currentAceStreak: number;
  arcadeClears: number;
  arcadeBestTimeSec: number | null;
  bestSurvivalWave: number;
  selectedPalettes: Partial<Record<BrawlFighterId, string>>;
  fighterMastery: Partial<Record<BrawlFighterId, BrawlFighterMastery>>;
}
