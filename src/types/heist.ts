export type HeistWeaponId = 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'launcher';

export type HeistVehicleId = 'coupe' | 'muscle' | 'armored';

export type HeistPhase = 'ready' | 'playing' | 'paused' | 'busted';

export type HeistCameraMode = 'chase' | 'first-person' | 'tactical';

export type HeistCopClass = 'patrol' | 'shield' | 'sniper' | 'swat' | 'juggernaut';

export type HeistGadgetId = 'emp' | 'smoke' | 'c4';

export interface HeistGadgetSpec {
  id: HeistGadgetId;
  name: string;
  shortName: string;
  maxCharges: number;
  rechargeSec: number;
  accentHex: string;
  hint: string;
}

export const HEIST_GADGET_ORDER: HeistGadgetId[] = ['emp', 'smoke', 'c4'];

export const HEIST_GADGETS: Record<HeistGadgetId, HeistGadgetSpec> = {
  emp: {
    id: 'emp',
    name: 'EMP Pulse',
    shortName: 'EMP',
    maxCharges: 2,
    rechargeSec: 17,
    accentHex: '#38bdf8',
    hint: 'Stalls cop cars 4.5s & strips Riot Shields',
  },
  smoke: {
    id: 'smoke',
    name: 'Smoke Screen',
    shortName: 'Smoke',
    maxCharges: 2,
    rechargeSec: 15,
    accentHex: '#94a3b8',
    hint: 'Breaks Sniper/Chopper lock & cuts cop aim',
  },
  c4: {
    id: 'c4',
    name: 'C4 Satchel',
    shortName: 'C4',
    maxCharges: 2,
    rechargeSec: 19,
    accentHex: '#f97316',
    hint: 'Throw & press [X] again to detonate',
  },
};

export type BlackMarketItemId =
  | 'armor-pack'
  | 'heavy-ammo'
  | 'gadget-pack'
  | 'bulletproof-tires'
  | 'double-cash';

export interface BlackMarketItemSpec {
  id: BlackMarketItemId;
  label: string;
  shortLabel: string;
  cost: number;
  desc: string;
  accentHex: string;
}

export const BLACK_MARKET_ITEMS: BlackMarketItemSpec[] = [
  {
    id: 'armor-pack',
    label: 'Trauma & Kevlar',
    shortLabel: 'HP+Armor',
    cost: 350,
    desc: 'Full HP + Full Armor',
    accentHex: '#38bdf8',
  },
  {
    id: 'heavy-ammo',
    label: 'Heavy Arsenal Drop',
    shortLabel: 'Guns/Ammo',
    cost: 450,
    desc: 'Unlock next gun + full ammo',
    accentHex: '#facc15',
  },
  {
    id: 'gadget-pack',
    label: 'Tactical Gadgets',
    shortLabel: 'Gadgets',
    cost: 300,
    desc: 'Refill EMP, Smoke & C4',
    accentHex: '#a78bfa',
  },
  {
    id: 'bulletproof-tires',
    label: 'Run-Flat + Repair',
    shortLabel: 'Armor Tires',
    cost: 500,
    desc: '45s spike immunity + car repair',
    accentHex: '#34d399',
  },
  {
    id: 'double-cash',
    label: '2x Black Cash',
    shortLabel: '2x Cash',
    cost: 700,
    desc: '45s double loot & bounties',
    accentHex: '#f43f5e',
  },
];

export interface HeistWeaponSpec {
  id: HeistWeaponId;
  name: string;
  shortName: string;
  keyLabel: string;
  damage: number;
  fireRateSec: number;
  bulletSpeed: number;
  pellets: number;
  spreadRad: number;
  adsSpreadMul: number;
  adsZoomFov: number;
  recoilKick: number;
  critMul: number;
  splashRadius: number;
  isAuto: boolean;
  range: number;
  magSize: number;
  reloadSec: number;
  reserveMax: number; // -1 = unlimited
  tracerColor: number;
  accentHex: string;
  unlockHint: string;
}

export const HEIST_WEAPONS: Record<HeistWeaponId, HeistWeaponSpec> = {
  pistol: {
    id: 'pistol',
    name: 'Tactical 9mm',
    shortName: '9mm',
    keyLabel: '1',
    damage: 36,
    fireRateSec: 0.21,
    bulletSpeed: 76,
    pellets: 1,
    spreadRad: 0.028,
    adsSpreadMul: 0.35,
    adsZoomFov: 52,
    recoilKick: 0.032,
    critMul: 1.75,
    splashRadius: 0,
    isAuto: false,
    range: 48,
    magSize: 14,
    reloadSec: 0.9,
    reserveMax: -1,
    tracerColor: 0xfef08a,
    accentHex: '#facc15',
    unlockHint: 'Starter sidearm',
  },
  smg: {
    id: 'smg',
    name: 'Vector SMG',
    shortName: 'SMG',
    keyLabel: '2',
    damage: 22,
    fireRateSec: 0.075,
    bulletSpeed: 82,
    pellets: 1,
    spreadRad: 0.068,
    adsSpreadMul: 0.42,
    adsZoomFov: 53,
    recoilKick: 0.022,
    critMul: 1.65,
    splashRadius: 0,
    isAuto: true,
    range: 42,
    magSize: 34,
    reloadSec: 1.1,
    reserveMax: 204,
    tracerColor: 0x38bdf8,
    accentHex: '#38bdf8',
    unlockHint: 'Heist #1 or Crate',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Combat Shotgun',
    shortName: 'Shotgun',
    keyLabel: '3',
    damage: 24,
    fireRateSec: 0.56,
    bulletSpeed: 68,
    pellets: 7,
    spreadRad: 0.19,
    adsSpreadMul: 0.58,
    adsZoomFov: 56,
    recoilKick: 0.095,
    critMul: 1.5,
    splashRadius: 0,
    isAuto: false,
    range: 28,
    magSize: 8,
    reloadSec: 1.28,
    reserveMax: 56,
    tracerColor: 0xf97316,
    accentHex: '#fb923c',
    unlockHint: 'Heist #2 or Crate',
  },
  rifle: {
    id: 'rifle',
    name: 'Spec-Ops Carbine',
    shortName: 'Carbine',
    keyLabel: '4',
    damage: 44,
    fireRateSec: 0.115,
    bulletSpeed: 96,
    pellets: 1,
    spreadRad: 0.032,
    adsSpreadMul: 0.3,
    adsZoomFov: 46,
    recoilKick: 0.038,
    critMul: 1.85,
    splashRadius: 0,
    isAuto: true,
    range: 64,
    magSize: 30,
    reloadSec: 1.2,
    reserveMax: 180,
    tracerColor: 0x34d399,
    accentHex: '#34d399',
    unlockHint: 'Heist #3 or SWAT Drop',
  },
  sniper: {
    id: 'sniper',
    name: 'Apex Marksman',
    shortName: 'Sniper',
    keyLabel: '5',
    damage: 135,
    fireRateSec: 0.78,
    bulletSpeed: 135,
    pellets: 1,
    spreadRad: 0.016,
    adsSpreadMul: 0.12,
    adsZoomFov: 28,
    recoilKick: 0.12,
    critMul: 2.25,
    splashRadius: 0,
    isAuto: false,
    range: 110,
    magSize: 6,
    reloadSec: 1.45,
    reserveMax: 36,
    tracerColor: 0xe879f9,
    accentHex: '#e879f9',
    unlockHint: 'Sniper Drop or Heist #4',
  },
  launcher: {
    id: 'launcher',
    name: 'RPG Launcher',
    shortName: 'RPG',
    keyLabel: '6',
    damage: 195,
    fireRateSec: 1.05,
    bulletSpeed: 48,
    pellets: 1,
    spreadRad: 0.02,
    adsSpreadMul: 0.4,
    adsZoomFov: 48,
    recoilKick: 0.14,
    critMul: 1.25,
    splashRadius: 6.8,
    isAuto: false,
    range: 75,
    magSize: 3,
    reloadSec: 1.75,
    reserveMax: 12,
    tracerColor: 0xf43f5e,
    accentHex: '#fb7185',
    unlockHint: 'Armored Convoy / Supply',
  },
};

export const HEIST_WEAPON_ORDER: HeistWeaponId[] = [
  'pistol',
  'smg',
  'shotgun',
  'rifle',
  'sniper',
  'launcher',
];

export interface HeistVehicleSpec {
  id: HeistVehicleId;
  name: string;
  maxSpeed: number;
  accel: number;
  turnRate: number;
  maxHp: number;
  radius: number;
  ramDamage: number;
}

export const HEIST_VEHICLE_SPECS: Record<HeistVehicleId, HeistVehicleSpec> = {
  coupe: {
    id: 'coupe',
    name: 'Street Coupe',
    maxSpeed: 30,
    accel: 36,
    turnRate: 3.15,
    maxHp: 190,
    radius: 1.9,
    ramDamage: 70,
  },
  muscle: {
    id: 'muscle',
    name: 'Crimson Muscle',
    maxSpeed: 35,
    accel: 40,
    turnRate: 2.9,
    maxHp: 245,
    radius: 2.0,
    ramDamage: 95,
  },
  armored: {
    id: 'armored',
    name: 'Armored SUV',
    maxSpeed: 27,
    accel: 30,
    turnRate: 2.45,
    maxHp: 400,
    radius: 2.25,
    ramDamage: 145,
  },
};

export interface HeistSiteDefinition {
  id: string;
  name: string;
  district: string;
  reward: number;
  captureSec: number;
  x: number;
  z: number;
  accentHex: string;
  preferredKind: HeistContractKind;
}

export interface PayNSpraySite {
  id: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
}

export interface HeistWeaponStateSnapshot {
  unlocked: boolean;
  mag: number;
  reserve: number;
  reloading: boolean;
  reloadPct: number;
}

export interface HeistGadgetStateSnapshot {
  charges: number;
  maxCharges: number;
  rechargePct: number;
}

export type HeistContractKind = 'bank-heist' | 'metro-train' | 'armored-convoy' | 'casino-vault';

export interface HeistUpgrades {
  engineLevel: number; // 0..4
  armorLevel: number; // 0..4
  handlingLevel: number; // 0..4
  starterCar: HeistVehicleId;
}

export const HEIST_UPGRADE_MAX_LEVEL = 4;
export const HEIST_UPGRADE_COSTS = [1200, 2600, 4800, 8200] as const;

export const HEIST_CAR_UNLOCK_COSTS: Record<HeistVehicleId, number> = {
  coupe: 0,
  muscle: 2400,
  armored: 4800,
};

export function getHeistUpgradeStats(upgrades: HeistUpgrades) {
  const eng = Math.max(0, Math.min(HEIST_UPGRADE_MAX_LEVEL, upgrades.engineLevel));
  const arm = Math.max(0, Math.min(HEIST_UPGRADE_MAX_LEVEL, upgrades.armorLevel));
  const hnd = Math.max(0, Math.min(HEIST_UPGRADE_MAX_LEVEL, upgrades.handlingLevel));
  return {
    speedMul: 1 + eng * 0.08,
    accelMul: 1 + eng * 0.1,
    carHpMul: 1 + arm * 0.16,
    maxPlayerHp: 100 + arm * 15,
    maxPlayerArmor: 100 + arm * 20,
    startArmor: 35 + arm * 18,
    turnMul: 1 + hnd * 0.09,
    nitroRegenMul: 1 + hnd * 0.22,
  };
}

export interface HeistHudSnapshot {
  score: number;
  cash: number;
  carryingLoot: number;
  survivalSec: number;
  heistsCompleted: number;
  copsDown: number;
  wantedStars: number;
  heatPct: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  dashReadyPct: number;
  nitroPct: number;
  vehicleBoostActive: boolean;
  tireDamageSec: number;
  pitCount: number;
  inVehicle: boolean;
  vehicleName: string;
  vehicleHp: number;
  vehicleMaxHp: number;
  vehicleSpeedKmh: number;
  isDrifting: boolean;
  isAirborne: boolean;
  cameraMode: HeistCameraMode;
  pointerLocked: boolean;
  isAiming: boolean;
  reticleSpreadPx: number;
  hitmarkerNonce: number;
  hitmarkerCrit: boolean;
  activeReloadWindow: boolean;
  activeReloadBoostSec: number;
  nearVehiclePrompt: string | null;
  payNSprayCooldownSec: number;
  nearestPayNSprayMeters: number;
  heistStreak: number;
  escapeTimerSec: number;
  drillSurgeWindow: boolean;
  drillNeedlePct: number;
  activeGadgetId: HeistGadgetId;
  gadgets: Record<HeistGadgetId, HeistGadgetStateSnapshot>;
  c4Planted: boolean;
  inSmokeCover: boolean;
  nearBlackMarket: boolean;
  bulletproofTiresSec: number;
  doubleCashSec: number;
  juggernautActive: boolean;
  juggernautHpPct: number;
  activeWeaponId: HeistWeaponId;
  weapons: Record<HeistWeaponId, HeistWeaponStateSnapshot>;
  activeHeist: {
    name: string;
    district: string;
    contractKind: HeistContractKind;
    stage: 'breach' | 'escape';
    phaseLabel: string;
    actionHint: string;
    reward: number;
    progressPct: number;
    targetHpPct: number | null;
    bonusLootCount: number;
    distanceMeters: number;
    dx: number;
    dz: number;
  } | null;
  calloutText: string;
  calloutTone: 'loot' | 'heat' | 'weapon' | 'danger';
  calloutNonce: number;
  damageFlashNonce: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapCops: Array<{ x: number; z: number; isVehicle: boolean; copClass?: HeistCopClass }>;
  minimapCars: Array<{ x: number; z: number }>;
  minimapTraffic: Array<{ x: number; z: number }>;
  minimapPickups: Array<{ x: number; z: number; kind: 'medkit' | 'armor' | 'weapon' | 'cash' | 'gold' }>;
  minimapRoadblocks: Array<{ x: number; z: number }>;
  minimapPayNSprays: Array<{ x: number; z: number }>;
  minimapBoat: { x: number; z: number } | null;
  minimapBlackMarket: { x: number; z: number } | null;
  minimapTrain: { x: number; z: number } | null;
}

export interface HeistRunSummary {
  score: number;
  cash: number;
  survivalSec: number;
  heistsCompleted: number;
  copsDown: number;
  maxWantedStars: number;
  pitCount: number;
}

export interface HeistInputState {
  moveX: number;
  moveY: number;
  aimActive: boolean;
  aimX: number;
  aimY: number;
  aiming: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
  firing: boolean;
  sprint: boolean;
  handbrake: boolean;
  interactQueued: boolean;
  reloadQueued: boolean;
  surgeQueued: boolean;
  rerollJobQueued: boolean;
  gadgetDeployQueued: boolean;
  gadgetCycleQueued: boolean;
  gadgetSelectQueued: HeistGadgetId | null;
  blackMarketBuyQueued: BlackMarketItemId | null;
  weaponQueued: HeistWeaponId | null;
}

export interface StoredHeistProgress {
  bestScore: number;
  bestCash: number;
  bestSurvivalSec: number;
  bestHeists: number;
  bestCopsDown: number;
  runsPlayed: number;
  walletCash: number;
  unlockedStarterCars: HeistVehicleId[];
  upgrades: HeistUpgrades;
}
