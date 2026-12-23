export type PixelpfadBiome = 'meadow' | 'cave' | 'desert' | 'ice';

export type PixelpfadGameState =
  | 'TITLE_MENU'
  | 'LEVEL_SELECT'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_COMPLETE'
  | 'GAME_OVER';

export type PixelpfadPowerState = 'small' | 'big' | 'ember' | 'ice';

export type PixelpfadEnemyKind = 'slime' | 'shell' | 'flyer' | 'hopper' | 'spiky';

export type PixelpfadPowerupKind =
  | 'berry'   // Riesen-Pilz (Wachstum)
  | 'ember'   // Glut-Pilz (Glutbälle)
  | 'ice'     // Eis-Pilz (Frostbälle frieren Gegner ein)
  | 'mega'    // Mega-Pilz (Gigantisch, zerstört Blöcke & Gegner)
  | 'mini'    // Mini-Pilz (Winzig, federleicht & supersprung)
  | 'oneup'   // 1-UP-Pilz (+1 Leben)
  | 'jump'    // Sprung-Pilz (Super- & Doppelsprung)
  | 'magnet'  // Magnet-Pilz (Münz-Magnet)
  | 'speed'   // Turbo-Pilz (Tempo-Boost)
  | 'star'    // Stern (Unbesiegbar)
  | 'heart';  // Herz-Elixier (+1 Leben)

export type PixelpfadTileChar =
  | '.' // Luft
  | '#' // Boden (Oberfläche + Füllung je nach Nachbar)
  | 'B' // Ziegelstein (zerbrechlich wenn Groß)
  | 'Q' // Fragezeichenblock mit Münze
  | 'P' // Fragezeichenblock mit Power-up (Riesen-Pilz -> Glut-Pilz)
  | 'S' // Fragezeichenblock mit Stern
  | 'H' // Versteckter / Bonus 1-UP Block (Herz-Elixier)
  | 'U' // Fragezeichenblock mit 1-UP-Pilz
  | 'V' // Fragezeichenblock mit Sprung-Pilz (Doppelsprung)
  | 'N' // Fragezeichenblock mit Magnet-Pilz (Münz-Magnet)
  | 'Z' // Fragezeichenblock mit Turbo-Pilz (Tempo-Boost)
  | 'O' // Fragezeichenblock mit Mega-Pilz (Gigant-Power)
  | 'I' // Fragezeichenblock mit Mini-Pilz (Winzig & federleicht)
  | 'L' // Fragezeichenblock mit Eis-Pilz (Frostbälle)
  | 'R' // Fragezeichenblock mit Feuer-Pilz (immer Feuerbälle!)
  | 'M' // Fester Metall-/Steinblock (unzerstörbar)
  | '=' // Halbdurchlässige Holz-/Wolkenplattform
  | 'T' // Rohr/Säule Körper links (mit 't' rechts, 'U'/'u' Kappe)
  | 'W' // Bonus-Eingangsrohr (mit Pfeil nach unten benutzbar)
  | 'E' // Bonus-Ausgangsrohr (zurück ins Hauptlevel)
  | 'C' // Münze in der Luft
  | 'G' // Münze in versteckter Reihe / Bonuswert
  | 'K' // Checkpoint-Laterne
  | 'F' // Zielflagge
  | '^' // Stacheln / Gefahr
  | 'J' // Feder-Sprungbrett
  | 'A'; // Goldener Brücken-Hebel hinter dem Boss

export interface MovingPlatformDef {
  tx: number;
  ty: number;
  widthTiles: number;
  axis: 'x' | 'y';
  rangeTiles: number;
  speed: number;
  phase?: number;
}

export interface CrumbleBlockDef {
  tx: number;
  ty: number;
}

export interface EnemySpawnDef {
  kind: PixelpfadEnemyKind;
  tx: number;
  ty: number;
  patrolTiles?: number;
  dir?: -1 | 1;
}

export interface WarpDef {
  tx: number;
  ty: number;
  widthTiles: number;
  targetZone: 'bonus' | 'main';
  targetTx: number;
  targetTy: number;
}

export interface LevelZoneData {
  width: number;
  height: number;
  rows: string[];
  movingPlatforms: MovingPlatformDef[];
  crumbleBlocks: CrumbleBlockDef[];
  enemies: EnemySpawnDef[];
  warps: WarpDef[];
  spawnTx: number;
  spawnTy: number;
}

export interface PixelpfadLevelDef {
  id: string;
  index: number; // 0..3
  worldLabel: string; // e.g. "1-1"
  name: string;
  subtitle: string;
  biome: PixelpfadBiome;
  timeLimitSec: number;
  coinTarget: number;
  difficulty: 'Leicht' | 'Mittel' | 'Knifflig' | 'Experte';
  accentHex: string;
  isBossLevel?: boolean;
  bossName?: string;
  bossHp?: number;
  main: LevelZoneData;
  bonus: LevelZoneData;
}

export interface PixelpfadHudSnapshot {
  gameState: PixelpfadGameState;
  levelIndex: number;
  worldLabel: string;
  levelName: string;
  biome: PixelpfadBiome;
  inBonus: boolean;
  bonusFound: boolean;
  nearWarp: boolean;
  score: number;
  highScore: number;
  coins: number;
  levelCoins: number;
  levelCoinTotal: number;
  lives: number;
  maxLives: number;
  timeLeft: number;
  powerState: PixelpfadPowerState;
  starTimeLeft: number;
  jumpTimeLeft: number;
  magnetTimeLeft: number;
  speedTimeLeft: number;
  megaTimeLeft: number;
  miniTimeLeft: number;
  dashCooldownRatio: number; // 0 = ready, 1 = full cooldown
  enemiesDefeated: number;
  checkpointReached: boolean;
  progressPct: number; // 0..100
  comboCount: number;
  // Boss fight state
  bossActive: boolean;
  bossDefeated: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  // Level complete summary
  clearTimeBonus: number;
  clearCoinBonus: number;
  clearStars: number;
  isNewBest: boolean;
  // Audio
  musicEnabled: boolean;
  sfxEnabled: boolean;
}

export interface PixelpfadLevelRecord {
  bestScore: number;
  bestCoins: number;
  bestStars: number;
  completed: boolean;
  bonusFound: boolean;
  bestTimeMs?: number;
}

export interface PixelpfadProgressStats {
  highScore: number;
  totalCoins: number;
  totalRuns: number;
  totalClears: number;
  totalEnemiesDefeated: number;
  unlockedLevel: number; // highest level index reached (0..3)
  levels: Record<string, PixelpfadLevelRecord>;
  musicEnabled: boolean;
  sfxEnabled: boolean;
}

export interface PixelpfadInputState {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashHeld: boolean;
  dashPressed: boolean;
  powerPressed: boolean;
}
