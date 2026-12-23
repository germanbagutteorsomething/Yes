import { PIXELPFAD_LEVELS } from '../data/pixelpfadLevels';
import type {
  LevelZoneData,
  PixelpfadBiome,
  PixelpfadEnemyKind,
  PixelpfadGameState,
  PixelpfadHudSnapshot,
  PixelpfadInputState,
  PixelpfadLevelDef,
  PixelpfadPowerState,
  PixelpfadPowerupKind,
} from '../types/pixelpfad';
import { triggerHaptic } from '../utils/haptics';
import { pixelpfadAudio } from '../utils/pixelpfadAudio';
import {
  BIOME_PALETTES,
  drawBoss,
  drawBossSwitch,
  drawCoin,
  drawEnemy,
  drawLumo,
  drawPipeCap,
  drawPowerup,
  drawTile,
  TILE_SIZE,
} from '../utils/pixelpfadSprites';

const WORLD_H = 15 * TILE_SIZE; // 480
const GRAVITY = 1720;
const MAX_FALL_SPEED = 760;
const JUMP_VY = -610;
const SPRING_VY = -850;
const STOMP_VY = -420;
const PLAYER_W_SMALL = 22;
const PLAYER_H_SMALL = 28;
const PLAYER_W_BIG = 24;
const PLAYER_H_BIG = 40;
const PLAYER_W_MEGA = 38;
const PLAYER_H_MEGA = 62;
const PLAYER_W_MINI = 14;
const PLAYER_H_MINI = 18;
const MAX_LIVES = 5;
const DASH_DURATION = 0.16;
const DASH_COOLDOWN = 0.85;

interface ActiveMovingPlatform {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  axis: 'x' | 'y';
  rangePx: number;
  speed: number;
  phase: number;
}

interface ActiveCrumble {
  tx: number;
  ty: number;
  x: number;
  y: number;
  state: 'solid' | 'shaking' | 'fallen';
  timer: number;
}

interface ActiveEnemy {
  id: number;
  kind: PixelpfadEnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  baseY: number;
  minX: number;
  maxX: number;
  facing: -1 | 1;
  onGround: boolean;
  tucked: boolean;
  shellSpeed: number;
  squashedTimer: number;
  frozenTimer: number;
  alive: boolean;
  hopTimer: number;
  animOffset: number;
}

interface ActivePowerup {
  kind: PixelpfadPowerupKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  emergeY: number;
  emerging: boolean;
}

interface Fireball {
  kind: 'fire' | 'ice';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface PulseRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

interface BossState {
  exists: boolean;
  active: boolean;
  defeated: boolean;
  fallingOut: boolean;
  switchActivated: boolean;
  bridgeCollapseTimer: number;
  bridgeNextTx: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  facing: -1 | 1;
  hurtTimer: number;
  attackTimer: number;
  jumpTimer: number;
  roarTimer: number;
  arenaMinX: number;
  arenaMaxX: number;
  bridgeTy: number;
  bridgeStartTx: number;
  bridgeEndTx: number;
}

interface BossFlame {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface BumpTile {
  tx: number;
  ty: number;
  timer: number;
}

interface CoinPop {
  x: number;
  y: number;
  vy: number;
  life: number;
}

interface GhostTrail {
  x: number;
  y: number;
  w: number;
  h: number;
  facing: -1 | 1;
  power: PixelpfadPowerState;
  life: number;
}

interface AmbientFlake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: PixelpfadHudSnapshot) => void;
  onLevelComplete: (payload: {
    levelId: string;
    levelIndex: number;
    score: number;
    coins: number;
    stars: number;
    enemiesDefeated: number;
    bonusFound: boolean;
    timeBonus: number;
    coinBonus: number;
    clearTimeMs: number;
  }) => void;
  onGameOver: (payload: {
    levelId: string;
    levelIndex: number;
    score: number;
    coins: number;
    enemiesDefeated: number;
  }) => void;
}

function isSolidChar(ch: string): boolean {
  return (
    ch === '#' ||
    ch === 'B' ||
    ch === 'Q' ||
    ch === 'P' ||
    ch === 'S' ||
    ch === 'H' ||
    ch === 'U' ||
    ch === 'V' ||
    ch === 'N' ||
    ch === 'Z' ||
    ch === 'O' ||
    ch === 'I' ||
    ch === 'L' ||
    ch === 'R' ||
    ch === 'M' ||
    ch === 'T' ||
    ch === 'W' ||
    ch === 'E'
  );
}

export class PixelpfadEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private rafId: number | null = null;
  private lastTs = 0;
  private animTime = 0;
  private hudEmitTimer = 0;

  private viewW = 800;
  private viewH = WORLD_H;

  // Game & level state
  private gameState: PixelpfadGameState = 'TITLE_MENU';
  private levelIndex = 0;
  private levelDef: PixelpfadLevelDef = PIXELPFAD_LEVELS[0];
  private inBonus = false;
  private bonusFound = false;
  private mainGrid: string[][] = [];
  private bonusGrid: string[][] = [];
  private activeZone: LevelZoneData = PIXELPFAD_LEVELS[0].main;

  private mainPlatforms: ActiveMovingPlatform[] = [];
  private bonusPlatforms: ActiveMovingPlatform[] = [];
  private mainCrumbles: ActiveCrumble[] = [];
  private bonusCrumbles: ActiveCrumble[] = [];
  private mainEnemies: ActiveEnemy[] = [];
  private bonusEnemies: ActiveEnemy[] = [];

  private powerups: ActivePowerup[] = [];
  private fireballs: Fireball[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private bumpTiles: BumpTile[] = [];
  private coinPops: CoinPop[] = [];
  private ghosts: GhostTrail[] = [];
  private pulseRings: PulseRing[] = [];
  private ambientFlakes: AmbientFlake[] = [];

  // Score & meta
  private score = 0;
  private highScore = 0;
  private coins = 0;
  private levelCoins = 0;
  private levelCoinTotal = 25;
  private lives = 3;
  private timeLeft = 260;
  private enemiesDefeated = 0;
  private comboCount = 0;
  private clearTimeBonus = 0;
  private clearCoinBonus = 0;
  private clearStars = 0;
  private isNewBest = false;

  // Checkpoint
  private checkpointReached = false;
  private checkpointX = 2 * TILE_SIZE;
  private checkpointY = 10 * TILE_SIZE;
  private goalFlagX = 145 * TILE_SIZE;
  private goalFlagY = 11 * TILE_SIZE;
  private flagSlideProgress = 0;
  private clearing = false;
  private clearTimer = 0;

  // Player state
  private px = 64;
  private py = 320;
  private pvx = 0;
  private pvy = 0;
  private pw = PLAYER_W_SMALL;
  private ph = PLAYER_H_SMALL;
  private facing: -1 | 1 = 1;
  private onGround = false;
  private powerState: PixelpfadPowerState = 'small';
  private starTimer = 0;
  private jumpTimer = 0;
  private magnetTimer = 0;
  private speedTimer = 0;
  private megaTimer = 0;
  private miniTimer = 0;
  private canDoubleJump = false;
  private transformTimer = 0;
  private transformMax = 0.5;
  private transformFromPower: PixelpfadPowerState = 'small';
  private transformToPower: PixelpfadPowerState = 'small';
  private transformFromScale = 2;
  private transformToScale = 2;
  private invulnTimer = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private fireballCooldown = 0;
  private dead = false;
  private deathTimer = 0;
  private deadAngle = 0;
  private warpCooldown = 0;
  private warpFade = 0;
  private pendingWarp: { targetZone: 'bonus' | 'main'; tx: number; ty: number } | null = null;
  private screenShake = 0;
  private hitstopTimer = 0;

  // Camera
  private camX = 0;
  private titleCamX = 0;

  // Input state
  private input: PixelpfadInputState = {
    left: false,
    right: false,
    down: false,
    jumpHeld: false,
    jumpPressed: false,
    dashHeld: false,
    dashPressed: false,
    powerPressed: false,
  };

  private boss: BossState = {
    exists: false,
    active: false,
    defeated: false,
    fallingOut: false,
    switchActivated: false,
    bridgeCollapseTimer: 0,
    bridgeNextTx: 98,
    name: '',
    x: 0,
    y: 0,
    w: 58,
    h: 54,
    vx: 0,
    vy: 0,
    hp: 4,
    maxHp: 4,
    facing: -1,
    hurtTimer: 0,
    attackTimer: 1.8,
    jumpTimer: 2.6,
    roarTimer: 0,
    arenaMinX: 75 * TILE_SIZE,
    arenaMaxX: 98 * TILE_SIZE,
    bridgeTy: 11,
    bridgeStartTx: 75,
    bridgeEndTx: 98,
  };
  private bossFlames: BossFlame[] = [];

  private enemyIdCounter = 1;

  constructor(canvas: HTMLCanvasElement, initialHighScore: number, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.highScore = initialHighScore;
    this.callbacks = callbacks;

    this.initAmbientFlakes();
    this.loadLevel(0, false);
    this.resize();
    this.emitHud();
  }

  private initAmbientFlakes(): void {
    this.ambientFlakes = Array.from({ length: 42 }, () => ({
      x: Math.random() * 1100,
      y: Math.random() * WORLD_H,
      vx: -18 - Math.random() * 26,
      vy: 20 + Math.random() * 38,
      size: 2 + Math.floor(Math.random() * 3),
      alpha: 0.35 + Math.random() * 0.5,
    }));
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const frame = (ts: number) => {
      const rawDt = (ts - this.lastTs) / 1000;
      this.lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.tick(dt);
      this.render();
      this.rafId = window.requestAnimationFrame(frame);
    };
    this.rafId = window.requestAnimationFrame(frame);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const cw = parent ? parent.clientWidth : window.innerWidth;
    const ch = parent ? parent.clientHeight : window.innerHeight;
    if (cw <= 0 || ch <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cw * dpr);
    this.canvas.height = Math.round(ch * dpr);
    const scale = ch / WORLD_H;
    this.viewH = WORLD_H;
    this.viewW = Math.max(360, cw / Math.max(0.25, scale));
    this.ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  public setHighScore(hs: number): void {
    this.highScore = Math.max(this.highScore, hs);
  }

  public setInput(partial: Partial<PixelpfadInputState>): void {
    Object.assign(this.input, partial);
  }

  public clearInputs(): void {
    this.input = {
      left: false,
      right: false,
      down: false,
      jumpHeld: false,
      jumpPressed: false,
      dashHeld: false,
      dashPressed: false,
      powerPressed: false,
    };
  }

  public setGameState(state: PixelpfadGameState): void {
    this.gameState = state;
    if (state === 'PAUSED') {
      this.clearInputs();
      pixelpfadAudio.pauseMusic();
    } else if (state === 'PLAYING') {
      pixelpfadAudio.resumeMusic();
    } else if (state === 'TITLE_MENU' || state === 'LEVEL_SELECT') {
      this.clearInputs();
      pixelpfadAudio.pauseMusic();
    }
    this.emitHud();
  }

  public startLevel(index: number, resetScoreAndLives = true): void {
    pixelpfadAudio.unlock();
    if (resetScoreAndLives) {
      this.score = 0;
      this.lives = 3;
      this.coins = 0;
    }
    this.loadLevel(index, true);
    this.gameState = 'PLAYING';
    pixelpfadAudio.playMusic(this.levelDef.biome);
    this.emitHud();
  }

  public restartLevel(): void {
    pixelpfadAudio.unlock();
    this.lives = 3;
    this.score = 0;
    this.coins = 0;
    this.loadLevel(this.levelIndex, true);
    this.gameState = 'PLAYING';
    pixelpfadAudio.playMusic(this.levelDef.biome);
    this.emitHud();
  }

  public nextLevel(): void {
    const nextIdx = (this.levelIndex + 1) % PIXELPFAD_LEVELS.length;
    this.loadLevel(nextIdx, true);
    this.gameState = 'PLAYING';
    pixelpfadAudio.playMusic(this.levelDef.biome);
    this.emitHud();
  }

  public previewBiome(index: number): void {
    const clamped = Math.max(0, Math.min(PIXELPFAD_LEVELS.length - 1, index));
    this.loadLevel(clamped, false);
    this.emitHud();
  }

  public respawnAtCheckpointOrStart(): void {
    this.inBonus = false;
    this.activeZone = this.levelDef.main;
    this.dead = false;
    this.deathTimer = 0;
    this.deadAngle = 0;
    this.clearing = false;
    this.powerState = 'small';
    this.pw = PLAYER_W_SMALL;
    this.ph = PLAYER_H_SMALL;
    this.invulnTimer = 1.6;
    this.starTimer = 0;
    this.jumpTimer = 0;
    this.magnetTimer = 0;
    this.speedTimer = 0;
    this.megaTimer = 0;
    this.miniTimer = 0;
    this.transformTimer = 0;
    this.canDoubleJump = false;
    this.px = this.checkpointReached ? this.checkpointX : this.levelDef.main.spawnTx * TILE_SIZE;
    this.py = (this.checkpointReached ? this.checkpointY : this.levelDef.main.spawnTy * TILE_SIZE) - 4;
    this.pvx = 0;
    this.pvy = 0;
    this.fireballs = [];
    this.bossFlames = [];
    this.powerups = [];
    this.ghosts = [];
    this.pulseRings = [];
    if (this.levelDef.isBossLevel && !this.boss.defeated) {
      this.resetBossArena();
    }
    this.camX = Math.max(0, this.px - this.viewW * 0.32);
    // Restore crumble blocks so player can never be soft-locked
    this.mainCrumbles.forEach((c) => {
      c.state = 'solid';
      c.timer = 0;
    });
    pixelpfadAudio.playMusic(this.levelDef.biome);
  }

  private cloneZoneObjects(zone: LevelZoneData): {
    grid: string[][];
    platforms: ActiveMovingPlatform[];
    crumbles: ActiveCrumble[];
    enemies: ActiveEnemy[];
  } {
    const grid = zone.rows.map((r) => r.split(''));
    const platforms: ActiveMovingPlatform[] = zone.movingPlatforms.map((mp) => ({
      x: mp.tx * TILE_SIZE,
      y: mp.ty * TILE_SIZE,
      baseX: mp.tx * TILE_SIZE,
      baseY: mp.ty * TILE_SIZE,
      w: mp.widthTiles * TILE_SIZE,
      h: 14,
      vx: 0,
      vy: 0,
      axis: mp.axis,
      rangePx: mp.rangeTiles * TILE_SIZE,
      speed: mp.speed,
      phase: mp.phase ?? 0,
    }));
    const crumbles: ActiveCrumble[] = zone.crumbleBlocks.map((cb) => ({
      tx: cb.tx,
      ty: cb.ty,
      x: cb.tx * TILE_SIZE,
      y: cb.ty * TILE_SIZE,
      state: 'solid',
      timer: 0,
    }));
    const enemies: ActiveEnemy[] = zone.enemies.map((ed) => {
      const patrol = (ed.patrolTiles ?? 4) * TILE_SIZE;
      const sx = ed.tx * TILE_SIZE;
      const sy = ed.ty * TILE_SIZE;
      const w = ed.kind === 'flyer' ? 28 : 26;
      const h = ed.kind === 'flyer' ? 20 : 24;
      const speed = ed.kind === 'shell' ? 68 : ed.kind === 'flyer' ? 64 : ed.kind === 'hopper' ? 54 : 58;
      return {
        id: this.enemyIdCounter++,
        kind: ed.kind,
        x: sx,
        y: sy + (TILE_SIZE - h),
        w,
        h,
        vx: (ed.dir ?? -1) * speed,
        vy: 0,
        baseY: sy + (TILE_SIZE - h),
        minX: sx - patrol,
        maxX: sx + patrol,
        facing: ed.dir ?? -1,
        onGround: false,
        tucked: false,
        shellSpeed: 0,
        squashedTimer: 0,
        frozenTimer: 0,
        alive: true,
        hopTimer: 0.6 + Math.random() * 1.1,
        animOffset: Math.random() * 6,
      };
    });
    return { grid, platforms, crumbles, enemies };
  }

  private loadLevel(index: number, resetProgress: boolean): void {
    this.levelIndex = Math.max(0, Math.min(PIXELPFAD_LEVELS.length - 1, index));
    this.levelDef = PIXELPFAD_LEVELS[this.levelIndex];
    this.inBonus = false;
    this.bonusFound = false;
    this.activeZone = this.levelDef.main;

    const mainBuilt = this.cloneZoneObjects(this.levelDef.main);
    const bonusBuilt = this.cloneZoneObjects(this.levelDef.bonus);
    this.mainGrid = mainBuilt.grid;
    this.mainPlatforms = mainBuilt.platforms;
    this.mainCrumbles = mainBuilt.crumbles;
    this.mainEnemies = mainBuilt.enemies;
    this.bonusGrid = bonusBuilt.grid;
    this.bonusPlatforms = bonusBuilt.platforms;
    this.bonusCrumbles = bonusBuilt.crumbles;
    this.bonusEnemies = bonusBuilt.enemies;

    // Count coins & locate goal flag
    let coinCount = 0;
    for (let ty = 0; ty < this.mainGrid.length; ty++) {
      for (let tx = 0; tx < this.mainGrid[ty].length; tx++) {
        const ch = this.mainGrid[ty][tx];
        if (ch === 'C' || ch === 'G' || ch === 'Q') coinCount++;
        if (ch === 'F') {
          this.goalFlagX = tx * TILE_SIZE;
          this.goalFlagY = ty * TILE_SIZE;
        }
      }
    }
    this.levelCoinTotal = Math.max(10, coinCount);
    this.levelCoins = 0;
    this.timeLeft = this.levelDef.timeLimitSec;
    this.enemiesDefeated = 0;
    this.comboCount = 0;
    this.checkpointReached = false;
    this.checkpointX = this.levelDef.main.spawnTx * TILE_SIZE;
    this.checkpointY = this.levelDef.main.spawnTy * TILE_SIZE;
    this.clearing = false;
    this.clearTimer = 0;
    this.flagSlideProgress = 0;
    this.powerups = [];
    this.fireballs = [];
    this.bossFlames = [];
    this.particles = [];
    this.floatingTexts = [];
    this.bumpTiles = [];
    this.coinPops = [];
    this.ghosts = [];
    this.pulseRings = [];
    this.warpCooldown = 0;
    this.warpFade = 0;
    this.pendingWarp = null;
    this.dead = false;
    this.deathTimer = 0;
    this.deadAngle = 0;
    this.starTimer = 0;
    this.jumpTimer = 0;
    this.magnetTimer = 0;
    this.speedTimer = 0;
    this.megaTimer = 0;
    this.miniTimer = 0;
    this.transformTimer = 0;
    this.canDoubleJump = false;
    this.invulnTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    if (resetProgress) {
      this.powerState = 'small';
    }
    this.pw = this.powerState === 'small' ? PLAYER_W_SMALL : PLAYER_W_BIG;
    this.ph = this.powerState === 'small' ? PLAYER_H_SMALL : PLAYER_H_BIG;
    this.px = this.levelDef.main.spawnTx * TILE_SIZE;
    this.py = this.levelDef.main.spawnTy * TILE_SIZE;
    this.pvx = 0;
    this.pvy = 0;
    this.facing = 1;
    this.camX = 0;
    this.titleCamX = 0;
    this.resetBossArena();
    this.clearInputs();
  }

  private resetBossArena(): void {
    const isBoss = Boolean(this.levelDef.isBossLevel);
    const maxHp = this.levelDef.bossHp ?? 4;
    // Restore boss bridge tiles cleanly
    if (isBoss) {
      for (let tx = 75; tx <= 98; tx++) {
        if (this.mainGrid[11]?.[tx] !== undefined) {
          this.mainGrid[11][tx] = 'M';
        }
      }
      if (this.mainGrid[10]?.[99] !== undefined) {
        this.mainGrid[10][99] = 'A';
      }
    }
    this.bossFlames = [];
    this.boss = {
      exists: isBoss,
      active: false,
      defeated: false,
      fallingOut: false,
      switchActivated: false,
      bridgeCollapseTimer: 0,
      bridgeNextTx: 98,
      name: this.levelDef.bossName ?? 'Glutpanzer',
      x: 92 * TILE_SIZE,
      y: 11 * TILE_SIZE - 54,
      w: 58,
      h: 54,
      vx: -72,
      vy: 0,
      hp: maxHp,
      maxHp,
      facing: -1,
      hurtTimer: 0,
      attackTimer: 1.6,
      jumpTimer: 2.8,
      roarTimer: 0,
      arenaMinX: 75 * TILE_SIZE,
      arenaMaxX: 98 * TILE_SIZE - 58,
      bridgeTy: 11,
      bridgeStartTx: 75,
      bridgeEndTx: 98,
    };
  }

  private get curGrid(): string[][] {
    return this.inBonus ? this.bonusGrid : this.mainGrid;
  }

  private get curPlatforms(): ActiveMovingPlatform[] {
    return this.inBonus ? this.bonusPlatforms : this.mainPlatforms;
  }

  private get curCrumbles(): ActiveCrumble[] {
    return this.inBonus ? this.bonusCrumbles : this.mainCrumbles;
  }

  private get curEnemies(): ActiveEnemy[] {
    return this.inBonus ? this.bonusEnemies : this.mainEnemies;
  }

  private getTile(tx: number, ty: number): string {
    const g = this.curGrid;
    if (ty < 0) return '.';
    if (ty >= g.length) return '.';
    if (tx < 0 || tx >= g[0].length) return '#';
    return g[ty][tx];
  }

  private setTile(tx: number, ty: number, ch: string): void {
    const g = this.curGrid;
    if (ty >= 0 && ty < g.length && tx >= 0 && tx < g[0].length) {
      g[ty][tx] = ch;
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    speed = 160,
    gravity = 520,
    size = 4
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: Math.max(2, size + (Math.random() - 0.5) * 2),
        color,
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
        gravity,
      });
    }
  }

  private addText(x: number, y: number, text: string, color = '#FEF08A'): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -56,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  private getCurrentVisualScale(): number {
    if (this.megaTimer > 0) return 3.7;
    if (this.miniTimer > 0) return 1.35;
    return this.powerState === 'small' ? 2 : 2.3;
  }

  private syncPlayerSizeFromState(): void {
    const oldBottom = this.py + this.ph;
    const oldCenterX = this.px + this.pw / 2;
    if (this.megaTimer > 0) {
      this.pw = PLAYER_W_MEGA;
      this.ph = PLAYER_H_MEGA;
    } else if (this.miniTimer > 0) {
      this.pw = PLAYER_W_MINI;
      this.ph = PLAYER_H_MINI;
    } else if (this.powerState === 'small') {
      this.pw = PLAYER_W_SMALL;
      this.ph = PLAYER_H_SMALL;
    } else {
      this.pw = PLAYER_W_BIG;
      this.ph = PLAYER_H_BIG;
    }
    this.py = oldBottom - this.ph;
    this.px = Math.max(0, Math.min(this.activeZone.width * TILE_SIZE - this.pw, oldCenterX - this.pw / 2));
  }

  private spawnPulseRing(color: string, maxR = 46): void {
    this.pulseRings.push({
      x: this.px + this.pw / 2,
      y: this.py + this.ph / 2,
      r: 8,
      maxR,
      color,
      life: 0.45,
      maxLife: 0.45,
    });
  }

  private startTransform(
    fromPower: PixelpfadPowerState,
    toPower: PixelpfadPowerState,
    fromScale: number,
    toScale: number,
    color: string,
    duration = 0.48
  ): void {
    this.transformTimer = duration;
    this.transformMax = duration;
    this.transformFromPower = fromPower;
    this.transformToPower = toPower;
    this.transformFromScale = fromScale;
    this.transformToScale = toScale;
    this.spawnPulseRing(color, toScale >= 3.2 ? 84 : 52);
  }

  private collectCoin(x: number, y: number, isBonus = false): void {
    this.coins += 1;
    this.levelCoins += 1;
    const pts = isBonus ? 100 : 50;
    this.score += pts;
    pixelpfadAudio.playCoin();
    triggerHaptic(10);
    this.spawnParticles(x, y, '#FDE047', 6, 110, 260, 3);
    if (isBonus) {
      this.addText(x, y - 6, `+${pts}`, '#FACC15');
    }
    if (this.coins % 100 === 0) {
      this.lives = Math.min(MAX_LIVES, this.lives + 1);
      pixelpfadAudio.playOneUp();
      this.addText(this.px + this.pw / 2, this.py - 18, '1UP!', '#4ADE80');
    }
  }

  private triggerBlockBump(tx: number, ty: number): void {
    const ch = this.getTile(tx, ty);
    if (
      ch === 'Q' ||
      ch === 'P' ||
      ch === 'S' ||
      ch === 'H' ||
      ch === 'U' ||
      ch === 'V' ||
      ch === 'N' ||
      ch === 'Z' ||
      ch === 'O' ||
      ch === 'I' ||
      ch === 'L' ||
      ch === 'R'
    ) {
      this.setTile(tx, ty, 'M');
      this.bumpTiles.push({ tx, ty, timer: 0.18 });
      const bx = tx * TILE_SIZE + TILE_SIZE / 2;
      const by = ty * TILE_SIZE;
      if (ch === 'Q') {
        this.coinPops.push({ x: bx, y: by - 4, vy: -320, life: 0.45 });
        this.collectCoin(bx, by, false);
      } else {
        pixelpfadAudio.playPowerupSpawn();
        const kind: PixelpfadPowerupKind =
          ch === 'S'
            ? 'star'
            : ch === 'H'
            ? 'heart'
            : ch === 'U'
            ? 'oneup'
            : ch === 'V'
            ? 'jump'
            : ch === 'N'
            ? 'magnet'
            : ch === 'Z'
            ? 'speed'
            : ch === 'O'
            ? 'mega'
            : ch === 'I'
            ? 'mini'
            : ch === 'L'
            ? 'ice'
            : ch === 'R'
            ? 'ember'
            : this.powerState === 'small'
            ? 'berry'
            : 'ember';
        this.powerups.push({
          kind,
          x: tx * TILE_SIZE + 4,
          y: ty * TILE_SIZE,
          w: 24,
          h: 24,
          vx: kind === 'heart' || kind === 'oneup' ? 68 : kind === 'mega' ? 64 : 78,
          vy: 0,
          emergeY: ty * TILE_SIZE - 26,
          emerging: true,
        });
      }
      return;
    }

    if (ch === 'B') {
      if (this.powerState !== 'small') {
        this.setTile(tx, ty, '.');
        this.score += 25;
        pixelpfadAudio.playBrickBreak();
        this.screenShake = Math.max(this.screenShake, 0.14);
        const pal = BIOME_PALETTES[this.inBonus ? 'bonus' : this.levelDef.biome];
        this.spawnParticles(
          tx * TILE_SIZE + 16,
          ty * TILE_SIZE + 16,
          pal.brickBase,
          10,
          210,
          720,
          6
        );
      } else {
        this.bumpTiles.push({ tx, ty, timer: 0.14 });
        pixelpfadAudio.playBlockBump();
      }
    }
  }

  private isNearWarpPipe(): boolean {
    const cx = this.px + this.pw / 2;
    const footY = this.py + this.ph;
    return this.activeZone.warps.some((w) => {
      const wx1 = w.tx * TILE_SIZE - 4;
      const wx2 = (w.tx + w.widthTiles) * TILE_SIZE + 4;
      const wy = w.ty * TILE_SIZE;
      return cx >= wx1 && cx <= wx2 && Math.abs(footY - wy) <= 10;
    });
  }

  private tick(dt: number): void {
    this.animTime += dt;
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt);

    // Update ambient environmental particles (snow, sand, fireflies, leaves)
    for (const f of this.ambientFlakes) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.y > WORLD_H + 8) {
        f.y = -8;
        f.x = Math.random() * (this.viewW + 120);
      }
      if (f.x < -12) {
        f.x = this.viewW + 12;
      }
    }

    // Gentle living demo camera on title & level select screens
    if (this.gameState === 'TITLE_MENU' || this.gameState === 'LEVEL_SELECT') {
      const maxCam = Math.max(0, this.activeZone.width * TILE_SIZE - this.viewW);
      this.titleCamX = (this.titleCamX + 42 * dt) % Math.max(1, maxCam * 0.65);
      this.camX = this.titleCamX;
      // Gently animate enemies in background
      for (const e of this.curEnemies) {
        if (!e.alive) continue;
        e.x += e.vx * dt;
        if (e.x < e.minX) {
          e.x = e.minX;
          e.vx = Math.abs(e.vx);
          e.facing = 1;
        } else if (e.x > e.maxX) {
          e.x = e.maxX;
          e.vx = -Math.abs(e.vx);
          e.facing = -1;
        }
        if (e.kind === 'flyer') {
          e.y = e.baseY + Math.sin(this.animTime * 3.5 + e.animOffset) * 20;
        }
      }
      this.consumeEdgeInputs();
      return;
    }

    if (this.gameState !== 'PLAYING') {
      this.consumeEdgeInputs();
      return;
    }

    // Hitstop freeze frame for juicy stomps
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Classic Mario power-up / shrink transformation freeze-frame!
    if (this.transformTimer > 0) {
      this.transformTimer = Math.max(0, this.transformTimer - dt);
      this.updateEffects(dt);
      this.consumeEdgeInputs();
      return;
    }

    // Warp fade transition
    if (this.pendingWarp) {
      this.warpFade = Math.min(1, this.warpFade + dt * 4.2);
      if (this.warpFade >= 1) {
        const w = this.pendingWarp;
        this.pendingWarp = null;
        this.inBonus = w.targetZone === 'bonus';
        this.activeZone = this.inBonus ? this.levelDef.bonus : this.levelDef.main;
        if (this.inBonus) {
          this.bonusFound = true;
          this.addText(w.tx * TILE_SIZE + 20, w.ty * TILE_SIZE, 'BONUS!', '#4ADE80');
        }
        this.px = w.tx * TILE_SIZE;
        this.py = w.ty * TILE_SIZE;
        this.pvx = 0;
        this.pvy = 0;
        this.fireballs = [];
        this.powerups = [];
        this.warpCooldown = 0.85;
        this.camX = Math.max(0, this.px - this.viewW * 0.3);
        pixelpfadAudio.playMusic(this.inBonus ? 'bonus' : this.levelDef.biome);
      }
      this.consumeEdgeInputs();
      return;
    } else if (this.warpFade > 0) {
      this.warpFade = Math.max(0, this.warpFade - dt * 3.2);
    }

    // Level complete flag slide sequence
    if (this.clearing) {
      this.clearTimer += dt;
      this.flagSlideProgress = Math.min(1, this.flagSlideProgress + dt * 1.4);
      const targetY = this.goalFlagY - this.ph + TILE_SIZE;
      if (this.py < targetY) {
        this.py = Math.min(targetY, this.py + 180 * dt);
      } else {
        this.px += 95 * dt;
      }
      if (Math.random() < dt * 8) {
        const colors = ['#FACC15', '#38BDF8', '#4ADE80', '#F472B6', '#FB923C'];
        this.spawnParticles(
          this.goalFlagX + (Math.random() - 0.5) * 180,
          90 + Math.random() * 140,
          colors[Math.floor(Math.random() * colors.length)],
          14,
          190,
          260,
          4
        );
      }
      this.updateEffects(dt);
      if (this.clearTimer >= 2.2) {
        this.finishLevelComplete();
      }
      this.consumeEdgeInputs();
      return;
    }

    // Death animation sequence
    if (this.dead) {
      this.deathTimer += dt;
      if (this.deathTimer < 0.25) {
        // Brief dramatic pause
      } else {
        this.pvy += GRAVITY * 0.9 * dt;
        this.py += this.pvy * dt;
        this.deadAngle += dt * 7;
      }
      this.updateEffects(dt);
      if (this.deathTimer >= 1.85) {
        if (this.lives <= 0) {
          this.gameState = 'GAME_OVER';
          pixelpfadAudio.playGameOver();
          this.callbacks.onGameOver({
            levelId: this.levelDef.id,
            levelIndex: this.levelIndex,
            score: this.score,
            coins: this.coins,
            enemiesDefeated: this.enemiesDefeated,
          });
          this.emitHud();
        } else {
          this.respawnAtCheckpointOrStart();
          this.emitHud();
        }
      }
      this.consumeEdgeInputs();
      return;
    }

    // Countdown timer
    if (!this.inBonus) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.loseLife();
        this.consumeEdgeInputs();
        return;
      }
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.starTimer > 0) this.starTimer = Math.max(0, this.starTimer - dt);
    if (this.jumpTimer > 0) this.jumpTimer = Math.max(0, this.jumpTimer - dt);
    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - dt);
      // Pull nearby coins automatically toward Lumo!
      const pcx = this.px + this.pw / 2;
      const pcy = this.py + this.ph / 2;
      const radiusTiles = 5;
      const minTx = Math.max(0, Math.floor(pcx / TILE_SIZE) - radiusTiles);
      const maxTx = Math.min(this.activeZone.width - 1, Math.floor(pcx / TILE_SIZE) + radiusTiles);
      const minTy = Math.max(0, Math.floor(pcy / TILE_SIZE) - radiusTiles);
      const maxTy = Math.min(this.activeZone.height - 1, Math.floor(pcy / TILE_SIZE) + radiusTiles);
      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          const ch = this.getTile(tx, ty);
          if (ch !== 'C' && ch !== 'G') continue;
          const cx = tx * TILE_SIZE + 16;
          const cy = ty * TILE_SIZE + 16;
          const dist = Math.hypot(cx - pcx, cy - pcy);
          if (dist <= 155) {
            this.setTile(tx, ty, '.');
            this.collectCoin(cx, cy, ch === 'G');
            this.spawnParticles(cx, cy, '#C084FC', 4, 90, 60, 3);
          }
        }
      }
    }
    if (this.speedTimer > 0) this.speedTimer = Math.max(0, this.speedTimer - dt);
    if (this.megaTimer > 0) {
      this.megaTimer = Math.max(0, this.megaTimer - dt);
      if (this.megaTimer === 0) {
        const fromScale = 3.7;
        this.syncPlayerSizeFromState();
        this.invulnTimer = Math.max(this.invulnTimer, 0.9);
        this.startTransform(this.powerState, this.powerState, fromScale, this.getCurrentVisualScale(), '#FACC15', 0.36);
      }
    }
    if (this.miniTimer > 0) {
      this.miniTimer = Math.max(0, this.miniTimer - dt);
      if (this.miniTimer === 0) {
        const fromScale = 1.35;
        this.syncPlayerSizeFromState();
        this.invulnTimer = Math.max(this.invulnTimer, 0.7);
        this.startTransform(this.powerState, this.powerState, fromScale, this.getCurrentVisualScale(), '#67E8F9', 0.32);
      }
    }
    if (this.warpCooldown > 0) this.warpCooldown = Math.max(0, this.warpCooldown - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.fireballCooldown > 0) this.fireballCooldown = Math.max(0, this.fireballCooldown - dt);

    this.updateMovingPlatforms(dt);
    this.updateCrumbles(dt);
    this.updatePlayer(dt);
    this.updatePowerups(dt);
    this.updateFireballs(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.consumeEdgeInputs();
  }

  private consumeEdgeInputs(): void {
    this.input.jumpPressed = false;
    this.input.dashPressed = false;
    this.input.powerPressed = false;
  }

  private updateMovingPlatforms(dt: number): void {
    for (const mp of this.curPlatforms) {
      const prevX = mp.x;
      const prevY = mp.y;
      const offset = Math.sin(this.animTime * mp.speed + mp.phase) * mp.rangePx;
      if (mp.axis === 'x') {
        mp.x = mp.baseX + offset;
      } else {
        mp.y = mp.baseY + offset;
      }
      mp.vx = (mp.x - prevX) / dt;
      mp.vy = (mp.y - prevY) / dt;
    }
  }

  private updateCrumbles(dt: number): void {
    for (const cb of this.curCrumbles) {
      if (cb.state === 'shaking') {
        cb.timer -= dt;
        if (cb.timer <= 0) {
          cb.state = 'fallen';
          cb.timer = 3.2;
          this.spawnParticles(cb.x + 16, cb.y + 8, '#D4A373', 6, 90, 420, 4);
        }
      } else if (cb.state === 'fallen') {
        cb.timer -= dt;
        if (cb.timer <= 0) {
          cb.state = 'solid';
        }
      }
    }
  }

  private updatePlayer(dt: number): void {
    const isIce = !this.inBonus && this.levelDef.biome === 'ice';

    // Handle dedicated Fireball / Frostball Power button (separate from Dash!)
    if (
      this.input.powerPressed &&
      (this.powerState === 'ember' || this.powerState === 'ice') &&
      this.megaTimer <= 0 &&
      this.miniTimer <= 0 &&
      this.fireballCooldown <= 0
    ) {
      const projKind = this.powerState === 'ice' ? 'ice' : 'fire';
      this.fireballCooldown = 0.22;
      this.fireballs.push({
        kind: projKind,
        x: this.px + this.pw / 2 + this.facing * 12,
        y: this.py + this.ph * 0.45,
        vx: this.facing * 430,
        vy: -110,
        life: 2.2,
      });
      pixelpfadAudio.playFireball();
    }

    // Handle dedicated Dash trigger (always available regardless of power-up!)
    if (this.input.dashPressed && this.dashCooldown <= 0 && this.dashTimer <= 0) {
      this.dashTimer = DASH_DURATION;
      this.dashCooldown = this.speedTimer > 0 ? DASH_COOLDOWN * 0.55 : DASH_COOLDOWN;
      this.pvx = this.facing * (this.speedTimer > 0 ? 550 : 485);
      this.pvy = Math.min(this.pvy, 0) * 0.25;
      pixelpfadAudio.playDash();
      triggerHaptic(12);
      this.spawnParticles(this.px + this.pw / 2, this.py + this.ph - 4, this.speedTimer > 0 ? '#BEF264' : '#E0F2FE', 6, 120, 100, 4);
    }

    // Horizontal movement
    const dir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    if (dir !== 0) {
      this.facing = dir as -1 | 1;
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      if (Math.random() < 0.65) {
        this.ghosts.push({
          x: this.px,
          y: this.py,
          w: this.pw,
          h: this.ph,
          facing: this.facing,
          power: this.powerState,
          life: 0.16,
        });
      }
    } else {
      const sprintMult =
        (this.input.dashHeld || this.starTimer > 0 ? 1.28 : 1) *
        (this.speedTimer > 0 ? 1.32 : 1) *
        (this.miniTimer > 0 ? 1.12 : 1) *
        (this.megaTimer > 0 ? 1.06 : 1);
      const maxSpeed = 248 * sprintMult;
      const accel = this.onGround ? (isIce ? 780 : 1850) : 1150;
      const friction = this.onGround ? (isIce ? 420 : 1650) : 220;

      if (dir !== 0) {
        this.pvx += dir * accel * dt;
        if (Math.abs(this.pvx) > maxSpeed) {
          this.pvx = Math.sign(this.pvx) * maxSpeed;
        }
        if (this.speedTimer > 0 && this.onGround && Math.random() < 0.35) {
          this.spawnParticles(this.px + this.pw / 2, this.py + this.ph - 2, '#BEF264', 1, 45, 40, 3);
        } else if (this.miniTimer > 0 && this.onGround && Math.random() < 0.28) {
          this.spawnParticles(this.px + this.pw / 2, this.py + this.ph - 2, '#67E8F9', 1, 35, 30, 2);
        } else if (this.megaTimer > 0 && this.onGround && Math.random() < 0.4) {
          this.spawnParticles(this.px + this.pw / 2, this.py + this.ph - 2, '#FACC15', 2, 70, 180, 4);
        }
      } else {
        if (Math.abs(this.pvx) <= friction * dt) {
          this.pvx = 0;
        } else {
          this.pvx -= Math.sign(this.pvx) * friction * dt;
        }
      }
    }

    // Coyote time & jump buffering
    if (this.onGround) {
      this.coyoteTimer = 0.11;
      this.comboCount = 0;
      this.canDoubleJump = true;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.input.jumpPressed) {
      this.jumpBufferTimer = 0.12;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      const jumpBoost =
        (this.starTimer > 0 ? 1.06 : 1) *
        (this.jumpTimer > 0 ? 1.12 : 1) *
        (this.miniTimer > 0 ? 1.18 : 1);
      this.pvy = JUMP_VY * jumpBoost;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      pixelpfadAudio.playJump(this.powerState !== 'small' || this.megaTimer > 0);
      this.spawnParticles(
        this.px + this.pw / 2,
        this.py + this.ph,
        this.jumpTimer > 0 || this.miniTimer > 0 ? '#7DD3FC' : '#FFFFFFAA',
        this.jumpTimer > 0 ? 6 : 4,
        90,
        120,
        3
      );
    } else if (this.input.jumpPressed && !this.onGround && this.jumpTimer > 0 && this.canDoubleJump) {
      // Mid-air double jump unlocked by Sprung-Pilz!
      this.canDoubleJump = false;
      this.pvy = JUMP_VY * 1.06;
      this.jumpBufferTimer = 0;
      pixelpfadAudio.playJump(true);
      this.spawnParticles(this.px + this.pw / 2, this.py + this.ph, '#38BDF8', 10, 140, 90, 4);
    }

    // Variable jump height cut when released early
    if (!this.input.jumpHeld && this.pvy < -210) {
      this.pvy *= Math.pow(0.28, dt * 10);
    }

    // Gravity (reduced while dashing or Mini-Pilz feather-light mode)
    const gravMult = (this.dashTimer > 0 ? 0.18 : 1) * (this.miniTimer > 0 ? 0.76 : 1);
    this.pvy = Math.min(MAX_FALL_SPEED, this.pvy + GRAVITY * gravMult * dt);

    // Move X & resolve solid tiles
    this.px += this.pvx * dt;
    this.resolveHorizontalTiles();

    // Clamp to world boundaries
    if (this.px < 0) {
      this.px = 0;
      this.pvx = 0;
    }
    const maxW = this.activeZone.width * TILE_SIZE - this.pw;
    if (this.px > maxW) {
      this.px = maxW;
      this.pvx = 0;
    }

    // Move Y & resolve solid tiles + one-way platforms
    const prevBottom = this.py + this.ph;
    this.py += this.pvy * dt;
    const wasOnGround = this.onGround;
    this.onGround = false;
    this.resolveVerticalTiles(prevBottom);

    // Moving platforms (one-way top)
    for (const mp of this.curPlatforms) {
      if (
        this.pvy >= 0 &&
        this.px + this.pw > mp.x + 2 &&
        this.px < mp.x + mp.w - 2 &&
        prevBottom <= mp.y + 8 &&
        this.py + this.ph >= mp.y
      ) {
        this.py = mp.y - this.ph;
        this.pvy = 0;
        this.onGround = true;
        this.px += mp.vx * dt;
      }
    }

    // Crumble blocks (one-way top)
    for (const cb of this.curCrumbles) {
      if (cb.state === 'fallen') continue;
      if (
        this.pvy >= 0 &&
        this.px + this.pw > cb.x + 2 &&
        this.px < cb.x + TILE_SIZE - 2 &&
        prevBottom <= cb.y + 10 &&
        this.py + this.ph >= cb.y
      ) {
        this.py = cb.y - this.ph;
        this.pvy = 0;
        this.onGround = true;
        if (cb.state === 'solid') {
          cb.state = 'shaking';
          cb.timer = 0.55;
        }
      }
    }

    if (!wasOnGround && this.onGround && this.pvy === 0) {
      this.spawnParticles(this.px + this.pw / 2, this.py + this.ph, '#E2E8F0', 3, 60, 120, 3);
    }

    // Interact with non-solid tiles (coins, spikes, springs, checkpoint, goal flag)
    this.checkTileTriggers();

    // Check Warp pipe down input
    if (this.onGround && this.input.down && this.warpCooldown <= 0) {
      const cx = this.px + this.pw / 2;
      const footY = this.py + this.ph;
      for (const w of this.activeZone.warps) {
        const wx1 = w.tx * TILE_SIZE - 2;
        const wx2 = (w.tx + w.widthTiles) * TILE_SIZE + 2;
        const wy = w.ty * TILE_SIZE;
        if (cx >= wx1 && cx <= wx2 && Math.abs(footY - wy) <= 8) {
          this.pendingWarp = { targetZone: w.targetZone, tx: w.targetTx, ty: w.targetTy };
          this.warpFade = 0.05;
          pixelpfadAudio.playWarp();
          break;
        }
      }
    }

    // Fall into abyss
    if (this.py > WORLD_H + 64) {
      this.loseLife();
    }
  }

  private smashBrick(tx: number, ty: number): void {
    this.setTile(tx, ty, '.');
    this.score += 25;
    pixelpfadAudio.playBrickBreak();
    this.screenShake = Math.max(this.screenShake, 0.16);
    const pal = BIOME_PALETTES[this.inBonus ? 'bonus' : this.levelDef.biome];
    this.spawnParticles(tx * TILE_SIZE + 16, ty * TILE_SIZE + 16, pal.brickBase, 10, 210, 720, 6);
  }

  private resolveHorizontalTiles(): void {
    const leftTx = Math.floor(this.px / TILE_SIZE);
    const rightTx = Math.floor((this.px + this.pw - 0.01) / TILE_SIZE);
    const topTy = Math.floor((this.py + 2) / TILE_SIZE);
    const botTy = Math.floor((this.py + this.ph - 2) / TILE_SIZE);

    for (let ty = topTy; ty <= botTy; ty++) {
      for (let tx = leftTx; tx <= rightTx; tx++) {
        const ch = this.getTile(tx, ty);
        if (!isSolidChar(ch)) continue;
        if (this.megaTimer > 0 && ch === 'B') {
          this.smashBrick(tx, ty);
          continue;
        }
        if (this.pvx > 0) {
          this.px = tx * TILE_SIZE - this.pw;
          this.pvx = 0;
        } else if (this.pvx < 0) {
          this.px = (tx + 1) * TILE_SIZE;
          this.pvx = 0;
        }
      }
    }
  }

  private resolveVerticalTiles(prevBottom: number): void {
    const leftTx = Math.floor((this.px + 2) / TILE_SIZE);
    const rightTx = Math.floor((this.px + this.pw - 2) / TILE_SIZE);
    const topTy = Math.floor(this.py / TILE_SIZE);
    const botTy = Math.floor((this.py + this.ph) / TILE_SIZE);

    for (let ty = topTy; ty <= botTy; ty++) {
      for (let tx = leftTx; tx <= rightTx; tx++) {
        const ch = this.getTile(tx, ty);
        if (isSolidChar(ch)) {
          if (this.pvy > 0) {
            this.py = ty * TILE_SIZE - this.ph;
            this.pvy = 0;
            this.onGround = true;
          } else if (this.pvy < 0) {
            if (this.megaTimer > 0 && ch === 'B') {
              this.smashBrick(tx, ty);
              continue;
            }
            this.py = (ty + 1) * TILE_SIZE;
            this.pvy = 0;
            this.triggerBlockBump(tx, ty);
          }
        } else if (ch === '=') {
          const platTop = ty * TILE_SIZE;
          if (this.pvy >= 0 && prevBottom <= platTop + 8 && this.py + this.ph >= platTop) {
            this.py = platTop - this.ph;
            this.pvy = 0;
            this.onGround = true;
          }
        }
      }
    }
  }

  private checkTileTriggers(): void {
    const leftTx = Math.floor((this.px + 2) / TILE_SIZE);
    const rightTx = Math.floor((this.px + this.pw - 2) / TILE_SIZE);
    const topTy = Math.floor((this.py + 2) / TILE_SIZE);
    const botTy = Math.floor((this.py + this.ph - 2) / TILE_SIZE);

    for (let ty = topTy; ty <= botTy; ty++) {
      for (let tx = leftTx; tx <= rightTx; tx++) {
        const ch = this.getTile(tx, ty);
        if (ch === 'C' || ch === 'G') {
          this.setTile(tx, ty, '.');
          this.collectCoin(tx * TILE_SIZE + 16, ty * TILE_SIZE + 16, ch === 'G');
        } else if (ch === '^') {
          const spikeTop = ty * TILE_SIZE + 14;
          if (this.py + this.ph > spikeTop && this.starTimer <= 0) {
            this.takeDamage();
          }
        } else if (ch === 'J' && this.pvy >= 0) {
          this.pvy = SPRING_VY;
          this.onGround = false;
          pixelpfadAudio.playSpring();
          triggerHaptic(22);
          this.spawnParticles(tx * TILE_SIZE + 16, ty * TILE_SIZE + 8, '#F87171', 8, 160, 320, 4);
        } else if (ch === 'K' && !this.checkpointReached && !this.inBonus) {
          this.checkpointReached = true;
          this.checkpointX = tx * TILE_SIZE;
          this.checkpointY = (ty - 1) * TILE_SIZE;
          pixelpfadAudio.playCheckpoint();
          this.addText(tx * TILE_SIZE + 16, ty * TILE_SIZE - 16, 'CHECKPOINT!', '#38BDF8');
          this.spawnParticles(tx * TILE_SIZE + 16, ty * TILE_SIZE + 8, '#38BDF8', 16, 170, 220, 4);
        } else if (ch === 'A' && this.boss.exists && !this.boss.switchActivated && !this.inBonus) {
          this.boss.switchActivated = true;
          this.boss.bridgeCollapseTimer = 0.05;
          this.boss.bridgeNextTx = this.boss.bridgeEndTx;
          this.boss.roarTimer = 0.9;
          this.boss.vx = 0;
          this.bossFlames = [];
          this.screenShake = 0.35;
          pixelpfadAudio.playBrickBreak();
          triggerHaptic([30, 30, 50]);
          this.addText(tx * TILE_SIZE + 16, ty * TILE_SIZE - 22, 'BRÜCKE FÄLLT!', '#FACC15');
          this.spawnParticles(tx * TILE_SIZE + 16, ty * TILE_SIZE + 8, '#FACC15', 18, 210, 280, 4);
        }
      }
    }

    // Check Goal Flag pole crossing
    if (!this.inBonus && !this.clearing) {
      if (this.px + this.pw >= this.goalFlagX + 6 && this.px <= this.goalFlagX + 26) {
        this.clearing = true;
        this.clearTimer = 0;
        this.flagSlideProgress = 0;
        this.pvx = 0;
        this.pvy = 0;
        pixelpfadAudio.playLevelClear();
        triggerHaptic([18, 35, 28, 35, 38]);
        this.addText(this.goalFlagX + 16, Math.max(80, this.py - 20), 'ZIEL!', '#4ADE80');
      }
    }
  }

  private takeDamage(): void {
    if (this.invulnTimer > 0 || this.starTimer > 0 || this.megaTimer > 0 || this.dead) return;
    if (this.miniTimer > 0) {
      const fromScale = 1.35;
      this.miniTimer = 0;
      this.syncPlayerSizeFromState();
      this.invulnTimer = 1.9;
      this.pvy = -260;
      this.screenShake = 0.16;
      pixelpfadAudio.playHurt();
      triggerHaptic(22);
      this.startTransform(this.powerState, this.powerState, fromScale, this.getCurrentVisualScale(), '#67E8F9', 0.36);
      this.spawnParticles(this.px + this.pw / 2, this.py + this.ph / 2, '#BAE6FD', 10, 150, 320, 3);
      return;
    }
    if (this.powerState !== 'small') {
      const fromPower = this.powerState;
      const fromScale = this.getCurrentVisualScale();
      this.powerState = 'small';
      this.syncPlayerSizeFromState();
      this.invulnTimer = 1.9;
      this.pvy = -260;
      this.screenShake = 0.2;
      pixelpfadAudio.playHurt();
      triggerHaptic(28);
      this.startTransform(fromPower, 'small', fromScale, 2, '#FCA5A5', 0.4);
      this.spawnParticles(this.px + this.pw / 2, this.py + this.ph / 2, '#FCA5A5', 10, 150, 350, 4);
    } else {
      this.loseLife();
    }
  }

  private loseLife(): void {
    if (this.dead) return;
    this.lives = Math.max(0, this.lives - 1);
    this.dead = true;
    this.deathTimer = 0;
    this.pvy = -440;
    this.pvx = 0;
    this.screenShake = 0.25;
    pixelpfadAudio.playDie();
    triggerHaptic([40, 30, 55]);
    this.emitHud();
  }

  private finishLevelComplete(): void {
    this.clearTimeBonus = Math.round(this.timeLeft) * 10;
    this.clearCoinBonus = this.levelCoins * 25 + (this.bonusFound ? 500 : 0);
    this.score += this.clearTimeBonus + this.clearCoinBonus;
    this.isNewBest = this.score > this.highScore;
    if (this.isNewBest) this.highScore = this.score;

    const coinRatio = this.levelCoins / Math.max(1, this.levelDef.coinTarget);
    this.clearStars = coinRatio >= 0.85 || this.bonusFound ? 3 : coinRatio >= 0.5 ? 2 : 1;

    const clearTimeMs = Math.max(
      100,
      Math.round((this.levelDef.timeLimitSec - Math.max(0, this.timeLeft)) * 1000)
    );
    this.gameState = 'LEVEL_COMPLETE';
    this.callbacks.onLevelComplete({
      levelId: this.levelDef.id,
      levelIndex: this.levelIndex,
      score: this.score,
      coins: this.levelCoins,
      stars: this.clearStars,
      enemiesDefeated: this.enemiesDefeated,
      bonusFound: this.bonusFound,
      timeBonus: this.clearTimeBonus,
      coinBonus: this.clearCoinBonus,
      clearTimeMs,
    });
    this.emitHud();
  }

  private updatePowerups(dt: number): void {
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      if (p.emerging) {
        p.y -= 55 * dt;
        if (p.y <= p.emergeY) {
          p.y = p.emergeY;
          p.emerging = false;
        }
        continue;
      }
      // All Mario mushrooms slide out & bounce off walls (star bounces high!)
      p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * 0.7 * dt);
      p.x += p.vx * dt;
      // Bounce on walls
      const tx = Math.floor((p.vx > 0 ? p.x + p.w : p.x) / TILE_SIZE);
      const ty = Math.floor((p.y + p.h / 2) / TILE_SIZE);
      if (isSolidChar(this.getTile(tx, ty))) {
        p.vx = -p.vx;
      }
      p.y += p.vy * dt;
      const footTy = Math.floor((p.y + p.h) / TILE_SIZE);
      const midTx = Math.floor((p.x + p.w / 2) / TILE_SIZE);
      if (isSolidChar(this.getTile(midTx, footTy)) || this.getTile(midTx, footTy) === '=') {
        p.y = footTy * TILE_SIZE - p.h;
        p.vy = p.kind === 'star' ? -330 : 0;
      }

      // Collect check
      if (
        this.px < p.x + p.w &&
        this.px + this.pw > p.x &&
        this.py < p.y + p.h &&
        this.py + this.ph > p.y
      ) {
        this.powerups.splice(i, 1);
        const fromPower = this.powerState;
        const fromScale = this.getCurrentVisualScale();
        if (p.kind === 'berry') {
          this.miniTimer = 0;
          if (this.powerState === 'small') {
            this.powerState = 'big';
          }
          this.syncPlayerSizeFromState();
          this.score += 250;
          pixelpfadAudio.playPowerupCollect();
          this.startTransform(fromPower, this.powerState, fromScale, this.getCurrentVisualScale(), '#EF4444', 0.48);
          this.addText(this.px + this.pw / 2, this.py - 8, 'RIESEN-PILZ! +250', '#F87171');
          this.spawnParticles(p.x + 12, p.y + 12, '#EF4444', 14, 170, 260, 4);
        } else if (p.kind === 'ember') {
          this.miniTimer = 0;
          this.powerState = 'ember';
          this.syncPlayerSizeFromState();
          this.score += 350;
          pixelpfadAudio.playPowerupCollect();
          this.startTransform(fromPower, 'ember', fromScale, this.getCurrentVisualScale(), '#F97316', 0.46);
          this.addText(this.px + this.pw / 2, this.py - 8, 'FEUER-PILZ!', '#FB923C');
          this.spawnParticles(p.x + 12, p.y + 12, '#F97316', 16, 180, 250, 4);
        } else if (p.kind === 'ice') {
          this.miniTimer = 0;
          this.powerState = 'ice';
          this.syncPlayerSizeFromState();
          this.score += 350;
          pixelpfadAudio.playPowerupCollect();
          this.startTransform(fromPower, 'ice', fromScale, this.getCurrentVisualScale(), '#38BDF8', 0.46);
          this.addText(this.px + this.pw / 2, this.py - 8, 'EIS-PILZ!', '#38BDF8');
          this.spawnParticles(p.x + 12, p.y + 12, '#7DD3FC', 16, 180, 240, 4);
        } else if (p.kind === 'mega') {
          this.miniTimer = 0;
          this.megaTimer = 9;
          this.syncPlayerSizeFromState();
          this.score += 600;
          this.screenShake = 0.28;
          pixelpfadAudio.playPowerupCollect();
          this.startTransform(fromPower, this.powerState, fromScale, 3.7, '#FACC15', 0.56);
          this.addText(this.px + this.pw / 2, this.py - 12, 'MEGA-PILZ!', '#FACC15');
          this.spawnParticles(p.x + 12, p.y + 12, '#FACC15', 22, 230, 260, 5);
        } else if (p.kind === 'mini') {
          this.megaTimer = 0;
          this.miniTimer = 16;
          this.syncPlayerSizeFromState();
          this.score += 300;
          pixelpfadAudio.playPowerupCollect();
          this.startTransform(fromPower, this.powerState, fromScale, 1.35, '#67E8F9', 0.42);
          this.addText(this.px + this.pw / 2, this.py - 8, 'MINI-PILZ!', '#67E8F9');
          this.spawnParticles(p.x + 12, p.y + 12, '#67E8F9', 14, 150, 200, 3);
        } else if (p.kind === 'oneup') {
          this.lives = Math.min(MAX_LIVES, this.lives + 1);
          this.score += 400;
          pixelpfadAudio.playOneUp();
          this.spawnPulseRing('#4ADE80', 46);
          this.addText(this.px + this.pw / 2, this.py - 8, '1-UP PILZ!', '#4ADE80');
          this.spawnParticles(p.x + 12, p.y + 12, '#22C55E', 14, 170, 240, 4);
        } else if (p.kind === 'jump') {
          this.jumpTimer = 18;
          this.canDoubleJump = true;
          this.score += 300;
          pixelpfadAudio.playPowerupCollect();
          this.spawnPulseRing('#38BDF8', 48);
          this.addText(this.px + this.pw / 2, this.py - 8, 'SPRUNG-PILZ!', '#38BDF8');
          this.spawnParticles(p.x + 12, p.y + 12, '#0EA5E9', 14, 170, 230, 4);
        } else if (p.kind === 'magnet') {
          this.magnetTimer = 18;
          this.score += 300;
          pixelpfadAudio.playPowerupCollect();
          this.spawnPulseRing('#C084FC', 52);
          this.addText(this.px + this.pw / 2, this.py - 8, 'MAGNET-PILZ!', '#C084FC');
          this.spawnParticles(p.x + 12, p.y + 12, '#A855F7', 14, 170, 230, 4);
        } else if (p.kind === 'speed') {
          this.speedTimer = 16;
          this.dashCooldown = 0;
          this.score += 300;
          pixelpfadAudio.playPowerupCollect();
          this.spawnPulseRing('#A3E635', 48);
          this.addText(this.px + this.pw / 2, this.py - 8, 'TURBO-PILZ!', '#BEF264');
          this.spawnParticles(p.x + 12, p.y + 12, '#A3E635', 14, 180, 220, 4);
        } else if (p.kind === 'star') {
          this.starTimer = 10;
          this.score += 500;
          pixelpfadAudio.playPowerupCollect();
          this.spawnPulseRing('#FDE047', 64);
          this.addText(this.px + this.pw / 2, this.py - 8, 'UNBESIEGBAR!', '#FDE047');
          this.spawnParticles(p.x + 12, p.y + 12, '#FDE047', 16, 180, 240, 4);
        } else {
          this.lives = Math.min(MAX_LIVES, this.lives + 1);
          this.score += 400;
          pixelpfadAudio.playOneUp();
          this.spawnPulseRing('#F87171', 46);
          this.addText(this.px + this.pw / 2, this.py - 8, '+1 LEBEN!', '#4ADE80');
          this.spawnParticles(p.x + 12, p.y + 12, '#F87171', 12, 160, 240, 4);
        }
        triggerHaptic(24);
      }
    }
  }

  private updateFireballs(dt: number): void {
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      const isIceBall = fb.kind === 'ice';
      fb.life -= dt;
      fb.vy += GRAVITY * 0.85 * dt;
      fb.x += fb.vx * dt;
      fb.y += fb.vy * dt;

      const tx = Math.floor(fb.x / TILE_SIZE);
      const ty = Math.floor(fb.y / TILE_SIZE);
      if (isSolidChar(this.getTile(tx, ty))) {
        const prevTy = Math.floor((fb.y - fb.vy * dt) / TILE_SIZE);
        if (prevTy < ty) {
          fb.y = ty * TILE_SIZE - 4;
          fb.vy = -290;
        } else {
          this.spawnParticles(fb.x, fb.y, isIceBall ? '#7DD3FC' : '#FB923C', 6, 120, 200, 3);
          this.fireballs.splice(i, 1);
          continue;
        }
      }

      if (Math.random() < 0.5) {
        this.particles.push({
          x: fb.x,
          y: fb.y,
          vx: (Math.random() - 0.5) * 40,
          vy: -20,
          size: 3,
          color: isIceBall ? '#E0F2FE' : '#FDE047',
          life: 0.16,
          maxLife: 0.16,
          gravity: 0,
        });
      }

      // Hit enemies
      let hit = false;
      for (const e of this.curEnemies) {
        if (!e.alive || e.squashedTimer > 0) continue;
        if (fb.x + 6 > e.x && fb.x - 6 < e.x + e.w && fb.y + 6 > e.y && fb.y - 6 < e.y + e.h) {
          if (isIceBall) {
            e.frozenTimer = 5.5;
            this.score += 100;
            this.addText(e.x + e.w / 2, e.y - 6, 'EIS!', '#7DD3FC');
            this.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#BAE6FD', 10, 140, 220, 4);
            pixelpfadAudio.playBlockBump();
          } else {
            this.defeatEnemy(e, true);
          }
          hit = true;
          break;
        }
      }

      if (!hit && this.boss.exists && !this.boss.defeated && !this.boss.fallingOut) {
        if (
          fb.x + 6 > this.boss.x &&
          fb.x - 6 < this.boss.x + this.boss.w &&
          fb.y + 6 > this.boss.y &&
          fb.y - 6 < this.boss.y + this.boss.h
        ) {
          this.damageBoss(1, isIceBall);
          hit = true;
        }
      }

      if (hit || fb.life <= 0 || fb.y > WORLD_H + 40) {
        this.spawnParticles(fb.x, fb.y, isIceBall ? '#38BDF8' : '#F97316', 7, 130, 220, 3);
        this.fireballs.splice(i, 1);
      }
    }
  }

  private damageBoss(amount: number, icy = false): void {
    const b = this.boss;
    if (!b.exists || b.defeated || b.fallingOut || b.hurtTimer > 0) return;
    b.hp = Math.max(0, b.hp - amount);
    b.hurtTimer = icy ? 0.65 : 0.42;
    this.score += 200;
    this.screenShake = Math.max(this.screenShake, 0.22);
    pixelpfadAudio.playStomp(2);
    triggerHaptic(22);
    this.spawnParticles(
      b.x + b.w / 2,
      b.y + b.h / 2,
      icy ? '#7DD3FC' : '#FACC15',
      14,
      190,
      300,
      4
    );
    this.addText(b.x + b.w / 2, b.y - 10, b.hp > 0 ? `-${amount}` : 'BESIEGT!', icy ? '#7DD3FC' : '#FACC15');
    if (b.hp <= 0) {
      b.fallingOut = true;
      b.vy = -260;
      b.vx = 0;
      b.roarTimer = 1.2;
      this.bossFlames = [];
      this.score += 1500;
      this.enemiesDefeated += 1;
      pixelpfadAudio.playLevelClear();
      triggerHaptic([35, 30, 50]);
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b.exists || this.inBonus) return;

    // Update boss fire/frost breath projectiles
    for (let i = this.bossFlames.length - 1; i >= 0; i--) {
      const fl = this.bossFlames[i];
      fl.life -= dt;
      fl.x += fl.vx * dt;
      fl.y += fl.vy * dt;
      if (Math.random() < 0.45) {
        this.spawnParticles(fl.x, fl.y, fl.color, 1, 50, 20, 3);
      }
      if (
        fl.x + 8 > this.px &&
        fl.x - 8 < this.px + this.pw &&
        fl.y + 8 > this.py &&
        fl.y - 8 < this.py + this.ph
      ) {
        this.takeDamage();
        this.bossFlames.splice(i, 1);
        continue;
      }
      if (fl.life <= 0 || fl.x < b.arenaMinX - 180 || fl.x > b.arenaMaxX + 220) {
        this.bossFlames.splice(i, 1);
      }
    }

    if (b.defeated) return;

    // Classic Mario bridge collapse animation when player hits switch 'A'!
    if (b.switchActivated) {
      b.bridgeCollapseTimer -= dt;
      if (b.bridgeCollapseTimer <= 0 && b.bridgeNextTx >= b.bridgeStartTx) {
        const tx = b.bridgeNextTx;
        this.mainGrid[b.bridgeTy][tx] = '.';
        this.spawnParticles(tx * TILE_SIZE + 16, b.bridgeTy * TILE_SIZE + 16, '#94A3B8', 6, 150, 480, 4);
        b.bridgeNextTx -= 1;
        b.bridgeCollapseTimer = 0.045;
        if (b.bridgeNextTx < b.bridgeStartTx && !b.fallingOut) {
          b.fallingOut = true;
          b.vy = -120;
          this.score += 1500;
          this.enemiesDefeated += 1;
          this.addText(b.x + b.w / 2, b.y - 16, 'BOSS BESIEGT! +1500', '#4ADE80');
          pixelpfadAudio.playLevelClear();
        }
      }
      if (!b.fallingOut) return;
    }

    if (b.fallingOut) {
      b.vy += GRAVITY * 0.85 * dt;
      b.y += b.vy * dt;
      if (b.y > WORLD_H + 120) {
        b.defeated = true;
        b.fallingOut = false;
      }
      return;
    }

    if (!b.active) {
      if (this.px >= b.arenaMinX - 130) {
        b.active = true;
        b.roarTimer = 0.6;
        this.screenShake = 0.25;
        this.addText(b.x + b.w / 2, b.y - 24, `${b.name.toUpperCase()}!`, '#F87171');
      } else {
        return;
      }
    }

    if (b.hurtTimer > 0) b.hurtTimer = Math.max(0, b.hurtTimer - dt);
    if (b.roarTimer > 0) b.roarTimer = Math.max(0, b.roarTimer - dt);

    const tier = 1 + this.levelIndex * 0.05;
    const playerCenter = this.px + this.pw / 2;
    const bossCenter = b.x + b.w / 2;
    b.facing = playerCenter < bossCenter ? -1 : 1;

    // Gentle menacing patrol toward player
    if (b.roarTimer <= 0) {
      const targetSpeed = b.facing * (68 + (b.maxHp - b.hp) * 10);
      b.vx += (targetSpeed - b.vx) * Math.min(1, dt * 3.2);
      b.x += b.vx * dt;
      if (b.x < b.arenaMinX) {
        b.x = b.arenaMinX;
        b.vx = Math.abs(b.vx);
      } else if (b.x > b.arenaMaxX) {
        b.x = b.arenaMaxX;
        b.vx = -Math.abs(b.vx);
      }
    }

    // Periodic leap & ground slam
    b.jumpTimer -= dt;
    const floorY = b.bridgeTy * TILE_SIZE - b.h;
    if (b.jumpTimer <= 0 && b.y >= floorY - 2 && b.roarTimer <= 0) {
      b.vy = -490;
      b.jumpTimer = Math.max(1.8, 3.3 - this.levelIndex * 0.12);
    }
    b.vy = Math.min(MAX_FALL_SPEED, b.vy + GRAVITY * 0.72 * dt);
    b.y += b.vy * dt;
    if (b.y >= floorY) {
      if (b.vy > 220) {
        this.screenShake = Math.max(this.screenShake, 0.16);
        this.spawnParticles(b.x + b.w / 2, floorY + b.h, '#E2E8F0', 8, 160, 260, 4);
      }
      b.y = floorY;
      b.vy = 0;
    }

    // Fire / frost breath attack across the bridge
    b.attackTimer -= dt;
    if (b.attackTimer <= 0) {
      b.roarTimer = 0.45;
      b.attackTimer = Math.max(1.4, 2.7 / tier);
      const flameColor = this.levelDef.biome === 'ice' ? '#38BDF8' : '#FB923C';
      this.bossFlames.push({
        x: b.facing === -1 ? b.x - 6 : b.x + b.w + 6,
        y: b.y + 20,
        vx: b.facing * (250 + this.levelIndex * 8),
        vy: Math.sin(this.animTime * 2) * 14,
        life: 2.6,
        color: flameColor,
      });
      pixelpfadAudio.playFireball();
    }

    // Player <-> Boss collision
    if (
      this.px < b.x + b.w - 4 &&
      this.px + this.pw > b.x + 4 &&
      this.py < b.y + b.h - 4 &&
      this.py + this.ph > b.y + 4
    ) {
      if (this.megaTimer > 0 || this.starTimer > 0) {
        this.damageBoss(2, false);
        this.pvx = (this.px < b.x ? -1 : 1) * 160;
        this.pvy = -260;
        return;
      }
      const isStomp = this.pvy > 0 && this.py + this.ph - this.pvy * dt <= b.y + 22;
      if (isStomp) {
        this.pvy = JUMP_VY * 0.9;
        this.onGround = false;
        this.damageBoss(1, false);
      } else {
        this.takeDamage();
      }
    }
  }

  private defeatEnemy(e: ActiveEnemy, launch = false): void {
    e.alive = false;
    this.enemiesDefeated += 1;
    this.comboCount += 1;
    const pts = Math.min(800, 100 * Math.pow(2, this.comboCount - 1));
    this.score += pts;
    this.addText(e.x + e.w / 2, e.y - 6, `+${pts}`, '#FDE047');
    this.spawnParticles(
      e.x + e.w / 2,
      e.y + e.h / 2,
      launch ? '#FB923C' : '#C4B5FD',
      10,
      170,
      360,
      4
    );
    pixelpfadAudio.playStomp(this.comboCount);
    triggerHaptic(14);
  }

  private updateEnemies(dt: number): void {
    const enemies = this.curEnemies;
    for (const e of enemies) {
      if (!e.alive) continue;
      if (e.squashedTimer > 0) {
        e.squashedTimer -= dt;
        if (e.squashedTimer <= 0) e.alive = false;
        continue;
      }

      // Skip updating very far offscreen enemies
      if (Math.abs(e.x - this.camX) > this.viewW + 420 && e.shellSpeed === 0) {
        continue;
      }

      if (e.frozenTimer > 0) {
        e.frozenTimer = Math.max(0, e.frozenTimer - dt);
      } else if (e.kind === 'flyer') {
        e.x += e.vx * dt;
        if (e.x < e.minX) {
          e.x = e.minX;
          e.vx = Math.abs(e.vx);
          e.facing = 1;
        } else if (e.x > e.maxX) {
          e.x = e.maxX;
          e.vx = -Math.abs(e.vx);
          e.facing = -1;
        }
        e.y = e.baseY + Math.sin(this.animTime * 3.8 + e.animOffset) * 24;
      } else {
        const moveVx = e.tucked ? e.shellSpeed : e.vx;
        e.x += moveVx * dt;

        // Wall collisions
        const checkTx = Math.floor((moveVx > 0 ? e.x + e.w : e.x) / TILE_SIZE);
        const midTy = Math.floor((e.y + e.h * 0.5) / TILE_SIZE);
        if (isSolidChar(this.getTile(checkTx, midTy))) {
          if (e.tucked && e.shellSpeed !== 0) {
            e.shellSpeed = -e.shellSpeed;
            pixelpfadAudio.playBlockBump();
          } else {
            e.vx = -e.vx;
          }
          e.facing = moveVx > 0 ? -1 : 1;
        } else if (!e.tucked) {
          // Turn around at patrol edge or ledge
          if (e.x < e.minX) {
            e.vx = Math.abs(e.vx);
            e.facing = 1;
          } else if (e.x > e.maxX) {
            e.vx = -Math.abs(e.vx);
            e.facing = -1;
          }
        }

        // Gravity
        e.vy = Math.min(MAX_FALL_SPEED, e.vy + GRAVITY * dt);
        e.y += e.vy * dt;
        const footTy = Math.floor((e.y + e.h) / TILE_SIZE);
        const leftTx = Math.floor((e.x + 2) / TILE_SIZE);
        const rightTx = Math.floor((e.x + e.w - 2) / TILE_SIZE);
        e.onGround = false;
        if (
          e.vy >= 0 &&
          (isSolidChar(this.getTile(leftTx, footTy)) ||
            isSolidChar(this.getTile(rightTx, footTy)) ||
            this.getTile(leftTx, footTy) === '=' ||
            this.getTile(rightTx, footTy) === '=')
        ) {
          e.y = footTy * TILE_SIZE - e.h;
          e.vy = 0;
          e.onGround = true;
        }

        // Hopper AI
        if (e.kind === 'hopper' && e.onGround) {
          e.hopTimer -= dt;
          if (e.hopTimer <= 0) {
            e.vy = -370;
            e.hopTimer = 1.1 + Math.random() * 0.7;
          }
        }

        // Spinning shell sweeps other enemies!
        if (e.tucked && e.shellSpeed !== 0) {
          for (const other of enemies) {
            if (other === e || !other.alive || other.squashedTimer > 0) continue;
            if (
              e.x < other.x + other.w &&
              e.x + e.w > other.x &&
              e.y < other.y + other.h &&
              e.y + e.h > other.y
            ) {
              this.defeatEnemy(other, true);
            }
          }
        }

        if (e.y > WORLD_H + 80) {
          e.alive = false;
          continue;
        }
      }

      // Player <-> Enemy collision
      if (
        this.px < e.x + e.w - 2 &&
        this.px + this.pw > e.x + 2 &&
        this.py < e.y + e.h - 2 &&
        this.py + this.ph > e.y + 2
      ) {
        // Shatter frozen enemies for bonus points!
        if (e.frozenTimer > 0) {
          e.alive = false;
          this.enemiesDefeated += 1;
          this.score += 250;
          this.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#BAE6FD', 14, 190, 320, 4);
          this.addText(e.x + e.w / 2, e.y - 6, 'ZERBROCHEN! +250', '#7DD3FC');
          pixelpfadAudio.playBrickBreak();
          triggerHaptic(18);
          continue;
        }

        if (this.starTimer > 0 || this.megaTimer > 0) {
          this.defeatEnemy(e, true);
          this.screenShake = this.megaTimer > 0 ? 0.16 : 0.08;
          continue;
        }

        // Kick a tucked stationary shell
        if (e.tucked && e.shellSpeed === 0) {
          const kickDir = this.px + this.pw / 2 < e.x + e.w / 2 ? 1 : -1;
          e.shellSpeed = kickDir * 330;
          e.x += kickDir * 8;
          this.invulnTimer = Math.max(this.invulnTimer, 0.12);
          pixelpfadAudio.playKick();
          continue;
        }

        const isStomp =
          this.pvy > 0 &&
          this.py + this.ph - this.pvy * dt <= e.y + e.h * 0.62;

        if (isStomp && e.kind !== 'spiky') {
          this.pvy = this.input.jumpHeld ? JUMP_VY * 0.92 : STOMP_VY;
          this.onGround = false;
          this.hitstopTimer = 0.032;
          if (e.kind === 'shell' && !e.tucked) {
            e.tucked = true;
            e.shellSpeed = 0;
            this.score += 100;
            pixelpfadAudio.playStomp(1);
            this.addText(e.x + e.w / 2, e.y - 6, 'PANZER!', '#60A5FA');
          } else {
            e.squashedTimer = 0.28;
            this.enemiesDefeated += 1;
            this.comboCount += 1;
            const pts = Math.min(800, 100 * Math.pow(2, this.comboCount - 1));
            this.score += pts;
            pixelpfadAudio.playStomp(this.comboCount);
            this.addText(e.x + e.w / 2, e.y - 6, `+${pts}`, '#FDE047');
            this.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#E9D5FF', 7, 130, 320, 4);
          }
          triggerHaptic(12);
        } else {
          this.takeDamage();
        }
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.bumpTiles.length - 1; i >= 0; i--) {
      this.bumpTiles[i].timer -= dt;
      if (this.bumpTiles[i].timer <= 0) this.bumpTiles.splice(i, 1);
    }
    for (let i = this.coinPops.length - 1; i >= 0; i--) {
      const cp = this.coinPops[i];
      cp.life -= dt;
      cp.vy += 900 * dt;
      cp.y += cp.vy * dt;
      if (cp.life <= 0) this.coinPops.splice(i, 1);
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].life -= dt;
      if (this.ghosts[i].life <= 0) this.ghosts.splice(i, 1);
    }
    for (let i = this.pulseRings.length - 1; i >= 0; i--) {
      const pr = this.pulseRings[i];
      pr.life -= dt;
      const t = 1 - Math.max(0, pr.life / pr.maxLife);
      pr.r = 8 + t * (pr.maxR - 8);
      if (pr.life <= 0) this.pulseRings.splice(i, 1);
    }
  }

  private updateCamera(dt: number): void {
    const lookAhead = this.facing * 52;
    const target = this.px + this.pw / 2 + lookAhead - this.viewW * 0.42;
    const maxCam = Math.max(0, this.activeZone.width * TILE_SIZE - this.viewW);
    const clamped = Math.max(0, Math.min(maxCam, target));
    this.camX += (clamped - this.camX) * Math.min(1, dt * 8.5);
  }

  private emitHud(): void {
    const totalDist = Math.max(1, this.goalFlagX - this.levelDef.main.spawnTx * TILE_SIZE);
    const progressPct = this.inBonus
      ? 100
      : Math.max(0, Math.min(100, Math.round(((this.px - this.levelDef.main.spawnTx * TILE_SIZE) / totalDist) * 100)));

    this.callbacks.onHudUpdate({
      gameState: this.gameState,
      levelIndex: this.levelIndex,
      worldLabel: this.levelDef.worldLabel,
      levelName: this.levelDef.name,
      biome: this.levelDef.biome,
      inBonus: this.inBonus,
      bonusFound: this.bonusFound,
      nearWarp: this.gameState === 'PLAYING' && this.isNearWarpPipe(),
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      coins: this.coins,
      levelCoins: this.levelCoins,
      levelCoinTotal: this.levelCoinTotal,
      lives: this.lives,
      maxLives: MAX_LIVES,
      timeLeft: Math.ceil(this.timeLeft),
      powerState: this.powerState,
      starTimeLeft: Math.ceil(this.starTimer),
      jumpTimeLeft: Math.ceil(this.jumpTimer),
      magnetTimeLeft: Math.ceil(this.magnetTimer),
      speedTimeLeft: Math.ceil(this.speedTimer),
      megaTimeLeft: Math.ceil(this.megaTimer),
      miniTimeLeft: Math.ceil(this.miniTimer),
      dashCooldownRatio: Math.max(0, Math.min(1, this.dashCooldown / DASH_COOLDOWN)),
      enemiesDefeated: this.enemiesDefeated,
      checkpointReached: this.checkpointReached,
      progressPct,
      comboCount: this.comboCount,
      bossActive: this.boss.exists && this.boss.active && !this.boss.defeated,
      bossDefeated: this.boss.defeated,
      bossName: this.boss.name,
      bossHp: this.boss.hp,
      bossMaxHp: this.boss.maxHp,
      clearTimeBonus: this.clearTimeBonus,
      clearCoinBonus: this.clearCoinBonus,
      clearStars: this.clearStars,
      isNewBest: this.isNewBest,
      musicEnabled: pixelpfadAudio.musicEnabled,
      sfxEnabled: pixelpfadAudio.sfxEnabled,
    });
  }

  // =========================================================================
  // RENDERER
  // =========================================================================
  private render(): void {
    const ctx = this.ctx;
    const biomeKey = this.inBonus ? 'bonus' : this.levelDef.biome;
    const pal = BIOME_PALETTES[biomeKey];

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.viewW + 4, WORLD_H + 4);

    // Parallax decorative background
    this.renderParallax(ctx, biomeKey, pal);

    // Screen shake offset
    const sx = this.screenShake > 0 ? (Math.random() - 0.5) * 8 : 0;
    const sy = this.screenShake > 0 ? (Math.random() - 0.5) * 6 : 0;

    ctx.save();
    ctx.translate(Math.round(-this.camX + sx), Math.round(sy));

    // Visible tile range
    const startTx = Math.max(0, Math.floor(this.camX / TILE_SIZE) - 2);
    const endTx = Math.min(
      this.activeZone.width - 1,
      Math.ceil((this.camX + this.viewW) / TILE_SIZE) + 2
    );
    const g = this.curGrid;

    // Decorative ground props (flowers, bushes, crystals, cacti, pines)
    this.renderForegroundProps(ctx, startTx, endTx, biomeKey, pal);

    // Draw tiles & pipes
    for (let ty = 0; ty < g.length; ty++) {
      for (let tx = startTx; tx <= endTx; tx++) {
        const ch = g[ty][tx];
        if (ch === '.') continue;
        if (ch === 'C' || ch === 'G') {
          drawCoin(ctx, tx * TILE_SIZE + 5, ty * TILE_SIZE + 5, 22, this.animTime, ch === 'G');
          continue;
        }
        if (ch === 'K') {
          this.drawCheckpoint(ctx, tx * TILE_SIZE, ty * TILE_SIZE);
          continue;
        }
        if (ch === 'F') {
          this.drawGoalFlag(ctx, tx * TILE_SIZE, ty * TILE_SIZE);
          continue;
        }
        if (ch === 'A') {
          drawBossSwitch(ctx, tx * TILE_SIZE, ty * TILE_SIZE, this.animTime, this.boss.switchActivated);
          continue;
        }
        const bump = this.bumpTiles.find((b) => b.tx === tx && b.ty === ty);
        const bumpOffset = bump ? -Math.sin((bump.timer / 0.18) * Math.PI) * 8 : 0;
        const hasTop = ty > 0 && g[ty - 1][tx] === '#';
        drawTile(ctx, ch, tx, ty, hasTop, pal, biomeKey, this.animTime, bumpOffset);
      }
    }

    // Glowing lava/abyss shimmer beneath boss bridge
    if (this.levelDef.isBossLevel && !this.inBonus) {
      const lx = this.boss.bridgeStartTx * TILE_SIZE;
      const lw = (this.boss.bridgeEndTx - this.boss.bridgeStartTx + 1) * TILE_SIZE;
      const wave = Math.sin(this.animTime * 5) * 4;
      const pitCol = this.levelDef.biome === 'ice' ? '#0284C7' : '#EA580C';
      const pitHi = this.levelDef.biome === 'ice' ? '#BAE6FD' : '#FDE047';
      ctx.fillStyle = pitCol;
      ctx.fillRect(lx, WORLD_H - 30 + wave, lw, 40);
      ctx.fillStyle = pitHi;
      ctx.fillRect(lx, WORLD_H - 30 + wave, lw, 5);
    }

    // Pipe caps on top segments
    for (let ty = 0; ty < g.length; ty++) {
      for (let tx = startTx; tx <= endTx; tx++) {
        const ch = g[ty][tx];
        if (
          (ch === 'T' || ch === 'W' || ch === 'E') &&
          (ty === 0 || g[ty - 1][tx] !== ch) &&
          (tx === 0 || g[ty][tx - 1] !== ch)
        ) {
          drawPipeCap(
            ctx,
            tx * TILE_SIZE,
            ty * TILE_SIZE,
            TILE_SIZE * 2,
            ch === 'W' || ch === 'E',
            ch === 'E',
            pal,
            this.animTime
          );
        }
      }
    }

    // Moving platforms
    for (const mp of this.curPlatforms) {
      ctx.fillStyle = pal.platformBody;
      ctx.fillRect(Math.round(mp.x), Math.round(mp.y + 3), mp.w, mp.h - 3);
      ctx.fillStyle = pal.platformTop;
      ctx.fillRect(Math.round(mp.x), Math.round(mp.y), mp.w, 5);
      ctx.fillStyle = '#00000033';
      ctx.fillRect(Math.round(mp.x + 8), Math.round(mp.y + 5), 3, mp.h - 5);
      ctx.fillRect(Math.round(mp.x + mp.w - 11), Math.round(mp.y + 5), 3, mp.h - 5);
    }

    // Crumble blocks
    for (const cb of this.curCrumbles) {
      if (cb.state === 'fallen') continue;
      const shakeX = cb.state === 'shaking' ? Math.sin(this.animTime * 60) * 3 : 0;
      ctx.fillStyle = '#78350F';
      ctx.fillRect(Math.round(cb.x + shakeX), cb.y, TILE_SIZE, 14);
      ctx.fillStyle = '#D97706';
      ctx.fillRect(Math.round(cb.x + shakeX + 2), cb.y + 2, TILE_SIZE - 4, 8);
      ctx.fillStyle = '#451A03';
      ctx.fillRect(Math.round(cb.x + shakeX + 10), cb.y + 4, 2, 8);
      ctx.fillRect(Math.round(cb.x + shakeX + 21), cb.y + 2, 2, 9);
    }

    // Power-ups
    for (const p of this.powerups) {
      drawPowerup(ctx, p.kind, p.x, p.y, p.w, this.animTime);
    }

    // Enemies
    for (const e of this.curEnemies) {
      if (!e.alive) continue;
      drawEnemy(ctx, e.kind, e.x, e.y, e.w, e.h, {
        animTime: this.animTime + e.animOffset,
        facing: e.facing,
        tucked: e.tucked,
        squashed: e.squashedTimer > 0,
        frozen: e.frozenTimer > 0,
        biome: this.levelDef.biome,
      });
    }

    // World Milestone Boss (Glutpanzer) & fire/frost breath projectiles
    if (this.boss.exists && !this.boss.defeated && !this.inBonus) {
      drawBoss(ctx, this.boss.x, this.boss.y, this.boss.w, this.boss.h, {
        biome: this.levelDef.biome,
        facing: this.boss.facing,
        animTime: this.animTime,
        roaring: this.boss.roarTimer > 0,
        hurtFlash: this.boss.hurtTimer > 0,
      });
    }
    for (const fl of this.bossFlames) {
      ctx.fillStyle = fl.color;
      ctx.fillRect(Math.round(fl.x - 10), Math.round(fl.y - 7), 20, 14);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(fl.x - 5), Math.round(fl.y - 3), 10, 6);
    }

    // Dash ghost trails
    for (const gh of this.ghosts) {
      ctx.save();
      ctx.globalAlpha = gh.life * 2.2;
      drawLumo(ctx, gh.x, gh.y, gh.w, gh.h, {
        power: gh.power,
        facing: gh.facing,
        state: 'dash',
        animTime: this.animTime,
        starTimer: 0,
        invulnTimer: 0,
      });
      ctx.restore();
    }

    // Hero Lumo (hidden on title/level select? No — let's show Lumo idle near start!)
    if (this.gameState !== 'TITLE_MENU' && this.gameState !== 'LEVEL_SELECT') {
      const pState = this.dead
        ? 'die'
        : this.dashTimer > 0
        ? 'dash'
        : !this.onGround
        ? this.pvy < 0
          ? 'jump'
          : 'fall'
        : Math.abs(this.pvx) > 15
        ? 'run'
        : 'idle';

      // Active mushroom buff visual auras around Lumo
      if (this.magnetTimer > 0) {
        const pulseR = 26 + Math.sin(this.animTime * 7) * 6;
        ctx.save();
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.px + this.pw / 2, this.py + this.ph / 2, pulseR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (this.jumpTimer > 0) {
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(Math.round(this.px - 4), Math.round(this.py + this.ph - 6), this.pw + 8, 6);
        ctx.restore();
      }
      if (this.speedTimer > 0) {
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = '#A3E635';
        ctx.fillRect(Math.round(this.px - 3), Math.round(this.py - 3), this.pw + 6, this.ph + 6);
        ctx.restore();
      }

      if (this.megaTimer > 0) {
        ctx.save();
        ctx.globalAlpha = 0.24 + Math.sin(this.animTime * 14) * 0.08;
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(Math.round(this.px - 6), Math.round(this.py - 6), this.pw + 12, this.ph + 12);
        ctx.restore();
      }
      if (this.miniTimer > 0) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = '#67E8F9';
        ctx.fillRect(Math.round(this.px - 3), Math.round(this.py - 3), this.pw + 6, this.ph + 6);
        ctx.restore();
      }

      const morphToggle =
        this.transformTimer > 0 && Math.floor(this.transformTimer * 22) % 2 === 0;
      const renderPower =
        this.transformTimer > 0
          ? morphToggle
            ? this.transformFromPower
            : this.transformToPower
          : this.powerState;
      const renderScale =
        this.transformTimer > 0
          ? morphToggle
            ? this.transformFromScale
            : this.transformToScale
          : this.getCurrentVisualScale();

      drawLumo(ctx, this.px, this.py, this.pw, this.ph, {
        power: renderPower,
        facing: this.facing,
        state: pState,
        animTime: this.animTime,
        starTimer: this.starTimer,
        invulnTimer: this.transformTimer > 0 ? 0 : this.invulnTimer,
        deadAngle: this.deadAngle,
        mega: this.megaTimer > 0 && this.transformTimer <= 0,
        mini: this.miniTimer > 0 && this.transformTimer <= 0,
        sizeScale: renderScale,
      });
    }

    // Expanding Mario power-up pulse rings
    for (const pr of this.pulseRings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pr.life / pr.maxLife) * 0.85;
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Fireballs & Frostballs
    for (const fb of this.fireballs) {
      if (fb.kind === 'ice') {
        ctx.fillStyle = '#0284C7';
        ctx.fillRect(Math.round(fb.x - 6), Math.round(fb.y - 6), 12, 12);
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(Math.round(fb.x - 3), Math.round(fb.y - 3), 6, 6);
      } else {
        ctx.fillStyle = '#EA580C';
        ctx.fillRect(Math.round(fb.x - 7), Math.round(fb.y - 7), 14, 14);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(Math.round(fb.x - 4), Math.round(fb.y - 4), 8, 8);
        ctx.fillStyle = '#FFFBEB';
        ctx.fillRect(Math.round(fb.x - 2), Math.round(fb.y - 2), 4, 4);
      }
    }

    // Coin popups from ? blocks
    for (const cp of this.coinPops) {
      drawCoin(ctx, cp.x - 10, cp.y - 10, 20, this.animTime * 2, true);
    }

    // Particles
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), Math.round(pt.size), Math.round(pt.size));
      ctx.restore();
    }

    // Floating score texts
    ctx.font = 'bold 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.fillStyle = '#0F172A';
      ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      ctx.restore();
    }

    ctx.restore();

    // Ambient weather particles in screen space
    if (biomeKey === 'ice' || biomeKey === 'desert' || biomeKey === 'cave' || biomeKey === 'bonus') {
      ctx.save();
      ctx.fillStyle = pal.accentParticle;
      for (const f of this.ambientFlakes) {
        ctx.globalAlpha = biomeKey === 'cave' ? f.alpha * 0.45 : f.alpha;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
      }
      ctx.restore();
    }

    // Warp fade overlay
    if (this.warpFade > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(10, 14, 24, ${this.warpFade})`;
      ctx.fillRect(0, 0, this.viewW + 4, WORLD_H + 4);
      ctx.restore();
    }
  }

  private renderParallax(
    ctx: CanvasRenderingContext2D,
    biome: PixelpfadBiome | 'bonus',
    pal: (typeof BIOME_PALETTES)[PixelpfadBiome | 'bonus']
  ): void {
    // Sun / Moon / Aurora
    if (biome === 'meadow') {
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(Math.round(this.viewW * 0.78), 44, 52, 52);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(this.viewW * 0.78) + 8, 52, 36, 36);
    } else if (biome === 'desert') {
      ctx.fillStyle = '#FDBA74';
      ctx.fillRect(Math.round(this.viewW * 0.72), 62, 74, 74);
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(Math.round(this.viewW * 0.72) + 10, 72, 54, 54);
    } else if (biome === 'ice') {
      // Polar aurora ribbons
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = i % 2 === 0 ? '#34D399' : '#38BDF8';
        for (let x = 0; x < this.viewW; x += 28) {
          const h = 24 + Math.sin(x * 0.015 + this.animTime * 0.9 + i * 2) * 18;
          ctx.fillRect(x, 36 + i * 22 + Math.cos(x * 0.01 + this.animTime * 0.7) * 12, 30, h);
        }
        ctx.restore();
      }
    }

    // Moving clouds (meadow / desert / ice)
    if (biome !== 'cave' && biome !== 'bonus') {
      const cloudOffset = (this.camX * 0.14 + this.animTime * 11) % 320;
      for (let cx = -cloudOffset - 80; cx < this.viewW + 160; cx += 210) {
        const cy = 54 + (Math.abs(Math.round(cx)) % 2) * 32;
        ctx.fillStyle = pal.cloudShade;
        ctx.fillRect(Math.round(cx), cy + 12, 72, 16);
        ctx.fillStyle = pal.cloud;
        ctx.fillRect(Math.round(cx + 8), cy, 48, 20);
        ctx.fillRect(Math.round(cx + 2), cy + 8, 66, 16);
      }
    }

    // Far silhouettes (hills / pyramids / peaks / cavern arches)
    const farShift = -(this.camX * 0.18) % 280;
    ctx.fillStyle = pal.farHill;
    for (let hx = farShift - 280; hx < this.viewW + 280; hx += 280) {
      if (biome === 'desert') {
        // Pyramids
        for (let step = 0; step < 8; step++) {
          ctx.fillRect(Math.round(hx + step * 14), WORLD_H - 96 - step * 14, 224 - step * 28, 16);
        }
      } else if (biome === 'ice') {
        // Jagged peaks
        for (let step = 0; step < 7; step++) {
          ctx.fillRect(Math.round(hx + step * 12), WORLD_H - 104 - step * 18, 170 - step * 24, 20);
        }
      } else {
        ctx.fillRect(Math.round(hx), WORLD_H - 120, 200, 120);
        ctx.fillRect(Math.round(hx + 24), WORLD_H - 156, 152, 42);
        ctx.fillRect(Math.round(hx + 56), WORLD_H - 180, 88, 28);
      }
    }

    // Mid hills
    const midShift = -(this.camX * 0.34) % 220;
    ctx.fillStyle = pal.midHill;
    for (let hx = midShift - 220; hx < this.viewW + 220; hx += 220) {
      ctx.fillRect(Math.round(hx), WORLD_H - 86, 160, 86);
      ctx.fillRect(Math.round(hx + 20), WORLD_H - 112, 120, 30);
    }

    // Cave hanging stalactites
    if (biome === 'cave') {
      const stalShift = -(this.camX * 0.45) % 120;
      ctx.fillStyle = '#31234A';
      for (let x = stalShift - 120; x < this.viewW + 120; x += 60) {
        const len = 36 + (Math.abs(Math.round(x * 0.3)) % 28);
        ctx.fillRect(Math.round(x), 48, 16, len);
        ctx.fillRect(Math.round(x + 4), 48 + len, 8, 16);
      }
    }
  }

  private renderForegroundProps(
    ctx: CanvasRenderingContext2D,
    startTx: number,
    endTx: number,
    biome: PixelpfadBiome | 'bonus',
    pal: (typeof BIOME_PALETTES)[PixelpfadBiome | 'bonus']
  ): void {
    const g = this.curGrid;
    for (let tx = startTx; tx <= endTx; tx++) {
      if (tx % 7 !== 3) continue;
      // Find first ground surface below air
      for (let ty = 4; ty < g.length; ty++) {
        if (g[ty][tx] === '#' && g[ty - 1][tx] === '.') {
          const x = tx * TILE_SIZE;
          const groundY = ty * TILE_SIZE;
          if (biome === 'meadow') {
            // Tree or bush
            if (tx % 14 === 3) {
              ctx.fillStyle = '#7C4728';
              ctx.fillRect(x + 12, groundY - 40, 8, 40);
              ctx.fillStyle = '#15803D';
              ctx.fillRect(x - 6, groundY - 64, 44, 28);
              ctx.fillStyle = '#22C55E';
              ctx.fillRect(x, groundY - 76, 32, 18);
            } else {
              ctx.fillStyle = pal.nearBush;
              ctx.fillRect(x - 2, groundY - 14, 36, 14);
              ctx.fillStyle = '#4ADE80';
              ctx.fillRect(x + 4, groundY - 22, 24, 10);
              // Tiny flower
              ctx.fillStyle = '#FEF08A';
              ctx.fillRect(x + 8, groundY - 14, 4, 4);
            }
          } else if (biome === 'desert') {
            // Cactus
            ctx.fillStyle = '#15803D';
            ctx.fillRect(x + 11, groundY - 40, 10, 40);
            ctx.fillRect(x + 3, groundY - 28, 8, 6);
            ctx.fillRect(x + 3, groundY - 36, 5, 10);
            ctx.fillRect(x + 21, groundY - 24, 8, 6);
            ctx.fillRect(x + 24, groundY - 34, 5, 12);
          } else if (biome === 'ice') {
            // Snowy pine tree
            ctx.fillStyle = '#5C3D2E';
            ctx.fillRect(x + 13, groundY - 16, 6, 16);
            ctx.fillStyle = '#1E5568';
            ctx.fillRect(x + 2, groundY - 32, 28, 18);
            ctx.fillRect(x + 6, groundY - 46, 20, 16);
            ctx.fillRect(x + 10, groundY - 58, 12, 14);
            ctx.fillStyle = '#F0F9FF';
            ctx.fillRect(x + 8, groundY - 46, 16, 4);
            ctx.fillRect(x + 12, groundY - 58, 8, 4);
          } else if (biome === 'cave') {
            // Glowing crystal cluster
            ctx.fillStyle = '#F59E0B';
            ctx.fillRect(x + 8, groundY - 22, 8, 22);
            ctx.fillStyle = '#FDE047';
            ctx.fillRect(x + 10, groundY - 28, 4, 10);
            ctx.fillStyle = '#38BDF8';
            ctx.fillRect(x + 18, groundY - 14, 6, 14);
          }
          break;
        }
      }
    }
  }

  private drawCheckpoint(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = '#475569';
    ctx.fillRect(x + 13, y - 24, 6, 56);
    ctx.fillStyle = this.checkpointReached ? '#38BDF8' : '#64748B';
    ctx.fillRect(x + 19, y - 24, 20, 16);
    if (this.checkpointReached) {
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(x + 22, y - 20, 8, 8);
    }
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x + 11, y - 28, 10, 6);
  }

  private drawGoalFlag(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const poleTop = y - 168;
    // Pedestal
    ctx.fillStyle = '#475569';
    ctx.fillRect(x + 4, y + 20, 24, 12);
    // Tall mast
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(x + 13, poleTop, 6, 192);
    // Golden finial orb
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x + 9, poleTop - 10, 14, 12);
    ctx.fillStyle = '#FEF9C3';
    ctx.fillRect(x + 11, poleTop - 8, 6, 4);
    // Animated flag banner
    const flagY = poleTop + 12 + this.flagSlideProgress * 110;
    const wave = Math.sin(this.animTime * 8) * 3;
    ctx.fillStyle = '#10B981';
    ctx.fillRect(x + 19, flagY, 34, 22);
    ctx.fillStyle = '#34D399';
    ctx.fillRect(x + 21, flagY + 2, 26 + wave, 8);
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(x + 30, flagY + 7, 8, 8);
  }
}
