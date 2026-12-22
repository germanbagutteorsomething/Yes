import type {
  ArcadeGameId,
  ArcadeUnlockCategory,
  DailyChallengeDefinition,
  DailyChallengeMetric,
  DailyProgressCounters,
  LifetimeProgressCounters,
  StoredArcadeState,
} from '../types/arcade';
import { ARCADE_UNLOCKABLES, POOL_CUE_STYLES, POOL_FELT_THEMES } from '../types/arcade';
import { grantHeistXpReward, loadPreferences, savePreferences } from './storage';

const ARCADE_KEY = 'squareeight_arcade_v1';

let activeXpMultiplier = 1;

export function setActiveXpMultiplier(multiplier: number): void {
  if (!Number.isFinite(multiplier)) {
    activeXpMultiplier = 1;
    return;
  }
  activeXpMultiplier = Math.min(5, Math.max(1, multiplier));
}

export function getActiveXpMultiplier(): number {
  return activeXpMultiplier;
}

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const CHESS_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'chess',
    title: 'Sharp Eye',
    description: 'Solve 3 Chess Puzzles or Rush tactics',
    metric: 'puzzlesSolved',
    target: 3,
    rewardXp: 70,
  },
  {
    game: 'chess',
    title: 'Board Conqueror',
    description: 'Win 1 Chess game against Engine or Bot',
    metric: 'chessWins',
    target: 1,
    rewardXp: 85,
  },
  {
    game: 'chess',
    title: 'Tactics Sprint',
    description: 'Solve 6 Chess Puzzles today',
    metric: 'puzzlesSolved',
    target: 6,
    rewardXp: 110,
  },
];

const SKI_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'ski',
    title: 'Clean Run Downhill',
    description: 'Complete 2 runs in Cork7 Alpine Ski',
    metric: 'skiRuns',
    target: 2,
    rewardXp: 75,
  },
  {
    game: 'ski',
    title: 'Big Air Session',
    description: 'Score 12,000+ pts in a single Cork7 run',
    metric: 'skiBestScore',
    target: 12000,
    rewardXp: 95,
  },
  {
    game: 'ski',
    title: 'Park Pro Line',
    description: 'Score 20,000+ pts in a single Cork7 run',
    metric: 'skiBestScore',
    target: 20000,
    rewardXp: 125,
  },
];

const POOL_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'pool',
    title: 'Pocket Hunter',
    description: 'Sink 8 object balls in 8-Ball Pool',
    metric: 'poolBallsPotted',
    target: 8,
    rewardXp: 70,
  },
  {
    game: 'pool',
    title: 'Rack Winner',
    description: 'Win 1 match of 8-Ball Pool',
    metric: 'poolWins',
    target: 1,
    rewardXp: 90,
  },
  {
    game: 'pool',
    title: 'Cue Specialist',
    description: 'Win 2 matches of 8-Ball Pool',
    metric: 'poolWins',
    target: 2,
    rewardXp: 120,
  },
];

const HEIST_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'heist',
    title: 'Quick Getaway',
    description: 'Complete 2 heist runs in Metro Heist 3D',
    metric: 'heistRuns',
    target: 2,
    rewardXp: 75,
  },
  {
    game: 'heist',
    title: 'Most Wanted',
    description: 'Score 4,500+ pts in a single Metro Heist run',
    metric: 'heistBestScore',
    target: 4500,
    rewardXp: 95,
  },
  {
    game: 'heist',
    title: 'High-Heat Legend',
    description: 'Score 8,000+ pts in a single Metro Heist run',
    metric: 'heistBestScore',
    target: 8000,
    rewardXp: 130,
  },
];

const DRIFT_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'drift',
    title: 'Sideways Rhythm',
    description: 'Finish 2 races in Apex Drift 3D',
    metric: 'driftRaces',
    target: 2,
    rewardXp: 75,
  },
  {
    game: 'drift',
    title: 'Smoke & Apex',
    description: 'Score 4,000+ drift points in one Apex Drift race',
    metric: 'driftBestScore',
    target: 4000,
    rewardXp: 95,
  },
  {
    game: 'drift',
    title: 'Circuit Legend',
    description: 'Score 7,500+ drift points in one Apex Drift race',
    metric: 'driftBestScore',
    target: 7500,
    rewardXp: 130,
  },
];

const BRAWL_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'brawl',
    title: 'Ring-Out Striker',
    description: 'Score 5 KOs against Bots in Skybound Brawl',
    metric: 'brawlKos',
    target: 5,
    rewardXp: 75,
  },
  {
    game: 'brawl',
    title: 'Arena Victor',
    description: 'Win 1 match in Skybound Brawl',
    metric: 'brawlWins',
    target: 1,
    rewardXp: 90,
  },
  {
    game: 'brawl',
    title: 'Skybound Dominator',
    description: 'Score 12 KOs against Bots in Skybound Brawl',
    metric: 'brawlKos',
    target: 12,
    rewardXp: 125,
  },
];

const STRIKER_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'striker',
    title: 'Clinical Finisher',
    description: 'Score 8 goals in Striker Shootout 3D',
    metric: 'strikerGoals',
    target: 8,
    rewardXp: 75,
  },
  {
    game: 'striker',
    title: 'Shootout Hero',
    description: 'Win 1 Penalty Duel in Striker Shootout 3D',
    metric: 'strikerWins',
    target: 1,
    rewardXp: 90,
  },
  {
    game: 'striker',
    title: 'Top-Bins Maestro',
    description: 'Score 15 goals across any mode in Striker 3D',
    metric: 'strikerGoals',
    target: 15,
    rewardXp: 125,
  },
];

const REFEREE_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'referee',
    title: 'Sharp Whistle',
    description: 'Make 8 accurate calls in Pitch Official Referee Sim',
    metric: 'refereeAccurateCalls',
    target: 8,
    rewardXp: 75,
  },
  {
    game: 'referee',
    title: 'Full-Time Official',
    description: 'Officiate 1 complete match in Referee Sim',
    metric: 'refereeMatches',
    target: 1,
    rewardXp: 90,
  },
  {
    game: 'referee',
    title: 'FIFA Assessor Tier',
    description: 'Make 15 accurate calls across Referee Sim matches',
    metric: 'refereeAccurateCalls',
    target: 15,
    rewardXp: 125,
  },
];

const SKETCH_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'sketch',
    title: 'Quick Eye',
    description: 'Correctly guess 3 drawings in SketchRush Online',
    metric: 'sketchGuesses',
    target: 3,
    rewardXp: 75,
  },
  {
    game: 'sketch',
    title: 'Party Champion',
    description: 'Win 1 SketchRush Online match',
    metric: 'sketchWins',
    target: 1,
    rewardXp: 95,
  },
  {
    game: 'sketch',
    title: 'Master Guesser',
    description: 'Correctly guess 6 drawings in SketchRush Online',
    metric: 'sketchGuesses',
    target: 6,
    rewardXp: 125,
  },
];

const HOOKSHOT_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'hookshot',
    title: 'Express Delivery',
    description: 'Complete 2 rooftop deliveries in Hookshot Courier',
    metric: 'hookshotDeliveries',
    target: 2,
    rewardXp: 75,
  },
  {
    game: 'hookshot',
    title: 'Medal Sprinter',
    description: 'Earn 2 Bronze, Silver, Gold, or Author medals in Hookshot Courier',
    metric: 'hookshotMedals',
    target: 2,
    rewardXp: 95,
  },
  {
    game: 'hookshot',
    title: 'Skyline Courier',
    description: 'Complete 4 rooftop deliveries in Hookshot Courier',
    metric: 'hookshotDeliveries',
    target: 4,
    rewardXp: 120,
  },
];

const AUTOBAHN_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'autobahn',
    title: 'Autobahn Cruiser',
    description: 'Drive 5 km on the German Autobahn loop',
    metric: 'autobahnKm',
    target: 5,
    rewardXp: 75,
  },
  {
    game: 'autobahn',
    title: 'Side Quest Runner',
    description: 'Complete 2 side quests in Autobahn Sim',
    metric: 'autobahnQuests',
    target: 2,
    rewardXp: 95,
  },
  {
    game: 'autobahn',
    title: 'Grand Tourer',
    description: 'Drive 12 km across Germany in Autobahn Sim',
    metric: 'autobahnKm',
    target: 12,
    rewardXp: 125,
  },
];

const BATCAVE_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'batcave',
    title: 'Night Flight',
    description: 'Complete 3 flights in Bat Cave',
    metric: 'batcaveRuns',
    target: 3,
    rewardXp: 70,
  },
  {
    game: 'batcave',
    title: 'Echo Dodger',
    description: 'Score 12+ points in a single Bat Cave flight',
    metric: 'batcaveBestScore',
    target: 12,
    rewardXp: 90,
  },
  {
    game: 'batcave',
    title: 'Cavern Ace',
    description: 'Score 25+ points in a single Bat Cave flight',
    metric: 'batcaveBestScore',
    target: 25,
    rewardXp: 120,
  },
];

const BLOCKBLAST_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'blockblast',
    title: 'Line Clearer',
    description: 'Clear 8 lines in Block Blast today',
    metric: 'blockblastLines',
    target: 8,
    rewardXp: 70,
  },
  {
    game: 'blockblast',
    title: 'Gem Strategist',
    description: 'Score 1,200+ points in a single Block Blast run',
    metric: 'blockblastBestScore',
    target: 1200,
    rewardXp: 90,
  },
  {
    game: 'blockblast',
    title: 'Combo Architect',
    description: 'Score 2,500+ points in a single Block Blast run',
    metric: 'blockblastBestScore',
    target: 2500,
    rewardXp: 125,
  },
];

const BRICKBLITZ_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'brickblitz',
    title: 'Wall Breaker',
    description: 'Smash 40 bricks in Brick Blitz today',
    metric: 'brickblitzBricks',
    target: 40,
    rewardXp: 75,
  },
  {
    game: 'brickblitz',
    title: 'Power-Up Frenzy',
    description: 'Score 2,500+ points in a single Brick Blitz run',
    metric: 'brickblitzBestScore',
    target: 2500,
    rewardXp: 95,
  },
  {
    game: 'brickblitz',
    title: 'Laser Legend',
    description: 'Score 5,000+ points in a single Brick Blitz run',
    metric: 'brickblitzBestScore',
    target: 5000,
    rewardXp: 130,
  },
];

const DINORUNNER_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'dinorunner',
    title: 'Desert Dash',
    description: 'Complete 3 runs in Dino Runner today',
    metric: 'dinorunnerRuns',
    target: 3,
    rewardXp: 65,
  },
  {
    game: 'dinorunner',
    title: 'Horizon Sprinter',
    description: 'Reach a score of 500 in Dino Runner',
    metric: 'dinorunnerBestScore',
    target: 500,
    rewardXp: 90,
  },
  {
    game: 'dinorunner',
    title: 'Night Runner',
    description: 'Reach a score of 1,000 in Dino Runner',
    metric: 'dinorunnerBestScore',
    target: 1000,
    rewardXp: 125,
  },
];

const CASINO_CHALLENGE_POOL: Omit<DailyChallengeDefinition, 'id'>[] = [
  {
    game: 'casino',
    title: 'Salon Regular',
    description: 'Play 5 rounds in Grand Salon Casino today',
    metric: 'casinoRounds',
    target: 5,
    rewardXp: 70,
  },
  {
    game: 'casino',
    title: 'Lucky Streak',
    description: 'Win at least 150 € in a single round in Grand Salon Casino',
    metric: 'casinoBestWin',
    target: 150,
    rewardXp: 95,
  },
  {
    game: 'casino',
    title: 'High Roller',
    description: 'Win at least 500 € in a single round in Grand Salon Casino',
    metric: 'casinoBestWin',
    target: 500,
    rewardXp: 135,
  },
];

export function getDailyChallenges(dateKey = getTodayDateKey()): DailyChallengeDefinition[] {
  const seed = hashSeed(`sq8-daily-${dateKey}`);
  const c = CHESS_CHALLENGE_POOL[seed % CHESS_CHALLENGE_POOL.length];
  const s = SKI_CHALLENGE_POOL[(seed >>> 4) % SKI_CHALLENGE_POOL.length];
  const p = POOL_CHALLENGE_POOL[(seed >>> 8) % POOL_CHALLENGE_POOL.length];
  const h = HEIST_CHALLENGE_POOL[(seed >>> 12) % HEIST_CHALLENGE_POOL.length];
  const d = DRIFT_CHALLENGE_POOL[(seed >>> 16) % DRIFT_CHALLENGE_POOL.length];
  const b = BRAWL_CHALLENGE_POOL[(seed >>> 20) % BRAWL_CHALLENGE_POOL.length];
  const st = STRIKER_CHALLENGE_POOL[(seed >>> 24) % STRIKER_CHALLENGE_POOL.length];
  const rf = REFEREE_CHALLENGE_POOL[(seed >>> 28) % REFEREE_CHALLENGE_POOL.length];
  const sk = SKETCH_CHALLENGE_POOL[(seed >>> 3) % SKETCH_CHALLENGE_POOL.length];
  const hs = HOOKSHOT_CHALLENGE_POOL[(seed >>> 6) % HOOKSHOT_CHALLENGE_POOL.length];
  const ab = AUTOBAHN_CHALLENGE_POOL[(seed >>> 9) % AUTOBAHN_CHALLENGE_POOL.length];
  const bc = BATCAVE_CHALLENGE_POOL[(seed >>> 14) % BATCAVE_CHALLENGE_POOL.length];
  const bb = BLOCKBLAST_CHALLENGE_POOL[(seed >>> 18) % BLOCKBLAST_CHALLENGE_POOL.length];
  const br = BRICKBLITZ_CHALLENGE_POOL[(seed >>> 22) % BRICKBLITZ_CHALLENGE_POOL.length];
  const dr = DINORUNNER_CHALLENGE_POOL[(seed >>> 26) % DINORUNNER_CHALLENGE_POOL.length];
  const ca = CASINO_CHALLENGE_POOL[(seed >>> 5) % CASINO_CHALLENGE_POOL.length];
  return [
    { ...c, id: `${dateKey}-chess` },
    { ...s, id: `${dateKey}-ski` },
    { ...p, id: `${dateKey}-pool` },
    { ...h, id: `${dateKey}-heist` },
    { ...d, id: `${dateKey}-drift` },
    { ...b, id: `${dateKey}-brawl` },
    { ...st, id: `${dateKey}-striker` },
    { ...rf, id: `${dateKey}-referee` },
    { ...sk, id: `${dateKey}-sketch` },
    { ...hs, id: `${dateKey}-hookshot` },
    { ...ab, id: `${dateKey}-autobahn` },
    { ...bc, id: `${dateKey}-batcave` },
    { ...bb, id: `${dateKey}-blockblast` },
    { ...br, id: `${dateKey}-brickblitz` },
    { ...dr, id: `${dateKey}-dinorunner` },
    { ...ca, id: `${dateKey}-casino` },
  ];
}

const EMPTY_COUNTERS: DailyProgressCounters = {
  puzzlesSolved: 0,
  chessWins: 0,
  skiRuns: 0,
  skiBestScore: 0,
  poolWins: 0,
  poolBallsPotted: 0,
  heistRuns: 0,
  heistBestScore: 0,
  driftRaces: 0,
  driftBestScore: 0,
  brawlWins: 0,
  brawlKos: 0,
  strikerGoals: 0,
  strikerWins: 0,
  refereeMatches: 0,
  refereeAccurateCalls: 0,
  sketchGuesses: 0,
  sketchWins: 0,
  hookshotDeliveries: 0,
  hookshotMedals: 0,
  autobahnKm: 0,
  autobahnQuests: 0,
  batcaveRuns: 0,
  batcaveBestScore: 0,
  blockblastLines: 0,
  blockblastBestScore: 0,
  brickblitzBricks: 0,
  brickblitzBestScore: 0,
  dinorunnerRuns: 0,
  dinorunnerBestScore: 0,
  casinoRounds: 0,
  casinoBestWin: 0,
};

const EMPTY_LIFETIME_COUNTERS: LifetimeProgressCounters = {
  puzzlesSolved: 0,
  chessWins: 0,
  brilliantMoves: 0,
  variantsPlayed: [],
  skiMedals: 0,
  poolWins: 0,
  driftBestScore: 0,
  heistBestCash: 0,
  brawlKos: 0,
  strikerGoals: 0,
  refereeAccurateCalls: 0,
  sketchGuesses: 0,
  hookshotDeliveries: 0,
  autobahnQuests: 0,
  batcaveBestScore: 0,
  blockblastLines: 0,
  brickblitzBricks: 0,
  dinorunnerBestScore: 0,
  casinoBestWin: 0,
};

function getDayDiff(d1Str: string, d2Str: string): number {
  if (!d1Str || !d2Str) return 999;
  const d1 = new Date(d1Str + 'T00:00:00Z').getTime();
  const d2 = new Date(d2Str + 'T00:00:00Z').getTime();
  if (Number.isNaN(d1) || Number.isNaN(d2)) return 999;
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

export const ARCADE_XP_TOAST_EVENT = 'sq8-arcade-xp-toast';

export function notifyArcadeXpToast(amount: number, reason?: string): void {
  if (typeof window !== 'undefined' && (amount > 0 || Boolean(reason))) {
    window.dispatchEvent(
      new CustomEvent(ARCADE_XP_TOAST_EVENT, {
        detail: { amount, reason },
      })
    );
  }
}

export function loadArcadeState(): StoredArcadeState {
  const today = getTodayDateKey();
  const fallback: StoredArcadeState = {
    xp: 0,
    lifetimeXp: 0,
    totalChallengesClaimed: 0,
    unlockedIds: [],
    dailyDateKey: today,
    dailyCounters: { ...EMPTY_COUNTERS },
    claimedChallengeIds: [],
    puzzleRushBestScore: 0,
    puzzleRushBestStreak: 0,
    streakDays: 1,
    bestStreakDays: 1,
    lastActiveDateKey: today,
    streakFreezes: 0,
    lifetimeCounters: { ...EMPTY_LIFETIME_COUNTERS },
    equippedVictoryFx: 'confetti',
    equippedMontageStyle: 'classic',
    poolStats: {
      gamesPlayed: 0,
      wins: 0,
      ballsPotted: 0,
      selectedCueId: POOL_CUE_STYLES[0].id,
      selectedFeltId: POOL_FELT_THEMES[0].id,
    },
  };

  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(ARCADE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredArcadeState>;
    const isSameDay = parsed.dailyDateKey === today;

    // Calculate backfilled lifetime XP
    const currentXp = Math.max(0, parsed.xp ?? 0);
    const existingUnlocked = Array.isArray(parsed.unlockedIds) ? parsed.unlockedIds : [];
    let lifetimeXp = typeof parsed.lifetimeXp === 'number' ? parsed.lifetimeXp : 0;
    if (lifetimeXp < currentXp) {
      const spent = existingUnlocked.reduce((acc, uid) => {
        const item = ARCADE_UNLOCKABLES.find((u) => u.id === uid);
        return acc + (item ? item.costXp : 0);
      }, 0);
      lifetimeXp = Math.max(currentXp, currentXp + spent);
    }

    // Daily streak calculations
    let streakDays = Math.max(1, parsed.streakDays ?? 1);
    let bestStreakDays = Math.max(streakDays, parsed.bestStreakDays ?? 1);
    let streakFreezes = Math.max(0, parsed.streakFreezes ?? 0);
    const lastActive = parsed.lastActiveDateKey ?? parsed.dailyDateKey ?? today;

    if (lastActive !== today) {
      const diff = getDayDiff(lastActive, today);
      if (diff === 1) {
        // Consecutive day
        streakDays += 1;
        bestStreakDays = Math.max(bestStreakDays, streakDays);
      } else if (diff === 2 && streakFreezes > 0) {
        // Protected by streak freeze
        streakFreezes -= 1;
        streakDays += 1;
        bestStreakDays = Math.max(bestStreakDays, streakDays);
      } else if (diff > 1) {
        // Streak broken
        streakDays = 1;
      }
    }

    const lifetimeCounters: LifetimeProgressCounters = {
      ...EMPTY_LIFETIME_COUNTERS,
      ...(parsed.lifetimeCounters ?? {}),
      variantsPlayed: Array.isArray(parsed.lifetimeCounters?.variantsPlayed)
        ? parsed.lifetimeCounters.variantsPlayed
        : [],
    };

    return {
      xp: currentXp,
      lifetimeXp,
      totalChallengesClaimed: parsed.totalChallengesClaimed ?? 0,
      unlockedIds: existingUnlocked,
      dailyDateKey: today,
      dailyCounters: isSameDay && parsed.dailyCounters
        ? { ...EMPTY_COUNTERS, ...parsed.dailyCounters }
        : { ...EMPTY_COUNTERS },
      claimedChallengeIds: isSameDay && Array.isArray(parsed.claimedChallengeIds)
        ? parsed.claimedChallengeIds
        : [],
      puzzleRushBestScore: parsed.puzzleRushBestScore ?? 0,
      puzzleRushBestStreak: parsed.puzzleRushBestStreak ?? 0,
      streakDays,
      bestStreakDays,
      lastActiveDateKey: today,
      streakFreezes,
      lifetimeCounters,
      equippedVictoryFx: parsed.equippedVictoryFx ?? 'confetti',
      equippedMontageStyle: parsed.equippedMontageStyle ?? 'classic',
      equippedTitleId: parsed.equippedTitleId,
      poolStats: {
        gamesPlayed: parsed.poolStats?.gamesPlayed ?? 0,
        wins: parsed.poolStats?.wins ?? 0,
        ballsPotted: parsed.poolStats?.ballsPotted ?? 0,
        selectedCueId: parsed.poolStats?.selectedCueId ?? POOL_CUE_STYLES[0].id,
        selectedFeltId: parsed.poolStats?.selectedFeltId ?? POOL_FELT_THEMES[0].id,
      },
    };
  } catch {
    return fallback;
  }
}

function saveArcadeState(state: StoredArcadeState): StoredArcadeState {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ARCADE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }
  return state;
}

function evaluateAndAutoClaimDaily(state: StoredArcadeState): StoredArcadeState {
  const challenges = getDailyChallenges(state.dailyDateKey);
  let nextXp = state.xp;
  let nextLifetimeXp = state.lifetimeXp;
  let claimedCount = state.totalChallengesClaimed;
  const nextClaimed = [...state.claimedChallengeIds];

  for (const ch of challenges) {
    if (nextClaimed.includes(ch.id)) continue;
    const val = state.dailyCounters[ch.metric] ?? 0;
    if (val >= ch.target) {
      nextClaimed.push(ch.id);
      const reward = Math.round(ch.rewardXp * activeXpMultiplier);
      nextXp += reward;
      nextLifetimeXp += reward;
      claimedCount += 1;
      notifyArcadeXpToast(reward, `Daily: ${ch.title}`);
    }
  }

  return {
    ...state,
    xp: nextXp,
    lifetimeXp: nextLifetimeXp,
    totalChallengesClaimed: claimedCount,
    claimedChallengeIds: nextClaimed,
  };
}

export function recordDailyProgress(updates: {
  addPuzzlesSolved?: number;
  addChessWins?: number;
  addSkiRuns?: number;
  skiScore?: number;
  addPoolWins?: number;
  addPoolBallsPotted?: number;
  addHeistRuns?: number;
  heistScore?: number;
  addDriftRaces?: number;
  driftScore?: number;
  addBrawlWins?: number;
  addBrawlKos?: number;
  addStrikerGoals?: number;
  addStrikerWins?: number;
  addRefereeMatches?: number;
  addRefereeAccurateCalls?: number;
  addSketchGuesses?: number;
  addSketchWins?: number;
  addHookshotDeliveries?: number;
  addHookshotMedals?: number;
  addAutobahnKm?: number;
  addAutobahnQuests?: number;
  addBatcaveRuns?: number;
  batcaveScore?: number;
  addBlockblastLines?: number;
  blockblastScore?: number;
  addBrickblitzBricks?: number;
  brickblitzScore?: number;
  addDinorunnerRuns?: number;
  dinorunnerScore?: number;
  addCasinoRounds?: number;
  casinoWin?: number;
  bonusXp?: number;
  bonusReason?: string;
  addBrilliantMoves?: number;
  variantPlayed?: string;
}): StoredArcadeState {
  const cur = loadArcadeState();
  const c = cur.dailyCounters;
  const nextCounters: DailyProgressCounters = {
    puzzlesSolved: c.puzzlesSolved + (updates.addPuzzlesSolved ?? 0),
    chessWins: c.chessWins + (updates.addChessWins ?? 0),
    skiRuns: c.skiRuns + (updates.addSkiRuns ?? 0),
    skiBestScore: Math.max(c.skiBestScore, updates.skiScore ?? 0),
    poolWins: c.poolWins + (updates.addPoolWins ?? 0),
    poolBallsPotted: c.poolBallsPotted + (updates.addPoolBallsPotted ?? 0),
    heistRuns: (c.heistRuns ?? 0) + (updates.addHeistRuns ?? 0),
    heistBestScore: Math.max(c.heistBestScore ?? 0, updates.heistScore ?? 0),
    driftRaces: (c.driftRaces ?? 0) + (updates.addDriftRaces ?? 0),
    driftBestScore: Math.max(c.driftBestScore ?? 0, updates.driftScore ?? 0),
    brawlWins: (c.brawlWins ?? 0) + (updates.addBrawlWins ?? 0),
    brawlKos: (c.brawlKos ?? 0) + (updates.addBrawlKos ?? 0),
    strikerGoals: (c.strikerGoals ?? 0) + (updates.addStrikerGoals ?? 0),
    strikerWins: (c.strikerWins ?? 0) + (updates.addStrikerWins ?? 0),
    refereeMatches: (c.refereeMatches ?? 0) + (updates.addRefereeMatches ?? 0),
    refereeAccurateCalls:
      (c.refereeAccurateCalls ?? 0) + (updates.addRefereeAccurateCalls ?? 0),
    sketchGuesses: (c.sketchGuesses ?? 0) + (updates.addSketchGuesses ?? 0),
    sketchWins: (c.sketchWins ?? 0) + (updates.addSketchWins ?? 0),
    hookshotDeliveries: (c.hookshotDeliveries ?? 0) + (updates.addHookshotDeliveries ?? 0),
    hookshotMedals: (c.hookshotMedals ?? 0) + (updates.addHookshotMedals ?? 0),
    autobahnKm: Number(((c.autobahnKm ?? 0) + (updates.addAutobahnKm ?? 0)).toFixed(2)),
    autobahnQuests: (c.autobahnQuests ?? 0) + (updates.addAutobahnQuests ?? 0),
    batcaveRuns: (c.batcaveRuns ?? 0) + (updates.addBatcaveRuns ?? 0),
    batcaveBestScore: Math.max(c.batcaveBestScore ?? 0, updates.batcaveScore ?? 0),
    blockblastLines: (c.blockblastLines ?? 0) + (updates.addBlockblastLines ?? 0),
    blockblastBestScore: Math.max(c.blockblastBestScore ?? 0, updates.blockblastScore ?? 0),
    brickblitzBricks: (c.brickblitzBricks ?? 0) + (updates.addBrickblitzBricks ?? 0),
    brickblitzBestScore: Math.max(c.brickblitzBestScore ?? 0, updates.brickblitzScore ?? 0),
    dinorunnerRuns: (c.dinorunnerRuns ?? 0) + (updates.addDinorunnerRuns ?? 0),
    dinorunnerBestScore: Math.max(c.dinorunnerBestScore ?? 0, updates.dinorunnerScore ?? 0),
    casinoRounds: (c.casinoRounds ?? 0) + (updates.addCasinoRounds ?? 0),
    casinoBestWin: Math.max(c.casinoBestWin ?? 0, updates.casinoWin ?? 0),
  };

  const lc = cur.lifetimeCounters;
  const nextVariants = [...lc.variantsPlayed];
  if (updates.variantPlayed && !nextVariants.includes(updates.variantPlayed)) {
    nextVariants.push(updates.variantPlayed);
  }

  const nextLifetimeCounters: LifetimeProgressCounters = {
    puzzlesSolved: lc.puzzlesSolved + (updates.addPuzzlesSolved ?? 0),
    chessWins: lc.chessWins + (updates.addChessWins ?? 0),
    brilliantMoves: lc.brilliantMoves + (updates.addBrilliantMoves ?? 0),
    variantsPlayed: nextVariants,
    skiMedals: lc.skiMedals,
    poolWins: lc.poolWins + (updates.addPoolWins ?? 0),
    driftBestScore: Math.max(lc.driftBestScore, updates.driftScore ?? 0),
    heistBestCash: Math.max(lc.heistBestCash, updates.heistScore ?? 0),
    brawlKos: lc.brawlKos + (updates.addBrawlKos ?? 0),
    strikerGoals: lc.strikerGoals + (updates.addStrikerGoals ?? 0),
    refereeAccurateCalls: lc.refereeAccurateCalls + (updates.addRefereeAccurateCalls ?? 0),
    sketchGuesses: lc.sketchGuesses + (updates.addSketchGuesses ?? 0),
    hookshotDeliveries: (lc.hookshotDeliveries ?? 0) + (updates.addHookshotDeliveries ?? 0),
    autobahnQuests: (lc.autobahnQuests ?? 0) + (updates.addAutobahnQuests ?? 0),
    batcaveBestScore: Math.max(lc.batcaveBestScore ?? 0, updates.batcaveScore ?? 0),
    blockblastLines: (lc.blockblastLines ?? 0) + (updates.addBlockblastLines ?? 0),
    brickblitzBricks: (lc.brickblitzBricks ?? 0) + (updates.addBrickblitzBricks ?? 0),
    dinorunnerBestScore: Math.max(lc.dinorunnerBestScore ?? 0, updates.dinorunnerScore ?? 0),
    casinoBestWin: Math.max(lc.casinoBestWin ?? 0, updates.casinoWin ?? 0),
  };

  const scaledBonus = Math.round((updates.bonusXp ?? 0) * activeXpMultiplier);
  if (scaledBonus > 0) {
    notifyArcadeXpToast(scaledBonus, updates.bonusReason ?? 'Activity Bonus');
  }

  const withBonus: StoredArcadeState = {
    ...cur,
    xp: cur.xp + scaledBonus,
    lifetimeXp: cur.lifetimeXp + scaledBonus,
    dailyCounters: nextCounters,
    lifetimeCounters: nextLifetimeCounters,
    lastActiveDateKey: cur.dailyDateKey,
  };

  const finalState = evaluateAndAutoClaimDaily(withBonus);
  saveArcadeState(finalState);
  notifyArcadeXpChanged();
  return finalState;
}

export function recordPuzzleRushResult(score: number, bestStreak: number): {
  state: StoredArcadeState;
  isNewBest: boolean;
} {
  const cur = loadArcadeState();
  const isNewBest = score > cur.puzzleRushBestScore;
  const next = saveArcadeState({
    ...cur,
    puzzleRushBestScore: Math.max(cur.puzzleRushBestScore, score),
    puzzleRushBestStreak: Math.max(cur.puzzleRushBestStreak, bestStreak),
  });
  return { state: next, isNewBest };
}

export function recordPoolMatchResult(params: {
  wonVsAi: boolean;
  ballsPotted: number;
}): StoredArcadeState {
  const cur = loadArcadeState();
  const updated: StoredArcadeState = {
    ...cur,
    poolStats: {
      ...cur.poolStats,
      gamesPlayed: cur.poolStats.gamesPlayed + 1,
      wins: cur.poolStats.wins + (params.wonVsAi ? 1 : 0),
      ballsPotted: cur.poolStats.ballsPotted + params.ballsPotted,
    },
  };
  saveArcadeState(updated);
  return recordDailyProgress({
    addPoolWins: params.wonVsAi ? 1 : 0,
    addPoolBallsPotted: params.ballsPotted,
    bonusXp: params.wonVsAi ? 35 : 15,
  });
}

export const ARCADE_XP_CHANGED_EVENT = 'sq8-arcade-xp-changed';

export function notifyArcadeXpChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ARCADE_XP_CHANGED_EVENT));
  }
}

const APPLIED_GLOBAL_XP_EPOCH_KEY = 'sq8_applied_global_xp_epoch_v1';
const APPLIED_USER_XP_NONCE_KEY = 'sq8_applied_user_xp_nonce_v1';
const APPLIED_USER_STAT_OVERRIDE_NONCE_KEY = 'sq8_applied_user_stat_override_nonce_v1';

export function getAppliedGlobalXpEpoch(): number {
  if (typeof window === 'undefined') return 0;
  return Number(window.localStorage.getItem(APPLIED_GLOBAL_XP_EPOCH_KEY) ?? '0') || 0;
}

export function setAppliedGlobalXpEpoch(epoch: number): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(APPLIED_GLOBAL_XP_EPOCH_KEY, String(Math.max(0, epoch)));
  }
}

export function getAppliedUserXpNonce(): number {
  if (typeof window === 'undefined') return 0;
  return Number(window.localStorage.getItem(APPLIED_USER_XP_NONCE_KEY) ?? '0') || 0;
}

export function setAppliedUserXpNonce(nonce: number): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(APPLIED_USER_XP_NONCE_KEY, String(Math.max(0, nonce)));
  }
}

export function getAppliedUserStatOverrideNonce(): number {
  if (typeof window === 'undefined') return 0;
  return Number(window.localStorage.getItem(APPLIED_USER_STAT_OVERRIDE_NONCE_KEY) ?? '0') || 0;
}

export function setAppliedUserStatOverrideNonce(nonce: number): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(APPLIED_USER_STAT_OVERRIDE_NONCE_KEY, String(Math.max(0, nonce)));
  }
}

export function resetArcadeXp(options?: { alsoResetUnlocks?: boolean }): StoredArcadeState {
  const cur = loadArcadeState();
  const alsoResetUnlocks = Boolean(options?.alsoResetUnlocks);

  const next: StoredArcadeState = {
    ...cur,
    xp: 0,
    dailyCounters: { ...EMPTY_COUNTERS },
    claimedChallengeIds: [],
    ...(alsoResetUnlocks
      ? {
          totalChallengesClaimed: 0,
          unlockedIds: [],
          poolStats: {
            ...cur.poolStats,
            selectedCueId: POOL_CUE_STYLES[0].id,
            selectedFeltId: POOL_FELT_THEMES[0].id,
          },
        }
      : {}),
  };

  saveArcadeState(next);
  notifyArcadeXpChanged();
  return next;
}

export function selectPoolCue(cueId: string): StoredArcadeState {
  const cur = loadArcadeState();
  const next = saveArcadeState({
    ...cur,
    poolStats: {
      ...cur.poolStats,
      selectedCueId: cueId,
    },
  });
  notifyArcadeXpChanged();
  return next;
}

export function selectPoolFelt(feltId: string): StoredArcadeState {
  const cur = loadArcadeState();
  const next = saveArcadeState({
    ...cur,
    poolStats: {
      ...cur.poolStats,
      selectedFeltId: feltId,
    },
  });
  notifyArcadeXpChanged();
  return next;
}

export function isItemUnlocked(
  state: StoredArcadeState,
  category: ArcadeUnlockCategory,
  targetId: string
): boolean {
  const item = ARCADE_UNLOCKABLES.find(
    (u) => u.category === category && u.targetId === targetId
  );
  if (!item) return true; // default base item
  return state.unlockedIds.includes(item.id);
}

export function unlockArcadeItem(unlockId: string): {
  ok: boolean;
  state: StoredArcadeState;
  error?: string;
} {
  const cur = loadArcadeState();
  const item = ARCADE_UNLOCKABLES.find((u) => u.id === unlockId);
  if (!item) return { ok: false, state: cur, error: 'Reward not found.' };
  const isConsumable = item.category === 'streak-freeze';
  if (!isConsumable && cur.unlockedIds.includes(item.id)) {
    return { ok: true, state: cur };
  }
  if (cur.xp < item.costXp) {
    return { ok: false, state: cur, error: `Need ${item.costXp - cur.xp} more XP.` };
  }
  if (item.category === 'heist-pack') {
    grantHeistXpReward(item.targetId);
  }

  let streakFreezes = cur.streakFreezes ?? 0;
  if (item.category === 'streak-freeze') {
    streakFreezes += 1;
    notifyArcadeXpToast(0, 'Streak Freeze +1 Protected');
  }

  const nextUnlocked = cur.unlockedIds.includes(item.id)
    ? cur.unlockedIds
    : [...cur.unlockedIds, item.id];

  const nextState: StoredArcadeState = {
    ...cur,
    xp: cur.xp - item.costXp,
    unlockedIds: nextUnlocked,
    streakFreezes,
    equippedVictoryFx:
      item.category === 'chess-victory-fx' ? item.targetId : cur.equippedVictoryFx,
    equippedMontageStyle:
      item.category === 'chess-montage-style' ? item.targetId : cur.equippedMontageStyle,
    equippedTitleId:
      item.category === 'profile-title' ? item.targetId : cur.equippedTitleId,
  };

  const saved = saveArcadeState(nextState);
  if (
    item.category === 'chess-victory-fx' ||
    item.category === 'chess-montage-style' ||
    item.category === 'profile-title'
  ) {
    const prefs = loadPreferences();
    savePreferences({
      ...prefs,
      equippedVictoryFx: (nextState.equippedVictoryFx as typeof prefs.equippedVictoryFx) ?? prefs.equippedVictoryFx,
      equippedMontageStyle: (nextState.equippedMontageStyle as typeof prefs.equippedMontageStyle) ?? prefs.equippedMontageStyle,
      equippedTitleId: nextState.equippedTitleId ?? prefs.equippedTitleId,
    });
  }
  notifyArcadeXpChanged();
  return { ok: true, state: saved };
}

export function equipArcadeCosmetic(
  category: 'chess-victory-fx' | 'chess-montage-style' | 'profile-title',
  targetId: string
): StoredArcadeState {
  const cur = loadArcadeState();
  const next: StoredArcadeState = {
    ...cur,
    equippedVictoryFx: category === 'chess-victory-fx' ? targetId : cur.equippedVictoryFx,
    equippedMontageStyle:
      category === 'chess-montage-style' ? targetId : cur.equippedMontageStyle,
    equippedTitleId: category === 'profile-title' ? targetId : cur.equippedTitleId,
  };
  saveArcadeState(next);
  const prefs = loadPreferences();
  savePreferences({
    ...prefs,
    equippedVictoryFx:
      category === 'chess-victory-fx'
        ? (targetId as typeof prefs.equippedVictoryFx)
        : prefs.equippedVictoryFx,
    equippedMontageStyle:
      category === 'chess-montage-style'
        ? (targetId as typeof prefs.equippedMontageStyle)
        : prefs.equippedMontageStyle,
    equippedTitleId: category === 'profile-title' ? targetId : prefs.equippedTitleId,
  });
  notifyArcadeXpChanged();
  return next;
}

export function getChallengeMetricValue(
  counters: DailyProgressCounters,
  metric: DailyChallengeMetric
): number {
  return counters[metric] ?? 0;
}

export function getGameLabel(game: ArcadeGameId): string {
  if (game === 'chess') return 'Chess';
  if (game === 'ski') return 'Cork7 Ski';
  if (game === 'pool') return 'Pool 2.0';
  if (game === 'drift') return 'Apex Drift';
  if (game === 'brawl') return 'Skybound Brawl';
  if (game === 'striker') return 'Striker 3D';
  if (game === 'referee') return 'Referee Sim';
  if (game === 'sketch') return 'SketchRush';
  if (game === 'hookshot') return 'Hookshot Courier';
  if (game === 'autobahn') return 'Autobahn Sim';
  if (game === 'batcave') return 'Bat Cave';
  if (game === 'blockblast') return 'Block Blast';
  if (game === 'brickblitz') return 'Brick Blitz';
  if (game === 'dinorunner') return 'Dino Runner';
  if (game === 'casino') return 'Grand Salon Casino';
  return 'Metro Heist';
}

const CLAIMED_BONUS_QUESTS_KEY = 'sq8_claimed_bonus_quests_v1';
const REDEEMED_PROMOS_KEY = 'sq8_redeemed_promos_v1';

function loadStringList(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

function saveStringList(key: string, items: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items.slice(-40)));
  } catch {
    // ignore storage errors
  }
}

export function buildBonusQuestKey(params: {
  title: string;
  metric: DailyChallengeMetric;
  target: number;
}): string {
  return `${params.title.trim().toLowerCase()}|${params.metric}|${params.target}`;
}

export function syncBonusAdminQuest(quest: {
  enabled: boolean;
  title: string;
  metric: DailyChallengeMetric;
  target: number;
  rewardXp: number;
}): {
  state: StoredArcadeState;
  current: number;
  completed: boolean;
  claimedNow: boolean;
} {
  const cur = loadArcadeState();
  const current = getChallengeMetricValue(cur.dailyCounters, quest.metric);
  if (!quest.enabled || !quest.title.trim()) {
    return { state: cur, current, completed: false, claimedNow: false };
  }
  const qKey = `${cur.dailyDateKey}:${buildBonusQuestKey(quest)}`;
  const claimed = loadStringList(CLAIMED_BONUS_QUESTS_KEY);
  const alreadyClaimed = claimed.includes(qKey);
  if (alreadyClaimed) {
    return { state: cur, current, completed: true, claimedNow: false };
  }
  if (current >= quest.target) {
    const awarded = Math.round(Math.max(10, quest.rewardXp) * activeXpMultiplier);
    const nextState = saveArcadeState({
      ...cur,
      xp: cur.xp + awarded,
      totalChallengesClaimed: cur.totalChallengesClaimed + 1,
    });
    saveStringList(CLAIMED_BONUS_QUESTS_KEY, [...claimed, qKey]);
    return { state: nextState, current, completed: true, claimedNow: true };
  }
  return { state: cur, current, completed: false, claimedNow: false };
}

export function hasRedeemedPromoCode(code: string): boolean {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return false;
  return loadStringList(REDEEMED_PROMOS_KEY).includes(normalized);
}

export function redeemPromoCode(
  enteredCode: string,
  livePromo: { active: boolean; code: string; rewardXp: number }
): {
  ok: boolean;
  xpAwarded: number;
  message: string;
  state: StoredArcadeState;
} {
  const cur = loadArcadeState();
  const normalizedInput = enteredCode.trim().toUpperCase();
  const expectedCode = livePromo.code.trim().toUpperCase();
  if (!livePromo.active || !expectedCode || livePromo.rewardXp <= 0) {
    return { ok: false, xpAwarded: 0, message: 'No promo drop is active right now.', state: cur };
  }
  if (!normalizedInput) {
    return { ok: false, xpAwarded: 0, message: 'Enter a promo code first.', state: cur };
  }
  if (normalizedInput !== expectedCode) {
    return { ok: false, xpAwarded: 0, message: 'That promo code is invalid or expired.', state: cur };
  }
  const redeemed = loadStringList(REDEEMED_PROMOS_KEY);
  if (redeemed.includes(expectedCode)) {
    return { ok: false, xpAwarded: 0, message: 'Code already redeemed on this browser.', state: cur };
  }
  const awarded = Math.max(0, Math.min(2000, Math.round(livePromo.rewardXp)));
  const nextState = saveArcadeState({
    ...cur,
    xp: cur.xp + awarded,
  });
  saveStringList(REDEEMED_PROMOS_KEY, [...redeemed, expectedCode]);
  return {
    ok: true,
    xpAwarded: awarded,
    message: `Redeemed ${expectedCode} for +${awarded} XP!`,
    state: nextState,
  };
}
