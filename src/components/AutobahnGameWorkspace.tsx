import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CarFront,
  ChevronDown,
  ChevronUp,
  Flag,
  Fuel,
  Gauge,
  Lightbulb,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Shield,
  ShieldAlert,
  SkipForward,
  SlidersHorizontal,
  Smartphone,
  SunMedium,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { AutobahnSimulationEngine } from '../engine/autobahnEngine';
import { autobahnAudio } from '../engine/autobahnAudio';
import type { MinimapStaticData } from '../engine/autobahnWorld';
import {
  AUTOBAHN_CARS,
  AUTOBAHN_RADIO_STATIONS,
  getAutobahnCar,
  type AutobahnCarId,
  type AutobahnCarSpec,
  type AutobahnGraphicsQuality,
  type AutobahnHudSnapshot,
  type AutobahnMobileControlsMode,
  type AutobahnMobileSteerStyle,
  type AutobahnProgressStats,
  type AutobahnRadioStationId,
  type AutobahnRoadKind,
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

function getTrafficLabel(density: number): string {
  if (density <= 0) return 'Empty';
  if (density < 30) return 'Light';
  if (density < 65) return 'Normal';
  if (density < 90) return 'Heavy';
  return 'Rush Hour';
}

function getRoadShieldClass(kind: AutobahnRoadKind): string {
  if (kind === 'city') return 'bg-emerald-600 text-white border-emerald-200/80';
  if (kind === 'landstrasse') return 'bg-amber-400 text-stone-950 border-stone-900/70';
  return 'bg-[#0b4ea2] text-white border-white/85';
}

function formatDistM(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.max(0, Math.round(meters))}m`;
}

const DEFAULT_HUD: AutobahnHudSnapshot = {
  speedKmh: 0,
  rpm: 850,
  redlineRpm: 6200,
  gear: 1,
  shiftingMode: 'auto',
  shiftHint: null,
  fuelPct: 100,
  headlights: true,
  turnSignal: 0,
  roadId: 'a8-main',
  roadKind: 'autobahn',
  roadRouteBadge: 'A8',
  speedLimitKmh: null,
  regionName: 'A8 München – Salzburg',
  regionHint: 'Unrestricted 3-Lane Autobahn',
  distanceKm: 0,
  activeQuest: null,
  availableQuests: [],
  noticeText: null,
  noticeTone: 'info',
  emergencyAlert: null,
  incidentAlert: null,
  escortAlert: null,
  exitPrompt: null,
  nearestTrapM: null,
  nearGasStation: false,
  playerHeadingRad: 0,
  playerX: 0,
  playerZ: 0,
  roadS: 0,
  totalRoadLength: 9800,
  minimapTraffic: [],
  minimapIncidents: [],
  minimapEvents: [],
  policeMode: false,
  policeLightsOn: false,
  policeSirenOn: false,
  policeCall: null,
  policePullover: null,
  policePursuit: null,
  canPullOver: false,
  policeStats: { stops: 0, arrests: 0, calls: 0 },
  vehicleHealthPct: 100,
  crashFlash: 0,
};

const CarSilhouetteSvg: React.FC<{ car: AutobahnCarSpec }> = ({ car }) => {
  const accent = car.dashAccentHex;
  const body = car.paintHex;
  if (car.id === 'hyperion') {
    return (
      <svg viewBox="0 0 220 68" className="w-full h-14">
        <path d="M18 47 L28 36 L68 30 L102 18 L148 21 L188 33 L206 39 L204 49 L18 49 Z" fill={body} stroke={accent} strokeWidth="2" />
        <path d="M74 30 L104 20 L144 23 L162 32 Z" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
        <path d="M22 36 L34 26 L44 26 L36 37 Z" fill={accent} />
        <circle cx="56" cy="49" r="11" fill="#18181b" stroke="#94a3b8" strokeWidth="2" />
        <circle cx="56" cy="49" r="5" fill="#475569" />
        <circle cx="168" cy="49" r="11" fill="#18181b" stroke="#94a3b8" strokeWidth="2" />
        <circle cx="168" cy="49" r="5" fill="#475569" />
        <rect x="190" y="37" width="12" height="3.5" rx="1.5" fill="#fef9c3" />
        <rect x="20" y="39" width="8" height="3.5" rx="1" fill="#ef4444" />
      </svg>
    );
  }
  if (car.id === 'gt3') {
    return (
      <svg viewBox="0 0 220 68" className="w-full h-14">
        <path d="M20 47 L28 36 L64 31 L98 17 L146 19 L182 32 L202 38 L200 49 L20 49 Z" fill={body} stroke={accent} strokeWidth="2" />
        <path d="M70 31 L100 19 L142 21 L160 32 Z" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
        <path d="M18 28 L38 28 L35 32 L20 32 Z" fill="#1f2937" stroke={accent} strokeWidth="1" />
        <rect x="26" y="32" width="3" height="6" fill="#334155" />
        <circle cx="58" cy="49" r="10.5" fill="#18181b" stroke="#cbd5e1" strokeWidth="2" />
        <circle cx="58" cy="49" r="5" fill="#475569" />
        <circle cx="164" cy="49" r="10.5" fill="#18181b" stroke="#cbd5e1" strokeWidth="2" />
        <circle cx="164" cy="49" r="5" fill="#475569" />
        <rect x="188" y="37" width="11" height="3.5" rx="1.5" fill="#fef9c3" />
        <rect x="22" y="39" width="9" height="3" rx="1" fill="#ef4444" />
      </svg>
    );
  }
  if (car.id === 'coupe') {
    return (
      <svg viewBox="0 0 220 68" className="w-full h-14">
        <path d="M22 47 L30 35 L70 30 L104 17 L142 19 L176 32 L200 37 L198 49 L22 49 Z" fill={body} stroke={accent} strokeWidth="2" />
        <path d="M76 30 L106 19 L138 21 L156 31 Z" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
        <circle cx="60" cy="49" r="10" fill="#18181b" stroke="#cbd5e1" strokeWidth="2" />
        <circle cx="60" cy="49" r="4.5" fill="#64748b" />
        <circle cx="162" cy="49" r="10" fill="#18181b" stroke="#cbd5e1" strokeWidth="2" />
        <circle cx="162" cy="49" r="4.5" fill="#64748b" />
        <rect x="187" y="36" width="10" height="3.5" rx="1.5" fill="#fef9c3" />
        <rect x="24" y="38" width="9" height="3.5" rx="1" fill="#ef4444" />
      </svg>
    );
  }
  if (car.id === 'tourer') {
    return (
      <svg viewBox="0 0 220 68" className="w-full h-14">
        <path d="M18 47 L22 25 L50 16 L138 16 L172 30 L200 35 L198 49 L18 49 Z" fill={body} stroke={accent} strokeWidth="2" />
        <path d="M30 29 L52 19 L132 19 L154 30 Z" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
        <circle cx="58" cy="49" r="10" fill="#18181b" stroke="#cbd5e1" strokeWidth="2" />
        <circle cx="58" cy="49" r="4.5" fill="#64748b" />
        <circle cx="164" cy="49" r="10" fill="#18181b" stroke="#cbd5e1" strokeWidth="2" />
        <circle cx="164" cy="49" r="4.5" fill="#64748b" />
        <rect x="187" y="35" width="10" height="3.5" rx="1.5" fill="#fef9c3" />
        <rect x="19" y="34" width="6" height="6" rx="1" fill="#ef4444" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 68" className="w-full h-14">
      <path d="M32 47 L38 25 L62 17 L132 17 L160 31 L188 36 L186 49 L32 49 Z" fill={body} stroke={accent} strokeWidth="2" />
      <path d="M46 29 L64 20 L126 20 L146 31 Z" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
      <circle cx="64" cy="49" r="9.5" fill="#18181b" stroke="#cbd5e1" strokeWidth="2" />
      <circle cx="64" cy="49" r="4.5" fill="#64748b" />
      <circle cx="156" cy="49" r="9.5" fill="#18181b" stroke="#cbd5e1" strokeWidth="2" />
      <circle cx="156" cy="49" r="4.5" fill="#64748b" />
      <rect x="176" y="36" width="9" height="3.5" rx="1.5" fill="#fef9c3" />
      <rect x="33" y="35" width="6" height="5.5" rx="1" fill="#ef4444" />
    </svg>
  );
};

export const AutobahnGameWorkspace: React.FC<AutobahnGameWorkspaceProps> = ({
  onBackToHub,
  onArcadeProgressChange,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AutobahnSimulationEngine | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapDataRef = useRef<MinimapStaticData | null>(null);

  const [progress, setProgress] = useState<AutobahnProgressStats>(() => loadAutobahnProgress());
  const [hud, setHud] = useState<AutobahnHudSnapshot>(DEFAULT_HUD);
  const [started, setStarted] = useState(false);
  const [startAsPolice, setStartAsPolice] = useState(false);
  const [paused, setPaused] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [garageOpen, setGarageOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [radioVol, setRadioVol] = useState(0.75);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [sliderSteerUi, setSliderSteerUi] = useState(0);
  const steerTrackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const check = () => {
      const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const touchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setIsTouchDevice(coarse || touchCapable || window.innerWidth < 768);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const currentCar = getAutobahnCar(progress.selectedCarId);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const init = loadAutobahnProgress();
    setProgress(init);
    autobahnAudio.setRadioVolume(0.75);

    const engine = new AutobahnSimulationEngine(
      mount,
      {
        carId: init.selectedCarId,
        shiftingMode: init.shiftingMode,
        timeOfDay: init.timeOfDay,
        radioStation: init.radioStation,
        cashEur: init.cashEur,
        trafficDensity: init.trafficDensity,
        graphicsQuality: init.graphicsQuality,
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
    minimapDataRef.current = engine.getMinimapData();

    return () => {
      engine.dispose();
      engineRef.current = null;
      minimapDataRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Crisp rotating heading-up HTML5 <canvas> GPS Vector Minimap (zero React DOM churn!)
  useEffect(() => {
    if (!started) return;
    const canvas = minimapCanvasRef.current;
    const mapData = minimapDataRef.current;
    if (!canvas || !mapData) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 136;
    const half = size / 2;
    const scale = 0.145; // shows wide network ahead & around car
    const px = hud.playerX;
    const pz = hud.playerZ;
    // Rotate world so player forward vector (sin(yaw), cos(yaw)) points straight UP (0, -1)
    const sinH = Math.sin(hud.playerHeadingRad);
    const cosH = Math.cos(hud.playerHeadingRad);

    const project = (wx: number, wz: number): [number, number] => {
      const dx = wx - px;
      const dz = wz - pz;
      // right vector = (-cosH, sinH), forward vector = (sinH, cosH)
      const screenX = half + (-cosH * dx + sinH * dz) * scale;
      const screenY = half - (sinH * dx + cosH * dz) * scale;
      return [screenX, screenY];
    };

    ctx.clearRect(0, 0, size, size);

    // Circular radar mask
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.clip();

    // Base map backdrop
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, size, size);

    // Subtle distance rings
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(half, half, 50, 0, Math.PI * 2);
    ctx.stroke();

    // Draw all interconnected roads (Autobahn blue, City emerald, Landstraße amber)
    for (const r of mapData.roads) {
      if (r.points.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < r.points.length; i++) {
        const [sx, sy] = project(r.points[i].x, r.points[i].z);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      if (r.closed) ctx.closePath();

      // Subtle casing
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = r.kind === 'autobahn' ? 6.5 : 4.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.strokeStyle =
        r.kind === 'autobahn' ? '#3b82f6' : r.kind === 'city' ? '#10b981' : '#f59e0b';
      ctx.lineWidth = r.kind === 'autobahn' ? 3.8 : 2.5;
      ctx.stroke();
    }

    // Gas stations (Tankstelle gold squares)
    for (const gs of mapData.gasStations) {
      const [sx, sy] = project(gs.x, gs.z);
      if (sx < -6 || sx > size + 6 || sy < -6 || sy > size + 6) continue;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 1.2;
      ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7);
      ctx.strokeRect(sx - 3.5, sy - 3.5, 7, 7);
    }

    // Exit nodes (Ausfahrt diamonds)
    for (const ex of mapData.exits) {
      const [sx, sy] = project(ex.x, ex.z);
      if (sx < -6 || sx > size + 6 || sy < -6 || sy > size + 6) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = ex.kind === 'city' ? '#34d399' : '#fbbf24';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.fillRect(-3, -3, 6, 6);
      ctx.strokeRect(-3, -3, 6, 6);
      ctx.restore();
    }

    // Nearby AI traffic & emergency beacons
    for (const t of hud.minimapTraffic) {
      const [sx, sy] = project(t.x, t.z);
      if (sx < -4 || sx > size + 4 || sy < -4 || sy > size + 4) continue;
      if (t.emergency) {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 4.5);
        ctx.lineTo(sx + 4, sy + 3.5);
        ctx.lineTo(sx - 4, sy + 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(226,232,240,0.78)';
        ctx.beginPath();
        ctx.arc(sx, sy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active road incidents (hazard warning triangles; larger for STAU pileups!)
    for (const inc of hud.minimapIncidents) {
      const [sx, sy] = project(inc.x, inc.z);
      if (sx < -8 || sx > size + 8 || sy < -8 || sy > size + 8) continue;
      const isPileup = inc.kind === 'pileup';
      const r = isPileup ? 8 : 6;
      ctx.fillStyle =
        isPileup ? '#dc2626' : inc.kind === 'accident' ? '#ef4444' : inc.kind === 'roadwork' ? '#f59e0b' : '#facc15';
      ctx.strokeStyle = isPileup ? '#fef08a' : '#ffffff';
      ctx.lineWidth = isPileup ? 1.8 : 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.92, sy + r * 0.78);
      ctx.lineTo(sx - r * 0.92, sy + r * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isPileup ? '#ffffff' : '#090d14';
      ctx.font = isPileup ? 'bold 8px sans-serif' : 'bold 7px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', sx, sy + 1);
    }

    // Active live convoys (VIP Escort diamond & Oversize wide-load bar)
    for (const ev of hud.minimapEvents) {
      const [sx, sy] = project(ev.x, ev.z);
      if (sx < -8 || sx > size + 8 || sy < -8 || sy > size + 8) continue;
      if (ev.kind === 'vip-escort') {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#2563eb';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-4.5, -4.5, 9, 9);
        ctx.strokeRect(-4.5, -4.5, 9, 9);
        ctx.restore();
      } else {
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#090d14';
        ctx.lineWidth = 1.4;
        ctx.fillRect(sx - 5.5, sy - 3, 11, 6);
        ctx.strokeRect(sx - 5.5, sy - 3, 11, 6);
      }
    }

    // Active Police targets (Pursuit suspect, Pull-Over stop, Dispatch Call)
    // Targets beyond radar range clamp cleanly onto the rim so distant 1-2 km calls always show direction.
    const clampToRadar = (sx: number, sy: number, pad = 11): { x: number; y: number; clamped: boolean; angle: number } => {
      const dx = sx - half;
      const dy = sy - half;
      const dist = Math.hypot(dx, dy);
      const maxR = half - pad;
      if (dist <= maxR) return { x: sx, y: sy, clamped: false, angle: Math.atan2(dy, dx) };
      const ratio = maxR / Math.max(0.001, dist);
      return { x: half + dx * ratio, y: half + dy * ratio, clamped: true, angle: Math.atan2(dy, dx) };
    };

    if (hud.policeMode) {
      if (hud.policeCall && (hud.policeCall.targetX !== 0 || hud.policeCall.targetZ !== 0)) {
        const [rawX, rawY] = project(hud.policeCall.targetX, hud.policeCall.targetZ);
        const pos = clampToRadar(rawX, rawY, 11);
        if (pos.clamped) {
          ctx.save();
          ctx.translate(pos.x, pos.y);
          ctx.rotate(pos.angle);
          ctx.fillStyle = '#0ea5e9';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(6, 0);
          ctx.lineTo(-4.5, 4.5);
          ctx.lineTo(-2.5, 0);
          ctx.lineTo(-4.5, -4.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#0ea5e9';
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (hud.policePullover) {
        const [rawX, rawY] = project(hud.policePullover.targetX, hud.policePullover.targetZ);
        const pos = clampToRadar(rawX, rawY, 11);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.fillRect(pos.x - 4.5, pos.y - 4.5, 9, 9);
        ctx.strokeRect(pos.x - 4.5, pos.y - 4.5, 9, 9);
      }
      if (hud.policePursuit) {
        const [rawX, rawY] = project(hud.policePursuit.targetX, hud.policePursuit.targetZ);
        const pos = clampToRadar(rawX, rawY, 11);
        if (pos.clamped) {
          ctx.save();
          ctx.translate(pos.x, pos.y);
          ctx.rotate(pos.angle);
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(7, 0);
          ctx.lineTo(-5, 5);
          ctx.lineTo(-2.5, 0);
          ctx.lineTo(-5, -5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          ctx.translate(pos.x, pos.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.fillRect(-5.5, -5.5, 11, 11);
          ctx.strokeRect(-5.5, -5.5, 11, 11);
          ctx.restore();
        }
      }
    }

    // Player heading chevron centered pointing UP
    ctx.fillStyle = hud.policeMode ? '#38bdf8' : '#10b981';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(half, half - 7);
    ctx.lineTo(half + 5.5, half + 5);
    ctx.lineTo(half, half + 2);
    ctx.lineTo(half - 5.5, half + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // Crisp outer compass ring + North indicator
    ctx.strokeStyle = hud.policeMode ? 'rgba(56,189,248,0.6)' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.stroke();

    const nAngle = hud.playerHeadingRad;
    const nx = half + Math.sin(nAngle) * (half - 10);
    const ny = half - Math.cos(nAngle) * (half - 10);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny);
  }, [
    started,
    hud.playerX,
    hud.playerZ,
    hud.playerHeadingRad,
    hud.minimapTraffic,
    hud.minimapIncidents,
    hud.minimapEvents,
    hud.policeMode,
    hud.policeCall,
    hud.policePullover,
    hud.policePursuit,
  ]);

  const handleStart = () => {
    setStarted(true);
    setPaused(false);
    engineRef.current?.startDriving();
    if (startAsPolice) {
      engineRef.current?.togglePoliceMode();
    }
  };

  const handleTogglePause = () => {
    const next = !paused;
    setPaused(next);
    engineRef.current?.setPaused(next);
  };

  const handleToggleFullscreen = () => {
    const el = rootRef.current;
    if (!el) return;
    if (isFullscreen) {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      setIsFullscreen(false);
      return;
    }
    setIsFullscreen(true);
    if (typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen().catch(() => {});
    }
  };

  const cycleRadioStation = () => {
    const curId = progressRef.current.radioStation;
    const idx = AUTOBAHN_RADIO_STATIONS.findIndex((s) => s.id === curId);
    const nextStation = AUTOBAHN_RADIO_STATIONS[(idx + 1) % AUTOBAHN_RADIO_STATIONS.length];
    engineRef.current?.setRadioStation(nextStation.id);
    setProgress(saveAutobahnProgress({ radioStation: nextStation.id }));
  };

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen((prev) => (prev ? false : prev));
      } else {
        setIsFullscreen(true);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyF') handleToggleFullscreen();
      else if (e.code === 'KeyM') cycleRadioStation();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen]);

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

  const handleTrafficDensity = (density: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(density)));
    engineRef.current?.setTrafficDensity(clamped);
    setProgress(saveAutobahnProgress({ trafficDensity: clamped }));
  };

  const handleMobileControlsMode = (mode: AutobahnMobileControlsMode) => {
    setProgress(saveAutobahnProgress({ mobileControls: mode }));
  };

  const handleMobileSteerStyle = (style: AutobahnMobileSteerStyle) => {
    engineRef.current?.setAnalogSteer(null);
    setSliderSteerUi(0);
    setProgress(saveAutobahnProgress({ mobileSteerStyle: style }));
  };

  const handleGraphicsQuality = (quality: AutobahnGraphicsQuality) => {
    engineRef.current?.setGraphicsQuality(quality);
    setProgress(saveAutobahnProgress({ graphicsQuality: quality }));
  };

  const cycleMobileControls = () => {
    const order: AutobahnMobileControlsMode[] = ['auto', 'on', 'off'];
    const idx = order.indexOf(progress.mobileControls);
    handleMobileControlsMode(order[(idx + 1) % order.length]);
  };

  const updateSteerFromClientX = (clientX: number) => {
    const el = steerTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const norm = ((clientX - rect.left) / rect.width) * 2 - 1;
    const clamped = Math.max(-1, Math.min(1, norm));
    const val = Math.abs(clamped) < 0.08 ? 0 : clamped;
    setSliderSteerUi(val);
    engineRef.current?.setAnalogSteer(val);
  };

  const resetSliderSteer = () => {
    setSliderSteerUi(0);
    engineRef.current?.setAnalogSteer(null);
  };

  const showMobileControls =
    progress.mobileControls === 'on' || (progress.mobileControls === 'auto' && isTouchDevice);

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
  const rpmRatio = Math.min(1, Math.max(0, hud.rpm / Math.max(1000, hud.redlineRpm)));
  const shiftLeds = 9;
  const activeLeds = Math.round(rpmRatio * shiftLeds);
  const overSpeed = hud.speedLimitKmh !== null && hud.speedKmh > hud.speedLimitKmh + 8;

  return (
    <div
      ref={rootRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-[100dvh] bg-[#070a0f] text-stone-100 overflow-hidden select-none'
          : 'relative w-full h-[calc(100vh-4rem)] min-h-[540px] bg-[#070a0f] text-stone-100 overflow-hidden select-none'
      }
    >
      {/* Isolated WebGL mount */}
      <div ref={canvasMountRef} className="absolute inset-0" />

      {/* Title Overlay over live animated German highway network */}
      {!started && (
        <div className="absolute inset-0 z-20 flex items-center p-5 md:p-12 pointer-events-auto bg-gradient-to-r from-[#070a0f]/90 via-[#070a0f]/58 to-transparent">
          <div className="max-w-md w-full rounded-2xl bg-[#0e131b]/95 border border-white/12 p-6 shadow-2xl space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-amber-400">
                <span className="px-1.5 py-0.5 rounded bg-[#0b4ea2] text-white font-mono text-[10px]">A8</span>
                <span>München · Augsburg · B500 · Garmisch</span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white">
                Autobahn Sim
              </h1>
              <p className="text-sm text-stone-300 leading-relaxed">
                Explore a 17 km interconnected German road network with real Ausfahrt exits, city boulevards, winding Landstraßen, dynamic traffic, emergency sirens, and loud in-car radio.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="text-stone-400">Garage Cash</div>
                <div className="text-lg font-mono font-bold text-amber-400 mt-0.5 tabular-nums">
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

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-stone-300">Drive Mode</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStartAsPolice(false)}
                  className={`py-2 px-3 rounded-xl text-left border transition cursor-pointer ${
                    !startAsPolice
                      ? 'bg-emerald-600/90 border-emerald-300 text-white'
                      : 'bg-white/5 border-white/12 text-stone-300 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                    <CarFront className="w-3.5 h-3.5 shrink-0" />
                    Civilian Drive
                  </div>
                  <div className="text-[10px] opacity-85 mt-0.5 truncate">Free roam &amp; quests</div>
                </button>
                <button
                  type="button"
                  onClick={() => setStartAsPolice(true)}
                  className={`py-2 px-3 rounded-xl text-left border transition cursor-pointer ${
                    startAsPolice
                      ? 'bg-blue-600 border-sky-300 text-white'
                      : 'bg-blue-950/55 border-sky-400/35 text-sky-200 hover:bg-blue-900/60'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                    <Shield className="w-3.5 h-3.5 shrink-0 text-sky-200" />
                    Polizei Mode
                  </div>
                  <div className="text-[10px] opacity-85 mt-0.5 truncate">Lights · Pull overs · PIT</div>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-stone-300">Transmission</div>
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
                    {m === 'auto' ? 'Automatic + Kickdown' : 'Manual Paddles (E/Q)'}
                  </button>
                ))}
              </div>
            </div>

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

            <div className="space-y-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-300">AI Traffic</span>
                  <span className="font-mono text-amber-400 font-semibold tabular-nums">
                    {getTrafficLabel(progress.trafficDensity)} ({progress.trafficDensity}%)
                  </span>
                </div>
                <input
                  aria-label="AI Traffic Density"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={progress.trafficDensity}
                  onChange={(e) => handleTrafficDensity(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
                <div className="flex items-center gap-1.5">
                  {[
                    { label: 'Empty', val: 0 },
                    { label: 'Normal', val: 50 },
                    { label: 'Dense', val: 85 },
                    { label: 'Rush', val: 100 },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => handleTrafficDensity(p.val)}
                      className={`flex-1 py-1 rounded-lg text-[10px] font-semibold border transition cursor-pointer whitespace-nowrap ${
                        progress.trafficDensity === p.val
                          ? 'bg-emerald-600/85 border-emerald-400 text-white'
                          : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-stone-300 inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                  Graphics
                </span>
                <div className="inline-flex rounded-lg bg-white/5 border border-white/10 p-0.5">
                  {(['auto', 'low', 'medium', 'high'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleGraphicsQuality(q)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize transition cursor-pointer ${
                        progress.graphicsQuality === q
                          ? 'bg-sky-600 text-white'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      {q === 'medium' ? 'Med' : q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-stone-300 inline-flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                  Mobile Controls
                </span>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg bg-white/5 border border-white/10 p-0.5">
                    {(['auto', 'on', 'off'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleMobileControlsMode(m)}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase transition cursor-pointer ${
                          progress.mobileControls === m
                            ? 'bg-emerald-600 text-white'
                            : 'text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex rounded-lg bg-white/5 border border-white/10 p-0.5">
                    {(['slider', 'buttons'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => handleMobileSteerStyle(s)}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold capitalize transition cursor-pointer ${
                          progress.mobileSteerStyle === s
                            ? 'bg-amber-500 text-stone-950'
                            : 'text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        {s === 'buttons' ? 'Btns' : 'Slider'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleStart}
                className={`flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-white font-semibold text-sm transition cursor-pointer whitespace-nowrap ${
                  startAsPolice
                    ? 'bg-blue-600 hover:bg-blue-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {startAsPolice ? (
                  <Shield className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
                {startAsPolice ? 'Start as Polizei' : 'Start Driving'}
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="py-3 px-3.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-stone-200 text-sm font-medium transition cursor-pointer whitespace-nowrap"
                title={isFullscreen ? 'Exit Full Screen (F)' : 'Full Screen (F)'}
                aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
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
              W/S Gas/Brake · A/D Steer · E/Q Shift · U Lights/Polizei · G Pull Over · N Call · M Radio · F Fullscreen
            </p>
          </div>
        </div>
      )}

      {/* Subtle top-edge Polizei strobe strip (zero backdrop-blur, zero PointLights) */}
      {started && hud.policeMode && hud.policeLightsOn && (
        <div className="absolute top-0 inset-x-0 h-1.5 z-10 pointer-events-none flex">
          <div className="flex-1 bg-gradient-to-r from-blue-600/90 via-sky-400/95 to-transparent" />
          <div className="flex-1 bg-gradient-to-l from-red-500/85 via-blue-500/90 to-transparent" />
        </div>
      )}

      {/* Brief impact flash vignette on hard crashes (pure CSS radial gradient, zero backdrop-blur) */}
      {started && hud.crashFlash > 0.02 && (
        <div
          className="absolute inset-0 z-10 pointer-events-none"
          style={{
            background: `radial-gradient(circle at center, transparent 42%, rgba(220, 38, 38, ${(hud.crashFlash * 0.58).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Active Driving HUD (zero backdrop-blur over WebGL!) */}
      {started && (
        <>
          {/* Top-Left: Authentic German Road Shield + Speed Limit Circle + Active Quest + Police Duty */}
          <div className="absolute top-3 left-3 z-10 flex flex-col gap-2 max-w-[300px] pointer-events-auto">
            <div className="flex items-center gap-2 flex-nowrap">
              <div className="rounded-xl bg-[#0b1018]/94 border border-white/16 px-2.5 py-1.5 shadow-lg flex items-center gap-2.5 min-w-0">
                <span
                  className={`px-2 py-1 rounded-md border font-mono text-xs font-extrabold tracking-wide shrink-0 whitespace-nowrap ${getRoadShieldClass(
                    hud.roadKind
                  )}`}
                >
                  {hud.roadRouteBadge}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{hud.regionName}</div>
                  <div className="flex items-center gap-2 text-[11px] text-stone-400 font-mono tabular-nums whitespace-nowrap">
                    <span className="shrink-0">{hud.distanceKm.toFixed(1)} km</span>
                    <span className="truncate font-sans text-stone-300">{hud.regionHint}</span>
                  </div>
                </div>
              </div>

              {/* Authentic German Speed Limit Circle (red ring or slashed unrestricted ∞) */}
              {hud.speedLimitKmh === null ? (
                <div
                  title="Unrestricted Autobahn"
                  className="relative w-12 h-12 rounded-full bg-stone-100 border-2 border-stone-900 shadow-lg flex items-center justify-center shrink-0 overflow-hidden"
                >
                  <div className="absolute w-14 h-0.5 bg-stone-700/75 -rotate-45" />
                  <div className="absolute w-14 h-0.5 bg-stone-700/75 -rotate-45 translate-y-1.5" />
                  <span className="relative text-stone-900 font-mono font-extrabold text-sm leading-none">∞</span>
                </div>
              ) : (
                <div
                  title={`Speed limit ${hud.speedLimitKmh} km/h`}
                  className={`w-12 h-12 rounded-full bg-white border-[5px] shadow-lg flex items-center justify-center shrink-0 font-mono font-extrabold text-sm tabular-nums ${
                    overSpeed ? 'border-rose-600 text-rose-700' : 'border-red-600 text-stone-950'
                  }`}
                >
                  {hud.speedLimitKmh}
                </div>
              )}
            </div>

            {hud.activeQuest && (
              <button
                type="button"
                onClick={() => setQuestsOpen(true)}
                className="text-left rounded-xl bg-[#0b1018]/90 border border-white/14 px-3 py-1.5 hover:border-amber-400/60 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400 truncate">
                    <Flag className="w-3 h-3 shrink-0" />
                    {hud.activeQuest.title}
                  </span>
                  <span className="font-mono font-bold text-emerald-400 shrink-0 tabular-nums">
                    +€{hud.activeQuest.rewardEur}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[10px] text-stone-300 font-mono tabular-nums">
                  <div className="flex-1 h-1 rounded-full bg-white/12 overflow-hidden">
                    <div
                      className="h-full bg-amber-400"
                      style={{
                        width: `${Math.min(100, (hud.activeQuest.progress / Math.max(1, hud.activeQuest.target)) * 100)}%`,
                      }}
                    />
                  </div>
                  <span>
                    {Math.round(hud.activeQuest.progress)}/{hud.activeQuest.target}
                  </span>
                  {hud.activeQuest.timeRemainingSec !== null && (
                    <span className="text-amber-300">{Math.ceil(hud.activeQuest.timeRemainingSec)}s</span>
                  )}
                </div>
              </button>
            )}

            {hud.emergencyAlert?.active && (
              <div className="rounded-xl bg-blue-700/95 border border-sky-300 px-3 py-1.5 flex items-center gap-2 text-xs font-bold text-white shadow-lg">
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

            {hud.escortAlert && (
              <div
                className={`rounded-xl border px-3 py-1.5 flex items-center gap-2 text-xs font-bold text-white shadow-lg ${
                  hud.escortAlert.kind === 'vip-escort'
                    ? 'bg-indigo-900/95 border-amber-300'
                    : 'bg-amber-700/95 border-amber-200'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0 text-amber-300" />
                <div className="min-w-0 leading-tight">
                  <div className="truncate font-mono uppercase tracking-wide text-[11px]">
                    {hud.escortAlert.title} · {hud.escortAlert.distanceM}m
                  </div>
                  <div className="text-[10px] font-medium text-white/90 truncate">
                    {hud.escortAlert.subtitle}
                  </div>
                </div>
              </div>
            )}

            {hud.incidentAlert && (
              <div
                className={`rounded-xl border px-3 py-1.5 flex items-center gap-2 text-xs font-bold text-white shadow-lg ${
                  hud.incidentAlert.kind === 'pileup'
                    ? 'bg-red-900/95 border-amber-300'
                    : hud.incidentAlert.kind === 'accident'
                      ? 'bg-red-700/95 border-red-300'
                      : hud.incidentAlert.kind === 'roadwork'
                        ? 'bg-amber-600/95 border-amber-200'
                        : 'bg-yellow-600/95 border-yellow-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 text-white" />
                <div className="min-w-0 leading-tight">
                  <div className="truncate font-mono uppercase tracking-wide text-[11px]">
                    {hud.incidentAlert.title} · {hud.incidentAlert.distanceM}m
                  </div>
                  <div className="text-[10px] font-medium text-white/90 truncate">
                    {hud.incidentAlert.laneLabel}
                  </div>
                </div>
              </div>
            )}

            {hud.nearestTrapM !== null && (
              <div className="rounded-lg bg-rose-700/95 border border-rose-300/70 px-2.5 py-1 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 self-start font-mono tabular-nums">
                <Gauge className="w-3.5 h-3.5" />
                Blitzer · {hud.nearestTrapM}m
              </div>
            )}

            {/* Police Mode Duty Control Strip & Active Cards */}
            {hud.policeMode && (
              <div className="rounded-xl bg-[#081529]/95 border border-sky-400/50 p-2 shadow-xl space-y-2">
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-sky-300 font-bold">
                  <span className="inline-flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-sky-400" />
                    Polizei Duty
                  </span>
                  <span className="text-stone-300 tabular-nums">
                    {hud.policeStats.stops}S · {hud.policeStats.arrests}A · {hud.policeStats.calls}C
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.togglePoliceLights()}
                    className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-bold border cursor-pointer whitespace-nowrap ${
                      hud.policeLightsOn
                        ? 'bg-blue-600 border-sky-300 text-white'
                        : 'bg-white/6 border-white/15 text-stone-300'
                    }`}
                    title="Toggle Blue Lights (U)"
                  >
                    Lights
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.togglePoliceSiren()}
                    className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-bold border cursor-pointer whitespace-nowrap ${
                      hud.policeSirenOn
                        ? 'bg-sky-600 border-sky-200 text-white'
                        : 'bg-white/6 border-white/15 text-stone-300'
                    }`}
                  >
                    Siren
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerPullOver()}
                    className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-bold border cursor-pointer whitespace-nowrap ${
                      hud.policePullover
                        ? 'bg-amber-500 border-amber-200 text-stone-950'
                        : hud.canPullOver
                          ? 'bg-emerald-600 border-emerald-300 text-white'
                          : 'bg-white/6 border-white/12 text-stone-400'
                    }`}
                    title="Pull Over vehicle ahead (G)"
                  >
                    {hud.policePullover ? 'Release' : 'Pull Over'}
                  </button>
                </div>

                {hud.policePullover && (
                  <div className="rounded-lg bg-sky-950/90 border border-sky-400/40 p-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-white">
                      <span>{hud.policePullover.reason}</span>
                      <span className="font-mono text-emerald-300 tabular-nums">+€{hud.policePullover.rewardEur}</span>
                    </div>
                    <div className="text-[10px] text-sky-200 font-mono tabular-nums">
                      {hud.policePullover.phase === 'stopped'
                        ? 'Stopped — hold beside/behind to ticket!'
                        : `Pulling right · ${formatDistM(hud.policePullover.distanceM)}`}
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-sky-400" style={{ width: `${hud.policePullover.progressPct}%` }} />
                    </div>
                  </div>
                )}

                {hud.policePursuit && (
                  <div className="rounded-lg bg-red-950/94 border border-red-400/65 p-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-white">
                      <span className="truncate">{hud.policePursuit.suspectName}</span>
                      <span className="font-mono text-amber-300 tabular-nums shrink-0">+€{hud.policePursuit.rewardEur}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-red-100 font-mono tabular-nums">
                      <span>{hud.policePursuit.speedKmh} km/h</span>
                      <span>
                        {formatDistM(hud.policePursuit.distanceM)} · PIT: {hud.policePursuit.pitHits}
                      </span>
                    </div>
                    {!hud.policePursuit.disabled ? (
                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-[9px] font-mono text-amber-200">
                          <span>PIT rear quarter to disable</span>
                          <span>{Math.round(hud.policePursuit.integrityPct)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-100 ${
                              hud.policePursuit.integrityPct < 35 ? 'bg-red-500' : 'bg-amber-400'
                            }`}
                            style={{ width: `${Math.max(0, Math.min(100, hud.policePursuit.integrityPct))}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-[9px] font-mono text-emerald-300 font-bold">
                          <span>Disabled — hold close to arrest!</span>
                          <span>{Math.round(hud.policePursuit.arrestPct)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 transition-all duration-100"
                            style={{ width: `${Math.max(0, Math.min(100, hud.policePursuit.arrestPct))}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {hud.policeCall && !hud.policePursuit && (
                  <div className="rounded-lg bg-blue-950/94 border border-sky-400/55 p-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5 text-[10px]">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="px-1 py-0.5 rounded bg-sky-500/25 border border-sky-300/40 font-mono text-[9px] font-bold text-sky-200 shrink-0">
                          {hud.policeCall.roadBadge}
                        </span>
                        <span className="font-mono text-[9px] font-bold text-amber-300 truncate">
                          {hud.policeCall.codeLabel}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-emerald-300 shrink-0 tabular-nums">
                        +€{hud.policeCall.rewardEur}
                      </span>
                    </div>
                    <div className="text-[10px] font-bold text-white leading-tight truncate">
                      {hud.policeCall.title}
                    </div>
                    <div className="text-[10px] text-sky-200 leading-snug font-mono tabular-nums">
                      {formatDistM(hud.policeCall.distanceM)} · ETA ~{hud.policeCall.etaSec}s
                    </div>
                    <div className="text-[10px] text-stone-300 leading-snug">
                      {hud.policeCall.subtitle}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!hud.policeCall.accepted && (
                        <button
                          type="button"
                          onClick={() => engineRef.current?.acceptPoliceCall()}
                          className="flex-1 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] cursor-pointer whitespace-nowrap"
                        >
                          Respond
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => engineRef.current?.cancelPoliceCall()}
                        className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-stone-200 font-semibold text-[10px] cursor-pointer whitespace-nowrap"
                      >
                        {hud.policeCall.accepted ? 'Cancel' : 'Ignore'}
                      </button>
                    </div>
                  </div>
                )}

                {!hud.policeCall && !hud.policePursuit && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.requestPoliceCall()}
                    className="w-full py-1 px-2 rounded-lg bg-blue-900/75 hover:bg-blue-800/85 border border-sky-400/40 text-sky-200 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    title="Request Dispatch Call (N)"
                  >
                    Request Call (N)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Top-Center: Contextual Ausfahrt Exit Banner + Transient Toast */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1.5 pointer-events-none">
            {hud.exitPrompt && (
              <div
                className={`pointer-events-auto rounded-xl border-2 px-3.5 py-2 shadow-xl flex items-center gap-3 ${
                  hud.exitPrompt.armed
                    ? 'bg-[#0b4ea2] border-amber-300 text-white'
                    : 'bg-[#0b1018]/94 border-white/35 text-stone-100'
                }`}
              >
                <div className="flex items-center gap-2">
                  <ArrowUpRight className="w-5 h-5 text-amber-300 shrink-0" />
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-extrabold ${getRoadShieldClass(
                          hud.exitPrompt.roadKind
                        )}`}
                      >
                        {hud.exitPrompt.routeBadge}
                      </span>
                      <span>Ausfahrt {hud.exitPrompt.label}</span>
                    </div>
                    <div className="text-[10px] text-stone-300 font-mono tabular-nums">
                      {hud.exitPrompt.distanceM}m · {hud.exitPrompt.armed ? 'Right lane ready' : 'Move right or press Enter'}
                    </div>
                  </div>
                </div>
                {hud.exitPrompt.distanceM <= 180 && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.takePendingExit()}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold text-[11px] cursor-pointer whitespace-nowrap"
                  >
                    Take Exit
                  </button>
                )}
              </div>
            )}

            {hud.noticeText && (
              <div
                className={`rounded-xl px-4 py-1.5 text-xs font-bold border shadow-lg whitespace-nowrap ${
                  hud.noticeTone === 'cash'
                    ? 'bg-emerald-700/95 border-emerald-300 text-white'
                    : hud.noticeTone === 'warning'
                      ? 'bg-rose-700/95 border-rose-300 text-white'
                      : hud.noticeTone === 'emergency'
                        ? 'bg-blue-700/95 border-sky-300 text-white'
                        : 'bg-[#0b1018]/94 border-white/20 text-stone-100'
                }`}
              >
                {hud.noticeText}
              </div>
            )}
          </div>

          {/* Top-Right: Cash, Actions & Rotating Vector GPS Minimap */}
          <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2 pointer-events-auto">
            <div className="flex items-center gap-1.5">
              <div className="rounded-xl bg-[#0b1018]/94 border border-white/15 px-3 py-1.5 font-mono text-sm font-bold text-amber-400 tabular-nums">
                €{Math.round(progress.cashEur).toLocaleString()}
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.togglePoliceMode()}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  hud.policeMode
                    ? 'bg-blue-600 border-sky-300 text-white shadow-md'
                    : 'bg-blue-950/90 hover:bg-blue-900/90 border-sky-400/50 text-sky-200'
                }`}
                title="Toggle Polizei Mode (U)"
              >
                <Shield className="w-3.5 h-3.5" />
                {hud.policeMode ? 'On Duty' : 'Polizei Mode'}
              </button>
              <button
                type="button"
                onClick={() => setGarageOpen(true)}
                className="rounded-xl bg-[#0b1018]/94 hover:bg-[#192230] border border-white/15 px-3 py-1.5 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <CarFront className="w-3.5 h-3.5 text-emerald-400" />
                Garage
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="rounded-xl bg-[#0b1018]/94 hover:bg-[#192230] border border-white/15 p-1.5 text-stone-200 cursor-pointer"
                title={isFullscreen ? 'Exit Full Screen (F)' : 'Full Screen (F)'}
                aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onBackToHub}
                className="rounded-xl bg-[#0b1018]/94 hover:bg-[#192230] border border-white/15 p-1.5 text-stone-200 cursor-pointer"
                title="Exit to Hub"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="relative w-[136px] h-[136px] rounded-full shadow-2xl">
              <canvas
                ref={minimapCanvasRef}
                width={136}
                height={136}
                className="w-[136px] h-[136px] rounded-full block"
              />
              {hud.nearGasStation && (
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[9px] font-bold text-stone-950 bg-amber-400 px-1.5 py-0.5 rounded font-mono">
                  TANK
                </div>
              )}
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-[#0b1018]/92 border border-white/15 rounded-full px-2 py-0.5 text-[8px] font-mono text-stone-300 whitespace-nowrap">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500" />A8
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />City
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400" />B
              </div>
            </div>
          </div>

          {/* Mobile Touch Controls */}
          {showMobileControls && !paused && (
            <div className="absolute bottom-24 inset-x-3 z-10 flex items-end justify-between gap-3 pointer-events-none select-none touch-none">
              <div className="flex flex-col gap-2 pointer-events-auto touch-none">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleTurnSignal(-1)}
                    aria-label="Left Blinker"
                    className={`w-10 h-9 rounded-xl border text-xs font-bold touch-none cursor-pointer ${
                      hud.turnSignal === -1
                        ? 'bg-emerald-600 border-emerald-300 text-white'
                        : 'bg-[#0b1018]/92 border-white/20 text-stone-200'
                    }`}
                  >
                    ◀•
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleTurnSignal(1)}
                    aria-label="Right Blinker"
                    className={`w-10 h-9 rounded-xl border text-xs font-bold touch-none cursor-pointer ${
                      hud.turnSignal === 1
                        ? 'bg-emerald-600 border-emerald-300 text-white'
                        : 'bg-[#0b1018]/92 border-white/20 text-stone-200'
                    }`}
                  >
                    •▶
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.honkHorn()}
                    aria-label="Horn"
                    className="h-9 px-2.5 rounded-xl bg-amber-500/25 border border-amber-400/60 text-amber-200 text-[11px] font-bold active:bg-amber-500/45 touch-none cursor-pointer"
                  >
                    HORN
                  </button>
                </div>

                {progress.mobileSteerStyle === 'slider' ? (
                  <div
                    ref={steerTrackRef}
                    role="slider"
                    aria-label="Analog Steering Slider"
                    aria-valuemin={-100}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(sliderSteerUi * 100)}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      updateSteerFromClientX(e.clientX);
                    }}
                    onPointerMove={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        updateSteerFromClientX(e.clientX);
                      }
                    }}
                    onPointerUp={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      resetSliderSteer();
                    }}
                    onPointerCancel={resetSliderSteer}
                    className="relative w-44 sm:w-52 h-16 rounded-2xl bg-[#0b1018]/92 border-2 border-white/25 touch-none cursor-pointer shadow-lg flex items-center justify-between px-3"
                  >
                    <span className="text-sm font-bold text-stone-500 pointer-events-none">◀</span>
                    <div className="absolute left-1/2 top-3 bottom-3 w-0.5 -translate-x-1/2 bg-white/15 pointer-events-none" />
                    <div
                      className="absolute top-2 bottom-2 w-12 rounded-xl bg-emerald-500/90 border-2 border-emerald-200 shadow-md pointer-events-none flex items-center justify-center text-white font-bold text-xs"
                      style={{
                        left: `calc(50% + ${sliderSteerUi * 36}% - 1.5rem)`,
                      }}
                    >
                      ││
                    </div>
                    <span className="text-sm font-bold text-stone-500 pointer-events-none">▶</span>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      aria-label="Steer Left"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        engineRef.current?.setTouchControl('left', true);
                      }}
                      onPointerUp={(e) => {
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                        engineRef.current?.setTouchControl('left', false);
                      }}
                      onPointerCancel={() => engineRef.current?.setTouchControl('left', false)}
                      className="w-18 h-16 rounded-2xl bg-[#0b1018]/92 border-2 border-white/25 text-white font-bold text-2xl active:bg-emerald-600/80 touch-none cursor-pointer shadow-lg"
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      aria-label="Steer Right"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        engineRef.current?.setTouchControl('right', true);
                      }}
                      onPointerUp={(e) => {
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                        engineRef.current?.setTouchControl('right', false);
                      }}
                      onPointerCancel={() => engineRef.current?.setTouchControl('right', false)}
                      className="w-18 h-16 rounded-2xl bg-[#0b1018]/92 border-2 border-white/25 text-white font-bold text-2xl active:bg-emerald-600/80 touch-none cursor-pointer shadow-lg"
                    >
                      ▶
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-col items-end gap-2 pointer-events-auto touch-none">
                {hud.policeMode && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => engineRef.current?.togglePoliceLights()}
                      className={`h-8 px-2.5 rounded-xl border text-[10px] font-bold touch-none cursor-pointer ${
                        hud.policeLightsOn
                          ? 'bg-blue-600 border-sky-300 text-white'
                          : 'bg-[#0b1018]/92 border-white/20 text-sky-200'
                      }`}
                    >
                      LGT
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.togglePoliceSiren()}
                      className={`h-8 px-2.5 rounded-xl border text-[10px] font-bold touch-none cursor-pointer ${
                        hud.policeSirenOn
                          ? 'bg-sky-600 border-sky-200 text-white'
                          : 'bg-[#0b1018]/92 border-white/20 text-sky-200'
                      }`}
                    >
                      SRN
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.triggerPullOver()}
                      className={`h-8 px-2.5 rounded-xl border text-[10px] font-bold touch-none cursor-pointer ${
                        hud.policePullover
                          ? 'bg-amber-500 border-amber-200 text-stone-950'
                          : hud.canPullOver
                            ? 'bg-emerald-600 border-emerald-300 text-white'
                            : 'bg-[#0b1018]/92 border-white/20 text-stone-300'
                      }`}
                    >
                      {hud.policePullover ? 'REL' : 'STOP'}
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleHeadlights()}
                    aria-label="Toggle Headlights"
                    className={`w-10 h-9 rounded-xl border flex items-center justify-center touch-none cursor-pointer ${
                      hud.headlights
                        ? 'bg-sky-500/30 border-sky-300 text-sky-200'
                        : 'bg-[#0b1018]/92 border-white/20 text-stone-300'
                    }`}
                  >
                    <Lightbulb className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.shiftDown()}
                    aria-label="Shift Down"
                    className="h-9 px-3 rounded-xl bg-[#0b1018]/92 border border-white/25 text-white text-xs font-bold active:bg-white/25 touch-none cursor-pointer"
                  >
                    G−
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.shiftUp()}
                    aria-label="Shift Up"
                    className="h-9 px-3 rounded-xl bg-[#0b1018]/92 border border-white/25 text-amber-300 text-xs font-bold active:bg-amber-500/35 touch-none cursor-pointer"
                  >
                    G+
                  </button>
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    aria-label="Brake"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      engineRef.current?.setTouchControl('brake', true);
                    }}
                    onPointerUp={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      engineRef.current?.setTouchControl('brake', false);
                    }}
                    onPointerCancel={() => engineRef.current?.setTouchControl('brake', false)}
                    className="w-16 h-16 rounded-2xl bg-rose-700/92 border-2 border-rose-300/60 text-white font-bold text-xs tracking-wide active:bg-rose-500 touch-none cursor-pointer shadow-lg"
                  >
                    BRK
                  </button>
                  <button
                    type="button"
                    aria-label="Gas"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      engineRef.current?.setTouchControl('gas', true);
                    }}
                    onPointerUp={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      engineRef.current?.setTouchControl('gas', false);
                    }}
                    onPointerCancel={() => engineRef.current?.setTouchControl('gas', false)}
                    className="w-20 h-20 rounded-2xl bg-emerald-600/94 border-2 border-emerald-300/65 text-white font-bold text-sm tracking-wide active:bg-emerald-400 touch-none cursor-pointer shadow-lg"
                  >
                    GAS
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bottom-Center Automotive Cluster Dock */}
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 max-w-[96vw] pointer-events-auto">
            <div className="rounded-2xl bg-[#0a0e14]/95 border border-white/15 shadow-2xl overflow-hidden">
              {/* Top Shift-Light LED Strip */}
              <div className="flex items-center justify-center gap-1 pt-1.5 px-3">
                {Array.from({ length: shiftLeds }).map((_, i) => {
                  const lit = i < activeLeds;
                  const color =
                    i >= 7 ? 'bg-rose-500' : i >= 5 ? 'bg-amber-400' : 'bg-emerald-400';
                  return (
                    <div
                      key={i}
                      className={`h-1.5 flex-1 rounded-full transition-colors duration-75 ${
                        lit ? color : 'bg-white/10'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-3 px-3.5 py-1.5">
                {/* Speed */}
                <div className="flex items-baseline gap-1 font-mono tabular-nums min-w-[74px]">
                  <span
                    className={`text-2xl font-extrabold leading-none ${
                      overSpeed ? 'text-rose-400' : 'text-white'
                    }`}
                  >
                    {hud.speedKmh}
                  </span>
                  <span className="text-[10px] text-stone-400 font-semibold">km/h</span>
                </div>

                {/* RPM readout */}
                <div className="hidden sm:flex flex-col text-[10px] font-mono tabular-nums leading-tight min-w-[54px]">
                  <span className={rpmRatio > 0.86 ? 'text-rose-400 font-bold' : 'text-stone-200 font-semibold'}>
                    {(hud.rpm / 1000).toFixed(1)}k
                  </span>
                  <span className="text-stone-500">RPM</span>
                </div>

                {/* Gear + paddles + shift hint */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.shiftDown()}
                    className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                    title="Shift Down (Q)"
                  >
                    −
                  </button>
                  <div
                    className={`min-w-[30px] h-7 px-1.5 rounded-lg flex items-center justify-center font-mono text-sm font-extrabold ${
                      hud.shiftHint === 'up'
                        ? 'bg-rose-600 text-white'
                        : hud.shiftHint === 'down'
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-emerald-600/90 text-white'
                    }`}
                  >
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
                  {hud.shiftHint && (
                    <span
                      className={`text-[10px] font-mono font-extrabold whitespace-nowrap ${
                        hud.shiftHint === 'up' ? 'text-rose-400' : 'text-amber-300'
                      }`}
                    >
                      {hud.shiftHint === 'up' ? 'SHIFT ▲' : 'DOWN ▼'}
                    </span>
                  )}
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

                {/* Fuel bar */}
                <div className="flex items-center gap-1.5 text-[11px] text-stone-300 font-mono tabular-nums">
                  <Fuel className={`w-3.5 h-3.5 ${hud.fuelPct < 20 ? 'text-rose-400' : 'text-emerald-400'}`} />
                  <div className="w-10 h-1.5 rounded-full bg-white/10 overflow-hidden hidden sm:block">
                    <div
                      className={`h-full ${hud.fuelPct < 20 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                      style={{ width: `${hud.fuelPct}%` }}
                    />
                  </div>
                  <span>{hud.fuelPct}%</span>
                </div>

                {/* Vehicle Integrity & One-Click Repair when damaged */}
                {hud.vehicleHealthPct < 100 && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.repairVehicle()}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold tabular-nums cursor-pointer whitespace-nowrap ${
                      hud.vehicleHealthPct < 30
                        ? 'bg-rose-600/90 border-rose-300 text-white'
                        : hud.vehicleHealthPct < 65
                          ? 'bg-amber-500/25 border-amber-400/70 text-amber-200'
                          : 'bg-white/8 border-white/15 text-stone-200'
                    }`}
                    title="Click for ADAC Roadside Repair"
                  >
                    <Wrench className="w-3 h-3 shrink-0" />
                    <span>{hud.vehicleHealthPct}%</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setDockOpen((v) => !v)}
                  className="ml-0.5 p-1 rounded-lg bg-white/8 hover:bg-white/16 text-stone-200 cursor-pointer"
                  title={dockOpen ? 'Collapse Controls' : 'Expand Controls'}
                >
                  {dockOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </button>
              </div>

              {dockOpen && (
                <div className="border-t border-white/10 px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
                  {/* Prominent Radio Deck */}
                  <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-400/35 rounded-xl px-2.5 py-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleRadioStation(progress.radioStation === 'off' ? 'berlin-house' : 'off')
                      }
                      className="text-amber-400 hover:text-amber-300 cursor-pointer"
                      title={progress.radioStation === 'off' ? 'Turn Radio On' : 'Turn Radio Off'}
                    >
                      <Radio className="w-4 h-4" />
                    </button>
                    <select
                      aria-label="Radio Station"
                      value={progress.radioStation}
                      onChange={(e) => handleRadioStation(e.target.value as AutobahnRadioStationId)}
                      className="bg-transparent text-stone-100 text-[11px] font-semibold outline-none cursor-pointer"
                    >
                      {AUTOBAHN_RADIO_STATIONS.map((s) => (
                        <option key={s.id} value={s.id} className="bg-[#0e131b] text-white">
                          {s.name} ({s.freq})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={cycleRadioStation}
                      className="text-amber-300 hover:text-white cursor-pointer"
                      title="Next Station (M)"
                      aria-label="Next Radio Station"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                    <input
                      aria-label="Radio Volume"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={radioVol}
                      onChange={(e) => handleRadioVol(Number(e.target.value))}
                      className="w-20 accent-amber-400 cursor-pointer"
                    />
                    <span className="font-mono text-[10px] text-amber-300 tabular-nums w-7 text-right">
                      {Math.round(radioVol * 100)}%
                    </span>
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
                        <option key={t.id} value={t.id} className="bg-[#0e131b] text-white">
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* AI Traffic */}
                  <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl px-2 py-1">
                    <CarFront className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-[11px] font-semibold text-stone-300 whitespace-nowrap font-mono tabular-nums">
                      {progress.trafficDensity}%
                    </span>
                    <input
                      aria-label="AI Traffic Density"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={progress.trafficDensity}
                      onChange={(e) => handleTrafficDensity(Number(e.target.value))}
                      className="w-16 accent-emerald-400 cursor-pointer"
                    />
                  </div>

                  {/* Graphics */}
                  <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-xl px-2 py-1">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <select
                      aria-label="Graphics Quality"
                      value={progress.graphicsQuality}
                      onChange={(e) => handleGraphicsQuality(e.target.value as AutobahnGraphicsQuality)}
                      className="bg-transparent text-stone-100 text-[11px] font-semibold outline-none cursor-pointer"
                    >
                      <option value="auto" className="bg-[#0e131b] text-white">Auto</option>
                      <option value="low" className="bg-[#0e131b] text-white">Low</option>
                      <option value="medium" className="bg-[#0e131b] text-white">Med</option>
                      <option value="high" className="bg-[#0e131b] text-white">High</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={cycleMobileControls}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                      showMobileControls
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-white/5 border-white/10 text-stone-300'
                    }`}
                    title="Cycle Mobile Touch Controls (Auto / On / Off)"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    {progress.mobileControls.toUpperCase()}
                  </button>

                  {showMobileControls && (
                    <button
                      type="button"
                      onClick={() =>
                        handleMobileSteerStyle(progress.mobileSteerStyle === 'slider' ? 'buttons' : 'slider')
                      }
                      className="px-2 py-1 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {progress.mobileSteerStyle === 'slider' ? 'Slider' : 'Btns'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleHeadlights()}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                      hud.headlights
                        ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                        : 'bg-white/5 border-white/10 text-stone-300'
                    }`}
                    title="Toggle Headlights (L)"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuestsOpen(true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-[11px] font-semibold text-stone-200 cursor-pointer whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5 text-amber-400" />
                    Quests
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleSfx}
                    className="p-1.5 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-stone-200 cursor-pointer"
                    title="Mute/Unmute Engine & SFX (Radio stays separate)"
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

                  <button
                    type="button"
                    onClick={handleToggleFullscreen}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/8 hover:bg-white/16 border border-white/12 text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap"
                    title={isFullscreen ? 'Exit Full Screen (F)' : 'Full Screen (F)'}
                    aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Paused Overlay */}
          {paused && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55">
              <div className="rounded-2xl bg-[#0e131b] border border-white/15 p-6 w-80 text-center space-y-4 shadow-2xl">
                <div className="text-lg font-bold text-white">Paused</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-white/5 p-2.5">
                    <div className="text-stone-400">Best Speed</div>
                    <div className="font-mono font-bold text-emerald-400 tabular-nums">{progress.bestSpeedKmh} km/h</div>
                  </div>
                  <div className="rounded-xl bg-white/5 p-2.5">
                    <div className="text-stone-400">Quests Done</div>
                    <div className="font-mono font-bold text-amber-400 tabular-nums">{progress.questsCompleted}</div>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm cursor-pointer whitespace-nowrap"
                  >
                    Resume Driving
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaused(false);
                      setGarageOpen(true);
                    }}
                    className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/16 text-white font-semibold text-sm cursor-pointer whitespace-nowrap"
                  >
                    Open Garage
                  </button>
                  <button
                    type="button"
                    onClick={onBackToHub}
                    className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 text-stone-300 font-medium text-sm cursor-pointer whitespace-nowrap"
                  >
                    Back to Hub
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Garage Modal with custom SVG car silhouettes & stat bars */}
      {garageOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/74">
          <div className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl bg-[#0e131b] border border-white/15 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <CarFront className="w-5 h-5 text-emerald-400" />
                  German Dealership &amp; Garage
                </h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  Spend Euros earned from quests, Blitzer traps &amp; Rettungsgasse yields.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-base font-bold text-amber-400 tabular-nums">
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
                const hpPct = Math.min(100, Math.round((car.horsepower / 750) * 100));
                const spdPct = Math.min(100, Math.round((car.topSpeedKmh / 410) * 100));
                const hndPct = Math.min(100, Math.round((car.handling / 1.45) * 100));
                return (
                  <div
                    key={car.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      equipped
                        ? 'bg-emerald-950/45 border-emerald-500/70'
                        : 'bg-white/4 border-white/10'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="rounded-lg bg-black/35 border border-white/8 px-3 py-1.5">
                        <CarSilhouetteSvg car={car} />
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-white">{car.name}</div>
                          <div className="text-[11px] text-stone-400">
                            {car.classLabel} · {car.gears}-Speed · {(car.redlineRpm / 1000).toFixed(1)}k RPM
                          </div>
                        </div>
                        <span
                          className="w-5 h-5 rounded-full border-2 border-white/35 shrink-0 mt-0.5"
                          style={{ backgroundColor: car.paintHex }}
                        />
                      </div>
                      <p className="text-xs text-stone-300 leading-relaxed">{car.description}</p>
                      <div className="space-y-1.5 text-[10px] font-mono tabular-nums">
                        <div className="flex items-center gap-2">
                          <span className="w-10 text-stone-400">HP</span>
                          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-emerald-400" style={{ width: `${hpPct}%` }} />
                          </div>
                          <span className="w-10 text-right text-white font-bold">{car.horsepower}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-10 text-stone-400">MAX</span>
                          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-amber-400" style={{ width: `${spdPct}%` }} />
                          </div>
                          <span className="w-10 text-right text-white font-bold">{car.topSpeedKmh}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-10 text-stone-400">GRIP</span>
                          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-sky-400" style={{ width: `${hndPct}%` }} />
                          </div>
                          <span className="w-10 text-right text-white font-bold">{Math.round(car.handling * 100)}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!owned && !canAfford}
                      onClick={() => handleBuyOrEquipCar(car.id)}
                      className={`w-full py-2 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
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
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/74">
          <div className="w-full max-w-md rounded-2xl bg-[#0e131b] border border-white/15 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Flag className="w-4 h-4 text-amber-400" />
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
                      <span className="font-mono text-xs font-bold text-emerald-400 tabular-nums">
                        +€{q.rewardEur.toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-stone-300 mt-1">{q.description}</p>
                    <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-stone-400 font-mono tabular-nums">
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
