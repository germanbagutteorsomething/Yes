import * as THREE from 'three';
import type {
  AutobahnRegionId,
  AutobahnRoadId,
  AutobahnRoadKind,
} from '../types/autobahn';

export const ROAD_HALF_WIDTH = 13.6;
export const LANE_WIDTH = 3.7;
export const MEDIAN_HALF_WIDTH = 1.2;
export const FORWARD_LANE_X = [3.05, 6.75, 10.45];
export const ONCOMING_LANE_X = [-3.05, -6.75, -10.45];

export interface RoadFrame {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  regionId: AutobahnRegionId;
}

export interface RoadExitDef {
  id: string;
  label: string;
  routeBadge: string;
  targetRoadId: AutobahnRoadId;
  targetRoadKind: AutobahnRoadKind;
  startS: number; // taper begins
  commitS: number; // switch happens here if player is in right lane / signalling right
  endS: number;
}

export interface SpeedTrapDef {
  roadId: AutobahnRoadId;
  s: number;
  limitKmh: number;
  pos: THREE.Vector3;
  flashMesh: THREE.Mesh;
}

export interface GasStationDef {
  roadId: AutobahnRoadId;
  s: number;
  pos: THREE.Vector3;
  minLaneX: number;
}

export interface RoadSegmentData {
  id: AutobahnRoadId;
  name: string;
  routeBadge: string;
  kind: AutobahnRoadKind;
  closed: boolean;
  totalLength: number;
  halfWidth: number;
  hasMedian: boolean;
  speedLimitKmh: number | null;
  forwardLanesX: number[];
  oncomingLanesX: number[];
  sampleFrame: (s: number, out: RoadFrame) => RoadFrame;
  regionAtS: (s: number) => AutobahnRegionId;
  exits: RoadExitDef[];
  mergeTarget?: {
    roadId: AutobahnRoadId;
    s: number;
    laneX: number;
  };
  minimapPoints: { x: number; z: number }[];
}

export interface MinimapStaticData {
  roads: {
    id: AutobahnRoadId;
    kind: AutobahnRoadKind;
    routeBadge: string;
    points: { x: number; z: number }[];
    closed: boolean;
  }[];
  exits: { x: number; z: number; routeBadge: string; kind: AutobahnRoadKind }[];
  gasStations: { x: number; z: number }[];
}

export interface AutobahnWorldData {
  group: THREE.Group;
  roads: Record<AutobahnRoadId, RoadSegmentData>;
  roadList: RoadSegmentData[];
  // Backwards-friendly aliases pointing to main A8
  totalLength: number;
  sampleFrame: (s: number, out: RoadFrame) => RoadFrame;
  regionAtS: (s: number) => AutobahnRegionId;
  gasStationS: number;
  gasStations: GasStationDef[];
  speedTraps: SpeedTrapDef[];
  turbineRotors: THREE.Object3D[];
  streetLampMats: THREE.MeshStandardMaterial[];
  houseWindowMats: THREE.MeshStandardMaterial[];
  minimapData: MinimapStaticData;
  dispose: () => void;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Fast O(1) arc-length LUT sampler — eliminates CatmullRomCurve3.getPointAt lag spikes!
function buildRoadSegmentLUT(
  curve: THREE.CatmullRomCurve3,
  closed: boolean,
  sampleCount: number,
  regionFn: (t: number) => AutobahnRegionId
): {
  totalLength: number;
  sampleFrame: (s: number, out: RoadFrame) => RoadFrame;
  regionAtS: (s: number) => AutobahnRegionId;
  minimapPoints: { x: number; z: number }[];
} {
  const totalLength = curve.getLength();
  const px = new Float32Array(sampleCount + 1);
  const py = new Float32Array(sampleCount + 1);
  const pz = new Float32Array(sampleCount + 1);
  const tx = new Float32Array(sampleCount + 1);
  const ty = new Float32Array(sampleCount + 1);
  const tz = new Float32Array(sampleCount + 1);
  const rx = new Float32Array(sampleCount + 1);
  const rz = new Float32Array(sampleCount + 1);

  const tmpP = new THREE.Vector3();
  const tmpT = new THREE.Vector3();
  const tmpR = new THREE.Vector3();
  const minimapPoints: { x: number; z: number }[] = [];
  const mmStep = Math.max(1, Math.floor(sampleCount / 64));

  for (let i = 0; i <= sampleCount; i++) {
    const u = Math.min(1, i / sampleCount);
    curve.getPointAt(u, tmpP);
    curve.getTangentAt(u, tmpT);
    tmpT.normalize();
    tmpR.crossVectors(tmpT, WORLD_UP).normalize();

    px[i] = tmpP.x;
    // Clamp road elevation >= 0 so Catmull-Rom never dips underneath the ground plane!
    py[i] = Math.max(0, tmpP.y);
    pz[i] = tmpP.z;
    tx[i] = tmpT.x;
    ty[i] = tmpT.y;
    tz[i] = tmpT.z;
    rx[i] = tmpR.x;
    rz[i] = tmpR.z;

    if (i % mmStep === 0 || i === sampleCount) {
      minimapPoints.push({ x: tmpP.x, z: tmpP.z });
    }
  }

  // Recompute smooth tangent Y after height clamping so slopes match the mesh
  const segLen = Math.max(0.01, totalLength / sampleCount);
  for (let i = 0; i <= sampleCount; i++) {
    const prev = i === 0 ? (closed ? sampleCount - 1 : 0) : i - 1;
    const next = i === sampleCount ? (closed ? 1 : sampleCount) : i + 1;
    const span = (i === 0 || i === sampleCount) && !closed ? segLen : segLen * 2;
    const dy = (py[next] - py[prev]) / span;
    const horiz = Math.hypot(tx[i], tz[i]) || 1;
    const len = Math.hypot(horiz, dy);
    tx[i] = (tx[i] / horiz) * (horiz / len);
    tz[i] = (tz[i] / horiz) * (horiz / len);
    ty[i] = dy / len;
  }

  const invLen = sampleCount / Math.max(0.001, totalLength);

  const sampleFrame = (s: number, out: RoadFrame): RoadFrame => {
    const cs = closed
      ? (((s % totalLength) + totalLength) % totalLength)
      : Math.max(0, Math.min(totalLength - 0.01, s));
    const f = cs * invLen;
    const i0 = Math.min(sampleCount - 1, Math.max(0, Math.floor(f)));
    const i1 = i0 + 1;
    const a = f - i0;
    const b = 1 - a;

    out.pos.set(
      px[i0] * b + px[i1] * a,
      py[i0] * b + py[i1] * a,
      pz[i0] * b + pz[i1] * a
    );
    out.tangent.set(
      tx[i0] * b + tx[i1] * a,
      ty[i0] * b + ty[i1] * a,
      tz[i0] * b + tz[i1] * a
    );
    out.right.set(rx[i0] * b + rx[i1] * a, 0, rz[i0] * b + rz[i1] * a);
    out.up.set(0, 1, 0);
    out.regionId = regionFn(cs / totalLength);
    return out;
  };

  const regionAtS = (s: number): AutobahnRegionId => {
    const cs = closed
      ? (((s % totalLength) + totalLength) % totalLength)
      : Math.max(0, Math.min(totalLength, s));
    return regionFn(cs / totalLength);
  };

  return { totalLength, sampleFrame, regionAtS, minimapPoints };
}

function makeAsphaltTexture(
  kind: AutobahnRoadKind,
  halfWidth: number,
  maxAnisotropy: number,
  isLowEnd: boolean
): THREE.CanvasTexture {
  const w = isLowEnd ? 512 : 1024;
  const h = isLowEnd ? 512 : 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle =
    kind === 'city' ? '#363b42' : kind === 'landstrasse' ? '#323538' : '#2b2f35';
  ctx.fillRect(0, 0, w, h);

  const rand = seededRandom(kind === 'autobahn' ? 88421 : kind === 'city' ? 2219 : 7741);
  const specks = isLowEnd ? 3500 : 12000;
  for (let i = 0; i < specks; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = 38 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const pxPerM = w / (halfWidth * 2);
  const toPx = (m: number) => (m + halfWidth) * pxPerM;

  const drawSolid = (m: number, widthM: number, color = '#e5e7eb') => {
    ctx.fillStyle = color;
    const lw = Math.max(2, widthM * pxPerM);
    ctx.fillRect(toPx(m) - lw / 2, 0, lw, h);
  };
  const drawDashed = (m: number, widthM: number, dashes = 4, color = '#e5e7eb') => {
    ctx.fillStyle = color;
    const lw = Math.max(2, widthM * pxPerM);
    const x = toPx(m) - lw / 2;
    const step = h / dashes;
    for (let y = step * 0.14; y < h; y += step) {
      ctx.fillRect(x, y, lw, step * 0.48);
    }
  };

  if (kind === 'autobahn') {
    for (const laneCenter of [...ONCOMING_LANE_X, ...FORWARD_LANE_X]) {
      const cx = toPx(laneCenter);
      const half = 1.45 * pxPerM;
      const grad = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
      grad.addColorStop(0, 'rgba(15,17,20,0)');
      grad.addColorStop(0.28, 'rgba(15,17,20,0.34)');
      grad.addColorStop(0.5, 'rgba(15,17,20,0.06)');
      grad.addColorStop(0.72, 'rgba(15,17,20,0.34)');
      grad.addColorStop(1, 'rgba(15,17,20,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - half, 0, half * 2, h);
    }
    ctx.fillStyle = '#52575e';
    ctx.fillRect(toPx(-1.2), 0, 2.4 * pxPerM, h);
    drawSolid(-12.3, 0.26);
    drawSolid(-1.22, 0.22);
    drawSolid(1.22, 0.22);
    drawSolid(12.3, 0.26);
    drawDashed(-8.6, 0.16, 4);
    drawDashed(-4.9, 0.16, 4);
    drawDashed(4.9, 0.16, 4);
    drawDashed(8.6, 0.16, 4);
  } else if (kind === 'city') {
    // 2+2 German urban boulevard with painted center divider & outer curb band
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(0, 0, toPx(-halfWidth + 0.55), h);
    ctx.fillRect(toPx(halfWidth - 0.55), 0, w, h);
    drawSolid(-0.35, 0.18, '#f8fafc');
    drawSolid(0.35, 0.18, '#f8fafc');
    drawDashed(-4.0, 0.16, 5, '#e2e8f0');
    drawDashed(4.0, 0.16, 5, '#e2e8f0');
    drawSolid(-halfWidth + 0.72, 0.2, '#e2e8f0');
    drawSolid(halfWidth - 0.72, 0.2, '#e2e8f0');
  } else {
    // Winding 1+1 German Landstraße (yellow-tinted edge warmth, crisp white center dashed line!)
    drawSolid(-halfWidth + 0.45, 0.22, '#f1f5f9');
    drawSolid(halfWidth - 0.45, 0.22, '#f1f5f9');
    drawDashed(0, 0.2, 4, '#f8fafc');
    // Tire tracks
    for (const laneCenter of [-2.4, 2.4]) {
      const cx = toPx(laneCenter);
      const half = 1.4 * pxPerM;
      const grad = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
      grad.addColorStop(0, 'rgba(15,17,20,0)');
      grad.addColorStop(0.3, 'rgba(15,17,20,0.28)');
      grad.addColorStop(0.7, 'rgba(15,17,20,0.28)');
      grad.addColorStop(1, 'rgba(15,17,20,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - half, 0, half * 2, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, isLowEnd ? 2 : 8);
  return tex;
}

function makeGrassTexture(maxAnisotropy: number, isLowEnd: boolean): THREE.CanvasTexture {
  const size = isLowEnd ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3f5f32';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRandom(55123);
  const count = isLowEnd ? 1600 : 4800;
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 45 + Math.floor(rand() * 35);
    const g = 78 + Math.floor(rand() * 44);
    const b = 34 + Math.floor(rand() * 24);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, y, 4 + rand() * 8, 4 + rand() * 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(170, 170);
  tex.anisotropy = Math.min(maxAnisotropy, isLowEnd ? 1 : 4);
  return tex;
}

function makeCityApartmentTexture(
  wallHex: string,
  accentHex: string,
  seed: number,
  isLowEnd: boolean
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = isLowEnd ? 256 : 512;
  const h = isLowEnd ? 256 : 512;
  const c = document.createElement('canvas');
  const ec = document.createElement('canvas');
  c.width = ec.width = w;
  c.height = ec.height = h;
  const ctx = c.getContext('2d')!;
  const ectx = ec.getContext('2d')!;

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  const floors = 5;
  const fh = h / floors;
  for (let f = 0; f < floors; f++) {
    ctx.fillRect(0, f * fh, w, Math.max(2, h * 0.012));
  }

  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, h - fh, w, fh);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, h - fh, w, fh * 0.22);

  const rand = seededRandom(seed);
  for (let s = 0; s < 3; s++) {
    const sx = (s + 0.14) * (w / 3);
    const sw = (w / 3) * 0.72;
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(sx, h - fh * 0.7, sw, fh * 0.56);
    ectx.fillStyle = '#fde68a';
    ectx.fillRect(sx, h - fh * 0.7, sw, fh * 0.56);
  }

  const cols = 4;
  const cw = w / cols;
  for (let f = 0; f < floors - 1; f++) {
    for (let col = 0; col < cols; col++) {
      const wx = col * cw + cw * 0.22;
      const wy = f * fh + fh * 0.2;
      const ww = cw * 0.56;
      const wh = fh * 0.58;
      const lit = rand() > 0.48;
      ctx.fillStyle = lit ? '#fde68a' : '#2b394a';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(2, w * 0.008);
      ctx.strokeRect(wx, wy, ww, wh);
      if (lit) {
        ectx.fillStyle = rand() > 0.5 ? '#fbbf24' : '#fef08a';
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function makeSkyscraperTexture(isLowEnd: boolean): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = isLowEnd ? 256 : 512;
  const h = isLowEnd ? 512 : 512;
  const c = document.createElement('canvas');
  const ec = document.createElement('canvas');
  c.width = ec.width = w;
  c.height = ec.height = h;
  const ctx = c.getContext('2d')!;
  const ectx = ec.getContext('2d')!;

  ctx.fillStyle = '#1f3347';
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  const rand = seededRandom(4242);
  const rows = 16;
  const cols = 8;
  const rh = h / rows;
  const cw = w / cols;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = rand() > 0.52;
      const shade = 48 + Math.floor(rand() * 35);
      ctx.fillStyle = lit ? '#dbeafe' : `rgb(${shade},${shade + 22},${shade + 42})`;
      ctx.fillRect(col * cw + 2, r * rh + 3, cw - 4, rh - 5);
      if (lit) {
        ectx.fillStyle = rand() > 0.35 ? '#93c5fd' : '#fef08a';
        ectx.fillRect(col * cw + 2, r * rh + 3, cw - 4, rh - 5);
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function makeGantrySignTexture(
  route: string,
  dest1: string,
  dest2: string,
  badge: string,
  unrestricted: boolean,
  maxAnisotropy: number,
  bgHex = '#0c4ea2',
  isExitRight = false
): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const isYellow = bgHex.toLowerCase() === '#eab308' || bgHex.toLowerCase() === '#d97706';
  const fg = isYellow ? '#111827' : '#ffffff';

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = isYellow ? '#111827' : '#f8fafc';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = bgHex;
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(42, 36, 150, 68, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = 'bold 38px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(route, 117, 72);

  ctx.textAlign = 'left';
  ctx.font = 'bold 52px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(dest1, 218, 76);
  ctx.font = '600 34px "DM Sans", Arial, sans-serif';
  ctx.fillStyle = isYellow ? '#1f2937' : '#e2e8f0';
  ctx.fillText(dest2, 218, 146);

  if (isExitRight) {
    ctx.fillStyle = fg;
    ctx.font = 'bold 92px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↗', w - 120, 122);
  } else {
    ctx.fillStyle = fg;
    for (const ax of [300, 520, 740]) {
      ctx.beginPath();
      ctx.moveTo(ax, 224);
      ctx.lineTo(ax - 18, 198);
      ctx.lineTo(ax - 6, 198);
      ctx.lineTo(ax - 6, 180);
      ctx.lineTo(ax + 6, 180);
      ctx.lineTo(ax + 6, 198);
      ctx.lineTo(ax + 18, 198);
      ctx.closePath();
      ctx.fill();
    }

    const cx = w - 122;
    const cy = 118;
    if (unrestricted) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(cx, cy, 66, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, 60, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 7;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - 40 + i * 7, cy + 36 + i * 4);
        ctx.lineTo(cx + 36 + i * 7, cy - 40 + i * 4);
        ctx.stroke();
      }
    } else if (badge) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(cx, cy, 66, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 46px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(badge, cx, cy + 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  return tex;
}

function makeFachwerkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ede3cf';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#3b2416';
  ctx.lineWidth = 14;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size / 2, 0);
  ctx.moveTo(size, size / 2);
  ctx.lineTo(size / 2, 0);
  ctx.moveTo(0, size);
  ctx.lineTo(size / 2, size / 2);
  ctx.moveTo(size, size);
  ctx.lineTo(size / 2, size / 2);
  ctx.stroke();

  const drawWin = (x: number, y: number) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, y, 40, 48);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, 40, 48);
    ctx.beginPath();
    ctx.moveTo(x + 20, y);
    ctx.lineTo(x + 20, y + 48);
    ctx.moveTo(x, y + 24);
    ctx.lineTo(x + 40, y + 24);
    ctx.stroke();
  };
  drawWin(44, 38);
  drawWin(172, 38);
  drawWin(44, 166);
  drawWin(172, 166);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  return tex;
}

function makeTankstelleSignTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, h - 18, w, 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TANKSTELLE · 24H', w / 2, h / 2 - 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGoreChevronTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2b2f35';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 14;
  for (let y = -128; y < h + 128; y += 34) {
    ctx.beginPath();
    ctx.moveTo(-16, y + 64);
    ctx.lineTo(w + 16, y);
    ctx.stroke();
  }
  // Crisp outer white border
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 8, h);
  ctx.fillRect(w - 8, 0, 8, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  return tex;
}

function makeCountdownBakeTexture(stripes: 1 | 2 | 3): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#0b4ea2';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = '#0b4ea2';
  for (let i = 0; i < stripes; i++) {
    const yBase = 34 + i * 62;
    ctx.beginPath();
    ctx.moveTo(10, yBase + 34);
    ctx.lineTo(w - 10, yBase);
    ctx.lineTo(w - 10, yBase + 30);
    ctx.lineTo(10, yBase + 64);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 28px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${stripes * 100}m`, w / 2, h - 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeExitForkSignTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0b4ea2';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = '#f8fafc';
  // Left straight arrow + right exit diagonal arrow
  ctx.beginPath();
  ctx.moveTo(32, 98);
  ctx.lineTo(32, 44);
  ctx.lineTo(20, 48);
  ctx.lineTo(40, 22);
  ctx.lineTo(60, 48);
  ctx.lineTo(48, 44);
  ctx.lineTo(48, 98);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(64, 96);
  ctx.lineTo(86, 52);
  ctx.lineTo(74, 48);
  ctx.lineTo(104, 28);
  ctx.lineTo(108, 64);
  ctx.lineTo(96, 58);
  ctx.lineTo(78, 96);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildAutobahnWorld(maxAnisotropy: number, isLowEnd = false): AutobahnWorldData {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const frame: RoadFrame = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    regionId: 'a8-munich',
  };

  // --- Shared road textures ---
  const autobahnTex = trackTex(makeAsphaltTexture('autobahn', ROAD_HALF_WIDTH, maxAnisotropy, isLowEnd));
  const cityTex = trackTex(makeAsphaltTexture('city', 8.2, maxAnisotropy, isLowEnd));
  const landTex = trackTex(makeAsphaltTexture('landstrasse', 5.4, maxAnisotropy, isLowEnd));

  const autobahnRoadMat = trackMat(
    new THREE.MeshStandardMaterial({ map: autobahnTex, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.08, side: THREE.FrontSide })
  );
  const cityRoadMat = trackMat(
    new THREE.MeshStandardMaterial({ map: cityTex, roughness: 0.9, metalness: 0.02, envMapIntensity: 0.08, side: THREE.FrontSide })
  );
  const landRoadMat = trackMat(
    new THREE.MeshStandardMaterial({ map: landTex, roughness: 0.92, metalness: 0.01, envMapIntensity: 0.08, side: THREE.FrontSide })
  );
  const skirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x455f36, roughness: 0.96, envMapIntensity: 0.06, side: THREE.FrontSide })
  );
  const medianMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9, metalness: 0.04, envMapIntensity: 0.1 })
  );

  const buildRibbon = (
    seg: RoadSegmentData,
    roadMat: THREE.Material,
    stepSegs: number,
    yBias = 0
  ) => {
    const rPos: number[] = [];
    const rUv: number[] = [];
    const rIdx: number[] = [];
    const sPos: number[] = [];
    const sIdx: number[] = [];
    const mPos: number[] = [];
    const mIdx: number[] = [];
    const hw = seg.halfWidth;
    const skirtW = hw + (seg.kind === 'autobahn' ? 22 : seg.kind === 'city' ? 10 : 12);

    for (let i = 0; i <= stepSegs; i++) {
      const s = (i / stepSegs) * seg.totalLength;
      seg.sampleFrame(s, frame);
      const p = frame.pos;
      const r = frame.right;
      const vCoord = s / (seg.kind === 'landstrasse' ? 18 : 22);
      const y = p.y + yBias;

      rPos.push(
        p.x - r.x * hw, y, p.z - r.z * hw,
        p.x + r.x * hw, y, p.z + r.z * hw
      );
      rUv.push(0, vCoord, 1, vCoord);

      const gY = Math.min(-2.8, y - 2.8);
      sPos.push(
        p.x - r.x * skirtW, gY, p.z - r.z * skirtW,
        p.x - r.x * (hw - 0.1), y - 0.08, p.z - r.z * (hw - 0.1),
        p.x + r.x * (hw - 0.1), y - 0.08, p.z + r.z * (hw - 0.1),
        p.x + r.x * skirtW, gY, p.z + r.z * skirtW
      );

      if (seg.hasMedian) {
        mPos.push(
          p.x - r.x * 0.42, y, p.z - r.z * 0.42,
          p.x - r.x * 0.2, y + 0.88, p.z - r.z * 0.2,
          p.x + r.x * 0.2, y + 0.88, p.z + r.z * 0.2,
          p.x + r.x * 0.42, y, p.z + r.z * 0.42
        );
      }

      if (i < stepSegs) {
        const a = i * 2;
        rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        const s0 = i * 4;
        const s1 = s0 + 4;
        sIdx.push(s0, s0 + 1, s1, s0 + 1, s1 + 1, s1);
        sIdx.push(s0 + 1, s0 + 2, s1 + 1, s0 + 2, s1 + 2, s1 + 1);
        sIdx.push(s0 + 2, s0 + 3, s1 + 2, s0 + 3, s1 + 3, s1 + 2);
        if (seg.hasMedian) {
          mIdx.push(s0, s0 + 1, s1, s0 + 1, s1 + 1, s1);
          mIdx.push(s0 + 1, s0 + 2, s1 + 1, s0 + 2, s1 + 2, s1 + 1);
          mIdx.push(s0 + 2, s0 + 3, s1 + 2, s0 + 3, s1 + 3, s1 + 2);
        }
      }
    }

    const rGeo = trackGeo(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
    rGeo.setIndex(rIdx);
    rGeo.computeVertexNormals();
    const rMesh = new THREE.Mesh(rGeo, roadMat);
    rMesh.frustumCulled = false;
    group.add(rMesh);

    const sGeo = trackGeo(new THREE.BufferGeometry());
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    sGeo.setIndex(sIdx);
    sGeo.computeVertexNormals();
    const sMesh = new THREE.Mesh(sGeo, skirtMat);
    sMesh.frustumCulled = false;
    group.add(sMesh);

    if (seg.hasMedian && mPos.length > 0) {
      const mGeo = trackGeo(new THREE.BufferGeometry());
      mGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
      mGeo.setIndex(mIdx);
      mGeo.computeVertexNormals();
      const mMesh = new THREE.Mesh(mGeo, medianMat);
      mMesh.frustumCulled = false;
      group.add(mMesh);
    }
  };

  // --- Vast Bavarian landscape ground (subdivided for crisp oblique depth & zero culling!) ---
  const grassTex = trackTex(makeGrassTexture(maxAnisotropy, isLowEnd));
  const groundGeo = trackGeo(new THREE.PlaneGeometry(11000, 11000, 28, 28));
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(
    groundGeo,
    trackMat(
      new THREE.MeshStandardMaterial({
        map: grassTex,
        roughness: 0.98,
        metalness: 0,
        envMapIntensity: 0.04,
        side: THREE.FrontSide,
      })
    )
  );
  ground.position.y = -2.2;
  ground.frustumCulled = false;
  group.add(ground);

  // =========================================================================
  // 1. MAIN AUTOBAHN A8 RING (COUNTER-CLOCKWISE so right-hand Ausfahrt exits
  //    ALWAYS peel cleanly OUTWARD without crossing oncoming lanes!)
  // =========================================================================
  const a8Points = [
    new THREE.Vector3(1460, 4, 520),     // 0.00 East (heading -Z, right = +X OUTWARD)
    new THREE.Vector3(1560, 0, -240),    //      East
    new THREE.Vector3(1320, 0, -1040),   //      NE (München Zentrum branch outside)
    new THREE.Vector3(620, 0, -1440),    //      North
    new THREE.Vector3(-220, 0, -1460),   //      North (Garmisch B23 branch outside)
    new THREE.Vector3(-960, 14, -1340),  //      Alpenpass Viaduct
    new THREE.Vector3(-1380, 18, -960),  //      NW
    new THREE.Vector3(-1560, 2, -260),   //      West (Augsburg branch outside)
    new THREE.Vector3(-1540, 0, 520),    //      West
    new THREE.Vector3(-1240, 6, 1140),   //      SW
    new THREE.Vector3(-480, 10, 1520),   //      South (B500 Schwarzwald branch outside)
    new THREE.Vector3(440, 6, 1500),     //      South
    new THREE.Vector3(1100, 10, 1160),   //      Isar-Brücke river crossing
  ];
  const a8Curve = new THREE.CatmullRomCurve3(a8Points, true, 'centripetal', 0.5);
  const a8Lut = buildRoadSegmentLUT(a8Curve, true, 640, (t) => {
    if (t < 0.24) return 'a8-munich';
    if (t < 0.42) return 'alpenpass';
    if (t < 0.62) return 'augsburg-city';
    if (t < 0.85) return 'schwarzwald';
    return 'isar-bridge';
  });

  const a8Road: RoadSegmentData = {
    id: 'a8-main',
    name: 'A8 München – Salzburg',
    routeBadge: 'A8',
    kind: 'autobahn',
    closed: true,
    totalLength: a8Lut.totalLength,
    halfWidth: ROAD_HALF_WIDTH,
    hasMedian: true,
    speedLimitKmh: null, // Unrestricted!
    forwardLanesX: [...FORWARD_LANE_X],
    oncomingLanesX: [...ONCOMING_LANE_X],
    sampleFrame: a8Lut.sampleFrame,
    regionAtS: a8Lut.regionAtS,
    exits: [],
    minimapPoints: a8Lut.minimapPoints,
  };

  buildRibbon(a8Road, autobahnRoadMat, isLowEnd ? 320 : 480);

  // Welds branch roads strictly along A8's OUTWARD right shoulder with smooth tangent lead-in/out!
  const anchorAtA8 = (frac: number, rightOffset: number, fwdOffset = 0, yOffset = 0): THREE.Vector3 => {
    const f = ((frac % 1) + 1) % 1;
    a8Road.sampleFrame(a8Road.totalLength * f, frame);
    return new THREE.Vector3(
      frame.pos.x + frame.right.x * rightOffset + frame.tangent.x * fwdOffset,
      frame.pos.y + yOffset,
      frame.pos.z + frame.right.z * rightOffset + frame.tangent.z * fwdOffset
    );
  };

  // =========================================================================
  // 2. CITY: MÜNCHEN ZENTRUM (East side — 2+2 urban boulevard & Frauenkirche!)
  // =========================================================================
  const mucExitFrac = 0.06;
  const mucMergeFrac = 0.21;
  const mucPts = [
    anchorAtA8(mucExitFrac, ROAD_HALF_WIDTH + 6.4, 0),
    anchorAtA8(mucExitFrac, ROAD_HALF_WIDTH + 22, 130),
    anchorAtA8(0.095, 360, 0),
    anchorAtA8(0.135, 560, 0),
    anchorAtA8(0.175, 360, 0),
    anchorAtA8(mucMergeFrac, ROAD_HALF_WIDTH + 22, -130),
    anchorAtA8(mucMergeFrac, ROAD_HALF_WIDTH + 6.4, 0),
  ];
  // Keep city streets flat near y=0
  for (let i = 2; i <= 4; i++) mucPts[i].y = 0;
  const mucCurve = new THREE.CatmullRomCurve3(mucPts, false, 'centripetal', 0.5);
  const mucLut = buildRoadSegmentLUT(mucCurve, false, 260, () => 'munich-city');
  const munichRoad: RoadSegmentData = {
    id: 'city-munich',
    name: 'München Zentrum',
    routeBadge: 'CITY',
    kind: 'city',
    closed: false,
    totalLength: mucLut.totalLength,
    halfWidth: 8.2,
    hasMedian: false,
    speedLimitKmh: 70,
    forwardLanesX: [2.1, 5.8],
    oncomingLanesX: [-2.1, -5.8],
    sampleFrame: mucLut.sampleFrame,
    regionAtS: mucLut.regionAtS,
    exits: [],
    mergeTarget: {
      roadId: 'a8-main',
      s: a8Road.totalLength * mucMergeFrac,
      laneX: FORWARD_LANE_X[2],
    },
    minimapPoints: mucLut.minimapPoints,
  };
  buildRibbon(munichRoad, cityRoadMat, isLowEnd ? 140 : 200, 0.06);

  // =========================================================================
  // 3. LANDSTRASSE B23: GARMISCH-PARTENKIRCHEN (North side beside Eibsee lake!)
  // =========================================================================
  const garExitFrac = 0.25;
  const garMergeFrac = 0.40;
  const garPts = [
    anchorAtA8(garExitFrac, ROAD_HALF_WIDTH + 3.8, 0),
    anchorAtA8(garExitFrac, ROAD_HALF_WIDTH + 20, 130),
    anchorAtA8(0.29, 340, 0, 1.5),
    anchorAtA8(0.325, 620, 0, 3.5),
    anchorAtA8(0.36, 360, 0, 1.5),
    anchorAtA8(garMergeFrac, ROAD_HALF_WIDTH + 20, -130),
    anchorAtA8(garMergeFrac, ROAD_HALF_WIDTH + 3.8, 0),
  ];
  // Keep alpine valley road gently grounded close to the meadow
  garPts[2].y = 1.2;
  garPts[3].y = 2.6;
  garPts[4].y = 1.2;
  const garCurve = new THREE.CatmullRomCurve3(garPts, false, 'centripetal', 0.5);
  const garLut = buildRoadSegmentLUT(garCurve, false, 240, () => 'garmisch-alps');
  const garmischRoad: RoadSegmentData = {
    id: 'landstrasse-garmisch',
    name: 'B23 Garmisch Alpenstraße',
    routeBadge: 'B23',
    kind: 'landstrasse',
    closed: false,
    totalLength: garLut.totalLength,
    halfWidth: 5.4,
    hasMedian: false,
    speedLimitKmh: 90,
    forwardLanesX: [2.5],
    oncomingLanesX: [-2.5],
    sampleFrame: garLut.sampleFrame,
    regionAtS: garLut.regionAtS,
    exits: [],
    mergeTarget: {
      roadId: 'a8-main',
      s: a8Road.totalLength * garMergeFrac,
      laneX: FORWARD_LANE_X[2],
    },
    minimapPoints: garLut.minimapPoints,
  };
  buildRibbon(garmischRoad, landRoadMat, isLowEnd ? 120 : 180, 0.06);

  // =========================================================================
  // 4. CITY: AUGSBURG ALTSTADT (West side — 2+2 city bypass + Rathaus!)
  // =========================================================================
  const augExitFrac = 0.44;
  const augMergeFrac = 0.59;
  const augPts = [
    anchorAtA8(augExitFrac, ROAD_HALF_WIDTH + 6.4, 0),
    anchorAtA8(augExitFrac, ROAD_HALF_WIDTH + 22, 130),
    anchorAtA8(0.48, 360, 0),
    anchorAtA8(0.515, 560, 0),
    anchorAtA8(0.55, 360, 0),
    anchorAtA8(augMergeFrac, ROAD_HALF_WIDTH + 22, -130),
    anchorAtA8(augMergeFrac, ROAD_HALF_WIDTH + 6.4, 0),
  ];
  for (let i = 2; i <= 4; i++) augPts[i].y = 0;
  const augCurve = new THREE.CatmullRomCurve3(augPts, false, 'centripetal', 0.5);
  const augLut = buildRoadSegmentLUT(augCurve, false, 220, () => 'augsburg-city');
  const augsburgRoad: RoadSegmentData = {
    id: 'city-augsburg',
    name: 'Augsburg Altstadt',
    routeBadge: 'AUG',
    kind: 'city',
    closed: false,
    totalLength: augLut.totalLength,
    halfWidth: 8.2,
    hasMedian: false,
    speedLimitKmh: 70,
    forwardLanesX: [2.1, 5.8],
    oncomingLanesX: [-2.1, -5.8],
    sampleFrame: augLut.sampleFrame,
    regionAtS: augLut.regionAtS,
    exits: [],
    mergeTarget: {
      roadId: 'a8-main',
      s: a8Road.totalLength * augMergeFrac,
      laneX: FORWARD_LANE_X[2],
    },
    minimapPoints: augLut.minimapPoints,
  };
  buildRibbon(augsburgRoad, cityRoadMat, isLowEnd ? 120 : 180, 0.06);

  // =========================================================================
  // 5. LANDSTRASSE B500 (South side — winding Schwarzwald + Fachwerkstadt!)
  // =========================================================================
  const b500ExitFrac = 0.64;
  const b500MergeFrac = 0.84;
  const b500Pts = [
    anchorAtA8(b500ExitFrac, ROAD_HALF_WIDTH + 3.8, 0),
    anchorAtA8(b500ExitFrac, ROAD_HALF_WIDTH + 20, 130),
    anchorAtA8(0.68, 360, 0),
    anchorAtA8(0.715, 720, 0),
    anchorAtA8(0.745, 420, 0),
    anchorAtA8(0.775, 740, 0),
    anchorAtA8(0.805, 360, 0),
    anchorAtA8(b500MergeFrac, ROAD_HALF_WIDTH + 20, -130),
    anchorAtA8(b500MergeFrac, ROAD_HALF_WIDTH + 3.8, 0),
  ];
  // Ground Fachwerkstadt & Schwarzwald gently so village sits cleanly on the meadow
  b500Pts[2].y = 1.4;
  b500Pts[3].y = 3.2;
  b500Pts[4].y = 2.6;
  b500Pts[5].y = 0.6;
  b500Pts[6].y = 0.4;
  const b500Curve = new THREE.CatmullRomCurve3(b500Pts, false, 'centripetal', 0.5);
  const b500Lut = buildRoadSegmentLUT(b500Curve, false, 300, (t) =>
    t > 0.52 && t < 0.82 ? 'fachwerkstadt' : 'schwarzwald'
  );
  const b500Road: RoadSegmentData = {
    id: 'landstrasse-b500',
    name: 'B500 Schwarzwaldstraße',
    routeBadge: 'B500',
    kind: 'landstrasse',
    closed: false,
    totalLength: b500Lut.totalLength,
    halfWidth: 5.4,
    hasMedian: false,
    speedLimitKmh: 100,
    forwardLanesX: [2.5],
    oncomingLanesX: [-2.5],
    sampleFrame: b500Lut.sampleFrame,
    regionAtS: b500Lut.regionAtS,
    exits: [],
    mergeTarget: {
      roadId: 'a8-main',
      s: a8Road.totalLength * b500MergeFrac,
      laneX: FORWARD_LANE_X[2],
    },
    minimapPoints: b500Lut.minimapPoints,
  };
  buildRibbon(b500Road, landRoadMat, isLowEnd ? 160 : 240, 0.06);

  // Register real Ausfahrt exits on A8 (strictly ordered 0 -> 1)
  const exitConfigs: {
    id: string;
    label: string;
    routeBadge: string;
    target: RoadSegmentData;
    frac: number;
    mergeFrac: number;
    bgHex: string;
  }[] = [
    { id: 'exit-munich', label: 'München Zentrum', routeBadge: 'CITY', target: munichRoad, frac: mucExitFrac, mergeFrac: mucMergeFrac, bgHex: '#0f5132' },
    { id: 'exit-garmisch', label: 'B23 Garmisch', routeBadge: 'B23', target: garmischRoad, frac: garExitFrac, mergeFrac: garMergeFrac, bgHex: '#eab308' },
    { id: 'exit-augsburg', label: 'Augsburg Altstadt', routeBadge: 'AUG', target: augsburgRoad, frac: augExitFrac, mergeFrac: augMergeFrac, bgHex: '#0f5132' },
    { id: 'exit-b500', label: 'B500 Schwarzwald', routeBadge: 'B500', target: b500Road, frac: b500ExitFrac, mergeFrac: b500MergeFrac, bgHex: '#eab308' },
  ];

  // Realistic German Ausfahrt deceleration/merge aprons, white Sperrfläche gore wedges & 3-2-1 Baken!
  const goreTex = trackTex(makeGoreChevronTexture(maxAnisotropy));
  const goreMat = trackMat(
    new THREE.MeshStandardMaterial({ map: goreTex, roughness: 0.85, envMapIntensity: 0.06, side: THREE.DoubleSide })
  );
  const rampAsphaltMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x30343b, roughness: 0.9, envMapIntensity: 0.06, side: THREE.DoubleSide })
  );
  const bakePostMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.45 }));
  const bakeMats = [
    trackMat(new THREE.MeshStandardMaterial({ map: trackTex(makeCountdownBakeTexture(1)), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0.04, roughness: 0.45 })),
    trackMat(new THREE.MeshStandardMaterial({ map: trackTex(makeCountdownBakeTexture(2)), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0.04, roughness: 0.45 })),
    trackMat(new THREE.MeshStandardMaterial({ map: trackTex(makeCountdownBakeTexture(3)), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0.04, roughness: 0.45 })),
  ];
  const forkSignMat = trackMat(
    new THREE.MeshStandardMaterial({ map: trackTex(makeExitForkSignTexture()), roughness: 0.4, side: THREE.DoubleSide })
  );
  const bakeGeo = trackGeo(new THREE.BoxGeometry(0.95, 1.85, 0.08));
  const bakePostGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.07, 4.4, 5));
  const forkSignGeo = trackGeo(new THREE.BoxGeometry(1.5, 1.5, 0.1));

  const buildSlipApron = (centerFrac: number, isExit: boolean, targetRoad: RoadSegmentData) => {
    const centerS = a8Road.totalLength * centerFrac;
    const len = 185;
    const segs = 22;
    const aPos: number[] = [];
    const aIdx: number[] = [];
    const gPos: number[] = [];
    const gUv: number[] = [];
    const gIdx: number[] = [];
    const skPos: number[] = [];
    const skIdx: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const sOff = isExit ? -len * (1 - t) : len * t;
      const s = (((centerS + sOff) % a8Road.totalLength) + a8Road.totalLength) % a8Road.totalLength;
      a8Road.sampleFrame(s, frame);
      const y = frame.pos.y + 0.035;
      // Smooth widening for deceleration lane (or narrowing for merge lane)
      const ease = isExit ? t * t : (1 - t) * (1 - t);
      const extraW = targetRoad.halfWidth * 1.45 + 1.8;
      const innerR = ROAD_HALF_WIDTH - 1.4;
      const outerR = ROAD_HALF_WIDTH + 0.2 + extraW * ease;

      const xIn = frame.pos.x + frame.right.x * innerR;
      const zIn = frame.pos.z + frame.right.z * innerR;
      const xOut = frame.pos.x + frame.right.x * outerR;
      const zOut = frame.pos.z + frame.right.z * outerR;
      aPos.push(xIn, y, zIn, xOut, y, zOut);

      // Grounded green embankment under slip apron
      const skBaseY = Math.min(-2.8, y - 3.0);
      skPos.push(xOut, y - 0.05, zOut, frame.pos.x + frame.right.x * (outerR + 8.5), skBaseY, frame.pos.z + frame.right.z * (outerR + 8.5));

      // Sperrfläche diagonal white gore island wedge on final 45% of split
      const wedgeT = isExit ? Math.max(0, (t - 0.56) / 0.44) : Math.max(0, (0.44 - t) / 0.44);
      const goreInner = ROAD_HALF_WIDTH - 0.35;
      const goreOuter = goreInner + 0.35 + wedgeT * 3.8;
      gPos.push(
        frame.pos.x + frame.right.x * goreInner, y + 0.04, frame.pos.z + frame.right.z * goreInner,
        frame.pos.x + frame.right.x * goreOuter, y + 0.04, frame.pos.z + frame.right.z * goreOuter
      );
      gUv.push(0, t * 4, 1, t * 4);

      if (i < segs) {
        const a = i * 2;
        aIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        skIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        gIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }

    const aGeo = trackGeo(new THREE.BufferGeometry());
    aGeo.setAttribute('position', new THREE.Float32BufferAttribute(aPos, 3));
    aGeo.setIndex(aIdx);
    aGeo.computeVertexNormals();
    const aMesh = new THREE.Mesh(aGeo, rampAsphaltMat);
    aMesh.frustumCulled = false;
    group.add(aMesh);

    const skGeo = trackGeo(new THREE.BufferGeometry());
    skGeo.setAttribute('position', new THREE.Float32BufferAttribute(skPos, 3));
    skGeo.setIndex(skIdx);
    skGeo.computeVertexNormals();
    const skMesh = new THREE.Mesh(skGeo, skirtMat);
    skMesh.frustumCulled = false;
    group.add(skMesh);

    const gGeo = trackGeo(new THREE.BufferGeometry());
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
    gGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUv, 2));
    gGeo.setIndex(gIdx);
    gGeo.computeVertexNormals();
    const gMesh = new THREE.Mesh(gGeo, goreMat);
    gMesh.frustumCulled = false;
    group.add(gMesh);
  };

  const minimapExits: MinimapStaticData['exits'] = [];
  for (const ec of exitConfigs) {
    const commitS = a8Road.totalLength * ec.frac;
    a8Road.exits.push({
      id: ec.id,
      label: ec.label,
      routeBadge: ec.routeBadge,
      targetRoadId: ec.target.id,
      targetRoadKind: ec.target.kind,
      startS: (commitS - 260 + a8Road.totalLength) % a8Road.totalLength,
      commitS,
      endS: (commitS + 55) % a8Road.totalLength,
    });

    // Build physical exit deceleration apron + merge acceleration apron!
    buildSlipApron(ec.frac, true, ec.target);
    buildSlipApron(ec.mergeFrac, false, ec.target);

    // Authentic German 300m / 200m / 100m Ausfahrt countdown Baken
    for (const stripes of [3, 2, 1] as const) {
      const bs = (commitS - stripes * 100 + a8Road.totalLength) % a8Road.totalLength;
      a8Road.sampleFrame(bs, frame);
      const bakeGrp = new THREE.Group();
      const bx = frame.pos.x + frame.right.x * (ROAD_HALF_WIDTH + 2.3);
      const bz = frame.pos.z + frame.right.z * (ROAD_HALF_WIDTH + 2.3);
      bakeGrp.position.set(bx, frame.pos.y, bz);
      bakeGrp.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z);
      const pMesh = new THREE.Mesh(bakePostGeo, bakePostMat);
      pMesh.position.y = 0.6;
      const bMesh = new THREE.Mesh(bakeGeo, bakeMats[stripes - 1]);
      bMesh.position.y = 2.0;
      bakeGrp.add(pMesh, bMesh);
      group.add(bakeGrp);
    }

    // Gore fork split marker right at the exit nose
    const forkS = (commitS - 18 + a8Road.totalLength) % a8Road.totalLength;
    a8Road.sampleFrame(forkS, frame);
    const fGrp = new THREE.Group();
    fGrp.position.set(
      frame.pos.x + frame.right.x * (ROAD_HALF_WIDTH + 2.6),
      frame.pos.y,
      frame.pos.z + frame.right.z * (ROAD_HALF_WIDTH + 2.6)
    );
    fGrp.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z);
    const fPost = new THREE.Mesh(bakePostGeo, bakePostMat);
    fPost.position.y = 0.6;
    const fSign = new THREE.Mesh(forkSignGeo, forkSignMat);
    fSign.position.y = 2.3;
    fGrp.add(fPost, fSign);
    group.add(fGrp);

    a8Road.sampleFrame(commitS, frame);
    minimapExits.push({
      x: frame.pos.x + frame.right.x * 12,
      z: frame.pos.z + frame.right.z * 12,
      routeBadge: ec.routeBadge,
      kind: ec.target.kind,
    });
  }

  const roads: Record<AutobahnRoadId, RoadSegmentData> = {
    'a8-main': a8Road,
    'city-munich': munichRoad,
    'landstrasse-b500': b500Road,
    'city-augsburg': augsburgRoad,
    'landstrasse-garmisch': garmischRoad,
  };
  const roadList: RoadSegmentData[] = [a8Road, munichRoad, b500Road, augsburgRoad, garmischRoad];

  // --- Exact spatial-hashed road clearance engine (12m sampling + point-to-segment distance!) ---
  interface DenseSeg {
    roadId: AutobahnRoadId;
    halfWidth: number;
    ax: number;
    az: number;
    bx: number;
    bz: number;
    abx: number;
    abz: number;
    abLenSq: number;
  }
  const cellSize = 96;
  const roadGrid = new Map<string, DenseSeg[]>();
  const addSegToGrid = (seg: DenseSeg, pad: number) => {
    const minX = Math.floor((Math.min(seg.ax, seg.bx) - pad) / cellSize);
    const maxX = Math.floor((Math.max(seg.ax, seg.bx) + pad) / cellSize);
    const minZ = Math.floor((Math.min(seg.az, seg.bz) - pad) / cellSize);
    const maxZ = Math.floor((Math.max(seg.az, seg.bz) + pad) / cellSize);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const key = `${cx},${cz}`;
        let arr = roadGrid.get(key);
        if (!arr) {
          arr = [];
          roadGrid.set(key, arr);
        }
        arr.push(seg);
      }
    }
  };
  const tmpPrev = new THREE.Vector3();
  const sampleStep = 14;
  for (const r of roadList) {
    const steps = Math.max(24, Math.ceil(r.totalLength / sampleStep));
    for (let i = 0; i < steps; i++) {
      const s0 = (i / steps) * r.totalLength;
      const s1 = ((i + 1) / steps) * r.totalLength;
      r.sampleFrame(s0, frame);
      tmpPrev.copy(frame.pos);
      r.sampleFrame(s1, frame);
      const abx = frame.pos.x - tmpPrev.x;
      const abz = frame.pos.z - tmpPrev.z;
      const seg: DenseSeg = {
        roadId: r.id,
        halfWidth: r.halfWidth,
        ax: tmpPrev.x,
        az: tmpPrev.z,
        bx: frame.pos.x,
        bz: frame.pos.z,
        abx,
        abz,
        abLenSq: abx * abx + abz * abz || 1,
      };
      addSegToGrid(seg, r.halfWidth + 44);
    }
  }

  const isTooCloseToAnyRoad = (
    x: number,
    z: number,
    extraMargin: number,
    ignoreRoadId?: AutobahnRoadId
  ): boolean => {
    const cx = Math.floor(x / cellSize);
    const cz = Math.floor(z / cellSize);
    const bucket = roadGrid.get(`${cx},${cz}`);
    if (!bucket) return false;
    for (let i = 0; i < bucket.length; i++) {
      const seg = bucket[i];
      if (ignoreRoadId && seg.roadId === ignoreRoadId) continue;
      const t = Math.max(0, Math.min(1, ((x - seg.ax) * seg.abx + (z - seg.az) * seg.abz) / seg.abLenSq));
      const px = seg.ax + seg.abx * t;
      const pz = seg.az + seg.abz * t;
      const dx = x - px;
      const dz = z - pz;
      const thresh = seg.halfWidth + extraMargin;
      if (dx * dx + dz * dz < thresh * thresh) return true;
    }
    return false;
  };

  // --- Water: Isar River & Eibsee Alpine Lake (aligned strictly beneath Isar-Brücke!) ---
  const riverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d6f8a, roughness: 0.22, metalness: 0.35, envMapIntensity: 0.25 })
  );
  const riverWidth = 175;
  const riverLength = 1420;
  const riverAngle = -0.68;
  const riverX = 1100;
  const riverZ = 1160;
  const river = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(riverWidth, riverLength)), riverMat);
  river.rotation.x = -Math.PI / 2;
  river.rotation.z = riverAngle;
  river.position.set(riverX, -1.5, riverZ);
  group.add(river);

  const lakePos = anchorAtA8(0.325, 390, 0);
  const lakeRadius = 205;
  const lake = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(lakeRadius, 28)), riverMat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(lakePos.x, -1.4, lakePos.z);
  group.add(lake);

  // Exclusion zones populated with lake, river, and Tankstelle aprons (checked before placing buildings/trees/turbines)
  const stationExclusions: { x: number; z: number; radius: number }[] = [];
  const cityBuildingCenters: { x: number; z: number; radius: number }[] = [];
  const riverCos = Math.cos(-riverAngle);
  const riverSin = Math.sin(-riverAngle);

  const isInsideExclusion = (x: number, z: number, extraMargin: number): boolean => {
    const ldx = x - lakePos.x;
    const ldz = z - lakePos.z;
    const lr = lakeRadius + extraMargin;
    if (ldx * ldx + ldz * ldz < lr * lr) return true;

    const rdx = x - riverX;
    const rdz = z - riverZ;
    const localX = Math.abs(rdx * riverCos - rdz * riverSin);
    const localZ = Math.abs(rdx * riverSin + rdz * riverCos);
    if (localX < riverWidth * 0.5 + extraMargin && localZ < riverLength * 0.5 + extraMargin) return true;

    for (let i = 0; i < stationExclusions.length; i++) {
      const ex = stationExclusions[i];
      const dx = x - ex.x;
      const dz = z - ex.z;
      const r = ex.radius + extraMargin;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  };

  // Pre-compute Tankstelle locations so ALL houses, trees, and turbines respect them!
  const tankstelleSpecs: { road: RoadSegmentData; frac: number; minLaneX: number }[] = [
    { road: a8Road, frac: 0.90, minLaneX: 9.2 },
    { road: b500Road, frac: 0.64, minLaneX: 2.2 },
  ];
  for (const ts of tankstelleSpecs) {
    ts.road.sampleFrame(ts.road.totalLength * ts.frac, frame);
    stationExclusions.push({
      x: frame.pos.x + frame.right.x * (ts.road.halfWidth + 9.2),
      z: frame.pos.z + frame.right.z * (ts.road.halfWidth + 9.2),
      radius: 26,
    });
  }

  // Grounded urban stone/asphalt plaza ribbons underneath München Zentrum & Augsburg Altstadt
  const plazaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c626a, roughness: 0.94, envMapIntensity: 0.05, side: THREE.FrontSide })
  );
  const addCityPlaza = (road: RoadSegmentData) => {
    const startS = 190;
    const endS = road.totalLength - 190;
    const segs = 44;
    const hw = road.halfWidth + 52;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const s = startS + ((endS - startS) * i) / segs;
      road.sampleFrame(s, frame);
      const y = Math.max(-1.8, frame.pos.y - 0.32);
      pos.push(
        frame.pos.x - frame.right.x * hw, y, frame.pos.z - frame.right.z * hw,
        frame.pos.x + frame.right.x * hw, y, frame.pos.z + frame.right.z * hw
      );
      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, plazaMat);
    mesh.frustumCulled = false;
    group.add(mesh);
  };
  addCityPlaza(munichRoad);
  addCityPlaza(augsburgRoad);

  const dummy = new THREE.Object3D();

  // --- A8 Guardrails & Leitpfosten (Instanced) ---
  const postStep = isLowEnd ? 56 : 42;
  const maxPosts = 720;
  const posts = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.92, 0.08)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })),
    maxPosts
  );
  const caps = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.15, 0.18, 0.1)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.55 })),
    maxPosts
  );
  posts.frustumCulled = false;
  caps.frustumCulled = false;

  let pIdx = 0;
  const addPostsForRoad = (road: RoadSegmentData, skipDist: number) => {
    const startS = road.closed ? 0 : 105;
    const endS = road.closed ? road.totalLength - 1 : road.totalLength - 105;
    for (let s = startS; s < endS; s += skipDist) {
      road.sampleFrame(s, frame);
      const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
      for (const side of [-1, 1]) {
        if (pIdx >= maxPosts) return;
        const ox = frame.pos.x + frame.right.x * (road.halfWidth + 0.65) * side;
        const oz = frame.pos.z + frame.right.z * (road.halfWidth + 0.65) * side;
        if (!road.closed && isTooCloseToAnyRoad(ox, oz, 1.5, road.id)) continue;
        dummy.position.set(ox, frame.pos.y + 0.45, oz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        posts.setMatrixAt(pIdx, dummy.matrix);
        dummy.position.set(ox, frame.pos.y + 0.82, oz);
        dummy.updateMatrix();
        caps.setMatrixAt(pIdx, dummy.matrix);
        pIdx++;
      }
    }
  };
  addPostsForRoad(a8Road, postStep);
  addPostsForRoad(b500Road, isLowEnd ? 72 : 52);
  addPostsForRoad(garmischRoad, isLowEnd ? 72 : 52);
  posts.count = pIdx;
  caps.count = pIdx;
  posts.instanceMatrix.needsUpdate = true;
  caps.instanceMatrix.needsUpdate = true;
  group.add(posts, caps);

  // Guardrails only on A8 (leave openings at BOTH exits AND merges!)
  const railStep = isLowEnd ? 28 : 20;
  const railCount = Math.floor(a8Road.totalLength / railStep) * 2;
  const rails = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.12, 0.34, railStep + 0.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xa1a9b5, roughness: 0.5, metalness: 0.4, envMapIntensity: 0.22 })),
    railCount
  );
  rails.frustumCulled = false;
  let rIdx = 0;
  const loopDist = (a: number, b: number) => {
    const d = Math.abs(a - b) % a8Road.totalLength;
    return Math.min(d, a8Road.totalLength - d);
  };
  for (let s = 0; s < a8Road.totalLength - 1; s += railStep) {
    a8Road.sampleFrame(s + railStep * 0.5, frame);
    const nearOpening = exitConfigs.some((ec) => {
      const exS = a8Road.totalLength * ec.frac;
      const mgS = a8Road.totalLength * ec.mergeFrac;
      return loopDist(s, exS) < 105 || loopDist(s, mgS) < 105;
    });
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    for (const side of [-1, 1]) {
      if (side > 0 && nearOpening) continue;
      if (rIdx >= railCount) break;
      dummy.position.set(
        frame.pos.x + frame.right.x * (ROAD_HALF_WIDTH + 0.82) * side,
        frame.pos.y + 0.62,
        frame.pos.z + frame.right.z * (ROAD_HALF_WIDTH + 0.82) * side
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rails.setMatrixAt(rIdx++, dummy.matrix);
    }
  }
  rails.count = rIdx;
  rails.instanceMatrix.needsUpdate = true;
  group.add(rails);

  // --- Streetlamps (A8 + München + Augsburg, none on dark forest Landstraßen) ---
  const streetLampMats: THREE.MeshStandardMaterial[] = [];
  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.3,
      roughness: 0.2,
    })
  );
  streetLampMats.push(lampBulbMat);

  const lampStep = isLowEnd ? 92 : 68;
  const maxLamps = 260;
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.6, roughness: 0.45 }));
  const poles = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 9.2, 5)), poleMat, maxLamps);
  const arms = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(3.8, 0.16, 0.18)), poleMat, maxLamps);
  const heads = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(0.75, 0.14, 0.34)), lampBulbMat, maxLamps * 2);
  poles.frustumCulled = false;
  arms.frustumCulled = false;
  heads.frustumCulled = false;

  let lIdx = 0;
  let hIdx = 0;
  for (const road of [a8Road, munichRoad, augsburgRoad]) {
    const startS = road.closed ? 30 : 140;
    const endS = road.closed ? road.totalLength - 30 : road.totalLength - 140;
    for (let s = startS; s < endS; s += lampStep) {
      if (lIdx >= maxLamps) break;
      road.sampleFrame(s, frame);
      if (!road.closed && isTooCloseToAnyRoad(frame.pos.x, frame.pos.z, 3.0, road.id)) continue;
      const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
      dummy.position.set(frame.pos.x, frame.pos.y + 4.6, frame.pos.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(lIdx, dummy.matrix);
      dummy.position.set(frame.pos.x, frame.pos.y + 9.2, frame.pos.z);
      dummy.updateMatrix();
      arms.setMatrixAt(lIdx, dummy.matrix);
      for (const sgn of [-1, 1]) {
        dummy.position.set(
          frame.pos.x + frame.right.x * 1.75 * sgn,
          frame.pos.y + 9.08,
          frame.pos.z + frame.right.z * 1.75 * sgn
        );
        dummy.updateMatrix();
        heads.setMatrixAt(hIdx++, dummy.matrix);
      }
      lIdx++;
    }
  }
  poles.count = lIdx;
  arms.count = lIdx;
  heads.count = hIdx;
  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  group.add(poles, arms, heads);

  // --- Shared City Building Materials (München Zentrum + Augsburg Altstadt) ---
  const houseWindowMats: THREE.MeshStandardMaterial[] = [];
  const aptTexA = makeCityApartmentTexture('#e7dfd0', '#0c4ea2', 1101, isLowEnd);
  const aptTexB = makeCityApartmentTexture('#d9c7ad', '#991b1b', 2202, isLowEnd);
  const skyTex = makeSkyscraperTexture(isLowEnd);
  trackTex(aptTexA.map); trackTex(aptTexA.emissiveMap);
  trackTex(aptTexB.map); trackTex(aptTexB.emissiveMap);
  trackTex(skyTex.map); trackTex(skyTex.emissiveMap);

  const aptMatA = trackMat(
    new THREE.MeshStandardMaterial({
      map: aptTexA.map, emissive: 0xffffff, emissiveMap: aptTexA.emissiveMap, emissiveIntensity: 0.14, roughness: 0.85, envMapIntensity: 0.08,
    })
  );
  const aptMatB = trackMat(
    new THREE.MeshStandardMaterial({
      map: aptTexB.map, emissive: 0xffffff, emissiveMap: aptTexB.emissiveMap, emissiveIntensity: 0.14, roughness: 0.85, envMapIntensity: 0.08,
    })
  );
  const skyMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: skyTex.map, emissive: 0xffffff, emissiveMap: skyTex.emissiveMap, emissiveIntensity: 0.18, roughness: 0.38, metalness: 0.45, envMapIntensity: 0.35,
    })
  );
  houseWindowMats.push(aptMatA, aptMatB, skyMat);

  const rand = seededRandom(1949);
  const sidewalks = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(6.2, 0.34, 22)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92, envMapIntensity: 0.06 })),
    280
  );
  const aptsA = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(20, 22, 26)), aptMatA, 140);
  const aptsB = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(20, 20, 26)), aptMatB, 140);
  const cityRoofs = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(21, 1.4, 27)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.88, envMapIntensity: 0.06 })),
    280
  );
  const towers = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(26, 68, 26)), skyMat, 48);
  sidewalks.frustumCulled = false;
  aptsA.frustumCulled = false;
  aptsB.frustumCulled = false;
  cityRoofs.frustumCulled = false;
  towers.frustumCulled = false;

  let swIdx = 0; let aIdx = 0; let bIdx = 0; let crIdx = 0; let twIdx = 0;
  const populateCityRoad = (road: RoadSegmentData, withTowers: boolean) => {
    for (let s = 210; s < road.totalLength - 210; s += 24) {
      road.sampleFrame(s, frame);
      const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
      for (const side of [-1, 1]) {
        const swx = frame.pos.x + frame.right.x * (road.halfWidth + 3.6) * side;
        const swz = frame.pos.z + frame.right.z * (road.halfWidth + 3.6) * side;
        if (!isTooCloseToAnyRoad(swx, swz, 3.6, road.id) && !isInsideExclusion(swx, swz, 2)) {
          dummy.position.set(swx, frame.pos.y + 0.06, swz);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          if (swIdx < sidewalks.count) sidewalks.setMatrixAt(swIdx++, dummy.matrix);
        }
      }
    }

    for (let s = 220; s < road.totalLength - 220; s += 38) {
      road.sampleFrame(s, frame);
      const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
      for (const side of [-1, 1]) {
        if ((Math.round(s / 38) + (side > 0 ? 1 : 0)) % 4 === 0) continue;

        const hScale = 0.78 + rand() * 0.65;
        const bDist = road.halfWidth + 23.5;
        const bx = frame.pos.x + frame.right.x * bDist * side;
        const bz = frame.pos.z + frame.right.z * bDist * side;
        // Strict clearance so NO city apartment box (20x26) can EVER clip ANY road or junction!
        if (!isTooCloseToAnyRoad(bx, bz, 17.5) && !isInsideExclusion(bx, bz, 15)) {
          const baseDepth = 3.2;
          dummy.position.set(bx, frame.pos.y + 11 * hScale - baseDepth * 0.5, bz);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, hScale + baseDepth / 22, 1);
          dummy.updateMatrix();
          if (side < 0 && aIdx < aptsA.count) aptsA.setMatrixAt(aIdx++, dummy.matrix);
          else if (bIdx < aptsB.count) aptsB.setMatrixAt(bIdx++, dummy.matrix);

          dummy.position.set(bx, frame.pos.y + (side < 0 ? 22 : 20) * hScale + 0.1, bz);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          if (crIdx < cityRoofs.count) cityRoofs.setMatrixAt(crIdx++, dummy.matrix);
          cityBuildingCenters.push({ x: bx, z: bz, radius: 22 });
        }

        if (withTowers && rand() > 0.38 && twIdx < towers.count) {
          const th = 0.65 + rand() * 1.1;
          const tDist = road.halfWidth + 62 + rand() * 28;
          const tx = frame.pos.x + frame.right.x * tDist * side;
          const tz = frame.pos.z + frame.right.z * tDist * side;
          if (!isTooCloseToAnyRoad(tx, tz, 25) && !isInsideExclusion(tx, tz, 22)) {
            dummy.position.set(tx, frame.pos.y + 34 * th - 2, tz);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(0.85 + rand() * 0.4, th, 0.85 + rand() * 0.4);
            dummy.updateMatrix();
            towers.setMatrixAt(twIdx++, dummy.matrix);
            cityBuildingCenters.push({ x: tx, z: tz, radius: 28 });
          }
        }
      }
    }
  };
  populateCityRoad(munichRoad, true);
  populateCityRoad(augsburgRoad, false);
  sidewalks.count = swIdx; aptsA.count = aIdx; aptsB.count = bIdx; cityRoofs.count = crIdx; towers.count = twIdx;
  sidewalks.instanceMatrix.needsUpdate = true;
  aptsA.instanceMatrix.needsUpdate = true;
  aptsB.instanceMatrix.needsUpdate = true;
  cityRoofs.instanceMatrix.needsUpdate = true;
  towers.instanceMatrix.needsUpdate = true;
  group.add(sidewalks, aptsA, aptsB, cityRoofs, towers);

  // Iconic Munich Frauenkirche twin copper-domed cathedral landmark (verified clear of every road!)
  munichRoad.sampleFrame(munichRoad.totalLength * 0.5, frame);
  let catDist = 92;
  let catX = frame.pos.x + frame.right.x * catDist;
  let catZ = frame.pos.z + frame.right.z * catDist;
  while (catDist < 200 && (isTooCloseToAnyRoad(catX, catZ, 34) || isInsideExclusion(catX, catZ, 28))) {
    catDist += 22;
    catX = frame.pos.x + frame.right.x * catDist;
    catZ = frame.pos.z + frame.right.z * catDist;
  }
  const cathedral = new THREE.Group();
  cathedral.position.set(catX, frame.pos.y - 1, catZ);
  cathedral.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z);
  cityBuildingCenters.push({ x: catX, z: catZ, radius: 42 });
  const brickMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa4513d, roughness: 0.88 }));
  const copperMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3f8f7a, roughness: 0.55, metalness: 0.35 }));
  const nave = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 36, 46)), brickMat);
  nave.position.y = 18;
  cathedral.add(nave);
  for (const sx of [-11, 11]) {
    const t = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11, 86, 11)), brickMat);
    t.position.set(sx, 43, 18);
    const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(6.8, 12, 10)), copperMat);
    dome.position.set(sx, 90, 18);
    cathedral.add(t, dome);
  }
  group.add(cathedral);

  // Augsburg Historic Rathaus Clock Tower (verified clear of every road!)
  augsburgRoad.sampleFrame(augsburgRoad.totalLength * 0.5, frame);
  let ratDist = 80;
  let ratX = frame.pos.x + frame.right.x * ratDist;
  let ratZ = frame.pos.z + frame.right.z * ratDist;
  while (ratDist < 190 && (isTooCloseToAnyRoad(ratX, ratZ, 26) || isInsideExclusion(ratX, ratZ, 22))) {
    ratDist += 22;
    ratX = frame.pos.x + frame.right.x * ratDist;
    ratZ = frame.pos.z + frame.right.z * ratDist;
  }
  const rathaus = new THREE.Group();
  rathaus.position.set(ratX, frame.pos.y - 1, ratZ);
  cityBuildingCenters.push({ x: ratX, z: ratZ, radius: 34 });
  const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: 0.38, metalness: 0.72 }));
  const rBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 44, 24)), trackMat(new THREE.MeshStandardMaterial({ color: 0xe6d6bc, roughness: 0.84 })));
  rBase.position.y = 22;
  const rTower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.2, 6.2, 34, 8)), trackMat(new THREE.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.84 })));
  rTower.position.set(0, 58, 0);
  const rCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(6.2, 12, 8)), copperMat);
  rCap.position.set(0, 80, 0);
  const rPin = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.2, 10, 8)), goldMat);
  rPin.position.set(0, 87, 0);
  rathaus.add(rBase, rTower, rCap, rPin);
  group.add(rathaus);

  // --- Fachwerkstadt Village + Alpine Chalets (along B500 & B23!) ---
  const fachwerkTex = trackTex(makeFachwerkTexture(maxAnisotropy));
  const houseWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: fachwerkTex, roughness: 0.85, emissive: 0xf59e0b, emissiveIntensity: 0.04,
    })
  );
  houseWindowMats.push(houseWallMat);
  const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.88 }));
  const houseGeo = trackGeo(new THREE.BoxGeometry(10.5, 8.5, 9.2));
  const roofGeo = trackGeo(new THREE.ConeGeometry(8.1, 4.8, 4));
  roofGeo.rotateY(Math.PI / 4);

  const vWalls = new THREE.InstancedMesh(houseGeo, houseWallMat, 90);
  const vRoofs = new THREE.InstancedMesh(roofGeo, roofMat, 90);
  const vFoundations = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(10.8, 1.0, 9.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.96, envMapIntensity: 0.04 })),
    90
  );
  vWalls.frustumCulled = false;
  vRoofs.frustumCulled = false;
  vFoundations.frustumCulled = false;
  let vIdx = 0;

  const gasStations: GasStationDef[] = [];
  const addVillageHomes = (road: RoadSegmentData, startFrac: number, endFrac: number, step: number) => {
    for (let s = road.totalLength * startFrac; s < road.totalLength * endFrac; s += step) {
      road.sampleFrame(s, frame);
      const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
      for (const side of [-1, 1]) {
        if (vIdx >= vWalls.count) return;
        const dist = road.halfWidth + 16 + rand() * 10;
        const sc = 0.85 + rand() * 0.4;
        const hx = frame.pos.x + frame.right.x * dist * side;
        const hz = frame.pos.z + frame.right.z * dist * side;
        if (isTooCloseToAnyRoad(hx, hz, 11.5) || isInsideExclusion(hx, hz, 10)) continue;
        const hyaw = yaw + (rand() - 0.5) * 0.16;
        const houseBaseY = frame.pos.y - 0.3;
        dummy.position.set(hx, houseBaseY + 4.25 * sc, hz);
        dummy.rotation.set(0, hyaw, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        vWalls.setMatrixAt(vIdx, dummy.matrix);
        dummy.position.set(hx, houseBaseY + 10.6 * sc, hz);
        dummy.updateMatrix();
        vRoofs.setMatrixAt(vIdx, dummy.matrix);
        // Solid stone foundation reaching all the way beneath ground y=-2.8 (0% floating!)
        const fTop = houseBaseY + 0.3;
        const fBot = -2.8;
        const fH = Math.max(1.2, fTop - fBot);
        dummy.position.set(hx, fBot + fH * 0.5, hz);
        dummy.scale.set(sc, fH, sc);
        dummy.updateMatrix();
        vFoundations.setMatrixAt(vIdx, dummy.matrix);
        vIdx++;
      }
    }
  };
  addVillageHomes(b500Road, 0.52, 0.78, 44);
  addVillageHomes(garmischRoad, 0.35, 0.65, 52);
  vWalls.count = vIdx;
  vRoofs.count = vIdx;
  vFoundations.count = vIdx;
  vWalls.instanceMatrix.needsUpdate = true;
  vRoofs.instanceMatrix.needsUpdate = true;
  vFoundations.instanceMatrix.needsUpdate = true;
  group.add(vWalls, vRoofs, vFoundations);

  // Tankstelle 24h stations (1 on A8, 1 on B500 Fachwerkstadt!)
  const signTex = trackTex(makeTankstelleSignTexture());
  const fasciaMat = trackMat(
    new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xdc2626, emissiveMap: signTex, emissiveIntensity: 0.35 })
  );
  const addTankstelle = (road: RoadSegmentData, frac: number, minLaneX: number) => {
    const gs = road.totalLength * frac;
    road.sampleFrame(gs, frame);
    const station = new THREE.Group();
    station.position.set(
      frame.pos.x + frame.right.x * (road.halfWidth + 9.2),
      frame.pos.y,
      frame.pos.z + frame.right.z * (road.halfWidth + 9.2)
    );
    station.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z);
    const apron = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(16, 0.25, 42)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85 }))
    );
    // Solid concrete foundation plinth reaching cleanly into ground y=-2.8 (0% floating!)
    const fH = Math.max(1.5, frame.pos.y + 2.8);
    const stFound = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(16.6, fH, 42.6)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.96, envMapIntensity: 0.04 }))
    );
    stFound.position.y = -fH * 0.5;
    const canopy = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(12.2, 1.1, 24)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }))
    );
    canopy.position.y = 5.4;
    const fasciaLeft = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(16, 1.5)), fasciaMat);
    fasciaLeft.position.set(-6.15, 5.45, 0);
    fasciaLeft.rotation.y = -Math.PI / 2;
    const fasciaFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(12.2, 1.5)), fasciaMat);
    fasciaFront.position.set(0, 5.45, -12.06);
    fasciaFront.rotation.y = Math.PI;
    station.add(stFound, apron, canopy, fasciaLeft, fasciaFront);
    const stPoleGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 5.2, 6));
    const stPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.6, roughness: 0.35 }));
    for (const px of [-3.5, 3.5]) {
      for (const pz of [-8, 8]) {
        const p = new THREE.Mesh(stPoleGeo, stPoleMat);
        p.position.set(px, 2.6, pz);
        station.add(p);
      }
    }
    const pumpMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.3 }));
    for (const pz of [-5, 5]) {
      const pump = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 1.9, 1.3)), pumpMat);
      pump.position.set(0, 1.0, pz);
      station.add(pump);
    }
    group.add(station);
    gasStations.push({
      roadId: road.id,
      s: gs,
      pos: station.position.clone(),
      minLaneX,
    });
  };
  addTankstelle(a8Road, 0.90, 9.2);
  addTankstelle(b500Road, 0.64, 2.2);

  // --- Forests: Black Forest Pines along A8, B500 & B23 (Instanced, zero overlap & zero ghost cones!) ---
  const treeCapacity = isLowEnd ? 340 : 620;
  const pineTrunks = new THREE.InstancedMesh(
    trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 6, 5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.96, envMapIntensity: 0.04 })),
    treeCapacity
  );
  const pineConesA = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(3.5, 13.5, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3f27, roughness: 0.94, envMapIntensity: 0.05 })),
    treeCapacity
  );
  const pineConesB = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(3.2, 12.5, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2f5a30, roughness: 0.94, envMapIntensity: 0.05 })),
    treeCapacity
  );
  pineTrunks.frustumCulled = false;
  pineConesA.frustumCulled = false;
  pineConesB.frustumCulled = false;

  let tIdx = 0; let aConeIdx = 0; let bConeIdx = 0;
  const scenicRoads: RoadSegmentData[] = [a8Road, b500Road, garmischRoad];
  for (let i = 0; i < treeCapacity * 2 && tIdx < treeCapacity; i++) {
    const road = scenicRoads[i % scenicRoads.length];
    const s = rand() * road.totalLength;
    road.sampleFrame(s, frame);
    const side = rand() > 0.5 ? 1 : -1;
    const isLand = road.kind === 'landstrasse';
    const minDist = isLand ? road.halfWidth + 10 : road.halfWidth + 20;
    const dist = minDist + rand() * (isLand ? 115 : 165);
    const tx = frame.pos.x + frame.right.x * dist * side;
    const tz = frame.pos.z + frame.right.z * dist * side;

    // Never spawn inside ANY road, ramp, Tankstelle, lake, river, or city building!
    if (isTooCloseToAnyRoad(tx, tz, 10.5) || isInsideExclusion(tx, tz, 8)) continue;
    let inBuilding = false;
    for (let b = 0; b < cityBuildingCenters.length; b++) {
      const c = cityBuildingCenters[b];
      const dx = tx - c.x;
      const dz = tz - c.z;
      if (dx * dx + dz * dz < c.radius * c.radius) {
        inBuilding = true;
        break;
      }
    }
    if (inBuilding) continue;

    // Root EVERY pine tree firmly into the flat grass plane (y=-2.2) so zero trees ever float!
    const groundY = -2.45;
    const scale = 0.8 + rand() * 0.9;

    dummy.position.set(tx, groundY + 2.8 * scale, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(tIdx++, dummy.matrix);

    dummy.position.set(tx, groundY + 10.6 * scale, tz);
    dummy.updateMatrix();
    if (rand() > 0.48) pineConesB.setMatrixAt(bConeIdx++, dummy.matrix);
    else pineConesA.setMatrixAt(aConeIdx++, dummy.matrix);
  }
  pineTrunks.count = tIdx;
  pineConesA.count = aConeIdx;
  pineConesB.count = bConeIdx;
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineConesA.instanceMatrix.needsUpdate = true;
  pineConesB.instanceMatrix.needsUpdate = true;
  group.add(pineTrunks, pineConesA, pineConesB);

  // --- Overhead Gantries, Exit Signs & Blitzer Speed Traps ---
  const legMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 }));
  const addGantry = (
    road: RoadSegmentData,
    s: number,
    route: string,
    dest1: string,
    dest2: string,
    badge: string,
    unrestricted: boolean,
    isSpeedTrap = false,
    bgHex = '#0c4ea2',
    isExitRight = false
  ): THREE.Mesh | null => {
    road.sampleFrame(s, frame);
    const gantry = new THREE.Group();
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    gantry.position.copy(frame.pos);
    gantry.rotation.y = yaw;

    const spanHalf = road.halfWidth + 1.2;
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.32, 8.8, 6));
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-spanHalf, 4.4, 0);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(spanHalf, 4.4, 0);
    const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanHalf * 2 + 1.4, 0.72, 0.62)), legMat);
    beam.position.set(0, 8.4, 0);

    const sTex = trackTex(
      makeGantrySignTexture(route, dest1, dest2, badge, unrestricted, maxAnisotropy, bgHex, isExitRight)
    );
    const signW = road.kind === 'autobahn' ? 12.2 : 9.4;
    const signH = road.kind === 'autobahn' ? 3.05 : 2.35;
    const signGeo = trackGeo(new THREE.PlaneGeometry(signW, signH));
    const signMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: sTex,
        emissive: bgHex,
        emissiveMap: sTex,
        emissiveIntensity: 0.28,
        roughness: 0.4,
      })
    );
    const xPos = road.kind === 'autobahn' ? -6.2 : -road.halfWidth * 0.48;
    const signFace = new THREE.Mesh(signGeo, signMat);
    signFace.position.set(xPos, 8.35, -0.35);
    signFace.rotation.y = Math.PI;
    const signBack = new THREE.Mesh(signGeo, signMat);
    signBack.position.set(-xPos, 8.35, 0.35);
    gantry.add(leftLeg, rightLeg, beam, signFace, signBack);

    let flashMesh: THREE.Mesh | null = null;
    if (isSpeedTrap) {
      const radarBox = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.7, 0.55, 0.5)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 }))
      );
      radarBox.position.set(xPos, 7.2, -0.55);
      flashMesh = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.28, 8, 8)),
        trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.15 }))
      );
      flashMesh.position.set(xPos, 7.2, -0.85);
      gantry.add(radarBox, flashMesh);
    }

    group.add(gantry);
    return flashMesh;
  };

  addGantry(a8Road, a8Road.totalLength * 0.015, 'A8', 'Freie Fahrt', '4 Exits · Cities & Landstraßen', '', true);
  // Real exit countdown gantries right on A8!
  for (const ec of exitConfigs) {
    const cs = a8Road.totalLength * ec.frac;
    addGantry(
      a8Road,
      (cs - 160 + a8Road.totalLength) % a8Road.totalLength,
      'EXIT',
      ec.label,
      'Ausfahrt 160m · Keep Right',
      '',
      false,
      false,
      ec.bgHex,
      true
    );
  }
  addGantry(a8Road, a8Road.totalLength * 0.94, 'A8', 'Isar-Brücke', 'River Crossing', '120', false);
  addGantry(a8Road, a8Road.totalLength * 0.36, 'A8', 'Alpenpass Panorama', 'Unrestricted Viaduct', '', true);

  // Yellow German Landstraße route gantries (pushed safely away from A8 merge/exit!)
  addGantry(b500Road, 185, 'B500', 'Schwarzwaldstraße', 'Fachwerkstadt · Tankstelle', '100', false, false, '#eab308');
  addGantry(garmischRoad, 185, 'B23', 'Garmisch-Partenk.', 'Alpen & Eibsee', '90', false, false, '#eab308');
  addGantry(munichRoad, 195, 'CITY', 'München Zentrum', 'Frauenkirche · Altstadt', '70', false, false, '#0f5132');
  addGantry(augsburgRoad, 195, 'AUG', 'Augsburg Altstadt', 'Rathaus & Ring', '70', false, false, '#0f5132');

  // Speed traps across A8 + Landstraße + City!
  const speedTraps: SpeedTrapDef[] = [];
  const trapSpecs: { road: RoadSegmentData; frac: number; limitKmh: number }[] = [
    { road: a8Road, frac: 0.16, limitKmh: 180 },
    { road: a8Road, frac: 0.48, limitKmh: 160 },
    { road: a8Road, frac: 0.74, limitKmh: 170 },
    { road: a8Road, frac: 0.94, limitKmh: 190 },
    { road: b500Road, frac: 0.42, limitKmh: 120 },
    { road: munichRoad, frac: 0.56, limitKmh: 100 },
  ];
  for (const spec of trapSpecs) {
    const ts = spec.road.totalLength * spec.frac;
    const flash = addGantry(spec.road, ts, 'BLITZ', `Radar ${spec.limitKmh} km/h`, 'High-Speed Bonus', String(spec.limitKmh), false, true);
    spec.road.sampleFrame(ts, frame);
    if (flash) {
      speedTraps.push({ roadId: spec.road.id, s: ts, limitKmh: spec.limitKmh, pos: frame.pos.clone(), flashMesh: flash });
    }
  }

  // --- Elevated Stone Piers for Isar-Brücke & Alpenpass ---
  const piers = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 1.9, 30, 4.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.94 })),
    48
  );
  piers.frustumCulled = false;
  let prIdx = 0;
  for (const road of [a8Road, b500Road, garmischRoad]) {
    for (let s = 0; s < road.totalLength; s += 78) {
      road.sampleFrame(s, frame);
      if (frame.pos.y < 3.5 || prIdx >= piers.count) continue;
      dummy.position.set(frame.pos.x, frame.pos.y - 15.2, frame.pos.z);
      dummy.rotation.set(0, Math.atan2(frame.tangent.x, frame.tangent.z), 0);
      dummy.scale.set(road.halfWidth / ROAD_HALF_WIDTH, 1, 1);
      dummy.updateMatrix();
      piers.setMatrixAt(prIdx++, dummy.matrix);
    }
  }
  piers.count = prIdx;
  piers.instanceMatrix.needsUpdate = true;
  group.add(piers);

  // --- Wind Turbines (Alpenpass) ---
  const turbineRotors: THREE.Object3D[] = [];
  const turbMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 }));
  const mastGeo = trackGeo(new THREE.CylinderGeometry(1.1, 2.2, 68, 7));
  const hubGeo = trackGeo(new THREE.SphereGeometry(2.1, 8, 6));
  const bladeGeo = trackGeo(new THREE.BoxGeometry(1.5, 28, 0.45));
  const turbCount = isLowEnd ? 5 : 8;
  for (let i = 0; i < turbCount; i++) {
    const s = a8Road.totalLength * (0.86 + i * 0.016);
    a8Road.sampleFrame(s, frame);
    const side = i % 2 === 0 ? 1 : -1;
    const tx = frame.pos.x + frame.right.x * (125 + (i % 3) * 42) * side;
    const tz = frame.pos.z + frame.right.z * (125 + (i % 3) * 42) * side;
    if (isTooCloseToAnyRoad(tx, tz, 28) || isInsideExclusion(tx, tz, 22)) continue;
    const turb = new THREE.Group();
    // Root wind turbines directly into ground y=-2.2 (sunk slightly to -2.5)
    turb.position.set(tx, -2.5, tz);
    turb.rotation.y = Math.atan2(-turb.position.x, -turb.position.z) + 0.4;
    const mast = new THREE.Mesh(mastGeo, turbMat);
    mast.position.y = 34;
    const rotor = new THREE.Group();
    rotor.position.set(0, 68, 2.4);
    rotor.add(new THREE.Mesh(hubGeo, turbMat));
    for (let b = 0; b < 3; b++) {
      const pivot = new THREE.Group();
      pivot.rotation.z = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(bladeGeo, turbMat);
      blade.position.y = 14.5;
      pivot.add(blade);
      rotor.add(pivot);
    }
    turb.add(mast, rotor);
    turbineRotors.push(rotor);
    group.add(turb);
  }

  // --- Snow-Capped Bavarian Alps Horizon Ring (Instanced) ---
  const mtnCount = isLowEnd ? 20 : 30;
  const rockPeaks = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(1, 1, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x52606d, roughness: 0.98, envMapIntensity: 0.04 })),
    mtnCount
  );
  const snowCaps = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(0.42, 0.43, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.9, envMapIntensity: 0.05 })),
    mtnCount
  );
  rockPeaks.frustumCulled = false;
  snowCaps.frustumCulled = false;
  for (let i = 0; i < mtnCount; i++) {
    const angle = (i / mtnCount) * Math.PI * 2;
    const dist = 3150 + (i % 4) * 320;
    const h = 340 + rand() * 380;
    const rad = 320 + rand() * 240;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;
    dummy.position.set(px, h / 2 - 16, pz);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(rad, h, rad);
    dummy.updateMatrix();
    rockPeaks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(px, h * 0.79 - 16, pz);
    dummy.updateMatrix();
    snowCaps.setMatrixAt(i, dummy.matrix);
  }
  rockPeaks.instanceMatrix.needsUpdate = true;
  snowCaps.instanceMatrix.needsUpdate = true;
  group.add(rockPeaks, snowCaps);

  const minimapData: MinimapStaticData = {
    roads: roadList.map((r) => ({
      id: r.id,
      kind: r.kind,
      routeBadge: r.routeBadge,
      points: r.minimapPoints,
      closed: r.closed,
    })),
    exits: minimapExits,
    gasStations: gasStations.map((g) => ({ x: g.pos.x, z: g.pos.z })),
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    group,
    roads,
    roadList,
    totalLength: a8Road.totalLength,
    sampleFrame: a8Road.sampleFrame,
    regionAtS: a8Road.regionAtS,
    gasStationS: gasStations[0]?.s ?? 0,
    gasStations,
    speedTraps,
    turbineRotors,
    streetLampMats,
    houseWindowMats,
    minimapData,
    dispose,
  };
}
