import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  Coins,
  Crown,
  Flame,
  Gamepad2,
  Heart,
  Lock,
  Maximize2,
  Minimize2,
  Music,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Snowflake,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { PIXELPFAD_LEVELS } from '../data/pixelpfadLevels';
import { PixelpfadEngine } from '../engine/pixelpfadEngine';
import { useFullscreen } from '../hooks/useFullscreen';
import type {
  PixelpfadBiome,
  PixelpfadGameState,
  PixelpfadHudSnapshot,
  PixelpfadProgressStats,
} from '../types/pixelpfad';
import { pixelpfadAudio } from '../utils/pixelpfadAudio';
import {
  loadPixelpfadProgress,
  recordPixelpfadGameOver,
  recordPixelpfadLevelComplete,
  savePixelpfadAudioPrefs,
} from '../utils/storage';

interface PixelpfadGameWorkspaceProps {
  onBackToHub: () => void;
}

const INITIAL_HUD: PixelpfadHudSnapshot = {
  gameState: 'TITLE_MENU',
  levelIndex: 0,
  worldLabel: '1-1',
  levelName: 'Sonnenwiese',
  biome: 'meadow',
  inBonus: false,
  bonusFound: false,
  nearWarp: false,
  score: 0,
  highScore: 0,
  coins: 0,
  levelCoins: 0,
  levelCoinTotal: 25,
  lives: 3,
  maxLives: 5,
  timeLeft: 260,
  powerState: 'small',
  starTimeLeft: 0,
  jumpTimeLeft: 0,
  magnetTimeLeft: 0,
  speedTimeLeft: 0,
  megaTimeLeft: 0,
  miniTimeLeft: 0,
  dashCooldownRatio: 0,
  enemiesDefeated: 0,
  checkpointReached: false,
  progressPct: 0,
  comboCount: 0,
  bossActive: false,
  bossDefeated: false,
  bossName: '',
  bossHp: 0,
  bossMaxHp: 0,
  clearTimeBonus: 0,
  clearCoinBonus: 0,
  clearStars: 0,
  isNewBest: false,
  musicEnabled: true,
  sfxEnabled: true,
};

type TouchAction = 'left' | 'right' | 'down' | 'jump' | 'dash' | 'power';

const BIOME_LABEL: Record<PixelpfadBiome, string> = {
  meadow: 'Grasland',
  cave: 'Höhle',
  desert: 'Wüste',
  ice: 'Eiswelt',
};

const WORLD_ORDER: PixelpfadBiome[] = ['meadow', 'cave', 'desert', 'ice'];

export const PixelpfadGameWorkspace: React.FC<PixelpfadGameWorkspaceProps> = ({
  onBackToHub,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PixelpfadEngine | null>(null);

  const [progress, setProgress] = useState<PixelpfadProgressStats>(() => loadPixelpfadProgress());
  const [selectedWorld, setSelectedWorld] = useState<PixelpfadBiome | null>(null);
  const [hud, setHud] = useState<PixelpfadHudSnapshot>(() => {
    const p = loadPixelpfadProgress();
    return {
      ...INITIAL_HUD,
      highScore: p.highScore,
      musicEnabled: p.musicEnabled,
      sfxEnabled: p.sfxEnabled,
    };
  });

  // Detect touch devices for automatic mobile controls
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      window.innerWidth <= 920
    );
  });

  // Multi-touch pointer tracking
  const activePointersRef = useRef<Map<number, TouchAction>>(new Map());
  const dpadRef = useRef<HTMLDivElement>(null);
  const [pressedActions, setPressedActions] = useState<Record<TouchAction, boolean>>({
    left: false,
    right: false,
    down: false,
    jump: false,
    dash: false,
    power: false,
  });

  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();

  const syncTouchToEngine = useCallback(
    (triggerPressed?: TouchAction) => {
      const actions = new Set(activePointersRef.current.values());
      const nextState: Record<TouchAction, boolean> = {
        left: actions.has('left'),
        right: actions.has('right'),
        down: actions.has('down'),
        jump: actions.has('jump'),
        dash: actions.has('dash'),
        power: actions.has('power'),
      };
      setPressedActions(nextState);
      engineRef.current?.setInput({
        left: nextState.left,
        right: nextState.right,
        down: nextState.down,
        jumpHeld: nextState.jump,
        dashHeld: nextState.dash,
        ...(triggerPressed === 'jump' ? { jumpPressed: true } : {}),
        ...(triggerPressed === 'dash' ? { dashPressed: true } : {}),
        ...(triggerPressed === 'power' ? { powerPressed: true } : {}),
      });
    },
    []
  );

  // Initialize Canvas Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const saved = loadPixelpfadProgress();
    pixelpfadAudio.setSettings(saved.musicEnabled, saved.sfxEnabled);

    const engine = new PixelpfadEngine(canvas, saved.highScore, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onLevelComplete: (payload) => {
        const next = recordPixelpfadLevelComplete(payload);
        setProgress(next.progress);
        engine.setHighScore(next.progress.highScore);
      },
      onGameOver: (payload) => {
        const next = recordPixelpfadGameOver(payload);
        setProgress(next.progress);
        engine.setHighScore(next.progress.highScore);
      },
    });

    engineRef.current = engine;
    engine.startLoop();

    const handleResize = () => engine.resize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    const resizeObserver = new ResizeObserver(() => engine.resize());
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      engine.stopLoop();
      pixelpfadAudio.stopMusic();
      engineRef.current = null;
    };
  }, []);

  // Re-measure canvas on fullscreen change
  useEffect(() => {
    const t = window.setTimeout(() => engineRef.current?.resize(), 60);
    return () => window.clearTimeout(t);
  }, [isFullscreen]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const engine = engineRef.current;
      if (!engine) return;

      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (code === 'KeyP' || code === 'Escape') {
        if (hud.gameState === 'PLAYING') {
          engine.setGameState('PAUSED');
        } else if (hud.gameState === 'PAUSED') {
          engine.setGameState('PLAYING');
        } else if (hud.gameState === 'LEVEL_SELECT') {
          engine.setGameState('TITLE_MENU');
        }
        return;
      }

      if (code === 'KeyM') {
        toggleMusic();
        return;
      }

      if (code === 'KeyR' && (hud.gameState === 'PLAYING' || hud.gameState === 'PAUSED' || hud.gameState === 'GAME_OVER')) {
        engine.restartLevel();
        return;
      }

      if (hud.gameState !== 'PLAYING') {
        if (code === 'Enter' || code === 'Space') {
          if (hud.gameState === 'TITLE_MENU') {
            engine.startLevel(0, true);
          } else if (hud.gameState === 'GAME_OVER') {
            engine.restartLevel();
          } else if (hud.gameState === 'LEVEL_COMPLETE') {
            engine.nextLevel();
          }
        }
        return;
      }

      if (code === 'ArrowLeft' || code === 'KeyA') {
        engine.setInput({ left: true });
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        engine.setInput({ right: true });
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        engine.setInput({ down: true });
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        if (!e.repeat) {
          engine.setInput({ jumpHeld: true, jumpPressed: true });
        } else {
          engine.setInput({ jumpHeld: true });
        }
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        if (!e.repeat) {
          engine.setInput({ dashHeld: true, dashPressed: true });
        } else {
          engine.setInput({ dashHeld: true });
        }
      } else if (code === 'KeyE' || code === 'KeyX' || code === 'KeyF') {
        if (!e.repeat) {
          engine.setInput({ powerPressed: true });
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      const engine = engineRef.current;
      if (!engine) return;
      if (code === 'ArrowLeft' || code === 'KeyA') {
        engine.setInput({ left: false });
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        engine.setInput({ right: false });
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        engine.setInput({ down: false });
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        engine.setInput({ jumpHeld: false });
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        engine.setInput({ dashHeld: false });
      }
    };

    const onBlur = () => {
      activePointersRef.current.clear();
      setPressedActions({ left: false, right: false, down: false, jump: false, dash: false, power: false });
      engineRef.current?.clearInputs();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  });

  // Reset pressed touch states when leaving active play
  useEffect(() => {
    if (hud.gameState !== 'PLAYING') {
      activePointersRef.current.clear();
      setPressedActions({ left: false, right: false, down: false, jump: false, dash: false, power: false });
    }
  }, [hud.gameState]);

  const toggleMusic = useCallback(() => {
    const nextMusic = !pixelpfadAudio.musicEnabled;
    pixelpfadAudio.unlock();
    pixelpfadAudio.setSettings(nextMusic, pixelpfadAudio.sfxEnabled);
    const saved = savePixelpfadAudioPrefs(nextMusic, pixelpfadAudio.sfxEnabled);
    setProgress(saved);
    setHud((prev) => ({ ...prev, musicEnabled: nextMusic }));
  }, []);

  const toggleSfx = useCallback(() => {
    const nextSfx = !pixelpfadAudio.sfxEnabled;
    pixelpfadAudio.unlock();
    pixelpfadAudio.setSettings(pixelpfadAudio.musicEnabled, nextSfx);
    const saved = savePixelpfadAudioPrefs(pixelpfadAudio.musicEnabled, nextSfx);
    setProgress(saved);
    setHud((prev) => ({ ...prev, sfxEnabled: nextSfx }));
    if (nextSfx) pixelpfadAudio.playClick();
  }, []);

  const handleStartLevel = (index: number) => {
    if (index > progress.unlockedLevel) return;
    pixelpfadAudio.unlock();
    pixelpfadAudio.playClick();
    engineRef.current?.startLevel(index, true);
  };

  const handleOpenState = (state: PixelpfadGameState) => {
    pixelpfadAudio.unlock();
    pixelpfadAudio.playClick();
    if (state === 'LEVEL_SELECT') {
      setSelectedWorld(null);
    }
    engineRef.current?.setGameState(state);
  };

  // Multi-touch D-pad pointer handlers supporting sliding between left & right
  const resolveDpadAction = (clientX: number): TouchAction | null => {
    const el = dpadRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const mid = rect.left + rect.width / 2;
    return clientX < mid ? 'left' : 'right';
  };

  const handleDpadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    pixelpfadAudio.unlock();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture issues
    }
    const act = resolveDpadAction(e.clientX);
    if (act) {
      activePointersRef.current.set(e.pointerId, act);
      syncTouchToEngine(act);
    }
  };

  const handleDpadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    const prev = activePointersRef.current.get(e.pointerId);
    const next = resolveDpadAction(e.clientX);
    if (next && next !== prev) {
      activePointersRef.current.set(e.pointerId, next);
      syncTouchToEngine(next);
    }
  };

  const handlePointerRelease = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.delete(e.pointerId);
      syncTouchToEngine();
    }
  };

  const bindActionButton = (action: TouchAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      pixelpfadAudio.unlock();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture issues
      }
      const already = activePointersRef.current.get(e.pointerId) === action;
      activePointersRef.current.set(e.pointerId, action);
      syncTouchToEngine(already ? undefined : action);
    },
    onPointerUp: handlePointerRelease,
    onPointerCancel: handlePointerRelease,
    onPointerLeave: (e: React.PointerEvent<HTMLButtonElement>) => {
      // Only clear if not captured (safety fallback)
      if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        handlePointerRelease(e);
      }
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const isPlaying = hud.gameState === 'PLAYING';
  const currentLevel = PIXELPFAD_LEVELS[hud.levelIndex] ?? PIXELPFAD_LEVELS[0];

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-slate-950 select-none'
          : 'relative mx-auto w-full max-w-[1440px] h-[calc(100dvh-5.5rem)] min-h-[420px] max-h-[820px] overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-slate-950 shadow-xl select-none'
      }
      style={{ touchAction: 'none' }}
    >
      {/* Live HTML5 Canvas */}
      <canvas
        ref={canvasRef}
        data-touch-control="true"
        className="block h-full w-full touch-none"
        style={{ imageRendering: 'pixelated', touchAction: 'none' }}
      />

      {/* Compact Top HUD Bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 p-2 sm:p-3">
        {/* Left: Back + Lives + Powerup */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              pixelpfadAudio.stopMusic();
              onBackToHub();
            }}
            aria-label="Zurück zur Übersicht"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950/65 text-white border border-white/15 backdrop-blur-md hover:bg-slate-900/85 active:scale-95 transition"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          {isPlaying || hud.gameState === 'PAUSED' ? (
            <div className="flex items-center gap-2 rounded-xl bg-slate-950/65 px-2.5 py-1.5 text-white border border-white/15 backdrop-blur-md">
              <div className="flex items-center gap-0.5" aria-label={`Leben: ${hud.lives}`}>
                {Array.from({ length: Math.max(3, hud.lives) }).map((_, i) => (
                  <Heart
                    key={i}
                    className={`h-4 w-4 ${
                      i < hud.lives ? 'fill-rose-500 text-rose-400' : 'text-white/25'
                    }`}
                    aria-hidden="true"
                  />
                ))}
              </div>
              <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold tabular-nums text-amber-300">
                <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                {hud.coins}
              </span>
              {hud.megaTimeLeft > 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-amber-300 tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-amber-300" aria-hidden="true" />
                  MEGA {hud.megaTimeLeft}s
                </span>
              ) : hud.starTimeLeft > 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-yellow-300">
                  <Star className="h-3.5 w-3.5 fill-yellow-300" aria-hidden="true" />
                  {hud.starTimeLeft}s
                </span>
              ) : hud.powerState === 'ember' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-300">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  Feuer
                </span>
              ) : hud.powerState === 'ice' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300">
                  <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
                  Eis
                </span>
              ) : hud.powerState === 'big' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-300">
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  Groß
                </span>
              ) : null}
              {hud.miniTimeLeft > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-cyan-300 tabular-nums">
                  <Snowflake className="h-3 w-3" aria-hidden="true" />
                  MINI {hud.miniTimeLeft}s
                </span>
              ) : null}
              {hud.jumpTimeLeft > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-sky-300 tabular-nums">
                  <ArrowUp className="h-3 w-3" aria-hidden="true" />
                  {hud.jumpTimeLeft}s
                </span>
              ) : null}
              {hud.magnetTimeLeft > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-purple-300 tabular-nums">
                  <Coins className="h-3 w-3" aria-hidden="true" />
                  {hud.magnetTimeLeft}s
                </span>
              ) : null}
              {hud.speedTimeLeft > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-lime-300 tabular-nums">
                  <Wind className="h-3 w-3" aria-hidden="true" />
                  {hud.speedTimeLeft}s
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Center: World & Score (only active play / pause) */}
        {isPlaying || hud.gameState === 'PAUSED' ? (
          <div className="hidden sm:flex items-center gap-3 rounded-xl bg-slate-950/65 px-3 py-1.5 text-xs font-mono text-white border border-white/15 backdrop-blur-md tabular-nums">
            <span className="font-semibold text-emerald-300 whitespace-nowrap">
              {hud.inBonus ? 'Bonusraum' : `Welt ${hud.worldLabel}`}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="whitespace-nowrap">
              Punkte <strong className="text-white">{hud.score.toLocaleString('de-DE')}</strong>
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className={`whitespace-nowrap ${hud.timeLeft <= 30 ? 'text-rose-400 font-bold' : ''}`}>
              Zeit {hud.timeLeft}s
            </span>
            {!hud.inBonus ? (
              <>
                <span className="text-white/30" aria-hidden="true">·</span>
                <div className="flex items-center gap-1.5">
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                      style={{ width: `${hud.progressPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-white/80">{hud.progressPct}%</span>
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        {/* Right: Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {isPlaying || hud.gameState === 'PAUSED' ? (
            <button
              type="button"
              onClick={() => handleOpenState(hud.gameState === 'PAUSED' ? 'PLAYING' : 'PAUSED')}
              aria-label={hud.gameState === 'PAUSED' ? 'Fortsetzen' : 'Pause'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950/65 text-white border border-white/15 backdrop-blur-md hover:bg-slate-900/85 active:scale-95 transition"
            >
              {hud.gameState === 'PAUSED' ? (
                <Play className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Pause className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={toggleMusic}
            aria-label={hud.musicEnabled ? 'Musik stumm' : 'Musik an'}
            title={hud.musicEnabled ? 'Musik ausschalten' : 'Musik einschalten'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md active:scale-95 transition ${
              hud.musicEnabled
                ? 'bg-slate-950/65 text-emerald-300 border-white/15 hover:bg-slate-900/85'
                : 'bg-slate-950/50 text-white/45 border-white/10 hover:text-white'
            }`}
          >
            {hud.musicEnabled ? (
              <Music2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Music className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleSfx}
            aria-label={hud.sfxEnabled ? 'Soundeffekte stumm' : 'Soundeffekte an'}
            title={hud.sfxEnabled ? 'Soundeffekte ausschalten' : 'Soundeffekte einschalten'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md active:scale-95 transition ${
              hud.sfxEnabled
                ? 'bg-slate-950/65 text-white border-white/15 hover:bg-slate-900/85'
                : 'bg-slate-950/50 text-white/45 border-white/10 hover:text-white'
            }`}
          >
            {hud.sfxEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowTouchControls((v) => !v)}
            aria-label="Touch-Steuerung umschalten"
            title="Touch-Buttons ein-/ausblenden"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md active:scale-95 transition ${
              showTouchControls
                ? 'bg-emerald-600/75 text-white border-emerald-300/40'
                : 'bg-slate-950/65 text-white/75 border-white/15 hover:text-white'
            }`}
          >
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950/65 text-white border border-white/15 backdrop-blur-md hover:bg-slate-900/85 active:scale-95 transition"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Mobile compact score row */}
        {isPlaying || hud.gameState === 'PAUSED' ? (
          <div className="flex sm:hidden w-full items-center justify-between gap-2 rounded-xl bg-slate-950/55 px-3 py-1 text-[11px] font-mono text-white/90 border border-white/10 backdrop-blur-sm tabular-nums">
            <span className="font-semibold text-emerald-300">
              {hud.inBonus ? 'Bonusraum' : `${hud.worldLabel} · ${hud.progressPct}%`}
            </span>
            <span>{hud.score.toLocaleString('de-DE')} Pkt.</span>
            <span className={hud.timeLeft <= 30 ? 'text-rose-400 font-bold' : ''}>
              {hud.timeLeft}s
            </span>
          </div>
        ) : null}

        {/* Active Boss Health Bar */}
        {isPlaying && hud.bossActive && !hud.bossDefeated ? (
          <div className="pointer-events-none flex w-full justify-center pt-1">
            <div className="flex w-full max-w-sm items-center gap-2.5 rounded-xl border border-amber-400/45 bg-slate-950/82 px-3 py-1.5 text-white shadow-lg backdrop-blur-md">
              <Crown className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="text-[11px] font-mono font-bold tracking-wide text-amber-200 whitespace-nowrap">
                {hud.bossName}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 transition-all duration-150"
                  style={{
                    width: `${Math.max(0, Math.round((hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100))}%`,
                  }}
                />
              </div>
              <span className="text-[11px] font-mono tabular-nums text-white/85">
                {hud.bossHp}/{hud.bossMaxHp}
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Multi-Touch Controls Overlay (active play only) */}
      {isPlaying && showTouchControls ? (
        <div
          data-touch-control="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between p-3 sm:p-5"
          style={{
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
            paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
            touchAction: 'none',
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Left Cluster: D-Pad (Left & Right with slide support) + Warp Down button */}
          <div className="pointer-events-auto flex flex-col items-start gap-2.5">
            {hud.nearWarp ? (
              <button
                type="button"
                data-touch-control="true"
                aria-label="In Röhre abtauchen"
                {...bindActionButton('down')}
                className={`inline-flex h-12 items-center gap-1.5 rounded-2xl border px-4 text-xs font-bold backdrop-blur-md transition-transform ${
                  pressedActions.down
                    ? 'scale-95 bg-emerald-400/75 text-slate-950 border-white'
                    : 'bg-emerald-600/65 text-white border-emerald-200/60 shadow-lg'
                }`}
                style={{ touchAction: 'none' }}
              >
                <ArrowDown className="h-5 w-5" aria-hidden="true" />
                <span>Röhre</span>
              </button>
            ) : null}

            <div
              ref={dpadRef}
              data-touch-control="true"
              onPointerDown={handleDpadPointerDown}
              onPointerMove={handleDpadPointerMove}
              onPointerUp={handlePointerRelease}
              onPointerCancel={handlePointerRelease}
              onContextMenu={(e) => e.preventDefault()}
              className="flex items-center gap-3"
              style={{ touchAction: 'none' }}
            >
              <button
                type="button"
                tabIndex={-1}
                data-touch-control="true"
                aria-label="Nach links laufen"
                className={`pointer-events-none flex h-[68px] w-[68px] sm:h-[76px] sm:w-[76px] items-center justify-center rounded-2xl border backdrop-blur-md shadow-lg transition-transform duration-75 ${
                  pressedActions.left
                    ? 'scale-95 bg-white/50 border-white text-slate-950'
                    : 'bg-slate-950/42 border-white/30 text-white'
                }`}
              >
                <ArrowLeft className="h-8 w-8 sm:h-9 sm:w-9 stroke-[2.5]" aria-hidden="true" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-touch-control="true"
                aria-label="Nach rechts laufen"
                className={`pointer-events-none flex h-[68px] w-[68px] sm:h-[76px] sm:w-[76px] items-center justify-center rounded-2xl border backdrop-blur-md shadow-lg transition-transform duration-75 ${
                  pressedActions.right
                    ? 'scale-95 bg-white/50 border-white text-slate-950'
                    : 'bg-slate-950/42 border-white/30 text-white'
                }`}
              >
                <ArrowRight className="h-8 w-8 sm:h-9 sm:w-9 stroke-[2.5]" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Right Cluster: Dedicated Power Button (when active) + Dash + Large Jump Button */}
          <div className="pointer-events-auto flex flex-col items-end gap-2.5">
            {hud.powerState === 'ember' || hud.powerState === 'ice' ? (
              <button
                type="button"
                data-touch-control="true"
                aria-label={hud.powerState === 'ember' ? 'Feuerball schießen' : 'Frostball schießen'}
                {...bindActionButton('power')}
                className={`flex h-[62px] w-[62px] sm:h-[70px] sm:w-[70px] flex-col items-center justify-center rounded-full border-2 backdrop-blur-md shadow-xl transition-transform duration-75 ${
                  pressedActions.power
                    ? hud.powerState === 'ember'
                      ? 'scale-95 bg-orange-400/90 border-white text-slate-950'
                      : 'scale-95 bg-sky-300/90 border-white text-slate-950'
                    : hud.powerState === 'ember'
                    ? 'bg-orange-500/65 border-orange-200/80 text-white'
                    : 'bg-sky-500/65 border-sky-200/80 text-white'
                }`}
                style={{ touchAction: 'none' }}
              >
                {hud.powerState === 'ember' ? (
                  <Flame className="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
                ) : (
                  <Snowflake className="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
                )}
                <span className="mt-0.5 text-[10px] font-bold tracking-wide">
                  {hud.powerState === 'ember' ? 'FEUER' : 'EIS'}
                </span>
              </button>
            ) : null}

            <div className="flex items-end gap-3">
              <button
                type="button"
                data-touch-control="true"
                aria-label="Dash und Sprint"
                {...bindActionButton('dash')}
                className={`relative flex h-[60px] w-[60px] sm:h-[68px] sm:w-[68px] flex-col items-center justify-center overflow-hidden rounded-full border backdrop-blur-md shadow-lg transition-transform duration-75 ${
                  pressedActions.dash
                    ? 'scale-95 bg-sky-300/80 border-white text-slate-950'
                    : 'bg-slate-950/42 border-white/30 text-white'
                }`}
                style={{ touchAction: 'none' }}
              >
                {hud.dashCooldownRatio > 0 ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 bg-white/25"
                    style={{ height: `${Math.round(hud.dashCooldownRatio * 100)}%` }}
                  />
                ) : null}
                <Wind className="h-6 w-6 stroke-[2.4]" aria-hidden="true" />
                <span className="mt-0.5 text-[10px] font-bold tracking-wide">DASH</span>
              </button>

              <button
                type="button"
                data-touch-control="true"
                aria-label="Springen"
                {...bindActionButton('jump')}
                className={`flex h-[82px] w-[82px] sm:h-[92px] sm:w-[92px] flex-col items-center justify-center rounded-full border-2 backdrop-blur-md shadow-xl transition-transform duration-75 ${
                  pressedActions.jump
                    ? 'scale-95 bg-emerald-400/80 border-white text-slate-950'
                    : 'bg-emerald-500/52 border-emerald-100/75 text-white'
                }`}
                style={{ touchAction: 'none' }}
              >
                <ArrowUp className="h-9 w-9 sm:h-10 sm:w-10 stroke-[2.8]" aria-hidden="true" />
                <span className="text-[10px] font-bold tracking-wider">SPRUNG</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Discrete Desktop Hint strip when playing without touch overlay */}
      {isPlaying && !showTouchControls ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 z-10 flex justify-center">
          <div className="rounded-xl bg-slate-950/55 px-3 py-1 text-[11px] font-mono text-white/80 backdrop-blur-sm">
            A/D oder ←/→ Laufen · Leertaste/↑ Springen · Shift Dash
            {hud.powerState === 'ember'
              ? ' · E/X/F Feuerball'
              : hud.powerState === 'ice'
              ? ' · E/X/F Frostball'
              : ''}{' '}
            · ↓ Röhre · P Pause
          </div>
        </div>
      ) : null}

      {/* ================= TITLE MENU OVERLAY ================= */}
      {hud.gameState === 'TITLE_MENU' ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/42 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-lg rounded-3xl border border-white/20 bg-slate-950/78 p-6 sm:p-8 text-center text-white shadow-2xl backdrop-blur-md">
            <div className="mx-auto mb-3 inline-flex items-center gap-2 text-xs font-mono text-emerald-300 tracking-wide">
              <span>2D Pixelart Jump’n’Run</span>
              <span aria-hidden="true">·</span>
              <span>4 Welten · 12 Level</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
              Pixelpfad
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-200 leading-relaxed max-w-md mx-auto">
              Führe den kleinen Abenteurer Lumo durch 12 Level in vier Welten — mit echten Pilz-Power-ups, geheimen Röhren und Bosskämpfen in jeder Festung.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs font-mono text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
                Highscore <strong className="text-white">{progress.highScore.toLocaleString('de-DE')}</strong>
              </span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Coins className="h-4 w-4 text-yellow-300" aria-hidden="true" />
                {progress.totalCoins.toLocaleString('de-DE')} Münzen
              </span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span>{progress.totalClears}/{PIXELPFAD_LEVELS.length} Level</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
              <span className="text-rose-300">Riesen-Pilz</span>
              <span className="text-amber-300">Mega-Pilz</span>
              <span className="text-orange-300">Feuer-Pilz</span>
              <span className="text-sky-300">Eis-Pilz</span>
              <span className="text-cyan-300">Mini-Pilz</span>
              <span className="text-emerald-300">1-UP</span>
              <span className="text-blue-300">Doppelsprung</span>
              <span className="text-purple-300">Magnet</span>
              <span className="text-lime-300">Turbo</span>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handleStartLevel(0)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-8 py-3.5 text-base font-bold text-slate-950 shadow-lg hover:bg-emerald-400 active:scale-[0.98] transition whitespace-nowrap"
              >
                <Play className="h-5 w-5 fill-slate-950" aria-hidden="true" />
                <span>Jetzt spielen</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenState('LEVEL_SELECT')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-6 py-3.5 text-base font-semibold text-white hover:bg-white/20 active:scale-[0.98] transition whitespace-nowrap"
              >
                <span>Levelauswahl</span>
              </button>
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {WORLD_ORDER.map((biome, wIdx) => {
                const firstLevel = PIXELPFAD_LEVELS.find((l) => l.biome === biome)!;
                const worldUnlocked = firstLevel.index <= progress.unlockedLevel;
                return (
                  <button
                    key={biome}
                    type="button"
                    disabled={!worldUnlocked}
                    onClick={() => {
                      setSelectedWorld(biome);
                      handleOpenState('LEVEL_SELECT');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                      worldUnlocked
                        ? 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 hover:text-white'
                        : 'border-white/10 bg-white/5 text-slate-500 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    {worldUnlocked ? (
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: firstLevel.accentHex }}
                        aria-hidden="true"
                      />
                    ) : (
                      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    <span>Welt {wIdx + 1} · {BIOME_LABEL[biome]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* ================= WORLD -> LEVEL SELECT OVERLAY ================= */}
      {hud.gameState === 'LEVEL_SELECT' ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/64 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-3xl border border-white/20 bg-slate-950/90 p-5 sm:p-6 text-white shadow-2xl my-auto">
            {selectedWorld === null ? (
              <>
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div>
                    <h2 className="font-display text-2xl font-bold tracking-tight">Welt auswählen</h2>
                    <p className="text-xs text-slate-300">Spiele die Welten und Level der Reihe nach frei</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenState('TITLE_MENU')}
                    className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold hover:bg-white/20 transition whitespace-nowrap"
                  >
                    Zurück
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {WORLD_ORDER.map((biome, wIdx) => {
                    const worldLevels = PIXELPFAD_LEVELS.filter((l) => l.biome === biome);
                    const firstLevel = worldLevels[0];
                    const worldUnlocked = firstLevel.index <= progress.unlockedLevel;
                    const clearedCount = worldLevels.filter((l) => progress.levels[l.id]?.completed).length;
                    const totalStars = worldLevels.reduce(
                      (acc, l) => acc + (progress.levels[l.id]?.bestStars ?? 0),
                      0
                    );
                    const maxStars = worldLevels.length * 3;
                    return (
                      <button
                        key={biome}
                        type="button"
                        disabled={!worldUnlocked}
                        onMouseEnter={() => {
                          if (worldUnlocked) engineRef.current?.previewBiome(firstLevel.index);
                        }}
                        onClick={() => {
                          if (!worldUnlocked) return;
                          pixelpfadAudio.unlock();
                          pixelpfadAudio.playClick();
                          engineRef.current?.previewBiome(firstLevel.index);
                          setSelectedWorld(biome);
                        }}
                        className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                          worldUnlocked
                            ? 'border-white/20 bg-white/6 hover:bg-white/14 hover:border-white/40 cursor-pointer'
                            : 'border-white/10 bg-white/3 opacity-55 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <span
                              className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider"
                              style={{ color: worldUnlocked ? firstLevel.accentHex : '#94A3B8' }}
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: worldUnlocked ? firstLevel.accentHex : '#475569' }}
                                aria-hidden="true"
                              />
                              Welt {wIdx + 1}
                            </span>
                            <h3 className="font-display text-xl font-bold text-white">
                              {BIOME_LABEL[biome]}
                            </h3>
                            <p className="text-xs text-slate-300">
                              {worldUnlocked
                                ? `${worldLevels.length} Level · inkl. Festungs-Boss`
                                : `Schalte Welt ${wIdx} ab um weiterzukommen`}
                            </p>
                          </div>
                          {!worldUnlocked ? (
                            <Lock className="h-5 w-5 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
                          ) : null}
                        </div>

                        <div className="mt-4 flex items-center justify-between pt-3 border-t border-white/10 text-xs font-mono tabular-nums text-slate-300">
                          <span>{clearedCount}/{worldLevels.length} geschafft</span>
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <Star className="h-3.5 w-3.5 fill-amber-300" aria-hidden="true" />
                            {totalStars}/{maxStars}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              (() => {
                const wIdx = WORLD_ORDER.indexOf(selectedWorld);
                const worldLevels = PIXELPFAD_LEVELS.filter((l) => l.biome === selectedWorld);
                return (
                  <>
                    <div className="flex items-center justify-between gap-3 mb-5">
                      <div>
                        <p
                          className="text-xs font-mono font-bold uppercase tracking-wider"
                          style={{ color: worldLevels[0]?.accentHex }}
                        >
                          Welt {wIdx + 1}
                        </p>
                        <h2 className="font-display text-2xl font-bold tracking-tight">
                          {BIOME_LABEL[selectedWorld]}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          pixelpfadAudio.playClick();
                          setSelectedWorld(null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold hover:bg-white/20 transition whitespace-nowrap"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Alle Welten</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {worldLevels.map((lvl) => {
                        const unlocked = lvl.index <= progress.unlockedLevel;
                        const rec = progress.levels[lvl.id];
                        const stars = rec?.bestStars ?? 0;
                        return (
                          <button
                            key={lvl.id}
                            type="button"
                            disabled={!unlocked}
                            onMouseEnter={() => {
                              if (unlocked) engineRef.current?.previewBiome(lvl.index);
                            }}
                            onClick={() => handleStartLevel(lvl.index)}
                            className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                              !unlocked
                                ? 'border-white/10 bg-white/3 opacity-55 cursor-not-allowed'
                                : lvl.isBossLevel
                                ? 'border-amber-400/45 bg-amber-500/12 hover:bg-amber-500/20 hover:border-amber-300/75 cursor-pointer'
                                : 'border-white/20 bg-white/6 hover:bg-white/14 hover:border-white/40 cursor-pointer'
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="inline-flex items-center gap-1 text-xs font-mono font-bold"
                                  style={{
                                    color: !unlocked
                                      ? '#94A3B8'
                                      : lvl.isBossLevel
                                      ? '#FCD34D'
                                      : lvl.accentHex,
                                  }}
                                >
                                  {!unlocked ? (
                                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  ) : lvl.isBossLevel ? (
                                    <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  ) : null}
                                  {lvl.worldLabel}{lvl.isBossLevel ? ' BOSS' : ''}
                                </span>
                                <span className="text-[11px] text-slate-400">{lvl.difficulty}</span>
                              </div>
                              <h3 className="font-display text-lg font-bold text-white">
                                {lvl.name}
                              </h3>
                              <p className="text-xs text-slate-300 leading-snug">
                                {!unlocked
                                  ? 'Schaffe zuerst das vorherige Level'
                                  : lvl.isBossLevel
                                  ? `Boss: ${lvl.bossName}`
                                  : lvl.subtitle}
                              </p>
                            </div>

                            <div className="mt-4 flex items-center justify-between pt-3 border-t border-white/10 text-xs font-mono tabular-nums">
                              <div className="flex items-center gap-0.5" aria-label={`${stars} von 3 Sternen`}>
                                {[0, 1, 2].map((s) => (
                                  <Star
                                    key={s}
                                    className={`h-4 w-4 ${
                                      s < stars ? 'fill-amber-300 text-amber-300' : 'text-white/20'
                                    }`}
                                    aria-hidden="true"
                                  />
                                ))}
                              </div>
                              <span className="text-slate-300">
                                {!unlocked
                                  ? 'Gesperrt'
                                  : rec?.bestScore
                                  ? rec.bestScore.toLocaleString('de-DE')
                                  : 'Spielen'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                );
              })()
            )}
          </div>
        </div>
      ) : null}

      {/* ================= PAUSE MENU ================= */}
      {hud.gameState === 'PAUSED' ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl border border-white/20 bg-slate-950/90 p-6 text-center text-white shadow-2xl space-y-4">
            <div>
              <p className="text-xs font-mono text-emerald-300">
                Welt {hud.worldLabel} · {hud.levelName}
              </p>
              <h2 className="font-display text-3xl font-bold mt-1">Pause</h2>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => handleOpenState('PLAYING')}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 px-5 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition"
              >
                <Play className="h-4 w-4 fill-slate-950" aria-hidden="true" />
                <span>Weiter spielen</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 py-2.5 px-5 text-sm font-semibold hover:bg-white/20 transition"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Level neu starten</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={toggleMusic}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-medium hover:bg-white/15 transition"
                >
                  {hud.musicEnabled ? <Music2 className="h-3.5 w-3.5 text-emerald-300" /> : <Music className="h-3.5 w-3.5 text-white/50" />}
                  <span>Musik: {hud.musicEnabled ? 'An' : 'Aus'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleSfx}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-medium hover:bg-white/15 transition"
                >
                  {hud.sfxEnabled ? <Volume2 className="h-3.5 w-3.5 text-emerald-300" /> : <VolumeX className="h-3.5 w-3.5 text-white/50" />}
                  <span>SFX: {hud.sfxEnabled ? 'An' : 'Aus'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleOpenState('LEVEL_SELECT')}
                className="rounded-2xl border border-white/15 bg-white/5 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/15 transition"
              >
                Zur Levelauswahl
              </button>
              <button
                type="button"
                onClick={() => handleOpenState('TITLE_MENU')}
                className="py-1.5 text-xs font-medium text-slate-400 hover:text-white transition"
              >
                Zum Startmenü
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ================= LEVEL COMPLETE OVERLAY ================= */}
      {hud.gameState === 'LEVEL_COMPLETE' ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/62 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-emerald-400/30 bg-slate-950/92 p-6 text-center text-white shadow-2xl space-y-5">
            <div>
              <p className="text-xs font-mono text-emerald-300">
                Welt {hud.worldLabel} abgeschlossen
              </p>
              <h2 className="font-display text-3xl font-bold mt-1">{currentLevel.name}</h2>
              <div className="mt-3 flex items-center justify-center gap-2">
                {[0, 1, 2].map((s) => (
                  <Star
                    key={s}
                    className={`h-8 w-8 transition-transform ${
                      s < hud.clearStars
                        ? 'fill-amber-300 text-amber-300 scale-110'
                        : 'text-white/20'
                    }`}
                    aria-hidden="true"
                  />
                ))}
              </div>
              {hud.isNewBest ? (
                <p className="mt-2 text-xs font-mono font-bold text-amber-300">
                  Neuer Highscore!
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs font-mono tabular-nums">
              <div className="text-left text-slate-300">Münzen</div>
              <div className="text-right font-semibold text-yellow-300">
                {hud.levelCoins} (+{hud.clearCoinBonus})
              </div>
              <div className="text-left text-slate-300">Zeitbonus</div>
              <div className="text-right font-semibold text-sky-300">
                +{hud.clearTimeBonus}
              </div>
              <div className="text-left text-slate-300">Gegner besiegt</div>
              <div className="text-right font-semibold text-white">{hud.enemiesDefeated}</div>
              <div className="text-left text-slate-300">Bonusraum</div>
              <div className="text-right font-semibold text-emerald-300">
                {hud.bonusFound ? 'Entdeckt (+500)' : 'Nicht gefunden'}
              </div>
              <div className="col-span-2 mt-1 flex items-center justify-between border-t border-white/10 pt-2 text-sm">
                <span className="text-slate-200">Gesamtpunkte</span>
                <strong className="text-white">{hud.score.toLocaleString('de-DE')}</strong>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.nextLevel()}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 px-4 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-slate-950" aria-hidden="true" />
                <span>
                  {hud.levelIndex < PIXELPFAD_LEVELS.length - 1 ? 'Nächstes Level' : 'Nochmal von vorn'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleStartLevel(hud.levelIndex)}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 py-3 px-4 text-sm font-semibold hover:bg-white/20 transition whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Wiederholen</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => handleOpenState('LEVEL_SELECT')}
              className="text-xs font-medium text-slate-400 hover:text-white transition"
            >
              Zur Levelauswahl
            </button>
          </div>
        </div>
      ) : null}

      {/* ================= GAME OVER OVERLAY ================= */}
      {hud.gameState === 'GAME_OVER' ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/68 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl border border-rose-500/35 bg-slate-950/92 p-6 text-center text-white shadow-2xl space-y-5">
            <div>
              <p className="text-xs font-mono text-rose-400">
                Welt {hud.worldLabel} · {hud.levelName}
              </p>
              <h2 className="font-display text-3xl font-bold mt-1">Game Over</h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs font-mono tabular-nums">
              <div className="text-left text-slate-300">Punkte</div>
              <div className="text-right font-bold text-white">
                {hud.score.toLocaleString('de-DE')}
              </div>
              <div className="text-left text-slate-300">Highscore</div>
              <div className="text-right font-semibold text-amber-300">
                {hud.highScore.toLocaleString('de-DE')}
              </div>
              <div className="text-left text-slate-300">Münzen</div>
              <div className="text-right font-semibold text-yellow-300">{hud.coins}</div>
              <div className="text-left text-slate-300">Gegner besiegt</div>
              <div className="text-right font-semibold text-white">{hud.enemiesDefeated}</div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.restartLevel()}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 px-5 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Nochmal spielen</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenState('LEVEL_SELECT')}
                className="rounded-2xl border border-white/20 bg-white/10 py-2.5 px-5 text-sm font-semibold hover:bg-white/20 transition"
              >
                Levelauswahl
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
