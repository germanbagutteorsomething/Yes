export type DriftTrackId =
  | 'coastal-twilight'
  | 'neon-canyon'
  | 'alpine-switchbacks'
  | 'monaco-harbor'
  | 'suzuka-crest'
  | 'silverstone-wet'
  | 'nordic-fjords'
  | 'tokyo-expressway'
  | 'spa-ardennes'
  | 'abu-dhabi-twilight'
  | 'amalfi-coast'
  | 'monza-temple';

export type DriftLiveryId = 'emerald-gt' | 'solar-flare' | 'cobalt-carbon' | 'crimson-spec';

export type DriftAiDifficulty = 'club' | 'pro' | 'legend';

export type DriftCameraMode = 'chase' | 'cockpit' | 'drift' | 'hood';

export type DriftBiome =
  | 'coastal'
  | 'desert'
  | 'alpine'
  | 'harbor'
  | 'sakura'
  | 'circuit'
  | 'arctic'
  | 'city'
  | 'forest'
  | 'mediterranean';

export type DriftCurbStyle = 'red-white' | 'green-white' | 'blue-white' | 'yellow-black';

export type DriftPhase = 'ready' | 'running' | 'paused' | 'finished';

export type DriftWeatherMode = 'clear' | 'overcast' | 'rain' | 'storm';

export type DriftTimeOfDay = 'auto' | 'day' | 'sunset' | 'night';

export type DriftSteerMode = 'slider' | 'buttons';

export interface DriftTouchConfig {
  steerMode: DriftSteerMode;
  scale: number;
  swapSides: boolean;
  opacity: number;
  steerSensitivity: number;
}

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
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  nx: number;
  nz: number;
  t: number;
}

export interface DriftTrackDef {
  id: DriftTrackId;
  name: string;
  location: string;
  tagline: string;
  difficulty: 'Flow' | 'Technical' | 'Pro' | 'Master';
  biome: DriftBiome;
  curbStyle: DriftCurbStyle;
  wetRoad?: boolean;
  hasWater?: boolean;
  laps: number;
  roadHalfWidth: number;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  groundColor: string;
  accentHex: string;
  sunColor: string;
  sunPos: [number, number, number];
  /** Smooth closed-loop harmonic elevation waves: [integerFreq, amplitudeMeters, phaseRad] */
  elevationWaves?: Array<[number, number, number]>;
  controlPoints: [number, number][];
  boostPads: number[];
  apexZones: number[];
  nitroCells: { t: number; offset: number }[];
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
  selectedAiDifficulty?: DriftAiDifficulty;
  selectedWeather?: DriftWeatherMode;
  selectedTimeOfDay?: DriftTimeOfDay;
  touchConfig?: DriftTouchConfig;
  records: Partial<Record<DriftTrackId, StoredDriftTrackRecord>>;
}

export interface DriftInputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  /** Continuous analog steer in [-1, 1] (+1 = left, -1 = right); overrides digital left/right when non-zero. */
  steerAxis: number;
  handbrake: boolean;
  nitro: boolean;
}

export interface DriftRacerBlip {
  x: number;
  z: number;
  isPlayer?: boolean;
  color: string;
  name?: string;
  isBoosting?: boolean;
}

export interface DriftStandingEntry {
  id: string;
  name: string;
  color: string;
  position: number;
  isPlayer: boolean;
  gapSec: number;
  isBoosting?: boolean;
}

export interface DriftHudSnapshot {
  speedKmh: number;
  rpmRatio: number;
  gear: number;
  nitroPct: number;
  isDrifting: boolean;
  isDrafting: boolean;
  inApexZone: boolean;
  activeDriftPts: number;
  driftMultiplier: number;
  bankedDriftScore: number;
  lap: number;
  totalLaps: number;
  lapProgress: number;
  position: number;
  totalCars: number;
  currentLapMs: number;
  bestLapMs: number;
  totalRaceMs: number;
  countdownSec: number;
  countdownGo: boolean;
  playerX: number;
  playerZ: number;
  ghostX: number | null;
  ghostZ: number | null;
  rivals: DriftRacerBlip[];
  standings: DriftStandingEntry[];
  offTrack: boolean;
  calloutText: string;
  calloutTone: 'apex' | 'nitro' | 'draft' | 'pass' | 'lap';
  calloutNonce: number;
}

export interface DriftRunSummary {
  trackId: DriftTrackId;
  totalRaceMs: number;
  bestLapMs: number;
  driftScore: number;
  position: number;
  totalCars: number;
  standings: DriftStandingEntry[];
  isNewBestRace: boolean;
  isNewBestLap: boolean;
  xpEarned: number;
}
