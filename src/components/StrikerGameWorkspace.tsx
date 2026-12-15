import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Flame,
  HelpCircle,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { StrikerViewport, type StrikerViewportCommand } from '../striker/StrikerViewport';
import {
  STRIKER_BALLS,
  STRIKER_DIFFICULTIES,
  STRIKER_STADIUM_THEMES,
  type DiveZone,
  type StoredStrikerProgress,
  type StrikerBallId,
  type StrikerCameraMode,
  type StrikerDifficulty,
  type StrikerHudSnapshot,
  type StrikerMatchSummary,
  type StrikerMode,
  type StrikerStadiumTheme,
} from '../types/striker';
import {
  ARCADE_UNLOCKABLES,
  type StoredArcadeState,
} from '../types/arcade';
import {
  isItemUnlocked,
  loadArcadeState,
  recordDailyProgress,
  unlockArcadeItem,
} from '../utils/arcadeProgress';
import {
  loadStrikerProgress,
  recordStrikerMatchResult,
  saveStrikerSelection,
} from '../utils/storage';
import { useLiveArcadeReporter } from '../hooks/useLiveArcadeReporter';

interface StrikerGameWorkspaceProps {
  soundEnabled: boolean;
  onToggleSound?: () => void;
  onBackToHub: () => void;
  onStatsChange?: () => void;
  playerNickname?: string;
}

const MODE_OPTIONS: {
  id: StrikerMode;
  title: string;
  badge: string;
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'duel',
    title: 'Penalty Duel',
    badge: '5 Rounds + SD',
    description: 'Alternate striking curved penalties and diving in goal to stop the AI striker.',
    icon: <Shield className="w-4 h-4 text-emerald-400" aria-hidden="true" />,
  },
  {
    id: 'freekick',
    title: 'Free-Kick Curve',
    badge: 'Wall & Targets',
    description: 'Bend shots around jumping defender walls into top-bins rings as distance grows.',
    icon: <Target className="w-4 h-4 text-amber-400" aria-hidden="true" />,
  },
  {
    id: 'blitz',
    title: '60s Time Blitz',
    badge: 'Rapid Combo',
    description: 'Rapid-fire 60-second shootout. Chain goals fast for combo multipliers.',
    icon: <Timer className="w-4 h-4 text-sky-400" aria-hidden="true" />,
  },
  {
    id: 'pass-and-play',
    title: 'Pass & Play 2P',
    badge: 'Local 1v1',
    description: 'Take turns on one screen: Keeper secretly picks a corner, then Striker flicks!',
    icon: <Users className="w-4 h-4 text-violet-400" aria-hidden="true" />,
  },
];

const INITIAL_HUD: StrikerHudSnapshot = {
  mode: 'duel',
  phase: 'aiming',
  turnRole: 'player-shoot',
  round: 1,
  maxRounds: 5,
  isSuddenDeath: false,
  p1Score: 0,
  aiScore: 0,
  p1History: ['pending', 'pending', 'pending', 'pending', 'pending'],
  aiHistory: ['pending', 'pending', 'pending', 'pending', 'pending'],
  freeKickScore: 0,
  freeKickLives: 3,
  freeKickStreak: 0,
  freeKickLevel: 1,
  blitzTimeLeftSec: 60,
  blitzGoals: 0,
  blitzCombo: 0,
  windMps: 0,
  windDirLabel: 'Calm',
  kickDistanceM: 11,
  lastOutcome: null,
  lastBannerText: 'Flick toward goal & bend to curve!',
  lastSubText: 'Swipe up for power; arc left or right to bend around the keeper',
  lastShotSpeedKmh: 0,
  lastCurvePts: 0,
  aimPreview: { isAiming: false, powerPct: 0, curvePct: 0, liftPct: 0 },
  keeperWindowRemainingSec: 0,
  selectedDive: null,
  passAndPlaySecretReady: false,
  canReplay: false,
  isReplaying: false,
  matchSummary: null,
};

export const StrikerGameWorkspace: React.FC<StrikerGameWorkspaceProps> = ({
  soundEnabled,
  onToggleSound,
  onBackToHub,
  onStatsChange,
  playerNickname,
}) => {
  const [progress, setProgress] = useState<StoredStrikerProgress>(() => loadStrikerProgress());
  const [mode, setMode] = useState<StrikerMode>(() => loadStrikerProgress().selectedMode);
  const [difficulty, setDifficulty] = useState<StrikerDifficulty>(
    () => loadStrikerProgress().selectedDifficulty
  );
  const [stadiumTheme, setStadiumTheme] = useState<StrikerStadiumTheme>(
    () => loadStrikerProgress().selectedTheme
  );
  const [ballId, setBallId] = useState<StrikerBallId>(() => loadStrikerProgress().selectedBallId);
  const [cameraMode, setCameraMode] = useState<StrikerCameraMode>('striker');

  const [screen, setScreen] = useState<'lobby' | 'playing'>('lobby');
  const [runNonce, setRunNonce] = useState(1);
  const [hud, setHud] = useState<StrikerHudSnapshot>(INITIAL_HUD);
  const [matchSummary, setMatchSummary] = useState<StrikerMatchSummary | null>(null);
  const [command, setCommand] = useState<StrikerViewportCommand | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [arcadeState, setArcadeState] = useState<StoredArcadeState>(() => loadArcadeState());
  const [unlockNotice, setUnlockNotice] = useState<string>('');

  const { containerRef: arenaRef, isFullscreen, toggleFullscreen } =
    useFullscreen<HTMLDivElement>();

  const strikerHudRef = useRef(hud);
  strikerHudRef.current = hud;

  const strikerModeLabel =
    MODE_OPTIONS.find((m) => m.id === mode)?.title ?? mode;
  const strikerHeadline =
    mode === 'freekick'
      ? `${hud.freeKickScore} pts · Lv ${hud.freeKickLevel} · ${hud.freeKickStreak} streak`
      : mode === 'blitz'
        ? `${hud.blitzGoals} goals · ${Math.round(hud.blitzTimeLeftSec)}s left`
        : `You ${hud.p1Score} - ${hud.aiScore} ${mode === 'pass-and-play' ? 'P2' : 'AI'} · Rd ${hud.round}`;

  useLiveArcadeReporter({
    active: screen === 'playing' && !matchSummary,
    gameId: 'striker',
    nickname: playerNickname,
    modeLabel: `${strikerModeLabel} · ${difficulty}`,
    opponentLabel: mode === 'pass-and-play' ? 'Local Player 2' : `AI Keeper (${difficulty})`,
    headline: strikerHeadline,
    resetKey: `${runNonce}-${mode}`,
    getStatePayload: () => {
      const h = strikerHudRef.current;
      return {
        mode: h.mode,
        diff: difficulty,
        round: h.round,
        maxRounds: h.maxRounds,
        sd: h.isSuddenDeath,
        p1: h.p1Score,
        ai: h.aiScore,
        p1Hist: h.p1History,
        aiHist: h.aiHistory,
        fkScore: h.freeKickScore,
        fkLives: h.freeKickLives,
        fkStreak: h.freeKickStreak,
        fkLevel: h.freeKickLevel,
        blitzLeft: Math.round(h.blitzTimeLeftSec),
        blitzGoals: h.blitzGoals,
        turnRole: h.turnRole,
        banner: h.lastBannerText.slice(0, 60),
        speed: Math.round(h.lastShotSpeedKmh),
      };
    },
  });

  // Sync user selections into localStorage
  useEffect(() => {
    saveStrikerSelection({
      selectedMode: mode,
      selectedDifficulty: difficulty,
      selectedTheme: stadiumTheme,
      selectedBallId: ballId,
    });
  }, [ballId, difficulty, mode, stadiumTheme]);

  const handleHudUpdate = useCallback((nextHud: StrikerHudSnapshot) => {
    setHud(nextHud);
  }, []);

  const handleMatchFinished = useCallback(
    (summary: StrikerMatchSummary) => {
      setMatchSummary(summary);
      const nextProgress = recordStrikerMatchResult({
        mode,
        wonDuel: mode === 'duel' && summary.winner === 'p1',
        goalsScored: summary.goalsScored,
        topBinsCount: summary.topBinsCount,
        savesMade: summary.savesMade,
        freeKickPoints: summary.freeKickPoints,
        bestShotSpeedKmh: summary.bestShotSpeedKmh,
        bestStreak: summary.bestStreak,
      });
      setProgress(nextProgress);
      recordDailyProgress({
        addStrikerGoals: summary.goalsScored,
        addStrikerWins: mode === 'duel' && summary.winner === 'p1' ? 1 : 0,
        bonusXp: summary.xpEarned,
      });
      onStatsChange?.();
    },
    [mode, onStatsChange]
  );

  const handleKickOff = () => {
    setMatchSummary(null);
    setHud({ ...INITIAL_HUD, mode });
    setRunNonce((n) => n + 1);
    setScreen('playing');
  };

  const handleRestart = () => {
    setMatchSummary(null);
    setHud({ ...INITIAL_HUD, mode });
    setRunNonce((n) => n + 1);
  };

  const issueDiveCommand = (zone: DiveZone) => {
    setCommand({ type: 'dive', zone, nonce: Date.now() + Math.random() });
  };

  const issueReplayCommand = () => {
    setCommand({ type: 'replay', nonce: Date.now() + Math.random() });
  };

  const cycleCamera = () => {
    setCameraMode((prev) =>
      prev === 'striker' ? 'broadcast' : prev === 'broadcast' ? 'keeper' : 'striker'
    );
  };

  if (screen === 'lobby') {
    return (
      <div className="space-y-6">
        {/* Top Lobby Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Arcade Hub</span>
            </button>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                Striker Shootout 3D
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Flick-to-curve Magnus physics · Articulated keeper duels · Dynamic net &amp; slow-mo replays
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleKickOff}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>Kick Off Match</span>
          </button>
        </div>

        {/* Career Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-4">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Duel Wins
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
              {progress.duelWins}
            </div>
          </div>
          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-4">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Career Goals
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {progress.goalsScored}
            </div>
          </div>
          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-4">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Top Bins
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {progress.topBinsScored}
            </div>
          </div>
          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-4">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Best Free-Kick
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
              {progress.bestFreeKickScore.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-4 col-span-2 sm:col-span-1">
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Fastest Strike
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
              {progress.bestShotSpeedKmh > 0 ? `${progress.bestShotSpeedKmh} km/h` : '—'}
            </div>
          </div>
        </div>

        {/* Configuration Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Match Mode Picker */}
          <div className="lg:col-span-7 space-y-4 rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-6">
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
              1. Choose Game Mode
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MODE_OPTIONS.map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                      active
                        ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/25 ring-1 ring-emerald-600'
                        : 'border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/50 hover:border-stone-300 dark:hover:border-stone-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                        {m.icon}
                        <span>{m.title}</span>
                      </div>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                        {m.badge}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                      {m.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Difficulty & How to Flick */}
            <div className="pt-3 border-t border-stone-200/70 dark:border-stone-800/70 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Goalkeeper &amp; Striker AI Tier
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {STRIKER_DIFFICULTIES.map((d) => {
                  const active = difficulty === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDifficulty(d.id)}
                      className={`rounded-lg py-2 px-3 text-xs font-semibold border transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-700 text-white'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Stadium & Match Ball */}
          <div className="lg:col-span-5 space-y-5 rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                  2. Stadium Atmosphere
                </h2>
                <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  {arcadeState.xp.toLocaleString()} XP
                </span>
              </div>
              <div className="space-y-2">
                {STRIKER_STADIUM_THEMES.map((t) => {
                  const active = stadiumTheme === t.id;
                  const unlocked = isItemUnlocked(arcadeState, 'striker-stadium', t.id);
                  const shopItem = ARCADE_UNLOCKABLES.find(
                    (u) => u.category === 'striker-stadium' && u.targetId === t.id
                  );
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        if (unlocked) {
                          setStadiumTheme(t.id);
                          setProgress(saveStrikerSelection({ selectedTheme: t.id }));
                          setUnlockNotice('');
                          return;
                        }
                        if (shopItem) {
                          const res = unlockArcadeItem(shopItem.id);
                          setArcadeState(res.state);
                          if (res.ok) {
                            setStadiumTheme(t.id);
                            setProgress(saveStrikerSelection({ selectedTheme: t.id }));
                            setUnlockNotice(`Unlocked & equipped ${t.label}!`);
                            onStatsChange?.();
                          } else {
                            setUnlockNotice(
                              `Need ${shopItem.costXp.toLocaleString()} XP to unlock ${t.label} (you have ${res.state.xp.toLocaleString()} XP).`
                            );
                          }
                        }
                      }}
                      className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/25'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/40 dark:bg-stone-900/40 hover:bg-stone-100 dark:hover:bg-stone-900'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                          {t.label}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400">
                          {t.subtitle}
                        </div>
                      </div>
                      {!unlocked && shopItem ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-600 dark:text-amber-300 shrink-0 tabular-nums">
                          <Lock className="w-3 h-3" aria-hidden="true" />
                          {shopItem.costXp} XP
                        </span>
                      ) : (
                        <Sparkles
                          className={`w-4 h-4 ${
                            active ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-400 opacity-40'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-stone-200/70 dark:border-stone-800/70">
              <h2 className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                Match Ball
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {STRIKER_BALLS.map((b) => {
                  const active = ballId === b.id;
                  const unlocked = isItemUnlocked(arcadeState, 'striker-ball', b.id);
                  const shopItem = ARCADE_UNLOCKABLES.find(
                    (u) => u.category === 'striker-ball' && u.targetId === b.id
                  );
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        if (unlocked) {
                          setBallId(b.id);
                          setProgress(saveStrikerSelection({ selectedBallId: b.id }));
                          setUnlockNotice('');
                          return;
                        }
                        if (shopItem) {
                          const res = unlockArcadeItem(shopItem.id);
                          setArcadeState(res.state);
                          if (res.ok) {
                            setBallId(b.id);
                            setProgress(saveStrikerSelection({ selectedBallId: b.id }));
                            setUnlockNotice(`Unlocked & equipped ${b.name}!`);
                            onStatsChange?.();
                          } else {
                            setUnlockNotice(
                              `Need ${shopItem.costXp.toLocaleString()} XP to unlock ${b.name} (you have ${res.state.xp.toLocaleString()} XP).`
                            );
                          }
                        }
                      }}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/25'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/40 dark:bg-stone-900/40 hover:bg-stone-100 dark:hover:bg-stone-900'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-6 w-6 rounded-full border border-stone-400/50 shrink-0"
                          style={{
                            background: `radial-gradient(circle at 35% 35%, ${b.primaryHex} 45%, ${b.panelHex} 100%)`,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                            {b.name}
                          </div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                            {b.subtitle}
                          </div>
                        </div>
                      </div>
                      {!unlocked && shopItem && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-bold text-amber-600 dark:text-amber-300 shrink-0 tabular-nums">
                          <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                          {shopItem.costXp}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {unlockNotice && (
                <div className="text-xs font-medium text-amber-600 dark:text-amber-300">
                  {unlockNotice}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-stone-200/70 dark:border-stone-800/70 bg-stone-50 dark:bg-stone-900/60 p-3.5 text-xs text-stone-600 dark:text-stone-300 space-y-1">
              <div className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <CircleDot className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                <span>How to Flick &amp; Curve</span>
              </div>
              <p>
                Swipe upward toward the goal. Bow your swipe sideways like a banana arc (or whip left/right at the end) to apply real Magnus curve spin around the wall and keeper!
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={arenaRef}
      className={
        isFullscreen
          ? 'relative h-[100dvh] w-screen bg-stone-950 overflow-hidden select-none'
          : 'relative h-[74dvh] min-h-[480px] max-h-[840px] w-full rounded-2xl border border-stone-800 bg-stone-950 overflow-hidden select-none shadow-lg'
      }
    >
      {/* Full-Bleed 3D WebGL Stadium */}
      <StrikerViewport
        mode={mode}
        difficulty={difficulty}
        stadiumTheme={stadiumTheme}
        ballId={ballId}
        cameraMode={cameraMode}
        soundEnabled={soundEnabled}
        runNonce={runNonce}
        command={command}
        onHudUpdate={handleHudUpdate}
        onMatchFinished={handleMatchFinished}
      />

      {/* Top Broadcast Scorebug HUD (Zero backdrop-blur over WebGL!) */}
      <div className="pointer-events-none absolute top-3 inset-x-3 z-20 flex flex-wrap items-start justify-between gap-2">
        {/* Left: Back + Match Scoreboard */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-stone-700/80 bg-stone-950/90 px-3 py-2 text-xs text-stone-100 shadow-md">
          <button
            type="button"
            onClick={() => setScreen('lobby')}
            className="inline-flex items-center gap-1 rounded-lg bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 text-[11px] font-semibold text-stone-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Setup</span>
          </button>

          {(mode === 'duel' || mode === 'pass-and-play') && (
            <div className="flex items-center gap-3 pl-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-emerald-400">
                  {mode === 'pass-and-play' ? 'P1' : 'YOU'}
                </span>
                <span className="font-mono text-base font-extrabold tabular-nums">
                  {hud.p1Score}
                </span>
                <div className="hidden md:flex items-center gap-1 ml-1">
                  {hud.p1History.slice(-5).map((res, idx) => (
                    <span
                      key={idx}
                      className={`h-2.5 w-2.5 rounded-full border ${
                        res === 'goal'
                          ? 'bg-emerald-500 border-emerald-300'
                          : res === 'miss'
                          ? 'bg-rose-500 border-rose-300'
                          : 'bg-stone-800 border-stone-600'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <span className="text-stone-500 font-mono text-[11px]">
                {hud.isSuddenDeath ? 'SD' : `R${hud.round}/5`}
              </span>

              <div className="flex items-center gap-1.5">
                <div className="hidden md:flex items-center gap-1 mr-1">
                  {hud.aiHistory.slice(-5).map((res, idx) => (
                    <span
                      key={idx}
                      className={`h-2.5 w-2.5 rounded-full border ${
                        res === 'goal'
                          ? 'bg-amber-400 border-amber-200'
                          : res === 'miss'
                          ? 'bg-rose-500 border-rose-300'
                          : 'bg-stone-800 border-stone-600'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono text-base font-extrabold tabular-nums">
                  {hud.aiScore}
                </span>
                <span className="text-[11px] font-bold text-sky-400">
                  {mode === 'pass-and-play' ? 'P2' : 'GK'}
                </span>
              </div>
            </div>
          )}

          {mode === 'freekick' && (
            <div className="flex items-center gap-3 font-mono tabular-nums">
              <span className="font-bold text-amber-400">
                {hud.freeKickScore.toLocaleString()} PTS
              </span>
              <span className="text-stone-500">·</span>
              <span>LVL {hud.freeKickLevel}</span>
              <span className="text-stone-500">·</span>
              <span className="text-emerald-400">{hud.freeKickStreak}x</span>
              <span className="text-stone-500">·</span>
              <span className="text-rose-400">
                {'●'.repeat(Math.max(0, hud.freeKickLives))}
                {'○'.repeat(Math.max(0, 3 - hud.freeKickLives))}
              </span>
            </div>
          )}

          {mode === 'blitz' && (
            <div className="flex items-center gap-3 font-mono tabular-nums">
              <span
                className={`text-sm font-extrabold ${
                  hud.blitzTimeLeftSec <= 10 ? 'text-rose-400' : 'text-sky-300'
                }`}
              >
                {hud.blitzTimeLeftSec}s
              </span>
              <span className="text-stone-500">·</span>
              <span className="text-emerald-400 font-bold">{hud.blitzGoals} GOALS</span>
              <span className="text-stone-500">·</span>
              <span className="text-amber-400">{hud.blitzCombo}x</span>
            </div>
          )}
        </div>

        {/* Right: Distance & Wind Indicator */}
        <div className="flex items-center gap-2 rounded-xl border border-stone-700/80 bg-stone-950/90 px-3 py-2 text-[11px] font-mono text-stone-200 tabular-nums shadow-md">
          <span>{hud.kickDistanceM}m</span>
          {hud.windMps > 0 && (
            <>
              <span className="text-stone-600">·</span>
              <span className="inline-flex items-center gap-1 text-sky-300">
                <Wind className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {hud.windDirLabel} {hud.windMps}m/s
                </span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Top-Center Live Status / Outcome Banner */}
      <div className="pointer-events-none absolute top-16 inset-x-4 z-10 flex flex-col items-center text-center">
        <div
          className={`rounded-xl border px-4 py-2 shadow-md transition-colors ${
            hud.lastOutcome === 'top-bins' || hud.lastOutcome === 'goal'
              ? hud.phase === 'shot-result'
                ? 'border-emerald-500/80 bg-emerald-950/95 text-emerald-100'
                : 'border-stone-700/80 bg-stone-950/88 text-stone-100'
              : hud.phase === 'shot-result' && hud.lastOutcome
              ? 'border-amber-500/70 bg-stone-950/95 text-amber-100'
              : 'border-stone-700/70 bg-stone-950/85 text-stone-100'
          }`}
        >
          <div className="font-display text-sm sm:text-base font-bold tracking-tight">
            {hud.lastBannerText}
          </div>
          <div className="text-[11px] text-stone-300">{hud.lastSubText}</div>
        </div>
      </div>

      {/* Live Drag Readout while Aiming */}
      {hud.aimPreview.isAiming && (
        <div className="pointer-events-none absolute bottom-20 left-3 z-20 rounded-xl border border-emerald-500/50 bg-stone-950/92 px-3.5 py-2.5 text-xs font-mono text-stone-100 space-y-1 shadow-md">
          <div className="flex items-center justify-between gap-4">
            <span className="text-stone-400">POWER</span>
            <span className="font-bold text-emerald-400">{hud.aimPreview.powerPct}%</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-stone-400">CURVE</span>
            <span className="font-bold text-amber-300">
              {hud.aimPreview.curvePct === 0
                ? 'STRAIGHT'
                : hud.aimPreview.curvePct > 0
                ? `← ${Math.abs(hud.aimPreview.curvePct)}%`
                : `${Math.abs(hud.aimPreview.curvePct)}% →`}
            </span>
          </div>
        </div>
      )}

      {/* Goalkeeper Dive Target Pad during 'keeper-ready' */}
      {hud.phase === 'keeper-ready' && (
        <div className="absolute inset-x-4 bottom-20 top-28 z-20 flex flex-col items-center justify-center pointer-events-none">
          <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-sky-500/40 bg-stone-950/85 p-3 space-y-2.5 shadow-xl">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="font-bold text-sky-300">TAP CORNER OR SWIPE TO DIVE</span>
              <span className="text-amber-300 font-bold tabular-nums">
                {hud.keeperWindowRemainingSec.toFixed(1)}s
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'top-left', label: '↖ Top Left' },
                  { id: 'center', label: '↑ Stay Center' },
                  { id: 'top-right', label: 'Top Right ↗' },
                  { id: 'bottom-left', label: '↙ Low Left' },
                  { id: 'center', label: 'Hands Up', hideOnDup: true },
                  { id: 'bottom-right', label: 'Low Right ↘' },
                ] as { id: DiveZone; label: string; hideOnDup?: boolean }[]
              ).map((z, idx) => {
                if (z.hideOnDup) {
                  return <div key={idx} className="hidden sm:block" />;
                }
                const selected = hud.selectedDive === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => issueDiveCommand(z.id)}
                    className={`min-h-[46px] rounded-xl border px-2 py-2 text-xs font-bold transition-colors ${
                      selected
                        ? 'border-emerald-400 bg-emerald-600 text-white'
                        : 'border-stone-700 bg-stone-900/95 text-stone-100 hover:bg-sky-900/70 hover:border-sky-400'
                    }`}
                  >
                    {z.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Action Dock */}
      <div className="pointer-events-none absolute bottom-3 inset-x-3 z-20 flex flex-col items-center gap-2">
        {showHelp && (
          <div className="pointer-events-auto max-w-md rounded-xl border border-stone-700 bg-stone-950/95 p-3.5 text-xs text-stone-200 space-y-1.5 shadow-xl">
            <div className="font-bold text-emerald-400">Flick-to-Curve Controls</div>
            <p>
              <strong>Shoot:</strong> Drag upward from the ball toward goal. Curve your swipe path like an arc (or whip sideways at the end) to bend the ball around the wall &amp; keeper!
            </p>
            <p>
              <strong>Keep Goal:</strong> When defending, tap one of the 5 goal corners or swipe left/right before the whistle finishes.
            </p>
          </div>
        )}

        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-950/92 px-2.5 py-1.5 shadow-lg">
          {mode === 'pass-and-play' && hud.phase === 'aiming' && (
            <div className="flex items-center gap-1 pr-2 border-r border-stone-700">
              <span className="text-[10px] font-mono text-violet-300 hidden sm:inline">
                {hud.passAndPlaySecretReady ? 'Keeper Locked' : 'Secret GK Dive:'}
              </span>
              {(
                [
                  { id: 'top-left', label: '↖' },
                  { id: 'bottom-left', label: '↙' },
                  { id: 'center', label: '•' },
                  { id: 'bottom-right', label: '↘' },
                  { id: 'top-right', label: '↗' },
                ] as { id: DiveZone; label: string }[]
              ).map((z) => (
                <button
                  key={z.id}
                  type="button"
                  title={`Secretly dive ${z.id}`}
                  onClick={() => issueDiveCommand(z.id)}
                  className="h-8 w-8 rounded-lg border border-stone-700 bg-stone-900 hover:bg-violet-900/60 text-xs font-bold text-stone-200"
                >
                  {z.label}
                </button>
              ))}
            </div>
          )}

          {dockOpen && (
            <>
              <button
                type="button"
                onClick={cycleCamera}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 text-[11px] font-semibold text-stone-200 transition-colors"
              >
                <Camera className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span className="capitalize">{cameraMode} Cam</span>
              </button>

              {hud.canReplay && (
                <button
                  type="button"
                  onClick={issueReplayCommand}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors"
                >
                  <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Replay</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 text-[11px] font-semibold text-stone-200 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Restart</span>
              </button>

              {onToggleSound && (
                <button
                  type="button"
                  onClick={onToggleSound}
                  className="inline-flex items-center gap-1 rounded-lg bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 text-[11px] font-semibold text-stone-200 transition-colors"
                  aria-label={soundEnabled ? 'Mute audio' : 'Unmute audio'}
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                className="inline-flex items-center gap-1 rounded-lg bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 text-[11px] font-semibold text-stone-200 transition-colors"
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowHelp((h) => !h)}
                className="inline-flex items-center gap-1 rounded-lg bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 text-[11px] font-semibold text-stone-200 transition-colors"
                aria-label="Controls help"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-lg bg-stone-800 hover:bg-stone-700 px-2 py-1.5 text-[11px] font-semibold text-stone-300 transition-colors"
            aria-label={dockOpen ? 'Collapse controls' : 'Expand controls'}
          >
            {dockOpen ? (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Post-Match Summary Modal */}
      {matchSummary && hud.phase === 'finished' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/82 p-4">
          <div className="w-full max-w-md rounded-2xl border border-stone-700 bg-stone-900 p-6 text-stone-100 shadow-2xl space-y-5">
            <div className="text-center space-y-1">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600/20 text-emerald-400">
                <Trophy className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight">
                {matchSummary.headline}
              </h2>
              <div className="font-mono text-xl font-extrabold text-emerald-400">
                {matchSummary.finalScoreText}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="rounded-xl border border-stone-800 bg-stone-950/80 p-3">
                <div className="text-stone-400">GOALS / SHOTS</div>
                <div className="mt-1 text-base font-bold text-stone-100">
                  {matchSummary.goalsScored} / {matchSummary.shotsTaken}
                </div>
              </div>
              <div className="rounded-xl border border-stone-800 bg-stone-950/80 p-3">
                <div className="text-stone-400">TOP BINS</div>
                <div className="mt-1 text-base font-bold text-amber-400">
                  {matchSummary.topBinsCount}
                </div>
              </div>
              <div className="rounded-xl border border-stone-800 bg-stone-950/80 p-3">
                <div className="text-stone-400">BEST STRIKE</div>
                <div className="mt-1 text-base font-bold text-sky-300">
                  {matchSummary.bestShotSpeedKmh > 0
                    ? `${matchSummary.bestShotSpeedKmh} km/h`
                    : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-stone-800 bg-stone-950/80 p-3">
                <div className="text-stone-400">ARCADE XP</div>
                <div className="mt-1 text-base font-bold text-emerald-400">
                  +{matchSummary.xpEarned} XP
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRestart}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 px-4 text-sm font-bold text-white transition-colors"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMatchSummary(null);
                  setScreen('lobby');
                }}
                className="rounded-xl border border-stone-700 bg-stone-800 hover:bg-stone-700 py-3 px-4 text-sm font-semibold text-stone-200 transition-colors"
              >
                Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
