import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  Gamepad2,
  Mail,
  Pause,
  Play,
  RotateCcw,
  Shirt,
  ShoppingBag,
  Sparkles,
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
  getHookshotOutfit,
  getHookshotWebSkin,
  HOOKSHOT_OUTFITS,
  HOOKSHOT_WEB_SKINS,
  type HookshotDistrictId,
  type HookshotHudSnapshot,
  type HookshotMedal,
  type HookshotOutfitId,
  type HookshotProgressStats,
  type HookshotRunResult,
  type HookshotWebSkinId,
} from '../types/hookshot';
import { isItemUnlocked, loadArcadeState, recordDailyProgress } from '../utils/arcadeProgress';
import {
  incrementHookshotAttempts,
  loadHookshotProgress,
  purchaseHookshotOutfit,
  purchaseHookshotWeb,
  recordHookshotRun,
  saveHookshotSelection,
} from '../utils/storage';
import { HookshotOutfitPreview, HookshotWebPreview } from './HookshotSkinPreview';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY';
type MenuModal = 'NONE' | 'SKINS' | 'SHOP';
type CosmeticTab = 'outfits' | 'webs';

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

function detectTouchCapableDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  return coarse || hasTouch;
}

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
    if (
      target === 'emerald-courier' ||
      p.ownedOutfits.includes(target) ||
      isItemUnlocked(arc, 'hookshot-outfit', target)
    ) {
      return HOOKSHOT_OUTFITS.some((o) => o.id === target) ? target : 'emerald-courier';
    }
    return 'emerald-courier';
  });
  const [webId, setWebId] = useState<HookshotWebSkinId>(() => {
    const p = loadHookshotProgress();
    const target = p.selectedWebId;
    if (target === 'hemp-braid' || p.ownedWebs.includes(target)) {
      return HOOKSHOT_WEB_SKINS.some((w) => w.id === target) ? target : 'hemp-braid';
    }
    return 'hemp-braid';
  });

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [menuModal, setMenuModal] = useState<MenuModal>('NONE');
  const [cosmeticTab, setCosmeticTab] = useState<CosmeticTab>('outfits');
  const [shopNotice, setShopNotice] = useState<string | null>(null);
  const [showGhost, setShowGhost] = useState(true);
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(() =>
    detectTouchCapableDevice()
  );
  const [pressedControls, setPressedControls] = useState({
    left: false,
    right: false,
    jump: false,
    hook: false,
  });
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
  const controlPointersRef = useRef<{
    left: Set<number>;
    right: Set<number>;
    jump: Set<number>;
    hook: Set<number>;
  }>({
    left: new Set(),
    right: new Set(),
    jump: new Set(),
    hook: new Set(),
  });
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const level = useMemo(() => getHookshotLevel(districtId), [districtId]);
  const levelRecord = progress.records[districtId];
  const equippedOutfit = useMemo(() => getHookshotOutfit(outfitId), [outfitId]);
  const equippedWeb = useMemo(() => getHookshotWebSkin(webId), [webId]);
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

  const isOutfitOwned = useCallback(
    (id: HookshotOutfitId) =>
      id === 'emerald-courier' ||
      progress.ownedOutfits.includes(id) ||
      isItemUnlocked(arcade, 'hookshot-outfit', id),
    [progress.ownedOutfits, arcade]
  );

  const isWebOwned = useCallback(
    (id: HookshotWebSkinId) => id === 'hemp-braid' || progress.ownedWebs.includes(id),
    [progress.ownedWebs]
  );

  useEffect(() => {
    hookshotAudio.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    if (!shopNotice) return;
    const t = window.setTimeout(() => setShopNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [shopNotice]);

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
        webSkinId: webId,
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

    const handleResize = () => {
      engine.resize();
      requestAnimationFrame(() => engine.resize());
    };
    const resetAllTouchInputs = () => {
      controlPointersRef.current.left.clear();
      controlPointersRef.current.right.clear();
      controlPointersRef.current.jump.clear();
      controlPointersRef.current.hook.clear();
      setPressedControls({ left: false, right: false, jump: false, hook: false });
      engine.clearInputs();
    };
    const handleVisibilityChange = () => {
      if (document.hidden) resetAllTouchInputs();
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => engine.resize()) : null;
    resizeObserver?.observe(canvas);

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);
    window.addEventListener('blur', resetAllTouchInputs);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.removeEventListener('blur', resetAllTouchInputs);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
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
    engineRef.current?.setWebSkin(webId);
  }, [webId]);

  useEffect(() => {
    engineRef.current?.setShowGhost(showGhost);
  }, [showGhost]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (gameState === 'PLAYING' && menuModal === 'NONE') {
      engine.setActive(true);
      engine.setPaused(false);
    } else if (gameState === 'PAUSED' || menuModal !== 'NONE') {
      engine.setPaused(true);
      controlPointersRef.current.left.clear();
      controlPointersRef.current.right.clear();
      controlPointersRef.current.jump.clear();
      controlPointersRef.current.hook.clear();
      setPressedControls({ left: false, right: false, jump: false, hook: false });
    } else {
      engine.setActive(false);
      controlPointersRef.current.left.clear();
      controlPointersRef.current.right.clear();
      controlPointersRef.current.jump.clear();
      controlPointersRef.current.hook.clear();
      setPressedControls({ left: false, right: false, jump: false, hook: false });
    }
  }, [gameState, menuModal]);

  const applyControlState = useCallback(
    (key: 'left' | 'right' | 'jump' | 'hook', down: boolean) => {
      setPressedControls((prev) => (prev[key] === down ? prev : { ...prev, [key]: down }));
      const engine = engineRef.current;
      if (!engine) return;
      if (key === 'left') engine.setMoveLeft(down);
      else if (key === 'right') engine.setMoveRight(down);
      else if (key === 'jump') engine.setJumpInput(down);
      else engine.setHookInput(down);
    },
    []
  );

  const bindTouchControl = useCallback(
    (key: 'left' | 'right' | 'jump' | 'hook') => ({
      'data-touch-control': 'true' as const,
      onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => e.preventDefault(),
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.stopPropagation();
        hookshotAudio.unlock();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unsupported
        }
        const set = controlPointersRef.current[key];
        set.add(e.pointerId);
        if (set.size === 1) {
          applyControlState(key, true);
        }
      },
      onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
        const set = controlPointersRef.current[key];
        if (set.delete(e.pointerId) && set.size === 0) {
          applyControlState(key, false);
        }
      },
      onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
        const set = controlPointersRef.current[key];
        if (set.delete(e.pointerId) && set.size === 0) {
          applyControlState(key, false);
        }
      },
      onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
        const set = controlPointersRef.current[key];
        if (set.delete(e.pointerId) && set.size === 0) {
          applyControlState(key, false);
        }
      },
    }),
    [applyControlState]
  );

  const startDistrictRun = useCallback(
    (targetDistrict?: HookshotDistrictId) => {
      hookshotAudio.unlock();
      if (targetDistrict && targetDistrict !== districtId) {
        setDistrictId(targetDistrict);
        const saved = saveHookshotSelection({ selectedDistrictId: targetDistrict });
        setProgress(saved);
      }
      setLastResult(null);
      setMenuModal('NONE');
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
    setMenuModal('NONE');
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
      if (!isOutfitOwned(id)) return;
      hookshotAudio.unlock();
      setOutfitId(id);
      const saved = saveHookshotSelection({ selectedOutfitId: id });
      setProgress(saved);
    },
    [isOutfitOwned]
  );

  const handleEquipWeb = useCallback(
    (id: HookshotWebSkinId) => {
      if (!isWebOwned(id)) return;
      hookshotAudio.unlock();
      setWebId(id);
      const saved = saveHookshotSelection({ selectedWebId: id });
      setProgress(saved);
    },
    [isWebOwned]
  );

  const handleBuyOutfit = useCallback((id: HookshotOutfitId, price: number, name: string) => {
    hookshotAudio.unlock();
    const res = purchaseHookshotOutfit(id, price);
    if (!res.ok) {
      setShopNotice(`Need ${price} Coins for ${name}.`);
      return;
    }
    setProgress(res.progress);
    setOutfitId(id);
    hookshotAudio.playPurchase();
    setShopNotice(`${name} unlocked & equipped!`);
  }, []);

  const handleBuyWeb = useCallback((id: HookshotWebSkinId, price: number, name: string) => {
    hookshotAudio.unlock();
    const res = purchaseHookshotWeb(id, price);
    if (!res.ok) {
      setShopNotice(`Need ${price} Coins for ${name}.`);
      return;
    }
    setProgress(res.progress);
    setWebId(id);
    hookshotAudio.playPurchase();
    setShopNotice(`${name} unlocked & equipped!`);
  }, []);

  // Keyboard bindings — strictly separate Jump (Space/W/Up) and Hook (E/Shift)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const code = e.code;
      if (code === 'Escape' && menuModal !== 'NONE') {
        e.preventDefault();
        setMenuModal('NONE');
        return;
      }
      if (
        code === 'KeyR' &&
        menuModal === 'NONE' &&
        (gameState === 'PLAYING' || gameState === 'ROUND_SUMMARY' || gameState === 'PAUSED')
      ) {
        e.preventDefault();
        handleRestart();
        return;
      }
      if (
        (code === 'KeyP' || code === 'Escape') &&
        menuModal === 'NONE' &&
        (gameState === 'PLAYING' || gameState === 'PAUSED')
      ) {
        e.preventDefault();
        setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
        return;
      }

      if (gameState !== 'PLAYING' || menuModal !== 'NONE') {
        if (code === 'Enter' && gameState === 'TITLE_MENU' && menuModal === 'NONE') {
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
  }, [gameState, menuModal, handleRestart, startDistrictRun]);

  const openMenuModal = (target: MenuModal, tab?: CosmeticTab) => {
    hookshotAudio.unlock();
    if (tab) setCosmeticTab(tab);
    setShopNotice(null);
    setMenuModal((cur) => (cur === target ? 'NONE' : target));
  };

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
              <span>
                {totalMedals}/{HOOKSHOT_LEVELS.length} medals
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{progress.coins}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openMenuModal('SKINS')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              menuModal === 'SKINS'
                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300'
                : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <Shirt className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Skins</span>
          </button>

          <button
            type="button"
            onClick={() => openMenuModal('SHOP')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              menuModal === 'SHOP'
                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300'
                : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Shop</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGhost((g) => !g)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            {showGhost ? (
              <Eye className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
            )}
            <span>{showGhost ? 'Ghost On' : 'Ghost Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTouchControlsEnabled((v) => !v)}
            title="Toggle on-screen touch controls (iPad / mobile)"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              touchControlsEnabled
                ? 'border-amber-500/70 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{touchControlsEnabled ? 'Touch On' : 'Touch Off'}</span>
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

          {gameState === 'PLAYING' && menuModal === 'NONE' && (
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

      {/* Main Playable Canvas Stage */}
      <div
        className="relative overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-900 shadow-lg select-none"
        onContextMenu={(e) => e.preventDefault()}
      >
        <canvas
          ref={canvasRef}
          onPointerMove={(e) =>
            engineRef.current?.handlePointerMove(e.clientX, e.clientY, e.pointerId)
          }
          onPointerDown={(e) => {
            if (gameState !== 'PLAYING' || menuModal !== 'NONE') return;
            e.preventDefault();
            engineRef.current?.handlePointerDown(e.clientX, e.clientY, e.pointerId);
          }}
          onPointerUp={(e) => engineRef.current?.handlePointerUp(e.pointerId)}
          onPointerCancel={(e) => engineRef.current?.handlePointerUp(e.pointerId)}
          className="block w-full h-[64svh] min-h-[420px] max-h-[720px] touch-none select-none"
        />

        {/* Minimal Unobtrusive Top Gameplay HUD */}
        {gameState === 'PLAYING' && menuModal === 'NONE' && (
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

        {/* Quiet Bottom Key Hint During First Seconds (Desktop) */}
        {gameState === 'PLAYING' &&
          menuModal === 'NONE' &&
          hud.elapsedSec < 4 &&
          !touchControlsEnabled && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4">
              <div className="rounded-lg bg-stone-950/75 px-3.5 py-1.5 text-xs font-medium text-stone-100 backdrop-blur-xs">
                {level.tip ?? 'A/D move · W/Space jump · E or Shift to Hook'}
              </div>
            </div>
          )}

        {/* Always-Accessible Hook Button on Desktop when Touch is Off */}
        {gameState === 'PLAYING' && menuModal === 'NONE' && !touchControlsEnabled && (
          <div className="pointer-events-none absolute bottom-4 right-4">
            <button
              type="button"
              {...bindTouchControl('hook')}
              aria-label="Hook"
              className={`pointer-events-auto h-12 px-5 rounded-xl border font-semibold text-xs inline-flex items-center gap-1.5 touch-none select-none whitespace-nowrap transition-colors ${
                pressedControls.hook
                  ? 'border-amber-200 bg-amber-400 text-stone-950 scale-95'
                  : hud.hasTarget
                    ? 'border-amber-200 bg-amber-500/95 text-stone-950 shadow-md'
                    : 'border-amber-300/50 bg-stone-950/70 text-amber-200'
              }`}
            >
              <Anchor className="w-4 h-4 pointer-events-none" aria-hidden="true" />
              <span>Hook (E / Shift)</span>
            </button>
          </div>
        )}

        {/* Multi-Touch Controls Overlay (iPad, Tablet & Mobile) */}
        {gameState === 'PLAYING' && menuModal === 'NONE' && touchControlsEnabled && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3 sm:p-5">
            <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                {...bindTouchControl('left')}
                aria-label="Move left"
                className={`h-14 w-16 sm:h-16 sm:w-20 rounded-2xl border text-white flex items-center justify-center touch-none select-none transition-colors ${
                  pressedControls.left
                    ? 'border-white/70 bg-stone-900/90 scale-95'
                    : 'border-white/25 bg-stone-950/60'
                }`}
              >
                <ArrowLeft className="w-6 h-6 sm:w-7 sm:h-7 pointer-events-none" aria-hidden="true" />
              </button>
              <button
                type="button"
                {...bindTouchControl('right')}
                aria-label="Move right"
                className={`h-14 w-16 sm:h-16 sm:w-20 rounded-2xl border text-white flex items-center justify-center touch-none select-none transition-colors ${
                  pressedControls.right
                    ? 'border-white/70 bg-stone-900/90 scale-95'
                    : 'border-white/25 bg-stone-950/60'
                }`}
              >
                <ArrowRight className="w-6 h-6 sm:w-7 sm:h-7 pointer-events-none" aria-hidden="true" />
              </button>
            </div>

            <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                {...bindTouchControl('hook')}
                aria-label="Hook"
                className={`h-14 px-5 sm:h-16 sm:px-7 rounded-2xl border font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 touch-none select-none whitespace-nowrap transition-colors ${
                  pressedControls.hook
                    ? 'border-amber-100 bg-amber-400 text-stone-950 scale-95'
                    : hud.hasTarget
                      ? 'border-amber-200 bg-amber-500 text-stone-950 shadow-md'
                      : 'border-amber-300/60 bg-amber-500/80 text-stone-950'
                }`}
              >
                <Anchor className="w-5 h-5 pointer-events-none" aria-hidden="true" />
                <span>Hook</span>
              </button>
              <button
                type="button"
                {...bindTouchControl('jump')}
                aria-label="Jump"
                className={`h-14 px-5 sm:h-16 sm:px-7 rounded-2xl border font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 touch-none select-none whitespace-nowrap transition-colors ${
                  pressedControls.jump
                    ? 'border-emerald-200 bg-emerald-500 text-white scale-95'
                    : 'border-emerald-300/60 bg-emerald-600/85 text-white'
                }`}
              >
                <span>Jump</span>
              </button>
            </div>
          </div>
        )}

        {/* TITLE MENU OVERLAY (PLAY · SKINS · SHOP) */}
        {gameState === 'TITLE_MENU' && menuModal === 'NONE' && (
          <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-stone-950/92 via-stone-950/50 to-stone-950/30 p-5 sm:p-8 overflow-y-auto">
            {/* Top row: District badge + Coins */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5 max-w-lg">
                <div className="font-mono text-xs text-amber-200">
                  District {level.order} of {HOOKSHOT_LEVELS.length} · {level.difficulty}
                </div>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                  {level.name}
                </h2>
                <p className="text-xs sm:text-sm text-stone-200 max-w-md leading-relaxed">
                  {level.subtitle}
                </p>
              </div>

              <div className="rounded-xl border border-amber-400/35 bg-stone-950/75 px-3.5 py-2 font-mono text-sm font-bold text-amber-300 inline-flex items-center gap-2 tabular-nums backdrop-blur-xs">
                <Coins className="w-4 h-4" aria-hidden="true" />
                <span>{progress.coins} Coins</span>
              </div>
            </div>

            {/* Center: Equipped Character + Web Preview strip */}
            <div className="my-4 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-stone-950/65 p-3 backdrop-blur-xs">
                <HookshotOutfitPreview outfit={equippedOutfit} size={68} />
                <div className="space-y-0.5 pr-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-stone-400">
                    Skin
                  </div>
                  <div className="text-sm font-bold text-white">{equippedOutfit.name}</div>
                  <div className="text-[11px] text-emerald-300">{equippedOutfit.materialLabel}</div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-stone-950/65 p-3 backdrop-blur-xs">
                <HookshotWebPreview webSkin={equippedWeb} width={116} height={68} animate />
                <div className="space-y-0.5 pr-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-stone-400">
                    Web Skin
                  </div>
                  <div className="text-sm font-bold text-white">{equippedWeb.name}</div>
                  <div className="text-[11px] text-amber-300">{equippedWeb.materialLabel}</div>
                </div>
              </div>
            </div>

            {/* Bottom: Play · Skins · Shop Primary Menu Actions */}
            <div className="flex flex-wrap items-end justify-between gap-4 pt-2">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => startDistrictRun()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-7 py-3.5 text-base font-bold text-white shadow-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                  <span>Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => openMenuModal('SKINS', 'outfits')}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-stone-900/85 hover:bg-stone-800 px-5 py-3.5 text-sm font-bold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Shirt className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  <span>Skins</span>
                </button>
                <button
                  type="button"
                  onClick={() => openMenuModal('SHOP', 'outfits')}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/90 hover:bg-amber-400 px-5 py-3.5 text-sm font-bold text-stone-950 transition-colors whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                  <span>Shop</span>
                </button>
              </div>

              <div className="space-y-1 text-left sm:text-right font-mono text-xs text-stone-300 tabular-nums">
                <div>
                  {touchControlsEnabled
                    ? 'Left/Right move · Jump · Hook button only'
                    : 'A/D move · W/Space jump · E/Shift Hook only'}
                </div>
                {levelRecord ? (
                  <div className="text-stone-200">
                    PB: <strong className="text-white">{formatHookshotTime(levelRecord.bestTimeSec)}</strong>{' '}
                    <span className={MEDAL_TEXT_CLASS[levelRecord.bestMedal]}>
                      · {MEDAL_LABEL[levelRecord.bestMedal]}
                    </span>
                  </div>
                ) : (
                  <div className="text-yellow-300">Gold {formatHookshotTime(level.medals.gold)}</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SKINS & SHOP OVERLAY */}
        {menuModal !== 'NONE' && (
          <div className="absolute inset-0 flex flex-col bg-stone-950/92 backdrop-blur-xs p-4 sm:p-6 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-900 border border-stone-700 text-amber-400">
                  {menuModal === 'SHOP' ? (
                    <ShoppingBag className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Shirt className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    {menuModal === 'SHOP' ? 'Hookshot Shop' : 'My Skins Locker'}
                  </h2>
                  <p className="text-xs text-stone-400">
                    {menuModal === 'SHOP'
                      ? 'Unlock textured outfits & custom web styles with Coins.'
                      : 'Equip your owned textured character & web skins.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 font-mono text-xs font-bold text-amber-300 inline-flex items-center gap-1.5 tabular-nums">
                  <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{progress.coins}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuModal('NONE')}
                  aria-label="Close menu"
                  className="rounded-lg border border-stone-700 bg-stone-900 p-2 text-stone-300 hover:bg-stone-800 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Category Tabs + Switch between Skins/Shop */}
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="inline-flex rounded-xl border border-stone-800 bg-stone-900 p-1">
                <button
                  type="button"
                  onClick={() => setCosmeticTab('outfits')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    cosmeticTab === 'outfits'
                      ? 'bg-emerald-600 text-white'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  <Shirt className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Character Skins ({HOOKSHOT_OUTFITS.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCosmeticTab('webs')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    cosmeticTab === 'webs'
                      ? 'bg-amber-500 text-stone-950'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Web Skins ({HOOKSHOT_WEB_SKINS.length})</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {shopNotice && (
                  <span className="font-mono text-xs text-amber-300">{shopNotice}</span>
                )}
                <button
                  type="button"
                  onClick={() => setMenuModal(menuModal === 'SHOP' ? 'SKINS' : 'SHOP')}
                  className="rounded-lg border border-stone-700 bg-stone-900 hover:bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-200 transition-colors whitespace-nowrap"
                >
                  {menuModal === 'SHOP' ? 'Open Skins' : 'Open Shop'}
                </button>
              </div>
            </div>

            {/* Cards Grid */}
            <div className="flex-1 overflow-y-auto pr-1">
              {cosmeticTab === 'outfits' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-2">
                  {HOOKSHOT_OUTFITS.filter((fit) =>
                    menuModal === 'SKINS' ? isOutfitOwned(fit.id) : true
                  ).map((fit) => {
                    const owned = isOutfitOwned(fit.id);
                    const equipped = outfitId === fit.id;
                    const canAfford = progress.coins >= fit.priceCoins;
                    return (
                      <div
                        key={fit.id}
                        className={`flex flex-col gap-3 rounded-xl border p-3 transition-colors ${
                          equipped
                            ? 'border-emerald-500 bg-emerald-950/35'
                            : 'border-stone-800 bg-stone-900/85'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <HookshotOutfitPreview outfit={fit} size={74} />
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-sm font-bold text-white truncate">{fit.name}</div>
                            <div className="text-[11px] text-amber-300/90 leading-snug">
                              {fit.materialLabel}
                            </div>
                          </div>
                        </div>

                        {equipped ? (
                          <div className="mt-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600/25 border border-emerald-500/50 py-2 text-xs font-semibold text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Equipped</span>
                          </div>
                        ) : owned ? (
                          <button
                            type="button"
                            onClick={() => handleEquipOutfit(fit.id)}
                            className="mt-auto w-full rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 py-2 text-xs font-semibold text-white transition-colors"
                          >
                            Equip
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => handleBuyOutfit(fit.id, fit.priceCoins, fit.name)}
                            className={`mt-auto w-full inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                              canAfford
                                ? 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                                : 'bg-stone-800 text-stone-400 border border-stone-700 cursor-not-allowed'
                            }`}
                          >
                            <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Buy · {fit.priceCoins}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-2">
                  {HOOKSHOT_WEB_SKINS.filter((web) =>
                    menuModal === 'SKINS' ? isWebOwned(web.id) : true
                  ).map((web) => {
                    const owned = isWebOwned(web.id);
                    const equipped = webId === web.id;
                    const canAfford = progress.coins >= web.priceCoins;
                    return (
                      <div
                        key={web.id}
                        className={`flex flex-col gap-3 rounded-xl border p-3 transition-colors ${
                          equipped
                            ? 'border-amber-400 bg-amber-950/30'
                            : 'border-stone-800 bg-stone-900/85'
                        }`}
                      >
                        <HookshotWebPreview
                          webSkin={web}
                          width={240}
                          height={66}
                          animate={equipped}
                          className="w-full"
                        />
                        <div className="space-y-0.5">
                          <div className="text-sm font-bold text-white truncate">{web.name}</div>
                          <div className="text-[11px] text-amber-300/90">{web.materialLabel}</div>
                        </div>

                        {equipped ? (
                          <div className="mt-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 py-2 text-xs font-semibold text-amber-300">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Equipped</span>
                          </div>
                        ) : owned ? (
                          <button
                            type="button"
                            onClick={() => handleEquipWeb(web.id)}
                            className="mt-auto w-full rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 py-2 text-xs font-semibold text-white transition-colors"
                          >
                            Equip
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => handleBuyWeb(web.id, web.priceCoins, web.name)}
                            className={`mt-auto w-full inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                              canAfford
                                ? 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                                : 'bg-stone-800 text-stone-400 border border-stone-700 cursor-not-allowed'
                            }`}
                          >
                            <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Buy · {web.priceCoins}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PAUSE OVERLAY */}
        {gameState === 'PAUSED' && menuModal === 'NONE' && (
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
                  onClick={() => openMenuModal('SKINS', 'outfits')}
                  className="w-full rounded-xl border border-stone-700 bg-stone-800 hover:bg-stone-700 py-2.5 px-4 text-sm font-semibold text-emerald-300 transition-colors"
                >
                  Skins & Webs
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuModal('NONE');
                    setGameState('TITLE_MENU');
                  }}
                  className="w-full rounded-xl py-2 px-4 text-xs font-medium text-stone-300 hover:text-white transition-colors"
                >
                  Back to Menu
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ROUND SUMMARY OVERLAY */}
        {gameState === 'ROUND_SUMMARY' && lastResult && menuModal === 'NONE' && (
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
                  <div
                    className={`inline-flex items-center gap-1.5 text-sm font-bold ${MEDAL_TEXT_CLASS[lastResult.medal]}`}
                  >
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

              <div className="grid grid-cols-4 gap-2 border-y border-stone-800 py-4 font-mono tabular-nums">
                <div>
                  <div className="text-[11px] text-stone-400">Airmail</div>
                  <div className="text-sm font-bold text-amber-300">
                    {lastResult.parcelsCollected}/{lastResult.parcelsTotal}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-stone-400">Speed</div>
                  <div className="text-sm font-bold text-white">{lastResult.peakSpeedKmh} km/h</div>
                </div>
                <div>
                  <div className="text-[11px] text-stone-400">Coins</div>
                  <div className="text-sm font-bold text-amber-300">+{lastResult.coinsEarned}</div>
                </div>
                <div>
                  <div className="text-[11px] text-stone-400">XP</div>
                  <div className="text-sm font-bold text-emerald-400">+{lastResult.xpEarned}</div>
                </div>
              </div>

              {lastResult.pbDeltaSec !== null && !lastResult.isNewBest && (
                <div className="text-xs text-stone-400 font-mono tabular-nums">
                  {lastResult.pbDeltaSec > 0
                    ? `+${lastResult.pbDeltaSec.toFixed(2)}s behind Personal Best`
                    : 'Matched Personal Best'}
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
                    <span>Menu</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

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
