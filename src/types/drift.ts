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

export type DriftLiveryId =
  | 'emerald-gt'
  | 'solar-flare'
  | 'cobalt-carbon'
  | 'crimson-spec'
  | 'amethyst-gt'
  | 'arctic-white'
  | 'obsidian-gold'
  | 'neon-hyper'
  | 'jade-viper'
  | 'sunset-orange'
  | 'stealth-silver';

export type DriftAiDifficulty = 'club' | 'pro' | 'legend';

export type DriftCarClassId = 'gt3' | 'hyper' | 'rally' | 'drift';

export type DriftGameMode = 'race' | 'championship' | 'elimination' | 'time-attack' | 'multiplayer';

export interface DriftPeerPacket {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  steerAngle: number;
  wheelRoll: number;
  isDrifting: boolean;
  isBraking: boolean;
  drsActive: boolean;
  usingNitro: boolean;
  t: number;
  lap: number;
  finished: boolean;
  totalRaceMs: number;
  bestLapMs: number;
  driftScore: number;
  timestamp: number;
}

export interface OnlineDriftRoom {
  id: string;
  status: 'open' | 'active' | 'finished' | 'aborted';
  visibility: 'public' | 'link';
  trackId: DriftTrackId;
  laps: number;
  hostUid: string;
  hostName: string;
  hostLiveryId: DriftLiveryId;
  hostCarClass: DriftCarClassId;
  guestUid: string;
  guestName: string;
  guestLiveryId: DriftLiveryId | '';
  guestCarClass: DriftCarClassId | '';
  webrtcOffer: string;
  webrtcAnswer: string;
  hostCandidates: string[];
  guestCandidates: string[];
  hostTelemetry: string;
  guestTelemetry: string;
  winnerUid: string;
  winnerName: string;
  endReason: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DriftCarClassSpec {
  id: DriftCarClassId;
  name: string;
  tagline: string;
  maxSpeed: number;
  accelMul: number;
  gripMul: number;
  driftSlipMul: number;
  nitroCapacityMul: number;
  tireWearMul: number;
  aeroArmorMul: number;
  offTrackKeep: number;
}

export const DRIFT_CAR_CLASSES: DriftCarClassSpec[] = [
  {
    id: 'gt3',
    name: 'GT3 Spec',
    tagline: 'Balanced aero & razor-sharp apex bite',
    maxSpeed: 72,
    accelMul: 1.0,
    gripMul: 1.0,
    driftSlipMul: 1.0,
    nitroCapacityMul: 1.0,
    tireWearMul: 1.0,
    aeroArmorMul: 1.0,
    offTrackKeep: 0.65,
  },
  {
    id: 'hyper',
    name: 'Hypercar',
    tagline: 'Twin-turbo Vmax & twin-deck active DRS',
    maxSpeed: 79,
    accelMul: 1.12,
    gripMul: 0.95,
    driftSlipMul: 0.95,
    nitroCapacityMul: 1.18,
    tireWearMul: 1.12,
    aeroArmorMul: 0.92,
    offTrackKeep: 0.58,
  },
  {
    id: 'rally',
    name: 'Rally Spec',
    tagline: 'Raised suspension, wet/curb dominance & armor',
    maxSpeed: 68,
    accelMul: 1.18,
    gripMul: 1.08,
    driftSlipMul: 1.08,
    nitroCapacityMul: 0.95,
    tireWearMul: 0.72,
    aeroArmorMul: 1.38,
    offTrackKeep: 0.88,
  },
  {
    id: 'drift',
    name: 'Drift Spec',
    tagline: 'Wide lock angle & effortless smoke slides',
    maxSpeed: 70,
    accelMul: 1.06,
    gripMul: 0.9,
    driftSlipMul: 1.42,
    nitroCapacityMul: 1.12,
    tireWearMul: 1.15,
    aeroArmorMul: 1.05,
    offTrackKeep: 0.68,
  },
];

export function getDriftCarClassById(id: DriftCarClassId): DriftCarClassSpec {
  return DRIFT_CAR_CLASSES.find((c) => c.id === id) ?? DRIFT_CAR_CLASSES[0];
}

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
  unlockCostXp?: number;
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
  {
    id: 'amethyst-gt',
    name: 'Midnight Amethyst',
    bodyHex: '#6D28D9',
    accentHex: '#C4B5FD',
    trimHex: '#0F172A',
    unlockCostXp: 130,
  },
  {
    id: 'arctic-white',
    name: 'Alpine Pearl RS',
    bodyHex: '#F1F5F9',
    accentHex: '#0EA5E9',
    trimHex: '#1E293B',
    unlockCostXp: 190,
  },
  {
    id: 'obsidian-gold',
    name: 'Championship Gold',
    bodyHex: '#18181B',
    accentHex: '#FACC15',
    trimHex: '#78350F',
    unlockCostXp: 270,
  },
  {
    id: 'neon-hyper',
    name: 'Hyper Magenta',
    bodyHex: '#BE185D',
    accentHex: '#22D3EE',
    trimHex: '#09090B',
    unlockCostXp: 350,
  },
  {
    id: 'jade-viper',
    name: 'Jade Viper GT',
    bodyHex: '#047857',
    accentHex: '#A7F3D0',
    trimHex: '#064E3B',
    unlockCostXp: 160,
  },
  {
    id: 'sunset-orange',
    name: 'Papaya Apex GT',
    bodyHex: '#F97316',
    accentHex: '#F8FAFC',
    trimHex: '#18181B',
    unlockCostXp: 230,
  },
  {
    id: 'stealth-silver',
    name: 'Silver Arrow Pro',
    bodyHex: '#CBD5E1',
    accentHex: '#EF4444',
    trimHex: '#1E293B',
    unlockCostXp: 310,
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
  selectedCarClass?: DriftCarClassId;
  selectedGameMode?: DriftGameMode;
  selectedAiDifficulty?: DriftAiDifficulty;
  selectedWeather?: DriftWeatherMode;
  selectedTimeOfDay?: DriftTimeOfDay;
  championshipWins?: number;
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
  eliminated?: boolean;
}

export interface DriftHudSnapshot {
  speedKmh: number;
  rpmRatio: number;
  gear: number;
  nitroPct: number;
  isDrifting: boolean;
  isDrafting: boolean;
  slipstreamPct: number;
  drsActive: boolean;
  tireWearPct: number;
  aeroHealthPct: number;
  inPitLane: boolean;
  pitProgressPct: number;
  pitStopsMade: number;
  eliminationCountdownSec: number;
  eliminatedCount: number;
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
  gameMode: DriftGameMode;
  carClass: DriftCarClassId;
  totalRaceMs: number;
  bestLapMs: number;
  driftScore: number;
  position: number;
  totalCars: number;
  standings: DriftStandingEntry[];
  isNewBestRace: boolean;
  isNewBestLap: boolean;
  playerEliminated?: boolean;
  pitStopsMade: number;
  xpEarned: number;
}
