import type { BoardTheme } from './chess';

export type ArcadeGameId =
  | 'chess'
  | 'ski'
  | 'pool'
  | 'heist'
  | 'drift'
  | 'brawl'
  | 'striker'
  | 'referee'
  | 'sketch'
  | 'hookshot'
  | 'autobahn'
  | 'batcave'
  | 'blockblast'
  | 'brickblitz'
  | 'dinorunner'
  | 'casino'
  | 'pixelpfad'
  | 'metrodash'
  | 'crownclash';

export type DailyChallengeMetric =
  | 'puzzlesSolved'
  | 'chessWins'
  | 'skiRuns'
  | 'skiBestScore'
  | 'poolWins'
  | 'poolBallsPotted'
  | 'heistRuns'
  | 'heistBestScore'
  | 'driftRaces'
  | 'driftBestScore'
  | 'brawlWins'
  | 'brawlKos'
  | 'strikerGoals'
  | 'strikerWins'
  | 'refereeMatches'
  | 'refereeAccurateCalls'
  | 'sketchGuesses'
  | 'sketchWins'
  | 'hookshotDeliveries'
  | 'hookshotMedals'
  | 'autobahnKm'
  | 'autobahnQuests'
  | 'batcaveRuns'
  | 'batcaveBestScore'
  | 'blockblastLines'
  | 'blockblastBestScore'
  | 'brickblitzBricks'
  | 'brickblitzBestScore'
  | 'dinorunnerRuns'
  | 'dinorunnerBestScore'
  | 'casinoRounds'
  | 'casinoBestWin';

export interface DailyChallengeDefinition {
  id: string;
  game: ArcadeGameId;
  title: string;
  description: string;
  metric: DailyChallengeMetric;
  target: number;
  rewardXp: number;
}

export interface PoolCueStyle {
  id: string;
  name: string;
  buttColor: string;
  inlayColor: string;
  shaftColor: string;
  ferruleColor: string;
  unlockCostXp: number;
}

export interface PoolFeltTheme {
  id: string;
  name: string;
  lipHex: string;
  centerHex: string;
  midHex: string;
  edgeHex: string;
  unlockCostXp: number;
}

export type ArcadeUnlockCategory =
  | 'chess-board'
  | 'chess-victory-fx'
  | 'chess-montage-style'
  | 'streak-freeze'
  | 'profile-title'
  | 'pool-cue'
  | 'pool-felt'
  | 'ski-gear'
  | 'drift-livery'
  | 'striker-ball'
  | 'striker-stadium'
  | 'referee-kit'
  | 'brawl-palette'
  | 'sketch-palette'
  | 'heist-pack'
  | 'hookshot-outfit';

export interface ArcadeUnlockItem {
  id: string;
  game: ArcadeGameId;
  category: ArcadeUnlockCategory;
  targetId: string;
  name: string;
  subtitle: string;
  costXp: number;
  previewHex?: [string, string];
}

export interface DailyProgressCounters {
  puzzlesSolved: number;
  chessWins: number;
  skiRuns: number;
  skiBestScore: number;
  poolWins: number;
  poolBallsPotted: number;
  heistRuns: number;
  heistBestScore: number;
  driftRaces: number;
  driftBestScore: number;
  brawlWins: number;
  brawlKos: number;
  strikerGoals: number;
  strikerWins: number;
  refereeMatches: number;
  refereeAccurateCalls: number;
  sketchGuesses: number;
  sketchWins: number;
  hookshotDeliveries: number;
  hookshotMedals: number;
  autobahnKm: number;
  autobahnQuests: number;
  batcaveRuns: number;
  batcaveBestScore: number;
  blockblastLines: number;
  blockblastBestScore: number;
  brickblitzBricks: number;
  brickblitzBestScore: number;
  dinorunnerRuns: number;
  dinorunnerBestScore: number;
  casinoRounds: number;
  casinoBestWin: number;
}

export interface LifetimeProgressCounters {
  puzzlesSolved: number;
  chessWins: number;
  brilliantMoves: number;
  variantsPlayed: string[];
  skiMedals: number;
  poolWins: number;
  driftBestScore: number;
  heistBestCash: number;
  brawlKos: number;
  strikerGoals: number;
  refereeAccurateCalls: number;
  sketchGuesses: number;
  hookshotDeliveries: number;
  autobahnQuests: number;
  batcaveBestScore: number;
  blockblastLines: number;
  brickblitzBricks: number;
  dinorunnerBestScore: number;
  casinoBestWin: number;
}

export interface RankLevel {
  level: number;
  title: string;
  minXp: number;
  maxXp: number;
  iconName: string;
  badgeHex: string;
}

export const RANK_LEVELS: RankLevel[] = [
  { level: 1, title: 'Novice Pawn', minXp: 0, maxXp: 150, iconName: 'pawn', badgeHex: '#78716C' },
  { level: 2, title: 'Scout Knight', minXp: 150, maxXp: 350, iconName: 'knight', badgeHex: '#0284C7' },
  { level: 3, title: 'Club Bishop', minXp: 350, maxXp: 650, iconName: 'bishop', badgeHex: '#059669' },
  { level: 4, title: 'Iron Rook', minXp: 650, maxXp: 1050, iconName: 'rook', badgeHex: '#4F46E5' },
  { level: 5, title: "Queen's Guard", minXp: 1050, maxXp: 1550, iconName: 'queen', badgeHex: '#7C3AED' },
  { level: 6, title: 'Crowned Master', minXp: 1550, maxXp: 2200, iconName: 'crown', badgeHex: '#D97706' },
  { level: 7, title: 'Grand Tactician', minXp: 2200, maxXp: 3000, iconName: 'swords', badgeHex: '#EA580C' },
  { level: 8, title: 'International Master', minXp: 3000, maxXp: 4000, iconName: 'shield', badgeHex: '#DC2626' },
  { level: 9, title: 'Grandmaster', minXp: 4000, maxXp: 5400, iconName: 'trophy', badgeHex: '#059669' },
  { level: 10, title: 'Super Grandmaster', minXp: 5400, maxXp: 7200, iconName: 'zap', badgeHex: '#0891B2' },
  { level: 11, title: 'Arcade Legend', minXp: 7200, maxXp: 9500, iconName: 'flame', badgeHex: '#E11D48' },
  { level: 12, title: 'Immortal Sovereign', minXp: 9500, maxXp: Infinity, iconName: 'sparkles', badgeHex: '#EAB308' },
];

export function getRankLevel(lifetimeXp: number): {
  currentLevel: RankLevel;
  nextLevel: RankLevel | null;
  progressPct: number;
  xpToNext: number;
} {
  let cur = RANK_LEVELS[0];
  for (let i = 0; i < RANK_LEVELS.length; i++) {
    if (lifetimeXp >= RANK_LEVELS[i].minXp) {
      cur = RANK_LEVELS[i];
    }
  }
  const next = cur.level < RANK_LEVELS.length ? RANK_LEVELS[cur.level] : null;
  if (!next) {
    return { currentLevel: cur, nextLevel: null, progressPct: 100, xpToNext: 0 };
  }
  const span = next.minXp - cur.minXp;
  const inSpan = Math.max(0, lifetimeXp - cur.minXp);
  const progressPct = Math.min(100, Math.round((inSpan / span) * 100));
  const xpToNext = Math.max(0, next.minXp - lifetimeXp);
  return { currentLevel: cur, nextLevel: next, progressPct, xpToNext };
}

export type BadgeTier = 'none' | 'bronze' | 'silver' | 'gold' | 'diamond';

export interface TieredBadgeDefinition {
  id: string;
  category: 'tactics' | 'chess' | 'arcade' | 'mastery';
  title: string;
  description: string;
  metricLabel: string;
  thresholds: {
    bronze: number;
    silver: number;
    gold: number;
    diamond: number;
  };
}

export const TIERED_BADGES: TieredBadgeDefinition[] = [
  {
    id: 'puzzle-solver',
    category: 'tactics',
    title: 'Tactical Vision',
    description: 'Solve puzzles across all themes and difficulties',
    metricLabel: 'Puzzles Solved',
    thresholds: { bronze: 5, silver: 20, gold: 50, diamond: 100 },
  },
  {
    id: 'puzzle-streak',
    category: 'tactics',
    title: 'Sharp Reflexes',
    description: 'Reach a tactical puzzle solving streak without a mistake',
    metricLabel: 'Solve Streak',
    thresholds: { bronze: 3, silver: 7, gold: 15, diamond: 30 },
  },
  {
    id: 'puzzle-rush',
    category: 'tactics',
    title: 'Rush Sprinter',
    description: 'Score high in 3-Minute Puzzle Rush sprints',
    metricLabel: 'Best Rush Score',
    thresholds: { bronze: 10, silver: 20, gold: 30, diamond: 45 },
  },
  {
    id: 'chess-victor',
    category: 'chess',
    title: 'Board Conqueror',
    description: 'Win chess games against Stockfish levels, bots, or online opponents',
    metricLabel: 'Chess Victories',
    thresholds: { bronze: 1, silver: 5, gold: 15, diamond: 35 },
  },
  {
    id: 'brilliant-mind',
    category: 'chess',
    title: 'Brilliancy Hunter',
    description: 'Unleash tactical sacrifices and brilliant moves (!!)',
    metricLabel: 'Brilliant Moves',
    thresholds: { bronze: 1, silver: 3, gold: 8, diamond: 15 },
  },
  {
    id: 'variant-explorer',
    category: 'chess',
    title: 'Variant Alchemist',
    description: 'Play matches across distinct chess variants',
    metricLabel: 'Variants Tried',
    thresholds: { bronze: 3, silver: 6, gold: 10, diamond: 15 },
  },
  {
    id: 'daily-grind',
    category: 'mastery',
    title: 'Daily Dedication',
    description: 'Complete and claim daily arcade challenges',
    metricLabel: 'Challenges Claimed',
    thresholds: { bronze: 5, silver: 15, gold: 35, diamond: 75 },
  },
  {
    id: 'streak-keeper',
    category: 'mastery',
    title: 'Daily Streak Flame',
    description: 'Maintain consecutive daily activity streaks',
    metricLabel: 'Days in a Row',
    thresholds: { bronze: 3, silver: 7, gold: 14, diamond: 30 },
  },
  {
    id: 'xp-collector',
    category: 'mastery',
    title: 'XP Sovereign',
    description: 'Accumulate lifetime Arcade XP from all activities',
    metricLabel: 'Lifetime XP',
    thresholds: { bronze: 500, silver: 1500, gold: 4000, diamond: 8000 },
  },
  {
    id: 'shop-patron',
    category: 'mastery',
    title: 'Locker Collector',
    description: 'Unlock cosmetic rewards, cues, kits, and themes in the XP Locker',
    metricLabel: 'Rewards Unlocked',
    thresholds: { bronze: 3, silver: 8, gold: 15, diamond: 25 },
  },
  {
    id: 'ski-carver',
    category: 'arcade',
    title: 'Alpine Stomper',
    description: 'Earn bronze, silver, or gold medals down Cork7 ski slopes',
    metricLabel: 'Ski Medals',
    thresholds: { bronze: 1, silver: 3, gold: 6, diamond: 9 },
  },
  {
    id: 'pool-shark',
    category: 'arcade',
    title: 'Cueist & Hustler',
    description: 'Win 8-Ball & 9-Ball Pool matches against AI or friends',
    metricLabel: 'Pool Wins',
    thresholds: { bronze: 2, silver: 8, gold: 20, diamond: 40 },
  },
  {
    id: 'gt-drifter',
    category: 'arcade',
    title: 'Apex Drifter',
    description: 'Score high single-run drift points in Apex GT 3D',
    metricLabel: 'Best Drift Pts',
    thresholds: { bronze: 5000, silver: 15000, gold: 30000, diamond: 60000 },
  },
  {
    id: 'heist-master',
    category: 'arcade',
    title: 'Metro Kingpin',
    description: 'Escape with large syndicate hauls in Metro Heist',
    metricLabel: 'Best Heist Cash',
    thresholds: { bronze: 5000, silver: 20000, gold: 50000, diamond: 100000 },
  },
  {
    id: 'brawl-brawler',
    category: 'arcade',
    title: 'Skybound Gladiator',
    description: 'Score ring-out KOs against fighters in Skybound Brawl',
    metricLabel: 'Arena KOs',
    thresholds: { bronze: 5, silver: 20, gold: 50, diamond: 100 },
  },
  {
    id: 'striker-ace',
    category: 'arcade',
    title: 'Golden Boot',
    description: 'Bend free kicks and score goals in Striker 3D',
    metricLabel: 'Goals Scored',
    thresholds: { bronze: 5, silver: 15, gold: 35, diamond: 75 },
  },
  {
    id: 'referee-whistle',
    category: 'arcade',
    title: 'Whistle & VAR Pro',
    description: 'Make accurate tackle, foul, and offside calls as referee',
    metricLabel: 'Accurate Calls',
    thresholds: { bronze: 10, silver: 30, gold: 70, diamond: 150 },
  },
  {
    id: 'sketch-artist',
    category: 'arcade',
    title: 'Prompt Prodigy',
    description: 'Guess prompt words correctly in SketchRush Online',
    metricLabel: 'Words Guessed',
    thresholds: { bronze: 5, silver: 15, gold: 35, diamond: 80 },
  },
  {
    id: 'hookshot-courier',
    category: 'arcade',
    title: 'Rooftop Express',
    description: 'Complete timed rooftop deliveries in Hookshot Courier',
    metricLabel: 'Deliveries',
    thresholds: { bronze: 3, silver: 10, gold: 25, diamond: 50 },
  },
  {
    id: 'autobahn-driver',
    category: 'arcade',
    title: 'Autobahn Meister',
    description: 'Complete side quests across Germany in Autobahn Sim',
    metricLabel: 'Quests Done',
    thresholds: { bronze: 2, silver: 6, gold: 15, diamond: 35 },
  },
  {
    id: 'batcave-pilot',
    category: 'arcade',
    title: 'Cavern Echo',
    description: 'Push your high score deeper into the cavern in Bat Cave',
    metricLabel: 'Best Bat Cave Score',
    thresholds: { bronze: 10, silver: 25, gold: 50, diamond: 90 },
  },
  {
    id: 'blockblast-master',
    category: 'arcade',
    title: 'Gem Grid Master',
    description: 'Clear full rows and columns in Block Blast',
    metricLabel: 'Lines Cleared',
    thresholds: { bronze: 15, silver: 50, gold: 120, diamond: 250 },
  },
  {
    id: 'brickblitz-breaker',
    category: 'arcade',
    title: 'Brick Smasher',
    description: 'Smash bricks across campaign and endless arenas in Brick Blitz',
    metricLabel: 'Bricks Broken',
    thresholds: { bronze: 50, silver: 200, gold: 500, diamond: 1200 },
  },
  {
    id: 'dinorunner-sprinter',
    category: 'arcade',
    title: 'Canyon Sprinter',
    description: 'Set a blistering distance high score in Dino Runner',
    metricLabel: 'Best Dino Runner Score',
    thresholds: { bronze: 300, silver: 800, gold: 1800, diamond: 3500 },
  },
  {
    id: 'casino-highroller',
    category: 'arcade',
    title: 'Grand Salon Highroller',
    description: 'Land massive single-round payouts in Grand Salon Casino',
    metricLabel: 'Best Win (€)',
    thresholds: { bronze: 100, silver: 350, gold: 1000, diamond: 3000 },
  },
];

export function getBadgeTier(currentValue: number, thresholds: TieredBadgeDefinition['thresholds']): {
  tier: BadgeTier;
  nextTier: BadgeTier | null;
  targetValue: number;
  progressPct: number;
} {
  if (currentValue >= thresholds.diamond) {
    return { tier: 'diamond', nextTier: null, targetValue: thresholds.diamond, progressPct: 100 };
  }
  if (currentValue >= thresholds.gold) {
    const span = thresholds.diamond - thresholds.gold;
    const progress = currentValue - thresholds.gold;
    return {
      tier: 'gold',
      nextTier: 'diamond',
      targetValue: thresholds.diamond,
      progressPct: Math.min(100, Math.round((progress / span) * 100)),
    };
  }
  if (currentValue >= thresholds.silver) {
    const span = thresholds.gold - thresholds.silver;
    const progress = currentValue - thresholds.silver;
    return {
      tier: 'silver',
      nextTier: 'gold',
      targetValue: thresholds.gold,
      progressPct: Math.min(100, Math.round((progress / span) * 100)),
    };
  }
  if (currentValue >= thresholds.bronze) {
    const span = thresholds.silver - thresholds.bronze;
    const progress = currentValue - thresholds.bronze;
    return {
      tier: 'bronze',
      nextTier: 'silver',
      targetValue: thresholds.silver,
      progressPct: Math.min(100, Math.round((progress / span) * 100)),
    };
  }
  return {
    tier: 'none',
    nextTier: 'bronze',
    targetValue: thresholds.bronze,
    progressPct: Math.min(100, Math.round((currentValue / thresholds.bronze) * 100)),
  };
}

export interface StoredArcadeState {
  xp: number;
  lifetimeXp: number;
  totalChallengesClaimed: number;
  unlockedIds: string[];
  dailyDateKey: string;
  dailyCounters: DailyProgressCounters;
  claimedChallengeIds: string[];
  puzzleRushBestScore: number;
  puzzleRushBestStreak: number;
  streakDays: number;
  bestStreakDays: number;
  lastActiveDateKey: string;
  streakFreezes: number;
  lifetimeCounters: LifetimeProgressCounters;
  equippedVictoryFx?: string;
  equippedMontageStyle?: string;
  equippedTitleId?: string;
  poolStats: {
    gamesPlayed: number;
    wins: number;
    ballsPotted: number;
    selectedCueId: string;
    selectedFeltId?: string;
  };
}

export const POOL_FELT_THEMES: PoolFeltTheme[] = [
  {
    id: 'emerald',
    name: 'Classic Tournament Emerald',
    lipHex: '#0D4A34',
    centerHex: '#1B825B',
    midHex: '#136B4B',
    edgeHex: '#0C4F37',
    unlockCostXp: 0,
  },
  {
    id: 'royal-blue',
    name: 'Championship Navy Blue',
    lipHex: '#172554',
    centerHex: '#2563EB',
    midHex: '#1D4ED8',
    edgeHex: '#1E3A8A',
    unlockCostXp: 160,
  },
  {
    id: 'burgundy',
    name: 'Monte Carlo Crimson',
    lipHex: '#450A0A',
    centerHex: '#991B1B',
    midHex: '#7F1D1D',
    edgeHex: '#5C1111',
    unlockCostXp: 220,
  },
  {
    id: 'midnight-black',
    name: 'Pro Carbon Felt',
    lipHex: '#09090B',
    centerHex: '#334155',
    midHex: '#1E293B',
    edgeHex: '#0F172A',
    unlockCostXp: 300,
  },
];

export const POOL_CUE_STYLES: PoolCueStyle[] = [
  {
    id: 'classic-maple',
    name: 'Classic Maple',
    buttColor: '#5C3317',
    inlayColor: '#E5C07B',
    shaftColor: '#F3DFC1',
    ferruleColor: '#F8FAFC',
    unlockCostXp: 0,
  },
  {
    id: 'walnut-brass',
    name: 'Walnut & Brass',
    buttColor: '#3B2314',
    inlayColor: '#D97706',
    shaftColor: '#EDD5B1',
    ferruleColor: '#FEF3C7',
    unlockCostXp: 0,
  },
  {
    id: 'carbon-emerald',
    name: 'Emerald Carbon',
    buttColor: '#0F172A',
    inlayColor: '#10B981',
    shaftColor: '#334155',
    ferruleColor: '#34D399',
    unlockCostXp: 120,
  },
  {
    id: 'arctic-cobalt',
    name: 'Arctic Cobalt',
    buttColor: '#1E3A8A',
    inlayColor: '#38BDF8',
    shaftColor: '#E2E8F0',
    ferruleColor: '#BAE6FD',
    unlockCostXp: 150,
  },
  {
    id: 'crimson-ivory',
    name: 'Crimson Ivory',
    buttColor: '#7F1D1D',
    inlayColor: '#F8FAFC',
    shaftColor: '#F5E6D3',
    ferruleColor: '#FCA5A5',
    unlockCostXp: 200,
  },
  {
    id: 'amethyst-pro',
    name: 'Nebula Amethyst',
    buttColor: '#4C1D95',
    inlayColor: '#F472B6',
    shaftColor: '#EDE9FE',
    ferruleColor: '#DDD6FE',
    unlockCostXp: 250,
  },
  {
    id: 'rose-gold',
    name: 'Rose Gold Elite',
    buttColor: '#881337',
    inlayColor: '#FDA4AF',
    shaftColor: '#F5E6D3',
    ferruleColor: '#FFE4E6',
    unlockCostXp: 280,
  },
  {
    id: 'gold-pro',
    name: 'Championship Gold',
    buttColor: '#1E1B4B',
    inlayColor: '#FACC15',
    shaftColor: '#E2E8F0',
    ferruleColor: '#FDE047',
    unlockCostXp: 320,
  },
  {
    id: 'jade-dragon',
    name: 'Jade Dragon',
    buttColor: '#064E3B',
    inlayColor: '#34D399',
    shaftColor: '#ECFDF5',
    ferruleColor: '#A7F3D0',
    unlockCostXp: 340,
  },
  {
    id: 'obsidian-ember',
    name: 'Obsidian Ember',
    buttColor: '#09090B',
    inlayColor: '#F97316',
    shaftColor: '#27272A',
    ferruleColor: '#FDBA74',
    unlockCostXp: 380,
  },
  {
    id: 'titanium-frost',
    name: 'Titanium Frost',
    buttColor: '#334155',
    inlayColor: '#E0F2FE',
    shaftColor: '#F8FAFC',
    ferruleColor: '#BAE6FD',
    unlockCostXp: 420,
  },
];

export const ARCADE_UNLOCKABLES: ArcadeUnlockItem[] = [
  // Chess Board Themes
  {
    id: 'board-nordic',
    game: 'chess',
    category: 'chess-board',
    targetId: 'nordic' satisfies BoardTheme,
    name: 'Nordic Frost Board',
    subtitle: 'Chess · Glacier ice & fjord blue check',
    costXp: 130,
    previewHex: ['#EBF4FA', '#3B6E8C'],
  },
  {
    id: 'board-midnight',
    game: 'chess',
    category: 'chess-board',
    targetId: 'midnight' satisfies BoardTheme,
    name: 'Midnight Obsidian Board',
    subtitle: 'Chess · Cool slate & blue check',
    costXp: 150,
    previewHex: ['#CBD5E1', '#334155'],
  },
  {
    id: 'board-sage',
    game: 'chess',
    category: 'chess-board',
    targetId: 'sage' satisfies BoardTheme,
    name: 'Matcha Sage Board',
    subtitle: 'Chess · Calm ivory & botanical sage green',
    costXp: 160,
    previewHex: ['#F2F6EE', '#5B7F5E'],
  },
  {
    id: 'board-coral',
    game: 'chess',
    category: 'chess-board',
    targetId: 'coral' satisfies BoardTheme,
    name: 'Crimson Clay Board',
    subtitle: 'Chess · Warm sandstone & terracotta',
    costXp: 170,
    previewHex: ['#F4ECE4', '#B95742'],
  },
  {
    id: 'board-amethyst',
    game: 'chess',
    category: 'chess-board',
    targetId: 'amethyst' satisfies BoardTheme,
    name: 'Amethyst Velvet Board',
    subtitle: 'Chess · Soft lavender & royal plum',
    costXp: 210,
    previewHex: ['#EFEBF8', '#6D4C9E'],
  },
  {
    id: 'board-royal',
    game: 'chess',
    category: 'chess-board',
    targetId: 'royal' satisfies BoardTheme,
    name: 'Royal Emerald & Gold Board',
    subtitle: 'Chess · Championship green & brass',
    costXp: 240,
    previewHex: ['#F3EFE0', '#1D5C4B'],
  },
  {
    id: 'board-mahogany',
    game: 'chess',
    category: 'chess-board',
    targetId: 'mahogany' satisfies BoardTheme,
    name: 'Grandmaster Mahogany Board',
    subtitle: 'Chess · Rich antique chestnut & cream grain',
    costXp: 260,
    previewHex: ['#F4E6D3', '#7C2D12'],
  },
  {
    id: 'board-obsidian',
    game: 'chess',
    category: 'chess-board',
    targetId: 'obsidian' satisfies BoardTheme,
    name: 'Carbon & Gold Board',
    subtitle: 'Chess · Matte graphite & 24k highlights',
    costXp: 310,
    previewHex: ['#D6D3CD', '#27272A'],
  },
  {
    id: 'board-goldleaf',
    game: 'chess',
    category: 'chess-board',
    targetId: 'goldleaf' satisfies BoardTheme,
    name: 'Champagne Goldleaf Board',
    subtitle: 'Chess · Sunlit cream & burnished 24k bronze',
    costXp: 360,
    previewHex: ['#FAF5E4', '#9A7422'],
  },

  // 8-Ball Pool Cues & Table Felts
  {
    id: 'cue-carbon-emerald',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'carbon-emerald',
    name: 'Emerald Carbon Cue',
    subtitle: 'Pool 2.0 · Graphite shaft & emerald inlay',
    costXp: 120,
    previewHex: ['#0F172A', '#10B981'],
  },
  {
    id: 'cue-arctic-cobalt',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'arctic-cobalt',
    name: 'Arctic Cobalt Cue',
    subtitle: 'Pool 2.0 · Deep navy & ice silver inlay',
    costXp: 150,
    previewHex: ['#1E3A8A', '#38BDF8'],
  },
  {
    id: 'felt-royal-blue',
    game: 'pool',
    category: 'pool-felt',
    targetId: 'royal-blue',
    name: 'Championship Navy Felt',
    subtitle: 'Pool 2.0 · TV-broadcast electric tournament cloth',
    costXp: 160,
    previewHex: ['#2563EB', '#1E3A8A'],
  },
  {
    id: 'cue-crimson-ivory',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'crimson-ivory',
    name: 'Crimson Ivory Cue',
    subtitle: 'Pool 2.0 · Classic crimson butt & pearl ring',
    costXp: 200,
    previewHex: ['#7F1D1D', '#F8FAFC'],
  },
  {
    id: 'felt-burgundy',
    game: 'pool',
    category: 'pool-felt',
    targetId: 'burgundy',
    name: 'Monte Carlo Crimson Felt',
    subtitle: 'Pool 2.0 · Rich casino burgundy table cloth',
    costXp: 220,
    previewHex: ['#991B1B', '#5C1111'],
  },
  {
    id: 'cue-amethyst-pro',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'amethyst-pro',
    name: 'Nebula Amethyst Cue',
    subtitle: 'Pool 2.0 · Violet wrap & rose-pink accent',
    costXp: 250,
    previewHex: ['#4C1D95', '#F472B6'],
  },
  {
    id: 'cue-rose-gold',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'rose-gold',
    name: 'Rose Gold Elite Cue',
    subtitle: 'Pool 2.0 · Wine wood & metallic rose gold wrap',
    costXp: 280,
    previewHex: ['#881337', '#FDA4AF'],
  },
  {
    id: 'felt-midnight-black',
    game: 'pool',
    category: 'pool-felt',
    targetId: 'midnight-black',
    name: 'Pro Carbon Table Felt',
    subtitle: 'Pool 2.0 · Matte slate-black exhibition cloth',
    costXp: 300,
    previewHex: ['#334155', '#0F172A'],
  },
  {
    id: 'cue-gold-pro',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'gold-pro',
    name: 'Championship Gold Cue',
    subtitle: 'Pool 2.0 · Indigo & 24k gold collar',
    costXp: 320,
    previewHex: ['#1E1B4B', '#FACC15'],
  },
  {
    id: 'cue-jade-dragon',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'jade-dragon',
    name: 'Jade Dragon Cue',
    subtitle: 'Pool 2.0 · Deep jade butt & mint-emerald grip',
    costXp: 340,
    previewHex: ['#064E3B', '#34D399'],
  },
  {
    id: 'cue-obsidian-ember',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'obsidian-ember',
    name: 'Obsidian Ember Cue',
    subtitle: 'Pool 2.0 · Matte carbon & molten orange',
    costXp: 380,
    previewHex: ['#09090B', '#F97316'],
  },
  {
    id: 'cue-titanium-frost',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'titanium-frost',
    name: 'Titanium Frost Cue',
    subtitle: 'Pool 2.0 · Brushed silver & ice pearl shaft',
    costXp: 420,
    previewHex: ['#334155', '#E0F2FE'],
  },

  // Cork7 Ski Suits
  {
    id: 'ski-aurora-ice',
    game: 'ski',
    category: 'ski-gear',
    targetId: 'aurora-ice',
    name: 'Aurora Glacier Suit',
    subtitle: 'Cork7 Ski · Teal shell & frost skis',
    costXp: 100,
    previewHex: ['#0D9488', '#2DD4BF'],
  },
  {
    id: 'ski-inferno-carbon',
    game: 'ski',
    category: 'ski-gear',
    targetId: 'inferno-carbon',
    name: 'Inferno Carbon Suit',
    subtitle: 'Cork7 Ski · Matte obsidian & ember visor',
    costXp: 140,
    previewHex: ['#18181B', '#F97316'],
  },
  {
    id: 'ski-solar-blaze',
    game: 'ski',
    category: 'ski-gear',
    targetId: 'solar-blaze',
    name: 'Solar Blaze Pro Suit',
    subtitle: 'Cork7 Ski · High-vis orange & gold racing shell',
    costXp: 160,
    previewHex: ['#EA580C', '#FDE047'],
  },
  {
    id: 'ski-neon-cyber',
    game: 'ski',
    category: 'ski-gear',
    targetId: 'neon-cyber',
    name: 'Hyper Prism Suit',
    subtitle: 'Cork7 Ski · Magenta freeride pro kit',
    costXp: 180,
    previewHex: ['#DB2777', '#38BDF8'],
  },
  {
    id: 'ski-arctic-titanium',
    game: 'ski',
    category: 'ski-gear',
    targetId: 'arctic-titanium',
    name: 'Arctic Titanium Suit',
    subtitle: 'Cork7 Ski · Silver frost & sky skis',
    costXp: 230,
    previewHex: ['#E2E8F0', '#0284C7'],
  },
  {
    id: 'ski-glacier-emerald',
    game: 'ski',
    category: 'ski-gear',
    targetId: 'glacier-emerald',
    name: 'Glacier Emerald Suit',
    subtitle: 'Cork7 Ski · Alpine pine & mint twin-tips',
    costXp: 250,
    previewHex: ['#047857', '#6EE7B7'],
  },
  {
    id: 'ski-gold-olympian',
    game: 'ski',
    category: 'ski-gear',
    targetId: 'gold-olympian',
    name: 'Podium Gold Pro Suit',
    subtitle: 'Cork7 Ski · Metallic gold racing suit',
    costXp: 280,
    previewHex: ['#CA8A04', '#FACC15'],
  },
  {
    id: 'ski-void-ultraviolet',
    game: 'ski',
    category: 'ski-gear',
    targetId: 'void-ultraviolet',
    name: 'Ultraviolet Pro Suit',
    subtitle: 'Cork7 Ski · Deep violet & neon prism skis',
    costXp: 340,
    previewHex: ['#5B21B6', '#C084FC'],
  },
  {
    id: 'ski-midnight-sakura',
    game: 'ski',
    category: 'ski-gear',
    targetId: 'midnight-sakura',
    name: 'Midnight Sakura Suit',
    subtitle: 'Cork7 Ski · Indigo night shell & blossom pink skis',
    costXp: 390,
    previewHex: ['#1E1B4B', '#F472B6'],
  },

  // Apex Drift 3D Liveries
  {
    id: 'drift-amethyst-gt',
    game: 'drift',
    category: 'drift-livery',
    targetId: 'amethyst-gt',
    name: 'Midnight Amethyst Livery',
    subtitle: 'Apex Drift · Deep violet & lilac stripe',
    costXp: 130,
    previewHex: ['#6D28D9', '#C4B5FD'],
  },
  {
    id: 'drift-jade-viper',
    game: 'drift',
    category: 'drift-livery',
    targetId: 'jade-viper',
    name: 'Jade Viper GT Livery',
    subtitle: 'Apex Drift · British racing emerald & mint stripe',
    costXp: 160,
    previewHex: ['#047857', '#A7F3D0'],
  },
  {
    id: 'drift-arctic-white',
    game: 'drift',
    category: 'drift-livery',
    targetId: 'arctic-white',
    name: 'Alpine Pearl RS Livery',
    subtitle: 'Apex Drift · Motorsport white & cyan aero',
    costXp: 190,
    previewHex: ['#F1F5F9', '#0EA5E9'],
  },
  {
    id: 'drift-sunset-orange',
    game: 'drift',
    category: 'drift-livery',
    targetId: 'sunset-orange',
    name: 'Papaya Apex GT Livery',
    subtitle: 'Apex Drift · Vivid racing orange & pearl wing',
    costXp: 230,
    previewHex: ['#F97316', '#F8FAFC'],
  },
  {
    id: 'drift-obsidian-gold',
    game: 'drift',
    category: 'drift-livery',
    targetId: 'obsidian-gold',
    name: 'Championship Gold Livery',
    subtitle: 'Apex Drift · Matte carbon & gold trim',
    costXp: 270,
    previewHex: ['#18181B', '#FACC15'],
  },
  {
    id: 'drift-stealth-silver',
    game: 'drift',
    category: 'drift-livery',
    targetId: 'stealth-silver',
    name: 'Silver Arrow Pro Livery',
    subtitle: 'Apex Drift · Metallic titanium & crimson accents',
    costXp: 310,
    previewHex: ['#CBD5E1', '#EF4444'],
  },
  {
    id: 'drift-neon-hyper',
    game: 'drift',
    category: 'drift-livery',
    targetId: 'neon-hyper',
    name: 'Hyper Magenta Livery',
    subtitle: 'Apex Drift · Electric rose & cyan stripe',
    costXp: 350,
    previewHex: ['#BE185D', '#22D3EE'],
  },

  // Striker 3D Balls & Stadiums
  {
    id: 'striker-ball-imperial-ruby',
    game: 'striker',
    category: 'striker-ball',
    targetId: 'imperial-ruby',
    name: 'Imperial Ruby Ball',
    subtitle: 'Striker 3D · Crimson velvet & gold panels',
    costXp: 140,
    previewHex: ['#FFF1F2', '#9F1239'],
  },
  {
    id: 'striker-ball-arctic-glacier',
    game: 'striker',
    category: 'striker-ball',
    targetId: 'arctic-glacier',
    name: 'Arctic Glacier Ball',
    subtitle: 'Striker 3D · Frosted pearl & sky chevrons',
    costXp: 210,
    previewHex: ['#F0F9FF', '#0369A1'],
  },
  {
    id: 'striker-stadium-aurora',
    game: 'striker',
    category: 'striker-stadium',
    targetId: 'aurora-night',
    name: 'Aurora Derby Stadium',
    subtitle: 'Striker 3D · Polar emerald-teal floodlights',
    costXp: 220,
    previewHex: ['#064E3B', '#2DD4BF'],
  },
  {
    id: 'striker-ball-gold-trophy',
    game: 'striker',
    category: 'striker-ball',
    targetId: 'gold-trophy',
    name: 'Championship Gold Ball',
    subtitle: 'Striker 3D · Metallic cup-final gold panels',
    costXp: 260,
    previewHex: ['#FEF9C3', '#CA8A04'],
  },
  {
    id: 'striker-stadium-violet',
    game: 'striker',
    category: 'striker-stadium',
    targetId: 'midnight-violet',
    name: 'Champions Violet Stadium',
    subtitle: 'Striker 3D · Deep indigo sky & electric purple stands',
    costXp: 280,
    previewHex: ['#1E1B4B', '#A855F7'],
  },
  {
    id: 'striker-ball-neon-prism',
    game: 'striker',
    category: 'striker-ball',
    targetId: 'neon-prism',
    name: 'Cyber Prism Pro Ball',
    subtitle: 'Striker 3D · Night carbon & cyan-rose flight',
    costXp: 300,
    previewHex: ['#0F172A', '#22D3EE'],
  },
  {
    id: 'striker-stadium-frost',
    game: 'striker',
    category: 'striker-stadium',
    targetId: 'winter-frost',
    name: 'Alpine Snowlights Stadium',
    subtitle: 'Striker 3D · Icy twilight arena & cool beams',
    costXp: 330,
    previewHex: ['#0F172A', '#BAE6FD'],
  },
  {
    id: 'striker-ball-emerald-viper',
    game: 'striker',
    category: 'striker-ball',
    targetId: 'emerald-viper',
    name: 'Emerald Viper Pro Ball',
    subtitle: 'Striker 3D · Carbon stealth & neon emerald seams',
    costXp: 340,
    previewHex: ['#0F172A', '#10B981'],
  },

  // Referee Sim Official Kits
  {
    id: 'ref-kit-obsidian-pro',
    game: 'referee',
    category: 'referee-kit',
    targetId: 'obsidian-pro',
    name: 'Obsidian Pro Ref Kit',
    subtitle: 'Referee Sim · Classic matte charcoal official shirt',
    costXp: 110,
    previewHex: ['#27272A', '#71717A'],
  },
  {
    id: 'ref-kit-sky-official',
    game: 'referee',
    category: 'referee-kit',
    targetId: 'sky-official',
    name: 'Continental Cyan Ref Kit',
    subtitle: 'Referee Sim · Night-match sky blue jersey',
    costXp: 170,
    previewHex: ['#0EA5E9', '#BAE6FD'],
  },
  {
    id: 'ref-kit-violet-var',
    game: 'referee',
    category: 'referee-kit',
    targetId: 'violet-var',
    name: 'VAR Command Violet Kit',
    subtitle: 'Referee Sim · High-tech purple & gold official shirt',
    costXp: 200,
    previewHex: ['#7C3AED', '#DDD6FE'],
  },
  {
    id: 'ref-kit-crimson-elite',
    game: 'referee',
    category: 'referee-kit',
    targetId: 'crimson-elite',
    name: 'Champions Crimson Ref Kit',
    subtitle: 'Referee Sim · Rivalry derby scarlet jersey',
    costXp: 230,
    previewHex: ['#DC2626', '#FCA5A5'],
  },
  {
    id: 'ref-kit-frost-silver',
    game: 'referee',
    category: 'referee-kit',
    targetId: 'frost-silver',
    name: 'Champions Silver Ref Kit',
    subtitle: 'Referee Sim · Sleek platinum winter official shirt',
    costXp: 270,
    previewHex: ['#CBD5E1', '#475569'],
  },
  {
    id: 'ref-kit-emerald-gold',
    game: 'referee',
    category: 'referee-kit',
    targetId: 'emerald-gold',
    name: 'World Final Emerald Kit',
    subtitle: 'Referee Sim · Prestige emerald official jersey',
    costXp: 310,
    previewHex: ['#059669', '#34D399'],
  },

  // Skybound Brawl Instant Palette Unlocks
  {
    id: 'brawl-vanguard-crimson',
    game: 'brawl',
    category: 'brawl-palette',
    targetId: 'vanguard:crimson',
    name: 'Vanguard Crimson Sovereign',
    subtitle: 'Skybound Brawl · Instant fighter skin unlock',
    costXp: 160,
    previewHex: ['#F43F5E', '#4C0519'],
  },
  {
    id: 'brawl-cryo-aurora',
    game: 'brawl',
    category: 'brawl-palette',
    targetId: 'cryo:aurora',
    name: 'Cryo Aurora Borealis',
    subtitle: 'Skybound Brawl · Instant fighter skin unlock',
    costXp: 175,
    previewHex: ['#34D399', '#1E1B4B'],
  },
  {
    id: 'brawl-volt-obsidian',
    game: 'brawl',
    category: 'brawl-palette',
    targetId: 'volt:obsidian',
    name: 'Volt Midnight Surge',
    subtitle: 'Skybound Brawl · Instant fighter skin unlock',
    costXp: 180,
    previewHex: ['#E879F9', '#18181B'],
  },
  {
    id: 'brawl-pyra-eclipse',
    game: 'brawl',
    category: 'brawl-palette',
    targetId: 'pyra:eclipse',
    name: 'Pyra Solar Eclipse',
    subtitle: 'Skybound Brawl · Instant fighter skin unlock',
    costXp: 190,
    previewHex: ['#F43F5E', '#FDE047'],
  },
  {
    id: 'brawl-kaze-phantom',
    game: 'brawl',
    category: 'brawl-palette',
    targetId: 'kaze:phantom',
    name: 'Kaze Shadow Flame',
    subtitle: 'Skybound Brawl · Instant fighter skin unlock',
    costXp: 200,
    previewHex: ['#F97316', '#292524'],
  },
  {
    id: 'brawl-bramble-sakura',
    game: 'brawl',
    category: 'brawl-palette',
    targetId: 'bramble:sakura',
    name: 'Bramble Sakura Thorn',
    subtitle: 'Skybound Brawl · Instant fighter skin unlock',
    costXp: 210,
    previewHex: ['#F472B6', '#3F1D38'],
  },
  {
    id: 'brawl-titan-gilded',
    game: 'brawl',
    category: 'brawl-palette',
    targetId: 'titan:gilded',
    name: 'Titan Gilded Colossus',
    subtitle: 'Skybound Brawl · Instant fighter skin unlock',
    costXp: 220,
    previewHex: ['#FACC15', '#292524'],
  },
  {
    id: 'brawl-echo-stealth',
    game: 'brawl',
    category: 'brawl-palette',
    targetId: 'echo:stealth',
    name: 'Echo Ghost Spec',
    subtitle: 'Skybound Brawl · Instant fighter skin unlock',
    costXp: 240,
    previewHex: ['#E2E8F0', '#38BDF8'],
  },

  // SketchRush Studio Ink Packs
  {
    id: 'sketch-ink-neon',
    game: 'sketch',
    category: 'sketch-palette',
    targetId: 'neon-glow',
    name: 'Neon & Pastel Ink Pack',
    subtitle: 'SketchRush · +6 electric neon & pastel colors',
    costXp: 140,
    previewHex: ['#22D3EE', '#F472B6'],
  },
  {
    id: 'sketch-ink-pastel',
    game: 'sketch',
    category: 'sketch-palette',
    targetId: 'pastel-studio',
    name: 'Pastel Studio Ink Pack',
    subtitle: 'SketchRush · +6 soft watercolor pastel tones',
    costXp: 170,
    previewHex: ['#FDBA74', '#C4B5FD'],
  },
  {
    id: 'sketch-ink-metallic',
    game: 'sketch',
    category: 'sketch-palette',
    targetId: 'metallic-earth',
    name: 'Studio Gold & Earth Pack',
    subtitle: 'SketchRush · +6 metallic gold, forest & navy inks',
    costXp: 220,
    previewHex: ['#D4AF37', '#065F46'],
  },
  {
    id: 'sketch-ink-retro',
    game: 'sketch',
    category: 'sketch-palette',
    targetId: 'retro-arcade',
    name: 'Retro Arcade Ink Pack',
    subtitle: 'SketchRush · +6 vivid 8-bit console palette colors',
    costXp: 260,
    previewHex: ['#EF4444', '#38BDF8'],
  },

  // Metro Heist 3D Black Market Packs
  {
    id: 'heist-stash-small',
    game: 'heist',
    category: 'heist-pack',
    targetId: 'cash-3000',
    name: 'Syndicate Cash Drop (+$3,000)',
    subtitle: 'Metro Heist · Instant $3,000 garage wallet cash',
    costXp: 140,
    previewHex: ['#10B981', '#064E3B'],
  },
  {
    id: 'heist-vip-muscle',
    game: 'heist',
    category: 'heist-pack',
    targetId: 'muscle-vip',
    name: 'Interceptor Muscle VIP Pass',
    subtitle: 'Metro Heist · Instantly unlocks drop-in V8 Muscle Car',
    costXp: 240,
    previewHex: ['#EF4444', '#18181B'],
  },
  {
    id: 'heist-stash-vault',
    game: 'heist',
    category: 'heist-pack',
    targetId: 'cash-7500',
    name: 'Cartel Vault Drop (+$7,500)',
    subtitle: 'Metro Heist · Instant $7,500 garage wallet cash',
    costXp: 290,
    previewHex: ['#F59E0B', '#78350F'],
  },
  {
    id: 'heist-vip-armored',
    game: 'heist',
    category: 'heist-pack',
    targetId: 'armored-vip',
    name: 'Armored SUV VIP Pass',
    subtitle: 'Metro Heist · Instantly unlocks drop-in Armored SUV',
    costXp: 340,
    previewHex: ['#334155', '#38BDF8'],
  },
  {
    id: 'heist-stash-kingpin',
    game: 'heist',
    category: 'heist-pack',
    targetId: 'cash-15000',
    name: 'Kingpin Vault Drop (+$15,000)',
    subtitle: 'Metro Heist · Massive $15,000 syndicate garage payout',
    costXp: 480,
    previewHex: ['#FACC15', '#451A03'],
  },

  // Daily Streak Protections & Consumables
  {
    id: 'streak-freeze-shield',
    game: 'chess',
    category: 'streak-freeze',
    targetId: 'streak-freeze-charge',
    name: 'Daily Streak Freeze (+1)',
    subtitle: 'Arcade Pass · Protects your daily streak if you miss a day',
    costXp: 120,
    previewHex: ['#38BDF8', '#0284C7'],
  },

  // Chess Checkmate Victory FX
  {
    id: 'fx-victory-confetti',
    game: 'chess',
    category: 'chess-victory-fx',
    targetId: 'confetti',
    name: 'Tournament Gold Confetti',
    subtitle: 'Chess · Cascading gold & emerald victory burst on mate',
    costXp: 150,
    previewHex: ['#FACC15', '#10B981'],
  },
  {
    id: 'fx-victory-crown',
    game: 'chess',
    category: 'chess-victory-fx',
    targetId: 'crown-glow',
    name: 'Sovereign King Crown & Glow',
    subtitle: 'Chess · Luminous crown & aura on victorious King',
    costXp: 210,
    previewHex: ['#F59E0B', '#FBBF24'],
  },
  {
    id: 'fx-victory-fireworks',
    game: 'chess',
    category: 'chess-victory-fx',
    targetId: 'fireworks',
    name: 'Grandmaster Fireworks',
    subtitle: 'Chess · Dual-burst fireworks finale over winning board',
    costXp: 280,
    previewHex: ['#EC4899', '#8B5CF6'],
  },

  // Brilliant Move Montage Color Grades & Visual Themes
  {
    id: 'montage-cyberpunk',
    game: 'chess',
    category: 'chess-montage-style',
    targetId: 'cyberpunk-neon',
    name: 'Cyberpunk Neon Montage',
    subtitle: 'Montage · Electric violet & cyan RGB phonk overdrive',
    costXp: 180,
    previewHex: ['#A855F7', '#06B6D4'],
  },
  {
    id: 'montage-noir-gold',
    game: 'chess',
    category: 'chess-montage-style',
    targetId: 'noir-gold',
    name: 'Noir 24K Gold Montage',
    subtitle: 'Montage · High-contrast monochrome & golden flash flare',
    costXp: 240,
    previewHex: ['#18181B', '#EAB308'],
  },
  {
    id: 'montage-crimson-heat',
    game: 'chess',
    category: 'chess-montage-style',
    targetId: 'crimson-heat',
    name: 'Crimson Heat Montage',
    subtitle: 'Montage · Aggressive scarlet velocity & flame impact',
    costXp: 300,
    previewHex: ['#E11D48', '#EA580C'],
  },

  // Player Profile Titles
  {
    id: 'title-tactician',
    game: 'chess',
    category: 'profile-title',
    targetId: 'The Tactician',
    name: 'Title: "The Tactician"',
    subtitle: 'Profile Title · Displayed on Player Card & Hub',
    costXp: 90,
    previewHex: ['#3B82F6', '#1E40AF'],
  },
  {
    id: 'title-blunderless',
    game: 'chess',
    category: 'profile-title',
    targetId: 'Zero Blunder',
    name: 'Title: "Zero Blunder"',
    subtitle: 'Profile Title · Displayed on Player Card & Hub',
    costXp: 140,
    previewHex: ['#10B981', '#047857'],
  },
  {
    id: 'title-immortal',
    game: 'chess',
    category: 'profile-title',
    targetId: 'The Immortal',
    name: 'Title: "The Immortal"',
    subtitle: 'Profile Title · Displayed on Player Card & Hub',
    costXp: 260,
    previewHex: ['#F59E0B', '#B45309'],
  },

  // Hookshot Courier Outfits
  {
    id: 'hookshot-amber-express',
    game: 'hookshot',
    category: 'hookshot-outfit',
    targetId: 'amber-express',
    name: 'Amber Express Jacket',
    subtitle: 'Hookshot Courier · Warm ochre windbreaker & cream scarf',
    costXp: 110,
    previewHex: ['#D97706', '#FEF3C7'],
  },
  {
    id: 'hookshot-harbor-cobalt',
    game: 'hookshot',
    category: 'hookshot-outfit',
    targetId: 'harbor-cobalt',
    name: 'Harbor Cobalt Coat',
    subtitle: 'Hookshot Courier · Sea-blue shell & sky ribbon scarf',
    costXp: 160,
    previewHex: ['#1D4ED8', '#38BDF8'],
  },
  {
    id: 'hookshot-crimson-airmail',
    game: 'hookshot',
    category: 'hookshot-outfit',
    targetId: 'crimson-airmail',
    name: 'Crimson Airmail Kit',
    subtitle: 'Hookshot Courier · Express scarlet & wax-seal trim',
    costXp: 220,
    previewHex: ['#BE123C', '#FFF1F2'],
  },
  {
    id: 'hookshot-twilight-gold',
    game: 'hookshot',
    category: 'hookshot-outfit',
    targetId: 'twilight-gold',
    name: 'Sovereign Gold Courier',
    subtitle: 'Hookshot Courier · Matte obsidian & 24k gold scarf',
    costXp: 300,
    previewHex: ['#1C1917', '#FACC15'],
  },
  {
    id: 'hookshot-spider-hero',
    game: 'hookshot',
    category: 'hookshot-outfit',
    targetId: 'spider-hero',
    name: 'Spider-Man Suit',
    subtitle: 'Hookshot Courier · Crimson web-weave spandex & cobalt lenses',
    costXp: 200,
    previewHex: ['#DC2626', '#1D4ED8'],
  },
];
