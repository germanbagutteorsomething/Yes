import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { ArcadeGameId } from '../types/arcade';
import { loadArcadeState } from '../utils/arcadeProgress';
import {
  loadAutobahnProgress,
  loadBatCaveProgress,
  loadBlockBlastProgress,
  loadBrawlProgress,
  loadBrickBlitzProgress,
  loadCasinoProgress,
  loadChessElo,
  loadDinoRunnerProgress,
  loadDriftProgress,
  loadHeistProgress,
  loadHookshotProgress,
  loadRefereeProgress,
  loadSketchProgress,
  loadSkiProgress,
  loadStrikerProgress,
} from '../utils/storage';

export type LeaderboardCategoryId = 'xp' | ArcadeGameId;

export type LeaderboardScoreField =
  | 'xp'
  | 'chessRating'
  | 'skiBestScore'
  | 'poolWins'
  | 'heistBestScore'
  | 'driftBestScore'
  | 'brawlWins'
  | 'strikerGoals'
  | 'refereeXp'
  | 'sketchBestScore'
  | 'hookshotParcels'
  | 'autobahnKm'
  | 'batcaveBestScore'
  | 'blockblastBestScore'
  | 'brickblitzBestScore'
  | 'dinorunnerBestScore'
  | 'casinoBestWin';

export interface LeaderboardEntry {
  uid: string;
  nickname: string;
  title: string;
  accountType: 'guest' | 'google';
  visibility: 'public';
  xp: number;
  streakDays: number;
  chessRating: number;
  chessWins: number;
  skiBestScore: number;
  poolWins: number;
  poolBallsPotted: number;
  heistBestScore: number;
  heistBestCash: number;
  driftBestScore: number;
  driftChampWins: number;
  brawlWins: number;
  brawlTotalKos: number;
  strikerGoals: number;
  strikerBestSpeed: number;
  refereeXp: number;
  refereeBestAcc: number;
  sketchBestScore: number;
  sketchWins: number;
  hookshotParcels: number;
  hookshotBestSpeed: number;
  autobahnKm: number;
  autobahnBestSpeed: number;
  batcaveBestScore: number;
  blockblastBestScore: number;
  blockblastLines: number;
  brickblitzBestScore: number;
  brickblitzBricks: number;
  dinorunnerBestScore: number;
  dinorunnerDistance: number;
  casinoBestWin: number;
  casinoBestDay: number;
  updatedAtMs: number;
}

export interface LeaderboardChampionRecord {
  uid: string;
  nickname: string;
  title: string;
  score: number;
  secondary: string;
  crownedAtMs: number;
  updatedAtMs: number;
}

export interface LeaderboardFetchResult {
  entries: LeaderboardEntry[];
  source: 'live' | 'saved';
  champion: LeaderboardChampionRecord | null;
  syncedToCloud: boolean;
}

export interface LeaderboardCategoryMeta {
  id: LeaderboardCategoryId;
  label: string;
  shortLabel: string;
  metricField: LeaderboardScoreField;
  metricLabel: string;
  formatPrimary: (value: number) => string;
  formatSecondary: (entry: LeaderboardEntry) => string;
  description: string;
}

const MY_ENTRY_STORAGE_KEY = 'squareeight_my_leaderboard_v1';
const CACHE_STORAGE_KEY = 'squareeight_leaderboards_cache_v1';
const CHAMPIONS_STORAGE_KEY = 'squareeight_leaderboard_champions_v1';
const CACHE_TTL_MS = 30_000;

const fmtInt = (v: number): string => Math.max(0, Math.round(v)).toLocaleString('en-US');

export const LEADERBOARD_CATEGORIES: LeaderboardCategoryMeta[] = [
  {
    id: 'xp',
    label: 'Most XP',
    shortLabel: 'XP',
    metricField: 'xp',
    metricLabel: 'Lifetime XP',
    formatPrimary: (v) => `${fmtInt(v)} XP`,
    formatSecondary: (e) => `${fmtInt(e.streakDays)}d streak`,
    description: 'Total lifetime XP earned across daily challenges, matches, and every arcade mode.',
  },
  {
    id: 'chess',
    label: 'Chess',
    shortLabel: 'Chess',
    metricField: 'chessRating',
    metricLabel: 'Elo Rating',
    formatPrimary: (v) => `${fmtInt(v)} Elo`,
    formatSecondary: (e) => `${fmtInt(e.chessWins)} wins`,
    description: 'Highest rated SquareEight Chess players with at least one rated match.',
  },
  {
    id: 'drift',
    label: 'Apex Drift',
    shortLabel: 'Drift',
    metricField: 'driftBestScore',
    metricLabel: 'Best Drift Score',
    formatPrimary: (v) => `${fmtInt(v)} pts`,
    formatSecondary: (e) => `${fmtInt(e.driftChampWins)} titles`,
    description: 'Single-run peak drift score across all Apex GT Racing 3D circuits.',
  },
  {
    id: 'ski',
    label: 'Cork7 Ski',
    shortLabel: 'Ski',
    metricField: 'skiBestScore',
    metricLabel: 'Best Run',
    formatPrimary: (v) => `${fmtInt(v)} pts`,
    formatSecondary: (e) => `${fmtInt(e.xp)} XP`,
    description: 'Top alpine trick score on any Cork7 Alpine Ski 3D mountain.',
  },
  {
    id: 'pool',
    label: 'Pool 2.0',
    shortLabel: 'Pool',
    metricField: 'poolWins',
    metricLabel: 'Match Wins',
    formatPrimary: (v) => `${fmtInt(v)} ${v === 1 ? 'win' : 'wins'}`,
    formatSecondary: (e) => `${fmtInt(e.poolBallsPotted)} potted`,
    description: 'Most billiards victories across solo AI, trick shots, and online tables.',
  },
  {
    id: 'heist',
    label: 'Metro Heist',
    shortLabel: 'Heist',
    metricField: 'heistBestScore',
    metricLabel: 'High Score',
    formatPrimary: (v) => `${fmtInt(v)} pts`,
    formatSecondary: (e) => `$${fmtInt(e.heistBestCash)} haul`,
    description: 'Highest single-run getaway score in Metro Heist 3D.',
  },
  {
    id: 'brawl',
    label: 'Skybound Brawl',
    shortLabel: 'Brawl',
    metricField: 'brawlWins',
    metricLabel: 'Wins',
    formatPrimary: (v) => `${fmtInt(v)} ${v === 1 ? 'win' : 'wins'}`,
    formatSecondary: (e) => `${fmtInt(e.brawlTotalKos)} KOs`,
    description: 'Most Skybound Brawl match victories and total knockouts.',
  },
  {
    id: 'striker',
    label: 'Striker 3D',
    shortLabel: 'Striker',
    metricField: 'strikerGoals',
    metricLabel: 'Total Goals',
    formatPrimary: (v) => `${fmtInt(v)} goals`,
    formatSecondary: (e) => `${fmtInt(e.strikerBestSpeed)} km/h`,
    description: 'Most total goals scored in Striker Shootout 3D.',
  },
  {
    id: 'referee',
    label: 'Referee Sim',
    shortLabel: 'Referee',
    metricField: 'refereeXp',
    metricLabel: 'Official Pts',
    formatPrimary: (v) => `${fmtInt(v)} pts`,
    formatSecondary: (e) => `${Math.min(100, Math.round(e.refereeBestAcc))}% best acc`,
    description: 'Top match officials ranked by earned Pitch Official points.',
  },
  {
    id: 'sketch',
    label: 'SketchRush',
    shortLabel: 'Sketch',
    metricField: 'sketchBestScore',
    metricLabel: 'Best Score',
    formatPrimary: (v) => `${fmtInt(v)} pts`,
    formatSecondary: (e) => `${fmtInt(e.sketchWins)} wins`,
    description: 'Highest single-game drawing and guessing score in SketchRush Online.',
  },
  {
    id: 'hookshot',
    label: 'Hookshot',
    shortLabel: 'Hookshot',
    metricField: 'hookshotParcels',
    metricLabel: 'Parcels',
    formatPrimary: (v) => `${fmtInt(v)} parcels`,
    formatSecondary: (e) => `${fmtInt(e.hookshotBestSpeed)} km/h`,
    description: 'Most rooftop deliveries completed in Hookshot Courier.',
  },
  {
    id: 'autobahn',
    label: 'Autobahn',
    shortLabel: 'Autobahn',
    metricField: 'autobahnKm',
    metricLabel: 'Distance',
    formatPrimary: (v) => `${fmtInt(v)} km`,
    formatSecondary: (e) => `${fmtInt(e.autobahnBestSpeed)} km/h`,
    description: 'Total kilometers logged across the Autobahn Sim road network.',
  },
  {
    id: 'batcave',
    label: 'Bat Cave',
    shortLabel: 'Bat Cave',
    metricField: 'batcaveBestScore',
    metricLabel: 'High Score',
    formatPrimary: (v) => `${fmtInt(v)} pts`,
    formatSecondary: (e) => `${fmtInt(e.xp)} XP`,
    description: 'Best cavern run score in Bat Cave.',
  },
  {
    id: 'blockblast',
    label: 'Block Blast',
    shortLabel: 'Blocks',
    metricField: 'blockblastBestScore',
    metricLabel: 'High Score',
    formatPrimary: (v) => `${fmtInt(v)} pts`,
    formatSecondary: (e) => `${fmtInt(e.blockblastLines)} lines`,
    description: 'Highest board clear score in Block Blast.',
  },
  {
    id: 'brickblitz',
    label: 'Brick Blitz',
    shortLabel: 'Bricks',
    metricField: 'brickblitzBestScore',
    metricLabel: 'High Score',
    formatPrimary: (v) => `${fmtInt(v)} pts`,
    formatSecondary: (e) => `${fmtInt(e.brickblitzBricks)} bricks`,
    description: 'Top arcade breakout score in Brick Blitz.',
  },
  {
    id: 'dinorunner',
    label: 'Dino Runner',
    shortLabel: 'Dino',
    metricField: 'dinorunnerBestScore',
    metricLabel: 'High Score',
    formatPrimary: (v) => `${fmtInt(v)} pts`,
    formatSecondary: (e) => `${fmtInt(e.dinorunnerDistance)} m total`,
    description: 'Longest high-score sprint in Dino Runner.',
  },
  {
    id: 'casino',
    label: 'Grand Salon',
    shortLabel: 'Salon',
    metricField: 'casinoBestWin',
    metricLabel: 'Best Win',
    formatPrimary: (v) => `$${fmtInt(v)}`,
    formatSecondary: (e) => `Day ${Math.max(1, Math.round(e.casinoBestDay))}`,
    description: 'Biggest single-hand payout in Grand Salon.',
  },
];

export const LEADERBOARD_CATEGORY_MAP = new Map<LeaderboardCategoryId, LeaderboardCategoryMeta>(
  LEADERBOARD_CATEGORIES.map((c) => [c.id, c])
);

function clampInt(val: unknown, maxVal: number, minVal = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return minVal;
  return Math.max(minVal, Math.min(maxVal, Math.round(num)));
}

function sanitizeNickname(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : 'Player';
}

function sanitizeTitle(raw: string | undefined): string {
  if (!raw) return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 32);
}

function safeReadStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

/** Merges two snapshots keeping the highest recorded stats so a #1 record is never lost. */
function mergeHighScores(primary: LeaderboardEntry, saved: LeaderboardEntry): LeaderboardEntry {
  return {
    uid: primary.uid,
    nickname: primary.nickname || saved.nickname,
    title: primary.title || saved.title,
    accountType: primary.accountType,
    visibility: 'public',
    xp: Math.max(primary.xp, saved.xp),
    streakDays: Math.max(primary.streakDays, saved.streakDays),
    // Preserve current Elo if player played locally; otherwise retain saved remote Elo
    chessRating: primary.chessRating > 0 ? primary.chessRating : saved.chessRating,
    chessWins: Math.max(primary.chessWins, saved.chessWins),
    skiBestScore: Math.max(primary.skiBestScore, saved.skiBestScore),
    poolWins: Math.max(primary.poolWins, saved.poolWins),
    poolBallsPotted: Math.max(primary.poolBallsPotted, saved.poolBallsPotted),
    heistBestScore: Math.max(primary.heistBestScore, saved.heistBestScore),
    heistBestCash: Math.max(primary.heistBestCash, saved.heistBestCash),
    driftBestScore: Math.max(primary.driftBestScore, saved.driftBestScore),
    driftChampWins: Math.max(primary.driftChampWins, saved.driftChampWins),
    brawlWins: Math.max(primary.brawlWins, saved.brawlWins),
    brawlTotalKos: Math.max(primary.brawlTotalKos, saved.brawlTotalKos),
    strikerGoals: Math.max(primary.strikerGoals, saved.strikerGoals),
    strikerBestSpeed: Math.max(primary.strikerBestSpeed, saved.strikerBestSpeed),
    refereeXp: Math.max(primary.refereeXp, saved.refereeXp),
    refereeBestAcc: Math.max(primary.refereeBestAcc, saved.refereeBestAcc),
    sketchBestScore: Math.max(primary.sketchBestScore, saved.sketchBestScore),
    sketchWins: Math.max(primary.sketchWins, saved.sketchWins),
    hookshotParcels: Math.max(primary.hookshotParcels, saved.hookshotParcels),
    hookshotBestSpeed: Math.max(primary.hookshotBestSpeed, saved.hookshotBestSpeed),
    autobahnKm: Math.max(primary.autobahnKm, saved.autobahnKm),
    autobahnBestSpeed: Math.max(primary.autobahnBestSpeed, saved.autobahnBestSpeed),
    batcaveBestScore: Math.max(primary.batcaveBestScore, saved.batcaveBestScore),
    blockblastBestScore: Math.max(primary.blockblastBestScore, saved.blockblastBestScore),
    blockblastLines: Math.max(primary.blockblastLines, saved.blockblastLines),
    brickblitzBestScore: Math.max(primary.brickblitzBestScore, saved.brickblitzBestScore),
    brickblitzBricks: Math.max(primary.brickblitzBricks, saved.brickblitzBricks),
    dinorunnerBestScore: Math.max(primary.dinorunnerBestScore, saved.dinorunnerBestScore),
    dinorunnerDistance: Math.max(primary.dinorunnerDistance, saved.dinorunnerDistance),
    casinoBestWin: Math.max(primary.casinoBestWin, saved.casinoBestWin),
    casinoBestDay: Math.max(primary.casinoBestDay, saved.casinoBestDay),
    updatedAtMs: Math.max(primary.updatedAtMs, saved.updatedAtMs),
  };
}

function loadSavedMyEntry(uid: string): LeaderboardEntry | null {
  const saved = safeReadStorage<LeaderboardEntry | null>(MY_ENTRY_STORAGE_KEY, null);
  if (!saved || typeof saved !== 'object') return null;
  if (saved.uid && uid && saved.uid !== uid) return null;
  return parseEntryDoc(saved as unknown as Record<string, unknown>, uid);
}

function saveMyEntryLocally(entry: LeaderboardEntry): void {
  safeWriteStorage(MY_ENTRY_STORAGE_KEY, entry);
}

export function loadSavedChampion(
  categoryId: LeaderboardCategoryId
): LeaderboardChampionRecord | null {
  const all = safeReadStorage<Partial<Record<LeaderboardCategoryId, LeaderboardChampionRecord>>>(
    CHAMPIONS_STORAGE_KEY,
    {}
  );
  const rec = all[categoryId];
  if (!rec || typeof rec.score !== 'number' || rec.score <= 0) return null;
  return rec;
}

function persistChampionIfTop(
  categoryId: LeaderboardCategoryId,
  topEntry: LeaderboardEntry | null
): LeaderboardChampionRecord | null {
  const all = safeReadStorage<Partial<Record<LeaderboardCategoryId, LeaderboardChampionRecord>>>(
    CHAMPIONS_STORAGE_KEY,
    {}
  );
  const meta = LEADERBOARD_CATEGORY_MAP.get(categoryId) ?? LEADERBOARD_CATEGORIES[0];
  const existing = all[categoryId] ?? null;

  if (!topEntry) {
    return existing && existing.score > 0 ? existing : null;
  }

  const topScore = topEntry[meta.metricField];
  if (topScore <= 0) {
    return existing && existing.score > 0 ? existing : null;
  }

  // Keep existing champion crownedAtMs when the same #1 player stays on top
  const sameChamp = existing && existing.uid === topEntry.uid;
  const next: LeaderboardChampionRecord = {
    uid: topEntry.uid,
    nickname: topEntry.nickname,
    title: topEntry.title,
    score: topScore,
    secondary: meta.formatSecondary(topEntry),
    crownedAtMs: sameChamp ? existing.crownedAtMs : Date.now(),
    updatedAtMs: Date.now(),
  };

  // Only write if changed meaningfully so localStorage stays clean
  if (
    !existing ||
    existing.uid !== next.uid ||
    existing.score !== next.score ||
    existing.nickname !== next.nickname ||
    existing.title !== next.title
  ) {
    all[categoryId] = next;
    safeWriteStorage(CHAMPIONS_STORAGE_KEY, all);
  }
  return next;
}

interface CacheBucket {
  fetchedAtMs: number;
  entries: LeaderboardEntry[];
  source: 'live' | 'saved';
}

const categoryCache = new Map<LeaderboardCategoryId, CacheBucket>();

function loadPersistedCache(): Partial<Record<LeaderboardCategoryId, CacheBucket>> {
  return safeReadStorage<Partial<Record<LeaderboardCategoryId, CacheBucket>>>(
    CACHE_STORAGE_KEY,
    {}
  );
}

function savePersistedCacheBucket(categoryId: LeaderboardCategoryId, bucket: CacheBucket): void {
  categoryCache.set(categoryId, bucket);
  const all = loadPersistedCache();
  all[categoryId] = bucket;
  safeWriteStorage(CACHE_STORAGE_KEY, all);
}

/** Collects a strictly bounded local leaderboard snapshot merged with the player's saved highs. */
export function buildLocalLeaderboardEntry(
  uid: string,
  nickname: string,
  accountType: 'guest' | 'google',
  options?: { allowDecrease?: boolean }
): LeaderboardEntry {
  const arcade = loadArcadeState();
  const chess = loadChessElo();
  const ski = loadSkiProgress();
  const heist = loadHeistProgress();
  const drift = loadDriftProgress();
  const brawl = loadBrawlProgress();
  const striker = loadStrikerProgress();
  const referee = loadRefereeProgress();
  const sketch = loadSketchProgress();
  const hookshot = loadHookshotProgress();
  const autobahn = loadAutobahnProgress();
  const batcave = loadBatCaveProgress();
  const blockblast = loadBlockBlastProgress();
  const brickblitz = loadBrickBlitzProgress();
  const dinorunner = loadDinoRunnerProgress();
  const casino = loadCasinoProgress();

  const skiBestScore = Object.values(ski.records).reduce(
    (max, rec) => Math.max(max, clampInt(rec?.bestScore, 50_000_000)),
    0
  );
  const driftBestScore = Object.values(drift.records).reduce(
    (max, rec) => Math.max(max, clampInt(rec?.bestDriftScore, 50_000_000)),
    0
  );
  const hasPlayedChess =
    chess.gamesRated > 0 || chess.wins > 0 || chess.losses > 0 || chess.draws > 0;

  const current: LeaderboardEntry = {
    uid,
    nickname: sanitizeNickname(nickname),
    title: sanitizeTitle(arcade.equippedTitleId),
    accountType,
    visibility: 'public',
    xp: clampInt(Math.max(arcade.xp, arcade.lifetimeXp), 10_000_000),
    streakDays: clampInt(arcade.streakDays, 36_500, 1),
    chessRating: hasPlayedChess ? clampInt(chess.rating, 4_000) : 0,
    chessWins: clampInt(chess.wins, 1_000_000),
    skiBestScore,
    poolWins: clampInt(arcade.poolStats?.wins ?? 0, 1_000_000),
    poolBallsPotted: clampInt(arcade.poolStats?.ballsPotted ?? 0, 10_000_000),
    heistBestScore: clampInt(heist.bestScore, 100_000_000),
    heistBestCash: clampInt(heist.bestCash, 100_000_000),
    driftBestScore,
    driftChampWins: clampInt(drift.championshipWins ?? 0, 100_000),
    brawlWins: clampInt(brawl.wins, 1_000_000),
    brawlTotalKos: clampInt(brawl.totalKos, 10_000_000),
    strikerGoals: clampInt(striker.goalsScored, 1_000_000),
    strikerBestSpeed: clampInt(striker.bestShotSpeedKmh, 400),
    refereeXp: clampInt(referee.xpPoints, 10_000_000),
    refereeBestAcc: clampInt(referee.bestAccuracyPct, 100),
    sketchBestScore: clampInt(sketch.bestScore, 1_000_000),
    sketchWins: clampInt(sketch.wins, 1_000_000),
    hookshotParcels: clampInt(hookshot.totalParcels, 1_000_000),
    hookshotBestSpeed: clampInt(hookshot.bestSpeedKmh, 500),
    autobahnKm: clampInt(autobahn.totalDistanceKm, 10_000_000),
    autobahnBestSpeed: clampInt(autobahn.bestSpeedKmh, 600),
    batcaveBestScore: clampInt(batcave.bestScore, 100_000_000),
    blockblastBestScore: clampInt(blockblast.bestScore, 100_000_000),
    blockblastLines: clampInt(blockblast.totalLinesCleared, 10_000_000),
    brickblitzBestScore: clampInt(brickblitz.bestScore, 100_000_000),
    brickblitzBricks: clampInt(brickblitz.totalBricksBroken, 100_000_000),
    dinorunnerBestScore: clampInt(dinorunner.bestScore, 100_000_000),
    dinorunnerDistance: clampInt(dinorunner.totalDistance, 100_000_000),
    casinoBestWin: clampInt(casino.bestWin, 1_000_000_000),
    casinoBestDay: clampInt(casino.bestDay, 100_000),
    updatedAtMs: Date.now(),
  };

  if (options?.allowDecrease) {
    return current;
  }

  const saved = loadSavedMyEntry(uid);
  return saved ? mergeHighScores(current, saved) : current;
}

function getEntrySignature(entry: LeaderboardEntry): string {
  return [
    entry.nickname,
    entry.title,
    entry.xp,
    entry.streakDays,
    entry.chessRating,
    entry.chessWins,
    entry.skiBestScore,
    entry.poolWins,
    entry.poolBallsPotted,
    entry.heistBestScore,
    entry.heistBestCash,
    entry.driftBestScore,
    entry.driftChampWins,
    entry.brawlWins,
    entry.brawlTotalKos,
    entry.strikerGoals,
    entry.strikerBestSpeed,
    entry.refereeXp,
    entry.refereeBestAcc,
    entry.sketchBestScore,
    entry.sketchWins,
    entry.hookshotParcels,
    entry.hookshotBestSpeed,
    entry.autobahnKm,
    entry.autobahnBestSpeed,
    entry.batcaveBestScore,
    entry.blockblastBestScore,
    entry.blockblastLines,
    entry.brickblitzBestScore,
    entry.brickblitzBricks,
    entry.dinorunnerBestScore,
    entry.dinorunnerDistance,
    entry.casinoBestWin,
    entry.casinoBestDay,
  ].join('|');
}

function hasAnyLeaderboardScore(entry: LeaderboardEntry): boolean {
  return (
    entry.xp > 0 ||
    entry.chessRating > 0 ||
    entry.skiBestScore > 0 ||
    entry.poolWins > 0 ||
    entry.heistBestScore > 0 ||
    entry.driftBestScore > 0 ||
    entry.brawlWins > 0 ||
    entry.strikerGoals > 0 ||
    entry.refereeXp > 0 ||
    entry.sketchBestScore > 0 ||
    entry.hookshotParcels > 0 ||
    entry.autobahnKm > 0 ||
    entry.batcaveBestScore > 0 ||
    entry.blockblastBestScore > 0 ||
    entry.brickblitzBestScore > 0 ||
    entry.dinorunnerBestScore > 0 ||
    entry.casinoBestWin > 0
  );
}

function rankEntries(
  rows: LeaderboardEntry[],
  field: LeaderboardScoreField,
  maxEntries: number,
  options?: { stripLocal?: boolean }
): LeaderboardEntry[] {
  // Deduplicate by uid, keeping the highest score and newest nickname for each player
  const byUid = new Map<string, LeaderboardEntry>();
  for (const row of rows) {
    if (!row?.uid) continue;
    if (options?.stripLocal && row.uid === 'local') continue;
    const prev = byUid.get(row.uid);
    if (!prev) {
      byUid.set(row.uid, row);
    } else if (
      row[field] > prev[field] ||
      (row[field] === prev[field] && row.updatedAtMs >= prev.updatedAtMs)
    ) {
      byUid.set(row.uid, mergeHighScores(row, prev));
    }
  }

  return Array.from(byUid.values())
    .filter((entry) => entry[field] > 0)
    .sort((a, b) => {
      const diff = b[field] - a[field];
      if (diff !== 0) return diff;
      if (b.xp !== a.xp) return b.xp - a.xp;
      return a.updatedAtMs - b.updatedAtMs;
    })
    .slice(0, maxEntries);
}

let lastSyncedSig = '';
let lastSyncedUid = '';
let lastSyncAttemptMs = 0;
let remoteMergedUid = '';
let lastCloudSyncOk = false;

export function getLastCloudSyncOk(): boolean {
  return lastCloudSyncOk;
}

/** Uploads the player's merged high-score snapshot, saving locally and preserving #1 scores. */
export async function syncMyLeaderboardEntry(params: {
  user: User;
  nickname: string;
  force?: boolean;
  allowDecrease?: boolean;
}): Promise<{ entry: LeaderboardEntry | null; syncedToCloud: boolean }> {
  const { user, nickname, force = false, allowDecrease = false } = params;
  if (!user?.uid) return { entry: null, syncedToCloud: false };

  const accountType: 'guest' | 'google' = user.isAnonymous ? 'guest' : 'google';
  let entry = buildLocalLeaderboardEntry(user.uid, nickname, accountType, { allowDecrease });

  if (!force && !allowDecrease && !hasAnyLeaderboardScore(entry)) {
    return { entry, syncedToCloud: lastCloudSyncOk };
  }

  // Always save the player's merged high scores locally so #1 records survive reloads/offline
  saveMyEntryLocally(entry);
  for (const cat of LEADERBOARD_CATEGORIES) {
    const score = entry[cat.metricField];
    if (score <= 0) continue;
    const savedChamp = loadSavedChampion(cat.id);
    if (!savedChamp || score >= savedChamp.score || savedChamp.uid === entry.uid) {
      const cached = categoryCache.get(cat.id) ?? loadPersistedCache()[cat.id];
      const mergedList = rankEntries([...(cached?.entries ?? []), entry], cat.metricField, 50, {
        stripLocal: entry.uid !== 'local',
      });
      if (mergedList.length > 0) {
        persistChampionIfTop(cat.id, mergedList[0]);
      }
    }
  }

  const sig = getEntrySignature(entry);
  const now = Date.now();
  if (!force && !allowDecrease && lastSyncedUid === user.uid && lastSyncedSig === sig) {
    return { entry, syncedToCloud: lastCloudSyncOk };
  }
  if (!force && !allowDecrease && lastSyncedUid === user.uid && now - lastSyncAttemptMs < 4000) {
    return { entry, syncedToCloud: lastCloudSyncOk };
  }

  lastSyncAttemptMs = now;
  const docRef = doc(db, 'leaderboards', user.uid);

  // One-time remote merge per session so logging in on a fresh device never wipes a saved #1 score
  if (!allowDecrease && remoteMergedUid !== user.uid) {
    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        const remote = parseEntryDoc(existingSnap.data() as Record<string, unknown>, user.uid);
        entry = mergeHighScores(entry, remote);
        saveMyEntryLocally(entry);
      }
      remoteMergedUid = user.uid;
    } catch {
      // Proceed to write attempt (or fall back silently if rules/network block reads)
    }
  }

  const payload = {
    uid: entry.uid,
    nickname: entry.nickname,
    title: entry.title,
    accountType: entry.accountType,
    visibility: 'public' as const,
    xp: entry.xp,
    streakDays: entry.streakDays,
    chessRating: entry.chessRating,
    chessWins: entry.chessWins,
    skiBestScore: entry.skiBestScore,
    poolWins: entry.poolWins,
    poolBallsPotted: entry.poolBallsPotted,
    heistBestScore: entry.heistBestScore,
    heistBestCash: entry.heistBestCash,
    driftBestScore: entry.driftBestScore,
    driftChampWins: entry.driftChampWins,
    brawlWins: entry.brawlWins,
    brawlTotalKos: entry.brawlTotalKos,
    strikerGoals: entry.strikerGoals,
    strikerBestSpeed: entry.strikerBestSpeed,
    refereeXp: entry.refereeXp,
    refereeBestAcc: entry.refereeBestAcc,
    sketchBestScore: entry.sketchBestScore,
    sketchWins: entry.sketchWins,
    hookshotParcels: entry.hookshotParcels,
    hookshotBestSpeed: entry.hookshotBestSpeed,
    autobahnKm: entry.autobahnKm,
    autobahnBestSpeed: entry.autobahnBestSpeed,
    batcaveBestScore: entry.batcaveBestScore,
    blockblastBestScore: entry.blockblastBestScore,
    blockblastLines: entry.blockblastLines,
    brickblitzBestScore: entry.brickblitzBestScore,
    brickblitzBricks: entry.brickblitzBricks,
    dinorunnerBestScore: entry.dinorunnerBestScore,
    dinorunnerDistance: entry.dinorunnerDistance,
    casinoBestWin: entry.casinoBestWin,
    casinoBestDay: entry.casinoBestDay,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    lastSyncedUid = user.uid;
    lastSyncedSig = getEntrySignature(entry);
    lastCloudSyncOk = true;
    remoteMergedUid = user.uid;
    if (force || allowDecrease) {
      categoryCache.clear();
    }
    return { entry, syncedToCloud: true };
  } catch (err) {
    lastCloudSyncOk = false;
    console.warn('Leaderboard cloud sync unavailable; keeping saved local record:', err);
    return { entry, syncedToCloud: false };
  }
}

function parseEntryDoc(raw: Record<string, unknown>, id: string): LeaderboardEntry {
  const ts = raw.updatedAt as Timestamp | undefined;
  const updatedAtMs =
    ts && typeof ts.toMillis === 'function'
      ? ts.toMillis()
      : typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs)
        ? raw.updatedAtMs
        : Date.now();
  return {
    uid: typeof raw.uid === 'string' && raw.uid ? raw.uid : id,
    nickname: typeof raw.nickname === 'string' && raw.nickname ? raw.nickname : 'Player',
    title: typeof raw.title === 'string' ? raw.title : '',
    accountType: raw.accountType === 'google' ? 'google' : 'guest',
    visibility: 'public',
    xp: clampInt(raw.xp, 10_000_000),
    streakDays: clampInt(raw.streakDays, 36_500, 1),
    chessRating: clampInt(raw.chessRating, 4_000),
    chessWins: clampInt(raw.chessWins, 1_000_000),
    skiBestScore: clampInt(raw.skiBestScore, 50_000_000),
    poolWins: clampInt(raw.poolWins, 1_000_000),
    poolBallsPotted: clampInt(raw.poolBallsPotted, 10_000_000),
    heistBestScore: clampInt(raw.heistBestScore, 100_000_000),
    heistBestCash: clampInt(raw.heistBestCash, 100_000_000),
    driftBestScore: clampInt(raw.driftBestScore, 50_000_000),
    driftChampWins: clampInt(raw.driftChampWins, 100_000),
    brawlWins: clampInt(raw.brawlWins, 1_000_000),
    brawlTotalKos: clampInt(raw.brawlTotalKos, 10_000_000),
    strikerGoals: clampInt(raw.strikerGoals, 1_000_000),
    strikerBestSpeed: clampInt(raw.strikerBestSpeed, 400),
    refereeXp: clampInt(raw.refereeXp, 10_000_000),
    refereeBestAcc: clampInt(raw.refereeBestAcc, 100),
    sketchBestScore: clampInt(raw.sketchBestScore, 1_000_000),
    sketchWins: clampInt(raw.sketchWins, 1_000_000),
    hookshotParcels: clampInt(raw.hookshotParcels, 1_000_000),
    hookshotBestSpeed: clampInt(raw.hookshotBestSpeed, 500),
    autobahnKm: clampInt(raw.autobahnKm, 10_000_000),
    autobahnBestSpeed: clampInt(raw.autobahnBestSpeed, 600),
    batcaveBestScore: clampInt(raw.batcaveBestScore, 100_000_000),
    blockblastBestScore: clampInt(raw.blockblastBestScore, 100_000_000),
    blockblastLines: clampInt(raw.blockblastLines, 10_000_000),
    brickblitzBestScore: clampInt(raw.brickblitzBestScore, 100_000_000),
    brickblitzBricks: clampInt(raw.brickblitzBricks, 100_000_000),
    dinorunnerBestScore: clampInt(raw.dinorunnerBestScore, 100_000_000),
    dinorunnerDistance: clampInt(raw.dinorunnerDistance, 100_000_000),
    casinoBestWin: clampInt(raw.casinoBestWin, 1_000_000_000),
    casinoBestDay: clampInt(raw.casinoBestDay, 100_000),
    updatedAtMs,
  };
}

export function clearLeaderboardCache(): void {
  categoryCache.clear();
}

/**
 * Fetches rankings for a category and persists both the ranking list and #1 champion.
 * Falls back gracefully to saved local rankings (including your live score) when offline
 * or before Firestore rules are deployed so #1 is always shown and preserved.
 */
export async function fetchLeaderboard(
  categoryId: LeaderboardCategoryId,
  options?: {
    forceRefresh?: boolean;
    maxEntries?: number;
    myEntry?: LeaderboardEntry | null;
  }
): Promise<LeaderboardFetchResult> {
  const maxEntries = options?.maxEntries ?? 50;
  const meta = LEADERBOARD_CATEGORY_MAP.get(categoryId) ?? LEADERBOARD_CATEGORIES[0];
  const field = meta.metricField;
  const myEntry = options?.myEntry ?? null;

  const stripLocal = Boolean(myEntry && myEntry.uid !== 'local');

  const memCached = categoryCache.get(categoryId);
  if (
    !options?.forceRefresh &&
    memCached &&
    Date.now() - memCached.fetchedAtMs < CACHE_TTL_MS
  ) {
    const merged = rankEntries(
      myEntry ? [...memCached.entries, myEntry] : memCached.entries,
      field,
      maxEntries,
      { stripLocal }
    );
    const champion = persistChampionIfTop(categoryId, merged[0] ?? null);
    return {
      entries: merged,
      source: memCached.source,
      champion,
      syncedToCloud: memCached.source === 'live',
    };
  }

  const colRef = collection(db, 'leaderboards');
  let liveRows: LeaderboardEntry[] | null = null;

  try {
    const q = query(
      colRef,
      where('visibility', '==', 'public'),
      orderBy(field, 'desc'),
      limit(maxEntries)
    );
    const snap = await getDocs(q);
    liveRows = snap.docs.map((d) => parseEntryDoc(d.data() as Record<string, unknown>, d.id));
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : String(err);
    // Fallback when Firestore Standard Edition lacks a composite index
    if (code === 'failed-precondition' || msg.toLowerCase().includes('index')) {
      try {
        const fallbackQ = query(colRef, where('visibility', '==', 'public'), limit(200));
        const fallbackSnap = await getDocs(fallbackQ);
        liveRows = fallbackSnap.docs.map((d) =>
          parseEntryDoc(d.data() as Record<string, unknown>, d.id)
        );
      } catch {
        liveRows = null;
      }
    } else {
      liveRows = null;
    }
  }

  if (liveRows !== null) {
    const combined = rankEntries(
      myEntry ? [...liveRows, myEntry] : liveRows,
      field,
      maxEntries,
      { stripLocal }
    );
    savePersistedCacheBucket(categoryId, {
      fetchedAtMs: Date.now(),
      entries: combined,
      source: 'live',
    });
    const champion = persistChampionIfTop(categoryId, combined[0] ?? null);
    return {
      entries: combined,
      source: 'live',
      champion,
      syncedToCloud: true,
    };
  }

  // Saved local fallback so the player at #1 and cached rankings always remain visible & saved
  const persistedBucket = loadPersistedCache()[categoryId];
  const savedRows = persistedBucket?.entries ?? [];
  const mergedSaved = rankEntries(
    myEntry ? [...savedRows, myEntry] : savedRows,
    field,
    maxEntries,
    { stripLocal }
  );
  savePersistedCacheBucket(categoryId, {
    fetchedAtMs: Date.now(),
    entries: mergedSaved,
    source: 'saved',
  });
  const champion = persistChampionIfTop(categoryId, mergedSaved[0] ?? null);
  return {
    entries: mergedSaved,
    source: 'saved',
    champion,
    syncedToCloud: false,
  };
}
