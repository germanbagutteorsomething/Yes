import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import { DRIFT_TRACKS } from '../data/driftTracks';
import { HOOKSHOT_LEVELS } from '../data/hookshotLevels';
import { PIXELPFAD_LEVELS } from '../data/pixelpfadLevels';
import {
  loadDriftProgress,
  loadHookshotProgress,
  loadPixelpfadProgress,
} from '../utils/storage';
import { isHiddenLeaderboardNickname } from './leaderboardService';

export type SpeedrunGameId = 'hookshot' | 'drift' | 'pixelpfad';

export interface SpeedrunStageDef {
  gameId: SpeedrunGameId;
  stageId: string;
  stageName: string;
  shortLabel: string;
  isSpeedrun?: boolean;
  targetGoldMs?: number;
  targetPlatinumMs?: number;
  targetDiamondMs?: number;
}

export interface SpeedrunGameMeta {
  id: SpeedrunGameId;
  label: string;
  subtitle: string;
  stages: SpeedrunStageDef[];
}

export interface SpeedrunEntry {
  recordId: string;
  uid: string;
  nickname: string;
  accountType: 'guest' | 'google';
  gameId: SpeedrunGameId;
  stageId: string;
  stageName: string;
  timeMs: number;
  visibility: 'public';
  updatedAtMs: number;
}

const SPEEDRUN_CACHE_KEY = 'squareeight_speedrun_board_v1';
const COLLECTION = 'speedrunRecords';

export const SPEEDRUN_GAMES: SpeedrunGameMeta[] = [
  {
    id: 'hookshot',
    label: 'Hookshot Courier',
    subtitle: `Fastest rooftop delivery times across ${HOOKSHOT_LEVELS.length} districts (4 Speedrun Trials)`,
    stages: HOOKSHOT_LEVELS.map((l) => ({
      gameId: 'hookshot',
      stageId: l.id,
      stageName: l.name,
      shortLabel: String(l.order).padStart(2, '0'),
      isSpeedrun: l.isSpeedrun,
      targetGoldMs: Math.round(l.medals.gold * 1000),
      targetPlatinumMs: Math.round(l.medals.platinum * 1000),
      targetDiamondMs: Math.round(l.medals.diamond * 1000),
    })),
  },
  {
    id: 'drift',
    label: 'Apex GT Racing 3D',
    subtitle: 'Fastest full race times across all 12 circuits',
    stages: DRIFT_TRACKS.map((t, idx) => ({
      gameId: 'drift',
      stageId: t.id,
      stageName: t.name,
      shortLabel: `T${idx + 1}`,
    })),
  },
  {
    id: 'pixelpfad',
    label: 'Pixelpfad',
    subtitle: 'Fastest level clears from World 1-1 to the final castle',
    stages: PIXELPFAD_LEVELS.map((lvl) => ({
      gameId: 'pixelpfad',
      stageId: lvl.id,
      stageName: `${lvl.worldLabel} · ${lvl.name}`,
      shortLabel: lvl.worldLabel,
    })),
  },
];

export const SPEEDRUN_GAME_MAP = new Map<SpeedrunGameId, SpeedrunGameMeta>(
  SPEEDRUN_GAMES.map((g) => [g.id, g])
);

export function formatSpeedrunTime(timeMs: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(timeMs) ? timeMs : 0));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const hundredths = Math.floor((safe % 1000) / 10);
  if (mins > 0) {
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(
      hundredths
    ).padStart(2, '0')}`;
  }
  return `${secs}.${String(hundredths).padStart(2, '0')}s`;
}

export function buildSpeedrunRecordId(
  gameId: SpeedrunGameId,
  stageId: string,
  uid: string
): string {
  return `${gameId}__${stageId}__${uid}`.slice(0, 180);
}

function readCachedEntries(): SpeedrunEntry[] {
  try {
    const raw = window.localStorage.getItem(SPEEDRUN_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SpeedrunEntry[]) : [];
  } catch {
    return [];
  }
}

function writeCachedEntries(entries: SpeedrunEntry[]): void {
  try {
    window.localStorage.setItem(SPEEDRUN_CACHE_KEY, JSON.stringify(entries.slice(0, 600)));
  } catch {
    // ignore storage quota errors
  }
}

function sanitizeNickname(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ').slice(0, 32);
  return cleaned || 'Player';
}

function toTimestampMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export function buildLocalSpeedrunEntries(
  uid: string,
  nickname: string,
  accountType: 'guest' | 'google'
): SpeedrunEntry[] {
  const safeName = sanitizeNickname(nickname);
  const out: SpeedrunEntry[] = [];
  const now = Date.now();

  // Hookshot Courier district PBs
  const hookshot = loadHookshotProgress();
  for (const lvl of HOOKSHOT_LEVELS) {
    const rec = hookshot.records[lvl.id];
    if (rec && Number.isFinite(rec.bestTimeSec) && rec.bestTimeSec > 0) {
      const timeMs = Math.max(100, Math.min(3_600_000, Math.round(rec.bestTimeSec * 1000)));
      out.push({
        recordId: buildSpeedrunRecordId('hookshot', lvl.id, uid),
        uid,
        nickname: safeName,
        accountType,
        gameId: 'hookshot',
        stageId: lvl.id,
        stageName: lvl.name,
        timeMs,
        visibility: 'public',
        updatedAtMs: now,
      });
    }
  }

  // Apex GT Racing 3D circuit PBs
  const drift = loadDriftProgress();
  for (const track of DRIFT_TRACKS) {
    const rec = drift.records[track.id];
    const bestMs = rec?.bestRaceMs && rec.bestRaceMs > 0 ? rec.bestRaceMs : rec?.bestLapMs;
    if (rec && typeof bestMs === 'number' && Number.isFinite(bestMs) && bestMs >= 500) {
      const timeMs = Math.max(100, Math.min(3_600_000, Math.round(bestMs)));
      out.push({
        recordId: buildSpeedrunRecordId('drift', track.id, uid),
        uid,
        nickname: safeName,
        accountType,
        gameId: 'drift',
        stageId: track.id,
        stageName: track.name,
        timeMs,
        visibility: 'public',
        updatedAtMs: now,
      });
    }
  }

  // Pixelpfad level clear PBs
  const pixelpfad = loadPixelpfadProgress();
  for (const lvl of PIXELPFAD_LEVELS) {
    const rec = pixelpfad.levels[lvl.id];
    if (rec?.bestTimeMs && Number.isFinite(rec.bestTimeMs) && rec.bestTimeMs >= 100) {
      const timeMs = Math.max(100, Math.min(3_600_000, Math.round(rec.bestTimeMs)));
      out.push({
        recordId: buildSpeedrunRecordId('pixelpfad', lvl.id, uid),
        uid,
        nickname: safeName,
        accountType,
        gameId: 'pixelpfad',
        stageId: lvl.id,
        stageName: `${lvl.worldLabel} · ${lvl.name}`,
        timeMs,
        visibility: 'public',
        updatedAtMs: now,
      });
    }
  }

  return out;
}

export function mergeSpeedrunEntries(
  base: SpeedrunEntry[],
  incoming: SpeedrunEntry[]
): SpeedrunEntry[] {
  const map = new Map<string, SpeedrunEntry>();
  for (const e of base) {
    map.set(e.recordId, e);
  }
  for (const e of incoming) {
    const existing = map.get(e.recordId);
    if (!existing || e.timeMs < existing.timeMs || (e.timeMs === existing.timeMs && e.updatedAtMs >= existing.updatedAtMs)) {
      map.set(e.recordId, {
        ...e,
        timeMs: existing ? Math.min(existing.timeMs, e.timeMs) : e.timeMs,
      });
    }
  }
  return Array.from(map.values());
}

export async function fetchSpeedrunLeaderboard(
  firebaseUser: User | null,
  playerNickname: string
): Promise<{
  entries: SpeedrunEntry[];
  source: 'live' | 'local';
  permissionPending: boolean;
}> {
  const uid = firebaseUser?.uid ?? 'local';
  const accountType: 'guest' | 'google' =
    firebaseUser && !firebaseUser.isAnonymous ? 'google' : 'guest';
  const localMine = buildLocalSpeedrunEntries(uid, playerNickname, accountType);
  const cached = readCachedEntries();
  const mergedLocal = mergeSpeedrunEntries(cached, localMine);
  writeCachedEntries(mergedLocal);

  if (!firebaseUser) {
    return { entries: mergedLocal, source: 'local', permissionPending: false };
  }

  try {
    const q = query(
      collection(db, COLLECTION),
      where('visibility', '==', 'public'),
      limit(500)
    );
    const snap = await getDocs(q);
    const remote: SpeedrunEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const gameId = d.gameId as SpeedrunGameId;
      if (gameId !== 'hookshot' && gameId !== 'drift' && gameId !== 'pixelpfad') return;
      if (typeof d.timeMs !== 'number' || !Number.isFinite(d.timeMs) || d.timeMs < 100) return;
      remote.push({
        recordId: docSnap.id,
        uid: String(d.uid ?? ''),
        nickname: sanitizeNickname(String(d.nickname ?? 'Player')),
        accountType: d.accountType === 'google' ? 'google' : 'guest',
        gameId,
        stageId: String(d.stageId ?? ''),
        stageName: String(d.stageName ?? d.stageId ?? ''),
        timeMs: Math.round(d.timeMs),
        visibility: 'public',
        updatedAtMs: toTimestampMs(d.updatedAt),
      });
    });

    const combined = mergeSpeedrunEntries(remote, localMine);
    writeCachedEntries(combined);
    return { entries: combined, source: 'live', permissionPending: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const permissionPending = /permission|insufficient/i.test(msg);
    return { entries: mergedLocal, source: 'local', permissionPending };
  }
}

export async function syncMySpeedrunRecords(
  firebaseUser: User | null,
  playerNickname: string
): Promise<{
  syncedCount: number;
  entries: SpeedrunEntry[];
  source: 'live' | 'local';
  permissionPending: boolean;
}> {
  const uid = firebaseUser?.uid ?? 'local';
  const accountType: 'guest' | 'google' =
    firebaseUser && !firebaseUser.isAnonymous ? 'google' : 'guest';
  const localMine = buildLocalSpeedrunEntries(uid, playerNickname, accountType);
  const cached = readCachedEntries();
  const mergedLocal = mergeSpeedrunEntries(cached, localMine);
  writeCachedEntries(mergedLocal);

  if (!firebaseUser || localMine.length === 0) {
    return {
      syncedCount: 0,
      entries: mergedLocal,
      source: 'local',
      permissionPending: false,
    };
  }

  let syncedCount = 0;
  let permissionPending = false;

  for (const entry of localMine) {
    try {
      await setDoc(doc(db, COLLECTION, entry.recordId), {
        uid: firebaseUser.uid,
        nickname: sanitizeNickname(playerNickname),
        accountType,
        gameId: entry.gameId,
        stageId: entry.stageId,
        stageName: entry.stageName.slice(0, 64),
        timeMs: Math.max(100, Math.min(3_600_000, Math.round(entry.timeMs))),
        visibility: 'public',
        updatedAt: serverTimestamp(),
      });
      syncedCount++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/permission|insufficient/i.test(msg)) {
        permissionPending = true;
        break;
      }
    }
  }

  const refreshed = await fetchSpeedrunLeaderboard(firebaseUser, playerNickname);
  return {
    syncedCount,
    entries: refreshed.entries,
    source: permissionPending ? 'local' : refreshed.source,
    permissionPending: permissionPending || refreshed.permissionPending,
  };
}

export async function removeSpeedrunEntry(
  recordId: string
): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, recordId));
  const next = readCachedEntries().filter((e) => e.recordId !== recordId);
  writeCachedEntries(next);
}

export function getStageEntries(
  allEntries: SpeedrunEntry[],
  gameId: SpeedrunGameId,
  stageId: string
): SpeedrunEntry[] {
  return allEntries
    .filter(
      (e) =>
        e.gameId === gameId &&
        e.stageId === stageId &&
        !isHiddenLeaderboardNickname(e.nickname)
    )
    .sort((a, b) => a.timeMs - b.timeMs || a.updatedAtMs - b.updatedAtMs);
}
