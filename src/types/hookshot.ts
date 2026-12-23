export type HookshotBuiltInDistrictId =
  | 'dawn-terraces'
  | 'market-awnings'
  | 'harbor-cranes'
  | 'belfry-gorges'
  | 'lantern-viaduct'
  | 'cloudbreak-spire'
  | 'skyline-marathon'
  | 'pendulum-express'
  | 'awning-velocity'
  | 'obsidian-gauntlet';

export type HookshotDistrictId = HookshotBuiltInDistrictId | (string & {});

export type HookshotPaletteId =
  | 'dawn'
  | 'market'
  | 'harbor'
  | 'belfry'
  | 'lantern'
  | 'cloudbreak'
  | 'marathon';

export type HookshotMedal =
  | 'none'
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond';

export type HookshotOutfitId =
  | 'emerald-courier'
  | 'amber-express'
  | 'harbor-cobalt'
  | 'crimson-airmail'
  | 'twilight-gold'
  | 'frost-knit'
  | 'cyber-carbon'
  | 'magma-plate'
  | 'spider-hero';

export type HookshotOutfitTexture =
  | 'herringbone'
  | 'quilted'
  | 'nautical-stripe'
  | 'airmail-chevron'
  | 'damask-gold'
  | 'nordic-knit'
  | 'carbon-hex'
  | 'magma-cracks'
  | 'spider-web';

export type HookshotOutfitAccessory =
  | 'classic'
  | 'goggles'
  | 'captain-cap'
  | 'pilot-helmet'
  | 'crown'
  | 'beanie'
  | 'cyber-visor'
  | 'magma-horns'
  | 'spider-mask';

export interface HookshotOutfitDef {
  id: HookshotOutfitId;
  name: string;
  materialLabel: string;
  texture: HookshotOutfitTexture;
  accessory: HookshotOutfitAccessory;
  jacket: string;
  jacketShade: string;
  accent: string;
  scarf: string;
  scarfTip: string;
  satchel: string;
  rope: string;
  skinTone?: string;
  hairColor?: string;
  priceCoins: number;
  unlockCostXp: number;
}

export const HOOKSHOT_OUTFITS: HookshotOutfitDef[] = [
  {
    id: 'emerald-courier',
    name: 'Emerald Classic',
    materialLabel: 'Woven Twill Canvas',
    texture: 'herringbone',
    accessory: 'classic',
    jacket: '#0F7657',
    jacketShade: '#064E3B',
    accent: '#F59E0B',
    scarf: '#F59E0B',
    scarfTip: '#FCD34D',
    satchel: '#8D7B57',
    rope: '#D97706',
    priceCoins: 0,
    unlockCostXp: 0,
  },
  {
    id: 'amber-express',
    name: 'Amber Express',
    materialLabel: 'Diamond Quilted Puffer',
    texture: 'quilted',
    accessory: 'goggles',
    jacket: '#D97706',
    jacketShade: '#92400E',
    accent: '#FEF3C7',
    scarf: '#FEF3C7',
    scarfTip: '#F59E0B',
    satchel: '#57534E',
    rope: '#FDE68A',
    priceCoins: 80,
    unlockCostXp: 110,
  },
  {
    id: 'harbor-cobalt',
    name: 'Harbor Cobalt',
    materialLabel: 'Breton Nautical Knit',
    texture: 'nautical-stripe',
    accessory: 'captain-cap',
    jacket: '#1D4ED8',
    jacketShade: '#1E3A8A',
    accent: '#E0F2FE',
    scarf: '#38BDF8',
    scarfTip: '#E0F2FE',
    satchel: '#6B4F3B',
    rope: '#FBBF24',
    priceCoins: 120,
    unlockCostXp: 160,
  },
  {
    id: 'crimson-airmail',
    name: 'Crimson Airmail',
    materialLabel: 'Airmail Chevron Weave',
    texture: 'airmail-chevron',
    accessory: 'pilot-helmet',
    jacket: '#BE123C',
    jacketShade: '#881337',
    accent: '#FFF1F2',
    scarf: '#FFF1F2',
    scarfTip: '#FDA4AF',
    satchel: '#44403C',
    rope: '#F59E0B',
    priceCoins: 160,
    unlockCostXp: 220,
  },
  {
    id: 'frost-knit',
    name: 'Alpine Frost',
    materialLabel: 'Nordic Wool Sweater',
    texture: 'nordic-knit',
    accessory: 'beanie',
    jacket: '#3B82A6',
    jacketShade: '#1E4E6E',
    accent: '#F0F9FF',
    scarf: '#E0F2FE',
    scarfTip: '#7DD3FC',
    satchel: '#94A3B8',
    rope: '#BAE6FD',
    priceCoins: 220,
    unlockCostXp: 260,
  },
  {
    id: 'twilight-gold',
    name: 'Sovereign Gold',
    materialLabel: 'Royal Damask Brocade',
    texture: 'damask-gold',
    accessory: 'crown',
    jacket: '#1C1917',
    jacketShade: '#0C0A09',
    accent: '#FACC15',
    scarf: '#FACC15',
    scarfTip: '#FEF08A',
    satchel: '#78350F',
    rope: '#FDE047',
    priceCoins: 260,
    unlockCostXp: 300,
  },
  {
    id: 'cyber-carbon',
    name: 'Cyber Carbon',
    materialLabel: 'Carbon Hex & Circuits',
    texture: 'carbon-hex',
    accessory: 'cyber-visor',
    jacket: '#1E293B',
    jacketShade: '#0F172A',
    accent: '#22D3EE',
    scarf: '#06B6D4',
    scarfTip: '#A5F3FC',
    satchel: '#0E7490',
    rope: '#22D3EE',
    hairColor: '#0F172A',
    priceCoins: 300,
    unlockCostXp: 340,
  },
  {
    id: 'magma-plate',
    name: 'Obsidian Magma',
    materialLabel: 'Cracked Basalt Armor',
    texture: 'magma-cracks',
    accessory: 'magma-horns',
    jacket: '#27201E',
    jacketShade: '#14100E',
    accent: '#FB923C',
    scarf: '#EA580C',
    scarfTip: '#FDE047',
    satchel: '#451A03',
    rope: '#F97316',
    hairColor: '#1C1917',
    priceCoins: 360,
    unlockCostXp: 400,
  },
  {
    id: 'spider-hero',
    name: 'Spider-Man',
    materialLabel: 'Crimson & Cobalt Web Suit',
    texture: 'spider-web',
    accessory: 'spider-mask',
    jacket: '#DC2626',
    jacketShade: '#991B1B',
    accent: '#FFFFFF',
    scarf: '#DC2626',
    scarfTip: '#1D4ED8',
    satchel: '#1D4ED8',
    rope: '#F8FAFC',
    priceCoins: 150,
    unlockCostXp: 200,
  },
];

export type HookshotWebSkinId =
  | 'hemp-braid'
  | 'spider-silk'
  | 'iron-chain'
  | 'jungle-vine'
  | 'frost-crystal'
  | 'lightning-arc'
  | 'cyber-laser';

export interface HookshotWebSkinDef {
  id: HookshotWebSkinId;
  name: string;
  materialLabel: string;
  primary: string;
  secondary: string;
  glow: string;
  burstColor: string;
  priceCoins: number;
}

export const HOOKSHOT_WEB_SKINS: HookshotWebSkinDef[] = [
  {
    id: 'hemp-braid',
    name: 'Braided Hemp',
    materialLabel: 'Twisted Rope Strands',
    primary: '#D97706',
    secondary: '#92400E',
    glow: 'rgba(253, 224, 71, 0.75)',
    burstColor: '#FDE047',
    priceCoins: 0,
  },
  {
    id: 'spider-silk',
    name: 'Spider Web',
    materialLabel: 'Double-Helix Silk & Web',
    primary: '#F8FAFC',
    secondary: '#CBD5E1',
    glow: 'rgba(241, 245, 249, 0.85)',
    burstColor: '#F8FAFC',
    priceCoins: 100,
  },
  {
    id: 'iron-chain',
    name: 'Royal Chain',
    materialLabel: 'Interlocking Steel Links',
    primary: '#CBD5E1',
    secondary: '#475569',
    glow: 'rgba(251, 191, 36, 0.75)',
    burstColor: '#FCD34D',
    priceCoins: 140,
  },
  {
    id: 'jungle-vine',
    name: 'Thorn Vine',
    materialLabel: 'Woven Ivy & Leaves',
    primary: '#16A34A',
    secondary: '#14532D',
    glow: 'rgba(134, 239, 172, 0.7)',
    burstColor: '#86EFAC',
    priceCoins: 170,
  },
  {
    id: 'frost-crystal',
    name: 'Frost Shards',
    materialLabel: 'Glacial Ice Prisms',
    primary: '#BAE6FD',
    secondary: '#0284C7',
    glow: 'rgba(125, 211, 252, 0.85)',
    burstColor: '#E0F2FE',
    priceCoins: 200,
  },
  {
    id: 'lightning-arc',
    name: 'Storm Lightning',
    materialLabel: 'Crackling Plasma Arc',
    primary: '#E0F2FE',
    secondary: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.92)',
    burstColor: '#7DD3FC',
    priceCoins: 240,
  },
  {
    id: 'cyber-laser',
    name: 'Neon Circuit',
    materialLabel: 'Pulse Chevron Laser',
    primary: '#67E8F9',
    secondary: '#EC4899',
    glow: 'rgba(34, 211, 238, 0.9)',
    burstColor: '#67E8F9',
    priceCoins: 280,
  },
];

export function getHookshotOutfit(id: string): HookshotOutfitDef {
  return HOOKSHOT_OUTFITS.find((o) => o.id === id) ?? HOOKSHOT_OUTFITS[0];
}

export function getHookshotWebSkin(id: string): HookshotWebSkinDef {
  return HOOKSHOT_WEB_SKINS.find((w) => w.id === id) ?? HOOKSHOT_WEB_SKINS[0];
}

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
  isSpeedrun?: boolean;
  isCustom?: boolean;
  paletteId?: HookshotPaletteId;
  palette: HookshotSkyPalette;
  spawn: { x: number; y: number };
  goal: { x: number; y: number; w: number; h: number };
  deathY: number;
  worldWidth: number;
  medals: {
    bronze: number; // seconds
    silver: number;
    gold: number;
    platinum: number;
    diamond: number;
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
  coins: number;
  selectedDistrictId: HookshotDistrictId;
  selectedOutfitId: HookshotOutfitId;
  selectedWebId: HookshotWebSkinId;
  ownedOutfits: HookshotOutfitId[];
  ownedWebs: HookshotWebSkinId[];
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
  coinsEarned: number;
  maxCombo: number;
  ghost: HookshotGhostSample[];
}

export function getHookshotMedalRank(medal: HookshotMedal | 'author'): number {
  switch (medal) {
    case 'diamond':
    case 'author':
      return 5;
    case 'platinum':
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

export function resolveHookshotMedals(
  medals: Pick<HookshotLevelDef['medals'], 'bronze' | 'silver' | 'gold'> & {
    platinum?: number;
    diamond?: number;
  }
): HookshotLevelDef['medals'] {
  const gold = medals.gold;
  const platinum =
    typeof medals.platinum === 'number' && Number.isFinite(medals.platinum)
      ? medals.platinum
      : Math.round((gold * 0.84) * 10) / 10;
  const diamond =
    typeof medals.diamond === 'number' && Number.isFinite(medals.diamond)
      ? medals.diamond
      : Math.round((gold * 0.72) * 10) / 10;
  return {
    bronze: medals.bronze,
    silver: medals.silver,
    gold,
    platinum,
    diamond,
  };
}

export function computeHookshotMedal(
  timeSec: number,
  medals: HookshotLevelDef['medals']
): HookshotMedal {
  const m = resolveHookshotMedals(medals);
  if (timeSec <= m.diamond) return 'diamond';
  if (timeSec <= m.platinum) return 'platinum';
  if (timeSec <= m.gold) return 'gold';
  if (timeSec <= m.silver) return 'silver';
  if (timeSec <= m.bronze) return 'bronze';
  return 'none';
}

export function getHookshotNextTargetMedal(
  bestMedal: HookshotMedal,
  medals: HookshotLevelDef['medals']
): { medal: Exclude<HookshotMedal, 'none'>; timeSec: number } {
  const m = resolveHookshotMedals(medals);
  switch (bestMedal) {
    case 'none':
    case 'bronze':
    case 'silver':
      return { medal: 'gold', timeSec: m.gold };
    case 'gold':
      return { medal: 'platinum', timeSec: m.platinum };
    case 'platinum':
    case 'diamond':
      return { medal: 'diamond', timeSec: m.diamond };
  }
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
