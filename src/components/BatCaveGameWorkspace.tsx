import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { recordDailyProgress } from '../utils/arcadeProgress';
import { batCaveAudio } from '../utils/batCaveAudio';
import { loadBatCaveProgress, recordBatCaveRun } from '../utils/storage';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

const LOGICAL_W = 960;
const LOGICAL_H = 540;
const BAT_X = 185;
const BAT_HIT_R = 14;
const BASE_SPEED = 245;

// Physics tuned for smooth hold-up / release-down control
const GRAVITY = 1080;
const LIFT_ACCEL = 2250;
const MAX_FALL_VY = 470;
const MAX_RISE_VY = -420;

type ObstacleKind = 'stalactite' | 'stalagmite' | 'floating' | 'gate';

interface CaveObstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  width: number;
  topEndY: number;
  bottomStartY: number;
  oscillateAmp: number;
  oscillatePhase: number;
  oscillateSpeed: number;
  baseTopEndY: number;
  baseBottomStartY: number;
  passed: boolean;
  crystalHue: string;
}

interface EchoOrb {
  id: number;
  x: number;
  y: number;
  r: number;
  collected: boolean;
  phase: number;
}

interface DustMote {
  x: number;
  y: number;
  r: number;
  alpha: number;
  speedMul: number;
}

interface TrailPoint {
  x: number;
  y: number;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingLabel {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface TerrainCol {
  x: number;
  topY: number;
  botY: number;
}

interface BatCaveGameWorkspaceProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBackToHub: () => void;
  onScoreRecorded?: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeSpeedForScore(score: number): number {
  // Every single point noticeably accelerates forward flight, tapering gently at high scores
  const earlyGain = Math.min(score, 35) * 9.5;
  const lateGain = Math.max(0, score - 35) * 4.5;
  return Math.min(790, BASE_SPEED + earlyGain + lateGain);
}

export const BatCaveGameWorkspace: React.FC<BatCaveGameWorkspaceProps> = ({
  soundEnabled,
  onToggleSound,
  onBackToHub,
  onScoreRecorded,
}) => {
  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => loadBatCaveProgress().bestScore);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [orbsRun, setOrbsRun] = useState(0);

  const stateRef = useRef<GameState>('TITLE_MENU');
  const holdActiveRef = useRef(false);
  const scoreRef = useRef(0);
  const orbsCollectedRef = useRef(0);
  const batYRef = useRef(LOGICAL_H * 0.5);
  const batVyRef = useRef(0);
  const wingPhaseRef = useRef(0);
  const shakeRef = useRef(0);
  const scrollDistRef = useRef(0);
  const nextIdRef = useRef(1);
  const spawnCooldownRef = useRef(0);
  const obstaclesRef = useRef<CaveObstacle[]>([]);
  const orbsRef = useRef<EchoOrb[]>([]);
  const terrainRef = useRef<TerrainCol[]>([]);
  const trailRef = useRef<TrailPoint[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const labelsRef = useRef<FloatingLabel[]>([]);
  const dustRef = useRef<DustMote[]>([]);
  const scoreRecordedRef = useRef(false);
  const onScoreRecordedRef = useRef(onScoreRecorded);
  onScoreRecordedRef.current = onScoreRecorded;

  useEffect(() => {
    batCaveAudio.setMuted(!soundEnabled);
  }, [soundEnabled]);

  // Initialize ambient dust once
  if (dustRef.current.length === 0) {
    for (let i = 0; i < 42; i++) {
      dustRef.current.push({
        x: Math.random() * LOGICAL_W,
        y: 45 + Math.random() * (LOGICAL_H - 90),
        r: 1 + Math.random() * 2.2,
        alpha: 0.15 + Math.random() * 0.45,
        speedMul: 0.25 + Math.random() * 0.55,
      });
    }
  }

  const initTerrain = useCallback(() => {
    const cols: TerrainCol[] = [];
    const step = 32;
    for (let x = -step; x <= LOGICAL_W + step * 3; x += step) {
      cols.push({
        x,
        topY: 28 + Math.sin(x * 0.015) * 10,
        botY: LOGICAL_H - 28 + Math.cos(x * 0.014) * 10,
      });
    }
    terrainRef.current = cols;
  }, []);

  const resetWorld = useCallback(() => {
    scoreRef.current = 0;
    orbsCollectedRef.current = 0;
    batYRef.current = LOGICAL_H * 0.48;
    batVyRef.current = 0;
    wingPhaseRef.current = 0;
    shakeRef.current = 0;
    scrollDistRef.current = 0;
    spawnCooldownRef.current = 120;
    obstaclesRef.current = [];
    orbsRef.current = [];
    trailRef.current = [];
    particlesRef.current = [];
    labelsRef.current = [];
    holdActiveRef.current = false;
    scoreRecordedRef.current = false;
    initTerrain();
    setScore(0);
    setOrbsRun(0);
    setSpeedMultiplier(1);
  }, [initTerrain]);

  useEffect(() => {
    initTerrain();
  }, [initTerrain]);

  const startGame = useCallback(() => {
    batCaveAudio.click();
    resetWorld();
    stateRef.current = 'PLAYING';
    setGameState('PLAYING');
  }, [resetWorld]);

  const togglePause = useCallback(() => {
    if (stateRef.current === 'PLAYING') {
      batCaveAudio.click();
      holdActiveRef.current = false;
      stateRef.current = 'PAUSED';
      setGameState('PAUSED');
    } else if (stateRef.current === 'PAUSED') {
      batCaveAudio.click();
      stateRef.current = 'PLAYING';
      setGameState('PLAYING');
    }
  }, []);

  const setHoldState = useCallback(
    (active: boolean) => {
      if (active && stateRef.current === 'TITLE_MENU') {
        resetWorld();
        stateRef.current = 'PLAYING';
        setGameState('PLAYING');
      }
      if (active && stateRef.current === 'PLAYING' && !holdActiveRef.current) {
        batCaveAudio.bounce();
        // Instant responsive lift for quick taps while holding keeps climbing smoothly
        if (batVyRef.current > -195) {
          batVyRef.current = -195;
        }
      }
      holdActiveRef.current = active;
    },
    [resetWorld]
  );

  // Keyboard support (Hold Space / ArrowUp / W to fly up, release to fall)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (stateRef.current === 'GAME_OVER' && !e.repeat) {
          startGame();
          return;
        }
        setHoldState(true);
      } else if (e.code === 'KeyP' && !e.repeat) {
        togglePause();
      } else if (e.code === 'KeyR' && !e.repeat) {
        startGame();
      } else if (e.code === 'KeyF' && !e.repeat) {
        toggleFullscreen();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        setHoldState(false);
      }
    };
    const onBlur = () => setHoldState(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [setHoldState, startGame, toggleFullscreen, togglePause]);

  // Spawn varied cave obstacles scaled gently with current score
  const spawnObstacle = useCallback((currentScore: number) => {
    const id = nextIdRef.current++;
    const x = LOGICAL_W + 70;
    const difficulty = clamp(currentScore / 45, 0, 1);
    const crystals = ['#F59E0B', '#A855F7', '#38BDF8', '#FB7185'];
    const crystalHue = crystals[id % crystals.length];

    // Gap tightens smoothly from ~215px down to ~145px
    const gapSize = Math.round(215 - difficulty * 68);
    const minTop = 44;
    const maxBot = LOGICAL_H - 44;

    // Unlock more varied obstacle patterns as score progresses
    const roll = Math.random();
    let kind: ObstacleKind = 'stalactite';
    if (currentScore >= 4 && roll > 0.62) {
      kind = 'gate';
    } else if (currentScore >= 2 && roll > 0.38) {
      kind = 'floating';
    } else if (roll > 0.2) {
      kind = 'stalagmite';
    }

    const canOscillate = currentScore >= 7 && Math.random() < 0.35 + difficulty * 0.25;
    const oscAmp = canOscillate ? 18 + Math.random() * 20 : 0;
    const oscSpeed = 2.0 + Math.random() * 1.4;
    const oscPhase = Math.random() * Math.PI * 2;

    if (kind === 'stalactite') {
      const len = 135 + Math.random() * (135 + difficulty * 65);
      const topEndY = clamp(minTop + len, 130, LOGICAL_H - 155);
      obstaclesRef.current.push({
        id,
        kind,
        x,
        width: 56 + Math.random() * 22,
        topEndY,
        bottomStartY: LOGICAL_H,
        baseTopEndY: topEndY,
        baseBottomStartY: LOGICAL_H,
        oscillateAmp: oscAmp * 0.6,
        oscillatePhase: oscPhase,
        oscillateSpeed: oscSpeed,
        passed: false,
        crystalHue,
      });
      if (Math.random() < 0.55) {
        orbsRef.current.push({
          id: nextIdRef.current++,
          x: x + 28,
          y: clamp(topEndY + 70, 120, LOGICAL_H - 80),
          r: 12,
          collected: false,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (kind === 'stalagmite') {
      const len = 135 + Math.random() * (135 + difficulty * 65);
      const bottomStartY = clamp(maxBot - len, 155, LOGICAL_H - 130);
      obstaclesRef.current.push({
        id,
        kind,
        x,
        width: 56 + Math.random() * 22,
        topEndY: 0,
        bottomStartY,
        baseTopEndY: 0,
        baseBottomStartY: bottomStartY,
        oscillateAmp: oscAmp * 0.6,
        oscillatePhase: oscPhase,
        oscillateSpeed: oscSpeed,
        passed: false,
        crystalHue,
      });
      if (Math.random() < 0.55) {
        orbsRef.current.push({
          id: nextIdRef.current++,
          x: x + 28,
          y: clamp(bottomStartY - 70, 80, LOGICAL_H - 120),
          r: 12,
          collected: false,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (kind === 'floating') {
      const blockH = 95 + Math.random() * (75 + difficulty * 45);
      const center = 145 + Math.random() * (LOGICAL_H - 290);
      const topEndY = clamp(center - blockH * 0.5, 95, LOGICAL_H - 210);
      const bottomStartY = clamp(topEndY + blockH, topEndY + 80, LOGICAL_H - 95);
      obstaclesRef.current.push({
        id,
        kind,
        x,
        width: 58 + Math.random() * 24,
        topEndY,
        bottomStartY,
        baseTopEndY: topEndY,
        baseBottomStartY: bottomStartY,
        oscillateAmp: oscAmp,
        oscillatePhase: oscPhase,
        oscillateSpeed: oscSpeed,
        passed: false,
        crystalHue,
      });
      const putAbove = topEndY > 150 && (bottomStartY > LOGICAL_H - 150 || Math.random() < 0.5);
      if (Math.random() < 0.65) {
        orbsRef.current.push({
          id: nextIdRef.current++,
          x: x + 30,
          y: putAbove ? topEndY - 46 : bottomStartY + 46,
          r: 12,
          collected: false,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else {
      // Gate: top stalactite + bottom stalagmite with guaranteed navigable gap
      const gapCenter = 135 + Math.random() * (LOGICAL_H - 270);
      const topEndY = clamp(gapCenter - gapSize * 0.5, 75, LOGICAL_H - gapSize - 75);
      const bottomStartY = topEndY + gapSize;
      obstaclesRef.current.push({
        id,
        kind,
        x,
        width: 62,
        topEndY,
        bottomStartY,
        baseTopEndY: topEndY,
        baseBottomStartY: bottomStartY,
        oscillateAmp: oscAmp * 0.7,
        oscillatePhase: oscPhase,
        oscillateSpeed: oscSpeed,
        passed: false,
        crystalHue,
      });
      if (Math.random() < 0.5) {
        orbsRef.current.push({
          id: nextIdRef.current++,
          x: x + 31,
          y: (topEndY + bottomStartY) * 0.5,
          r: 12,
          collected: false,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }, []);

  // Main requestAnimationFrame loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const triggerCrash = () => {
      if (stateRef.current !== 'PLAYING') return;
      stateRef.current = 'GAME_OVER';
      setGameState('GAME_OVER');
      holdActiveRef.current = false;
      shakeRef.current = 14;
      batCaveAudio.miss();

      for (let i = 0; i < 28; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 260;
        particlesRef.current.push({
          x: BAT_X,
          y: batYRef.current,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2.5 + Math.random() * 4.5,
          color: i % 2 === 0 ? '#A855F7' : '#F59E0B',
          life: 0.55 + Math.random() * 0.35,
          maxLife: 0.9,
        });
      }

      if (!scoreRecordedRef.current) {
        scoreRecordedRef.current = true;
        const finalScore = scoreRef.current;
        const mult = Number((computeSpeedForScore(finalScore) / BASE_SPEED).toFixed(2));
        const { progress } = recordBatCaveRun({
          score: finalScore,
          speedMultiplier: mult,
          orbsCollected: orbsCollectedRef.current,
        });
        setBestScore(progress.bestScore);
        const bonusXp = Math.min(80, Math.max(5, Math.round(finalScore * 2.5)));
        recordDailyProgress({
          addBatcaveRuns: 1,
          batcaveScore: finalScore,
          bonusXp,
          bonusReason: `Bat Cave (${finalScore} Pkt)`,
        });
        onScoreRecordedRef.current?.();
      }
    };

    const addPoints = (
      pts: number,
      labelText: string,
      labelColor: string,
      x: number,
      y: number
    ) => {
      scoreRef.current += pts;
      const nextScore = scoreRef.current;
      setScore(nextScore);
      const mult = Number((computeSpeedForScore(nextScore) / BASE_SPEED).toFixed(2));
      setSpeedMultiplier(mult);
      labelsRef.current.push({
        x,
        y,
        text: labelText,
        color: labelColor,
        life: 0.75,
        maxLife: 0.75,
      });
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const curState = stateRef.current;
      const currentSpeed = computeSpeedForScore(scoreRef.current);

      if (curState === 'PLAYING') {
        // Bat vertical physics: hold = accelerate up, release = fall down
        if (holdActiveRef.current) {
          batVyRef.current -= LIFT_ACCEL * dt;
          batVyRef.current = Math.max(MAX_RISE_VY, batVyRef.current);
          wingPhaseRef.current += dt * 22;
        } else {
          batVyRef.current += GRAVITY * dt;
          batVyRef.current = Math.min(MAX_FALL_VY, batVyRef.current);
          wingPhaseRef.current += dt * 8;
        }

        batYRef.current += batVyRef.current * dt;
        scrollDistRef.current += currentSpeed * dt;

        // Bat wing trail
        trailRef.current.push({
          x: BAT_X - 10,
          y: batYRef.current,
          life: 0.32,
        });
        for (let i = trailRef.current.length - 1; i >= 0; i--) {
          trailRef.current[i].x -= currentSpeed * dt;
          trailRef.current[i].life -= dt;
          if (trailRef.current[i].life <= 0) trailRef.current.splice(i, 1);
        }

        // Scroll cave ceiling/floor terrain
        const terrain = terrainRef.current;
        for (let i = 0; i < terrain.length; i++) {
          terrain[i].x -= currentSpeed * dt;
        }
        while (terrain.length > 0 && terrain[0].x < -64) {
          terrain.shift();
          const last = terrain[terrain.length - 1];
          const nx = last.x + 32;
          const phase = (scrollDistRef.current + nx) * 0.008;
          terrain.push({
            x: nx,
            topY: 24 + Math.sin(phase) * 11 + Math.sin(phase * 2.7) * 5,
            botY: LOGICAL_H - 24 + Math.cos(phase * 0.9) * 11 + Math.sin(phase * 2.3) * 5,
          });
        }

        // Dust motes
        for (const d of dustRef.current) {
          d.x -= currentSpeed * d.speedMul * dt;
          if (d.x < -8) {
            d.x = LOGICAL_W + 8;
            d.y = 45 + Math.random() * (LOGICAL_H - 90);
          }
        }

        // Spawn obstacles at spacing that stays fair even as speed climbs
        spawnCooldownRef.current -= currentSpeed * dt;
        if (spawnCooldownRef.current <= 0) {
          spawnObstacle(scoreRef.current);
          const minGapPx = 285 + Math.min(130, scoreRef.current * 2.4);
          spawnCooldownRef.current = minGapPx + Math.random() * 115;
        }

        // Update obstacles & check collisions
        for (let i = obstaclesRef.current.length - 1; i >= 0; i--) {
          const ob = obstaclesRef.current[i];
          ob.x -= currentSpeed * dt;

          if (ob.oscillateAmp > 0) {
            ob.oscillatePhase += ob.oscillateSpeed * dt;
            const offset = Math.sin(ob.oscillatePhase) * ob.oscillateAmp;
            if (ob.kind === 'stalactite') {
              ob.topEndY = ob.baseTopEndY + offset;
            } else if (ob.kind === 'stalagmite') {
              ob.bottomStartY = ob.baseBottomStartY + offset;
            } else {
              ob.topEndY = ob.baseTopEndY + offset;
              ob.bottomStartY = ob.baseBottomStartY + offset;
            }
          }

          // Score when bat passes obstacle center
          if (!ob.passed && ob.x + ob.width * 0.5 < BAT_X) {
            ob.passed = true;
            batCaveAudio.score();
            addPoints(1, '+1', '#FDE68A', BAT_X + 18, batYRef.current - 26);
          }

          // Fair collision check against bat circle
          const bx = BAT_X;
          const by = batYRef.current;
          const br = BAT_HIT_R;
          const insetX = 8;

          if (bx + br > ob.x + insetX && bx - br < ob.x + ob.width - insetX) {
            if (ob.kind === 'stalactite') {
              const t = clamp((by - 20) / Math.max(1, ob.topEndY - 20), 0, 1);
              const halfW = ob.width * 0.5 * (1 - t * 0.72);
              const cx = ob.x + ob.width * 0.5;
              if (by - br < ob.topEndY && Math.abs(bx - cx) < halfW + br * 0.75) {
                triggerCrash();
              }
            } else if (ob.kind === 'stalagmite') {
              const t = clamp(
                (LOGICAL_H - 20 - by) / Math.max(1, LOGICAL_H - 20 - ob.bottomStartY),
                0,
                1
              );
              const halfW = ob.width * 0.5 * (1 - t * 0.72);
              const cx = ob.x + ob.width * 0.5;
              if (by + br > ob.bottomStartY && Math.abs(bx - cx) < halfW + br * 0.75) {
                triggerCrash();
              }
            } else if (ob.kind === 'floating') {
              if (by + br > ob.topEndY + 4 && by - br < ob.bottomStartY - 4) {
                triggerCrash();
              }
            } else if (ob.kind === 'gate') {
              if (by - br < ob.topEndY - 3 || by + br > ob.bottomStartY + 3) {
                triggerCrash();
              }
            }
          }

          if (ob.x + ob.width < -90) {
            obstaclesRef.current.splice(i, 1);
          }
        }

        // Update collectible crystal orbs (+2 bonus points!)
        for (let i = orbsRef.current.length - 1; i >= 0; i--) {
          const orb = orbsRef.current[i];
          orb.x -= currentSpeed * dt;
          orb.phase += dt * 4.5;
          if (!orb.collected) {
            const dx = orb.x - BAT_X;
            const dy = orb.y - batYRef.current;
            if (dx * dx + dy * dy <= (orb.r + BAT_HIT_R + 6) ** 2) {
              orb.collected = true;
              orbsCollectedRef.current += 1;
              setOrbsRun(orbsCollectedRef.current);
              batCaveAudio.swish();
              addPoints(2, '+2 Kristall!', '#F59E0B', orb.x, orb.y - 12);
              for (let p = 0; p < 10; p++) {
                const a = Math.random() * Math.PI * 2;
                const s = 50 + Math.random() * 130;
                particlesRef.current.push({
                  x: orb.x,
                  y: orb.y,
                  vx: Math.cos(a) * s,
                  vy: Math.sin(a) * s,
                  r: 2 + Math.random() * 3,
                  color: '#FBBF24',
                  life: 0.4,
                  maxLife: 0.4,
                });
              }
            }
          }
          if (orb.collected || orb.x < -50) {
            orbsRef.current.splice(i, 1);
          }
        }

        // Cave ceiling & floor collision
        let localTop = 30;
        let localBot = LOGICAL_H - 30;
        for (const col of terrain) {
          if (Math.abs(col.x - BAT_X) < 34) {
            localTop = Math.max(localTop, col.topY);
            localBot = Math.min(localBot, col.botY);
          }
        }
        if (batYRef.current - BAT_HIT_R <= localTop || batYRef.current + BAT_HIT_R >= localBot) {
          triggerCrash();
        }
      } else if (curState === 'TITLE_MENU') {
        wingPhaseRef.current += dt * 10;
        batYRef.current = LOGICAL_H * 0.48 + Math.sin(now * 0.0035) * 14;
      }

      // Particles & floating labels always tick
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particlesRef.current.splice(i, 1);
      }
      for (let i = labelsRef.current.length - 1; i >= 0; i--) {
        const lb = labelsRef.current[i];
        lb.y -= 36 * dt;
        lb.life -= dt;
        if (lb.life <= 0) labelsRef.current.splice(i, 1);
      }
      if (shakeRef.current > 0) {
        shakeRef.current = Math.max(0, shakeRef.current - dt * 36);
      }

      // Render Canvas
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        ctx.save();
        if (shakeRef.current > 0) {
          ctx.translate(
            (Math.random() - 0.5) * shakeRef.current,
            (Math.random() - 0.5) * shakeRef.current
          );
        }

        // Deep cavern gradient sky
        const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
        bgGrad.addColorStop(0, '#070A12');
        bgGrad.addColorStop(0.5, '#121829');
        bgGrad.addColorStop(1, '#090D16');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

        // Far parallax cave silhouettes
        const farShift = (scrollDistRef.current * 0.18) % 240;
        ctx.fillStyle = 'rgba(26, 34, 54, 0.55)';
        for (let x = -farShift - 240; x < LOGICAL_W + 240; x += 240) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + 65, 115);
          ctx.lineTo(x + 125, 52);
          ctx.lineTo(x + 185, 130);
          ctx.lineTo(x + 240, 0);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(x, LOGICAL_H);
          ctx.lineTo(x + 80, LOGICAL_H - 105);
          ctx.lineTo(x + 150, LOGICAL_H - 55);
          ctx.lineTo(x + 210, LOGICAL_H - 118);
          ctx.lineTo(x + 240, LOGICAL_H);
          ctx.closePath();
          ctx.fill();
        }

        // Speed wind lines at higher speeds
        const speedRatio = (currentSpeed - BASE_SPEED) / (790 - BASE_SPEED);
        if (curState === 'PLAYING' && speedRatio > 0.05) {
          ctx.strokeStyle = `rgba(168, 85, 247, ${0.08 + speedRatio * 0.18})`;
          ctx.lineWidth = 1.5;
          for (let i = 0; i < 8; i++) {
            const ly = 65 + ((i * 61) % (LOGICAL_H - 130));
            const lx =
              LOGICAL_W - ((scrollDistRef.current * 1.4 + i * 190) % (LOGICAL_W + 180));
            ctx.beginPath();
            ctx.moveTo(lx, ly);
            ctx.lineTo(lx + 45 + speedRatio * 75, ly);
            ctx.stroke();
          }
        }

        // Ambient cavern dust motes
        for (const d of dustRef.current) {
          ctx.fillStyle = `rgba(253, 230, 138, ${d.alpha})`;
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Collectible echo crystal orbs
        for (const orb of orbsRef.current) {
          const pulse = 1 + Math.sin(orb.phase) * 0.14;
          ctx.save();
          ctx.translate(orb.x, orb.y);
          ctx.scale(pulse, pulse);
          const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, orb.r * 2.1);
          glow.addColorStop(0, 'rgba(251, 191, 36, 0.75)');
          glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, orb.r * 2.1, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FBBF24';
          ctx.strokeStyle = '#FEF3C7';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, -orb.r);
          ctx.lineTo(orb.r * 0.78, 0);
          ctx.lineTo(0, orb.r);
          ctx.lineTo(-orb.r * 0.78, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Obstacles (stalactites, stalagmites, floating rocks, dual gates)
        for (const ob of obstaclesRef.current) {
          const drawTopSpire = (endY: number) => {
            const g = ctx.createLinearGradient(ob.x, 0, ob.x + ob.width, 0);
            g.addColorStop(0, '#1E2538');
            g.addColorStop(0.55, '#333F5E');
            g.addColorStop(1, '#151A28');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(ob.x, 0);
            ctx.lineTo(ob.x + ob.width, 0);
            ctx.lineTo(ob.x + ob.width * 0.76, endY * 0.58);
            ctx.lineTo(ob.x + ob.width * 0.5, endY);
            ctx.lineTo(ob.x + ob.width * 0.24, endY * 0.62);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = ob.crystalHue;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ob.x + ob.width * 0.5, endY);
            ctx.lineTo(ob.x + ob.width * 0.5, Math.max(24, endY - 42));
            ctx.stroke();
          };

          const drawBottomSpire = (startY: number) => {
            const g = ctx.createLinearGradient(ob.x, 0, ob.x + ob.width, 0);
            g.addColorStop(0, '#1E2538');
            g.addColorStop(0.55, '#333F5E');
            g.addColorStop(1, '#151A28');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(ob.x, LOGICAL_H);
            ctx.lineTo(ob.x + ob.width, LOGICAL_H);
            ctx.lineTo(ob.x + ob.width * 0.76, startY + (LOGICAL_H - startY) * 0.42);
            ctx.lineTo(ob.x + ob.width * 0.5, startY);
            ctx.lineTo(ob.x + ob.width * 0.24, startY + (LOGICAL_H - startY) * 0.38);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = ob.crystalHue;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ob.x + ob.width * 0.5, startY);
            ctx.lineTo(ob.x + ob.width * 0.5, Math.min(LOGICAL_H - 24, startY + 42));
            ctx.stroke();
          };

          if (ob.kind === 'stalactite') {
            drawTopSpire(ob.topEndY);
          } else if (ob.kind === 'stalagmite') {
            drawBottomSpire(ob.bottomStartY);
          } else if (ob.kind === 'gate') {
            drawTopSpire(ob.topEndY);
            drawBottomSpire(ob.bottomStartY);
          } else if (ob.kind === 'floating') {
            const h = ob.bottomStartY - ob.topEndY;
            const g = ctx.createLinearGradient(ob.x, ob.topEndY, ob.x + ob.width, ob.bottomStartY);
            g.addColorStop(0, '#36415E');
            g.addColorStop(1, '#171D2E');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(ob.x + ob.width * 0.2, ob.topEndY);
            ctx.lineTo(ob.x + ob.width * 0.85, ob.topEndY + 6);
            ctx.lineTo(ob.x + ob.width, ob.topEndY + h * 0.52);
            ctx.lineTo(ob.x + ob.width * 0.75, ob.bottomStartY);
            ctx.lineTo(ob.x + ob.width * 0.18, ob.bottomStartY - 8);
            ctx.lineTo(ob.x, ob.topEndY + h * 0.45);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = ob.crystalHue;
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }

        // Cave ceiling & floor crust
        const terrain = terrainRef.current;
        if (terrain.length > 1) {
          ctx.fillStyle = '#0B0F1A';
          ctx.beginPath();
          ctx.moveTo(terrain[0].x, 0);
          for (const col of terrain) ctx.lineTo(col.x, col.topY);
          ctx.lineTo(terrain[terrain.length - 1].x, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(terrain[0].x, LOGICAL_H);
          for (const col of terrain) ctx.lineTo(col.x, col.botY);
          ctx.lineTo(terrain[terrain.length - 1].x, LOGICAL_H);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Wing flight trail
        for (let i = 1; i < trailRef.current.length; i++) {
          const p0 = trailRef.current[i - 1];
          const p1 = trailRef.current[i];
          const alpha = clamp(p1.life / 0.32, 0, 1) * 0.5;
          ctx.strokeStyle = `rgba(168, 85, 247, ${alpha})`;
          ctx.lineWidth = 3 + alpha * 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        // Draw Bat sprite (facing right!)
        ctx.save();
        ctx.translate(BAT_X, batYRef.current);
        const tilt = clamp(batVyRef.current / 520, -0.45, 0.5);
        ctx.rotate(tilt);

        const batGlow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
        batGlow.addColorStop(
          0,
          holdActiveRef.current ? 'rgba(168, 85, 247, 0.45)' : 'rgba(139, 92, 246, 0.22)'
        );
        batGlow.addColorStop(1, 'rgba(139, 92, 246, 0)');
        ctx.fillStyle = batGlow;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.fill();

        const flap = Math.sin(wingPhaseRef.current);
        const wingY = flap * 16;

        // Back wing
        ctx.fillStyle = '#4C1D95';
        ctx.beginPath();
        ctx.moveTo(-2, -3);
        ctx.quadraticCurveTo(-18, -22 + wingY * 0.8, -28, -6 + wingY);
        ctx.quadraticCurveTo(-16, 4 + wingY * 0.4, -4, 4);
        ctx.closePath();
        ctx.fill();

        // Body
        ctx.fillStyle = '#6D28D9';
        ctx.beginPath();
        ctx.ellipse(0, 0, 15, 11, 0, 0, Math.PI * 2);
        ctx.fill();

        // Ears
        ctx.fillStyle = '#7C3AED';
        ctx.beginPath();
        ctx.moveTo(2, -9);
        ctx.lineTo(7, -21);
        ctx.lineTo(11, -7);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-4, -9);
        ctx.lineTo(-1, -19);
        ctx.lineTo(3, -9);
        ctx.closePath();
        ctx.fill();

        // Front wing
        ctx.fillStyle = '#8B5CF6';
        ctx.strokeStyle = '#DDD6FE';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-1, 1);
        ctx.quadraticCurveTo(-15, -18 + wingY, -26, 2 + wingY);
        ctx.lineTo(-16, 8 + wingY * 0.45);
        ctx.lineTo(-8, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Eyes & fangs
        ctx.fillStyle = '#FBBF24';
        ctx.beginPath();
        ctx.arc(8, -2, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(9, -2, 1.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(10, 4);
        ctx.lineTo(12, 8);
        ctx.lineTo(14, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Particles
        for (const pt of particlesRef.current) {
          ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Floating labels
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center';
        for (const lb of labelsRef.current) {
          ctx.globalAlpha = clamp(lb.life / lb.maxLife, 0, 1);
          ctx.fillStyle = lb.color;
          ctx.fillText(lb.text, lb.x, lb.y);
        }
        ctx.globalAlpha = 1;

        ctx.restore();
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [spawnObstacle]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Alle Spiele</span>
          </button>
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-stone-900 dark:text-stone-100">
              Bat Cave
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Halten / Leertaste / W zum Hochfliegen · Loslassen zum Sinken
            </p>
          </div>
        </div>
      </div>

      <div
        ref={containerRef}
        className={`bg-[#171D26] border border-white/10 overflow-hidden flex flex-col ${
          isFullscreen
            ? 'fixed inset-0 z-50 h-[100dvh] w-screen rounded-none justify-center'
            : 'rounded-2xl'
        }`}
      >
        {/* Top HUD */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/10 bg-[#121720] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-5">
            <div>
              <div className="text-[11px] text-slate-400">Punkte</div>
              <div className="font-mono text-xl font-bold tabular-nums text-white">{score}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                <Zap className="w-3 h-3 text-purple-400" aria-hidden="true" /> Tempo
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-purple-300">
                {speedMultiplier.toFixed(1)}x
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                <Trophy className="w-3 h-3 text-amber-400" aria-hidden="true" /> Rekord
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-[#F97316]">
                {Math.max(bestScore, score)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'Ton stummschalten' : 'Ton einschalten'}
              className="p-2 rounded-lg bg-[#171D26] hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {gameState === 'PLAYING' || gameState === 'PAUSED' ? (
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171D26] hover:bg-slate-800 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
              >
                {gameState === 'PAUSED' ? (
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{gameState === 'PAUSED' ? 'Weiter' : 'Pause'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={startGame}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171D26] hover:bg-slate-800 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Neu</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild aktivieren'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171D26] hover:bg-slate-800 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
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

        {/* Interactive Playfield */}
        <div
          className={`relative w-full bg-[#070A12] select-none touch-none ${
            isFullscreen ? 'flex-1 min-h-0 flex items-center justify-center' : 'aspect-[16/9]'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={LOGICAL_W}
            height={LOGICAL_H}
            onPointerDown={(e) => {
              e.preventDefault();
              setHoldState(true);
            }}
            onPointerUp={() => setHoldState(false)}
            onPointerLeave={() => setHoldState(false)}
            onPointerCancel={() => setHoldState(false)}
            className={`${
              isFullscreen ? 'max-w-full max-h-full aspect-[16/9]' : 'w-full h-full'
            } block cursor-pointer touch-none`}
          />

          {/* Title Menu Overlay */}
          {gameState === 'TITLE_MENU' && (
            <div className="absolute inset-0 bg-[#070A12]/70 flex items-center justify-center p-4">
              <div className="bg-[#171D26]/95 border border-purple-500/35 rounded-2xl p-6 max-w-md w-full text-center flex flex-col gap-4 shadow-2xl">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">Bat Cave</h2>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                    Deine Fledermaus fliegt automatisch nach rechts. Tippe oder halte zum{' '}
                    <strong className="text-purple-300">Hochfliegen</strong>, lass los zum{' '}
                    <strong className="text-amber-300">Sinken</strong>. Mit jedem Punkt wirst du
                    schneller!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startGame}
                  className="w-full py-3 px-5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  Flug starten
                </button>
              </div>
            </div>
          )}

          {/* Pause Overlay */}
          {gameState === 'PAUSED' && (
            <div className="absolute inset-0 bg-[#070A12]/75 flex items-center justify-center p-4">
              <div className="bg-[#171D26] border border-white/15 rounded-2xl p-6 max-w-xs w-full text-center flex flex-col gap-4">
                <h3 className="font-display text-xl font-bold text-white">Pausiert</h3>
                <button
                  type="button"
                  onClick={togglePause}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold cursor-pointer"
                >
                  Weiterfliegen
                </button>
              </div>
            </div>
          )}

          {/* Game Over Overlay */}
          {gameState === 'GAME_OVER' && (
            <div className="absolute inset-0 bg-[#070A12]/80 flex items-center justify-center p-4">
              <div className="bg-[#171D26] border border-white/15 rounded-2xl p-6 max-w-sm w-full text-center flex flex-col gap-4 shadow-2xl">
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">Abgestürzt!</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Dein Rekord wurde gespeichert{orbsRun > 0 ? ` · ${orbsRun} Kristall${orbsRun === 1 ? '' : 'e'} gesammelt` : ''}.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-[#0E1218] border border-white/10 rounded-xl p-3">
                  <div>
                    <div className="text-[11px] text-slate-400">Punkte</div>
                    <div className="font-mono text-lg font-bold text-white">{score}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Tempo</div>
                    <div className="font-mono text-lg font-bold text-purple-300">
                      {speedMultiplier.toFixed(1)}x
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Rekord</div>
                    <div className="font-mono text-lg font-bold text-[#F97316]">
                      {Math.max(bestScore, score)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={startGame}
                  className="w-full py-3 px-5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  Nochmal spielen
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
