import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Download,
  Flag,
  Flame,
  Grid,
  Hand,
  Mail,
  MapPin,
  MousePointer2,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Square,
  Timer,
  Trash2,
  Upload,
  Waves,
  Wind,
} from 'lucide-react';
import {
  getHookshotPalette,
  HOOKSHOT_LEVELS,
  HOOKSHOT_PALETTE_OPTIONS,
} from '../data/hookshotLevels';
import type {
  HookshotAnchor,
  HookshotHazard,
  HookshotLevelDef,
  HookshotPaletteId,
  HookshotParcel,
  HookshotPlatform,
  HookshotUpdraft,
} from '../types/hookshot';
import { sanitizeCustomHookshotLevel } from '../utils/storage';

type EditorTool =
  | 'select'
  | 'pan'
  | 'platform'
  | 'awning'
  | 'crumble'
  | 'anchor'
  | 'updraft'
  | 'parcel'
  | 'hazard'
  | 'spawn'
  | 'goal';

type SelectionTarget =
  | { kind: 'platform'; index: number }
  | { kind: 'anchor'; index: number }
  | { kind: 'updraft'; index: number }
  | { kind: 'parcel'; index: number }
  | { kind: 'hazard'; index: number }
  | { kind: 'spawn' }
  | { kind: 'goal' }
  | null;

interface HookshotLevelEditorProps {
  initialLevel: HookshotLevelDef;
  onSaveLevel: (level: HookshotLevelDef) => void;
  onPlaytestLevel: (level: HookshotLevelDef) => void;
  onClose: () => void;
}

const WORLD_HEIGHT = 860;
const GRID_STEP = 20;

const PLATFORM_FILL: Record<NonNullable<HookshotPlatform['style']>, { top: string; body: string }> = {
  terracotta: { top: '#B85437', body: '#6D453B' },
  sandstone: { top: '#D4A373', body: '#8C6D4F' },
  slate: { top: '#475569', body: '#334155' },
  steel: { top: '#64748B', body: '#3B4252' },
  bridge: { top: '#92400E', body: '#573B26' },
};

const TOOL_BUTTONS: {
  id: EditorTool;
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: 'select', label: 'Select', icon: <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'pan', label: 'Pan', icon: <Hand className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'platform', label: 'Roof', icon: <Square className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'awning', label: 'Awning', icon: <Waves className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'crumble', label: 'Crumble', icon: <Grid className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'anchor', label: 'Anchor', icon: <Anchor className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'updraft', label: 'Updraft', icon: <Wind className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'parcel', label: 'Airmail', icon: <Mail className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'hazard', label: 'Hazard', icon: <Flame className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'spawn', label: 'Spawn', icon: <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'goal', label: 'Goal', icon: <Flag className="w-3.5 h-3.5" aria-hidden="true" /> },
];

function cloneLevel(lvl: HookshotLevelDef): HookshotLevelDef {
  return {
    ...lvl,
    palette: { ...lvl.palette },
    spawn: { ...lvl.spawn },
    goal: { ...lvl.goal },
    medals: { ...lvl.medals },
    platforms: lvl.platforms.map((p) => ({ ...p })),
    anchors: lvl.anchors.map((a) => ({ ...a })),
    updrafts: (lvl.updrafts ?? []).map((u) => ({ ...u })),
    parcels: lvl.parcels.map((p) => ({ ...p })),
    hazards: (lvl.hazards ?? []).map((h) => ({ ...h })),
  };
}

export const HookshotLevelEditor: React.FC<HookshotLevelEditorProps> = ({
  initialLevel,
  onSaveLevel,
  onPlaytestLevel,
  onClose,
}) => {
  const [level, setLevel] = useState<HookshotLevelDef>(() => cloneLevel(initialLevel));
  const [history, setHistory] = useState<HookshotLevelDef[]>([]);
  const [tool, setTool] = useState<EditorTool>('select');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [cameraX, setCameraX] = useState(0);
  const [zoom, setZoom] = useState<number>(1);
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [inspectorTab, setInspectorTab] = useState<'item' | 'course'>('course');
  const [templateId, setTemplateId] = useState<string>(HOOKSHOT_LEVELS[0].id);
  const [jsonDrawerOpen, setJsonDrawerOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 960, h: 480 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    mode: 'pan' | 'move' | 'resize' | 'create-rect';
    startClientX: number;
    startClientY: number;
    startWorldX: number;
    startWorldY: number;
    startCameraX: number;
    target: SelectionTarget;
    snapshot: HookshotLevelDef;
    createRect?: { x: number; y: number; w: number; h: number };
  } | null>(null);

  const scale = useMemo(() => (canvasSize.h / WORLD_HEIGHT) * zoom, [canvasSize.h, zoom]);
  const viewWorldWidth = useMemo(() => canvasSize.w / Math.max(0.2, scale), [canvasSize.w, scale]);
  const maxCameraX = useMemo(
    () => Math.max(0, level.worldWidth - viewWorldWidth + 160),
    [level.worldWidth, viewWorldWidth]
  );

  const snap = useCallback(
    (v: number) => (snapEnabled ? Math.round(v / GRID_STEP) * GRID_STEP : Math.round(v)),
    [snapEnabled]
  );

  const showToast = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  const commitLevel = useCallback((updater: (prev: HookshotLevelDef) => HookshotLevelDef, pushUndo = true) => {
    setLevel((prev) => {
      if (pushUndo) {
        setHistory((h) => [...h.slice(-29), cloneLevel(prev)]);
      }
      return updater(prev);
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const last = h[h.length - 1];
      setLevel(last);
      setSelection(null);
      return h.slice(0, -1);
    });
  }, []);

  // Keep canvas size synced with container
  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    updateSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    ro?.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  // Switch inspector tab automatically when selecting an element
  useEffect(() => {
    if (selection) setInspectorTab('item');
  }, [selection]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      return {
        x: cameraX + px / scale,
        y: py / scale,
      };
    },
    [cameraX, scale]
  );

  const hitTestSelection = useCallback(
    (wx: number, wy: number): { target: SelectionTarget; isResize: boolean } => {
      // Resize corner check on currently selected box item first
      if (selection) {
        const handleR = 16 / scale;
        let box: { x: number; y: number; w: number; h: number } | null = null;
        if (selection.kind === 'platform') box = level.platforms[selection.index] ?? null;
        else if (selection.kind === 'updraft') box = (level.updrafts ?? [])[selection.index] ?? null;
        else if (selection.kind === 'hazard') box = (level.hazards ?? [])[selection.index] ?? null;
        else if (selection.kind === 'goal') box = level.goal;
        if (box) {
          const hx = box.x + box.w;
          const hy = box.y + box.h;
          if (Math.abs(wx - hx) <= handleR && Math.abs(wy - hy) <= handleR) {
            return { target: selection, isResize: true };
          }
        }
      }

      // 1. Anchors (top interactive layer)
      for (let i = level.anchors.length - 1; i >= 0; i--) {
        const a = level.anchors[i];
        if (Math.hypot(wx - a.x, wy - a.y) <= 24 / scale + 10) {
          return { target: { kind: 'anchor', index: i }, isResize: false };
        }
      }
      // 2. Parcels
      for (let i = level.parcels.length - 1; i >= 0; i--) {
        const p = level.parcels[i];
        if (Math.hypot(wx - p.x, wy - p.y) <= 22 / scale + 10) {
          return { target: { kind: 'parcel', index: i }, isResize: false };
        }
      }
      // 3. Spawn
      if (Math.hypot(wx - level.spawn.x, wy - level.spawn.y) <= 26 / scale + 10) {
        return { target: { kind: 'spawn' }, isResize: false };
      }
      // 4. Goal
      const g = level.goal;
      if (wx >= g.x && wx <= g.x + g.w && wy >= g.y && wy <= g.y + g.h) {
        return { target: { kind: 'goal' }, isResize: false };
      }
      // 5. Hazards
      const hazards = level.hazards ?? [];
      for (let i = hazards.length - 1; i >= 0; i--) {
        const h = hazards[i];
        if (wx >= h.x && wx <= h.x + h.w && wy >= h.y && wy <= h.y + h.h) {
          return { target: { kind: 'hazard', index: i }, isResize: false };
        }
      }
      // 6. Updrafts
      const updrafts = level.updrafts ?? [];
      for (let i = updrafts.length - 1; i >= 0; i--) {
        const u = updrafts[i];
        if (wx >= u.x && wx <= u.x + u.w && wy >= u.y && wy <= u.y + u.h) {
          return { target: { kind: 'updraft', index: i }, isResize: false };
        }
      }
      // 7. Platforms
      for (let i = level.platforms.length - 1; i >= 0; i--) {
        const p = level.platforms[i];
        if (wx >= p.x && wx <= p.x + p.w && wy >= p.y && wy <= p.y + p.h) {
          return { target: { kind: 'platform', index: i }, isResize: false };
        }
      }
      return { target: null, isResize: false };
    },
    [level, scale, selection]
  );

  const deleteSelection = useCallback(() => {
    if (!selection) return;
    if (selection.kind === 'spawn' || selection.kind === 'goal') {
      showToast('Spawn and Goal cannot be deleted.');
      return;
    }
    commitLevel((prev) => {
      if (selection.kind === 'platform') {
        if (prev.platforms.length <= 1) return prev;
        return { ...prev, platforms: prev.platforms.filter((_, i) => i !== selection.index) };
      }
      if (selection.kind === 'anchor') {
        return { ...prev, anchors: prev.anchors.filter((_, i) => i !== selection.index) };
      }
      if (selection.kind === 'updraft') {
        return { ...prev, updrafts: (prev.updrafts ?? []).filter((_, i) => i !== selection.index) };
      }
      if (selection.kind === 'parcel') {
        return { ...prev, parcels: prev.parcels.filter((_, i) => i !== selection.index) };
      }
      if (selection.kind === 'hazard') {
        return { ...prev, hazards: (prev.hazards ?? []).filter((_, i) => i !== selection.index) };
      }
      return prev;
    });
    setSelection(null);
  }, [selection, commitLevel, showToast]);

  const duplicateSelection = useCallback(() => {
    if (!selection || selection.kind === 'spawn' || selection.kind === 'goal') return;
    let nextSel: SelectionTarget = null;
    commitLevel((prev) => {
      if (selection.kind === 'platform') {
        const src = prev.platforms[selection.index];
        if (!src) return prev;
        const copy: HookshotPlatform = { ...src, x: src.x + 80 };
        nextSel = { kind: 'platform', index: prev.platforms.length };
        return { ...prev, platforms: [...prev.platforms, copy] };
      }
      if (selection.kind === 'anchor') {
        const src = prev.anchors[selection.index];
        if (!src) return prev;
        const copy: HookshotAnchor = { ...src, x: src.x + 120 };
        nextSel = { kind: 'anchor', index: prev.anchors.length };
        return { ...prev, anchors: [...prev.anchors, copy] };
      }
      if (selection.kind === 'updraft') {
        const list = prev.updrafts ?? [];
        const src = list[selection.index];
        if (!src) return prev;
        const copy: HookshotUpdraft = { ...src, x: src.x + 100 };
        nextSel = { kind: 'updraft', index: list.length };
        return { ...prev, updrafts: [...list, copy] };
      }
      if (selection.kind === 'parcel') {
        const src = prev.parcels[selection.index];
        if (!src) return prev;
        const copy: HookshotParcel = {
          id: `cp-${Date.now().toString(36).slice(-4)}`,
          x: src.x + 80,
          y: src.y,
        };
        nextSel = { kind: 'parcel', index: prev.parcels.length };
        return { ...prev, parcels: [...prev.parcels, copy] };
      }
      if (selection.kind === 'hazard') {
        const list = prev.hazards ?? [];
        const src = list[selection.index];
        if (!src) return prev;
        const copy: HookshotHazard = { ...src, x: src.x + 90 };
        nextSel = { kind: 'hazard', index: list.length };
        return { ...prev, hazards: [...list, copy] };
      }
      return prev;
    });
    if (nextSel) setSelection(nextSel);
  }, [selection, commitLevel]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') {
        e.preventDefault();
        handleUndo();
      } else if (e.code === 'Delete' || e.code === 'Backspace') {
        if (selection) {
          e.preventDefault();
          deleteSelection();
        }
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setCameraX((c) => Math.max(0, c - 180));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setCameraX((c) => Math.min(maxCameraX, c + 180));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, deleteSelection, selection, maxCameraX]);

  // Pointer handlers on Editor Canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const world = clientToWorld(e.clientX, e.clientY);

    if (tool === 'pan' || e.button === 1 || e.button === 2 || e.shiftKey) {
      dragRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startWorldX: world.x,
        startWorldY: world.y,
        startCameraX: cameraX,
        target: selection,
        snapshot: cloneLevel(level),
      };
      return;
    }

    if (tool === 'select') {
      const hit = hitTestSelection(world.x, world.y);
      setSelection(hit.target);
      if (hit.target) {
        dragRef.current = {
          mode: hit.isResize ? 'resize' : 'move',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startWorldX: world.x,
          startWorldY: world.y,
          startCameraX: cameraX,
          target: hit.target,
          snapshot: cloneLevel(level),
        };
      } else {
        dragRef.current = {
          mode: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startWorldX: world.x,
          startWorldY: world.y,
          startCameraX: cameraX,
          target: null,
          snapshot: cloneLevel(level),
        };
      }
      return;
    }

    const sx = Math.max(20, Math.min(level.worldWidth - 40, snap(world.x)));
    const sy = Math.max(60, Math.min(780, snap(world.y)));

    if (tool === 'anchor') {
      const nextIdx = level.anchors.length;
      commitLevel((prev) => ({
        ...prev,
        anchors: [...prev.anchors, { x: sx, y: sy, radius: 295, kind: 'bell' }],
      }));
      setSelection({ kind: 'anchor', index: nextIdx });
      setTool('select');
      return;
    }

    if (tool === 'parcel') {
      const nextIdx = level.parcels.length;
      commitLevel((prev) => ({
        ...prev,
        parcels: [
          ...prev.parcels,
          { id: `cp-${Date.now().toString(36).slice(-4)}`, x: sx, y: sy },
        ],
      }));
      setSelection({ kind: 'parcel', index: nextIdx });
      setTool('select');
      return;
    }

    if (tool === 'spawn') {
      commitLevel((prev) => ({
        ...prev,
        spawn: { x: Math.max(40, Math.min(prev.worldWidth - 180, sx)), y: Math.min(700, sy) },
      }));
      setSelection({ kind: 'spawn' });
      setTool('select');
      return;
    }

    if (tool === 'goal') {
      commitLevel((prev) => ({
        ...prev,
        goal: {
          ...prev.goal,
          x: Math.max(200, Math.min(prev.worldWidth - 120, sx)),
          y: Math.min(640, sy),
        },
      }));
      setSelection({ kind: 'goal' });
      setTool('select');
      return;
    }

    // Box placement tools support drag-to-size or quick-click default
    dragRef.current = {
      mode: 'create-rect',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWorldX: sx,
      startWorldY: sy,
      startCameraX: cameraX,
      target: null,
      snapshot: cloneLevel(level),
      createRect: { x: sx, y: sy, w: 0, h: 0 },
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.mode === 'pan') {
      const dxPx = e.clientX - drag.startClientX;
      setCameraX(Math.max(0, Math.min(maxCameraX, drag.startCameraX - dxPx / scale)));
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);

    if (drag.mode === 'create-rect') {
      const curX = snap(Math.max(0, Math.min(level.worldWidth, world.x)));
      const curY = snap(Math.max(60, Math.min(820, world.y)));
      drag.createRect = {
        x: Math.min(drag.startWorldX, curX),
        y: Math.min(drag.startWorldY, curY),
        w: Math.abs(curX - drag.startWorldX),
        h: Math.abs(curY - drag.startWorldY),
      };
      return;
    }

    const dx = world.x - drag.startWorldX;
    const dy = world.y - drag.startWorldY;
    const target = drag.target;
    if (!target) return;

    const base = drag.snapshot;
    if (drag.mode === 'move') {
      setLevel(() => {
        const next = cloneLevel(base);
        if (target.kind === 'platform') {
          const item = next.platforms[target.index];
          if (item) {
            item.x = Math.max(0, Math.min(next.worldWidth - item.w, snap(item.x + dx)));
            item.y = Math.max(80, Math.min(800, snap(item.y + dy)));
          }
        } else if (target.kind === 'anchor') {
          const item = next.anchors[target.index];
          if (item) {
            item.x = Math.max(40, Math.min(next.worldWidth - 40, snap(item.x + dx)));
            item.y = Math.max(50, Math.min(640, snap(item.y + dy)));
          }
        } else if (target.kind === 'updraft') {
          const item = (next.updrafts ?? [])[target.index];
          if (item) {
            item.x = Math.max(20, Math.min(next.worldWidth - item.w, snap(item.x + dx)));
            item.y = Math.max(60, Math.min(680, snap(item.y + dy)));
          }
        } else if (target.kind === 'parcel') {
          const item = next.parcels[target.index];
          if (item) {
            item.x = Math.max(40, Math.min(next.worldWidth - 40, snap(item.x + dx)));
            item.y = Math.max(60, Math.min(720, snap(item.y + dy)));
          }
        } else if (target.kind === 'hazard') {
          const item = (next.hazards ?? [])[target.index];
          if (item) {
            item.x = Math.max(20, Math.min(next.worldWidth - item.w, snap(item.x + dx)));
            item.y = Math.max(60, Math.min(760, snap(item.y + dy)));
          }
        } else if (target.kind === 'spawn') {
          next.spawn.x = Math.max(40, Math.min(next.worldWidth - 180, snap(next.spawn.x + dx)));
          next.spawn.y = Math.max(100, Math.min(720, snap(next.spawn.y + dy)));
        } else if (target.kind === 'goal') {
          next.goal.x = Math.max(240, Math.min(next.worldWidth - next.goal.w, snap(next.goal.x + dx)));
          next.goal.y = Math.max(80, Math.min(660, snap(next.goal.y + dy)));
        }
        return next;
      });
    } else if (drag.mode === 'resize') {
      setLevel(() => {
        const next = cloneLevel(base);
        if (target.kind === 'platform') {
          const item = next.platforms[target.index];
          if (item) {
            item.w = Math.max(40, Math.min(2000, snap(item.w + dx)));
            item.h = Math.max(24, Math.min(600, snap(item.h + dy)));
          }
        } else if (target.kind === 'updraft') {
          const item = (next.updrafts ?? [])[target.index];
          if (item) {
            item.w = Math.max(40, Math.min(320, snap(item.w + dx)));
            item.h = Math.max(80, Math.min(600, snap(item.h + dy)));
          }
        } else if (target.kind === 'hazard') {
          const item = (next.hazards ?? [])[target.index];
          if (item) {
            item.w = Math.max(20, Math.min(260, snap(item.w + dx)));
            item.h = Math.max(24, Math.min(320, snap(item.h + dy)));
          }
        } else if (target.kind === 'goal') {
          next.goal.w = Math.max(60, Math.min(180, snap(next.goal.w + dx)));
          next.goal.h = Math.max(80, Math.min(220, snap(next.goal.h + dy)));
        }
        return next;
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;

    if (drag.mode === 'move' || drag.mode === 'resize') {
      // Push pre-drag snapshot once if geometry changed
      setHistory((h) => [...h.slice(-29), drag.snapshot]);
      return;
    }

    if (drag.mode === 'create-rect') {
      const rect = drag.createRect ?? { x: drag.startWorldX, y: drag.startWorldY, w: 0, h: 0 };
      const isClick = rect.w < 30 && rect.h < 30;
      if (tool === 'platform' || tool === 'awning' || tool === 'crumble') {
        const defaultW = tool === 'awning' ? 200 : tool === 'crumble' ? 200 : 280;
        const defaultH = tool === 'crumble' ? 42 : 340;
        const newPlat: HookshotPlatform = {
          x: isClick ? drag.startWorldX : rect.x,
          y: isClick ? drag.startWorldY : rect.y,
          w: isClick ? defaultW : Math.max(60, rect.w),
          h: isClick ? defaultH : Math.max(28, rect.h),
          style: tool === 'awning' ? 'sandstone' : tool === 'crumble' ? 'slate' : 'terracotta',
          ...(tool === 'awning' ? { awning: true, bounceVelocity: -780 } : {}),
          ...(tool === 'crumble' ? { crumble: true } : {}),
        };
        const nextIdx = level.platforms.length;
        commitLevel((prev) => ({ ...prev, platforms: [...prev.platforms, newPlat] }));
        setSelection({ kind: 'platform', index: nextIdx });
        setTool('select');
      } else if (tool === 'updraft') {
        const list = level.updrafts ?? [];
        const newUp: HookshotUpdraft = {
          x: isClick ? drag.startWorldX : rect.x,
          y: isClick ? Math.max(80, drag.startWorldY - 140) : rect.y,
          w: isClick ? 96 : Math.max(48, rect.w),
          h: isClick ? 300 : Math.max(90, rect.h),
          force: 1450,
        };
        const nextIdx = list.length;
        commitLevel((prev) => ({ ...prev, updrafts: [...(prev.updrafts ?? []), newUp] }));
        setSelection({ kind: 'updraft', index: nextIdx });
        setTool('select');
      } else if (tool === 'hazard') {
        const list = level.hazards ?? [];
        const newHaz: HookshotHazard = {
          x: isClick ? drag.startWorldX : rect.x,
          y: isClick ? drag.startWorldY : rect.y,
          w: isClick ? 32 : Math.max(24, rect.w),
          h: isClick ? 110 : Math.max(32, rect.h),
          kind: 'barrier',
        };
        const nextIdx = list.length;
        commitLevel((prev) => ({ ...prev, hazards: [...(prev.hazards ?? []), newHaz] }));
        setSelection({ kind: 'hazard', index: nextIdx });
        setTool('select');
      }
    }
  };

  // Draw live editor canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasSize.w * dpr);
    canvas.height = Math.round(canvasSize.h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, canvasSize.h);
    sky.addColorStop(0, level.palette.top);
    sky.addColorStop(0.55, level.palette.mid);
    sky.addColorStop(1, level.palette.bottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvasSize.w, canvasSize.h);

    // World space transform
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-cameraX, 0);

    // Snap Grid
    if (snapEnabled) {
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1 / scale;
      const startX = Math.floor(cameraX / 100) * 100;
      const endX = Math.min(level.worldWidth, cameraX + viewWorldWidth + 100);
      ctx.beginPath();
      for (let gx = startX; gx <= endX; gx += 100) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, WORLD_HEIGHT);
      }
      for (let gy = 100; gy <= WORLD_HEIGHT; gy += 100) {
        ctx.moveTo(startX, gy);
        ctx.lineTo(endX, gy);
      }
      ctx.stroke();
    }

    // World right boundary
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 3 / scale;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(level.worldWidth, 0);
    ctx.lineTo(level.worldWidth, WORLD_HEIGHT);
    ctx.stroke();
    ctx.setLineDash([]);

    // Updrafts
    for (let i = 0; i < (level.updrafts ?? []).length; i++) {
      const u = level.updrafts![i];
      const grad = ctx.createLinearGradient(0, u.y + u.h, 0, u.y);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.06)');
      ctx.fillStyle = grad;
      ctx.fillRect(u.x, u.y, u.w, u.h);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
      ctx.lineWidth = 2 / scale;
      ctx.strokeRect(u.x, u.y, u.w, u.h);
    }

    // Platforms
    for (let i = 0; i < level.platforms.length; i++) {
      const p = level.platforms[i];
      const pal = PLATFORM_FILL[p.style ?? 'terracotta'];
      ctx.fillStyle = pal.body;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = p.crumble ? '#94A3B8' : pal.top;
      ctx.fillRect(p.x, p.y, p.w, Math.min(18, p.h));
      if (p.awning) {
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(p.x, p.y - 6, p.w, 12);
        ctx.fillStyle = '#FEF3C7';
        for (let sx = p.x + 8; sx < p.x + p.w - 10; sx += 28) {
          ctx.fillRect(sx, p.y - 6, 12, 12);
        }
      }
      if (p.crumble) {
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 1.5 / scale;
        ctx.strokeRect(p.x + 2, p.y + 2, p.w - 4, p.h - 4);
        ctx.setLineDash([]);
      }
    }

    // Hazards
    for (let i = 0; i < (level.hazards ?? []).length; i++) {
      const h = level.hazards![i];
      ctx.fillStyle = h.kind === 'steam' ? 'rgba(248, 113, 113, 0.45)' : '#DC2626';
      ctx.fillRect(h.x, h.y, h.w, h.h);
      ctx.strokeStyle = '#FECACA';
      ctx.lineWidth = 2 / scale;
      ctx.strokeRect(h.x, h.y, h.w, h.h);
    }

    // Anchors + lock radii
    for (let i = 0; i < level.anchors.length; i++) {
      const a = level.anchors[i];
      const rad = a.radius ?? 290;
      const isSel = selection?.kind === 'anchor' && selection.index === i;

      ctx.beginPath();
      ctx.arc(a.x, a.y, rad, 0, Math.PI * 2);
      ctx.strokeStyle = isSel ? 'rgba(52, 211, 153, 0.72)' : 'rgba(251, 191, 36, 0.24)';
      ctx.lineWidth = (isSel ? 2.4 : 1.3) / scale;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(a.x, a.y, 13, 0, Math.PI * 2);
      ctx.fillStyle = a.kind === 'ring' ? '#38BDF8' : a.kind === 'lantern' ? '#FB923C' : '#F59E0B';
      ctx.fill();
      ctx.lineWidth = 2.5 / scale;
      ctx.strokeStyle = '#FFFBEB';
      ctx.stroke();
    }

    // Parcels
    for (let i = 0; i < level.parcels.length; i++) {
      const p = level.parcels[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = '#FBBF24';
      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 2 / scale;
      ctx.beginPath();
      ctx.roundRect(-14, -10, 28, 20, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Spawn Marker
    ctx.save();
    ctx.translate(level.spawn.x, level.spawn.y);
    ctx.fillStyle = '#10B981';
    ctx.strokeStyle = '#ECFDF5';
    ctx.lineWidth = 2.5 / scale;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('START', 0, -22);
    ctx.restore();

    // Goal Arch
    const g = level.goal;
    ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
    ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 3 / scale;
    ctx.strokeRect(g.x, g.y, g.w, g.h);
    ctx.fillStyle = '#ECFDF5';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GOAL', g.x + g.w / 2, g.y - 8);

    // Selection Outline & Resize Handle
    if (selection) {
      let rect: { x: number; y: number; w: number; h: number } | null = null;
      let point: { x: number; y: number; r: number } | null = null;
      if (selection.kind === 'platform') rect = level.platforms[selection.index] ?? null;
      else if (selection.kind === 'updraft') rect = (level.updrafts ?? [])[selection.index] ?? null;
      else if (selection.kind === 'hazard') rect = (level.hazards ?? [])[selection.index] ?? null;
      else if (selection.kind === 'goal') rect = level.goal;
      else if (selection.kind === 'anchor') {
        const a = level.anchors[selection.index];
        if (a) point = { x: a.x, y: a.y, r: 22 };
      } else if (selection.kind === 'parcel') {
        const p = level.parcels[selection.index];
        if (p) point = { x: p.x, y: p.y, r: 22 };
      } else if (selection.kind === 'spawn') {
        point = { x: level.spawn.x, y: level.spawn.y, r: 22 };
      }

      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2.5 / scale;
      if (rect) {
        ctx.strokeRect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4);
        // Bottom-right resize knob
        ctx.fillStyle = '#10B981';
        ctx.fillRect(rect.x + rect.w - 7, rect.y + rect.h - 7, 14, 14);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5 / scale;
        ctx.strokeRect(rect.x + rect.w - 7, rect.y + rect.h - 7, 14, 14);
      } else if (point) {
        ctx.beginPath();
        ctx.arc(point.x, point.y, point.r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Active drag-to-create preview box
    if (dragRef.current?.mode === 'create-rect' && dragRef.current.createRect) {
      const cr = dragRef.current.createRect;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
      ctx.fillRect(cr.x, cr.y, cr.w, cr.h);
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2 / scale;
      ctx.strokeRect(cr.x, cr.y, cr.w, cr.h);
    }

    ctx.restore();
    ctx.restore();
  }, [level, canvasSize, scale, cameraX, viewWorldWidth, snapEnabled, selection]);

  const handleLoadTemplate = () => {
    const src = HOOKSHOT_LEVELS.find((l) => l.id === templateId);
    if (!src) return;
    commitLevel((prev) => ({
      ...cloneLevel(src),
      id: prev.id,
      order: prev.order,
      name: `${src.name} Remix`,
      isCustom: true,
      paletteId: src.paletteId ?? 'dawn',
    }));
    setSelection(null);
    setCameraX(0);
    showToast(`Loaded "${src.name}" as base template.`);
  };

  const handleAutoCalcMedals = () => {
    const travelDist = Math.max(1200, level.goal.x - level.spawn.x);
    const diamond = Math.max(5.5, Math.round((travelDist / 395) * 10) / 10);
    commitLevel((prev) => ({
      ...prev,
      medals: {
        diamond,
        platinum: Math.round((diamond * 1.17) * 10) / 10,
        gold: Math.round((diamond * 1.4) * 10) / 10,
        silver: Math.round((diamond * 1.9) * 10) / 10,
        bronze: Math.round((diamond * 2.65) * 10) / 10,
      },
    }));
    showToast('Calculated harder speedrun medal times from course distance.');
  };

  const handleOpenJsonDrawer = () => {
    setJsonText(JSON.stringify(level, null, 2));
    setJsonDrawerOpen((v) => !v);
  };

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      const clean = sanitizeCustomHookshotLevel({
        ...parsed,
        id: level.id,
        order: level.order,
      });
      if (!clean) {
        showToast('Invalid level JSON.');
        return;
      }
      commitLevel(() => clean);
      setSelection(null);
      setCameraX(0);
      setJsonDrawerOpen(false);
      showToast('Level JSON imported.');
    } catch {
      showToast('Could not parse JSON.');
    }
  };

  const handleSave = () => {
    onSaveLevel(cloneLevel(level));
    showToast(`Saved "${level.name}".`);
  };

  const handlePlaytest = () => {
    onPlaytestLevel(cloneLevel(level));
  };

  const selectedPlatform =
    selection?.kind === 'platform' ? level.platforms[selection.index] ?? null : null;
  const selectedAnchor =
    selection?.kind === 'anchor' ? level.anchors[selection.index] ?? null : null;
  const selectedUpdraft =
    selection?.kind === 'updraft' ? (level.updrafts ?? [])[selection.index] ?? null : null;
  const selectedHazard =
    selection?.kind === 'hazard' ? (level.hazards ?? [])[selection.index] ?? null : null;
  const selectedParcel =
    selection?.kind === 'parcel' ? level.parcels[selection.index] ?? null : null;

  return (
    <div className="space-y-4 pb-6">
      {/* Editor Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exit Editor</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg font-bold tracking-tight text-stone-900 dark:text-stone-100 truncate">
                {level.name}
              </h1>
              {level.isSpeedrun && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  <Timer className="w-3 h-3" aria-hidden="true" />
                  <span>Speedrun</span>
                </span>
              )}
            </div>
            <div className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
              {level.worldWidth}px · {level.platforms.length} roofs · {level.anchors.length} anchors ·{' '}
              {level.parcels.length} airmail
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {notice && (
            <span className="font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400 mr-1">
              {notice}
            </span>
          )}
          <button
            type="button"
            disabled={history.length === 0}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 px-3.5 py-1.5 text-xs font-semibold text-stone-900 dark:text-stone-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Save Level</span>
          </button>

          <button
            type="button"
            onClick={handlePlaytest}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-1.5 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>Playtest</span>
          </button>
        </div>
      </div>

      {/* Main Editor Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
        {/* Left: Tools + Canvas + Minimap */}
        <div className="space-y-3 min-w-0">
          {/* Tool Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-2.5">
            <div className="flex flex-wrap items-center gap-1">
              {TOOL_BUTTONS.map((tb) => {
                const active = tool === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setTool(tb.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {tb.icon}
                    <span>{tb.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSnapEnabled((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                  snapEnabled
                    ? 'border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                }`}
              >
                <Grid className="w-3 h-3" aria-hidden="true" />
                <span>Snap {snapEnabled ? '20px' : 'Off'}</span>
              </button>

              <select
                aria-label="Editor Zoom"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1 text-xs font-mono text-stone-700 dark:text-stone-200"
              >
                <option value={0.65}>65% Zoom</option>
                <option value={0.85}>85% Zoom</option>
                <option value={1}>100% Zoom</option>
              </select>
            </div>
          </div>

          {/* Interactive 2D Canvas */}
          <div
            ref={stageWrapRef}
            className="relative h-[54svh] min-h-[380px] max-h-[600px] overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-900 shadow-lg select-none"
            onContextMenu={(e) => e.preventDefault()}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={(e) => {
                if (Math.abs(e.deltaX) > 0 || e.shiftKey) {
                  e.preventDefault();
                  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
                  setCameraX((c) => Math.max(0, Math.min(maxCameraX, c + delta * 1.4)));
                }
              }}
              className={`block h-full w-full touch-none ${
                tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
              }`}
            />

            <div className="pointer-events-none absolute left-3 bottom-2.5 rounded-lg bg-stone-950/75 px-2.5 py-1 font-mono text-[11px] text-stone-200 tabular-nums backdrop-blur-xs">
              x={Math.round(cameraX)}px · Click/drag roofs or elements · Delete key removes selected
            </div>
          </div>

          {/* Minimap Camera Scrubber */}
          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums">
              <span>Course Minimap (0 — {level.worldWidth}px)</span>
              <span>View: {Math.round(cameraX)}px</span>
            </div>
            <input
              type="range"
              aria-label="Scroll course horizontally"
              min={0}
              max={Math.max(1, Math.round(maxCameraX))}
              value={Math.round(Math.min(maxCameraX, cameraX))}
              onChange={(e) => setCameraX(Number(e.target.value))}
              className="w-full accent-emerald-600 cursor-pointer"
            />
          </div>
        </div>

        {/* Right: Inspector Panel */}
        <aside className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-4 space-y-4">
          <div className="grid grid-cols-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900 p-1">
            <button
              type="button"
              onClick={() => setInspectorTab('course')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                inspectorTab === 'course'
                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Course</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('item')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                inspectorTab === 'item'
                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Selected</span>
            </button>
          </div>

          {inspectorTab === 'course' ? (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Level Name
                  </span>
                  <input
                    type="text"
                    maxLength={48}
                    value={level.name}
                    onChange={(e) => setLevel((p) => ({ ...p, name: e.target.value }))}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Subtitle
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={level.subtitle}
                    onChange={(e) => setLevel((p) => ({ ...p, subtitle: e.target.value }))}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                  />
                </label>

                {/* Speedrun Marker Toggle */}
                <label className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-50/60 dark:bg-amber-950/25 px-3 py-2.5 cursor-pointer">
                  <div className="space-y-0.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-900 dark:text-stone-100">
                      <Timer className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span>Mark as Speedrun</span>
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Tag this course as a Speedrun trial in your districts list.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(level.isSpeedrun)}
                    onChange={(e) =>
                      commitLevel((p) => ({ ...p, isSpeedrun: e.target.checked }))
                    }
                    className="h-4 w-4 accent-amber-500"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Difficulty
                    </span>
                    <select
                      value={level.difficulty}
                      onChange={(e) =>
                        commitLevel((p) => ({
                          ...p,
                          difficulty: e.target.value as HookshotLevelDef['difficulty'],
                        }))
                      }
                      className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                      <option value="Expert">Expert</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Sky Palette
                    </span>
                    <select
                      value={level.paletteId ?? 'dawn'}
                      onChange={(e) => {
                        const paletteId = e.target.value as HookshotPaletteId;
                        commitLevel((p) => ({
                          ...p,
                          paletteId,
                          palette: getHookshotPalette(paletteId),
                        }));
                      }}
                      className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                    >
                      {HOOKSHOT_PALETTE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-stone-300">
                    <span>Course Length (px)</span>
                    <span className="font-mono tabular-nums">{level.worldWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={2400}
                    max={14000}
                    step={200}
                    value={level.worldWidth}
                    onChange={(e) => {
                      const nextW = Number(e.target.value);
                      setLevel((p) => ({ ...p, worldWidth: nextW }));
                    }}
                    className="w-full accent-emerald-600"
                  />
                </label>

                {/* Medal Targets */}
                <div className="space-y-1.5 pt-1 border-t border-stone-200/70 dark:border-stone-800/70">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Target Times (sec)
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoCalcMedals}
                      className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Auto-Calc
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 font-mono text-xs tabular-nums">
                    {(
                      [
                        ['diamond', 'Diamond'],
                        ['platinum', 'Platinum'],
                        ['gold', 'Gold'],
                        ['silver', 'Silver'],
                        ['bronze', 'Bronze'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="space-y-0.5">
                        <span className="block text-[10px] text-stone-500">{lbl}</span>
                        <input
                          type="number"
                          step="0.5"
                          min={4}
                          max={300}
                          value={level.medals[k]}
                          onChange={(e) => {
                            const val = Math.max(4, Number(e.target.value) || 4);
                            setLevel((p) => ({
                              ...p,
                              medals: { ...p.medals, [k]: val },
                            }));
                          }}
                          className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1 text-xs text-stone-900 dark:text-stone-100"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Clone Official District */}
                <div className="space-y-1.5 pt-2 border-t border-stone-200/70 dark:border-stone-800/70">
                  <span className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Load District as Base
                  </span>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Template district"
                      value={templateId}
                      onChange={(e) => setTemplateId(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                    >
                      {HOOKSHOT_LEVELS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {String(d.order).padStart(2, '0')} · {d.name}
                          {d.isSpeedrun ? ' (Speedrun)' : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleLoadTemplate}
                      className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 px-2.5 py-1.5 text-xs font-semibold text-stone-800 dark:text-stone-100 whitespace-nowrap"
                    >
                      Clone
                    </button>
                  </div>
                </div>

                {/* JSON Share / Backup */}
                <div className="pt-2 border-t border-stone-200/70 dark:border-stone-800/70 space-y-2">
                  <button
                    type="button"
                    onClick={handleOpenJsonDrawer}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 py-1.5 px-3 text-xs font-semibold text-stone-700 dark:text-stone-200 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{jsonDrawerOpen ? 'Hide JSON Import/Export' : 'JSON Import / Export'}</span>
                  </button>

                  {jsonDrawerOpen && (
                    <div className="space-y-2">
                      <textarea
                        rows={5}
                        value={jsonText}
                        onChange={(e) => setJsonText(e.target.value)}
                        aria-label="Level JSON"
                        className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-2 font-mono text-[11px] text-stone-800 dark:text-stone-200"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(JSON.stringify(level, null, 2));
                              showToast('Copied level JSON.');
                            } catch {
                              showToast('Select text above to copy.');
                            }
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>Copy</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleImportJson}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-1.5 text-xs font-semibold text-white"
                        >
                          <Upload className="w-3 h-3" aria-hidden="true" />
                          <span>Import</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {!selection ? (
                <div className="rounded-xl border border-dashed border-stone-300 dark:border-stone-700 p-5 text-center space-y-1.5">
                  <MousePointer2 className="w-5 h-5 mx-auto text-stone-400" aria-hidden="true" />
                  <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Nothing selected
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Click any roof, anchor, updraft, parcel, hazard, spawn, or goal on the canvas to inspect or edit it.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      {selection.kind}
                    </span>
                    {selection.kind !== 'spawn' && selection.kind !== 'goal' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={duplicateSelection}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2 py-1 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                          <span>Copy</span>
                        </button>
                        <button
                          type="button"
                          onClick={deleteSelection}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-2 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {selectedPlatform && selection?.kind === 'platform' && (
                    <div className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                        {(['x', 'y', 'w', 'h'] as const).map((field) => (
                          <label key={field} className="space-y-0.5">
                            <span className="text-[10px] uppercase text-stone-500">{field}</span>
                            <input
                              type="number"
                              step={10}
                              value={Math.round(selectedPlatform[field])}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                commitLevel((prev) => ({
                                  ...prev,
                                  platforms: prev.platforms.map((p, i) =>
                                    i === selection.index ? { ...p, [field]: val } : p
                                  ),
                                }));
                              }}
                              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1 text-xs text-stone-900 dark:text-stone-100"
                            />
                          </label>
                        ))}
                      </div>

                      <label className="block space-y-1">
                        <span className="font-semibold text-stone-700 dark:text-stone-300">
                          Roof Style
                        </span>
                        <select
                          value={selectedPlatform.style ?? 'terracotta'}
                          onChange={(e) => {
                            const style = e.target.value as HookshotPlatform['style'];
                            commitLevel((prev) => ({
                              ...prev,
                              platforms: prev.platforms.map((p, i) =>
                                i === selection.index ? { ...p, style } : p
                              ),
                            }));
                          }}
                          className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                        >
                          <option value="terracotta">Terracotta</option>
                          <option value="sandstone">Sandstone</option>
                          <option value="slate">Slate</option>
                          <option value="steel">Steel</option>
                          <option value="bridge">Bridge</option>
                        </select>
                      </label>

                      <div className="flex flex-col gap-2">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedPlatform.awning)}
                            onChange={(e) => {
                              const awning = e.target.checked;
                              commitLevel((prev) => ({
                                ...prev,
                                platforms: prev.platforms.map((p, i) =>
                                  i === selection.index
                                    ? {
                                        ...p,
                                        awning,
                                        bounceVelocity: awning ? p.bounceVelocity ?? -780 : undefined,
                                      }
                                    : p
                                ),
                              }));
                            }}
                            className="accent-emerald-600"
                          />
                          <span className="font-medium text-stone-800 dark:text-stone-200">
                            Bouncy Cafe Awning
                          </span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedPlatform.crumble)}
                            onChange={(e) => {
                              const crumble = e.target.checked;
                              commitLevel((prev) => ({
                                ...prev,
                                platforms: prev.platforms.map((p, i) =>
                                  i === selection.index ? { ...p, crumble } : p
                                ),
                              }));
                            }}
                            className="accent-emerald-600"
                          />
                          <span className="font-medium text-stone-800 dark:text-stone-200">
                            Crumbling Slate Ledge
                          </span>
                        </label>
                      </div>
                    </div>
                  )}

                  {selectedAnchor && selection?.kind === 'anchor' && (
                    <div className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                        {(['x', 'y'] as const).map((field) => (
                          <label key={field} className="space-y-0.5">
                            <span className="text-[10px] uppercase text-stone-500">{field}</span>
                            <input
                              type="number"
                              step={10}
                              value={Math.round(selectedAnchor[field])}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                commitLevel((prev) => ({
                                  ...prev,
                                  anchors: prev.anchors.map((a, i) =>
                                    i === selection.index ? { ...a, [field]: val } : a
                                  ),
                                }));
                              }}
                              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1 text-xs text-stone-900 dark:text-stone-100"
                            />
                          </label>
                        ))}
                      </div>

                      <label className="block space-y-1">
                        <span className="font-semibold text-stone-700 dark:text-stone-300">
                          Anchor Type
                        </span>
                        <select
                          value={selectedAnchor.kind ?? 'bell'}
                          onChange={(e) => {
                            const kind = e.target.value as HookshotAnchor['kind'];
                            commitLevel((prev) => ({
                              ...prev,
                              anchors: prev.anchors.map((a, i) =>
                                i === selection.index ? { ...a, kind } : a
                              ),
                            }));
                          }}
                          className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                        >
                          <option value="bell">Bell</option>
                          <option value="ring">Brass Ring</option>
                          <option value="crane">Harbor Crane</option>
                          <option value="lantern">Lantern</option>
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <div className="flex justify-between font-semibold text-stone-700 dark:text-stone-300">
                          <span>Lock Radius</span>
                          <span className="font-mono tabular-nums">{selectedAnchor.radius ?? 290}px</span>
                        </div>
                        <input
                          type="range"
                          min={180}
                          max={440}
                          step={5}
                          value={selectedAnchor.radius ?? 290}
                          onChange={(e) => {
                            const radius = Number(e.target.value);
                            commitLevel((prev) => ({
                              ...prev,
                              anchors: prev.anchors.map((a, i) =>
                                i === selection.index ? { ...a, radius } : a
                              ),
                            }));
                          }}
                          className="w-full accent-emerald-600"
                        />
                      </label>
                    </div>
                  )}

                  {selectedUpdraft && selection?.kind === 'updraft' && (
                    <div className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                        {(['x', 'y', 'w', 'h'] as const).map((field) => (
                          <label key={field} className="space-y-0.5">
                            <span className="text-[10px] uppercase text-stone-500">{field}</span>
                            <input
                              type="number"
                              step={10}
                              value={Math.round(selectedUpdraft[field])}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                commitLevel((prev) => ({
                                  ...prev,
                                  updrafts: (prev.updrafts ?? []).map((u, i) =>
                                    i === selection.index ? { ...u, [field]: val } : u
                                  ),
                                }));
                              }}
                              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1 text-xs text-stone-900 dark:text-stone-100"
                            />
                          </label>
                        ))}
                      </div>
                      <label className="block space-y-1">
                        <div className="flex justify-between font-semibold text-stone-700 dark:text-stone-300">
                          <span className="inline-flex items-center gap-1">
                            <ArrowUp className="w-3 h-3" aria-hidden="true" />
                            Lift Force
                          </span>
                          <span className="font-mono tabular-nums">{selectedUpdraft.force}</span>
                        </div>
                        <input
                          type="range"
                          min={600}
                          max={2400}
                          step={50}
                          value={selectedUpdraft.force}
                          onChange={(e) => {
                            const force = Number(e.target.value);
                            commitLevel((prev) => ({
                              ...prev,
                              updrafts: (prev.updrafts ?? []).map((u, i) =>
                                i === selection.index ? { ...u, force } : u
                              ),
                            }));
                          }}
                          className="w-full accent-emerald-600"
                        />
                      </label>
                    </div>
                  )}

                  {selectedHazard && selection?.kind === 'hazard' && (
                    <div className="space-y-3 text-xs">
                      <label className="block space-y-1">
                        <span className="font-semibold text-stone-700 dark:text-stone-300">
                          Hazard Type
                        </span>
                        <select
                          value={selectedHazard.kind}
                          onChange={(e) => {
                            const kind = e.target.value as HookshotHazard['kind'];
                            commitLevel((prev) => ({
                              ...prev,
                              hazards: (prev.hazards ?? []).map((h, i) =>
                                i === selection.index ? { ...h, kind } : h
                              ),
                            }));
                          }}
                          className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                        >
                          <option value="barrier">Warning Barrier</option>
                          <option value="steam">Pulsing Steam Vent</option>
                        </select>
                      </label>
                      <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                        {(['x', 'y', 'w', 'h'] as const).map((field) => (
                          <label key={field} className="space-y-0.5">
                            <span className="text-[10px] uppercase text-stone-500">{field}</span>
                            <input
                              type="number"
                              step={10}
                              value={Math.round(selectedHazard[field])}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                commitLevel((prev) => ({
                                  ...prev,
                                  hazards: (prev.hazards ?? []).map((h, i) =>
                                    i === selection.index ? { ...h, [field]: val } : h
                                  ),
                                }));
                              }}
                              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1 text-xs text-stone-900 dark:text-stone-100"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedParcel && selection?.kind === 'parcel' && (
                    <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                      {(['x', 'y'] as const).map((field) => (
                        <label key={field} className="space-y-0.5">
                          <span className="text-[10px] uppercase text-stone-500">{field}</span>
                          <input
                            type="number"
                            step={10}
                            value={Math.round(selectedParcel[field])}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              commitLevel((prev) => ({
                                ...prev,
                                parcels: prev.parcels.map((p, i) =>
                                  i === selection.index ? { ...p, [field]: val } : p
                                ),
                              }));
                            }}
                            className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1 text-xs text-stone-900 dark:text-stone-100"
                          />
                        </label>
                      ))}
                    </div>
                  )}

                  {selection?.kind === 'spawn' && (
                    <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                      {(['x', 'y'] as const).map((field) => (
                        <label key={field} className="space-y-0.5">
                          <span className="text-[10px] uppercase text-stone-500">{field}</span>
                          <input
                            type="number"
                            step={10}
                            value={Math.round(level.spawn[field])}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              commitLevel((prev) => ({
                                ...prev,
                                spawn: { ...prev.spawn, [field]: val },
                              }));
                            }}
                            className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1 text-xs text-stone-900 dark:text-stone-100"
                          />
                        </label>
                      ))}
                    </div>
                  )}

                  {selection?.kind === 'goal' && (
                    <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                      {(['x', 'y', 'w', 'h'] as const).map((field) => (
                        <label key={field} className="space-y-0.5">
                          <span className="text-[10px] uppercase text-stone-500">{field}</span>
                          <input
                            type="number"
                            step={10}
                            value={Math.round(level.goal[field])}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              commitLevel((prev) => ({
                                ...prev,
                                goal: { ...prev.goal, [field]: val },
                              }));
                            }}
                            className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2 py-1 text-xs text-stone-900 dark:text-stone-100"
                          />
                        </label>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelection(null)}
                    className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 py-1.5 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Done Inspecting</span>
                  </button>
                </>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
