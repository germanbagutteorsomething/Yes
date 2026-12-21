import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Gamepad2,
  Zap,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { recordDailyProgress } from '../utils/arcadeProgress';
import { brickBlitzAudio } from '../utils/brickBlitzAudio';
import {
  loadBrickBlitzProgress,
  recordBrickBlitzRun,
  saveBrickBlitzMaxUnlocked,
} from '../utils/storage';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
type PowerType = 'wide' | 'multi' | 'fire' | 'laser' | 'shield' | 'slow' | 'magnet' | 'life';
type BrickBlitzMode = 'campaign' | 'endless';
type SpeedTier = 'normal' | 'turbo';
type BrickKind = 'normal' | 'gold' | 'power' | 'steel';

const LOGICAL_W = 960;
const LOGICAL_H = 540;
const WALL_PAD = 18;
const TOP_WALL = 22;
const PADDLE_Y = LOGICAL_H - 42;
const PADDLE_H = 16;
const BASE_PADDLE_W = 136;
const WIDE_PADDLE_W = 208;
const SHIELD_Y = LOGICAL_H - 12;
const BALL_R = 9;

interface LevelBlueprint {
  name: string;
  rows: string[];
}

// 10 columns per row:
// . = empty, 1/2/3 = 1..3 HP brick, G = Gold bonus, P = Guaranteed Power-Up, # = Indestructible Steel
const LEVEL_BLUEPRINTS: LevelBlueprint[] = [
  {
    name: 'Klassik-Mauer',
    rows: [
      'G11111111G',
      '1121PP1211',
      '1112112111',
      '1111111111',
    ],
  },
  {
    name: 'Schachbrett',
    rows: [
      '2.2.G.G.2.',
      '.2.1.P.1.2',
      '1.2.1.1.2.',
      '.1.1.P.1.1',
      '1.1.1.1.1.',
    ],
  },
  {
    name: 'Pyramide',
    rows: [
      '....GG....',
      '...2PP2...',
      '..212212..',
      '.11111111.',
      '1111P11111',
    ],
  },
  {
    name: 'Zwillingstürme',
    rows: [
      'G22....22G',
      '2P2.11.2P2',
      '222.22.222',
      '111....111',
      '111.PP.111',
      '111....111',
    ],
  },
  {
    name: 'Diamant-Kern',
    rows: [
      '....22....',
      '...2GG2...',
      '..221122..',
      '.11P11P11.',
      '..111111..',
      '...1111...',
    ],
  },
  {
    name: 'Festungstor',
    rows: [
      'G22222222G',
      '2#1P11P1#2',
      '2#122221#2',
      '1#111111#1',
      '1#......#1',
      '111....111',
    ],
  },
  {
    name: 'Wellen-Zickzack',
    rows: [
      '22..GG..22',
      '.221PP122.',
      '..212212..',
      '.11122111.',
      '11.1..1.11',
      '.11....11.',
    ],
  },
  {
    name: 'Space-Invader',
    rows: [
      '..1....1..',
      '...1..1...',
      '..222222..',
      '.22G22G22.',
      '322P22P223',
      '2.222222.2',
      '2.1....1.2',
    ],
  },
  {
    name: 'Irrgarten',
    rows: [
      '3222GG2223',
      '#11.PP.11#',
      '1121##1211',
      '.11111111.',
      '##11PP11##',
      '1111..1111',
    ],
  },
  {
    name: 'Doppelkreuz',
    rows: [
      '..2G..G2..',
      '222P..P222',
      '..22..22..',
      '1111221111',
      '..1P..P1..',
      '1111..1111',
    ],
  },
  {
    name: 'Stahl-Kern',
    rows: [
      'G33322333G',
      '3.#P11P#.3',
      '2.#2GG#2.2',
      '2.#1111#.2',
      '1111PP1111',
      '.11....11.',
    ],
  },
  {
    name: 'Finale Krone',
    rows: [
      'G.3G..G3.G',
      '3333PP3333',
      '3#222222#3',
      '2221GG1222',
      '2P111111P2',
      '111.22.111',
    ],
  },
];

const CAMPAIGN_LEVELS = LEVEL_BLUEPRINTS.length;

interface Brick2D {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  kind: BrickKind;
  color: string;
  highlight: string;
}

interface Ball2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fire: boolean;
  caughtOffset: number | null;
  trail: Array<{ x: number; y: number }>;
}

interface Drop2D {
  x: number;
  y: number;
  vy: number;
  w: number;
  h: number;
  type: PowerType;
}

interface LaserBolt {
  x: number;
  y: number;
  vy: number;
}

interface Particle2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface BrickBlitzGameWorkspaceProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBackToHub: () => void;
  onScoreRecorded?: () => void;
}

const BRICK_PALETTE = [
  { color: '#F97316', highlight: '#FDBA74' },
  { color: '#F59E0B', highlight: '#FDE68A' },
  { color: '#38BDF8', highlight: '#BAE6FD' },
  { color: '#10B981', highlight: '#A7F3D0' },
  { color: '#A855F7', highlight: '#E9D5FF' },
  { color: '#60A5FA', highlight: '#DBEAFE' },
];

const POWER_META: Record<PowerType, { bg: string; label: string; banner: string }> = {
  wide: { bg: '#0284C7', label: 'BREIT', banner: 'BREITER SCHLÄGER' },
  multi: { bg: '#059669', label: '3x BALL', banner: '3x MULTIBALL' },
  fire: { bg: '#EA580C', label: 'FEUER', banner: 'FEUERBALL' },
  laser: { bg: '#E11D48', label: 'LASER', banner: 'LASER-KANONE' },
  shield: { bg: '#0891B2', label: 'SCHILD', banner: 'ENERGIE-SCHILD' },
  slow: { bg: '#7C3AED', label: 'SLOW-MO', banner: 'ZEITLUPE' },
  magnet: { bg: '#DB2777', label: 'MAGNET', banner: 'MAGNET-SCHLÄGER' },
  life: { bg: '#D97706', label: '+1 ♥', banner: '+1 LEBEN' },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function getLevelInfo(level: number): LevelBlueprint {
  const idx = ((level - 1) % LEVEL_BLUEPRINTS.length + LEVEL_BLUEPRINTS.length) % LEVEL_BLUEPRINTS.length;
  return LEVEL_BLUEPRINTS[idx];
}

function buildLevel2D(level: number): Brick2D[] {
  const bricks: Brick2D[] = [];
  const bp = getLevelInfo(level);
  const loopCycle = Math.floor((level - 1) / LEVEL_BLUEPRINTS.length);
  const cols = 10;
  const gap = 8;
  const usableW = LOGICAL_W - WALL_PAD * 2 - 48;
  const bw = (usableW - gap * (cols - 1)) / cols;
  const bh = 24;
  const startX = (LOGICAL_W - (cols * bw + (cols - 1) * gap)) / 2;
  const startY = 50;

  bp.rows.forEach((rowStr, r) => {
    for (let c = 0; c < cols; c++) {
      const ch = rowStr[c] ?? '.';
      if (ch === '.' || ch === ' ') continue;

      let kind: BrickKind = 'normal';
      let hp = 1;

      if (ch === 'G') {
        kind = 'gold';
        hp = 1;
      } else if (ch === 'P') {
        kind = 'power';
        hp = 1 + loopCycle;
      } else if (ch === '#') {
        kind = 'steel';
        hp = 999;
      } else {
        const parsed = Number(ch);
        hp = (Number.isFinite(parsed) && parsed > 0 ? parsed : 1) + loopCycle;
      }

      const style = BRICK_PALETTE[(r + ((level - 1) % BRICK_PALETTE.length)) % BRICK_PALETTE.length];
      let color = style.color;
      let highlight = style.highlight;

      if (kind === 'gold') {
        color = '#FACC15';
        highlight = '#FEF08A';
      } else if (kind === 'power') {
        color = '#06B6D4';
        highlight = '#A5F3FC';
      } else if (kind === 'steel') {
        color = '#475569';
        highlight = '#CBD5E1';
      } else if (hp >= 3) {
        color = '#94A3B8';
        highlight = '#F8FAFC';
      }

      bricks.push({
        x: startX + c * (bw + gap),
        y: startY + r * (bh + gap),
        w: bw,
        h: bh,
        hp,
        maxHp: hp,
        kind,
        color,
        highlight,
      });
    }
  });

  return bricks;
}

export const BrickBlitzGameWorkspace: React.FC<BrickBlitzGameWorkspaceProps> = ({
  soundEnabled,
  onToggleSound,
  onBackToHub,
  onScoreRecorded,
}) => {
  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [playMode, setPlayMode] = useState<BrickBlitzMode>('campaign');
  const [maxUnlockedLevel, setMaxUnlockedLevel] = useState<number>(
    () => loadBrickBlitzProgress().maxUnlockedLevel
  );
  const [startLevel, setStartLevel] = useState<number>(
    () => loadBrickBlitzProgress().maxUnlockedLevel
  );
  const [bestScore, setBestScore] = useState<number>(() => loadBrickBlitzProgress().bestScore);
  const [isNewBest, setIsNewBest] = useState(false);
  const [lastXp, setLastXp] = useState(0);
  const [speedTier, setSpeedTier] = useState<SpeedTier>('normal');
  const [showTouchControls, setShowTouchControls] = useState<boolean>(true);
  const [hud, setHud] = useState({
    score: 0,
    lives: 3,
    level: 1,
    levelName: LEVEL_BLUEPRINTS[0].name,
    combo: 0,
    wideLeft: 0,
    fireLeft: 0,
    laserLeft: 0,
    shieldLeft: 0,
    slowLeft: 0,
    magnetLeft: 0,
    won: false,
    bricksBroken: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const btnMoveRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const playModeRef = useRef<BrickBlitzMode>('campaign');
  const speedTierRef = useRef<SpeedTier>('normal');
  const onScoreRecordedRef = useRef(onScoreRecorded);
  onScoreRecordedRef.current = onScoreRecorded;

  useEffect(() => {
    playModeRef.current = playMode;
  }, [playMode]);

  useEffect(() => {
    speedTierRef.current = speedTier;
  }, [speedTier]);

  useEffect(() => {
    brickBlitzAudio.setMuted(!soundEnabled);
  }, [soundEnabled]);

  const engineRef = useRef<{
    state: GameState;
    paddleX: number;
    paddleW: number;
    paddleRecoil: number;
    wideTimer: number;
    fireTimer: number;
    laserTimer: number;
    shieldTimer: number;
    slowTimer: number;
    magnetTimer: number;
    laserCooldown: number;
    score: number;
    lives: number;
    level: number;
    combo: number;
    bricksBroken: number;
    recordedRun: boolean;
    won: boolean;
    attached: boolean;
    shakeTimer: number;
    bricks: Brick2D[];
    balls: Ball2D[];
    drops: Drop2D[];
    lasers: LaserBolt[];
    particles: Particle2D[];
    rings: ShockRing[];
    popups: FloatingPopup[];
    startRun: (initialLevel?: number) => void;
    launchOrShoot: () => void;
    togglePause: () => void;
    recordCurrentRun: (wonCampaign: boolean) => void;
  }>({
    state: 'TITLE_MENU',
    paddleX: LOGICAL_W / 2,
    paddleW: BASE_PADDLE_W,
    paddleRecoil: 0,
    wideTimer: 0,
    fireTimer: 0,
    laserTimer: 0,
    shieldTimer: 0,
    slowTimer: 0,
    magnetTimer: 0,
    laserCooldown: 0,
    score: 0,
    lives: 3,
    level: 1,
    combo: 0,
    bricksBroken: 0,
    recordedRun: false,
    won: false,
    attached: true,
    shakeTimer: 0,
    bricks: buildLevel2D(1),
    balls: [
      {
        x: LOGICAL_W / 2,
        y: PADDLE_Y - BALL_R - 2,
        vx: 255,
        vy: -435,
        fire: false,
        caughtOffset: null,
        trail: [],
      },
    ],
    drops: [],
    lasers: [],
    particles: [],
    rings: [],
    popups: [],
    startRun: () => {},
    launchOrShoot: () => {},
    togglePause: () => {},
    recordCurrentRun: () => {},
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;

    const spawnParticles = (x: number, y: number, color: string, count = 10) => {
      const eng = engineRef.current;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 220;
        const maxLife = 0.28 + Math.random() * 0.28;
        eng.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          size: 3 + Math.random() * 4,
          color,
          life: maxLife,
          maxLife,
        });
      }
    };

    const spawnRing = (x: number, y: number, maxRadius: number, color: string) => {
      engineRef.current.rings.push({
        x,
        y,
        radius: 10,
        maxRadius,
        color,
        life: 0.34,
        maxLife: 0.34,
      });
    };

    const spawnPopup = (x: number, y: number, text: string, color: string) => {
      engineRef.current.popups.push({
        x,
        y,
        text,
        color,
        life: 0.95,
        maxLife: 0.95,
      });
    };

    const spawnBall = (x: number, y: number, vx: number, vy: number, fire: boolean) => {
      engineRef.current.balls.push({
        x,
        y,
        vx,
        vy,
        fire,
        caughtOffset: null,
        trail: [],
      });
    };

    const pickRandomPowerType = (): PowerType => {
      const roll = Math.random();
      if (roll < 0.08) return 'life';
      const weighted: PowerType[] = ['wide', 'multi', 'fire', 'laser', 'shield', 'slow', 'magnet'];
      return weighted[Math.floor(Math.random() * weighted.length)];
    };

    const fireLasers = () => {
      const eng = engineRef.current;
      if (eng.laserTimer <= 0 || eng.laserCooldown > 0) return;
      eng.laserCooldown = 0.24;
      const offset = eng.paddleW * 0.38;
      eng.lasers.push(
        { x: eng.paddleX - offset, y: PADDLE_Y - 8, vy: -760 },
        { x: eng.paddleX + offset, y: PADDLE_Y - 8, vy: -760 }
      );
      eng.paddleRecoil = 3.5;
      brickBlitzAudio.set();
    };

    const getSpeedMult = () => (speedTierRef.current === 'turbo' ? 1.22 : 1.0);

    const recordCurrentRun = (wonCampaign: boolean) => {
      const eng = engineRef.current;
      if (eng.recordedRun) return;
      if (eng.score <= 0 && eng.bricksBroken <= 0) return;
      eng.recordedRun = true;
      const isEndless = playModeRef.current === 'endless';
      const res = recordBrickBlitzRun({
        score: eng.score,
        bricksBroken: eng.bricksBroken,
        levelReached: eng.level,
        wonCampaign,
        isEndless,
      });
      setBestScore(res.progress.bestScore);
      setMaxUnlockedLevel(res.progress.maxUnlockedLevel);
      setIsNewBest(res.isNewBest);

      const xpEarned = Math.min(
        110,
        Math.max(8, Math.round(eng.bricksBroken * 1.2 + eng.score / 220 + (wonCampaign ? 40 : 0)))
      );
      setLastXp(xpEarned);
      recordDailyProgress({
        addBrickblitzBricks: eng.bricksBroken,
        brickblitzScore: eng.score,
        bonusXp: xpEarned,
        bonusReason: wonCampaign
          ? `Brick Blitz Sieg (${eng.score} Pkt)`
          : `Brick Blitz Level ${eng.level}`,
      });
      onScoreRecordedRef.current?.();
    };

    const syncHud = () => {
      const eng = engineRef.current;
      setHud({
        score: eng.score,
        lives: eng.lives,
        level: eng.level,
        levelName: getLevelInfo(eng.level).name,
        combo: eng.combo,
        wideLeft: Math.ceil(eng.wideTimer),
        fireLeft: Math.ceil(eng.fireTimer),
        laserLeft: Math.ceil(eng.laserTimer),
        shieldLeft: Math.ceil(eng.shieldTimer),
        slowLeft: Math.ceil(eng.slowTimer),
        magnetLeft: Math.ceil(eng.magnetTimer),
        won: eng.won,
        bricksBroken: eng.bricksBroken,
      });
    };

    const loadLevel = (lvl: number, keepScoreAndLives: boolean) => {
      const eng = engineRef.current;
      const mult = getSpeedMult();
      const bp = getLevelInfo(lvl);
      eng.paddleX = LOGICAL_W / 2;
      eng.paddleRecoil = 0;
      eng.laserCooldown = 0;
      eng.level = lvl;
      eng.combo = 0;
      eng.attached = true;
      eng.bricks = buildLevel2D(lvl);
      eng.drops = [];
      eng.lasers = [];
      const lvlBoost = Math.min(110, (lvl - 1) * 10);
      eng.balls = [
        {
          x: LOGICAL_W / 2,
          y: PADDLE_Y - BALL_R - 2,
          vx: (255 + lvlBoost * 0.5) * mult,
          vy: (-435 - lvlBoost) * mult,
          fire: eng.fireTimer > 0,
          caughtOffset: null,
          trail: [],
        },
      ];
      if (!keepScoreAndLives) {
        eng.paddleW = BASE_PADDLE_W;
        eng.wideTimer = 0;
        eng.fireTimer = 0;
        eng.laserTimer = 0;
        eng.shieldTimer = 0;
        eng.slowTimer = 0;
        eng.magnetTimer = 0;
        eng.score = 0;
        eng.lives = 3;
        eng.bricksBroken = 0;
        eng.recordedRun = false;
        eng.won = false;
        eng.shakeTimer = 0;
        eng.particles = [];
        eng.rings = [];
      }
      eng.popups.push({
        x: LOGICAL_W / 2,
        y: LOGICAL_H * 0.62,
        text: `LEVEL ${lvl}: ${bp.name.toUpperCase()}`,
        color: '#FDBA74',
        life: 1.5,
        maxLife: 1.5,
      });
      syncHud();
    };

    const startRun = (initialLevel = 1) => {
      const eng = engineRef.current;
      const lvl = clamp(initialLevel, 1, CAMPAIGN_LEVELS);
      eng.state = 'PLAYING';
      setIsNewBest(false);
      setLastXp(0);
      setGameState('PLAYING');
      loadLevel(lvl, false);
    };

    const togglePause = () => {
      const eng = engineRef.current;
      if (eng.state === 'PLAYING') {
        eng.state = 'PAUSED';
        setGameState('PAUSED');
        brickBlitzAudio.click();
      } else if (eng.state === 'PAUSED') {
        eng.state = 'PLAYING';
        setGameState('PLAYING');
        brickBlitzAudio.click();
      }
    };

    const finishGame = (won: boolean) => {
      const eng = engineRef.current;
      eng.state = 'GAME_OVER';
      eng.won = won;
      if (won) brickBlitzAudio.score();
      else brickBlitzAudio.miss();
      recordCurrentRun(won);
      syncHud();
      setGameState('GAME_OVER');
    };

    const applyPowerUp = (type: PowerType) => {
      const eng = engineRef.current;
      const meta = POWER_META[type];
      spawnPopup(eng.paddleX, PADDLE_Y - 26, meta.banner, meta.bg);
      spawnRing(eng.paddleX, PADDLE_Y + PADDLE_H / 2, 72, meta.bg);
      brickBlitzAudio.powerup();

      if (type === 'wide') {
        eng.paddleW = WIDE_PADDLE_W;
        eng.wideTimer = 14;
      } else if (type === 'multi') {
        const src = eng.balls[0];
        const baseX = src ? src.x : eng.paddleX;
        const baseY = src ? src.y : PADDLE_Y - BALL_R - 4;
        const spd = Math.max(460 * getSpeedMult(), src ? Math.hypot(src.vx, src.vy) : 480);
        const angles = [-0.55, 0.55];
        eng.attached = false;
        for (const a of angles) {
          if (eng.balls.length >= 6) break;
          spawnBall(baseX, baseY, Math.sin(a) * spd, -Math.cos(a) * spd, eng.fireTimer > 0);
        }
      } else if (type === 'fire') {
        eng.fireTimer = 10;
        for (const b of eng.balls) b.fire = true;
      } else if (type === 'laser') {
        eng.laserTimer = 9;
        eng.laserCooldown = 0.08;
      } else if (type === 'shield') {
        eng.shieldTimer = 16;
      } else if (type === 'slow') {
        eng.slowTimer = 10;
      } else if (type === 'magnet') {
        eng.magnetTimer = 12;
      } else if (type === 'life') {
        eng.lives = Math.min(6, eng.lives + 1);
      }
      syncHud();
    };

    const destroyBrick = (bi: number) => {
      const eng = engineRef.current;
      const br = eng.bricks[bi];
      if (!br || br.kind === 'steel') return;
      eng.bricks.splice(bi, 1);
      eng.bricksBroken += 1;

      const midX = br.x + br.w / 2;
      const midY = br.y + br.h / 2;
      eng.combo = Math.min(5, eng.combo + 1);
      const mult = Math.max(1, eng.combo);
      const basePts = br.kind === 'gold' ? 95 : br.kind === 'power' ? 60 : br.maxHp * 25;
      const pts = basePts * mult;
      eng.score += pts;

      spawnParticles(midX, midY, br.color, 11);
      spawnPopup(
        midX,
        midY,
        mult > 1 ? `+${pts} · x${mult}` : `+${pts}`,
        br.kind === 'gold'
          ? '#FACC15'
          : br.kind === 'power'
          ? '#22D3EE'
          : mult >= 3
          ? '#FDE047'
          : '#FFFFFF'
      );
      brickBlitzAudio.brickBreak(1 + (PADDLE_Y - midY) / 480);

      // Drop Power-Ups: 100% on Power/Gold bricks, 24% on normal bricks
      if (br.kind === 'power' || br.kind === 'gold' || Math.random() < 0.24) {
        eng.drops.push({
          x: midX - 30,
          y: midY,
          vy: 185,
          w: 60,
          h: 20,
          type: pickRandomPowerType(),
        });
      }
    };

    engineRef.current.startRun = startRun;
    engineRef.current.togglePause = togglePause;
    engineRef.current.recordCurrentRun = recordCurrentRun;
    engineRef.current.launchOrShoot = () => {
      const eng = engineRef.current;
      if (eng.state !== 'PLAYING') return;

      let released = false;
      if (eng.attached) {
        eng.attached = false;
        released = true;
      }
      for (const b of eng.balls) {
        if (b.caughtOffset !== null) {
          b.caughtOffset = null;
          released = true;
        }
      }
      if (released) {
        brickBlitzAudio.bump();
      } else if (eng.laserTimer > 0) {
        fireLasers();
      }
    };

    let rafId = 0;
    let lastTime = performance.now();
    let hudAcc = 0;
    let disposed = false;

    const update = (dt: number) => {
      const eng = engineRef.current;

      for (let i = eng.particles.length - 1; i >= 0; i--) {
        const pt = eng.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          eng.particles.splice(i, 1);
        } else {
          pt.vy += 340 * dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
        }
      }

      for (let i = eng.rings.length - 1; i >= 0; i--) {
        const rg = eng.rings[i];
        rg.life -= dt;
        if (rg.life <= 0) {
          eng.rings.splice(i, 1);
        } else {
          const p = 1 - rg.life / rg.maxLife;
          rg.radius = 10 + p * rg.maxRadius;
        }
      }

      for (let i = eng.popups.length - 1; i >= 0; i--) {
        const pop = eng.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          eng.popups.splice(i, 1);
        } else {
          pop.y -= 36 * dt;
        }
      }

      if (eng.shakeTimer > 0) eng.shakeTimer = Math.max(0, eng.shakeTimer - dt);
      if (eng.paddleRecoil > 0) eng.paddleRecoil = Math.max(0, eng.paddleRecoil - dt * 18);

      if (eng.state !== 'PLAYING') return;

      const moveDir =
        (keysRef.current['KeyD'] || keysRef.current['ArrowRight'] || btnMoveRef.current.right ? 1 : 0) -
        (keysRef.current['KeyA'] || keysRef.current['ArrowLeft'] || btnMoveRef.current.left ? 1 : 0);
      if (moveDir !== 0) {
        eng.paddleX += moveDir * 700 * dt;
      }

      if (eng.wideTimer > 0) {
        eng.wideTimer = Math.max(0, eng.wideTimer - dt);
        if (eng.wideTimer <= 0) eng.paddleW = BASE_PADDLE_W;
      }
      if (eng.fireTimer > 0) {
        eng.fireTimer = Math.max(0, eng.fireTimer - dt);
        if (eng.fireTimer <= 0) {
          for (const b of eng.balls) b.fire = false;
        }
      }
      if (eng.laserTimer > 0) {
        eng.laserTimer = Math.max(0, eng.laserTimer - dt);
        if (eng.laserCooldown > 0) eng.laserCooldown = Math.max(0, eng.laserCooldown - dt);
        if (!eng.attached && eng.laserCooldown <= 0) {
          fireLasers();
        }
      }
      if (eng.shieldTimer > 0) eng.shieldTimer = Math.max(0, eng.shieldTimer - dt);
      if (eng.slowTimer > 0) eng.slowTimer = Math.max(0, eng.slowTimer - dt);
      if (eng.magnetTimer > 0) {
        eng.magnetTimer = Math.max(0, eng.magnetTimer - dt);
        if (eng.magnetTimer <= 0) {
          for (const b of eng.balls) b.caughtOffset = null;
        }
      }

      eng.paddleX = clamp(
        eng.paddleX,
        WALL_PAD + eng.paddleW / 2,
        LOGICAL_W - WALL_PAD - eng.paddleW / 2
      );

      // Update Laser Bolts
      for (let li = eng.lasers.length - 1; li >= 0; li--) {
        const l = eng.lasers[li];
        l.y += l.vy * dt;
        if (l.y < TOP_WALL) {
          eng.lasers.splice(li, 1);
          continue;
        }
        let hit = false;
        for (let bi = eng.bricks.length - 1; bi >= 0; bi--) {
          const br = eng.bricks[bi];
          if (l.x >= br.x && l.x <= br.x + br.w && l.y >= br.y && l.y <= br.y + br.h) {
            if (br.kind === 'steel') {
              spawnParticles(l.x, l.y, '#CBD5E1', 4);
              brickBlitzAudio.bounce();
            } else {
              br.hp -= 1;
              if (br.hp <= 0) {
                destroyBrick(bi);
              } else {
                spawnParticles(l.x, l.y, br.highlight, 4);
                brickBlitzAudio.bounce();
              }
            }
            hit = true;
            break;
          }
        }
        if (hit) eng.lasers.splice(li, 1);
      }

      // Update Power-Up Drops
      const pLeft = eng.paddleX - eng.paddleW / 2;
      const pRight = eng.paddleX + eng.paddleW / 2;
      for (let di = eng.drops.length - 1; di >= 0; di--) {
        const d = eng.drops[di];
        d.y += d.vy * dt;
        if (d.y > LOGICAL_H + 30) {
          eng.drops.splice(di, 1);
          continue;
        }
        if (
          d.y + d.h >= PADDLE_Y &&
          d.y <= PADDLE_Y + PADDLE_H &&
          d.x + d.w >= pLeft &&
          d.x <= pRight
        ) {
          eng.drops.splice(di, 1);
          applyPowerUp(d.type);
        }
      }

      if (eng.attached && eng.balls[0]) {
        const b = eng.balls[0];
        b.x = eng.paddleX;
        b.y = PADDLE_Y - BALL_R - 2;
        b.trail.length = 0;
      } else {
        const timeScale = eng.slowTimer > 0 ? 0.72 : 1;
        const subSteps = 2;
        const subDt = (dt * timeScale) / subSteps;

        for (let step = 0; step < subSteps; step++) {
          for (const b of eng.balls) {
            if (b.caughtOffset !== null) {
              b.x = clamp(
                eng.paddleX + b.caughtOffset,
                WALL_PAD + BALL_R,
                LOGICAL_W - WALL_PAD - BALL_R
              );
              b.y = PADDLE_Y - BALL_R - 1;
              b.trail.length = 0;
              continue;
            }

            if (step === 0) {
              b.trail.unshift({ x: b.x, y: b.y });
              if (b.trail.length > 8) b.trail.pop();
            }

            b.x += b.vx * subDt;
            b.y += b.vy * subDt;

            if (b.x - BALL_R < WALL_PAD) {
              b.x = WALL_PAD + BALL_R;
              b.vx = Math.abs(b.vx);
              brickBlitzAudio.bounce();
            } else if (b.x + BALL_R > LOGICAL_W - WALL_PAD) {
              b.x = LOGICAL_W - WALL_PAD - BALL_R;
              b.vx = -Math.abs(b.vx);
              brickBlitzAudio.bounce();
            }

            if (b.y - BALL_R < TOP_WALL) {
              b.y = TOP_WALL + BALL_R;
              b.vy = Math.abs(b.vy);
              brickBlitzAudio.bounce();
            }

            // Shield safety floor bounce
            if (eng.shieldTimer > 0 && b.vy > 0 && b.y + BALL_R >= SHIELD_Y) {
              b.y = SHIELD_Y - BALL_R - 1;
              b.vy = -Math.abs(b.vy);
              spawnParticles(b.x, SHIELD_Y, '#22D3EE', 6);
              brickBlitzAudio.bounce();
            }

            if (
              b.vy > 0 &&
              b.y + BALL_R >= PADDLE_Y &&
              b.y - BALL_R <= PADDLE_Y + PADDLE_H &&
              b.x + BALL_R >= pLeft &&
              b.x - BALL_R <= pRight
            ) {
              const offset = clamp((b.x - eng.paddleX) / (eng.paddleW / 2), -1, 1);
              const curSpeed = Math.hypot(b.vx, b.vy);
              const maxSpd = 740 * getSpeedMult();
              const nextSpeed = Math.min(maxSpd, Math.max(460 * getSpeedMult(), curSpeed * 1.015));
              const angle = offset * 1.12;
              b.vx = Math.sin(angle) * nextSpeed;
              b.vy = -Math.cos(angle) * nextSpeed;
              b.y = PADDLE_Y - BALL_R - 0.5;
              eng.combo = 0;
              eng.paddleRecoil = 4.5;
              if (eng.magnetTimer > 0) {
                b.caughtOffset = b.x - eng.paddleX;
                spawnParticles(b.x, PADDLE_Y, '#F472B6', 6);
              } else {
                spawnParticles(b.x, PADDLE_Y, '#FDBA74', 6);
              }
              brickBlitzAudio.bump();
            }

            for (let bi = eng.bricks.length - 1; bi >= 0; bi--) {
              const br = eng.bricks[bi];
              const cx = clamp(b.x, br.x, br.x + br.w);
              const cy = clamp(b.y, br.y, br.y + br.h);
              const dx = b.x - cx;
              const dy = b.y - cy;

              if (dx * dx + dy * dy <= BALL_R * BALL_R) {
                const isSteel = br.kind === 'steel';
                if (!b.fire || isSteel) {
                  const overlapLeft = Math.abs(b.x - br.x);
                  const overlapRight = Math.abs(b.x - (br.x + br.w));
                  const overlapTop = Math.abs(b.y - br.y);
                  const overlapBottom = Math.abs(b.y - (br.y + br.h));
                  const minX = Math.min(overlapLeft, overlapRight);
                  const minY = Math.min(overlapTop, overlapBottom);
                  if (minX < minY) {
                    b.vx = b.x < br.x + br.w / 2 ? -Math.abs(b.vx) : Math.abs(b.vx);
                  } else {
                    b.vy = b.y < br.y + br.h / 2 ? -Math.abs(b.vy) : Math.abs(b.vy);
                  }
                }

                if (Math.abs(b.vy) < 135) {
                  b.vy = b.vy >= 0 ? 155 : -155;
                }

                if (isSteel) {
                  spawnParticles(cx, cy, '#E2E8F0', 5);
                  brickBlitzAudio.bounce();
                  break;
                }

                br.hp -= b.fire ? 2 : 1;
                if (br.hp <= 0) {
                  eng.shakeTimer = Math.max(eng.shakeTimer, b.fire ? 0.1 : 0.045);
                  destroyBrick(bi);
                } else {
                  spawnParticles(cx, cy, br.highlight, 5);
                  brickBlitzAudio.bounce();
                }

                if (!b.fire) break;
              }
            }
          }
        }

        eng.balls = eng.balls.filter((b) => b.y - BALL_R <= LOGICAL_H + 16);

        if (eng.balls.length === 0) {
          eng.lives -= 1;
          eng.combo = 0;
          eng.wideTimer = 0;
          eng.fireTimer = 0;
          eng.laserTimer = 0;
          eng.shieldTimer = 0;
          eng.slowTimer = 0;
          eng.magnetTimer = 0;
          eng.paddleW = BASE_PADDLE_W;
          eng.lasers = [];
          brickBlitzAudio.miss();
          if (eng.lives <= 0) {
            finishGame(false);
            return;
          } else {
            const mult = getSpeedMult();
            const lvlBoost = Math.min(110, (eng.level - 1) * 10);
            eng.attached = true;
            eng.balls = [
              {
                x: eng.paddleX,
                y: PADDLE_Y - BALL_R - 2,
                vx: (255 + lvlBoost * 0.5) * mult,
                vy: (-435 - lvlBoost) * mult,
                fire: false,
                caughtOffset: null,
                trail: [],
              },
            ];
            syncHud();
          }
        }
      }

      // Check Level Clear (ignore indestructible steel bricks)
      const remainingBreakable = eng.bricks.some((br) => br.kind !== 'steel');
      if (!remainingBreakable) {
        brickBlitzAudio.score();
        eng.score += 300 * eng.level;
        const nextLevel = eng.level + 1;
        if (nextLevel <= CAMPAIGN_LEVELS) {
          const savedMax = saveBrickBlitzMaxUnlocked(nextLevel);
          setMaxUnlockedLevel(savedMax);
        }
        if (playModeRef.current === 'campaign' && nextLevel > CAMPAIGN_LEVELS) {
          finishGame(true);
          return;
        }
        loadLevel(nextLevel, true);
        spawnRing(LOGICAL_W / 2, LOGICAL_H / 2, 220, '#FACC15');
      }

      hudAcc += dt;
      if (hudAcc >= 0.1) {
        hudAcc = 0;
        syncHud();
      }
    };

    const draw = () => {
      const eng = engineRef.current;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Subtle camera shake
      if (eng.shakeTimer > 0) {
        const mag = Math.min(6, eng.shakeTimer * 52);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // Deep arena backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      bgGrad.addColorStop(0, '#070B14');
      bgGrad.addColorStop(0.55, '#0B1220');
      bgGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-10, -10, LOGICAL_W + 20, LOGICAL_H + 20);

      // Subtle blueprint grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = WALL_PAD; gx <= LOGICAL_W - WALL_PAD; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, TOP_WALL);
        ctx.lineTo(gx, LOGICAL_H);
        ctx.stroke();
      }
      for (let gy = TOP_WALL; gy <= LOGICAL_H; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(WALL_PAD, gy);
        ctx.lineTo(LOGICAL_W - WALL_PAD, gy);
        ctx.stroke();
      }

      // Arena walls
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, 0, WALL_PAD, LOGICAL_H);
      ctx.fillRect(LOGICAL_W - WALL_PAD, 0, WALL_PAD, LOGICAL_H);
      ctx.fillRect(0, 0, LOGICAL_W, TOP_WALL);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(WALL_PAD - 2, TOP_WALL, 2, LOGICAL_H - TOP_WALL);
      ctx.fillRect(LOGICAL_W - WALL_PAD, TOP_WALL, 2, LOGICAL_H - TOP_WALL);
      ctx.fillRect(WALL_PAD - 2, TOP_WALL - 2, LOGICAL_W - WALL_PAD * 2 + 4, 2);

      // Bricks
      for (const br of eng.bricks) {
        drawRoundRect(ctx, br.x, br.y, br.w, br.h, 5);
        ctx.fillStyle = br.color;
        ctx.fill();

        // Top bevel highlight
        ctx.fillStyle = br.highlight;
        ctx.globalAlpha = 0.35;
        drawRoundRect(ctx, br.x + 2, br.y + 2, br.w - 4, Math.max(4, br.h * 0.34), 3);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Border
        ctx.strokeStyle =
          br.kind === 'steel'
            ? '#94A3B8'
            : br.kind === 'gold'
            ? '#FEF08A'
            : br.kind === 'power'
            ? '#67E8F9'
            : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = br.kind === 'gold' || br.kind === 'power' ? 1.8 : 1;
        drawRoundRect(ctx, br.x + 0.5, br.y + 0.5, br.w - 1, br.h - 1, 5);
        ctx.stroke();

        if (br.kind === 'steel') {
          // Corner rivets
          ctx.fillStyle = '#CBD5E1';
          ctx.beginPath();
          ctx.arc(br.x + 7, br.y + 6, 1.8, 0, Math.PI * 2);
          ctx.arc(br.x + br.w - 7, br.y + 6, 1.8, 0, Math.PI * 2);
          ctx.arc(br.x + 7, br.y + br.h - 6, 1.8, 0, Math.PI * 2);
          ctx.arc(br.x + br.w - 7, br.y + br.h - 6, 1.8, 0, Math.PI * 2);
          ctx.fill();
        } else if (br.kind === 'power') {
          ctx.fillStyle = '#083344';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', br.x + br.w / 2, br.y + br.h / 2 + 0.5);
        } else if (br.kind === 'gold') {
          ctx.fillStyle = '#713F12';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('◆', br.x + br.w / 2, br.y + br.h / 2 + 0.5);
        } else if (br.hp > 1) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${br.hp}`, br.x + br.w / 2, br.y + br.h / 2 + 0.5);
        }

        // Crack line on damaged bricks
        if (br.kind === 'normal' && br.hp < br.maxHp) {
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(br.x + br.w * 0.28, br.y + 3);
          ctx.lineTo(br.x + br.w * 0.45, br.y + br.h * 0.52);
          ctx.lineTo(br.x + br.w * 0.62, br.y + br.h - 3);
          ctx.stroke();
        }
      }

      // Shield bar
      if (eng.shieldTimer > 0) {
        ctx.save();
        const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.012);
        ctx.fillStyle = `rgba(34, 211, 238, ${0.42 * pulse})`;
        ctx.fillRect(WALL_PAD, SHIELD_Y - 3, LOGICAL_W - WALL_PAD * 2, 6);
        ctx.fillStyle = '#67E8F9';
        ctx.fillRect(WALL_PAD, SHIELD_Y - 1, LOGICAL_W - WALL_PAD * 2, 2);
        ctx.restore();
      }

      // Power-Up Drops
      for (const d of eng.drops) {
        const meta = POWER_META[d.type];
        drawRoundRect(ctx, d.x, d.y, d.w, d.h, 8);
        ctx.fillStyle = meta.bg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 9.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.label, d.x + d.w / 2, d.y + d.h / 2 + 0.5);
      }

      // Laser Bolts
      ctx.fillStyle = '#FB7185';
      for (const l of eng.lasers) {
        ctx.fillRect(l.x - 2, l.y - 10, 4, 14);
        ctx.fillStyle = '#FFF1F2';
        ctx.fillRect(l.x - 1, l.y - 8, 2, 10);
        ctx.fillStyle = '#FB7185';
      }

      // Paddle
      const py = PADDLE_Y + eng.paddleRecoil;
      const pLeft = eng.paddleX - eng.paddleW / 2;
      const paddleGrad = ctx.createLinearGradient(pLeft, py, pLeft, py + PADDLE_H);
      if (eng.laserTimer > 0) {
        paddleGrad.addColorStop(0, '#FB7185');
        paddleGrad.addColorStop(1, '#BE123C');
      } else if (eng.magnetTimer > 0) {
        paddleGrad.addColorStop(0, '#F472B6');
        paddleGrad.addColorStop(1, '#9D174D');
      } else if (eng.wideTimer > 0) {
        paddleGrad.addColorStop(0, '#38BDF8');
        paddleGrad.addColorStop(1, '#0369A1');
      } else {
        paddleGrad.addColorStop(0, '#F8FAFC');
        paddleGrad.addColorStop(1, '#94A3B8');
      }
      drawRoundRect(ctx, pLeft, py, eng.paddleW, PADDLE_H, 8);
      ctx.fillStyle = paddleGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Center core accent
      ctx.fillStyle = eng.fireTimer > 0 ? '#F97316' : '#38BDF8';
      drawRoundRect(ctx, eng.paddleX - 18, py + 4, 36, PADDLE_H - 8, 4);
      ctx.fill();

      // Laser turrets when active
      if (eng.laserTimer > 0) {
        const off = eng.paddleW * 0.38;
        ctx.fillStyle = '#FDA4AF';
        ctx.fillRect(eng.paddleX - off - 4, py - 7, 8, 8);
        ctx.fillRect(eng.paddleX + off - 4, py - 7, 8, 8);
      }

      // Balls & trails
      for (const b of eng.balls) {
        for (let t = b.trail.length - 1; t >= 0; t--) {
          const tp = b.trail[t];
          const ratio = 1 - t / Math.max(1, b.trail.length);
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, BALL_R * (0.35 + ratio * 0.55), 0, Math.PI * 2);
          ctx.fillStyle = b.fire
            ? `rgba(249, 115, 22, ${ratio * 0.36})`
            : `rgba(56, 189, 248, ${ratio * 0.28})`;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
        ctx.fillStyle = b.fire ? '#F97316' : '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = b.fire ? '#FEF08A' : '#38BDF8';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Specular glint
        ctx.beginPath();
        ctx.arc(b.x - 2.8, b.y - 2.8, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fill();
      }

      // Shock rings
      for (const rg of eng.rings) {
        ctx.save();
        ctx.globalAlpha = clamp(rg.life / rg.maxLife, 0, 1);
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Particles
      for (const pt of eng.particles) {
        ctx.save();
        ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
        ctx.restore();
      }

      // Floating Popups
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const pop of eng.popups) {
        ctx.save();
        ctx.globalAlpha = clamp(pop.life / pop.maxLife, 0, 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      // Launch hint when ball is attached
      if (eng.state === 'PLAYING' && eng.attached) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          'TIPPEN / LEERTASTE ZUM STARTEN',
          LOGICAL_W / 2,
          PADDLE_Y - 34
        );
      }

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
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        if (engineRef.current.state === 'PLAYING') {
          e.preventDefault();
        }
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        if (engineRef.current.state === 'PLAYING') {
          engineRef.current.launchOrShoot();
        }
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (engineRef.current.state === 'PLAYING' || engineRef.current.state === 'PAUSED') {
          e.preventDefault();
          engineRef.current.togglePause();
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
  }, []);

  // Letterboxing-aware pointer mapping for object-contain canvas
  const toLogicalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = Math.min(
      Math.max(1, rect.width) / LOGICAL_W,
      Math.max(1, rect.height) / LOGICAL_H
    );
    const drawnW = LOGICAL_W * scale;
    const drawnH = LOGICAL_H * scale;
    const offsetX = (rect.width - drawnW) / 2;
    const offsetY = (rect.height - drawnH) / 2;
    const x = (e.clientX - rect.left - offsetX) / scale;
    const y = (e.clientY - rect.top - offsetY) / scale;
    return { x, y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    if (eng.state !== 'PLAYING') return;
    const { x } = toLogicalCoords(e);
    eng.paddleX = clamp(
      x,
      WALL_PAD + eng.paddleW / 2,
      LOGICAL_W - WALL_PAD - eng.paddleW / 2
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    if (eng.state !== 'PLAYING') return;
    const { x } = toLogicalCoords(e);
    eng.paddleX = clamp(
      x,
      WALL_PAD + eng.paddleW / 2,
      LOGICAL_W - WALL_PAD - eng.paddleW / 2
    );
    eng.launchOrShoot();
  };

  const handleBack = useCallback(() => {
    const eng = engineRef.current;
    if (eng.state === 'PLAYING' || eng.state === 'PAUSED') {
      eng.recordCurrentRun(false);
    }
    onBackToHub();
  }, [onBackToHub]);

  const activePowerups: Array<{ key: string; label: string; left: number; bg: string }> = [];
  if (hud.wideLeft > 0) activePowerups.push({ key: 'wide', label: 'BREIT', left: hud.wideLeft, bg: POWER_META.wide.bg });
  if (hud.fireLeft > 0) activePowerups.push({ key: 'fire', label: 'FEUER', left: hud.fireLeft, bg: POWER_META.fire.bg });
  if (hud.laserLeft > 0) activePowerups.push({ key: 'laser', label: 'LASER', left: hud.laserLeft, bg: POWER_META.laser.bg });
  if (hud.shieldLeft > 0) activePowerups.push({ key: 'shield', label: 'SCHILD', left: hud.shieldLeft, bg: POWER_META.shield.bg });
  if (hud.slowLeft > 0) activePowerups.push({ key: 'slow', label: 'SLOW', left: hud.slowLeft, bg: POWER_META.slow.bg });
  if (hud.magnetLeft > 0) activePowerups.push({ key: 'magnet', label: 'MAGNET', left: hud.magnetLeft, bg: POWER_META.magnet.bg });

  return (
    <div
      ref={containerRef}
      className={`w-full flex flex-col gap-3 ${
        isFullscreen ? 'fixed inset-0 z-50 h-[100dvh] bg-[#070B14] p-3 sm:p-4 justify-between' : ''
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
            <span className="text-sm font-bold text-white leading-tight">Brick Blitz</span>
            <span className="text-[11px] text-slate-400 leading-tight">
              Level {hud.level} · {hud.levelName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <div>
              <span className="text-xs text-slate-400 mr-1.5">Punkte</span>
              <span className="font-mono text-lg sm:text-xl font-bold tabular-nums text-white">
                {hud.score}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-400 mr-1.5">Rekord</span>
              <span className="font-mono text-base sm:text-lg font-bold tabular-nums text-amber-300">
                {Math.max(bestScore, hud.score)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-400 mr-1.5">Leben</span>
              <span className="font-mono text-base sm:text-lg font-bold tabular-nums text-rose-400">
                {'♥'.repeat(Math.max(0, Math.min(6, hud.lives)))}
              </span>
            </div>
            {hud.combo > 1 && (
              <div>
                <span className="text-xs text-slate-400 mr-1.5">Combo</span>
                <span className="font-mono text-base sm:text-lg font-bold tabular-nums text-[#F59E0B]">
                  x{hud.combo}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
            <button
              type="button"
              onClick={() => engineRef.current.togglePause()}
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
            onClick={() => setShowTouchControls((v) => !v)}
            aria-label="Touch-Steuerung umschalten"
            className={`p-2 border rounded-lg transition-colors cursor-pointer ${
              showTouchControls
                ? 'bg-orange-600/20 border-orange-500/40 text-orange-300'
                : 'bg-[#0E1218] hover:bg-slate-800 text-slate-300 border-white/10'
            }`}
          >
            <Gamepad2 className="w-4 h-4" aria-hidden="true" />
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
              brickBlitzAudio.click();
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

      {/* Main Arena */}
      <div
        className={`relative w-full bg-[#070B14] rounded-xl overflow-hidden border border-white/10 touch-none ${
          isFullscreen ? 'flex-1 min-h-0' : 'aspect-[16/9]'
        }`}
      >
        <canvas
          ref={canvasRef}
          data-touch-control="true"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          className="w-full h-full object-contain block cursor-crosshair touch-none"
        />

        {/* Active Power-Up Timer Strip */}
        {gameState === 'PLAYING' && activePowerups.length > 0 && (
          <div className="pointer-events-none absolute top-3 left-6 flex flex-wrap items-center gap-1.5 z-10">
            {activePowerups.map((p) => (
              <span
                key={p.key}
                style={{ backgroundColor: p.bg }}
                className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold text-white border border-white/25 tabular-nums"
              >
                {p.label} {p.left}s
              </span>
            ))}
          </div>
        )}

        {/* Touch Controls */}
        {gameState === 'PLAYING' && showTouchControls && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 sm:bottom-3.5 px-3 sm:px-5 flex items-center justify-between gap-2 z-10">
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                data-touch-control="true"
                onPointerDown={() => {
                  btnMoveRef.current.left = true;
                }}
                onPointerUp={() => {
                  btnMoveRef.current.left = false;
                }}
                onPointerLeave={() => {
                  btnMoveRef.current.left = false;
                }}
                onPointerCancel={() => {
                  btnMoveRef.current.left = false;
                }}
                aria-label="Links"
                className="w-11 h-11 rounded-xl bg-[#0E1218]/90 border border-white/15 text-slate-200 flex items-center justify-center active:bg-orange-600 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-touch-control="true"
                onPointerDown={() => {
                  btnMoveRef.current.right = true;
                }}
                onPointerUp={() => {
                  btnMoveRef.current.right = false;
                }}
                onPointerLeave={() => {
                  btnMoveRef.current.right = false;
                }}
                onPointerCancel={() => {
                  btnMoveRef.current.right = false;
                }}
                aria-label="Rechts"
                className="w-11 h-11 rounded-xl bg-[#0E1218]/90 border border-white/15 text-slate-200 flex items-center justify-center active:bg-orange-600 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              data-touch-control="true"
              onClick={() => engineRef.current.launchOrShoot()}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F97316]/90 hover:bg-[#EA580C] border border-orange-300/60 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hud.laserLeft > 0 ? 'Laser' : 'Start / Schuss'}</span>
            </button>
          </div>
        )}

        {/* Title Menu Overlay */}
        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-[#070B14]/88 flex items-center justify-center p-4 sm:p-6 z-20 overflow-y-auto">
            <div className="bg-[#141B29] border border-white/15 rounded-2xl p-5 sm:p-7 max-w-xl w-full flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                    Brick Blitz
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    12 handgebaute Level · 8 Power-Ups · Kampagne &amp; Endlos-Modus
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-[10px] text-slate-400 uppercase">Rekord</div>
                  <div className="text-lg font-bold text-amber-300">{bestScore}</div>
                </div>
              </div>

              {/* Mode & Speed */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">Modus</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['campaign', 'endless'] as BrickBlitzMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          brickBlitzAudio.click();
                          setPlayMode(m);
                        }}
                        className={`py-2 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          playMode === m
                            ? 'bg-orange-600 border-orange-400 text-white'
                            : 'bg-[#0B111C] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {m === 'campaign' ? 'Kampagne' : 'Endlos'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">Tempo</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['normal', 'turbo'] as SpeedTier[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          brickBlitzAudio.click();
                          setSpeedTier(t);
                        }}
                        className={`py-2 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          speedTier === t
                            ? 'bg-sky-600 border-sky-400 text-white'
                            : 'bg-[#0B111C] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {t === 'normal' ? 'Normal' : 'Turbo'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Level Selector */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-semibold">Start-Level wählen</span>
                  <span className="font-mono text-slate-300">
                    {startLevel}: {getLevelInfo(startLevel).name}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {LEVEL_BLUEPRINTS.map((bp, idx) => {
                    const lvl = idx + 1;
                    const unlocked = lvl <= maxUnlockedLevel;
                    const active = startLevel === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={!unlocked}
                        title={unlocked ? `${lvl}. ${bp.name}` : 'Noch gesperrt'}
                        onClick={() => {
                          brickBlitzAudio.click();
                          setStartLevel(lvl);
                        }}
                        className={`py-2 rounded-lg border text-xs font-mono font-bold flex items-center justify-center gap-1 transition-colors ${
                          !unlocked
                            ? 'bg-[#0B111C]/60 border-white/5 text-slate-600 cursor-not-allowed'
                            : active
                            ? 'bg-orange-600 border-orange-300 text-white cursor-pointer'
                            : 'bg-[#0B111C] border-white/10 text-slate-200 hover:border-white/30 cursor-pointer'
                        }`}
                      >
                        {unlocked ? lvl : <Lock className="w-3 h-3" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  brickBlitzAudio.click();
                  engineRef.current.startRun(startLevel);
                }}
                className="w-full py-3 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-bold rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Spiel starten (Level {startLevel})</span>
              </button>
            </div>
          </div>
        )}

        {/* Pause Overlay */}
        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#070B14]/82 flex items-center justify-center p-6 z-20">
            <div className="bg-[#141B29] border border-white/15 rounded-2xl p-6 max-w-sm w-full flex flex-col gap-4 text-center">
              <h3 className="font-display text-2xl font-bold text-white">Pause</h3>
              <p className="text-xs text-slate-400">
                Level {hud.level}: {hud.levelName} · {hud.score} Punkte
              </p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current.togglePause()}
                  className="w-full py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Weiterspielen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current.recordCurrentRun(false);
                    engineRef.current.startRun(startLevel);
                  }}
                  className="w-full py-2.5 bg-[#0B111C] hover:bg-slate-800 text-slate-200 border border-white/10 text-sm font-semibold rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Neu starten</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current.recordCurrentRun(false);
                    engineRef.current.state = 'TITLE_MENU';
                    setGameState('TITLE_MENU');
                  }}
                  className="w-full py-2 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  Zurück zum Level-Menü
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over / Victory Overlay */}
        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#070B14]/88 flex items-center justify-center p-6 z-20">
            <div className="bg-[#141B29] border border-white/15 rounded-2xl p-6 sm:p-8 max-w-md w-full flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-lg bg-[#F97316]/15 border border-[#F97316]/30 flex items-center justify-center text-[#F97316]">
                  <Trophy className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    {hud.won ? 'Kampagne gemeistert!' : 'Spiel vorbei'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isNewBest ? 'Neuer lokaler Rekord gespeichert' : 'Lokal gespeichert'}
                    {lastXp > 0 ? ` · +${lastXp} XP` : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 bg-[#0B111C] p-4 rounded-lg border border-white/10">
                <div>
                  <div className="text-xs text-slate-400">Punkte</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-white">{hud.score}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Level</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-sky-400">
                    {hud.level}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Steine</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-[#F59E0B]">
                    {hud.bricksBroken}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current.startRun(startLevel)}
                  className="flex-1 py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Nochmal spielen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current.state = 'TITLE_MENU';
                    setGameState('TITLE_MENU');
                  }}
                  className="px-4 py-2.5 bg-[#0B111C] hover:bg-slate-800 text-slate-200 border border-white/10 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Level
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
