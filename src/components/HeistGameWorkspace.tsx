import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Camera,
  Car,
  ChevronLeft,
  Compass,
  Crosshair,
  DollarSign,
  Gamepad2,
  Heart,
  Maximize2,
  Minimize2,
  Package,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Wrench,
  Zap,
} from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { HeistViewport } from '../heist/HeistViewport';
import {
  BLACK_MARKET_ITEMS,
  HEIST_CAR_UNLOCK_COSTS,
  HEIST_GADGET_ORDER,
  HEIST_GADGETS,
  HEIST_UPGRADE_COSTS,
  HEIST_UPGRADE_MAX_LEVEL,
  HEIST_VEHICLE_SPECS,
  HEIST_WEAPON_ORDER,
  HEIST_WEAPONS,
  type BlackMarketItemId,
  type HeistCameraMode,
  type HeistGadgetId,
  type HeistHudSnapshot,
  type HeistInputState,
  type HeistPhase,
  type HeistRunSummary,
  type HeistVehicleId,
  type HeistWeaponId,
  type StoredHeistProgress,
} from '../types/heist';
import {
  ARCADE_UNLOCKABLES,
  type StoredArcadeState,
} from '../types/arcade';
import {
  loadArcadeState,
  recordDailyProgress,
  unlockArcadeItem,
} from '../utils/arcadeProgress';
import {
  loadHeistProgress,
  purchaseHeistUpgrade,
  recordHeistRunResult,
  unlockOrSelectHeistStarterCar,
} from '../utils/storage';
import { useLiveArcadeReporter } from '../hooks/useLiveArcadeReporter';

interface HeistGameWorkspaceProps {
  soundEnabled: boolean;
  onBackToHub?: () => void;
  onStatsChange?: () => void;
  playerNickname?: string;
}

const INITIAL_HUD: HeistHudSnapshot = {
  score: 0,
  cash: 0,
  carryingLoot: 0,
  survivalSec: 0,
  heistsCompleted: 0,
  copsDown: 0,
  wantedStars: 0,
  heatPct: 0,
  hp: 100,
  maxHp: 100,
  armor: 35,
  maxArmor: 100,
  dashReadyPct: 100,
  nitroPct: 100,
  vehicleBoostActive: false,
  tireDamageSec: 0,
  pitCount: 0,
  inVehicle: false,
  vehicleName: '',
  vehicleHp: 0,
  vehicleMaxHp: 100,
  vehicleSpeedKmh: 0,
  isDrifting: false,
  isAirborne: false,
  cameraMode: 'chase',
  pointerLocked: false,
  isAiming: false,
  reticleSpreadPx: 10,
  hitmarkerNonce: 0,
  hitmarkerCrit: false,
  activeReloadWindow: false,
  activeReloadBoostSec: 0,
  nearVehiclePrompt: null,
  payNSprayCooldownSec: 0,
  nearestPayNSprayMeters: 99,
  heistStreak: 0,
  escapeTimerSec: 0,
  drillSurgeWindow: false,
  drillNeedlePct: 12,
  activeGadgetId: 'emp',
  gadgets: {
    emp: { charges: 2, maxCharges: 2, rechargePct: 100 },
    smoke: { charges: 2, maxCharges: 2, rechargePct: 100 },
    c4: { charges: 2, maxCharges: 2, rechargePct: 100 },
  },
  c4Planted: false,
  inSmokeCover: false,
  nearBlackMarket: false,
  bulletproofTiresSec: 0,
  doubleCashSec: 0,
  juggernautActive: false,
  juggernautHpPct: 0,
  activeWeaponId: 'pistol',
  weapons: {
    pistol: { unlocked: true, mag: 14, reserve: -1, reloading: false, reloadPct: 0 },
    smg: { unlocked: false, mag: 34, reserve: 102, reloading: false, reloadPct: 0 },
    shotgun: { unlocked: false, mag: 8, reserve: 24, reloading: false, reloadPct: 0 },
    rifle: { unlocked: false, mag: 30, reserve: 90, reloading: false, reloadPct: 0 },
    sniper: { unlocked: false, mag: 6, reserve: 18, reloading: false, reloadPct: 0 },
    launcher: { unlocked: false, mag: 3, reserve: 6, reloading: false, reloadPct: 0 },
  },
  activeHeist: null,
  calloutText: '',
  calloutTone: 'loot',
  calloutNonce: 0,
  damageFlashNonce: 0,
  playerX: 0,
  playerZ: 0,
  playerYaw: 0,
  minimapCops: [],
  minimapCars: [],
  minimapTraffic: [],
  minimapPickups: [],
  minimapRoadblocks: [],
  minimapPayNSprays: [],
  minimapBoat: null,
  minimapBlackMarket: null,
  minimapTrain: null,
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const HeistGameWorkspace: React.FC<HeistGameWorkspaceProps> = ({
  soundEnabled,
  onBackToHub,
  onStatsChange,
  playerNickname,
}) => {
  const [phase, setPhase] = useState<HeistPhase>('ready');
  const [cameraMode, setCameraMode] = useState<HeistCameraMode>('chase');
  const [runNonce, setRunNonce] = useState(0);
  const [hud, setHud] = useState<HeistHudSnapshot>(INITIAL_HUD);
  const [progress, setProgress] = useState<StoredHeistProgress>(() => loadHeistProgress());
  const [lastSummary, setLastSummary] = useState<HeistRunSummary | null>(null);
  const [lastRunNewBest, setLastRunNewBest] = useState(false);
  const [lastXpEarned, setLastXpEarned] = useState(0);
  const [touchMode, setTouchMode] = useState<boolean>(() =>
    typeof window !== 'undefined' && navigator.maxTouchPoints > 0
  );
  const [touchAimActive, setTouchAimActive] = useState(false);
  const [garageOpen, setGarageOpen] = useState<boolean>(false);
  const [garageNotice, setGarageNotice] = useState<string | null>(null);
  const [arcadeState, setArcadeState] = useState<StoredArcadeState>(() => loadArcadeState());
  const [visibleCallout, setVisibleCallout] = useState<string>('');
  const calloutTimerRef = useRef<number | null>(null);
  const [damageFlash, setDamageFlash] = useState(false);
  const damageTimerRef = useRef<number | null>(null);
  const [hitmarkerVisible, setHitmarkerVisible] = useState(false);
  const hitmarkerTimerRef = useRef<number | null>(null);

  const {
    containerRef: heistFullscreenRef,
    isFullscreen,
    toggleFullscreen,
  } = useFullscreen<HTMLDivElement>();

  const heistHudRef = useRef(hud);
  heistHudRef.current = hud;

  useLiveArcadeReporter({
    active: phase === 'playing',
    gameId: 'heist',
    nickname: playerNickname,
    modeLabel: hud.activeHeist ? hud.activeHeist.name.slice(0, 40) : 'Free Roam & Vaults',
    opponentLabel: `${hud.wantedStars}★ Police Pursuit`,
    headline: `$${Math.round(hud.cash).toLocaleString()} · ${hud.wantedStars}★ Heat · ${Math.round(hud.hp)} HP`,
    resetKey: runNonce,
    getStatePayload: () => {
      const h = heistHudRef.current;
      return {
        score: Math.round(h.score),
        cash: Math.round(h.cash),
        loot: Math.round(h.carryingLoot),
        stars: h.wantedStars,
        hp: Math.round(h.hp),
        maxHp: h.maxHp,
        armor: Math.round(h.armor),
        copsDown: h.copsDown,
        heists: h.heistsCompleted,
        inVeh: h.inVehicle,
        veh: h.vehicleName.slice(0, 24),
        px: Math.round(h.playerX),
        pz: Math.round(h.playerZ),
        cops: h.minimapCops.slice(0, 10).map((c) => [Math.round(c.x), Math.round(c.z)]),
        job: h.activeHeist?.name?.slice(0, 40) || '',
      };
    },
  });

  const inputRef = useRef<HeistInputState>({
    moveX: 0,
    moveY: 0,
    aimActive: false,
    aimX: 0,
    aimY: 0,
    aiming: false,
    lookDeltaX: 0,
    lookDeltaY: 0,
    firing: false,
    sprint: false,
    handbrake: false,
    interactQueued: false,
    reloadQueued: false,
    surgeQueued: false,
    rerollJobQueued: false,
    weaponQueued: null,
    gadgetDeployQueued: false,
    gadgetCycleQueued: false,
    gadgetSelectQueued: null,
    blackMarketBuyQueued: null,
  });

  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const [touchSprintUi, setTouchSprintUi] = useState(false);
  const [touchDriftUi, setTouchDriftUi] = useState(false);
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const fireDragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const lookDragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  const triggerHeistHaptic = useCallback((ms = 8) => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }, []);

  useEffect(() => {
    if (!hud.calloutText) return;
    setVisibleCallout(hud.calloutText);
    if (calloutTimerRef.current) window.clearTimeout(calloutTimerRef.current);
    calloutTimerRef.current = window.setTimeout(() => setVisibleCallout(''), 3200);
    return () => {
      if (calloutTimerRef.current) window.clearTimeout(calloutTimerRef.current);
    };
  }, [hud.calloutNonce, hud.calloutText]);

  useEffect(() => {
    if (hud.damageFlashNonce <= 0) return;
    setDamageFlash(true);
    if (damageTimerRef.current) window.clearTimeout(damageTimerRef.current);
    damageTimerRef.current = window.setTimeout(() => setDamageFlash(false), 220);
    return () => {
      if (damageTimerRef.current) window.clearTimeout(damageTimerRef.current);
    };
  }, [hud.damageFlashNonce]);

  useEffect(() => {
    if (hud.hitmarkerNonce <= 0) return;
    setHitmarkerVisible(true);
    if (hitmarkerTimerRef.current) window.clearTimeout(hitmarkerTimerRef.current);
    hitmarkerTimerRef.current = window.setTimeout(() => setHitmarkerVisible(false), 160);
    return () => {
      if (hitmarkerTimerRef.current) window.clearTimeout(hitmarkerTimerRef.current);
    };
  }, [hud.hitmarkerNonce]);

  const updateJoystickFromPointer = useCallback((clientX: number, clientY: number) => {
    if (!joyOriginRef.current) return;
    const dx = clientX - joyOriginRef.current.x;
    const dy = clientY - joyOriginRef.current.y;
    const maxR = 42;
    const dist = Math.hypot(dx, dy);
    const clamped = dist > maxR ? maxR / dist : 1;
    setJoyKnob({ x: dx * clamped, y: dy * clamped });

    const norm = Math.min(1, dist / maxR);
    const deadzone = 0.12;
    if (norm < deadzone || dist < 0.001) {
      inputRef.current.moveX = 0;
      inputRef.current.moveY = 0;
      return;
    }
    const scaled = (norm - deadzone) / (1 - deadzone);
    inputRef.current.moveX = (dx / dist) * scaled;
    inputRef.current.moveY = (dy / dist) * scaled;
  }, []);

  const resetJoystick = useCallback((pointerId?: number) => {
    if (pointerId !== undefined && joyPointerIdRef.current !== pointerId) return;
    joyPointerIdRef.current = null;
    joyOriginRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    inputRef.current.moveX = 0;
    inputRef.current.moveY = 0;
  }, []);

  const handleStartRun = useCallback(() => {
    setLastSummary(null);
    setLastRunNewBest(false);
    setLastXpEarned(0);
    setDamageFlash(false);
    setTouchAimActive(false);
    resetJoystick();
    inputRef.current.firing = false;
    inputRef.current.aiming = false;
    inputRef.current.sprint = false;
    inputRef.current.handbrake = false;
    setRunNonce((n) => n + 1);
    setPhase('playing');
  }, [resetJoystick]);

  const handleTogglePause = useCallback(() => {
    setPhase((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) =>
      prev === 'chase' ? 'first-person' : prev === 'first-person' ? 'tactical' : 'chase'
    );
  }, []);

  const cameraModeLabel =
    cameraMode === 'chase' ? '3P Chase' : cameraMode === 'first-person' ? '1st Person' : 'Overhead';

  const handleRunEnded = useCallback(
    (summary: HeistRunSummary) => {
      setPhase('busted');
      setLastSummary(summary);

      const saved = recordHeistRunResult({
        score: summary.score,
        cash: summary.cash,
        survivalSec: summary.survivalSec,
        heistsCompleted: summary.heistsCompleted,
        copsDown: summary.copsDown,
      });
      setProgress(saved.progress);
      setLastRunNewBest(saved.isNewBest);

      const xpEarned = Math.max(
        15,
        Math.min(220, Math.round(summary.score / 85) + summary.heistsCompleted * 18)
      );
      setLastXpEarned(xpEarned);
      recordDailyProgress({
        addHeistRuns: 1,
        heistScore: summary.score,
        bonusXp: xpEarned,
      });
      onStatsChange?.();
    },
    [onStatsChange]
  );

  const selectWeapon = (wid: HeistWeaponId) => {
    if (!hud.weapons[wid]?.unlocked) return;
    triggerHeistHaptic(6);
    inputRef.current.weaponQueued = wid;
  };

  const cycleUnlockedWeapon = () => {
    const unlocked = HEIST_WEAPON_ORDER.filter((wid) => hud.weapons[wid]?.unlocked);
    if (unlocked.length <= 1) return;
    const idx = unlocked.indexOf(hud.activeWeaponId);
    const nextWid = unlocked[(idx + 1) % unlocked.length];
    triggerHeistHaptic(8);
    inputRef.current.weaponQueued = nextWid;
  };

  const handleTouchFireStart = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    fireDragRef.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    triggerHeistHaptic(10);

    if (cameraMode !== 'first-person' && hud.minimapCops.length > 0) {
      let nearest = hud.minimapCops[0];
      let bestD = Infinity;
      for (const c of hud.minimapCops) {
        const d = Math.hypot(c.x - hud.playerX, c.z - hud.playerZ);
        if (d < bestD) {
          bestD = d;
          nearest = c;
        }
      }
      if (bestD < 52) {
        inputRef.current.aimActive = true;
        inputRef.current.aimX = nearest.x - hud.playerX;
        inputRef.current.aimY = nearest.z - hud.playerZ;
      }
    }
    inputRef.current.firing = true;
  };

  const handleTouchFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!fireDragRef.current || fireDragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - fireDragRef.current.x;
    const dy = e.clientY - fireDragRef.current.y;
    fireDragRef.current.x = e.clientX;
    fireDragRef.current.y = e.clientY;
    inputRef.current.lookDeltaX += dx;
    inputRef.current.lookDeltaY += dy;
  };

  const handleTouchFireEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (fireDragRef.current?.pointerId === e.pointerId) fireDragRef.current = null;
    inputRef.current.firing = false;
    inputRef.current.aimActive = false;
  };

  const handleTouchLookStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookDragRef.current !== null) return;
    lookDragRef.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleTouchLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lookDragRef.current || lookDragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - lookDragRef.current.x;
    const dy = e.clientY - lookDragRef.current.y;
    lookDragRef.current.x = e.clientX;
    lookDragRef.current.y = e.clientY;
    inputRef.current.lookDeltaX += dx * 1.15;
    inputRef.current.lookDeltaY += dy * 1.15;
  };

  const handleTouchLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookDragRef.current?.pointerId === e.pointerId) {
      lookDragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const mapRadius = 105;
  const toRadar = (wx: number, wz: number) => {
    const dx = wx - hud.playerX;
    const dz = wz - hud.playerZ;
    const dist = Math.hypot(dx, dz);
    const scale = dist > mapRadius ? mapRadius / dist : 1;
    return {
      x: 52 + ((dx * scale) / mapRadius) * 44,
      y: 52 + ((dz * scale) / mapRadius) * 44,
      clamped: dist > mapRadius,
    };
  };

  const heistRadarPos = hud.activeHeist
    ? toRadar(hud.playerX + hud.activeHeist.dx, hud.playerZ + hud.activeHeist.dz)
    : null;
  const trainRadarPos = hud.minimapTrain
    ? toRadar(hud.minimapTrain.x, hud.minimapTrain.z)
    : null;
  const boatRadarPos = hud.minimapBoat
    ? toRadar(hud.minimapBoat.x, hud.minimapBoat.z)
    : null;
  const bmRadarPos = hud.minimapBlackMarket
    ? toRadar(hud.minimapBlackMarket.x, hud.minimapBlackMarket.z)
    : null;
  const playerRadarDeg = 180 - (hud.playerYaw * 180) / Math.PI;

  const activeWeaponState = hud.weapons[hud.activeWeaponId];
  const reticleGap = hud.reticleSpreadPx;

  return (
    <div className="space-y-3">
      {/* Compact Workspace Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3.5 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToHub && (
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hub</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
              <h1 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100 truncate">
                Metro Heist 3D
              </h1>
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
              Best {progress.bestScore.toLocaleString()} · Max Cash ${progress.bestCash.toLocaleString()} · Longest {formatClock(progress.bestSurvivalSec)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCycleCamera}
            title="Switch camera view (V)"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              cameraMode === 'first-person'
                ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700'
            }`}
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{cameraModeLabel} [V]</span>
          </button>

          <button
            type="button"
            onClick={() => setTouchMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              touchMode
                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{touchMode ? 'Touch Pad On' : 'Touch Pad'}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Exit Full</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fullscreen</span>
              </>
            )}
          </button>

          {phase === 'playing' || phase === 'paused' ? (
            <>
              <button
                type="button"
                onClick={handleTogglePause}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap"
              >
                {phase === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleStartRun}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restart</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleStartRun}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start Heist</span>
            </button>
          )}
        </div>
      </div>

      {/* Main 3D Viewport Container */}
      <div
        ref={heistFullscreenRef}
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 h-[100dvh] w-screen bg-stone-950 overflow-hidden'
            : 'relative h-[560px] sm:h-[620px] w-full rounded-xl border border-stone-800 bg-stone-950 overflow-hidden shadow-lg'
        }
      >
        {isFullscreen && (
          <div className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-lg border border-stone-700/90 bg-stone-950/90 px-2 py-1 text-white">
            <button
              type="button"
              onClick={handleCycleCamera}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-stone-200 hover:bg-stone-800 whitespace-nowrap"
            >
              <Camera className="w-3 h-3" aria-hidden="true" />
              <span>{cameraModeLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => setTouchMode((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${
                touchMode ? 'bg-emerald-950 text-emerald-300' : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <Gamepad2 className="w-3 h-3" aria-hidden="true" />
              <span>Touch</span>
            </button>
            {phase === 'playing' && (
              <button
                type="button"
                onClick={handleTogglePause}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-stone-200 hover:bg-stone-800 whitespace-nowrap"
              >
                <Pause className="w-3 h-3" aria-hidden="true" />
                <span>Pause</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1 rounded bg-stone-800 px-2 py-1 text-[11px] font-semibold text-white hover:bg-stone-700 whitespace-nowrap"
            >
              <Minimize2 className="w-3 h-3" aria-hidden="true" />
              <span>Exit</span>
            </button>
          </div>
        )}

        <HeistViewport
          phase={phase}
          cameraMode={cameraMode}
          runNonce={runNonce}
          soundEnabled={soundEnabled}
          upgrades={progress.upgrades}
          inputRef={inputRef}
          onHudUpdate={setHud}
          onRunEnded={handleRunEnded}
          onPauseRequest={handleTogglePause}
          onCameraCycle={handleCycleCamera}
        />

        {/* ADS Sniper / Precision Vignette */}
        {phase === 'playing' && hud.isAiming && !hud.inVehicle && (
          <div
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              boxShadow:
                hud.activeWeaponId === 'sniper'
                  ? 'inset 0 0 130px rgba(2, 6, 23, 0.88)'
                  : 'inset 0 0 70px rgba(2, 6, 23, 0.45)',
            }}
          />
        )}

        {/* Damage Vignette Flash */}
        {damageFlash && phase === 'playing' && (
          <div
            className="pointer-events-none absolute inset-0 z-10 border-4 border-rose-500/75"
            style={{ boxShadow: 'inset 0 0 65px rgba(225, 29, 72, 0.55)' }}
          />
        )}

        {/* Dynamic First-Person Reticle + Hitmarker + Active Reload Bar */}
        {phase === 'playing' && cameraMode === 'first-person' && !hud.inVehicle && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <div className="relative h-24 w-24 flex items-center justify-center">
              <div
                className="absolute left-1/2 -translate-x-1/2 w-0.5 h-2.5 bg-white/95"
                style={{ top: `calc(50% - ${reticleGap + 9}px)` }}
              />
              <div
                className="absolute left-1/2 -translate-x-1/2 w-0.5 h-2.5 bg-white/95"
                style={{ top: `calc(50% + ${reticleGap}px)` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-0.5 w-2.5 bg-white/95"
                style={{ left: `calc(50% - ${reticleGap + 9}px)` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-0.5 w-2.5 bg-white/95"
                style={{ left: `calc(50% + ${reticleGap}px)` }}
              />
              <div
                className={`h-1 w-1 rounded-full ${
                  hud.isAiming ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />

              {/* Hitmarker X */}
              {hitmarkerVisible && (
                <div className="relative h-6 w-6">
                  <div
                    className={`absolute inset-0 rotate-45 left-1/2 top-0 w-0.5 h-6 -translate-x-1/2 ${
                      hud.hitmarkerCrit ? 'bg-amber-400' : 'bg-white'
                    }`}
                  />
                  <div
                    className={`absolute inset-0 -rotate-45 left-1/2 top-0 w-0.5 h-6 -translate-x-1/2 ${
                      hud.hitmarkerCrit ? 'bg-amber-400' : 'bg-white'
                    }`}
                  />
                </div>
              )}
            </div>

            {/* Active Reload Timing Bar */}
            {activeWeaponState?.reloading && (
              <div className="mt-2 w-28 rounded-sm border border-stone-700 bg-stone-950/90 p-1">
                <div className="relative h-1.5 w-full bg-stone-800 overflow-hidden">
                  <div
                    className="absolute top-0 bottom-0 bg-emerald-500/45"
                    style={{ left: '40%', width: '30%' }}
                  />
                  <div
                    className={`h-full transition-none ${
                      hud.activeReloadWindow ? 'bg-amber-300' : 'bg-white'
                    }`}
                    style={{ width: `${activeWeaponState.reloadPct}%` }}
                  />
                </div>
                <div className="mt-0.5 text-center font-mono text-[9px] font-bold text-amber-300">
                  {hud.activeReloadWindow ? 'PRESS [R]!' : 'RELOADING'}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Live Gameplay HUD */}
        {phase !== 'ready' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
            {/* Top HUD Row */}
            <div className="flex items-start justify-between gap-3">
              {/* Top-Left: Score, Cash, Bag Loot, Wanted Stars, Multi-Stage Heist */}
              <div className="space-y-2">
                <div className="rounded-lg border border-stone-700/90 bg-stone-950/90 px-3 py-2 text-white min-w-[215px]">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-stone-400">Score</div>
                      <div className="font-mono text-xl font-bold leading-tight tabular-nums">
                        {hud.score.toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase tracking-wider text-stone-400">Banked</div>
                      <div className="font-mono text-base font-bold text-emerald-400 leading-tight tabular-nums">
                        ${hud.cash.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {hud.carryingLoot > 0 && (
                    <div className="mt-1.5 flex items-center justify-between rounded bg-amber-950/70 border border-amber-500/40 px-2 py-0.5 text-[11px] font-mono text-amber-300 tabular-nums">
                      <span>LOOT BAG (+50% Bonus)</span>
                      <span className="font-bold">${hud.carryingLoot.toLocaleString()}</span>
                    </div>
                  )}

                  <div className="mt-2 pt-2 border-t border-stone-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1" aria-label={`Wanted level ${hud.wantedStars} stars`}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-4 h-4 ${
                            s <= hud.wantedStars
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-stone-700'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xs text-stone-300 tabular-nums">
                      <Timer className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                      <span>{formatClock(hud.survivalSec)}</span>
                    </div>
                  </div>
                </div>

                {/* Active Multi-Stage Heist Card */}
                {hud.activeHeist && (
                  <div
                    className={`rounded-lg border bg-stone-950/90 px-3 py-2 text-white max-w-[290px] ${
                      hud.activeHeist.stage === 'escape'
                        ? 'border-emerald-500/60'
                        : 'border-amber-500/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-sky-400 truncate">
                        {hud.activeHeist.phaseLabel}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {hud.heistStreak >= 1 && (
                          <span className="rounded bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                            {hud.heistStreak + 1}x
                          </span>
                        )}
                        {hud.activeHeist.stage === 'breach' && (
                          <button
                            type="button"
                            onClick={() => {
                              inputRef.current.rerollJobQueued = true;
                            }}
                            title="Cycle to next heist contract (G)"
                            className="pointer-events-auto rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-stone-300 hover:border-amber-400 hover:text-amber-300"
                          >
                            Next [G]
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs font-semibold mt-0.5">
                      <span
                        className={`truncate ${
                          hud.activeHeist.stage === 'escape' ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {hud.activeHeist.name}
                      </span>
                      <span className="font-mono text-emerald-400 shrink-0 tabular-nums">
                        +${hud.activeHeist.reward.toLocaleString()}
                      </span>
                    </div>

                    <div className="mt-1 text-[10px] text-stone-300 leading-snug">
                      {hud.activeHeist.actionHint}
                    </div>

                    {hud.activeHeist.stage === 'escape' && hud.escapeTimerSec > 0 && (
                      <div className="mt-1.5 flex items-center justify-between rounded bg-emerald-950/70 border border-emerald-500/40 px-2 py-0.5 font-mono text-[10px] text-emerald-300 tabular-nums">
                        <span>SPEED BONUS (+$750)</span>
                        <span className="font-bold">{hud.escapeTimerSec.toFixed(1)}s</span>
                      </div>
                    )}

                    {hud.activeHeist.targetHpPct !== null && (
                      <div className="mt-1.5">
                        <div className="flex justify-between font-mono text-[9px] text-amber-300 mb-0.5 tabular-nums">
                          <span>TARGET ARMOR</span>
                          <span>{hud.activeHeist.targetHpPct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-xs bg-stone-800 overflow-hidden">
                          <div
                            className="h-full bg-amber-400 transition-all duration-75"
                            style={{ width: `${hud.activeHeist.targetHpPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {hud.activeHeist.stage === 'breach' &&
                      (hud.activeHeist.contractKind === 'bank-heist' ||
                        hud.activeHeist.contractKind === 'casino-vault') && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="relative h-2 flex-1 rounded-xs bg-stone-800 overflow-hidden">
                            <div
                              className="absolute top-0 bottom-0 bg-emerald-500/45"
                              style={{ left: '34%', width: '34%' }}
                            />
                            <div
                              className={`absolute top-0 bottom-0 w-1.5 -ml-0.5 ${
                                hud.drillSurgeWindow ? 'bg-amber-300' : 'bg-white'
                              }`}
                              style={{ left: `${hud.drillNeedlePct}%` }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              inputRef.current.surgeQueued = true;
                            }}
                            className={`pointer-events-auto rounded px-1.5 py-0.5 font-mono text-[9px] font-bold whitespace-nowrap border ${
                              hud.drillSurgeWindow
                                ? 'border-emerald-400 bg-emerald-600 text-white'
                                : 'border-stone-700 bg-stone-900 text-stone-300 hover:border-amber-400'
                            }`}
                          >
                            SURGE [F]
                          </button>
                        </div>
                      )}

                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-400 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Compass className="w-3 h-3 text-amber-400" aria-hidden="true" />
                        <span>{hud.activeHeist.distanceMeters}m</span>
                      </span>
                      <span>
                        {hud.activeHeist.progressPct > 0
                          ? `${hud.activeHeist.stage === 'escape' ? 'Delivering' : 'Breach'} ${hud.activeHeist.progressPct}%`
                          : hud.activeHeist.bonusLootCount > 0
                          ? `${hud.activeHeist.bonusLootCount} Gold Stacks`
                          : `${hud.heistsCompleted} completed`}
                      </span>
                    </div>
                    {hud.activeHeist.progressPct > 0 && (
                      <div className="mt-1.5 h-1.5 w-full rounded-xs bg-stone-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-75"
                          style={{ width: `${hud.activeHeist.progressPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Top-Right: City Tactical Radar */}
              <div className="flex flex-col items-end gap-2">
                <div className="rounded-lg border border-stone-700/90 bg-stone-950/90 p-1.5">
                  <svg
                    viewBox="0 0 104 104"
                    className="h-24 w-24 sm:h-28 sm:w-28 block bg-stone-900 rounded-sm"
                    aria-label="City tactical radar"
                  >
                    <line x1="52" y1="0" x2="52" y2="104" stroke="#1e293b" strokeWidth="1" />
                    <line x1="0" y1="52" x2="104" y2="52" stroke="#1e293b" strokeWidth="1" />
                    <circle cx="52" cy="52" r="24" fill="none" stroke="#1e293b" strokeWidth="1" />
                    <circle cx="52" cy="52" r="44" fill="none" stroke="#334155" strokeWidth="1" />

                    {/* Pay-n-Spray Safe Bays */}
                    {hud.minimapPayNSprays.map((pns, idx) => {
                      const pt = toRadar(pns.x, pns.z);
                      return (
                        <rect
                          key={`pns-${idx}`}
                          x={pt.x - 2.8}
                          y={pt.y - 2.8}
                          width="5.6"
                          height="5.6"
                          rx="1"
                          fill="#10b981"
                          stroke="#064e3b"
                          strokeWidth="0.8"
                        />
                      );
                    })}

                    {/* Harbor Extraction Boat */}
                    {boatRadarPos && (
                      <polygon
                        points={`${boatRadarPos.x},${boatRadarPos.y - 3.6} ${boatRadarPos.x + 3.6},${boatRadarPos.y} ${boatRadarPos.x},${boatRadarPos.y + 3.6} ${boatRadarPos.x - 3.6},${boatRadarPos.y}`}
                        fill="#22d3ee"
                        stroke="#083344"
                        strokeWidth="0.8"
                      />
                    )}

                    {/* Black Market Van */}
                    {bmRadarPos && !bmRadarPos.clamped && (
                      <rect
                        x={bmRadarPos.x - 2.4}
                        y={bmRadarPos.y - 2.4}
                        width="4.8"
                        height="4.8"
                        rx="1"
                        fill="#06b6d4"
                        stroke="#ecfeff"
                        strokeWidth="0.7"
                      />
                    )}

                    {/* Moving Metro Express Train */}
                    {trainRadarPos && !trainRadarPos.clamped && (
                      <rect
                        x={trainRadarPos.x - 2.2}
                        y={trainRadarPos.y - 2.2}
                        width="4.4"
                        height="4.4"
                        fill="#38bdf8"
                      />
                    )}

                    {/* Cruising City Traffic */}
                    {hud.minimapTraffic.map((tc, idx) => {
                      const pt = toRadar(tc.x, tc.z);
                      if (pt.clamped) return null;
                      return (
                        <rect
                          key={`tc-${idx}`}
                          x={pt.x - 1.2}
                          y={pt.y - 1.2}
                          width="2.4"
                          height="2.4"
                          fill="#94a3b8"
                        />
                      );
                    })}

                    {/* Parked Getaway Cars */}
                    {hud.minimapCars.map((c, idx) => {
                      const pt = toRadar(c.x, c.z);
                      if (pt.clamped) return null;
                      return (
                        <rect
                          key={`car-${idx}`}
                          x={pt.x - 1.6}
                          y={pt.y - 1.6}
                          width="3.2"
                          height="3.2"
                          fill="#6ee7b7"
                        />
                      );
                    })}

                    {/* Pickups */}
                    {hud.minimapPickups.map((pk, idx) => {
                      const pt = toRadar(pk.x, pk.z);
                      if (pt.clamped) return null;
                      return (
                        <circle
                          key={`pk-${idx}`}
                          cx={pt.x}
                          cy={pt.y}
                          r={pk.kind === 'gold' ? '2.5' : '2'}
                          fill={
                            pk.kind === 'medkit'
                              ? '#f87171'
                              : pk.kind === 'armor'
                              ? '#38bdf8'
                              : pk.kind === 'gold'
                              ? '#facc15'
                              : '#10b981'
                          }
                        />
                      );
                    })}

                    {/* Police Units */}
                    {hud.minimapCops.map((cop, idx) => {
                      const pt = toRadar(cop.x, cop.z);
                      return (
                        <circle
                          key={`cop-${idx}`}
                          cx={pt.x}
                          cy={pt.y}
                          r={
                            cop.isVehicle
                              ? '3'
                              : cop.copClass === 'juggernaut'
                              ? '3.5'
                              : cop.copClass === 'sniper'
                              ? '2.4'
                              : '1.9'
                          }
                          fill={
                            cop.isVehicle
                              ? '#3b82f6'
                              : cop.copClass === 'juggernaut'
                              ? '#f43f5e'
                              : cop.copClass === 'sniper'
                              ? '#e879f9'
                              : cop.copClass === 'shield'
                              ? '#f59e0b'
                              : '#ef4444'
                          }
                        />
                      );
                    })}

                    {/* Roadblocks */}
                    {hud.minimapRoadblocks.map((rb, idx) => {
                      const pt = toRadar(rb.x, rb.z);
                      if (pt.clamped) return null;
                      return (
                        <rect
                          key={`rb-${idx}`}
                          x={pt.x - 2.6}
                          y={pt.y - 1.3}
                          width="5.2"
                          height="2.6"
                          fill="#f97316"
                        />
                      );
                    })}

                    {/* Active Heist Target */}
                    {heistRadarPos && (
                      <polygon
                        points={`${heistRadarPos.x},${heistRadarPos.y - 4.5} ${heistRadarPos.x + 4.5},${heistRadarPos.y} ${heistRadarPos.x},${heistRadarPos.y + 4.5} ${heistRadarPos.x - 4.5},${heistRadarPos.y}`}
                        fill={hud.activeHeist?.stage === 'escape' ? '#34d399' : '#facc15'}
                        stroke="#1c1917"
                        strokeWidth="1"
                      />
                    )}

                    <g transform={`translate(52, 52) rotate(${playerRadarDeg.toFixed(1)})`}>
                      <polygon
                        points="0,-5.5 4.2,4.5 0,2.2 -4.2,4.5"
                        fill="#ffffff"
                        stroke="#e11d48"
                        strokeWidth="1.2"
                      />
                    </g>
                  </svg>
                </div>

                <div className="flex flex-col items-end gap-1">
                  <div className="rounded-md border border-emerald-500/40 bg-stone-950/90 px-2 py-0.5 font-mono text-[10px] text-emerald-300 tabular-nums">
                    {hud.payNSprayCooldownSec > 0
                      ? `Pay-n-Spray ${Math.ceil(hud.payNSprayCooldownSec)}s`
                      : `Pay-n-Spray ${hud.nearestPayNSprayMeters}m`}
                  </div>
                  {hud.activeHeist?.stage === 'escape' && (
                    <div className="inline-flex items-center gap-1 rounded-md border border-cyan-500/50 bg-stone-950/90 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                      <Anchor className="w-3 h-3" aria-hidden="true" />
                      <span>East Boat +75%</span>
                    </div>
                  )}
                  {hud.inSmokeCover && (
                    <div className="rounded-md border border-slate-400/60 bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                      SMOKE COVER
                    </div>
                  )}
                  {hud.isAirborne && (
                    <div className="rounded-md border border-sky-400/70 bg-sky-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                      AIRBORNE
                    </div>
                  )}
                  {hud.bulletproofTiresSec > 0 && (
                    <div className="rounded-md border border-cyan-400/60 bg-cyan-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300 tabular-nums">
                      RUN-FLAT {Math.ceil(hud.bulletproofTiresSec)}s
                    </div>
                  )}
                  {hud.doubleCashSec > 0 && (
                    <div className="rounded-md border border-emerald-400/70 bg-emerald-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                      2X CASH {Math.ceil(hud.doubleCashSec)}s
                    </div>
                  )}
                  {hud.activeReloadBoostSec > 0 && (
                    <div className="rounded-md border border-amber-400/60 bg-amber-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                      +25% DMG ({hud.activeReloadBoostSec.toFixed(1)}s)
                    </div>
                  )}
                  {hud.pitCount > 0 && (
                    <div className="rounded-md border border-sky-500/50 bg-stone-950/90 px-2 py-0.5 font-mono text-[10px] text-sky-300 tabular-nums">
                      PITs: {hud.pitCount}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Center Event Callouts, Juggernaut Boss Bar & Black Market Van Bar */}
            <div className="mx-auto flex flex-col items-center gap-2 self-center max-w-full">
              {hud.juggernautActive && (
                <div className="rounded-lg border border-rose-500/75 bg-stone-950/95 px-3 py-1.5 w-64 text-white shadow-md">
                  <div className="flex items-center justify-between font-mono text-[10px] font-bold text-rose-400 tabular-nums">
                    <span>HEAVY JUGGERNAUT</span>
                    <span>{hud.juggernautHpPct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-xs bg-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-rose-500 transition-all duration-75"
                      style={{ width: `${hud.juggernautHpPct}%` }}
                    />
                  </div>
                </div>
              )}

              {visibleCallout && (
                <div
                  className={`rounded-lg border px-3.5 py-1.5 text-xs sm:text-sm font-bold shadow-md ${
                    hud.calloutTone === 'heat'
                      ? 'border-rose-500/70 bg-rose-950/95 text-rose-100'
                      : hud.calloutTone === 'danger'
                      ? 'border-orange-500/70 bg-orange-950/95 text-orange-100'
                      : hud.calloutTone === 'weapon'
                      ? 'border-sky-500/70 bg-sky-950/95 text-sky-100'
                      : 'border-emerald-500/70 bg-emerald-950/95 text-emerald-100'
                  }`}
                >
                  {visibleCallout}
                </div>
              )}

              {hud.nearBlackMarket && phase === 'playing' && (
                <div className="pointer-events-auto rounded-lg border border-cyan-500/70 bg-stone-950/95 px-3 py-2 text-white shadow-xl max-w-md">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-cyan-300">
                      <Package className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>BLACK MARKET VAN · TAP TO BUY</span>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-emerald-400 tabular-nums">
                      ${hud.cash.toLocaleString()}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1">
                    {BLACK_MARKET_ITEMS.map((item) => {
                      const canAfford = hud.cash >= item.cost;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!canAfford}
                          onClick={() => {
                            inputRef.current.blackMarketBuyQueued = item.id as BlackMarketItemId;
                          }}
                          className={`rounded border px-2 py-1 text-left transition-colors ${
                            canAfford
                              ? 'border-cyan-500/60 bg-stone-900 hover:bg-cyan-950/60 text-white'
                              : 'border-stone-800 bg-stone-950 text-stone-600 cursor-not-allowed'
                          }`}
                        >
                          <div className="font-mono text-[10px] font-bold text-emerald-400 tabular-nums">
                            ${item.cost}
                          </div>
                          <div className="text-[10px] font-semibold truncate">{item.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom HUD Row (pushed neatly above thumb controls when Touch Mode is active) */}
            <div
              className={`flex flex-wrap items-end justify-between gap-2 sm:gap-3 ${
                touchMode ? 'mb-[126px] sm:mb-[124px]' : ''
              }`}
            >
              {/* Bottom-Left: HP, Armor, Dash/Nitro, Vehicle */}
              <div className="space-y-1.5 sm:space-y-2">
                {hud.nearVehiclePrompt && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      triggerHeistHaptic(10);
                      inputRef.current.interactQueued = true;
                    }}
                    className="pointer-events-auto inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-amber-400/70 bg-stone-950/95 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-stone-900 touch-none"
                  >
                    <Car className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{hud.nearVehiclePrompt}</span>
                  </button>
                )}

                <div className="rounded-lg border border-stone-700/90 bg-stone-950/90 px-2.5 py-1.5 sm:px-3 sm:py-2 text-white w-[166px] sm:w-[225px] space-y-1 sm:space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Heart className="w-3.5 h-3.5 text-rose-500 shrink-0" aria-hidden="true" />
                    <div className="h-2 flex-1 rounded-xs bg-stone-800 overflow-hidden">
                      <div
                        className="h-full bg-rose-500 transition-all duration-100"
                        style={{ width: `${Math.round((hud.hp / hud.maxHp) * 100)}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] w-7 text-right tabular-nums">{hud.hp}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                    <div className="h-2 flex-1 rounded-xs bg-stone-800 overflow-hidden">
                      <div
                        className="h-full bg-sky-400 transition-all duration-100"
                        style={{ width: `${Math.round((hud.armor / hud.maxArmor) * 100)}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] w-7 text-right tabular-nums">{hud.armor}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Zap
                      className={`w-3.5 h-3.5 shrink-0 ${
                        hud.inVehicle
                          ? hud.vehicleBoostActive
                            ? 'text-cyan-300'
                            : 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="h-1.5 flex-1 rounded-xs bg-stone-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-75 ${
                          hud.inVehicle
                            ? hud.vehicleBoostActive
                              ? 'bg-cyan-400'
                              : 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                        style={{
                          width: `${Math.round(hud.inVehicle ? hud.nitroPct : hud.dashReadyPct)}%`,
                        }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-stone-300 w-10 text-right tabular-nums">
                      {hud.inVehicle ? 'NITRO' : 'DASH'}
                    </span>
                  </div>
                  {hud.inVehicle && (
                    <div className="space-y-1 pt-1 border-t border-stone-800">
                      <div className="flex items-center gap-2">
                        <Car className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                        <div className="h-2 flex-1 rounded-xs bg-stone-800 overflow-hidden">
                          <div
                            className="h-full bg-amber-400 transition-all duration-100"
                            style={{
                              width: `${Math.round((hud.vehicleHp / Math.max(1, hud.vehicleMaxHp)) * 100)}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono text-[10px] text-amber-300 w-16 text-right tabular-nums">
                          {hud.isDrifting ? 'DRIFT ' : ''}
                          {hud.vehicleSpeedKmh}km/h
                        </span>
                      </div>
                      {hud.tireDamageSec > 0 && (
                        <div className="font-mono text-[10px] font-bold text-rose-400 text-right tabular-nums">
                          BLOWN TIRES ({hud.tireDamageSec.toFixed(1)}s)
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom-Right: Crew Gadgets + 6-Slot Arsenal Bar (Desktop / Tablet, compact hidden on <sm Touch Mode) */}
              <div className={`pointer-events-auto flex-col items-end gap-1.5 ${touchMode ? 'hidden sm:flex' : 'flex'}`}>
                <div className="flex flex-wrap items-center gap-1">
                  {HEIST_GADGET_ORDER.map((gid) => {
                    const gSpec = HEIST_GADGETS[gid];
                    const gSt = hud.gadgets[gid];
                    const active = hud.activeGadgetId === gid;
                    return (
                      <button
                        key={gid}
                        type="button"
                        onClick={() => {
                          inputRef.current.gadgetSelectQueued = gid as HeistGadgetId;
                        }}
                        className={`rounded-md border px-2 py-1 text-left transition-colors ${
                          active
                            ? 'border-cyan-400 bg-stone-900/95 text-white'
                            : 'border-stone-700 bg-stone-950/90 text-stone-300 hover:border-stone-500'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums">
                          <span className="font-bold" style={{ color: gSpec.accentHex }}>
                            {gSpec.shortName}
                          </span>
                          <span className="text-stone-300">
                            {gSt.charges}/{gSt.maxCharges}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      inputRef.current.gadgetDeployQueued = true;
                    }}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[10px] font-bold whitespace-nowrap transition-colors ${
                      hud.c4Planted && hud.activeGadgetId === 'c4'
                        ? 'border-rose-400 bg-rose-600 text-white hover:bg-rose-500'
                        : 'border-cyan-500/70 bg-cyan-950/90 text-cyan-200 hover:bg-cyan-900'
                    }`}
                  >
                    {hud.c4Planted && hud.activeGadgetId === 'c4' ? 'DETONATE [X]' : 'DEPLOY [X]'}
                  </button>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                  {HEIST_WEAPON_ORDER.map((wid) => {
                    const spec = HEIST_WEAPONS[wid];
                    const st = hud.weapons[wid];
                    const active = hud.activeWeaponId === wid;
                    return (
                      <button
                        key={wid}
                        type="button"
                        disabled={!st?.unlocked}
                        onClick={() => selectWeapon(wid)}
                        className={`rounded-lg border px-2 py-1.5 text-left transition-colors min-w-[66px] ${
                          !st?.unlocked
                            ? 'border-stone-800 bg-stone-950/75 text-stone-600 cursor-not-allowed'
                            : active
                            ? 'border-amber-400 bg-stone-900/95 text-white'
                            : 'border-stone-700 bg-stone-950/90 text-stone-300 hover:border-stone-500'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono">
                          <span className="text-stone-400">[{spec.keyLabel}]</span>
                          {st?.unlocked && (
                            <span className="font-bold tabular-nums" style={{ color: spec.accentHex }}>
                              {st.reloading
                                ? 'RLD'
                                : `${st.mag}/${st.reserve < 0 ? '∞' : st.reserve}`}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold truncate mt-0.5">
                          {spec.shortName}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Right-Half Touch Camera Look / Aim Swipe Zone (behind touch buttons) */}
        {phase === 'playing' && touchMode && (
          <div
            onPointerDown={handleTouchLookStart}
            onPointerMove={handleTouchLookMove}
            onPointerUp={handleTouchLookEnd}
            onPointerCancel={handleTouchLookEnd}
            onLostPointerCapture={handleTouchLookEnd}
            aria-label="Drag to turn camera and aim"
            className="absolute inset-y-0 right-0 left-[38%] z-[6] touch-none select-none"
          />
        )}

        {/* Touch Controls Overlay (Anchored in natural bottom thumb zone) */}
        {phase === 'playing' && touchMode && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex items-end justify-between px-3 sm:px-4 touch-none select-none">
            {/* Bottom-Left Analog Joystick */}
            <div
              className="pointer-events-auto relative h-28 w-28 rounded-full border-2 border-stone-500/75 bg-stone-900/75 touch-none select-none shadow-lg"
              onPointerDown={(e) => {
                if (joyPointerIdRef.current !== null) return;
                joyPointerIdRef.current = e.pointerId;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                triggerHeistHaptic(6);
                const rect = e.currentTarget.getBoundingClientRect();
                joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
                updateJoystickFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (joyPointerIdRef.current !== e.pointerId) return;
                updateJoystickFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => resetJoystick(e.pointerId)}
              onPointerCancel={(e) => resetJoystick(e.pointerId)}
              onLostPointerCapture={(e) => resetJoystick(e.pointerId)}
            >
              <div
                className="pointer-events-none absolute left-1/2 top-1/2 -ml-[22px] -mt-[22px] h-11 w-11 rounded-full bg-stone-200/95 shadow-md ring-2 ring-stone-950/60"
                style={{ transform: `translate3d(${joyKnob.x}px, ${joyKnob.y}px, 0)` }}
              />
            </div>

            {/* Bottom-Right Ergonomic Action Cluster (>=44px instant pointer triggers) */}
            <div className="pointer-events-auto flex flex-col items-end gap-1.5 touch-none select-none">
              <div className="flex items-center gap-1.5">
                {!hud.inVehicle && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      triggerHeistHaptic(8);
                      setTouchAimActive((prev) => {
                        const next = !prev;
                        inputRef.current.aiming = next;
                        return next;
                      });
                    }}
                    className={`h-11 min-w-[48px] px-2.5 rounded-lg border text-[11px] font-bold touch-none select-none ${
                      touchAimActive
                        ? 'border-emerald-400 bg-emerald-600/90 text-white'
                        : 'border-stone-600 bg-stone-900/90 text-stone-200'
                    }`}
                  >
                    ADS
                  </button>
                )}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    cycleUnlockedWeapon();
                  }}
                  className="h-11 px-2.5 rounded-lg border border-amber-500/60 bg-stone-900/90 text-[11px] font-mono font-bold text-amber-300 touch-none select-none whitespace-nowrap"
                  aria-label="Cycle Weapon"
                >
                  {HEIST_WEAPONS[hud.activeWeaponId]?.shortName || 'GUN'} ({activeWeaponState?.reloading ? 'RLD' : activeWeaponState?.mag ?? 0}) ▸
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    triggerHeistHaptic(8);
                    setTouchSprintUi(true);
                    inputRef.current.sprint = true;
                  }}
                  onPointerUp={() => {
                    setTouchSprintUi(false);
                    inputRef.current.sprint = false;
                  }}
                  onPointerCancel={() => {
                    setTouchSprintUi(false);
                    inputRef.current.sprint = false;
                  }}
                  onLostPointerCapture={() => {
                    setTouchSprintUi(false);
                    inputRef.current.sprint = false;
                  }}
                  className={`h-11 min-w-[54px] px-2.5 rounded-lg border text-[11px] font-bold touch-none select-none ${
                    touchSprintUi
                      ? 'border-cyan-300 bg-cyan-600 text-white'
                      : 'border-cyan-500/70 bg-stone-900/90 text-cyan-300'
                  }`}
                >
                  {hud.inVehicle ? 'NITRO' : 'SPRINT'}
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    triggerHeistHaptic(8);
                    setTouchDriftUi(true);
                    inputRef.current.handbrake = true;
                  }}
                  onPointerUp={() => {
                    setTouchDriftUi(false);
                    inputRef.current.handbrake = false;
                  }}
                  onPointerCancel={() => {
                    setTouchDriftUi(false);
                    inputRef.current.handbrake = false;
                  }}
                  onLostPointerCapture={() => {
                    setTouchDriftUi(false);
                    inputRef.current.handbrake = false;
                  }}
                  className={`h-11 min-w-[50px] px-2.5 rounded-lg border text-[11px] font-bold touch-none select-none ${
                    touchDriftUi
                      ? 'border-sky-300 bg-sky-600 text-white'
                      : 'border-sky-500/70 bg-stone-900/90 text-sky-300'
                  }`}
                >
                  {hud.inVehicle ? 'DRIFT' : 'JUMP'}
                </button>
              </div>
              <div className="flex items-end gap-1.5">
                {hud.activeHeist?.stage === 'breach' &&
                  (hud.activeHeist.contractKind === 'bank-heist' ||
                    hud.activeHeist.contractKind === 'casino-vault') && (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        triggerHeistHaptic(12);
                        inputRef.current.surgeQueued = true;
                      }}
                      className={`h-11 px-2.5 rounded-lg border text-[11px] font-bold touch-none select-none ${
                        hud.drillSurgeWindow
                          ? 'border-emerald-300 bg-emerald-600 text-white'
                          : 'border-amber-500/60 bg-stone-900/90 text-amber-300'
                      }`}
                    >
                      SURGE
                    </button>
                  )}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    triggerHeistHaptic(10);
                    inputRef.current.gadgetDeployQueued = true;
                  }}
                  className={`h-11 min-w-[46px] px-2.5 rounded-lg border text-[11px] font-bold touch-none select-none ${
                    hud.c4Planted && hud.activeGadgetId === 'c4'
                      ? 'border-rose-400 bg-rose-600 text-white'
                      : 'border-cyan-500/70 bg-stone-900/90 text-cyan-300'
                  }`}
                >
                  {hud.c4Planted && hud.activeGadgetId === 'c4' ? 'DET' : 'GADG'}
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    triggerHeistHaptic(8);
                    inputRef.current.reloadQueued = true;
                  }}
                  className="h-11 w-11 rounded-lg border border-stone-600 bg-stone-900/90 active:bg-stone-700 text-[11px] font-bold text-stone-200 touch-none select-none"
                >
                  RLD
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    triggerHeistHaptic(10);
                    inputRef.current.interactQueued = true;
                  }}
                  className="h-11 w-11 rounded-lg border border-amber-500/70 bg-stone-900/90 active:bg-amber-600 text-[11px] font-bold text-amber-300 touch-none select-none"
                >
                  CAR
                </button>
                <button
                  type="button"
                  onPointerDown={handleTouchFireStart}
                  onPointerMove={handleTouchFireMove}
                  onPointerUp={handleTouchFireEnd}
                  onPointerCancel={handleTouchFireEnd}
                  onLostPointerCapture={handleTouchFireEnd}
                  className="h-16 w-16 rounded-full border-2 border-rose-400 bg-rose-600/92 active:bg-rose-500 text-xs font-bold text-white shadow-lg touch-none select-none"
                >
                  FIRE
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Ready / Title Overlay */}
        {phase === 'ready' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-stone-950/75 p-4">
            <div className="w-full max-w-md rounded-xl border border-stone-700 bg-stone-900 p-6 text-white shadow-2xl space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-mono text-amber-400">
                  <span>METRO HEIST 3D · TACTICAL EDITION</span>
                  <span aria-hidden="true">·</span>
                  <span>BOAT &amp; STUNT ESCAPES</span>
                </div>
                <h2 className="font-display text-2xl font-bold tracking-tight">Metro Heist 3D</h2>
                <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                  Hijack cruising city traffic, launch off 6 stunt ramps, visit the Black Market Van,
                  and escape to Pay-n-Spray (+50%) or the East Harbor Boat (+75%) against flanking
                  SWAT, Shield, Sniper &amp; Juggernaut squads.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-stone-800 bg-stone-950 p-2.5">
                  <div className="text-[10px] uppercase text-stone-400">Highscore</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-amber-400 tabular-nums">
                    {progress.bestScore.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border border-stone-800 bg-stone-950 p-2.5">
                  <div className="text-[10px] uppercase text-stone-400">Best Cash</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                    ${progress.bestCash.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border border-stone-800 bg-stone-950 p-2.5">
                  <div className="text-[10px] uppercase text-stone-400">Longest</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-sky-400 tabular-nums">
                    {formatClock(progress.bestSurvivalSec)}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-stone-800 bg-stone-950/90 p-3 text-xs text-stone-300 space-y-1 font-mono">
                <div><span className="text-white font-bold">WASD</span> Move / Drive · <span className="text-white font-bold">Shift</span> Sprint / Nitro · <span className="text-white font-bold">Space</span> Jump / Drift</div>
                <div><span className="text-white font-bold">Left-Click</span> Shoot · <span className="text-white font-bold">Right-Click</span> ADS Zoom · <span className="text-white font-bold">X / B</span> Gadget</div>
                <div><span className="text-white font-bold">E</span> Drive/Hijack · <span className="text-white font-bold">F</span> Surge · <span className="text-white font-bold">G</span> Next Job · <span className="text-white font-bold">R</span> Reload · <span className="text-white font-bold">1–6</span> Guns</div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleStartRun}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 py-3 px-4 text-sm font-bold text-white hover:bg-rose-700 transition-colors"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>Drop In &amp; Start Heist</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGarageNotice(null);
                    setGarageOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/60 bg-stone-800 py-3 px-3 text-xs font-bold text-amber-300 hover:bg-stone-700 transition-colors"
                >
                  <Wrench className="w-4 h-4" aria-hidden="true" />
                  <span>Garage (${progress.walletCash.toLocaleString()})</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Pause Modal */}
        {phase === 'paused' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-stone-950/80 p-4">
            <div className="w-full max-w-sm rounded-xl border border-stone-700 bg-stone-900 p-6 text-white space-y-4 text-center">
              <h2 className="font-display text-xl font-bold">Heist Paused</h2>
              <p className="text-xs text-stone-400 font-mono tabular-nums">
                Score {hud.score.toLocaleString()} · ${hud.cash.toLocaleString()} · {formatClock(hud.survivalSec)}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartRun}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-700 bg-stone-800 py-2.5 px-3 text-xs font-bold text-stone-200 hover:bg-stone-700"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restart</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Busted Modal */}
        {phase === 'busted' && lastSummary && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-stone-950/85 p-4">
            <div className="w-full max-w-md rounded-xl border border-rose-500/50 bg-stone-900 p-6 text-white shadow-2xl space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-mono uppercase tracking-wider text-rose-400">
                    Busted by Metro PD
                  </div>
                  <h2 className="font-display text-2xl font-bold mt-0.5">Run Finished</h2>
                </div>
                {lastRunNewBest && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
                    <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>New Highscore!</span>
                  </span>
                )}
              </div>

              <div className="rounded-lg border border-stone-800 bg-stone-950 p-4 text-center">
                <div className="text-[11px] uppercase tracking-wider text-stone-400">Final Score</div>
                <div className="font-mono text-3xl font-bold text-amber-400 tabular-nums mt-0.5">
                  {lastSummary.score.toLocaleString()}
                </div>
                <div className="mt-1 font-mono text-xs text-stone-400 tabular-nums">
                  All-Time Best: {progress.bestScore.toLocaleString()}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                <div className="rounded-lg border border-stone-800 bg-stone-950 p-2.5">
                  <div className="text-[10px] text-stone-400 inline-flex items-center gap-1">
                    <DollarSign className="w-3 h-3 text-emerald-400" />
                    <span>Cash</span>
                  </div>
                  <div className="font-mono text-sm font-bold text-emerald-400 tabular-nums mt-0.5">
                    ${lastSummary.cash.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border border-stone-800 bg-stone-950 p-2.5">
                  <div className="text-[10px] text-stone-400">Survived</div>
                  <div className="font-mono text-sm font-bold text-sky-400 tabular-nums mt-0.5">
                    {formatClock(lastSummary.survivalSec)}
                  </div>
                </div>
                <div className="rounded-lg border border-stone-800 bg-stone-950 p-2.5">
                  <div className="text-[10px] text-stone-400">Heists</div>
                  <div className="font-mono text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                    {lastSummary.heistsCompleted}
                  </div>
                </div>
                <div className="rounded-lg border border-stone-800 bg-stone-950 p-2.5">
                  <div className="text-[10px] text-stone-400">Cops Down</div>
                  <div className="font-mono text-sm font-bold text-rose-400 tabular-nums mt-0.5">
                    {lastSummary.copsDown}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-lg border border-stone-800 bg-stone-950 p-2.5">
                  <div className="text-[10px] text-stone-400">PITs</div>
                  <div className="font-mono text-sm font-bold text-cyan-300 tabular-nums mt-0.5">
                    {lastSummary.pitCount}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-950/70 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-stone-300">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>SquareEight Arcade XP Earned</span>
                </span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  +{lastXpEarned} XP
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleStartRun}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 py-2.5 px-4 text-xs sm:text-sm font-bold text-white hover:bg-rose-700 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Run It Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGarageNotice(null);
                    setGarageOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/60 bg-stone-800 py-2.5 px-3 text-xs font-bold text-amber-300 hover:bg-stone-700 transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Garage (${progress.walletCash.toLocaleString()})</span>
                </button>
                {onBackToHub && (
                  <button
                    type="button"
                    onClick={onBackToHub}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-700 bg-stone-800 py-2.5 px-4 text-xs sm:text-sm font-semibold text-stone-200 hover:bg-stone-700 transition-colors"
                  >
                    <Gamepad2 className="w-4 h-4" aria-hidden="true" />
                    <span>All Games</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Garage & Upgrades Shop Modal */}
        {garageOpen && phase !== 'playing' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/90 p-4">
            <div className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-xl border border-stone-700 bg-stone-900 p-5 text-white shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-stone-800 pb-3">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-400" />
                  <h3 className="font-display text-lg font-bold">Crew Garage &amp; Black Market</h3>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                    ${progress.walletCash.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGarageOpen(false)}
                    className="rounded-md border border-stone-700 bg-stone-800 px-2.5 py-1 text-xs font-semibold text-stone-200 hover:bg-stone-700"
                  >
                    Done
                  </button>
                </div>
              </div>

              {garageNotice && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
                  {garageNotice}
                </div>
              )}

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  Permanent Upgrades
                </div>
                {(
                  [
                    {
                      kind: 'engine',
                      label: 'Twin-Turbo Engine',
                      desc: '+8% top speed & +10% accel per level',
                      level: progress.upgrades.engineLevel,
                    },
                    {
                      kind: 'armor',
                      label: 'Kevlar & Rollcage',
                      desc: '+15 Max HP, +20 Max Armor & +16% car hull per level',
                      level: progress.upgrades.armorLevel,
                    },
                    {
                      kind: 'handling',
                      label: 'Drift Suspension & Nitro',
                      desc: '+9% cornering & +22% Nitro recharge per level',
                      level: progress.upgrades.handlingLevel,
                    },
                  ] as const
                ).map((item) => {
                  const isMax = item.level >= HEIST_UPGRADE_MAX_LEVEL;
                  const cost = isMax ? 0 : HEIST_UPGRADE_COSTS[item.level];
                  return (
                    <div
                      key={item.kind}
                      className="flex items-center justify-between gap-3 rounded-lg border border-stone-800 bg-stone-950/80 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-bold text-white">
                          <span>{item.label}</span>
                          <span className="font-mono text-[11px] text-amber-400 tabular-nums">
                            Lv {item.level}/{HEIST_UPGRADE_MAX_LEVEL}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-400 truncate">{item.desc}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isMax}
                        onClick={() => {
                          const res = purchaseHeistUpgrade(item.kind);
                          setProgress(res.progress);
                          setGarageNotice(res.ok ? `Upgraded ${item.label}!` : res.error ?? null);
                        }}
                        className="shrink-0 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-800 disabled:text-stone-500 px-3 py-1.5 font-mono text-xs font-bold text-white transition-colors"
                      >
                        {isMax ? 'MAX' : `$${cost.toLocaleString()}`}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  Drop-In Getaway Car
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['coupe', 'muscle', 'armored'] as HeistVehicleId[]).map((carId) => {
                    const spec = HEIST_VEHICLE_SPECS[carId];
                    const owned = progress.unlockedStarterCars.includes(carId);
                    const selected = progress.upgrades.starterCar === carId;
                    const cost = HEIST_CAR_UNLOCK_COSTS[carId];
                    return (
                      <button
                        key={carId}
                        type="button"
                        onClick={() => {
                          const res = unlockOrSelectHeistStarterCar(carId);
                          setProgress(res.progress);
                          setGarageNotice(
                            res.ok ? `${spec.name} parked at drop-in!` : res.error ?? null
                          );
                        }}
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          selected
                            ? 'border-emerald-500 bg-emerald-950/40'
                            : 'border-stone-800 bg-stone-950 hover:border-stone-600'
                        }`}
                      >
                        <div className="text-xs font-bold text-white truncate">{spec.name}</div>
                        <div className="font-mono text-[10px] text-stone-400 mt-0.5">
                          SPD {spec.maxSpeed} · HP {spec.maxHp}
                        </div>
                        <div className="mt-1.5 font-mono text-[11px] font-bold">
                          {selected ? (
                            <span className="text-emerald-400">EQUIPPED</span>
                          ) : owned ? (
                            <span className="text-stone-300">SELECT</span>
                          ) : (
                            <span className="text-amber-400">${cost.toLocaleString()}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 border-t border-stone-800 pt-3">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  <span>Black Market XP Drops</span>
                  <span className="font-mono text-amber-300 tabular-nums">
                    {arcadeState.xp.toLocaleString()} XP
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {ARCADE_UNLOCKABLES.filter((u) => u.category === 'heist-pack').map((pack) => {
                    const claimed = arcadeState.unlockedIds.includes(pack.id);
                    const canAfford = arcadeState.xp >= pack.costXp;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        disabled={claimed}
                        onClick={() => {
                          const res = unlockArcadeItem(pack.id);
                          setArcadeState(res.state);
                          if (res.ok) {
                            setProgress(loadHeistProgress());
                            setGarageNotice(`Claimed ${pack.name}!`);
                            onStatsChange?.();
                          } else {
                            setGarageNotice(res.error ?? 'Not enough Arcade XP.');
                          }
                        }}
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          claimed
                            ? 'border-emerald-700/60 bg-emerald-950/25 opacity-80'
                            : canAfford
                              ? 'border-amber-500/45 bg-stone-950 hover:border-amber-400'
                              : 'border-stone-800 bg-stone-950/70 hover:border-stone-700'
                        }`}
                      >
                        <div className="text-xs font-bold text-white truncate">{pack.name}</div>
                        <div className="mt-1 font-mono text-[11px] font-bold">
                          {claimed ? (
                            <span className="text-emerald-400">CLAIMED</span>
                          ) : (
                            <span className="text-amber-300">{pack.costXp} XP</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
