import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CloudFog,
  CloudRain,
  Compass,
  Eye,
  Flag,
  HeartPulse,
  HelpCircle,
  Lock,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Navigation,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  Timer,
  Watch,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import {
  RefereePitchCanvas,
  type RefereeCameraMode,
  type RefereeCommand,
} from '../referee/RefereePitchCanvas';
import { VarReplayModal } from '../referee/VarReplayModal';
import {
  REFEREE_DIFFICULTIES,
  REFEREE_KITS,
  REFEREE_MODE_SPECS,
  type CardSanction,
  type FoulDecision,
  type PitchIncident,
  type RefereeDifficulty,
  type RefereeHudSnapshot,
  type RefereeKitId,
  type RefereeMatchSummary,
  type RefereeMode,
  type RefereePhase,
  type RefereeWeather,
  type StoredRefereeProgress,
} from '../types/referee';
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
import { refereeAudio } from '../utils/refereeAudio';
import {
  loadRefereeProgress,
  recordRefereeMatchResult,
  saveRefereeSelection,
} from '../utils/storage';
import { useLiveArcadeReporter } from '../hooks/useLiveArcadeReporter';

interface RefereeGameWorkspaceProps {
  soundEnabled: boolean;
  onToggleSound?: () => void;
  onBackToHub: () => void;
  onStatsChange?: () => void;
  playerNickname?: string;
}

const INITIAL_HUD: RefereeHudSnapshot = {
  mode: 'standard',
  difficulty: 'league',
  weatherActive: 'clear',
  matchMinute: 0,
  half: 1,
  addedTimeMin: 0,
  pendingStoppageSec: 0,
  homeScore: 0,
  awayScore: 0,
  homeRedCount: 0,
  awayRedCount: 0,
  homeHeat: 14,
  awayHeat: 14,
  homeManagerMood: 'calm',
  awayManagerMood: 'calm',
  crowdRespect: 78,
  credibility: 84,
  refStamina: 100,
  refDistanceMeters: 12,
  autoTrackRef: false,
  activeIncident: null,
  incidentWindowLeft: 0,
  incidentWindowMax: 8,
  targetRelativeAngleRad: 0,
  advantageActive: false,
  advantageTeam: null,
  advantageSecondsLeft: 0,
  whistlePaused: false,
  varOpen: false,
  varWalkingToBooth: false,
  freeKickWallPending: false,
  sprayApplied: false,
  swarmActive: false,
  swarmTeam: null,
  injuredPlayerPending: false,
  injuredPlayerName: null,
  keeperEncroachedPending: false,
  headsetAlert: null,
  goalLineAlert: null,
  shootoutActive: false,
  shootoutHome: 0,
  shootoutAway: 0,
  shootoutRound: 1,
  decisionsTotal: 0,
  decisionsCorrect: 0,
  varOverturns: 0,
  yellowsIssued: 0,
  redsIssued: 0,
  penaltiesAwarded: 0,
  gauntletIndex: 0,
  gauntletTotal: 10,
  liveBanner: 'Kick-Off Ready',
  liveSubtext: 'Follow play closely — press Space to Whistle whenever a Foul Alert pops up.',
  incidentLog: [],
};

const CARD_OPTIONS: {
  id: CardSanction;
  label: string;
  shortLabel: string;
  toneClass: string;
  activeClass: string;
}[] = [
  {
    id: 'none',
    label: 'No Card',
    shortLabel: 'None',
    toneClass: 'border-stone-700 bg-stone-800/80 text-stone-200 hover:bg-stone-700',
    activeClass: 'border-emerald-400 bg-emerald-950/60 text-emerald-200 ring-1 ring-emerald-400/60',
  },
  {
    id: 'warning',
    label: 'Verbal Warning',
    shortLabel: 'Warn',
    toneClass: 'border-stone-700 bg-stone-800/80 text-sky-200 hover:bg-stone-700',
    activeClass: 'border-sky-400 bg-sky-950/60 text-sky-200 ring-1 ring-sky-400/60',
  },
  {
    id: 'yellow',
    label: 'Yellow Card',
    shortLabel: 'Yellow',
    toneClass: 'border-amber-600/40 bg-amber-950/30 text-amber-200 hover:bg-amber-950/55',
    activeClass: 'border-amber-400 bg-amber-500 text-stone-950 font-bold ring-1 ring-amber-300',
  },
  {
    id: 'red',
    label: 'Red Card',
    shortLabel: 'Red',
    toneClass: 'border-rose-600/40 bg-rose-950/30 text-rose-200 hover:bg-rose-950/55',
    activeClass: 'border-rose-400 bg-rose-600 text-white font-bold ring-1 ring-rose-300',
  },
];

function verdictStyle(verdict: 'spot-on' | 'acceptable' | 'lenient' | 'harsh' | 'missed') {
  switch (verdict) {
    case 'spot-on':
      return {
        label: 'SPOT-ON',
        badge: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/45',
      };
    case 'acceptable':
      return {
        label: 'SOLID',
        badge: 'text-sky-300 border-sky-500/40 bg-sky-950/45',
      };
    case 'lenient':
      return {
        label: 'LENIENT',
        badge: 'text-amber-300 border-amber-500/40 bg-amber-950/45',
      };
    case 'harsh':
      return {
        label: 'HARSH',
        badge: 'text-orange-300 border-orange-500/40 bg-orange-950/45',
      };
    case 'missed':
      return {
        label: 'ERROR',
        badge: 'text-rose-300 border-rose-500/40 bg-rose-950/45',
      };
  }
}

export const RefereeGameWorkspace: React.FC<RefereeGameWorkspaceProps> = ({
  soundEnabled,
  onToggleSound,
  onBackToHub,
  onStatsChange,
  playerNickname,
}) => {
  const [progress, setProgress] = useState<StoredRefereeProgress>(() => loadRefereeProgress());
  const [mode, setMode] = useState<RefereeMode>(() => loadRefereeProgress().selectedMode);
  const [difficulty, setDifficulty] = useState<RefereeDifficulty>(
    () => loadRefereeProgress().selectedDifficulty
  );
  const [phase, setPhase] = useState<RefereePhase>('lobby');
  const [runNonce, setRunNonce] = useState<number>(1);
  const [hud, setHud] = useState<RefereeHudSnapshot>(INITIAL_HUD);
  const [command, setCommand] = useState<RefereeCommand | null>(null);
  const [selectedCard, setSelectedCard] = useState<CardSanction>('none');
  const [varIncident, setVarIncident] = useState<PitchIncident | null>(null);
  const [halftimeAddedMin, setHalftimeAddedMin] = useState<number | null>(null);
  const [summary, setSummary] = useState<RefereeMatchSummary | null>(null);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [cameraMode, setCameraMode] = useState<RefereeCameraMode>('pov');
  const [povLookAssist, setPovLookAssist] = useState<boolean>(true);
  const [weather, setWeather] = useState<RefereeWeather>('auto');
  const [kitId, setKitId] = useState<RefereeKitId>(
    () => loadRefereeProgress().selectedKitId ?? 'fifa-yellow'
  );
  const [arcadeState, setArcadeState] = useState<StoredArcadeState>(() => loadArcadeState());
  const [kitNotice, setKitNotice] = useState<string>('');

  const lastIncidentIdRef = useRef<string | null>(null);
  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();

  const refHudRef = useRef(hud);
  refHudRef.current = hud;

  useLiveArcadeReporter({
    active: phase === 'playing' || phase === 'halftime',
    gameId: 'referee',
    nickname: playerNickname,
    modeLabel: `${REFEREE_MODE_SPECS.find((m) => m.id === mode)?.title ?? mode} · ${difficulty}`,
    opponentLabel: '22 AI Players + VAR',
    headline: `${hud.homeScore}-${hud.awayScore} · ${Math.round(hud.matchMinute)}' · Cred ${Math.round(hud.credibility)}%`,
    resetKey: runNonce,
    getStatePayload: () => {
      const h = refHudRef.current;
      return {
        mode: h.mode,
        diff: h.difficulty,
        min: Math.round(h.matchMinute),
        half: h.half,
        home: h.homeScore,
        away: h.awayScore,
        homeRed: h.homeRedCount,
        awayRed: h.awayRedCount,
        cred: Math.round(h.credibility),
        crowd: Math.round(h.crowdRespect),
        y: h.yellowsIssued,
        r: h.redsIssued,
        p: h.penaltiesAwarded,
        acc: h.decisionsTotal > 0 ? Math.round((h.decisionsCorrect / h.decisionsTotal) * 100) : 100,
        varOpen: h.varOpen,
        banner: h.liveBanner.slice(0, 70),
        radar: h.radarData
          ? {
              bx: Number(h.radarData.ballX.toFixed(1)),
              by: Number(h.radarData.ballY.toFixed(1)),
              rx: Number(h.radarData.refX.toFixed(1)),
              ry: Number(h.radarData.refY.toFixed(1)),
              ix: h.radarData.incX !== undefined ? Number(h.radarData.incX.toFixed(1)) : undefined,
              iy: h.radarData.incY !== undefined ? Number(h.radarData.incY.toFixed(1)) : undefined,
              h: h.radarData.homeDots.slice(0, 11).map((d) => [Math.round(d.x), Math.round(d.y)]),
              a: h.radarData.awayDots.slice(0, 11).map((d) => [Math.round(d.x), Math.round(d.y)]),
            }
          : null,
      };
    },
  });

  // Reset selected card cleanly whenever a new flashpoint starts
  useEffect(() => {
    const curId = hud.activeIncident?.id ?? null;
    if (curId !== lastIncidentIdRef.current) {
      lastIncidentIdRef.current = curId;
      setSelectedCard('none');
    }
  }, [hud.activeIncident?.id]);

  const sendCommand = useCallback((cmd: Omit<RefereeCommand, 'nonce'>) => {
    setCommand({
      ...cmd,
      nonce: Date.now() + Math.random(),
    });
  }, []);

  const handleSelectMode = (nextMode: RefereeMode) => {
    setMode(nextMode);
    setProgress(saveRefereeSelection({ selectedMode: nextMode }));
  };

  const handleSelectDifficulty = (nextDiff: RefereeDifficulty) => {
    setDifficulty(nextDiff);
    setProgress(saveRefereeSelection({ selectedDifficulty: nextDiff }));
  };

  const startMatch = useCallback(() => {
    refereeAudio.playShortWhistle(soundEnabled);
    setSummary(null);
    setHalftimeAddedMin(null);
    setVarIncident(null);
    setSelectedCard('none');
    setHud({ ...INITIAL_HUD, mode, difficulty });
    setRunNonce((n) => n + 1);
    setPhase('playing');
  }, [difficulty, mode, soundEnabled]);

  const handleHalfTime = useCallback((addedMin: number) => {
    setHalftimeAddedMin(addedMin);
    setPhase('halftime');
  }, []);

  const handleResumeSecondHalf = useCallback(() => {
    setHalftimeAddedMin(null);
    setPhase('playing');
    sendCommand({ type: 'resume-second-half' });
  }, [sendCommand]);

  const handleMatchFinished = useCallback(
    (res: RefereeMatchSummary) => {
      setSummary(res);
      setVarIncident(null);
      setHalftimeAddedMin(null);
      setPhase('finished');
      const nextProg = recordRefereeMatchResult(res);
      setProgress(nextProg);
      recordDailyProgress({
        addRefereeMatches: 1,
        addRefereeAccurateCalls: res.decisionsCorrect,
        bonusXp: res.xpEarned,
      });
      onStatsChange?.();
    },
    [onStatsChange]
  );

  const handleOpenVar = useCallback((inc: PitchIncident) => {
    setVarIncident(inc);
  }, []);

  const handleCloseVar = useCallback(() => {
    setVarIncident(null);
    sendCommand({ type: 'close-var' });
  }, [sendCommand]);

  const handleDecision = useCallback(
    (call: FoulDecision) => {
      if (!hud.activeIncident) return;
      sendCommand({ type: 'decide', call, card: selectedCard });
    },
    [hud.activeIncident, selectedCard, sendCommand]
  );

  // Hotkeys during active match: Space = Whistle, F/A = Advantage, V = VAR, K = Spray, C/Y = Swarm, M = Physio, R = Retake
  useEffect(() => {
    if (phase !== 'playing' || varIncident || halftimeAddedMin !== null || summary) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        sendCommand({ type: 'whistle' });
      } else if (k === 'v') {
        e.preventDefault();
        sendCommand({ type: 'open-var' });
      } else if (k === 'f' || (k === 'a' && hud.activeIncident && !hud.whistlePaused)) {
        if (hud.activeIncident && !hud.whistlePaused) {
          e.preventDefault();
          sendCommand({ type: 'advantage' });
        }
      } else if (k === 'k' && hud.freeKickWallPending && !hud.sprayApplied) {
        e.preventDefault();
        sendCommand({ type: 'spray-foam' });
      } else if (k === 'c' && hud.swarmActive) {
        e.preventDefault();
        sendCommand({ type: 'calm-captain' });
      } else if (k === 'y' && hud.swarmActive) {
        e.preventDefault();
        sendCommand({ type: 'book-dissent' });
      } else if (k === 'm' && hud.injuredPlayerPending) {
        e.preventDefault();
        sendCommand({ type: 'summon-physio' });
      } else if (k === 'r' && hud.keeperEncroachedPending) {
        e.preventDefault();
        sendCommand({ type: 'retake-penalty' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    halftimeAddedMin,
    hud.activeIncident,
    hud.freeKickWallPending,
    hud.injuredPlayerPending,
    hud.keeperEncroachedPending,
    hud.sprayApplied,
    hud.swarmActive,
    hud.whistlePaused,
    phase,
    sendCommand,
    summary,
    varIncident,
  ]);

  const activeDiffSpec =
    REFEREE_DIFFICULTIES.find((d) => d.id === difficulty) ?? REFEREE_DIFFICULTIES[1];
  const activeModeSpec =
    REFEREE_MODE_SPECS.find((m) => m.id === mode) ?? REFEREE_MODE_SPECS[0];

  const careerAcc =
    progress.totalDecisions > 0
      ? Math.round((progress.correctDecisions / progress.totalDecisions) * 100)
      : 0;

  if (phase === 'lobby') {
    return (
      <div className="space-y-6 pb-8">
        {/* Lobby Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <button
              type="button"
              onClick={onBackToHub}
              className="mt-0.5 inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Arcade Hub</span>
            </button>
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                3D FIFA MATCH OFFICIAL SIMULATOR · WEBGL STADIUM + 3D VAR
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                Pitch Official: Referee Sim
              </h1>
                <p className="text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
                Step onto the grass in First-Person Referee POV — sprint into tackles, brandish 3D yellow and red cards in their faces, check 3D VAR foul replays, and earn an S+ assessor grade.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                aria-label={soundEnabled ? 'Mute sounds' : 'Enable sounds'}
                title={soundEnabled ? 'Sound On' : 'Muted'}
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-stone-400" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={startMatch}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Take the Pitch</span>
            </button>
          </div>
        </div>

        {/* Career Assessor Telemetry Strip */}
        <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-stone-200/80 dark:divide-stone-800">
          <div className="p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Matches</div>
            <div className="mt-1 font-mono text-xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
              {progress.matchesOfficiated}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Best / Avg Accuracy</div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {progress.bestAccuracyPct}% · {careerAcc}%
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">Top Grades (S+ / A)</div>
            <div className="mt-1 font-mono text-xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
              {progress.perfectGradeMatches}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-stone-500 dark:text-stone-400">VAR Overturns</div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {progress.varOverturns}
            </div>
          </div>
          <div className="p-4 col-span-2 sm:col-span-1">
            <div className="text-xs text-stone-500 dark:text-stone-400">Cards · Penalties</div>
            <div className="mt-1 font-mono text-xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
              {progress.yellowsIssued}Y / {progress.redsIssued}R · {progress.penaltiesCalled}P
            </div>
          </div>
        </div>

        {/* Mode & Official Tier Setup */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Match Formats */}
          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
              Select Match Assignment
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {REFEREE_MODE_SPECS.map((spec) => {
                const selected = mode === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => handleSelectMode(spec.id)}
                    className={`rounded-2xl border p-4 text-left transition-all flex flex-col justify-between gap-3 ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-emerald-500/40'
                        : 'border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] hover:border-stone-300 dark:hover:border-stone-700'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-semibold">
                        <span
                          className={
                            selected
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-stone-500 dark:text-stone-400'
                          }
                        >
                          {spec.badge}
                        </span>
                        <span className="text-stone-400 dark:text-stone-500">
                          {spec.durationLabel}
                        </span>
                      </div>
                      <div className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                        {spec.title}
                      </div>
                      <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                        {spec.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Difficulty & FIFA Lawbook Quick Guide */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-5 space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                  Official Assessor Level
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Higher tiers tighten decision reaction windows and match tempo.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {REFEREE_DIFFICULTIES.map((d) => {
                  const selected = difficulty === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleSelectDifficulty(d.id)}
                      className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/60 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      <div className="text-xs font-bold">{d.label}</div>
                      <div className="font-mono text-[11px] opacity-75 tabular-nums">
                        {d.decisionWindowSec.toFixed(1)}s window · {d.tempoMul}x pace
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Stadium Weather Conditions Selector */}
              <div className="border-t border-stone-200/70 dark:border-stone-800 pt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-900 dark:text-stone-100">
                    Stadium Weather
                  </span>
                  <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                    Affects turf slickness &amp; flares
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'clear', label: 'Clear' },
                      { id: 'rain', label: 'Rain' },
                      { id: 'fog', label: 'Fog' },
                    ] as { id: RefereeWeather; label: string }[]
                  ).map((w) => {
                    const active = weather === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setWeather(w.id)}
                        className={`rounded-xl border py-2 px-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                            : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/60 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Official Match Kit Selector */}
              <div className="border-t border-stone-200/70 dark:border-stone-800 pt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-900 dark:text-stone-100">
                    Official Match Kit
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    {arcadeState.xp.toLocaleString()} XP
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {REFEREE_KITS.map((kit) => {
                    const active = kitId === kit.id;
                    const unlocked = isItemUnlocked(arcadeState, 'referee-kit', kit.id);
                    const shopItem = ARCADE_UNLOCKABLES.find(
                      (u) => u.category === 'referee-kit' && u.targetId === kit.id
                    );
                    return (
                      <button
                        key={kit.id}
                        type="button"
                        onClick={() => {
                          if (unlocked) {
                            setKitId(kit.id);
                            setProgress(saveRefereeSelection({ selectedKitId: kit.id }));
                            setKitNotice('');
                            return;
                          }
                          if (shopItem) {
                            const res = unlockArcadeItem(shopItem.id);
                            setArcadeState(res.state);
                            if (res.ok) {
                              setKitId(kit.id);
                              setProgress(saveRefereeSelection({ selectedKitId: kit.id }));
                              setKitNotice(`Unlocked & equipped ${kit.name}!`);
                              onStatsChange?.();
                            } else {
                              setKitNotice(
                                `Need ${shopItem.costXp.toLocaleString()} XP to unlock ${kit.name} (you have ${res.state.xp.toLocaleString()} XP).`
                              );
                            }
                          }
                        }}
                        className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                            : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/60 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-stone-400/50 shrink-0"
                            style={{ backgroundColor: kit.jerseyHex }}
                          />
                          <span className="truncate">{kit.name}</span>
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
                {kitNotice && (
                  <div className="text-[11px] font-medium text-amber-600 dark:text-amber-300">
                    {kitNotice}
                  </div>
                )}
              </div>

              <div className="border-t border-stone-200/70 dark:border-stone-800 pt-4 space-y-2.5 text-xs text-stone-600 dark:text-stone-300">
                <div className="font-bold text-stone-900 dark:text-stone-100">
                  Match Controls &amp; Field Duties
                </div>
                <div className="grid grid-cols-1 gap-1.5 font-mono text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-stone-500 dark:text-stone-400">Move &amp; Look (Ref POV)</span>
                    <span className="font-semibold">WASD Run · Drag Look · Tap Turf</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-stone-500 dark:text-stone-400">Whistle / Advantage / VAR</span>
                    <span className="font-semibold">Space · F/A · V (TV Walk-Up)</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-stone-500 dark:text-stone-400">Foam / Swarm / Physio / Retake</span>
                    <span className="font-semibold">K · C / Y · M · R</span>
                  </div>
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed pt-1">
                  Tips: Spray foam on 9.15m free-kick walls, calm captains or book dissent when swarmed, summon the physio for heavy knocks, and order penalty retakes if the keeper encroaches.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const incident = hud.activeIncident;
  const accuracyPct =
    hud.decisionsTotal > 0 ? Math.round((hud.decisionsCorrect / hud.decisionsTotal) * 100) : 100;

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 h-[100dvh] w-screen overflow-y-auto bg-stone-950 text-stone-100 p-3 sm:p-5 space-y-3'
          : 'space-y-3 pb-6'
      }
    >
      {/* Broadcast Top Scorebug */}
      <div className="rounded-2xl border border-stone-800 bg-stone-950 text-stone-100 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Exit & Match Mode */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setVarIncident(null);
                setHalftimeAddedMin(null);
                setSummary(null);
                setPhase('lobby');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 hover:bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-200 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Setup</span>
            </button>

            <div className="hidden md:block">
              <div className="text-xs font-bold text-stone-100">{activeModeSpec.title}</div>
              <div className="font-mono text-[10px] text-stone-400">
                {activeDiffSpec.label} · Stamina {hud.refStamina}%
              </div>
            </div>
          </div>

          {/* Center: Broadcast Scoreboard & Match Clock */}
          <div className="flex items-center gap-3 rounded-xl border border-stone-800 bg-stone-900 px-3.5 py-1.5 font-mono tabular-nums">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
              <span className="inline-flex items-center gap-1.5 text-rose-400">
                <span>HOME</span>
                {hud.homeRedCount > 0 && (
                  <span
                    title={`${hud.homeRedCount} Home Red Card(s)`}
                    className="inline-block h-3 w-2 rounded-[2px] bg-rose-500"
                  />
                )}
              </span>
              <span className="rounded bg-stone-950 px-2 py-0.5 text-base text-white">
                {hud.homeScore} – {hud.awayScore}
              </span>
              <span className="inline-flex items-center gap-1.5 text-sky-400">
                {hud.awayRedCount > 0 && (
                  <span
                    title={`${hud.awayRedCount} Away Red Card(s)`}
                    className="inline-block h-3 w-2 rounded-[2px] bg-rose-500"
                  />
                )}
                <span>AWAY</span>
              </span>
            </div>

            <span aria-hidden="true" className="text-stone-700">
              |
            </span>

            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
              <Timer className="w-3.5 h-3.5" aria-hidden="true" />
              {hud.shootoutActive ? (
                <span className="text-amber-300">
                  PENS R{hud.shootoutRound} ({hud.shootoutHome}–{hud.shootoutAway})
                </span>
              ) : mode === 'var-gauntlet' ? (
                <span>
                  CASE {Math.min(hud.gauntletIndex + 1, hud.gauntletTotal)}/{hud.gauntletTotal}
                </span>
              ) : (
                <span>
                  H{hud.half} · {hud.matchMinute}&apos;
                  {hud.addedTimeMin > 0 &&
                  ((hud.half === 1 && hud.matchMinute >= 45) ||
                    (hud.half === 2 && hud.matchMinute >= 90))
                    ? `+${hud.addedTimeMin}`
                    : ''}
                </span>
              )}
            </div>

            <span
              className="hidden sm:inline-flex items-center gap-1 rounded bg-stone-950 px-2 py-0.5 text-[10px] font-semibold text-stone-300 border border-stone-800"
              title={`Active stadium weather: ${hud.weatherActive}`}
            >
              {hud.weatherActive === 'rain' ? (
                <CloudRain className="w-3 h-3 text-sky-400" aria-hidden="true" />
              ) : hud.weatherActive === 'fog' ? (
                <CloudFog className="w-3 h-3 text-amber-300" aria-hidden="true" />
              ) : (
                <Sun className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              )}
              <span className="uppercase">{hud.weatherActive}</span>
            </span>
          </div>

          {/* Right: Telemetry, Auto-Track, Audio, Fullscreen */}
          <div className="flex items-center gap-2">
            <div className="hidden lg:flex items-center gap-3 font-mono text-xs tabular-nums mr-1">
              <span className="text-stone-400">
                Acc <strong className="text-emerald-400">{accuracyPct}%</strong>
              </span>
              <span className="text-stone-400">
                Respect <strong className="text-amber-300">{hud.crowdRespect}%</strong>
              </span>
              <span className="text-stone-400">
                Cred <strong className="text-sky-300">{hud.credibility}%</strong>
              </span>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-900 p-0.5 text-[11px] font-semibold">
              <Camera className="w-3.5 h-3.5 text-emerald-400 ml-1.5 mr-0.5 hidden sm:block" aria-hidden="true" />
              {(
                [
                  { id: 'pov', label: 'Ref POV' },
                  { id: 'follow', label: 'Follow' },
                  { id: 'broadcast', label: 'TV 3D' },
                  { id: 'tactical', label: 'High' },
                ] as { id: RefereeCameraMode; label: string }[]
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCameraMode(c.id)}
                  className={`rounded-md px-2 py-1 transition-colors ${
                    cameraMode === c.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {cameraMode === 'pov' && (
              <button
                type="button"
                onClick={() => setPovLookAssist((v) => !v)}
                title="Keep eyes automatically locked toward the ball/incident unless dragging"
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  povLookAssist
                    ? 'border-sky-500/45 bg-sky-950/40 text-sky-300'
                    : 'border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">{povLookAssist ? 'Ball Lock' : 'Free Look'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => sendCommand({ type: 'toggle-auto-track' })}
              title="Toggle AI Auto-Run Positioning vs Manual WASD/Tap Control"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                hud.autoTrackRef
                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                  : 'border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {hud.autoTrackRef ? 'Auto Run' : 'Manual Ref'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setHelpOpen((o) => !o)}
              aria-label="Referee Laws Quick Guide"
              title="FIFA Laws Quick Reference"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={soundEnabled ? 'Mute sounds' : 'Enable sounds'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-stone-500" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Temper & Discipline Telemetry Strip */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 border-t border-stone-800/80 pt-2 text-[11px] font-mono tabular-nums text-stone-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Home Heat{' '}
              <strong className={hud.homeHeat >= 65 ? 'text-rose-400' : 'text-stone-200'}>
                {hud.homeHeat}%
              </strong>{' '}
              ({hud.homeManagerMood})
            </span>
            <span aria-hidden="true" className="text-stone-700">
              ·
            </span>
            <span>
              Away Heat{' '}
              <strong className={hud.awayHeat >= 65 ? 'text-rose-400' : 'text-stone-200'}>
                {hud.awayHeat}%
              </strong>{' '}
              ({hud.awayManagerMood})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span>
              Dist{' '}
              <strong
                className={
                  (hud.refDistanceMeters ?? 15) <= 15 ? 'text-emerald-400' : 'text-amber-300'
                }
              >
                {hud.refDistanceMeters ?? 12}m
              </strong>
            </span>
            <span aria-hidden="true" className="text-stone-700">
              ·
            </span>
            <span>Calls {hud.decisionsCorrect}/{hud.decisionsTotal}</span>
            <span aria-hidden="true" className="text-stone-700">
              ·
            </span>
            <span>VAR {hud.varOverturns}</span>
            <span aria-hidden="true" className="text-stone-700">
              ·
            </span>
            <span className="text-amber-300">{hud.yellowsIssued}Y</span>
            <span className="text-rose-400">{hud.redsIssued}R</span>
            <span className="text-emerald-300">{hud.penaltiesAwarded} Pen</span>
          </div>
        </div>
      </div>

      {/* Collapsible Laws Cheat Sheet */}
      {helpOpen && (
        <div className="rounded-xl border border-stone-700 bg-stone-900 px-4 py-3 text-xs text-stone-300 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <strong className="text-emerald-400">Clean vs Foul:</strong> If defender wins the ball clearly first, wave Play On. Late contact inside the 18-yd box is a Penalty.
          </div>
          <div>
            <strong className="text-amber-300">Cards &amp; DOGSO:</strong> Tactical shirt-pulls &amp; dives earn Yellow. Studs-up two-footed challenges &amp; Last-Man pull-downs earn Red.
          </div>
          <div>
            <strong className="text-sky-300">VAR &amp; Offsides:</strong> Pause with Whistle or hit VAR Monitor (V) to check exact millimeter Offside Lines or Unnatural Arm silhouettes.
          </div>
        </div>
      )}

      {/* Main Split Pitch + Official Decision Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Live 3D Stadium Viewport & Callout Ribbon */}
        <div className="lg:col-span-8 space-y-3">
          <div className="relative aspect-[16/10] min-h-[300px] sm:min-h-[410px] w-full overflow-hidden rounded-2xl border border-stone-800 bg-stone-950 shadow-lg">
            <RefereePitchCanvas
              mode={mode}
              difficulty={difficulty}
              weather={weather}
              kitId={kitId}
              cameraMode={cameraMode}
              povLookAssist={povLookAssist}
              selectedCard={selectedCard}
              soundEnabled={soundEnabled}
              runNonce={runNonce}
              command={command}
              onHudUpdate={setHud}
              onHalfTime={handleHalfTime}
              onMatchFinished={handleMatchFinished}
              onOpenVar={handleOpenVar}
            />

            {/* Non-blocking Spatial Action Cue, Off-Screen Pointer & Mini Radar */}
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-3">
              {/* Top-Center Live Action Prompt */}
              <div className="flex justify-center">
                {hud.varWalkingToBooth ? (
                  <div className="rounded-xl border border-amber-400/60 bg-stone-950/90 px-3.5 py-1.5 text-xs font-semibold text-amber-200 shadow-md">
                    Walking to Touchline VAR Monitor...
                  </div>
                ) : incident ? (
                  <div className="w-full max-w-md rounded-xl border border-amber-400/70 bg-stone-950/90 px-3.5 py-2 text-center shadow-md">
                    <div className="flex items-center justify-between gap-3 text-xs font-bold">
                      <span className="text-amber-300 truncate">{incident.title}</span>
                      <span className="font-mono text-[11px] text-white shrink-0 tabular-nums">
                        {hud.whistlePaused
                          ? 'PAUSED'
                          : `${hud.incidentWindowLeft.toFixed(1)}s`}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-stone-200">
                      {hud.whistlePaused
                        ? 'Play stopped — pick Card + Call on the right (or press V for VAR)'
                        : 'Press SPACE to Whistle & pause time, A for Advantage, or make your call'}
                    </div>
                    {!hud.whistlePaused && (
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-stone-800">
                        <div
                          className="h-full bg-amber-400 transition-all duration-100"
                          style={{
                            width: `${Math.max(
                              0,
                              Math.min(
                                100,
                                (hud.incidentWindowLeft / Math.max(0.1, hud.incidentWindowMax)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    )}
                  </div>
                ) : hud.advantageActive ? (
                  <div className="rounded-xl border border-emerald-400/60 bg-stone-950/90 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 shadow-md tabular-nums">
                    Advantage Active ({hud.advantageSecondsLeft.toFixed(1)}s) — Watching if attack develops
                  </div>
                ) : hud.keeperEncroachedPending ? (
                  <div className="rounded-xl border border-rose-400/70 bg-stone-950/90 px-3.5 py-1.5 text-xs font-semibold text-rose-200 shadow-md">
                    Keeper stepped off line early — Press R to Order Penalty Retake
                  </div>
                ) : hud.injuredPlayerPending ? (
                  <div className="rounded-xl border border-sky-400/60 bg-stone-950/90 px-3.5 py-1.5 text-xs font-semibold text-sky-200 shadow-md">
                    Player down injured — Press M to Summon Medical Physio
                  </div>
                ) : hud.swarmActive ? (
                  <div className="rounded-xl border border-amber-400/60 bg-stone-950/90 px-3.5 py-1.5 text-xs font-semibold text-amber-200 shadow-md">
                    Players crowding you — Press C to Calm Captain or Y to Book Dissent
                  </div>
                ) : hud.freeKickWallPending && !hud.sprayApplied ? (
                  <div className="rounded-xl border border-emerald-400/60 bg-stone-950/90 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 shadow-md">
                    Free Kick Wall — Press K to Spray 9.15m Foam Line
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/15 bg-stone-950/80 px-3 py-1 text-[11px] font-medium text-stone-200 tabular-nums">
                    Open Play · Ball {hud.refDistanceMeters ?? 12}m away
                    {(hud.refDistanceMeters ?? 12) <= 16
                      ? ' (Ideal view)'
                      : ' — Run closer with WASD'}
                  </div>
                )}
              </div>

              {/* Off-Screen Direction Cue in POV Mode */}
              {cameraMode === 'pov' &&
                !hud.varWalkingToBooth &&
                Math.abs(hud.targetRelativeAngleRad) > 0.65 && (
                  <div className="flex items-center justify-between px-1">
                    {hud.targetRelativeAngleRad > 0.65 &&
                    hud.targetRelativeAngleRad < 2.3 ? (
                      <div className="rounded-lg border border-amber-400/60 bg-stone-950/88 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                        ← Turn Left (Q / Drag) · {hud.refDistanceMeters ?? 12}m
                      </div>
                    ) : (
                      <span />
                    )}

                    {Math.abs(hud.targetRelativeAngleRad) >= 2.3 && (
                      <div className="rounded-lg border border-amber-400/60 bg-stone-950/88 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                        ↓ Play Behind You (Drag to Turn) · {hud.refDistanceMeters ?? 12}m
                      </div>
                    )}

                    {hud.targetRelativeAngleRad < -0.65 &&
                    hud.targetRelativeAngleRad > -2.3 ? (
                      <div className="rounded-lg border border-amber-400/60 bg-stone-950/88 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                        {hud.refDistanceMeters ?? 12}m · Turn Right (E / Drag) →
                      </div>
                    ) : (
                      <span />
                    )}
                  </div>
                )}

              {/* Bottom Corner: Mini Tactical Radar + Quick Controls Hint */}
              <div className="flex items-end justify-between gap-2">
                {hud.radarData ? (
                  <svg
                    viewBox="0 0 105 68"
                    className="h-[62px] w-[96px] sm:h-[74px] sm:w-[114px] rounded-lg border border-white/20 bg-emerald-950/85 shadow-md shrink-0"
                    aria-label="Mini pitch radar"
                  >
                    <rect
                      x="1"
                      y="1"
                      width="103"
                      height="66"
                      fill="none"
                      stroke="rgba(255,255,255,0.4)"
                      strokeWidth="1"
                    />
                    <line
                      x1="52.5"
                      y1="1"
                      x2="52.5"
                      y2="67"
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="0.8"
                    />
                    <circle
                      cx="52.5"
                      cy="34"
                      r="9.15"
                      fill="none"
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth="0.8"
                    />
                    <rect
                      x="1"
                      y="13.8"
                      width="16.5"
                      height="40.4"
                      fill="none"
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="0.8"
                    />
                    <rect
                      x="87.5"
                      y="13.8"
                      width="16.5"
                      height="40.4"
                      fill="none"
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="0.8"
                    />
                    {hud.radarData.homeDots.map((d, i) => (
                      <circle key={`hr-${i}`} cx={d.x} cy={d.y} r="1.6" fill="#f43f5e" />
                    ))}
                    {hud.radarData.awayDots.map((d, i) => (
                      <circle key={`ar-${i}`} cx={d.x} cy={d.y} r="1.6" fill="#38bdf8" />
                    ))}
                    {hud.radarData.incX !== undefined && hud.radarData.incY !== undefined && (
                      <circle
                        cx={hud.radarData.incX}
                        cy={hud.radarData.incY}
                        r="4.5"
                        fill="none"
                        stroke="#f97316"
                        strokeWidth="1.4"
                      />
                    )}
                    <circle
                      cx={hud.radarData.ballX}
                      cy={hud.radarData.ballY}
                      r="1.9"
                      fill="#ffffff"
                      stroke="#09090b"
                      strokeWidth="0.6"
                    />
                    {/* Referee position & facing line */}
                    <line
                      x1={hud.radarData.refX}
                      y1={hud.radarData.refY}
                      x2={hud.radarData.refX + Math.sin(hud.radarData.refYaw) * 6.5}
                      y2={hud.radarData.refY + Math.cos(hud.radarData.refYaw) * 6.5}
                      stroke="#facc15"
                      strokeWidth="1.2"
                    />
                    <circle
                      cx={hud.radarData.refX}
                      cy={hud.radarData.refY}
                      r="2.3"
                      fill="#facc15"
                      stroke="#09090b"
                      strokeWidth="0.7"
                    />
                  </svg>
                ) : (
                  <span />
                )}

                <div className="hidden sm:block rounded-lg border border-white/10 bg-stone-950/80 px-2.5 py-1 font-mono text-[10px] text-stone-300">
                  WASD Move · Shift Sprint · Drag Look · Space Whistle · V VAR
                </div>
              </div>
            </div>
          </div>

          {/* Linesman Headset & SmartWatch Goal-Line Alert Strip (Non-occluding beneath pitch) */}
          {(hud.headsetAlert || hud.goalLineAlert || hud.varWalkingToBooth) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {hud.headsetAlert && (
                <div className="flex items-center gap-2.5 rounded-xl border border-sky-500/45 bg-sky-950/35 px-3.5 py-2.5 text-xs text-sky-200">
                  <Radio className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                  <span className="font-mono font-semibold truncate">{hud.headsetAlert}</span>
                </div>
              )}

              {hud.goalLineAlert && (
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-mono font-bold ${
                    hud.goalLineAlert.verdict === 'GOAL'
                      ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                      : 'border-rose-500/50 bg-rose-950/40 text-rose-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Watch className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>SMARTWATCH: {hud.goalLineAlert.verdict}</span>
                  </span>
                  <span>{hud.goalLineAlert.marginMm}mm</span>
                </div>
              )}

              {hud.varWalkingToBooth && (
                <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/50 bg-amber-950/35 px-3.5 py-2.5 text-xs font-mono font-bold text-amber-300 sm:col-span-2">
                  <MonitorPlay className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>TV SIGNAL GIVEN · JOGGING TO TOUCHLINE VAR BOOTH...</span>
                </div>
              )}
            </div>
          )}

          {/* Live Field Duty Action Bar (Foam Spray, Swarm Control, Physio, Penalty Retake) */}
          {((hud.freeKickWallPending && !hud.sprayApplied) ||
            hud.swarmActive ||
            hud.injuredPlayerPending ||
            hud.keeperEncroachedPending) && (
            <div className="rounded-2xl border border-emerald-500/40 bg-stone-950 p-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold text-emerald-400 uppercase tracking-wide">
                Field Duty Ready
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {hud.freeKickWallPending && !hud.sprayApplied && (
                  <button
                    type="button"
                    onClick={() => sendCommand({ type: 'spray-foam' })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200/40 bg-stone-100 hover:bg-white px-3 py-1.5 text-xs font-bold text-stone-950 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Spray 9.15m Foam (K)</span>
                  </button>
                )}

                {hud.swarmActive && (
                  <>
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'calm-captain' })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-950/50 hover:bg-emerald-900/65 px-3 py-1.5 text-xs font-bold text-emerald-200 transition-colors"
                    >
                      <span>Calm Captain (C)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'book-dissent' })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/60 bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-bold text-stone-950 transition-colors"
                    >
                      <span>Book Dissent Yellow (Y)</span>
                    </button>
                  </>
                )}

                {hud.injuredPlayerPending && (
                  <button
                    type="button"
                    onClick={() => sendCommand({ type: 'summon-physio' })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/50 bg-sky-950/50 hover:bg-sky-900/70 px-3 py-1.5 text-xs font-bold text-sky-200 transition-colors"
                  >
                    <HeartPulse className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      Summon Physio {hud.injuredPlayerName ? `(${hud.injuredPlayerName})` : ''} (M)
                    </span>
                  </button>
                )}

                {hud.keeperEncroachedPending && (
                  <button
                    type="button"
                    onClick={() => sendCommand({ type: 'retake-penalty' })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/60 bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-bold text-white transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Order Penalty Retake! (R)</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Live Incident & Broadcast Callout Strip (Non-occluding beneath pitch) */}
          <div
            className={`rounded-2xl border p-4 transition-colors ${
              incident
                ? 'border-amber-500/60 bg-amber-950/25 text-stone-100'
                : hud.advantageActive
                ? 'border-emerald-500/50 bg-emerald-950/25 text-stone-100'
                : 'border-stone-800 bg-stone-950 text-stone-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {incident ? (
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
                ) : hud.advantageActive ? (
                  <Zap className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
                ) : (
                  <Compass className="w-5 h-5 text-stone-400 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div className="font-display text-base font-bold text-white truncate">
                    {hud.liveBanner}
                  </div>
                  <p className="text-xs text-stone-300">{hud.liveSubtext}</p>
                </div>
              </div>

              {incident && (
                <div className="font-mono text-xs font-bold shrink-0">
                  {hud.whistlePaused ? (
                    <span className="rounded-lg bg-amber-500/20 border border-amber-500/50 px-2.5 py-1 text-amber-300">
                      PLAY STOPPED · DELIVER CALL
                    </span>
                  ) : (
                    <span className="rounded-lg bg-rose-500/20 border border-rose-500/50 px-2.5 py-1 text-rose-300">
                      LIVE FLASHPOINT · ACT FAST
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Context-Aware Officiating Console & Incident Log */}
        <div className="lg:col-span-4 space-y-3">
          {incident ? (
            /* ACTIVE FLASHPOINT CONSOLE */
            <div className="rounded-2xl border border-amber-500/50 bg-stone-950 text-stone-100 p-4 space-y-4">
              {/* Plain-English What Happened Header */}
              <div className="space-y-1.5 border-b border-stone-800 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-amber-400">
                    {incident.inPenaltyBox ? 'INSIDE 18-YD BOX' : incident.category.toUpperCase()} · {hud.refDistanceMeters ?? 12}m AWAY
                  </span>
                  <span className="font-mono text-xs font-bold tabular-nums text-white">
                    {hud.whistlePaused
                      ? 'PAUSED'
                      : `${hud.incidentWindowLeft.toFixed(1)}s`}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold text-white leading-snug">
                  {incident.title}
                </h3>
                <p className="text-xs text-stone-300 leading-relaxed">{incident.subtitle}</p>
              </div>

              {/* Quick Pause / Advantage / VAR */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => sendCommand({ type: 'whistle' })}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2 px-2 text-xs font-bold transition-colors min-h-[54px] ${
                    !hud.whistlePaused
                      ? 'border-amber-400 bg-amber-500 text-stone-950 hover:bg-amber-400'
                      : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                  }`}
                >
                  <span>{hud.whistlePaused ? 'Play Paused' : 'Whistle'}</span>
                  <span className="font-mono text-[10px] opacity-80">
                    {hud.whistlePaused ? 'Frozen' : 'Space (Pause)'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={hud.whistlePaused}
                  onClick={() => sendCommand({ type: 'advantage' })}
                  className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-emerald-500/40 bg-emerald-950/35 hover:bg-emerald-900/50 disabled:opacity-40 disabled:cursor-not-allowed py-2 px-2 text-xs font-bold text-emerald-300 transition-colors min-h-[54px]"
                >
                  <span>Advantage</span>
                  <span className="font-mono text-[10px] opacity-75">Play On (A)</span>
                </button>

                <button
                  type="button"
                  onClick={() => sendCommand({ type: 'open-var' })}
                  className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-sky-500/45 bg-sky-950/40 hover:bg-sky-900/55 py-2 px-2 text-xs font-bold text-sky-300 transition-colors min-h-[54px]"
                >
                  <span className="inline-flex items-center gap-1">
                    <MonitorPlay className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>VAR</span>
                  </span>
                  <span className="font-mono text-[10px] opacity-75">Replay (V)</span>
                </button>
              </div>

              {/* Step 1: Pocket Card Drawer */}
              <div className="space-y-2 border-t border-stone-800 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-200">
                    1. Pick Card (Optional)
                  </span>
                  <span className="font-mono text-[11px] text-stone-400">
                    {selectedCard === 'none' ? 'No card' : selectedCard.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {CARD_OPTIONS.map((c) => {
                    const active = selectedCard === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCard(c.id)}
                        className={`rounded-xl border py-2 px-1.5 text-center text-[11px] font-semibold transition-all min-h-[44px] flex flex-col items-center justify-center gap-1 ${
                          active ? c.activeClass : c.toneClass
                        }`}
                      >
                        {c.id === 'yellow' && (
                          <span className="inline-block h-3 w-2.5 rounded-[2px] bg-amber-300 border border-stone-900/30" />
                        )}
                        {c.id === 'red' && (
                          <span className="inline-block h-3 w-2.5 rounded-[2px] bg-rose-400 border border-stone-900/30" />
                        )}
                        <span>{c.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Official Match Restart Call */}
              <div className="space-y-2 border-t border-stone-800 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-200">2. Deliver Final Call</span>
                  <span className="text-[11px] text-stone-400">Applies chosen card</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDecision('play-on')}
                    className="rounded-xl border border-stone-700 bg-stone-900 hover:bg-stone-800 py-3 px-3 text-xs font-bold text-stone-100 transition-colors min-h-[46px]"
                  >
                    Play On / Clean
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDecision('free-kick')}
                    className="rounded-xl border border-amber-500/40 bg-amber-950/35 hover:bg-amber-900/55 py-3 px-3 text-xs font-bold text-amber-200 transition-colors min-h-[46px]"
                  >
                    Free Kick
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDecision('penalty')}
                    className={`rounded-xl border py-3 px-3 text-xs font-bold transition-colors min-h-[46px] ${
                      incident.inPenaltyBox
                        ? 'border-rose-500/70 bg-rose-950/50 hover:bg-rose-900/70 text-rose-200'
                        : 'border-stone-700 bg-stone-900 hover:bg-stone-800 text-stone-300'
                    }`}
                  >
                    Penalty Kick
                  </button>

                  {incident.category === 'offside' ? (
                    <button
                      type="button"
                      onClick={() => handleDecision('offside-flag')}
                      className="rounded-xl border border-sky-500/50 bg-sky-950/45 hover:bg-sky-900/65 py-3 px-3 text-xs font-bold text-sky-200 transition-colors min-h-[46px] inline-flex items-center justify-center gap-1.5"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Offside Flag</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDecision('disallow-goal')}
                      className="rounded-xl border border-stone-700 bg-stone-900 hover:bg-stone-800 py-3 px-3 text-xs font-bold text-stone-300 transition-colors min-h-[46px]"
                    >
                      Disallow Goal
                    </button>
                  )}
                </div>

                {incident.category === 'offside' && (
                  <button
                    type="button"
                    onClick={() => handleDecision('goal-stands')}
                    className="w-full rounded-xl border border-emerald-500/55 bg-emerald-950/45 hover:bg-emerald-900/65 py-3 px-3 text-xs font-bold text-emerald-200 transition-colors min-h-[46px] inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Onside — Goal Stands!</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* OPEN PLAY GUIDANCE CONSOLE */
            <div className="rounded-2xl border border-stone-800 bg-stone-950 text-stone-100 p-4 space-y-4">
              <div className="space-y-1">
                <div className="font-mono text-[11px] font-bold text-emerald-400">
                  OPEN PLAY · WATCHING THE PITCH
                </div>
                <h3 className="font-display text-base font-bold text-white">
                  Stay Close &amp; Spot Fouls
                </h3>
                <p className="text-xs text-stone-400 leading-relaxed">
                  Follow the ball within 16m for top assessor positioning. When a flashpoint happens, decision buttons unlock right here.
                </p>
              </div>

              {/* Positioning & Action Readiness */}
              <div className="rounded-xl border border-stone-800 bg-stone-900/80 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-stone-400">Distance to Play</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      (hud.refDistanceMeters ?? 12) <= 16
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {hud.refDistanceMeters ?? 12}m ·{' '}
                    {(hud.refDistanceMeters ?? 12) <= 16 ? 'Good View' : 'Move Closer'}
                  </span>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => sendCommand({ type: 'toggle-auto-track' })}
                    className={`flex-1 rounded-lg border py-2 px-3 text-xs font-semibold transition-colors ${
                      hud.autoTrackRef
                        ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                        : 'border-stone-700 bg-stone-900 text-stone-200 hover:bg-stone-800'
                    }`}
                  >
                    {hud.autoTrackRef ? 'Auto-Jogging: ON' : 'Let Ref Auto-Jog'}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendCommand({ type: 'whistle' })}
                    className="rounded-lg border border-stone-700 bg-stone-900 hover:bg-stone-800 py-2 px-3 text-xs font-semibold text-stone-200 transition-colors"
                  >
                    Whistle (Space)
                  </button>
                </div>
              </div>

              {/* Optional Field Duties (Show prominently right here when triggered!) */}
              {((hud.freeKickWallPending && !hud.sprayApplied) ||
                hud.swarmActive ||
                hud.injuredPlayerPending ||
                hud.keeperEncroachedPending) && (
                <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/25 p-3 space-y-2">
                  <div className="font-mono text-[11px] font-bold text-emerald-300">
                    FIELD DUTY RIGHT NOW
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {hud.freeKickWallPending && !hud.sprayApplied && (
                      <button
                        type="button"
                        onClick={() => sendCommand({ type: 'spray-foam' })}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-100 hover:bg-white py-2 px-3 text-xs font-bold text-stone-950 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Spray 9.15m Free-Kick Foam (K)</span>
                      </button>
                    )}
                    {hud.swarmActive && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => sendCommand({ type: 'calm-captain' })}
                          className="rounded-lg border border-emerald-500/50 bg-emerald-950/60 hover:bg-emerald-900 py-2 px-2 text-xs font-bold text-emerald-200 transition-colors"
                        >
                          Calm Captain (C)
                        </button>
                        <button
                          type="button"
                          onClick={() => sendCommand({ type: 'book-dissent' })}
                          className="rounded-lg bg-amber-500 hover:bg-amber-400 py-2 px-2 text-xs font-bold text-stone-950 transition-colors"
                        >
                          Yellow Dissent (Y)
                        </button>
                      </div>
                    )}
                    {hud.injuredPlayerPending && (
                      <button
                        type="button"
                        onClick={() => sendCommand({ type: 'summon-physio' })}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-950/60 hover:bg-sky-900 py-2 px-3 text-xs font-bold text-sky-200 transition-colors"
                      >
                        <HeartPulse className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Summon Physio (M)</span>
                      </button>
                    )}
                    {hud.keeperEncroachedPending && (
                      <button
                        type="button"
                        onClick={() => sendCommand({ type: 'retake-penalty' })}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 py-2 px-3 text-xs font-bold text-white transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Order Penalty Retake (R)</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Step-by-Step Quick Flow */}
              <div className="border-t border-stone-800 pt-3 space-y-2 text-xs text-stone-300">
                <div className="font-semibold text-stone-200">What to Do Each Play</div>
                <ol className="space-y-1.5 text-[11px] text-stone-400 list-decimal list-inside">
                  <li>
                    <strong className="text-stone-200">Move &amp; Look:</strong> WASD to jog, Shift to sprint, drag view to look around.
                  </li>
                  <li>
                    <strong className="text-stone-200">Foul Alert:</strong> Press <strong className="text-amber-300">Space</strong> to blow your whistle and freeze the countdown.
                  </li>
                  <li>
                    <strong className="text-stone-200">Check &amp; Rule:</strong> Press <strong className="text-sky-300">V</strong> for slow-mo VAR replay, then pick Card + Restart.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* Live Assessor Call Log */}
          <div className="rounded-2xl border border-stone-800 bg-stone-950 text-stone-100 overflow-hidden">
            <div className="flex items-center justify-between border-b border-stone-800 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-200">
                <ClipboardCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <span>Assessor Call Log</span>
              </div>
              <span className="font-mono text-[11px] text-stone-400 tabular-nums">
                {hud.incidentLog.length} reviewed
              </span>
            </div>

            {hud.incidentLog.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-stone-500">
                Decisions will be graded here live as flashpoints occur.
              </div>
            ) : (
              <div className="max-h-[240px] overflow-y-auto divide-y divide-stone-800/80">
                {hud.incidentLog.map((entry) => {
                  const st = verdictStyle(entry.verdict);
                  return (
                    <div key={entry.id} className="px-4 py-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-stone-200 truncate">
                          {entry.minute}&apos; · {entry.title}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold shrink-0 ${st.badge}`}
                        >
                          {st.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
                        <span>Called: {entry.userCallLabel}</span>
                        {entry.usedVar && (
                          <span className="font-mono text-sky-400">VAR Checked</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pitchside VAR Replay Monitor Modal */}
      {varIncident && (
        <VarReplayModal incident={varIncident} onClose={handleCloseVar} />
      )}

      {/* Fourth Official Half-Time Board Modal */}
      {halftimeAddedMin !== null && !summary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/85 p-4">
          <div className="w-full max-w-md rounded-2xl border border-stone-700 bg-stone-900 text-stone-100 p-6 space-y-5 shadow-2xl">
            <div className="space-y-1 text-center">
              <div className="font-mono text-xs font-bold text-amber-400">
                FOURTH OFFICIAL BOARD · +{halftimeAddedMin} MIN STOPPAGE PLAYED
              </div>
              <h2 className="font-display text-2xl font-bold text-white">Half-Time Interval</h2>
              <p className="text-sm text-stone-400">
                HOME {hud.homeScore} – {hud.awayScore} AWAY · {accuracyPct}% Call Accuracy
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl border border-stone-800 bg-stone-950 p-3 text-center font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-stone-500">Decisions</div>
                <div className="text-base font-bold text-stone-100">
                  {hud.decisionsCorrect}/{hud.decisionsTotal}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-stone-500">Respect</div>
                <div className="text-base font-bold text-amber-300">{hud.crowdRespect}%</div>
              </div>
              <div>
                <div className="text-[11px] text-stone-500">VAR Checks</div>
                <div className="text-base font-bold text-sky-400">{hud.varOverturns}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResumeSecondHalf}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 px-4 text-sm font-bold text-white transition-colors"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Blow Whistle for 2nd Half</span>
            </button>
          </div>
        </div>
      )}

      {/* Full-Time Match Assessor Dossier Modal */}
      {summary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/88 p-3 sm:p-6">
          <div className="w-full max-w-2xl rounded-2xl border border-stone-700 bg-stone-900 text-stone-100 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="flex items-center justify-between gap-4 border-b border-stone-800 bg-stone-950 px-6 py-4">
              <div className="space-y-0.5">
                <div className="font-mono text-xs font-bold text-emerald-400">
                  FULL-TIME MATCH ASSESSOR DOSSIER
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  {summary.finalScoreText}
                </h2>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-950/35 px-4 py-2 text-center">
                <Award className="w-6 h-6 text-amber-400" aria-hidden="true" />
                <div>
                  <div className="text-[10px] font-mono text-amber-300">GRADE</div>
                  <div className="font-display text-2xl font-bold text-white leading-none">
                    {summary.grade}
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-y-auto p-6 space-y-5">
              {/* Summary Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono tabular-nums">
                <div className="rounded-xl border border-stone-800 bg-stone-950 p-3">
                  <div className="text-[11px] text-stone-400">Call Accuracy</div>
                  <div className="mt-1 text-xl font-bold text-emerald-400">
                    {summary.accuracyPct}%
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {summary.decisionsCorrect}/{summary.decisionsTotal} spot-on
                  </div>
                </div>

                <div className="rounded-xl border border-stone-800 bg-stone-950 p-3">
                  <div className="text-[11px] text-stone-400">Positioning &amp; VAR</div>
                  <div className="mt-1 text-xl font-bold text-sky-400">
                    {summary.positioningPct}%
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {summary.varOverturns} VAR interventions
                  </div>
                </div>

                <div className="rounded-xl border border-stone-800 bg-stone-950 p-3 col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-stone-400">Arcade XP Earned</div>
                  <div className="mt-1 text-xl font-bold text-amber-400">
                    +{summary.xpEarned} XP
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {summary.yellowsIssued}Y · {summary.redsIssued}R · {summary.penaltiesAwarded}P
                  </div>
                </div>
              </div>

              {/* Scrollable Incident Review */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-stone-300">
                  <span>Key Flashpoints Review</span>
                  <span className="font-mono text-stone-400">
                    Respect {summary.crowdRespect}%
                  </span>
                </div>

                <div className="max-h-[240px] overflow-y-auto rounded-xl border border-stone-800 bg-stone-950 divide-y divide-stone-800/80">
                  {summary.incidentLog.length === 0 ? (
                    <div className="p-4 text-center text-xs text-stone-500">
                      No major incidents recorded.
                    </div>
                  ) : (
                    summary.incidentLog.map((item) => {
                      const st = verdictStyle(item.verdict);
                      return (
                        <div key={item.id} className="p-3 space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-stone-100">
                              {item.minute}&apos; · {item.title}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${st.badge}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <div className="flex flex-wrap justify-between gap-2 text-[11px] text-stone-400">
                            <span>Your Call: {item.userCallLabel}</span>
                            <span className="text-emerald-400">FIFA Law: {item.trueCallLabel}</span>
                          </div>
                          <p className="text-[11px] text-stone-500">{item.note}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-stone-800 bg-stone-950 px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  setSummary(null);
                  setPhase('lobby');
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-700 bg-stone-900 hover:bg-stone-800 px-4 py-2.5 text-xs font-semibold text-stone-200 transition-colors"
              >
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                <span>Assignment Setup</span>
              </button>

              <button
                type="button"
                onClick={startMatch}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-xs font-bold text-white transition-colors"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Officiate Another Match</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
