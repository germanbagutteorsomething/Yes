import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle,
  Download,
  Eraser,
  Lock,
  Minus,
  PaintBucket,
  PenTool,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { SketchStroke, SketchTool } from '../types/sketch';

export const SKETCH_CANVAS_W = 1000;
export const SKETCH_CANVAS_H = 620;

export const SKETCH_PALETTE = [
  '#18181B',
  '#64748B',
  '#FFFFFF',
  '#DC2626',
  '#EA580C',
  '#F59E0B',
  '#EAB308',
  '#16A34A',
  '#0D9488',
  '#0284C7',
  '#2563EB',
  '#7C3AED',
  '#DB2777',
  '#92400E',
  '#FDE68A',
  '#86EFAC',
  '#93C5FD',
  '#F9A8D4',
];

export const SKETCH_PRO_PACKS: Record<string, { label: string; colors: string[] }> = {
  'neon-glow': {
    label: 'Neon & Pastel',
    colors: ['#22D3EE', '#A3E635', '#F472B6', '#C084FC', '#FB7185', '#FBBF24'],
  },
  'pastel-studio': {
    label: 'Pastel Studio',
    colors: ['#FDBA74', '#F472B6', '#C4B5FD', '#A7F3D0', '#BAE6FD', '#FEF08A'],
  },
  'metallic-earth': {
    label: 'Gold & Earth',
    colors: ['#D4AF37', '#B45309', '#065F46', '#1E3A8A', '#881337', '#3F3F46'],
  },
  'retro-arcade': {
    label: 'Retro Arcade',
    colors: ['#EF4444', '#F97316', '#FACC15', '#10B981', '#38BDF8', '#8B5CF6'],
  },
};

const BRUSH_SIZES = [
  { size: 4, label: 'Fine' },
  { size: 9, label: 'Medium' },
  { size: 17, label: 'Bold' },
  { size: 28, label: 'Wide' },
];

interface Point {
  x: number;
  y: number;
}

export interface LocalDraftStroke {
  tempId: string;
  tool: SketchTool;
  color: string;
  size: number;
  points: Point[];
  clearSeq: number;
}

export interface SketchLockedPackBadge {
  unlockId: string;
  label: string;
  costXp: number;
  previewColors: string[];
}

interface SketchCanvasBoardProps {
  canDraw: boolean;
  strokes: SketchStroke[];
  clearSeq: number;
  turnSeq: number;
  onCommitStroke: (payload: { tool: SketchTool; color: string; size: number; data: string }) => void;
  onUndoStroke?: () => void;
  onClearBoard?: () => void;
  onSavePng?: () => void;
  canUndo?: boolean;
  busy?: boolean;
  statusBanner?: string | null;
  compactSpectator?: boolean;
  extraColors?: string[];
  lockedPacks?: SketchLockedPackBadge[];
  onUnlockPack?: (unlockId: string) => void;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 6 ? clean : '18181B', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string
): void {
  const sx = Math.max(0, Math.min(SKETCH_CANVAS_W - 1, Math.round(startX)));
  const sy = Math.max(0, Math.min(SKETCH_CANVAS_H - 1, Math.round(startY)));
  const imageData = ctx.getImageData(0, 0, SKETCH_CANVAS_W, SKETCH_CANVAS_H);
  const data = imageData.data;
  const [fr, fg, fb] = hexToRgb(fillHex);

  const startIdx = (sy * SKETCH_CANVAS_W + sx) * 4;
  const sr = data[startIdx];
  const sg = data[startIdx + 1];
  const sb = data[startIdx + 2];

  if (Math.abs(sr - fr) <= 4 && Math.abs(sg - fg) <= 4 && Math.abs(sb - fb) <= 4) {
    return;
  }

  const tol = 34;
  const visited = new Uint8Array(SKETCH_CANVAS_W * SKETCH_CANVAS_H);
  const stack = new Int32Array(SKETCH_CANVAS_W * SKETCH_CANVAS_H);
  let sp = 0;
  stack[sp++] = sy * SKETCH_CANVAS_W + sx;

  const matchesStart = (pos: number): boolean => {
    const i = pos * 4;
    return (
      Math.abs(data[i] - sr) <= tol &&
      Math.abs(data[i + 1] - sg) <= tol &&
      Math.abs(data[i + 2] - sb) <= tol
    );
  };

  while (sp > 0) {
    const pos = stack[--sp];
    if (visited[pos]) continue;

    let x = pos % SKETCH_CANVAS_W;
    const y = Math.floor(pos / SKETCH_CANVAS_W);

    while (x > 0 && !visited[y * SKETCH_CANVAS_W + (x - 1)] && matchesStart(y * SKETCH_CANVAS_W + (x - 1))) {
      x--;
    }

    let spanAbove = false;
    let spanBelow = false;

    while (x < SKETCH_CANVAS_W) {
      const cur = y * SKETCH_CANVAS_W + x;
      if (visited[cur] || !matchesStart(cur)) break;

      visited[cur] = 1;
      const px = cur * 4;
      data[px] = fr;
      data[px + 1] = fg;
      data[px + 2] = fb;
      data[px + 3] = 255;

      if (y > 0) {
        const up = (y - 1) * SKETCH_CANVAS_W + x;
        const okUp = !visited[up] && matchesStart(up);
        if (!spanAbove && okUp) {
          stack[sp++] = up;
          spanAbove = true;
        } else if (spanAbove && !okUp) {
          spanAbove = false;
        }
      }

      if (y < SKETCH_CANVAS_H - 1) {
        const down = (y + 1) * SKETCH_CANVAS_W + x;
        const okDown = !visited[down] && matchesStart(down);
        if (!spanBelow && okDown) {
          stack[sp++] = down;
          spanBelow = true;
        } else if (spanBelow && !okDown) {
          spanBelow = false;
        }
      }

      x++;
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

export function extractStrokeClearSeq(rawData: string): { clearSeq: number; body: string } {
  if (rawData.startsWith('@')) {
    const pipeIdx = rawData.indexOf('|');
    if (pipeIdx > 1) {
      const seq = Number(rawData.slice(1, pipeIdx));
      if (Number.isFinite(seq)) {
        return { clearSeq: seq, body: rawData.slice(pipeIdx + 1) };
      }
    }
  }
  return { clearSeq: 0, body: rawData };
}

export function encodeStrokePayload(
  clearSeq: number,
  tool: SketchTool,
  points: Point[]
): string {
  const prefix = `@${clearSeq}|`;
  const clampPt = (p: Point): [number, number] => [
    Math.max(0, Math.min(SKETCH_CANVAS_W, Math.round(p.x))),
    Math.max(0, Math.min(SKETCH_CANVAS_H, Math.round(p.y))),
  ];

  if (tool === 'fill') {
    const [x, y] = clampPt(points[0] ?? { x: 500, y: 310 });
    return `${prefix}f:${x},${y}`;
  }
  if (tool === 'line' || tool === 'rect' || tool === 'circle') {
    const p0 = clampPt(points[0] ?? { x: 0, y: 0 });
    const p1 = clampPt(points[points.length - 1] ?? p0);
    const tag = tool === 'line' ? 'l' : tool === 'rect' ? 'r' : 'c';
    return `${prefix}${tag}:${p0[0]},${p0[1]},${p1[0]},${p1[1]}`;
  }

  // Pen or eraser: simplify / cap below 3950 chars
  let pts = points.map((p) => {
    const [x, y] = clampPt(p);
    return { x, y };
  });
  if (pts.length === 0) pts = [{ x: 0, y: 0 }];

  const encodePts = (list: Point[]) => `${prefix}p:${list.map((p) => `${p.x},${p.y}`).join(';')}`;
  let encoded = encodePts(pts);
  while (encoded.length > 3900 && pts.length > 8) {
    const downsampled: Point[] = [pts[0]];
    for (let i = 1; i < pts.length - 1; i += 2) {
      downsampled.push(pts[i]);
    }
    downsampled.push(pts[pts.length - 1]);
    pts = downsampled;
    encoded = encodePts(pts);
  }
  if (encoded.length > 4096) {
    const cut = encoded.slice(0, 4096);
    const lastSemi = cut.lastIndexOf(';');
    return lastSemi > prefix.length + 3 ? cut.slice(0, lastSemi) : cut;
  }
  return encoded;
}

function drawDecodedStroke(
  ctx: CanvasRenderingContext2D,
  tool: SketchTool,
  color: string,
  size: number,
  body: string
): void {
  const strokeColor = tool === 'eraser' ? '#FFFFFF' : color;
  if (body.startsWith('f:') || tool === 'fill') {
    const coords = body.slice(2).split(',');
    const x = Number(coords[0] ?? 500);
    const y = Number(coords[1] ?? 310);
    floodFillCanvas(ctx, x, y, color);
    return;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = Math.max(1, size);

  if (body.startsWith('l:') || body.startsWith('r:') || body.startsWith('c:')) {
    const kind = body[0];
    const [x0, y0, x1, y1] = body
      .slice(2)
      .split(',')
      .map((n) => Number(n) || 0);
    if (kind === 'l') {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    } else if (kind === 'r') {
      ctx.beginPath();
      ctx.strokeRect(
        Math.min(x0, x1),
        Math.min(y0, y1),
        Math.max(2, Math.abs(x1 - x0)),
        Math.max(2, Math.abs(y1 - y0))
      );
    } else {
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const rx = Math.max(2, Math.abs(x1 - x0) / 2);
      const ry = Math.max(2, Math.abs(y1 - y0) / 2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const rawPts = body.startsWith('p:') ? body.slice(2) : body;
  const pts = rawPts
    .split(';')
    .filter((pair) => pair.includes(','))
    .map((pair) => {
      const [xs, ys] = pair.split(',');
      const x = Number(xs);
      const y = Number(ys);
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    })
    .filter((pt): pt is Point => pt !== null);

  if (pts.length === 0) {
    ctx.restore();
    return;
  }

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(1.5, size / 2), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
  ctx.restore();
}

export const SketchCanvasBoard: React.FC<SketchCanvasBoardProps> = ({
  canDraw,
  strokes,
  clearSeq,
  turnSeq,
  onCommitStroke,
  onUndoStroke,
  onClearBoard,
  onSavePng,
  canUndo = false,
  busy = false,
  statusBanner = null,
  compactSpectator = false,
  extraColors = [],
  lockedPacks = [],
  onUnlockPack,
}) => {
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [tool, setTool] = useState<SketchTool>('pen');
  const [color, setColor] = useState<string>('#18181B');
  const [brushSize, setBrushSize] = useState<number>(9);
  const [localPending, setLocalPending] = useState<LocalDraftStroke[]>([]);

  const isDrawingRef = useRef(false);
  const draftPointsRef = useRef<Point[]>([]);
  const prevStrokesLenRef = useRef(strokes.length);

  // Clear optimistic pending strokes when turn/clear advances or when server strokes grow
  useEffect(() => {
    setLocalPending([]);
    prevStrokesLenRef.current = 0;
  }, [clearSeq, turnSeq]);

  useEffect(() => {
    if (strokes.length > prevStrokesLenRef.current && localPending.length > 0) {
      const diff = strokes.length - prevStrokesLenRef.current;
      setLocalPending((prev) => prev.slice(diff));
    }
    prevStrokesLenRef.current = strokes.length;
  }, [localPending.length, strokes.length]);

  const activeStrokes = useMemo(() => {
    return strokes.filter((s) => {
      if (s.turnSeq !== turnSeq) return false;
      const parsed = extractStrokeClearSeq(s.data);
      return parsed.clearSeq === clearSeq;
    });
  }, [clearSeq, strokes, turnSeq]);

  const redrawCommittedCanvas = useCallback(() => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, SKETCH_CANVAS_W, SKETCH_CANVAS_H);

    for (const s of activeStrokes) {
      const { body } = extractStrokeClearSeq(s.data);
      drawDecodedStroke(ctx, s.tool, s.color, s.size, body);
    }

    for (const pending of localPending) {
      if (pending.clearSeq !== clearSeq) continue;
      const encoded = encodeStrokePayload(clearSeq, pending.tool, pending.points);
      const { body } = extractStrokeClearSeq(encoded);
      drawDecodedStroke(ctx, pending.tool, pending.color, pending.size, body);
    }
  }, [activeStrokes, clearSeq, localPending]);

  useEffect(() => {
    redrawCommittedCanvas();
  }, [redrawCommittedCanvas]);

  const clearPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, SKETCH_CANVAS_W, SKETCH_CANVAS_H);
  }, []);

  const renderLivePreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, SKETCH_CANVAS_W, SKETCH_CANVAS_H);

    const pts = draftPointsRef.current;
    if (pts.length === 0) return;

    const encoded = encodeStrokePayload(clearSeq, tool, pts);
    const { body } = extractStrokeClearSeq(encoded);
    drawDecodedStroke(ctx, tool, color, brushSize, body);
  }, [brushSize, clearSeq, color, tool]);

  const pointerToCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = previewCanvasRef.current || baseCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * SKETCH_CANVAS_W;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * SKETCH_CANVAS_H;
    return {
      x: Math.max(0, Math.min(SKETCH_CANVAS_W, x)),
      y: Math.max(0, Math.min(SKETCH_CANVAS_H, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || busy) return;
    e.preventDefault();
    const pt = pointerToCanvasCoords(e);

    if (tool === 'fill') {
      const data = encodeStrokePayload(clearSeq, 'fill', [pt]);
      setLocalPending((prev) => [
        ...prev,
        {
          tempId: `tmp_${Date.now()}`,
          tool: 'fill',
          color,
          size: brushSize,
          points: [pt],
          clearSeq,
        },
      ]);
      onCommitStroke({ tool: 'fill', color, size: brushSize, data });
      return;
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    isDrawingRef.current = true;
    draftPointsRef.current = [pt];
    renderLivePreview();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !canDraw) return;
    const pt = pointerToCanvasCoords(e);
    const pts = draftPointsRef.current;
    const prev = pts[pts.length - 1];

    if (tool === 'line' || tool === 'rect' || tool === 'circle') {
      draftPointsRef.current = [pts[0], pt];
      renderLivePreview();
      return;
    }

    if (prev) {
      const dx = pt.x - prev.x;
      const dy = pt.y - prev.y;
      if (dx * dx + dy * dy < 9) return; // Smooth ~3px minimum spacing
    }
    pts.push(pt);
    renderLivePreview();
  };

  const finalizeStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = [...draftPointsRef.current];
    draftPointsRef.current = [];
    clearPreview();

    if (pts.length === 0) return;
    const data = encodeStrokePayload(clearSeq, tool, pts);
    setLocalPending((prev) => [
      ...prev,
      {
        tempId: `tmp_${Date.now()}_${Math.random()}`,
        tool,
        color,
        size: brushSize,
        points: pts,
        clearSeq,
      },
    ]);
    onCommitStroke({ tool, color, size: brushSize, data });
  };

  const handleDownloadPng = () => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `sketchrush-${Date.now()}.png`;
    a.click();
    onSavePng?.();
  };

  const toolItems: { id: SketchTool; label: string; icon: React.ReactNode }[] = [
    { id: 'pen', label: 'Brush', icon: <PenTool className="w-4 h-4" aria-hidden="true" /> },
    { id: 'eraser', label: 'Eraser', icon: <Eraser className="w-4 h-4" aria-hidden="true" /> },
    { id: 'fill', label: 'Fill', icon: <PaintBucket className="w-4 h-4" aria-hidden="true" /> },
    { id: 'line', label: 'Line', icon: <Minus className="w-4 h-4" aria-hidden="true" /> },
    { id: 'rect', label: 'Box', icon: <Square className="w-4 h-4" aria-hidden="true" /> },
    { id: 'circle', label: 'Oval', icon: <Circle className="w-4 h-4" aria-hidden="true" /> },
  ];

  return (
    <div className="space-y-3">
      {/* Canvas Stage */}
      <div className="relative w-full aspect-[1000/620] rounded-2xl border border-stone-200 dark:border-stone-800 bg-white overflow-hidden shadow-xs select-none">
        <canvas
          ref={baseCanvasRef}
          width={SKETCH_CANVAS_W}
          height={SKETCH_CANVAS_H}
          className="absolute inset-0 h-full w-full block"
        />
        <canvas
          ref={previewCanvasRef}
          width={SKETCH_CANVAS_W}
          height={SKETCH_CANVAS_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finalizeStroke}
          onPointerCancel={finalizeStroke}
          className={`absolute inset-0 h-full w-full block touch-none ${
            canDraw && !busy ? 'cursor-crosshair' : 'cursor-default'
          }`}
        />

        {statusBanner && (
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-3">
            <div className="rounded-xl bg-stone-950/82 backdrop-blur-xs px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm">
              {statusBanner}
            </div>
          </div>
        )}
      </div>

      {/* Studio Palette & Tool Dock */}
      {!compactSpectator && (
      <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Tools */}
          <div className="flex flex-wrap items-center gap-1.5">
            {toolItems.map((item) => {
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!canDraw}
                  onClick={() => setTool(item.id)}
                  title={item.label}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                      : 'bg-stone-100 dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-800'
                  } disabled:opacity-45 disabled:cursor-not-allowed`}
                >
                  {item.icon}
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Brush Sizes + Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-xl bg-stone-100 dark:bg-stone-900 p-1">
              {BRUSH_SIZES.map((b) => {
                const active = brushSize === b.size;
                return (
                  <button
                    key={b.size}
                    type="button"
                    disabled={!canDraw}
                    onClick={() => setBrushSize(b.size)}
                    aria-label={`${b.label} brush size`}
                    title={`${b.label} (${b.size}px)`}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      active
                        ? 'bg-white dark:bg-stone-800 shadow-xs ring-1 ring-emerald-600'
                        : 'hover:bg-stone-200/70 dark:hover:bg-stone-800/70'
                    } disabled:opacity-45`}
                  >
                    <span
                      className="rounded-full bg-stone-900 dark:bg-stone-100"
                      style={{
                        width: Math.max(4, Math.min(18, Math.round(b.size * 0.65))),
                        height: Math.max(4, Math.min(18, Math.round(b.size * 0.65))),
                      }}
                    />
                  </button>
                );
              })}
            </div>

            {onUndoStroke && (
              <button
                type="button"
                disabled={!canDraw || !canUndo}
                onClick={onUndoStroke}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Undo</span>
              </button>
            )}

            {onClearBoard && (
              <button
                type="button"
                disabled={!canDraw}
                onClick={onClearBoard}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-900/60 px-2.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadPng}
              title="Download PNG"
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Save PNG</span>
            </button>
          </div>
        </div>

        {/* Ink Palette */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-stone-200/70 dark:border-stone-800/70">
          {[...SKETCH_PALETTE, ...extraColors].map((hex) => {
            const active = color.toUpperCase() === hex.toUpperCase() && tool !== 'eraser';
            return (
              <button
                key={hex}
                type="button"
                disabled={!canDraw}
                onClick={() => {
                  setColor(hex);
                  if (tool === 'eraser') setTool('pen');
                }}
                aria-label={`Select color ${hex}`}
                className={`h-7 w-7 rounded-lg border transition-transform ${
                  active
                    ? 'scale-110 ring-2 ring-emerald-600 ring-offset-1 dark:ring-offset-stone-900 border-stone-900 dark:border-white'
                    : 'border-stone-300 dark:border-stone-700 hover:scale-105'
                } disabled:opacity-45`}
                style={{ backgroundColor: hex }}
              />
            );
          })}
          {lockedPacks.length > 0 &&
            onUnlockPack &&
            lockedPacks.map((pack) => (
              <button
                key={pack.unlockId}
                type="button"
                onClick={() => onUnlockPack(pack.unlockId)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors"
                title={`Unlock ${pack.label} (+6 colors) for ${pack.costXp} XP`}
              >
                <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                <span>{pack.label}</span>
                <span className="font-mono">{pack.costXp} XP</span>
              </button>
            ))}
        </div>
      </div>
      )}
    </div>
  );
};
