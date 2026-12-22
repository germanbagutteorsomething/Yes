import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { ArcadeGameId } from '../types/arcade';
import { ARCADE_XP_CHANGED_EVENT, loadArcadeState } from '../utils/arcadeProgress';
import {
  loadAutobahnProgress,
  loadBatCaveProgress,
  loadBlockBlastProgress,
  loadBrawlProgress,
  loadBrickBlitzProgress,
  loadCasinoProgress,
  loadChessElo,
  loadDefeatedBots,
  loadDefeatedLevels,
  loadDinoRunnerProgress,
  loadDriftProgress,
  loadHeistProgress,
  loadHookshotProgress,
  loadRefereeProgress,
  loadSavedMatches,
  loadSketchProgress,
  loadSkiProgress,
  loadStrikerProgress,
} from '../utils/storage';
import { decodeDriftPeerPacket } from './onlineDriftService';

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
  | 'casinoBestProfit';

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
  casinoBestProfit: number;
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

export type LeaderboardSyncErrorKind = 'none' | 'permission-denied' | 'quota' | 'network';

export interface LeaderboardFetchResult {
  entries: LeaderboardEntry[];
  source: 'live' | 'saved';
  champion: LeaderboardChampionRecord | null;
  syncedToCloud: boolean;
  errorKind: LeaderboardSyncErrorKind;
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
const CLOUD_BACKFILL_STORAGE_KEY = 'squareeight_leaderboard_cloud_backfill_v1';
const LEADERBOARD_HIDDEN_KEY = 'squareeight_leaderboard_hidden_v1';
const CACHE_TTL_MS = 30_000;

export function isLeaderboardSelfHidden(uid: string): boolean {
  if (!uid || uid === 'local') return false;
  const hiddenMap = safeReadStorage<Record<string, boolean>>(LEADERBOARD_HIDDEN_KEY, {});
  return Boolean(hiddenMap[uid]);
}

export function setLeaderboardSelfHidden(uid: string, hidden: boolean): void {
  if (!uid || uid === 'local') return;
  const hiddenMap = safeReadStorage<Record<string, boolean>>(LEADERBOARD_HIDDEN_KEY, {});
  if (hidden) {
    hiddenMap[uid] = true;
  } else {
    delete hiddenMap[uid];
  }
  safeWriteStorage(LEADERBOARD_HIDDEN_KEY, hiddenMap);
}

interface CloudBackfillRecord {
  uid: string;
  completedAtMs: number;
  chessGames: number;
  chessWins: number;
  poolWins: number;
  driftWins: number;
  driftBestScore: number;
  sketchWins: number;
  sketchBestScore: number;
}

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
    metricField: 'casinoBestProfit',
    metricLabel: 'Peak Profit',
    formatPrimary: (v) => (v > 0 ? `+${fmtInt(v)} €` : '0 €'),
    formatSecondary: (e) => {
      const day = Math.max(1, Math.round(e.casinoBestDay));
      return e.casinoBestWin > 0 ? `Day ${day} · +${fmtInt(e.casinoBestWin)} € best hand` : `Day ${day}`;
    },
    description: 'Highest net profit above the €500 starting bankroll in a Grand Salon run.',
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
    casinoBestProfit: Math.max(primary.casinoBestProfit, saved.casinoBestProfit),
    casinoBestWin: Math.max(primary.casinoBestWin, saved.casinoBestWin),
    casinoBestDay: Math.max(primary.casinoBestDay, saved.casinoBestDay),
    updatedAtMs: Math.max(primary.updatedAtMs, saved.updatedAtMs),
  };
}

function loadSavedMyEntry(uid: string): LeaderboardEntry | null {
  const saved = safeReadStorage<LeaderboardEntry | null>(MY_ENTRY_STORAGE_KEY, null);
  if (!saved || typeof saved !== 'object') return null;
  // Migrate pre-auth local records, or match current uid; never leak one Google user's saved entry to another
  if (saved.uid && uid && saved.uid !== uid && saved.uid !== 'local') {
    return null;
  }
  return parseEntryDoc(saved as unknown as Record<string, unknown>, uid);
}

function saveMyEntryLocally(entry: LeaderboardEntry): void {
  safeWriteStorage(MY_ENTRY_STORAGE_KEY, entry);
}

const EMPTY_BACKFILL: CloudBackfillRecord = {
  uid: '',
  completedAtMs: 0,
  chessGames: 0,
  chessWins: 0,
  poolWins: 0,
  driftWins: 0,
  driftBestScore: 0,
  sketchWins: 0,
  sketchBestScore: 0,
};

function loadCloudBackfillRecord(uid: string): CloudBackfillRecord {
  if (!uid || uid === 'local') return EMPTY_BACKFILL;
  const all = safeReadStorage<Record<string, CloudBackfillRecord>>(CLOUD_BACKFILL_STORAGE_KEY, {});
  const rec = all[uid];
  if (!rec || typeof rec !== 'object') return EMPTY_BACKFILL;
  return {
    uid,
    completedAtMs: Number(rec.completedAtMs) || 0,
    chessGames: clampInt(rec.chessGames, 1_000_000),
    chessWins: clampInt(rec.chessWins, 1_000_000),
    poolWins: clampInt(rec.poolWins, 1_000_000),
    driftWins: clampInt(rec.driftWins, 100_000),
    driftBestScore: clampInt(rec.driftBestScore, 50_000_000),
    sketchWins: clampInt(rec.sketchWins, 1_000_000),
    sketchBestScore: clampInt(rec.sketchBestScore, 1_000_000),
  };
}

function saveCloudBackfillRecord(record: CloudBackfillRecord): void {
  if (!record.uid || record.uid === 'local') return;
  const all = safeReadStorage<Record<string, CloudBackfillRecord>>(CLOUD_BACKFILL_STORAGE_KEY, {});
  all[record.uid] = record;
  safeWriteStorage(CLOUD_BACKFILL_STORAGE_KEY, all);
}

function classifyFirestoreError(err: unknown): LeaderboardSyncErrorKind {
  const code = (err as { code?: string })?.code ?? '';
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (code === 'permission-denied' || msg.includes('permission')) {
    return 'permission-denied';
  }
  if (code === 'resource-exhausted' || msg.includes('quota')) {
    return 'quota';
  }
  return 'network';
}

const backfilledThisSession = new Set<string>();

/**
 * Recovers historical match/game stats for any logged-in user (guest or Google)
 * from existing Firestore collections so old scores earned before Leaderboards
 * or on other devices are automatically included.
 */
async function backfillCloudHistoryForUser(uid: string, force = false): Promise<CloudBackfillRecord> {
  const existing = loadCloudBackfillRecord(uid);
  if (!uid || uid === 'local') return existing;
  if (!force && (backfilledThisSession.has(uid) || existing.completedAtMs > 0)) {
    backfilledThisSession.add(uid);
    return existing;
  }

  let chessGamesCount = existing.chessGames;
  let chessWinsCount = existing.chessWins;
  let poolWinsCount = existing.poolWins;
  let driftWinsCount = existing.driftWins;
  let driftBestScoreVal = existing.driftBestScore;
  let sketchWinsCount = existing.sketchWins;
  let sketchBestScoreVal = existing.sketchBestScore;

  const queries = await Promise.allSettled([
    getDocs(query(collection(db, 'singleplayerChessGames'), where('uid', '==', uid), limit(100))),
    getDocs(query(collection(db, 'chessGames'), where('hostUid', '==', uid), limit(50))),
    getDocs(query(collection(db, 'chessGames'), where('guestUid', '==', uid), limit(50))),
    getDocs(query(collection(db, 'poolGames'), where('hostUid', '==', uid), limit(50))),
    getDocs(query(collection(db, 'poolGames'), where('guestUid', '==', uid), limit(50))),
    getDocs(query(collection(db, 'driftRooms'), where('hostUid', '==', uid), limit(50))),
    getDocs(query(collection(db, 'driftRooms'), where('guestUid', '==', uid), limit(50))),
    getDocs(query(collection(db, 'sketchRooms'), where('playerUids', 'array-contains', uid), limit(30))),
  ]);

  let soloChessGames = 0;
  let soloChessWins = 0;
  if (queries[0].status === 'fulfilled') {
    for (const d of queries[0].value.docs) {
      const data = d.data() as Record<string, unknown>;
      if (data.status === 'completed') {
        soloChessGames += 1;
        if (data.winner && data.winner !== 'draw' && data.winner === data.humanColor) {
          soloChessWins += 1;
        }
      }
    }
  }

  const onlineChessSeen = new Set<string>();
  let onlineChessGames = 0;
  let onlineChessWins = 0;
  for (const res of [queries[1], queries[2]]) {
    if (res.status !== 'fulfilled') continue;
    for (const d of res.value.docs) {
      if (onlineChessSeen.has(d.id)) continue;
      onlineChessSeen.add(d.id);
      const data = d.data() as Record<string, unknown>;
      if (data.status === 'finished') {
        onlineChessGames += 1;
        if (
          (data.winner === 'w' && data.whiteUid === uid) ||
          (data.winner === 'b' && data.blackUid === uid)
        ) {
          onlineChessWins += 1;
        }
      }
    }
  }
  chessGamesCount = Math.max(chessGamesCount, soloChessGames + onlineChessGames);
  chessWinsCount = Math.max(chessWinsCount, soloChessWins + onlineChessWins);

  const poolSeen = new Set<string>();
  let recoveredPoolWins = 0;
  for (const res of [queries[3], queries[4]]) {
    if (res.status !== 'fulfilled') continue;
    for (const d of res.value.docs) {
      if (poolSeen.has(d.id)) continue;
      poolSeen.add(d.id);
      const data = d.data() as Record<string, unknown>;
      if (data.status === 'finished') {
        if (
          (data.winner === '1' && data.p1Uid === uid) ||
          (data.winner === '2' && data.p2Uid === uid)
        ) {
          recoveredPoolWins += 1;
        }
      }
    }
  }
  poolWinsCount = Math.max(poolWinsCount, recoveredPoolWins);

  const driftSeen = new Set<string>();
  let recoveredDriftWins = 0;
  let recoveredDriftBest = 0;
  for (const res of [queries[5], queries[6]]) {
    if (res.status !== 'fulfilled') continue;
    for (const d of res.value.docs) {
      if (driftSeen.has(d.id)) continue;
      driftSeen.add(d.id);
      const data = d.data() as Record<string, unknown>;
      if (data.winnerUid === uid) {
        recoveredDriftWins += 1;
      }
      const telStr =
        data.hostUid === uid
          ? String(data.hostTelemetry ?? '')
          : data.guestUid === uid
            ? String(data.guestTelemetry ?? '')
            : '';
      const pkt = decodeDriftPeerPacket(telStr);
      if (pkt && pkt.driftScore > recoveredDriftBest) {
        recoveredDriftBest = pkt.driftScore;
      }
    }
  }
  driftWinsCount = Math.max(driftWinsCount, recoveredDriftWins);
  driftBestScoreVal = Math.max(driftBestScoreVal, clampInt(recoveredDriftBest, 50_000_000));

  if (queries[7].status === 'fulfilled') {
    let recoveredSketchWins = 0;
    const sketchRoomIds: string[] = [];
    for (const d of queries[7].value.docs) {
      const data = d.data() as Record<string, unknown>;
      if (data.winnerUid === uid) {
        recoveredSketchWins += 1;
      }
      if (data.status === 'finished' || data.status === 'active') {
        sketchRoomIds.push(d.id);
      }
    }
    sketchWinsCount = Math.max(sketchWinsCount, recoveredSketchWins);

    if (sketchRoomIds.length > 0) {
      const playerSnaps = await Promise.allSettled(
        sketchRoomIds.slice(0, 5).map((rid) => getDoc(doc(db, 'sketchRooms', rid, 'players', uid)))
      );
      for (const ps of playerSnaps) {
        if (ps.status === 'fulfilled' && ps.value.exists()) {
          const score = clampInt((ps.value.data() as Record<string, unknown>)?.score, 1_000_000);
          sketchBestScoreVal = Math.max(sketchBestScoreVal, score);
        }
      }
    }
  }

  const next: CloudBackfillRecord = {
    uid,
    completedAtMs: Date.now(),
    chessGames: clampInt(chessGamesCount, 1_000_000),
    chessWins: clampInt(chessWinsCount, 1_000_000),
    poolWins: clampInt(poolWinsCount, 1_000_000),
    driftWins: clampInt(driftWinsCount, 100_000),
    driftBestScore: clampInt(driftBestScoreVal, 50_000_000),
    sketchWins: clampInt(sketchWinsCount, 1_000_000),
    sketchBestScore: clampInt(sketchBestScoreVal, 1_000_000),
  };
  backfilledThisSession.add(uid);
  saveCloudBackfillRecord(next);
  return next;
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

interface RawPublicCache {
  fetchedAtMs: number;
  entries: LeaderboardEntry[];
}

let rawPublicCache: RawPublicCache | null = null;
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

/** Collects a strictly bounded local leaderboard snapshot merged with the player's saved highs & recovered old scores. */
export function buildLocalLeaderboardEntry(
  uid: string,
  nickname: string,
  accountType: 'guest' | 'google',
  options?: { allowDecrease?: boolean }
): LeaderboardEntry {
  const arcade = loadArcadeState();
  const chess = loadChessElo();
  const savedMatches = loadSavedMatches();
  const defeatedBots = loadDefeatedBots();
  const defeatedLevels = loadDefeatedLevels();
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
  const cloudBackfill = loadCloudBackfillRecord(uid);

  const skiBestScore = Math.max(
    Object.values(ski.records).reduce(
      (max, rec) =>
        Math.max(max, clampInt(rec?.bestScore, 50_000_000), clampInt(rec?.bestTrickPoints, 50_000_000)),
      0
    ),
    clampInt(arcade.dailyCounters?.skiBestScore ?? 0, 50_000_000)
  );
  const driftRecordBestScore = Object.values(drift.records).reduce(
    (max, rec) => Math.max(max, clampInt(rec?.bestDriftScore, 50_000_000)),
    0
  );
  const driftBestScore = Math.max(
    driftRecordBestScore,
    clampInt(arcade.lifetimeCounters?.driftBestScore ?? 0, 50_000_000),
    clampInt(arcade.dailyCounters?.driftBestScore ?? 0, 50_000_000),
    cloudBackfill.driftBestScore
  );

  const savedMatchWins = savedMatches.filter(
    (m) => m.winner !== 'draw' && m.winner === m.humanColor
  ).length;
  const defeatedCount = defeatedBots.length + defeatedLevels.length;
  const latestMatchElo =
    savedMatches.find((m) => typeof m.eloAfter === 'number' && Number.isFinite(m.eloAfter) && m.eloAfter > 0)
      ?.eloAfter ?? 0;

  const chessWins = clampInt(
    Math.max(
      chess.wins,
      arcade.lifetimeCounters?.chessWins ?? 0,
      arcade.dailyCounters?.chessWins ?? 0,
      savedMatchWins,
      defeatedCount,
      cloudBackfill.chessWins
    ),
    1_000_000
  );
  const hasPlayedChess =
    chess.gamesRated > 0 ||
    chess.wins > 0 ||
    chess.losses > 0 ||
    chess.draws > 0 ||
    savedMatches.length > 0 ||
    defeatedCount > 0 ||
    (arcade.lifetimeCounters?.chessWins ?? 0) > 0 ||
    (arcade.dailyCounters?.chessWins ?? 0) > 0 ||
    cloudBackfill.chessGames > 0 ||
    cloudBackfill.chessWins > 0;

  const derivedChessRating =
    chess.gamesRated > 0
      ? chess.rating
      : latestMatchElo > 0
        ? latestMatchElo
        : cloudBackfill.chessWins > 0
          ? 1200 + cloudBackfill.chessWins * 12
          : chess.rating || 1200;

  const brawlMasteryWins = Object.values(brawl.fighterMastery ?? {}).reduce(
    (sum, m) => sum + clampInt(m?.wins ?? 0, 1_000_000),
    0
  );
  const hookshotRecordParcels = Object.values(hookshot.records ?? {}).reduce(
    (sum, r) => sum + clampInt(r?.bestParcels ?? 0, 1_000_000),
    0
  );
  const heistBestCash = clampInt(
    Math.max(heist.bestCash, arcade.lifetimeCounters?.heistBestCash ?? 0),
    100_000_000
  );
  const rawAutobahnKm = Math.max(
    Number(autobahn.totalDistanceKm) || 0,
    Number(arcade.dailyCounters?.autobahnKm) || 0
  );
  const autobahnKm =
    rawAutobahnKm > 0 ? Math.max(1, clampInt(rawAutobahnKm, 10_000_000)) : 0;

  const current: LeaderboardEntry = {
    uid,
    nickname: sanitizeNickname(nickname),
    title: sanitizeTitle(arcade.equippedTitleId),
    accountType,
    visibility: 'public',
    xp: clampInt(Math.max(arcade.xp, arcade.lifetimeXp), 10_000_000),
    streakDays: clampInt(arcade.streakDays, 36_500, 1),
    chessRating: hasPlayedChess ? clampInt(derivedChessRating, 4_000) : 0,
    chessWins,
    skiBestScore,
    poolWins: clampInt(
      Math.max(
        arcade.poolStats?.wins ?? 0,
        arcade.lifetimeCounters?.poolWins ?? 0,
        arcade.dailyCounters?.poolWins ?? 0,
        cloudBackfill.poolWins
      ),
      1_000_000
    ),
    poolBallsPotted: clampInt(
      Math.max(arcade.poolStats?.ballsPotted ?? 0, arcade.dailyCounters?.poolBallsPotted ?? 0),
      10_000_000
    ),
    heistBestScore: clampInt(
      Math.max(
        heist.bestScore,
        heist.bestScore === 0 ? heistBestCash : 0,
        arcade.dailyCounters?.heistBestScore ?? 0
      ),
      100_000_000
    ),
    heistBestCash,
    driftBestScore,
    driftChampWins: clampInt(
      Math.max(drift.championshipWins ?? 0, cloudBackfill.driftWins),
      100_000
    ),
    brawlWins: clampInt(
      Math.max(brawl.wins, brawlMasteryWins, arcade.dailyCounters?.brawlWins ?? 0),
      1_000_000
    ),
    brawlTotalKos: clampInt(
      Math.max(
        brawl.totalKos,
        arcade.lifetimeCounters?.brawlKos ?? 0,
        arcade.dailyCounters?.brawlKos ?? 0
      ),
      10_000_000
    ),
    strikerGoals: clampInt(
      Math.max(
        striker.goalsScored,
        arcade.lifetimeCounters?.strikerGoals ?? 0,
        arcade.dailyCounters?.strikerGoals ?? 0
      ),
      1_000_000
    ),
    strikerBestSpeed: clampInt(striker.bestShotSpeedKmh, 400),
    refereeXp: clampInt(referee.xpPoints, 10_000_000),
    refereeBestAcc: clampInt(referee.bestAccuracyPct, 100),
    sketchBestScore: clampInt(Math.max(sketch.bestScore, cloudBackfill.sketchBestScore), 1_000_000),
    sketchWins: clampInt(Math.max(sketch.wins, cloudBackfill.sketchWins), 1_000_000),
    hookshotParcels: clampInt(
      Math.max(
        hookshot.totalParcels,
        hookshotRecordParcels,
        hookshot.deliveriesCompleted,
        arcade.lifetimeCounters?.hookshotDeliveries ?? 0,
        arcade.dailyCounters?.hookshotDeliveries ?? 0
      ),
      1_000_000
    ),
    hookshotBestSpeed: clampInt(hookshot.bestSpeedKmh, 500),
    autobahnKm,
    autobahnBestSpeed: clampInt(autobahn.bestSpeedKmh, 600),
    batcaveBestScore: clampInt(
      Math.max(
        batcave.bestScore,
        arcade.lifetimeCounters?.batcaveBestScore ?? 0,
        arcade.dailyCounters?.batcaveBestScore ?? 0
      ),
      100_000_000
    ),
    blockblastBestScore: clampInt(
      Math.max(blockblast.bestScore, arcade.dailyCounters?.blockblastBestScore ?? 0),
      100_000_000
    ),
    blockblastLines: clampInt(
      Math.max(
        blockblast.totalLinesCleared,
        arcade.lifetimeCounters?.blockblastLines ?? 0,
        arcade.dailyCounters?.blockblastLines ?? 0
      ),
      10_000_000
    ),
    brickblitzBestScore: clampInt(
      Math.max(brickblitz.bestScore, arcade.dailyCounters?.brickblitzBestScore ?? 0),
      100_000_000
    ),
    brickblitzBricks: clampInt(
      Math.max(
        brickblitz.totalBricksBroken,
        arcade.lifetimeCounters?.brickblitzBricks ?? 0,
        arcade.dailyCounters?.brickblitzBricks ?? 0
      ),
      100_000_000
    ),
    dinorunnerBestScore: clampInt(
      Math.max(
        dinorunner.bestScore,
        arcade.lifetimeCounters?.dinorunnerBestScore ?? 0,
        arcade.dailyCounters?.dinorunnerBestScore ?? 0
      ),
      100_000_000
    ),
    dinorunnerDistance: clampInt(dinorunner.totalDistance, 100_000_000),
    casinoBestProfit: clampInt(casino.bestProfit ?? 0, 1_000_000_000),
    casinoBestWin: clampInt(
      Math.max(
        casino.bestWin,
        arcade.lifetimeCounters?.casinoBestWin ?? 0,
        arcade.dailyCounters?.casinoBestWin ?? 0
      ),
      1_000_000_000
    ),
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
    entry.casinoBestProfit,
    entry.casinoBestWin,
    entry.casinoBestDay,
  ].join('|');
}

function hasAnyLeaderboardScore(entry: LeaderboardEntry): boolean {
  return (
    entry.xp > 0 ||
    entry.chessRating > 0 ||
    entry.chessWins > 0 ||
    entry.skiBestScore > 0 ||
    entry.poolWins > 0 ||
    entry.poolBallsPotted > 0 ||
    entry.heistBestScore > 0 ||
    entry.heistBestCash > 0 ||
    entry.driftBestScore > 0 ||
    entry.driftChampWins > 0 ||
    entry.brawlWins > 0 ||
    entry.brawlTotalKos > 0 ||
    entry.strikerGoals > 0 ||
    entry.strikerBestSpeed > 0 ||
    entry.refereeXp > 0 ||
    entry.refereeBestAcc > 0 ||
    entry.sketchBestScore > 0 ||
    entry.sketchWins > 0 ||
    entry.hookshotParcels > 0 ||
    entry.hookshotBestSpeed > 0 ||
    entry.autobahnKm > 0 ||
    entry.autobahnBestSpeed > 0 ||
    entry.batcaveBestScore > 0 ||
    entry.blockblastBestScore > 0 ||
    entry.blockblastLines > 0 ||
    entry.brickblitzBestScore > 0 ||
    entry.brickblitzBricks > 0 ||
    entry.dinorunnerBestScore > 0 ||
    entry.dinorunnerDistance > 0 ||
    entry.casinoBestProfit > 0 ||
    entry.casinoBestWin > 0 ||
    entry.casinoBestDay > 1
  );
}

function getSecondaryMetricValue(entry: LeaderboardEntry, categoryId: LeaderboardCategoryId): number {
  switch (categoryId) {
    case 'xp':
      return entry.streakDays;
    case 'chess':
      return entry.chessWins;
    case 'drift':
      return entry.driftChampWins;
    case 'ski':
      return entry.xp;
    case 'pool':
      return entry.poolBallsPotted;
    case 'heist':
      return entry.heistBestCash;
    case 'brawl':
      return entry.brawlTotalKos;
    case 'striker':
      return entry.strikerBestSpeed;
    case 'referee':
      return entry.refereeBestAcc;
    case 'sketch':
      return entry.sketchWins;
    case 'hookshot':
      return entry.hookshotBestSpeed;
    case 'autobahn':
      return entry.autobahnBestSpeed;
    case 'batcave':
      return entry.xp;
    case 'blockblast':
      return entry.blockblastLines;
    case 'brickblitz':
      return entry.brickblitzBricks;
    case 'dinorunner':
      return entry.dinorunnerDistance;
    case 'casino':
      return (entry.casinoBestDay > 1 ? entry.casinoBestDay : 0) * 1_000_000 + entry.casinoBestWin;
  }
}

function isEligibleForCategory(entry: LeaderboardEntry, categoryId: LeaderboardCategoryId): boolean {
  const meta = LEADERBOARD_CATEGORY_MAP.get(categoryId) ?? LEADERBOARD_CATEGORIES[0];
  if (entry[meta.metricField] > 0) return true;
  if (categoryId === 'xp' || categoryId === 'ski' || categoryId === 'batcave') {
    return false;
  }
  return getSecondaryMetricValue(entry, categoryId) > 0;
}

function rankEntries(
  rows: LeaderboardEntry[],
  categoryId: LeaderboardCategoryId,
  maxEntries: number,
  options?: { stripLocal?: boolean }
): LeaderboardEntry[] {
  const meta = LEADERBOARD_CATEGORY_MAP.get(categoryId) ?? LEADERBOARD_CATEGORIES[0];
  const field = meta.metricField;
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
    } else {
      byUid.set(row.uid, mergeHighScores(prev, row));
    }
  }

  const sorted = Array.from(byUid.values())
    .filter((entry) => isEligibleForCategory(entry, categoryId))
    .sort((a, b) => {
      const diff = b[field] - a[field];
      if (diff !== 0) return diff;
      const secDiff = getSecondaryMetricValue(b, categoryId) - getSecondaryMetricValue(a, categoryId);
      if (secDiff !== 0) return secDiff;
      if (b.xp !== a.xp) return b.xp - a.xp;
      return a.updatedAtMs - b.updatedAtMs;
    });
  return Number.isFinite(maxEntries) ? sorted.slice(0, maxEntries) : sorted;
}

let lastSyncedSig = '';
let lastSyncedUid = '';
let lastSyncAttemptMs = 0;
let remoteMergedUid = '';
let lastCloudSyncOk = false;
let lastCloudSyncError: LeaderboardSyncErrorKind = 'none';

export function getLastCloudSyncOk(): boolean {
  return lastCloudSyncOk;
}

export function getLastCloudSyncError(): LeaderboardSyncErrorKind {
  return lastCloudSyncError;
}

/** Uploads the player's merged high-score snapshot, recovering old cloud/local records & preserving #1 scores. */
export async function syncMyLeaderboardEntry(params: {
  user: User;
  nickname: string;
  force?: boolean;
  allowDecrease?: boolean;
}): Promise<{ entry: LeaderboardEntry | null; syncedToCloud: boolean; errorKind: LeaderboardSyncErrorKind }> {
  const { user, nickname, force = false, allowDecrease = false } = params;
  if (!user?.uid) return { entry: null, syncedToCloud: false, errorKind: 'none' };

  if (force || allowDecrease) {
    setLeaderboardSelfHidden(user.uid, false);
  } else if (isLeaderboardSelfHidden(user.uid)) {
    return { entry: null, syncedToCloud: false, errorKind: 'none' };
  }

  const accountType: 'guest' | 'google' = user.isAnonymous ? 'guest' : 'google';
  if (lastSyncedUid && lastSyncedUid !== user.uid) {
    rawPublicCache = null;
    categoryCache.clear();
  }

  const now = Date.now();
  if (
    !force &&
    !allowDecrease &&
    lastSyncedUid === user.uid &&
    remoteMergedUid === user.uid &&
    now - lastSyncAttemptMs < 4000
  ) {
    const quick = buildLocalLeaderboardEntry(user.uid, nickname, accountType, { allowDecrease });
    if (lastSyncedSig === getEntrySignature(quick)) {
      return { entry: quick, syncedToCloud: lastCloudSyncOk, errorKind: lastCloudSyncError };
    }
  }

  // Recover old cloud game history once per UID (or on manual refresh) BEFORE checking empty scores
  if (!allowDecrease && (force || !backfilledThisSession.has(user.uid))) {
    await backfillCloudHistoryForUser(user.uid, force);
  }

  let entry = buildLocalLeaderboardEntry(user.uid, nickname, accountType, { allowDecrease });
  const docRef = doc(db, 'leaderboards', user.uid);

  // One-time remote merge per session (or on force) so logging in on a fresh device recovers cloud scores & never wipes a saved #1
  let remoteSyncError: LeaderboardSyncErrorKind = 'none';
  if (!allowDecrease && (force || remoteMergedUid !== user.uid)) {
    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        const remote = parseEntryDoc(existingSnap.data() as Record<string, unknown>, user.uid);
        entry = mergeHighScores(entry, remote);
      }
      remoteMergedUid = user.uid;
    } catch (err) {
      remoteSyncError = classifyFirestoreError(err);
    }
  }

  // Save recovered/merged high scores locally so #1 records & recovered old scores survive reloads/offline
  if (hasAnyLeaderboardScore(entry)) {
    saveMyEntryLocally(entry);
    for (const cat of LEADERBOARD_CATEGORIES) {
      const score = entry[cat.metricField];
      if (score <= 0) continue;
      const savedChamp = loadSavedChampion(cat.id);
      if (!savedChamp || score >= savedChamp.score || savedChamp.uid === entry.uid) {
        const cached = categoryCache.get(cat.id) ?? loadPersistedCache()[cat.id];
        const mergedList = rankEntries([...(cached?.entries ?? []), entry], cat.id, Number.POSITIVE_INFINITY, {
          stripLocal: entry.uid !== 'local',
        });
        if (mergedList.length > 0) {
          persistChampionIfTop(cat.id, mergedList[0]);
        }
      }
    }
  }

  if (!force && !allowDecrease && !hasAnyLeaderboardScore(entry)) {
    lastSyncedUid = user.uid;
    return {
      entry,
      syncedToCloud: lastCloudSyncOk,
      errorKind: remoteSyncError !== 'none' ? remoteSyncError : lastCloudSyncError,
    };
  }

  const sig = getEntrySignature(entry);
  if (!force && !allowDecrease && lastSyncedUid === user.uid && lastSyncedSig === sig && lastCloudSyncOk) {
    return { entry, syncedToCloud: true, errorKind: 'none' };
  }

  lastSyncAttemptMs = now;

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
    casinoBestProfit: entry.casinoBestProfit,
    casinoBestWin: entry.casinoBestWin,
    casinoBestDay: entry.casinoBestDay,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    lastSyncedUid = user.uid;
    lastSyncedSig = getEntrySignature(entry);
    lastCloudSyncOk = true;
    lastCloudSyncError = 'none';
    remoteMergedUid = user.uid;
    rawPublicCache = null;
    categoryCache.clear();
    return { entry, syncedToCloud: true, errorKind: 'none' };
  } catch (err) {
    lastCloudSyncOk = false;
    lastCloudSyncError = classifyFirestoreError(err);
    console.warn('Leaderboard cloud sync unavailable; keeping saved local record:', err);
    return { entry, syncedToCloud: false, errorKind: lastCloudSyncError };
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
    casinoBestProfit: clampInt(raw.casinoBestProfit, 1_000_000_000),
    casinoBestWin: clampInt(raw.casinoBestWin, 1_000_000_000),
    casinoBestDay: clampInt(raw.casinoBestDay, 100_000),
    updatedAtMs,
  };
}

export function clearLeaderboardCache(): void {
  rawPublicCache = null;
  categoryCache.clear();
}

/**
 * Fetches rankings for a category (from #1 through the last ranked player) and persists both the ranking list and #1 champion.
 * Falls back gracefully to saved local rankings (including your live score) when offline
 * or before Firestore rules are deployed so rankings are always shown and preserved.
 */
export async function fetchLeaderboard(
  categoryId: LeaderboardCategoryId,
  options?: {
    forceRefresh?: boolean;
    maxEntries?: number;
    myEntry?: LeaderboardEntry | null;
  }
): Promise<LeaderboardFetchResult> {
  const maxEntries = options?.maxEntries ?? Number.POSITIVE_INFINITY;
  const myEntry = options?.myEntry ?? null;
  const stripLocal = Boolean(myEntry && myEntry.uid !== 'local');

  if (
    !options?.forceRefresh &&
    rawPublicCache &&
    Date.now() - rawPublicCache.fetchedAtMs < CACHE_TTL_MS
  ) {
    const combined = rankEntries(
      myEntry ? [...rawPublicCache.entries, myEntry] : rawPublicCache.entries,
      categoryId,
      maxEntries,
      { stripLocal }
    );
    savePersistedCacheBucket(categoryId, {
      fetchedAtMs: rawPublicCache.fetchedAtMs,
      entries: combined,
      source: 'live',
    });
    const champion = persistChampionIfTop(categoryId, combined[0] ?? null);
    return {
      entries: combined,
      source: 'live',
      champion,
      syncedToCloud: true,
      errorKind: 'none',
    };
  }

  const memCached = categoryCache.get(categoryId);
  if (
    !options?.forceRefresh &&
    memCached &&
    Date.now() - memCached.fetchedAtMs < CACHE_TTL_MS
  ) {
    const merged = rankEntries(
      myEntry ? [...memCached.entries, myEntry] : memCached.entries,
      categoryId,
      maxEntries,
      { stripLocal }
    );
    const champion = persistChampionIfTop(categoryId, merged[0] ?? null);
    return {
      entries: merged,
      source: memCached.source,
      champion,
      syncedToCloud: memCached.source === 'live',
      errorKind: memCached.source === 'live' ? 'none' : lastCloudSyncError,
    };
  }

  const colRef = collection(db, 'leaderboards');
  let liveRows: LeaderboardEntry[] | null = null;
  let fetchErrorKind: LeaderboardSyncErrorKind = 'none';

  try {
    const PAGE_SIZE = 500;
    const MAX_PAGES = 20;
    const collected: LeaderboardEntry[] = [];
    let cursor: QueryDocumentSnapshot<DocumentData> | null = null;

    for (let page = 0; page < MAX_PAGES; page++) {
      const q: Query<DocumentData> = cursor
        ? query(colRef, where('visibility', '==', 'public'), startAfter(cursor), limit(PAGE_SIZE))
        : query(colRef, where('visibility', '==', 'public'), limit(PAGE_SIZE));
      const snap: QuerySnapshot<DocumentData> = await getDocs(q);
      for (const d of snap.docs) {
        collected.push(parseEntryDoc(d.data() as Record<string, unknown>, d.id));
      }
      if (snap.docs.length < PAGE_SIZE) {
        break;
      }
      cursor = snap.docs[snap.docs.length - 1];
    }
    liveRows = collected;
  } catch (err) {
    fetchErrorKind = classifyFirestoreError(err);
    liveRows = null;
  }

  if (liveRows !== null) {
    const fetchedAtMs = Date.now();
    rawPublicCache = {
      fetchedAtMs,
      entries: liveRows,
    };
    const combined = rankEntries(
      myEntry ? [...liveRows, myEntry] : liveRows,
      categoryId,
      maxEntries,
      { stripLocal }
    );
    savePersistedCacheBucket(categoryId, {
      fetchedAtMs,
      entries: combined,
      source: 'live',
    });
    const champion = persistChampionIfTop(categoryId, combined[0] ?? null);
    return {
      entries: combined,
      source: 'live',
      champion,
      syncedToCloud: true,
      errorKind: 'none',
    };
  }

  // Saved local fallback so the player at #1 and cached rankings always remain visible & saved
  const persistedBucket = loadPersistedCache()[categoryId];
  const savedRows = persistedBucket?.entries ?? [];
  const mergedSaved = rankEntries(
    myEntry ? [...savedRows, myEntry] : savedRows,
    categoryId,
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
    errorKind: fetchErrorKind !== 'none' ? fetchErrorKind : lastCloudSyncError,
  };
}

export function removeLeaderboardEntryFromCache(uid: string): void {
  const cleanUid = uid.trim();
  if (!cleanUid) return;

  if (rawPublicCache) {
    rawPublicCache = {
      ...rawPublicCache,
      entries: rawPublicCache.entries.filter((e) => e.uid !== cleanUid),
    };
  }
  for (const [catId, bucket] of categoryCache.entries()) {
    categoryCache.set(catId, {
      ...bucket,
      entries: bucket.entries.filter((e) => e.uid !== cleanUid),
    });
  }

  const persisted = loadPersistedCache();
  let persistedChanged = false;
  for (const cat of LEADERBOARD_CATEGORIES) {
    const bucket = persisted[cat.id];
    if (bucket && bucket.entries.some((e) => e.uid === cleanUid)) {
      persisted[cat.id] = {
        ...bucket,
        entries: bucket.entries.filter((e) => e.uid !== cleanUid),
      };
      persistedChanged = true;
    }
  }
  if (persistedChanged) {
    safeWriteStorage(CACHE_STORAGE_KEY, persisted);
  }

  const savedChampAll = safeReadStorage<Partial<Record<LeaderboardCategoryId, LeaderboardChampionRecord>>>(
    CHAMPIONS_STORAGE_KEY,
    {}
  );
  let champChanged = false;
  for (const cat of LEADERBOARD_CATEGORIES) {
    const ch = savedChampAll[cat.id];
    if (ch && ch.uid === cleanUid) {
      delete savedChampAll[cat.id];
      const remaining = persisted[cat.id]?.entries?.[0] ?? null;
      if (remaining) {
        const score = remaining[cat.metricField];
        if (score > 0) {
          savedChampAll[cat.id] = {
            uid: remaining.uid,
            nickname: remaining.nickname,
            title: remaining.title,
            score,
            secondary: cat.formatSecondary(remaining),
            crownedAtMs: Date.now(),
            updatedAtMs: Date.now(),
          };
        }
      }
      champChanged = true;
    }
  }
  if (champChanged) {
    safeWriteStorage(CHAMPIONS_STORAGE_KEY, savedChampAll);
  }

  const savedMine = safeReadStorage<LeaderboardEntry | null>(MY_ENTRY_STORAGE_KEY, null);
  if (savedMine && savedMine.uid === cleanUid && typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(MY_ENTRY_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  if (lastSyncedUid === cleanUid) {
    lastSyncedSig = '';
    remoteMergedUid = '';
  }
}

export function upsertLeaderboardEntryInCache(entry: LeaderboardEntry): void {
  if (!entry?.uid) return;
  setLeaderboardSelfHidden(entry.uid, false);

  if (rawPublicCache) {
    const exists = rawPublicCache.entries.some((e) => e.uid === entry.uid);
    rawPublicCache = {
      ...rawPublicCache,
      entries: exists
        ? rawPublicCache.entries.map((e) => (e.uid === entry.uid ? entry : e))
        : [entry, ...rawPublicCache.entries],
    };
  }
  categoryCache.clear();

  const persisted = loadPersistedCache();
  let changed = false;
  for (const cat of LEADERBOARD_CATEGORIES) {
    const bucket = persisted[cat.id];
    if (!bucket) continue;
    const merged = rankEntries(
      [...bucket.entries.filter((e) => e.uid !== entry.uid), entry],
      cat.id,
      Number.POSITIVE_INFINITY,
      { stripLocal: entry.uid !== 'local' }
    );
    persisted[cat.id] = { ...bucket, entries: merged };
    changed = true;
  }
  if (changed) {
    safeWriteStorage(CACHE_STORAGE_KEY, persisted);
  }

  const savedMine = safeReadStorage<LeaderboardEntry | null>(MY_ENTRY_STORAGE_KEY, null);
  if (savedMine && savedMine.uid === entry.uid) {
    saveMyEntryLocally(entry);
  }
  if (lastSyncedUid === entry.uid) {
    lastSyncedSig = getEntrySignature(entry);
  }
}

export async function removeLeaderboardEntry(
  uid: string,
  options?: { isSelf?: boolean }
): Promise<void> {
  const cleanUid = uid.trim();
  if (!cleanUid) throw new Error('Target UID is required.');

  if (cleanUid !== 'local') {
    await deleteDoc(doc(db, 'leaderboards', cleanUid));
  }
  if (options?.isSelf) {
    setLeaderboardSelfHidden(cleanUid, true);
  }
  removeLeaderboardEntryFromCache(cleanUid);
}

export async function fetchLeaderboardEntryByUid(uid: string): Promise<LeaderboardEntry | null> {
  const cleanUid = uid.trim();
  if (!cleanUid || cleanUid === 'local') return null;
  try {
    const snap = await getDoc(doc(db, 'leaderboards', cleanUid));
    if (!snap.exists()) return null;
    return parseEntryDoc(snap.data() as Record<string, unknown>, snap.id);
  } catch {
    return null;
  }
}

export async function fetchAllLeaderboardEntriesForModeration(
  maxEntries = 200
): Promise<LeaderboardEntry[]> {
  const colRef = collection(db, 'leaderboards');
  const q = query(colRef, where('visibility', '==', 'public'), limit(maxEntries));
  const snap = await getDocs(q);
  const rows = snap.docs.map((d) => parseEntryDoc(d.data() as Record<string, unknown>, d.id));
  rawPublicCache = {
    fetchedAtMs: Date.now(),
    entries: rows,
  };
  return rows.sort((a, b) => b.xp - a.xp || b.updatedAtMs - a.updatedAtMs);
}

export type LeaderboardNumericField = Exclude<
  keyof LeaderboardEntry,
  'uid' | 'nickname' | 'title' | 'accountType' | 'visibility' | 'updatedAtMs'
>;

export interface LeaderboardStatFieldDef {
  field: LeaderboardNumericField;
  label: string;
  group: string;
  min: number;
  max: number;
}

export const LEADERBOARD_STAT_FIELD_DEFS: LeaderboardStatFieldDef[] = [
  { field: 'xp', label: 'Lifetime XP', group: 'Arcade Core', min: 0, max: 10_000_000 },
  { field: 'streakDays', label: 'Daily Streak (days)', group: 'Arcade Core', min: 1, max: 36_500 },
  { field: 'chessRating', label: 'Chess Elo Rating', group: 'Chess', min: 0, max: 4_000 },
  { field: 'chessWins', label: 'Chess Wins', group: 'Chess', min: 0, max: 1_000_000 },
  { field: 'driftBestScore', label: 'Best Drift Score', group: 'Apex Drift', min: 0, max: 50_000_000 },
  { field: 'driftChampWins', label: 'Drift Championship Wins', group: 'Apex Drift', min: 0, max: 100_000 },
  { field: 'skiBestScore', label: 'Ski Best Score', group: 'Cork7 Ski', min: 0, max: 50_000_000 },
  { field: 'poolWins', label: 'Pool Match Wins', group: 'Pool 2.0', min: 0, max: 1_000_000 },
  { field: 'poolBallsPotted', label: 'Balls Potted', group: 'Pool 2.0', min: 0, max: 10_000_000 },
  { field: 'heistBestScore', label: 'Heist High Score', group: 'Metro Heist', min: 0, max: 100_000_000 },
  { field: 'heistBestCash', label: 'Heist Best Cash ($)', group: 'Metro Heist', min: 0, max: 100_000_000 },
  { field: 'brawlWins', label: 'Brawl Wins', group: 'Skybound Brawl', min: 0, max: 1_000_000 },
  { field: 'brawlTotalKos', label: 'Brawl Total KOs', group: 'Skybound Brawl', min: 0, max: 10_000_000 },
  { field: 'strikerGoals', label: 'Striker Total Goals', group: 'Striker 3D', min: 0, max: 1_000_000 },
  { field: 'strikerBestSpeed', label: 'Fastest Shot (km/h)', group: 'Striker 3D', min: 0, max: 400 },
  { field: 'refereeXp', label: 'Referee Official Pts', group: 'Referee Sim', min: 0, max: 10_000_000 },
  { field: 'refereeBestAcc', label: 'Best Accuracy (%)', group: 'Referee Sim', min: 0, max: 100 },
  { field: 'sketchBestScore', label: 'SketchRush Best Score', group: 'SketchRush', min: 0, max: 1_000_000 },
  { field: 'sketchWins', label: 'SketchRush Wins', group: 'SketchRush', min: 0, max: 1_000_000 },
  { field: 'hookshotParcels', label: 'Parcels Delivered', group: 'Hookshot Courier', min: 0, max: 1_000_000 },
  { field: 'hookshotBestSpeed', label: 'Hookshot Top Speed (km/h)', group: 'Hookshot Courier', min: 0, max: 500 },
  { field: 'autobahnKm', label: 'Autobahn Distance (km)', group: 'Autobahn Sim', min: 0, max: 10_000_000 },
  { field: 'autobahnBestSpeed', label: 'Autobahn Top Speed (km/h)', group: 'Autobahn Sim', min: 0, max: 600 },
  { field: 'batcaveBestScore', label: 'Bat Cave Best Score', group: 'Bat Cave', min: 0, max: 100_000_000 },
  { field: 'blockblastBestScore', label: 'Block Blast High Score', group: 'Block Blast', min: 0, max: 100_000_000 },
  { field: 'blockblastLines', label: 'Block Blast Lines', group: 'Block Blast', min: 0, max: 10_000_000 },
  { field: 'brickblitzBestScore', label: 'Brick Blitz High Score', group: 'Brick Blitz', min: 0, max: 100_000_000 },
  { field: 'brickblitzBricks', label: 'Bricks Broken', group: 'Brick Blitz', min: 0, max: 100_000_000 },
  { field: 'dinorunnerBestScore', label: 'Dino Runner High Score', group: 'Dino Runner', min: 0, max: 100_000_000 },
  { field: 'dinorunnerDistance', label: 'Dino Total Distance (m)', group: 'Dino Runner', min: 0, max: 100_000_000 },
  { field: 'casinoBestProfit', label: 'Peak Net Profit (€)', group: 'Grand Salon Casino', min: 0, max: 1_000_000_000 },
  { field: 'casinoBestWin', label: 'Best Single Win (€)', group: 'Grand Salon Casino', min: 0, max: 1_000_000_000 },
  { field: 'casinoBestDay', label: 'Best Day Reached', group: 'Grand Salon Casino', min: 0, max: 100_000 },
];

export function createDefaultLeaderboardEntry(
  uid: string,
  nickname = 'Player',
  accountType: 'guest' | 'google' = 'guest'
): LeaderboardEntry {
  return {
    uid,
    nickname: sanitizeNickname(nickname),
    title: '',
    accountType,
    visibility: 'public',
    xp: 0,
    streakDays: 1,
    chessRating: 0,
    chessWins: 0,
    skiBestScore: 0,
    poolWins: 0,
    poolBallsPotted: 0,
    heistBestScore: 0,
    heistBestCash: 0,
    driftBestScore: 0,
    driftChampWins: 0,
    brawlWins: 0,
    brawlTotalKos: 0,
    strikerGoals: 0,
    strikerBestSpeed: 0,
    refereeXp: 0,
    refereeBestAcc: 0,
    sketchBestScore: 0,
    sketchWins: 0,
    hookshotParcels: 0,
    hookshotBestSpeed: 0,
    autobahnKm: 0,
    autobahnBestSpeed: 0,
    batcaveBestScore: 0,
    blockblastBestScore: 0,
    blockblastLines: 0,
    brickblitzBestScore: 0,
    brickblitzBricks: 0,
    dinorunnerBestScore: 0,
    dinorunnerDistance: 0,
    casinoBestProfit: 0,
    casinoBestWin: 0,
    casinoBestDay: 0,
    updatedAtMs: Date.now(),
  };
}

export function sanitizeLeaderboardStats(
  input: Partial<LeaderboardEntry> & { uid: string; accountType?: 'guest' | 'google' }
): LeaderboardEntry {
  const base = createDefaultLeaderboardEntry(
    input.uid,
    typeof input.nickname === 'string' ? input.nickname : 'Player',
    input.accountType === 'google' ? 'google' : 'guest'
  );
  const merged: LeaderboardEntry = {
    ...base,
    title: sanitizeTitle(typeof input.title === 'string' ? input.title : ''),
    updatedAtMs: Date.now(),
  };
  for (const def of LEADERBOARD_STAT_FIELD_DEFS) {
    merged[def.field] = clampInt(input[def.field], def.max, def.min);
  }
  return merged;
}

export function applyManualStatsToLocalStorage(
  rawStats: Partial<LeaderboardEntry> & { uid: string }
): void {
  if (typeof window === 'undefined') return;
  const stats = sanitizeLeaderboardStats(rawStats);

  // 1. Arcade Core & Counters (`squareeight_arcade_v1`)
  const arcade = loadArcadeState();
  const nextArcade = {
    ...arcade,
    xp: stats.xp,
    lifetimeXp: stats.xp,
    streakDays: stats.streakDays,
    bestStreakDays: Math.max(stats.streakDays, Math.min(arcade.bestStreakDays, stats.streakDays)),
    equippedTitleId: stats.title,
    poolStats: {
      ...arcade.poolStats,
      wins: stats.poolWins,
      ballsPotted: stats.poolBallsPotted,
      gamesPlayed: Math.max(arcade.poolStats?.gamesPlayed ?? 0, stats.poolWins),
    },
    dailyCounters: {
      ...arcade.dailyCounters,
      chessWins: Math.min(arcade.dailyCounters?.chessWins ?? 0, stats.chessWins),
      skiBestScore: Math.min(arcade.dailyCounters?.skiBestScore ?? 0, stats.skiBestScore),
      poolWins: Math.min(arcade.dailyCounters?.poolWins ?? 0, stats.poolWins),
      poolBallsPotted: Math.min(arcade.dailyCounters?.poolBallsPotted ?? 0, stats.poolBallsPotted),
      heistBestScore: Math.min(arcade.dailyCounters?.heistBestScore ?? 0, stats.heistBestScore),
      driftBestScore: Math.min(arcade.dailyCounters?.driftBestScore ?? 0, stats.driftBestScore),
      brawlWins: Math.min(arcade.dailyCounters?.brawlWins ?? 0, stats.brawlWins),
      brawlKos: Math.min(arcade.dailyCounters?.brawlKos ?? 0, stats.brawlTotalKos),
      strikerGoals: Math.min(arcade.dailyCounters?.strikerGoals ?? 0, stats.strikerGoals),
      sketchWins: Math.min(arcade.dailyCounters?.sketchWins ?? 0, stats.sketchWins),
      hookshotDeliveries: Math.min(arcade.dailyCounters?.hookshotDeliveries ?? 0, stats.hookshotParcels),
      autobahnKm: Math.min(arcade.dailyCounters?.autobahnKm ?? 0, stats.autobahnKm),
      batcaveBestScore: Math.min(arcade.dailyCounters?.batcaveBestScore ?? 0, stats.batcaveBestScore),
      blockblastBestScore: Math.min(arcade.dailyCounters?.blockblastBestScore ?? 0, stats.blockblastBestScore),
      blockblastLines: Math.min(arcade.dailyCounters?.blockblastLines ?? 0, stats.blockblastLines),
      brickblitzBestScore: Math.min(arcade.dailyCounters?.brickblitzBestScore ?? 0, stats.brickblitzBestScore),
      brickblitzBricks: Math.min(arcade.dailyCounters?.brickblitzBricks ?? 0, stats.brickblitzBricks),
      dinorunnerBestScore: Math.min(arcade.dailyCounters?.dinorunnerBestScore ?? 0, stats.dinorunnerBestScore),
      casinoBestWin: Math.min(arcade.dailyCounters?.casinoBestWin ?? 0, stats.casinoBestWin),
    },
    lifetimeCounters: {
      ...arcade.lifetimeCounters,
      chessWins: Math.min(arcade.lifetimeCounters?.chessWins ?? 0, stats.chessWins),
      poolWins: Math.min(arcade.lifetimeCounters?.poolWins ?? 0, stats.poolWins),
      heistBestCash: Math.min(arcade.lifetimeCounters?.heistBestCash ?? 0, stats.heistBestCash),
      driftBestScore: Math.min(arcade.lifetimeCounters?.driftBestScore ?? 0, stats.driftBestScore),
      brawlKos: Math.min(arcade.lifetimeCounters?.brawlKos ?? 0, stats.brawlTotalKos),
      strikerGoals: Math.min(arcade.lifetimeCounters?.strikerGoals ?? 0, stats.strikerGoals),
      hookshotDeliveries: Math.min(arcade.lifetimeCounters?.hookshotDeliveries ?? 0, stats.hookshotParcels),
      batcaveBestScore: Math.min(arcade.lifetimeCounters?.batcaveBestScore ?? 0, stats.batcaveBestScore),
      blockblastLines: Math.min(arcade.lifetimeCounters?.blockblastLines ?? 0, stats.blockblastLines),
      brickblitzBricks: Math.min(arcade.lifetimeCounters?.brickblitzBricks ?? 0, stats.brickblitzBricks),
      dinorunnerBestScore: Math.min(arcade.lifetimeCounters?.dinorunnerBestScore ?? 0, stats.dinorunnerBestScore),
      casinoBestWin: Math.min(arcade.lifetimeCounters?.casinoBestWin ?? 0, stats.casinoBestWin),
    },
  };
  safeWriteStorage('squareeight_arcade_v1', nextArcade);

  // 2. Chess Elo & Wins
  const chess = loadChessElo();
  safeWriteStorage('squareeight_chess_elo_v1', {
    ...chess,
    rating: stats.chessRating > 0 ? stats.chessRating : 1200,
    peakRating: Math.max(
      stats.chessRating > 0 ? stats.chessRating : 1200,
      Math.min(chess.peakRating, stats.chessRating || 1200)
    ),
    gamesRated: stats.chessRating > 0 ? Math.max(chess.gamesRated, stats.chessWins, 1) : 0,
    wins: stats.chessWins,
  });

  // 3. Ski
  const ski = loadSkiProgress();
  const nextSkiRecords: typeof ski.records = { ...ski.records };
  for (const [k, rec] of Object.entries(nextSkiRecords)) {
    if (!rec) continue;
    nextSkiRecords[k as keyof typeof nextSkiRecords] = {
      ...rec,
      bestScore: Math.min(rec.bestScore ?? 0, stats.skiBestScore),
      bestTrickPoints: Math.min(rec.bestTrickPoints ?? 0, stats.skiBestScore),
    };
  }
  const existingYard = nextSkiRecords['the-yard'] ?? {
    bestScore: 0,
    bestTrickName: '',
    bestTrickPoints: 0,
    runsCompleted: 0,
  };
  nextSkiRecords['the-yard'] = { ...existingYard, bestScore: stats.skiBestScore };
  safeWriteStorage('squareeight_ski_progress_v1', { ...ski, records: nextSkiRecords });

  // 4. Heist
  const heist = loadHeistProgress();
  safeWriteStorage('squareeight_heist_progress_v1', {
    ...heist,
    bestScore: stats.heistBestScore,
    bestCash: stats.heistBestCash,
  });

  // 5. Drift
  const drift = loadDriftProgress();
  const nextDriftRecords: typeof drift.records = { ...drift.records };
  for (const [k, rec] of Object.entries(nextDriftRecords)) {
    if (!rec) continue;
    nextDriftRecords[k as keyof typeof nextDriftRecords] = {
      ...rec,
      bestDriftScore: Math.min(rec.bestDriftScore ?? 0, stats.driftBestScore),
    };
  }
  const coastal = nextDriftRecords['coastal-twilight'] ?? {
    bestLapMs: 0,
    bestRaceMs: 0,
    bestDriftScore: 0,
    runsCompleted: 0,
    bestGhost: [],
  };
  nextDriftRecords['coastal-twilight'] = { ...coastal, bestDriftScore: stats.driftBestScore };
  safeWriteStorage('squareeight_drift_v1', {
    ...drift,
    championshipWins: stats.driftChampWins,
    records: nextDriftRecords,
  });

  // 6. Brawl
  const brawl = loadBrawlProgress();
  const nextMastery: typeof brawl.fighterMastery = { ...(brawl.fighterMastery ?? {}) };
  let remWins = stats.brawlWins;
  for (const [k, m] of Object.entries(nextMastery)) {
    if (!m) continue;
    const capped = Math.min(m.wins ?? 0, remWins);
    remWins = Math.max(0, remWins - capped);
    nextMastery[k as keyof typeof nextMastery] = { ...m, wins: capped };
  }
  safeWriteStorage('squareeight_brawl_progress_v1', {
    ...brawl,
    wins: stats.brawlWins,
    totalKos: stats.brawlTotalKos,
    fighterMastery: nextMastery,
  });

  // 7. Striker
  const striker = loadStrikerProgress();
  safeWriteStorage('squareeight_striker_v1', {
    ...striker,
    goalsScored: stats.strikerGoals,
    bestShotSpeedKmh: stats.strikerBestSpeed,
  });

  // 8. Referee
  const referee = loadRefereeProgress();
  safeWriteStorage('squareeight_referee_v1', {
    ...referee,
    xpPoints: stats.refereeXp,
    bestAccuracyPct: stats.refereeBestAcc,
  });

  // 9. Sketch
  const sketch = loadSketchProgress();
  safeWriteStorage('squareeight_sketch_v1', {
    ...sketch,
    bestScore: stats.sketchBestScore,
    wins: stats.sketchWins,
  });

  // 10. Hookshot
  const hookshot = loadHookshotProgress();
  const nextHookRecords: typeof hookshot.records = { ...(hookshot.records ?? {}) };
  let remParcels = stats.hookshotParcels;
  for (const [k, r] of Object.entries(nextHookRecords)) {
    if (!r) continue;
    const capped = Math.min(r.bestParcels ?? 0, remParcels);
    remParcels = Math.max(0, remParcels - capped);
    nextHookRecords[k as keyof typeof nextHookRecords] = { ...r, bestParcels: capped };
  }
  safeWriteStorage('squareeight_hookshot_v1', {
    ...hookshot,
    totalParcels: stats.hookshotParcels,
    deliveriesCompleted: Math.min(hookshot.deliveriesCompleted, stats.hookshotParcels),
    bestSpeedKmh: stats.hookshotBestSpeed,
    records: nextHookRecords,
  });

  // 11. Autobahn
  const autobahn = loadAutobahnProgress();
  safeWriteStorage('squareeight_autobahn_v1', {
    ...autobahn,
    totalDistanceKm: stats.autobahnKm,
    bestSpeedKmh: stats.autobahnBestSpeed,
  });

  // 12. Bat Cave
  const batcave = loadBatCaveProgress();
  safeWriteStorage('squareeight_batcave_v1', {
    ...batcave,
    bestScore: stats.batcaveBestScore,
  });

  // 13. Block Blast
  const blockblast = loadBlockBlastProgress();
  safeWriteStorage('squareeight_blockblast_v1', {
    ...blockblast,
    bestScore: stats.blockblastBestScore,
    totalLinesCleared: stats.blockblastLines,
  });

  // 14. Brick Blitz
  const brickblitz = loadBrickBlitzProgress();
  safeWriteStorage('squareeight_brickblitz_v1', {
    ...brickblitz,
    bestScore: stats.brickblitzBestScore,
    totalBricksBroken: stats.brickblitzBricks,
  });

  // 15. Dino Runner
  const dinorunner = loadDinoRunnerProgress();
  safeWriteStorage('squareeight_dinorunner_v1', {
    ...dinorunner,
    bestScore: stats.dinorunnerBestScore,
    totalDistance: stats.dinorunnerDistance,
  });

  // 16. Grand Salon Casino
  const casino = loadCasinoProgress();
  safeWriteStorage('squareeight_casino_v1', {
    ...casino,
    bestProfit: stats.casinoBestProfit,
    bestWin: stats.casinoBestWin,
    bestDay: Math.max(1, stats.casinoBestDay),
  });
  const embedCasino = safeReadStorage<Record<string, unknown>>('grand_salon_casino_v3', {});
  if (embedCasino && typeof embedCasino === 'object' && Object.keys(embedCasino).length > 0) {
    const prevStats =
      embedCasino.stats && typeof embedCasino.stats === 'object'
        ? (embedCasino.stats as Record<string, unknown>)
        : {};
    safeWriteStorage('grand_salon_casino_v3', {
      ...embedCasino,
      balance: 500 + stats.casinoBestProfit,
      day: Math.max(1, stats.casinoBestDay),
      bestDay: Math.max(1, stats.casinoBestDay),
      allTimeBestWin: stats.casinoBestWin,
      stats: {
        ...prevStats,
        net: stats.casinoBestProfit,
        best: stats.casinoBestWin,
      },
    });
  }

  // Align cloud backfill & saved local leaderboard cache so lowered stats are not re-inflated
  if (stats.uid && stats.uid !== 'local') {
    const allBackfill = safeReadStorage<Record<string, CloudBackfillRecord>>(
      CLOUD_BACKFILL_STORAGE_KEY,
      {}
    );
    allBackfill[stats.uid] = {
      uid: stats.uid,
      completedAtMs: Date.now(),
      chessGames: Math.max(stats.chessWins, 1),
      chessWins: stats.chessWins,
      poolWins: stats.poolWins,
      driftWins: stats.driftChampWins,
      driftBestScore: stats.driftBestScore,
      sketchWins: stats.sketchWins,
      sketchBestScore: stats.sketchBestScore,
    };
    safeWriteStorage(CLOUD_BACKFILL_STORAGE_KEY, allBackfill);
  }

  setLeaderboardSelfHidden(stats.uid, false);
  saveMyEntryLocally(stats);
  upsertLeaderboardEntryInCache(stats);
  lastSyncedSig = '';
  remoteMergedUid = '';
  window.dispatchEvent(new CustomEvent(ARCADE_XP_CHANGED_EVENT));
}


export function removeLeaderboardEntryFromCache(uid: string): void {
  const cleanUid = uid.trim();
  if (!cleanUid) return;

  if (rawPublicCache) {
    rawPublicCache = {
      ...rawPublicCache,
      entries: rawPublicCache.entries.filter((e) => e.uid !== cleanUid),
    };
  }
  for (const [catId, bucket] of categoryCache.entries()) {
    categoryCache.set(catId, {
      ...bucket,
      entries: bucket.entries.filter((e) => e.uid !== cleanUid),
    });
  }

  const persisted = loadPersistedCache();
  let persistedChanged = false;
  for (const cat of LEADERBOARD_CATEGORIES) {
    const bucket = persisted[cat.id];
    if (bucket && bucket.entries.some((e) => e.uid === cleanUid)) {
      persisted[cat.id] = {
        ...bucket,
        entries: bucket.entries.filter((e) => e.uid !== cleanUid),
      };
      persistedChanged = true;
    }
  }
  if (persistedChanged) {
    safeWriteStorage(CACHE_STORAGE_KEY, persisted);
  }

  const savedChampAll = safeReadStorage<Partial<Record<LeaderboardCategoryId, LeaderboardChampionRecord>>>(
    CHAMPIONS_STORAGE_KEY,
    {}
  );
  let champChanged = false;
  for (const cat of LEADERBOARD_CATEGORIES) {
    const ch = savedChampAll[cat.id];
    if (ch && ch.uid === cleanUid) {
      delete savedChampAll[cat.id];
      const remaining = persisted[cat.id]?.entries?.[0] ?? null;
      if (remaining) {
        const score = remaining[cat.metricField];
        if (score > 0) {
          savedChampAll[cat.id] = {
            uid: remaining.uid,
            nickname: remaining.nickname,
            title: remaining.title,
            score,
            secondary: cat.formatSecondary(remaining),
            crownedAtMs: Date.now(),
            updatedAtMs: Date.now(),
          };
        }
      }
      champChanged = true;
    }
  }
  if (champChanged) {
    safeWriteStorage(CHAMPIONS_STORAGE_KEY, savedChampAll);
  }

  const savedMine = safeReadStorage<LeaderboardEntry | null>(MY_ENTRY_STORAGE_KEY, null);
  if (savedMine && savedMine.uid === cleanUid && typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(MY_ENTRY_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  if (lastSyncedUid === cleanUid) {
    lastSyncedSig = '';
    remoteMergedUid = '';
  }
}

export function upsertLeaderboardEntryInCache(entry: LeaderboardEntry): void {
  if (!entry?.uid) return;
  setLeaderboardSelfHidden(entry.uid, false);

  if (rawPublicCache) {
    const exists = rawPublicCache.entries.some((e) => e.uid === entry.uid);
    rawPublicCache = {
      ...rawPublicCache,
      entries: exists
        ? rawPublicCache.entries.map((e) => (e.uid === entry.uid ? entry : e))
        : [entry, ...rawPublicCache.entries],
    };
  }
  categoryCache.clear();

  const persisted = loadPersistedCache();
  let changed = false;
  for (const cat of LEADERBOARD_CATEGORIES) {
    const bucket = persisted[cat.id];
    if (!bucket) continue;
    const merged = rankEntries(
      [...bucket.entries.filter((e) => e.uid !== entry.uid), entry],
      cat.id,
      Number.POSITIVE_INFINITY,
      { stripLocal: entry.uid !== 'local' }
    );
    persisted[cat.id] = { ...bucket, entries: merged };
    changed = true;
  }
  if (changed) {
    safeWriteStorage(CACHE_STORAGE_KEY, persisted);
  }

  const savedMine = safeReadStorage<LeaderboardEntry | null>(MY_ENTRY_STORAGE_KEY, null);
  if (savedMine && savedMine.uid === entry.uid) {
    saveMyEntryLocally(entry);
  }
  if (lastSyncedUid === entry.uid) {
    lastSyncedSig = getEntrySignature(entry);
  }
}

export async function removeLeaderboardEntry(
  uid: string,
  options?: { isSelf?: boolean }
): Promise<void> {
  const cleanUid = uid.trim();
  if (!cleanUid) throw new Error('Target UID is required.');

  if (cleanUid !== 'local') {
    await deleteDoc(doc(db, 'leaderboards', cleanUid));
  }
  if (options?.isSelf) {
    setLeaderboardSelfHidden(cleanUid, true);
  }
  removeLeaderboardEntryFromCache(cleanUid);
}

export async function fetchLeaderboardEntryByUid(uid: string): Promise<LeaderboardEntry | null> {
  const cleanUid = uid.trim();
  if (!cleanUid || cleanUid === 'local') return null;
  try {
    const snap = await getDoc(doc(db, 'leaderboards', cleanUid));
    if (!snap.exists()) return null;
    return parseEntryDoc(snap.data() as Record<string, unknown>, snap.id);
  } catch {
    return null;
  }
}

export async function fetchAllLeaderboardEntriesForModeration(
  maxEntries = 200
): Promise<LeaderboardEntry[]> {
  const colRef = collection(db, 'leaderboards');
  const q = query(colRef, where('visibility', '==', 'public'), limit(maxEntries));
  const snap = await getDocs(q);
  const rows = snap.docs.map((d) => parseEntryDoc(d.data() as Record<string, unknown>, d.id));
  rawPublicCache = {
    fetchedAtMs: Date.now(),
    entries: rows,
  };
  return rows.sort((a, b) => b.xp - a.xp || b.updatedAtMs - a.updatedAtMs);
}

export type LeaderboardNumericField = Exclude<
  keyof LeaderboardEntry,
  'uid' | 'nickname' | 'title' | 'accountType' | 'visibility' | 'updatedAtMs'
>;

export interface LeaderboardStatFieldDef {
  field: LeaderboardNumericField;
  label: string;
  group: string;
  min: number;
  max: number;
}

export const LEADERBOARD_STAT_FIELD_DEFS: LeaderboardStatFieldDef[] = [
  { field: 'xp', label: 'Lifetime XP', group: 'Arcade Core', min: 0, max: 10_000_000 },
  { field: 'streakDays', label: 'Daily Streak (days)', group: 'Arcade Core', min: 1, max: 36_500 },
  { field: 'chessRating', label: 'Chess Elo Rating', group: 'Chess', min: 0, max: 4_000 },
  { field: 'chessWins', label: 'Chess Wins', group: 'Chess', min: 0, max: 1_000_000 },
  { field: 'driftBestScore', label: 'Best Drift Score', group: 'Apex Drift', min: 0, max: 50_000_000 },
  { field: 'driftChampWins', label: 'Drift Championship Wins', group: 'Apex Drift', min: 0, max: 100_000 },
  { field: 'skiBestScore', label: 'Ski Best Score', group: 'Cork7 Ski', min: 0, max: 50_000_000 },
  { field: 'poolWins', label: 'Pool Match Wins', group: 'Pool 2.0', min: 0, max: 1_000_000 },
  { field: 'poolBallsPotted', label: 'Balls Potted', group: 'Pool 2.0', min: 0, max: 10_000_000 },
  { field: 'heistBestScore', label: 'Heist High Score', group: 'Metro Heist', min: 0, max: 100_000_000 },
  { field: 'heistBestCash', label: 'Heist Best Cash ($)', group: 'Metro Heist', min: 0, max: 100_000_000 },
  { field: 'brawlWins', label: 'Brawl Wins', group: 'Skybound Brawl', min: 0, max: 1_000_000 },
  { field: 'brawlTotalKos', label: 'Brawl Total KOs', group: 'Skybound Brawl', min: 0, max: 10_000_000 },
  { field: 'strikerGoals', label: 'Striker Total Goals', group: 'Striker 3D', min: 0, max: 1_000_000 },
  { field: 'strikerBestSpeed', label: 'Fastest Shot (km/h)', group: 'Striker 3D', min: 0, max: 400 },
  { field: 'refereeXp', label: 'Referee Official Pts', group: 'Referee Sim', min: 0, max: 10_000_000 },
  { field: 'refereeBestAcc', label: 'Best Accuracy (%)', group: 'Referee Sim', min: 0, max: 100 },
  { field: 'sketchBestScore', label: 'SketchRush Best Score', group: 'SketchRush', min: 0, max: 1_000_000 },
  { field: 'sketchWins', label: 'SketchRush Wins', group: 'SketchRush', min: 0, max: 1_000_000 },
  { field: 'hookshotParcels', label: 'Parcels Delivered', group: 'Hookshot Courier', min: 0, max: 1_000_000 },
  { field: 'hookshotBestSpeed', label: 'Hookshot Top Speed (km/h)', group: 'Hookshot Courier', min: 0, max: 500 },
  { field: 'autobahnKm', label: 'Autobahn Distance (km)', group: 'Autobahn Sim', min: 0, max: 10_000_000 },
  { field: 'autobahnBestSpeed', label: 'Autobahn Top Speed (km/h)', group: 'Autobahn Sim', min: 0, max: 600 },
  { field: 'batcaveBestScore', label: 'Bat Cave Best Score', group: 'Bat Cave', min: 0, max: 100_000_000 },
  { field: 'blockblastBestScore', label: 'Block Blast High Score', group: 'Block Blast', min: 0, max: 100_000_000 },
  { field: 'blockblastLines', label: 'Block Blast Lines', group: 'Block Blast', min: 0, max: 10_000_000 },
  { field: 'brickblitzBestScore', label: 'Brick Blitz High Score', group: 'Brick Blitz', min: 0, max: 100_000_000 },
  { field: 'brickblitzBricks', label: 'Bricks Broken', group: 'Brick Blitz', min: 0, max: 100_000_000 },
  { field: 'dinorunnerBestScore', label: 'Dino Runner High Score', group: 'Dino Runner', min: 0, max: 100_000_000 },
  { field: 'dinorunnerDistance', label: 'Dino Total Distance (m)', group: 'Dino Runner', min: 0, max: 100_000_000 },
  { field: 'casinoBestProfit', label: 'Peak Net Profit (€)', group: 'Grand Salon Casino', min: 0, max: 1_000_000_000 },
  { field: 'casinoBestWin', label: 'Best Single Win (€)', group: 'Grand Salon Casino', min: 0, max: 1_000_000_000 },
  { field: 'casinoBestDay', label: 'Best Day Reached', group: 'Grand Salon Casino', min: 0, max: 100_000 },
];

export function createDefaultLeaderboardEntry(
  uid: string,
  nickname = 'Player',
  accountType: 'guest' | 'google' = 'guest'
): LeaderboardEntry {
  return {
    uid,
    nickname: sanitizeNickname(nickname),
    title: '',
    accountType,
    visibility: 'public',
    xp: 0,
    streakDays: 1,
    chessRating: 0,
    chessWins: 0,
    skiBestScore: 0,
    poolWins: 0,
    poolBallsPotted: 0,
    heistBestScore: 0,
    heistBestCash: 0,
    driftBestScore: 0,
    driftChampWins: 0,
    brawlWins: 0,
    brawlTotalKos: 0,
    strikerGoals: 0,
    strikerBestSpeed: 0,
    refereeXp: 0,
    refereeBestAcc: 0,
    sketchBestScore: 0,
    sketchWins: 0,
    hookshotParcels: 0,
    hookshotBestSpeed: 0,
    autobahnKm: 0,
    autobahnBestSpeed: 0,
    batcaveBestScore: 0,
    blockblastBestScore: 0,
    blockblastLines: 0,
    brickblitzBestScore: 0,
    brickblitzBricks: 0,
    dinorunnerBestScore: 0,
    dinorunnerDistance: 0,
    casinoBestProfit: 0,
    casinoBestWin: 0,
    casinoBestDay: 0,
    updatedAtMs: Date.now(),
  };
}

export function sanitizeLeaderboardStats(
  input: Partial<LeaderboardEntry> & { uid: string; accountType?: 'guest' | 'google' }
): LeaderboardEntry {
  const base = createDefaultLeaderboardEntry(
    input.uid,
    typeof input.nickname === 'string' ? input.nickname : 'Player',
    input.accountType === 'google' ? 'google' : 'guest'
  );
  const merged: LeaderboardEntry = {
    ...base,
    title: sanitizeTitle(typeof input.title === 'string' ? input.title : ''),
    updatedAtMs: Date.now(),
  };
  for (const def of LEADERBOARD_STAT_FIELD_DEFS) {
    merged[def.field] = clampInt(input[def.field], def.max, def.min);
  }
  return merged;
}

export function applyManualStatsToLocalStorage(
  rawStats: Partial<LeaderboardEntry> & { uid: string }
): void {
  if (typeof window === 'undefined') return;
  const stats = sanitizeLeaderboardStats(rawStats);

  // 1. Arcade Core & Counters (`squareeight_arcade_v1`)
  const arcade = loadArcadeState();
  const nextArcade = {
    ...arcade,
    xp: stats.xp,
    lifetimeXp: stats.xp,
    streakDays: stats.streakDays,
    bestStreakDays: Math.max(stats.streakDays, Math.min(arcade.bestStreakDays, stats.streakDays)),
    equippedTitleId: stats.title,
    poolStats: {
      ...arcade.poolStats,
      wins: stats.poolWins,
      ballsPotted: stats.poolBallsPotted,
      gamesPlayed: Math.max(arcade.poolStats?.gamesPlayed ?? 0, stats.poolWins),
    },
    dailyCounters: {
      ...arcade.dailyCounters,
      chessWins: Math.min(arcade.dailyCounters?.chessWins ?? 0, stats.chessWins),
      skiBestScore: Math.min(arcade.dailyCounters?.skiBestScore ?? 0, stats.skiBestScore),
      poolWins: Math.min(arcade.dailyCounters?.poolWins ?? 0, stats.poolWins),
      poolBallsPotted: Math.min(arcade.dailyCounters?.poolBallsPotted ?? 0, stats.poolBallsPotted),
      heistBestScore: Math.min(arcade.dailyCounters?.heistBestScore ?? 0, stats.heistBestScore),
      driftBestScore: Math.min(arcade.dailyCounters?.driftBestScore ?? 0, stats.driftBestScore),
      brawlWins: Math.min(arcade.dailyCounters?.brawlWins ?? 0, stats.brawlWins),
      brawlKos: Math.min(arcade.dailyCounters?.brawlKos ?? 0, stats.brawlTotalKos),
      strikerGoals: Math.min(arcade.dailyCounters?.strikerGoals ?? 0, stats.strikerGoals),
      sketchWins: Math.min(arcade.dailyCounters?.sketchWins ?? 0, stats.sketchWins),
      hookshotDeliveries: Math.min(arcade.dailyCounters?.hookshotDeliveries ?? 0, stats.hookshotParcels),
      autobahnKm: Math.min(arcade.dailyCounters?.autobahnKm ?? 0, stats.autobahnKm),
      batcaveBestScore: Math.min(arcade.dailyCounters?.batcaveBestScore ?? 0, stats.batcaveBestScore),
      blockblastBestScore: Math.min(arcade.dailyCounters?.blockblastBestScore ?? 0, stats.blockblastBestScore),
      blockblastLines: Math.min(arcade.dailyCounters?.blockblastLines ?? 0, stats.blockblastLines),
      brickblitzBestScore: Math.min(arcade.dailyCounters?.brickblitzBestScore ?? 0, stats.brickblitzBestScore),
      brickblitzBricks: Math.min(arcade.dailyCounters?.brickblitzBricks ?? 0, stats.brickblitzBricks),
      dinorunnerBestScore: Math.min(arcade.dailyCounters?.dinorunnerBestScore ?? 0, stats.dinorunnerBestScore),
      casinoBestWin: Math.min(arcade.dailyCounters?.casinoBestWin ?? 0, stats.casinoBestWin),
    },
    lifetimeCounters: {
      ...arcade.lifetimeCounters,
      chessWins: Math.min(arcade.lifetimeCounters?.chessWins ?? 0, stats.chessWins),
      poolWins: Math.min(arcade.lifetimeCounters?.poolWins ?? 0, stats.poolWins),
      heistBestCash: Math.min(arcade.lifetimeCounters?.heistBestCash ?? 0, stats.heistBestCash),
      driftBestScore: Math.min(arcade.lifetimeCounters?.driftBestScore ?? 0, stats.driftBestScore),
      brawlKos: Math.min(arcade.lifetimeCounters?.brawlKos ?? 0, stats.brawlTotalKos),
      strikerGoals: Math.min(arcade.lifetimeCounters?.strikerGoals ?? 0, stats.strikerGoals),
      hookshotDeliveries: Math.min(arcade.lifetimeCounters?.hookshotDeliveries ?? 0, stats.hookshotParcels),
      batcaveBestScore: Math.min(arcade.lifetimeCounters?.batcaveBestScore ?? 0, stats.batcaveBestScore),
      blockblastLines: Math.min(arcade.lifetimeCounters?.blockblastLines ?? 0, stats.blockblastLines),
      brickblitzBricks: Math.min(arcade.lifetimeCounters?.brickblitzBricks ?? 0, stats.brickblitzBricks),
      dinorunnerBestScore: Math.min(arcade.lifetimeCounters?.dinorunnerBestScore ?? 0, stats.dinorunnerBestScore),
      casinoBestWin: Math.min(arcade.lifetimeCounters?.casinoBestWin ?? 0, stats.casinoBestWin),
    },
  };
  safeWriteStorage('squareeight_arcade_v1', nextArcade);

  // 2. Chess Elo & Wins
  const chess = loadChessElo();
  safeWriteStorage('squareeight_chess_elo_v1', {
    ...chess,
    rating: stats.chessRating > 0 ? stats.chessRating : 1200,
    peakRating: Math.max(
      stats.chessRating > 0 ? stats.chessRating : 1200,
      Math.min(chess.peakRating, stats.chessRating || 1200)
    ),
    gamesRated: stats.chessRating > 0 ? Math.max(chess.gamesRated, stats.chessWins, 1) : 0,
    wins: stats.chessWins,
  });

  // 3. Ski
  const ski = loadSkiProgress();
  const nextSkiRecords: typeof ski.records = { ...ski.records };
  for (const [k, rec] of Object.entries(nextSkiRecords)) {
    if (!rec) continue;
    nextSkiRecords[k as keyof typeof nextSkiRecords] = {
      ...rec,
      bestScore: Math.min(rec.bestScore ?? 0, stats.skiBestScore),
      bestTrickPoints: Math.min(rec.bestTrickPoints ?? 0, stats.skiBestScore),
    };
  }
  const existingYard = nextSkiRecords['the-yard'] ?? {
    bestScore: 0,
    bestTrickName: '',
    bestTrickPoints: 0,
    runsCompleted: 0,
  };
  nextSkiRecords['the-yard'] = { ...existingYard, bestScore: stats.skiBestScore };
  safeWriteStorage('squareeight_ski_progress_v1', { ...ski, records: nextSkiRecords });

  // 4. Heist
  const heist = loadHeistProgress();
  safeWriteStorage('squareeight_heist_progress_v1', {
    ...heist,
    bestScore: stats.heistBestScore,
    bestCash: stats.heistBestCash,
  });

  // 5. Drift
  const drift = loadDriftProgress();
  const nextDriftRecords: typeof drift.records = { ...drift.records };
  for (const [k, rec] of Object.entries(nextDriftRecords)) {
    if (!rec) continue;
    nextDriftRecords[k as keyof typeof nextDriftRecords] = {
      ...rec,
      bestDriftScore: Math.min(rec.bestDriftScore ?? 0, stats.driftBestScore),
    };
  }
  const coastal = nextDriftRecords['coastal-twilight'] ?? {
    bestLapMs: 0,
    bestRaceMs: 0,
    bestDriftScore: 0,
    runsCompleted: 0,
    bestGhost: [],
  };
  nextDriftRecords['coastal-twilight'] = { ...coastal, bestDriftScore: stats.driftBestScore };
  safeWriteStorage('squareeight_drift_v1', {
    ...drift,
    championshipWins: stats.driftChampWins,
    records: nextDriftRecords,
  });

  // 6. Brawl
  const brawl = loadBrawlProgress();
  const nextMastery: typeof brawl.fighterMastery = { ...(brawl.fighterMastery ?? {}) };
  let remWins = stats.brawlWins;
  for (const [k, m] of Object.entries(nextMastery)) {
    if (!m) continue;
    const capped = Math.min(m.wins ?? 0, remWins);
    remWins = Math.max(0, remWins - capped);
    nextMastery[k as keyof typeof nextMastery] = { ...m, wins: capped };
  }
  safeWriteStorage('squareeight_brawl_progress_v1', {
    ...brawl,
    wins: stats.brawlWins,
    totalKos: stats.brawlTotalKos,
    fighterMastery: nextMastery,
  });

  // 7. Striker
  const striker = loadStrikerProgress();
  safeWriteStorage('squareeight_striker_v1', {
    ...striker,
    goalsScored: stats.strikerGoals,
    bestShotSpeedKmh: stats.strikerBestSpeed,
  });

  // 8. Referee
  const referee = loadRefereeProgress();
  safeWriteStorage('squareeight_referee_v1', {
    ...referee,
    xpPoints: stats.refereeXp,
    bestAccuracyPct: stats.refereeBestAcc,
  });

  // 9. Sketch
  const sketch = loadSketchProgress();
  safeWriteStorage('squareeight_sketch_v1', {
    ...sketch,
    bestScore: stats.sketchBestScore,
    wins: stats.sketchWins,
  });

  // 10. Hookshot
  const hookshot = loadHookshotProgress();
  const nextHookRecords: typeof hookshot.records = { ...(hookshot.records ?? {}) };
  let remParcels = stats.hookshotParcels;
  for (const [k, r] of Object.entries(nextHookRecords)) {
    if (!r) continue;
    const capped = Math.min(r.bestParcels ?? 0, remParcels);
    remParcels = Math.max(0, remParcels - capped);
    nextHookRecords[k as keyof typeof nextHookRecords] = { ...r, bestParcels: capped };
  }
  safeWriteStorage('squareeight_hookshot_v1', {
    ...hookshot,
    totalParcels: stats.hookshotParcels,
    deliveriesCompleted: Math.min(hookshot.deliveriesCompleted, stats.hookshotParcels),
    bestSpeedKmh: stats.hookshotBestSpeed,
    records: nextHookRecords,
  });

  // 11. Autobahn
  const autobahn = loadAutobahnProgress();
  safeWriteStorage('squareeight_autobahn_v1', {
    ...autobahn,
    totalDistanceKm: stats.autobahnKm,
    bestSpeedKmh: stats.autobahnBestSpeed,
  });

  // 12. Bat Cave
  const batcave = loadBatCaveProgress();
  safeWriteStorage('squareeight_batcave_v1', {
    ...batcave,
    bestScore: stats.batcaveBestScore,
  });

  // 13. Block Blast
  const blockblast = loadBlockBlastProgress();
  safeWriteStorage('squareeight_blockblast_v1', {
    ...blockblast,
    bestScore: stats.blockblastBestScore,
    totalLinesCleared: stats.blockblastLines,
  });

  // 14. Brick Blitz
  const brickblitz = loadBrickBlitzProgress();
  safeWriteStorage('squareeight_brickblitz_v1', {
    ...brickblitz,
    bestScore: stats.brickblitzBestScore,
    totalBricksBroken: stats.brickblitzBricks,
  });

  // 15. Dino Runner
  const dinorunner = loadDinoRunnerProgress();
  safeWriteStorage('squareeight_dinorunner_v1', {
    ...dinorunner,
    bestScore: stats.dinorunnerBestScore,
    totalDistance: stats.dinorunnerDistance,
  });

  // 16. Grand Salon Casino
  const casino = loadCasinoProgress();
  safeWriteStorage('squareeight_casino_v1', {
    ...casino,
    bestProfit: stats.casinoBestProfit,
    bestWin: stats.casinoBestWin,
    bestDay: Math.max(1, stats.casinoBestDay),
  });
  const embedCasino = safeReadStorage<Record<string, unknown>>('grand_salon_casino_v3', {});
  if (embedCasino && typeof embedCasino === 'object' && Object.keys(embedCasino).length > 0) {
    const prevStats =
      embedCasino.stats && typeof embedCasino.stats === 'object'
        ? (embedCasino.stats as Record<string, unknown>)
        : {};
    safeWriteStorage('grand_salon_casino_v3', {
      ...embedCasino,
      balance: 500 + stats.casinoBestProfit,
      day: Math.max(1, stats.casinoBestDay),
      bestDay: Math.max(1, stats.casinoBestDay),
      allTimeBestWin: stats.casinoBestWin,
      stats: {
        ...prevStats,
        net: stats.casinoBestProfit,
        best: stats.casinoBestWin,
      },
    });
  }

  // Align cloud backfill & saved local leaderboard cache so lowered stats are not re-inflated
  if (stats.uid && stats.uid !== 'local') {
    const allBackfill = safeReadStorage<Record<string, CloudBackfillRecord>>(
      CLOUD_BACKFILL_STORAGE_KEY,
      {}
    );
    allBackfill[stats.uid] = {
      uid: stats.uid,
      completedAtMs: Date.now(),
      chessGames: Math.max(stats.chessWins, 1),
      chessWins: stats.chessWins,
      poolWins: stats.poolWins,
      driftWins: stats.driftChampWins,
      driftBestScore: stats.driftBestScore,
      sketchWins: stats.sketchWins,
      sketchBestScore: stats.sketchBestScore,
    };
    safeWriteStorage(CLOUD_BACKFILL_STORAGE_KEY, allBackfill);
  }

  setLeaderboardSelfHidden(stats.uid, false);
  saveMyEntryLocally(stats);
  upsertLeaderboardEntryInCache(stats);
  lastSyncedSig = '';
  remoteMergedUid = '';
  window.dispatchEvent(new CustomEvent(ARCADE_XP_CHANGED_EVENT));
}

