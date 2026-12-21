import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Maximize2, Minimize2, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { recordDailyProgress } from '../utils/arcadeProgress';
import { blockBlastAudio } from '../utils/blockBlastAudio';
import { loadBlockBlastProgress, recordBlockBlastRun } from '../utils/storage';

type GameState = 'PLAYING' | 'GAME_OVER';

const LOGICAL_W = 960;
const LOGICAL_H = 540;
const GRID_SIZE = 8;
const CELL = 56;
const BOARD_X = 62;
const BOARD_Y = 46;
const BOARD_PX = GRID_SIZE * CELL;

const TRAY_X = 560;
const TRAY_W = 342;
const TRAY_TOP = 56;
const TRAY_SLOT_H = 128;
const TRAY_GAP = 16;

interface PieceShape {
  cells: Array<[number, number]>; // [row, col]
  rows: number;
  cols: number;
  color: string;
  highlight: string;
  weight: number;
}

interface TrayPiece {
  id: number;
  shape: PieceShape;
}

interface ClearAnim {
  r: number;
  c: number;
  color: string;
  life: number;
  maxLife: number;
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

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface BlockBlastGameWorkspaceProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBackToHub: () => void;
  onScoreRecorded?: () => void;
}

const PALETTE = [
  { color: '#F97316', highlight: '#FDBA74' },
  { color: '#0EA5E9', highlight: '#7DD3FC' },
  { color: '#10B981', highlight: '#6EE7B7' },
  { color: '#A855F7', highlight: '#D8B4FE' },
  { color: '#F59E0B', highlight: '#FDE68A' },
  { color: '#EC4899', highlight: '#F9A8D4' },
];

function makeShape(
  cells: Array<[number, number]>,
  paletteIdx: number,
  weight = 10
): PieceShape {
  let maxR = 0;
  let maxC = 0;
  for (const [r, c] of cells) {
    if (r > maxR) maxR = r;
    if (c > maxC) maxC = c;
  }
  const pal = PALETTE[paletteIdx % PALETTE.length];
  return {
    cells,
    rows: maxR + 1,
    cols: maxC + 1,
    color: pal.color,
    highlight: pal.highlight,
    weight,
  };
}

const SHAPE_POOL: PieceShape[] = [
  makeShape([[0, 0]], 4, 7), // 1x1
  makeShape([[0, 0], [0, 1]], 1, 10), // 1x2
  makeShape([[0, 0], [1, 0]], 1, 10), // 2x1
  makeShape([[0, 0], [0, 1], [0, 2]], 2, 11), // 1x3
  makeShape([[0, 0], [1, 0], [2, 0]], 2, 11), // 3x1
  makeShape([[0, 0], [0, 1], [0, 2], [0, 3]], 0, 8), // 1x4
  makeShape([[0, 0], [1, 0], [2, 0], [3, 0]], 0, 8), // 4x1
  makeShape([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], 5, 5), // 1x5
  makeShape([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], 5, 5), // 5x1
  makeShape([[0, 0], [0, 1], [1, 0], [1, 1]], 4, 12), // 2x2
  makeShape([
    [0, 0], [0, 1], [0, 2],
    [1, 0], [1, 1], [1, 2],
    [2, 0], [2, 1], [2, 2],
  ], 3, 5), // 3x3
  makeShape([[0, 0], [1, 0], [1, 1]], 2, 10), // small L
  makeShape([[0, 1], [1, 0], [1, 1]], 2, 10),
  makeShape([[0, 0], [0, 1], [1, 0]], 2, 10),
  makeShape([[0, 0], [0, 1], [1, 1]], 2, 10),
  makeShape([[0, 0], [1, 0], [2, 0], [2, 1]], 0, 8), // tall L
  makeShape([[0, 1], [1, 1], [2, 0], [2, 1]], 0, 8),
  makeShape([[0, 0], [0, 1], [0, 2], [1, 0]], 1, 8), // wide L
  makeShape([[0, 0], [0, 1], [0, 2], [1, 2]], 1, 8),
  makeShape([[0, 0], [0, 1], [0, 2], [1, 1]], 3, 9), // T
  makeShape([[1, 0], [1, 1], [1, 2], [0, 1]], 3, 9),
  makeShape([[0, 0], [0, 1], [1, 1], [1, 2]], 5, 7), // Z
  makeShape([[0, 1], [0, 2], [1, 0], [1, 1]], 5, 7), // S
  makeShape([[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]], 4, 5), // 3x2
  makeShape([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], 4, 5), // 2x3
];

const TOTAL_SHAPE_WEIGHT = SHAPE_POOL.reduce((acc, s) => acc + s.weight, 0);

function pickWeightedShape(): PieceShape {
  let r = Math.random() * TOTAL_SHAPE_WEIGHT;
  for (const s of SHAPE_POOL) {
    r -= s.weight;
    if (r <= 0) return s;
  }
  return SHAPE_POOL[0];
}

function createEmptyGrid(): Array<Array<{ color: string; highlight: string } | null>> {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
}

function canPlaceAt(
  grid: Array<Array<{ color: string; highlight: string } | null>>,
  shape: PieceShape,
  row: number,
  col: number
): boolean {
  for (const [dr, dc] of shape.cells) {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return false;
    if (grid[r][c] !== null) return false;
  }
  return true;
}

function hasAnyMove(
  grid: Array<Array<{ color: string; highlight: string } | null>>,
  tray: Array<TrayPiece | null>
): boolean {
  for (const item of tray) {
    if (!item) continue;
    for (let r = 0; r <= GRID_SIZE - item.shape.rows; r++) {
      for (let c = 0; c <= GRID_SIZE - item.shape.cols; c++) {
        if (canPlaceAt(grid, item.shape, r, c)) return true;
      }
    }
  }
  return false;
}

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

function drawGemBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  highlight: string,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const pad = 2;
  const bx = x + pad;
  const by = y + pad;
  const bs = size - pad * 2;

  ctx.fillStyle = color;
  drawRoundRect(ctx, bx, by, bs, bs, Math.max(4, size * 0.16));
  ctx.fill();

  ctx.fillStyle = highlight;
  ctx.globalAlpha = alpha * 0.38;
  drawRoundRect(ctx, bx + 3, by + 3, bs - 6, Math.max(4, bs * 0.28), 3);
  ctx.fill();

  ctx.globalAlpha = alpha * 0.28;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.25;
  drawRoundRect(ctx, bx + 0.5, by + 0.5, bs - 1, bs - 1, Math.max(4, size * 0.16));
  ctx.stroke();
  ctx.restore();
}

export const BlockBlastGameWorkspace: React.FC<BlockBlastGameWorkspaceProps> = ({
  soundEnabled,
  onToggleSound,
  onBackToHub,
  onScoreRecorded,
}) => {
  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();
  const [gameState, setGameState] = useState<GameState>('PLAYING');
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [bestScore, setBestScore] = useState<number>(() => loadBlockBlastProgress().bestScore);
  const [isNewBest, setIsNewBest] = useState(false);
  const [lastXp, setLastXp] = useState(0);
  const [hud, setHud] = useState({
    score: 0,
    combo: 0,
    bestCombo: 0,
    linesCleared: 0,
    trayColors: ['#F97316', '#0EA5E9', '#10B981'] as Array<string | null>,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nextPieceIdRef = useRef<number>(1);
  const onScoreRecordedRef = useRef(onScoreRecorded);
  onScoreRecordedRef.current = onScoreRecorded;

  useEffect(() => {
    blockBlastAudio.setMuted(!soundEnabled);
  }, [soundEnabled]);

  const makeTray = (): Array<TrayPiece | null> => [
    { id: nextPieceIdRef.current++, shape: pickWeightedShape() },
    { id: nextPieceIdRef.current++, shape: pickWeightedShape() },
    { id: nextPieceIdRef.current++, shape: pickWeightedShape() },
  ];

  const engineRef = useRef<{
    state: GameState;
    grid: Array<Array<{ color: string; highlight: string } | null>>;
    tray: Array<TrayPiece | null>;
    selectedSlot: number | null;
    dragSlot: number | null;
    dragX: number;
    dragY: number;
    dragTouchOffset: number;
    hoverRow: number | null;
    hoverCol: number | null;
    score: number;
    combo: number;
    bestCombo: number;
    linesCleared: number;
    recordedRun: boolean;
    clearAnims: ClearAnim[];
    particles: Particle2D[];
    popups: FloatingPopup[];
  }>({
    state: 'PLAYING',
    grid: createEmptyGrid(),
    tray: makeTray(),
    selectedSlot: null,
    dragSlot: null,
    dragX: 0,
    dragY: 0,
    dragTouchOffset: 0,
    hoverRow: null,
    hoverCol: null,
    score: 0,
    combo: 0,
    bestCombo: 0,
    linesCleared: 0,
    recordedRun: false,
    clearAnims: [],
    particles: [],
    popups: [],
  });

  const syncHudFromEngine = useCallback(() => {
    const eng = engineRef.current;
    setSelectedSlot(eng.selectedSlot);
    setHud({
      score: eng.score,
      combo: eng.combo,
      bestCombo: eng.bestCombo,
      linesCleared: eng.linesCleared,
      trayColors: eng.tray.map((t) => (t ? t.shape.color : null)),
    });
  }, []);

  const recordCurrentScore = useCallback(
    (finalScore: number, bestCombo: number, linesCleared: number) => {
      const eng = engineRef.current;
      if (finalScore <= 0 || eng.recordedRun) return;
      eng.recordedRun = true;
      const result = recordBlockBlastRun({
        score: finalScore,
        bestCombo,
        linesCleared,
      });
      setBestScore(result.progress.bestScore);
      setIsNewBest(result.isNewBest);

      const xpEarned = Math.min(90, Math.max(8, Math.round(linesCleared * 4 + finalScore / 150)));
      setLastXp(xpEarned);
      recordDailyProgress({
        addBlockblastLines: linesCleared,
        blockblastScore: finalScore,
        bonusXp: xpEarned,
        bonusReason: `Block Blast (${finalScore} Pkt)`,
      });
      onScoreRecordedRef.current?.();
    },
    []
  );

  const resetGame = useCallback(() => {
    const eng = engineRef.current;
    if (eng.score > 0 && !eng.recordedRun) {
      recordCurrentScore(eng.score, eng.bestCombo, eng.linesCleared);
    }
    blockBlastAudio.whistle();
    eng.state = 'PLAYING';
    eng.grid = createEmptyGrid();
    eng.tray = [
      { id: nextPieceIdRef.current++, shape: pickWeightedShape() },
      { id: nextPieceIdRef.current++, shape: pickWeightedShape() },
      { id: nextPieceIdRef.current++, shape: pickWeightedShape() },
    ];
    eng.selectedSlot = null;
    eng.dragSlot = null;
    eng.hoverRow = null;
    eng.hoverCol = null;
    eng.score = 0;
    eng.combo = 0;
    eng.bestCombo = 0;
    eng.linesCleared = 0;
    eng.recordedRun = false;
    eng.clearAnims = [];
    eng.particles = [];
    eng.popups = [];
    setIsNewBest(false);
    setLastXp(0);
    setGameState('PLAYING');
    syncHudFromEngine();
  }, [recordCurrentScore, syncHudFromEngine]);

  const placePiece = useCallback(
    (slotIdx: number, row: number, col: number): boolean => {
      const eng = engineRef.current;
      if (eng.state !== 'PLAYING') return false;
      const piece = eng.tray[slotIdx];
      if (!piece || !canPlaceAt(eng.grid, piece.shape, row, col)) return false;

      // Place blocks
      for (const [dr, dc] of piece.shape.cells) {
        eng.grid[row + dr][col + dc] = {
          color: piece.shape.color,
          highlight: piece.shape.highlight,
        };
      }
      eng.tray[slotIdx] = null;
      eng.selectedSlot = null;
      eng.dragSlot = null;

      const blockPts = piece.shape.cells.length * 10;
      eng.score += blockPts;

      // Detect completed rows & columns
      const fullRows: number[] = [];
      const fullCols: number[] = [];
      for (let r = 0; r < GRID_SIZE; r++) {
        if (eng.grid[r].every((cell) => cell !== null)) fullRows.push(r);
      }
      for (let c = 0; c < GRID_SIZE; c++) {
        let full = true;
        for (let r = 0; r < GRID_SIZE; r++) {
          if (eng.grid[r][c] === null) {
            full = false;
            break;
          }
        }
        if (full) fullCols.push(c);
      }

      const clearedLines = fullRows.length + fullCols.length;
      if (clearedLines > 0) {
        eng.combo += 1;
        eng.bestCombo = Math.max(eng.bestCombo, eng.combo);
        eng.linesCleared += clearedLines;

        const toClear = new Set<string>();
        for (const r of fullRows) {
          for (let c = 0; c < GRID_SIZE; c++) toClear.add(`${r},${c}`);
        }
        for (const c of fullCols) {
          for (let r = 0; r < GRID_SIZE; r++) toClear.add(`${r},${c}`);
        }

        for (const key of toClear) {
          const [rs, cs] = key.split(',');
          const r = Number(rs);
          const c = Number(cs);
          const cell = eng.grid[r][c];
          if (cell) {
            eng.clearAnims.push({ r, c, color: cell.color, life: 0.28, maxLife: 0.28 });
            const cx = BOARD_X + c * CELL + CELL / 2;
            const cy = BOARD_Y + r * CELL + CELL / 2;
            for (let p = 0; p < 4; p++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 60 + Math.random() * 140;
              eng.particles.push({
                x: cx,
                y: cy,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 20,
                size: 4 + Math.random() * 4,
                color: cell.color,
                life: 0.36,
                maxLife: 0.36,
              });
            }
          }
          eng.grid[r][c] = null;
        }

        // Check All Clear bonus
        const boardEmpty = eng.grid.every((rowArr) => rowArr.every((cell) => cell === null));
        const multiBonus = clearedLines > 1 ? clearedLines * 60 : 0;
        const clearPts = (clearedLines * 100 + multiBonus) * eng.combo + (boardEmpty ? 300 : 0);
        eng.score += clearPts;

        const label = boardEmpty
          ? `ALL CLEAR! +${clearPts}`
          : eng.combo > 1
          ? `COMBO x${eng.combo}! +${clearPts}`
          : clearedLines > 1
          ? `${clearedLines} LINIEN! +${clearPts}`
          : `+${clearPts}`;

        eng.popups.push({
          x: BOARD_X + (col + piece.shape.cols / 2) * CELL,
          y: BOARD_Y + (row + piece.shape.rows / 2) * CELL,
          text: label,
          color: boardEmpty ? '#38BDF8' : '#FDE047',
          life: 0.95,
          maxLife: 0.95,
        });
        blockBlastAudio.brickBreak(1 + Math.min(0.8, eng.combo * 0.14));
      } else {
        eng.combo = 0;
        blockBlastAudio.bounce();
      }

      // Refill tray if all 3 used
      if (eng.tray.every((t) => t === null)) {
        eng.tray = [
          { id: nextPieceIdRef.current++, shape: pickWeightedShape() },
          { id: nextPieceIdRef.current++, shape: pickWeightedShape() },
          { id: nextPieceIdRef.current++, shape: pickWeightedShape() },
        ];
      }

      // Check Game Over (no remaining pieces fit anywhere)
      if (!hasAnyMove(eng.grid, eng.tray)) {
        eng.state = 'GAME_OVER';
        blockBlastAudio.miss();
        setGameState('GAME_OVER');
        recordCurrentScore(eng.score, eng.bestCombo, eng.linesCleared);
      }

      syncHudFromEngine();
      return true;
    },
    [recordCurrentScore, syncHudFromEngine]
  );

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

    const render = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const eng = engineRef.current;
      for (let i = eng.clearAnims.length - 1; i >= 0; i--) {
        eng.clearAnims[i].life -= dt;
        if (eng.clearAnims[i].life <= 0) eng.clearAnims.splice(i, 1);
      }
      for (let i = eng.particles.length - 1; i >= 0; i--) {
        const p = eng.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          eng.particles.splice(i, 1);
        } else {
          p.vy += 260 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
      }
      for (let i = eng.popups.length - 1; i >= 0; i--) {
        const pop = eng.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) eng.popups.splice(i, 1);
        else pop.y -= 36 * dt;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Background
      ctx.fillStyle = '#0B111C';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Board Outer Frame
      ctx.fillStyle = '#141B29';
      drawRoundRect(ctx, BOARD_X - 10, BOARD_Y - 10, BOARD_PX + 20, BOARD_PX + 20, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Determine active preview piece & placement coords
      const previewSlot = eng.dragSlot ?? eng.selectedSlot;
      const previewPiece = previewSlot !== null ? eng.tray[previewSlot] : null;
      let ghostRow = eng.hoverRow;
      let ghostCol = eng.hoverCol;
      if (eng.dragSlot !== null && previewPiece) {
        const px = eng.dragX - (previewPiece.shape.cols * CELL) / 2;
        const py = eng.dragY - eng.dragTouchOffset - (previewPiece.shape.rows * CELL) / 2;
        ghostCol = Math.round((px - BOARD_X) / CELL);
        ghostRow = Math.round((py - BOARD_Y) / CELL);
      }

      const validGhost =
        previewPiece !== null &&
        ghostRow !== null &&
        ghostCol !== null &&
        canPlaceAt(eng.grid, previewPiece.shape, ghostRow, ghostCol);

      // Check which rows/cols WOULD clear if validGhost is placed
      const clearPreviewRows = new Set<number>();
      const clearPreviewCols = new Set<number>();
      if (validGhost && previewPiece && ghostRow !== null && ghostCol !== null) {
        const ghostSet = new Set(
          previewPiece.shape.cells.map(([dr, dc]) => `${ghostRow! + dr},${ghostCol! + dc}`)
        );
        for (let r = 0; r < GRID_SIZE; r++) {
          let full = true;
          for (let c = 0; c < GRID_SIZE; c++) {
            if (eng.grid[r][c] === null && !ghostSet.has(`${r},${c}`)) {
              full = false;
              break;
            }
          }
          if (full) clearPreviewRows.add(r);
        }
        for (let c = 0; c < GRID_SIZE; c++) {
          let full = true;
          for (let r = 0; r < GRID_SIZE; r++) {
            if (eng.grid[r][c] === null && !ghostSet.has(`${r},${c}`)) {
              full = false;
              break;
            }
          }
          if (full) clearPreviewCols.add(c);
        }
      }

      // Draw 8x8 Grid Cells
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const cx = BOARD_X + c * CELL;
          const cy = BOARD_Y + r * CELL;

          ctx.fillStyle = (r + c) % 2 === 0 ? '#182234' : '#151E2E';
          drawRoundRect(ctx, cx + 2, cy + 2, CELL - 4, CELL - 4, 6);
          ctx.fill();

          const cell = eng.grid[r][c];
          if (cell) {
            drawGemBlock(ctx, cx, cy, CELL, cell.color, cell.highlight, 1);
          }

          if (clearPreviewRows.has(r) || clearPreviewCols.has(c)) {
            ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
            drawRoundRect(ctx, cx + 2, cy + 2, CELL - 4, CELL - 4, 6);
            ctx.fill();
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }
      }

      // Ghost Preview on Board
      if (previewPiece && ghostRow !== null && ghostCol !== null) {
        for (const [dr, dc] of previewPiece.shape.cells) {
          const rr = ghostRow + dr;
          const cc = ghostCol + dc;
          if (rr < 0 || rr >= GRID_SIZE || cc < 0 || cc >= GRID_SIZE) continue;
          const cx = BOARD_X + cc * CELL;
          const cy = BOARD_Y + rr * CELL;
          if (validGhost) {
            drawGemBlock(
              ctx,
              cx,
              cy,
              CELL,
              previewPiece.shape.color,
              previewPiece.shape.highlight,
              0.48
            );
          } else {
            ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
            drawRoundRect(ctx, cx + 3, cy + 3, CELL - 6, CELL - 6, 6);
            ctx.fill();
          }
        }
      }

      // Clear flash anims
      for (const anim of eng.clearAnims) {
        const alpha = clamp(anim.life / anim.maxLife, 0, 1);
        const cx = BOARD_X + anim.c * CELL;
        const cy = BOARD_Y + anim.r * CELL;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#FEF08A';
        drawRoundRect(ctx, cx + 2, cy + 2, CELL - 4, CELL - 4, 8);
        ctx.fill();
        ctx.restore();
      }

      // Right Side Piece Tray (3 Slots)
      for (let i = 0; i < 3; i++) {
        const sy = TRAY_TOP + i * (TRAY_SLOT_H + TRAY_GAP);
        const isSelected = eng.selectedSlot === i;
        const isDragging = eng.dragSlot === i;
        const item = eng.tray[i];

        ctx.fillStyle = isSelected ? '#1E293B' : '#141B29';
        drawRoundRect(ctx, TRAY_X, sy, TRAY_W, TRAY_SLOT_H, 12);
        ctx.fill();

        ctx.strokeStyle = isSelected
          ? '#F97316'
          : item
          ? 'rgba(255,255,255,0.12)'
          : 'rgba(255,255,255,0.05)';
        ctx.lineWidth = isSelected ? 2.5 : 1.5;
        ctx.stroke();

        ctx.fillStyle = '#64748B';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`STÜCK ${i + 1}`, TRAY_X + 12, sy + 20);

        if (item && !isDragging) {
          const mini = Math.min(26, Math.floor(86 / Math.max(item.shape.rows, item.shape.cols)));
          const pw = item.shape.cols * mini;
          const ph = item.shape.rows * mini;
          const ox = TRAY_X + (TRAY_W - pw) / 2;
          const oy = sy + 10 + (TRAY_SLOT_H - 10 - ph) / 2;
          for (const [dr, dc] of item.shape.cells) {
            drawGemBlock(
              ctx,
              ox + dc * mini,
              oy + dr * mini,
              mini,
              item.shape.color,
              item.shape.highlight,
              1
            );
          }
        } else if (!item) {
          ctx.fillStyle = '#334155';
          ctx.font = '12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Platziert ✓', TRAY_X + TRAY_W / 2, sy + TRAY_SLOT_H / 2 + 4);
        }
      }

      // Floating Dragged Piece
      if (eng.dragSlot !== null && eng.tray[eng.dragSlot]) {
        const dragShape = eng.tray[eng.dragSlot]!.shape;
        const size = CELL * 0.94;
        const startX = eng.dragX - (dragShape.cols * size) / 2;
        const startY = eng.dragY - eng.dragTouchOffset - (dragShape.rows * size) / 2;
        for (const [dr, dc] of dragShape.cells) {
          drawGemBlock(
            ctx,
            startX + dc * size,
            startY + dr * size,
            size,
            dragShape.color,
            dragShape.highlight,
            0.94
          );
        }
      }

      // Debris particles
      for (const p of eng.particles) {
        ctx.save();
        ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.restore();
      }

      // Score popups
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      for (const pop of eng.popups) {
        ctx.save();
        ctx.globalAlpha = clamp(pop.life / pop.maxLife, 0, 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, []);

  // Account for object-contain letterboxing so drag/drop & tap hit-testing stay exact at any viewport ratio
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

  const getTrayHitIndex = (x: number, y: number): number | null => {
    if (x < TRAY_X || x > TRAY_X + TRAY_W) return null;
    for (let i = 0; i < 3; i++) {
      const sy = TRAY_TOP + i * (TRAY_SLOT_H + TRAY_GAP);
      if (y >= sy && y <= sy + TRAY_SLOT_H) return i;
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    if (eng.state !== 'PLAYING') return;
    const { x, y } = toLogicalCoords(e);

    const hitSlot = getTrayHitIndex(x, y);
    if (hitSlot !== null && eng.tray[hitSlot]) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      eng.dragSlot = hitSlot;
      eng.selectedSlot = hitSlot;
      eng.dragX = x;
      eng.dragY = y;
      eng.dragTouchOffset = e.pointerType === 'touch' ? 46 : 0;
      blockBlastAudio.click();
      syncHudFromEngine();
      return;
    }

    // If a piece is already selected via tap/button and user taps on the 8x8 board -> place it!
    if (
      eng.selectedSlot !== null &&
      eng.tray[eng.selectedSlot] &&
      x >= BOARD_X &&
      x <= BOARD_X + BOARD_PX &&
      y >= BOARD_Y &&
      y <= BOARD_Y + BOARD_PX
    ) {
      const shape = eng.tray[eng.selectedSlot]!.shape;
      const col = clamp(
        Math.floor((x - BOARD_X) / CELL - (shape.cols - 1) / 2),
        0,
        GRID_SIZE - shape.cols
      );
      const row = clamp(
        Math.floor((y - BOARD_Y) / CELL - (shape.rows - 1) / 2),
        0,
        GRID_SIZE - shape.rows
      );
      placePiece(eng.selectedSlot, row, col);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    if (eng.state !== 'PLAYING') return;
    const { x, y } = toLogicalCoords(e);

    if (eng.dragSlot !== null) {
      eng.dragX = x;
      eng.dragY = y;
      return;
    }

    if (
      eng.selectedSlot !== null &&
      eng.tray[eng.selectedSlot] &&
      x >= BOARD_X &&
      x <= BOARD_X + BOARD_PX &&
      y >= BOARD_Y &&
      y <= BOARD_Y + BOARD_PX
    ) {
      const shape = eng.tray[eng.selectedSlot]!.shape;
      eng.hoverCol = clamp(
        Math.floor((x - BOARD_X) / CELL - (shape.cols - 1) / 2),
        0,
        GRID_SIZE - shape.cols
      );
      eng.hoverRow = clamp(
        Math.floor((y - BOARD_Y) / CELL - (shape.rows - 1) / 2),
        0,
        GRID_SIZE - shape.rows
      );
    } else {
      eng.hoverRow = null;
      eng.hoverCol = null;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    if (eng.dragSlot === null) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    const slot = eng.dragSlot;
    const piece = eng.tray[slot];
    if (piece) {
      const px = eng.dragX - (piece.shape.cols * CELL) / 2;
      const py = eng.dragY - eng.dragTouchOffset - (piece.shape.rows * CELL) / 2;
      const targetCol = Math.round((px - BOARD_X) / CELL);
      const targetRow = Math.round((py - BOARD_Y) / CELL);
      const placed = placePiece(slot, targetRow, targetCol);
      if (!placed) {
        // Keep piece selected so user can simply tap the board if drag was just a tap
        eng.dragSlot = null;
        eng.selectedSlot = slot;
        syncHudFromEngine();
      }
    } else {
      eng.dragSlot = null;
      syncHudFromEngine();
    }
  };

  const handleBack = () => {
    const eng = engineRef.current;
    if (eng.score > 0 && !eng.recordedRun) {
      recordCurrentScore(eng.score, eng.bestCombo, eng.linesCleared);
    }
    onBackToHub();
  };

  return (
    <div
      ref={containerRef}
      className={`w-full flex flex-col gap-3 ${
        isFullscreen ? 'fixed inset-0 z-50 h-[100dvh] bg-[#0B111C] p-3 sm:p-4 justify-between' : ''
      }`}
    >
      {/* Workspace Header */}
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
            <span className="text-sm font-bold text-white leading-tight">Block Blast</span>
            <span className="text-[11px] text-slate-400 leading-tight">
              8×8-Raster · Reihen &amp; Spalten räumen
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
              <span className="text-xs text-slate-400 mr-1.5">Linien</span>
              <span className="font-mono text-base sm:text-lg font-bold tabular-nums text-sky-400">
                {hud.linesCleared}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-400 mr-1.5">Combo</span>
              <span className="font-mono text-base sm:text-lg font-bold tabular-nums text-[#F59E0B]">
                {hud.combo}x
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetGame}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Neu starten</span>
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
              blockBlastAudio.click();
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

      {/* Interactive 2D Board + On-Screen Piece Selector */}
      <div
        className={`relative w-full bg-[#0B111C] rounded-xl overflow-hidden border border-white/10 touch-none ${
          isFullscreen ? 'flex-1 min-h-0' : 'aspect-[16/9]'
        }`}
      >
        <canvas
          ref={canvasRef}
          data-touch-control="true"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full object-contain block cursor-grab active:cursor-grabbing touch-none"
        />

        {/* Quick On-Screen Piece Selection Buttons */}
        {gameState === 'PLAYING' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 sm:bottom-3.5 px-3 sm:px-5 flex items-center justify-between gap-2 z-10">
            <div className="pointer-events-auto flex items-center gap-1.5">
              {[0, 1, 2].map((idx) => {
                const col = hud.trayColors[idx];
                const active = selectedSlot === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!col}
                    onClick={() => {
                      blockBlastAudio.click();
                      engineRef.current.selectedSlot = idx;
                      syncHudFromEngine();
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold transition-colors cursor-pointer disabled:opacity-35 whitespace-nowrap ${
                      active
                        ? 'bg-[#F97316] border-orange-300 text-white'
                        : 'bg-[#0E1218]/90 border-white/15 text-slate-200 hover:border-white/30'
                    }`}
                  >
                    Stück {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="hidden sm:block text-[11px] text-slate-400 bg-[#0E1218]/85 px-3 py-1.5 rounded-lg border border-white/10">
              Stück auf das 8×8-Feld ziehen oder antippen
            </div>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#0E1218]/90 flex items-center justify-center p-6 z-20">
            <div className="bg-[#171D26] border border-white/15 rounded-xl p-6 sm:p-8 max-w-md w-full flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-lg bg-[#F97316]/15 border border-[#F97316]/30 flex items-center justify-center text-[#F97316]">
                  <Trophy className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">Keine Züge mehr!</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isNewBest
                      ? 'Neuer lokaler Rekord gespeichert'
                      : 'Lokal gespeichert'}
                    {lastXp > 0 ? ` · +${lastXp} XP` : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 bg-[#0E1218] p-4 rounded-lg border border-white/10">
                <div>
                  <div className="text-xs text-slate-400">Punkte</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-white">{hud.score}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Linien</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-sky-400">
                    {hud.linesCleared}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Max Combo</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-[#F59E0B]">
                    {hud.bestCombo}x
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetGame}
                  className="flex-1 py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Nochmal spielen
                </button>
                <button
                  type="button"
                  onClick={handleBack}
                  className="px-4 py-2.5 bg-[#0E1218] hover:bg-slate-800 text-slate-200 border border-white/10 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Hub
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
