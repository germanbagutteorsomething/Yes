import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CarFront,
  ChevronDown,
  ChevronUp,
  Compass,
  Flag,
  Fuel,
  Gauge,
  Lightbulb,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  SunMedium,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AutobahnSimulationEngine } from '../engine/autobahnEngine';
import { autobahnAudio } from '../engine/autobahnAudio';
import {
  AUTOBAHN_CARS,
  AUTOBAHN_RADIO_STATIONS,
  getAutobahnCar,
  type AutobahnCarId,
  type AutobahnHudSnapshot,
  type AutobahnProgressStats,
  type AutobahnRadioStationId,
  type AutobahnShiftingMode,
  type AutobahnTimeOfDay,
} from '../types/autobahn';
import { loadAutobahnProgress, saveAutobahnProgress } from '../utils/storage';
import { recordDailyProgress } from '../utils/arcadeProgress';

interface AutobahnGameWorkspaceProps {
  onBackToHub: () => void;
  onArcadeProgressChange?: () => void;
}

const TIME_LABELS: { id: AutobahnTimeOfDay; label: string }[] = [
  { id: 'morning', label: 'Morning' },
  { id: 'day', label: 'Day' },
  { id: 'golden', label: 'Golden' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'night', label: 'Night' },
];

const DEFAULT_HUD: AutobahnHudSnapshot = {
  speedKmh: 0,
  rpm: 850,
  redlineRpm: 6200,
  gear: 1,
  shiftingMode: 'auto',
  fuelPct: 100,
  headlights: true,
  turnSignal: 0,
  regionName: 'A8 München – Salzburg',
  regionHint: 'Unrestricted 3-Lane Autobahn',
  distanceKm: 0,
  activeQuest: null,
  availableQuests: [],
  noticeText: null,
  noticeTone: 'info',
  emergencyAlert: null,
  nearestTrapM: null,
  nearGasStation: false,
  playerHeadingRad: 0,
  playerX: 0,
  playerZ: 0,
  roadS: 0,
  totalRoadLength: 4400,
  minimapTraffic: [],
};

export const AutobahnGameWorkspace: React.FC<AutobahnGameWorkspaceProps> = ({
  onBackToHub,
  onArcadeProgressChange,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AutobahnSimulationEngine | null>(null);

  const [progress, setProgress] = useState<AutobahnProgressStats>(() => loadAutobahnProgress());
  const [hud, setHud] = useState<AutobahnHudSnapshot>(DEFAULT_HUD);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [garageOpen, setGarageOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [radioVol, setRadioVol] = useState(0.4);
  const [sfxMuted, setSfxMuted] = useState(false);

  const currentCar = getAutobahnCar(progress.selectedCarId);

  // Sync progress changes to ref for engine callbacks without recreating WebGL context
  const progressRef = useRef(progress);
  progressRef.current = progress;

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const init = loadAutobahnProgress();
    setProgress(init);

    const engine = new AutobahnSimulationEngine(
      mount,
      {
        carId: init.selectedCarId,
        shiftingMode: init.shiftingMode,
        timeOfDay: init.timeOfDay,
        radioStation: init.radioStation,
        cashEur: init.cashEur,
      },
      {
        onHudUpdate: (snap) => setHud(snap),
        onCashEarned: (amount) => {
          const next = saveAutobahnProgress({ addCashEur: amount });
          setProgress(next);
        },
        onQuestComplete: () => {
          const next = saveAutobahnProgress({ addQuestsCompleted: 1 });
          setProgress(next);
          recordDailyProgress({
            addAutobahnQuests: 1,
            bonusXp: 45,
            bonusReason: 'Autobahn Quest Complete',
          });
          onArcadeProgressChange?.();
        },
        onOvertake: () => {
          const next = saveAutobahnProgress({ addCleanOvertakes: 1 });
          setProgress(next);
        },
        onEmergencyYield: () => {
          const next = saveAutobahnProgress({ addEmergencyYields: 1 });
          setProgress(next);
        },
        onDistanceKm: (kmDelta, bestSpeedKmh) => {
          const next = saveAutobahnProgress({
            addDistanceKm: kmDelta,
            bestSpeedKmh,
          });
          setProgress(next);
          if (kmDelta >= 0.25) {
            recordDailyProgress({ addAutobahnKm: kmDelta });
            onArcadeProgressChange?.();
          }
        },
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount WebGL canvas once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStart = () => {
    setStarted(true);
    setPaused(false);
    engineRef.current?.startDriving();
  };

  const handleTogglePause = () => {
    const next = !paused;
    setPaused(next);
    engineRef.current?.setPaused(next);
  };

  const handleShiftingMode = (mode: AutobahnShiftingMode) => {
    engineRef.current?.setShiftingMode(mode);
    setProgress(saveAutobahnProgress({ shiftingMode: mode }));
  };

  const handleTimeOfDay = (tod: AutobahnTimeOfDay) => {
    engineRef.current?.setTimeOfDay(tod);
    setProgress(saveAutobahnProgress({ timeOfDay: tod }));
  };

  const handleRadioStation = (station: AutobahnRadioStationId) => {
    engineRef.current?.setRadioStation(station);
    setProgress(saveAutobahnProgress({ radioStation: station }));
  };

  const handleRadioVol = (vol: number) => {
    setRadioVol(vol);
    engineRef.current?.setRadioVolume(vol);
  };

  const handleToggleSfx = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    autobahnAudio.setSfxEnabled(!next);
  };

  const handleBuyOrEquipCar = (carId: AutobahnCarId) => {
    const spec = getAutobahnCar(carId);
    const cur = progressRef.current;
    if (cur.ownedCars.includes(carId)) {
      engineRef.current?.setCar(carId);
      setProgress(saveAutobahnProgress({ selectedCarId: carId }));
      return;
    }
    if (cur.cashEur < spec.priceEur) return;
    const next = saveAutobahnProgress({
      addCashEur: -spec.priceEur,
      unlockCarId: carId,
      selectedCarId: carId,
    });
    engineRef.current?.setCashEur(next.cashEur);
    engineRef.current?.setCar(carId);
    setProgress(next);
    autobahnAudio.playCash();
  };

  const gearLabel = hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : String(hud.gear);
  const rpmPct = Math.min(100, Math.round((hud.rpm / Math.max(1000, hud.redlineRpm)) * 100));

  return (
    <div className="relative w-full h-[calc(100vh-4rem)] min-h-[540px] bg-[#090d12] text-stone-100 overflow-hidden select-none">
      {/* Isolated empty mount container for WebGL renderer */}
      <div ref={canvasMountRef} className="absolute inset-0" />

      {/* Title Overlay over live animated German Autobahn preview */}
      {!started && (
        <div className="absolute inset-0 z-20 flex items-center p-6 md:p-12 pointer-events-auto bg-gradient-to-r from-[#090d14]/88 via-[#090d14]/52 to-transparent">
          <div className="max-w-md w-full rounded-2xl bg-[#10151d]/94 border border-white/12 p-6 shadow-2xl space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
                <CarFront className="w-4 h-4" />
                First-Person Cockpit Sim
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white">
                Autobahn Sim
              </h1>
              <p className="text-sm text-stone-300 leading-relaxed">
                Drive Germany&apos;s unrestricted A8 through the Black Forest, half-timbered Fachwerkstadt, and Alpine viaducts. Yield for Polizei &amp; ambulances, run side quests, tune the radio, and upgrade to a 405 km/h V10.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="text-stone-400">Garage Cash</div>
                <div className="text-lg font-mono font-bold text-amber-400 mt-0.5">
                  €{Math.round(progress.cashEur).toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="text-stone-400">Active Car</div>
                <div className="text-sm font-semibold text-white mt-1 truncate">
                  {currentCar.name}
                </div>
              </div>
            </div>

            {/* Shifting mode selector */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-stone-300">Transmission Mode</div>
              <div className="grid grid-cols-2 gap-2">
                {(['auto', 'manual'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleShiftingMode(m)}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
                      progress.shiftingMode === m
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-white/5 border-white/12 text-stone-300 hover:bg-white/10'
                    }`}
                  >
                    {m === 'auto' ? 'Automatic' : 'Manual (E/Q)'}
                  </button>
                ))}
              </div>
            </div>

            {/* Time of day selector */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-stone-300">Time of Day</div>
              <div className="grid grid-cols-5 gap-1.5">
                {TIME_LABELS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleTimeOfDay(t.id)}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer whitespace-nowrap ${
                      progress.timeOfDay === t.id
                        ? 'bg-amber-500 border-amber-300 text-stone-950'
                        : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleStart}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Driving
              </button>
              <button
                type="button"
                onClick={onBackToHub}
                className="py-3 px-3.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-stone-200 text-sm font-medium transition cursor-pointer whitespace-nowrap"
                title="Back to Hub"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-stone-400 leading-snug">
              W/S Gas &amp; Brake · A/D Steer · E/Q Manual Shift · T Auto/Manual · L Lights · Z/X Blinkers · H Horn · Drag to glance
            </p>
          </div>
        </div>
      )}

      {/* Active Driving HUD (no backdrop-blur over WebGL!) */}
      {started && (
        <>
          {/* Top-left German road sign & active quest */}
          <div className="absolute top-3 left-3 z-10 flex flex-col gap-2 max-w-[270px] pointer-events-auto">
            <div className="rounded-xl bg-[#0c4ea2]/94 border-2 border-white/90 px-3 py-2 shadow-lg">
              <div className="text-xs font-bold tracking-wide text-white truncate">
                {hud.regionName}
              </div>
              <div className="flex items-center justify-between text-[11px] text-blue-100 mt-0.5">
                <span className="truncate">{hud.regionHint}</span>
                <span className="font-mono font-semibold ml-2 shrink-0">
                  {hud.distanceKm.toFixed(1)} km
                </span>
              </div>
            </div>

            {hud.activeQuest && (
              <button
                type="button"
                onClick={() => setQuestsOpen(true)}
                className="text-left rounded-xl bg-[#10151d]/92 border border-white/15 px-3 py-2 hover:border-amber-400/60 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-400 truncate">
                    <Flag className="w-3.5 h-3.5 shrink-0" />
                    {hud.activeQuest.title}
                  </span>
                  <span className="font-mono font-bold text-emerald-400 shrink-0">
                    +€{hud.activeQuest.rewardEur}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-stone-300">
                  <span>
                    {Math.round(hud.activeQuest.progress)} / {hud.activeQuest.target}
                  </span>
                  {hud.activeQuest.timeRemainingSec !== null && (
                    <span className="font-mono text-amber-300">
                      {Math.ceil(hud.activeQuest.timeRemainingSec)}s
                    </span>
                  )}
                </div>
              </button>
            )}

            {hud.emergencyAlert?.active && (
              <div className="rounded-xl bg-blue-700/95 border border-sky-300 px-3 py-2 flex items-center gap-2 text-xs font-bold text-white shadow-lg">
                <ShieldAlert className="w-4 h-4 shrink-0 text-sky-200" />
                <span>
                  {hud.emergencyAlert.kind === 'polizei'
                    ? 'POLIZEI'
                    : hud.emergencyAlert.kind === 'ambulance'
                      ? 'RETTUNGSWAGEN'
                      : 'FEUERWEHR'}{' '}
                  · {hud.emergencyAlert.distanceM}m — Yield Right (+€250)
                </span>
              </div>
            )}

            {hud.nearestTrapM !== null && (
              <div className="rounded-lg bg-rose-700/92 border border-rose-300/60 px-2.5 py-1 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 self-start">
                <Gauge className="w-3.5 h-3.5" />
                Blitzer ahead · {hud.nearestTrapM}m
              </div>
            )}
          </div>

          {/* Center-top transient notice */}
          {hud.noticeText && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
              <div
                className={`rounded-xl px-4 py-1.5 text-xs font-bold border shadow-lg whitespace-nowrap ${
                  hud.noticeTone === 'cash'
                    ? 'bg-emerald-700/95 border-emerald-300 text-white'
                    : hud.noticeTone === 'warning'
                      ? 'bg-rose-700/95 border-rose-300 text-white'
                      : hud.noticeTone === 'emergency'
                        ? 'bg-blue-700/95 border-sky-300 text-white'
                        : 'bg-[#10151d]/92 border-white/20 text-stone-100'
                }`}
              >
                {hud.noticeText}
              </div>
            </div>
          )}

          {/* Top-right cash + circular GPS Radar + quick actions */}
          <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2 pointer-events-auto">
            <div className="flex items-center gap-1.5">
              <div className="rounded-xl bg-[#10151d]/92 border border-white/15 px-3 py-1.5 font-mono text-sm font-bold text-amber-400">
                €{Math.round(progress.cashEur).toLocaleString()}
              </div>
              <button
                type="button"
                onClick={() => setGarageOpen(true)}
                className="rounded-xl bg-[#10151d]/92 hover:bg-[#1a2230] border border-white/15 px-3 py-1.5 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <CarFront className="w-3.5 h-3.5 text-emerald-400" />
                Garage
              </button>
              <button
                type="button"
                onClick={onBackToHub}
                className="rounded-xl bg-[#10151d]/92 hover:bg-[#1a2230] border border-white/15 p-1.5 text-stone-200 cursor-pointer"
                title="Exit to Hub"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Compact circular radar minimap */}
            <div className="relative w-28 h-28 rounded-full bg-[#0d121a]/92 border-2 border-white/25 overflow-hidden shadow-lg">
              <Compass className="w-3.5 h-3.5 text-stone-500 absolute top-1 left-1/2 -translate-x-1/2" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
              <div className="absolute inset-y-0 left-1/2 w-px bg-white/10" />
              {hud.minimapTraffic.map((t, idx) => {
                const dx = t.x - hud.playerX;
                const dz = t.z - hud.playerZ;
                const scale = 0.22;
                const px = 56 + dx * scale;
                const py = 56 + dz * scale;
                if (px < 4 || px > 108 || py < 4 || py > 108) return null;
                return (
                  <div
                    key={idx}
                    className={`absolute rounded-full ${
                      t.emergency
                        ? 'w-2.5 h-2.5 bg-sky-400 border border-white'
                        : 'w-1.5 h-1.5 bg-stone-400'
                    }`}
                    style={{ left: px - 3, top: py - 3 }}
                  />
                );
              })}
              {/* Player dot */}
              <div className="absolute w-2.5 h-2.5 rounded-full bg-emerald-400 border border-white left-[51px] top-[51px]" />
              {hud.nearGasStation && (
                <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] font-bold text-amber-400 bg-black/70 px-1.5 rounded">
                  TANK
                </div>
              )}
            </div>
          </div>

          {/* Mobile touch pedals/steering */}
          <div className="md:hidden absolute bottom-24 inset-x-3 z-10 flex items-end justify-between pointer-events-none">
            <div className="flex gap-2 pointer-events-auto">
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchControl('left', true)}
                onPointerUp={() => engineRef.current?.setTouchControl('left', false)}
                onPointerLeave={() => engineRef.current?.setTouchControl('left', false)}
                className="w-14 h-14 rounded-2xl bg-[#10151d]/88 border border-white/20 text-white font-bold text-lg active:bg-white/20"
              >
                ◀
              </button>
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchControl('right', true)}
                onPointerUp={() => engineRef.current?.setTouchControl('right', false)}
                onPointerLeave={() => engineRef.current?.setTouchControl('right', false)}
                className="w-14 h-14 rounded-2xl bg-[#10151d]/88 border border-white/20 text-white font-bold text-lg active:bg-white/20"
              >
                ▶
              </button>
            </div>
            <div className="flex gap-2 pointer-events-auto">
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchControl('brake', true)}
                onPointerUp={() => engineRef.current?.setTouchControl('brake', false)}
                onPointerLeave={() => engineRef.current?.setTouchControl('brake', false)}
                className="w-14 h-14 rounded-2xl bg-rose-700/90 border border-rose-300/40 text-white font-bold text-xs active:bg-rose-600"
              >
                BRK
              </button>
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchControl('gas', true)}
                onPointerUp={() => engineRef.current?.setTouchControl('gas', false)}
                onPointerLeave={() => engineRef.current?.setTouchControl('gas', false)}
                className="w-16 h-14 rounded-2xl bg-emerald-600/92 border border-emerald-300/40 text-white font-bold text-xs active:bg-emerald-500"
              >
                GAS
              </button>
            </div>
          </div>

          {/* Collapsible Bottom Control Dock (keeps cockpit windshield clean) */}
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 max-w-[96vw] pointer-events-auto">
            <div className="rounded-2xl bg-[#0d1117]/94 border border-white/15 shadow-2xl overflow-hidden">
              <div className="flex items-center gap-3 px-3 py-1.5">
                <div className="flex items-baseline gap-1 font-mono">
                  <span className="text-xl font-bold text-white leading-none">{hud.speedKmh}</span>
                  <span className="text-[10px] text-stone-400">km/h</span>
                </div>

                {/* RPM strip */}
                <div className="w-16 h-2 rounded-full bg-white/10 overflow-hidden hidden sm:block">
                  <div
                    className={`h-full transition-all duration-75 ${rpmPct > 86 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                    style={{ width: `${rpmPct}%` }}
                  />
                </div>

                {/* Gear + shift paddles */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.shiftDown()}
                    className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                    title="Shift Down (Q)"
                  >
                    −
                  </button>
                  <div className="w-7 h-7 rounded-lg bg-emerald-600/90 flex items-center justify-center font-mono text-sm font-bold text-white">
                    {gearLabel}
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.shiftUp()}
                    className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                    title="Shift Up (E)"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleShiftingMode(hud.shiftingMode === 'auto' ? 'manual' : 'auto')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer whitespace-nowrap ${
                    hud.shiftingMode === 'manual'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-white/8 border-white/15 text-stone-200'
                  }`}
                  title="Toggle Automatic / Manual (T)"
                >
                  {hud.shiftingMode === 'auto' ? 'AUTO' : 'MAN'}
                </button>

                <div className="flex items-center gap-1 text-[11px] text-stone-300 font-mono">
                  <Fuel className={`w-3.5 h-3.5 ${hud.fuelPct < 20 ? 'text-rose-400' : 'text-emerald-400'}`} />
                  {hud.fuelPct}%
                </div>

                <button
                  type="button"
                  onClick={() => setDockOpen((v) => !v)}
                  className="ml-1 p-1 rounded-lg bg-white/8 hover:bg-white/16 text-stone-200 cursor-pointer"
                  title={dockOpen ? 'Collapse Controls' : 'Expand Controls'}
                >
                  {dockOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </button>
              </div>

              {dockOpen && (
                <div className="border-t border-white/10 px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
                  {/* Radio selector */}
                  <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl px-2 py-1">
                    <Radio className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <select
                      aria-label="Radio Station"
                      value={progress.radioStation}
                      onChange={(e) => handleRadioStation(e.target.value as AutobahnRadioStationId)}
                      className="bg-transparent text-stone-100 text-[11px] font-semibold outline-none cursor-pointer"
                    >
                      {AUTOBAHN_RADIO_STATIONS.map((s) => (
                        <option key={s.id} value={s.id} className="bg-[#10151d] text-white">
                          {s.name} ({s.freq})
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Radio Volume"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={radioVol}
                      onChange={(e) => handleRadioVol(Number(e.target.value))}
                      className="w-14 accent-amber-400 cursor-pointer"
                    />
                  </div>

                  {/* Time of day */}
                  <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-xl px-2 py-1">
                    <SunMedium className="w-3.5 h-3.5 text-sky-400" />
                    <select
                      aria-label="Time of Day"
                      value={progress.timeOfDay}
                      onChange={(e) => handleTimeOfDay(e.target.value as AutobahnTimeOfDay)}
                      className="bg-transparent text-stone-100 text-[11px] font-semibold outline-none cursor-pointer"
                    >
                      {TIME_LABELS.map((t) => (
                        <option key={t.id} value={t.id} className="bg-[#10151d] text-white">
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleHeadlights()}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                      hud.headlights
                        ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                        : 'bg-white/5 border-white/10 text-stone-300'
                    }`}
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    Lights
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuestsOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-[11px] font-semibold text-stone-200 cursor-pointer whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5 text-amber-400" />
                    Quests
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleSfx}
                    className="p-1.5 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-stone-200 cursor-pointer"
                    title="Mute/Unmute Audio"
                  >
                    {sfxMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.resetPosition()}
                    className="p-1.5 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-stone-200 cursor-pointer"
                    title="Reset to A8 Start"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/8 hover:bg-white/16 border border-white/12 text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap"
                  >
                    {paused ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3" />}
                    {paused ? 'Resume' : 'Pause'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Paused Overlay */}
          {paused && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55">
              <div className="rounded-2xl bg-[#10151d] border border-white/15 p-6 w-80 text-center space-y-4 shadow-2xl">
                <div className="text-lg font-bold text-white">Paused</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-white/5 p-2.5">
                    <div className="text-stone-400">Best Speed</div>
                    <div className="font-mono font-bold text-emerald-400">{progress.bestSpeedKmh} km/h</div>
                  </div>
                  <div className="rounded-xl bg-white/5 p-2.5">
                    <div className="text-stone-400">Quests Done</div>
                    <div className="font-mono font-bold text-amber-400">{progress.questsCompleted}</div>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm cursor-pointer"
                  >
                    Resume Driving
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaused(false);
                      setGarageOpen(true);
                    }}
                    className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/16 text-white font-semibold text-sm cursor-pointer"
                  >
                    Open Garage
                  </button>
                  <button
                    type="button"
                    onClick={onBackToHub}
                    className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 text-stone-300 font-medium text-sm cursor-pointer"
                  >
                    Back to Hub
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Garage Modal */}
      {garageOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/72">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-[#10151d] border border-white/15 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <CarFront className="w-5 h-5 text-emerald-400" />
                  German Dealership &amp; Garage
                </h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  Buy &amp; drive faster Autobahn machines using Euros earned from side quests &amp; Rettungsgasse yields.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-base font-bold text-amber-400">
                  €{Math.round(progress.cashEur).toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => setGarageOpen(false)}
                  className="p-1.5 rounded-lg bg-white/8 hover:bg-white/16 text-stone-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {AUTOBAHN_CARS.map((car) => {
                const owned = progress.ownedCars.includes(car.id);
                const equipped = progress.selectedCarId === car.id;
                const canAfford = progress.cashEur >= car.priceEur;
                return (
                  <div
                    key={car.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      equipped
                        ? 'bg-emerald-950/45 border-emerald-500/70'
                        : 'bg-white/4 border-white/10'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-white">{car.name}</div>
                          <div className="text-[11px] text-stone-400">{car.classLabel} · {car.gears}-Speed</div>
                        </div>
                        <span
                          className="w-6 h-6 rounded-full border-2 border-white/30 shrink-0"
                          style={{ backgroundColor: car.paintHex }}
                        />
                      </div>
                      <p className="text-xs text-stone-300 leading-relaxed">{car.description}</p>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                        <div className="rounded-lg bg-black/35 px-2 py-1">
                          <span className="text-stone-500 block">Power</span>
                          <span className="text-white font-bold">{car.horsepower}hp</span>
                        </div>
                        <div className="rounded-lg bg-black/35 px-2 py-1">
                          <span className="text-stone-500 block">Top</span>
                          <span className="text-white font-bold">{car.topSpeedKmh}</span>
                        </div>
                        <div className="rounded-lg bg-black/35 px-2 py-1">
                          <span className="text-stone-500 block">Redline</span>
                          <span className="text-white font-bold">{(car.redlineRpm / 1000).toFixed(1)}k</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!owned && !canAfford}
                      onClick={() => handleBuyOrEquipCar(car.id)}
                      className={`w-full py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        equipped
                          ? 'bg-emerald-700/70 text-emerald-100 cursor-default'
                          : owned
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            : canAfford
                              ? 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                              : 'bg-white/8 text-stone-500 cursor-not-allowed'
                      }`}
                    >
                      {equipped
                        ? 'Equipped'
                        : owned
                          ? 'Drive This Car'
                          : `Buy · €${car.priceEur.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Side Quests Modal */}
      {questsOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/72">
          <div className="w-full max-w-md rounded-2xl bg-[#10151d] border border-white/15 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-amber-400" />
                Active Side Quests
              </h2>
              <button
                type="button"
                onClick={() => setQuestsOpen(false)}
                className="p-1.5 rounded-lg bg-white/8 hover:bg-white/16 text-stone-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5">
              {hud.availableQuests.map((q) => {
                const pinned = hud.activeQuest?.id === q.id;
                const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      engineRef.current?.selectQuest(q.id);
                      setQuestsOpen(false);
                    }}
                    className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer ${
                      pinned
                        ? 'bg-amber-500/12 border-amber-400/70'
                        : 'bg-white/4 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{q.title}</span>
                      <span className="font-mono text-xs font-bold text-emerald-400">
                        +€{q.rewardEur.toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-stone-300 mt-1">{q.description}</p>
                    <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-stone-400 font-mono">
                      <span>
                        {Math.round(q.progress)} / {q.target}
                      </span>
                      {q.timeRemainingSec !== null && <span>{Math.ceil(q.timeRemainingSec)}s left</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
