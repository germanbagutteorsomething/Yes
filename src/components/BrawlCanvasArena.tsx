import React, { useEffect, useRef } from 'react';
import {
  BRAWL_FIGHTERS_BY_ID,
  BRAWL_STAGES_BY_ID,
} from '../data/brawlData';
import type {
  BrawlBotDifficulty,
  BrawlFighterDef,
  BrawlFighterSummary,
  BrawlLiveFighterHud,
  BrawlMatchConfig,
  BrawlMatchResult,
} from '../types/brawl';
import { brawlAudio } from '../utils/brawlAudio';

export interface BrawlInputBridge {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  shieldHeld: boolean;
  jumpQueued: boolean;
  attackQueued: boolean;
  smashQueued: boolean;
  specialQueued: boolean;
  dodgeQueued: boolean;
}

export function createEmptyBrawlInput(): BrawlInputBridge {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    shieldHeld: false,
    jumpQueued: false,
    attackQueued: false,
    smashQueued: false,
    specialQueued: false,
    dodgeQueued: false,
  };
}

interface BrawlCanvasArenaProps {
  config: BrawlMatchConfig;
  matchSeed: number;
  paused: boolean;
  soundEnabled: boolean;
  touchInputRef: React.MutableRefObject<BrawlInputBridge>;
  onHudUpdate: (hud: BrawlLiveFighterHud[], timeRemainingSec: number | null) => void;
  onMatchFinish: (result: BrawlMatchResult) => void;
}

type MoveKind =
  | 'jab'
  | 'sideTilt'
  | 'upTilt'
  | 'downTilt'
  | 'nair'
  | 'fair'
  | 'uair'
  | 'dair'
  | 'sideSmash'
  | 'upSmash'
  | 'downSmash'
  | 'neutralSpecial'
  | 'sideSpecial'
  | 'upSpecial'
  | 'downSpecial';

interface ActiveMove {
  kind: MoveKind;
  elapsed: number;
  startup: number;
  activeEnd: number;
  total: number;
  ox: number;
  oy: number;
  radius: number;
  damage: number;
  baseKb: number;
  kbGrowth: number;
  angleDeg: number; // relative to facing (0 = horizontal forward, -60 = upward diagonal, 80 = meteor spike)
  hitStop: number;
  heavy: boolean;
  armor: boolean;
  hitIds: Set<string>;
  firedProjectile: boolean;
}

interface FighterRuntime {
  slotId: string;
  label: string;
  def: BrawlFighterDef;
  isHuman: boolean;
  team: 1 | 2;
  difficulty: BrawlBotDifficulty;
  x: number;
  y: number; // feet position
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  standingPlatId: string | null;
  jumpsUsed: number;
  upSpecialUsed: boolean;
  damagePercent: number;
  stocks: number;
  eliminated: boolean;
  kos: number;
  falls: number;
  damageDealt: number;
  hitStunTimer: number;
  hitStopTimer: number;
  invincibleTimer: number;
  respawnTimer: number;
  shieldHealth: number;
  shieldActive: boolean;
  shieldStunTimer: number;
  dodgeTimer: number;
  dodgeCooldown: number;
  dropThroughTimer: number;
  ledgeGrabbed: { edgeX: number; edgeY: number; side: 'left' | 'right' } | null;
  ledgeLockTimer: number;
  move: ActiveMove | null;
  lastAttackerSlotId: string | null;
  lastHitTime: number;
  flashTimer: number;
  animPhase: number;
  squashX: number;
  squashY: number;
  aiThinkTimer: number;
  aiTargetId: string | null;
  aiPrevDown: boolean;
  prevHumanDown: boolean;
  prevHumanUp: boolean;
}

interface ProjectileRuntime {
  id: string;
  ownerSlotId: string;
  team: 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  baseKb: number;
  kbGrowth: number;
  color: string;
  accentColor: string;
  life: number;
  kind: 'wave' | 'spark' | 'kunai' | 'boulder' | 'fireball';
}

interface ParticleRuntime {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'spark' | 'dust' | 'ring' | 'trail';
}

interface BlastBeamRuntime {
  x: number;
  y: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

interface DamagePopupRuntime {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  scale: number;
}

interface PlatBounds {
  id: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  width: number;
  thickness: number;
  passThrough: boolean;
}

const ARENA_LOGICAL_W = 1280;
const ARENA_LOGICAL_H = 720;

export const BrawlCanvasArena: React.FC<BrawlCanvasArenaProps> = ({
  config,
  matchSeed,
  paused,
  soundEnabled,
  touchInputRef,
  onHudUpdate,
  onMatchFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onMatchFinishRef = useRef(onMatchFinish);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    onHudUpdateRef.current = onHudUpdate;
  }, [onHudUpdate]);

  useEffect(() => {
    onMatchFinishRef.current = onMatchFinish;
  }, [onMatchFinish]);

  useEffect(() => {
    brawlAudio.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    const rawCanvas = canvasRef.current;
    if (!rawCanvas) return;
    const rawCtx = rawCanvas.getContext('2d');
    if (!rawCtx) return;
    const canvas: HTMLCanvasElement = rawCanvas;
    const ctx: CanvasRenderingContext2D = rawCtx;

    const stage = BRAWL_STAGES_BY_ID[config.stageId];
    const kbInput: BrawlInputBridge = createEmptyBrawlInput();
    const keysDown = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        [
          'Space',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
        ].includes(e.code)
      ) {
        e.preventDefault();
      }
      if (keysDown.has(e.code)) return;
      keysDown.add(e.code);

      if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
        kbInput.jumpQueued = true;
      }
      if (e.code === 'KeyJ' || e.code === 'KeyZ') {
        if (keysDown.has('ShiftLeft') || keysDown.has('ShiftRight')) {
          kbInput.smashQueued = true;
        } else {
          kbInput.attackQueued = true;
        }
      }
      if (e.code === 'KeyU' || e.code === 'KeyE' || e.code === 'KeyV') {
        kbInput.smashQueued = true;
      }
      if (e.code === 'KeyK' || e.code === 'KeyX') {
        kbInput.specialQueued = true;
      }
      if (e.code === 'KeyL' || e.code === 'KeyC') {
        kbInput.dodgeQueued = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };

    const onBlur = () => {
      keysDown.clear();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    // Initialize runtime fighters
    const fighters: FighterRuntime[] = config.slots.map((slot, idx) => {
      const def = BRAWL_FIGHTERS_BY_ID[slot.fighterId];
      const sp = stage.spawnPoints[idx % stage.spawnPoints.length];
      return {
        slotId: slot.id,
        label: slot.label,
        def,
        isHuman: slot.isHuman,
        team: slot.team,
        difficulty: slot.difficulty,
        x: sp.x,
        y: sp.y,
        vx: 0,
        vy: 0,
        facing: sp.facing,
        grounded: false,
        standingPlatId: null,
        jumpsUsed: 0,
        upSpecialUsed: false,
        damagePercent: 0,
        stocks: config.stocks,
        eliminated: false,
        kos: 0,
        falls: 0,
        damageDealt: 0,
        hitStunTimer: 0,
        hitStopTimer: 0,
        invincibleTimer: 1.0,
        respawnTimer: 0,
        shieldHealth: 100,
        shieldActive: false,
        shieldStunTimer: 0,
        dodgeTimer: 0,
        dodgeCooldown: 0,
        dropThroughTimer: 0,
        ledgeGrabbed: null,
        ledgeLockTimer: 0,
        move: null,
        lastAttackerSlotId: null,
        lastHitTime: 0,
        flashTimer: 0,
        animPhase: idx * 1.4,
        squashX: 1,
        squashY: 1,
        aiThinkTimer: 0,
        aiTargetId: null,
        aiPrevDown: false,
        prevHumanDown: false,
        prevHumanUp: false,
      };
    });

    const projectiles: ProjectileRuntime[] = [];
    const particles: ParticleRuntime[] = [];
    const blastBeams: BlastBeamRuntime[] = [];
    const popups: DamagePopupRuntime[] = [];

    const platBounds: PlatBounds[] = stage.platforms.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      prevX: p.x,
      prevY: p.y,
      width: p.width,
      thickness: p.thickness,
      passThrough: p.passThrough,
    }));

    let matchTimeElapsed = 0;
    let countdownTimer = 1.65;
    let lastBeepBucket = 3;
    let finished = false;
    let cameraX = 0;
    let cameraY = -45;
    let cameraZoom = 1.0;
    let screenShake = 0;
    let hudEmitTimer = 0;

    // Background ambient stars / floating dust
    const bgMotes = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 197) % 1600) - 800,
      y: ((i * 113) % 800) - 460,
      r: 1.5 + (i % 3) * 1.1,
      speed: 8 + (i % 5) * 6,
      alpha: 0.14 + (i % 4) * 0.08,
    }));

    function spawnParticles(
      x: number,
      y: number,
      count: number,
      color: string,
      speed: number,
      kind: ParticleRuntime['kind'] = 'spark',
      sizeBase = 4
    ) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.4 + Math.random() * 0.85);
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (kind === 'dust' ? 35 : 0),
          size: sizeBase * (0.7 + Math.random() * 0.7),
          color,
          life: kind === 'ring' ? 0.24 : 0.28 + Math.random() * 0.24,
          maxLife: kind === 'ring' ? 0.24 : 0.5,
          kind,
        });
      }
    }

    function createMove(f: FighterRuntime, kind: MoveKind): ActiveMove {
      const dm = f.def.damageMult;
      const km = f.def.knockbackMult;
      switch (kind) {
        case 'jab':
          return {
            kind,
            elapsed: 0,
            startup: 0.06,
            activeEnd: 0.16,
            total: 0.28,
            ox: 34,
            oy: -34,
            radius: 28,
            damage: 6 * dm,
            baseKb: 195 * km,
            kbGrowth: 6.2 * km,
            angleDeg: -22,
            hitStop: 0.04,
            heavy: false,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'sideTilt':
          return {
            kind,
            elapsed: 0,
            startup: 0.08,
            activeEnd: 0.2,
            total: 0.34,
            ox: 42,
            oy: -32,
            radius: 33,
            damage: 9.5 * dm,
            baseKb: 255 * km,
            kbGrowth: 9.2 * km,
            angleDeg: -28,
            hitStop: 0.055,
            heavy: false,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'upTilt':
          return {
            kind,
            elapsed: 0,
            startup: 0.07,
            activeEnd: 0.2,
            total: 0.34,
            ox: 14,
            oy: -62,
            radius: 36,
            damage: 8.5 * dm,
            baseKb: 250 * km,
            kbGrowth: 8.6 * km,
            angleDeg: -78,
            hitStop: 0.05,
            heavy: false,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'downTilt':
          return {
            kind,
            elapsed: 0,
            startup: 0.07,
            activeEnd: 0.18,
            total: 0.32,
            ox: 38,
            oy: -14,
            radius: 30,
            damage: 7.5 * dm,
            baseKb: 225 * km,
            kbGrowth: 6.8 * km,
            angleDeg: -65,
            hitStop: 0.045,
            heavy: false,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'nair':
          return {
            kind,
            elapsed: 0,
            startup: 0.06,
            activeEnd: 0.24,
            total: 0.36,
            ox: 8,
            oy: -32,
            radius: 40,
            damage: 8 * dm,
            baseKb: 220 * km,
            kbGrowth: 7.5 * km,
            angleDeg: -36,
            hitStop: 0.05,
            heavy: false,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'fair':
          return {
            kind,
            elapsed: 0,
            startup: 0.09,
            activeEnd: 0.23,
            total: 0.38,
            ox: 42,
            oy: -34,
            radius: 34,
            damage: 11.5 * dm,
            baseKb: 270 * km,
            kbGrowth: 10.6 * km,
            angleDeg: -26,
            hitStop: 0.065,
            heavy: true,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'uair':
          return {
            kind,
            elapsed: 0,
            startup: 0.07,
            activeEnd: 0.21,
            total: 0.35,
            ox: 6,
            oy: -64,
            radius: 36,
            damage: 10 * dm,
            baseKb: 245 * km,
            kbGrowth: 10.4 * km,
            angleDeg: -82,
            hitStop: 0.06,
            heavy: false,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'dair':
          return {
            kind,
            elapsed: 0,
            startup: 0.1,
            activeEnd: 0.24,
            total: 0.42,
            ox: 8,
            oy: -2,
            radius: 34,
            damage: 12 * dm,
            baseKb: 240 * km,
            kbGrowth: 9.8 * km,
            angleDeg: 78, // meteor spike!
            hitStop: 0.075,
            heavy: true,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'sideSmash':
          return {
            kind,
            elapsed: 0,
            startup: 0.19,
            activeEnd: 0.32,
            total: 0.56,
            ox: 50,
            oy: -34,
            radius: 40,
            damage: 17.5 * dm,
            baseKb: 340 * km,
            kbGrowth: 14.2 * km,
            angleDeg: -30,
            hitStop: 0.11,
            heavy: true,
            armor: f.def.id === 'titan',
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'upSmash':
          return {
            kind,
            elapsed: 0,
            startup: 0.16,
            activeEnd: 0.3,
            total: 0.52,
            ox: 10,
            oy: -68,
            radius: 42,
            damage: 16 * dm,
            baseKb: 330 * km,
            kbGrowth: 14.0 * km,
            angleDeg: -84,
            hitStop: 0.1,
            heavy: true,
            armor: f.def.id === 'titan',
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'downSmash':
          return {
            kind,
            elapsed: 0,
            startup: 0.16,
            activeEnd: 0.32,
            total: 0.54,
            ox: 0,
            oy: -22,
            radius: 56,
            damage: 15 * dm,
            baseKb: 320 * km,
            kbGrowth: 13.0 * km,
            angleDeg: -42,
            hitStop: 0.095,
            heavy: true,
            armor: f.def.id === 'titan',
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'neutralSpecial':
          return {
            kind,
            elapsed: 0,
            startup: 0.14,
            activeEnd: 0.25,
            total: 0.42,
            ox: 32,
            oy: -34,
            radius: 26,
            damage: 8 * dm,
            baseKb: 205 * km,
            kbGrowth: 7.4 * km,
            angleDeg: -30,
            hitStop: 0.045,
            heavy: false,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'sideSpecial':
          return {
            kind,
            elapsed: 0,
            startup: 0.11,
            activeEnd: 0.32,
            total: 0.48,
            ox: 30,
            oy: -32,
            radius: 36,
            damage: 13 * dm,
            baseKb: 295 * km,
            kbGrowth: 11.4 * km,
            angleDeg: -26,
            hitStop: 0.08,
            heavy: true,
            armor: f.def.id === 'titan',
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'upSpecial':
          return {
            kind,
            elapsed: 0,
            startup: 0.07,
            activeEnd: 0.34,
            total: 0.46,
            ox: 14,
            oy: -44,
            radius: 40,
            damage: 11 * dm,
            baseKb: 280 * km,
            kbGrowth: 10.5 * km,
            angleDeg: -75,
            hitStop: 0.07,
            heavy: true,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'downSpecial':
          return {
            kind,
            elapsed: 0,
            startup: 0.13,
            activeEnd: 0.3,
            total: 0.5,
            ox: 0,
            oy: -24,
            radius: 62,
            damage: 13.5 * dm,
            baseKb: 310 * km,
            kbGrowth: 11.6 * km,
            angleDeg: -50,
            hitStop: 0.085,
            heavy: true,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
      }
    }

    function startMove(f: FighterRuntime, kind: MoveKind) {
      f.move = createMove(f, kind);
      f.shieldActive = false;

      if (kind === 'upSpecial') {
        f.upSpecialUsed = true;
        f.grounded = false;
        f.ledgeGrabbed = null;
        const lift = f.def.id === 'volt' ? -860 : f.def.id === 'pyra' ? -810 : -775;
        f.vy = lift;
        f.vx = f.facing * (f.def.id === 'volt' ? 190 : 210);
        brawlAudio.playJump(true);
        spawnParticles(f.x, f.y - 26, 12, f.def.primaryColor, 210, 'spark', 5);
      } else if (kind === 'sideSpecial') {
        f.vx = f.facing * (f.def.id === 'titan' ? 540 : f.def.id === 'kaze' ? 620 : 520);
        if (!f.grounded) f.vy = Math.min(f.vy, -95);
        brawlAudio.playSwing(true);
        spawnParticles(f.x, f.y - 24, 10, f.def.accentColor, 180, 'trail', 4);
      } else if (kind === 'downSpecial' && !f.grounded && f.def.id === 'kaze') {
        f.vy = 680;
        f.vx = f.facing * 260;
        brawlAudio.playSwing(true);
      } else {
        brawlAudio.playSwing(f.move.heavy);
      }
    }

    function applyAttackImpact(
      attacker: FighterRuntime | null,
      attackerTeam: 1 | 2,
      attackerSlotId: string,
      victim: FighterRuntime,
      hitX: number,
      damage: number,
      baseKb: number,
      kbGrowth: number,
      angleDeg: number,
      hitStop: number,
      heavy: boolean
    ) {
      if (victim.invincibleTimer > 0 || victim.dodgeTimer > 0 || victim.eliminated || victim.respawnTimer > 0) {
        return;
      }
      if (config.mode === 'team2v2' && attackerTeam === victim.team) {
        return;
      }

      // Shield absorption
      if (victim.shieldActive && victim.shieldHealth > 0) {
        victim.shieldHealth = Math.max(0, victim.shieldHealth - damage * 2.1);
        victim.vx += (victim.x >= hitX ? 1 : -1) * 165;
        brawlAudio.playShieldBlock();
        spawnParticles(victim.x, victim.y - 32, 9, '#93C5FD', 180, 'spark', 4);
        if (victim.shieldHealth <= 0) {
          victim.shieldActive = false;
          victim.shieldStunTimer = 2.1;
          victim.vy = -340;
          brawlAudio.playShieldBreak();
          popups.push({
            x: victim.x,
            y: victim.y - 78,
            vy: -45,
            text: 'SHIELD BREAK!',
            color: '#F87171',
            life: 1.1,
            scale: 1.15,
          });
        }
        return;
      }

      // Heavy super-armor resists flinching once
      const hasArmor = Boolean(victim.move?.armor);
      victim.damagePercent = Math.min(999, victim.damagePercent + damage);
      victim.lastAttackerSlotId = attackerSlotId;
      victim.lastHitTime = matchTimeElapsed;
      victim.flashTimer = 0.14;
      if (attacker) {
        attacker.damageDealt += damage;
        attacker.hitStopTimer = hitStop * 0.72;
      }

      const dir: 1 | -1 =
        Math.abs(victim.x - hitX) > 4
          ? victim.x >= hitX
            ? 1
            : -1
          : attacker
            ? attacker.facing
            : 1;

      const rad = (angleDeg * Math.PI) / 180;
      const kbScalar =
        (baseKb + kbGrowth * (victim.damagePercent * 0.27)) *
        (100 / victim.def.weight);

      if (!hasArmor) {
        victim.move = null;
        victim.ledgeGrabbed = null;
        victim.grounded = false;
        victim.vx = Math.cos(rad) * kbScalar * dir;
        victim.vy = Math.sin(rad) * kbScalar;
        // Downward spike off ground bounces victim upward nicely
        if (angleDeg > 25 && victim.y > 90 && victim.vy > 0) {
          victim.vy = -Math.abs(victim.vy) * 0.68;
        }
        victim.hitStunTimer = Math.min(1.15, 0.14 + kbScalar / 1380);
        victim.hitStopTimer = hitStop;
        victim.squashX = 1.32;
        victim.squashY = 0.74;
      }

      screenShake = Math.max(screenShake, heavy ? 11 : 4.5);
      brawlAudio.playHit(damage, heavy || victim.damagePercent > 110);
      spawnParticles(
        victim.x,
        victim.y - 30,
        heavy ? 18 : 10,
        heavy ? '#FDE047' : '#F8FAFC',
        heavy ? 340 : 210,
        'spark',
        heavy ? 5.5 : 3.5
      );
      if (heavy) {
        particles.push({
          x: victim.x,
          y: victim.y - 30,
          vx: 0,
          vy: 0,
          size: 16,
          color: attacker ? attacker.def.primaryColor : '#F59E0B',
          life: 0.24,
          maxLife: 0.24,
          kind: 'ring',
        });
      }
      popups.push({
        x: victim.x + (Math.random() - 0.5) * 20,
        y: victim.y - 65,
        vy: -55,
        text: `+${Math.round(damage)}%`,
        color: heavy ? '#FBBF24' : '#F8FAFC',
        life: 0.65,
        scale: heavy ? 1.15 : 0.95,
      });
    }

    function isOverSolidGround(worldX: number, worldY: number): boolean {
      for (const p of platBounds) {
        if (p.passThrough) continue;
        if (worldX >= p.x - p.width / 2 + 12 && worldX <= p.x + p.width / 2 - 12 && worldY <= p.y + 40) {
          return true;
        }
      }
      return false;
    }

    function getNearestSolidCenter(worldX: number): number {
      let bestX = 0;
      let bestDist = Infinity;
      for (const p of platBounds) {
        if (p.passThrough) continue;
        const d = Math.abs(worldX - p.x);
        if (d < bestDist) {
          bestDist = d;
          bestX = p.x;
        }
      }
      return bestX;
    }

    function computeBotControls(bot: FighterRuntime, dt: number): {
      left: boolean;
      right: boolean;
      up: boolean;
      down: boolean;
      shieldHeld: boolean;
      jumpTrigger: boolean;
      attackTrigger: boolean;
      smashTrigger: boolean;
      specialTrigger: boolean;
      dodgeTrigger: boolean;
    } {
      const out = {
        left: false,
        right: false,
        up: false,
        down: false,
        shieldHeld: false,
        jumpTrigger: false,
        attackTrigger: false,
        smashTrigger: false,
        specialTrigger: false,
        dodgeTrigger: false,
      };

      const diffMult =
        bot.difficulty === 'rookie'
          ? 0.42
          : bot.difficulty === 'brawler'
            ? 0.68
            : bot.difficulty === 'veteran'
              ? 0.86
              : 1.0;

      bot.aiThinkTimer -= dt;
      if (bot.aiThinkTimer <= 0 || !bot.aiTargetId) {
        bot.aiThinkTimer = bot.difficulty === 'rookie' ? 0.24 : bot.difficulty === 'brawler' ? 0.14 : 0.08;
        let bestTarget: FighterRuntime | null = null;
        let bestDist = Infinity;
        for (const other of fighters) {
          if (other.slotId === bot.slotId || other.eliminated || other.respawnTimer > 0) continue;
          if (config.mode === 'team2v2' && other.team === bot.team) continue;
          const d = Math.hypot(other.x - bot.x, other.y - bot.y);
          if (d < bestDist) {
            bestDist = d;
            bestTarget = other;
          }
        }
        bot.aiTargetId = bestTarget ? bestTarget.slotId : null;
      }

      // Ledge climb back up immediately
      if (bot.ledgeGrabbed) {
        if (Math.random() < 0.72) {
          out.jumpTrigger = true;
        } else {
          out.attackTrigger = true;
        }
        return out;
      }

      // Off-stage recovery priority!
      const onSolid = isOverSolidGround(bot.x, bot.y);
      const nearestDeckX = getNearestSolidCenter(bot.x);
      if (!onSolid) {
        if (bot.x < nearestDeckX - 8) out.right = true;
        else if (bot.x > nearestDeckX + 8) out.left = true;

        if (bot.y > 42 && bot.vy > -40 && bot.jumpsUsed < bot.def.maxJumps) {
          out.jumpTrigger = true;
        } else if (
          (bot.y > 95 || (Math.abs(bot.x - nearestDeckX) > 360 && bot.y > 10)) &&
          !bot.upSpecialUsed &&
          Math.random() < 0.35 + diffMult * 0.65
        ) {
          out.up = true;
          out.specialTrigger = true;
        } else if (Math.abs(bot.x - nearestDeckX) > 250 && !bot.move && bot.difficulty !== 'rookie' && Math.random() < 0.06) {
          out.specialTrigger = true;
        }
        return out;
      }

      const target = fighters.find((f) => f.slotId === bot.aiTargetId && !f.eliminated && f.respawnTimer <= 0);
      if (!target) {
        if (bot.x < -60) out.right = true;
        else if (bot.x > 60) out.left = true;
        return out;
      }

      const dx = target.x - bot.x;
      const dy = target.y - bot.y;
      const dist = Math.hypot(dx, dy);

      // Avoid chasing off-stage recklessly on lower tiers
      const targetOffStage = !isOverSolidGround(target.x, target.y);
      if (targetOffStage && Math.random() > diffMult * 0.45) {
        // Wait safely near stage center or edge
        if (bot.x < nearestDeckX - 80) out.right = true;
        else if (bot.x > nearestDeckX + 80) out.left = true;
        if (dist < 260 && Math.random() < 0.04 * diffMult) {
          if (dx > 0) out.right = true;
          else out.left = true;
          out.specialTrigger = true;
        }
        return out;
      }

      // Defensive reaction to close enemy attack or projectile
      const threatNearby =
        (target.move &&
          target.move.elapsed < target.move.activeEnd &&
          dist < 115) ||
        projectiles.some(
          (pr) =>
            pr.ownerSlotId !== bot.slotId &&
            (config.mode !== 'team2v2' || pr.team !== bot.team) &&
            Math.hypot(pr.x - bot.x, pr.y - (bot.y - 30)) < 110
        );

      if (threatNearby && Math.random() < diffMult * 0.28) {
        if (bot.grounded && bot.shieldHealth > 25) {
          out.shieldHeld = true;
        } else if (bot.dodgeCooldown <= 0) {
          out.dodgeTrigger = true;
        }
        return out;
      }

      // Approach & spacing
      if (Math.abs(dx) > 64) {
        if (dx > 0) out.right = true;
        else out.left = true;
      } else {
        bot.facing = dx >= 0 ? 1 : -1;
      }

      if (dy < -75 && bot.grounded && Math.random() < 0.16 * (0.5 + diffMult)) {
        out.jumpTrigger = true;
      } else if (dy < -45 && !bot.grounded && bot.vy > 40 && bot.jumpsUsed < bot.def.maxJumps && Math.random() < 0.25) {
        out.jumpTrigger = true;
      } else if (dy > 85 && bot.grounded && bot.standingPlatId) {
        const curPlat = platBounds.find((p) => p.id === bot.standingPlatId);
        if (curPlat?.passThrough && Math.random() < 0.22) {
          out.down = true;
        }
      }

      // Combat decision when in range
      if (!bot.move) {
        if (dist < 88 && Math.random() < 0.09 + diffMult * 0.16) {
          if (dy < -40) out.up = true;
          else if (dy > 35 && !bot.grounded) out.down = true;

          if (target.damagePercent >= 82 && bot.grounded && Math.random() < diffMult * 0.55) {
            out.smashTrigger = true;
          } else if (Math.random() < 0.22 * diffMult) {
            out.specialTrigger = true;
          } else {
            out.attackTrigger = true;
          }
        } else if (dist > 140 && dist < 440 && Math.abs(dy) < 55 && Math.random() < 0.02 + diffMult * 0.03) {
          // Neutral projectile or gap closer
          if (dx > 0) out.right = true;
          else out.left = true;
          if (Math.random() < 0.65) {
            // Neutral special: clear directional input so it fires projectile
            out.left = false;
            out.right = false;
            bot.facing = dx >= 0 ? 1 : -1;
          }
          out.specialTrigger = true;
        }
      }

      return out;
    }

    function checkMatchEnd() {
      if (finished) return;

      const aliveFighters = fighters.filter((f) => !f.eliminated);
      let shouldFinish = false;

      if (config.mode === 'team2v2') {
        const team1Alive = aliveFighters.some((f) => f.team === 1);
        const team2Alive = aliveFighters.some((f) => f.team === 2);
        if (!team1Alive || !team2Alive) shouldFinish = true;
      } else {
        if (aliveFighters.length <= 1) shouldFinish = true;
      }

      if (config.timeLimitSec > 0 && matchTimeElapsed >= config.timeLimitSec) {
        shouldFinish = true;
      }

      if (!shouldFinish) return;
      finished = true;

      const sorted = [...fighters].sort((a, b) => {
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        if (b.stocks !== a.stocks) return b.stocks - a.stocks;
        if (b.kos !== a.kos) return b.kos - a.kos;
        return a.damagePercent - b.damagePercent;
      });

      const standings: BrawlFighterSummary[] = sorted.map((f, idx) => ({
        slotId: f.slotId,
        label: f.label,
        fighterId: f.def.id,
        isHuman: f.isHuman,
        team: f.team,
        kos: f.kos,
        falls: f.falls,
        damageDealt: Math.round(f.damageDealt),
        remainingStocks: f.stocks,
        damagePercent: Math.round(f.damagePercent),
        placement: idx + 1,
      }));

      const human = fighters.find((f) => f.isHuman);
      const top = sorted[0];
      let winnerTeam: 1 | 2 | null = null;
      let humanWon = false;

      if (config.mode === 'team2v2') {
        const t1Stocks = fighters.filter((f) => f.team === 1).reduce((s, f) => s + f.stocks, 0);
        const t2Stocks = fighters.filter((f) => f.team === 2).reduce((s, f) => s + f.stocks, 0);
        if (t1Stocks !== t2Stocks) {
          winnerTeam = t1Stocks > t2Stocks ? 1 : 2;
        } else {
          winnerTeam = top ? top.team : 1;
        }
        humanWon = Boolean(human && winnerTeam === human.team);
      } else {
        humanWon = Boolean(human && top && top.slotId === human.slotId);
      }

      brawlAudio.playVictoryFanfare(humanWon);

      onMatchFinishRef.current({
        winnerSlotId: top ? top.slotId : null,
        winnerTeam,
        humanWon,
        humanKos: human?.kos ?? 0,
        humanDamageDealt: Math.round(human?.damageDealt ?? 0),
        durationSec: Math.round(matchTimeElapsed),
        mode: config.mode,
        stageId: config.stageId,
        botDifficulty: config.botDifficulty,
        standings,
      });
    }

    function stepSimulation(dt: number) {
      // Update animated platforms
      for (let i = 0; i < stage.platforms.length; i++) {
        const def = stage.platforms[i];
        const b = platBounds[i];
        b.prevX = b.x;
        b.prevY = b.y;
        if (def.moveAxis && def.moveRange && def.moveSpeed) {
          const offset = Math.sin(matchTimeElapsed * def.moveSpeed + (def.movePhase ?? 0)) * def.moveRange;
          if (def.moveAxis === 'x') b.x = def.x + offset;
          else b.y = def.y + offset;
        }
      }

      if (countdownTimer > 0) {
        countdownTimer -= dt;
        const bucket = Math.ceil(countdownTimer * 1.8);
        if (bucket !== lastBeepBucket && bucket >= 1 && bucket <= 3) {
          lastBeepBucket = bucket;
          brawlAudio.playCountdownBeep(false);
        }
        if (countdownTimer <= 0) {
          brawlAudio.playCountdownBeep(true);
        }
        return;
      }

      matchTimeElapsed += dt;
      if (screenShake > 0) {
        screenShake = Math.max(0, screenShake - dt * 28);
      }

      // Consume human buffered inputs cleanly
      const tIn = touchInputRef.current;
      const hLeft = keysDown.has('KeyA') || keysDown.has('ArrowLeft') || tIn.left;
      const hRight = keysDown.has('KeyD') || keysDown.has('ArrowRight') || tIn.right;
      const hUp = keysDown.has('KeyW') || keysDown.has('ArrowUp') || tIn.up;
      const hDown = keysDown.has('KeyS') || keysDown.has('ArrowDown') || tIn.down;
      const hShieldHeld =
        keysDown.has('KeyL') ||
        keysDown.has('KeyC') ||
        keysDown.has('ShiftLeft') ||
        keysDown.has('ShiftRight') ||
        tIn.shieldHeld;
      const hJump = kbInput.jumpQueued || tIn.jumpQueued;
      const hAttack = kbInput.attackQueued || tIn.attackQueued;
      const hSmash = kbInput.smashQueued || tIn.smashQueued;
      const hSpecial = kbInput.specialQueued || tIn.specialQueued;
      const hDodge = kbInput.dodgeQueued || tIn.dodgeQueued;

      kbInput.jumpQueued = false;
      kbInput.attackQueued = false;
      kbInput.smashQueued = false;
      kbInput.specialQueued = false;
      kbInput.dodgeQueued = false;
      tIn.jumpQueued = false;
      tIn.attackQueued = false;
      tIn.smashQueued = false;
      tIn.specialQueued = false;
      tIn.dodgeQueued = false;

      // Update fighters
      for (const f of fighters) {
        if (f.eliminated) continue;

        if (f.respawnTimer > 0) {
          f.respawnTimer -= dt;
          if (f.respawnTimer <= 0) {
            f.x = 0 + (Math.random() - 0.5) * 90;
            f.y = -175;
            f.vx = 0;
            f.vy = 0;
            f.damagePercent = 0;
            f.hitStunTimer = 0;
            f.hitStopTimer = 0;
            f.move = null;
            f.jumpsUsed = 0;
            f.upSpecialUsed = false;
            f.invincibleTimer = 2.0;
            f.shieldHealth = 100;
            spawnParticles(f.x, f.y - 30, 14, f.def.primaryColor, 200, 'spark', 4.5);
          }
          continue;
        }

        if (f.hitStopTimer > 0) {
          f.hitStopTimer -= dt;
          continue;
        }

        f.animPhase += dt * (f.grounded && Math.abs(f.vx) > 25 ? 12 : 4);
        f.squashX += (1 - f.squashX) * Math.min(1, dt * 14);
        f.squashY += (1 - f.squashY) * Math.min(1, dt * 14);

        if (f.invincibleTimer > 0) f.invincibleTimer = Math.max(0, f.invincibleTimer - dt);
        if (f.flashTimer > 0) f.flashTimer = Math.max(0, f.flashTimer - dt);
        if (f.hitStunTimer > 0) f.hitStunTimer = Math.max(0, f.hitStunTimer - dt);
        if (f.shieldStunTimer > 0) f.shieldStunTimer = Math.max(0, f.shieldStunTimer - dt);
        if (f.dodgeTimer > 0) f.dodgeTimer = Math.max(0, f.dodgeTimer - dt);
        if (f.dodgeCooldown > 0) f.dodgeCooldown = Math.max(0, f.dodgeCooldown - dt);
        if (f.dropThroughTimer > 0) f.dropThroughTimer = Math.max(0, f.dropThroughTimer - dt);
        if (f.ledgeLockTimer > 0) f.ledgeLockTimer = Math.max(0, f.ledgeLockTimer - dt);

        // Determine inputs
        let inLeft = false;
        let inRight = false;
        let inUp = false;
        let inDown = false;
        let inShield = false;
        let trigJump = false;
        let trigAttack = false;
        let trigSmash = false;
        let trigSpecial = false;
        let trigDodge = false;

        if (f.isHuman) {
          inLeft = hLeft;
          inRight = hRight;
          inUp = hUp;
          inDown = hDown;
          inShield = hShieldHeld;
          trigJump = hJump || (inUp && !f.prevHumanUp && !f.grounded);
          trigAttack = hAttack;
          trigSmash = hSmash;
          trigSpecial = hSpecial;
          trigDodge = hDodge;
          // Tap down to drop through pass-through platforms
          if (inDown && !f.prevHumanDown && f.grounded && f.standingPlatId) {
            const sp = platBounds.find((p) => p.id === f.standingPlatId);
            if (sp?.passThrough) {
              f.dropThroughTimer = 0.24;
              f.grounded = false;
              f.standingPlatId = null;
              f.y += 4;
            }
          }
          f.prevHumanDown = inDown;
          f.prevHumanUp = inUp;
        } else {
          const ai = computeBotControls(f, dt);
          inLeft = ai.left;
          inRight = ai.right;
          inUp = ai.up;
          inDown = ai.down;
          inShield = ai.shieldHeld;
          trigJump = ai.jumpTrigger;
          trigAttack = ai.attackTrigger;
          trigSmash = ai.smashTrigger;
          trigSpecial = ai.specialTrigger;
          trigDodge = ai.dodgeTrigger;
          if (inDown && !f.aiPrevDown && f.grounded && f.standingPlatId) {
            const sp = platBounds.find((p) => p.id === f.standingPlatId);
            if (sp?.passThrough) {
              f.dropThroughTimer = 0.24;
              f.grounded = false;
              f.standingPlatId = null;
              f.y += 4;
            }
          }
          f.aiPrevDown = inDown;
        }

        // Ledge grab handling
        if (f.ledgeGrabbed) {
          f.vx = 0;
          f.vy = 0;
          f.x = f.ledgeGrabbed.edgeX + (f.ledgeGrabbed.side === 'left' ? -18 : 18);
          f.y = f.ledgeGrabbed.edgeY + 34;
          f.facing = f.ledgeGrabbed.side === 'left' ? 1 : -1;

          if (inDown) {
            f.ledgeGrabbed = null;
            f.ledgeLockTimer = 0.45;
          } else if (trigJump || inUp || trigAttack || trigSpecial) {
            f.x = f.ledgeGrabbed.edgeX + (f.ledgeGrabbed.side === 'left' ? 28 : -28);
            f.y = f.ledgeGrabbed.edgeY - 6;
            f.vy = f.def.jumpVel * 0.78;
            f.vx = (f.ledgeGrabbed.side === 'left' ? 1 : -1) * 165;
            f.ledgeGrabbed = null;
            f.ledgeLockTimer = 0.35;
            brawlAudio.playJump(false);
          }
          continue;
        }

        const canAct = f.hitStunTimer <= 0 && f.shieldStunTimer <= 0 && f.dodgeTimer <= 0;

        // Shielding
        if (canAct && f.grounded && !f.move && inShield && f.shieldHealth > 8) {
          f.shieldActive = true;
          f.shieldHealth = Math.max(0, f.shieldHealth - dt * 16);
          f.vx *= Math.pow(0.05, dt * 8);
          if (trigDodge && f.dodgeCooldown <= 0) {
            f.shieldActive = false;
            f.dodgeTimer = 0.2;
            f.dodgeCooldown = 0.42;
            if (inLeft) f.vx = -480;
            else if (inRight) f.vx = 480;
            spawnParticles(f.x, f.y - 20, 6, '#CBD5E1', 120, 'dust', 4);
          }
        } else {
          f.shieldActive = false;
          if (!inShield) {
            f.shieldHealth = Math.min(100, f.shieldHealth + dt * 14);
          }
        }

        // Air Dodge
        if (canAct && !f.grounded && !f.move && (trigDodge || (inShield && f.dodgeCooldown <= 0 && hDodge))) {
          if (f.dodgeCooldown <= 0) {
            f.dodgeTimer = 0.22;
            f.dodgeCooldown = 0.52;
            const dx = (inRight ? 1 : 0) - (inLeft ? 1 : 0);
            const dy = (inDown ? 1 : 0) - (inUp ? 1 : 0);
            if (dx !== 0 || dy !== 0) {
              const norm = Math.hypot(dx, dy);
              f.vx = (dx / norm) * 440;
              f.vy = (dy / norm) * 400;
            } else {
              f.vx *= 0.4;
              f.vy *= 0.4;
            }
            spawnParticles(f.x, f.y - 28, 7, '#E2E8F0', 130, 'dust', 3.5);
          }
        }

        // Jumping
        if (canAct && !f.move && !f.shieldActive && trigJump) {
          if (f.grounded) {
            f.grounded = false;
            f.standingPlatId = null;
            f.vy = f.def.jumpVel;
            f.jumpsUsed = 1;
            f.squashX = 0.8;
            f.squashY = 1.24;
            brawlAudio.playJump(false);
            spawnParticles(f.x, f.y, 6, '#E7E5E4', 110, 'dust', 4);
          } else if (f.jumpsUsed < f.def.maxJumps) {
            f.vy = f.def.doubleJumpVel;
            f.jumpsUsed += 1;
            if (inLeft && !inRight) f.vx = -f.def.airSpeed * 0.95;
            else if (inRight && !inLeft) f.vx = f.def.airSpeed * 0.95;
            f.squashX = 0.82;
            f.squashY = 1.2;
            brawlAudio.playJump(true);
            particles.push({
              x: f.x,
              y: f.y - 6,
              vx: 0,
              vy: 0,
              size: 10,
              color: f.def.accentColor,
              life: 0.22,
              maxLife: 0.22,
              kind: 'ring',
            });
          }
        }

        // Starting Attacks & Specials
        if (canAct && !f.move && !f.shieldActive) {
          const dirX = (inRight ? 1 : 0) - (inLeft ? 1 : 0);
          if (dirX !== 0) f.facing = dirX > 0 ? 1 : -1;

          if (trigSpecial) {
            if (inUp && !f.upSpecialUsed) {
              startMove(f, 'upSpecial');
            } else if (inDown) {
              startMove(f, 'downSpecial');
            } else if (dirX !== 0) {
              startMove(f, 'sideSpecial');
            } else {
              startMove(f, 'neutralSpecial');
            }
          } else if (trigSmash && f.grounded) {
            if (inUp) startMove(f, 'upSmash');
            else if (inDown) startMove(f, 'downSmash');
            else startMove(f, 'sideSmash');
          } else if (trigAttack) {
            if (f.grounded) {
              if (inUp) startMove(f, 'upTilt');
              else if (inDown) startMove(f, 'downTilt');
              else if (dirX !== 0) startMove(f, 'sideTilt');
              else startMove(f, 'jab');
            } else {
              if (inUp) startMove(f, 'uair');
              else if (inDown) startMove(f, 'dair');
              else if (dirX !== 0) startMove(f, 'fair');
              else startMove(f, 'nair');
            }
          }
        }

        // Horizontal Movement
        if (f.hitStunTimer > 0) {
          // Light Directional Influence (DI) + air drag
          const diX = (inRight ? 1 : 0) - (inLeft ? 1 : 0);
          f.vx += diX * 140 * dt;
          f.vx *= Math.pow(0.45, dt);
        } else if (f.shieldStunTimer > 0) {
          f.vx *= Math.pow(0.05, dt * 6);
        } else if (!f.shieldActive) {
          const moveDir = (inRight ? 1 : 0) - (inLeft ? 1 : 0);
          if (f.move && f.grounded) {
            f.vx *= Math.pow(0.02, dt * 4);
          } else if (!f.move || f.move.kind !== 'sideSpecial') {
            const targetSpd = moveDir * (f.grounded ? f.def.walkSpeed : f.def.airSpeed);
            const accel = f.grounded ? 2600 : 1450;
            if (moveDir !== 0) {
              if (f.facing !== moveDir && !f.move) f.facing = moveDir > 0 ? 1 : -1;
              if (f.vx < targetSpd) f.vx = Math.min(targetSpd, f.vx + accel * dt);
              else if (f.vx > targetSpd) f.vx = Math.max(targetSpd, f.vx - accel * dt);
            } else {
              const decel = f.grounded ? 2400 : 420;
              if (Math.abs(f.vx) <= decel * dt) f.vx = 0;
              else f.vx -= Math.sign(f.vx) * decel * dt;
            }
          }
        }

        // Carry along moving platform if grounded
        if (f.grounded && f.standingPlatId) {
          const curPlat = platBounds.find((p) => p.id === f.standingPlatId);
          if (curPlat) {
            f.x += curPlat.x - curPlat.prevX;
            f.y += curPlat.y - curPlat.prevY;
          }
        }

        // Gravity & Fast Fall
        const prevY = f.y;
        if (!f.grounded) {
          const fastFall =
            inDown && f.vy > 0 && f.hitStunTimer <= 0 && !f.move ? f.def.fastFallMult : 1;
          f.vy = Math.min(980, f.vy + f.def.gravity * fastFall * dt);
        }

        f.x += f.vx * dt;
        f.y += f.vy * dt;

        // Platform landing & walking off checks
        let landedPlat: PlatBounds | null = null;
        if (f.vy >= 0) {
          for (const p of platBounds) {
            if (p.passThrough && f.dropThroughTimer > 0) continue;
            const left = p.x - p.width / 2;
            const right = p.x + p.width / 2;
            if (f.x + 14 >= left && f.x - 14 <= right) {
              if (prevY <= p.y + 8 && f.y >= p.y) {
                landedPlat = p;
                break;
              }
            }
          }
        }

        if (landedPlat) {
          if (!f.grounded && f.vy > 180) {
            f.squashX = 1.2;
            f.squashY = 0.82;
            spawnParticles(f.x, landedPlat.y, 5, '#D6D3D1', 90, 'dust', 3.5);
          }
          f.y = landedPlat.y;
          f.vy = 0;
          f.grounded = true;
          f.standingPlatId = landedPlat.id;
          f.jumpsUsed = 0;
          f.upSpecialUsed = false;
          // Cancel aerial endlag cleanly on landing
          if (f.move && ['nair', 'fair', 'uair', 'dair'].includes(f.move.kind) && f.move.elapsed > 0.14) {
            f.move = null;
          }
        } else {
          // Check if walked off platform edge
          if (f.grounded && f.standingPlatId) {
            const p = platBounds.find((pl) => pl.id === f.standingPlatId);
            if (!p || f.x + 14 < p.x - p.width / 2 || f.x - 14 > p.x + p.width / 2) {
              f.grounded = false;
              f.standingPlatId = null;
            }
          }
        }

        // Ledge Grab Check (only on solid platforms when falling and able to act)
        if (!f.grounded && f.vy > -60 && f.hitStunTimer <= 0 && f.ledgeLockTimer <= 0 && !f.move) {
          for (const p of platBounds) {
            if (p.passThrough) continue;
            const leftX = p.x - p.width / 2;
            const rightX = p.x + p.width / 2;
            if (Math.abs(f.x - leftX) < 30 && f.y >= p.y + 12 && f.y <= p.y + 52) {
              f.ledgeGrabbed = { edgeX: leftX, edgeY: p.y, side: 'left' };
              f.invincibleTimer = Math.max(f.invincibleTimer, 0.85);
              f.jumpsUsed = 0;
              f.upSpecialUsed = false;
              break;
            }
            if (Math.abs(f.x - rightX) < 30 && f.y >= p.y + 12 && f.y <= p.y + 52) {
              f.ledgeGrabbed = { edgeX: rightX, edgeY: p.y, side: 'right' };
              f.invincibleTimer = Math.max(f.invincibleTimer, 0.85);
              f.jumpsUsed = 0;
              f.upSpecialUsed = false;
              break;
            }
          }
        }

        // Advance active attack move & check hitboxes
        if (f.move) {
          const mv = f.move;
          mv.elapsed += dt;

          // Neutral Special spawns projectile once after startup
          if (mv.kind === 'neutralSpecial' && !mv.firedProjectile && mv.elapsed >= mv.startup) {
            mv.firedProjectile = true;
            const pKind: ProjectileRuntime['kind'] =
              f.def.id === 'vanguard'
                ? 'wave'
                : f.def.id === 'volt'
                  ? 'spark'
                  : f.def.id === 'kaze'
                    ? 'kunai'
                    : f.def.id === 'titan'
                      ? 'boulder'
                      : 'fireball';
            const speed =
              pKind === 'kunai' ? 680 : pKind === 'spark' ? 560 : pKind === 'boulder' ? 420 : 510;
            projectiles.push({
              id: `${f.slotId}_${Math.random().toString(36).slice(2, 7)}`,
              ownerSlotId: f.slotId,
              team: f.team,
              x: f.x + f.facing * 28,
              y: f.y - 34,
              vx: f.facing * speed,
              vy: pKind === 'boulder' ? -110 : 0,
              radius: pKind === 'fireball' ? 16 : pKind === 'boulder' ? 15 : 13,
              damage: (pKind === 'fireball' ? 10 : pKind === 'boulder' ? 12 : 7.5) * f.def.damageMult,
              baseKb: 220 * f.def.knockbackMult,
              kbGrowth: 8.4 * f.def.knockbackMult,
              color: f.def.primaryColor,
              accentColor: f.def.accentColor,
              life: 1.45,
              kind: pKind,
            });
            brawlAudio.playProjectile();
          }

          if (mv.elapsed >= mv.startup && mv.elapsed <= mv.activeEnd) {
            const hx = f.x + mv.ox * f.facing;
            const hy = f.y + mv.oy;
            for (const target of fighters) {
              if (target.slotId === f.slotId || mv.hitIds.has(target.slotId)) continue;
              if (target.eliminated || target.respawnTimer > 0) continue;
              const tx = target.x;
              const ty = target.y - target.def.height * 0.5;
              const dist = Math.hypot(tx - hx, ty - hy);
              if (dist <= mv.radius + target.def.width * 0.52) {
                mv.hitIds.add(target.slotId);
                applyAttackImpact(
                  f,
                  f.team,
                  f.slotId,
                  target,
                  f.x,
                  mv.damage,
                  mv.baseKb,
                  mv.kbGrowth,
                  mv.angleDeg,
                  mv.hitStop,
                  mv.heavy
                );
              }
            }
          }

          if (mv.elapsed >= mv.total) {
            f.move = null;
          }
        }

        // Blast zone KO check
        const bz = stage.blastZone;
        const outLeft = f.x < bz.left;
        const outRight = f.x > bz.right;
        const outBottom = f.y > bz.bottom;
        const outTop = f.y < bz.top && (f.hitStunTimer > 0 || f.vy < -320);

        if (outLeft || outRight || outBottom || outTop) {
          f.falls += 1;
          f.stocks = Math.max(0, f.stocks - 1);
          if (f.lastAttackerSlotId && matchTimeElapsed - f.lastHitTime < 9) {
            const credit = fighters.find((c) => c.slotId === f.lastAttackerSlotId);
            if (credit && credit.slotId !== f.slotId) {
              credit.kos += 1;
            }
          }
          f.lastAttackerSlotId = null;

          // Blast beam angle inward from boundary
          const angle = Math.atan2(-f.y, -f.x);
          blastBeams.push({
            x: Math.max(bz.left + 20, Math.min(bz.right - 20, f.x)),
            y: Math.max(bz.top + 20, Math.min(bz.bottom - 20, f.y)),
            angle,
            color: f.def.primaryColor,
            life: 0.55,
            maxLife: 0.55,
          });
          screenShake = 16;
          brawlAudio.playKOExplosion();

          if (f.stocks <= 0) {
            f.eliminated = true;
          } else {
            f.respawnTimer = 0.95;
          }
          checkMatchEnd();
        }
      }

      // Update Projectiles
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const pr = projectiles[i];
        pr.life -= dt;
        if (pr.kind === 'boulder') pr.vy += 650 * dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;

        if (Math.random() < 0.65) {
          particles.push({
            x: pr.x,
            y: pr.y,
            vx: (Math.random() - 0.5) * 40,
            vy: (Math.random() - 0.5) * 40,
            size: 3.5,
            color: pr.accentColor,
            life: 0.16,
            maxLife: 0.16,
            kind: 'trail',
          });
        }

        let hit = false;
        for (const target of fighters) {
          if (target.slotId === pr.ownerSlotId || target.eliminated || target.respawnTimer > 0) continue;
          if (config.mode === 'team2v2' && target.team === pr.team) continue;
          const dist = Math.hypot(target.x - pr.x, target.y - target.def.height * 0.5 - pr.y);
          if (dist <= pr.radius + target.def.width * 0.52) {
            const owner = fighters.find((o) => o.slotId === pr.ownerSlotId) ?? null;
            applyAttackImpact(
              owner,
              pr.team,
              pr.ownerSlotId,
              target,
              pr.x - Math.sign(pr.vx || 1) * 16,
              pr.damage,
              pr.baseKb,
              pr.kbGrowth,
              -32,
              0.055,
              false
            );
            hit = true;
            break;
          }
        }

        if (
          hit ||
          pr.life <= 0 ||
          pr.x < stage.blastZone.left ||
          pr.x > stage.blastZone.right ||
          pr.y > stage.blastZone.bottom
        ) {
          if (hit) spawnParticles(pr.x, pr.y, 10, pr.color, 210, 'spark', 4);
          projectiles.splice(i, 1);
        }
      }

      // Update Particles, Blast Beams, Damage Popups
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.kind === 'spark') pt.vy += 320 * dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      for (let i = blastBeams.length - 1; i >= 0; i--) {
        blastBeams[i].life -= dt;
        if (blastBeams[i].life <= 0) blastBeams.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].life -= dt;
        popups[i].y += popups[i].vy * dt;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }

      checkMatchEnd();
    }

    function updateCamera(dt: number) {
      const active = fighters.filter((f) => !f.eliminated && f.respawnTimer <= 0);
      if (active.length === 0) return;

      let minX = -220;
      let maxX = 220;
      let minY = -140;
      let maxY = 120;

      for (const f of active) {
        const clampedX = Math.max(-720, Math.min(720, f.x));
        const clampedY = Math.max(-440, Math.min(340, f.y - 30));
        minX = Math.min(minX, clampedX);
        maxX = Math.max(maxX, clampedX);
        minY = Math.min(minY, clampedY);
        maxY = Math.max(maxY, clampedY);
      }

      const targetX = (minX + maxX) * 0.5;
      const targetY = (minY + maxY) * 0.5 - 20;
      const spanX = maxX - minX + 440;
      const spanY = maxY - minY + 320;
      const zoomX = ARENA_LOGICAL_W / spanX;
      const zoomY = ARENA_LOGICAL_H / spanY;
      const targetZoom = Math.max(0.64, Math.min(1.12, Math.min(zoomX, zoomY)));

      const lerp = 1 - Math.exp(-dt * 6.5);
      cameraX += (targetX - cameraX) * lerp;
      cameraY += (targetY - cameraY) * lerp;
      cameraZoom += (targetZoom - cameraZoom) * lerp;
    }

    const PX = 3;
    const snap = (v: number) => Math.round(v / PX) * PX;
    const pRect = (gx: number, gy: number, gw: number, gh: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(gx * PX, gy * PX, gw * PX, gh * PX);
    };

    function drawFighter(f: FighterRuntime) {
      if (f.eliminated || f.respawnTimer > 0) return;
      if (f.invincibleTimer > 0 && Math.floor(f.invincibleTimer * 18) % 2 === 0 && f.flashTimer <= 0) {
        ctx.globalAlpha = 0.55;
      }

      ctx.save();
      ctx.translate(Math.round(f.x), Math.round(f.y));

      // Pixel Player Indicator Caret & Nameplate
      ctx.save();
      const tagColor =
        config.mode === 'team2v2'
          ? f.team === 1
            ? '#34D399'
            : '#FB7185'
          : f.isHuman
            ? '#34D399'
            : f.def.primaryColor;
      const caretY = Math.round(-f.def.height - 14);
      ctx.fillStyle = '#09090B';
      ctx.fillRect(-7, caretY - 12, 14, 4);
      ctx.fillRect(-5, caretY - 8, 10, 4);
      ctx.fillRect(-2, caretY - 4, 4, 4);
      ctx.fillStyle = tagColor;
      ctx.fillRect(-5, caretY - 11, 10, 3);
      ctx.fillRect(-3, caretY - 8, 6, 3);
      ctx.fillRect(-1, caretY - 5, 2, 3);

      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      const labelTxt = f.isHuman ? 'YOU' : f.label.toUpperCase();
      ctx.fillStyle = '#09090B';
      ctx.fillText(labelTxt, 1, caretY - 16);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(labelTxt, 0, caretY - 17);
      ctx.restore();

      ctx.scale(f.facing * f.squashX, f.squashY);

      const hitTint = f.flashTimer > 0;
      const pri = hitTint ? '#FFFFFF' : f.def.primaryColor;
      const sec = hitTint ? '#CBD5E1' : f.def.secondaryColor;
      const acc = hitTint ? '#FFFFFF' : f.def.accentColor;
      const outline = hitTint ? '#F8FAFC' : '#09090B';

      const moving = f.grounded && Math.abs(f.vx) > 25;
      const runFrame = moving ? Math.floor(f.animPhase * 1.4) % 4 : 0;
      const bob = f.grounded ? (runFrame % 2 === 1 ? -1 : 0) : -1;
      const legOffset = !f.grounded
        ? 1
        : runFrame === 1
          ? 2
          : runFrame === 3
            ? -2
            : 0;
      const h = f.def.height;
      const isTitan = f.def.id === 'titan';

      // Pixel ground contact shadow
      if (f.grounded) {
        pRect(isTitan ? -7 : -5, 0, isTitan ? 14 : 10, 1, 'rgba(9,9,11,0.5)');
        pRect(isTitan ? -5 : -4, 1, isTitan ? 10 : 8, 1, 'rgba(9,9,11,0.28)');
      }

      // Billowing pixel cape / scarf / flame tail
      if (f.def.id === 'kaze' || f.def.id === 'vanguard' || f.def.id === 'pyra') {
        const waveStep = Math.round(Math.sin(f.animPhase * 1.5));
        const trailCol = f.def.id === 'pyra' ? '#EA580C' : acc;
        pRect(-5, -13 + bob, 3, 2, outline);
        pRect(-8, -12 + bob + waveStep, 4, 2, outline);
        pRect(-10, -11 + bob + waveStep, 3, 2, trailCol);
        pRect(-7, -12 + bob + waveStep, 3, 2, trailCol);
        pRect(-4, -13 + bob, 2, 2, pri);
      }

      // Pixel Boots & Legs (quantized 3px grid)
      const legW = isTitan ? 3 : 2;
      // Back leg
      pRect(-3 - legOffset, -6, legW + 1, 6, outline);
      pRect(-2 - legOffset, -6, legW, 4, sec);
      pRect(-2 - legOffset, -2, legW, 2, pri);
      // Front leg
      pRect(1 + legOffset, -6, legW + 1, 6, outline);
      pRect(2 + legOffset, -6, legW, 4, sec);
      pRect(2 + legOffset, -2, legW, 2, pri);

      // Torso (with 1-pixel dark outline)
      const torsoW = isTitan ? 12 : 9;
      const torsoX = isTitan ? -6 : -4;
      const torsoTop = isTitan ? -16 : -14;
      pRect(torsoX - 1, torsoTop + bob - 1, torsoW + 2, 10, outline);
      pRect(torsoX, torsoTop + bob, torsoW, 8, sec);
      // Chest Core / Armor Plate
      pRect(torsoX + 2, torsoTop + 2 + bob, torsoW - 4, 4, pri);
      if (f.def.id === 'volt') {
        // Lightning bolt pixel chest crest
        pRect(-1, torsoTop + 2 + bob, 2, 2, acc);
        pRect(0, torsoTop + 4 + bob, 2, 2, acc);
      } else {
        pRect(torsoX + 3, torsoTop + 3 + bob, 2, 2, acc);
      }

      // Head / Helmet (distinct pixel silhouette per fighter!)
      const headTop = isTitan ? -23 : -21;
      const headW = isTitan ? 10 : 8;
      const headX = isTitan ? -5 : -4;
      pRect(headX - 1, headTop + bob - 1, headW + 2, 9, outline);
      pRect(headX, headTop + bob, headW, 7, pri);

      // Unique pixel headgear / crest
      if (f.def.id === 'vanguard') {
        // Knight plume & crown horn
        pRect(-2, headTop - 3 + bob, 4, 3, acc);
        pRect(-4, headTop - 2 + bob, 2, 2, acc);
      } else if (f.def.id === 'volt') {
        // Spiky electric yellow hair spikes
        pRect(-4, headTop - 3 + bob, 2, 3, acc);
        pRect(-1, headTop - 4 + bob, 2, 4, acc);
        pRect(2, headTop - 3 + bob, 2, 3, acc);
      } else if (f.def.id === 'kaze') {
        // Ninja headband knot
        pRect(headX, headTop + 1 + bob, headW, 2, sec);
        pRect(headX - 3, headTop + 1 + bob, 3, 1, acc);
      } else if (f.def.id === 'titan') {
        // Twin iron colossus horns
        pRect(headX - 2, headTop - 2 + bob, 2, 3, acc);
        pRect(headX + headW, headTop - 2 + bob, 2, 3, acc);
      } else if (f.def.id === 'pyra') {
        // Animated flame crown pixels
        const flicker = Math.floor(matchTimeElapsed * 10) % 2;
        pRect(-3, headTop - 3 - flicker + bob, 2, 3, '#EF4444');
        pRect(-1, headTop - 4 + flicker + bob, 3, 4, acc);
        pRect(2, headTop - 3 - flicker + bob, 2, 3, '#FB923C');
      }

      // Dark pixel visor & glowing eye pixels
      pRect(0, headTop + 2 + bob, headX + headW, 3, '#09090B');
      pRect(2, headTop + 3 + bob, isTitan ? 3 : 2, 1, acc);

      // Weapon & Arm Pixel Visuals
      const mv = f.move;
      if (mv && mv.elapsed <= mv.activeEnd + 0.06) {
        const swingProg = Math.min(1, mv.elapsed / mv.activeEnd);
        ctx.save();
        if (f.def.weaponKind === 'sword' || f.def.weaponKind === 'daggers') {
          const swingAng = -1.1 + swingProg * 2.1;
          ctx.translate(3 * PX, Math.round((-h * 0.56) / PX) * PX + bob * PX);
          ctx.rotate(swingAng);
          const bladeLen = f.def.weaponKind === 'sword' ? 14 : 9;
          pRect(0, -1, bladeLen, 2, outline);
          pRect(1, -1, bladeLen - 2, 1, acc);
          pRect(0, -2, 2, 4, pri);

          // Stepped pixel slash arc
          if (mv.elapsed >= mv.startup && mv.elapsed <= mv.activeEnd) {
            const arcR = Math.round(mv.radius / PX);
            for (let a = -3; a <= 3; a++) {
              const theta = a * 0.25;
              const sx = Math.round(Math.cos(theta) * arcR);
              const sy = Math.round(Math.sin(theta) * arcR);
              pRect(sx, sy, 2, 2, pri);
              pRect(sx + 1, sy, 1, 1, acc);
            }
          }
        } else if (f.def.weaponKind === 'hammer') {
          const hammerAng = -1.4 + swingProg * 2.2;
          ctx.translate(2 * PX, Math.round((-h * 0.54) / PX) * PX + bob * PX);
          ctx.rotate(hammerAng);
          pRect(0, -1, 11, 2, '#78716C');
          pRect(9, -4, 6, 8, outline);
          pRect(10, -3, 4, 6, pri);
          pRect(11, -2, 2, 2, acc);
        } else {
          // Pixel Gauntlets / Solar Orbs stepped burst ring
          if (mv.elapsed >= mv.startup) {
            const rBlocks = Math.max(4, Math.round((mv.radius * (0.7 + swingProg * 0.35)) / PX));
            const cx = Math.round(mv.ox / PX);
            const cy = Math.round(mv.oy / PX);
            for (let a = 0; a < 12; a++) {
              const ang = (a / 12) * Math.PI * 2;
              const bx = cx + Math.round(Math.cos(ang) * rBlocks);
              const by = cy + Math.round(Math.sin(ang) * rBlocks);
              pRect(bx - 1, by - 1, 2, 2, acc);
            }
          }
        }
        ctx.restore();
      } else {
        // Idle / Run Pixel Weapon Poise
        if (f.def.weaponKind === 'sword') {
          pRect(3, -10 + bob, 2, 2, pri);
          for (let s = 0; s < 6; s++) {
            pRect(4 + s, -11 - s + bob, 2, 2, outline);
            pRect(4 + s, -11 - s + bob, 1, 1, acc);
          }
        } else if (f.def.weaponKind === 'daggers') {
          pRect(3, -9 + bob, 4, 2, acc);
          pRect(-5, -9 + bob, 3, 2, acc);
        } else if (f.def.weaponKind === 'hammer') {
          pRect(3, -12 + bob, 2, 6, '#78716C');
          pRect(2, -15 + bob, 5, 4, outline);
          pRect(3, -14 + bob, 3, 2, pri);
        } else if (f.def.weaponKind === 'orbs') {
          const orbStep = Math.round(Math.sin(f.animPhase) * 1.2);
          pRect(5 + orbStep, -12 + bob, 3, 3, pri);
          pRect(6 + orbStep, -11 + bob, 1, 1, acc);
        } else {
          // Volt gauntlets
          pRect(3, -10 + bob, 3, 3, outline);
          pRect(4, -9 + bob, 2, 2, acc);
        }
      }

      // Stepped Pixel Shield Bubble
      if (f.shieldActive && f.shieldHealth > 0) {
        const sR = Math.round((24 + (f.shieldHealth / 100) * 18) / PX);
        const cy = Math.round((-h * 0.5) / PX);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fillRect((-sR + 1) * PX, (cy - sR + 1) * PX, (sR * 2 - 2) * PX, (sR * 2 - 2) * PX);
        // Pixel shield border corners
        pRect(-sR + 2, cy - sR, sR * 2 - 4, 1, '#BAE6FD');
        pRect(-sR + 2, cy + sR - 1, sR * 2 - 4, 1, '#BAE6FD');
        pRect(-sR, cy - sR + 2, 1, sR * 2 - 4, '#BAE6FD');
        pRect(sR - 1, cy - sR + 2, 1, sR * 2 - 4, '#BAE6FD');
      }

      // Shield stun pixel stars
      if (f.shieldStunTimer > 0) {
        for (let s = 0; s < 3; s++) {
          const sa = matchTimeElapsed * 6 + (s * Math.PI * 2) / 3;
          const sx = Math.round((Math.cos(sa) * 16) / PX);
          const sy = Math.round((-h - 4 + Math.sin(sa) * 5) / PX);
          pRect(sx, sy, 2, 2, '#FACC15');
        }
      }

      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function renderFrame() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(ARENA_LOGICAL_W * dpr);
      const targetH = Math.round(ARENA_LOGICAL_H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.scale(dpr, dpr);

      // Stepped 16-bit Pixel Sky Bands
      const bands = 8;
      const bandH = Math.ceil(ARENA_LOGICAL_H / bands);
      for (let b = 0; b < bands; b++) {
        ctx.fillStyle = b < bands / 2 ? stage.skyTop : stage.skyBottom;
        ctx.fillRect(0, b * bandH, ARENA_LOGICAL_W, bandH);
        if (b >= 2 && b <= 5) {
          ctx.fillStyle = `rgba(255,255,255,${(b - 1) * 0.025})`;
          ctx.fillRect(0, b * bandH, ARENA_LOGICAL_W, bandH);
        }
      }

      // Stepped Pixel Sun / Celestial Emblem
      const sunX = snap(ARENA_LOGICAL_W * 0.5 - cameraX * 0.06);
      const sunY = snap(ARENA_LOGICAL_H * 0.34 - cameraY * 0.04);
      ctx.fillStyle = `${stage.accentGlow}22`;
      ctx.fillRect(sunX - 72, sunY - 72, 144, 144);
      ctx.fillStyle = `${stage.accentGlow}33`;
      ctx.fillRect(sunX - 48, sunY - 48, 96, 96);
      ctx.fillStyle = `${stage.accentGlow}55`;
      ctx.fillRect(sunX - 24, sunY - 24, 48, 48);

      // Stepped Pixel Mountain / Ruin Skyline
      const shiftX = snap(-cameraX * 0.1);
      const colW = 24;
      ctx.fillStyle = 'rgba(9, 11, 15, 0.42)';
      for (let mx = -colW; mx < ARENA_LOGICAL_W + colW; mx += colW) {
        const wave = Math.sin((mx - shiftX) * 0.011) * 58 + Math.cos((mx - shiftX) * 0.025) * 30;
        const mTop = snap(420 + wave);
        ctx.fillRect(mx, mTop, colW, ARENA_LOGICAL_H - mTop);
      }

      // Square Pixel Motes / Stars
      for (const m of bgMotes) {
        const mx = snap(((m.x - cameraX * 0.25 + 1600) % ARENA_LOGICAL_W));
        const my = snap(((m.y - matchTimeElapsed * m.speed + 1200) % ARENA_LOGICAL_H));
        const sz = m.r > 2 ? 4 : 2;
        ctx.fillStyle = `rgba(255,255,255,${m.alpha})`;
        ctx.fillRect(mx, my, sz, sz);
      }

      // World transform with pixel-snapped screen shake
      const shakeX = screenShake > 0 ? snap((Math.random() - 0.5) * screenShake) : 0;
      const shakeY = screenShake > 0 ? snap((Math.random() - 0.5) * screenShake) : 0;

      ctx.save();
      ctx.translate(ARENA_LOGICAL_W * 0.5 + shakeX, ARENA_LOGICAL_H * 0.54 + shakeY);
      ctx.scale(cameraZoom, cameraZoom);
      ctx.translate(-cameraX, -cameraY);

      // Subtle blast-zone pixel guide
      const bz = stage.blastZone;
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 12]);
      ctx.strokeRect(bz.left, bz.top, bz.right - bz.left, bz.bottom - bz.top);
      ctx.setLineDash([]);

      // Stepped Pixel Stage Platforms
      for (const p of platBounds) {
        const x0 = snap(p.x - p.width / 2);
        const y0 = snap(p.y);
        const pw = snap(p.width);
        const ph = snap(p.thickness);

        if (p.passThrough) {
          ctx.fillStyle = '#09090B';
          ctx.fillRect(x0 - 3, y0 - 3, pw + 6, ph + 6);
          ctx.fillStyle = stage.platformColor;
          ctx.fillRect(x0, y0, pw, ph);
          ctx.fillStyle = stage.deckTrimColor;
          ctx.fillRect(x0, y0, pw, 5);
          // Pixel underside brackets
          ctx.fillStyle = '#09090B';
          ctx.fillRect(x0 + 12, y0 + ph, 10, 6);
          ctx.fillRect(x0 + pw - 22, y0 + ph, 10, 6);
        } else {
          // Stepped pixel rock island underside
          const tiers = 5;
          for (let t = 0; t < tiers; t++) {
            const inset = snap(18 + t * (pw * 0.068));
            const tierW = Math.max(36, pw - inset * 2);
            ctx.fillStyle = t % 2 === 0 ? '#0C0A09' : '#1C1917';
            ctx.fillRect(x0 + inset, y0 + ph + t * 15, tierW, 15);
          }

          // Main deck dark pixel border
          ctx.fillStyle = '#09090B';
          ctx.fillRect(x0 - 3, y0 - 3, pw + 6, ph + 6);

          // Main deck stone fill
          ctx.fillStyle = stage.deckColor;
          ctx.fillRect(x0, y0, pw, ph);

          // Pixel brick pattern across deck face
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          for (let bx = x0 + 12; bx < x0 + pw - 28; bx += 36) {
            ctx.fillRect(bx, y0 + 14, 24, 8);
            ctx.fillRect(bx + 15, y0 + 28, 22, 8);
          }

          // Top trim strip & pixel grass/plate notches
          ctx.fillStyle = stage.deckTrimColor;
          ctx.fillRect(x0, y0, pw, 9);
          for (let gx = x0 + 16; gx < x0 + pw - 20; gx += 42) {
            ctx.fillRect(gx, y0 + 9, 10, 4);
          }

          // Crisp pixel ledge corner glints
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(x0, y0, 12, 4);
          ctx.fillRect(x0 + pw - 12, y0, 12, 4);
        }
      }

      // Draw Pixel Projectiles
      for (const pr of projectiles) {
        ctx.save();
        ctx.translate(snap(pr.x), snap(pr.y));
        const dir = pr.vx < 0 ? -1 : 1;
        ctx.scale(dir, 1);
        if (pr.kind === 'wave') {
          pRect(-2, -6, 3, 3, pr.color);
          pRect(0, -4, 3, 3, pr.accentColor);
          pRect(1, -1, 3, 3, '#FFFFFF');
          pRect(0, 2, 3, 3, pr.accentColor);
          pRect(-2, 4, 3, 3, pr.color);
        } else if (pr.kind === 'kunai') {
          pRect(-5, -1, 4, 2, '#09090B');
          pRect(-2, -2, 4, 4, pr.color);
          pRect(1, -1, 5, 2, pr.accentColor);
          pRect(5, -1, 2, 2, '#FFFFFF');
        } else if (pr.kind === 'boulder') {
          pRect(-5, -5, 10, 10, '#09090B');
          pRect(-4, -4, 8, 8, pr.color);
          pRect(-2, -2, 4, 4, pr.accentColor);
        } else {
          // Pixel Spark / Fireball
          pRect(-5, -4, 10, 8, '#09090B');
          pRect(-4, -5, 8, 10, pr.color);
          pRect(-2, -2, 4, 4, pr.accentColor);
          pRect(-1, -1, 2, 2, '#FFFFFF');
        }
        ctx.restore();
      }

      // Draw Pixel Fighters
      for (const f of fighters) {
        drawFighter(f);
      }

      // Draw Pixel Particles
      for (const pt of particles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        if (pt.kind === 'ring') {
          const r = snap(pt.size + (1 - alpha) * 42);
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 3;
          ctx.strokeRect(snap(pt.x - r), snap(pt.y - r), r * 2, r * 2);
        } else {
          const sz = Math.max(3, snap(pt.size * 2 * alpha));
          ctx.fillStyle = pt.color;
          ctx.fillRect(snap(pt.x - sz * 0.5), snap(pt.y - sz * 0.5), sz, sz);
        }
      }
      ctx.globalAlpha = 1;

      // Draw Stepped Pixel KO Blast Beams
      for (const bm of blastBeams) {
        const alpha = Math.max(0, bm.life / bm.maxLife);
        ctx.save();
        ctx.translate(snap(bm.x), snap(bm.y));
        ctx.rotate(bm.angle);
        ctx.globalAlpha = alpha;
        const beamW = snap(38 * alpha);
        ctx.fillStyle = bm.color;
        ctx.fillRect(0, -beamW, 380, beamW * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, -Math.max(3, snap(beamW * 0.45)), 240, Math.max(6, snap(beamW * 0.9)));
        ctx.restore();
      }

      // Draw Pixel Damage Popups
      for (const pp of popups) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, pp.life * 2);
        ctx.font = `800 ${Math.round(14 * pp.scale)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#09090B';
        ctx.fillText(pp.text, Math.round(pp.x) + 2, Math.round(pp.y) + 2);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, Math.round(pp.x), Math.round(pp.y));
        ctx.restore();
      }

      ctx.restore(); // end world transform

      // Offscreen Fighter Pixel Badges
      for (const f of fighters) {
        if (f.eliminated || f.respawnTimer > 0) continue;
        const sx = (f.x - cameraX) * cameraZoom + ARENA_LOGICAL_W * 0.5;
        const sy = (f.y - 30 - cameraY) * cameraZoom + ARENA_LOGICAL_H * 0.54;
        if (sx < 16 || sx > ARENA_LOGICAL_W - 16 || sy < 16 || sy > ARENA_LOGICAL_H - 16) {
          const bx = snap(Math.max(36, Math.min(ARENA_LOGICAL_W - 36, sx)));
          const by = snap(Math.max(36, Math.min(ARENA_LOGICAL_H - 36, sy)));
          ctx.save();
          ctx.fillStyle = '#09090B';
          ctx.fillRect(bx - 22, by - 16, 44, 32);
          ctx.strokeStyle = f.def.primaryColor;
          ctx.lineWidth = 3;
          ctx.strokeRect(bx - 21, by - 15, 42, 30);
          ctx.fillStyle = '#F8FAFC';
          ctx.font = '700 11px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${Math.round(f.damagePercent)}%`, bx, by);
          ctx.restore();
        }
      }

      // Retro Pixel Countdown Overlay
      if (countdownTimer > 0) {
        const text = countdownTimer > 0.5 ? `${Math.ceil(countdownTimer * 1.8)}` : 'BRAWL!';
        ctx.save();
        ctx.fillStyle = 'rgba(9, 9, 11, 0.35)';
        ctx.fillRect(0, 0, ARENA_LOGICAL_W, ARENA_LOGICAL_H);
        ctx.font = '900 80px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#09090B';
        ctx.fillText(text, ARENA_LOGICAL_W * 0.5 + 5, ARENA_LOGICAL_H * 0.45 + 5);
        ctx.fillStyle = text === 'BRAWL!' ? '#34D399' : '#F8FAFC';
        ctx.fillText(text, ARENA_LOGICAL_W * 0.5, ARENA_LOGICAL_H * 0.45);
        ctx.restore();
      }

      ctx.restore();
    }

    let rafId = 0;
    let lastTime = performance.now();

    const emitHud = () => {
      const hud: BrawlLiveFighterHud[] = fighters.map((f) => ({
        slotId: f.slotId,
        label: f.label,
        fighterId: f.def.id,
        isHuman: f.isHuman,
        team: f.team,
        stocks: f.stocks,
        damagePercent: Math.round(f.damagePercent),
        kos: f.kos,
        eliminated: f.eliminated,
        shieldHealth: Math.round(f.shieldHealth),
      }));
      const remaining =
        config.timeLimitSec > 0
          ? Math.max(0, Math.ceil(config.timeLimitSec - matchTimeElapsed))
          : null;
      onHudUpdateRef.current(hud, remaining);
    };

    emitHud();

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.033, Math.max(0.001, rawDt));

      if (!pausedRef.current && !finished) {
        stepSimulation(dt);
        updateCamera(dt);
        hudEmitTimer += dt;
        if (hudEmitTimer >= 0.08) {
          hudEmitTimer = 0;
          emitHud();
        }
      }

      renderFrame();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [config, matchSeed, touchInputRef]);

  return (
    <canvas
      ref={canvasRef}
      style={{ imageRendering: 'pixelated' }}
      className="block w-full h-full select-none touch-none"
      aria-label="Skybound Brawl pixel arena canvas"
    />
  );
};
