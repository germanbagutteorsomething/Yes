import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plane,
  Rocket,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import type { DinoRunnerSkinId } from '../types/dinorunner';
import { recordDailyProgress } from '../utils/arcadeProgress';
import { dinoRunnerAudio } from '../utils/dinoRunnerAudio';
import {
  loadDinoRunnerProgress,
  recordDinoRunnerRun,
  saveDinoRunnerSkin,
} from '../utils/storage';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

interface SkinConfig {
  id: DinoRunnerSkinId;
  name: string;
  shortDesc: string;
  explosion: boolean;
}

const SKINS: SkinConfig[] = [
  { id: 'dino', name: 'T-Rex', shortDesc: 'Kakteen & Flugsaurier', explosion: false },
  { id: 'plane', name: 'Flieger', shortDesc: 'Türme, Ballons & Boom!', explosion: true },
  { id: 'rocket', name: 'Rakete', shortDesc: 'Kristalle, Asteroiden & Boom!', explosion: true },
];

const LOGICAL_W = 900;
const LOGICAL_H = 300;
const GROUND_Y = 248;
const DINO_X = 78;

// Pixel-art scale (each bitmap pixel = 3 logical pixels)
const PX = 3;

const GRAVITY = 2150;
const FAST_DROP_GRAVITY = 5200;
const JUMP_VY = -720;
const BASE_SPEED = 390;
const MAX_SPEED = 880;
const SPEED_ACCEL = 11; // px/s gained per second

// Compact pixel-art sprites (# = filled pixel, . = transparent)
const DINO_STAND = [
  '..........########',
  '.........##.#.####',
  '.........#########',
  '.........#########',
  '.........#####....',
  '.........########.',
  '........#####.....',
  '....#.#######.....',
  '#..#########......',
  '##.##########.....',
  '###.########.#....',
  '###########.......',
  '.#########........',
  '..#######.........',
  '...##..##.........',
  '...##..#..........',
  '...#...#..........',
  '...##..##.........',
];

const DINO_RUN_1 = [
  '..........########',
  '.........##.#.####',
  '.........#########',
  '.........#########',
  '.........#####....',
  '.........########.',
  '........#####.....',
  '....#.#######.....',
  '#..#########......',
  '##.##########.....',
  '###.########.#....',
  '###########.......',
  '.#########........',
  '..#######.........',
  '...##..##.........',
  '...##...#.........',
  '...##...##........',
  '....##............',
];

const DINO_RUN_2 = [
  '..........########',
  '.........##.#.####',
  '.........#########',
  '.........#########',
  '.........#####....',
  '.........########.',
  '........#####.....',
  '....#.#######.....',
  '#..#########......',
  '##.##########.....',
  '###.########.#....',
  '###########.......',
  '.#########........',
  '..#######.........',
  '...##..##.........',
  '....#..##.........',
  '....##.##.........',
  '.......##.........',
];

const DINO_DEAD = [
  '..........########',
  '.........#.X#.####',
  '.........#X#X#####',
  '.........#########',
  '.........#####....',
  '.........########.',
  '........#####.....',
  '....#.#######.....',
  '#..#########......',
  '##.##########.....',
  '###.########.#....',
  '###########.......',
  '.#########........',
  '..#######.........',
  '...##..##.........',
  '...##..##.........',
  '...#...#..........',
  '...##..##.........',
];

const DINO_DUCK_1 = [
  '................########',
  '...............##.#.####',
  '#..##.##################',
  '##.#####################',
  '.##################.....',
  '..################.#....',
  '...#############........',
  '....#####..#####........',
  '.....##......##.........',
  '.....##......###........',
  '......##................',
];

const DINO_DUCK_2 = [
  '................########',
  '...............##.#.####',
  '#..##.##################',
  '##.#####################',
  '.##################.....',
  '..################.#....',
  '...#############........',
  '....#####..#####........',
  '......#.....##..........',
  '......##....##..........',
  '............###.........',
];

const BIRD_1 = [
  '.....#...........',
  '....###..........',
  '...#####.........',
  '..##.#.####......',
  '##########.###...',
  '..###############',
  '....###########..',
  '......#####......',
  '.......###.......',
];

const BIRD_2 = [
  '.......###.......',
  '......#####......',
  '..##.#.####......',
  '##########.###...',
  '..###############',
  '....###########..',
  '....####.........',
  '...###...........',
  '..##.............',
];

type ObstacleKind = 'cactus-sm' | 'cactus-lg' | 'bird';

interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  count: number;
  wingOffset: number;
}

interface Cloud {
  x: number;
  y: number;
  scale: number;
}

interface GroundBump {
  x: number;
  w: number;
  yOff: number;
}

interface Star {
  x: number;
  y: number;
  size: number;
  twinkle: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'smoke' | 'debris' | 'trail';
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
}

function drawBitmap(
  ctx: CanvasRenderingContext2D,
  sprite: string[],
  x: number,
  y: number,
  color: string,
  eyeColor?: string,
  px: number = PX
) {
  for (let row = 0; row < sprite.length; row++) {
    const line = sprite[row];
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      if (ch === '#') {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x + col * px), Math.round(y + row * px), px, px);
      } else if (ch === 'X' && eyeColor) {
        ctx.fillStyle = eyeColor;
        ctx.fillRect(Math.round(x + col * px), Math.round(y + row * px), px, px);
      }
    }
  }
}

function drawCactus(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  color: string,
  highlight: string
) {
  const isLarge = obs.kind === 'cactus-lg';
  const unitW = isLarge ? 26 : 18;
  const gap = 4;

  for (let i = 0; i < obs.count; i++) {
    const cx = Math.round(obs.x + i * (unitW + gap));
    const h = isLarge ? (i % 2 === 0 ? obs.h : Math.round(obs.h * 0.86)) : obs.h - (i % 2) * 6;
    const topY = GROUND_Y - h;
    const stemW = isLarge ? 10 : 8;
    const stemX = Math.round(cx + (unitW - stemW) / 2);

    ctx.fillStyle = color;
    ctx.fillRect(stemX, topY + 2, stemW, h - 2);
    ctx.fillRect(stemX + 2, topY, stemW - 4, 2);

    const lArmY = topY + Math.round(h * 0.34);
    const armH = isLarge ? 16 : 11;
    ctx.fillRect(cx, lArmY, stemX - cx, 5);
    ctx.fillRect(cx, lArmY - armH + 5, 5, armH);

    const rArmY = topY + Math.round(h * 0.24);
    const rArmX = stemX + stemW;
    const rArmW = cx + unitW - rArmX;
    ctx.fillRect(rArmX, rArmY + 8, rArmW, 5);
    ctx.fillRect(cx + unitW - 5, rArmY - 6, 5, 19);

    ctx.fillStyle = highlight;
    ctx.fillRect(stemX + 2, topY + 4, 2, Math.max(4, h - 10));
  }
}

function drawTower(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  isNight: number,
  animTimer: number
) {
  const isLarge = obs.kind === 'cactus-lg';
  const unitW = isLarge ? 26 : 18;
  const gap = 4;
  const stoneMain = isNight > 0.5 ? '#64748B' : '#78716C';
  const stoneDark = isNight > 0.5 ? '#475569' : '#57534E';
  const stoneLight = isNight > 0.5 ? '#94A3B8' : '#A8A29E';
  const windowGlow = isNight > 0.35 ? '#FDE047' : '#334155';
  const flagColors = ['#EF4444', '#3B82F6', '#F59E0B'];

  for (let i = 0; i < obs.count; i++) {
    const cx = Math.round(obs.x + i * (unitW + gap));
    const h = isLarge
      ? i % 2 === 0
        ? obs.h + 4
        : Math.round(obs.h * 0.88)
      : obs.h - (i % 2) * 5;
    const topY = GROUND_Y - h;

    ctx.fillStyle = stoneMain;
    ctx.fillRect(cx + 2, topY + 6, unitW - 4, h - 6);

    ctx.fillStyle = stoneDark;
    ctx.fillRect(cx + unitW - 6, topY + 6, 4, h - 6);
    ctx.fillStyle = stoneLight;
    ctx.fillRect(cx + 2, topY + 6, 3, h - 6);

    ctx.fillStyle = stoneDark;
    for (let by = topY + 14; by < GROUND_Y - 6; by += 8) {
      ctx.fillRect(cx + 3, by, unitW - 6, 1);
    }

    ctx.fillStyle = stoneLight;
    ctx.fillRect(cx, topY + 4, unitW, 4);
    ctx.fillStyle = stoneMain;
    const merlonW = isLarge ? 6 : 4;
    for (let mx = cx; mx < cx + unitW - 1; mx += merlonW + 4) {
      ctx.fillRect(mx, topY, Math.min(merlonW, cx + unitW - mx), 5);
    }

    const winW = isLarge ? 6 : 4;
    const winX = Math.round(cx + (unitW - winW) / 2);
    ctx.fillStyle = windowGlow;
    ctx.fillRect(winX, topY + 13, winW, 7);
    if (isLarge && h > 34) {
      ctx.fillRect(winX, topY + 26, winW, 6);
    }

    if (i === 0 || isLarge) {
      const poleX = Math.round(cx + unitW / 2);
      ctx.fillStyle = '#334155';
      ctx.fillRect(poleX, topY - 12, 2, 12);
      ctx.fillStyle = flagColors[(obs.id + i) % flagColors.length];
      const wave = Math.sin(animTimer * 10 + i) > 0 ? 1 : 0;
      ctx.fillRect(poleX + 2, topY - 11 + wave, 8, 4);
      ctx.fillRect(poleX + 6, topY - 10 + wave, 5, 2);
    }
  }
}

function drawCrystal(ctx: CanvasRenderingContext2D, obs: Obstacle, animTimer: number) {
  const isLarge = obs.kind === 'cactus-lg';
  const unitW = isLarge ? 26 : 18;
  const gap = 4;
  const palette = ['#22D3EE', '#A855F7', '#38BDF8'];

  for (let i = 0; i < obs.count; i++) {
    const cx = Math.round(obs.x + i * (unitW + gap));
    const h = isLarge
      ? i % 2 === 0
        ? obs.h + 4
        : Math.round(obs.h * 0.85)
      : obs.h - (i % 2) * 5;
    const topY = GROUND_Y - h;
    const color = palette[(obs.id + i) % palette.length];
    const pulse = 0.78 + 0.22 * Math.sin(animTimer * 6 + i);

    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx + 2, GROUND_Y);
    ctx.lineTo(cx + 4, topY + 12);
    ctx.lineTo(cx + unitW / 2, topY);
    ctx.lineTo(cx + unitW - 4, topY + 12);
    ctx.lineTo(cx + unitW - 2, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(cx + 7, GROUND_Y - 4);
    ctx.lineTo(cx + 8, topY + 13);
    ctx.lineTo(cx + unitW / 2, topY + 3);
    ctx.lineTo(cx + unitW / 2, GROUND_Y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawBalloon(ctx: CanvasRenderingContext2D, obs: Obstacle, animTimer: number) {
  const bx = Math.round(obs.x + 22);
  const by = Math.round(obs.y + 11 + Math.sin(animTimer * 4 + obs.wingOffset) * 2);
  const colors = ['#EF4444', '#F59E0B', '#3B82F6'];
  const main = colors[obs.id % colors.length];

  ctx.fillStyle = main;
  ctx.fillRect(bx - 12, by - 10, 24, 16);
  ctx.fillRect(bx - 8, by - 14, 16, 4);
  ctx.fillRect(bx - 8, by + 6, 16, 4);

  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(bx - 3, by - 12, 6, 20);

  ctx.fillStyle = '#78350F';
  ctx.fillRect(bx - 4, by + 10, 1, 5);
  ctx.fillRect(bx + 3, by + 10, 1, 5);
  ctx.fillStyle = '#92400E';
  ctx.fillRect(bx - 6, by + 15, 12, 6);
}

function drawAsteroid(ctx: CanvasRenderingContext2D, obs: Obstacle, animTimer: number) {
  const ax = Math.round(obs.x + obs.w / 2);
  const ay = Math.round(obs.y + obs.h / 2);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(animTimer * 2.2 + obs.wingOffset);
  ctx.fillStyle = '#64748B';
  ctx.fillRect(-14, -10, 28, 20);
  ctx.fillRect(-10, -14, 20, 28);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(-10, -8, 8, 6);
  ctx.fillStyle = '#334155';
  ctx.fillRect(4, 2, 7, 6);
  ctx.fillRect(-4, 6, 5, 5);
  ctx.restore();
}

function drawPlaneSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ducking: boolean,
  animTimer: number,
  dead: boolean
) {
  if (dead) return;
  ctx.save();
  const cx = Math.round(x + 28);
  const cy = Math.round(y + (ducking ? 20 : 28));
  ctx.translate(cx, cy);
  if (ducking) ctx.rotate(0.18);

  ctx.fillStyle = '#DC2626';
  ctx.fillRect(-26, -15, 10, 10);
  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(-24, -13, 4, 4);

  ctx.fillStyle = '#EF4444';
  ctx.fillRect(-22, -6, 44, 14);
  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(-22, 0, 40, 4);
  ctx.fillStyle = '#B91C1C';
  ctx.fillRect(-22, 6, 38, 3);

  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(-4, -12, 12, 6);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-6, -13, 14, 2);
  const scarfWave = Math.sin(animTimer * 24) > 0 ? 1 : -1;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(-16, -11, 10, 3);
  ctx.fillRect(-24, -11 + scarfWave, 9, 2);

  ctx.fillStyle = '#FDE047';
  ctx.fillRect(-8, -17, 22, 4);
  ctx.fillRect(-6, 7, 20, 4);
  ctx.fillStyle = '#78350F';
  ctx.fillRect(0, -13, 2, 20);
  ctx.fillRect(8, -13, 2, 20);

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(2, 12, 8, 6);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(4, 14, 4, 2);

  ctx.fillStyle = '#334155';
  ctx.fillRect(21, -3, 4, 8);
  const propTall = Math.floor(animTimer * 35) % 2 === 0;
  ctx.fillStyle = '#E2E8F0';
  if (propTall) {
    ctx.fillRect(24, -17, 3, 34);
  } else {
    ctx.fillRect(24, -9, 3, 18);
  }

  ctx.restore();
}

function drawRocketSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ducking: boolean,
  animTimer: number,
  dead: boolean
) {
  if (dead) return;
  ctx.save();
  const cx = Math.round(x + 28);
  const cy = Math.round(y + (ducking ? 20 : 28));
  ctx.translate(cx, cy);
  if (ducking) ctx.rotate(0.14);

  const flameLen = 10 + Math.floor((Math.sin(animTimer * 40) + 1) * 7);
  ctx.fillStyle = '#F97316';
  ctx.fillRect(-24 - flameLen, -6, flameLen, 12);
  ctx.fillStyle = '#FDE047';
  ctx.fillRect(-22 - Math.round(flameLen * 0.6), -3, Math.round(flameLen * 0.6), 6);

  ctx.fillStyle = '#EF4444';
  ctx.fillRect(-22, -16, 12, 8);
  ctx.fillRect(-22, 8, 12, 8);

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(-20, -9, 34, 18);
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(-20, 4, 34, 5);

  ctx.fillStyle = '#EF4444';
  ctx.fillRect(14, -8, 6, 16);
  ctx.fillRect(20, -5, 5, 10);
  ctx.fillRect(25, -2, 3, 4);

  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(0, -5, 9, 9);
  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(2, -3, 5, 5);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(1, -4, 3, 3);

  ctx.restore();
}

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

interface DinoRunnerGameWorkspaceProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBackToHub: () => void;
  onScoreRecorded?: () => void;
}

export const DinoRunnerGameWorkspace: React.FC<DinoRunnerGameWorkspaceProps> = ({
  soundEnabled,
  onToggleSound,
  onBackToHub,
  onScoreRecorded,
}) => {
  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [skin, setSkin] = useState<DinoRunnerSkinId>(() => loadDinoRunnerProgress().selectedSkin);
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() => loadDinoRunnerProgress().bestScore);
  const [isNewBest, setIsNewBest] = useState(false);
  const [lastXp, setLastXp] = useState(0);
  const [pressedUI, setPressedUI] = useState<{ duck: boolean; jump: boolean }>({
    duck: false,
    jump: false,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState>('TITLE_MENU');
  const skinRef = useRef<DinoRunnerSkinId>(skin);
  const onScoreRecordedRef = useRef(onScoreRecorded);
  const gameOverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onScoreRecordedRef.current = onScoreRecorded;
  }, [onScoreRecorded]);

  useEffect(() => {
    stateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    skinRef.current = skin;
    saveDinoRunnerSkin(skin);
  }, [skin]);

  useEffect(() => {
    dinoRunnerAudio.setMuted(!soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    return () => {
      if (gameOverTimerRef.current !== null) {
        window.clearTimeout(gameOverTimerRef.current);
      }
    };
  }, []);

  const keysRef = useRef<Record<string, boolean>>({});
  const activePointersRef = useRef<{ duck: Set<number>; jump: Set<number> }>({
    duck: new Set(),
    jump: new Set(),
  });

  const syncTouchState = useCallback(() => {
    const nextDuck = activePointersRef.current.duck.size > 0;
    const nextJump = activePointersRef.current.jump.size > 0;
    setPressedUI((prev) =>
      prev.duck === nextDuck && prev.jump === nextJump
        ? prev
        : { duck: nextDuck, jump: nextJump }
    );
  }, []);

  const resetInputs = useCallback(() => {
    keysRef.current = {};
    activePointersRef.current.duck.clear();
    activePointersRef.current.jump.clear();
    syncTouchState();
  }, [syncTouchState]);

  const simRef = useRef({
    dinoY: GROUND_Y - DINO_STAND.length * PX,
    dinoVy: 0,
    grounded: true,
    ducking: false,
    dead: false,
    exploding: false,
    speed: BASE_SPEED,
    distance: 0,
    scoreFloat: 0,
    score: 0,
    highScore: loadDinoRunnerProgress().bestScore,
    nextMilestone: 100,
    flashTimer: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    nightFactor: 0,
    targetNight: 0,
    moonPhase: 0,
    animTimer: 0,
    trailTimer: 0,
    spawnTimer: 1.0,
    nextObsId: 1,
    obstacles: [] as Obstacle[],
    particles: [] as Particle[],
    shockwaves: [] as Shockwave[],
    clouds: [
      { x: 180, y: 66, scale: 1.0 },
      { x: 520, y: 48, scale: 0.85 },
      { x: 810, y: 78, scale: 1.15 },
    ] as Cloud[],
    bumps: Array.from({ length: 24 }, (_, i) => ({
      x: i * 44 + Math.random() * 22,
      w: 3 + Math.floor(Math.random() * 10),
      yOff: 5 + Math.floor(Math.random() * 10),
    })) as GroundBump[],
    stars: Array.from({ length: 20 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: 20 + Math.random() * 125,
      size: Math.random() > 0.6 ? 3 : 2,
      twinkle: Math.random() * Math.PI * 2,
    })) as Star[],
    scoreSaved: false,
  });

  const spawnExplosion = useCallback((x: number, y: number, mode: 'plane' | 'rocket' | 'dust') => {
    const sim = simRef.current;
    if (mode === 'dust') {
      for (let i = 0; i < 12; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 140;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          size: 4 + Math.random() * 4,
          color: i % 2 === 0 ? '#9CA3AF' : '#D1D5DB',
          life: 0.4 + Math.random() * 0.25,
          maxLife: 0.65,
          gravity: 380,
          kind: 'smoke',
        });
      }
      return;
    }

    const isRocket = mode === 'rocket';
    sim.shockwaves.push({
      x,
      y,
      r: 8,
      maxR: 110,
      life: 0.45,
      maxLife: 0.45,
      color: isRocket ? '#38BDF8' : '#FDE047',
    });
    sim.shockwaves.push({
      x,
      y,
      r: 4,
      maxR: 72,
      life: 0.3,
      maxLife: 0.3,
      color: '#FFFFFF',
    });

    const sparkPalette = isRocket
      ? ['#FFFFFF', '#38BDF8', '#A855F7', '#FDE047', '#F97316']
      : ['#FFFFFF', '#FEF08A', '#F97316', '#EF4444', '#DC2626'];
    for (let i = 0; i < 48; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 340;
      sim.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 70,
        size: 4 + Math.random() * 7,
        color: sparkPalette[Math.floor(Math.random() * sparkPalette.length)],
        life: 0.45 + Math.random() * 0.5,
        maxLife: 0.95,
        gravity: 480,
        kind: 'spark',
      });
    }

    for (let i = 0; i < 20; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 140;
      sim.particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: 10 + Math.random() * 12,
        color: i % 2 === 0 ? '#334155' : '#64748B',
        life: 0.65 + Math.random() * 0.55,
        maxLife: 1.2,
        gravity: -85,
        kind: 'smoke',
      });
    }

    const debrisPalette = isRocket
      ? ['#CBD5E1', '#22D3EE', '#EF4444']
      : ['#78716C', '#EF4444', '#FDE047', '#57534E'];
    for (let i = 0; i < 16; i++) {
      sim.particles.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.35) * 320,
        vy: -160 - Math.random() * 240,
        size: 5 + Math.random() * 5,
        color: debrisPalette[Math.floor(Math.random() * debrisPalette.length)],
        life: 0.75 + Math.random() * 0.5,
        maxLife: 1.25,
        gravity: 900,
        kind: 'debris',
      });
    }

    sim.shakeTime = 0.45;
    sim.shakeIntensity = 12;
  }, []);

  const recordRun = useCallback((finalScore: number, distance: number) => {
    const sim = simRef.current;
    if (sim.scoreSaved || finalScore <= 0) return;
    sim.scoreSaved = true;
    const res = recordDinoRunnerRun({
      score: finalScore,
      skin: skinRef.current,
      distance,
    });
    sim.highScore = res.progress.bestScore;
    setHighScore(res.progress.bestScore);
    setIsNewBest(res.isNewBest);

    const xpEarned = Math.min(85, Math.max(6, Math.round(finalScore / 18)));
    setLastXp(xpEarned);
    recordDailyProgress({
      addDinorunnerRuns: 1,
      dinorunnerScore: finalScore,
      bonusXp: xpEarned,
      bonusReason: `Dino Runner (${finalScore} Pkt)`,
    });
    onScoreRecordedRef.current?.();
  }, []);

  const startGame = useCallback(() => {
    if (gameOverTimerRef.current !== null) {
      window.clearTimeout(gameOverTimerRef.current);
      gameOverTimerRef.current = null;
    }
    const sim = simRef.current;
    sim.dinoY = GROUND_Y - DINO_STAND.length * PX;
    sim.dinoVy = 0;
    sim.grounded = true;
    sim.ducking = false;
    sim.dead = false;
    sim.exploding = false;
    sim.speed = BASE_SPEED;
    sim.distance = 0;
    sim.scoreFloat = 0;
    sim.score = 0;
    sim.nextMilestone = 100;
    sim.flashTimer = 0;
    sim.shakeTime = 0;
    sim.shakeIntensity = 0;
    sim.nightFactor = skinRef.current === 'rocket' ? 1 : 0;
    sim.targetNight = skinRef.current === 'rocket' ? 1 : 0;
    sim.animTimer = 0;
    sim.trailTimer = 0;
    sim.spawnTimer = 0.95;
    sim.obstacles = [];
    sim.particles = [];
    sim.shockwaves = [];
    sim.scoreSaved = false;

    setScore(0);
    setIsNewBest(false);
    setLastXp(0);
    setGameState('PLAYING');
    stateRef.current = 'PLAYING';
    dinoRunnerAudio.playTone('jump');
  }, []);

  const triggerJump = useCallback(() => {
    const cur = stateRef.current;
    if (cur === 'TITLE_MENU' || cur === 'GAME_OVER') {
      startGame();
      return;
    }
    if (cur !== 'PLAYING') return;
    const sim = simRef.current;
    if (sim.grounded && !sim.dead) {
      sim.dinoVy = JUMP_VY;
      sim.grounded = false;
      sim.ducking = false;
      dinoRunnerAudio.playTone('jump');
    }
  }, [startGame]);

  const togglePause = useCallback(() => {
    const cur = stateRef.current;
    if (cur === 'PLAYING') {
      setGameState('PAUSED');
      stateRef.current = 'PAUSED';
      resetInputs();
      dinoRunnerAudio.click();
    } else if (cur === 'PAUSED') {
      setGameState('PLAYING');
      stateRef.current = 'PLAYING';
      dinoRunnerAudio.click();
    }
  }, [resetInputs]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown'
      ) {
        e.preventDefault();
      }
      keysRef.current[e.code] = true;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (!e.repeat) triggerJump();
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (stateRef.current === 'PLAYING' || stateRef.current === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [togglePause, triggerJump]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;

    let rafId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const spawnObstacle = () => {
      const sim = simRef.current;
      const canSpawnBird = sim.score >= 120;
      const roll = Math.random();
      if (canSpawnBird && roll < 0.28) {
        const heights = [GROUND_Y - 34, GROUND_Y - 62, GROUND_Y - 88];
        const y = heights[Math.floor(Math.random() * heights.length)];
        sim.obstacles.push({
          id: sim.nextObsId++,
          kind: 'bird',
          x: LOGICAL_W + 24,
          y,
          w: BIRD_1[0].length * PX,
          h: BIRD_1.length * PX,
          count: 1,
          wingOffset: Math.random() * Math.PI * 2,
        });
      } else {
        const isLarge = Math.random() < 0.45;
        const maxCount = sim.speed > 560 ? 3 : 2;
        const count = 1 + Math.floor(Math.random() * maxCount);
        const unitW = isLarge ? 26 : 18;
        const gap = 4;
        const h = isLarge ? 48 : 34;
        sim.obstacles.push({
          id: sim.nextObsId++,
          kind: isLarge ? 'cactus-lg' : 'cactus-sm',
          x: LOGICAL_W + 24,
          y: GROUND_Y - h,
          w: count * unitW + (count - 1) * gap,
          h,
          count,
          wingOffset: 0,
        });
      }
    };

    const update = (dt: number) => {
      const sim = simRef.current;
      sim.animTimer += dt;

      // Update particles & shockwaves even during explosion delay
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          sim.particles.splice(i, 1);
        } else {
          p.vy += p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
      }
      for (let i = sim.shockwaves.length - 1; i >= 0; i--) {
        const sw = sim.shockwaves[i];
        sw.life -= dt;
        if (sw.life <= 0) {
          sim.shockwaves.splice(i, 1);
        } else {
          const t = 1 - sw.life / sw.maxLife;
          sw.r = 6 + (sw.maxR - 6) * t;
        }
      }
      if (sim.shakeTime > 0) sim.shakeTime = Math.max(0, sim.shakeTime - dt);
      if (sim.flashTimer > 0) sim.flashTimer = Math.max(0, sim.flashTimer - dt);

      // Smooth day-night interpolation
      sim.nightFactor += (sim.targetNight - sim.nightFactor) * Math.min(1, dt * 1.4);

      if (stateRef.current !== 'PLAYING' || sim.dead) return;

      const curSkin = skinRef.current;

      // Input state
      const duckHeld =
        keysRef.current['ArrowDown'] ||
        keysRef.current['KeyS'] ||
        activePointersRef.current.duck.size > 0;
      const jumpHeld =
        keysRef.current['Space'] ||
        keysRef.current['ArrowUp'] ||
        keysRef.current['KeyW'] ||
        activePointersRef.current.jump.size > 0;

      if (jumpHeld && sim.grounded) {
        sim.dinoVy = JUMP_VY;
        sim.grounded = false;
        sim.ducking = false;
        dinoRunnerAudio.playTone('jump');
      }

      sim.ducking = duckHeld && sim.grounded;

      // Physics
      const grav = !sim.grounded && duckHeld ? FAST_DROP_GRAVITY : GRAVITY;
      sim.dinoVy += grav * dt;
      sim.dinoY += sim.dinoVy * dt;

      const standingTop = GROUND_Y - DINO_STAND.length * PX;
      if (sim.dinoY >= standingTop) {
        sim.dinoY = standingTop;
        sim.dinoVy = 0;
        sim.grounded = true;
      }

      // Speed & Score progression
      sim.speed = Math.min(MAX_SPEED, sim.speed + SPEED_ACCEL * dt);
      sim.distance += sim.speed * dt;
      sim.scoreFloat += (sim.speed / 38) * dt;
      const nextScore = Math.floor(sim.scoreFloat);
      if (nextScore !== sim.score) {
        sim.score = nextScore;
        setScore(nextScore);
        if (nextScore >= sim.nextMilestone) {
          sim.nextMilestone += 100;
          sim.flashTimer = 0.65;
          dinoRunnerAudio.playTone('score');
          if (curSkin !== 'rocket' && nextScore % 400 === 0) {
            sim.targetNight = sim.targetNight > 0.5 ? 0 : 1;
            sim.moonPhase = (sim.moonPhase + 1) % 3;
          }
        }
      }

      // Rocket / plane exhaust trail
      if (curSkin === 'rocket' || curSkin === 'plane') {
        sim.trailTimer -= dt;
        if (sim.trailTimer <= 0) {
          sim.trailTimer = curSkin === 'rocket' ? 0.035 : 0.075;
          const drawY = sim.ducking ? GROUND_Y - DINO_DUCK_1.length * PX : sim.dinoY;
          sim.particles.push({
            x: DINO_X + (curSkin === 'rocket' ? 2 : 6),
            y: drawY + (sim.ducking ? 20 : 28) + (Math.random() - 0.5) * 4,
            vx: -sim.speed * 0.25,
            vy: (Math.random() - 0.5) * 18,
            size: curSkin === 'rocket' ? 5 : 4,
            color: curSkin === 'rocket' ? '#FDBA74' : '#E2E8F0',
            life: 0.28,
            maxLife: 0.28,
            gravity: -20,
            kind: 'trail',
          });
        }
      }

      // Scroll clouds & bumps
      for (const c of sim.clouds) {
        c.x -= sim.speed * 0.14 * dt;
        if (c.x < -80) {
          c.x = LOGICAL_W + 60 + Math.random() * 140;
          c.y = 38 + Math.random() * 54;
        }
      }
      for (const b of sim.bumps) {
        b.x -= sim.speed * dt;
        if (b.x < -20) b.x = LOGICAL_W + Math.random() * 60;
      }

      // Spawn obstacles
      sim.spawnTimer -= dt;
      if (sim.spawnTimer <= 0) {
        spawnObstacle();
        const speedNorm = (sim.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED);
        const minGap = 0.72 - speedNorm * 0.24;
        const maxGap = 1.45 - speedNorm * 0.45;
        sim.spawnTimer = minGap + Math.random() * (maxGap - minGap);
      }

      // Move obstacles & check collisions
      const px = DINO_X + 8;
      const py = sim.ducking
        ? GROUND_Y - DINO_DUCK_1.length * PX + 6
        : sim.dinoY + 6;
      const pw = (sim.ducking ? DINO_DUCK_1[0].length : DINO_STAND[0].length) * PX - 16;
      const ph = (sim.ducking ? DINO_DUCK_1.length : DINO_STAND.length) * PX - 10;

      for (let i = sim.obstacles.length - 1; i >= 0; i--) {
        const obs = sim.obstacles[i];
        obs.x -= sim.speed * dt;
        if (obs.x + obs.w < -40) {
          sim.obstacles.splice(i, 1);
          continue;
        }

        // Forgiving inset hitbox
        const ox = obs.x + 5;
        const oy = obs.y + 5;
        const ow = Math.max(6, obs.w - 10);
        const oh = Math.max(6, obs.h - 10);

        if (px < ox + ow && px + pw > ox && py < oy + oh && py + ph > oy) {
          sim.dead = true;
          resetInputs();
          recordRun(sim.score, sim.distance);
          const skinCfg = SKINS.find((s) => s.id === curSkin) ?? SKINS[0];
          if (skinCfg.explosion && (curSkin === 'plane' || curSkin === 'rocket')) {
            sim.exploding = true;
            dinoRunnerAudio.playTone('explode');
            spawnExplosion(DINO_X + 28, py + ph / 2, curSkin);
            gameOverTimerRef.current = window.setTimeout(() => {
              setGameState('GAME_OVER');
              stateRef.current = 'GAME_OVER';
            }, 620);
          } else {
            dinoRunnerAudio.playTone('die');
            spawnExplosion(DINO_X + 24, py + ph / 2, 'dust');
            setGameState('GAME_OVER');
            stateRef.current = 'GAME_OVER';
          }
          return;
        }
      }
    };

    const draw = () => {
      const sim = simRef.current;
      const curSkin = skinRef.current;
      const nf = curSkin === 'rocket' ? Math.max(0.88, sim.nightFactor) : sim.nightFactor;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (sim.shakeTime > 0) {
        const mag = sim.shakeIntensity * (sim.shakeTime / 0.45);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // Sky background (smooth day/night blend)
      ctx.fillStyle =
        curSkin === 'rocket'
          ? lerpColor([11, 16, 33], [19, 14, 42], 0.4 + 0.3 * Math.sin(sim.animTimer * 0.4))
          : lerpColor([248, 250, 252], [15, 23, 42], nf);
      ctx.fillRect(-16, -16, LOGICAL_W + 32, LOGICAL_H + 32);

      // Stars & Moon at night / space
      if (nf > 0.15) {
        ctx.save();
        for (const st of sim.stars) {
          const alpha =
            Math.min(1, nf) * (0.45 + 0.55 * Math.abs(Math.sin(sim.animTimer * 2.2 + st.twinkle)));
          ctx.fillStyle = `rgba(248, 250, 252, ${alpha})`;
          ctx.fillRect(Math.round(st.x), Math.round(st.y), st.size, st.size);
        }
        ctx.globalAlpha = Math.min(1, nf);
        ctx.fillStyle = curSkin === 'rocket' ? '#E0E7FF' : '#FEF3C7';
        ctx.beginPath();
        ctx.arc(760, 58, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle =
          curSkin === 'rocket' ? '#130E2A' : lerpColor([248, 250, 252], [15, 23, 42], nf);
        ctx.beginPath();
        ctx.arc(768 - sim.moonPhase * 2, 54, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Clouds
      const cloudColor =
        curSkin === 'rocket'
          ? 'rgba(99, 102, 241, 0.14)'
          : lerpColor([226, 232, 240], [51, 65, 85], nf);
      ctx.fillStyle = cloudColor;
      for (const c of sim.clouds) {
        const s = c.scale;
        ctx.fillRect(c.x, c.y, 44 * s, 10 * s);
        ctx.fillRect(c.x + 8 * s, c.y - 7 * s, 26 * s, 8 * s);
      }

      // Ground line & pebbles
      ctx.fillStyle =
        curSkin === 'rocket'
          ? '#475569'
          : lerpColor([71, 85, 105], [148, 163, 184], nf);
      ctx.fillRect(0, GROUND_Y, LOGICAL_W, 2);

      ctx.fillStyle =
        curSkin === 'rocket'
          ? '#334155'
          : lerpColor([148, 163, 184], [71, 85, 105], nf);
      for (const b of sim.bumps) {
        ctx.fillRect(Math.round(b.x), GROUND_Y + b.yOff, b.w, 2);
      }

      // Obstacles
      const cactusMain = lerpColor([51, 65, 85], [110, 231, 183], nf);
      const cactusHi = lerpColor([100, 116, 139], [209, 250, 229], nf);
      const birdColor = lerpColor([51, 65, 85], [226, 232, 240], nf);

      for (const obs of sim.obstacles) {
        if (obs.kind === 'bird') {
          if (curSkin === 'plane') {
            drawBalloon(ctx, obs, sim.animTimer);
          } else if (curSkin === 'rocket') {
            drawAsteroid(ctx, obs, sim.animTimer);
          } else {
            const wingUp = Math.floor(sim.animTimer * 8 + obs.wingOffset) % 2 === 0;
            drawBitmap(ctx, wingUp ? BIRD_1 : BIRD_2, obs.x, obs.y, birdColor);
          }
        } else if (curSkin === 'plane') {
          drawTower(ctx, obs, nf, sim.animTimer);
        } else if (curSkin === 'rocket') {
          drawCrystal(ctx, obs, sim.animTimer);
        } else {
          drawCactus(ctx, obs, cactusMain, cactusHi);
        }
      }

      // Trail particles behind player
      for (const p of sim.particles) {
        if (p.kind !== 'trail') continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.7;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.restore();
      }

      // Player sprite
      const dinoColor = lerpColor([30, 41, 59], [241, 245, 249], nf);
      const eyeColor = lerpColor([248, 250, 252], [15, 23, 42], nf);
      const frame = Math.floor(sim.animTimer * 12) % 2;

      if (curSkin === 'plane') {
        const py = sim.ducking ? GROUND_Y - DINO_DUCK_1.length * PX : sim.dinoY;
        drawPlaneSprite(ctx, DINO_X, py, sim.ducking, sim.animTimer, sim.dead);
      } else if (curSkin === 'rocket') {
        const py = sim.ducking ? GROUND_Y - DINO_DUCK_1.length * PX : sim.dinoY;
        drawRocketSprite(ctx, DINO_X, py, sim.ducking, sim.animTimer, sim.dead);
      } else if (sim.dead) {
        drawBitmap(ctx, DINO_DEAD, DINO_X, sim.dinoY, dinoColor, eyeColor);
      } else if (sim.ducking) {
        const py = GROUND_Y - DINO_DUCK_1.length * PX;
        drawBitmap(ctx, frame === 0 ? DINO_DUCK_1 : DINO_DUCK_2, DINO_X, py, dinoColor);
      } else if (!sim.grounded || stateRef.current === 'TITLE_MENU') {
        drawBitmap(ctx, DINO_STAND, DINO_X, sim.dinoY, dinoColor);
      } else {
        drawBitmap(ctx, frame === 0 ? DINO_RUN_1 : DINO_RUN_2, DINO_X, sim.dinoY, dinoColor);
      }

      // Explosion shockwaves
      for (const sw of sim.shockwaves) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Explosion / smoke / debris particles
      for (const p of sim.particles) {
        if (p.kind === 'trail') continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
        ctx.restore();
      }

      // Canvas Score HUD (classic Chrome Dino corner counter)
      const hudColor =
        curSkin === 'rocket' ? '#E2E8F0' : lerpColor([51, 65, 85], [226, 232, 240], nf);
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = hudColor;
      const hiStr = `HI ${String(Math.max(sim.highScore, sim.score)).padStart(5, '0')}`;
      const curStr = String(sim.score).padStart(5, '0');
      const blinkVisible = sim.flashTimer <= 0 || Math.floor(sim.flashTimer * 10) % 2 === 0;
      ctx.globalAlpha = 0.65;
      ctx.fillText(hiStr, LOGICAL_W - 96, 30);
      ctx.globalAlpha = blinkVisible ? 1 : 0.25;
      ctx.fillText(curStr, LOGICAL_W - 24, 30);
      ctx.globalAlpha = 1;

      ctx.restore();
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      update(dt);
      draw();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, [recordRun, resetInputs, spawnExplosion]);

  const handleBack = useCallback(() => {
    const sim = simRef.current;
    if (stateRef.current === 'PLAYING' || stateRef.current === 'PAUSED') {
      recordRun(sim.score, sim.distance);
    }
    onBackToHub();
  }, [onBackToHub, recordRun]);

  return (
    <div
      ref={containerRef}
      className={`w-full flex flex-col gap-3 ${
        isFullscreen ? 'fixed inset-0 z-50 h-[100dvh] bg-[#0B1021] p-3 sm:p-4 justify-center' : ''
      }`}
    >
      {/* Top Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-2.5 sm:py-3 bg-[#171D26] border border-white/10 rounded-xl shrink-0">
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Alle Spiele</span>
          </button>

          <div className="hidden md:flex flex-col">
            <span className="text-sm font-bold text-white leading-tight">Dino Runner</span>
            <span className="text-[11px] text-slate-400 leading-tight">
              Leertaste / ↑ Springen · ↓ Ducken
            </span>
          </div>

          <div className="flex items-center gap-4 sm:gap-5">
            <div>
              <span className="text-xs text-slate-400 mr-1.5">Punkte</span>
              <span className="font-mono text-lg sm:text-xl font-bold tabular-nums text-white">
                {score}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-400 mr-1.5">Rekord</span>
              <span className="font-mono text-base sm:text-lg font-bold tabular-nums text-amber-300">
                {Math.max(highScore, score)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
            <button
              type="button"
              onClick={togglePause}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {gameState === 'PAUSED' ? (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{gameState === 'PAUSED' ? 'Weiter' : 'Pause'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={startGame}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Neu</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label="Ton umschalten"
            className="p-2 bg-[#0E1218] hover:bg-slate-800 text-slate-300 border border-white/10 rounded-lg transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              dinoRunnerAudio.click();
              toggleFullscreen();
            }}
            aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Beenden' : 'Vollbild'}</span>
          </button>
        </div>
      </div>

      {/* Main Canvas Stage */}
      <div
        className={`relative w-full bg-[#0B1021] rounded-xl overflow-hidden border border-white/10 touch-none ${
          isFullscreen ? 'flex-1 min-h-0 flex items-center justify-center' : 'aspect-[3/1]'
        }`}
      >
        <canvas
          ref={canvasRef}
          data-touch-control="true"
          onPointerDown={triggerJump}
          className="w-full h-full object-contain block cursor-pointer touch-none"
        />

        {/* Title Menu Overlay */}
        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-[#0B1021]/82 flex flex-col items-center justify-center p-4 gap-3.5 z-20">
            <div className="flex items-center gap-2 text-center">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Dino Runner
              </h2>
            </div>

            {/* 3 Skin Cards */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {SKINS.map((s) => {
                const active = skin === s.id;
                const Icon = s.id === 'plane' ? Plane : s.id === 'rocket' ? Rocket : Sparkles;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      dinoRunnerAudio.click();
                      setSkin(s.id);
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 border-emerald-300 text-white'
                        : 'bg-[#141B29] border-white/15 text-slate-200 hover:border-white/30'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <div className="leading-tight">
                      <div className="text-xs font-bold">{s.name}</div>
                      <div className="text-[10px] opacity-80">{s.shortDesc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={startGame}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>Starten</span>
            </button>
          </div>
        )}

        {/* Pause Overlay */}
        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#0B1021]/80 flex items-center justify-center p-4 z-20">
            <div className="bg-[#141B29] border border-white/15 rounded-xl px-6 py-5 flex flex-col items-center gap-3 max-w-xs w-full text-center">
              <h3 className="font-display text-xl font-bold text-white">Pause</h3>
              <div className="flex items-center gap-2 w-full">
                <button
                  type="button"
                  onClick={togglePause}
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Weiter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    recordRun(simRef.current.score, simRef.current.distance);
                    setGameState('TITLE_MENU');
                    stateRef.current = 'TITLE_MENU';
                  }}
                  className="px-3 py-2 bg-[#0B111C] hover:bg-slate-800 text-slate-200 border border-white/10 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Skins
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#0B1021]/84 flex items-center justify-center p-4 z-20">
            <div className="bg-[#141B29] border border-white/15 rounded-2xl p-5 max-w-sm w-full flex flex-col gap-3.5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Trophy className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Game Over!</h3>
                  <p className="text-xs text-slate-400">
                    {isNewBest ? 'Neuer Rekord gespeichert' : 'Lokal gespeichert'}
                    {lastXp > 0 ? ` · +${lastXp} XP` : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 bg-[#0B111C] p-3 rounded-lg border border-white/10 font-mono tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-400">Punkte</div>
                  <div className="text-lg font-bold text-white">{score}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Rekord</div>
                  <div className="text-lg font-bold text-amber-300">{Math.max(highScore, score)}</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={startGame}
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Nochmal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGameState('TITLE_MENU');
                    stateRef.current = 'TITLE_MENU';
                  }}
                  className="px-4 py-2 bg-[#0B111C] hover:bg-slate-800 text-slate-200 border border-white/10 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Skins
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Multi-Touch Controls Bar */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          data-touch-control="true"
          onPointerDown={(e) => {
            activePointersRef.current.duck.add(e.pointerId);
            syncTouchState();
          }}
          onPointerUp={(e) => {
            activePointersRef.current.duck.delete(e.pointerId);
            syncTouchState();
          }}
          onPointerLeave={(e) => {
            activePointersRef.current.duck.delete(e.pointerId);
            syncTouchState();
          }}
          onPointerCancel={(e) => {
            activePointersRef.current.duck.delete(e.pointerId);
            syncTouchState();
          }}
          className={`flex-1 sm:flex-none sm:w-40 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            pressedUI.duck
              ? 'bg-emerald-600 border-emerald-300 text-white'
              : 'bg-[#171D26] border-white/10 text-slate-200 hover:border-white/25'
          }`}
        >
          <ArrowDown className="w-4 h-4" aria-hidden="true" />
          <span>Ducken / Sturz</span>
        </button>

        <span className="hidden md:inline text-xs text-slate-500">
          Skin: <strong className="text-slate-300">{SKINS.find((s) => s.id === skin)?.name}</strong> ·{' '}
          {SKINS.find((s) => s.id === skin)?.shortDesc}
        </span>

        <button
          type="button"
          data-touch-control="true"
          onPointerDown={(e) => {
            activePointersRef.current.jump.add(e.pointerId);
            syncTouchState();
            triggerJump();
          }}
          onPointerUp={(e) => {
            activePointersRef.current.jump.delete(e.pointerId);
            syncTouchState();
          }}
          onPointerLeave={(e) => {
            activePointersRef.current.jump.delete(e.pointerId);
            syncTouchState();
          }}
          onPointerCancel={(e) => {
            activePointersRef.current.jump.delete(e.pointerId);
            syncTouchState();
          }}
          className={`flex-1 sm:flex-none sm:w-40 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            pressedUI.jump
              ? 'bg-emerald-600 border-emerald-300 text-white'
              : 'bg-[#171D26] border-white/10 text-slate-200 hover:border-white/25'
          }`}
        >
          <ArrowUp className="w-4 h-4" aria-hidden="true" />
          <span>Springen</span>
        </button>
      </div>
    </div>
  );
};
