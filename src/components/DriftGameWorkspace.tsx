import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  Flag,
  Flame,
  Gamepad2,
  Gauge,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  DRIFT_TRACKS,
  getDriftTrackById,
  sampleClosedTrackSpline,
} from '../data/driftTracks';
import { DriftViewport } from '../drift/DriftViewport';
import { useFullscreen } from '../hooks/useFullscreen';
import {
  DRIFT_LIVERIES,
  type DriftCameraMode,
  type DriftGhostSample,
  type DriftHudSnapshot,
  type DriftInputState,
  type DriftLiveryId,
  type DriftPhase,
  type DriftRunSummary,
  type DriftTrackId,
  type StoredDriftProgress,
} from '../types/drift';
import { recordDailyProgress } from '../utils/arcadeProgress';
import {
  loadDriftProgress,
  recordDriftRunResult,
  saveDriftSelection,
} from '../utils/storage';

interface DriftGameWorkspaceProps {
  soundEnabled: boolean;
  onBackToHub?: () => void;
  onStatsChange?: () => void;
}

const INITIAL_HUD: DriftHudSnapshot = {
  speedKmh: 0,
  rpmRatio: 0,
  gear: 1,
  nitroPct: 100,
  isDrifting: false,
  activeDriftPts: 0,
  driftMultiplier: 1,
  bankedDriftScore: 0,
  lap: 1,
  totalLaps: 3,
  lapProgress: 0,
  currentLapMs: 0,
  bestLapMs: 0,
  totalRaceMs: 0,
  countdownSec: 3,
  playerX: 0,
  playerZ: -110,
  ghostX: null,
  ghostZ: null,
  offTrack: false,
};

function formatRaceMs(ms: number): string {
  if (!ms || ms <= 0) return '—';
  const totalSec = ms / 1000;
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  const tenths = Math.floor((ms % 1000) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${String(tenths).padStart(2, '0')}`;
}

export const DriftGameWorkspace: React.FC<DriftGameWorkspaceProps> = ({
  soundEnabled,
  onBackToHub,
  onStatsChange,
}) => {
  const [progress, setProgress] = useState<StoredDriftProgress>(() => loadDriftProgress());
  const [trackId, setTrackId] = useState<DriftTrackId>(() => loadDriftProgress().selectedTrackId);
  const [liveryId, setLiveryId] = useState<DriftLiveryId>(() => loadDriftProgress().selectedLiveryId);
  const [phase, setPhase] = useState<DriftPhase>('ready');
  const [cameraMode, setCameraMode] = useState<DriftCameraMode>('chase');
  const [runNonce, setRunNonce] = useState<number>(0);
  const [hud, setHud] = useState<DriftHudSnapshot>(INITIAL_HUD);
  const [summary, setSummary] = useState<DriftRunSummary | null>(null);
  const [touchMode, setTouchMode] = useState<boolean>(() =>
    typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );

  const {
    containerRef: driftFullscreenRef,
    isFullscreen,
    toggleFullscreen,
  } = useFullscreen<HTMLDivElement>();

  const inputRef = useRef<DriftInputState>({
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    nitro: false,
  });

  const activeTrack = useMemo(() => getDriftTrackById(trackId), [trackId]);
  const trackRecord = progress.records[trackId];

  // Minimap SVG path data for active track
  const minimapPath = useMemo(() => {
    const sampled = sampleClosedTrackSpline(activeTrack, 96);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of sampled.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 22;
    const span = Math.max(maxX - minX, maxZ - minZ, 1) + pad * 2;
    const mapX = (x: number) => ((x - minX + pad) / span) * 100;
    const mapZ = (z: number) => ((z - minZ + pad) / span) * 100;
    const d =
      sampled.points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${mapX(p.x).toFixed(1)} ${mapZ(p.z).toFixed(1)}`)
        .join(' ') + ' Z';
    return { d, mapX, mapZ };
  }, [activeTrack]);

  // Keyboard Driving Controls
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') {
        inputRef.current.throttle = true;
      } else if (k === 's' || e.key === 'ArrowDown') {
        inputRef.current.brake = true;
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        inputRef.current.left = true;
      } else if (k === 'd' || e.key === 'ArrowRight') {
        inputRef.current.right = true;
      } else if (k === ' ') {
        e.preventDefault();
        inputRef.current.handbrake = true;
      } else if (k === 'shift') {
        inputRef.current.nitro = true;
      } else if (k === 'v') {
        setCameraMode((prev) => (prev === 'chase' ? 'drift' : prev === 'drift' ? 'hood' : 'chase'));
      } else if (k === 'r' && phase === 'running') {
        setRunNonce((n) => n + 1);
      } else if (k === 'escape' && phase === 'running') {
        setPhase('paused');
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') inputRef.current.throttle = false;
      else if (k === 's' || e.key === 'ArrowDown') inputRef.current.brake = false;
      else if (k === 'a' || e.key === 'ArrowLeft') inputRef.current.left = false;
      else if (k === 'd' || e.key === 'ArrowRight') inputRef.current.right = false;
      else if (k === ' ') inputRef.current.handbrake = false;
      else if (k === 'shift') inputRef.current.nitro = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [phase]);

  const startRace = useCallback(() => {
    setSummary(null);
    setHud({ ...INITIAL_HUD, bestLapMs: trackRecord?.bestLapMs ?? 0 });
    setRunNonce((n) => n + 1);
    setPhase('running');
  }, [trackRecord?.bestLapMs]);

  const handleRaceFinished = useCallback(
    (result: {
      totalRaceMs: number;
      bestLapMs: number;
      driftScore: number;
      ghostSamples: DriftGhostSample[];
    }) => {
      const saved = recordDriftRunResult({
        trackId,
        totalRaceMs: result.totalRaceMs,
        bestLapMs: result.bestLapMs,
        driftScore: result.driftScore,
        ghostSamples: result.ghostSamples,
      });
      setProgress(saved.progress);
      const xpEarned = 30 + Math.min(45, Math.floor(result.driftScore / 250));
      recordDailyProgress({
        addDriftRaces: 1,
        driftScore: result.driftScore,
        bonusXp: xpEarned,
      });
      onStatsChange?.();
      setSummary({
        trackId,
        totalRaceMs: result.totalRaceMs,
        bestLapMs: result.bestLapMs,
        driftScore: result.driftScore,
        isNewBestRace: saved.isNewBestRace,
        isNewBestLap: saved.isNewBestLap,
        xpEarned,
      });
      setPhase('finished');
    },
    [onStatsChange, trackId]
  );

  const cycleCamera = () => {
    setCameraMode((prev) => (prev === 'chase' ? 'drift' : prev === 'drift' ? 'hood' : 'chase'));
  };

  const setTouchFlag = (key: keyof DriftInputState, val: boolean) => {
    inputRef.current[key] = val;
  };

  return (
    <div ref={driftFullscreenRef} className={`space-y-4 ${isFullscreen ? 'bg-stone-950 p-3 sm:p-5 h-[100dvh] flex flex-col justify-between overflow-y-auto' : ''}`}>
      {/* Header Telemetry Bar */}
      <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
              {onBackToHub && !isFullscreen && (
                <>
                  <button
                    type="button"
                    onClick={onBackToHub}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>All Games</span>
                  </button>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>3D Arcade Time Attack</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {activeTrack.name} · Best Lap {formatRaceMs(trackRecord?.bestLapMs ?? 0)}
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100">
              Apex Drift 3D
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={cycleCamera}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="capitalize">{cameraMode} Cam (V)</span>
            </button>

            <button
              type="button"
              onClick={() => setTouchMode((t) => !t)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                touchMode
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                  : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Touch Pad</span>
            </button>

            {phase === 'running' && (
              <>
                <button
                  type="button"
                  onClick={() => setPhase('paused')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  onClick={startRace}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restart</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main 3D Stage */}
      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-stone-300 dark:border-stone-800 bg-stone-950 shadow-sm ${
          isFullscreen ? 'flex-1 min-h-[420px]' : 'aspect-[16/10] sm:aspect-[16/9]'
        }`}
      >
        {/* Dedicated Empty WebGL Mount */}
        <DriftViewport
          trackId={trackId}
          liveryId={liveryId}
          phase={phase}
          cameraMode={cameraMode}
          runNonce={runNonce}
          soundEnabled={soundEnabled}
          bestGhost={trackRecord?.bestGhost ?? []}
          bestLapMs={trackRecord?.bestLapMs ?? 0}
          inputRef={inputRef}
          onHudUpdate={setHud}
          onRaceFinished={handleRaceFinished}
        />

        {/* Live Telemetry Overlay (only when running) */}
        {phase === 'running' && (
          <>
            {/* Top-Left: Lap & Timers */}
            <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1.5 rounded-xl bg-stone-950/85 border border-white/10 px-3.5 py-2.5 text-white">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                  <Flag className="w-3.5 h-3.5" />
                  <span>
                    LAP {hud.lap}/{hud.totalLaps}
                  </span>
                </div>
                <span className="font-mono text-xs text-stone-300 tabular-nums">
                  {formatRaceMs(hud.totalRaceMs)}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono text-stone-400 tabular-nums">
                <span>Lap: {formatRaceMs(hud.currentLapMs)}</span>
                <span>Best: {formatRaceMs(hud.bestLapMs || trackRecord?.bestLapMs || 0)}</span>
              </div>
              <div className="text-[11px] font-mono text-amber-400 font-bold tabular-nums">
                Drift Total: {hud.bankedDriftScore.toLocaleString()}
              </div>
            </div>

            {/* Top-Right: Circuit Minimap SVG */}
            <div className="pointer-events-none absolute top-3 right-3 rounded-xl bg-stone-950/85 border border-white/10 p-2">
              <svg viewBox="0 0 100 100" className="h-20 w-20 sm:h-24 sm:w-24">
                <path
                  d={minimapPath.d}
                  fill="none"
                  stroke="#475569"
                  strokeWidth="6"
                  strokeLinejoin="round"
                />
                <path
                  d={minimapPath.d}
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                {hud.ghostX !== null && hud.ghostZ !== null && (
                  <circle
                    cx={minimapPath.mapX(hud.ghostX)}
                    cy={minimapPath.mapZ(hud.ghostZ)}
                    r="3.2"
                    fill="#38BDF8"
                  />
                )}
                <circle
                  cx={minimapPath.mapX(hud.playerX)}
                  cy={minimapPath.mapZ(hud.playerZ)}
                  r="4"
                  fill="#10B981"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
              </svg>
            </div>

            {/* Countdown or Active Drift Combo Banner */}
            {hud.countdownSec > 0 ? (
              <div className="pointer-events-none absolute inset-x-0 top-1/4 flex justify-center">
                <div className="rounded-2xl bg-stone-950/90 border border-emerald-500/50 px-8 py-4 text-center">
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
                    Lights Out
                  </div>
                  <div className="font-mono text-5xl font-black text-white tabular-nums">
                    {hud.countdownSec}
                  </div>
                </div>
              </div>
            ) : (hud.isDrifting || hud.activeDriftPts > 0) && (
              <div className="pointer-events-none absolute inset-x-0 top-5 flex justify-center">
                <div className="rounded-xl bg-stone-950/85 border border-amber-400/60 px-4 py-2 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-amber-400 font-mono text-sm font-black tabular-nums">
                    <Flame className="w-4 h-4" />
                    <span>DRIFT +{hud.activeDriftPts.toLocaleString()}</span>
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-xs">
                      ×{hud.driftMultiplier}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom-Left: Digital Speedometer & Nitro */}
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl bg-stone-950/85 border border-white/10 px-4 py-2.5 text-white min-w-[175px] space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <span className="font-mono text-2xl font-black tabular-nums">
                    {hud.speedKmh}
                  </span>
                  <span className="ml-1 text-[10px] font-semibold text-stone-400">KM/H</span>
                </div>
                <span className="font-mono text-xs font-bold text-amber-400">
                  G{hud.gear}
                </span>
              </div>

              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-xs bg-stone-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-75"
                    style={{ width: `${Math.round(hud.rpmRatio * 100)}%` }}
                  />
                </div>
                <div className="flex items-center gap-2 text-[10px] font-mono text-sky-400">
                  <Zap className="w-3 h-3 shrink-0" />
                  <div className="h-1.5 flex-1 rounded-xs bg-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 transition-[width] duration-75"
                      style={{ width: `${hud.nitroPct}%` }}
                    />
                  </div>
                  <span className="tabular-nums">{hud.nitroPct}%</span>
                </div>
              </div>
            </div>

            {/* Bottom-Right Key Hints (Desktop) */}
            {!touchMode && (
              <div className="pointer-events-none hidden sm:flex absolute bottom-3 right-3 items-center gap-3 rounded-xl bg-stone-950/80 border border-white/10 px-3 py-2 text-[11px] font-mono text-stone-300">
                <span>WASD / Arrows: Drive</span>
                <span>Space: Drift</span>
                <span>Shift: Nitro</span>
              </div>
            )}

            {/* Touch Controls Overlay */}
            {touchMode && (
              <div className="absolute inset-x-3 bottom-3 flex items-end justify-between pointer-events-none">
                <div className="flex gap-2 pointer-events-auto">
                  <button
                    type="button"
                    onPointerDown={() => setTouchFlag('left', true)}
                    onPointerUp={() => setTouchFlag('left', false)}
                    onPointerCancel={() => setTouchFlag('left', false)}
                    onPointerLeave={() => setTouchFlag('left', false)}
                    className="h-14 w-14 rounded-xl bg-stone-900/90 border border-white/20 text-white font-bold text-lg active:bg-emerald-700 touch-none select-none"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => setTouchFlag('right', true)}
                    onPointerUp={() => setTouchFlag('right', false)}
                    onPointerCancel={() => setTouchFlag('right', false)}
                    onPointerLeave={() => setTouchFlag('right', false)}
                    className="h-14 w-14 rounded-xl bg-stone-900/90 border border-white/20 text-white font-bold text-lg active:bg-emerald-700 touch-none select-none"
                  >
                    ▶
                  </button>
                </div>

                <div className="flex gap-2 pointer-events-auto">
                  <button
                    type="button"
                    onPointerDown={() => setTouchFlag('handbrake', true)}
                    onPointerUp={() => setTouchFlag('handbrake', false)}
                    onPointerCancel={() => setTouchFlag('handbrake', false)}
                    onPointerLeave={() => setTouchFlag('handbrake', false)}
                    className="h-14 px-3.5 rounded-xl bg-amber-600/90 border border-white/20 text-white font-bold text-xs touch-none select-none"
                  >
                    DRIFT
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => setTouchFlag('nitro', true)}
                    onPointerUp={() => setTouchFlag('nitro', false)}
                    onPointerCancel={() => setTouchFlag('nitro', false)}
                    onPointerLeave={() => setTouchFlag('nitro', false)}
                    className="h-14 px-3.5 rounded-xl bg-sky-600/90 border border-white/20 text-white font-bold text-xs touch-none select-none"
                  >
                    NITRO
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => setTouchFlag('throttle', true)}
                    onPointerUp={() => setTouchFlag('throttle', false)}
                    onPointerCancel={() => setTouchFlag('throttle', false)}
                    onPointerLeave={() => setTouchFlag('throttle', false)}
                    className="h-14 px-4 rounded-xl bg-emerald-600/90 border border-white/20 text-white font-bold text-xs touch-none select-none"
                  >
                    GAS
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Ready / Circuit Garage Overlay */}
        {phase === 'ready' && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-950/75 p-4 overflow-y-auto">
            <div className="w-full max-w-2xl rounded-2xl border border-stone-700 bg-stone-900 p-5 sm:p-6 text-white space-y-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <Gauge className="w-4 h-4" />
                    <span>3-Lap Time Attack & Drift Combo</span>
                  </div>
                  <h2 className="font-display text-2xl font-bold mt-1">
                    Select Circuit & Coupe
                  </h2>
                </div>
                {trackRecord && trackRecord.bestRaceMs > 0 && (
                  <div className="rounded-lg border border-stone-700 bg-stone-800 px-3 py-1.5 text-right text-xs">
                    <div className="text-[10px] text-stone-400">Track Record</div>
                    <div className="font-mono font-bold text-emerald-400 tabular-nums">
                      {formatRaceMs(trackRecord.bestRaceMs)}
                    </div>
                  </div>
                )}
              </div>

              {/* Track Selection Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {DRIFT_TRACKS.map((tr) => {
                  const active = tr.id === trackId;
                  const rec = progress.records[tr.id];
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => {
                        setTrackId(tr.id);
                        setProgress(saveDriftSelection({ selectedTrackId: tr.id }));
                      }}
                      className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-emerald-500 bg-emerald-950/50'
                          : 'border-stone-700 bg-stone-800/60 hover:bg-stone-800'
                      }`}
                    >
                      <div className="w-full">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-white">{tr.name}</span>
                          <span className="font-mono text-[10px] text-amber-400">
                            {tr.difficulty}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-stone-400 leading-snug">
                          {tr.tagline}
                        </p>
                      </div>
                      <div className="mt-2.5 pt-2 border-t border-stone-700/70 w-full flex items-center justify-between text-[10px] font-mono text-stone-300 tabular-nums">
                        <span>Best Lap</span>
                        <span>{formatRaceMs(rec?.bestLapMs ?? 0)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Car Livery Swatches */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-stone-300">Coupe Livery</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DRIFT_LIVERIES.map((liv) => {
                    const active = liv.id === liveryId;
                    return (
                      <button
                        key={liv.id}
                        type="button"
                        onClick={() => {
                          setLiveryId(liv.id);
                          setProgress(saveDriftSelection({ selectedLiveryId: liv.id }));
                        }}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          active
                            ? 'border-emerald-500 bg-emerald-950/40 text-white'
                            : 'border-stone-700 bg-stone-800/60 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/25 shrink-0"
                          style={{ backgroundColor: liv.bodyHex }}
                        />
                        <span className="truncate">{liv.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={startRace}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 px-4 text-sm font-bold text-white hover:bg-emerald-500 transition-colors"
              >
                <Play className="w-4 h-4" />
                <span>Start 3-Lap Race ({activeTrack.name})</span>
              </button>
            </div>
          </div>
        )}

        {/* Pause Modal */}
        {phase === 'paused' && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-950/80 p-4">
            <div className="w-full max-w-xs rounded-2xl border border-stone-700 bg-stone-900 p-5 text-center text-white space-y-3">
              <h2 className="font-display text-xl font-bold">Race Paused</h2>
              <button
                type="button"
                onClick={() => setPhase('running')}
                className="w-full rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Resume Race
              </button>
              <button
                type="button"
                onClick={startRace}
                className="w-full rounded-lg border border-stone-700 bg-stone-800 py-2.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
              >
                Restart Circuit
              </button>
              <button
                type="button"
                onClick={() => setPhase('ready')}
                className="w-full rounded-lg border border-stone-700 bg-stone-800 py-2.5 text-xs font-semibold text-stone-300 hover:bg-stone-700"
              >
                Back to Garage
              </button>
            </div>
          </div>
        )}

        {/* Finish Podium Summary Modal */}
        {phase === 'finished' && summary && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-950/80 p-4">
            <div className="w-full max-w-md rounded-2xl border border-emerald-500/40 bg-stone-900 p-6 text-white space-y-4 shadow-2xl">
              <div className="text-center space-y-1">
                <Trophy className="w-9 h-9 mx-auto text-amber-400" />
                <h2 className="font-display text-2xl font-bold">Checkered Flag!</h2>
                <p className="text-xs text-stone-400">{activeTrack.name} · 3 Laps Complete</p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-stone-700 bg-stone-800/70 p-2.5">
                  <div className="text-[10px] text-stone-400 flex items-center justify-center gap-1">
                    <Timer className="w-3 h-3" />
                    <span>Total Time</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-white tabular-nums">
                    {formatRaceMs(summary.totalRaceMs)}
                  </div>
                  {summary.isNewBestRace && (
                    <span className="text-[10px] font-bold text-emerald-400">NEW BEST</span>
                  )}
                </div>

                <div className="rounded-lg border border-stone-700 bg-stone-800/70 p-2.5">
                  <div className="text-[10px] text-stone-400">Best Lap</div>
                  <div className="mt-1 font-mono text-sm font-bold text-sky-400 tabular-nums">
                    {formatRaceMs(summary.bestLapMs)}
                  </div>
                  {summary.isNewBestLap && (
                    <span className="text-[10px] font-bold text-emerald-400">NEW LAP</span>
                  )}
                </div>

                <div className="rounded-lg border border-stone-700 bg-stone-800/70 p-2.5">
                  <div className="text-[10px] text-stone-400">Drift Score</div>
                  <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                    {summary.driftScore.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-950/50 border border-emerald-700/40 py-2 text-xs font-semibold text-emerald-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>+{summary.xpEarned} Arcade XP · Personal Best Ghost Saved!</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPhase('ready')}
                  className="rounded-xl border border-stone-700 bg-stone-800 py-2.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
                >
                  Change Circuit
                </button>
                <button
                  type="button"
                  onClick={startRace}
                  className="rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  Race Ghost Again
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
