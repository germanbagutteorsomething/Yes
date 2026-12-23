export type MetroDashPhase = 'menu' | 'playing' | 'paused' | 'gameover';

export type MetroDashPowerUpKind =
  | 'magnet'
  | 'jetpack'
  | 'sneakers'
  | 'multiplier'
  | 'hoverboard';

export type MetroDashSkinId =
  | 'street-emerald'
  | 'sunset-coral'
  | 'cobalt-rush'
  | 'gold-express'
  | 'midnight-violet';

export interface MetroDashSkinDef {
  id: MetroDashSkinId;
  name: string;
  costCoins: number;
  hoodieHex: string;
  capHex: string;
  pantsHex: string;
  shoeHex: string;
  boardHex: string;
  boardGlowHex: string;
}

export const METRO_DASH_SKINS: MetroDashSkinDef[] = [
  {
    id: 'street-emerald',
    name: 'Emerald Runner',
    costCoins: 0,
    hoodieHex: '#10b981',
    capHex: '#0f172a',
    pantsHex: '#1e3a8a',
    shoeHex: '#ef4444',
    boardHex: '#10b981',
    boardGlowHex: '#6ee7b7',
  },
  {
    id: 'sunset-coral',
    name: 'Sunset Coral',
    costCoins: 150,
    hoodieHex: '#f97316',
    capHex: '#fef08a',
    pantsHex: '#1e293b',
    shoeHex: '#38bdf8',
    boardHex: '#fb7185',
    boardGlowHex: '#fda4af',
  },
  {
    id: 'cobalt-rush',
    name: 'Cobalt Rush',
    costCoins: 300,
    hoodieHex: '#0284c7',
    capHex: '#f8fafc',
    pantsHex: '#0f172a',
    shoeHex: '#facc15',
    boardHex: '#38bdf8',
    boardGlowHex: '#bae6fd',
  },
  {
    id: 'midnight-violet',
    name: 'Midnight Violet',
    costCoins: 500,
    hoodieHex: '#7c3aed',
    capHex: '#f472b6',
    pantsHex: '#18181b',
    shoeHex: '#2dd4bf',
    boardHex: '#a855f7',
    boardGlowHex: '#e9d5ff',
  },
  {
    id: 'gold-express',
    name: 'Gold Express',
    costCoins: 900,
    hoodieHex: '#eab308',
    capHex: '#18181b',
    pantsHex: '#27272a',
    shoeHex: '#f59e0b',
    boardHex: '#facc15',
    boardGlowHex: '#fef08a',
  },
];

export interface MetroDashActivePowerUp {
  kind: Exclude<MetroDashPowerUpKind, 'hoverboard'> | 'hoverboard';
  remainingSec: number;
  durationSec: number;
}

export interface MetroDashHudSnapshot {
  phase: MetroDashPhase;
  score: number;
  distanceM: number;
  coins: number;
  multiplier: number;
  speedKmh: number;
  hoverboards: number;
  hoverboardActive: boolean;
  inspectorClose: boolean;
  activePowerUps: MetroDashActivePowerUp[];
  crashReason: 'train' | 'barrier' | 'caught' | null;
  isNewBest: boolean;
}

export interface MetroDashProgressStats {
  highScore: number;
  bestDistanceM: number;
  totalCoins: number;
  totalRuns: number;
  hoverboards: number;
  unlockedSkins: MetroDashSkinId[];
  equippedSkin: MetroDashSkinId;
  soundEnabled: boolean;
  musicEnabled: boolean;
}

export const METRO_DASH_HOVERBOARD_COST = 40;
export const METRO_DASH_POWERUP_DURATIONS = {
  magnet: 10,
  jetpack: 8,
  sneakers: 10,
  multiplier: 12,
  hoverboard: 14,
} as const;
