import type {
  BoardTheme,
  BotId,
  ChessAnimationSpeed,
  MontageStyleTheme,
  PieceSet,
  SavedMatch,
  StockfishLevelNumber,
  StoredChessElo,
  VictoryCelebrationFx,
} from '../types/chess';
import type { SkiGhostSample, SkiMapId, StoredSkiProgress } from '../types/ski';
import {
  HEIST_CAR_UNLOCK_COSTS,
  HEIST_UPGRADE_COSTS,
  HEIST_UPGRADE_MAX_LEVEL,
  type HeistVehicleId,
  type StoredHeistProgress,
} from '../types/heist';
import type {
  DriftAiDifficulty,
  DriftCarClassId,
  DriftGameMode,
  DriftGhostSample,
  DriftLiveryId,
  DriftTimeOfDay,
  DriftTouchConfig,
  DriftTrackId,
  DriftWeatherMode,
  StoredDriftProgress,
} from '../types/drift';
import type {
  BrawlBotDifficulty,
  BrawlFighterId,
  BrawlMatchMode,
  BrawlMutators,
  BrawlStageId,
  BrawlTouchConfig,
  StoredBrawlProgress,
} from '../types/brawl';
import type {
  StrikerBallId,
  StrikerDifficulty,
  StrikerMode,
  StrikerStadiumTheme,
  StoredStrikerProgress,
} from '../types/striker';
import type {
  RefereeDifficulty,
  RefereeKitId,
  RefereeMatchSummary,
  RefereeMode,
  StoredRefereeProgress,
} from '../types/referee';
import type { SketchProgressStats } from '../types/sketch';
import {
  getHookshotMedalRank,
  type HookshotAnchor,
  type HookshotDistrictId,
  type HookshotHazard,
  type HookshotLevelDef,
  type HookshotOutfitId,
  type HookshotPaletteId,
  type HookshotParcel,
  type HookshotPlatform,
  type HookshotProgressStats,
  type HookshotRunResult,
  type HookshotUpdraft,
  type HookshotWebSkinId,
} from '../types/hookshot';
import { getHookshotPalette, HOOKSHOT_PALETTE_OPTIONS } from '../data/hookshotLevels';
import type {
  AutobahnCarId,
  AutobahnGraphicsQuality,
  AutobahnMobileControlsMode,
  AutobahnMobileSteerStyle,
  AutobahnProgressStats,
  AutobahnRadioStationId,
  AutobahnShiftingMode,
  AutobahnTimeOfDay,
} from '../types/autobahn';
import type { BatCaveProgressStats } from '../types/batcave';
import type { BlockBlastProgressStats } from '../types/blockblast';
import type { BrickBlitzProgressStats } from '../types/brickblitz';
import type { DinoRunnerProgressStats, DinoRunnerSkinId } from '../types/dinorunner';
import type { PixelpfadProgressStats } from '../types/pixelpfad';
import {
  METRO_DASH_HOVERBOARD_COST,
  METRO_DASH_SKINS,
  type MetroDashProgressStats,
  type MetroDashSkinId,
} from '../types/metrodash';
import type { CasinoProgressStats } from '../types/casino';
import {
  CROWN_CLASH_ARENAS,
  CROWN_CLASH_CARD_MAP,
  DEFAULT_CROWN_CLASH_DECK,
  DEFAULT_CROWN_CLASH_LEVELS,
  getCardUpgradeCost,
  MAX_CARD_LEVEL,
} from '../data/crownClashCards';
import type {
  CrownClashArenaId,
  CrownClashCardId,
  CrownClashChestReward,
  CrownClashMatchResult,
  CrownClashProgressStats,
} from '../types/crownclash';
import { calculateEloUpdate, createInitialChessElo, DEFAULT_CHESS_ELO } from './elo';

const MATCHES_KEY = 'squareeight_matches_v1';
const DEFEATED_BOTS_KEY = 'squareeight_defeated_bots_v1';
const DEFEATED_LEVELS_KEY = 'squareeight_defeated_sf_v1';
const PUZZLE_STATE_KEY = 'squareeight_puzzles_v1';
const ENDGAMES_KEY = 'squareeight_endgames_v1';
const LEARN_KEY = 'squareeight_learn_v1';
const PREFS_KEY = 'squareeight_prefs_v1';

export interface StoredLearnProgress {
  completedIds: string[];
  visionStreak: number;
  bestVisionStreak: number;
}

export interface StoredPuzzleState {
  solvedIds: string[];
  streak: number;
  bestStreak: number;
  tacticalRating?: number;
  dailySolvedDateKey?: string;
}

export type AccentColor =
  | 'emerald'
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'rose'
  | 'orange'
  | 'amber'
  | 'slate';

export interface AccentColorPreset {
  id: AccentColor;
  label: string;
  swatchHex: string;
}

export const ACCENT_COLOR_PRESETS: readonly AccentColorPreset[] = [
  { id: 'emerald', label: 'Emerald', swatchHex: '#047857' },
  { id: 'sky', label: 'Sky', swatchHex: '#0369a1' },
  { id: 'indigo', label: 'Indigo', swatchHex: '#4338ca' },
  { id: 'violet', label: 'Violet', swatchHex: '#6d28d9' },
  { id: 'rose', label: 'Rose', swatchHex: '#be123c' },
  { id: 'orange', label: 'Sunset', swatchHex: '#c2410c' },
  { id: 'amber', label: 'Gold', swatchHex: '#a16207' },
  { id: 'slate', label: 'Slate', swatchHex: '#334155' },
];

const VALID_ACCENT_COLORS = new Set<string>(ACCENT_COLOR_PRESETS.map((p) => p.id));

const LEGACY_ACCENT_MAP: Record<string, AccentColor> = {
  green: 'emerald',
  lime: 'emerald',
  olive: 'emerald',
  teal: 'sky',
  cyan: 'sky',
  blue: 'indigo',
  purple: 'violet',
  fuchsia: 'violet',
  pink: 'rose',
  red: 'rose',
  yellow: 'amber',
  graphite: 'slate',
};

export type ThemeMode = 'system' | 'light' | 'dark';

export interface StoredPreferences {
  darkMode: boolean;
  themeMode?: ThemeMode;
  soundEnabled: boolean;
  boardTheme: BoardTheme;
  pieceSet: PieceSet;
  skiLegacyPhysics?: boolean;
  animationSpeed?: ChessAnimationSpeed;
  equippedVictoryFx?: VictoryCelebrationFx;
  equippedMontageStyle?: MontageStyleTheme;
  equippedTitleId?: string;
  accentColor?: AccentColor;
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadSavedMatches(): SavedMatch[] {
  return safeReadJson<SavedMatch[]>(MATCHES_KEY, []);
}

export function saveMatchToHistory(match: SavedMatch): SavedMatch[] {
  const existing = loadSavedMatches().filter((m) => m.id !== match.id);
  const next = [match, ...existing].slice(0, 50);
  safeWriteJson(MATCHES_KEY, next);
  return next;
}

export function updateMatchAnalysisInHistory(
  matchId: string,
  whiteAccuracy: number,
  blackAccuracy: number,
  brilliantCount: number
): SavedMatch[] {
  const existing = loadSavedMatches();
  const next = existing.map((m) =>
    m.id === matchId ? { ...m, whiteAccuracy, blackAccuracy, brilliantCount } : m
  );
  safeWriteJson(MATCHES_KEY, next);
  return next;
}

export function deleteSavedMatch(matchId: string): SavedMatch[] {
  const next = loadSavedMatches().filter((m) => m.id !== matchId);
  safeWriteJson(MATCHES_KEY, next);
  return next;
}

export function clearSavedMatches(): SavedMatch[] {
  safeWriteJson(MATCHES_KEY, []);
  return [];
}

export function loadDefeatedBots(): BotId[] {
  return safeReadJson<BotId[]>(DEFEATED_BOTS_KEY, []);
}

export function markBotDefeated(botId: BotId): BotId[] {
  const cur = loadDefeatedBots();
  if (cur.includes(botId)) return cur;
  const next = [...cur, botId];
  safeWriteJson(DEFEATED_BOTS_KEY, next);
  return next;
}

export function loadDefeatedLevels(): StockfishLevelNumber[] {
  return safeReadJson<StockfishLevelNumber[]>(DEFEATED_LEVELS_KEY, []);
}

export function markLevelDefeated(level: StockfishLevelNumber): StockfishLevelNumber[] {
  const cur = loadDefeatedLevels();
  if (cur.includes(level)) return cur;
  const next = [...cur, level].sort((a, b) => a - b);
  safeWriteJson(DEFEATED_LEVELS_KEY, next);
  return next;
}

export const DEFAULT_TACTICAL_ELO = 400;
const ELO_RESET_400_KEY = 'squareeight_elo_reset_400_v2';
const ELO_400_CLOUD_UIDS_KEY = 'squareeight_elo_400_cloud_uids_v2';
const ADMIN_CHESS_ELO_400_GLOBAL_KEY = 'sq8_admin_chess_400_global_v2';
const PREVIOUS_LOCAL_ELOS_KEY = 'squareeight_prev_elos_before_400_v1';
const PREVIOUS_PLAYER_ELOS_KEY = 'squareeight_prev_player_elos_v1';

export interface PreviousLocalElosSnapshot {
  chessRating: number;
  peakRating: number;
  wins: number;
  draws: number;
  losses: number;
  gamesRated: number;
  tacticalRating: number;
  capturedAtMs: number;
  source: 'migration' | 'reset' | 'match-history' | 'cloud';
}

export interface PreviousPlayerEloSnapshot {
  uid: string;
  nickname: string;
  previousRating: number;
  capturedAtMs: number;
}

let eloReset400Checked = false;

function readLegacyCachedPlayerElos(): { uid: string; nickname: string; chessRating: number }[] {
  const collected: { uid: string; nickname: string; chessRating: number }[] = [];
  if (typeof window === 'undefined') return collected;
  const myLbRaw = safeReadJson<Record<string, unknown> | null>('squareeight_my_leaderboard_v1', null);
  if (myLbRaw && typeof myLbRaw === 'object') {
    const uid = typeof myLbRaw.uid === 'string' ? myLbRaw.uid : '';
    const nickname = typeof myLbRaw.nickname === 'string' ? myLbRaw.nickname : 'Player';
    const rating = Number(myLbRaw.chessRating);
    if (uid && Number.isFinite(rating) && rating > 0 && rating !== DEFAULT_CHESS_ELO) {
      collected.push({ uid, nickname, chessRating: Math.round(rating) });
    }
  }
  const lbCache = safeReadJson<Record<string, { entries?: unknown[] }>>('squareeight_leaderboards_cache_v1', {});
  if (lbCache && typeof lbCache === 'object') {
    for (const bucket of Object.values(lbCache)) {
      if (!bucket || !Array.isArray(bucket.entries)) continue;
      for (const item of bucket.entries) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const uid = typeof r.uid === 'string' ? r.uid : '';
        const nickname = typeof r.nickname === 'string' ? r.nickname : 'Player';
        const rating = Number(r.chessRating);
        if (uid && Number.isFinite(rating) && rating > 0 && rating !== DEFAULT_CHESS_ELO) {
          collected.push({ uid, nickname, chessRating: Math.round(rating) });
        }
      }
    }
  }
  return collected;
}

const PREVIOUS_ELO_NICKNAME_OVERRIDES: { pattern: RegExp; rating: number }[] = [
  { pattern: /\bnils\b/i, rating: 3152 },
];

export function getPreviousEloOverrideForNickname(nickname: string): number | null {
  const clean = (nickname ?? '').trim();
  if (!clean) return null;
  for (const rule of PREVIOUS_ELO_NICKNAME_OVERRIDES) {
    if (rule.pattern.test(clean)) return rule.rating;
  }
  return null;
}

export function loadPreviousPlayerElosMap(): Record<string, PreviousPlayerEloSnapshot> {
  if (typeof window === 'undefined') return {};
  const saved = safeReadJson<Record<string, PreviousPlayerEloSnapshot>>(PREVIOUS_PLAYER_ELOS_KEY, {});
  const out: Record<string, PreviousPlayerEloSnapshot> =
    saved && typeof saved === 'object' ? { ...saved } : {};
  for (const legacy of readLegacyCachedPlayerElos()) {
    const existing = out[legacy.uid];
    if (!existing || existing.previousRating === DEFAULT_CHESS_ELO) {
      out[legacy.uid] = {
        uid: legacy.uid,
        nickname: legacy.nickname,
        previousRating: legacy.chessRating,
        capturedAtMs: existing?.capturedAtMs ?? Date.now(),
      };
    }
  }
  for (const [uid, entry] of Object.entries(out)) {
    const override = getPreviousEloOverrideForNickname(entry.nickname);
    if (override !== null && entry.previousRating !== override) {
      out[uid] = {
        ...entry,
        previousRating: override,
      };
    }
  }
  return out;
}

export function recordPreviousPlayerElos(
  entries: { uid: string; nickname: string; chessRating: number }[]
): Record<string, PreviousPlayerEloSnapshot> {
  const current = loadPreviousPlayerElosMap();
  if (typeof window === 'undefined') return current;
  let changed = false;
  const now = Date.now();
  for (const e of entries) {
    const uid = typeof e.uid === 'string' ? e.uid.trim() : '';
    if (!uid) continue;
    const override = getPreviousEloOverrideForNickname(e.nickname);
    if (override !== null) {
      const existing = current[uid];
      if (!existing || existing.previousRating !== override || (e.nickname && e.nickname !== existing.nickname)) {
        current[uid] = {
          uid,
          nickname: e.nickname || existing?.nickname || 'Nils',
          previousRating: override,
          capturedAtMs: existing?.capturedAtMs ?? now,
        };
        changed = true;
      }
      continue;
    }
    const rating = Number(e.chessRating);
    if (!Number.isFinite(rating) || rating <= 0 || rating === DEFAULT_CHESS_ELO) {
      continue;
    }
    const existing = current[uid];
    // Preserve the very first non-400 rating captured before the reset
    if (!existing || existing.previousRating <= 0 || existing.previousRating === DEFAULT_CHESS_ELO) {
      current[uid] = {
        uid,
        nickname: e.nickname || existing?.nickname || 'Player',
        previousRating: Math.round(rating),
        capturedAtMs: now,
      };
      changed = true;
    } else if (e.nickname && e.nickname !== existing.nickname) {
      current[uid] = {
        ...existing,
        nickname: e.nickname,
      };
      changed = true;
    }
  }
  if (changed) {
    safeWriteJson(PREVIOUS_PLAYER_ELOS_KEY, current);
  }
  return current;
}

function recoverLatestMatchElo(): number | null {
  if (typeof window === 'undefined') return null;
  const matches = loadSavedMatches();
  for (const m of matches) {
    if (typeof m.eloAfter === 'number' && Number.isFinite(m.eloAfter) && m.eloAfter > 0 && m.eloAfter !== DEFAULT_CHESS_ELO) {
      return Math.round(m.eloAfter);
    }
  }
  return null;
}

export function captureLocalPreviousElos(
  source: PreviousLocalElosSnapshot['source']
): PreviousLocalElosSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const existing = safeReadJson<PreviousLocalElosSnapshot | null>(PREVIOUS_LOCAL_ELOS_KEY, null);
    const rawChess = safeReadJson<Partial<StoredChessElo>>(CHESS_ELO_KEY, {});
    const rawPuzzles = safeReadJson<Partial<StoredPuzzleState>>(PUZZLE_STATE_KEY, {});

    const curChessRating =
      typeof rawChess.rating === 'number' && Number.isFinite(rawChess.rating)
        ? Math.round(rawChess.rating)
        : 0;
    const curPeakRating =
      typeof rawChess.peakRating === 'number' && Number.isFinite(rawChess.peakRating)
        ? Math.round(rawChess.peakRating)
        : curChessRating;
    const curTactical =
      typeof rawPuzzles.tacticalRating === 'number' && Number.isFinite(rawPuzzles.tacticalRating)
        ? Math.round(rawPuzzles.tacticalRating)
        : 0;
    const curWins = typeof rawChess.wins === 'number' ? rawChess.wins : 0;
    const curDraws = typeof rawChess.draws === 'number' ? rawChess.draws : 0;
    const curLosses = typeof rawChess.losses === 'number' ? rawChess.losses : 0;
    const curGamesRated = typeof rawChess.gamesRated === 'number' ? rawChess.gamesRated : 0;

    const existingHasChess =
      Boolean(existing) &&
      existing!.chessRating > 0 &&
      existing!.chessRating !== DEFAULT_CHESS_ELO;
    const existingHasTactical =
      Boolean(existing) &&
      existing!.tacticalRating > 0 &&
      existing!.tacticalRating !== DEFAULT_TACTICAL_ELO;

    const nextChessRating = existingHasChess
      ? existing!.chessRating
      : curChessRating > 0 && curChessRating !== DEFAULT_CHESS_ELO
        ? curChessRating
        : recoverLatestMatchElo() ?? (curChessRating || existing?.chessRating || 0);

    const nextTactical = existingHasTactical
      ? existing!.tacticalRating
      : curTactical > 0 && curTactical !== DEFAULT_TACTICAL_ELO
        ? curTactical
        : curTactical || existing?.tacticalRating || 0;

    if (nextChessRating <= 0 && nextTactical <= 0) {
      return existing ?? null;
    }

    const next: PreviousLocalElosSnapshot = {
      chessRating: nextChessRating,
      peakRating: existingHasChess
        ? Math.max(existing!.peakRating, curPeakRating, nextChessRating)
        : Math.max(curPeakRating, nextChessRating),
      wins: existingHasChess ? existing!.wins : curWins,
      draws: existingHasChess ? existing!.draws : curDraws,
      losses: existingHasChess ? existing!.losses : curLosses,
      gamesRated: existingHasChess ? existing!.gamesRated : curGamesRated,
      tacticalRating: nextTactical,
      capturedAtMs: existing?.capturedAtMs ?? Date.now(),
      source: existingHasChess ? existing!.source : source,
    };
    safeWriteJson(PREVIOUS_LOCAL_ELOS_KEY, next);
    return next;
  } catch {
    return null;
  }
}

export function loadPreviousLocalElos(): PreviousLocalElosSnapshot | null {
  if (typeof window === 'undefined') return null;
  const saved = safeReadJson<PreviousLocalElosSnapshot | null>(PREVIOUS_LOCAL_ELOS_KEY, null);
  if (saved && saved.chessRating > 0 && saved.chessRating !== DEFAULT_CHESS_ELO) {
    return saved;
  }
  const matchElo = recoverLatestMatchElo();
  if (matchElo) {
    return {
      chessRating: matchElo,
      peakRating: Math.max(saved?.peakRating ?? matchElo, matchElo),
      wins: saved?.wins ?? 0,
      draws: saved?.draws ?? 0,
      losses: saved?.losses ?? 0,
      gamesRated: saved?.gamesRated ?? 0,
      tacticalRating: saved?.tacticalRating ?? DEFAULT_TACTICAL_ELO,
      capturedAtMs: saved?.capturedAtMs ?? Date.now(),
      source: 'match-history',
    };
  }
  return saved ?? null;
}

/**
 * One-time per-browser migration resetting existing local Chess & Tactical Puzzle Elos to 400
 * while permanently preserving the previous Elos before clearing stale caches.
 */
export function ensureEloReset400Migration(): boolean {
  if (typeof window === 'undefined') return false;
  if (eloReset400Checked) return false;
  eloReset400Checked = true;
  try {
    if (window.localStorage.getItem(ELO_RESET_400_KEY) === '1') {
      return false;
    }
    // Always preserve previous Elos & cached player Elos BEFORE overwriting to 400
    captureLocalPreviousElos('migration');
    const legacyRows = readLegacyCachedPlayerElos();
    if (legacyRows.length > 0) {
      recordPreviousPlayerElos(legacyRows);
    }

    const freshChess = createInitialChessElo();
    window.localStorage.setItem(CHESS_ELO_KEY, JSON.stringify(freshChess));

    const rawPuzzles = safeReadJson<Partial<StoredPuzzleState>>(PUZZLE_STATE_KEY, {});
    if (rawPuzzles && Object.keys(rawPuzzles).length > 0) {
      window.localStorage.setItem(
        PUZZLE_STATE_KEY,
        JSON.stringify({
          ...rawPuzzles,
          tacticalRating: DEFAULT_TACTICAL_ELO,
        })
      );
    }

    // Clear stale local Chess leaderboard caches/champion so old >400 ratings don't linger
    const myLbRaw = safeReadJson<Record<string, unknown> | null>('squareeight_my_leaderboard_v1', null);
    if (myLbRaw && typeof myLbRaw === 'object') {
      safeWriteJson('squareeight_my_leaderboard_v1', {
        ...myLbRaw,
        chessRating: DEFAULT_CHESS_ELO,
      });
    }
    const lbCache = safeReadJson<Record<string, unknown>>('squareeight_leaderboards_cache_v1', {});
    if (lbCache && typeof lbCache === 'object' && 'chess' in lbCache) {
      delete lbCache.chess;
      safeWriteJson('squareeight_leaderboards_cache_v1', lbCache);
    }
    const champCache = safeReadJson<Record<string, unknown>>('squareeight_leaderboard_champions_v1', {});
    if (champCache && typeof champCache === 'object' && 'chess' in champCache) {
      delete champCache.chess;
      safeWriteJson('squareeight_leaderboard_champions_v1', champCache);
    }

    window.localStorage.setItem(ELO_RESET_400_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

export function hasElo400CloudSyncedForUid(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return true;
  const map = safeReadJson<Record<string, number>>(ELO_400_CLOUD_UIDS_KEY, {});
  return Boolean(map[uid]);
}

export function markElo400CloudSyncedForUid(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  const map = safeReadJson<Record<string, number>>(ELO_400_CLOUD_UIDS_KEY, {});
  map[uid] = Date.now();
  safeWriteJson(ELO_400_CLOUD_UIDS_KEY, map);
}

export function hasAdminChessElo400GlobalResetDone(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(ADMIN_CHESS_ELO_400_GLOBAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function markAdminChessElo400GlobalResetDone(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADMIN_CHESS_ELO_400_GLOBAL_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function resetMyElosTo400(): {
  chessElo: StoredChessElo;
  puzzleState: StoredPuzzleState;
} {
  eloReset400Checked = true;
  captureLocalPreviousElos('reset');
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ELO_RESET_400_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }
  const freshChess = createInitialChessElo();
  safeWriteJson(CHESS_ELO_KEY, freshChess);
  const currentPuzzles = loadPuzzleState();
  const nextPuzzles: StoredPuzzleState = {
    ...currentPuzzles,
    tacticalRating: DEFAULT_TACTICAL_ELO,
  };
  savePuzzleState(nextPuzzles);
  return {
    chessElo: freshChess,
    puzzleState: nextPuzzles,
  };
}

export function loadPuzzleState(): StoredPuzzleState {
  ensureEloReset400Migration();
  const raw = safeReadJson<Partial<StoredPuzzleState>>(PUZZLE_STATE_KEY, {});
  return {
    solvedIds: Array.isArray(raw.solvedIds) ? raw.solvedIds : [],
    streak: typeof raw.streak === 'number' ? raw.streak : 0,
    bestStreak: typeof raw.bestStreak === 'number' ? raw.bestStreak : 0,
    tacticalRating:
      typeof raw.tacticalRating === 'number' && Number.isFinite(raw.tacticalRating)
        ? raw.tacticalRating
        : DEFAULT_TACTICAL_ELO,
    dailySolvedDateKey: raw.dailySolvedDateKey,
  };
}

export function savePuzzleState(state: StoredPuzzleState) {
  safeWriteJson(PUZZLE_STATE_KEY, state);
}

export function loadCompletedEndgames(): string[] {
  return safeReadJson<string[]>(ENDGAMES_KEY, []);
}

export function markEndgameCompleted(drillId: string): string[] {
  const cur = loadCompletedEndgames();
  if (cur.includes(drillId)) return cur;
  const next = [...cur, drillId];
  safeWriteJson(ENDGAMES_KEY, next);
  return next;
}

export function loadLearnProgress(): StoredLearnProgress {
  const raw = safeReadJson<Partial<StoredLearnProgress>>(LEARN_KEY, {});
  return {
    completedIds: Array.isArray(raw.completedIds) ? raw.completedIds : [],
    visionStreak: typeof raw.visionStreak === 'number' ? raw.visionStreak : 0,
    bestVisionStreak: typeof raw.bestVisionStreak === 'number' ? raw.bestVisionStreak : 0,
  };
}

export function markLearnItemCompleted(itemId: string): StoredLearnProgress {
  const cur = loadLearnProgress();
  if (cur.completedIds.includes(itemId)) return cur;
  const next: StoredLearnProgress = {
    ...cur,
    completedIds: [...cur.completedIds, itemId],
  };
  safeWriteJson(LEARN_KEY, next);
  return next;
}

export function recordLearnVisionResult(correct: boolean): StoredLearnProgress {
  const cur = loadLearnProgress();
  const nextStreak = correct ? cur.visionStreak + 1 : 0;
  const next: StoredLearnProgress = {
    ...cur,
    visionStreak: nextStreak,
    bestVisionStreak: Math.max(cur.bestVisionStreak, nextStreak),
  };
  safeWriteJson(LEARN_KEY, next);
  return next;
}

export function loadPreferences(): StoredPreferences {
  const raw = safeReadJson<Partial<StoredPreferences>>(PREFS_KEY, {});
  const rawAccent = typeof raw.accentColor === 'string' ? raw.accentColor : '';
  const accentColor: AccentColor = VALID_ACCENT_COLORS.has(rawAccent)
    ? (rawAccent as AccentColor)
    : (LEGACY_ACCENT_MAP[rawAccent] ?? 'emerald');
  const themeMode: ThemeMode =
    raw.themeMode === 'system' || raw.themeMode === 'light' || raw.themeMode === 'dark'
      ? raw.themeMode
      : 'system';
  const defaultDarkMode = getSystemPrefersDark();
  return {
    darkMode: themeMode === 'system' ? defaultDarkMode : themeMode === 'dark',
    themeMode,
    soundEnabled: raw.soundEnabled ?? true,
    boardTheme: raw.boardTheme ?? 'tournament',
    pieceSet: raw.pieceSet ?? 'classic',
    skiLegacyPhysics: raw.skiLegacyPhysics ?? false,
    animationSpeed: raw.animationSpeed ?? 'smooth',
    equippedVictoryFx: raw.equippedVictoryFx ?? 'confetti',
    equippedMontageStyle: raw.equippedMontageStyle ?? 'classic',
    equippedTitleId: raw.equippedTitleId,
    accentColor,
  };
}

export function savePreferences(prefs: StoredPreferences) {
  safeWriteJson(PREFS_KEY, prefs);
}

const SKI_PROGRESS_KEY = 'squareeight_ski_progress_v1';

export function loadSkiProgress(): StoredSkiProgress {
  const raw = safeReadJson<Partial<StoredSkiProgress>>(SKI_PROGRESS_KEY, {});
  return {
    selectedMapId: raw.selectedMapId ?? 'the-yard',
    selectedGearId: raw.selectedGearId ?? 'alpine-orange',
    ghostEnabled: raw.ghostEnabled ?? true,
    endlessImmortal: raw.endlessImmortal ?? false,
    altitudeLimitMeters: raw.altitudeLimitMeters ?? 35,
    records: raw.records ?? {},
  };
}

export function saveSkiSelection(
  selectedMapId: SkiMapId,
  selectedGearId: string,
  ghostEnabled?: boolean
): StoredSkiProgress {
  const cur = loadSkiProgress();
  const next: StoredSkiProgress = {
    ...cur,
    selectedMapId,
    selectedGearId,
    ghostEnabled: ghostEnabled ?? cur.ghostEnabled,
  };
  safeWriteJson(SKI_PROGRESS_KEY, next);
  return next;
}

export function setSkiGhostEnabled(ghostEnabled: boolean): StoredSkiProgress {
  const cur = loadSkiProgress();
  const next: StoredSkiProgress = { ...cur, ghostEnabled };
  safeWriteJson(SKI_PROGRESS_KEY, next);
  return next;
}

export function setSkiEndlessImmortal(endlessImmortal: boolean): StoredSkiProgress {
  const cur = loadSkiProgress();
  const next: StoredSkiProgress = { ...cur, endlessImmortal };
  safeWriteJson(SKI_PROGRESS_KEY, next);
  return next;
}

export function setSkiAltitudeLimit(altitudeLimitMeters: number): StoredSkiProgress {
  const cur = loadSkiProgress();
  const next: StoredSkiProgress = { ...cur, altitudeLimitMeters };
  safeWriteJson(SKI_PROGRESS_KEY, next);
  return next;
}

const MEDAL_RANK: Record<'none' | 'bronze' | 'silver' | 'gold', number> = {
  none: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
};

export function recordSkiRunResult(params: {
  mapId: SkiMapId;
  score: number;
  distanceMeters?: number;
  bestTrickName: string;
  bestTrickPoints: number;
  medal?: 'none' | 'bronze' | 'silver' | 'gold';
  completed: boolean;
  ghostSamples?: SkiGhostSample[];
  completedObjectiveIds?: string[];
}): { progress: StoredSkiProgress; isNewBest: boolean; newlyCompletedObjectives: string[] } {
  const cur = loadSkiProgress();
  const prevMap = cur.records[params.mapId] ?? {
    bestScore: 0,
    bestDistanceMeters: 0,
    bestTrickName: '',
    bestTrickPoints: 0,
    runsCompleted: 0,
    bestMedal: 'none' as const,
    completedObjectives: [],
  };

  const isNewBest = params.score > prevMap.bestScore;
  const beatTrick = params.bestTrickPoints > prevMap.bestTrickPoints;
  const incomingMedal = params.medal ?? 'none';
  const prevMedal = prevMap.bestMedal ?? 'none';
  const bestMedal =
    MEDAL_RANK[incomingMedal] > MEDAL_RANK[prevMedal] ? incomingMedal : prevMedal;

  const prevObjectives = prevMap.completedObjectives ?? [];
  const incomingObjectives = params.completedObjectiveIds ?? [];
  const newlyCompletedObjectives = incomingObjectives.filter(
    (id) => !prevObjectives.includes(id)
  );
  const mergedObjectives = Array.from(new Set([...prevObjectives, ...incomingObjectives]));

  const nextGhost =
    isNewBest && params.ghostSamples && params.ghostSamples.length > 4
      ? params.ghostSamples
      : prevMap.bestGhost;

  const next: StoredSkiProgress = {
    ...cur,
    records: {
      ...cur.records,
      [params.mapId]: {
        bestScore: Math.max(prevMap.bestScore, params.score),
        bestDistanceMeters: Math.max(
          prevMap.bestDistanceMeters ?? 0,
          params.distanceMeters ?? 0
        ),
        bestTrickName: beatTrick ? params.bestTrickName : prevMap.bestTrickName,
        bestTrickPoints: Math.max(prevMap.bestTrickPoints, params.bestTrickPoints),
        runsCompleted: prevMap.runsCompleted + (params.completed ? 1 : 0),
        bestMedal,
        bestGhost: nextGhost,
        completedObjectives: mergedObjectives,
      },
    },
  };

  safeWriteJson(SKI_PROGRESS_KEY, next);
  return { progress: next, isNewBest, newlyCompletedObjectives };
}

const HEIST_PROGRESS_KEY = 'squareeight_heist_progress_v1';

export function loadHeistProgress(): StoredHeistProgress {
  const raw = safeReadJson<Partial<StoredHeistProgress>>(HEIST_PROGRESS_KEY, {});
  const upgrades = raw.upgrades;
  const starterCar: HeistVehicleId =
    upgrades?.starterCar === 'muscle' || upgrades?.starterCar === 'armored'
      ? upgrades.starterCar
      : 'coupe';
  const unlockedStarterCars: HeistVehicleId[] = Array.isArray(raw.unlockedStarterCars)
    ? Array.from(new Set<HeistVehicleId>(['coupe', ...raw.unlockedStarterCars]))
    : ['coupe'];
  return {
    bestScore: raw.bestScore ?? 0,
    bestCash: raw.bestCash ?? 0,
    bestSurvivalSec: raw.bestSurvivalSec ?? 0,
    bestHeists: raw.bestHeists ?? 0,
    bestCopsDown: raw.bestCopsDown ?? 0,
    runsPlayed: raw.runsPlayed ?? 0,
    walletCash: typeof raw.walletCash === 'number' && Number.isFinite(raw.walletCash) ? raw.walletCash : 0,
    unlockedStarterCars,
    upgrades: {
      engineLevel: Math.max(0, Math.min(HEIST_UPGRADE_MAX_LEVEL, upgrades?.engineLevel ?? 0)),
      armorLevel: Math.max(0, Math.min(HEIST_UPGRADE_MAX_LEVEL, upgrades?.armorLevel ?? 0)),
      handlingLevel: Math.max(0, Math.min(HEIST_UPGRADE_MAX_LEVEL, upgrades?.handlingLevel ?? 0)),
      starterCar: unlockedStarterCars.includes(starterCar) ? starterCar : 'coupe',
    },
  };
}

export function recordHeistRunResult(params: {
  score: number;
  cash: number;
  survivalSec: number;
  heistsCompleted: number;
  copsDown: number;
}): { progress: StoredHeistProgress; isNewBest: boolean } {
  const prev = loadHeistProgress();
  const isNewBest = params.score > prev.bestScore;
  const next: StoredHeistProgress = {
    bestScore: Math.max(prev.bestScore, params.score),
    bestCash: Math.max(prev.bestCash, params.cash),
    bestSurvivalSec: Math.max(prev.bestSurvivalSec, params.survivalSec),
    bestHeists: Math.max(prev.bestHeists, params.heistsCompleted),
    bestCopsDown: Math.max(prev.bestCopsDown, params.copsDown),
    runsPlayed: prev.runsPlayed + 1,
    walletCash: prev.walletCash + Math.max(0, Math.round(params.cash)),
    unlockedStarterCars: prev.unlockedStarterCars,
    upgrades: prev.upgrades,
  };
  safeWriteJson(HEIST_PROGRESS_KEY, next);
  return { progress: next, isNewBest };
}

export function purchaseHeistUpgrade(
  kind: 'engine' | 'armor' | 'handling'
): { ok: boolean; progress: StoredHeistProgress; error?: string } {
  const cur = loadHeistProgress();
  const levelKey =
    kind === 'engine' ? 'engineLevel' : kind === 'armor' ? 'armorLevel' : 'handlingLevel';
  const curLevel = cur.upgrades[levelKey];
  if (curLevel >= HEIST_UPGRADE_MAX_LEVEL) {
    return { ok: false, progress: cur, error: 'Already at max level.' };
  }
  const cost = HEIST_UPGRADE_COSTS[curLevel];
  if (cur.walletCash < cost) {
    return { ok: false, progress: cur, error: `Need $${cost.toLocaleString()} cash.` };
  }
  const next: StoredHeistProgress = {
    ...cur,
    walletCash: cur.walletCash - cost,
    upgrades: {
      ...cur.upgrades,
      [levelKey]: curLevel + 1,
    },
  };
  safeWriteJson(HEIST_PROGRESS_KEY, next);
  return { ok: true, progress: next };
}

export function unlockOrSelectHeistStarterCar(
  carId: HeistVehicleId
): { ok: boolean; progress: StoredHeistProgress; error?: string } {
  const cur = loadHeistProgress();
  if (cur.unlockedStarterCars.includes(carId)) {
    const next: StoredHeistProgress = {
      ...cur,
      upgrades: { ...cur.upgrades, starterCar: carId },
    };
    safeWriteJson(HEIST_PROGRESS_KEY, next);
    return { ok: true, progress: next };
  }
  const cost = HEIST_CAR_UNLOCK_COSTS[carId];
  if (cur.walletCash < cost) {
    return { ok: false, progress: cur, error: `Need $${cost.toLocaleString()} cash.` };
  }
  const next: StoredHeistProgress = {
    ...cur,
    walletCash: cur.walletCash - cost,
    unlockedStarterCars: [...cur.unlockedStarterCars, carId],
    upgrades: { ...cur.upgrades, starterCar: carId },
  };
  safeWriteJson(HEIST_PROGRESS_KEY, next);
  return { ok: true, progress: next };
}

export function grantHeistXpReward(rewardId: string): StoredHeistProgress {
  const cur = loadHeistProgress();
  if (rewardId === 'cash-3000') {
    const next: StoredHeistProgress = {
      ...cur,
      walletCash: cur.walletCash + 3000,
    };
    safeWriteJson(HEIST_PROGRESS_KEY, next);
    return next;
  }
  if (rewardId === 'cash-7500') {
    const next: StoredHeistProgress = {
      ...cur,
      walletCash: cur.walletCash + 7500,
    };
    safeWriteJson(HEIST_PROGRESS_KEY, next);
    return next;
  }
  if (rewardId === 'cash-15000') {
    const next: StoredHeistProgress = {
      ...cur,
      walletCash: cur.walletCash + 15000,
    };
    safeWriteJson(HEIST_PROGRESS_KEY, next);
    return next;
  }
  if (rewardId === 'muscle-vip') {
    const unlockedStarterCars = cur.unlockedStarterCars.includes('muscle')
      ? cur.unlockedStarterCars
      : [...cur.unlockedStarterCars, 'muscle' as HeistVehicleId];
    const next: StoredHeistProgress = {
      ...cur,
      unlockedStarterCars,
      upgrades: {
        ...cur.upgrades,
        starterCar: 'muscle',
      },
    };
    safeWriteJson(HEIST_PROGRESS_KEY, next);
    return next;
  }
  if (rewardId === 'armored-vip') {
    const unlockedStarterCars = cur.unlockedStarterCars.includes('armored')
      ? cur.unlockedStarterCars
      : [...cur.unlockedStarterCars, 'armored' as HeistVehicleId];
    const next: StoredHeistProgress = {
      ...cur,
      unlockedStarterCars,
      upgrades: {
        ...cur.upgrades,
        starterCar: 'armored',
      },
    };
    safeWriteJson(HEIST_PROGRESS_KEY, next);
    return next;
  }
  return cur;
}

const CHESS_ELO_KEY = 'squareeight_chess_elo_v1';

export function loadChessElo(): StoredChessElo {
  ensureEloReset400Migration();
  const base = createInitialChessElo();
  const raw = safeReadJson<Partial<StoredChessElo>>(CHESS_ELO_KEY, {});
  const rating = typeof raw.rating === 'number' && Number.isFinite(raw.rating) ? raw.rating : DEFAULT_CHESS_ELO;
  const peakRating =
    typeof raw.peakRating === 'number' && Number.isFinite(raw.peakRating)
      ? Math.max(rating, raw.peakRating)
      : rating;
  return {
    rating,
    peakRating,
    gamesRated: typeof raw.gamesRated === 'number' ? raw.gamesRated : base.gamesRated,
    wins: typeof raw.wins === 'number' ? raw.wins : base.wins,
    draws: typeof raw.draws === 'number' ? raw.draws : base.draws,
    losses: typeof raw.losses === 'number' ? raw.losses : base.losses,
    history: Array.isArray(raw.history) ? raw.history.slice(0, 30) : [],
  };
}

export function recordChessEloResult(params: {
  opponentRating: number;
  opponentLabel: string;
  outcome: 'win' | 'draw' | 'loss';
}): {
  state: StoredChessElo;
  prevRating: number;
  nextRating: number;
  delta: number;
  opponentRating: number;
} {
  const prev = loadChessElo();
  const score: 1 | 0.5 | 0 = params.outcome === 'win' ? 1 : params.outcome === 'draw' ? 0.5 : 0;
  const { nextRating, delta } = calculateEloUpdate({
    playerRating: prev.rating,
    opponentRating: params.opponentRating,
    score,
    gamesRated: prev.gamesRated,
  });

  const next: StoredChessElo = {
    rating: nextRating,
    peakRating: Math.max(prev.peakRating, nextRating),
    gamesRated: prev.gamesRated + 1,
    wins: prev.wins + (params.outcome === 'win' ? 1 : 0),
    draws: prev.draws + (params.outcome === 'draw' ? 1 : 0),
    losses: prev.losses + (params.outcome === 'loss' ? 1 : 0),
    history: [
      {
        rating: nextRating,
        delta,
        opponentLabel: params.opponentLabel,
        result: params.outcome,
        playedAt: new Date().toISOString(),
      },
      ...prev.history,
    ].slice(0, 30),
  };

  safeWriteJson(CHESS_ELO_KEY, next);
  return {
    state: next,
    prevRating: prev.rating,
    nextRating,
    delta,
    opponentRating: params.opponentRating,
  };
}

const DRIFT_PROGRESS_KEY = 'squareeight_drift_v1';

export const DEFAULT_DRIFT_TOUCH_CONFIG: DriftTouchConfig = {
  steerMode: 'slider',
  scale: 1,
  swapSides: false,
  opacity: 0.9,
  steerSensitivity: 1,
};

export function loadDriftProgress(): StoredDriftProgress {
  const fallback: StoredDriftProgress = {
    selectedTrackId: 'coastal-twilight',
    selectedLiveryId: 'emerald-gt',
    selectedCarClass: 'gt3',
    selectedGameMode: 'race',
    selectedAiDifficulty: 'pro',
    selectedWeather: 'clear',
    selectedTimeOfDay: 'auto',
    championshipWins: 0,
    touchConfig: { ...DEFAULT_DRIFT_TOUCH_CONFIG },
    records: {},
  };
  const raw = safeReadJson<Partial<StoredDriftProgress>>(DRIFT_PROGRESS_KEY, fallback);
  const rawTouch = raw.touchConfig;
  const touchConfig: DriftTouchConfig = {
    steerMode: rawTouch?.steerMode === 'buttons' ? 'buttons' : 'slider',
    scale:
      typeof rawTouch?.scale === 'number' && Number.isFinite(rawTouch.scale)
        ? Math.max(0.75, Math.min(1.25, rawTouch.scale))
        : DEFAULT_DRIFT_TOUCH_CONFIG.scale,
    swapSides: Boolean(rawTouch?.swapSides),
    opacity:
      typeof rawTouch?.opacity === 'number' && Number.isFinite(rawTouch.opacity)
        ? Math.max(0.55, Math.min(1, rawTouch.opacity))
        : DEFAULT_DRIFT_TOUCH_CONFIG.opacity,
    steerSensitivity:
      typeof rawTouch?.steerSensitivity === 'number' && Number.isFinite(rawTouch.steerSensitivity)
        ? Math.max(0.65, Math.min(1.4, rawTouch.steerSensitivity))
        : DEFAULT_DRIFT_TOUCH_CONFIG.steerSensitivity,
  };
  return {
    selectedTrackId: raw.selectedTrackId ?? 'coastal-twilight',
    selectedLiveryId: raw.selectedLiveryId ?? 'emerald-gt',
    selectedCarClass: raw.selectedCarClass ?? 'gt3',
    selectedGameMode: raw.selectedGameMode ?? 'race',
    selectedAiDifficulty: raw.selectedAiDifficulty ?? 'pro',
    selectedWeather: raw.selectedWeather ?? 'clear',
    selectedTimeOfDay: raw.selectedTimeOfDay ?? 'auto',
    championshipWins:
      typeof raw.championshipWins === 'number' && Number.isFinite(raw.championshipWins)
        ? raw.championshipWins
        : 0,
    touchConfig,
    records: raw.records && typeof raw.records === 'object' ? raw.records : {},
  };
}

export function saveDriftSelection(updates: {
  selectedTrackId?: DriftTrackId;
  selectedLiveryId?: DriftLiveryId;
  selectedCarClass?: DriftCarClassId;
  selectedGameMode?: DriftGameMode;
  selectedAiDifficulty?: DriftAiDifficulty;
  selectedWeather?: DriftWeatherMode;
  selectedTimeOfDay?: DriftTimeOfDay;
  touchConfig?: DriftTouchConfig;
}): StoredDriftProgress {
  const cur = loadDriftProgress();
  const next: StoredDriftProgress = {
    ...cur,
    selectedTrackId: updates.selectedTrackId ?? cur.selectedTrackId,
    selectedLiveryId: updates.selectedLiveryId ?? cur.selectedLiveryId,
    selectedCarClass: updates.selectedCarClass ?? cur.selectedCarClass ?? 'gt3',
    selectedGameMode: updates.selectedGameMode ?? cur.selectedGameMode ?? 'race',
    selectedAiDifficulty: updates.selectedAiDifficulty ?? cur.selectedAiDifficulty ?? 'pro',
    selectedWeather: updates.selectedWeather ?? cur.selectedWeather ?? 'clear',
    selectedTimeOfDay: updates.selectedTimeOfDay ?? cur.selectedTimeOfDay ?? 'auto',
    touchConfig: updates.touchConfig ?? cur.touchConfig ?? { ...DEFAULT_DRIFT_TOUCH_CONFIG },
  };
  safeWriteJson(DRIFT_PROGRESS_KEY, next);
  return next;
}

export function recordDriftRunResult(params: {
  trackId: DriftTrackId;
  totalRaceMs: number;
  bestLapMs: number;
  driftScore: number;
  ghostSamples: DriftGhostSample[];
  wonChampionship?: boolean;
}): {
  progress: StoredDriftProgress;
  isNewBestRace: boolean;
  isNewBestLap: boolean;
} {
  const cur = loadDriftProgress();
  const prev = cur.records[params.trackId];
  const prevBestRace = prev?.bestRaceMs ?? 0;
  const prevBestLap = prev?.bestLapMs ?? 0;
  const isNewBestRace = params.totalRaceMs > 0 && (prevBestRace === 0 || params.totalRaceMs < prevBestRace);
  const isNewBestLap = params.bestLapMs > 0 && (prevBestLap === 0 || params.bestLapMs < prevBestLap);

  const next: StoredDriftProgress = {
    ...cur,
    championshipWins: (cur.championshipWins ?? 0) + (params.wonChampionship ? 1 : 0),
    records: {
      ...cur.records,
      [params.trackId]: {
        bestRaceMs: isNewBestRace ? params.totalRaceMs : prevBestRace,
        bestLapMs: isNewBestLap ? params.bestLapMs : prevBestLap,
        bestDriftScore: Math.max(prev?.bestDriftScore ?? 0, params.driftScore),
        runsCompleted: (prev?.runsCompleted ?? 0) + 1,
        bestGhost: isNewBestRace
          ? params.ghostSamples.slice(0, 600)
          : (prev?.bestGhost ?? []),
      },
    },
  };
  safeWriteJson(DRIFT_PROGRESS_KEY, next);
  return { progress: next, isNewBestRace, isNewBestLap };
}

const BRAWL_PROGRESS_KEY = 'squareeight_brawl_progress_v1';

export const DEFAULT_BRAWL_MUTATORS: BrawlMutators = {
  lowGravity: false,
  turboSpeed: false,
  giantMode: false,
  suddenDeathStart: false,
};

export const DEFAULT_BRAWL_TOUCH_CONFIG: BrawlTouchConfig = {
  padStyle: 'stick',
  deckDocked: false,
  tapJump: false,
  buttonScale: 1,
  opacity: 0.85,
  showRecoveryMacro: true,
  showGrabButton: true,
  showTauntButton: true,
};

export function loadBrawlProgress(): StoredBrawlProgress {
  const raw = safeReadJson<Partial<StoredBrawlProgress>>(BRAWL_PROGRESS_KEY, {});
  const rawMut = raw.mutators;
  const rawTouch = raw.touchConfig;
  const padStyle =
    rawTouch?.padStyle === 'slide' || rawTouch?.padStyle === 'dpad'
      ? rawTouch.padStyle
      : 'stick';
  return {
    selectedFighterId: raw.selectedFighterId ?? 'vanguard',
    selectedStageId: raw.selectedStageId ?? 'sanctum',
    selectedMode: raw.selectedMode ?? '1v1',
    selectedDifficulty: raw.selectedDifficulty ?? 'brawler',
    selectedStocks: typeof raw.selectedStocks === 'number' ? raw.selectedStocks : 3,
    itemsEnabled: typeof raw.itemsEnabled === 'boolean' ? raw.itemsEnabled : true,
    hazardsEnabled: typeof raw.hazardsEnabled === 'boolean' ? raw.hazardsEnabled : true,
    mutators: {
      lowGravity: Boolean(rawMut?.lowGravity),
      turboSpeed: Boolean(rawMut?.turboSpeed),
      giantMode: Boolean(rawMut?.giantMode),
      suddenDeathStart: Boolean(rawMut?.suddenDeathStart),
    },
    touchConfig: {
      padStyle,
      deckDocked: Boolean(rawTouch?.deckDocked),
      tapJump: Boolean(rawTouch?.tapJump),
      buttonScale:
        typeof rawTouch?.buttonScale === 'number' && Number.isFinite(rawTouch.buttonScale)
          ? Math.max(0.8, Math.min(1.25, rawTouch.buttonScale))
          : DEFAULT_BRAWL_TOUCH_CONFIG.buttonScale,
      opacity:
        typeof rawTouch?.opacity === 'number' && Number.isFinite(rawTouch.opacity)
          ? Math.max(0.45, Math.min(1, rawTouch.opacity))
          : DEFAULT_BRAWL_TOUCH_CONFIG.opacity,
      showRecoveryMacro:
        typeof rawTouch?.showRecoveryMacro === 'boolean' ? rawTouch.showRecoveryMacro : true,
      showGrabButton:
        typeof rawTouch?.showGrabButton === 'boolean' ? rawTouch.showGrabButton : true,
      showTauntButton:
        typeof rawTouch?.showTauntButton === 'boolean' ? rawTouch.showTauntButton : true,
    },
    matchesPlayed: typeof raw.matchesPlayed === 'number' ? raw.matchesPlayed : 0,
    wins: typeof raw.wins === 'number' ? raw.wins : 0,
    totalKos: typeof raw.totalKos === 'number' ? raw.totalKos : 0,
    highestDamageMatch:
      typeof raw.highestDamageMatch === 'number' ? raw.highestDamageMatch : 0,
    bestAceStreak: typeof raw.bestAceStreak === 'number' ? raw.bestAceStreak : 0,
    currentAceStreak: typeof raw.currentAceStreak === 'number' ? raw.currentAceStreak : 0,
    arcadeClears: typeof raw.arcadeClears === 'number' ? raw.arcadeClears : 0,
    arcadeBestTimeSec:
      typeof raw.arcadeBestTimeSec === 'number' ? raw.arcadeBestTimeSec : null,
    bestSurvivalWave:
      typeof raw.bestSurvivalWave === 'number' ? raw.bestSurvivalWave : 0,
    selectedPalettes:
      raw.selectedPalettes && typeof raw.selectedPalettes === 'object'
        ? raw.selectedPalettes
        : {},
    fighterMastery:
      raw.fighterMastery && typeof raw.fighterMastery === 'object' ? raw.fighterMastery : {},
  };
}

export function saveBrawlSelection(updates: {
  selectedFighterId?: BrawlFighterId;
  selectedStageId?: BrawlStageId;
  selectedMode?: BrawlMatchMode;
  selectedDifficulty?: BrawlBotDifficulty;
  selectedStocks?: number;
  itemsEnabled?: boolean;
  hazardsEnabled?: boolean;
  mutators?: BrawlMutators;
  touchConfig?: BrawlTouchConfig;
  selectedPalettes?: Partial<Record<BrawlFighterId, string>>;
}): StoredBrawlProgress {
  const cur = loadBrawlProgress();
  const next: StoredBrawlProgress = {
    ...cur,
    selectedFighterId: updates.selectedFighterId ?? cur.selectedFighterId,
    selectedStageId: updates.selectedStageId ?? cur.selectedStageId,
    selectedMode: updates.selectedMode ?? cur.selectedMode,
    selectedDifficulty: updates.selectedDifficulty ?? cur.selectedDifficulty,
    selectedStocks: updates.selectedStocks ?? cur.selectedStocks,
    itemsEnabled: updates.itemsEnabled ?? cur.itemsEnabled,
    hazardsEnabled: updates.hazardsEnabled ?? cur.hazardsEnabled,
    mutators: updates.mutators ?? cur.mutators,
    touchConfig: updates.touchConfig ?? cur.touchConfig,
    selectedPalettes: updates.selectedPalettes ?? cur.selectedPalettes,
  };
  safeWriteJson(BRAWL_PROGRESS_KEY, next);
  return next;
}

export function recordBrawlMatchResult(params: {
  fighterId: BrawlFighterId;
  won: boolean;
  kos: number;
  damageDealt: number;
  difficulty: BrawlBotDifficulty;
  arcadeCleared?: boolean;
  arcadeTotalSec?: number;
  survivalWaveReached?: number;
}): StoredBrawlProgress {
  const cur = loadBrawlProgress();
  const nextAceStreak =
    params.difficulty === 'ace'
      ? params.won
        ? cur.currentAceStreak + 1
        : 0
      : cur.currentAceStreak;

  const prevMastery = cur.fighterMastery[params.fighterId] ?? {
    wins: 0,
    kos: 0,
    damage: 0,
    matches: 0,
  };

  let nextArcadeBest = cur.arcadeBestTimeSec;
  if (params.arcadeCleared && typeof params.arcadeTotalSec === 'number' && params.arcadeTotalSec > 0) {
    nextArcadeBest =
      cur.arcadeBestTimeSec === null
        ? params.arcadeTotalSec
        : Math.min(cur.arcadeBestTimeSec, params.arcadeTotalSec);
  }

  const next: StoredBrawlProgress = {
    ...cur,
    matchesPlayed: cur.matchesPlayed + 1,
    wins: cur.wins + (params.won ? 1 : 0),
    totalKos: cur.totalKos + params.kos,
    highestDamageMatch: Math.max(cur.highestDamageMatch, params.damageDealt),
    currentAceStreak: nextAceStreak,
    bestAceStreak: Math.max(cur.bestAceStreak, nextAceStreak),
    arcadeClears: cur.arcadeClears + (params.arcadeCleared ? 1 : 0),
    arcadeBestTimeSec: nextArcadeBest,
    bestSurvivalWave: Math.max(cur.bestSurvivalWave, params.survivalWaveReached ?? 0),
    fighterMastery: {
      ...cur.fighterMastery,
      [params.fighterId]: {
        wins: prevMastery.wins + (params.won ? 1 : 0),
        kos: prevMastery.kos + params.kos,
        damage: prevMastery.damage + params.damageDealt,
        matches: prevMastery.matches + 1,
      },
    },
  };
  safeWriteJson(BRAWL_PROGRESS_KEY, next);
  return next;
}

const STRIKER_PROGRESS_KEY = 'squareeight_striker_v1';

export function loadStrikerProgress(): StoredStrikerProgress {
  const raw = safeReadJson<Partial<StoredStrikerProgress>>(STRIKER_PROGRESS_KEY, {});
  return {
    selectedMode:
      raw.selectedMode === 'freekick' ||
      raw.selectedMode === 'blitz' ||
      raw.selectedMode === 'pass-and-play'
        ? raw.selectedMode
        : 'duel',
    selectedDifficulty:
      raw.selectedDifficulty === 'amateur' ||
      raw.selectedDifficulty === 'pro' ||
      raw.selectedDifficulty === 'world-class'
        ? raw.selectedDifficulty
        : 'club',
    selectedTheme:
      raw.selectedTheme === 'golden-hour' ||
      raw.selectedTheme === 'daylight-cup' ||
      raw.selectedTheme === 'aurora-night' ||
      raw.selectedTheme === 'midnight-violet' ||
      raw.selectedTheme === 'winter-frost'
        ? raw.selectedTheme
        : 'night-floodlights',
    selectedBallId:
      raw.selectedBallId === 'hyper-emerald' ||
      raw.selectedBallId === 'solar-pro' ||
      raw.selectedBallId === 'obsidian-gold' ||
      raw.selectedBallId === 'imperial-ruby' ||
      raw.selectedBallId === 'arctic-glacier' ||
      raw.selectedBallId === 'neon-prism' ||
      raw.selectedBallId === 'gold-trophy' ||
      raw.selectedBallId === 'emerald-viper'
        ? raw.selectedBallId
        : 'classic-telstar',
    matchesPlayed: typeof raw.matchesPlayed === 'number' ? raw.matchesPlayed : 0,
    duelWins: typeof raw.duelWins === 'number' ? raw.duelWins : 0,
    goalsScored: typeof raw.goalsScored === 'number' ? raw.goalsScored : 0,
    topBinsScored: typeof raw.topBinsScored === 'number' ? raw.topBinsScored : 0,
    savesMade: typeof raw.savesMade === 'number' ? raw.savesMade : 0,
    bestFreeKickScore: typeof raw.bestFreeKickScore === 'number' ? raw.bestFreeKickScore : 0,
    bestBlitzGoals: typeof raw.bestBlitzGoals === 'number' ? raw.bestBlitzGoals : 0,
    bestShotSpeedKmh: typeof raw.bestShotSpeedKmh === 'number' ? raw.bestShotSpeedKmh : 0,
    bestStreak: typeof raw.bestStreak === 'number' ? raw.bestStreak : 0,
  };
}

export function saveStrikerSelection(updates: {
  selectedMode?: StrikerMode;
  selectedDifficulty?: StrikerDifficulty;
  selectedTheme?: StrikerStadiumTheme;
  selectedBallId?: StrikerBallId;
}): StoredStrikerProgress {
  const cur = loadStrikerProgress();
  const next: StoredStrikerProgress = {
    ...cur,
    selectedMode: updates.selectedMode ?? cur.selectedMode,
    selectedDifficulty: updates.selectedDifficulty ?? cur.selectedDifficulty,
    selectedTheme: updates.selectedTheme ?? cur.selectedTheme,
    selectedBallId: updates.selectedBallId ?? cur.selectedBallId,
  };
  safeWriteJson(STRIKER_PROGRESS_KEY, next);
  return next;
}

export function recordStrikerMatchResult(params: {
  mode: StrikerMode;
  wonDuel: boolean;
  goalsScored: number;
  topBinsCount: number;
  savesMade: number;
  freeKickPoints: number;
  bestShotSpeedKmh: number;
  bestStreak: number;
}): StoredStrikerProgress {
  const cur = loadStrikerProgress();
  const next: StoredStrikerProgress = {
    ...cur,
    matchesPlayed: cur.matchesPlayed + 1,
    duelWins: cur.duelWins + (params.wonDuel ? 1 : 0),
    goalsScored: cur.goalsScored + params.goalsScored,
    topBinsScored: cur.topBinsScored + params.topBinsCount,
    savesMade: cur.savesMade + params.savesMade,
    bestFreeKickScore:
      params.mode === 'freekick'
        ? Math.max(cur.bestFreeKickScore, params.freeKickPoints)
        : cur.bestFreeKickScore,
    bestBlitzGoals:
      params.mode === 'blitz'
        ? Math.max(cur.bestBlitzGoals, params.goalsScored)
        : cur.bestBlitzGoals,
    bestShotSpeedKmh: Math.max(cur.bestShotSpeedKmh, params.bestShotSpeedKmh),
    bestStreak: Math.max(cur.bestStreak, params.bestStreak),
  };
  safeWriteJson(STRIKER_PROGRESS_KEY, next);
  return next;
}

const REFEREE_PROGRESS_KEY = 'squareeight_referee_v1';

export function loadRefereeProgress(): StoredRefereeProgress {
  const raw = safeReadJson<Partial<StoredRefereeProgress>>(REFEREE_PROGRESS_KEY, {});
  return {
    selectedMode:
      raw.selectedMode === 'derby' ||
      raw.selectedMode === 'cup-final' ||
      raw.selectedMode === 'var-gauntlet'
        ? raw.selectedMode
        : 'standard',
    selectedDifficulty:
      raw.selectedDifficulty === 'rookie' ||
      raw.selectedDifficulty === 'champions' ||
      raw.selectedDifficulty === 'world-final'
        ? raw.selectedDifficulty
        : 'league',
    selectedKitId:
      raw.selectedKitId === 'obsidian-pro' ||
      raw.selectedKitId === 'sky-official' ||
      raw.selectedKitId === 'crimson-elite' ||
      raw.selectedKitId === 'emerald-gold' ||
      raw.selectedKitId === 'violet-var' ||
      raw.selectedKitId === 'frost-silver'
        ? raw.selectedKitId
        : 'fifa-yellow',
    matchesOfficiated: typeof raw.matchesOfficiated === 'number' ? raw.matchesOfficiated : 0,
    perfectGradeMatches: typeof raw.perfectGradeMatches === 'number' ? raw.perfectGradeMatches : 0,
    totalDecisions: typeof raw.totalDecisions === 'number' ? raw.totalDecisions : 0,
    correctDecisions: typeof raw.correctDecisions === 'number' ? raw.correctDecisions : 0,
    varOverturns: typeof raw.varOverturns === 'number' ? raw.varOverturns : 0,
    yellowsIssued: typeof raw.yellowsIssued === 'number' ? raw.yellowsIssued : 0,
    redsIssued: typeof raw.redsIssued === 'number' ? raw.redsIssued : 0,
    penaltiesCalled: typeof raw.penaltiesCalled === 'number' ? raw.penaltiesCalled : 0,
    bestAccuracyPct: typeof raw.bestAccuracyPct === 'number' ? raw.bestAccuracyPct : 0,
    xpPoints: typeof raw.xpPoints === 'number' ? raw.xpPoints : 0,
  };
}

export function saveRefereeSelection(updates: {
  selectedMode?: RefereeMode;
  selectedDifficulty?: RefereeDifficulty;
  selectedKitId?: RefereeKitId;
}): StoredRefereeProgress {
  const cur = loadRefereeProgress();
  const next: StoredRefereeProgress = {
    ...cur,
    selectedMode: updates.selectedMode ?? cur.selectedMode,
    selectedDifficulty: updates.selectedDifficulty ?? cur.selectedDifficulty,
    selectedKitId: updates.selectedKitId ?? cur.selectedKitId ?? 'fifa-yellow',
  };
  safeWriteJson(REFEREE_PROGRESS_KEY, next);
  return next;
}

export function recordRefereeMatchResult(summary: RefereeMatchSummary): StoredRefereeProgress {
  const cur = loadRefereeProgress();
  const next: StoredRefereeProgress = {
    ...cur,
    matchesOfficiated: cur.matchesOfficiated + 1,
    perfectGradeMatches:
      cur.perfectGradeMatches + (summary.grade === 'S+' || summary.grade === 'A' ? 1 : 0),
    totalDecisions: cur.totalDecisions + summary.decisionsTotal,
    correctDecisions: cur.correctDecisions + summary.decisionsCorrect,
    varOverturns: cur.varOverturns + summary.varOverturns,
    yellowsIssued: cur.yellowsIssued + summary.yellowsIssued,
    redsIssued: cur.redsIssued + summary.redsIssued,
    penaltiesCalled: cur.penaltiesCalled + summary.penaltiesAwarded,
    bestAccuracyPct: Math.max(cur.bestAccuracyPct, summary.accuracyPct),
    xpPoints: cur.xpPoints + summary.xpEarned,
  };
  safeWriteJson(REFEREE_PROGRESS_KEY, next);
  return next;
}

const SKETCH_PROGRESS_KEY = 'squareeight_sketch_v1';

export function loadSketchProgress(): SketchProgressStats {
  const raw = safeReadJson<Partial<SketchProgressStats>>(SKETCH_PROGRESS_KEY, {});
  return {
    gamesPlayed: typeof raw.gamesPlayed === 'number' ? raw.gamesPlayed : 0,
    wins: typeof raw.wins === 'number' ? raw.wins : 0,
    wordsGuessed: typeof raw.wordsGuessed === 'number' ? raw.wordsGuessed : 0,
    wordsDrawn: typeof raw.wordsDrawn === 'number' ? raw.wordsDrawn : 0,
    bestScore: typeof raw.bestScore === 'number' ? raw.bestScore : 0,
    soloSketchesSaved: typeof raw.soloSketchesSaved === 'number' ? raw.soloSketchesSaved : 0,
  };
}

export function recordSketchProgress(updates: {
  addGamesPlayed?: number;
  addWins?: number;
  addWordsGuessed?: number;
  addWordsDrawn?: number;
  score?: number;
  addSoloSketches?: number;
}): SketchProgressStats {
  const cur = loadSketchProgress();
  const next: SketchProgressStats = {
    gamesPlayed: cur.gamesPlayed + (updates.addGamesPlayed ?? 0),
    wins: cur.wins + (updates.addWins ?? 0),
    wordsGuessed: cur.wordsGuessed + (updates.addWordsGuessed ?? 0),
    wordsDrawn: cur.wordsDrawn + (updates.addWordsDrawn ?? 0),
    bestScore: Math.max(cur.bestScore, updates.score ?? 0),
    soloSketchesSaved: cur.soloSketchesSaved + (updates.addSoloSketches ?? 0),
  };
  safeWriteJson(SKETCH_PROGRESS_KEY, next);
  return next;
}

const HOOKSHOT_PROGRESS_KEY = 'squareeight_hookshot_v1';

export function loadHookshotProgress(): HookshotProgressStats {
  const raw = safeReadJson<Partial<HookshotProgressStats>>(HOOKSHOT_PROGRESS_KEY, {});
  const deliveries = typeof raw.deliveriesCompleted === 'number' ? raw.deliveriesCompleted : 0;
  const parcels = typeof raw.totalParcels === 'number' ? raw.totalParcels : 0;
  const ownedOutfits: HookshotOutfitId[] = Array.isArray(raw.ownedOutfits)
    ? [...new Set(['emerald-courier' as HookshotOutfitId, ...(raw.ownedOutfits as HookshotOutfitId[])])]
    : ['emerald-courier'];
  const ownedWebs: HookshotWebSkinId[] = Array.isArray(raw.ownedWebs)
    ? [...new Set(['hemp-braid' as HookshotWebSkinId, ...(raw.ownedWebs as HookshotWebSkinId[])])]
    : ['hemp-braid'];
  const defaultCoins = deliveries > 0 ? deliveries * 25 + parcels * 15 : 50;
  const rawRecords = raw.records && typeof raw.records === 'object' ? raw.records : {};
  const normalizedRecords: HookshotProgressStats['records'] = {};
  for (const [k, rec] of Object.entries(rawRecords)) {
    if (rec && typeof rec === 'object') {
      const m = (rec as { bestMedal?: string }).bestMedal;
      normalizedRecords[k] = {
        ...rec,
        bestMedal: m === 'author' ? 'diamond' : rec.bestMedal,
      };
    }
  }
  return {
    deliveriesCompleted: deliveries,
    totalAttempts: typeof raw.totalAttempts === 'number' ? raw.totalAttempts : 0,
    totalParcels: parcels,
    bestSpeedKmh: typeof raw.bestSpeedKmh === 'number' ? raw.bestSpeedKmh : 0,
    coins:
      typeof raw.coins === 'number' && Number.isFinite(raw.coins)
        ? Math.max(0, Math.floor(raw.coins))
        : defaultCoins,
    selectedDistrictId: raw.selectedDistrictId ?? 'dawn-terraces',
    selectedOutfitId: raw.selectedOutfitId ?? 'emerald-courier',
    selectedWebId: raw.selectedWebId ?? 'hemp-braid',
    ownedOutfits,
    ownedWebs,
    records: normalizedRecords,
  };
}

export function saveHookshotSelection(updates: {
  selectedDistrictId?: HookshotDistrictId;
  selectedOutfitId?: HookshotOutfitId;
  selectedWebId?: HookshotWebSkinId;
}): HookshotProgressStats {
  const cur = loadHookshotProgress();
  const next: HookshotProgressStats = {
    ...cur,
    selectedDistrictId: updates.selectedDistrictId ?? cur.selectedDistrictId,
    selectedOutfitId: updates.selectedOutfitId ?? cur.selectedOutfitId,
    selectedWebId: updates.selectedWebId ?? cur.selectedWebId,
  };
  safeWriteJson(HOOKSHOT_PROGRESS_KEY, next);
  return next;
}

const HOOKSHOT_CUSTOM_LEVELS_KEY = 'squareeight_hookshot_custom_levels_v1';
const VALID_PALETTE_IDS = new Set<HookshotPaletteId>(
  HOOKSHOT_PALETTE_OPTIONS.map((p) => p.id)
);
const VALID_STYLES = new Set(['terracotta', 'sandstone', 'slate', 'steel', 'bridge']);
const VALID_ANCHOR_KINDS = new Set(['bell', 'crane', 'lantern', 'ring']);
const VALID_DIFFICULTIES = new Set(['Easy', 'Medium', 'Hard', 'Expert']);

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, Math.round(v * 100) / 100));
}

export function sanitizeCustomHookshotLevel(raw: unknown): HookshotLevelDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const rawId = typeof r.id === 'string' ? r.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
  const id = rawId.length >= 2 ? rawId.slice(0, 64) : `custom-${Date.now()}`;
  const name =
    typeof r.name === 'string' && r.name.trim().length > 0
      ? r.name.trim().slice(0, 48)
      : 'Untitled Rooftop';
  const subtitle =
    typeof r.subtitle === 'string' && r.subtitle.trim().length > 0
      ? r.subtitle.trim().slice(0, 120)
      : 'Custom community rooftop course';
  const difficulty = VALID_DIFFICULTIES.has(String(r.difficulty))
    ? (r.difficulty as HookshotLevelDef['difficulty'])
    : 'Medium';
  const paletteId = VALID_PALETTE_IDS.has(String(r.paletteId) as HookshotPaletteId)
    ? (r.paletteId as HookshotPaletteId)
    : 'dawn';
  const palette = getHookshotPalette(paletteId);
  const worldWidth = clampNum(r.worldWidth, 2400, 15000, 4200);
  const deathY = clampNum(r.deathY, 760, 1300, 980);
  const isSpeedrun = Boolean(r.isSpeedrun);

  const rawSpawn = (r.spawn && typeof r.spawn === 'object' ? r.spawn : {}) as Record<string, unknown>;
  const spawn = {
    x: clampNum(rawSpawn.x, 40, worldWidth - 200, 130),
    y: clampNum(rawSpawn.y, 120, 720, 400),
  };

  const rawGoal = (r.goal && typeof r.goal === 'object' ? r.goal : {}) as Record<string, unknown>;
  const goal = {
    x: clampNum(rawGoal.x, 320, worldWidth - 110, worldWidth - 240),
    y: clampNum(rawGoal.y, 80, 660, 300),
    w: clampNum(rawGoal.w, 60, 180, 96),
    h: clampNum(rawGoal.h, 80, 220, 120),
  };

  const rawMedals = (r.medals && typeof r.medals === 'object' ? r.medals : {}) as Record<string, unknown>;
  const minRealistic = Math.max(3.5, Math.round((worldWidth / 560) * 10) / 10);
  const diamond = clampNum(rawMedals.diamond, minRealistic, 310, Math.max(minRealistic, 7.9));
  const platinum = Math.max(
    diamond + 0.5,
    clampNum(rawMedals.platinum, diamond + 0.5, 315, Math.round(diamond * 1.17 * 10) / 10)
  );
  const gold = Math.max(
    platinum + 0.5,
    clampNum(rawMedals.gold, platinum + 0.5, 320, Math.round(diamond * 1.4 * 10) / 10)
  );
  const silver = Math.max(gold + 1, clampNum(rawMedals.silver, gold + 1, 360, gold + 5));
  const bronze = Math.max(silver + 1, clampNum(rawMedals.bronze, silver + 1, 420, silver + 8));

  const platforms: HookshotPlatform[] = Array.isArray(r.platforms)
    ? r.platforms
        .slice(0, 120)
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p) => {
          const style = VALID_STYLES.has(String(p.style))
            ? (p.style as HookshotPlatform['style'])
            : 'terracotta';
          const out: HookshotPlatform = {
            x: clampNum(p.x, 0, worldWidth - 40, 0),
            y: clampNum(p.y, 100, 820, 460),
            w: clampNum(p.w, 40, 2000, 240),
            h: clampNum(p.h, 24, 600, 320),
            style,
          };
          if (p.awning) {
            out.awning = true;
            out.bounceVelocity = clampNum(p.bounceVelocity, -1100, -450, -780);
          }
          if (p.crumble) out.crumble = true;
          return out;
        })
    : [];

  if (platforms.length === 0) {
    platforms.push(
      { x: 0, y: 460, w: 420, h: 360, style: 'terracotta' },
      { x: worldWidth - 480, y: 420, w: 480, h: 360, style: 'terracotta' }
    );
  }

  const anchors: HookshotAnchor[] = Array.isArray(r.anchors)
    ? r.anchors
        .slice(0, 120)
        .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
        .map((a) => ({
          x: clampNum(a.x, 60, worldWidth - 60, 500),
          y: clampNum(a.y, 50, 620, 180),
          radius: clampNum(a.radius, 180, 460, 290),
          kind: VALID_ANCHOR_KINDS.has(String(a.kind))
            ? (a.kind as HookshotAnchor['kind'])
            : 'bell',
        }))
    : [];

  const updrafts: HookshotUpdraft[] = Array.isArray(r.updrafts)
    ? r.updrafts
        .slice(0, 60)
        .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === 'object'))
        .map((u) => ({
          x: clampNum(u.x, 40, worldWidth - 60, 600),
          y: clampNum(u.y, 60, 650, 200),
          w: clampNum(u.w, 40, 320, 96),
          h: clampNum(u.h, 80, 600, 300),
          force: clampNum(u.force, 500, 2600, 1450),
        }))
    : [];

  const parcels: HookshotParcel[] = Array.isArray(r.parcels)
    ? r.parcels
        .slice(0, 20)
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p, idx) => ({
          id: typeof p.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 24) : `cp-${idx + 1}`,
          x: clampNum(p.x, 40, worldWidth - 40, 400),
          y: clampNum(p.y, 60, 720, 220),
        }))
    : [];

  const hazards: HookshotHazard[] = Array.isArray(r.hazards)
    ? r.hazards
        .slice(0, 80)
        .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
        .map((h) => ({
          x: clampNum(h.x, 40, worldWidth - 40, 700),
          y: clampNum(h.y, 60, 760, 320),
          w: clampNum(h.w, 20, 260, 34),
          h: clampNum(h.h, 24, 320, 110),
          kind: h.kind === 'steam' ? 'steam' : 'barrier',
          phase: typeof h.phase === 'number' && Number.isFinite(h.phase) ? h.phase : undefined,
          period: typeof h.period === 'number' && Number.isFinite(h.period) ? clampNum(h.period, 1, 8, 2.8) : undefined,
        }))
    : [];

  return {
    id,
    order: clampNum(r.order, 1, 999, 11),
    name,
    subtitle,
    difficulty,
    isSpeedrun,
    isCustom: true,
    paletteId,
    palette,
    spawn,
    goal,
    deathY,
    worldWidth,
    medals: { bronze, silver, gold, platinum, diamond },
    tip: typeof r.tip === 'string' && r.tip.trim() ? r.tip.trim().slice(0, 120) : undefined,
    platforms,
    anchors,
    updrafts,
    parcels,
    hazards,
  };
}

export function loadHookshotCustomLevels(): HookshotLevelDef[] {
  const raw = safeReadJson<unknown[]>(HOOKSHOT_CUSTOM_LEVELS_KEY, []);
  if (!Array.isArray(raw)) return [];
  const list: HookshotLevelDef[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const clean = sanitizeCustomHookshotLevel(item);
    if (clean && !seen.has(clean.id)) {
      seen.add(clean.id);
      list.push(clean);
    }
  }
  return list;
}

export function saveHookshotCustomLevel(level: HookshotLevelDef): HookshotLevelDef[] {
  const existing = loadHookshotCustomLevels();
  const clean = sanitizeCustomHookshotLevel({
    ...level,
    isCustom: true,
  });
  if (!clean) return existing;
  const idx = existing.findIndex((l) => l.id === clean.id);
  const next =
    idx >= 0
      ? existing.map((l, i) => (i === idx ? clean : l))
      : [...existing, { ...clean, order: existing.length + 11 }];
  safeWriteJson(HOOKSHOT_CUSTOM_LEVELS_KEY, next);
  return next;
}

export function deleteHookshotCustomLevel(id: string): HookshotLevelDef[] {
  const existing = loadHookshotCustomLevels();
  const next = existing.filter((l) => l.id !== id);
  safeWriteJson(HOOKSHOT_CUSTOM_LEVELS_KEY, next);
  return next;
}

export function createStarterCustomHookshotLevel(
  template?: HookshotLevelDef,
  existingCount = 0
): HookshotLevelDef {
  const id = `custom-${Date.now().toString(36)}`;
  if (template) {
    return {
      ...template,
      id,
      order: 11 + existingCount,
      name: `${template.name} Remix`,
      subtitle: 'Custom speedrun remix created in the Level Editor',
      isCustom: true,
      paletteId: template.paletteId ?? 'dawn',
      platforms: template.platforms.map((p) => ({ ...p })),
      anchors: template.anchors.map((a) => ({ ...a })),
      updrafts: (template.updrafts ?? []).map((u) => ({ ...u })),
      parcels: template.parcels.map((p) => ({ ...p })),
      hazards: (template.hazards ?? []).map((h) => ({ ...h })),
    };
  }
  return {
    id,
    order: 11 + existingCount,
    name: `Custom Sprint ${existingCount + 1}`,
    subtitle: 'Hand-built rooftop course — swing, bounce, and race the clock',
    difficulty: 'Medium',
    isSpeedrun: true,
    isCustom: true,
    paletteId: 'dawn',
    palette: getHookshotPalette('dawn'),
    spawn: { x: 130, y: 400 },
    goal: { x: 3260, y: 290, w: 96, h: 120 },
    deathY: 980,
    worldWidth: 3600,
    medals: { bronze: 21, silver: 15, gold: 10.8, platinum: 9.2, diamond: 7.9 },
    tip: 'Custom track: chain anchors without touching rooftops for max speed',
    platforms: [
      { x: 0, y: 460, w: 460, h: 360, style: 'terracotta' },
      { x: 1020, y: 430, w: 220, h: 340, style: 'sandstone', awning: true, bounceVelocity: -760 },
      { x: 1900, y: 450, w: 280, h: 340, style: 'terracotta' },
      { x: 3080, y: 410, w: 520, h: 380, style: 'terracotta' },
    ],
    anchors: [
      { x: 640, y: 185, radius: 295, kind: 'bell' },
      { x: 930, y: 165, radius: 290, kind: 'ring' },
      { x: 1520, y: 160, radius: 300, kind: 'crane' },
      { x: 2440, y: 165, radius: 305, kind: 'bell' },
      { x: 2840, y: 155, radius: 295, kind: 'lantern' },
    ],
    updrafts: [{ x: 1350, y: 180, w: 96, h: 320, force: 1450 }],
    parcels: [
      { id: 'cp-1', x: 785, y: 235 },
      { id: 'cp-2', x: 1720, y: 200 },
      { id: 'cp-3', x: 2650, y: 210 },
    ],
    hazards: [{ x: 2260, y: 250, w: 30, h: 110, kind: 'barrier' }],
  };
}

export function purchaseHookshotOutfit(
  outfitId: HookshotOutfitId,
  priceCoins: number
): { ok: boolean; progress: HookshotProgressStats } {
  const cur = loadHookshotProgress();
  if (cur.ownedOutfits.includes(outfitId)) {
    const next: HookshotProgressStats = { ...cur, selectedOutfitId: outfitId };
    safeWriteJson(HOOKSHOT_PROGRESS_KEY, next);
    return { ok: true, progress: next };
  }
  if (cur.coins < priceCoins) {
    return { ok: false, progress: cur };
  }
  const next: HookshotProgressStats = {
    ...cur,
    coins: Math.max(0, cur.coins - priceCoins),
    ownedOutfits: [...cur.ownedOutfits, outfitId],
    selectedOutfitId: outfitId,
  };
  safeWriteJson(HOOKSHOT_PROGRESS_KEY, next);
  return { ok: true, progress: next };
}

export function purchaseHookshotWeb(
  webId: HookshotWebSkinId,
  priceCoins: number
): { ok: boolean; progress: HookshotProgressStats } {
  const cur = loadHookshotProgress();
  if (cur.ownedWebs.includes(webId)) {
    const next: HookshotProgressStats = { ...cur, selectedWebId: webId };
    safeWriteJson(HOOKSHOT_PROGRESS_KEY, next);
    return { ok: true, progress: next };
  }
  if (cur.coins < priceCoins) {
    return { ok: false, progress: cur };
  }
  const next: HookshotProgressStats = {
    ...cur,
    coins: Math.max(0, cur.coins - priceCoins),
    ownedWebs: [...cur.ownedWebs, webId],
    selectedWebId: webId,
  };
  safeWriteJson(HOOKSHOT_PROGRESS_KEY, next);
  return { ok: true, progress: next };
}

export function incrementHookshotAttempts(): void {
  const cur = loadHookshotProgress();
  safeWriteJson(HOOKSHOT_PROGRESS_KEY, {
    ...cur,
    totalAttempts: cur.totalAttempts + 1,
  });
}

export function recordHookshotRun(result: HookshotRunResult): HookshotProgressStats {
  const cur = loadHookshotProgress();
  const prevRec = cur.records[result.districtId];
  const isFaster = !prevRec || result.timeSec < prevRec.bestTimeSec;
  const bestMedal =
    prevRec && getHookshotMedalRank(prevRec.bestMedal) > getHookshotMedalRank(result.medal)
      ? prevRec.bestMedal
      : result.medal;

  const next: HookshotProgressStats = {
    ...cur,
    deliveriesCompleted: cur.deliveriesCompleted + 1,
    totalAttempts: cur.totalAttempts + 1,
    totalParcels: cur.totalParcels + result.parcelsCollected,
    bestSpeedKmh: Math.max(cur.bestSpeedKmh, result.peakSpeedKmh),
    coins: cur.coins + Math.max(0, Math.floor(result.coinsEarned)),
    records: {
      ...cur.records,
      [result.districtId]: {
        bestTimeSec: isFaster ? result.timeSec : prevRec.bestTimeSec,
        bestMedal,
        bestParcels: Math.max(prevRec?.bestParcels ?? 0, result.parcelsCollected),
        runsCompleted: (prevRec?.runsCompleted ?? 0) + 1,
        ghost: isFaster ? result.ghost.slice(0, 1800) : prevRec?.ghost,
      },
    },
  };
  safeWriteJson(HOOKSHOT_PROGRESS_KEY, next);
  return next;
}

const AUTOBAHN_PROGRESS_KEY = 'squareeight_autobahn_v1';

export function loadAutobahnProgress(): AutobahnProgressStats {
  const raw = safeReadJson<Partial<AutobahnProgressStats>>(AUTOBAHN_PROGRESS_KEY, {});
  const owned =
    Array.isArray(raw.ownedCars) && raw.ownedCars.length > 0
      ? (raw.ownedCars as AutobahnCarId[])
      : (['kompakt'] as AutobahnCarId[]);
  if (!owned.includes('kompakt')) owned.unshift('kompakt');
  const selected = owned.includes(raw.selectedCarId as AutobahnCarId)
    ? (raw.selectedCarId as AutobahnCarId)
    : 'kompakt';

  return {
    cashEur: typeof raw.cashEur === 'number' && Number.isFinite(raw.cashEur) ? Math.max(0, raw.cashEur) : 1200,
    ownedCars: owned,
    selectedCarId: selected,
    shiftingMode: raw.shiftingMode === 'manual' ? 'manual' : 'auto',
    timeOfDay: raw.timeOfDay ?? 'golden',
    radioStation: raw.radioStation ?? 'berlin-house',
    trafficDensity:
      typeof raw.trafficDensity === 'number' && Number.isFinite(raw.trafficDensity)
        ? Math.max(0, Math.min(100, Math.round(raw.trafficDensity)))
        : 90,
    mobileControls:
      raw.mobileControls === 'on' || raw.mobileControls === 'off' ? raw.mobileControls : 'auto',
    mobileSteerStyle: raw.mobileSteerStyle === 'buttons' ? 'buttons' : 'slider',
    graphicsQuality:
      raw.graphicsQuality === 'low' ||
      raw.graphicsQuality === 'medium' ||
      raw.graphicsQuality === 'high'
        ? raw.graphicsQuality
        : 'auto',
    questsCompleted: typeof raw.questsCompleted === 'number' ? raw.questsCompleted : 0,
    totalDistanceKm: typeof raw.totalDistanceKm === 'number' ? raw.totalDistanceKm : 0,
    bestSpeedKmh: typeof raw.bestSpeedKmh === 'number' ? raw.bestSpeedKmh : 0,
    emergencyYields: typeof raw.emergencyYields === 'number' ? raw.emergencyYields : 0,
    cleanOvertakes: typeof raw.cleanOvertakes === 'number' ? raw.cleanOvertakes : 0,
  };
}

export function saveAutobahnProgress(updates: {
  addCashEur?: number;
  unlockCarId?: AutobahnCarId;
  selectedCarId?: AutobahnCarId;
  shiftingMode?: AutobahnShiftingMode;
  timeOfDay?: AutobahnTimeOfDay;
  radioStation?: AutobahnRadioStationId;
  trafficDensity?: number;
  mobileControls?: AutobahnMobileControlsMode;
  mobileSteerStyle?: AutobahnMobileSteerStyle;
  graphicsQuality?: AutobahnGraphicsQuality;
  addQuestsCompleted?: number;
  addDistanceKm?: number;
  bestSpeedKmh?: number;
  addEmergencyYields?: number;
  addCleanOvertakes?: number;
}): AutobahnProgressStats {
  const cur = loadAutobahnProgress();
  const ownedCars =
    updates.unlockCarId && !cur.ownedCars.includes(updates.unlockCarId)
      ? [...cur.ownedCars, updates.unlockCarId]
      : cur.ownedCars;

  const next: AutobahnProgressStats = {
    cashEur: Math.max(0, cur.cashEur + (updates.addCashEur ?? 0)),
    ownedCars,
    selectedCarId: updates.selectedCarId && ownedCars.includes(updates.selectedCarId)
      ? updates.selectedCarId
      : cur.selectedCarId,
    shiftingMode: updates.shiftingMode ?? cur.shiftingMode,
    timeOfDay: updates.timeOfDay ?? cur.timeOfDay,
    radioStation: updates.radioStation ?? cur.radioStation,
    trafficDensity:
      typeof updates.trafficDensity === 'number' && Number.isFinite(updates.trafficDensity)
        ? Math.max(0, Math.min(100, Math.round(updates.trafficDensity)))
        : cur.trafficDensity,
    mobileControls: updates.mobileControls ?? cur.mobileControls,
    mobileSteerStyle: updates.mobileSteerStyle ?? cur.mobileSteerStyle,
    graphicsQuality: updates.graphicsQuality ?? cur.graphicsQuality,
    questsCompleted: cur.questsCompleted + (updates.addQuestsCompleted ?? 0),
    totalDistanceKm: Number((cur.totalDistanceKm + (updates.addDistanceKm ?? 0)).toFixed(2)),
    bestSpeedKmh: Math.max(cur.bestSpeedKmh, updates.bestSpeedKmh ?? 0),
    emergencyYields: cur.emergencyYields + (updates.addEmergencyYields ?? 0),
    cleanOvertakes: cur.cleanOvertakes + (updates.addCleanOvertakes ?? 0),
  };
  safeWriteJson(AUTOBAHN_PROGRESS_KEY, next);
  return next;
}

const BATCAVE_PROGRESS_KEY = 'squareeight_batcave_v1';

export function loadBatCaveProgress(): BatCaveProgressStats {
  const raw = safeReadJson<Partial<BatCaveProgressStats>>(BATCAVE_PROGRESS_KEY, {});
  return {
    bestScore: typeof raw.bestScore === 'number' && Number.isFinite(raw.bestScore) ? raw.bestScore : 0,
    bestSpeedMultiplier:
      typeof raw.bestSpeedMultiplier === 'number' && Number.isFinite(raw.bestSpeedMultiplier)
        ? Math.max(1, raw.bestSpeedMultiplier)
        : 1,
    runsPlayed: typeof raw.runsPlayed === 'number' && Number.isFinite(raw.runsPlayed) ? raw.runsPlayed : 0,
    totalPoints: typeof raw.totalPoints === 'number' && Number.isFinite(raw.totalPoints) ? raw.totalPoints : 0,
    totalOrbsCollected:
      typeof raw.totalOrbsCollected === 'number' && Number.isFinite(raw.totalOrbsCollected)
        ? raw.totalOrbsCollected
        : 0,
  };
}

export function recordBatCaveRun(params: {
  score: number;
  speedMultiplier: number;
  orbsCollected: number;
}): { progress: BatCaveProgressStats; isNewBest: boolean } {
  const cur = loadBatCaveProgress();
  const isNewBest = params.score > cur.bestScore;
  const next: BatCaveProgressStats = {
    bestScore: Math.max(cur.bestScore, params.score),
    bestSpeedMultiplier: Math.max(cur.bestSpeedMultiplier, params.speedMultiplier),
    runsPlayed: cur.runsPlayed + 1,
    totalPoints: cur.totalPoints + Math.max(0, params.score),
    totalOrbsCollected: cur.totalOrbsCollected + Math.max(0, params.orbsCollected),
  };
  safeWriteJson(BATCAVE_PROGRESS_KEY, next);
  return { progress: next, isNewBest };
}

const BLOCKBLAST_PROGRESS_KEY = 'squareeight_blockblast_v1';

export function loadBlockBlastProgress(): BlockBlastProgressStats {
  const raw = safeReadJson<Partial<BlockBlastProgressStats>>(BLOCKBLAST_PROGRESS_KEY, {});
  return {
    bestScore:
      typeof raw.bestScore === 'number' && Number.isFinite(raw.bestScore) ? raw.bestScore : 0,
    bestCombo:
      typeof raw.bestCombo === 'number' && Number.isFinite(raw.bestCombo) ? raw.bestCombo : 0,
    totalLinesCleared:
      typeof raw.totalLinesCleared === 'number' && Number.isFinite(raw.totalLinesCleared)
        ? raw.totalLinesCleared
        : 0,
    runsPlayed:
      typeof raw.runsPlayed === 'number' && Number.isFinite(raw.runsPlayed) ? raw.runsPlayed : 0,
  };
}

export function recordBlockBlastRun(params: {
  score: number;
  bestCombo: number;
  linesCleared: number;
}): { progress: BlockBlastProgressStats; isNewBest: boolean } {
  const cur = loadBlockBlastProgress();
  const isNewBest = params.score > cur.bestScore;
  const next: BlockBlastProgressStats = {
    bestScore: Math.max(cur.bestScore, params.score),
    bestCombo: Math.max(cur.bestCombo, params.bestCombo),
    totalLinesCleared: cur.totalLinesCleared + Math.max(0, params.linesCleared),
    runsPlayed: cur.runsPlayed + 1,
  };
  safeWriteJson(BLOCKBLAST_PROGRESS_KEY, next);
  return { progress: next, isNewBest };
}

const BRICKBLITZ_PROGRESS_KEY = 'squareeight_brickblitz_v1';

export function loadBrickBlitzProgress(): BrickBlitzProgressStats {
  const raw = safeReadJson<Partial<BrickBlitzProgressStats>>(BRICKBLITZ_PROGRESS_KEY, {});
  const maxUnlocked =
    typeof raw.maxUnlockedLevel === 'number' && Number.isFinite(raw.maxUnlockedLevel)
      ? Math.max(1, Math.min(12, Math.floor(raw.maxUnlockedLevel)))
      : 1;
  return {
    bestScore:
      typeof raw.bestScore === 'number' && Number.isFinite(raw.bestScore) ? raw.bestScore : 0,
    maxUnlockedLevel: maxUnlocked,
    totalBricksBroken:
      typeof raw.totalBricksBroken === 'number' && Number.isFinite(raw.totalBricksBroken)
        ? raw.totalBricksBroken
        : 0,
    campaignWins:
      typeof raw.campaignWins === 'number' && Number.isFinite(raw.campaignWins)
        ? raw.campaignWins
        : 0,
    runsPlayed:
      typeof raw.runsPlayed === 'number' && Number.isFinite(raw.runsPlayed) ? raw.runsPlayed : 0,
    bestEndlessLevel:
      typeof raw.bestEndlessLevel === 'number' && Number.isFinite(raw.bestEndlessLevel)
        ? raw.bestEndlessLevel
        : 0,
  };
}

export function saveBrickBlitzMaxUnlocked(level: number): number {
  const cur = loadBrickBlitzProgress();
  const nextLevel = Math.max(cur.maxUnlockedLevel, Math.max(1, Math.min(12, Math.floor(level))));
  if (nextLevel !== cur.maxUnlockedLevel) {
    safeWriteJson(BRICKBLITZ_PROGRESS_KEY, { ...cur, maxUnlockedLevel: nextLevel });
  }
  return nextLevel;
}

export function recordBrickBlitzRun(params: {
  score: number;
  bricksBroken: number;
  levelReached: number;
  wonCampaign: boolean;
  isEndless: boolean;
}): { progress: BrickBlitzProgressStats; isNewBest: boolean } {
  const cur = loadBrickBlitzProgress();
  const isNewBest = params.score > cur.bestScore;
  const next: BrickBlitzProgressStats = {
    bestScore: Math.max(cur.bestScore, params.score),
    maxUnlockedLevel: Math.max(
      cur.maxUnlockedLevel,
      Math.max(1, Math.min(12, Math.floor(params.levelReached)))
    ),
    totalBricksBroken: cur.totalBricksBroken + Math.max(0, params.bricksBroken),
    campaignWins: cur.campaignWins + (params.wonCampaign ? 1 : 0),
    runsPlayed: cur.runsPlayed + 1,
    bestEndlessLevel: params.isEndless
      ? Math.max(cur.bestEndlessLevel, params.levelReached)
      : cur.bestEndlessLevel,
  };
  safeWriteJson(BRICKBLITZ_PROGRESS_KEY, next);
  return { progress: next, isNewBest };
}

const DINORUNNER_PROGRESS_KEY = 'squareeight_dinorunner_v1';

export function loadDinoRunnerProgress(): DinoRunnerProgressStats {
  const raw = safeReadJson<Partial<DinoRunnerProgressStats>>(DINORUNNER_PROGRESS_KEY, {});
  const skin: DinoRunnerSkinId =
    raw.selectedSkin === 'plane' || raw.selectedSkin === 'rocket' ? raw.selectedSkin : 'dino';
  return {
    bestScore:
      typeof raw.bestScore === 'number' && Number.isFinite(raw.bestScore) ? raw.bestScore : 0,
    runsPlayed:
      typeof raw.runsPlayed === 'number' && Number.isFinite(raw.runsPlayed) ? raw.runsPlayed : 0,
    selectedSkin: skin,
    bestPlaneScore:
      typeof raw.bestPlaneScore === 'number' && Number.isFinite(raw.bestPlaneScore)
        ? raw.bestPlaneScore
        : 0,
    bestRocketScore:
      typeof raw.bestRocketScore === 'number' && Number.isFinite(raw.bestRocketScore)
        ? raw.bestRocketScore
        : 0,
    totalDistance:
      typeof raw.totalDistance === 'number' && Number.isFinite(raw.totalDistance)
        ? raw.totalDistance
        : 0,
  };
}

export function saveDinoRunnerSkin(skin: DinoRunnerSkinId): void {
  const cur = loadDinoRunnerProgress();
  safeWriteJson(DINORUNNER_PROGRESS_KEY, { ...cur, selectedSkin: skin });
}

export function recordDinoRunnerRun(params: {
  score: number;
  skin: DinoRunnerSkinId;
  distance: number;
}): { progress: DinoRunnerProgressStats; isNewBest: boolean } {
  const cur = loadDinoRunnerProgress();
  const isNewBest = params.score > cur.bestScore;
  const next: DinoRunnerProgressStats = {
    bestScore: Math.max(cur.bestScore, params.score),
    runsPlayed: cur.runsPlayed + 1,
    selectedSkin: params.skin,
    bestPlaneScore:
      params.skin === 'plane' ? Math.max(cur.bestPlaneScore, params.score) : cur.bestPlaneScore,
    bestRocketScore:
      params.skin === 'rocket' ? Math.max(cur.bestRocketScore, params.score) : cur.bestRocketScore,
    totalDistance: cur.totalDistance + Math.max(0, Math.round(params.distance)),
  };
  safeWriteJson(DINORUNNER_PROGRESS_KEY, next);
  return { progress: next, isNewBest };
}

const CASINO_PROGRESS_KEY = 'squareeight_casino_v1';
const CASINO_EMBED_KEY = 'grand_salon_casino_v3';

export function loadCasinoProgress(): CasinoProgressStats {
  const raw = safeReadJson<Partial<CasinoProgressStats>>(CASINO_PROGRESS_KEY, {});
  const embedRaw = safeReadJson<{
    balance?: number;
    day?: number;
    bestDay?: number;
    allTimeBestWin?: number;
    allTimeBestWinGame?: string;
    stats?: { rounds?: number; net?: number; best?: number };
  }>(CASINO_EMBED_KEY, {});

  const embedBestWin = Math.max(
    typeof embedRaw.allTimeBestWin === 'number' && Number.isFinite(embedRaw.allTimeBestWin)
      ? embedRaw.allTimeBestWin
      : 0,
    typeof embedRaw.stats?.best === 'number' && Number.isFinite(embedRaw.stats.best)
      ? embedRaw.stats.best
      : 0
  );
  const embedBalance =
    typeof embedRaw.balance === 'number' && Number.isFinite(embedRaw.balance) && embedRaw.balance >= 0
      ? Math.round(embedRaw.balance * 100) / 100
      : 500;
  const embedNetProfit =
    typeof embedRaw.stats?.net === 'number' && Number.isFinite(embedRaw.stats.net)
      ? Math.round(embedRaw.stats.net)
      : 0;
  const embedProfit = Math.max(0, embedNetProfit, Math.round(embedBalance - 500));
  const storedProfit =
    typeof raw.bestProfit === 'number' && Number.isFinite(raw.bestProfit)
      ? Math.max(0, Math.round(raw.bestProfit))
      : 0;
  const embedBestDay = Math.max(
    typeof embedRaw.day === 'number' && Number.isFinite(embedRaw.day) && embedRaw.day >= 1
      ? Math.floor(embedRaw.day)
      : 1,
    typeof embedRaw.bestDay === 'number' && Number.isFinite(embedRaw.bestDay) && embedRaw.bestDay >= 1
      ? Math.floor(embedRaw.bestDay)
      : 1
  );

  return {
    bestProfit: Math.max(storedProfit, embedProfit),
    bestWin: Math.max(
      typeof raw.bestWin === 'number' && Number.isFinite(raw.bestWin) ? raw.bestWin : 0,
      embedBestWin
    ),
    bestWinGame:
      typeof raw.bestWinGame === 'string' && raw.bestWinGame
        ? raw.bestWinGame
        : typeof embedRaw.allTimeBestWinGame === 'string'
          ? embedRaw.allTimeBestWinGame
          : '',
    bestDay: Math.max(
      typeof raw.bestDay === 'number' && Number.isFinite(raw.bestDay) && raw.bestDay >= 1
        ? Math.floor(raw.bestDay)
        : 1,
      embedBestDay
    ),
    currentDay:
      typeof embedRaw.day === 'number' && Number.isFinite(embedRaw.day) && embedRaw.day >= 1
        ? Math.floor(embedRaw.day)
        : typeof raw.currentDay === 'number' && Number.isFinite(raw.currentDay) && raw.currentDay >= 1
          ? Math.floor(raw.currentDay)
          : 1,
    currentBalance:
      typeof embedRaw.balance === 'number' && Number.isFinite(embedRaw.balance) && embedRaw.balance >= 0
        ? Math.round(embedRaw.balance * 100) / 100
        : typeof raw.currentBalance === 'number' && Number.isFinite(raw.currentBalance)
          ? raw.currentBalance
          : 500,
    totalRounds: Math.max(
      typeof raw.totalRounds === 'number' && Number.isFinite(raw.totalRounds)
        ? Math.floor(raw.totalRounds)
        : 0,
      typeof embedRaw.stats?.rounds === 'number' && Number.isFinite(embedRaw.stats.rounds)
        ? Math.floor(embedRaw.stats.rounds)
        : 0
    ),
    lastSyncedRounds:
      typeof raw.lastSyncedRounds === 'number' && Number.isFinite(raw.lastSyncedRounds)
        ? Math.floor(raw.lastSyncedRounds)
        : 0,
    lastSyncedDay:
      typeof raw.lastSyncedDay === 'number' && Number.isFinite(raw.lastSyncedDay)
        ? Math.floor(raw.lastSyncedDay)
        : 1,
  };
}

export function saveCasinoProgress(next: CasinoProgressStats): void {
  safeWriteJson(CASINO_PROGRESS_KEY, next);
}

const PIXELPFAD_PROGRESS_KEY = 'squareeight_pixelpfad_v1';

export function loadPixelpfadProgress(): PixelpfadProgressStats {
  const raw = safeReadJson<Partial<PixelpfadProgressStats>>(PIXELPFAD_PROGRESS_KEY, {});
  return {
    highScore:
      typeof raw.highScore === 'number' && Number.isFinite(raw.highScore) ? raw.highScore : 0,
    totalCoins:
      typeof raw.totalCoins === 'number' && Number.isFinite(raw.totalCoins) ? raw.totalCoins : 0,
    totalRuns:
      typeof raw.totalRuns === 'number' && Number.isFinite(raw.totalRuns) ? raw.totalRuns : 0,
    totalClears:
      typeof raw.totalClears === 'number' && Number.isFinite(raw.totalClears) ? raw.totalClears : 0,
    totalEnemiesDefeated:
      typeof raw.totalEnemiesDefeated === 'number' && Number.isFinite(raw.totalEnemiesDefeated)
        ? raw.totalEnemiesDefeated
        : 0,
    unlockedLevel:
      typeof raw.unlockedLevel === 'number' && Number.isFinite(raw.unlockedLevel)
        ? Math.max(0, Math.min(11, raw.unlockedLevel))
        : 0,
    levels: raw.levels && typeof raw.levels === 'object' ? raw.levels : {},
    musicEnabled: raw.musicEnabled !== false,
    sfxEnabled: raw.sfxEnabled !== false,
  };
}

export function savePixelpfadAudioPrefs(
  musicEnabled: boolean,
  sfxEnabled: boolean
): PixelpfadProgressStats {
  const cur = loadPixelpfadProgress();
  const next: PixelpfadProgressStats = { ...cur, musicEnabled, sfxEnabled };
  safeWriteJson(PIXELPFAD_PROGRESS_KEY, next);
  return next;
}

export function recordPixelpfadLevelComplete(payload: {
  levelId: string;
  levelIndex: number;
  score: number;
  coins: number;
  stars: number;
  enemiesDefeated: number;
  bonusFound: boolean;
  clearTimeMs?: number;
}): { progress: PixelpfadProgressStats; isNewBest: boolean } {
  const cur = loadPixelpfadProgress();
  const prevLvl = cur.levels[payload.levelId];
  const wasCompleted = Boolean(prevLvl?.completed);
  const isNewBest = payload.score > cur.highScore;
  const incomingTime =
    typeof payload.clearTimeMs === 'number' && Number.isFinite(payload.clearTimeMs) && payload.clearTimeMs > 0
      ? Math.round(payload.clearTimeMs)
      : undefined;
  const bestTimeMs =
    incomingTime !== undefined && prevLvl?.bestTimeMs !== undefined
      ? Math.min(prevLvl.bestTimeMs, incomingTime)
      : incomingTime ?? prevLvl?.bestTimeMs;
  const next: PixelpfadProgressStats = {
    ...cur,
    highScore: Math.max(cur.highScore, payload.score),
    totalCoins: cur.totalCoins + Math.max(0, payload.coins),
    totalRuns: cur.totalRuns + 1,
    totalClears: cur.totalClears + (wasCompleted ? 0 : 1),
    totalEnemiesDefeated: cur.totalEnemiesDefeated + Math.max(0, payload.enemiesDefeated),
    unlockedLevel: Math.min(11, Math.max(cur.unlockedLevel, payload.levelIndex + 1)),
    levels: {
      ...cur.levels,
      [payload.levelId]: {
        bestScore: Math.max(prevLvl?.bestScore ?? 0, payload.score),
        bestCoins: Math.max(prevLvl?.bestCoins ?? 0, payload.coins),
        bestStars: Math.max(prevLvl?.bestStars ?? 0, payload.stars),
        completed: true,
        bonusFound: Boolean(prevLvl?.bonusFound || payload.bonusFound),
        ...(bestTimeMs !== undefined ? { bestTimeMs } : {}),
      },
    },
  };
  safeWriteJson(PIXELPFAD_PROGRESS_KEY, next);
  return { progress: next, isNewBest };
}

export function recordPixelpfadGameOver(payload: {
  levelId: string;
  levelIndex: number;
  score: number;
  coins: number;
  enemiesDefeated: number;
}): { progress: PixelpfadProgressStats; isNewBest: boolean } {
  const cur = loadPixelpfadProgress();
  const prevLvl = cur.levels[payload.levelId];
  const isNewBest = payload.score > cur.highScore;
  const next: PixelpfadProgressStats = {
    ...cur,
    highScore: Math.max(cur.highScore, payload.score),
    totalCoins: cur.totalCoins + Math.max(0, payload.coins),
    totalRuns: cur.totalRuns + 1,
    totalEnemiesDefeated: cur.totalEnemiesDefeated + Math.max(0, payload.enemiesDefeated),
    levels: {
      ...cur.levels,
      [payload.levelId]: {
        bestScore: Math.max(prevLvl?.bestScore ?? 0, payload.score),
        bestCoins: Math.max(prevLvl?.bestCoins ?? 0, payload.coins),
        bestStars: prevLvl?.bestStars ?? 0,
        completed: Boolean(prevLvl?.completed),
        bonusFound: Boolean(prevLvl?.bonusFound),
      },
    },
  };
  safeWriteJson(PIXELPFAD_PROGRESS_KEY, next);
  return { progress: next, isNewBest };
}

const METRO_DASH_PROGRESS_KEY = 'squareeight_metrodash_v1';

export function loadMetroDashProgress(): MetroDashProgressStats {
  const raw = safeReadJson<Partial<MetroDashProgressStats>>(METRO_DASH_PROGRESS_KEY, {});
  const validSkinIds = new Set(METRO_DASH_SKINS.map((s) => s.id));
  const unlockedRaw = Array.isArray(raw.unlockedSkins) ? raw.unlockedSkins : [];
  const unlockedSkins: MetroDashSkinId[] = Array.from(
    new Set<MetroDashSkinId>([
      'street-emerald',
      ...unlockedRaw.filter((id): id is MetroDashSkinId => validSkinIds.has(id as MetroDashSkinId)),
    ])
  );
  const equippedSkin: MetroDashSkinId =
    raw.equippedSkin && unlockedSkins.includes(raw.equippedSkin)
      ? raw.equippedSkin
      : 'street-emerald';

  return {
    highScore:
      typeof raw.highScore === 'number' && Number.isFinite(raw.highScore)
        ? Math.max(0, Math.round(raw.highScore))
        : 0,
    bestDistanceM:
      typeof raw.bestDistanceM === 'number' && Number.isFinite(raw.bestDistanceM)
        ? Math.max(0, Math.round(raw.bestDistanceM))
        : 0,
    totalCoins:
      typeof raw.totalCoins === 'number' && Number.isFinite(raw.totalCoins)
        ? Math.max(0, Math.round(raw.totalCoins))
        : 0,
    totalRuns:
      typeof raw.totalRuns === 'number' && Number.isFinite(raw.totalRuns)
        ? Math.max(0, Math.round(raw.totalRuns))
        : 0,
    hoverboards:
      typeof raw.hoverboards === 'number' && Number.isFinite(raw.hoverboards)
        ? Math.max(0, Math.min(99, Math.round(raw.hoverboards)))
        : 0,
    unlockedSkins,
    equippedSkin,
    soundEnabled: raw.soundEnabled !== false,
    musicEnabled: raw.musicEnabled !== false,
  };
}

export function saveMetroDashAudioPrefs(
  soundEnabled: boolean,
  musicEnabled: boolean
): MetroDashProgressStats {
  const cur = loadMetroDashProgress();
  const next: MetroDashProgressStats = { ...cur, soundEnabled, musicEnabled };
  safeWriteJson(METRO_DASH_PROGRESS_KEY, next);
  return next;
}

export function recordMetroDashRun(payload: {
  score: number;
  distanceM: number;
  coinsEarned: number;
  hoverboardsLeft: number;
}): { progress: MetroDashProgressStats; isNewBest: boolean } {
  const cur = loadMetroDashProgress();
  const isNewBest = payload.score > cur.highScore;
  const next: MetroDashProgressStats = {
    ...cur,
    highScore: Math.max(cur.highScore, Math.round(payload.score)),
    bestDistanceM: Math.max(cur.bestDistanceM, Math.round(payload.distanceM)),
    totalCoins: cur.totalCoins + Math.max(0, Math.round(payload.coinsEarned)),
    totalRuns: cur.totalRuns + 1,
    hoverboards: Math.max(0, Math.min(99, Math.round(payload.hoverboardsLeft))),
  };
  safeWriteJson(METRO_DASH_PROGRESS_KEY, next);
  return { progress: next, isNewBest };
}

export function buyMetroDashHoverboard(qty = 1): MetroDashProgressStats | null {
  const cur = loadMetroDashProgress();
  const cost = METRO_DASH_HOVERBOARD_COST * qty;
  if (cur.totalCoins < cost || cur.hoverboards >= 99) return null;
  const next: MetroDashProgressStats = {
    ...cur,
    totalCoins: cur.totalCoins - cost,
    hoverboards: Math.min(99, cur.hoverboards + qty),
  };
  safeWriteJson(METRO_DASH_PROGRESS_KEY, next);
  return next;
}

export function purchaseOrEquipMetroDashSkin(
  skinId: MetroDashSkinId
): MetroDashProgressStats | null {
  const def = METRO_DASH_SKINS.find((s) => s.id === skinId);
  if (!def) return null;
  const cur = loadMetroDashProgress();
  if (cur.unlockedSkins.includes(skinId)) {
    const next: MetroDashProgressStats = { ...cur, equippedSkin: skinId };
    safeWriteJson(METRO_DASH_PROGRESS_KEY, next);
    return next;
  }
  if (cur.totalCoins < def.costCoins) return null;
  const next: MetroDashProgressStats = {
    ...cur,
    totalCoins: cur.totalCoins - def.costCoins,
    unlockedSkins: [...cur.unlockedSkins, skinId],
    equippedSkin: skinId,
  };
  safeWriteJson(METRO_DASH_PROGRESS_KEY, next);
  return next;
}

const CROWN_CLASH_PROGRESS_KEY = 'squareeight_crownclash_v1';

export function loadCrownClashProgress(): CrownClashProgressStats {
  const raw = safeReadJson<Partial<CrownClashProgressStats>>(CROWN_CLASH_PROGRESS_KEY, {});
  const validArenaIds = new Set<CrownClashArenaId>(CROWN_CLASH_ARENAS.map((a) => a.id));

  const rawUnlocked = Array.isArray(raw.unlockedCards)
    ? raw.unlockedCards.filter((id): id is CrownClashCardId => CROWN_CLASH_CARD_MAP.has(id as CrownClashCardId))
    : [];

  // Default starter collection: strictly DEFAULT_CROWN_CLASH_DECK (plus any cards previously equipped in raw.deck for backwards compatibility)
  const fallbackStarter = Array.isArray(raw.deck) && raw.deck.length > 0
    ? Array.from(new Set([...DEFAULT_CROWN_CLASH_DECK, ...raw.deck.filter((id): id is CrownClashCardId => CROWN_CLASH_CARD_MAP.has(id as CrownClashCardId))]))
    : [...DEFAULT_CROWN_CLASH_DECK];

  const unlockedSet = new Set<CrownClashCardId>(rawUnlocked.length > 0 ? rawUnlocked : fallbackStarter);

  // Deck must be 8 unique cards all belonging to unlockedSet
  const rawDeck = Array.isArray(raw.deck)
    ? Array.from(
        new Set(raw.deck.filter((id): id is CrownClashCardId => CROWN_CLASH_CARD_MAP.has(id as CrownClashCardId)))
      )
    : [];
  let deck = rawDeck.filter((id) => unlockedSet.has(id)).slice(0, 8);
  if (deck.length < 8) {
    for (const fallbackId of DEFAULT_CROWN_CLASH_DECK) {
      if (deck.length >= 8) break;
      if (!deck.includes(fallbackId)) {
        deck.push(fallbackId);
        unlockedSet.add(fallbackId);
      }
    }
  }

  const unlockedCards = Array.from(unlockedSet);

  const cardLevels: Record<CrownClashCardId, number> = { ...DEFAULT_CROWN_CLASH_LEVELS };
  if (raw.cardLevels && typeof raw.cardLevels === 'object') {
    for (const key of Object.keys(cardLevels) as CrownClashCardId[]) {
      const val = (raw.cardLevels as Partial<Record<CrownClashCardId, unknown>>)[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        cardLevels[key] = Math.max(1, Math.min(MAX_CARD_LEVEL, Math.round(val)));
      }
    }
  }

  const trophies = Math.max(0, Math.round(typeof raw.trophies === 'number' ? raw.trophies : 0));
  const bestTrophies = Math.max(
    trophies,
    Math.round(typeof raw.bestTrophies === 'number' ? raw.bestTrophies : 0)
  );
  const selectedArena: CrownClashArenaId =
    raw.selectedArena && validArenaIds.has(raw.selectedArena)
      ? raw.selectedArena
      : 'courtyard';

  return {
    trophies,
    bestTrophies,
    wins: Math.max(0, Math.round(typeof raw.wins === 'number' ? raw.wins : 0)),
    losses: Math.max(0, Math.round(typeof raw.losses === 'number' ? raw.losses : 0)),
    draws: Math.max(0, Math.round(typeof raw.draws === 'number' ? raw.draws : 0)),
    totalCrowns: Math.max(0, Math.round(typeof raw.totalCrowns === 'number' ? raw.totalCrowns : 0)),
    gold: Math.max(0, Math.round(typeof raw.gold === 'number' ? raw.gold : 150)),
    deck,
    unlockedCards,
    cardLevels,
    selectedArena,
    chests: {
      wooden: Math.max(0, Math.round(typeof raw.chests?.wooden === 'number' ? raw.chests.wooden : 1)),
      silver: Math.max(0, Math.round(typeof raw.chests?.silver === 'number' ? raw.chests.silver : 0)),
      golden: Math.max(0, Math.round(typeof raw.chests?.golden === 'number' ? raw.chests.golden : 0)),
    },
    soundEnabled: typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : true,
    musicEnabled: typeof raw.musicEnabled === 'boolean' ? raw.musicEnabled : true,
  };
}

export function recordCrownClashMatch(result: CrownClashMatchResult): CrownClashProgressStats {
  const cur = loadCrownClashProgress();
  const nextTrophies = Math.max(0, cur.trophies + result.trophyDelta);
  const nextChests = { ...cur.chests };
  if (result.chestEarned !== 'none') {
    nextChests[result.chestEarned] = Math.min(99, nextChests[result.chestEarned] + 1);
  }
  const next: CrownClashProgressStats = {
    ...cur,
    trophies: nextTrophies,
    bestTrophies: Math.max(cur.bestTrophies, nextTrophies),
    wins: cur.wins + (result.outcome === 'win' ? 1 : 0),
    losses: cur.losses + (result.outcome === 'loss' ? 1 : 0),
    draws: cur.draws + (result.outcome === 'draw' ? 1 : 0),
    totalCrowns: cur.totalCrowns + result.playerCrowns,
    gold: Math.min(999999, cur.gold + result.goldEarned),
    chests: nextChests,
  };
  safeWriteJson(CROWN_CLASH_PROGRESS_KEY, next);
  return next;
}

export function saveCrownClashDeck(deck: CrownClashCardId[]): CrownClashProgressStats {
  const cur = loadCrownClashProgress();
  const unlockedSet = new Set(cur.unlockedCards);
  const unique = Array.from(new Set(deck.filter((id) => CROWN_CLASH_CARD_MAP.has(id) && unlockedSet.has(id)))).slice(0, 8);
  if (unique.length !== 8) return cur;
  const next: CrownClashProgressStats = { ...cur, deck: unique };
  safeWriteJson(CROWN_CLASH_PROGRESS_KEY, next);
  return next;
}

export function upgradeCrownClashCard(cardId: CrownClashCardId): CrownClashProgressStats | null {
  if (!CROWN_CLASH_CARD_MAP.has(cardId)) return null;
  const cur = loadCrownClashProgress();
  if (!cur.unlockedCards.includes(cardId)) return null;
  const lvl = cur.cardLevels[cardId] ?? 1;
  if (lvl >= MAX_CARD_LEVEL) return null;
  const cost = getCardUpgradeCost(lvl);
  if (cur.gold < cost) return null;
  const next: CrownClashProgressStats = {
    ...cur,
    gold: cur.gold - cost,
    cardLevels: {
      ...cur.cardLevels,
      [cardId]: lvl + 1,
    },
  };
  safeWriteJson(CROWN_CLASH_PROGRESS_KEY, next);
  return next;
}

export function selectCrownClashArena(arenaId: CrownClashArenaId): CrownClashProgressStats {
  const cur = loadCrownClashProgress();
  const arena = CROWN_CLASH_ARENAS.find((a) => a.id === arenaId);
  if (!arena || cur.trophies < arena.trophiesRequired) return cur;
  const next: CrownClashProgressStats = { ...cur, selectedArena: arenaId };
  safeWriteJson(CROWN_CLASH_PROGRESS_KEY, next);
  return next;
}

export function openCrownClashChest(
  kind: 'wooden' | 'silver' | 'golden'
): CrownClashChestReward | null {
  const cur = loadCrownClashProgress();
  if ((cur.chests[kind] ?? 0) <= 0) return null;
  const goldReward =
    kind === 'golden' ? 220 + Math.floor(Math.random() * 90) : kind === 'silver' ? 110 + Math.floor(Math.random() * 50) : 55 + Math.floor(Math.random() * 30);
  
  const allIds = Array.from(CROWN_CLASH_CARD_MAP.keys());
  const unlockedSet = new Set(cur.unlockedCards);
  const lockedIds = allIds.filter((id) => !unlockedSet.has(id));

  // High chance to draw a new card when locked cards remain
  const shouldUnlockNew =
    lockedIds.length > 0 &&
    (kind === 'golden' ? true : kind === 'silver' ? Math.random() < 0.72 : Math.random() < 0.42);

  let bonusCardId: CrownClashCardId;
  let isNewUnlock = false;
  let nextLvl = 1;
  const nextUnlocked = [...cur.unlockedCards];

  if (shouldUnlockNew) {
    bonusCardId = lockedIds[Math.floor(Math.random() * lockedIds.length)];
    isNewUnlock = true;
    nextUnlocked.push(bonusCardId);
    nextLvl = 1;
  } else {
    const pool = cur.unlockedCards.length > 0 ? cur.unlockedCards : allIds;
    bonusCardId = pool[Math.floor(Math.random() * pool.length)];
    const curLvl = cur.cardLevels[bonusCardId] ?? 1;
    nextLvl = (kind === 'golden' || Math.random() < 0.5) && curLvl < MAX_CARD_LEVEL ? curLvl + 1 : curLvl;
  }

  const next: CrownClashProgressStats = {
    ...cur,
    gold: Math.min(999999, cur.gold + goldReward),
    unlockedCards: nextUnlocked,
    chests: {
      ...cur.chests,
      [kind]: cur.chests[kind] - 1,
    },
    cardLevels: {
      ...cur.cardLevels,
      [bonusCardId]: nextLvl,
    },
  };
  safeWriteJson(CROWN_CLASH_PROGRESS_KEY, next);
  return { progress: next, goldReward, bonusCardId, isNewUnlock, newLevel: nextLvl };
}

export const CROWN_CLASH_CHEST_BUY_COST = {
  silver: 180,
  golden: 420,
} as const;

export function buyCrownClashChest(
  kind: 'silver' | 'golden'
): CrownClashChestReward | null {
  const cur = loadCrownClashProgress();
  const cost = CROWN_CLASH_CHEST_BUY_COST[kind];
  if (cur.gold < cost) return null;

  const goldReward =
    kind === 'golden' ? 120 + Math.floor(Math.random() * 80) : 60 + Math.floor(Math.random() * 40);

  const allIds = Array.from(CROWN_CLASH_CARD_MAP.keys());
  const unlockedSet = new Set(cur.unlockedCards);
  const lockedIds = allIds.filter((id) => !unlockedSet.has(id));

  const shouldUnlockNew =
    lockedIds.length > 0 &&
    (kind === 'golden' ? true : Math.random() < 0.72);

  let bonusCardId: CrownClashCardId;
  let isNewUnlock = false;
  let nextLvl = 1;
  const nextUnlocked = [...cur.unlockedCards];

  if (shouldUnlockNew) {
    bonusCardId = lockedIds[Math.floor(Math.random() * lockedIds.length)];
    isNewUnlock = true;
    nextUnlocked.push(bonusCardId);
    nextLvl = 1;
  } else {
    const pool = cur.unlockedCards.length > 0 ? cur.unlockedCards : allIds;
    bonusCardId = pool[Math.floor(Math.random() * pool.length)];
    const curLvl = cur.cardLevels[bonusCardId] ?? 1;
    nextLvl = (kind === 'golden' || Math.random() < 0.5) && curLvl < MAX_CARD_LEVEL ? curLvl + 1 : curLvl;
  }

  const next: CrownClashProgressStats = {
    ...cur,
    gold: Math.max(0, cur.gold - cost + goldReward),
    unlockedCards: nextUnlocked,
    cardLevels: {
      ...cur.cardLevels,
      [bonusCardId]: nextLvl,
    },
  };
  safeWriteJson(CROWN_CLASH_PROGRESS_KEY, next);
  return { progress: next, goldReward, bonusCardId, isNewUnlock, newLevel: nextLvl };
}

export function saveCrownClashAudioPrefs(soundEnabled: boolean): CrownClashProgressStats {
  const cur = loadCrownClashProgress();
  const next: CrownClashProgressStats = { ...cur, soundEnabled };
  safeWriteJson(CROWN_CLASH_PROGRESS_KEY, next);
  return next;
}
