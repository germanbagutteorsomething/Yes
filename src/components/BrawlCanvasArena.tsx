import React, { useEffect, useRef } from 'react';
import {
  BRAWL_STAGES_BY_ID,
  BRAWL_FIGHTERS_BY_ID,
  getFighterPaletteColors,
} from '../data/brawlData';
import type {
  BrawlBotDifficulty,
  BrawlFighterDef,
  BrawlFighterSummary,
  BrawlLiveFighterHud,
  BrawlMatchConfig,
  BrawlMatchHighlights,
  BrawlMatchResult,
  BrawlTrainingBotMode,
} from '../types/brawl';
import { brawlAudio } from '../utils/brawlAudio';

export interface BrawlInputBridge {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  dashHeld: boolean;
  shieldHeld: boolean;
  smashHeld: boolean;
  jumpQueued: boolean;
  attackQueued: boolean;
  smashQueued: boolean;
  specialQueued: boolean;
  dodgeQueued: boolean;
  grabQueued: boolean;
  tauntQueued: boolean;
  oneTapRecoveryQueued: boolean;
  ultimateQueued: boolean;
  attackSwipeDir: 'left' | 'right' | 'up' | 'down' | null;
  smashSwipeDir: 'left' | 'right' | 'up' | 'down' | null;
}

export function createEmptyBrawlInput(): BrawlInputBridge {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    dashHeld: false,
    shieldHeld: false,
    smashHeld: false,
    jumpQueued: false,
    attackQueued: false,
    smashQueued: false,
    specialQueued: false,
    dodgeQueued: false,
    grabQueued: false,
    tauntQueued: false,
    oneTapRecoveryQueued: false,
    ultimateQueued: false,
    attackSwipeDir: null,
    smashSwipeDir: null,
  };
}

interface BrawlCanvasArenaProps {
  config: BrawlMatchConfig;
  matchSeed: number;
  paused: boolean;
  soundEnabled: boolean;
  touchInputRef: React.MutableRefObject<BrawlInputBridge>;
  tapJump?: boolean;
  trainingBotMode?: BrawlTrainingBotMode;
  showHitboxes?: boolean;
  trainingResetTick?: number;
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
  | 'grab'
  | 'neutralSpecial'
  | 'sideSpecial'
  | 'upSpecial'
  | 'downSpecial'
  | 'ultimate';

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
  angleDeg: number;
  hitStop: number;
  heavy: boolean;
  armor: boolean;
  chillDuration?: number;
  pullTarget?: boolean;
  charging?: boolean;
  chargeTime?: number;
  chargeSoundStep?: number;
  hitIds: Set<string>;
  firedProjectile: boolean;
}

interface FighterRuntime {
  slotId: string;
  label: string;
  def: BrawlFighterDef;
  paletteId?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  scale: number;
  isBoss: boolean;
  isHuman: boolean;
  team: 1 | 2;
  difficulty: BrawlBotDifficulty;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  standingPlatId: string | null;
  jumpsUsed: number;
  upSpecialUsed: boolean;
  damagePercent: number;
  staminaHp: number;
  staminaMaxHp: number;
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
  shieldParryTimer: number;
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
  ultimateCharge: number;
  chilledTimer: number;
  speedBuffTimer: number;
  warpDiveTimer: number;
  batReadyTimer: number;
  starTimer: number;
  tauntTimer: number;
  tauntCooldown: number;
  grabHoldTimer: number;
  grabbedTargetSlotId: string | null;
  grabbedBySlotId: string | null;
  kothScore: number;
  animPhase: number;
  squashX: number;
  squashY: number;
  aiThinkTimer: number;
  aiTargetId: string | null;
  aiPrevDown: boolean;
  prevHumanDown: boolean;
  prevHumanUp: boolean;
  comboCount: number;
  comboTimer: number;
  afterimageTimer: number;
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
  chillDuration?: number;
  piercing?: boolean;
  returning?: boolean;
  startX?: number;
  hitIds?: Set<string>;
  kind:
    | 'wave'
    | 'spark'
    | 'kunai'
    | 'boulder'
    | 'fireball'
    | 'frost'
    | 'seed'
    | 'arrow'
    | 'bomb'
    | 'boomerang'
    | 'megaWave';
}

interface StageItemRuntime {
  id: string;
  kind: 'heal' | 'bomb' | 'warp' | 'boots' | 'brawlOrb' | 'bat' | 'boomerang' | 'star' | 'assist';
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  life: number;
  bobPhase: number;
}

interface AssistGuardianRuntime {
  id: string;
  ownerSlotId: string;
  team: 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  accentColor: string;
  life: number;
  fireTimer: number;
}

interface FloorTrapRuntime {
  id: string;
  ownerSlotId: string;
  team: 1 | 2;
  x: number;
  y: number;
  life: number;
  color: string;
}

interface TempIcePlatRuntime {
  id: string;
  x: number;
  y: number;
  width: number;
  thickness: number;
  life: number;
  maxLife: number;
}

interface DojoWallRuntime {
  side: 'left' | 'right';
  x: number;
  topY: number;
  bottomY: number;
  hp: number;
  maxHp: number;
  respawnTimer: number;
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
  kind: 'spark' | 'dust' | 'ring' | 'trail' | 'snow';
}

interface BlastBeamRuntime {
  x: number;
  y: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

interface AfterimageRuntime {
  x: number;
  y: number;
  facing: 1 | -1;
  scale: number;
  width: number;
  height: number;
  color: string;
  accentColor: string;
  life: number;
  maxLife: number;
}

interface KillSparkState {
  timer: number;
  maxTimer: number;
  x: number;
  y: number;
  color: string;
}

interface UltimateCutInState {
  timer: number;
  maxTimer: number;
  fighterName: string;
  ultimateName: string;
  primaryColor: string;
  accentColor: string;
  userSlotId: string;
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
  isTempIce?: boolean;
}

const ARENA_LOGICAL_W = 1280;
const ARENA_LOGICAL_H = 720;

export const BrawlCanvasArena: React.FC<BrawlCanvasArenaProps> = ({
  config,
  matchSeed,
  paused,
  soundEnabled,
  touchInputRef,
  tapJump = true,
  trainingBotMode = 'stand',
  showHitboxes = false,
  trainingResetTick = 0,
  onHudUpdate,
  onMatchFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  const tapJumpRef = useRef(tapJump);
  const trainingBotModeRef = useRef<BrawlTrainingBotMode>(trainingBotMode);
  const showHitboxesRef = useRef<boolean>(showHitboxes);
  const trainingResetSignalRef = useRef<number>(trainingResetTick);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onMatchFinishRef = useRef(onMatchFinish);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    tapJumpRef.current = tapJump;
  }, [tapJump]);

  useEffect(() => {
    trainingBotModeRef.current = trainingBotMode;
  }, [trainingBotMode]);

  useEffect(() => {
    showHitboxesRef.current = showHitboxes;
  }, [showHitboxes]);

  useEffect(() => {
    trainingResetSignalRef.current = trainingResetTick;
  }, [trainingResetTick]);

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
    let lastHandledResetTick = trainingResetSignalRef.current;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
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
      if (e.code === 'KeyF' || e.code === 'KeyQ') {
        kbInput.grabQueued = true;
      }
      if (e.code === 'KeyT' || e.code === 'KeyG') {
        kbInput.tauntQueued = true;
      }
      if (e.code === 'KeyH' || e.code === 'KeyR' || e.code === 'Enter') {
        kbInput.ultimateQueued = true;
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

    const mutators = config.mutators ?? {
      lowGravity: false,
      turboSpeed: false,
      giantMode: false,
      suddenDeathStart: false,
    };
    const isStaminaMode = config.mode === 'stamina';
    const staminaMax = isStaminaMode ? (config.staminaHp ?? 150) : 0;
    const isSurvivalMode = config.mode === 'survival';
    let survivalWave = 1;

    function createFighterRuntime(
      slot: BrawlMatchConfig['slots'][number],
      idx: number
    ): FighterRuntime {
      const baseDef = BRAWL_FIGHTERS_BY_ID[slot.fighterId];
      const scale = (slot.scale ?? 1) * (mutators.giantMode ? 1.32 : 1);
      const def: BrawlFighterDef =
        scale !== 1
          ? {
              ...baseDef,
              weight: Math.round(baseDef.weight * (slot.isBoss ? 1.32 : scale)),
              width: Math.round(baseDef.width * scale),
              height: Math.round(baseDef.height * scale),
              damageMult: baseDef.damageMult * (slot.isBoss ? 1.15 : 1) * (mutators.giantMode ? 1.12 : 1),
              knockbackMult: baseDef.knockbackMult * (slot.isBoss ? 1.12 : 1) * (mutators.giantMode ? 1.14 : 1),
            }
          : baseDef;
      const paletteColors = getFighterPaletteColors(slot.fighterId, slot.paletteId);
      const sp = stage.spawnPoints[idx % stage.spawnPoints.length];
      return {
        slotId: slot.id,
        label: slot.label,
        def,
        paletteId: slot.paletteId,
        primaryColor: paletteColors.primaryColor,
        secondaryColor: paletteColors.secondaryColor,
        accentColor: paletteColors.accentColor,
        scale,
        isBoss: Boolean(slot.isBoss),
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
        damagePercent: mutators.suddenDeathStart && !isStaminaMode ? 150 : 0,
        staminaHp: staminaMax,
        staminaMaxHp: staminaMax,
        stocks: slot.overrideStocks ?? config.stocks,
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
        shieldParryTimer: 0,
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
        ultimateCharge: config.mode === 'training' ? 100 : 0,
        chilledTimer: 0,
        speedBuffTimer: 0,
        warpDiveTimer: 0,
        batReadyTimer: 0,
        starTimer: 0,
        tauntTimer: 0,
        tauntCooldown: 0,
        grabHoldTimer: 0,
        grabbedTargetSlotId: null,
        grabbedBySlotId: null,
        kothScore: 0,
        animPhase: idx * 1.4,
        squashX: 1,
        squashY: 1,
        aiThinkTimer: 0,
        aiTargetId: null,
        aiPrevDown: false,
        prevHumanDown: false,
        prevHumanUp: false,
        comboCount: 0,
        comboTimer: 0,
        afterimageTimer: 0,
      };
    }

    // Initialize runtime fighters
    const fighters: FighterRuntime[] = config.slots.map((slot, idx) =>
      createFighterRuntime(slot, idx)
    );

    const projectiles: ProjectileRuntime[] = [];
    const items: StageItemRuntime[] = [];
    const assistGuardians: AssistGuardianRuntime[] = [];
    const floorTraps: FloorTrapRuntime[] = [];
    const tempIcePlats: TempIcePlatRuntime[] = [];
    const particles: ParticleRuntime[] = [];
    const blastBeams: BlastBeamRuntime[] = [];
    const afterimages: AfterimageRuntime[] = [];
    const popups: DamagePopupRuntime[] = [];

    const basePlatBounds: PlatBounds[] = stage.platforms.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      prevX: p.x,
      prevY: p.y,
      width: p.width,
      thickness: p.thickness,
      passThrough: p.passThrough,
    }));

    const dojoWalls: DojoWallRuntime[] =
      config.hazardsEnabled && stage.hazardKind === 'walls'
        ? [
            { side: 'left', x: -355, topY: -22, bottomY: 120, hp: 28, maxHp: 28, respawnTimer: 0 },
            { side: 'right', x: 355, topY: -22, bottomY: 120, hp: 28, maxHp: 28, respawnTimer: 0 },
          ]
        : [];

    // KOTH Hill state
    const kothAnchors = [
      { x: 0, y: 120 },
      { x: -190, y: stage.platforms.some((p) => p.y < 0) ? -5 : 120 },
      { x: 190, y: stage.platforms.some((p) => p.y < 0) ? -5 : 120 },
    ];
    let kothIndex = 0;
    let kothMoveTimer = 14;
    let kothZone = { x: kothAnchors[0].x, y: kothAnchors[0].y, w: 170, h: 96 };

    // Lava Geyser hazard state
    let lavaTimer = 7.5;
    let lavaPhase: 'idle' | 'warn' | 'erupt' = 'idle';

    // Match Highlights & State
    let matchTimeElapsed = 0;
    let countdownTimer = config.mode === 'training' ? 0.25 : 1.65;
    let lastBeepBucket = 3;
    let finished = false;
    let suddenDeathTriggered = false;
    let bannerText = '';
    let bannerColor = '#EF4444';
    let bannerTimer = 0;
    let cameraX = 0;
    let cameraY = -45;
    let cameraZoom = 1.0;
    let cameraZoomPunch = 0;
    let screenShake = 0;
    let hudEmitTimer = 0;
    let itemSpawnTimer = 5.0;
    let crowdHypeTimer = 0;
    let parryFlashTimer = 0;
    let finalStockAnnounced = false;
    let lastKoEventTime = -99;
    let koStreakCount = 0;
    let killSpark: KillSparkState | null = null;
    let ultimateCutIn: UltimateCutInState | null = null;
    let gameFinishTimer = 0;
    let pendingFinishSorted: FighterRuntime[] | null = null;

    let maxLaunchSpeed = 0;
    let fastestKoSec: number | null = null;
    let ultimatesLanded = 0;
    let itemsUsed = 0;

    const bgMotes = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 197) % 1600) - 800,
      y: ((i * 113) % 800) - 460,
      r: 1.5 + (i % 3) * 1.1,
      speed: 8 + (i % 5) * 6,
      alpha: 0.14 + (i % 4) * 0.08,
    }));

    const stageAtmos = Array.from({ length: 24 }, (_, i) => ({
      x: ((i * 251) % 1400) - 700,
      y: ((i * 179) % 720),
      vx: stage.id === 'skyship' ? 42 + (i % 4) * 18 : stage.id === 'dojo' ? -24 - (i % 3) * 12 : (i % 2 === 0 ? 1 : -1) * (10 + (i % 3) * 6),
      vy: stage.id === 'volcano' || stage.id === 'foundry' ? -(38 + (i % 5) * 14) : stage.id === 'dojo' ? 28 + (i % 4) * 10 : 0,
      size: stage.id === 'skyship' ? 28 + (i % 4) * 14 : 4 + (i % 3) * 2,
      phase: i * 0.85,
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

    function getAllPlatforms(): PlatBounds[] {
      if (tempIcePlats.length === 0) return basePlatBounds;
      return [
        ...basePlatBounds,
        ...tempIcePlats.map((ip) => ({
          id: ip.id,
          x: ip.x,
          y: ip.y,
          prevX: ip.x,
          prevY: ip.y,
          width: ip.width,
          thickness: ip.thickness,
          passThrough: true,
          isTempIce: true,
        })),
      ];
    }

    function createMove(f: FighterRuntime, kind: MoveKind): ActiveMove {
      const dm = f.def.damageMult;
      const km = f.def.knockbackMult;
      const chill = f.def.id === 'cryo' ? 2.4 : 0;
      switch (kind) {
        case 'jab':
          return {
            kind,
            elapsed: 0,
            startup: 0.06,
            activeEnd: 0.16,
            total: 0.28,
            ox: 34 * f.scale,
            oy: -34 * f.scale,
            radius: 28 * f.scale,
            damage: 6 * dm,
            baseKb: 195 * km,
            kbGrowth: 6.2 * km,
            angleDeg: -22,
            hitStop: 0.04,
            heavy: false,
            armor: false,
            chillDuration: chill ? 1.5 : 0,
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
            ox: 42 * f.scale,
            oy: -32 * f.scale,
            radius: 33 * f.scale,
            damage: 9.5 * dm,
            baseKb: 255 * km,
            kbGrowth: 9.2 * km,
            angleDeg: -28,
            hitStop: 0.055,
            heavy: false,
            armor: false,
            chillDuration: chill,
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
            ox: 14 * f.scale,
            oy: -62 * f.scale,
            radius: 36 * f.scale,
            damage: 8.5 * dm,
            baseKb: 250 * km,
            kbGrowth: 8.6 * km,
            angleDeg: -78,
            hitStop: 0.05,
            heavy: false,
            armor: false,
            chillDuration: chill,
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
            ox: 38 * f.scale,
            oy: -14 * f.scale,
            radius: 30 * f.scale,
            damage: 7.5 * dm,
            baseKb: 225 * km,
            kbGrowth: 6.8 * km,
            angleDeg: -65,
            hitStop: 0.045,
            heavy: false,
            armor: false,
            chillDuration: chill,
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
            ox: 8 * f.scale,
            oy: -32 * f.scale,
            radius: 40 * f.scale,
            damage: 8 * dm,
            baseKb: 220 * km,
            kbGrowth: 7.5 * km,
            angleDeg: -36,
            hitStop: 0.05,
            heavy: false,
            armor: false,
            chillDuration: chill,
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
            ox: 42 * f.scale,
            oy: -34 * f.scale,
            radius: 34 * f.scale,
            damage: 11.5 * dm,
            baseKb: 270 * km,
            kbGrowth: 10.6 * km,
            angleDeg: -26,
            hitStop: 0.065,
            heavy: true,
            armor: false,
            chillDuration: chill,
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
            ox: 6 * f.scale,
            oy: -64 * f.scale,
            radius: 36 * f.scale,
            damage: 10 * dm,
            baseKb: 245 * km,
            kbGrowth: 10.4 * km,
            angleDeg: -82,
            hitStop: 0.06,
            heavy: false,
            armor: false,
            chillDuration: chill,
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
            ox: 8 * f.scale,
            oy: -2 * f.scale,
            radius: 34 * f.scale,
            damage: 12 * dm,
            baseKb: 240 * km,
            kbGrowth: 9.8 * km,
            angleDeg: 78,
            hitStop: 0.075,
            heavy: true,
            armor: false,
            chillDuration: chill,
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
            ox: 50 * f.scale,
            oy: -34 * f.scale,
            radius: 40 * f.scale,
            damage: 17.5 * dm,
            baseKb: 340 * km,
            kbGrowth: 14.2 * km,
            angleDeg: -30,
            hitStop: 0.11,
            heavy: true,
            armor: f.def.id === 'titan',
            chillDuration: chill ? 3.0 : 0,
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
            ox: 10 * f.scale,
            oy: -68 * f.scale,
            radius: 42 * f.scale,
            damage: 16 * dm,
            baseKb: 330 * km,
            kbGrowth: 14.0 * km,
            angleDeg: -84,
            hitStop: 0.1,
            heavy: true,
            armor: f.def.id === 'titan',
            chillDuration: chill ? 3.0 : 0,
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
            oy: -22 * f.scale,
            radius: 56 * f.scale,
            damage: 15 * dm,
            baseKb: 320 * km,
            kbGrowth: 13.0 * km,
            angleDeg: -42,
            hitStop: 0.095,
            heavy: true,
            armor: f.def.id === 'titan',
            chillDuration: chill ? 3.0 : 0,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'grab':
          return {
            kind,
            elapsed: 0,
            startup: 0.05,
            activeEnd: 0.17,
            total: 0.3,
            ox: 34 * f.scale,
            oy: -32 * f.scale,
            radius: 34 * f.scale,
            damage: 3 * dm,
            baseKb: 0,
            kbGrowth: 0,
            angleDeg: -45,
            hitStop: 0.04,
            heavy: false,
            armor: false,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'neutralSpecial':
          return {
            kind,
            elapsed: 0,
            startup: 0.13,
            activeEnd: 0.25,
            total: 0.4,
            ox: 32 * f.scale,
            oy: -34 * f.scale,
            radius: 26 * f.scale,
            damage: 8 * dm,
            baseKb: 205 * km,
            kbGrowth: 7.4 * km,
            angleDeg: -30,
            hitStop: 0.045,
            heavy: false,
            armor: false,
            chillDuration: chill,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'sideSpecial': {
          const isWhip = f.def.id === 'bramble';
          return {
            kind,
            elapsed: 0,
            startup: 0.11,
            activeEnd: 0.32,
            total: 0.48,
            ox: (isWhip ? 74 : 30) * f.scale,
            oy: -32 * f.scale,
            radius: (isWhip ? 42 : 36) * f.scale,
            damage: (isWhip ? 11 : 13) * dm,
            baseKb: (isWhip ? 140 : 295) * km,
            kbGrowth: (isWhip ? 4.5 : 11.4) * km,
            angleDeg: isWhip ? -60 : -26,
            hitStop: 0.08,
            heavy: true,
            armor: f.def.id === 'titan',
            chillDuration: chill ? 2.6 : 0,
            pullTarget: isWhip,
            hitIds: new Set(),
            firedProjectile: false,
          };
        }
        case 'upSpecial':
          return {
            kind,
            elapsed: 0,
            startup: 0.06,
            activeEnd: 0.34,
            total: 0.44,
            ox: 14 * f.scale,
            oy: -44 * f.scale,
            radius: (f.def.id === 'echo' ? 48 : 40) * f.scale,
            damage: 11 * dm,
            baseKb: 280 * km,
            kbGrowth: 10.5 * km,
            angleDeg: -75,
            hitStop: 0.07,
            heavy: true,
            armor: false,
            chillDuration: chill,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'downSpecial':
          return {
            kind,
            elapsed: 0,
            startup: 0.12,
            activeEnd: 0.3,
            total: 0.48,
            ox: 0,
            oy: -24 * f.scale,
            radius: 62 * f.scale,
            damage: (f.def.id === 'cryo' ? 10 : 13.5) * dm,
            baseKb: 300 * km,
            kbGrowth: 11.4 * km,
            angleDeg: -50,
            hitStop: 0.08,
            heavy: true,
            armor: false,
            chillDuration: f.def.id === 'cryo' ? 3.2 : 0,
            hitIds: new Set(),
            firedProjectile: false,
          };
        case 'ultimate':
          return {
            kind,
            elapsed: 0,
            startup: 0.14,
            activeEnd: 0.5,
            total: 0.72,
            ox: f.def.id === 'titan' || f.def.id === 'pyra' || f.def.id === 'cryo' || f.def.id === 'bramble' ? 0 : 48 * f.scale,
            oy: -36 * f.scale,
            radius: (f.def.id === 'titan' ? 175 : f.def.id === 'cryo' || f.def.id === 'bramble' || f.def.id === 'pyra' ? 160 : 110) * f.scale,
            damage: 26 * dm,
            baseKb: 430 * km,
            kbGrowth: 16.5 * km,
            angleDeg: -40,
            hitStop: 0.14,
            heavy: true,
            armor: true,
            chillDuration: f.def.id === 'cryo' ? 4.5 : 0,
            hitIds: new Set(),
            firedProjectile: false,
          };
      }
    }

    function startMove(f: FighterRuntime, kind: MoveKind, holdCharge = false) {
      const mv = createMove(f, kind);
      if (
        holdCharge &&
        (kind === 'sideSmash' || kind === 'upSmash' || kind === 'downSmash')
      ) {
        mv.charging = true;
        mv.chargeTime = 0;
        mv.chargeSoundStep = 0;
      }
      f.move = mv;
      f.shieldActive = false;
      f.shieldParryTimer = 0;
      if (kind === 'grab') {
        brawlAudio.playGrab();
        return;
      }

      if (kind === 'ultimate') {
        f.ultimateCharge = config.mode === 'training' ? 100 : 0;
        f.invincibleTimer = Math.max(f.invincibleTimer, 0.85);
        f.hitStopTimer = 0.14;
        screenShake = 16;
        cameraZoomPunch = 0.1;
        crowdHypeTimer = 2.0;
        ultimateCutIn = {
          timer: 0.52,
          maxTimer: 0.52,
          fighterName: f.def.name.toUpperCase(),
          ultimateName: f.def.specials.ultimateName.toUpperCase(),
          primaryColor: f.primaryColor,
          accentColor: f.accentColor,
          userSlotId: f.slotId,
        };
        brawlAudio.playUltimateCutIn();
        brawlAudio.playUltimate();
        brawlAudio.playCrowdCheer();
        ultimatesLanded += 1;
        spawnParticles(f.x, f.y - 34, 30, f.accentColor, 380, 'spark', 6.5);
        particles.push({
          x: f.x,
          y: f.y - 34,
          vx: 0,
          vy: 0,
          size: 20,
          color: f.primaryColor,
          life: 0.34,
          maxLife: 0.34,
          kind: 'ring',
        });
        if (f.def.id === 'volt' || f.def.id === 'titan' || f.def.id === 'cryo' || f.def.id === 'bramble') {
          particles.push({
            x: f.x,
            y: f.y - 34,
            vx: 0,
            vy: 0,
            size: 56,
            color: f.accentColor,
            life: 0.38,
            maxLife: 0.38,
            kind: 'ring',
          });
          if (f.def.id === 'volt') {
            blastBeams.push(
              { x: f.x - 75, y: f.y - 30, angle: -Math.PI / 2, color: f.accentColor, life: 0.42, maxLife: 0.42 },
              { x: f.x + 75, y: f.y - 30, angle: -Math.PI / 2, color: f.primaryColor, life: 0.42, maxLife: 0.42 }
            );
          }
        }
        popups.push({
          x: f.x,
          y: f.y - 84 * f.scale,
          vy: -36,
          text: `${f.def.specials.ultimateName.toUpperCase()}!`,
          color: f.accentColor,
          life: 1.25,
          scale: 1.25,
        });
        return;
      }

      if (kind === 'upSpecial') {
        f.upSpecialUsed = true;
        f.grounded = false;
        f.ledgeGrabbed = null;
        if (f.def.id === 'echo') {
          // Instant cyber Phase Blink!
          spawnParticles(f.x, f.y - 28, 12, f.primaryColor, 220, 'spark', 4.5);
          const blinkDx = f.facing * 95;
          f.x += blinkDx;
          f.y -= 148;
          f.vx = f.facing * 120;
          f.vy = -260;
          brawlAudio.playJump(true);
          spawnParticles(f.x, f.y - 28, 16, f.accentColor, 260, 'spark', 5);
        } else {
          const lift = f.def.id === 'volt' ? -860 : f.def.id === 'pyra' ? -810 : -775;
          f.vy = lift;
          f.vx = f.facing * (f.def.id === 'volt' ? 190 : 210);
          brawlAudio.playJump(true);
          spawnParticles(f.x, f.y - 26, 12, f.primaryColor, 210, 'spark', 5);
        }
      } else if (kind === 'sideSpecial') {
        if (f.def.id === 'bramble') {
          // Tether lash keeps stance planted slightly forward
          f.vx = f.facing * 240;
        } else if (f.def.id === 'echo') {
          // Backstep or dash volley
          f.vx = f.facing * 360;
        } else {
          f.vx = f.facing * (f.def.id === 'titan' ? 540 : f.def.id === 'kaze' ? 620 : 520);
        }
        if (!f.grounded) f.vy = Math.min(f.vy, -95);
        brawlAudio.playSwing(true);
        spawnParticles(f.x, f.y - 24, 10, f.accentColor, 180, 'trail', 4);
      } else if (kind === 'downSpecial') {
        if (f.def.id === 'cryo') {
          // Conjure Ice Block temporary platform
          const platY = Math.min(100, f.y + 8);
          tempIcePlats.push({
            id: `ice_${f.slotId}_${Math.random().toString(36).slice(2, 6)}`,
            x: f.x,
            y: platY,
            width: 96,
            thickness: 14,
            life: 4.5,
            maxLife: 4.5,
          });
          if (tempIcePlats.length > 4) tempIcePlats.shift();
          f.vy = -180;
          brawlAudio.playFreeze();
          spawnParticles(f.x, platY, 12, '#67E8F9', 160, 'spark', 4);
        } else if (f.def.id === 'bramble') {
          // Plant spiky floor trap
          floorTraps.push({
            id: `trap_${f.slotId}_${Math.random().toString(36).slice(2, 6)}`,
            ownerSlotId: f.slotId,
            team: f.team,
            x: f.x + f.facing * 24,
            y: f.y,
            life: 9.0,
            color: f.primaryColor,
          });
          const sameOwner = floorTraps.filter((t) => t.ownerSlotId === f.slotId);
          if (sameOwner.length > 2) {
            const oldestIdx = floorTraps.findIndex((t) => t.ownerSlotId === f.slotId);
            if (oldestIdx >= 0) floorTraps.splice(oldestIdx, 1);
          }
          brawlAudio.playSwing(false);
          spawnParticles(f.x + f.facing * 24, f.y, 8, '#84CC16', 140, 'dust', 4);
        } else if (!f.grounded && f.def.id === 'kaze') {
          f.vy = 680;
          f.vx = f.facing * 260;
          brawlAudio.playSwing(true);
        } else {
          brawlAudio.playSwing(true);
        }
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
      heavy: boolean,
      chillDuration = 0,
      pullTarget = false,
      isProjectile = false
    ) {
      if (
        victim.invincibleTimer > 0 ||
        victim.starTimer > 0 ||
        victim.dodgeTimer > 0 ||
        victim.eliminated ||
        victim.respawnTimer > 0
      ) {
        return;
      }
      if (config.mode === 'team2v2' && attackerTeam === victim.team) {
        return;
      }

      // Home-Run Bat super hit!
      let homeRunHit = false;
      if (attacker && attacker.batReadyTimer > 0 && !isProjectile) {
        attacker.batReadyTimer = 0;
        homeRunHit = true;
        damage += 13;
        baseKb *= 1.65;
        kbGrowth *= 1.45;
        angleDeg = -28;
        hitStop = Math.max(hitStop, 0.22);
        heavy = true;
      }

      // PARRY Check! Guarding within initial parry window negates shield damage and stuns attacker briefly!
      if (victim.shieldActive && victim.shieldParryTimer > 0) {
        victim.shieldParryTimer = 0;
        victim.shieldActive = false;
        victim.invincibleTimer = Math.max(victim.invincibleTimer, 0.28);
        victim.ultimateCharge = Math.min(100, victim.ultimateCharge + 16);
        if (attacker) {
          attacker.hitStopTimer = 0.32;
          attacker.vx = (attacker.x >= victim.x ? 1 : -1) * 195;
        }
        parryFlashTimer = 0.14;
        cameraZoomPunch = 0.055;
        crowdHypeTimer = 1.5;
        brawlAudio.playParry();
        brawlAudio.playCrowdCheer();
        spawnParticles(victim.x, victim.y - 32, 22, '#FDE047', 310, 'spark', 5);
        particles.push({
          x: victim.x,
          y: victim.y - 32,
          vx: 0,
          vy: 0,
          size: 14,
          color: '#FDE047',
          life: 0.25,
          maxLife: 0.25,
          kind: 'ring',
        });
        popups.push({
          x: victim.x,
          y: victim.y - 82 * victim.scale,
          vy: -58,
          text: 'CLUTCH PARRY!',
          color: '#FDE047',
          life: 0.95,
          scale: 1.22,
        });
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

      const hasArmor = Boolean(victim.move?.armor);
      victim.damagePercent = Math.min(999, victim.damagePercent + damage);
      if (isStaminaMode) {
        victim.staminaHp = Math.max(0, victim.staminaHp - damage);
      }
      victim.lastAttackerSlotId = attackerSlotId;
      victim.lastHitTime = matchTimeElapsed;
      victim.flashTimer = 0.14;
      victim.ultimateCharge = Math.min(100, victim.ultimateCharge + damage * 0.72);

      if (chillDuration > 0) {
        victim.chilledTimer = Math.max(victim.chilledTimer, chillDuration);
        brawlAudio.playFreeze();
      }

      if (attacker) {
        attacker.damageDealt += damage;
        attacker.hitStopTimer = hitStop * 0.72;
        attacker.ultimateCharge = Math.min(100, attacker.ultimateCharge + damage * 1.15);
        if (attacker.comboTimer > 0) {
          attacker.comboCount += 1;
        } else {
          attacker.comboCount = 1;
        }
        attacker.comboTimer = 1.6;
        if (attacker.comboCount >= 2) {
          brawlAudio.playComboHit(attacker.comboCount);
          const comboLabel =
            attacker.comboCount >= 6
              ? `${attacker.comboCount} HIT UNSTOPPABLE!`
              : attacker.comboCount >= 4
                ? `${attacker.comboCount} HIT FURY!`
                : `${attacker.comboCount} HIT COMBO!`;
          popups.push({
            x: attacker.x,
            y: attacker.y - 92 * attacker.scale,
            vy: -42,
            text: comboLabel,
            color: attacker.comboCount >= 4 ? '#F472B6' : '#38BDF8',
            life: 0.78,
            scale: attacker.comboCount >= 4 ? 1.12 : 0.98,
          });
        }
      }

      // Check destructible dojo walls when victim slams quickly
      const dir: 1 | -1 =
        Math.abs(victim.x - hitX) > 4
          ? victim.x >= hitX
            ? 1
            : -1
          : attacker
            ? attacker.facing
            : 1;

      const rad = (angleDeg * Math.PI) / 180;
      const pctForKb = isStaminaMode ? Math.min(60, victim.damagePercent * 0.28) : victim.damagePercent;
      const kbScalar =
        (baseKb + kbGrowth * (pctForKb * 0.27)) *
        (100 / victim.def.weight) *
        (mutators.lowGravity ? 0.9 : 1);

      let triggeredKillSpark = false;
      if (!hasArmor) {
        victim.move = null;
        victim.ledgeGrabbed = null;
        victim.grounded = false;
        if (pullTarget && attacker) {
          // Bramble vine tether yanks rival straight toward Bramble!
          const pullDir = attacker.x >= victim.x ? 1 : -1;
          victim.vx = pullDir * Math.min(540, Math.max(240, Math.abs(attacker.x - victim.x) * 3.8));
          victim.vy = -270;
          victim.hitStunTimer = 0.36;
          popups.push({
            x: victim.x,
            y: victim.y - 82,
            vy: -45,
            text: 'TETHERED!',
            color: '#BEF264',
            life: 0.7,
            scale: 0.95,
          });
        } else {
          victim.vx = Math.cos(rad) * kbScalar * dir;
          victim.vy = Math.sin(rad) * kbScalar;
          if (angleDeg > 25 && victim.y > 90 && victim.vy > 0) {
            victim.vy = -Math.abs(victim.vy) * 0.68;
          }
          victim.hitStunTimer = Math.min(1.15, 0.14 + kbScalar / 1380);
          const launchMag = Math.round(Math.hypot(victim.vx, victim.vy));
          maxLaunchSpeed = Math.max(maxLaunchSpeed, launchMag);

          if (
            homeRunHit ||
            ((heavy || damage >= 11) && launchMag >= 540 && victim.damagePercent >= 95) ||
            (isStaminaMode && victim.staminaHp <= 0)
          ) {
            triggeredKillSpark = true;
          }
        }
        victim.hitStopTimer = triggeredKillSpark ? Math.max(hitStop, 0.28) : hitStop;
        victim.squashX = 1.32;
        victim.squashY = 0.74;
      }

      if (homeRunHit) {
        brawlAudio.playHomeRunPing();
        popups.push({
          x: victim.x,
          y: victim.y - 96 * victim.scale,
          vy: -60,
          text: 'HOME RUN!!',
          color: '#FDE047',
          life: 1.05,
          scale: 1.38,
        });
      }

      if (triggeredKillSpark) {
        if (attacker) attacker.hitStopTimer = Math.max(attacker.hitStopTimer, 0.24);
        killSpark = {
          timer: 0.3,
          maxTimer: 0.3,
          x: victim.x,
          y: victim.y - 30,
          color: attacker ? attacker.primaryColor : '#EF4444',
        };
        screenShake = 20;
        cameraZoomPunch = 0.15;
        crowdHypeTimer = 2.2;
        brawlAudio.playKillSpark();
        brawlAudio.playCrowdCheer();
        spawnParticles(victim.x, victim.y - 30, 26, '#EF4444', 420, 'spark', 6.5);
        spawnParticles(victim.x, victim.y - 30, 16, '#FDE047', 340, 'spark', 5);
        particles.push({
          x: victim.x,
          y: victim.y - 30,
          vx: 0,
          vy: 0,
          size: 28,
          color: '#EF4444',
          life: 0.3,
          maxLife: 0.3,
          kind: 'ring',
        });
      } else {
        screenShake = Math.max(screenShake, heavy ? 11 : 4.5);
        if (heavy) cameraZoomPunch = Math.max(cameraZoomPunch, 0.045);
        brawlAudio.playHit(damage, heavy || victim.damagePercent > 110);
      }

      spawnParticles(
        victim.x,
        victim.y - 30,
        heavy ? 18 : 10,
        chillDuration > 0 ? '#67E8F9' : heavy ? '#FDE047' : '#F8FAFC',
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
          color: attacker ? attacker.primaryColor : '#F59E0B',
          life: 0.24,
          maxLife: 0.24,
          kind: 'ring',
        });
      }
      popups.push({
        x: victim.x + (Math.random() - 0.5) * 20,
        y: victim.y - 65 * victim.scale,
        vy: -55,
        text: isStaminaMode ? `-${Math.round(damage)} HP` : `+${Math.round(damage)}%`,
        color: triggeredKillSpark ? '#FB7185' : chillDuration > 0 ? '#67E8F9' : heavy ? '#FBBF24' : '#F8FAFC',
        life: 0.65,
        scale: triggeredKillSpark ? 1.35 : heavy ? 1.15 : 0.95,
      });

      // Stamina Mode 0 HP KO!
      if (isStaminaMode && victim.staminaHp <= 0) {
        victim.falls += 1;
        victim.stocks = Math.max(0, victim.stocks - 1);
        if (attacker && attacker.slotId !== victim.slotId) {
          attacker.kos += 1;
          if (fastestKoSec === null) fastestKoSec = matchTimeElapsed;
        }
        spawnParticles(victim.x, victim.y - 30, 32, victim.primaryColor, 400, 'spark', 6);
        brawlAudio.playKOExplosion();
        if (victim.stocks <= 0) {
          victim.eliminated = true;
        } else {
          victim.respawnTimer = 0.95;
        }
        checkMatchEnd();
      }
    }

    function isOverSolidGround(worldX: number, worldY: number): boolean {
      for (const p of basePlatBounds) {
        if (p.passThrough) continue;
        if (
          worldX >= p.x - p.width / 2 + 12 &&
          worldX <= p.x + p.width / 2 - 12 &&
          worldY <= p.y + 40
        ) {
          return true;
        }
      }
      return false;
    }

    function getNearestSolidCenter(worldX: number): number {
      let bestX = 0;
      let bestDist = Infinity;
      for (const p of basePlatBounds) {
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
      grabTrigger: boolean;
      ultimateTrigger: boolean;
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
        grabTrigger: false,
        ultimateTrigger: false,
      };

      // Training Lab overrides!
      if (config.mode === 'training') {
        const mode = trainingBotModeRef.current;
        if (!isOverSolidGround(bot.x, bot.y)) {
          const nearest = getNearestSolidCenter(bot.x);
          if (bot.x < nearest - 8) out.right = true;
          else if (bot.x > nearest + 8) out.left = true;
          if (bot.y > 40 && bot.jumpsUsed < bot.def.maxJumps) out.jumpTrigger = true;
          else if (bot.y > 95 && !bot.upSpecialUsed) {
            out.up = true;
            out.specialTrigger = true;
          }
          return out;
        }
        if (mode === 'stand') {
          if (Math.abs(bot.x - 160) > 40) {
            if (bot.x < 150) out.right = true;
            else if (bot.x > 170) out.left = true;
          }
          return out;
        }
        if (mode === 'jump') {
          if (bot.grounded && Math.random() < 0.08) out.jumpTrigger = true;
          return out;
        }
        if (mode === 'shield') {
          out.shieldHeld = true;
          return out;
        }
        // mode === 'attack' falls through to standard aggressive bot AI below!
      }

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
        bot.aiThinkTimer =
          bot.difficulty === 'rookie' ? 0.24 : bot.difficulty === 'brawler' ? 0.14 : 0.08;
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

      if (bot.ledgeGrabbed) {
        if (Math.random() < 0.72) out.jumpTrigger = true;
        else out.attackTrigger = true;
        return out;
      }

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
        } else if (
          Math.abs(bot.x - nearestDeckX) > 250 &&
          !bot.move &&
          bot.difficulty !== 'rookie' &&
          Math.random() < 0.06
        ) {
          out.specialTrigger = true;
        }
        return out;
      }

      // KOTH priority: contest hill if uncontested or score is behind
      if (config.mode === 'koth' && Math.abs(bot.x - kothZone.x) > kothZone.w * 0.45 && Math.random() < 0.55) {
        if (bot.x < kothZone.x - 16) out.right = true;
        else if (bot.x > kothZone.x + 16) out.left = true;
        if (kothZone.y < bot.y - 50 && bot.grounded && Math.random() < 0.14) {
          out.jumpTrigger = true;
        }
      }

      const target = fighters.find(
        (f) => f.slotId === bot.aiTargetId && !f.eliminated && f.respawnTimer <= 0
      );
      if (!target) {
        if (bot.x < -60) out.right = true;
        else if (bot.x > 60) out.left = true;
        return out;
      }

      const dx = target.x - bot.x;
      const dy = target.y - bot.y;
      const dist = Math.hypot(dx, dy);

      // Fire Ultimate when ready!
      if (
        bot.ultimateCharge >= 100 &&
        !bot.move &&
        dist < 220 &&
        bot.difficulty !== 'rookie' &&
        Math.random() < 0.14 * diffMult
      ) {
        bot.facing = dx >= 0 ? 1 : -1;
        out.ultimateTrigger = true;
        return out;
      }

      // Chase nearby Stage Items
      if (items.length > 0 && Math.random() < 0.35 * diffMult) {
        const nearestItem = items[0];
        if (Math.hypot(nearestItem.x - bot.x, nearestItem.y - bot.y) < 160) {
          if (nearestItem.x > bot.x + 12) out.right = true;
          else if (nearestItem.x < bot.x - 12) out.left = true;
          if (nearestItem.y < bot.y - 50 && bot.grounded) out.jumpTrigger = true;
          return out;
        }
      }

      const targetOffStage = !isOverSolidGround(target.x, target.y);
      if (targetOffStage && Math.random() > diffMult * 0.45) {
        if (bot.x < nearestDeckX - 80) out.right = true;
        else if (bot.x > nearestDeckX + 80) out.left = true;
        if (dist < 260 && Math.random() < 0.04 * diffMult) {
          if (dx > 0) out.right = true;
          else out.left = true;
          out.specialTrigger = true;
        }
        return out;
      }

      const threatNearby =
        (target.move && target.move.elapsed < target.move.activeEnd && dist < 115) ||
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

      if (Math.abs(dx) > 64) {
        if (dx > 0) out.right = true;
        else out.left = true;
      } else {
        bot.facing = dx >= 0 ? 1 : -1;
      }

      if (dy < -75 && bot.grounded && Math.random() < 0.16 * (0.5 + diffMult)) {
        out.jumpTrigger = true;
      } else if (
        dy < -45 &&
        !bot.grounded &&
        bot.vy > 40 &&
        bot.jumpsUsed < bot.def.maxJumps &&
        Math.random() < 0.25
      ) {
        out.jumpTrigger = true;
      } else if (dy > 85 && bot.grounded && bot.standingPlatId) {
        const curPlat = getAllPlatforms().find((p) => p.id === bot.standingPlatId);
        if (curPlat?.passThrough && Math.random() < 0.22) {
          out.down = true;
        }
      }

      if (!bot.move) {
        if (bot.grabbedTargetSlotId) {
          if (Math.random() < 0.35) out.up = true;
          else if (bot.x < 0) out.left = true;
          else out.right = true;
          out.attackTrigger = true;
          return out;
        }
        if (dist < 76 && target.shieldActive && Math.random() < 0.28 * diffMult) {
          out.grabTrigger = true;
        } else if (dist < 92 && Math.random() < 0.09 + diffMult * 0.16) {
          if (dy < -40) out.up = true;
          else if (dy > 35 && !bot.grounded) out.down = true;

          if (target.damagePercent >= 82 && bot.grounded && Math.random() < diffMult * 0.55) {
            out.smashTrigger = true;
          } else if (Math.random() < 0.24 * diffMult) {
            out.specialTrigger = true;
          } else {
            out.attackTrigger = true;
          }
        } else if (
          dist > 140 &&
          dist < 440 &&
          Math.abs(dy) < 55 &&
          Math.random() < 0.02 + diffMult * 0.03
        ) {
          if (dx > 0) out.right = true;
          else out.left = true;
          if (Math.random() < 0.65) {
            out.left = false;
            out.right = false;
            bot.facing = dx >= 0 ? 1 : -1;
          }
          out.specialTrigger = true;
        }
      }

      return out;
    }

    function triggerSuddenDeath(tiedFighters: FighterRuntime[]) {
      suddenDeathTriggered = true;
      bannerText = 'SUDDEN DEATH · 300%';
      bannerColor = '#EF4444';
      bannerTimer = 2.6;
      brawlAudio.playHazardWarning();
      screenShake = 14;

      const tiedIds = new Set(tiedFighters.map((f) => f.slotId));
      fighters.forEach((f, idx) => {
        if (!tiedIds.has(f.slotId)) {
          f.eliminated = true;
          f.stocks = 0;
        } else {
          const sp = stage.spawnPoints[idx % stage.spawnPoints.length];
          f.eliminated = false;
          f.stocks = 1;
          f.damagePercent = 300;
          f.x = sp.x;
          f.y = sp.y - 30;
          f.vx = 0;
          f.vy = 0;
          f.respawnTimer = 0;
          f.invincibleTimer = 1.1;
          f.move = null;
          spawnParticles(f.x, f.y - 30, 14, '#EF4444', 240, 'spark', 4.5);
        }
      });
    }

    function finishMatch(sorted: FighterRuntime[]) {
      if (finished) return;
      finished = true;

      const standings: BrawlFighterSummary[] = sorted.map((f, idx) => ({
        slotId: f.slotId,
        label: f.label,
        fighterId: f.def.id,
        paletteId: f.paletteId,
        isHuman: f.isHuman,
        team: f.team,
        kos: f.kos,
        falls: f.falls,
        damageDealt: Math.round(f.damageDealt),
        remainingStocks: f.stocks,
        damagePercent: Math.round(f.damagePercent),
        placement: idx + 1,
        kothScore: config.mode === 'koth' ? Math.round(f.kothScore) : undefined,
        staminaHp: isStaminaMode ? Math.round(f.staminaHp) : undefined,
      }));

      const human = fighters.find((f) => f.isHuman);
      const top = sorted[0];
      let winnerTeam: 1 | 2 | null = null;
      let humanWon = false;

      if (config.mode === 'team2v2') {
        const t1Stocks = fighters
          .filter((f) => f.team === 1)
          .reduce((s, f) => s + f.stocks, 0);
        const t2Stocks = fighters
          .filter((f) => f.team === 2)
          .reduce((s, f) => s + f.stocks, 0);
        winnerTeam =
          t1Stocks !== t2Stocks ? (t1Stocks > t2Stocks ? 1 : 2) : top ? top.team : 1;
        humanWon = Boolean(human && winnerTeam === human.team);
      } else if (isSurvivalMode) {
        humanWon = survivalWave >= 2;
      } else {
        humanWon = Boolean(human && top && top.slotId === human.slotId);
      }

      const dmgLeader = [...fighters].sort((a, b) => b.damageDealt - a.damageDealt)[0];
      const highlights: BrawlMatchHighlights = {
        topDamageLabel: dmgLeader ? dmgLeader.label : 'You',
        topDamageValue: dmgLeader ? Math.round(dmgLeader.damageDealt) : 0,
        maxLaunchSpeed,
        fastestKoSec: fastestKoSec !== null ? Math.round(fastestKoSec * 10) / 10 : null,
        ultimatesLanded,
        itemsUsed,
        suddenDeathTriggered,
      };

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
        arcadeStageIndex: config.arcadeStageIndex,
        survivalWaveReached: isSurvivalMode ? survivalWave : undefined,
        highlights,
        standings,
      });
    }

    function beginGameFinish(sorted: FighterRuntime[]) {
      if (finished || pendingFinishSorted) return;
      pendingFinishSorted = sorted;
      gameFinishTimer = 0.92;
      bannerText = 'GAME!';
      bannerColor = '#34D399';
      bannerTimer = 1.25;
      screenShake = Math.max(screenShake, 16);
      cameraZoomPunch = 0.09;
      crowdHypeTimer = 2.4;
      brawlAudio.playGameFinishHorn();
      brawlAudio.playCrowdCheer();
    }

    function spawnSurvivalWave(waveNum: number) {
      const roster = Object.keys(BRAWL_FIGHTERS_BY_ID) as BrawlMatchConfig['slots'][number]['fighterId'][];
      const isBossWave = waveNum % 3 === 0;
      const botCount = isBossWave ? 1 : waveNum >= 4 ? 2 : 1;
      const diff: BrawlBotDifficulty =
        waveNum >= 6 ? 'ace' : waveNum >= 3 ? 'veteran' : waveNum >= 2 ? 'brawler' : 'rookie';

      // Remove old eliminated bots to keep standings tidy while preserving wave spawn
      for (let i = fighters.length - 1; i >= 0; i--) {
        if (!fighters[i].isHuman && fighters[i].eliminated) {
          fighters.splice(i, 1);
        }
      }

      for (let b = 0; b < botCount; b++) {
        const fId = roster[(waveNum * 3 + b * 2) % roster.length];
        const slot: BrawlMatchConfig['slots'][number] = {
          id: `wave_${waveNum}_${b + 1}`,
          isHuman: false,
          team: 2,
          fighterId: isBossWave ? 'titan' : fId,
          difficulty: diff,
          label: isBossWave ? `W${waveNum} BOSS` : `Wave ${waveNum} Bot`,
          isBoss: isBossWave,
          scale: isBossWave ? 1.38 : 1,
          overrideStocks: 1,
        };
        const spawned = createFighterRuntime(slot, b + 1);
        spawned.y = -150;
        spawned.invincibleTimer = 1.2;
        fighters.push(spawned);
        spawnParticles(spawned.x, spawned.y, 16, spawned.primaryColor, 220, 'spark', 5);
      }
    }

    function checkMatchEnd() {
      if (finished || pendingFinishSorted || config.mode === 'training') return;

      // Survival Wave mode: clear enemies to spawn escalating waves!
      if (isSurvivalMode) {
        const human = fighters.find((f) => f.isHuman);
        if (!human || human.eliminated) {
          const sorted = [...fighters].sort((a, b) => {
            if (a.isHuman !== b.isHuman) return a.isHuman ? -1 : 1;
            return b.kos - a.kos;
          });
          beginGameFinish(sorted);
          return;
        }
        const aliveBots = fighters.filter((f) => !f.isHuman && !f.eliminated);
        if (aliveBots.length === 0) {
          survivalWave += 1;
          human.damagePercent = Math.max(0, human.damagePercent - 25);
          brawlAudio.playWaveClear();
          bannerText = survivalWave % 3 === 0 ? `BOSS WAVE ${survivalWave}!` : `WAVE ${survivalWave}!`;
          bannerColor = survivalWave % 3 === 0 ? '#F43F5E' : '#34D399';
          bannerTimer = 1.85;
          spawnSurvivalWave(survivalWave);
        }
        return;
      }

      // King of the Hill win check
      if (config.mode === 'koth') {
        const kothWinner = fighters.find((f) => f.kothScore >= 100);
        const timeUp = config.timeLimitSec > 0 && matchTimeElapsed >= config.timeLimitSec;
        if (kothWinner || timeUp) {
          const sorted = [...fighters].sort((a, b) => {
            if (Math.round(b.kothScore) !== Math.round(a.kothScore)) {
              return b.kothScore - a.kothScore;
            }
            return b.kos - a.kos;
          });
          beginGameFinish(sorted);
        }
        return;
      }

      const aliveFighters = fighters.filter((f) => !f.eliminated);
      let shouldFinish = false;

      if (config.mode === 'team2v2') {
        const team1Alive = aliveFighters.some((f) => f.team === 1);
        const team2Alive = aliveFighters.some((f) => f.team === 2);
        if (!team1Alive || !team2Alive) shouldFinish = true;
      } else {
        if (aliveFighters.length <= 1) shouldFinish = true;
      }

      const timeUp =
        !suddenDeathTriggered && config.timeLimitSec > 0 && matchTimeElapsed >= config.timeLimitSec;

      if (timeUp && !shouldFinish) {
        // Check for Sudden Death tie!
        const maxStocks = Math.max(...aliveFighters.map((f) => f.stocks));
        const topStockGroup = aliveFighters.filter((f) => f.stocks === maxStocks);
        const maxKos = Math.max(...topStockGroup.map((f) => f.kos));
        const tiedTop = topStockGroup.filter((f) => f.kos === maxKos);
        if (tiedTop.length > 1 && config.mode !== 'team2v2') {
          triggerSuddenDeath(tiedTop);
          return;
        }
        shouldFinish = true;
      }

      if (!shouldFinish) return;

      const sorted = [...fighters].sort((a, b) => {
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        if (b.stocks !== a.stocks) return b.stocks - a.stocks;
        if (b.kos !== a.kos) return b.kos - a.kos;
        return a.damagePercent - b.damagePercent;
      });
      beginGameFinish(sorted);
    }

    function stepSimulation(dt: number) {
      // Handle Training Lab Reset Signal
      if (trainingResetSignalRef.current !== lastHandledResetTick) {
        lastHandledResetTick = trainingResetSignalRef.current;
        fighters.forEach((f, idx) => {
          const sp = stage.spawnPoints[idx % stage.spawnPoints.length];
          f.damagePercent = 0;
          f.chilledTimer = 0;
          f.speedBuffTimer = 0;
          f.shieldHealth = 100;
          f.shieldStunTimer = 0;
          f.hitStunTimer = 0;
          f.move = null;
          f.ultimateCharge = 100;
          f.x = sp.x;
          f.y = sp.y;
          f.vx = 0;
          f.vy = 0;
          spawnParticles(f.x, f.y - 30, 12, '#34D399', 180, 'spark', 4);
        });
        projectiles.length = 0;
        floorTraps.length = 0;
      }

      // Decay temporary ice platforms
      for (let i = tempIcePlats.length - 1; i >= 0; i--) {
        tempIcePlats[i].life -= dt;
        if (tempIcePlats[i].life <= 0) tempIcePlats.splice(i, 1);
      }

      const allPlats = getAllPlatforms();

      // Update animated platforms
      for (let i = 0; i < stage.platforms.length; i++) {
        const def = stage.platforms[i];
        const b = basePlatBounds[i];
        b.prevX = b.x;
        b.prevY = b.y;
        if (def.moveAxis && def.moveRange && def.moveSpeed) {
          const offset =
            Math.sin(matchTimeElapsed * def.moveSpeed + (def.movePhase ?? 0)) * def.moveRange;
          if (def.moveAxis === 'x') b.x = def.x + offset;
          else b.y = def.y + offset;
        }
      }

      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
      if (crowdHypeTimer > 0) crowdHypeTimer = Math.max(0, crowdHypeTimer - dt);
      if (parryFlashTimer > 0) parryFlashTimer = Math.max(0, parryFlashTimer - dt);
      if (cameraZoomPunch > 0) cameraZoomPunch = Math.max(0, cameraZoomPunch - dt * 0.35);
      if (killSpark) {
        killSpark.timer -= dt;
        if (killSpark.timer <= 0) killSpark = null;
      }

      // Dramatic "GAME!" Slow-Motion Finisher State
      if (pendingFinishSorted) {
        gameFinishTimer -= dt;
        const slowDt = dt * 0.22;
        if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 22);
        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.life -= slowDt;
          pt.x += pt.vx * slowDt;
          pt.y += pt.vy * slowDt;
          if (pt.kind === 'spark') pt.vy += 320 * slowDt;
          if (pt.life <= 0) particles.splice(i, 1);
        }
        for (let i = blastBeams.length - 1; i >= 0; i--) {
          blastBeams[i].life -= slowDt;
          if (blastBeams[i].life <= 0) blastBeams.splice(i, 1);
        }
        for (let i = afterimages.length - 1; i >= 0; i--) {
          afterimages[i].life -= slowDt;
          if (afterimages[i].life <= 0) afterimages.splice(i, 1);
        }
        if (gameFinishTimer <= 0) {
          const finalSorted = pendingFinishSorted;
          pendingFinishSorted = null;
          finishMatch(finalSorted);
        }
        return;
      }

      // Global Cinematic Ultimate Cut-In Freeze!
      if (ultimateCutIn) {
        ultimateCutIn.timer -= dt;
        if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 18);
        if (ultimateCutIn.timer <= 0) {
          ultimateCutIn = null;
        }
        return;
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

      // Update Stage Atmospheric Motes (Clouds, Embers, Sakura Petals)
      for (const am of stageAtmos) {
        am.x += am.vx * dt;
        am.y += am.vy * dt;
        if (am.x > 760) am.x = -760;
        if (am.x < -760) am.x = 760;
        if (am.y < -40) am.y = 740;
        if (am.y > 760) am.y = -20;
      }

      // Snow motes on Glacier stage
      if (stage.id === 'glacier' && Math.random() < 0.45) {
        particles.push({
          x: (Math.random() - 0.5) * 950,
          y: -380,
          vx: (Math.random() - 0.5) * 35,
          vy: 75 + Math.random() * 40,
          size: 3,
          color: '#E0F2FE',
          life: 5.5,
          maxLife: 5.5,
          kind: 'snow',
        });
      }

      // Stage Hazards: Volcanic Forge Lava Geysers
      if (config.hazardsEnabled && stage.hazardKind === 'lava') {
        lavaTimer -= dt;
        if (lavaPhase === 'idle' && lavaTimer <= 0) {
          lavaPhase = 'warn';
          lavaTimer = 1.65;
          brawlAudio.playHazardWarning();
        } else if (lavaPhase === 'warn' && lavaTimer <= 0) {
          lavaPhase = 'erupt';
          lavaTimer = 1.85;
          screenShake = Math.max(screenShake, 8);
          brawlAudio.playKOExplosion();
        } else if (lavaPhase === 'erupt') {
          const geyserXs = [-295, 295];
          for (const gx of geyserXs) {
            if (Math.random() < 0.7) {
              particles.push({
                x: gx + (Math.random() - 0.5) * 44,
                y: 135,
                vx: (Math.random() - 0.5) * 60,
                vy: -380 - Math.random() * 140,
                size: 5,
                color: Math.random() < 0.5 ? '#F97316' : '#FDE047',
                life: 0.45,
                maxLife: 0.45,
                kind: 'trail',
              });
            }
            for (const f of fighters) {
              if (f.eliminated || f.respawnTimer > 0 || f.invincibleTimer > 0) continue;
              if (Math.abs(f.x - gx) < 38 && f.y > -165 && f.y < 180) {
                applyAttackImpact(
                  null,
                  2,
                  'hazard_lava',
                  f,
                  gx,
                  12,
                  280,
                  9.5,
                  -82,
                  0.06,
                  true
                );
                f.invincibleTimer = Math.max(f.invincibleTimer, 0.5);
              }
            }
          }
          if (lavaTimer <= 0) {
            lavaPhase = 'idle';
            lavaTimer = 8.5;
          }
        }
      }

      // Stage Hazards: Rooftop Dojo Destructible Walls respawn
      for (const wall of dojoWalls) {
        if (wall.hp <= 0) {
          wall.respawnTimer -= dt;
          if (wall.respawnTimer <= 0) {
            wall.hp = wall.maxHp;
            spawnParticles(wall.x, 55, 10, '#F472B6', 140, 'spark', 4);
          }
        }
      }

      // King of the Hill update
      if (config.mode === 'koth') {
        kothMoveTimer -= dt;
        if (kothMoveTimer <= 0) {
          kothMoveTimer = 14;
          kothIndex = (kothIndex + 1) % kothAnchors.length;
          kothZone = {
            x: kothAnchors[kothIndex].x,
            y: kothAnchors[kothIndex].y,
            w: 170,
            h: 96,
          };
          spawnParticles(kothZone.x, kothZone.y - 40, 14, '#FDE047', 170, 'spark', 4.5);
        }

        const occupants = fighters.filter(
          (f) =>
            !f.eliminated &&
            f.respawnTimer <= 0 &&
            Math.abs(f.x - kothZone.x) <= kothZone.w * 0.5 &&
            f.y <= kothZone.y + 18 &&
            f.y >= kothZone.y - kothZone.h
        );
        if (occupants.length === 1) {
          occupants[0].kothScore = Math.min(100, occupants[0].kothScore + dt * 9.5);
        }
      }

      // Stage Items Spawning & Collision (+ Home-Run Bat, Boomerang, Star, Assist Capsule)
      if (config.itemsEnabled) {
        itemSpawnTimer -= dt;
        if (itemSpawnTimer <= 0 && items.length < 3) {
          itemSpawnTimer = 5.8 + Math.random() * 3.2;
          const pool: StageItemRuntime['kind'][] = [
            'heal',
            'bomb',
            'warp',
            'boots',
            'brawlOrb',
            'bat',
            'boomerang',
            'star',
            'assist',
          ];
          const kind = pool[Math.floor(Math.random() * pool.length)];
          items.push({
            id: `itm_${Math.random().toString(36).slice(2, 7)}`,
            kind,
            x: (Math.random() - 0.5) * 440,
            y: -260,
            vy: 0,
            grounded: false,
            life: 14,
            bobPhase: Math.random() * Math.PI * 2,
          });
        }

        for (let i = items.length - 1; i >= 0; i--) {
          const itm = items[i];
          itm.life -= dt;
          itm.bobPhase += dt * 4;
          if (!itm.grounded) {
            const prevY = itm.y;
            itm.vy = Math.min(620, itm.vy + 900 * dt);
            itm.y += itm.vy * dt;
            for (const p of allPlats) {
              if (
                itm.x >= p.x - p.width / 2 &&
                itm.x <= p.x + p.width / 2 &&
                prevY <= p.y + 6 &&
                itm.y >= p.y
              ) {
                itm.y = p.y;
                itm.vy = 0;
                itm.grounded = true;
                break;
              }
            }
          }

          let consumed = false;
          for (const f of fighters) {
            if (f.eliminated || f.respawnTimer > 0) continue;
            if (Math.hypot(f.x - itm.x, f.y - 26 * f.scale - (itm.y - 16)) < 36) {
              consumed = true;
              itemsUsed += 1;
              brawlAudio.playItemPickup();
              if (itm.kind === 'heal') {
                f.damagePercent = Math.max(0, f.damagePercent - 22);
                if (isStaminaMode) {
                  f.staminaHp = Math.min(f.staminaMaxHp, f.staminaHp + 28);
                }
                popups.push({
                  x: f.x,
                  y: f.y - 70,
                  vy: -45,
                  text: isStaminaMode ? 'HEAL +28 HP' : 'HEAL -22%',
                  color: '#34D399',
                  life: 0.85,
                  scale: 1.0,
                });
                spawnParticles(itm.x, itm.y - 14, 10, '#34D399', 160, 'spark', 4);
              } else if (itm.kind === 'boots') {
                f.speedBuffTimer = 8.0;
                popups.push({
                  x: f.x,
                  y: f.y - 70,
                  vy: -45,
                  text: 'SPEED UP!',
                  color: '#FBBF24',
                  life: 0.85,
                  scale: 1.0,
                });
                spawnParticles(itm.x, itm.y - 14, 10, '#FBBF24', 160, 'spark', 4);
              } else if (itm.kind === 'brawlOrb') {
                f.ultimateCharge = Math.min(100, f.ultimateCharge + 45);
                popups.push({
                  x: f.x,
                  y: f.y - 70,
                  vy: -45,
                  text: '+45% ULT!',
                  color: '#E879F9',
                  life: 0.85,
                  scale: 1.05,
                });
                spawnParticles(itm.x, itm.y - 14, 14, '#E879F9', 200, 'spark', 4.5);
              } else if (itm.kind === 'warp') {
                f.vy = -820;
                f.vx = f.facing * 240;
                f.invincibleTimer = Math.max(f.invincibleTimer, 0.6);
                f.warpDiveTimer = 0.65;
                popups.push({
                  x: f.x,
                  y: f.y - 70,
                  vy: -45,
                  text: 'WARP STAR!',
                  color: '#38BDF8',
                  life: 0.85,
                  scale: 1.05,
                });
                spawnParticles(itm.x, itm.y - 14, 16, '#38BDF8', 240, 'spark', 4.5);
              } else if (itm.kind === 'bat') {
                f.batReadyTimer = 8.5;
                popups.push({
                  x: f.x,
                  y: f.y - 70,
                  vy: -45,
                  text: 'HOME-RUN BAT!',
                  color: '#FDE047',
                  life: 0.95,
                  scale: 1.1,
                });
                spawnParticles(itm.x, itm.y - 14, 14, '#FDE047', 220, 'spark', 4.5);
              } else if (itm.kind === 'star') {
                f.starTimer = 4.6;
                popups.push({
                  x: f.x,
                  y: f.y - 70,
                  vy: -45,
                  text: 'STAR POWER!',
                  color: '#FACC15',
                  life: 0.95,
                  scale: 1.12,
                });
                spawnParticles(itm.x, itm.y - 14, 18, '#FACC15', 250, 'spark', 5);
              } else if (itm.kind === 'boomerang') {
                projectiles.push({
                  id: `boom_${Math.random().toString(36).slice(2, 7)}`,
                  ownerSlotId: f.slotId,
                  team: f.team,
                  x: f.x + f.facing * 28,
                  y: f.y - 34,
                  vx: f.facing * 620,
                  vy: 0,
                  startX: f.x,
                  returning: false,
                  radius: 17,
                  damage: 11,
                  baseKb: 250,
                  kbGrowth: 9.5,
                  color: '#06B6D4',
                  accentColor: '#FEF08A',
                  life: 2.1,
                  piercing: true,
                  hitIds: new Set(),
                  kind: 'boomerang',
                });
                brawlAudio.playProjectile();
                popups.push({
                  x: f.x,
                  y: f.y - 70,
                  vy: -45,
                  text: 'BOOMERANG!',
                  color: '#22D3EE',
                  life: 0.85,
                  scale: 1.0,
                });
              } else if (itm.kind === 'assist') {
                assistGuardians.push({
                  id: `ast_${Math.random().toString(36).slice(2, 7)}`,
                  ownerSlotId: f.slotId,
                  team: f.team,
                  x: f.x,
                  y: f.y - 110,
                  vx: f.facing * 120,
                  vy: 0,
                  color: f.primaryColor,
                  accentColor: '#FDE047',
                  life: 5.2,
                  fireTimer: 0.35,
                });
                popups.push({
                  x: f.x,
                  y: f.y - 70,
                  vy: -45,
                  text: 'ASSIST ALLY!',
                  color: '#A78BFA',
                  life: 0.95,
                  scale: 1.05,
                });
                spawnParticles(itm.x, itm.y - 14, 16, '#A78BFA', 220, 'spark', 5);
              } else if (itm.kind === 'bomb') {
                projectiles.push({
                  id: `bomb_${Math.random().toString(36).slice(2, 7)}`,
                  ownerSlotId: f.slotId,
                  team: f.team,
                  x: f.x + f.facing * 26,
                  y: f.y - 30,
                  vx: f.facing * 450,
                  vy: -240,
                  radius: 20,
                  damage: 20,
                  baseKb: 360,
                  kbGrowth: 13.0,
                  color: '#EF4444',
                  accentColor: '#FDE047',
                  life: 2.0,
                  kind: 'bomb',
                });
                popups.push({
                  x: f.x,
                  y: f.y - 70,
                  vy: -45,
                  text: 'BOMB THROW!',
                  color: '#F87171',
                  life: 0.75,
                  scale: 0.95,
                });
              }
              break;
            }
          }

          if (consumed || itm.life <= 0 || itm.y > stage.blastZone.bottom) {
            items.splice(i, 1);
          }
        }
      }

      // Assist Guardians update
      for (let i = assistGuardians.length - 1; i >= 0; i--) {
        const ag = assistGuardians[i];
        ag.life -= dt;
        ag.fireTimer -= dt;
        const target = fighters
          .filter(
            (f) =>
              f.slotId !== ag.ownerSlotId &&
              !f.eliminated &&
              f.respawnTimer <= 0 &&
              (config.mode !== 'team2v2' || f.team !== ag.team)
          )
          .sort((a, b) => Math.hypot(a.x - ag.x, a.y - ag.y) - Math.hypot(b.x - ag.x, b.y - ag.y))[0];

        if (target) {
          const tx = target.x + (ag.x < target.x ? -130 : 130);
          const ty = target.y - 95;
          ag.vx += (tx - ag.x) * 4 * dt;
          ag.vy += (ty - ag.y) * 4 * dt;
          ag.vx *= Math.pow(0.25, dt);
          ag.vy *= Math.pow(0.25, dt);
          if (ag.fireTimer <= 0) {
            ag.fireTimer = 0.78;
            const ang = Math.atan2(target.y - 32 - ag.y, target.x - ag.x);
            projectiles.push({
              id: `astp_${Math.random().toString(36).slice(2, 7)}`,
              ownerSlotId: ag.ownerSlotId,
              team: ag.team,
              x: ag.x,
              y: ag.y,
              vx: Math.cos(ang) * 600,
              vy: Math.sin(ang) * 600,
              radius: 12,
              damage: 7.5,
              baseKb: 210,
              kbGrowth: 7.5,
              color: ag.color,
              accentColor: ag.accentColor,
              life: 1.25,
              kind: 'spark',
            });
            brawlAudio.playProjectile();
          }
        }
        ag.x += ag.vx * dt;
        ag.y += ag.vy * dt;
        if (ag.life <= 0) {
          spawnParticles(ag.x, ag.y, 10, ag.accentColor, 160, 'spark', 4);
          assistGuardians.splice(i, 1);
        }
      }

      // Floor Traps (Bramble Down-Special)
      for (let i = floorTraps.length - 1; i >= 0; i--) {
        const tr = floorTraps[i];
        tr.life -= dt;
        let triggered = false;
        for (const f of fighters) {
          if (f.slotId === tr.ownerSlotId || f.eliminated || f.respawnTimer > 0) continue;
          if (config.mode === 'team2v2' && f.team === tr.team) continue;
          if (Math.hypot(f.x - tr.x, f.y - tr.y) < 34) {
            const owner = fighters.find((o) => o.slotId === tr.ownerSlotId) ?? null;
            applyAttackImpact(
              owner,
              tr.team,
              tr.ownerSlotId,
              f,
              tr.x,
              11,
              255,
              9.0,
              -80,
              0.06,
              true
            );
            triggered = true;
            break;
          }
        }
        if (triggered || tr.life <= 0) {
          if (triggered) spawnParticles(tr.x, tr.y - 10, 12, '#84CC16', 200, 'spark', 4);
          floorTraps.splice(i, 1);
        }
      }

      // Consume human buffered inputs
      const tIn = touchInputRef.current;
      const hLeft = keysDown.has('KeyA') || keysDown.has('ArrowLeft') || tIn.left;
      const hRight = keysDown.has('KeyD') || keysDown.has('ArrowRight') || tIn.right;
      const hUp = keysDown.has('KeyW') || keysDown.has('ArrowUp') || tIn.up;
      const hDown = keysDown.has('KeyS') || keysDown.has('ArrowDown') || tIn.down;
      const hDashHeld = tIn.dashHeld;
      const hShieldHeld =
        keysDown.has('KeyL') ||
        keysDown.has('KeyC') ||
        keysDown.has('ShiftLeft') ||
        keysDown.has('ShiftRight') ||
        tIn.shieldHeld;
      const hSmashHeld =
        keysDown.has('KeyU') ||
        keysDown.has('KeyE') ||
        keysDown.has('KeyV') ||
        tIn.smashHeld;
      const hJump = kbInput.jumpQueued || tIn.jumpQueued;
      const hAttack = kbInput.attackQueued || tIn.attackQueued;
      const hSmash = kbInput.smashQueued || tIn.smashQueued;
      const hSpecial = kbInput.specialQueued || tIn.specialQueued;
      const hDodge = kbInput.dodgeQueued || tIn.dodgeQueued;
      const hGrab = kbInput.grabQueued || tIn.grabQueued;
      const hTaunt = kbInput.tauntQueued || tIn.tauntQueued;
      const hOneTapRec = tIn.oneTapRecoveryQueued;
      const hUltimate = kbInput.ultimateQueued || tIn.ultimateQueued;
      const hAttackSwipeDir = tIn.attackSwipeDir;
      const hSmashSwipeDir = tIn.smashSwipeDir;

      kbInput.jumpQueued = false;
      kbInput.attackQueued = false;
      kbInput.smashQueued = false;
      kbInput.specialQueued = false;
      kbInput.dodgeQueued = false;
      kbInput.grabQueued = false;
      kbInput.tauntQueued = false;
      kbInput.ultimateQueued = false;
      tIn.jumpQueued = false;
      tIn.attackQueued = false;
      tIn.smashQueued = false;
      tIn.specialQueued = false;
      tIn.dodgeQueued = false;
      tIn.grabQueued = false;
      tIn.tauntQueued = false;
      tIn.oneTapRecoveryQueued = false;
      tIn.ultimateQueued = false;
      tIn.attackSwipeDir = null;
      tIn.smashSwipeDir = null;

      // Update fighters
      for (const f of fighters) {
        if (f.eliminated) continue;

        if (f.respawnTimer > 0) {
          f.respawnTimer -= dt;
          if (f.respawnTimer <= 0) {
            f.x = (Math.random() - 0.5) * 90;
            f.y = -175;
            f.vx = 0;
            f.vy = 0;
            f.damagePercent = mutators.suddenDeathStart && !isStaminaMode ? 150 : 0;
            f.staminaHp = f.staminaMaxHp;
            f.hitStunTimer = 0;
            f.hitStopTimer = 0;
            f.move = null;
            f.jumpsUsed = 0;
            f.upSpecialUsed = false;
            f.invincibleTimer = 2.0;
            f.shieldHealth = 100;
            f.chilledTimer = 0;
            f.batReadyTimer = 0;
            f.starTimer = 0;
            f.grabbedBySlotId = null;
            f.grabbedTargetSlotId = null;
            spawnParticles(f.x, f.y - 30, 14, f.primaryColor, 200, 'spark', 4.5);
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
        if (f.shieldParryTimer > 0) f.shieldParryTimer = Math.max(0, f.shieldParryTimer - dt);
        if (f.dodgeTimer > 0) f.dodgeTimer = Math.max(0, f.dodgeTimer - dt);
        if (f.dodgeCooldown > 0) f.dodgeCooldown = Math.max(0, f.dodgeCooldown - dt);
        if (f.dropThroughTimer > 0) f.dropThroughTimer = Math.max(0, f.dropThroughTimer - dt);
        if (f.ledgeLockTimer > 0) f.ledgeLockTimer = Math.max(0, f.ledgeLockTimer - dt);
        if (f.chilledTimer > 0) f.chilledTimer = Math.max(0, f.chilledTimer - dt);
        if (f.speedBuffTimer > 0) f.speedBuffTimer = Math.max(0, f.speedBuffTimer - dt);
        if (f.batReadyTimer > 0) f.batReadyTimer = Math.max(0, f.batReadyTimer - dt);
        if (f.starTimer > 0) {
          f.starTimer = Math.max(0, f.starTimer - dt);
          if (Math.random() < 0.65) {
            spawnParticles(f.x, f.y - 30, 1, '#FDE047', 110, 'spark', 4);
          }
          for (const target of fighters) {
            if (target.slotId === f.slotId || target.eliminated || target.respawnTimer > 0) continue;
            if (config.mode === 'team2v2' && target.team === f.team) continue;
            if (Math.hypot(target.x - f.x, target.y - f.y) < 42 * f.scale) {
              applyAttackImpact(f, f.team, f.slotId, target, f.x, 10, 270, 9.5, -36, 0.05, true);
              target.invincibleTimer = Math.max(target.invincibleTimer, 0.45);
            }
          }
        }
        if (f.tauntTimer > 0) f.tauntTimer = Math.max(0, f.tauntTimer - dt);
        if (f.tauntCooldown > 0) f.tauntCooldown = Math.max(0, f.tauntCooldown - dt);
        if (f.comboTimer > 0) {
          f.comboTimer = Math.max(0, f.comboTimer - dt);
          if (f.comboTimer <= 0) f.comboCount = 0;
        }
        if (f.afterimageTimer > 0) f.afterimageTimer = Math.max(0, f.afterimageTimer - dt);

        // If currently grabbed by another fighter, stay pinned in front of them
        if (f.grabbedBySlotId) {
          const grabber = fighters.find(
            (g) => g.slotId === f.grabbedBySlotId && !g.eliminated && g.grabbedTargetSlotId === f.slotId
          );
          if (!grabber) {
            f.grabbedBySlotId = null;
          } else {
            f.x = grabber.x + grabber.facing * 28 * grabber.scale;
            f.y = grabber.y;
            f.vx = 0;
            f.vy = 0;
            continue;
          }
        }

        // Pixel Ghost Afterimages on fast specials, dodges, ultimates & high-speed knockback
        const shouldTrail =
          f.dodgeTimer > 0 ||
          f.speedBuffTimer > 0 ||
          f.starTimer > 0 ||
          mutators.turboSpeed ||
          (f.move && (f.move.kind === 'sideSpecial' || f.move.kind === 'upSpecial' || f.move.kind === 'ultimate')) ||
          (f.hitStunTimer > 0 && Math.hypot(f.vx, f.vy) > 420);
        if (shouldTrail && f.afterimageTimer <= 0) {
          f.afterimageTimer = 0.045;
          afterimages.push({
            x: f.x,
            y: f.y,
            facing: f.facing,
            scale: f.scale,
            width: f.def.width,
            height: f.def.height,
            color: f.primaryColor,
            accentColor: f.accentColor,
            life: 0.22,
            maxLife: 0.22,
          });
        }
        if (f.warpDiveTimer > 0) {
          f.warpDiveTimer = Math.max(0, f.warpDiveTimer - dt);
          for (const target of fighters) {
            if (target.slotId === f.slotId || target.eliminated || target.respawnTimer > 0) continue;
            if (Math.hypot(target.x - f.x, target.y - f.y) < 52) {
              applyAttackImpact(
                f,
                f.team,
                f.slotId,
                target,
                f.x,
                16,
                320,
                11,
                -45,
                0.08,
                true
              );
              f.warpDiveTimer = 0;
              break;
            }
          }
        }

        // High-launch speed lines juice!
        if (f.hitStunTimer > 0 && f.damagePercent >= 105 && Math.hypot(f.vx, f.vy) > 400) {
          if (Math.random() < 0.75) {
            particles.push({
              x: f.x + (Math.random() - 0.5) * 20,
              y: f.y - 28 + (Math.random() - 0.5) * 20,
              vx: -f.vx * 0.15,
              vy: -f.vy * 0.15,
              size: 4.5,
              color: f.damagePercent >= 145 ? '#FB7185' : '#FDE047',
              life: 0.22,
              maxLife: 0.22,
              kind: 'trail',
            });
          }
        }

        let inLeft = false;
        let inRight = false;
        let inUp = false;
        let inDown = false;
        let inDash = false;
        let inShield = false;
        let inSmashHeld = false;
        let trigJump = false;
        let trigAttack = false;
        let trigSmash = false;
        let trigSpecial = false;
        let trigDodge = false;
        let trigGrab = false;
        let trigTaunt = false;
        let trigRec = false;
        let trigUltimate = false;
        let atkDirOverride: 'left' | 'right' | 'up' | 'down' | null = null;
        let smhDirOverride: 'left' | 'right' | 'up' | 'down' | null = null;

        if (f.isHuman) {
          inLeft = hLeft;
          inRight = hRight;
          inUp = hUp;
          inDown = hDown;
          inDash = hDashHeld;
          inShield = hShieldHeld;
          inSmashHeld = hSmashHeld;
          trigJump = hJump || (tapJumpRef.current && inUp && !f.prevHumanUp && !f.grounded);
          trigAttack = hAttack;
          trigSmash = hSmash;
          trigSpecial = hSpecial;
          trigDodge = hDodge;
          trigGrab = hGrab;
          trigTaunt = hTaunt;
          trigRec = hOneTapRec;
          trigUltimate = hUltimate;
          atkDirOverride = hAttackSwipeDir;
          smhDirOverride = hSmashSwipeDir;
          if (inDown && !f.prevHumanDown && f.grounded && f.standingPlatId) {
            const sp = allPlats.find((p) => p.id === f.standingPlatId);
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
          trigGrab = ai.grabTrigger;
          trigUltimate = ai.ultimateTrigger;
          if (inDown && !f.aiPrevDown && f.grounded && f.standingPlatId) {
            const sp = allPlats.find((p) => p.id === f.standingPlatId);
            if (sp?.passThrough) {
              f.dropThroughTimer = 0.24;
              f.grounded = false;
              f.standingPlatId = null;
              f.y += 4;
            }
          }
          f.aiPrevDown = inDown;
        }

        // Handle active Grab hold -> 4-Way Throw!
        if (f.grabbedTargetSlotId) {
          f.grabHoldTimer -= dt;
          f.vx *= Math.pow(0.05, dt * 8);
          const victim = fighters.find((v) => v.slotId === f.grabbedTargetSlotId);
          if (!victim || victim.eliminated) {
            f.grabbedTargetSlotId = null;
          } else {
            const wantThrow =
              f.grabHoldTimer <= 0 ||
              trigAttack ||
              trigSmash ||
              trigGrab ||
              inUp ||
              inDown ||
              inLeft ||
              inRight;
            if (wantThrow && f.grabHoldTimer < 0.44) {
              let throwAng = -26;
              let throwKb = 285;
              let throwGrowth = 10.2;
              let throwName = 'F-THROW!';
              if (inUp) {
                throwAng = -84;
                throwKb = 270;
                throwGrowth = 9.5;
                throwName = 'UP THROW!';
              } else if (inDown) {
                throwAng = -68;
                throwKb = 235;
                throwGrowth = 7.4;
                throwName = 'DOWN THROW!';
              } else if ((inLeft && f.facing === 1) || (inRight && f.facing === -1)) {
                f.facing = f.facing === 1 ? -1 : 1;
                throwKb = 310;
                throwGrowth = 11.4;
                throwName = 'BACK THROW!';
              }
              victim.grabbedBySlotId = null;
              f.grabbedTargetSlotId = null;
              popups.push({
                x: f.x,
                y: f.y - 78 * f.scale,
                vy: -42,
                text: throwName,
                color: '#FBBF24',
                life: 0.72,
                scale: 1.0,
              });
              applyAttackImpact(
                f,
                f.team,
                f.slotId,
                victim,
                f.x - f.facing * 20,
                9 * f.def.damageMult,
                throwKb * f.def.knockbackMult,
                throwGrowth * f.def.knockbackMult,
                throwAng,
                0.075,
                true
              );
            }
            continue;
          }
        }

        if (f.ledgeGrabbed) {
          f.vx = 0;
          f.vy = 0;
          f.x = f.ledgeGrabbed.edgeX + (f.ledgeGrabbed.side === 'left' ? -18 : 18);
          f.y = f.ledgeGrabbed.edgeY + 34;
          f.facing = f.ledgeGrabbed.side === 'left' ? 1 : -1;

          if (inDown) {
            f.ledgeGrabbed = null;
            f.ledgeLockTimer = 0.45;
          } else if (trigJump || inUp || trigAttack || trigSpecial || trigRec) {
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

        // Shielding + Parry Frame Window
        const wasShielding = f.shieldActive;
        if (canAct && f.grounded && !f.move && inShield && f.shieldHealth > 8) {
          f.shieldActive = true;
          if (!wasShielding) {
            f.shieldParryTimer = 0.14;
          }
          f.shieldHealth = Math.max(0, f.shieldHealth - dt * 16);
          f.vx *= Math.pow(0.05, dt * 8);
          if (trigDodge && f.dodgeCooldown <= 0) {
            f.shieldActive = false;
            f.shieldParryTimer = 0;
            f.dodgeTimer = 0.2;
            f.dodgeCooldown = 0.42;
            if (inLeft) f.vx = -480;
            else if (inRight) f.vx = 480;
            spawnParticles(f.x, f.y - 20, 6, '#CBD5E1', 120, 'dust', 4);
          }
        } else {
          f.shieldActive = false;
          f.shieldParryTimer = 0;
          if (!inShield) {
            f.shieldHealth = Math.min(100, f.shieldHealth + dt * 14);
          }
        }

        // Air Dodge
        if (
          canAct &&
          !f.grounded &&
          !f.move &&
          (trigDodge || (inShield && f.dodgeCooldown <= 0 && hDodge))
        ) {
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

        const speedMult =
          (f.chilledTimer > 0 ? 0.7 : 1) *
          (f.speedBuffTimer > 0 ? 1.3 : 1) *
          (mutators.turboSpeed ? 1.32 : 1) *
          (inDash && f.grounded ? 1.2 : 1);
        const jumpMult = (f.speedBuffTimer > 0 ? 1.1 : 1) * (mutators.turboSpeed ? 1.06 : 1);

        // Jumping
        if (canAct && !f.move && !f.shieldActive && trigJump) {
          if (f.grounded) {
            f.grounded = false;
            f.standingPlatId = null;
            f.vy = f.def.jumpVel * jumpMult;
            f.jumpsUsed = 1;
            f.squashX = 0.8;
            f.squashY = 1.24;
            brawlAudio.playJump(false);
            spawnParticles(f.x, f.y, 6, '#E7E5E4', 110, 'dust', 4);
          } else if (f.jumpsUsed < f.def.maxJumps) {
            f.vy = f.def.doubleJumpVel * jumpMult;
            f.jumpsUsed += 1;
            if (inLeft && !inRight) f.vx = -f.def.airSpeed * speedMult * 0.95;
            else if (inRight && !inLeft) f.vx = f.def.airSpeed * speedMult * 0.95;
            f.squashX = 0.82;
            f.squashY = 1.2;
            brawlAudio.playJump(true);
            particles.push({
              x: f.x,
              y: f.y - 6,
              vx: 0,
              vy: 0,
              size: 10,
              color: f.accentColor,
              life: 0.22,
              maxLife: 0.22,
              kind: 'ring',
            });
          }
        }

        // Starting Attacks, Grabs, Taunts, 1-Tap REC, Specials & Ultimates
        if (canAct && !f.move && !f.shieldActive) {
          const dirX = (inRight ? 1 : 0) - (inLeft ? 1 : 0);
          if (dirX !== 0) f.facing = dirX > 0 ? 1 : -1;

          if (trigUltimate && f.ultimateCharge >= 100) {
            startMove(f, 'ultimate');
          } else if (trigRec && !f.upSpecialUsed) {
            const centerTarget = getNearestSolidCenter(f.x);
            if (Math.abs(centerTarget - f.x) > 16) {
              f.facing = centerTarget >= f.x ? 1 : -1;
            }
            startMove(f, 'upSpecial');
          } else if (trigGrab) {
            startMove(f, 'grab');
          } else if (trigTaunt && f.grounded && f.tauntCooldown <= 0) {
            f.tauntTimer = 0.65;
            f.tauntCooldown = 2.8;
            f.ultimateCharge = Math.min(100, f.ultimateCharge + 4);
            brawlAudio.playTaunt();
            const quotes = ['COME ON!', 'TOO EZ!', 'PIXEL POWER!', 'WATCH THIS!'];
            popups.push({
              x: f.x,
              y: f.y - 84 * f.scale,
              vy: -32,
              text: quotes[Math.floor(Math.random() * quotes.length)],
              color: f.accentColor,
              life: 0.95,
              scale: 1.05,
            });
            spawnParticles(f.x, f.y - 30, 8, f.accentColor, 130, 'spark', 4);
          } else if (trigSpecial) {
            if (inUp && !f.upSpecialUsed) {
              startMove(f, 'upSpecial');
            } else if (inDown) {
              startMove(f, 'downSpecial');
            } else if (dirX !== 0) {
              startMove(f, 'sideSpecial');
            } else {
              startMove(f, 'neutralSpecial');
            }
          } else if ((trigSmash || smhDirOverride) && f.grounded) {
            if (smhDirOverride === 'left') {
              f.facing = -1;
              startMove(f, 'sideSmash', inSmashHeld);
            } else if (smhDirOverride === 'right') {
              f.facing = 1;
              startMove(f, 'sideSmash', inSmashHeld);
            } else if (smhDirOverride === 'up' || (!smhDirOverride && inUp)) {
              startMove(f, 'upSmash', inSmashHeld);
            } else if (smhDirOverride === 'down' || (!smhDirOverride && inDown)) {
              startMove(f, 'downSmash', inSmashHeld);
            } else {
              startMove(f, 'sideSmash', inSmashHeld);
            }
          } else if (trigAttack || atkDirOverride) {
            let effUp = inUp;
            let effDown = inDown;
            let effSide = dirX !== 0;
            if (atkDirOverride) {
              effUp = atkDirOverride === 'up';
              effDown = atkDirOverride === 'down';
              effSide = atkDirOverride === 'left' || atkDirOverride === 'right';
              if (atkDirOverride === 'left') f.facing = -1;
              if (atkDirOverride === 'right') f.facing = 1;
            }
            if (f.grounded) {
              if (effUp) startMove(f, 'upTilt');
              else if (effDown) startMove(f, 'downTilt');
              else if (effSide) startMove(f, 'sideTilt');
              else startMove(f, 'jab');
            } else {
              if (effUp) startMove(f, 'uair');
              else if (effDown) startMove(f, 'dair');
              else if (effSide) startMove(f, 'fair');
              else startMove(f, 'nair');
            }
          }
        }

        // Horizontal Movement (with Frost Cavern low-friction ice traction!)
        const isIceFloor = config.hazardsEnabled && stage.hazardKind === 'ice';
        if (f.hitStunTimer > 0) {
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
            const targetSpd =
              moveDir * (f.grounded ? f.def.walkSpeed : f.def.airSpeed) * speedMult;
            const accel = f.grounded ? (isIceFloor ? 1200 : 2600) : 1450;
            if (moveDir !== 0) {
              if (f.facing !== moveDir && !f.move) f.facing = moveDir > 0 ? 1 : -1;
              if (f.vx < targetSpd) f.vx = Math.min(targetSpd, f.vx + accel * dt);
              else if (f.vx > targetSpd) f.vx = Math.max(targetSpd, f.vx - accel * dt);
            } else {
              const decel = f.grounded ? (isIceFloor ? 480 : 2400) : 420;
              if (Math.abs(f.vx) <= decel * dt) f.vx = 0;
              else f.vx -= Math.sign(f.vx) * decel * dt;
            }
          }
        }

        if (f.grounded && f.standingPlatId) {
          const curPlat = allPlats.find((p) => p.id === f.standingPlatId);
          if (curPlat) {
            f.x += curPlat.x - curPlat.prevX;
            f.y += curPlat.y - curPlat.prevY;
          }
        }

        const prevY = f.y;
        if (!f.grounded) {
          const fastFall =
            inDown && f.vy > 0 && f.hitStunTimer <= 0 && !f.move ? f.def.fastFallMult : 1;
          const gravMult = mutators.lowGravity ? 0.56 : 1;
          f.vy = Math.min(980, f.vy + f.def.gravity * gravMult * fastFall * dt);
        }

        f.x += f.vx * dt;
        f.y += f.vy * dt;

        // Rooftop Dojo Breakable Wall Collisions
        for (const wall of dojoWalls) {
          if (wall.hp <= 0) continue;
          if (f.y > wall.topY && f.y - f.def.height < wall.bottomY) {
            if (wall.side === 'left' && f.x - 16 < wall.x + 12 && f.x > wall.x - 36) {
              if (f.hitStunTimer > 0 && Math.abs(f.vx) > 220) {
                wall.hp = Math.max(0, wall.hp - 14);
                f.vx = Math.abs(f.vx) * 0.85;
                f.x = wall.x + 28;
                screenShake = Math.max(screenShake, 7);
                brawlAudio.playHit(10, true);
                spawnParticles(wall.x + 8, f.y - 30, 10, '#F472B6', 190, 'spark', 4);
                if (wall.hp <= 0) wall.respawnTimer = 10;
              } else if (f.vx < 0) {
                f.x = wall.x + 28;
                f.vx = 0;
              }
            } else if (wall.side === 'right' && f.x + 16 > wall.x - 12 && f.x < wall.x + 36) {
              if (f.hitStunTimer > 0 && Math.abs(f.vx) > 220) {
                wall.hp = Math.max(0, wall.hp - 14);
                f.vx = -Math.abs(f.vx) * 0.85;
                f.x = wall.x - 28;
                screenShake = Math.max(screenShake, 7);
                brawlAudio.playHit(10, true);
                spawnParticles(wall.x - 8, f.y - 30, 10, '#F472B6', 190, 'spark', 4);
                if (wall.hp <= 0) wall.respawnTimer = 10;
              } else if (f.vx > 0) {
                f.x = wall.x - 28;
                f.vx = 0;
              }
            }
          }
        }

        // Platform landing
        let landedPlat: PlatBounds | null = null;
        if (f.vy >= 0) {
          for (const p of allPlats) {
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
          if (
            f.move &&
            ['nair', 'fair', 'uair', 'dair'].includes(f.move.kind) &&
            f.move.elapsed > 0.14
          ) {
            f.move = null;
          }
        } else if (f.grounded && f.standingPlatId) {
          const p = allPlats.find((pl) => pl.id === f.standingPlatId);
          if (!p || f.x + 14 < p.x - p.width / 2 || f.x - 14 > p.x + p.width / 2) {
            f.grounded = false;
            f.standingPlatId = null;
          }
        }

        // Ledge Grab Check
        if (
          !f.grounded &&
          f.vy > -60 &&
          f.hitStunTimer <= 0 &&
          f.ledgeLockTimer <= 0 &&
          !f.move
        ) {
          for (const p of basePlatBounds) {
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

        // Advance active move & check charging Smash + hitboxes + Grab + projectiles
        if (f.move) {
          const mv = f.move;
          if (mv.charging) {
            const chargeStep = mv.chargeTime ?? 0;
            if (f.isHuman && inSmashHeld && chargeStep < 1.0) {
              mv.chargeTime = Math.min(1.0, chargeStep + dt);
              if (Math.random() < 0.65) {
                spawnParticles(f.x, f.y - 30, 2, '#FDE047', 140, 'spark', 4.5);
              }
              const sBucket = Math.floor((mv.chargeTime ?? 0) * 4);
              if (sBucket > (mv.chargeSoundStep ?? 0)) {
                mv.chargeSoundStep = sBucket;
                brawlAudio.playSmashChargeTick(mv.chargeTime ?? 0);
              }
              mv.elapsed = mv.startup * 0.6;
            } else {
              mv.charging = false;
              const mult = mv.chargeTime ?? 0;
              if (mult > 0.05) {
                mv.damage *= 1 + mult * 0.45;
                mv.baseKb *= 1 + mult * 0.3;
                mv.kbGrowth *= 1 + mult * 0.25;
                spawnParticles(f.x, f.y - 30, 12, '#FDE047', 240, 'spark', 5);
                brawlAudio.playSwing(true);
              }
            }
          } else {
            mv.elapsed += dt * (mutators.turboSpeed ? 1.32 : 1);
          }

          // Neutral Special projectile spawn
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
                      : f.def.id === 'cryo'
                        ? 'frost'
                        : f.def.id === 'bramble'
                          ? 'seed'
                          : f.def.id === 'echo'
                            ? 'arrow'
                            : 'fireball';
            const speed =
              pKind === 'arrow'
                ? 780
                : pKind === 'kunai'
                  ? 680
                  : pKind === 'spark'
                    ? 560
                    : pKind === 'boulder'
                      ? 420
                      : 510;
            projectiles.push({
              id: `${f.slotId}_${Math.random().toString(36).slice(2, 7)}`,
              ownerSlotId: f.slotId,
              team: f.team,
              x: f.x + f.facing * 28,
              y: f.y - 34,
              vx: f.facing * speed,
              vy: pKind === 'boulder' || pKind === 'seed' ? -130 : 0,
              radius: pKind === 'fireball' ? 16 : pKind === 'boulder' ? 15 : 13,
              damage:
                (pKind === 'fireball' ? 10 : pKind === 'boulder' ? 12 : 8) * f.def.damageMult,
              baseKb: 220 * f.def.knockbackMult,
              kbGrowth: 8.4 * f.def.knockbackMult,
              color: f.primaryColor,
              accentColor: f.accentColor,
              life: 1.45,
              chillDuration: pKind === 'frost' ? 2.6 : 0,
              kind: pKind,
            });
            brawlAudio.playProjectile();
          }

          // Ultimate signature projectiles
          if (mv.kind === 'ultimate' && !mv.firedProjectile && mv.elapsed >= mv.startup) {
            mv.firedProjectile = true;
            if (f.def.id === 'vanguard') {
              [-24, 0, 24].forEach((oy) => {
                projectiles.push({
                  id: `ult_${Math.random().toString(36).slice(2, 7)}`,
                  ownerSlotId: f.slotId,
                  team: f.team,
                  x: f.x + f.facing * 36,
                  y: f.y - 36 + oy,
                  vx: f.facing * 720,
                  vy: 0,
                  radius: 26,
                  damage: 24,
                  baseKb: 410,
                  kbGrowth: 15,
                  color: f.primaryColor,
                  accentColor: f.accentColor,
                  life: 1.4,
                  piercing: true,
                  hitIds: new Set(),
                  kind: 'megaWave',
                });
              });
            } else if (f.def.id === 'kaze') {
              [-0.36, -0.18, 0, 0.18, 0.36].forEach((ang) => {
                projectiles.push({
                  id: `ult_${Math.random().toString(36).slice(2, 7)}`,
                  ownerSlotId: f.slotId,
                  team: f.team,
                  x: f.x + f.facing * 24,
                  y: f.y - 34,
                  vx: Math.cos(ang) * 760 * f.facing,
                  vy: Math.sin(ang) * 520,
                  radius: 15,
                  damage: 18,
                  baseKb: 360,
                  kbGrowth: 13.5,
                  color: f.primaryColor,
                  accentColor: f.accentColor,
                  life: 1.2,
                  kind: 'kunai',
                });
              });
            } else if (f.def.id === 'echo') {
              [-140, -70, 0, 70, 140].forEach((ox) => {
                projectiles.push({
                  id: `ult_${Math.random().toString(36).slice(2, 7)}`,
                  ownerSlotId: f.slotId,
                  team: f.team,
                  x: f.x + f.facing * 120 + ox,
                  y: f.y - 260,
                  vx: f.facing * 90,
                  vy: 740,
                  radius: 18,
                  damage: 20,
                  baseKb: 380,
                  kbGrowth: 14,
                  color: f.primaryColor,
                  accentColor: f.accentColor,
                  life: 1.1,
                  kind: 'arrow',
                });
              });
            } else if (f.def.id === 'pyra') {
              [0, 1, 2, 3].forEach((dirIdx) => {
                const ang = (dirIdx / 4) * Math.PI * 2 + 0.4;
                projectiles.push({
                  id: `ult_${Math.random().toString(36).slice(2, 7)}`,
                  ownerSlotId: f.slotId,
                  team: f.team,
                  x: f.x,
                  y: f.y - 34,
                  vx: Math.cos(ang) * 500,
                  vy: Math.sin(ang) * 500,
                  radius: 20,
                  damage: 21,
                  baseKb: 375,
                  kbGrowth: 14,
                  color: f.primaryColor,
                  accentColor: f.accentColor,
                  life: 1.2,
                  kind: 'fireball',
                });
              });
            }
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
                if (mv.kind === 'grab') {
                  if (
                    target.invincibleTimer <= 0 &&
                    target.starTimer <= 0 &&
                    target.dodgeTimer <= 0 &&
                    (config.mode !== 'team2v2' || target.team !== f.team)
                  ) {
                    mv.hitIds.add(target.slotId);
                    f.grabbedTargetSlotId = target.slotId;
                    f.grabHoldTimer = 0.52;
                    target.grabbedBySlotId = f.slotId;
                    target.shieldActive = false;
                    target.move = null;
                    f.move = null;
                    brawlAudio.playGrab();
                    popups.push({
                      x: target.x,
                      y: target.y - 72,
                      vy: -35,
                      text: 'GRABBED!',
                      color: '#FDE047',
                      life: 0.65,
                      scale: 0.95,
                    });
                    break;
                  }
                  continue;
                }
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
                  mv.heavy,
                  mv.chillDuration ?? 0,
                  mv.pullTarget
                );
              }
            }
          }

          if (f.move && mv.elapsed >= mv.total) {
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
          if (config.mode !== 'training') {
            f.stocks = Math.max(0, f.stocks - 1);
          }
          if (f.lastAttackerSlotId && matchTimeElapsed - f.lastHitTime < 9) {
            const credit = fighters.find((c) => c.slotId === f.lastAttackerSlotId);
            if (credit && credit.slotId !== f.slotId) {
              credit.kos += 1;
              if (fastestKoSec === null) {
                fastestKoSec = matchTimeElapsed;
              }
            }
          }
          f.lastAttackerSlotId = null;

          const angle = Math.atan2(-f.y, -f.x);
          const bx = Math.max(bz.left + 20, Math.min(bz.right - 20, f.x));
          const by = Math.max(bz.top + 20, Math.min(bz.bottom - 20, f.y));
          blastBeams.push({
            x: bx,
            y: by,
            angle,
            color: f.primaryColor,
            life: 0.65,
            maxLife: 0.65,
          });
          // Colored KO blast-zone pixel fireworks + concentric shockwaves
          spawnParticles(bx, by, 32, f.primaryColor, 420, 'spark', 6);
          spawnParticles(bx, by, 18, f.accentColor, 300, 'spark', 4.5);
          [18, 36].forEach((ringSize, ri) => {
            particles.push({
              x: bx,
              y: by,
              vx: 0,
              vy: 0,
              size: ringSize,
              color: ri === 0 ? '#FFFFFF' : f.primaryColor,
              life: 0.28 + ri * 0.08,
              maxLife: 0.36,
              kind: 'ring',
            });
          });
          screenShake = 18;
          cameraZoomPunch = 0.07;
          crowdHypeTimer = 2.0;
          brawlAudio.playKOExplosion();
          brawlAudio.playCrowdCheer();

          if (matchTimeElapsed - lastKoEventTime <= 3.2) {
            koStreakCount += 1;
            if (!pendingFinishSorted && koStreakCount >= 2) {
              bannerText = koStreakCount >= 3 ? 'TRIPLE KO!' : 'DOUBLE KO!';
              bannerColor = '#FACC15';
              bannerTimer = 1.65;
            }
          } else {
            koStreakCount = 1;
          }
          lastKoEventTime = matchTimeElapsed;

          if (config.mode !== 'training' && f.stocks <= 0) {
            f.eliminated = true;
          } else {
            f.respawnTimer = 0.95;
          }

          // Announce FINAL STOCK tension when down to last stock 1v1
          if (!finalStockAnnounced && config.mode !== 'training' && config.mode !== 'team2v2' && !isSurvivalMode) {
            const aliveNow = fighters.filter((al) => !al.eliminated);
            if (aliveNow.length === 2 && aliveNow.every((al) => al.stocks === 1)) {
              finalStockAnnounced = true;
              bannerText = 'FINAL STOCK!';
              bannerColor = '#F59E0B';
              bannerTimer = 1.8;
            }
          }
          checkMatchEnd();
        }
      }

      // Update Projectiles (+ Boomerang return physics)
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const pr = projectiles[i];
        pr.life -= dt;
        if (pr.kind === 'boulder' || pr.kind === 'seed' || pr.kind === 'bomb') {
          pr.vy += 650 * dt;
        }
        if (pr.kind === 'boomerang') {
          const distFromStart = Math.abs(pr.x - (pr.startX ?? pr.x));
          if (!pr.returning && distFromStart > 280) {
            pr.returning = true;
            pr.vx = -pr.vx;
            pr.hitIds?.clear();
          }
        }
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;

        // Seed / Bomb floor bounce
        if (pr.kind === 'seed' && pr.vy > 0) {
          for (const p of allPlats) {
            if (
              pr.x >= p.x - p.width / 2 &&
              pr.x <= p.x + p.width / 2 &&
              pr.y >= p.y - 6 &&
              pr.y <= p.y + 12
            ) {
              pr.y = p.y - 6;
              pr.vy = -280;
              break;
            }
          }
        }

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
          if (target.slotId === pr.ownerSlotId || target.eliminated || target.respawnTimer > 0) {
            continue;
          }
          if (config.mode === 'team2v2' && target.team === pr.team) continue;
          if (pr.hitIds?.has(target.slotId)) continue;
          const dist = Math.hypot(
            target.x - pr.x,
            target.y - target.def.height * 0.5 - pr.y
          );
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
              pr.kind === 'bomb' || pr.kind === 'megaWave' ? 0.09 : 0.055,
              pr.kind === 'bomb' || pr.kind === 'megaWave',
              pr.chillDuration ?? 0,
              false,
              true
            );
            if (pr.piercing && pr.hitIds) {
              pr.hitIds.add(target.slotId);
            } else {
              hit = true;
              break;
            }
          }
        }

        if (
          hit ||
          pr.life <= 0 ||
          pr.x < stage.blastZone.left ||
          pr.x > stage.blastZone.right ||
          pr.y > stage.blastZone.bottom
        ) {
          if (hit) {
            spawnParticles(pr.x, pr.y, pr.kind === 'bomb' ? 22 : 10, pr.color, 240, 'spark', 4.5);
            if (pr.kind === 'bomb') {
              screenShake = Math.max(screenShake, 12);
              brawlAudio.playKOExplosion();
            }
          }
          projectiles.splice(i, 1);
        }
      }

      // Update Particles, Blast Beams, Popups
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
      for (let i = afterimages.length - 1; i >= 0; i--) {
        afterimages[i].life -= dt;
        if (afterimages[i].life <= 0) afterimages.splice(i, 1);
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
      if (
        f.invincibleTimer > 0 &&
        Math.floor(f.invincibleTimer * 18) % 2 === 0 &&
        f.flashTimer <= 0
      ) {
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
            : f.primaryColor;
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
      ctx.fillStyle = f.isBoss ? '#FACC15' : '#F8FAFC';
      ctx.fillText(labelTxt, 0, caretY - 17);
      ctx.restore();

      ctx.scale(f.facing * f.squashX * f.scale, f.squashY * f.scale);

      const hitTint = f.flashTimer > 0;
      const chilledTint = f.chilledTimer > 0 && !hitTint;
      const pri = hitTint ? '#FFFFFF' : chilledTint ? '#22D3EE' : f.primaryColor;
      const sec = hitTint ? '#CBD5E1' : chilledTint ? '#0E7490' : f.secondaryColor;
      const acc = hitTint ? '#FFFFFF' : chilledTint ? '#ECFEFF' : f.accentColor;
      const outline = hitTint ? '#F8FAFC' : '#09090B';

      // Ultimate Ready / Star Power / Bat / Charge Pixel Aura
      const starColors = ['#FACC15', '#34D399', '#38BDF8', '#F472B6'];
      if (f.starTimer > 0) {
        const sc = starColors[Math.floor(matchTimeElapsed * 16) % starColors.length];
        pRect(-9, -23, 1, 24, sc);
        pRect(8, -23, 1, 24, sc);
      } else if (f.ultimateCharge >= 100 && Math.floor(matchTimeElapsed * 10) % 2 === 0) {
        pRect(-8, -22, 1, 22, '#FDE047');
        pRect(7, -22, 1, 22, '#FDE047');
      }
      if (f.move?.charging && Math.floor(matchTimeElapsed * 20) % 2 === 0) {
        pRect(-7, -20, 14, 1, '#FDE047');
        pRect(-7, -2, 14, 1, '#F59E0B');
      }
      if (f.batReadyTimer > 0) {
        pRect(5, -15, 2, 11, '#92400E');
        pRect(5, -17, 3, 5, '#FDE047');
      }

      const moving = f.grounded && Math.abs(f.vx) > 25;
      const runFrame = moving ? Math.floor(f.animPhase * 1.4) % 4 : 0;
      const bob = f.grounded ? (runFrame % 2 === 1 ? -1 : 0) : -1;
      const legOffset = !f.grounded ? 1 : runFrame === 1 ? 2 : runFrame === 3 ? -2 : 0;
      const h = f.def.height / f.scale;
      const isTitan = f.def.id === 'titan';

      if (f.grounded) {
        pRect(isTitan ? -7 : -5, 0, isTitan ? 14 : 10, 1, 'rgba(9,9,11,0.5)');
        pRect(isTitan ? -5 : -4, 1, isTitan ? 10 : 8, 1, 'rgba(9,9,11,0.28)');
      }

      // Billowing pixel cape / scarf / hood
      if (
        f.def.id === 'kaze' ||
        f.def.id === 'vanguard' ||
        f.def.id === 'pyra' ||
        f.def.id === 'cryo' ||
        f.def.id === 'echo'
      ) {
        const waveStep = Math.round(Math.sin(f.animPhase * 1.5));
        const trailCol = f.def.id === 'pyra' ? '#EA580C' : acc;
        pRect(-5, -13 + bob, 3, 2, outline);
        pRect(-8, -12 + bob + waveStep, 4, 2, outline);
        pRect(-10, -11 + bob + waveStep, 3, 2, trailCol);
        pRect(-7, -12 + bob + waveStep, 3, 2, trailCol);
        pRect(-4, -13 + bob, 2, 2, pri);
      }

      // Boots & Legs
      const legW = isTitan ? 3 : 2;
      pRect(-3 - legOffset, -6, legW + 1, 6, outline);
      pRect(-2 - legOffset, -6, legW, 4, sec);
      pRect(-2 - legOffset, -2, legW, 2, pri);
      pRect(1 + legOffset, -6, legW + 1, 6, outline);
      pRect(2 + legOffset, -6, legW, 4, sec);
      pRect(2 + legOffset, -2, legW, 2, pri);

      // Torso
      const torsoW = isTitan ? 12 : 9;
      const torsoX = isTitan ? -6 : -4;
      const torsoTop = isTitan ? -16 : -14;
      pRect(torsoX - 1, torsoTop + bob - 1, torsoW + 2, 10, outline);
      pRect(torsoX, torsoTop + bob, torsoW, 8, sec);
      pRect(torsoX + 2, torsoTop + 2 + bob, torsoW - 4, 4, pri);
      if (f.def.id === 'volt') {
        pRect(-1, torsoTop + 2 + bob, 2, 2, acc);
        pRect(0, torsoTop + 4 + bob, 2, 2, acc);
      } else {
        pRect(torsoX + 3, torsoTop + 3 + bob, 2, 2, acc);
      }

      // Head / Helmet
      const headTop = isTitan ? -23 : -21;
      const headW = isTitan ? 10 : 8;
      const headX = isTitan ? -5 : -4;
      pRect(headX - 1, headTop + bob - 1, headW + 2, 9, outline);
      pRect(headX, headTop + bob, headW, 7, pri);

      // Fighter-unique headgear silhouettes
      if (f.def.id === 'vanguard') {
        pRect(-2, headTop - 3 + bob, 4, 3, acc);
        pRect(-4, headTop - 2 + bob, 2, 2, acc);
      } else if (f.def.id === 'volt') {
        pRect(-4, headTop - 3 + bob, 2, 3, acc);
        pRect(-1, headTop - 4 + bob, 2, 4, acc);
        pRect(2, headTop - 3 + bob, 2, 3, acc);
      } else if (f.def.id === 'kaze') {
        pRect(headX, headTop + 1 + bob, headW, 2, sec);
        pRect(headX - 3, headTop + 1 + bob, 3, 1, acc);
      } else if (f.def.id === 'titan') {
        pRect(headX - 2, headTop - 2 + bob, 2, 3, acc);
        pRect(headX + headW, headTop - 2 + bob, 2, 3, acc);
      } else if (f.def.id === 'pyra') {
        const flicker = Math.floor(matchTimeElapsed * 10) % 2;
        pRect(-3, headTop - 3 - flicker + bob, 2, 3, '#EF4444');
        pRect(-1, headTop - 4 + flicker + bob, 3, 4, acc);
        pRect(2, headTop - 3 - flicker + bob, 2, 3, '#FB923C');
      } else if (f.def.id === 'cryo') {
        // Pointed frost mage hat / crystal crown
        pRect(-3, headTop - 2 + bob, 6, 2, sec);
        pRect(-2, headTop - 5 + bob, 4, 3, pri);
        pRect(-1, headTop - 7 + bob, 2, 2, acc);
      } else if (f.def.id === 'bramble') {
        // Leafy horn hood
        pRect(-4, headTop - 2 + bob, 3, 2, '#65A30D');
        pRect(1, headTop - 3 + bob, 3, 3, '#A3E635');
        pRect(-1, headTop - 2 + bob, 2, 2, acc);
      } else if (f.def.id === 'echo') {
        // Cyber archer antenna / visor fin
        pRect(-4, headTop - 2 + bob, 2, 4, acc);
        pRect(headX + headW - 1, headTop - 3 + bob, 2, 3, acc);
      }

      // Visor & glowing pixel eye
      pRect(0, headTop + 2 + bob, headX + headW, 3, '#09090B');
      pRect(2, headTop + 3 + bob, isTitan ? 3 : 2, 1, acc);

      // Weapon / Attack Pixel Visuals
      const mv = f.move;
      if (mv && mv.elapsed <= mv.activeEnd + 0.06) {
        const swingProg = Math.min(1, mv.elapsed / mv.activeEnd);
        ctx.save();
        if (
          f.def.weaponKind === 'sword' ||
          f.def.weaponKind === 'daggers' ||
          f.def.weaponKind === 'staff'
        ) {
          const swingAng = -1.1 + swingProg * 2.1;
          ctx.translate(3 * PX, Math.round((-h * 0.56) / PX) * PX + bob * PX);
          ctx.rotate(swingAng);
          const bladeLen = f.def.weaponKind === 'daggers' ? 9 : 14;
          pRect(0, -1, bladeLen, 2, outline);
          pRect(1, -1, bladeLen - 2, 1, acc);
          pRect(0, -2, 2, 4, pri);
          if (f.def.weaponKind === 'staff') {
            pRect(bladeLen - 2, -3, 4, 6, acc);
          }

          if (mv.elapsed >= mv.startup && mv.elapsed <= mv.activeEnd) {
            const arcR = Math.round(mv.radius / f.scale / PX);
            for (let a = -3; a <= 3; a++) {
              const theta = a * 0.25;
              const sx = Math.round(Math.cos(theta) * arcR);
              const sy = Math.round(Math.sin(theta) * arcR);
              pRect(sx, sy, 2, 2, pri);
              pRect(sx + 1, sy, 1, 1, acc);
            }
          }
        } else if (f.def.weaponKind === 'whip') {
          // Extended Pixel Vine Whip!
          const reach = mv.kind === 'sideSpecial' ? 22 : 13;
          pRect(2, -10 + bob, reach, 2, outline);
          pRect(3, -10 + bob, reach - 2, 1, pri);
          pRect(reach, -11 + bob, 3, 3, acc);
        } else if (f.def.weaponKind === 'bow') {
          // Drawn Cyber Bow
          pRect(4, -14 + bob, 2, 10, pri);
          pRect(3, -13 + bob, 1, 8, acc);
          pRect(5, -10 + bob, 5, 2, '#FFFFFF');
        } else if (f.def.weaponKind === 'hammer') {
          const hammerAng = -1.4 + swingProg * 2.2;
          ctx.translate(2 * PX, Math.round((-h * 0.54) / PX) * PX + bob * PX);
          ctx.rotate(hammerAng);
          pRect(0, -1, 11, 2, '#78716C');
          pRect(9, -4, 6, 8, outline);
          pRect(10, -3, 4, 6, pri);
          pRect(11, -2, 2, 2, acc);
        } else {
          if (mv.elapsed >= mv.startup) {
            const rBlocks = Math.max(
              4,
              Math.round((mv.radius / f.scale * (0.7 + swingProg * 0.35)) / PX)
            );
            const cx = Math.round(mv.ox / f.scale / PX);
            const cy = Math.round(mv.oy / f.scale / PX);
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
        // Idle Pixel Weapon Poise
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
        } else if (f.def.weaponKind === 'staff') {
          pRect(4, -14 + bob, 1, 12, '#78716C');
          pRect(3, -17 + bob, 3, 3, acc);
        } else if (f.def.weaponKind === 'whip') {
          pRect(4, -9 + bob, 4, 2, pri);
          pRect(6, -7 + bob, 3, 2, acc);
        } else if (f.def.weaponKind === 'bow') {
          pRect(4, -14 + bob, 2, 9, pri);
          pRect(3, -12 + bob, 1, 5, acc);
        } else if (f.def.weaponKind === 'orbs') {
          const orbStep = Math.round(Math.sin(f.animPhase) * 1.2);
          pRect(5 + orbStep, -12 + bob, 3, 3, pri);
          pRect(6 + orbStep, -11 + bob, 1, 1, acc);
        } else {
          pRect(3, -10 + bob, 3, 3, outline);
          pRect(4, -9 + bob, 2, 2, acc);
        }
      }

      // Stepped Pixel Shield Bubble (+ bright Parry rim during initial window)
      if (f.shieldActive && f.shieldHealth > 0) {
        const sR = Math.round((24 + (f.shieldHealth / 100) * 18) / PX);
        const cy = Math.round((-h * 0.5) / PX);
        const rimCol = f.shieldParryTimer > 0 ? '#FDE047' : '#BAE6FD';
        ctx.fillStyle =
          f.shieldParryTimer > 0 ? 'rgba(253, 224, 71, 0.32)' : 'rgba(56, 189, 248, 0.25)';
        ctx.fillRect((-sR + 1) * PX, (cy - sR + 1) * PX, (sR * 2 - 2) * PX, (sR * 2 - 2) * PX);
        pRect(-sR + 2, cy - sR, sR * 2 - 4, 1, rimCol);
        pRect(-sR + 2, cy + sR - 1, sR * 2 - 4, 1, rimCol);
        pRect(-sR, cy - sR + 2, 1, sR * 2 - 4, rimCol);
        pRect(sR - 1, cy - sR + 2, 1, sR * 2 - 4, rimCol);
      }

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

      // Stepped Pixel Sun / Celestial Emblem (Stage-Specific Moon / Sun / Aurora)
      const sunX = snap(ARENA_LOGICAL_W * 0.5 - cameraX * 0.06);
      const sunY = snap(ARENA_LOGICAL_H * 0.34 - cameraY * 0.04);
      if (stage.id === 'dojo') {
        // Giant Crimson-Silver Pixel Moon
        ctx.fillStyle = 'rgba(244, 114, 182, 0.16)';
        ctx.fillRect(sunX - 108, sunY - 108, 216, 216);
        ctx.fillStyle = '#FDF2F8';
        ctx.fillRect(sunX - 54, sunY - 54, 108, 108);
        ctx.fillStyle = '#FBCFE8';
        ctx.fillRect(sunX - 42, sunY - 42, 30, 24);
        ctx.fillRect(sunX + 12, sunY + 6, 24, 24);
      } else if (stage.id === 'glacier') {
        // Shimmering Pixel Aurora Ribbon
        for (let ax = 0; ax < ARENA_LOGICAL_W; ax += 24) {
          const wave = snap(Math.sin(ax * 0.015 + matchTimeElapsed * 1.4) * 28);
          ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
          ctx.fillRect(ax, 70 + wave, 24, 54);
          ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
          ctx.fillRect(ax, 94 + wave, 24, 24);
        }
      } else {
        ctx.fillStyle = `${stage.accentGlow}22`;
        ctx.fillRect(sunX - 72, sunY - 72, 144, 144);
        ctx.fillStyle = `${stage.accentGlow}33`;
        ctx.fillRect(sunX - 48, sunY - 48, 96, 96);
        ctx.fillStyle = `${stage.accentGlow}55`;
        ctx.fillRect(sunX - 24, sunY - 24, 48, 48);
      }

      // Stage-specific distant silhouettes (Temple Pillars / Colosseum Crowd / Clouds)
      if (stage.id === 'sanctum') {
        ctx.fillStyle = 'rgba(6, 78, 59, 0.42)';
        [170, 370, 910, 1110].forEach((px, pi) => {
          const rx = snap(px - cameraX * 0.08);
          ctx.fillRect(rx - 18, 220 + (pi % 2) * 36, 36, 500);
          ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
          ctx.fillRect(rx - 6, 260 + (pi % 2) * 36, 12, 48);
          ctx.fillStyle = 'rgba(6, 78, 59, 0.42)';
        });
      }

      // Stepped Pixel Mountain Skyline
      const shiftX = snap(-cameraX * 0.1);
      const colW = 24;
      ctx.fillStyle = 'rgba(9, 11, 15, 0.42)';
      for (let mx = -colW; mx < ARENA_LOGICAL_W + colW; mx += colW) {
        const wave =
          Math.sin((mx - shiftX) * 0.011) * 58 + Math.cos((mx - shiftX) * 0.025) * 30;
        const mTop = snap(420 + wave);
        ctx.fillRect(mx, mTop, colW, ARENA_LOGICAL_H - mTop);
      }

      // Cheering Pixel Stadium Crowd on Skyline Colosseum
      if (stage.id === 'colosseum') {
        const hypeRate = crowdHypeTimer > 0 ? 18 : 5;
        const jumpAmp = crowdHypeTimer > 0 ? 9 : 3;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(0, ARENA_LOGICAL_H - 96, ARENA_LOGICAL_W, 96);
        for (let cx = 24; cx < ARENA_LOGICAL_W - 24; cx += 24) {
          const hop = snap(Math.abs(Math.sin(matchTimeElapsed * hypeRate + cx * 0.13)) * jumpAmp);
          ctx.fillStyle = cx % 48 === 0 ? 'rgba(245, 158, 11, 0.36)' : 'rgba(148, 163, 184, 0.3)';
          ctx.fillRect(cx, ARENA_LOGICAL_H - 108 - hop, 15, 18);
          ctx.fillRect(cx + 3, ARENA_LOGICAL_H - 117 - hop, 9, 9);
        }
      }

      // Stage Atmospheric Motes (Drifting Clouds, Sakura Petals, Volcanic Embers)
      for (const am of stageAtmos) {
        const ax = snap((am.x + 700) * (ARENA_LOGICAL_W / 1400));
        const ay = snap(am.y);
        if (stage.id === 'skyship') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
          ctx.fillRect(ax, ay, am.size * 2, 12);
          ctx.fillRect(ax + 12, ay - 9, am.size, 9);
        } else if (stage.id === 'dojo') {
          const flutter = snap(Math.sin(matchTimeElapsed * 4 + am.phase) * 6);
          ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
          ctx.fillRect(ax + flutter, ay, 6, 6);
        } else if (stage.id === 'volcano' || stage.id === 'foundry') {
          ctx.fillStyle = Math.floor(matchTimeElapsed * 8 + am.phase) % 2 === 0 ? 'rgba(251, 146, 60, 0.55)' : 'rgba(253, 224, 71, 0.55)';
          ctx.fillRect(ax, ay, 6, 6);
        }
      }

      // Square Pixel Stars
      for (const m of bgMotes) {
        const mx = snap((m.x - cameraX * 0.25 + 1600) % ARENA_LOGICAL_W);
        const my = snap((m.y - matchTimeElapsed * m.speed + 1200) % ARENA_LOGICAL_H);
        const sz = m.r > 2 ? 4 : 2;
        ctx.fillStyle = `rgba(255,255,255,${m.alpha})`;
        ctx.fillRect(mx, my, sz, sz);
      }

      const shakeX = screenShake > 0 ? snap((Math.random() - 0.5) * screenShake) : 0;
      const shakeY = screenShake > 0 ? snap((Math.random() - 0.5) * screenShake) : 0;
      const activeZoom = cameraZoom + cameraZoomPunch;

      ctx.save();
      ctx.translate(ARENA_LOGICAL_W * 0.5 + shakeX, ARENA_LOGICAL_H * 0.54 + shakeY);
      ctx.scale(activeZoom, activeZoom);
      ctx.translate(-cameraX, -cameraY);

      const bz = stage.blastZone;
      ctx.strokeStyle = suddenDeathTriggered
        ? 'rgba(239, 68, 68, 0.35)'
        : 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 12]);
      ctx.strokeRect(bz.left, bz.top, bz.right - bz.left, bz.bottom - bz.top);
      ctx.setLineDash([]);

      // Draw King of the Hill Capture Zone
      if (config.mode === 'koth') {
        ctx.save();
        ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
        ctx.fillRect(
          snap(kothZone.x - kothZone.w / 2),
          snap(kothZone.y - kothZone.h),
          kothZone.w,
          kothZone.h
        );
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 3;
        ctx.strokeRect(
          snap(kothZone.x - kothZone.w / 2),
          snap(kothZone.y - kothZone.h),
          kothZone.w,
          kothZone.h
        );
        ctx.fillStyle = '#FDE047';
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('HILL ZONE', Math.round(kothZone.x), Math.round(kothZone.y - kothZone.h - 6));
        ctx.restore();
      }

      // Draw Lava Geyser Hazards (Volcanic Forge)
      if (config.hazardsEnabled && stage.hazardKind === 'lava' && lavaPhase !== 'idle') {
        const geyserXs = [-295, 295];
        for (const gx of geyserXs) {
          if (lavaPhase === 'warn') {
            const pulse = Math.floor(matchTimeElapsed * 12) % 2 === 0;
            ctx.fillStyle = pulse ? 'rgba(249, 115, 22, 0.45)' : 'rgba(239, 68, 68, 0.25)';
            ctx.fillRect(snap(gx - 28), -160, 56, 300);
            ctx.fillStyle = '#FDE047';
            ctx.font = '800 11px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('! LAVA !', gx, -168);
          } else {
            ctx.fillStyle = '#EA580C';
            ctx.fillRect(snap(gx - 26), -165, 52, 310);
            ctx.fillStyle = '#FDE047';
            ctx.fillRect(snap(gx - 12), -165, 24, 310);
          }
        }
      }

      // Draw Stage Platforms + Cryo Temp Ice Platforms
      for (const p of getAllPlatforms()) {
        const x0 = snap(p.x - p.width / 2);
        const y0 = snap(p.y);
        const pw = snap(p.width);
        const ph = snap(p.thickness);

        if (p.isTempIce) {
          ctx.fillStyle = '#09090B';
          ctx.fillRect(x0 - 3, y0 - 3, pw + 6, ph + 6);
          ctx.fillStyle = '#06B6D4';
          ctx.fillRect(x0, y0, pw, ph);
          ctx.fillStyle = '#CFFAFE';
          ctx.fillRect(x0, y0, pw, 4);
        } else if (p.passThrough) {
          ctx.fillStyle = '#09090B';
          ctx.fillRect(x0 - 3, y0 - 3, pw + 6, ph + 6);
          ctx.fillStyle = stage.platformColor;
          ctx.fillRect(x0, y0, pw, ph);
          ctx.fillStyle = stage.deckTrimColor;
          ctx.fillRect(x0, y0, pw, 5);
          ctx.fillStyle = '#09090B';
          ctx.fillRect(x0 + 12, y0 + ph, 10, 6);
          ctx.fillRect(x0 + pw - 22, y0 + ph, 10, 6);
        } else {
          const tiers = 5;
          for (let t = 0; t < tiers; t++) {
            const inset = snap(18 + t * (pw * 0.068));
            const tierW = Math.max(36, pw - inset * 2);
            ctx.fillStyle = t % 2 === 0 ? '#0C0A09' : '#1C1917';
            ctx.fillRect(x0 + inset, y0 + ph + t * 15, tierW, 15);
          }

          ctx.fillStyle = '#09090B';
          ctx.fillRect(x0 - 3, y0 - 3, pw + 6, ph + 6);
          ctx.fillStyle = stage.deckColor;
          ctx.fillRect(x0, y0, pw, ph);

          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          for (let bx = x0 + 12; bx < x0 + pw - 28; bx += 36) {
            ctx.fillRect(bx, y0 + 14, 24, 8);
            ctx.fillRect(bx + 15, y0 + 28, 22, 8);
          }

          ctx.fillStyle = stage.deckTrimColor;
          ctx.fillRect(x0, y0, pw, 9);
          for (let gx = x0 + 16; gx < x0 + pw - 20; gx += 42) {
            ctx.fillRect(gx, y0 + 9, 10, 4);
          }

          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(x0, y0, 12, 4);
          ctx.fillRect(x0 + pw - 12, y0, 12, 4);
        }
      }

      // Draw Rooftop Dojo Breakable Walls
      for (const wall of dojoWalls) {
        if (wall.hp <= 0) continue;
        const wx = snap(wall.x - 10);
        const wy = snap(wall.topY);
        const wh = wall.bottomY - wall.topY;
        ctx.fillStyle = '#09090B';
        ctx.fillRect(wx - 3, wy - 3, 26, wh + 6);
        ctx.fillStyle = wall.hp <= 14 ? '#9F1239' : '#78350F';
        ctx.fillRect(wx, wy, 20, wh);
        ctx.fillStyle = '#F472B6';
        ctx.fillRect(wx, wy, 20, 6);
        ctx.fillRect(wx, wy + 44, 20, 4);
        ctx.fillRect(wx, wy + 92, 20, 4);
      }

      // Draw Bramble Floor Traps
      for (const tr of floorTraps) {
        const tx = snap(tr.x);
        const ty = snap(tr.y);
        ctx.fillStyle = '#09090B';
        ctx.fillRect(tx - 16, ty - 9, 32, 9);
        ctx.fillStyle = '#84CC16';
        ctx.fillRect(tx - 13, ty - 6, 6, 6);
        ctx.fillRect(tx - 3, ty - 11, 6, 11);
        ctx.fillRect(tx + 7, ty - 6, 6, 6);
      }

      // Draw Stage Items (+ Bat, Boomerang, Star, Assist Capsule)
      for (const itm of items) {
        const ix = snap(itm.x);
        const iy = snap(itm.y - 14 + Math.sin(itm.bobPhase) * 4);
        ctx.save();
        ctx.translate(ix, iy);
        pRect(-5, -5, 10, 10, '#09090B');
        if (itm.kind === 'heal') {
          pRect(-4, -4, 8, 8, '#10B981');
          pRect(-1, -3, 2, 6, '#FFFFFF');
          pRect(-3, -1, 6, 2, '#FFFFFF');
        } else if (itm.kind === 'bomb') {
          pRect(-4, -4, 8, 8, '#EF4444');
          pRect(-2, -2, 4, 4, '#FDE047');
        } else if (itm.kind === 'boots') {
          pRect(-4, -4, 8, 8, '#F59E0B');
          pRect(-2, -1, 5, 3, '#FEF3C7');
        } else if (itm.kind === 'warp') {
          pRect(-4, -4, 8, 8, '#38BDF8');
          pRect(-2, -2, 4, 4, '#FFFFFF');
        } else if (itm.kind === 'bat') {
          pRect(-4, -4, 8, 8, '#78350F');
          pRect(-1, -3, 2, 6, '#FDE047');
          pRect(-2, -3, 4, 2, '#FFFFFF');
        } else if (itm.kind === 'boomerang') {
          pRect(-4, -4, 8, 8, '#0E7490');
          pRect(-2, -2, 5, 2, '#67E8F9');
          pRect(1, -2, 2, 5, '#FEF08A');
        } else if (itm.kind === 'star') {
          const pulse = Math.floor(matchTimeElapsed * 14) % 2 === 0;
          pRect(-4, -4, 8, 8, pulse ? '#FACC15' : '#FB7185');
          pRect(-1, -3, 2, 6, '#FFFFFF');
          pRect(-3, -1, 6, 2, '#FFFFFF');
        } else if (itm.kind === 'assist') {
          pRect(-4, -4, 8, 8, '#7C3AED');
          pRect(-2, -2, 4, 4, '#DDD6FE');
          pRect(-1, -1, 2, 2, '#FDE047');
        } else {
          // Brawl Orb
          const pulse = Math.floor(matchTimeElapsed * 12) % 2 === 0;
          pRect(-4, -4, 8, 8, pulse ? '#E879F9' : '#38BDF8');
          pRect(-2, -2, 4, 4, '#FDE047');
        }
        ctx.restore();
      }

      // Draw Assist Guardians
      for (const ag of assistGuardians) {
        ctx.save();
        ctx.translate(snap(ag.x), snap(ag.y + Math.sin(matchTimeElapsed * 8) * 5));
        pRect(-6, -6, 12, 12, '#09090B');
        pRect(-5, -5, 10, 10, ag.color);
        pRect(-2, -3, 4, 4, ag.accentColor);
        pRect(-8, -2, 3, 4, '#FFFFFF');
        pRect(5, -2, 3, 4, '#FFFFFF');
        ctx.restore();
      }

      // Draw Projectiles
      for (const pr of projectiles) {
        ctx.save();
        ctx.translate(snap(pr.x), snap(pr.y));
        const dir = pr.vx < 0 ? -1 : 1;
        if (pr.kind === 'boomerang') {
          ctx.rotate(matchTimeElapsed * 18);
          pRect(-5, -2, 10, 4, pr.color);
          pRect(-2, -5, 4, 10, pr.accentColor);
        } else {
          ctx.scale(dir, 1);
          if (pr.kind === 'wave' || pr.kind === 'megaWave') {
            const s = pr.kind === 'megaWave' ? 2 : 1;
            pRect(-2 * s, -6 * s, 3 * s, 3 * s, pr.color);
            pRect(0, -4 * s, 3 * s, 3 * s, pr.accentColor);
            pRect(1 * s, -1 * s, 3 * s, 3 * s, '#FFFFFF');
            pRect(0, 2 * s, 3 * s, 3 * s, pr.accentColor);
            pRect(-2 * s, 4 * s, 3 * s, 3 * s, pr.color);
          } else if (pr.kind === 'kunai' || pr.kind === 'arrow') {
            pRect(-5, -1, 4, 2, '#09090B');
            pRect(-2, -2, 4, 4, pr.color);
            pRect(1, -1, 5, 2, pr.accentColor);
            pRect(5, -1, 2, 2, '#FFFFFF');
          } else if (pr.kind === 'boulder' || pr.kind === 'bomb') {
            pRect(-5, -5, 10, 10, '#09090B');
            pRect(-4, -4, 8, 8, pr.color);
            pRect(-2, -2, 4, 4, pr.accentColor);
          } else {
            pRect(-5, -4, 10, 8, '#09090B');
            pRect(-4, -5, 8, 10, pr.color);
            pRect(-2, -2, 4, 4, pr.accentColor);
            pRect(-1, -1, 2, 2, '#FFFFFF');
          }
        }
        ctx.restore();
      }

      // Draw Pixel Afterimage Silhouettes
      for (const ai of afterimages) {
        const alpha = Math.max(0, (ai.life / ai.maxLife) * 0.48);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(snap(ai.x), snap(ai.y));
        ctx.scale(ai.facing * ai.scale, ai.scale);
        pRect(-5, -21, 10, 8, ai.accentColor);
        pRect(-5, -14, 10, 9, ai.color);
        pRect(-4, -6, 3, 6, ai.color);
        pRect(1, -6, 3, 6, ai.color);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      // Draw Fighters
      for (const f of fighters) {
        drawFighter(f);
      }

      // Training Mode Hitbox / Frame-Data Overlay
      if (showHitboxesRef.current) {
        for (const f of fighters) {
          if (f.eliminated || f.respawnTimer > 0) continue;
          ctx.save();
          // Hurtbox
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
          ctx.lineWidth = 2;
          ctx.strokeRect(
            f.x - f.def.width * 0.5,
            f.y - f.def.height,
            f.def.width,
            f.def.height
          );
          if (f.move) {
            const mv = f.move;
            const isActive = mv.elapsed >= mv.startup && mv.elapsed <= mv.activeEnd;
            const hx = f.x + mv.ox * f.facing;
            const hy = f.y + mv.oy;
            ctx.beginPath();
            ctx.arc(hx, hy, mv.radius, 0, Math.PI * 2);
            ctx.fillStyle = isActive
              ? 'rgba(244, 63, 94, 0.35)'
              : 'rgba(251, 191, 36, 0.2)';
            ctx.fill();
            ctx.strokeStyle = isActive ? '#F43F5E' : '#FBBF24';
            ctx.stroke();

            ctx.fillStyle = '#F8FAFC';
            ctx.font = '700 10px ui-monospace, monospace';
            ctx.textAlign = 'center';
            const fCur = Math.round(mv.elapsed * 60);
            const fTot = Math.round(mv.total * 60);
            ctx.fillText(
              `${mv.kind} ${fCur}/${fTot}f`,
              f.x,
              f.y - f.def.height - 32
            );
          }
          ctx.restore();
        }
      }

      // Draw Particles
      for (const pt of particles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        if (pt.kind === 'ring') {
          const r = snap(pt.size + (1 - alpha) * 42);
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 3;
          ctx.strokeRect(snap(pt.x - r), snap(pt.y - r), r * 2, r * 2);
        } else {
          const sz = Math.max(3, snap(pt.size * 2 * (pt.kind === 'snow' ? 1 : alpha)));
          ctx.fillStyle = pt.color;
          ctx.fillRect(snap(pt.x - sz * 0.5), snap(pt.y - sz * 0.5), sz, sz);
        }
      }
      ctx.globalAlpha = 1;

      // Draw KO Blast Beams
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

      // Draw Damage Popups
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

      // Lethal Kill Spark Crimson/Gold Lightning Flash (World Space)
      if (killSpark) {
        const kp = killSpark.timer / killSpark.maxTimer;
        ctx.save();
        ctx.fillStyle = kp > 0.68 ? 'rgba(9, 9, 11, 0.55)' : 'rgba(220, 38, 38, 0.24)';
        ctx.fillRect(cameraX - 900, cameraY - 600, 1800, 1200);
        ctx.translate(snap(killSpark.x), snap(killSpark.y));
        for (let b = 0; b < 8; b++) {
          ctx.save();
          ctx.rotate((b * Math.PI) / 4 + kp * 0.8);
          ctx.fillStyle = b % 2 === 0 ? '#09090B' : '#EF4444';
          ctx.fillRect(0, -6, 220 * kp + 40, 12);
          ctx.fillStyle = '#FDE047';
          ctx.fillRect(0, -2, 160 * kp + 24, 4);
          ctx.restore();
        }
        ctx.restore();
      }

      ctx.restore();

      // Parry Golden Screen Rim Flash
      if (parryFlashTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, ARENA_LOGICAL_W - 14, ARENA_LOGICAL_H - 14);
        ctx.restore();
      }

      // Offscreen Fighter Pixel Badges
      for (const f of fighters) {
        if (f.eliminated || f.respawnTimer > 0) continue;
        const sx = (f.x - cameraX) * activeZoom + ARENA_LOGICAL_W * 0.5;
        const sy = (f.y - 30 - cameraY) * activeZoom + ARENA_LOGICAL_H * 0.54;
        if (sx < 16 || sx > ARENA_LOGICAL_W - 16 || sy < 16 || sy > ARENA_LOGICAL_H - 16) {
          const bx = snap(Math.max(36, Math.min(ARENA_LOGICAL_W - 36, sx)));
          const by = snap(Math.max(36, Math.min(ARENA_LOGICAL_H - 36, sy)));
          ctx.save();
          ctx.fillStyle = '#09090B';
          ctx.fillRect(bx - 22, by - 16, 44, 32);
          ctx.strokeStyle = f.primaryColor;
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

      // Global Cinematic Ultimate Cut-In Overlay
      if (ultimateCutIn) {
        const prog = 1 - ultimateCutIn.timer / ultimateCutIn.maxTimer;
        const slideIn = Math.min(1, prog * 4);
        ctx.save();
        ctx.fillStyle = 'rgba(9, 9, 11, 0.66)';
        ctx.fillRect(0, 0, ARENA_LOGICAL_W, ARENA_LOGICAL_H);

        // Diagonal arcade speed streaks
        ctx.fillStyle = `${ultimateCutIn.accentColor}44`;
        for (let s = 0; s < 10; s++) {
          const sy = snap(((s * 78 + prog * 260) % ARENA_LOGICAL_H));
          ctx.fillRect(0, sy, ARENA_LOGICAL_W, 6);
        }

        const bandY = ARENA_LOGICAL_H * 0.34;
        const bandH = 132;
        ctx.fillStyle = '#09090B';
        ctx.fillRect(0, bandY - 8, ARENA_LOGICAL_W, bandH + 16);
        ctx.fillStyle = ultimateCutIn.primaryColor;
        ctx.fillRect(0, bandY, ARENA_LOGICAL_W, 18);
        ctx.fillRect(0, bandY + bandH - 18, ARENA_LOGICAL_W, 18);
        ctx.fillStyle = ultimateCutIn.accentColor;
        ctx.fillRect(0, bandY + 18, ARENA_LOGICAL_W, 4);
        ctx.fillRect(0, bandY + bandH - 22, ARENA_LOGICAL_W, 4);

        const textX = ARENA_LOGICAL_W * (0.5 + (1 - slideIn) * 0.25);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 17px ui-monospace, monospace';
        ctx.fillStyle = ultimateCutIn.accentColor;
        ctx.fillText(`${ultimateCutIn.fighterName} · ULTIMATE BURST`, textX, bandY + 42);
        ctx.font = '900 44px ui-monospace, monospace';
        ctx.fillStyle = ultimateCutIn.primaryColor;
        ctx.fillText(ultimateCutIn.ultimateName, textX + 3, bandY + 86 + 3);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(ultimateCutIn.ultimateName, textX, bandY + 86);
        ctx.restore();
      }

      // Dynamic Arena Callout Banner (GAME! / FINAL STOCK! / DOUBLE KO! / SUDDEN DEATH!)
      if (bannerTimer > 0 && bannerText) {
        const isGame = bannerText === 'GAME!';
        const yPos = isGame ? ARENA_LOGICAL_H * 0.38 : ARENA_LOGICAL_H * 0.16;
        const boxH = isGame ? 116 : 74;
        ctx.save();
        ctx.fillStyle = 'rgba(9, 9, 11, 0.82)';
        ctx.fillRect(0, yPos, ARENA_LOGICAL_W, boxH);
        ctx.fillStyle = bannerColor;
        ctx.fillRect(0, yPos, ARENA_LOGICAL_W, 5);
        ctx.fillRect(0, yPos + boxH - 5, ARENA_LOGICAL_W, 5);
        ctx.font = isGame ? '900 72px ui-monospace, monospace' : '900 40px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#09090B';
        ctx.fillText(bannerText, ARENA_LOGICAL_W * 0.5 + 4, yPos + boxH * 0.5 + 4);
        ctx.fillStyle = bannerColor;
        ctx.fillText(bannerText, ARENA_LOGICAL_W * 0.5, yPos + boxH * 0.5);
        ctx.restore();
      }

      // Countdown Overlay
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
        paletteId: f.paletteId,
        isHuman: f.isHuman,
        isBoss: f.isBoss,
        team: f.team,
        stocks: f.stocks,
        damagePercent: Math.round(f.damagePercent),
        staminaHp: isStaminaMode ? Math.round(f.staminaHp) : undefined,
        staminaMaxHp: isStaminaMode ? f.staminaMaxHp : undefined,
        kos: f.kos,
        eliminated: f.eliminated,
        shieldHealth: Math.round(f.shieldHealth),
        ultimateCharge: Math.round(f.ultimateCharge),
        chilledTimer: f.chilledTimer,
        kothScore: Math.round(f.kothScore),
        survivalWave: isSurvivalMode ? survivalWave : undefined,
        hasBat: f.batReadyTimer > 0,
        hasStar: f.starTimer > 0,
      }));
      const remaining =
        config.mode === 'training' ||
        isSurvivalMode ||
        suddenDeathTriggered ||
        config.timeLimitSec <= 0
          ? null
          : Math.max(0, Math.ceil(config.timeLimitSec - matchTimeElapsed));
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
