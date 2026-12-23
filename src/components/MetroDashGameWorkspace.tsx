import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Flame,
  Magnet,
  Maximize2,
  Minimize2,
  Music,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShoppingBag,
  Sparkles,
  TrainFront,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { MetroDashEngine } from '../metrodash/metroEngine';
import {
  METRO_DASH_HOVERBOARD_COST,
  METRO_DASH_SKINS,
  type MetroDashHudSnapshot,
  type MetroDashPowerUpKind,
  type MetroDashProgressStats,
  type MetroDashSkinId,
} from '../types/metrodash';
import { useFullscreen } from '../hooks/useFullscreen';
import { metroDashAudio } from '../utils/metroDashAudio';
import {
  buyMetroDashHoverboard,
  loadMetroDashProgress,
  purchaseOrEquipMetroDashSkin,
  recordMetroDashRun,
  saveMetroDashAudioPrefs,
} from '../utils/storage';

interface MetroDashGameWorkspaceProps {
  onBackToHub: () => void;
}

const DEFAULT_HUD: MetroDashHudSnapshot = {
  phase: 'menu',
  score: 0,
  distanceM: 0,
  coins: 0,
  multiplier: 1,
  speedKmh: 48,
  hoverboards: 0,
  hoverboardActive: false,
  inspectorClose: false,
  activePowerUps: [],
  crashReason: null,
  isNewBest: false,
};

const POWERUP_META: Record<
  MetroDashPowerUpKind,
  { label: string; barClass: string; Icon: React.FC<{ className?: string }> }
> = {
  magnet: { label: 'Magnet', barClass: 'bg-sky-400', Icon: Magnet },
  jetpack: { label: 'Jetpack', barClass: 'bg-amber-400', Icon: Flame },
  sneakers: { label: 'Sneaker', barClass: 'bg-emerald-400', Icon: Zap },
  multiplier: { label: '2× Punkte', barClass: 'bg-violet-400', Icon: Sparkles },
  hoverboard: { label: 'Hoverboard', barClass: 'bg-teal-400', Icon: Shield },
};

const CRASH_HEADLINES: Record<'train' | 'barrier' | 'caught', string> = {
  train: 'Vom Zug erfasst',
  barrier: 'Hindernis getroffen',
  caught: 'Vom Kontrolleur erwischt',
};

type ShopTab = 'boards' | 'skins';

export const MetroDashGameWorkspace: React.FC<MetroDashGameWorkspaceProps> = ({
  onBackToHub,
}) => {
  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MetroDashEngine | null>(null);

  const [progress, setProgress] = useState<MetroDashProgressStats>(() =>
    loadMetroDashProgress()
  );
  const [hud, setHud] = useState<MetroDashHudSnapshot>(() => ({
    ...DEFAULT_HUD,
    hoverboards: loadMetroDashProgress().hoverboards,
  }));
  const [shopOpen, setShopOpen] = useState(false);
  const [shopTab, setShopTab] = useState<ShopTab>('boards');
  const [recordsOpen, setRecordsOpen] = useState(false);

  const progressRef = useRef(progress);
  progressRef.current = progress;

  const swipeStartRef = useRef<{ x: number; y: number; ts: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  // Sync audio prefs to synth
  useEffect(() => {
    metroDashAudio.setPreferences(progress.soundEnabled, progress.musicEnabled);
  }, [progress.soundEnabled, progress.musicEnabled]);

  // Mount Three.js engine once
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;
    const initial = progressRef.current;
    metroDashAudio.setPreferences(initial.soundEnabled, initial.musicEnabled);

    const engine = new MetroDashEngine(
      host,
      initial.hoverboards,
      initial.equippedSkin,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onRunEnd: (result) => {
          const { progress: next, isNewBest } = recordMetroDashRun(result);
          setProgress(next);
          return { isNewBest };
        },
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartRun = useCallback(() => {
    metroDashAudio.unlock();
    setShopOpen(false);
    setRecordsOpen(false);
    const cur = progressRef.current;
    engineRef.current?.startRun(cur.hoverboards, cur.equippedSkin);
  }, []);

  const openShop = useCallback((tab: ShopTab) => {
    setRecordsOpen(false);
    setShopTab(tab);
    setShopOpen(true);
  }, []);

  const openRecords = useCallback(() => {
    setShopOpen(false);
    setRecordsOpen(true);
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleActivateHoverboard = useCallback(() => {
    metroDashAudio.unlock();
    engineRef.current?.activateHoverboard();
  }, []);

  const handleToggleSound = useCallback(() => {
    metroDashAudio.unlock();
    const cur = progressRef.current;
    const next = saveMetroDashAudioPrefs(!cur.soundEnabled, cur.musicEnabled);
    setProgress(next);
  }, []);

  const handleToggleMusic = useCallback(() => {
    metroDashAudio.unlock();
    const cur = progressRef.current;
    const next = saveMetroDashAudioPrefs(cur.soundEnabled, !cur.musicEnabled);
    setProgress(next);
  }, []);

  const handleBuyHoverboard = useCallback(() => {
    metroDashAudio.unlock();
    const next = buyMetroDashHoverboard(1);
    if (!next) return;
    metroDashAudio.playPurchase();
    setProgress(next);
    engineRef.current?.setHoverboards(next.hoverboards);
    setHud((prev) => ({ ...prev, hoverboards: next.hoverboards }));
  }, []);

  const handleSkinAction = useCallback((skinId: MetroDashSkinId) => {
    metroDashAudio.unlock();
    const next = purchaseOrEquipMetroDashSkin(skinId);
    if (!next) return;
    metroDashAudio.playPurchase();
    setProgress(next);
    engineRef.current?.setSkin(next.equippedSkin);
  }, []);

  // Keyboard controls (Hoverboard is activated strictly via double-click / double-tap in game)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      const phase = hud.phase;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        if (phase === 'playing') {
          e.preventDefault();
          engine.moveLane(-1);
        }
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        if (phase === 'playing') {
          e.preventDefault();
          engine.moveLane(1);
        }
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        if (phase === 'playing') {
          e.preventDefault();
          engine.jump();
        } else if (
          (phase === 'menu' || phase === 'gameover') &&
          !shopOpen &&
          !recordsOpen &&
          e.code === 'Space'
        ) {
          e.preventDefault();
          handleStartRun();
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        if (phase === 'playing') {
          e.preventDefault();
          engine.roll();
        }
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (shopOpen) {
          e.preventDefault();
          setShopOpen(false);
        } else if (recordsOpen) {
          e.preventDefault();
          setRecordsOpen(false);
        } else if (phase === 'playing' || phase === 'paused') {
          e.preventDefault();
          engine.togglePause();
        }
      } else if (e.code === 'KeyF') {
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase, shopOpen, recordsOpen, handleStartRun, toggleFullscreen]);

  // Touch swipe & double-tap gestures on playfield
  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (hud.phase !== 'playing') return;
      const t = e.touches[0];
      if (!t) return;
      const now = performance.now();
      if (now - lastTapRef.current < 280) {
        handleActivateHoverboard();
        lastTapRef.current = 0;
      } else {
        lastTapRef.current = now;
      }
      swipeStartRef.current = { x: t.clientX, y: t.clientY, ts: now };
    },
    [hud.phase, handleActivateHoverboard]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (hud.phase !== 'playing') return;
      const start = swipeStartRef.current;
      const t = e.touches[0];
      if (!start || !t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (Math.max(absX, absY) < 26) return;

      e.preventDefault();
      if (absX > absY) {
        engineRef.current?.moveLane(dx > 0 ? 1 : -1);
      } else if (dy < 0) {
        engineRef.current?.jump();
      } else {
        engineRef.current?.roll();
      }
      swipeStartRef.current = null;
    },
    [hud.phase]
  );

  const handleTouchEnd = useCallback(() => {
    swipeStartRef.current = null;
  }, []);

  // Mouse double-click activates purchased Hoverboard during gameplay
  const handleDoubleClickPlayfield = useCallback(() => {
    if (hud.phase !== 'playing') return;
    handleActivateHoverboard();
  }, [hud.phase, handleActivateHoverboard]);

  const canBuyHoverboard =
    progress.totalCoins >= METRO_DASH_HOVERBOARD_COST && progress.hoverboards < 99;

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden select-none bg-[#88c9f2] ${
        isFullscreen
          ? 'fixed inset-0 z-50 h-screen'
          : 'h-[calc(100dvh-4.25rem)] min-h-[520px] rounded-2xl border border-stone-200/80 dark:border-stone-800/80'
      }`}
    >
      {/* Isolated WebGL canvas host */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Swipe & double-click gesture layer during active play */}
      {hud.phase === 'playing' && (
        <div
          className="absolute inset-0 z-10 touch-none"
          data-touch-control="true"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onDoubleClick={handleDoubleClickPlayfield}
        />
      )}

      {/* Top HUD Bar (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4">
        {/* Left: Score/Highscore & Coins */}
        {hud.phase === 'menu' ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-white/25 bg-stone-950/70 px-3 py-1.5 text-white shadow-md">
              <Trophy className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
              <div className="leading-tight">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-300">
                  Rekord
                </div>
                <div className="font-mono text-sm font-extrabold tabular-nums">
                  {progress.highScore.toLocaleString('de-DE')}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-stone-950/70 px-3 py-2 text-amber-300 shadow-md">
              <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-mono text-sm font-bold tabular-nums">
                {progress.totalCoins.toLocaleString('de-DE')}
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-stone-950/70 px-3 py-2 text-teal-300 shadow-md">
              <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-mono text-sm font-bold tabular-nums">
                {progress.hoverboards}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-white/20 bg-stone-950/75 px-3.5 py-2 text-white">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-xl sm:text-2xl font-extrabold leading-none tabular-nums">
                  {hud.score.toLocaleString('de-DE')}
                </span>
                {hud.multiplier > 1 && (
                  <span className="rounded-md bg-violet-500 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                    {hud.multiplier}×
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px] font-medium text-stone-300 tabular-nums">
                <span>{hud.distanceM.toLocaleString('de-DE')} m</span>
                <span aria-hidden="true">·</span>
                <span>{hud.speedKmh} km/h</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-stone-950/75 px-3 py-2 text-amber-300">
              <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-mono text-sm font-bold tabular-nums">
                {hud.phase === 'playing' || hud.phase === 'paused'
                  ? hud.coins.toLocaleString('de-DE')
                  : progress.totalCoins.toLocaleString('de-DE')}
              </span>
            </div>

            {hud.phase === 'playing' && hud.inspectorClose && (
              <div className="rounded-xl border border-rose-400/50 bg-rose-950/85 px-3 py-1.5 text-xs font-semibold text-rose-100 whitespace-nowrap">
                Kontrolleur dicht dran!
              </div>
            )}
          </div>
        )}

        {/* Right: Audio, Fullscreen, Pause, Hub */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={progress.soundEnabled ? 'Sound ausschalten' : 'Sound einschalten'}
            title={progress.soundEnabled ? 'SFX an' : 'SFX aus'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-stone-950/75 text-white hover:bg-stone-900 transition-colors"
          >
            {progress.soundEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-stone-400" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleMusic}
            aria-label={progress.musicEnabled ? 'Musik ausschalten' : 'Musik einschalten'}
            title={progress.musicEnabled ? 'Musik an' : 'Musik aus'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-stone-950/75 hover:bg-stone-900 transition-colors ${
              progress.musicEnabled ? 'text-emerald-300' : 'text-stone-400'
            }`}
          >
            <Music className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild'}
            title={isFullscreen ? 'Vollbild beenden' : 'Vollbild'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-stone-950/75 text-white hover:bg-stone-900 transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {(hud.phase === 'playing' || hud.phase === 'paused') && (
            <button
              type="button"
              onClick={handleTogglePause}
              aria-label={hud.phase === 'paused' ? 'Fortsetzen' : 'Pause'}
              title={hud.phase === 'paused' ? 'Fortsetzen (P)' : 'Pause (P)'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-stone-950/75 text-white hover:bg-stone-900 transition-colors"
            >
              {hud.phase === 'paused' ? (
                <Play className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Pause className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-stone-950/75 px-3 text-xs font-semibold text-white hover:bg-stone-900 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Hub</span>
          </button>
        </div>
      </div>

      {/* Bottom HUD during active play */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 p-3 sm:p-4">
          {/* Active Power-Ups */}
          <div className="flex flex-col gap-1.5 min-w-[140px] max-w-[200px]">
            {hud.activePowerUps.map((p) => {
              const meta = POWERUP_META[p.kind];
              const pct = Math.max(
                0,
                Math.min(100, (p.remainingSec / Math.max(0.1, p.durationSec)) * 100)
              );
              const { Icon } = meta;
              return (
                <div
                  key={p.kind}
                  className="rounded-lg border border-white/15 bg-stone-950/75 px-2.5 py-1.5 text-white"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{meta.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-stone-300">
                      {Math.ceil(p.remainingSec)}s
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full rounded-full ${meta.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Hoverboard Inventory Indicator (activated strictly by double-click / double-tap) */}
          <div className="flex flex-col items-end gap-1">
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums ${
                hud.hoverboardActive
                  ? 'border-teal-300/80 bg-teal-600/90 text-white'
                  : hud.hoverboards > 0
                  ? 'border-white/25 bg-stone-950/75 text-teal-200'
                  : 'border-white/15 bg-stone-950/60 text-stone-300'
              }`}
            >
              <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{hud.hoverboards}</span>
            </div>
            <span className="text-[11px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] whitespace-nowrap">
              {hud.hoverboardActive
                ? 'Hoverboard aktiv'
                : hud.hoverboards > 0
                ? 'Doppelklick: Hoverboard'
                : 'Boards im Shop'}
            </span>
          </div>
        </div>
      )}

      {/* Live Full-Screen Arcade Menu (like the real game — zero dark modal covering the 3D scene!) */}
      {hud.phase === 'menu' && !shopOpen && !recordsOpen && (
        <div className="absolute inset-0 z-10 flex flex-col justify-between pt-16 sm:pt-20">
          {/* Open clickable playfield behind title to start instantly on tap */}
          <button
            type="button"
            onClick={handleStartRun}
            aria-label="Tippen zum Spielen"
            className="flex flex-1 flex-col items-center justify-start pt-2 sm:pt-4 focus:outline-none cursor-pointer"
          >
            <div className="flex flex-col items-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-stone-950/55 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-300 shadow-md">
                <TrainFront className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Endless Runner</span>
              </div>
              <h1 className="mt-2 font-display text-4xl sm:text-6xl font-black uppercase tracking-tight text-white drop-shadow-[0_5px_0_rgba(15,23,42,0.85)]">
                Metro <span className="text-amber-300">Dash</span>
              </h1>
              <span className="mt-1 text-xs sm:text-sm font-bold tracking-wide text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
                Tippen zum Starten
              </span>
            </div>
          </button>

          {/* Bottom Docked Navigation Bar (like Subway Surfers) */}
          <div className="pointer-events-auto inset-x-0 px-3 pb-3 sm:px-5 sm:pb-5">
            <div className="mx-auto flex max-w-2xl items-end justify-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={openRecords}
                className="flex flex-1 max-w-[116px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-white/35 bg-sky-600/95 px-2 py-2.5 text-white shadow-lg hover:bg-sky-500 active:scale-95 transition-all whitespace-nowrap"
              >
                <Trophy className="h-5 w-5 text-amber-200" aria-hidden="true" />
                <span className="text-[11px] font-extrabold uppercase tracking-wide">
                  Rekorde
                </span>
              </button>

              <button
                type="button"
                onClick={() => openShop('boards')}
                className="flex flex-1 max-w-[116px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-white/35 bg-amber-500/95 px-2 py-2.5 text-stone-950 shadow-lg hover:bg-amber-400 active:scale-95 transition-all whitespace-nowrap"
              >
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px] font-extrabold uppercase tracking-wide">
                  Shop
                </span>
              </button>

              <button
                type="button"
                onClick={handleStartRun}
                className="flex flex-[1.5] max-w-[190px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-emerald-200 bg-emerald-500 px-4 py-3.5 text-stone-950 shadow-xl hover:bg-emerald-400 active:scale-95 transition-all whitespace-nowrap"
              >
                <div className="flex items-center gap-1.5">
                  <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                  <span className="font-display text-base sm:text-lg font-black uppercase tracking-wide">
                    Spielen
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openShop('skins')}
                className="flex flex-1 max-w-[116px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-white/35 bg-violet-600/95 px-2 py-2.5 text-white shadow-lg hover:bg-violet-500 active:scale-95 transition-all whitespace-nowrap"
              >
                <Palette className="h-5 w-5 text-violet-200" aria-hidden="true" />
                <span className="text-[11px] font-extrabold uppercase tracking-wide">
                  Skins
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Records Modal */}
      {recordsOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-stone-950/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/20 bg-stone-950/95 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-300" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold">Rekorde &amp; Infos</h2>
              </div>
              <button
                type="button"
                onClick={() => setRecordsOpen(false)}
                aria-label="Schließen"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[11px] text-stone-400">Highscore</div>
                  <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                    {progress.highScore.toLocaleString('de-DE')}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[11px] text-stone-400">Beste Distanz</div>
                  <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                    {progress.bestDistanceM.toLocaleString('de-DE')} m
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[11px] text-stone-400">Läufe</div>
                  <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                    {progress.totalRuns.toLocaleString('de-DE')}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[11px] text-stone-400">Hoverboards</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-teal-300 tabular-nums">
                    {progress.hoverboards}
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs text-stone-300 space-y-1.5">
                <div className="font-bold text-white">Steuerung</div>
                <div>Wischen / WASD / Pfeile: Spur, Sprung, Rolle</div>
                <div>Doppelklick / Doppeltipp im Spiel: Gekauftes Hoverboard</div>
                <div>Auf Zugdächer: Über Rampen oder mit Super-Sneakern</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Paused Overlay */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/60 p-4">
          <div className="w-full max-w-xs rounded-2xl border border-white/20 bg-stone-950/90 p-6 text-center text-white shadow-2xl">
            <h2 className="font-display text-2xl font-extrabold">Pausiert</h2>
            <p className="mt-1 text-xs text-stone-300 tabular-nums">
              {hud.score.toLocaleString('de-DE')} Punkte · {hud.distanceM} m
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleTogglePause}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 px-4 text-sm font-bold text-stone-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Weiter</span>
              </button>
              <button
                type="button"
                onClick={handleStartRun}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 py-2.5 px-4 text-sm font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Neu starten</span>
              </button>
              <button
                type="button"
                onClick={onBackToHub}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 py-2.5 px-4 text-sm font-medium text-stone-300 hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Zurück zum Hub</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud.phase === 'gameover' && !shopOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/65 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/20 bg-stone-950/92 p-6 text-center text-white shadow-2xl">
            {hud.isNewBest && (
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-400/20 px-2.5 py-1 text-xs font-bold text-amber-300">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>NEUER REKORD</span>
              </div>
            )}
            <h2 className="font-display text-2xl font-extrabold">
              {hud.crashReason ? CRASH_HEADLINES[hud.crashReason] : 'Lauf beendet'}
            </h2>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="text-[11px] text-stone-400">Punkte</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                  {hud.score.toLocaleString('de-DE')}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="text-[11px] text-stone-400">Distanz</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                  {hud.distanceM.toLocaleString('de-DE')} m
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="text-[11px] text-stone-400">Münzen</div>
                <div className="mt-0.5 font-mono text-base font-bold text-amber-300 tabular-nums">
                  +{hud.coins.toLocaleString('de-DE')}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleStartRun}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 px-4 text-sm font-bold text-stone-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Nochmal spielen</span>
              </button>
              <button
                type="button"
                onClick={() => openShop('boards')}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 py-2.5 px-4 text-sm font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
              >
                <ShoppingBag className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>Shop &amp; Skins</span>
              </button>
              <button
                type="button"
                onClick={onBackToHub}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 py-2 px-4 text-sm font-medium text-stone-300 hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Zum Hub</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shop & Skins Overlay */}
      {shopOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-stone-950/75 p-4">
          <div className="flex max-h-[90%] w-full max-w-md flex-col rounded-2xl border border-white/20 bg-stone-950/95 text-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2">
                {shopTab === 'boards' ? (
                  <ShoppingBag className="h-5 w-5 text-amber-300" aria-hidden="true" />
                ) : (
                  <Palette className="h-5 w-5 text-violet-300" aria-hidden="true" />
                )}
                <h2 className="font-display text-lg font-bold">
                  {shopTab === 'boards' ? 'Shop' : 'Skins'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-400/15 px-2.5 py-1 font-mono text-sm font-bold text-amber-300 tabular-nums">
                  <Coins className="h-4 w-4" aria-hidden="true" />
                  {progress.totalCoins.toLocaleString('de-DE')}
                </div>
                <button
                  type="button"
                  onClick={() => setShopOpen(false)}
                  aria-label="Schließen"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-2 gap-1.5 border-b border-white/10 p-3">
              <button
                type="button"
                onClick={() => setShopTab('boards')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                  shopTab === 'boards'
                    ? 'bg-amber-400 text-stone-950'
                    : 'bg-white/5 text-stone-300 hover:bg-white/10'
                }`}
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hoverboards</span>
              </button>
              <button
                type="button"
                onClick={() => setShopTab('skins')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                  shopTab === 'skins'
                    ? 'bg-violet-500 text-white'
                    : 'bg-white/5 text-stone-300 hover:bg-white/10'
                }`}
              >
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Runner-Skins</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {shopTab === 'boards' ? (
                <>
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-teal-400/30 bg-teal-500/10 p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300 shrink-0">
                        <Shield className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-sm font-bold">Hoverboard</div>
                        <div className="text-xs text-stone-300 tabular-nums">
                          Bestand: {progress.hoverboards}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleBuyHoverboard}
                      disabled={!canBuyHoverboard}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors whitespace-nowrap tabular-nums ${
                        canBuyHoverboard
                          ? 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                          : 'bg-white/10 text-stone-500 cursor-not-allowed'
                      }`}
                    >
                      <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{METRO_DASH_HOVERBOARD_COST}</span>
                    </button>
                  </div>
                  <p className="text-xs text-stone-400 leading-relaxed">
                    Hoverboards gibt es nur hier im Shop. Im Spiel einfach{' '}
                    <strong className="text-white">doppelklicken oder doppeltippen</strong>, um ein Board als Schutzschild zu aktivieren.
                  </p>
                </>
              ) : (
                <div className="space-y-2">
                  {METRO_DASH_SKINS.map((skin) => {
                    const unlocked = progress.unlockedSkins.includes(skin.id);
                    const equipped = progress.equippedSkin === skin.id;
                    const canBuy = progress.totalCoins >= skin.costCoins;
                    return (
                      <div
                        key={skin.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                          equipped
                            ? 'border-emerald-400/60 bg-emerald-500/10'
                            : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 shrink-0 overflow-hidden">
                            <span
                              className="h-full w-1/2"
                              style={{ backgroundColor: skin.hoodieHex }}
                            />
                            <span
                              className="h-full w-1/2"
                              style={{ backgroundColor: skin.boardHex }}
                            />
                          </div>
                          <div>
                            <div className="text-sm font-bold">{skin.name}</div>
                            <div className="text-xs text-stone-400">
                              {equipped
                                ? 'Ausgerüstet'
                                : unlocked
                                ? 'Freigeschaltet'
                                : `${skin.costCoins} Münzen`}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSkinAction(skin.id)}
                          disabled={!unlocked && !canBuy}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                            equipped
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : unlocked
                              ? 'bg-white/15 text-white hover:bg-white/25'
                              : canBuy
                              ? 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                              : 'bg-white/10 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          {equipped ? (
                            <>
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Aktiv</span>
                            </>
                          ) : unlocked ? (
                            <span>Ausrüsten</span>
                          ) : (
                            <>
                              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{skin.costCoins}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-white/10 px-5 py-3.5 flex justify-end">
              <button
                type="button"
                onClick={() => setShopOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-stone-950 hover:bg-stone-200 transition-colors whitespace-nowrap"
              >
                <span>Fertig</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
