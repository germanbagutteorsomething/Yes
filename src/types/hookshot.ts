export type HookshotDistrictId =
  | 'dawn-terraces'
  | 'market-awnings'
  | 'harbor-cranes'
  | 'belfry-gorges'
  | 'lantern-viaduct'
  | 'cloudbreak-spire';

export type HookshotMedal = 'none' | 'bronze' | 'silver' | 'gold' | 'author';

export type HookshotOutfitId =
  | 'emerald-courier'
  | 'amber-express'
  | 'harbor-cobalt'
  | 'crimson-airmail'
  | 'twilight-gold';

export interface HookshotOutfitDef {
  id: HookshotOutfitId;
  name: string;
  jacket: string;
  jacketShade: string;
  scarf: string;
  scarfTip: string;
  satchel: string;
  rope: string;
  unlockCostXp: number;
}

export const HOOKSHOT_OUTFITS: HookshotOutfitDef[] = [
  {
    id: 'emerald-courier',
    name: 'Emerald Classic',
    jacket: '#0F7657',
    jacketShade: '#064E3B',
    scarf: '#F59E0B',
    scarfTip: '#FCD34D',
    satchel: '#8D7B57',
    rope: '#D97706',
    unlockCostXp: 0,
  },
  {
    id: 'amber-express',
    name: 'Amber Express',
    jacket: '#D97706',
    jacketShade: '#92400E',
    scarf: '#FEF3C7',
    scarfTip: '#F59E0B',
    satchel: '#57534E',
    rope: '#FDE68A',
    unlockCostXp: 110,
  },
  {
    id: 'harbor-cobalt',
    name: 'Harbor Cobalt',
    jacket: '#1D4ED8',
    jacketShade: '#1E3A8A',
    scarf: '#38BDF8',
    scarfTip: '#E0F2FE',
    satchel: '#6B4F3B',
    rope: '#FBBF24',
    unlockCostXp: 160,
  },
  {
    id: 'crimson-airmail',
    name: 'Crimson Airmail',
    jacket: '#BE123C',
    jacketShade: '#881337',
    scarf: '#FFF1F2',
    scarfTip: '#FDA4AF',
    satchel: '#44403C',
    rope: '#F59E0B',
    unlockCostXp: 220,
  },
  {
    id: 'twilight-gold',
    name: 'Sovereign Gold',
    jacket: '#1C1917',
    jacketShade: '#0C0A09',
    scarf: '#FACC15',
    scarfTip: '#FEF08A',
    satchel: '#78350F',
    rope: '#FDE047',
    unlockCostXp: 300,
  },
];

export interface HookshotPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
  style?: 'terracotta' | 'sandstone' | 'slate' | 'steel' | 'bridge';
  crumble?: boolean;
  awning?: boolean; // bouncy rooftop awning on top
  bounceVelocity?: number;
}

export interface HookshotAnchor {
  x: number;
  y: number;
  radius?: number; // grapple lock radius override
  kind?: 'bell' | 'crane' | 'lantern' | 'ring';
}

export interface HookshotUpdraft {
  x: number;
  y: number; // top of updraft
  w: number;
  h: number;
  force: number; // upward acceleration
}

export interface HookshotParcel {
  id: string;
  x: number;
  y: number;
}

export interface HookshotHazard {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'steam' | 'barrier';
  phase?: number; // optional moving/pulsing offset
  period?: number;
}

export interface HookshotSkyPalette {
  top: string;
  mid: string;
  bottom: string;
  sun: string;
  sunGlow: string;
  cloud: string;
  farCity: string;
  midCity: string;
  water: string;
  roofAccent: string;
  windowGlow: string;
}

export interface HookshotLevelDef {
  id: HookshotDistrictId;
  order: number;
  name: string;
  subtitle: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert';
  palette: HookshotSkyPalette;
  spawn: { x: number; y: number };
  goal: { x: number; y: number; w: number; h: number };
  deathY: number;
  worldWidth: number;
  medals: {
    bronze: number; // seconds
    silver: number;
    gold: number;
    author: number;
  };
  tip?: string;
  platforms: HookshotPlatform[];
  anchors: HookshotAnchor[];
  updrafts?: HookshotUpdraft[];
  parcels: HookshotParcel[];
  hazards?: HookshotHazard[];
}

export interface HookshotGhostSample {
  t: number;
  x: number;
  y: number;
  hooked: boolean;
  ax: number;
  ay: number;
}

export interface HookshotLevelRecord {
  bestTimeSec: number;
  bestMedal: HookshotMedal;
  bestParcels: number;
  runsCompleted: number;
  ghost?: HookshotGhostSample[];
}

export interface HookshotProgressStats {
  deliveriesCompleted: number;
  totalAttempts: number;
  totalParcels: number;
  bestSpeedKmh: number;
  selectedDistrictId: HookshotDistrictId;
  selectedOutfitId: HookshotOutfitId;
  records: Partial<Record<HookshotDistrictId, HookshotLevelRecord>>;
}

export interface HookshotHudSnapshot {
  elapsedSec: number;
  speedKmh: number;
  parcelsCollected: number;
  parcelsTotal: number;
  hooked: boolean;
  hasTarget: boolean;
  comboCount: number;
  progressPct: number;
  pbDeltaSec: number | null;
}

export interface HookshotRunResult {
  districtId: HookshotDistrictId;
  timeSec: number;
  medal: HookshotMedal;
  isNewBest: boolean;
  isNewMedal: boolean;
  pbDeltaSec: number | null;
  parcelsCollected: number;
  parcelsTotal: number;
  peakSpeedKmh: number;
  xpEarned: number;
  maxCombo: number;
  ghost: HookshotGhostSample[];
}

export function getHookshotMedalRank(medal: HookshotMedal): number {
  switch (medal) {
    case 'author':
      return 4;
    case 'gold':
      return 3;
    case 'silver':
      return 2;
    case 'bronze':
      return 1;
    default:
      return 0;
  }
}

export function computeHookshotMedal(
  timeSec: number,
  medals: HookshotLevelDef['medals']
): HookshotMedal {
  if (timeSec <= medals.author) return 'author';
  if (timeSec <= medals.gold) return 'gold';
  if (timeSec <= medals.silver) return 'silver';
  if (timeSec <= medals.bronze) return 'bronze';
  return 'none';
}

export function formatHookshotTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(
    hundredths
  ).padStart(2, '0')}`;
}
