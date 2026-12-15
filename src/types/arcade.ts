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
  | 'sketch';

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
  | 'sketchWins';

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

export type ArcadeUnlockCategory =
  | 'chess-board'
  | 'pool-cue'
  | 'ski-gear'
  | 'drift-livery'
  | 'striker-ball'
  | 'striker-stadium'
  | 'referee-kit'
  | 'brawl-palette'
  | 'sketch-palette'
  | 'heist-pack';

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
}

export interface StoredArcadeState {
  xp: number;
  totalChallengesClaimed: number;
  unlockedIds: string[];
  dailyDateKey: string;
  dailyCounters: DailyProgressCounters;
  claimedChallengeIds: string[];
  puzzleRushBestScore: number;
  puzzleRushBestStreak: number;
  poolStats: {
    gamesPlayed: number;
    wins: number;
    ballsPotted: number;
    selectedCueId: string;
  };
}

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
    id: 'gold-pro',
    name: 'Championship Gold',
    buttColor: '#1E1B4B',
    inlayColor: '#FACC15',
    shaftColor: '#E2E8F0',
    ferruleColor: '#FDE047',
    unlockCostXp: 320,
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
];

export const ARCADE_UNLOCKABLES: ArcadeUnlockItem[] = [
  // Chess Board Themes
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
    id: 'board-obsidian',
    game: 'chess',
    category: 'chess-board',
    targetId: 'obsidian' satisfies BoardTheme,
    name: 'Carbon & Gold Board',
    subtitle: 'Chess · Matte graphite & 24k highlights',
    costXp: 310,
    previewHex: ['#D6D3CD', '#27272A'],
  },

  // 8-Ball Pool Cues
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
    id: 'cue-obsidian-ember',
    game: 'pool',
    category: 'pool-cue',
    targetId: 'obsidian-ember',
    name: 'Obsidian Ember Cue',
    subtitle: 'Pool 2.0 · Matte carbon & molten orange',
    costXp: 380,
    previewHex: ['#09090B', '#F97316'],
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
    id: 'drift-neon-hyper',
    game: 'drift',
    category: 'drift-livery',
    targetId: 'neon-hyper',
    name: 'Hyper Magenta Livery',
    subtitle: 'Apex Drift · Electric rose & cyan stripe',
    costXp: 350,
    previewHex: ['#BE185D', '#22D3EE'],
  },

  // Striker 3D Balls & Stadium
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
    id: 'striker-ball-neon-prism',
    game: 'striker',
    category: 'striker-ball',
    targetId: 'neon-prism',
    name: 'Cyber Prism Pro Ball',
    subtitle: 'Striker 3D · Night carbon & cyan-rose flight',
    costXp: 300,
    previewHex: ['#0F172A', '#22D3EE'],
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
    id: 'sketch-ink-metallic',
    game: 'sketch',
    category: 'sketch-palette',
    targetId: 'metallic-earth',
    name: 'Studio Gold & Earth Pack',
    subtitle: 'SketchRush · +6 metallic gold, forest & navy inks',
    costXp: 220,
    previewHex: ['#D4AF37', '#065F46'],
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
];
