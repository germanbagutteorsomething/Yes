import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Gamepad2,
  Lock,
  Mail,
  Pause,
  Play,
  RotateCcw,
  Shirt,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getHookshotLevel, HOOKSHOT_LEVELS } from '../data/hookshotLevels';
import { hookshotAudio } from '../engine/hookshotAudio';
import { HookshotEngine } from '../engine/hookshotEngine';
import {
  formatHookshotTime,
  HOOKSHOT_OUTFITS,
  type HookshotDistrictId,
  type HookshotHudSnapshot,
  type HookshotMedal,
  type HookshotOutfitId,
  type HookshotProgressStats,
  type HookshotRunResult,
} from '../types/hookshot';
import { isItemUnlocked, loadArcadeState, recordDailyProgress } from '../utils/arcadeProgress';
import { hapticTap } from '../utils/haptics';
import { isMobileOrNativeDevice } from '../utils/mobilePerf';
import {
  incrementHookshotAttempts,
  loadHookshotProgress,
  recordHookshotRun,
  saveHookshotSelection,
} from '../utils/storage';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY';

interface HookshotGameWorkspaceProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBackToHub: () => void;
  onStatsChange?: () => void;
}

const MEDAL_LABEL: Record<HookshotMedal, string> = {
  none: 'Finished',
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  author: 'Author',
};

const MEDAL_TEXT_CLASS: Record<HookshotMedal, string> = {
  none: 'text-stone-500 dark:text-stone-400',
  bronze: 'text-amber-700 dark:text-amber-500',
  silver: 'text-slate-600 dark:text-slate-300',
  gold: 'text-yellow-600 dark:text-yellow-400',
  author: 'text-emerald-700 dark:text-emerald-400',
};

export const HookshotGameWorkspace: React.FC<HookshotGameWorkspaceProps> = ({
  soundEnabled,
  onToggleSound,
  onBackToHub,
  onStatsChange,
}) => {
  const [progress, setProgress] = useState<HookshotProgressStats>(() => loadHookshotProgress());
  const [arcade, setArcade] = useState(() => loadArcadeState());
  const [districtId, setDistrictId] = useState<HookshotDistrictId>(() => {
    const saved = loadHookshotProgress().selectedDistrictId;
    return HOOKSHOT_LEVELS.some((l) => l.id === saved) ? saved : HOOKSHOT_LEVELS[0].id;
  });
  const [outfitId, setOutfitId] = useState<HookshotOutfitId>(() => {
    const p = loadHookshotProgress();
    const arc = loadArcadeState();
    const target = p.selectedOutfitId;
    if (target === 'emerald-courier' || isItemUnlocked(arc, 'hookshot-outfit', target)) {
      return target;
    }
    return 'emerald-courier';
  });

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [showGhost, setShowGhost] = useState(true);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isMobileOrNativeDevice() || (window.matchMedia?.('(pointer: coarse)').matches ?? false);
  });
  const [touchActive, setTouchActive] = useState<{
    left: boolean;
    right: boolean;
    jump: boolean;
    hook: boolean;
  }>({ left: false, right: false, jump: false, hook: false });
  const touchPointersRef = useRef<{
    left: number | null;
    right: number | null;
    jump: number | null;
    hook: number | null;
  }>({ left: null, right: null, jump: null, hook: null });
  const [outfitsOpen, setOutfitsOpen] = useState(false);
  const [lastResult, setLastResult] = useState<HookshotRunResult | null>(null);
  const [hud, setHud] = useState<HookshotHudSnapshot>({
    elapsedSec: 0,
    speedKmh: 0,
    parcelsCollected: 0,
    parcelsTotal: 3,
    hooked: false,
    hasTarget: false,
    comboCount: 0,
    progressPct: 0,
    pbDeltaSec: null,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HookshotEngine | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const level = useMemo(() => getHookshotLevel(districtId), [districtId]);
  const levelRecord = progress.records[districtId];
  const nextLevel = useMemo(() => {
    const idx = HOOKSHOT_LEVELS.findIndex((l) => l.id === districtId);
    return idx >= 0 && idx < HOOKSHOT_LEVELS.length - 1 ? HOOKSHOT_LEVELS[idx + 1] : null;
  }, [districtId]);

  const totalMedals = useMemo(() => {
    return HOOKSHOT_LEVELS.filter((l) => {
      const m = progress.records[l.id]?.bestMedal ?? 'none';
      return m !== 'none';
    }).length;
  }, [progress.records]);

  useEffect(() => {
    hookshotAudio.setEnabled(soundEnabled);
  }, [soundEnabled]);

  const handleFinishRun = useCallback(
    (result: HookshotRunResult) => {
      const nextProgress = recordHookshotRun(result);
      setProgress(nextProgress);

      const gotMedal = result.medal !== 'none';
      const nextArcade = recordDailyProgress({
        addHookshotDeliveries: 1,
        addHookshotMedals: gotMedal ? 1 : 0,
        bonusXp: result.xpEarned,
        bonusReason: `Hookshot Courier (${MEDAL_LABEL[result.medal]})`,
      });
      setArcade(nextArcade);
      setLastResult(result);
      setGameState('ROUND_SUMMARY');
      onStatsChange?.();
    },
    [onStatsChange]
  );

  // Initialize engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const initProgress = loadHookshotProgress();
    const initLevel = getHookshotLevel(districtId);
    const rec = initProgress.records[initLevel.id];

    const engine = new HookshotEngine(
      canvas,
      initLevel,
      outfitId,
      {
        bestTimeSec: rec?.bestTimeSec ?? null,
        bestMedal: rec?.bestMedal ?? 'none',
        ghost: rec?.ghost,
        showGhost,
      },
      {
        onHudUpdate: (snap) => setHud(snap),
        onFinish: handleFinishRun,
        onAttempt: () => incrementHookshotAttempts(),
      }
    );
    engine.setActive(false);
    engine.start();
    engineRef.current = engine;

    const handleResize = () => engine.resize();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync level changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const rec = progress.records[districtId];
    engine.setLevel(level, {
      bestTimeSec: rec?.bestTimeSec ?? null,
      bestMedal: rec?.bestMedal ?? 'none',
      ghost: rec?.ghost,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [districtId]);

  useEffect(() => {
    engineRef.current?.setOutfit(outfitId);
  }, [outfitId]);

  useEffect(() => {
    engineRef.current?.setShowGhost(showGhost);
  }, [showGhost]);

  const clearAllInputs = useCallback(() => {
    touchPointersRef.current = { left: null, right: null, jump: null, hook: null };
    setTouchActive({ left: false, right: false, jump: false, hook: false });
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMoveLeft(false);
    engine.setMoveRight(false);
    engine.setJumpInput(false);
    engine.setHookInput(false);
    engine.handlePointerUp();
  }, []);

  const setTouchControl = useCallback(
    (control: 'left' | 'right' | 'jump' | 'hook', down: boolean) => {
      const engine = engineRef.current;
      if (down) {
        hookshotAudio.unlock();
        hapticTap();
      }
      setTouchActive((prev) => (prev[control] === down ? prev : { ...prev, [control]: down }));
      if (!engine) return;
      if (control === 'left') engine.setMoveLeft(down);
      else if (control === 'right') engine.setMoveRight(down);
      else if (control === 'jump') engine.setJumpInput(down);
      else engine.setHookInput(down);
    },
    []
  );

  const makeTouchHandlers = useCallback(
    (control: 'left' | 'right' | 'jump' | 'hook') => ({
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        if (gameState !== 'PLAYING') return;
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore browsers that disallow capture on synthetic events
        }
        touchPointersRef.current[control] = e.pointerId;
        setTouchControl(control, true);
      },
      onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
        if (touchPointersRef.current[control] !== e.pointerId) return;
        e.preventDefault();
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release errors
        }
        touchPointersRef.current[control] = null;
        setTouchControl(control, false);
      },
      onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
        if (touchPointersRef.current[control] !== e.pointerId) return;
        touchPointersRef.current[control] = null;
        setTouchControl(control, false);
      },
      onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
        if (touchPointersRef.current[control] !== e.pointerId) return;
        touchPointersRef.current[control] = null;
        setTouchControl(control, false);
      },
    }),
    [gameState, setTouchControl]
  );

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (gameState === 'PLAYING') {
      engine.setActive(true);
      engine.setPaused(false);
    } else if (gameState === 'PAUSED') {
      clearAllInputs();
      engine.setPaused(true);
    } else {
      clearAllInputs();
      engine.setActive(false);
    }
  }, [clearAllInputs, gameState]);

  useEffect(() => {
    const onBlur = () => clearAllInputs();
    const onVisibility = () => {
      if (document.hidden) clearAllInputs();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      clearAllInputs();
    };
  }, [clearAllInputs]);

  const startDistrictRun = useCallback(
    (targetDistrict?: HookshotDistrictId) => {
      hookshotAudio.unlock();
      if (targetDistrict && targetDistrict !== districtId) {
        setDistrictId(targetDistrict);
        const saved = saveHookshotSelection({ selectedDistrictId: targetDistrict });
        setProgress(saved);
      }
      setLastResult(null);
      setOutfitsOpen(false);
      setGameState('PLAYING');
      requestAnimationFrame(() => {
        engineRef.current?.resize();
        engineRef.current?.reset(false);
        engineRef.current?.setActive(true);
      });
    },
    [districtId]
  );

  const handleRestart = useCallback(() => {
    hookshotAudio.unlock();
    setLastResult(null);
    setGameState('PLAYING');
    engineRef.current?.reset(true);
    engineRef.current?.setActive(true);
  }, []);

  const handleSelectDistrict = useCallback((id: HookshotDistrictId) => {
    setDistrictId(id);
    const saved = saveHookshotSelection({ selectedDistrictId: id });
    setProgress(saved);
    setLastResult(null);
  }, []);

  const handleEquipOutfit = useCallback(
    (id: HookshotOutfitId) => {
      const unlocked = id === 'emerald-courier' || isItemUnlocked(arcade, 'hookshot-outfit', id);
      if (!unlocked) return;
      setOutfitId(id);
      const saved = saveHookshotSelection({ selectedOutfitId: id });
      setProgress(saved);
    },
    [arcade]
  );

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const code = e.code;
      if (code === 'KeyR' && (gameState === 'PLAYING' || gameState === 'ROUND_SUMMARY' || gameState === 'PAUSED')) {
        e.preventDefault();
        handleRestart();
        return;
      }
      if ((code === 'KeyP' || code === 'Escape') && (gameState === 'PLAYING' || gameState === 'PAUSED')) {
        e.preventDefault();
        setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
        return;
      }

      if (gameState !== 'PLAYING') {
        if ((code === 'Enter' || code === 'Space') && gameState === 'TITLE_MENU') {
          e.preventDefault();
          startDistrictRun();
        }
        return;
      }

      hookshotAudio.unlock();
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        engineRef.current?.setMoveLeft(true);
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        engineRef.current?.setMoveRight(true);
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        engineRef.current?.setJumpInput(true);
      } else if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        engineRef.current?.setHookInput(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') {
        engineRef.current?.setMoveLeft(false);
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        engineRef.current?.setMoveRight(false);
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        engineRef.current?.setJumpInput(false);
      } else if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
        engineRef.current?.setHookInput(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gameState, handleRestart, startDistrictRun]);

  return (
    <div className="space-y-4 pb-6">
      {/* Compact Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold tracking-tight text-stone-900 dark:text-stone-100 truncate">
              Hookshot Courier
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
              <span>{level.name}</span>
              <span aria-hidden="true">·</span>
              <span>{totalMedals}/{HOOKSHOT_LEVELS.length} medals</span>
              <span aria-hidden="true">·</span>
              <span>{progress.deliveriesCompleted} deliveries</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGhost((g) => !g)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            {showGhost ? <Eye className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />}
            <span>{showGhost ? 'Ghost On' : 'Ghost Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              clearAllInputs();
              setShowTouchControls((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showTouchControls
                ? 'border-emerald-600/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
            title="Show or hide on-screen touch controls"
          >
            <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showTouchControls ? 'Touch On' : 'Touch Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => setOutfitsOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Shirt className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Outfits</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
            )}
            <span>{soundEnabled ? 'Sound' : 'Muted'}</span>
          </button>

          {gameState === 'PLAYING' && (
            <>
              <button
                type="button"
                onClick={handleRestart}
                title="Restart run (R)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => setGameState('PAUSED')}
                title="Pause (P)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Outfit Selector Strip */}
      {outfitsOpen && (
        <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Courier Outfits
            </div>
            <button
              type="button"
              onClick={() => setOutfitsOpen(false)}
              aria-label="Close outfits"
              className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {HOOKSHOT_OUTFITS.map((fit) => {
              const unlocked =
                fit.id === 'emerald-courier' || isItemUnlocked(arcade, 'hookshot-outfit', fit.id);
              const equipped = outfitId === fit.id;
              return (
                <button
                  key={fit.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => handleEquipOutfit(fit.id)}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                    equipped
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : unlocked
                        ? 'border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-900'
                        : 'border-stone-200/70 dark:border-stone-800/70 opacity-65 cursor-not-allowed'
                  }`}
                >
                  <span
                    className="h-9 w-9 shrink-0 rounded-lg border border-stone-300 dark:border-stone-700"
                    style={{
                      background: `linear-gradient(135deg, ${fit.jacket} 52%, ${fit.scarf} 52%)`,
                    }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                      {fit.name}
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono inline-flex items-center gap-1">
                      {equipped ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                          <span>Equipped</span>
                        </>
                      ) : unlocked ? (
                        <span>Equip</span>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" aria-hidden="true" />
                          <span>{fit.unlockCostXp} XP Locker</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Playable Canvas Stage */}
      <div className="relative overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-900 shadow-lg select-none">
        <canvas
          ref={canvasRef}
          onPointerMove={(e) => engineRef.current?.handlePointerMove(e.clientX, e.clientY)}
          onPointerDown={(e) => {
            if (gameState !== 'PLAYING') return;
            engineRef.current?.handlePointerDown(e.clientX, e.clientY);
          }}
          onPointerUp={() => engineRef.current?.handlePointerUp()}
          onPointerCancel={() => engineRef.current?.handlePointerUp()}
          className="block w-full h-[58vh] min-h-[420px] max-h-[680px] touch-none cursor-crosshair"
        />

        {/* Minimal Unobtrusive Top Gameplay HUD */}
        {gameState === 'PLAYING' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-4">
            <div className="rounded-xl bg-stone-950/70 px-3.5 py-2 text-stone-100 backdrop-blur-xs">
              <div className="font-mono text-2xl font-bold leading-none tabular-nums">
                {formatHookshotTime(hud.elapsedSec)}
              </div>
              <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-stone-300 tabular-nums">
                <span>Gold {formatHookshotTime(level.medals.gold)}</span>
                {hud.pbDeltaSec !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={hud.pbDeltaSec <= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                      {hud.pbDeltaSec <= 0 ? '' : '+'}
                      {hud.pbDeltaSec.toFixed(2)}s
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-stone-950/70 px-3.5 py-2 text-right text-stone-100 backdrop-blur-xs">
              <div className="flex items-center justify-end gap-3 font-mono text-xs font-semibold tabular-nums">
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {hud.parcelsCollected}/{hud.parcelsTotal}
                  </span>
                </span>
                <span aria-hidden="true" className="text-stone-500">·</span>
                <span>{hud.speedKmh} km/h</span>
                {hud.comboCount >= 2 && (
                  <>
                    <span aria-hidden="true" className="text-stone-500">·</span>
                    <span className="text-emerald-300">×{hud.comboCount}</span>
                  </>
                )}
              </div>
              <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-white/15 ml-auto">
                <div
                  className="h-full rounded-full bg-amber-400 transition-transform duration-100 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.02, hud.progressPct / 100)})` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Quiet Bottom Key Hint During First Seconds */}
        {gameState === 'PLAYING' && hud.elapsedSec < 4 && level.tip && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4">
            <div className="rounded-lg bg-stone-950/70 px-3.5 py-1.5 text-xs font-medium text-stone-100 backdrop-blur-xs">
              {level.tip}
            </div>
          </div>
        )}

        {/* TITLE MENU OVERLAY */}
        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-stone-950/90 via-stone-950/48 to-stone-950/25 p-5 sm:p-8 overflow-y-auto">
            <div className="max-w-xl space-y-2">
              <div className="font-mono text-xs text-amber-200">
                District {level.order} of {HOOKSHOT_LEVELS.length} · {level.difficulty}
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                {level.name}
              </h2>
              <p className="text-sm text-stone-200 max-w-lg leading-relaxed">
                {level.subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-xs text-stone-200 tabular-nums">
                <span>Bronze {formatHookshotTime(level.medals.bronze)}</span>
                <span aria-hidden="true">·</span>
                <span>Silver {formatHookshotTime(level.medals.silver)}</span>
                <span aria-hidden="true">·</span>
                <span className="text-yellow-300">Gold {formatHookshotTime(level.medals.gold)}</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-300">Author {formatHookshotTime(level.medals.author)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-6">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => startDistrictRun()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Start Run</span>
                </button>
                <span className="text-xs text-stone-300 font-mono">
                  A/D move · Space or Click to hook · R restart
                </span>
              </div>

              {levelRecord && (
                <div className="font-mono text-xs text-stone-200 tabular-nums">
                  Personal Best:{' '}
                  <strong className="text-white">{formatHookshotTime(levelRecord.bestTimeSec)}</strong>{' '}
                  <span className={MEDAL_TEXT_CLASS[levelRecord.bestMedal]}>
                    · {MEDAL_LABEL[levelRecord.bestMedal]}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PAUSE OVERLAY */}
        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-950/65 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-stone-700 bg-stone-900 p-6 text-center space-y-5 text-white">
              <div className="space-y-1">
                <h2 className="font-display text-2xl font-bold">Paused</h2>
                <p className="text-xs text-stone-400 font-mono tabular-nums">
                  {level.name} · {formatHookshotTime(hud.elapsedSec)}
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setGameState('PLAYING')}
                  className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 px-4 text-sm font-semibold text-white transition-colors"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="w-full rounded-xl border border-stone-700 bg-stone-800 hover:bg-stone-700 py-2.5 px-4 text-sm font-semibold text-stone-100 transition-colors"
                >
                  Restart Run
                </button>
                <button
                  type="button"
                  onClick={() => setGameState('TITLE_MENU')}
                  className="w-full rounded-xl py-2 px-4 text-xs font-medium text-stone-300 hover:text-white transition-colors"
                >
                  Back to District Menu
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ROUND SUMMARY OVERLAY */}
        {gameState === 'ROUND_SUMMARY' && lastResult && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-stone-700 bg-stone-900 p-6 space-y-5 text-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-xs text-stone-400">
                    {level.name} · Delivery Complete
                  </div>
                  <h2 className="font-display text-3xl font-bold tabular-nums mt-0.5">
                    {formatHookshotTime(lastResult.timeSec)}
                  </h2>
                </div>
                <div className="text-right">
                  <div className={`inline-flex items-center gap-1.5 text-sm font-bold ${MEDAL_TEXT_CLASS[lastResult.medal]}`}>
                    <Trophy className="w-4 h-4" aria-hidden="true" />
                    <span>{MEDAL_LABEL[lastResult.medal]}</span>
                  </div>
                  {lastResult.isNewBest && (
                    <div className="font-mono text-[11px] font-semibold text-emerald-400 mt-0.5">
                      New Personal Best
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 border-y border-stone-800 py-4 font-mono tabular-nums">
                <div>
                  <div className="text-[11px] text-stone-400">Airmail</div>
                  <div className="text-base font-bold text-amber-300">
                    {lastResult.parcelsCollected}/{lastResult.parcelsTotal}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-stone-400">Peak Speed</div>
                  <div className="text-base font-bold text-white">
                    {lastResult.peakSpeedKmh} km/h
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-stone-400">XP Earned</div>
                  <div className="text-base font-bold text-emerald-400">
                    +{lastResult.xpEarned} XP
                  </div>
                </div>
              </div>

              {lastResult.pbDeltaSec !== null && !lastResult.isNewBest && (
                <div className="text-xs text-stone-400 font-mono tabular-nums">
                  {lastResult.pbDeltaSec > 0 ? `+${lastResult.pbDeltaSec.toFixed(2)}s behind Personal Best` : 'Matched Personal Best'}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRestart}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-700 bg-stone-800 hover:bg-stone-700 py-2.5 px-4 text-sm font-semibold text-stone-100 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Retry</span>
                </button>
                {nextLevel ? (
                  <button
                    type="button"
                    onClick={() => startDistrictRun(nextLevel.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 px-4 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <span>Next District</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setGameState('TITLE_MENU')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 px-4 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <span>All Districts</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Responsive Multi-Touch Controls (phones portrait/landscape, tablets, APK, or toggled on) */}
      {gameState === 'PLAYING' && showTouchControls && (
        <div
          data-touch-control="true"
          className="flex items-center justify-between gap-2 sm:gap-3 pt-1 select-none touch-none"
        >
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              data-touch-control="true"
              {...makeTouchHandlers('left')}
              aria-label="Move left"
              className={`h-14 w-14 sm:h-16 sm:w-20 rounded-xl border flex items-center justify-center touch-none select-none transition-colors shrink-0 ${
                touchActive.left
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-100'
              }`}
            >
              <ArrowLeft className="w-6 h-6 pointer-events-none" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-touch-control="true"
              {...makeTouchHandlers('right')}
              aria-label="Move right"
              className={`h-14 w-14 sm:h-16 sm:w-20 rounded-xl border flex items-center justify-center touch-none select-none transition-colors shrink-0 ${
                touchActive.right
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-100'
              }`}
            >
              <ArrowRight className="w-6 h-6 pointer-events-none" aria-hidden="true" />
            </button>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              data-touch-control="true"
              {...makeTouchHandlers('jump')}
              aria-label="Jump"
              className={`h-14 px-3 sm:h-16 sm:px-5 rounded-xl border font-semibold text-xs sm:text-sm inline-flex items-center gap-1 sm:gap-1.5 touch-none select-none transition-colors whitespace-nowrap shrink-0 ${
                touchActive.jump
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100'
              }`}
            >
              <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5 pointer-events-none" aria-hidden="true" />
              <span>Jump</span>
            </button>
            <button
              type="button"
              data-touch-control="true"
              {...makeTouchHandlers('hook')}
              aria-label="Grapple hook"
              className={`h-14 px-3.5 sm:h-16 sm:px-6 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center gap-1 sm:gap-1.5 touch-none select-none transition-colors whitespace-nowrap shrink-0 ${
                touchActive.hook || hud.hooked
                  ? 'bg-emerald-600 text-white ring-2 ring-emerald-400/70'
                  : hud.hasTarget
                    ? 'bg-amber-400 text-stone-950 ring-2 ring-amber-300/80'
                    : 'bg-amber-500 text-stone-950'
              }`}
            >
              <Anchor className="w-4 h-4 sm:w-5 sm:h-5 pointer-events-none" aria-hidden="true" />
              <span>Hook</span>
            </button>
          </div>
        </div>
      )}

      {/* District Selector Row */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
            Rooftop Districts
          </h2>
          <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
            Top speed {progress.bestSpeedKmh} km/h · {progress.totalParcels} airmail saved
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {HOOKSHOT_LEVELS.map((lvl) => {
            const rec = progress.records[lvl.id];
            const selected = lvl.id === districtId;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => {
                  handleSelectDistrict(lvl.id);
                  if (gameState === 'PLAYING') {
                    startDistrictRun(lvl.id);
                  }
                }}
                className={`rounded-xl border p-4 text-left transition-colors space-y-2 ${
                  selected
                    ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/25'
                    : 'border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] hover:bg-stone-50 dark:hover:bg-stone-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                      0{lvl.order} · {lvl.difficulty}
                    </div>
                    <div className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                      {lvl.name}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      rec ? MEDAL_TEXT_CLASS[rec.bestMedal] : 'text-stone-400'
                    }`}
                  >
                    {rec ? MEDAL_LABEL[rec.bestMedal] : 'Unplayed'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums pt-1 border-t border-stone-200/60 dark:border-stone-800/60">
                  <span>
                    Best{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {rec ? formatHookshotTime(rec.bestTimeSec) : '—'}
                    </strong>
                  </span>
                  <span>Gold {formatHookshotTime(lvl.medals.gold)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
