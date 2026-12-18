import { hookshotAudio } from './hookshotAudio';
import {
  computeHookshotMedal,
  getHookshotMedalRank,
  HOOKSHOT_OUTFITS,
  type HookshotGhostSample,
  type HookshotHudSnapshot,
  type HookshotLevelDef,
  type HookshotMedal,
  type HookshotOutfitDef,
  type HookshotOutfitId,
  type HookshotRunResult,
} from '../types/hookshot';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  kind: 'circle' | 'spark' | 'confetti';
  rot: number;
  vrot: number;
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

interface ScarfNode {
  x: number;
  y: number;
  px: number;
  py: number;
}

interface PlatformRuntime {
  crumbleTimer: number; // -1 intact, >=0 counting down, -2 broken
  shakeX: number;
  awningSquash: number;
  awningVel: number;
}

interface InputState {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  hookHeld: boolean;
  pointerWorldX: number | null;
  pointerWorldY: number | null;
  pointerActive: boolean;
}

export interface HookshotEngineCallbacks {
  onHudUpdate: (hud: HookshotHudSnapshot) => void;
  onFinish: (result: HookshotRunResult) => void;
  onStartRun?: () => void;
  onAttempt?: () => void;
}

const FIXED_DT = 1 / 120;
const PLAYER_W = 24;
const PLAYER_H = 40;
const GRAVITY = 1520;
const RUN_ACCEL = 2500;
const AIR_ACCEL = 1150;
const MAX_RUN_SPEED = 410;
const GROUND_FRICTION = 2400;
const AIR_DRAG = 0.08;
const JUMP_SPEED = 615;
const COYOTE_TIME = 0.115;
const JUMP_BUFFER = 0.13;
const WALL_SLIDE_MAX = 150;
const WALL_JUMP_X = 430;
const WALL_JUMP_Y = 590;
const SWING_PUMP = 860;
const MIN_ROPE_LEN = 58;
const MAX_SPEED_CAP = 1220;
const PIXELS_PER_KMH = 14.5;

export class HookshotEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private level: HookshotLevelDef;
  private outfit: HookshotOutfitDef;
  private bestTimeSec: number | null;
  private bestMedal: HookshotMedal;
  private ghostSamples: HookshotGhostSample[] | null;
  private showGhost: boolean;
  private callbacks: HookshotEngineCallbacks;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private hudEmitTimer = 0;
  private clockTime = 0; // visual ambient clock

  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;

  // Player state
  private px = 0;
  private py = 0;
  private vx = 0;
  private vy = 0;
  private facing = 1;
  private grounded = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private wallDir = 0; // -1 left wall, 1 right wall
  private squashX = 1;
  private squashY = 1;
  private runCycle = 0;
  private footstepTimer = 0;
  private peakSpeedKmh = 0;

  // Grapple state
  private hookedAnchorIdx: number | null = null;
  private ropeLen = 0;
  private targetAnchorIdx: number | null = null;
  private lastHookedIdx: number | null = null;
  private comboCount = 0;
  private maxCombo = 0;
  private hookFlashTimer = 0;
  private boostGlowTimer = 0;
  private jumpConsumedHook = false; // prevents instant hook on initial ground jump press

  // Run state
  private runStarted = false;
  private finished = false;
  private elapsedSec = 0;
  private active = false;
  private paused = false;
  private hitStopTimer = 0;
  private shakeMag = 0;

  // Camera
  private camX = 0;
  private camY = 0;

  // Entities
  private platformStates: PlatformRuntime[] = [];
  private collectedParcels = new Set<string>();
  private particles: Particle[] = [];
  private floats: FloatingText[] = [];
  private scarf: ScarfNode[] = [];
  private trail: { x: number; y: number; life: number }[] = [];

  // Ghost recording
  private recordingGhost: HookshotGhostSample[] = [];
  private ghostRecordTimer = 0;

  // Input
  private input: InputState = {
    left: false,
    right: false,
    jumpHeld: false,
    hookHeld: false,
    pointerWorldX: null,
    pointerWorldY: null,
    pointerActive: false,
  };

  // Ambient clouds & gulls (deterministic per level)
  private clouds: { x: number; y: number; w: number; h: number; speed: number }[] = [];
  private gulls: { x: number; y: number; speed: number; phase: number; size: number }[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    level: HookshotLevelDef,
    outfitId: HookshotOutfitId,
    options: {
      bestTimeSec: number | null;
      bestMedal: HookshotMedal;
      ghost?: HookshotGhostSample[];
      showGhost: boolean;
    },
    callbacks: HookshotEngineCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.level = level;
    this.outfit = HOOKSHOT_OUTFITS.find((o) => o.id === outfitId) ?? HOOKSHOT_OUTFITS[0];
    this.bestTimeSec = options.bestTimeSec;
    this.bestMedal = options.bestMedal;
    this.ghostSamples = options.ghost && options.ghost.length > 2 ? options.ghost : null;
    this.showGhost = options.showGhost;
    this.callbacks = callbacks;

    this.initAmbient();
    this.reset(false);
    this.resize();
  }

  private initAmbient(): void {
    this.clouds = Array.from({ length: 12 }, (_, i) => ({
      x: (i * 390) % (this.level.worldWidth + 600),
      y: 45 + (i * 53) % 190,
      w: 110 + (i * 37) % 140,
      h: 28 + (i * 19) % 24,
      speed: 8 + (i % 4) * 5,
    }));
    this.gulls = Array.from({ length: 8 }, (_, i) => ({
      x: (i * 480) % this.level.worldWidth,
      y: 70 + (i * 41) % 210,
      speed: 26 + (i % 3) * 14,
      phase: i * 1.1,
      size: 6 + (i % 3) * 2.5,
    }));
  }

  public setLevel(
    level: HookshotLevelDef,
    options: {
      bestTimeSec: number | null;
      bestMedal: HookshotMedal;
      ghost?: HookshotGhostSample[];
    }
  ): void {
    this.level = level;
    this.bestTimeSec = options.bestTimeSec;
    this.bestMedal = options.bestMedal;
    this.ghostSamples = options.ghost && options.ghost.length > 2 ? options.ghost : null;
    this.initAmbient();
    this.reset(false);
  }

  public setOutfit(outfitId: HookshotOutfitId): void {
    this.outfit = HOOKSHOT_OUTFITS.find((o) => o.id === outfitId) ?? HOOKSHOT_OUTFITS[0];
  }

  public setShowGhost(show: boolean): void {
    this.showGhost = show;
  }

  public setBestRecord(
    bestTimeSec: number | null,
    bestMedal: HookshotMedal,
    ghost?: HookshotGhostSample[]
  ): void {
    this.bestTimeSec = bestTimeSec;
    this.bestMedal = bestMedal;
    if (ghost && ghost.length > 2) {
      this.ghostSamples = ghost;
    }
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (active) {
      this.paused = false;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;
      this.tick(rawDt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, Math.round(rect.width));
    const height = Math.max(260, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (width !== this.viewW || height !== this.viewH || dpr !== this.dpr) {
      this.viewW = width;
      this.viewH = height;
      this.dpr = dpr;
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
  }

  public reset(playSound = true): void {
    if (playSound) hookshotAudio.playReset();
    this.px = this.level.spawn.x;
    this.py = this.level.spawn.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.wallDir = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.peakSpeedKmh = 0;

    this.hookedAnchorIdx = null;
    this.targetAnchorIdx = null;
    this.lastHookedIdx = null;
    this.comboCount = 0;
    this.maxCombo = 0;
    this.ropeLen = 0;
    this.hookFlashTimer = 0;
    this.boostGlowTimer = 0;
    this.jumpConsumedHook = false;

    this.runStarted = false;
    this.finished = false;
    this.elapsedSec = 0;
    this.hitStopTimer = 0;
    this.shakeMag = 0;

    this.platformStates = this.level.platforms.map(() => ({
      crumbleTimer: -1,
      shakeX: 0,
      awningSquash: 0,
      awningVel: 0,
    }));
    this.collectedParcels.clear();
    this.particles = [];
    this.floats = [];
    this.trail = [];
    this.recordingGhost = [];
    this.ghostRecordTimer = 0;

    this.scarf = Array.from({ length: 8 }, (_, i) => ({
      x: this.px - i * 6,
      y: this.py + 12,
      px: this.px - i * 6,
      py: this.py + 12,
    }));

    const scale = this.getWorldScale();
    const visibleW = this.viewW / scale;
    const visibleH = this.viewH / scale;
    this.camX = Math.max(0, this.px - visibleW * 0.25);
    this.camY = Math.max(-80, Math.min(240, this.py - visibleH * 0.56));

    this.emitHud();
  }

  // Input handlers
  public setMoveLeft(down: boolean): void {
    this.input.left = down;
    if (down) this.ensureRunStarted();
  }

  public setMoveRight(down: boolean): void {
    this.input.right = down;
    if (down) this.ensureRunStarted();
  }

  public setJumpInput(down: boolean): void {
    if (down && !this.input.jumpHeld) {
      this.ensureRunStarted();
      if (this.active && !this.paused && !this.finished) {
        if (this.grounded || this.coyoteTimer > 0 || this.wallDir !== 0) {
          this.jumpBufferTimer = JUMP_BUFFER;
          this.jumpConsumedHook = true;
        } else {
          // Airborne Space/Up attempts grapple hook!
          this.jumpConsumedHook = false;
          this.tryAttachHook();
        }
      }
    }
    if (!down) {
      if (this.hookedAnchorIdx !== null && !this.input.hookHeld && !this.input.pointerActive) {
        this.releaseHook();
      }
      this.jumpConsumedHook = false;
    }
    this.input.jumpHeld = down;
  }

  public setHookInput(down: boolean): void {
    if (down && !this.input.hookHeld) {
      this.ensureRunStarted();
      if (this.active && !this.paused && !this.finished) {
        this.tryAttachHook();
      }
    }
    if (!down && this.hookedAnchorIdx !== null && !this.input.pointerActive) {
      if (!this.input.jumpHeld || this.jumpConsumedHook) {
        this.releaseHook();
      }
    }
    this.input.hookHeld = down;
  }

  public handlePointerMove(clientX: number, clientY: number): void {
    const world = this.screenToWorld(clientX, clientY);
    this.input.pointerWorldX = world.x;
    this.input.pointerWorldY = world.y;
  }

  public handlePointerDown(clientX: number, clientY: number): void {
    hookshotAudio.unlock();
    const world = this.screenToWorld(clientX, clientY);
    this.input.pointerWorldX = world.x;
    this.input.pointerWorldY = world.y;
    this.input.pointerActive = true;
    this.ensureRunStarted();
    if (this.active && !this.paused && !this.finished) {
      this.tryAttachHook(true);
    }
  }

  public handlePointerUp(): void {
    this.input.pointerActive = false;
    if (this.hookedAnchorIdx !== null && !this.input.hookHeld) {
      this.releaseHook();
    }
  }

  private ensureRunStarted(): void {
    if (this.active && !this.paused && !this.finished && !this.runStarted) {
      this.runStarted = true;
      this.callbacks.onStartRun?.();
    }
  }

  private getWorldScale(): number {
    return Math.max(0.62, Math.min(1.18, this.viewH / 640));
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const scale = this.getWorldScale();
    return {
      x: sx / scale + this.camX,
      y: sy / scale + this.camY,
    };
  }

  private findBestAnchor(preferPointer = false): number | null {
    const cx = this.px + PLAYER_W * 0.5;
    const cy = this.py + PLAYER_H * 0.35;
    let bestIdx: number | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.level.anchors.length; i++) {
      const a = this.level.anchors[i];
      const maxR = a.radius ?? 320;
      const dx = a.x - cx;
      const dy = a.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR || dist < 24) continue;

      let score = dist;
      if (preferPointer && this.input.pointerWorldX !== null && this.input.pointerWorldY !== null) {
        const pd = Math.hypot(a.x - this.input.pointerWorldX, a.y - this.input.pointerWorldY);
        score = pd * 1.4 + dist * 0.3;
      } else {
        // Favor anchors slightly ahead in the direction of movement/facing
        const aheadBias = dx * this.facing > -40 ? -85 : 140;
        const alreadyLast = this.lastHookedIdx === i && !this.grounded ? 190 : 0;
        score = dist + aheadBias + alreadyLast;
      }

      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private tryAttachHook(preferPointer = false): void {
    const idx = this.findBestAnchor(preferPointer);
    if (idx === null) return;
    const a = this.level.anchors[idx];
    const cx = this.px + PLAYER_W * 0.5;
    const cy = this.py + PLAYER_H * 0.35;
    const dist = Math.hypot(a.x - cx, a.y - cy);

    this.hookedAnchorIdx = idx;
    this.ropeLen = Math.max(MIN_ROPE_LEN, dist * 0.92); // subtle snappy reel-in
    this.grounded = false;
    this.hookFlashTimer = 0.14;

    if (this.lastHookedIdx !== idx) {
      this.comboCount = Math.min(12, this.comboCount + 1);
      this.maxCombo = Math.max(this.maxCombo, this.comboCount);
      this.lastHookedIdx = idx;
    }

    // Add a tiny forward-tangent latch impulse if nearly stopped
    const speed = Math.hypot(this.vx, this.vy);
    if (speed < 240) {
      this.vx += this.facing * 125;
    }

    this.shakeMag = Math.max(this.shakeMag, 3.2);
    hookshotAudio.playHookLatch(this.comboCount);
    this.spawnBurst(a.x, a.y, '#FDE047', 10, 210);
    if (this.comboCount >= 2) {
      this.floats.push({
        x: a.x,
        y: a.y - 26,
        vy: -55,
        text: `Chain ×${this.comboCount}`,
        color: '#FDE047',
        life: 0.72,
        maxLife: 0.72,
      });
    }
  }

  private releaseHook(): void {
    if (this.hookedAnchorIdx === null) return;
    const speed = Math.hypot(this.vx, this.vy);
    this.hookedAnchorIdx = null;

    // Reward clean upward/forward slingshot releases!
    if (speed > 260 && this.vy < 180) {
      const boost = this.vx > 0 && this.vy < 0 ? 128 : 88;
      const nx = this.vx / speed;
      const ny = this.vy / speed;
      this.vx += nx * boost;
      this.vy = Math.min(this.vy + ny * boost - 95, this.vy - 60);
      this.boostGlowTimer = 0.28;
      this.squashX = 1.24;
      this.squashY = 0.8;
      this.spawnBurst(this.px + PLAYER_W * 0.5, this.py + PLAYER_H * 0.5, '#FCD34D', 8, 170);
      hookshotAudio.playReleaseBoost(speed / 500);
    } else {
      hookshotAudio.playReleaseBoost(0.4);
    }
  }

  private tick(dt: number): void {
    this.clockTime += dt;
    this.updateAmbient(dt);

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.updateParticles(dt * 0.4);
      return;
    }

    if (this.paused || !this.active) {
      this.updateScarf(dt);
      this.updateParticles(dt);
      return;
    }

    this.accumulator += dt;
    while (this.accumulator >= FIXED_DT) {
      this.stepPhysics(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    this.updateScarf(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.04) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private stepPhysics(dt: number): void {
    // Awning spring animation
    for (let i = 0; i < this.platformStates.length; i++) {
      const ps = this.platformStates[i];
      if (ps.awningSquash !== 0 || ps.awningVel !== 0) {
        const springF = -ps.awningSquash * 210 - ps.awningVel * 14;
        ps.awningVel += springF * dt;
        ps.awningSquash += ps.awningVel * dt;
        if (Math.abs(ps.awningSquash) < 0.01 && Math.abs(ps.awningVel) < 0.05) {
          ps.awningSquash = 0;
          ps.awningVel = 0;
        }
      }
      if (ps.crumbleTimer >= 0) {
        ps.crumbleTimer += dt;
        ps.shakeX = Math.sin(ps.crumbleTimer * 70) * 3.5;
        if (ps.crumbleTimer >= 0.36) {
          const p = this.level.platforms[i];
          ps.crumbleTimer = -2; // broken
          ps.shakeX = 0;
          hookshotAudio.playCrumble();
          this.spawnBurst(p.x + p.w * 0.5, p.y + 18, '#64748B', 14, 210);
        }
      }
    }

    if (this.finished) {
      // Gentle settle after delivery
      this.vx *= Math.pow(0.08, dt);
      this.vy += GRAVITY * dt;
      this.px += this.vx * dt;
      this.py += this.vy * dt;
      this.resolveCollisions();
      return;
    }

    if (this.runStarted) {
      this.elapsedSec += dt;
      this.ghostRecordTimer += dt;
      if (this.ghostRecordTimer >= 0.05 && this.recordingGhost.length < 1800) {
        this.ghostRecordTimer = 0;
        const a = this.hookedAnchorIdx !== null ? this.level.anchors[this.hookedAnchorIdx] : null;
        this.recordingGhost.push({
          t: Number(this.elapsedSec.toFixed(3)),
          x: Math.round(this.px),
          y: Math.round(this.py),
          hooked: Boolean(a),
          ax: a ? a.x : 0,
          ay: a ? a.y : 0,
        });
      }
    }

    this.hookFlashTimer = Math.max(0, this.hookFlashTimer - dt);
    this.boostGlowTimer = Math.max(0, this.boostGlowTimer - dt);
    this.shakeMag = Math.max(0, this.shakeMag - dt * 18);
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);

    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
      this.lastHookedIdx = null;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    const moveDir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    if (moveDir !== 0) {
      this.facing = moveDir;
    }

    // Horizontal movement
    if (this.hookedAnchorIdx === null) {
      if (this.grounded) {
        if (moveDir !== 0) {
          this.vx += moveDir * RUN_ACCEL * dt;
          if (Math.abs(this.vx) > MAX_RUN_SPEED && Math.sign(this.vx) === moveDir) {
            // Preserve momentum earned from swings with gentle bleed
            this.vx += (moveDir * MAX_RUN_SPEED - this.vx) * Math.min(1, dt * 2.4);
          }
        } else {
          const drop = GROUND_FRICTION * dt;
          if (Math.abs(this.vx) <= drop) this.vx = 0;
          else this.vx -= Math.sign(this.vx) * drop;
        }
      } else {
        if (moveDir !== 0) {
          if (Math.sign(this.vx) !== moveDir || Math.abs(this.vx) < MAX_RUN_SPEED * 1.08) {
            this.vx += moveDir * AIR_ACCEL * dt;
          }
        }
        this.vx *= Math.pow(1 - AIR_DRAG, dt);
      }
    }

    // Gravity
    this.vy += GRAVITY * dt;

    // Updrafts
    if (this.level.updrafts) {
      const cx = this.px + PLAYER_W * 0.5;
      const cy = this.py + PLAYER_H * 0.5;
      for (const u of this.level.updrafts) {
        if (cx >= u.x && cx <= u.x + u.w && cy >= u.y && cy <= u.y + u.h) {
          this.vy -= u.force * dt;
          if (this.vy < -590) this.vy = -590;
          if (Math.random() < 0.25) {
            this.particles.push({
              x: cx + (Math.random() - 0.5) * 28,
              y: cy + 16,
              vx: (Math.random() - 0.5) * 25,
              vy: -260 - Math.random() * 140,
              life: 0.35,
              maxLife: 0.35,
              size: 2.5,
              color: 'rgba(255,255,255,0.65)',
              gravity: 0,
              kind: 'circle',
              rot: 0,
              vrot: 0,
            });
          }
        }
      }
    }

    // Grapple Pendulum Constraint
    if (this.hookedAnchorIdx !== null) {
      const anchor = this.level.anchors[this.hookedAnchorIdx];
      const cx = this.px + PLAYER_W * 0.5;
      const cy = this.py + PLAYER_H * 0.35;
      const dx = cx - anchor.x;
      const dy = cy - anchor.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      // Tangent vector pointing roughly right/counter-clockwise at bottom of swing
      const tx = -ny;
      const ty = nx;

      // Pendulum pump using left/right
      if (moveDir !== 0) {
        const pumpSign = tx * moveDir >= 0 ? moveDir : -moveDir;
        this.vx += tx * pumpSign * SWING_PUMP * dt;
        this.vy += ty * pumpSign * SWING_PUMP * 0.35 * dt;
      }

      // Gently shorten rope slightly when holding jump/hook high to keep swing snappy
      if (this.ropeLen > 125 && dy > 20) {
        this.ropeLen = Math.max(125, this.ropeLen - 28 * dt);
      }

      if (dist >= this.ropeLen) {
        // Pull back onto rope circle
        const pullX = anchor.x + nx * this.ropeLen - PLAYER_W * 0.5;
        const pullY = anchor.y + ny * this.ropeLen - PLAYER_H * 0.35;
        this.px = pullX;
        this.py = pullY;

        // Remove outward radial velocity, preserve tangential momentum
        const radialVel = this.vx * nx + this.vy * ny;
        if (radialVel > 0) {
          this.vx -= radialVel * nx;
          this.vy -= radialVel * ny;
        }
      }
    }

    // Jump / Wall-jump
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.vy = -JUMP_SPEED;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.squashX = 0.78;
        this.squashY = 1.26;
        hookshotAudio.playJump();
        this.spawnBurst(this.px + PLAYER_W * 0.5, this.py + PLAYER_H, '#E7E5E4', 6, 95);
      } else if (this.wallDir !== 0) {
        this.vx = -this.wallDir * WALL_JUMP_X;
        this.vy = -WALL_JUMP_Y;
        this.facing = -this.wallDir;
        this.wallDir = 0;
        this.jumpBufferTimer = 0;
        this.squashX = 0.78;
        this.squashY = 1.24;
        hookshotAudio.playJump();
        this.spawnBurst(this.px + PLAYER_W * 0.5, this.py + PLAYER_H * 0.5, '#F5F5F4', 7, 120);
      }
    }

    // Clamp max velocity
    const curSpd = Math.hypot(this.vx, this.vy);
    if (curSpd > MAX_SPEED_CAP) {
      const f = MAX_SPEED_CAP / curSpd;
      this.vx *= f;
      this.vy *= f;
    }

    // Track peak speed
    const kmh = Math.round(Math.hypot(this.vx, this.vy) / PIXELS_PER_KMH);
    if (kmh > this.peakSpeedKmh) this.peakSpeedKmh = kmh;

    // Integrate position
    this.px += this.vx * dt;
    this.py += this.vy * dt;

    // Left boundary clamp
    if (this.px < 0) {
      this.px = 0;
      if (this.vx < 0) this.vx = 0;
    }
    if (this.px + PLAYER_W > this.level.worldWidth) {
      this.px = this.level.worldWidth - PLAYER_W;
      if (this.vx > 0) this.vx = 0;
    }

    this.resolveCollisions();

    // Update target anchor reticle when airborne or near edge
    this.targetAnchorIdx = this.hookedAnchorIdx === null ? this.findBestAnchor(this.input.pointerActive) : null;

    // Speed trail
    if (Math.hypot(this.vx, this.vy) > 470 && Math.random() < 0.45) {
      this.trail.push({
        x: this.px + PLAYER_W * 0.5,
        y: this.py + PLAYER_H * 0.45,
        life: 0.22,
      });
    }

    // Footstep cycle
    if (this.grounded && Math.abs(this.vx) > 65) {
      this.runCycle += Math.abs(this.vx) * dt * 0.045;
      this.footstepTimer += dt;
      if (this.footstepTimer > Math.max(0.16, 0.34 - Math.abs(this.vx) * 0.00035)) {
        this.footstepTimer = 0;
        this.spawnBurst(this.px + PLAYER_W * 0.5, this.py + PLAYER_H, '#E7E5E4', 2, 45);
      }
    }

    // Collectible parcels
    const cx = this.px + PLAYER_W * 0.5;
    const cy = this.py + PLAYER_H * 0.5;
    for (const parcel of this.level.parcels) {
      if (this.collectedParcels.has(parcel.id)) continue;
      if (Math.hypot(parcel.x - cx, parcel.y - cy) < 34) {
        this.collectedParcels.add(parcel.id);
        hookshotAudio.playParcelPickup();
        this.spawnBurst(parcel.x, parcel.y, '#FDE047', 12, 190);
        this.floats.push({
          x: parcel.x,
          y: parcel.y - 16,
          vy: -60,
          text: '+Airmail',
          color: '#FEF08A',
          life: 0.85,
          maxLife: 0.85,
        });
      }
    }

    // Hazards
    if (this.level.hazards) {
      for (const h of this.level.hazards) {
        if (h.kind === 'steam' && h.period) {
          const cycle = ((this.clockTime + (h.phase ?? 0)) % h.period) / h.period;
          if (cycle < 0.45) continue; // steam off
        }
        if (
          this.px + PLAYER_W > h.x + 4 &&
          this.px < h.x + h.w - 4 &&
          this.py + PLAYER_H > h.y + 4 &&
          this.py < h.y + h.h - 4
        ) {
          this.callbacks.onAttempt?.();
          this.reset(true);
          return;
        }
      }
    }

    // Fall death -> instant zero-latency respawn
    if (this.py > this.level.deathY) {
      this.callbacks.onAttempt?.();
      this.reset(true);
      return;
    }

    // Goal check
    const g = this.level.goal;
    if (
      this.px + PLAYER_W > g.x &&
      this.px < g.x + g.w &&
      this.py + PLAYER_H > g.y &&
      this.py < g.y + g.h
    ) {
      this.completeRun();
    }
  }

  private resolveCollisions(): void {
    const wasGrounded = this.grounded;
    const prevVy = this.vy;
    this.grounded = false;
    this.wallDir = 0;

    for (let i = 0; i < this.level.platforms.length; i++) {
      const p = this.level.platforms[i];
      const ps = this.platformStates[i];
      if (ps.crumbleTimer === -2) continue;

      if (
        this.px + PLAYER_W > p.x &&
        this.px < p.x + p.w &&
        this.py + PLAYER_H > p.y &&
        this.py < p.y + p.h
      ) {
        const overlapL = this.px + PLAYER_W - p.x;
        const overlapR = p.x + p.w - this.px;
        const overlapT = this.py + PLAYER_H - p.y;
        const overlapB = p.y + p.h - this.py;
        const minOverlap = Math.min(overlapL, overlapR, overlapT, overlapB);

        if (minOverlap === overlapT && this.vy >= 0) {
          this.py = p.y - PLAYER_H;

          if (p.awning) {
            this.vy = p.bounceVelocity ?? -780;
            this.vx = Math.max(this.vx, 220);
            this.grounded = false;
            this.hookedAnchorIdx = null;
            this.squashX = 0.72;
            this.squashY = 1.32;
            ps.awningSquash = 14;
            ps.awningVel = 120;
            this.shakeMag = Math.max(this.shakeMag, 5);
            hookshotAudio.playAwningBounce();
            this.spawnBurst(this.px + PLAYER_W * 0.5, p.y, '#FDE68A', 10, 175);
            continue;
          }

          this.vy = 0;
          this.grounded = true;
          this.comboCount = 0;

          if (p.crumble && ps.crumbleTimer === -1) {
            ps.crumbleTimer = 0;
          }

          if (!wasGrounded && prevVy > 190) {
            const intensity = Math.min(1, prevVy / 900);
            this.squashX = 1 + intensity * 0.25;
            this.squashY = 1 - intensity * 0.22;
            this.shakeMag = Math.max(this.shakeMag, intensity * 4.5);
            hookshotAudio.playLand(intensity);
            this.spawnBurst(this.px + PLAYER_W * 0.5, p.y, '#E7E5E4', 6, 110);
          }
        } else if (minOverlap === overlapB && this.vy < 0) {
          this.py = p.y + p.h;
          this.vy = 0;
        } else if (minOverlap === overlapL) {
          this.px = p.x - PLAYER_W;
          if (this.vx > 0) this.vx = 0;
          if (!this.grounded && this.vy > 0) {
            this.wallDir = 1;
            this.vy = Math.min(this.vy, WALL_SLIDE_MAX);
          }
        } else if (minOverlap === overlapR) {
          this.px = p.x + p.w;
          if (this.vx < 0) this.vx = 0;
          if (!this.grounded && this.vy > 0) {
            this.wallDir = -1;
            this.vy = Math.min(this.vy, WALL_SLIDE_MAX);
          }
        }
      }
    }
  }

  private completeRun(): void {
    this.finished = true;
    this.hookedAnchorIdx = null;
    this.hitStopTimer = 0.04;
    this.shakeMag = 7;

    const timeSec = Math.max(0.1, Number(this.elapsedSec.toFixed(2)));
    const medal = computeHookshotMedal(timeSec, this.level.medals);
    const isNewBest = this.bestTimeSec === null || timeSec < this.bestTimeSec;
    const isNewMedal = getHookshotMedalRank(medal) > getHookshotMedalRank(this.bestMedal);
    const pbDeltaSec =
      this.bestTimeSec !== null ? Number((timeSec - this.bestTimeSec).toFixed(2)) : null;

    const parcelsCollected = this.collectedParcels.size;
    const parcelsTotal = this.level.parcels.length;

    const medalXp =
      medal === 'author' ? 95 : medal === 'gold' ? 70 : medal === 'silver' ? 50 : medal === 'bronze' ? 35 : 20;
    const xpEarned = medalXp + parcelsCollected * 15 + (isNewBest ? 20 : 0);

    hookshotAudio.playFinish();
    this.spawnConfetti(this.level.goal.x + this.level.goal.w * 0.5, this.level.goal.y + 30, 48);

    const ghostSnapshot = [...this.recordingGhost];
    if (isNewBest) {
      this.bestTimeSec = timeSec;
      this.ghostSamples = ghostSnapshot;
    }
    if (isNewMedal) {
      this.bestMedal = medal;
    }

    this.callbacks.onFinish({
      districtId: this.level.id,
      timeSec,
      medal,
      isNewBest,
      isNewMedal,
      pbDeltaSec,
      parcelsCollected,
      parcelsTotal,
      peakSpeedKmh: this.peakSpeedKmh,
      xpEarned,
      maxCombo: this.maxCombo,
      ghost: ghostSnapshot,
    });
  }

  private updateAmbient(dt: number): void {
    for (const c of this.clouds) {
      c.x -= c.speed * dt;
      if (c.x + c.w < -200) {
        c.x = this.level.worldWidth + 240;
      }
    }
    for (const g of this.gulls) {
      g.x += g.speed * dt;
      g.phase += dt * 4.5;
      if (g.x > this.level.worldWidth + 160) g.x = -120;
    }
  }

  private updateScarf(dt: number): void {
    if (this.scarf.length === 0) return;
    const neckX = this.px + PLAYER_W * 0.5 - this.facing * 4;
    const neckY = this.py + 12;
    this.scarf[0].x = neckX;
    this.scarf[0].y = neckY;

    const windX = -this.facing * 85 - this.vx * 0.35 + Math.sin(this.clockTime * 7) * 28;
    const windY = -12 + Math.cos(this.clockTime * 5.2) * 32;

    for (let i = 1; i < this.scarf.length; i++) {
      const n = this.scarf[i];
      const nvx = (n.x - n.px) * 0.86;
      const nvy = (n.y - n.py) * 0.86;
      n.px = n.x;
      n.py = n.y;
      n.x += nvx + windX * dt * dt * 20;
      n.y += nvy + (280 + windY) * dt * dt * 10;
    }

    const segLen = 5.5;
    for (let iter = 0; iter < 3; iter++) {
      this.scarf[0].x = neckX;
      this.scarf[0].y = neckY;
      for (let i = 1; i < this.scarf.length; i++) {
        const prev = this.scarf[i - 1];
        const curr = this.scarf[i];
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const d = Math.hypot(dx, dy) || 1;
        const diff = (d - segLen) / d;
        curr.x -= dx * diff;
        curr.y -= dy * diff;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }

    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floats.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
    }

    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }
  }

  private updateCamera(dt: number): void {
    const scale = this.getWorldScale();
    const visibleW = this.viewW / scale;
    const visibleH = this.viewH / scale;
    const lookAheadX = Math.max(80, Math.min(260, this.vx * 0.34 + (this.facing > 0 ? 110 : -40)));
    const targetX = this.px + lookAheadX - visibleW * 0.38;
    const clampedX = Math.max(0, Math.min(Math.max(0, this.level.worldWidth - visibleW), targetX));

    const targetY = this.py - visibleH * 0.56 + this.vy * 0.08;
    const clampedY = Math.max(-140, Math.min(250, targetY));

    this.camX += (clampedX - this.camX) * Math.min(1, dt * 7.5);
    this.camY += (clampedY - this.camY) * Math.min(1, dt * 5.2);
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 40,
        life: 0.28 + Math.random() * 0.28,
        maxLife: 0.56,
        size: 2.2 + Math.random() * 2.8,
        color,
        gravity: 420,
        kind: 'circle',
        rot: 0,
        vrot: 0,
      });
    }
  }

  private spawnConfetti(x: number, y: number, count: number): void {
    const colors = ['#FACC15', '#10B981', '#F59E0B', '#FEF3C7', '#38BDF8', '#FB7185'];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const spd = 180 + Math.random() * 340;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 60,
        life: 1.1 + Math.random() * 0.9,
        maxLife: 2.0,
        size: 4 + Math.random() * 4,
        color: colors[i % colors.length],
        gravity: 460,
        kind: 'confetti',
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 10,
      });
    }
  }

  private emitHud(): void {
    const speedKmh = Math.round(Math.hypot(this.vx, this.vy) / PIXELS_PER_KMH);
    const totalDist = Math.max(1, this.level.goal.x - this.level.spawn.x);
    const progressPct = Math.max(0, Math.min(100, Math.round(((this.px - this.level.spawn.x) / totalDist) * 100)));
    const pbDeltaSec =
      this.bestTimeSec !== null && this.runStarted
        ? Number((this.elapsedSec - this.bestTimeSec).toFixed(2))
        : null;

    this.callbacks.onHudUpdate({
      elapsedSec: this.elapsedSec,
      speedKmh,
      parcelsCollected: this.collectedParcels.size,
      parcelsTotal: this.level.parcels.length,
      hooked: this.hookedAnchorIdx !== null,
      hasTarget: this.targetAnchorIdx !== null,
      comboCount: this.comboCount,
      progressPct,
      pbDeltaSec,
    });
  }

  private sampleGhostAt(timeSec: number): HookshotGhostSample | null {
    if (!this.ghostSamples || this.ghostSamples.length < 2) return null;
    const arr = this.ghostSamples;
    if (timeSec <= arr[0].t) return arr[0];
    const last = arr[arr.length - 1];
    if (timeSec >= last.t) return last;

    let lo = 0;
    let hi = arr.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].t <= timeSec) lo = mid;
      else hi = mid;
    }
    const a = arr[lo];
    const b = arr[hi];
    const span = Math.max(0.001, b.t - a.t);
    const f = (timeSec - a.t) / span;
    return {
      t: timeSec,
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      hooked: a.hooked,
      ax: a.ax,
      ay: a.ay,
    };
  }

  // ==================== RENDERING ====================
  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    this.drawSkyAndParallax(ctx);

    const scale = this.getWorldScale();
    const sx = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const sy = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-this.camX + sx, -this.camY + sy);

    this.drawUpdrafts(ctx);
    this.drawAnchorSupports(ctx);
    this.drawPlatforms(ctx);
    this.drawHazards(ctx);
    this.drawGoal(ctx);
    this.drawParcels(ctx);
    this.drawGhost(ctx);
    this.drawTargetReticle(ctx);
    this.drawRope(ctx);
    this.drawTrail(ctx);
    this.drawCourier(ctx);
    this.drawAnchors(ctx);
    this.drawParticles(ctx);
    this.drawFloatingTexts(ctx);

    ctx.restore();

    // Subtle high-speed wind lines overlay
    const spd = Math.hypot(this.vx, this.vy);
    if (spd > 560 && !this.finished) {
      const alpha = Math.min(0.28, (spd - 560) / 800);
      ctx.strokeStyle = `rgba(255, 250, 235, ${alpha})`;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 10; i++) {
        const ly = ((i * 97 + this.clockTime * 900) % this.viewH);
        const lx = this.viewW - ((this.clockTime * 2200 + i * 240) % (this.viewW + 200));
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx - 80 - (i % 3) * 40, ly);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawSkyAndParallax(ctx: CanvasRenderingContext2D): void {
    const pal = this.level.palette;
    const w = this.viewW;
    const h = this.viewH;

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, pal.top);
    skyGrad.addColorStop(0.55, pal.mid);
    skyGrad.addColorStop(1, pal.bottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Sun & atmospheric glow
    const sunX = w * 0.72 - this.camX * 0.02;
    const sunY = h * 0.34;
    const glow = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 195);
    glow.addColorStop(0, pal.sun);
    glow.addColorStop(0.32, pal.sunGlow);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 195, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fill();

    // Clouds (parallax 0.08)
    ctx.fillStyle = pal.cloud;
    for (const c of this.clouds) {
      const cx = (c.x - this.camX * 0.08) % (w + 460);
      const drawX = cx < -240 ? cx + w + 460 : cx;
      const drawY = c.y * (h / 640);
      ctx.beginPath();
      ctx.ellipse(drawX, drawY, c.w * 0.5, c.h * 0.55, 0, 0, Math.PI * 2);
      ctx.ellipse(drawX - c.w * 0.25, drawY + 5, c.w * 0.32, c.h * 0.45, 0, 0, Math.PI * 2);
      ctx.ellipse(drawX + c.w * 0.26, drawY + 6, c.w * 0.34, c.h * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant harbor horizon water band
    const waterY = h * 0.72;
    ctx.fillStyle = pal.water;
    ctx.fillRect(0, waterY, w, h - waterY);

    // Distant skyline + suspension bridge (parallax 0.14)
    ctx.fillStyle = pal.farCity;
    const farShift = -(this.camX * 0.14) % 900;
    for (let rep = -1; rep <= Math.ceil(w / 900) + 1; rep++) {
      const bx = farShift + rep * 900;
      const towers = [
        [0, 62, 110],
        [68, 48, 82],
        [124, 58, 138],
        [192, 74, 96],
        [278, 42, 152],
        [330, 86, 108],
        [428, 54, 88],
        [520, 14, 165], // bridge pylon
        [690, 14, 165], // bridge pylon
        [740, 62, 92],
        [812, 82, 118],
      ];
      for (const [ox, tw, th] of towers) {
        ctx.fillRect(bx + ox, waterY - th + 8, tw, th);
      }
      // Suspension cable silhouette
      ctx.strokeStyle = pal.farCity;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx + 475, waterY - 12);
      ctx.quadraticCurveTo(bx + 527, waterY - 140, bx + 527, waterY - 154);
      ctx.quadraticCurveTo(bx + 612, waterY - 58, bx + 697, waterY - 154);
      ctx.quadraticCurveTo(bx + 704, waterY - 135, bx + 748, waterY - 12);
      ctx.stroke();
    }

    // Soaring gulls (parallax 0.22)
    ctx.strokeStyle = 'rgba(255, 252, 242, 0.85)';
    ctx.lineWidth = 1.8;
    for (const g of this.gulls) {
      const gx = (g.x - this.camX * 0.22) % (w + 260);
      const drawX = gx < -80 ? gx + w + 260 : gx;
      const drawY = g.y * (h / 640);
      const flap = Math.sin(g.phase) * g.size * 0.45;
      ctx.beginPath();
      ctx.moveTo(drawX - g.size, drawY + flap);
      ctx.quadraticCurveTo(drawX - g.size * 0.4, drawY - g.size * 0.45, drawX, drawY);
      ctx.quadraticCurveTo(drawX + g.size * 0.4, drawY - g.size * 0.45, drawX + g.size, drawY + flap);
      ctx.stroke();
    }

    // Mid-ground tenement rooftops (parallax 0.28)
    const midShift = -(this.camX * 0.28) % 640;
    for (let rep = -1; rep <= Math.ceil(w / 640) + 1; rep++) {
      const bx = midShift + rep * 640;
      const roofs = [
        [10, 110, 148],
        [130, 96, 115],
        [238, 128, 168],
        [380, 108, 126],
        [500, 126, 152],
      ];
      for (const [ox, rw, rh] of roofs) {
        const ry = h - rh + 12;
        ctx.fillStyle = pal.midCity;
        ctx.globalAlpha = 0.52;
        ctx.fillRect(bx + ox, ry, rw, rh);
        ctx.fillStyle = pal.roofAccent;
        ctx.fillRect(bx + ox - 4, ry - 8, rw + 8, 10);
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = pal.windowGlow;
        for (let wy = ry + 18; wy < h - 18; wy += 24) {
          for (let wx = bx + ox + 14; wx < bx + ox + rw - 16; wx += 22) {
            if (((wx * 7 + wy * 3) & 3) === 0) {
              ctx.fillRect(wx, wy, 7, 10);
            }
          }
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawUpdrafts(ctx: CanvasRenderingContext2D): void {
    if (!this.level.updrafts) return;
    for (const u of this.level.updrafts) {
      const grad = ctx.createLinearGradient(0, u.y + u.h, 0, u.y);
      grad.addColorStop(0, 'rgba(255, 252, 240, 0.28)');
      grad.addColorStop(1, 'rgba(255, 252, 240, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(u.x, u.y, u.w, u.h);

      // Rising wind ribbons
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const rx = u.x + 20 + i * ((u.w - 40) / 3);
        const offset = (this.clockTime * 190 + i * 110) % u.h;
        const ry = u.y + u.h - offset;
        const len = Math.min(62, ry - u.y);
        if (len > 8) {
          ctx.beginPath();
          ctx.moveTo(rx + Math.sin(this.clockTime * 5 + i) * 5, ry);
          ctx.lineTo(rx - Math.sin(this.clockTime * 5 + i) * 5, ry - len);
          ctx.stroke();
        }
      }
    }
  }

  private drawAnchorSupports(ctx: CanvasRenderingContext2D): void {
    for (const a of this.level.anchors) {
      ctx.save();
      if (a.kind === 'crane') {
        // Steel gantry arm hanging from above
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(a.x, -260);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x - 10, a.y - 36);
        ctx.lineTo(a.x + 10, a.y - 36);
        ctx.lineTo(a.x, a.y - 8);
        ctx.closePath();
        ctx.stroke();
      } else if (a.kind === 'lantern') {
        ctx.strokeStyle = '#44403C';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, -220);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();
      } else {
        // Thin skyline support wire / mast
        ctx.strokeStyle = 'rgba(41, 37, 36, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x, -240);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawAnchors(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.level.anchors.length; i++) {
      const a = this.level.anchors[i];
      const isHooked = this.hookedAnchorIdx === i;
      const isTarget = this.targetAnchorIdx === i;

      ctx.save();
      ctx.translate(a.x, a.y);

      if (a.kind === 'lantern') {
        const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
        glow.addColorStop(0, 'rgba(251, 191, 36, 0.65)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 46, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer brass mount shadow
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.arc(0, 0, isHooked ? 16 : 14, 0, Math.PI * 2);
      ctx.fill();

      // Golden brass ring
      ctx.fillStyle = isHooked ? '#FEF08A' : isTarget ? '#FCD34D' : '#D97706';
      ctx.beginPath();
      ctx.arc(0, 0, isHooked ? 13 : 11, 0, Math.PI * 2);
      ctx.fill();

      // Inner dark hole
      ctx.fillStyle = isHooked ? '#B45309' : '#451A03';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Crisp specular highlight
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(-4, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawTargetReticle(ctx: CanvasRenderingContext2D): void {
    if (this.targetAnchorIdx === null || this.hookedAnchorIdx !== null) return;
    const a = this.level.anchors[this.targetAnchorIdx];
    const cx = this.px + PLAYER_W * 0.5;
    const cy = this.py + PLAYER_H * 0.35;

    ctx.save();
    // Subtle dashed aim guide
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.52)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(a.x, a.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pulsing reticle ring
    const pulse = 22 + Math.sin(this.clockTime * 11) * 4;
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(a.x, a.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawRope(ctx: CanvasRenderingContext2D): void {
    if (this.hookedAnchorIdx === null) return;
    const a = this.level.anchors[this.hookedAnchorIdx];
    const handX = this.px + PLAYER_W * 0.5 + this.facing * 5;
    const handY = this.py + 14;

    ctx.save();
    // Subtle dark ink outline
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(a.x, a.y);
    ctx.stroke();

    // Taut braided brass rope
    ctx.strokeStyle = this.outfit.rope;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(a.x, a.y);
    ctx.stroke();

    if (this.hookFlashTimer > 0) {
      const r = (0.14 - this.hookFlashTimer) * 260 + 12;
      ctx.strokeStyle = `rgba(254, 240, 138, ${this.hookFlashTimer / 0.14})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPlatforms(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.level.platforms.length; i++) {
      const p = this.level.platforms[i];
      const ps = this.platformStates[i];
      if (ps.crumbleTimer === -2) continue;

      const x = p.x + ps.shakeX;
      const y = p.y;

      ctx.save();
      if (p.awning) {
        // Bouncy striped cafe awning!
        const squash = ps.awningSquash;
        const bodyY = y + 20;
        ctx.fillStyle = '#574A3E';
        ctx.fillRect(x + 8, bodyY, p.w - 16, p.h);

        // Awning canopy stripes
        const stripeW = 24;
        const count = Math.ceil(p.w / stripeW);
        for (let s = 0; s < count; s++) {
          ctx.fillStyle = s % 2 === 0 ? '#DC2626' : '#FEF3C7';
          const sx = x + s * stripeW;
          const sw = Math.min(stripeW, x + p.w - sx);
          ctx.fillRect(sx, y + squash * 0.65, sw, 22 - squash * 0.3);
          ctx.beginPath();
          ctx.arc(sx + sw * 0.5, y + 22 + squash * 0.4, sw * 0.5, 0, Math.PI);
          ctx.fill();
        }
        ctx.strokeStyle = '#1C1917';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x, y + squash * 0.65, p.w, 22 - squash * 0.3);
        ctx.restore();
        continue;
      }

      if (p.crumble) {
        const crackAlpha = ps.crumbleTimer >= 0 ? 1 - ps.crumbleTimer / 0.42 : 1;
        ctx.globalAlpha = Math.max(0.25, crackAlpha);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, y, p.w, p.h);
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(x, y, p.w, 10);
        // Crack lines
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + p.w * 0.3, y);
        ctx.lineTo(x + p.w * 0.36, y + 20);
        ctx.lineTo(x + p.w * 0.28, y + p.h);
        ctx.moveTo(x + p.w * 0.68, y);
        ctx.lineTo(x + p.w * 0.62, y + 24);
        ctx.lineTo(x + p.w * 0.72, y + p.h);
        ctx.stroke();
        ctx.strokeRect(x, y, p.w, p.h);
        ctx.restore();
        continue;
      }

      // Solid rooftop building facade
      const bodyColor =
        p.style === 'steel'
          ? '#334155'
          : p.style === 'slate'
            ? '#475569'
            : p.style === 'sandstone'
              ? '#C9AD88'
              : '#B68A68';
      const roofColor =
        p.style === 'steel'
          ? '#1E293B'
          : p.style === 'slate'
            ? '#334155'
            : this.level.palette.roofAccent;

      ctx.fillStyle = bodyColor;
      ctx.fillRect(x, y, p.w, p.h);

      // Sunlit roof cornice / terracotta overhang
      ctx.fillStyle = roofColor;
      ctx.fillRect(x - 6, y, p.w + 12, 20);

      // Roof tile scallop highlights
      ctx.fillStyle = 'rgba(255, 244, 214, 0.22)';
      ctx.fillRect(x - 6, y, p.w + 12, 5);

      // Facade windows (warm lit!)
      const winColor = this.level.palette.windowGlow;
      for (let wy = y + 48; wy < y + Math.min(p.h - 24, 340); wy += 52) {
        for (let wx = x + 24; wx < x + p.w - 34; wx += 48) {
          ctx.fillStyle = '#292524';
          ctx.fillRect(wx - 2, wy - 2, 22, 30);
          ctx.fillStyle = ((wx + wy) % 3 === 0) ? winColor : '#3B4252';
          ctx.globalAlpha = ((wx + wy) % 3 === 0) ? 0.72 : 0.65;
          ctx.fillRect(wx, wy, 18, 26);
          ctx.globalAlpha = 1;
        }
      }

      // Clean dark editorial ink border
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, y, p.w, p.h);
      ctx.strokeRect(x - 6, y, p.w + 12, 20);

      ctx.restore();
    }
  }

  private drawHazards(ctx: CanvasRenderingContext2D): void {
    if (!this.level.hazards) return;
    for (const h of this.level.hazards) {
      if (h.kind === 'steam') {
        const period = h.period ?? 2.6;
        const cycle = ((this.clockTime + (h.phase ?? 0)) % period) / period;
        const active = cycle >= 0.45;
        // Metal valve base
        ctx.fillStyle = '#334155';
        ctx.fillRect(h.x - 4, h.y + h.h - 12, h.w + 8, 12);
        if (active) {
          const grad = ctx.createLinearGradient(0, h.y + h.h, 0, h.y);
          grad.addColorStop(0, 'rgba(239, 68, 68, 0.85)');
          grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
          grad.addColorStop(1, 'rgba(255, 255, 255, 0.15)');
          ctx.fillStyle = grad;
          ctx.fillRect(h.x, h.y, h.w, h.h - 12);
        } else if (cycle > 0.3) {
          // Telegraph puff warning
          ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
          ctx.fillRect(h.x + 4, h.y + h.h - 24, h.w - 8, 12);
        }
      } else {
        // Warning rooftop barrier beacon
        ctx.fillStyle = '#1C1917';
        ctx.fillRect(h.x, h.y, h.w, h.h);
        const pulse = 0.72 + Math.sin(this.clockTime * 9) * 0.25;
        ctx.fillStyle = `rgba(225, 29, 72, ${pulse})`;
        for (let sy = h.y + 8; sy < h.y + h.h - 8; sy += 18) {
          ctx.fillRect(h.x + 4, sy, h.w - 8, 9);
        }
        ctx.strokeStyle = '#FDA4AF';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(h.x, h.y, h.w, h.h);
      }
    }
  }

  private drawParcels(ctx: CanvasRenderingContext2D): void {
    for (const parcel of this.level.parcels) {
      if (this.collectedParcels.has(parcel.id)) continue;
      const bob = Math.sin(this.clockTime * 4.2 + parcel.x * 0.01) * 6;
      const x = parcel.x;
      const y = parcel.y + bob;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(this.clockTime * 2.5 + parcel.x) * 0.08);

      // Soft golden halo
      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
      halo.addColorStop(0, 'rgba(253, 224, 71, 0.6)');
      halo.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();

      // Cream airmail envelope
      ctx.fillStyle = '#FFFBEB';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 2;
      ctx.fillRect(-14, -10, 28, 20);
      ctx.strokeRect(-14, -10, 28, 20);

      // Flap lines
      ctx.beginPath();
      ctx.moveTo(-14, -10);
      ctx.lineTo(0, 2);
      ctx.lineTo(14, -10);
      ctx.stroke();

      // Crimson wax seal
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(0, 2, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawGoal(ctx: CanvasRenderingContext2D): void {
    const g = this.level.goal;
    ctx.save();

    // Brass delivery arch pillars
    ctx.fillStyle = '#B45309';
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 2.5;
    ctx.fillRect(g.x + 8, g.y, 12, g.h);
    ctx.strokeRect(g.x + 8, g.y, 12, g.h);
    ctx.fillRect(g.x + g.w - 20, g.y, 12, g.h);
    ctx.strokeRect(g.x + g.w - 20, g.y, 12, g.h);

    // Top banner sign
    ctx.fillStyle = '#0F7657';
    ctx.fillRect(g.x - 4, g.y - 6, g.w + 8, 28);
    ctx.strokeRect(g.x - 4, g.y - 6, g.w + 8, 28);
    ctx.fillStyle = '#FEF3C7';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DELIVER', g.x + g.w * 0.5, g.y + 12);

    // Checkered waving flag
    const wave = Math.sin(this.clockTime * 6) * 5;
    const fx = g.x + g.w * 0.5;
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, g.y - 6);
    ctx.lineTo(fx, g.y - 52);
    ctx.stroke();

    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.moveTo(fx, g.y - 52);
    ctx.lineTo(fx + 38, g.y - 42 + wave);
    ctx.lineTo(fx, g.y - 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Courier brass mailbox
    const mbX = g.x + g.w * 0.5 - 16;
    const mbY = g.y + g.h - 46;
    ctx.fillStyle = '#0F7657';
    ctx.fillRect(mbX + 12, mbY + 26, 8, 20);
    ctx.beginPath();
    ctx.roundRect(mbX, mbY, 32, 28, [12, 12, 2, 2]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(mbX + 26, mbY + 6, 4, 14);

    // Soft glowing beacon column
    const beam = ctx.createLinearGradient(0, g.y + g.h, 0, g.y - 120);
    beam.addColorStop(0, 'rgba(16, 185, 129, 0.25)');
    beam.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = beam;
    ctx.fillRect(g.x + 12, g.y - 120, g.w - 24, g.h + 120);

    ctx.restore();
  }

  private drawGhost(ctx: CanvasRenderingContext2D): void {
    if (!this.showGhost || !this.runStarted || !this.ghostSamples) return;
    const s = this.sampleGhostAt(this.elapsedSec);
    if (!s) return;

    ctx.save();
    ctx.globalAlpha = 0.36;
    if (s.hooked) {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(s.x + PLAYER_W * 0.5, s.y + 14);
      ctx.lineTo(s.ax, s.ay);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.roundRect(s.x, s.y + 10, PLAYER_W, PLAYER_H - 10, 8);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s.x + PLAYER_W * 0.5, s.y + 7, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PB', s.x + PLAYER_W * 0.5, s.y - 6);
    ctx.restore();
  }

  private drawTrail(ctx: CanvasRenderingContext2D): void {
    for (const t of this.trail) {
      ctx.save();
      ctx.globalAlpha = (t.life / 0.22) * 0.3;
      ctx.fillStyle = this.boostGlowTimer > 0 ? '#FEF08A' : this.outfit.scarf;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 7 * (t.life / 0.22), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawCourier(ctx: CanvasRenderingContext2D): void {
    // Trailing Verlet scarf drawn first behind torso
    if (this.scarf.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(this.scarf[0].x, this.scarf[0].y);
      for (let i = 1; i < this.scarf.length; i++) ctx.lineTo(this.scarf[i].x, this.scarf[i].y);
      ctx.stroke();

      ctx.strokeStyle = this.outfit.scarf;
      ctx.lineWidth = 6.5;
      ctx.stroke();

      ctx.strokeStyle = this.outfit.scarfTip;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const tail = this.scarf.slice(-3);
      ctx.moveTo(tail[0].x, tail[0].y);
      for (let i = 1; i < tail.length; i++) ctx.lineTo(tail[i].x, tail[i].y);
      ctx.stroke();
      ctx.restore();
    }

    const cx = this.px + PLAYER_W * 0.5;
    const bottomY = this.py + PLAYER_H;
    const tilt = Math.max(-0.42, Math.min(0.42, this.vx * 0.00055));

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.rotate(tilt);
    ctx.scale(this.squashX * this.facing, this.squashY);

    // Legs animation
    const stride = this.grounded && Math.abs(this.vx) > 40 ? Math.sin(this.runCycle) * 9 : this.hookedAnchorIdx !== null ? 7 : 2;
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3, -15);
    ctx.lineTo(-3 - stride, -2);
    ctx.moveTo(3, -15);
    ctx.lineTo(3 + stride, this.grounded ? -2 : -7);
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Messenger satchel
    ctx.fillStyle = this.outfit.satchel;
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-14, -22, 13, 12, 3);
    ctx.fill();
    ctx.stroke();

    // Windbreaker torso
    ctx.fillStyle = this.outfit.jacket;
    ctx.beginPath();
    ctx.roundRect(-9, -30, 18, 18, 5);
    ctx.fill();
    ctx.stroke();

    // Jacket shade stripe
    ctx.fillStyle = this.outfit.jacketShade;
    ctx.fillRect(-2, -29, 4, 16);

    // Reach arm toward anchor if hooked
    if (this.hookedAnchorIdx !== null) {
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(4, -25);
      ctx.lineTo(14, -34);
      ctx.stroke();
      ctx.strokeStyle = this.outfit.jacket;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // Head + hair
    ctx.fillStyle = '#F5CBA7';
    ctx.beginPath();
    ctx.arc(1, -36, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Expressive windblown hair
    ctx.fillStyle = '#451A03';
    ctx.beginPath();
    ctx.arc(-1, -38.5, 7.6, Math.PI * 0.9, Math.PI * 2.05);
    ctx.lineTo(-10, -34);
    ctx.closePath();
    ctx.fill();

    // Eye
    ctx.fillStyle = '#1C1917';
    ctx.beginPath();
    ctx.arc(4.5, -36, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Subtle boost aura
    if (this.boostGlowTimer > 0) {
      ctx.strokeStyle = `rgba(254, 240, 138, ${this.boostGlowTimer * 2.2})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -22, 19, 25, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.kind === 'confetti') {
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const f of this.floats) {
      const alpha = Math.max(0, Math.min(1, f.life / f.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 3.5;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }
}
