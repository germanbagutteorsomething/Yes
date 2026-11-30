export type DriftTrackId = 'coastal-twilight' | 'neon-canyon' | 'alpine-switchbacks';

export type DriftLiveryId = 'emerald-gt' | 'solar-flare' | 'cobalt-carbon' | 'crimson-spec';

export type DriftCameraMode = 'chase' | 'hood' | 'drift';

export type DriftPhase = 'ready' | 'running' | 'paused' | 'finished';

export interface DriftLiverySpec {
  id: DriftLiveryId;
  name: string;
  bodyHex: string;
  accentHex: string;
  trimHex: string;
}

export const DRIFT_LIVERIES: DriftLiverySpec[] = [
  {
    id: 'emerald-gt',
    name: 'Emerald GT',
    bodyHex: '#059669',
    accentHex: '#34D399',
    trimHex: '#0F172A',
  },
  {
    id: 'solar-flare',
    name: 'Solar Flare',
    bodyHex: '#EA580C',
    accentHex: '#FACC15',
    trimHex: '#1C1917',
  },
  {
    id: 'cobalt-carbon',
    name: 'Cobalt Spec',
    bodyHex: '#2563EB',
    accentHex: '#38BDF8',
    trimHex: '#0F172A',
  },
  {
    id: 'crimson-spec',
    name: 'Crimson RS',
    bodyHex: '#DC2626',
    accentHex: '#FCA5A5',
    trimHex: '#18181B',
  },
];

export interface DriftTrackPoint {
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  t: number;
}

export interface DriftTrackDef {
  id: DriftTrackId;
  name: string;
  tagline: string;
  difficulty: 'Flow' | 'Technical' | 'Pro';
  laps: number;
  roadHalfWidth: number;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  groundColor: string;
  accentHex: string;
  controlPoints: [number, number][];
  boostPads: number[];
}

export interface DriftGhostSample {
  timeMs: number;
  x: number;
  z: number;
  yaw: number;
}

export interface StoredDriftTrackRecord {
  bestLapMs: number;
  bestRaceMs: number;
  bestDriftScore: number;
  runsCompleted: number;
  bestGhost: DriftGhostSample[];
}

export interface StoredDriftProgress {
  selectedTrackId: DriftTrackId;
  selectedLiveryId: DriftLiveryId;
  records: Partial<Record<DriftTrackId, StoredDriftTrackRecord>>;
}

export interface DriftInputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  nitro: boolean;
}

export interface DriftHudSnapshot {
  speedKmh: number;
  rpmRatio: number;
  gear: number;
  nitroPct: number;
  isDrifting: boolean;
  activeDriftPts: number;
  driftMultiplier: number;
  bankedDriftScore: number;
  lap: number;
  totalLaps: number;
  lapProgress: number;
  currentLapMs: number;
  bestLapMs: number;
  totalRaceMs: number;
  countdownSec: number;
  playerX: number;
  playerZ: number;
  ghostX: number | null;
  ghostZ: number | null;
  offTrack: boolean;
}

export interface DriftRunSummary {
  trackId: DriftTrackId;
  totalRaceMs: number;
  bestLapMs: number;
  driftScore: number;
  isNewBestRace: boolean;
  isNewBestLap: boolean;
  xpEarned: number;
}
