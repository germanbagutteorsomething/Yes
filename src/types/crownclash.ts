export type CrownClashPhase = 'menu' | 'battle' | 'paused' | 'result';

export type CrownClashMenuTab = 'battle' | 'deck' | 'arenas' | 'shop';

export type CrownClashTeam = 'player' | 'enemy';

export type CrownClashCardKind = 'troop' | 'building' | 'spell';

export type CrownClashRarity = 'common' | 'rare' | 'epic';

export type CrownClashTargetType = 'ground' | 'air' | 'both' | 'buildings';

export type CrownClashCardId =
  | 'knight'
  | 'archers'
  | 'giant'
  | 'goblins'
  | 'musketeer'
  | 'babydragon'
  | 'hogrider'
  | 'valkyrie'
  | 'skarmy'
  | 'cannon'
  | 'fireball'
  | 'zap'
  | 'pekka'
  | 'wizard'
  | 'minions'
  | 'prince'
  | 'witch'
  | 'golem'
  | 'tesla'
  | 'freeze';

export type CrownClashArenaId = 'courtyard' | 'stonekeep' | 'rivercitadel' | 'royalsummit';

export interface CrownClashCardDef {
  id: CrownClashCardId;
  name: string;
  shortName: string;
  kind: CrownClashCardKind;
  rarity: CrownClashRarity;
  cost: number;
  count: number;
  role: string;
  description: string;
  // Base stats at Level 1 (troops & buildings)
  hp: number;
  damage: number;
  attackSpeed: number; // hits per second
  range: number; // in grid tiles (1 tile = ~unit width)
  moveSpeed: number; // tiles per second (0 for buildings)
  radius: number; // collision radius in tiles
  isFlying: boolean;
  canJumpRiver?: boolean;
  targetType: CrownClashTargetType;
  splashRadius?: number; // 0/undefined for single target
  lifetimeSec?: number; // for buildings
  // Spell properties
  spellRadius?: number;
  stunSec?: number;
  freezeSec?: number;
  knockback?: number;
  summonIntervalSec?: number;
  chargeDistance?: number;
  projectileSpeed?: number; // tiles/sec (0/undefined for melee/instant)
  projectileKind?: 'arrow' | 'bolt' | 'fireball' | 'cannonball' | 'flame' | 'arcane' | 'electric' | 'impbolt';
  // Visual styling tokens (matching 3D unit rendering & card frames)
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  cardBg: string;
}

export interface CrownClashArenaDef {
  id: CrownClashArenaId;
  index: number;
  name: string;
  trophiesRequired: number;
  aiName: string;
  aiThinkSec: number; // base reaction cadence
  aiCardLevel: number;
  rewardGoldWin: number;
  rewardGoldDraw: number;
  rewardTrophiesWin: number;
  rewardTrophiesLoss: number;
  palette: {
    grassA: string;
    grassB: string;
    grassEdge: string;
    pathStone: string;
    wallOuter: string;
    wallInner: string;
    riverDeep: string;
    riverMid: string;
    riverFoam: string;
    bridgeTop: string;
    bridgeTrim: string;
    shadowColor: string;
  };
}

export interface CrownClashTower {
  id: string;
  team: CrownClashTeam;
  kind: 'king' | 'princess_left' | 'princess_right';
  x: number; // logical grid 0..18
  y: number; // logical grid 0..32
  hp: number;
  maxHp: number;
  radius: number;
  range: number;
  damage: number;
  attackSpeed: number;
  cooldown: number;
  active: boolean; // king wakes up on damage or princess fall
  hitFlash: number;
  freezeTimer?: number;
  turretAngle: number;
  destroyed: boolean;
  recoil: number;
}

export interface CrownClashEntity {
  id: number;
  team: CrownClashTeam;
  cardId: CrownClashCardId;
  kind: 'troop' | 'building';
  level: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackSpeed: number;
  range: number;
  moveSpeed: number;
  radius: number;
  isFlying: boolean;
  canJumpRiver: boolean;
  targetType: CrownClashTargetType;
  splashRadius: number;
  projectileSpeed: number;
  projectileKind?: 'arrow' | 'bolt' | 'fireball' | 'cannonball' | 'flame' | 'arcane' | 'electric' | 'impbolt';
  cooldown: number;
  attackAnim: number; // 0..1 swing/recoil animation
  walkPhase: number;
  facing: number; // radians
  hitFlash: number;
  stunTimer: number;
  freezeTimer?: number;
  summonTimer?: number;
  chargeDist?: number;
  charging?: boolean;
  isSubUnit?: boolean; // e.g. Golemite split unit
  spawnTimer: number; // deploy delay before moving/attacking
  lifeTimer?: number;
  maxLife?: number;
  jumpProgress: number; // 0..1 while hog jumps river
  jumping: boolean;
  targetId: string | number | null;
}

export interface CrownClashProjectile {
  id: number;
  team: CrownClashTeam;
  kind: 'arrow' | 'bolt' | 'fireball' | 'cannonball' | 'flame' | 'arcane' | 'electric' | 'impbolt' | 'spell_fireball';
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetEntityId?: number | string | null;
  progress: number;
  duration: number;
  damage: number;
  splashRadius: number;
  knockback: number;
  arcHeight: number;
}

export interface CrownClashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  alpha: number;
  kind: 'circle' | 'spark' | 'ring' | 'smoke' | 'debris' | 'crown';
  ringMaxRadius?: number;
}

export interface CrownClashFloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export interface CrownClashSpellFlash {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  kind: 'fireball' | 'zap' | 'freeze';
}

export interface CrownClashMatchResult {
  outcome: 'win' | 'loss' | 'draw';
  playerCrowns: number;
  enemyCrowns: number;
  trophyDelta: number;
  goldEarned: number;
  arenaId: CrownClashArenaId;
  durationSec: number;
  enemyName: string;
  chestEarned: 'none' | 'wooden' | 'silver' | 'golden';
}

export interface CrownClashHudSnapshot {
  phase: CrownClashPhase;
  timeRemainingSec: number;
  isOvertime: boolean;
  isDoubleElixir: boolean;
  playerElixir: number;
  maxElixir: number;
  playerCrowns: number;
  enemyCrowns: number;
  enemyName: string;
  arenaId: CrownClashArenaId;
  hand: CrownClashCardId[];
  nextCard: CrownClashCardId;
  selectedHandIndex: number | null;
  playerTowersAlive: { king: boolean; left: boolean; right: boolean };
  enemyTowersAlive: { king: boolean; left: boolean; right: boolean };
  enemyTowerHpTotal: number;
  playerTowerHpTotal: number;
  muted: boolean;
}

export interface CrownClashProgressStats {
  trophies: number;
  bestTrophies: number;
  wins: number;
  losses: number;
  draws: number;
  totalCrowns: number;
  gold: number;
  deck: CrownClashCardId[];
  unlockedCards: CrownClashCardId[];
  cardLevels: Record<CrownClashCardId, number>;
  selectedArena: CrownClashArenaId;
  chests: {
    wooden: number;
    silver: number;
    golden: number;
  };
  soundEnabled: boolean;
  musicEnabled: boolean;
}

export interface CrownClashChestReward {
  progress: CrownClashProgressStats;
  goldReward: number;
  bonusCardId: CrownClashCardId;
  isNewUnlock: boolean;
  newLevel: number;
}
