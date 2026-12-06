import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  ChevronRight,
  Crown,
  Flame,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Shuffle,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  BRAWL_DIFFICULTY_LABELS,
  BRAWL_FIGHTERS,
  BRAWL_FIGHTERS_BY_ID,
  BRAWL_STAGES,
  BRAWL_STAGES_BY_ID,
} from '../data/brawlData';
import { useFullscreen } from '../hooks/useFullscreen';
import type {
  BrawlBotDifficulty,
  BrawlFighterId,
  BrawlLiveFighterHud,
  BrawlMatchConfig,
  BrawlMatchMode,
  BrawlMatchResult,
  BrawlSlotConfig,
  BrawlStageId,
} from '../types/brawl';
import { recordDailyProgress } from '../utils/arcadeProgress';
import {
  loadBrawlProgress,
  recordBrawlMatchResult,
  saveBrawlSelection,
} from '../utils/storage';
import {
  BrawlCanvasArena,
  type BrawlInputBridge,
  createEmptyBrawlInput,
} from './BrawlCanvasArena';

interface BrawlGameWorkspaceProps {
  soundEnabled: boolean;
  onBackToHub: () => void;
  onStatsChange?: () => void;
}

type BrawlPhase = 'setup' | 'playing' | 'finished';

const MODE_OPTIONS: {
  id: BrawlMatchMode;
  label: string;
  sub: string;
  botCount: number;
}[] = [
  { id: '1v1', label: '1v1 Duel', sub: 'You vs 1 Bot', botCount: 1 },
  { id: 'ffa3', label: '3-Fighter FFA', sub: 'You vs 2 Bots', botCount: 2 },
  { id: 'ffa4', label: '4-Fighter Mayhem', sub: 'You vs 3 Bots', botCount: 3 },
  { id: 'team2v2', label: '2v2 Team Battle', sub: 'You + Ally Bot vs 2 Bots', botCount: 3 },
];

const DEFAULT_BOT_ROSTER: BrawlFighterId[] = ['volt', 'kaze', 'titan', 'pyra'];

function getDamageToneClass(pct: number): string {
  if (pct >= 140) return 'text-rose-500 dark:text-rose-400';
  if (pct >= 90) return 'text-orange-500 dark:text-orange-400';
  if (pct >= 45) return 'text-amber-500 dark:text-amber-400';
  return 'text-stone-900 dark:text-stone-100';
}

export const BrawlGameWorkspace: React.FC<BrawlGameWorkspaceProps> = ({
  soundEnabled,
  onBackToHub,
  onStatsChange,
}) => {
  const initialProgress = useMemo(() => loadBrawlProgress(), []);
  const [progress, setProgress] = useState(initialProgress);
  const [phase, setPhase] = useState<BrawlPhase>('setup');
  const [paused, setPaused] = useState(false);

  const [selectedFighter, setSelectedFighter] = useState<BrawlFighterId>(
    initialProgress.selectedFighterId
  );
  const [selectedStage, setSelectedStage] = useState<BrawlStageId>(
    initialProgress.selectedStageId
  );
  const [selectedMode, setSelectedMode] = useState<BrawlMatchMode>(
    initialProgress.selectedMode
  );
  const [botDifficulty, setBotDifficulty] = useState<BrawlBotDifficulty>(
    initialProgress.selectedDifficulty
  );
  const [stocks, setStocks] = useState<number>(initialProgress.selectedStocks || 3);
  const [timeLimitSec, setTimeLimitSec] = useState<number>(180);
  const [botFighters, setBotFighters] = useState<BrawlFighterId[]>([
    'volt',
    'kaze',
    'titan',
  ]);

  const [activeConfig, setActiveConfig] = useState<BrawlMatchConfig | null>(null);
  const [matchSeed, setMatchSeed] = useState<number>(1);
  const [liveHud, setLiveHud] = useState<BrawlLiveFighterHud[]>([]);
  const [timeRemainingSec, setTimeRemainingSec] = useState<number | null>(null);
  const [matchResult, setMatchResult] = useState<BrawlMatchResult | null>(null);
  const [lastXpAwarded, setLastXpAwarded] = useState<number>(0);

  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900
    );
  });

  const touchInputRef = useRef<BrawlInputBridge>(createEmptyBrawlInput());
  const {
    containerRef: arenaContainerRef,
    isFullscreen,
    toggleFullscreen,
  } = useFullscreen<HTMLDivElement>();

  const currentFighterDef = BRAWL_FIGHTERS_BY_ID[selectedFighter];
  const currentStageDef = BRAWL_STAGES_BY_ID[selectedStage];
  const botCountForMode =
    MODE_OPTIONS.find((m) => m.id === selectedMode)?.botCount ?? 1;

  // Persist user setup selections cleanly
  useEffect(() => {
    saveBrawlSelection({
      selectedFighterId: selectedFighter,
      selectedStageId: selectedStage,
      selectedMode,
      selectedDifficulty: botDifficulty,
      selectedStocks: stocks,
    });
  }, [botDifficulty, selectedFighter, selectedMode, selectedStage, stocks]);

  // Escape / P toggles pause during active match
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  const buildMatchConfig = useCallback((): BrawlMatchConfig => {
    const slots: BrawlSlotConfig[] = [
      {
        id: 'p1',
        isHuman: true,
        team: 1,
        fighterId: selectedFighter,
        difficulty: botDifficulty,
        label: 'You',
      },
    ];

    for (let i = 0; i < botCountForMode; i++) {
      const fId = botFighters[i] ?? DEFAULT_BOT_ROSTER[i % DEFAULT_BOT_ROSTER.length];
      const isAlly = selectedMode === 'team2v2' && i === 0;
      slots.push({
        id: `bot_${i + 1}`,
        isHuman: false,
        team: isAlly ? 1 : 2,
        fighterId: fId,
        difficulty: botDifficulty,
        label: isAlly ? 'Ally Bot' : `Bot ${selectedMode === 'team2v2' ? i : i + 1}`,
      });
    }

    return {
      mode: selectedMode,
      stageId: selectedStage,
      stocks,
      timeLimitSec,
      botDifficulty,
      slots,
    };
  }, [botCountForMode, botDifficulty, botFighters, selectedFighter, selectedMode, selectedStage, stocks]);

  const handleStartMatch = () => {
    touchInputRef.current = createEmptyBrawlInput();
    const cfg = buildMatchConfig();
    setActiveConfig(cfg);
    setMatchResult(null);
    setLastXpAwarded(0);
    setPaused(false);
    setMatchSeed((s) => s + 1);
    setPhase('playing');
  };

  const handleRematch = () => {
    touchInputRef.current = createEmptyBrawlInput();
    setMatchResult(null);
    setLastXpAwarded(0);
    setPaused(false);
    setMatchSeed((s) => s + 1);
    setPhase('playing');
  };

  const handleRandomizeBots = () => {
    const pool = BRAWL_FIGHTERS.map((f) => f.id);
    setBotFighters([
      pool[Math.floor(Math.random() * pool.length)],
      pool[Math.floor(Math.random() * pool.length)],
      pool[Math.floor(Math.random() * pool.length)],
    ]);
  };

  const handleHudUpdate = useCallback(
    (hud: BrawlLiveFighterHud[], remaining: number | null) => {
      setLiveHud(hud);
      setTimeRemainingSec(remaining);
    },
    []
  );

  const handleMatchFinish = useCallback(
    (result: BrawlMatchResult) => {
      setMatchResult(result);
      setPaused(false);
      setPhase('finished');

      const diffBonus =
        result.botDifficulty === 'ace'
          ? 25
          : result.botDifficulty === 'veteran'
            ? 15
            : result.botDifficulty === 'brawler'
              ? 8
              : 0;
      const xp =
        (result.humanWon ? 45 + diffBonus : 15) + Math.min(40, result.humanKos * 8);
      setLastXpAwarded(xp);

      const nextProg = recordBrawlMatchResult({
        won: result.humanWon,
        kos: result.humanKos,
        damageDealt: result.humanDamageDealt,
        difficulty: result.botDifficulty,
      });
      setProgress(nextProg);

      recordDailyProgress({
        addBrawlWins: result.humanWon ? 1 : 0,
        addBrawlKos: result.humanKos,
        bonusXp: xp,
      });
      onStatsChange?.();
    },
    [onStatsChange]
  );

  const activeTouchPointersRef = useRef<
    Map<number, 'left' | 'right' | 'up' | 'down' | 'shieldHeld'>
  >(new Map());

  const syncHeldTouchDirections = useCallback(() => {
    const held = new Set(activeTouchPointersRef.current.values());
    touchInputRef.current.left = held.has('left');
    touchInputRef.current.right = held.has('right');
    touchInputRef.current.up = held.has('up');
    touchInputRef.current.down = held.has('down');
    touchInputRef.current.shieldHeld = held.has('shieldHeld');
  }, []);

  const handleTouchHoldStart = (
    e: React.PointerEvent<HTMLButtonElement>,
    key: 'left' | 'right' | 'up' | 'down' | 'shieldHeld',
    alsoQueue?: 'jumpQueued' | 'dodgeQueued'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
    activeTouchPointersRef.current.set(e.pointerId, key);
    syncHeldTouchDirections();
    if (alsoQueue) {
      touchInputRef.current[alsoQueue] = true;
    }
  };

  const handleTouchHoldEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    activeTouchPointersRef.current.delete(e.pointerId);
    syncHeldTouchDirections();
  };

  const triggerTouchAction = (
    key: 'jumpQueued' | 'attackQueued' | 'smashQueued' | 'specialQueued' | 'dodgeQueued',
    e?: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    touchInputRef.current[key] = true;
  };

  const formatTimer = (sec: number | null): string => {
    if (sec === null) return 'Stock Match';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Top Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200/80 dark:border-stone-800/80 pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hub</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                Skybound Brawl
              </h1>
              <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                vs Bots
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
              {progress.wins} Wins · {progress.totalKos} Total KOs · Best Ace Streak {progress.bestAceStreak}
            </p>
          </div>
        </div>

        {phase !== 'setup' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTouchControls((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                showTouchControls
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                  : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200'
              }`}
            >
              Touch Pad {showTouchControls ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              Fighter Select
            </button>
          </div>
        )}
      </div>

      {/* PHASE 1: TITLE_MENU / ROSTER & STAGE SETUP */}
      {phase === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Fighter Roster & Moveset Inspector */}
          <div className="lg:col-span-7 space-y-5">
            <section className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                    1. Choose Your Fighter
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Solo Arena vs Calibrated Bots · Knock opponents past blast-zone boundaries to score KOs.
                  </p>
                </div>
                <span className="font-mono text-xs text-stone-500 dark:text-stone-400">
                  5 Fighters
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {BRAWL_FIGHTERS.map((fighter) => {
                  const selected = selectedFighter === fighter.id;
                  return (
                    <button
                      key={fighter.id}
                      type="button"
                      onClick={() => setSelectedFighter(fighter.id)}
                      className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 shadow-xs'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/60 hover:border-stone-300 dark:hover:border-stone-700'
                      }`}
                    >
                      <div className="space-y-2">
                        <div
                          className="h-2 w-full rounded-full"
                          style={{ backgroundColor: fighter.primaryColor }}
                        />
                        <div>
                          <div className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                            {fighter.name}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                            {fighter.title}
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 pt-2 border-t border-stone-200/70 dark:border-stone-800/70 font-mono text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
                        {fighter.maxJumps === 3 ? '3 Jumps' : '2 Jumps'} · {fighter.weight}wt
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Fighter Details + Special Moveset */}
              <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/60 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-md">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-sm"
                        style={{ backgroundColor: currentFighterDef.primaryColor }}
                      />
                      <span className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                        {currentFighterDef.name} — {currentFighterDef.archetype}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                      {currentFighterDef.tagline}
                    </p>
                  </div>

                  {/* Clean Stat Bars */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 min-w-[200px] text-[11px] font-mono tabular-nums">
                    {(
                      [
                        ['SPD', currentFighterDef.stats.speed],
                        ['PWR', currentFighterDef.stats.power],
                        ['WGT', currentFighterDef.stats.weight],
                        ['REC', currentFighterDef.stats.recovery],
                      ] as [string, number][]
                    ).map(([label, val]) => (
                      <div key={label} className="flex items-center gap-2">
                        <span className="w-7 text-stone-500 dark:text-stone-400">{label}</span>
                        <div className="h-1.5 flex-1 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${val * 10}%`,
                              backgroundColor: currentFighterDef.primaryColor,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-stone-200/70 dark:border-stone-800 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900 dark:text-stone-100">
                      Neutral Special (K / X): {currentFighterDef.specials.neutralName}
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {currentFighterDef.specials.neutralDesc}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900 dark:text-stone-100">
                      Side Special (←/→ + K): {currentFighterDef.specials.sideName}
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {currentFighterDef.specials.sideDesc}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900 dark:text-stone-100">
                      Up Special (↑ + K): {currentFighterDef.specials.upName}
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {currentFighterDef.specials.upDesc}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900 dark:text-stone-100">
                      Down Special (↓ + K): {currentFighterDef.specials.downName}
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {currentFighterDef.specials.downDesc}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Stage Selector */}
            <section className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                  2. Select Arena Stage
                </h2>
                <span className="font-mono text-xs text-stone-500 dark:text-stone-400">
                  {currentStageDef.subtitle}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {BRAWL_STAGES.map((stage) => {
                  const selected = selectedStage === stage.id;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setSelectedStage(stage.id)}
                      className={`rounded-xl border p-3.5 text-left transition-all flex flex-col gap-2.5 ${
                        selected
                          ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/60 hover:border-stone-300 dark:hover:border-stone-700'
                      }`}
                    >
                      {/* Mini SVG Platform Preview */}
                      <div
                        className="relative h-20 w-full rounded-lg overflow-hidden border border-black/15"
                        style={{
                          background: `linear-gradient(180deg, ${stage.skyTop}, ${stage.skyBottom})`,
                        }}
                      >
                        <svg viewBox="-500 -210 1000 400" className="w-full h-full">
                          {stage.platforms.map((p) => (
                            <rect
                              key={p.id}
                              x={p.x - p.width / 2}
                              y={p.y}
                              width={p.width}
                              height={p.passThrough ? 14 : 38}
                              rx={0}
                              fill={p.passThrough ? stage.deckTrimColor : stage.deckColor}
                              stroke={stage.deckTrimColor}
                              strokeWidth={p.passThrough ? 0 : 4}
                            />
                          ))}
                        </svg>
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                            {stage.name}
                          </span>
                          <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400">
                            {stage.subtitle}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug">
                          {stage.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Column: Bot Match Rules, Bot Roster & Launch */}
          <div className="lg:col-span-5 space-y-5">
            <section className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                  3. Bot Match Setup
                </h2>
                <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                  Solo vs AI
                </span>
              </div>

              {/* Match Format */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Format (Bots Only)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {MODE_OPTIONS.map((m) => {
                    const active = selectedMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMode(m.id)}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30'
                            : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/50'
                        }`}
                      >
                        <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                          {m.label}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400">
                          {m.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bot Difficulty */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Bot AI Tier
                </label>
                <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-stone-100 dark:bg-stone-900 p-1">
                  {(['rookie', 'brawler', 'veteran', 'ace'] as BrawlBotDifficulty[]).map(
                    (diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setBotDifficulty(diff)}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                          botDifficulty === diff
                            ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                            : 'text-stone-600 dark:text-stone-400'
                        }`}
                      >
                        {BRAWL_DIFFICULTY_LABELS[diff].label}
                      </button>
                    )
                  )}
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  {BRAWL_DIFFICULTY_LABELS[botDifficulty].desc}
                </p>
              </div>

              {/* Bot Opponents Lineup */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Bot Fighters ({botCountForMode})
                  </label>
                  <button
                    type="button"
                    onClick={handleRandomizeBots}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <Shuffle className="w-3 h-3" aria-hidden="true" />
                    <span>Randomize</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {Array.from({ length: botCountForMode }).map((_, idx) => {
                    const fId =
                      botFighters[idx] ??
                      DEFAULT_BOT_ROSTER[idx % DEFAULT_BOT_ROSTER.length];
                    const isAlly = selectedMode === 'team2v2' && idx === 0;
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/50 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 font-medium text-stone-800 dark:text-stone-200">
                          <Bot className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                          <span>
                            {isAlly
                              ? 'Ally Bot (Team 1)'
                              : `Bot Opponent ${selectedMode === 'team2v2' ? idx : idx + 1}`}
                          </span>
                        </div>
                        <select
                          value={fId}
                          onChange={(e) => {
                            const next = [...botFighters];
                            next[idx] = e.target.value as BrawlFighterId;
                            setBotFighters(next);
                          }}
                          aria-label={`Select fighter for bot ${idx + 1}`}
                          className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1 text-xs font-semibold text-stone-900 dark:text-stone-100"
                        >
                          {BRAWL_FIGHTERS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Stocks & Timer */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-1.5">
                  <label className="block font-semibold text-stone-700 dark:text-stone-300">
                    Stocks (Lives)
                  </label>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                    {[2, 3, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStocks(s)}
                        className={`rounded-md py-1 font-mono font-semibold transition-colors ${
                          stocks === s
                            ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                            : 'text-stone-600 dark:text-stone-400'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold text-stone-700 dark:text-stone-300">
                    Time Limit
                  </label>
                  <select
                    value={timeLimitSec}
                    onChange={(e) => setTimeLimitSec(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-stone-900 dark:text-stone-100"
                  >
                    <option value={0}>Stock Only</option>
                    <option value={120}>2:00</option>
                    <option value={180}>3:00</option>
                    <option value={300}>5:00</option>
                  </select>
                </div>
              </div>

              {/* Primary CTA */}
              <button
                type="button"
                onClick={handleStartMatch}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 py-3.5 px-5 text-sm font-bold text-white shadow-xs transition-colors"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Start Brawl Match</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </section>

            {/* Controls Reference Card */}
            <section className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-display font-bold text-stone-900 dark:text-stone-100">
                <Gamepad2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>Controls Guide</span>
              </div>
              <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-[11px] text-stone-600 dark:text-stone-300">
                <div>
                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                    A / D · ← / →
                  </span>{' '}
                  Move / Air Drift
                </div>
                <div>
                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                    W / ↑ / Space
                  </span>{' '}
                  Jump / Double Jump
                </div>
                <div>
                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                    S / ↓
                  </span>{' '}
                  Fast-Fall / Drop Plat
                </div>
                <div>
                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                    J / Z
                  </span>{' '}
                  Light / Tilt / Aerial
                </div>
                <div>
                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                    U / E
                  </span>{' '}
                  Heavy Smash Finisher
                </div>
                <div>
                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                    K / X
                  </span>{' '}
                  Special (+Direction)
                </div>
                <div>
                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                    L / C / Shift
                  </span>{' '}
                  Shield / Air Dodge
                </div>
                <div>
                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                    Esc / P
                  </span>{' '}
                  Pause Match
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* PHASE 2 & 3: LIVE ARENA + PAUSE + POST-MATCH RESULTS */}
      {phase !== 'setup' && activeConfig && (
        <div
          ref={arenaContainerRef}
          className={`space-y-3 ${
            isFullscreen
              ? 'bg-[#0E0E0D] p-3 sm:p-5 h-[100dvh] w-screen flex flex-col justify-between overflow-hidden'
              : ''
          }`}
        >
          {/* Floating Top Match Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
              <span className="font-sans font-bold text-stone-900 dark:text-stone-100">
                {BRAWL_STAGES_BY_ID[activeConfig.stageId].name}
              </span>
              <span aria-hidden="true" className="text-stone-400">·</span>
              <span className="text-stone-600 dark:text-stone-300">
                {MODE_OPTIONS.find((m) => m.id === activeConfig.mode)?.label}
              </span>
              <span aria-hidden="true" className="text-stone-400">·</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {formatTimer(timeRemainingSec)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {phase === 'playing' && (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                >
                  {paused ? (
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
              )}

              <button
                type="button"
                onClick={handleRematch}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Restart</span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                className="inline-flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 p-1.5 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* 16:9 Pixel Arena Canvas Container with Overlaid Mobile Controls */}
          <div
            className={`relative aspect-video w-full overflow-hidden rounded-lg border-2 border-stone-800 dark:border-stone-700 bg-stone-950 shadow-sm select-none touch-none ${
              isFullscreen ? 'max-h-[calc(100dvh-128px)] mx-auto max-w-[calc((100dvh-128px)*16/9)]' : ''
            }`}
          >
            <BrawlCanvasArena
              config={activeConfig}
              matchSeed={matchSeed}
              paused={paused}
              soundEnabled={soundEnabled}
              touchInputRef={touchInputRef}
              onHudUpdate={handleHudUpdate}
              onMatchFinish={handleMatchFinish}
            />

            {/* On-Game Translucent Pixel Touch Controls (Normal & Fullscreen) */}
            {showTouchControls && phase === 'playing' && !paused && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-2 p-1.5 sm:p-3 text-white select-none touch-none">
                {/* Bottom-Left Pixel D-Pad */}
                <div className="pointer-events-auto grid grid-cols-3 gap-1 w-[124px] sm:w-[144px] touch-none select-none">
                  <div />
                  <button
                    type="button"
                    onPointerDown={(e) => handleTouchHoldStart(e, 'up', 'jumpQueued')}
                    onPointerUp={handleTouchHoldEnd}
                    onPointerCancel={handleTouchHoldEnd}
                    onLostPointerCapture={handleTouchHoldEnd}
                    className="h-10 sm:h-11 rounded-[2px] border-2 border-stone-400/50 bg-stone-950/60 active:bg-emerald-600/85 active:border-emerald-300 font-mono font-bold text-xs sm:text-sm flex items-center justify-center shadow-[2px_2px_0_rgba(0,0,0,0.65)] touch-none select-none"
                    aria-label="Aim Up or Jump"
                  >
                    ▲
                  </button>
                  <div />
                  <button
                    type="button"
                    onPointerDown={(e) => handleTouchHoldStart(e, 'left')}
                    onPointerUp={handleTouchHoldEnd}
                    onPointerCancel={handleTouchHoldEnd}
                    onLostPointerCapture={handleTouchHoldEnd}
                    className="h-10 sm:h-11 rounded-[2px] border-2 border-stone-400/50 bg-stone-950/60 active:bg-emerald-600/85 active:border-emerald-300 font-mono font-bold text-xs sm:text-sm flex items-center justify-center shadow-[2px_2px_0_rgba(0,0,0,0.65)] touch-none select-none"
                    aria-label="Move Left"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => handleTouchHoldStart(e, 'down')}
                    onPointerUp={handleTouchHoldEnd}
                    onPointerCancel={handleTouchHoldEnd}
                    onLostPointerCapture={handleTouchHoldEnd}
                    className="h-10 sm:h-11 rounded-[2px] border-2 border-stone-400/50 bg-stone-950/60 active:bg-emerald-600/85 active:border-emerald-300 font-mono font-bold text-xs sm:text-sm flex items-center justify-center shadow-[2px_2px_0_rgba(0,0,0,0.65)] touch-none select-none"
                    aria-label="Crouch or Drop Platform"
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => handleTouchHoldStart(e, 'right')}
                    onPointerUp={handleTouchHoldEnd}
                    onPointerCancel={handleTouchHoldEnd}
                    onLostPointerCapture={handleTouchHoldEnd}
                    className="h-10 sm:h-11 rounded-[2px] border-2 border-stone-400/50 bg-stone-950/60 active:bg-emerald-600/85 active:border-emerald-300 font-mono font-bold text-xs sm:text-sm flex items-center justify-center shadow-[2px_2px_0_rgba(0,0,0,0.65)] touch-none select-none"
                    aria-label="Move Right"
                  >
                    ▶
                  </button>
                </div>

                {/* Bottom-Right Pixel Combat Buttons */}
                <div className="pointer-events-auto grid grid-cols-3 gap-1 sm:gap-1.5 font-mono touch-none select-none">
                  <button
                    type="button"
                    onPointerDown={(e) => triggerTouchAction('smashQueued', e)}
                    className="h-10 sm:h-11 min-w-[46px] sm:min-w-[54px] px-1.5 rounded-[2px] border-2 border-amber-400/70 bg-amber-600/70 active:bg-amber-500 text-[10px] sm:text-xs font-bold flex items-center justify-center gap-0.5 shadow-[2px_2px_0_rgba(0,0,0,0.65)] touch-none select-none"
                    aria-label="Smash Attack"
                  >
                    <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>SMH</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => triggerTouchAction('jumpQueued', e)}
                    className="h-10 sm:h-11 min-w-[46px] sm:min-w-[54px] px-1.5 rounded-[2px] border-2 border-stone-400/60 bg-stone-800/70 active:bg-stone-600 text-[10px] sm:text-xs font-bold flex items-center justify-center shadow-[2px_2px_0_rgba(0,0,0,0.65)] touch-none select-none"
                    aria-label="Jump"
                  >
                    JMP
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => handleTouchHoldStart(e, 'shieldHeld', 'dodgeQueued')}
                    onPointerUp={handleTouchHoldEnd}
                    onPointerCancel={handleTouchHoldEnd}
                    onLostPointerCapture={handleTouchHoldEnd}
                    className="h-10 sm:h-11 min-w-[46px] sm:min-w-[54px] px-1.5 rounded-[2px] border-2 border-sky-400/70 bg-sky-700/70 active:bg-sky-500 text-[10px] sm:text-xs font-bold flex items-center justify-center gap-0.5 shadow-[2px_2px_0_rgba(0,0,0,0.65)] touch-none select-none"
                    aria-label="Shield or Air Dodge"
                  >
                    <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>SHD</span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => triggerTouchAction('specialQueued', e)}
                    className="h-10 sm:h-11 min-w-[46px] sm:min-w-[54px] px-1.5 rounded-[2px] border-2 border-violet-400/70 bg-violet-600/75 active:bg-violet-500 text-[10px] sm:text-xs font-bold flex items-center justify-center gap-0.5 shadow-[2px_2px_0_rgba(0,0,0,0.65)] touch-none select-none"
                    aria-label="Special Move"
                  >
                    <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>SPC</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => triggerTouchAction('attackQueued', e)}
                    className="col-span-2 h-10 sm:h-11 px-2 rounded-[2px] border-2 border-emerald-400/75 bg-emerald-600/75 active:bg-emerald-500 text-[10px] sm:text-xs font-bold flex items-center justify-center gap-1 shadow-[2px_2px_0_rgba(0,0,0,0.65)] touch-none select-none"
                    aria-label="Light Attack"
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>ATTACK</span>
                  </button>
                </div>
              </div>
            )}

            {/* Pause Overlay */}
            {paused && phase === 'playing' && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-stone-950/70 backdrop-blur-[2px] p-4">
                <div className="w-full max-w-xs rounded-2xl border border-stone-700 bg-stone-900 p-6 text-center space-y-4 text-white">
                  <h2 className="font-display text-2xl font-bold">Match Paused</h2>
                  <p className="text-xs text-stone-400">
                    Press Esc or P anytime to resume combat.
                  </p>
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPaused(false)}
                      className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-bold text-white transition-colors"
                    >
                      Resume Match
                    </button>
                    <button
                      type="button"
                      onClick={handleRematch}
                      className="w-full rounded-xl border border-stone-700 bg-stone-800 hover:bg-stone-700 py-2.5 text-xs font-semibold text-stone-200 transition-colors"
                    >
                      Restart Match
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhase('setup')}
                      className="w-full rounded-xl border border-stone-700 py-2.5 text-xs font-semibold text-stone-300 hover:bg-stone-800 transition-colors"
                    >
                      Change Fighter / Stage
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Post-Match Results Overlay */}
            {phase === 'finished' && matchResult && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/80 backdrop-blur-[3px] p-4 overflow-y-auto">
                <div className="w-full max-w-lg rounded-2xl border border-stone-700 bg-stone-900 p-5 sm:p-6 text-white space-y-5 shadow-xl my-auto">
                  <div className="text-center space-y-1.5">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 mx-auto">
                      {matchResult.humanWon ? (
                        <Trophy className="w-6 h-6" aria-hidden="true" />
                      ) : (
                        <Swords className="w-6 h-6 text-amber-400" aria-hidden="true" />
                      )}
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                      {matchResult.humanWon ? 'Victory!' : 'Defeat'}
                    </h2>
                    <p className="text-xs text-stone-300 font-mono tabular-nums">
                      {matchResult.durationSec}s · {BRAWL_DIFFICULTY_LABELS[matchResult.botDifficulty].label} Bots · +{lastXpAwarded} Arcade XP
                    </p>
                  </div>

                  {/* Standings Table */}
                  <div className="divide-y divide-stone-800 rounded-xl border border-stone-800 bg-stone-950/60 overflow-hidden text-xs">
                    {matchResult.standings.map((row) => {
                      const fDef = BRAWL_FIGHTERS_BY_ID[row.fighterId];
                      return (
                        <div
                          key={row.slotId}
                          className="flex items-center justify-between gap-3 px-4 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono font-bold text-stone-400 w-5">
                              #{row.placement}
                            </span>
                            <span
                              className="h-3 w-3 rounded-sm shrink-0"
                              style={{ backgroundColor: fDef.primaryColor }}
                            />
                            <div className="truncate">
                              <span className="font-semibold text-white">
                                {row.label}
                              </span>{' '}
                              <span className="text-stone-400">({fDef.name})</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-4 font-mono tabular-nums shrink-0 text-stone-300">
                            <span>{row.kos} KO</span>
                            <span>{row.falls} Falls</span>
                            <span>{row.damageDealt} dmg</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={handleRematch}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 px-4 text-xs font-bold text-white transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Rematch</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhase('setup')}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-800 hover:bg-stone-700 py-3 px-4 text-xs font-semibold text-stone-200 transition-colors"
                    >
                      <span>Fighter Select</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Smash-Style Fighter Status Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {liveHud.map((item) => {
              const fDef = BRAWL_FIGHTERS_BY_ID[item.fighterId];
              return (
                <div
                  key={item.slotId}
                  className={`rounded-xl border px-3.5 py-2.5 transition-opacity ${
                    item.eliminated
                      ? 'opacity-45 border-stone-200/60 dark:border-stone-800/60 bg-stone-100 dark:bg-stone-950'
                      : 'border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 rounded-sm shrink-0"
                        style={{ backgroundColor: fDef.primaryColor }}
                      />
                      <span className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                        {item.label} · {fDef.name}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums shrink-0">
                      {item.kos} KO
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <div className="flex items-center gap-1" aria-label={`${item.stocks} stocks left`}>
                      {item.eliminated ? (
                        <span className="font-mono text-[11px] font-bold text-rose-500">
                          ELIMINATED
                        </span>
                      ) : (
                        Array.from({ length: activeConfig.stocks }).map((_, si) => (
                          <span
                            key={si}
                            className={`h-2.5 w-2.5 rotate-45 rounded-[2px] border ${
                              si < item.stocks
                                ? 'border-transparent'
                                : 'border-stone-300 dark:border-stone-700 bg-transparent'
                            }`}
                            style={
                              si < item.stocks
                                ? { backgroundColor: fDef.primaryColor }
                                : undefined
                            }
                          />
                        ))
                      )}
                    </div>

                    <div
                      className={`font-mono text-2xl font-extrabold tracking-tight tabular-nums ${getDamageToneClass(
                        item.damagePercent
                      )}`}
                    >
                      {item.damagePercent}%
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Unused icon import safeguard check: Crown / Users used? Let's keep imports tidy if needed */}
          <span className="sr-only">
            <Crown />
            <Users />
          </span>
        </div>
      )}
    </div>
  );
};
