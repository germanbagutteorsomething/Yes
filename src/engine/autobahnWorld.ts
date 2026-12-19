import * as THREE from 'three';
import type { AutobahnRegionId } from '../types/autobahn';

export const ROAD_HALF_WIDTH = 13.6;
export const LANE_WIDTH = 3.7;
export const MEDIAN_HALF_WIDTH = 1.2;
// Forward (right-hand German traffic) lane centers (positive X along `right`)
export const FORWARD_LANE_X = [3.05, 6.75, 10.45]; // left fast, mid, right slow
// Oncoming traffic lane centers (negative X along `right`)
export const ONCOMING_LANE_X = [-3.05, -6.75, -10.45];

export interface RoadFrame {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  regionId: AutobahnRegionId;
}

export interface SpeedTrapDef {
  s: number;
  limitKmh: number;
  pos: THREE.Vector3;
  flashMesh: THREE.Mesh;
}

export interface AutobahnWorldData {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  sampleFrame: (s: number, out: RoadFrame) => RoadFrame;
  regionAtS: (s: number) => AutobahnRegionId;
  gasStationS: number;
  speedTraps: SpeedTrapDef[];
  turbineRotors: THREE.Object3D[];
  streetLampMats: THREE.MeshStandardMaterial[];
  houseWindowMats: THREE.MeshStandardMaterial[];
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

function makeAsphaltTexture(maxAnisotropy: number, isLowEnd: boolean): THREE.CanvasTexture {
  const w = isLowEnd ? 512 : 1024;
  const h = isLowEnd ? 512 : 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d3136';
  ctx.fillRect(0, 0, w, h);

  const rand = seededRandom(88421);
  const specks = isLowEnd ? 4500 : 18000;
  for (let i = 0; i < specks; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = 38 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const pxPerM = w / (ROAD_HALF_WIDTH * 2);
  const toPx = (m: number) => (m + ROAD_HALF_WIDTH) * pxPerM;

  for (const laneCenter of [...ONCOMING_LANE_X, ...FORWARD_LANE_X]) {
    const cx = toPx(laneCenter);
    const half = 1.45 * pxPerM;
    const grad = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
    grad.addColorStop(0, 'rgba(18,20,22,0)');
    grad.addColorStop(0.28, 'rgba(18,20,22,0.34)');
    grad.addColorStop(0.5, 'rgba(18,20,22,0.06)');
    grad.addColorStop(0.72, 'rgba(18,20,22,0.34)');
    grad.addColorStop(1, 'rgba(18,20,22,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - half, 0, half * 2, h);
  }

  ctx.fillStyle = 'rgba(20,22,26,0.45)';
  ctx.fillRect(0, 0, toPx(-12.3), h);
  ctx.fillRect(toPx(12.3), 0, w - toPx(12.3), h);

  ctx.fillStyle = '#52575e';
  ctx.fillRect(toPx(-1.2), 0, 2.4 * pxPerM, h);

  ctx.fillStyle = '#e5e7eb';
  const drawSolid = (m: number, widthM: number) => {
    const lw = Math.max(2, widthM * pxPerM);
    ctx.fillRect(toPx(m) - lw / 2, 0, lw, h);
  };
  drawSolid(-12.3, 0.24);
  drawSolid(-1.22, 0.22);
  drawSolid(1.22, 0.22);
  drawSolid(12.3, 0.24);

  const drawDashed = (m: number, widthM: number) => {
    const lw = Math.max(2, widthM * pxPerM);
    const x = toPx(m) - lw / 2;
    const step = h / 4;
    for (let y = step * 0.12; y < h; y += step) {
      ctx.fillRect(x, y, lw, step * 0.5);
    }
  };
  drawDashed(-8.6, 0.16);
  drawDashed(-4.9, 0.16);
  drawDashed(4.9, 0.16);
  drawDashed(8.6, 0.16);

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
  const count = isLowEnd ? 1800 : 5200;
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
  tex.repeat.set(160, 160);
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

  // Subtle horizontal floor ledges
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  const floors = 5;
  const fh = h / floors;
  for (let f = 0; f < floors; f++) {
    ctx.fillRect(0, f * fh, w, Math.max(2, h * 0.012));
  }

  // Ground-floor storefront band
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, h - fh, w, fh);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, h - fh, w, fh * 0.22);

  // Lit shop windows
  const rand = seededRandom(seed);
  for (let s = 0; s < 3; s++) {
    const sx = (s + 0.14) * (w / 3);
    const sw = (w / 3) * 0.72;
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(sx, h - fh * 0.7, sw, fh * 0.56);
    ectx.fillStyle = '#fde68a';
    ectx.fillRect(sx, h - fh * 0.7, sw, fh * 0.56);
  }

  // Upper residential windows with white German frames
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
  bgHex = '#0c4ea2'
): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = bgHex;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(42, 36, 138, 68, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(route, 111, 72);

  ctx.textAlign = 'left';
  ctx.font = 'bold 54px Inter, Arial, sans-serif';
  ctx.fillText(dest1, 210, 78);
  ctx.font = '600 36px Inter, Arial, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(dest2, 210, 148);

  ctx.fillStyle = '#ffffff';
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
  } else {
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
    ctx.font = 'bold 46px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(badge, cx, cy + 4);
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
  ctx.font = 'bold 52px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TANKSTELLE · 24H', w / 2, h / 2 - 6);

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

  // Expanded Germany-inspired continuous closed loop (~9,800m perimeter, >2.2× bigger!)
  const controlPoints = [
    new THREE.Vector3(0, 0, -1480), // A8 unrestricted straight start
    new THREE.Vector3(820, 0, -1460),
    new THREE.Vector3(1450, 0, -1100), // Entering München Zentrum
    new THREE.Vector3(1650, 0, -480), // Downtown Munich boulevard
    new THREE.Vector3(1640, 0, 180), // Frauenkirche & high-rise core
    new THREE.Vector3(1380, 2, 820), // Leaving city toward Isar
    new THREE.Vector3(960, 12, 1320), // Isar-Brücke river crossing
    new THREE.Vector3(380, 8, 1560), // Ostpark curves
    new THREE.Vector3(-280, 22, 1620), // Schwarzwald forest climb
    new THREE.Vector3(-920, 34, 1340), // High pine pass
    new THREE.Vector3(-1420, 18, 860), // Descending to Fachwerkstadt
    new THREE.Vector3(-1640, 0, 260), // Old town village & Tankstelle
    new THREE.Vector3(-1560, 6, -420), // Leaving village
    new THREE.Vector3(-1420, 26, -1040), // Alpenpass viaduct & wind turbines
    new THREE.Vector3(-920, 12, -1420), // Sweeping descent back to A8
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
  const totalLength = curve.getLength();

  const regionAtS = (s: number): AutobahnRegionId => {
    const t = (((s % totalLength) + totalLength) % totalLength) / totalLength;
    if (t < 0.17) return 'a8-munich';
    if (t < 0.39) return 'munich-city';
    if (t < 0.52) return 'isar-bridge';
    if (t < 0.68) return 'schwarzwald';
    if (t < 0.82) return 'fachwerkstadt';
    return 'alpenpass';
  };

  const sampleFrame = (s: number, out: RoadFrame): RoadFrame => {
    const u = (((s % totalLength) + totalLength) % totalLength) / totalLength;
    curve.getPointAt(u, out.pos);
    curve.getTangentAt(u, out.tangent);
    out.tangent.normalize();
    out.right.crossVectors(out.tangent, WORLD_UP).normalize();
    out.up.crossVectors(out.right, out.tangent).normalize();
    out.regionId = regionAtS(s);
    return out;
  };

  // --- Vast Bavarian landscape ground ---
  const grassTex = trackTex(makeGrassTexture(maxAnisotropy, isLowEnd));
  const groundGeo = trackGeo(new THREE.PlaneGeometry(9200, 9200));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -2.2;
  group.add(ground);

  // --- Isar River wide reflective plane beneath Isar-Brücke ---
  const riverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d6f8a,
      roughness: 0.18,
      metalness: 0.48,
    })
  );
  const river = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(240, 2600)), riverMat);
  river.rotation.x = -Math.PI / 2;
  river.rotation.z = -0.68;
  river.position.set(1060, -1.5, 1180);
  group.add(river);

  // --- Road ribbon, embankment skirts, concrete median ---
  const segments = isLowEnd ? 520 : 820;
  const roadPos: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  const skirtPos: number[] = [];
  const skirtIdx: number[] = [];

  const medPos: number[] = [];
  const medIdx: number[] = [];

  const frame: RoadFrame = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    regionId: 'a8-munich',
  };

  const skirtOuterW = 40;
  const medH = 0.88;
  const medHalf = 0.42;

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const s = frac * totalLength;
    sampleFrame(s, frame);

    const p = frame.pos;
    const r = frame.right;
    const vCoord = s / 22;

    roadPos.push(
      p.x - r.x * ROAD_HALF_WIDTH, p.y, p.z - r.z * ROAD_HALF_WIDTH,
      p.x + r.x * ROAD_HALF_WIDTH, p.y, p.z + r.z * ROAD_HALF_WIDTH
    );
    roadUv.push(0, vCoord, 1, vCoord);

    const groundY = -2.3;
    skirtPos.push(
      p.x - r.x * skirtOuterW, groundY, p.z - r.z * skirtOuterW,
      p.x - r.x * (ROAD_HALF_WIDTH - 0.1), p.y - 0.08, p.z - r.z * (ROAD_HALF_WIDTH - 0.1),
      p.x + r.x * (ROAD_HALF_WIDTH - 0.1), p.y - 0.08, p.z + r.z * (ROAD_HALF_WIDTH - 0.1),
      p.x + r.x * skirtOuterW, groundY, p.z + r.z * skirtOuterW
    );

    medPos.push(
      p.x - r.x * medHalf, p.y, p.z - r.z * medHalf,
      p.x - r.x * 0.2, p.y + medH, p.z - r.z * 0.2,
      p.x + r.x * 0.2, p.y + medH, p.z + r.z * 0.2,
      p.x + r.x * medHalf, p.y, p.z + r.z * medHalf
    );

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      roadIdx.push(a, b, c, b, d, c);

      const s0 = i * 4;
      const s1 = s0 + 4;
      skirtIdx.push(s0, s0 + 1, s1, s0 + 1, s1 + 1, s1);
      skirtIdx.push(s0 + 1, s0 + 2, s1 + 1, s0 + 2, s1 + 2, s1 + 1);
      skirtIdx.push(s0 + 2, s0 + 3, s1 + 2, s0 + 3, s1 + 3, s1 + 2);

      const m0 = i * 4;
      const m1 = m0 + 4;
      medIdx.push(m0, m0 + 1, m1, m0 + 1, m1 + 1, m1);
      medIdx.push(m0 + 1, m0 + 2, m1 + 1, m0 + 2, m1 + 2, m1 + 1);
      medIdx.push(m0 + 2, m0 + 3, m1 + 2, m0 + 3, m1 + 3, m1 + 2);
    }
  }

  const roadGeo = trackGeo(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();

  const asphaltTex = trackTex(makeAsphaltTexture(maxAnisotropy, isLowEnd));
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.84,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  group.add(new THREE.Mesh(roadGeo, roadMat));

  const skirtGeo = trackGeo(new THREE.BufferGeometry());
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeo.setIndex(skirtIdx);
  skirtGeo.computeVertexNormals();
  group.add(
    new THREE.Mesh(
      skirtGeo,
      trackMat(new THREE.MeshStandardMaterial({ color: 0x476138, roughness: 0.96, side: THREE.DoubleSide }))
    )
  );

  const medGeo = trackGeo(new THREE.BufferGeometry());
  medGeo.setAttribute('position', new THREE.Float32BufferAttribute(medPos, 3));
  medGeo.setIndex(medIdx);
  medGeo.computeVertexNormals();
  group.add(
    new THREE.Mesh(
      medGeo,
      trackMat(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9, metalness: 0.05 }))
    )
  );

  const dummy = new THREE.Object3D();

  // --- Guardrails & Leitpfosten (Instanced) ---
  const postStep = isLowEnd ? 56 : 40;
  const postCount = Math.floor(totalLength / postStep) * 2;
  const posts = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.92, 0.08)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })),
    postCount
  );
  const caps = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.15, 0.18, 0.1)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.55 })),
    postCount
  );
  posts.frustumCulled = false;
  caps.frustumCulled = false;

  let pIdx = 0;
  for (let s = 0; s < totalLength - 1; s += postStep) {
    sampleFrame(s, frame);
    if (frame.regionId === 'munich-city') continue;
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    for (const side of [-1, 1]) {
      if (pIdx >= postCount) break;
      const ox = frame.pos.x + frame.right.x * (ROAD_HALF_WIDTH + 0.55) * side;
      const oz = frame.pos.z + frame.right.z * (ROAD_HALF_WIDTH + 0.55) * side;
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
  posts.count = pIdx;
  caps.count = pIdx;
  posts.instanceMatrix.needsUpdate = true;
  caps.instanceMatrix.needsUpdate = true;
  group.add(posts, caps);

  const railStep = isLowEnd ? 26 : 18;
  const railCount = Math.floor(totalLength / railStep) * 2;
  const rails = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.12, 0.34, railStep + 0.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xa1a9b5, roughness: 0.45, metalness: 0.65 })),
    railCount
  );
  rails.frustumCulled = false;
  let rIdx = 0;
  for (let s = 0; s < totalLength - 1; s += railStep) {
    sampleFrame(s + railStep * 0.5, frame);
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    for (const side of [-1, 1]) {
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

  // --- Streetlamps (Instanced) ---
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

  const lampStep = isLowEnd ? 85 : 62;
  const maxLamps = Math.floor(totalLength / lampStep);
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.6, roughness: 0.45 }));
  const poles = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 9.2, 5)), poleMat, maxLamps);
  const arms = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(3.8, 0.16, 0.18)), poleMat, maxLamps);
  const heads = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(0.75, 0.14, 0.34)), lampBulbMat, maxLamps * 2);
  poles.frustumCulled = false;
  arms.frustumCulled = false;
  heads.frustumCulled = false;

  let lIdx = 0;
  let hIdx = 0;
  for (let s = 20; s < totalLength - 20; s += lampStep) {
    sampleFrame(s, frame);
    if (frame.regionId === 'schwarzwald') continue;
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
  poles.count = lIdx;
  arms.count = lIdx;
  heads.count = hIdx;
  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  group.add(poles, arms, heads);

  // --- ACTUAL CITY: MÜNCHEN ZENTRUM (100% InstancedMesh = blazing mobile FPS!) ---
  const houseWindowMats: THREE.MeshStandardMaterial[] = [];
  const aptTexA = makeCityApartmentTexture('#e7dfd0', '#0c4ea2', 1101, isLowEnd);
  const aptTexB = makeCityApartmentTexture('#d9c7ad', '#991b1b', 2202, isLowEnd);
  const skyTex = makeSkyscraperTexture(isLowEnd);
  trackTex(aptTexA.map);
  trackTex(aptTexA.emissiveMap);
  trackTex(aptTexB.map);
  trackTex(aptTexB.emissiveMap);
  trackTex(skyTex.map);
  trackTex(skyTex.emissiveMap);

  const aptMatA = trackMat(
    new THREE.MeshStandardMaterial({
      map: aptTexA.map,
      emissive: 0xffffff,
      emissiveMap: aptTexA.emissiveMap,
      emissiveIntensity: 0.12,
      roughness: 0.82,
    })
  );
  const aptMatB = trackMat(
    new THREE.MeshStandardMaterial({
      map: aptTexB.map,
      emissive: 0xffffff,
      emissiveMap: aptTexB.emissiveMap,
      emissiveIntensity: 0.12,
      roughness: 0.82,
    })
  );
  const skyMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: skyTex.map,
      emissive: 0xffffff,
      emissiveMap: skyTex.emissiveMap,
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.55,
    })
  );
  houseWindowMats.push(aptMatA, aptMatB, skyMat);

  const sidewalkGeo = trackGeo(new THREE.BoxGeometry(7.2, 0.36, 36));
  const sidewalkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 }));
  const cityStart = totalLength * 0.18;
  const cityEnd = totalLength * 0.4;
  const citySteps = Math.floor((cityEnd - cityStart) / 34);
  const sidewalks = new THREE.InstancedMesh(sidewalkGeo, sidewalkMat, citySteps * 2 + 4);
  const aptsA = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(20, 22, 26)), aptMatA, citySteps + 2);
  const aptsB = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(20, 20, 26)), aptMatB, citySteps + 2);
  const cityRoofs = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(21, 1.4, 27)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 })),
    citySteps * 2 + 4
  );
  const towers = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(26, 68, 26)), skyMat, 48);

  sidewalks.frustumCulled = false;
  aptsA.frustumCulled = false;
  aptsB.frustumCulled = false;
  cityRoofs.frustumCulled = false;
  towers.frustumCulled = false;

  const rand = seededRandom(1949);
  let swIdx = 0;
  let aIdx = 0;
  let bIdx = 0;
  let crIdx = 0;
  let twIdx = 0;

  for (let s = cityStart; s < cityEnd; s += 34) {
    sampleFrame(s, frame);
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    for (const side of [-1, 1]) {
      // Sidewalk promenade along boulevard
      dummy.position.set(
        frame.pos.x + frame.right.x * (ROAD_HALF_WIDTH + 4.4) * side,
        frame.pos.y + 0.08,
        frame.pos.z + frame.right.z * (ROAD_HALF_WIDTH + 4.4) * side
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      if (swIdx < sidewalks.count) sidewalks.setMatrixAt(swIdx++, dummy.matrix);

      // Leave occasional cross-street plaza alleys every 4th block
      if ((Math.round(s / 34) + (side > 0 ? 1 : 0)) % 4 === 0) continue;

      // Frontage European apartment block
      const hScale = 0.85 + rand() * 0.65;
      const bDist = ROAD_HALF_WIDTH + 19.5;
      const bx = frame.pos.x + frame.right.x * bDist * side;
      const bz = frame.pos.z + frame.right.z * bDist * side;
      dummy.position.set(bx, frame.pos.y + 10.5 * hScale, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, hScale, 1);
      dummy.updateMatrix();
      if (side < 0 && aIdx < aptsA.count) {
        aptsA.setMatrixAt(aIdx++, dummy.matrix);
      } else if (bIdx < aptsB.count) {
        aptsB.setMatrixAt(bIdx++, dummy.matrix);
      }
      dummy.position.set(bx, frame.pos.y + (side < 0 ? 22 : 20) * hScale + 0.6, bz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      if (crIdx < cityRoofs.count) cityRoofs.setMatrixAt(crIdx++, dummy.matrix);

      // Second row: towering glass skyscrapers creating genuine city skyline
      if (rand() > 0.36 && twIdx < towers.count) {
        const th = 0.68 + rand() * 1.15;
        const tDist = ROAD_HALF_WIDTH + 54 + rand() * 32;
        dummy.position.set(
          frame.pos.x + frame.right.x * tDist * side,
          frame.pos.y + 34 * th - 2,
          frame.pos.z + frame.right.z * tDist * side
        );
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(0.85 + rand() * 0.5, th, 0.85 + rand() * 0.5);
        dummy.updateMatrix();
        towers.setMatrixAt(twIdx++, dummy.matrix);
      }
    }
  }
  sidewalks.count = swIdx;
  aptsA.count = aIdx;
  aptsB.count = bIdx;
  cityRoofs.count = crIdx;
  towers.count = twIdx;
  sidewalks.instanceMatrix.needsUpdate = true;
  aptsA.instanceMatrix.needsUpdate = true;
  aptsB.instanceMatrix.needsUpdate = true;
  cityRoofs.instanceMatrix.needsUpdate = true;
  towers.instanceMatrix.needsUpdate = true;
  group.add(sidewalks, aptsA, aptsB, cityRoofs, towers);

  // Iconic Munich Frauenkirche twin copper-domed cathedral landmark
  sampleFrame(totalLength * 0.29, frame);
  const cathedral = new THREE.Group();
  cathedral.position.set(
    frame.pos.x - frame.right.x * 86,
    frame.pos.y - 1,
    frame.pos.z - frame.right.z * 86
  );
  cathedral.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z);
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

  // --- Forests: Black Forest Pines & Park Trees (Instanced) ---
  const treeCapacity = isLowEnd ? 360 : 680;
  const pineTrunks = new THREE.InstancedMesh(
    trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 6, 5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.95 })),
    treeCapacity
  );
  const pineConesA = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(3.5, 13.5, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3f27, roughness: 0.92 })),
    treeCapacity
  );
  const pineConesB = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(3.2, 12.5, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2f5a30, roughness: 0.92 })),
    treeCapacity
  );
  pineTrunks.frustumCulled = false;
  pineConesA.frustumCulled = false;
  pineConesB.frustumCulled = false;

  const gasStationS = totalLength * 0.76;
  let tIdx = 0;
  let bConeIdx = 0;
  for (let i = 0; i < treeCapacity && tIdx < treeCapacity; i++) {
    const s = rand() * totalLength;
    sampleFrame(s, frame);
    if (frame.regionId === 'munich-city') continue; // keep downtown concrete boulevard clean
    const side = rand() > 0.5 ? 1 : -1;
    const isForest = frame.regionId === 'schwarzwald';
    const isVillage = frame.regionId === 'fachwerkstadt';
    const minDist = isVillage && side > 0 && Math.abs(s - gasStationS) < 120 ? 54 : isForest ? 19 : 26;
    const dist = minDist + rand() * (isForest ? 130 : 185);
    const tx = frame.pos.x + frame.right.x * dist * side;
    const tz = frame.pos.z + frame.right.z * dist * side;
    const groundY = Math.max(-2.2, frame.pos.y * 0.2 - 1.8);
    const scale = 0.8 + rand() * 0.9;

    dummy.position.set(tx, groundY + 2.8 * scale, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(tIdx, dummy.matrix);

    dummy.position.set(tx, groundY + 10.6 * scale, tz);
    dummy.updateMatrix();
    if (rand() > 0.48) pineConesB.setMatrixAt(bConeIdx++, dummy.matrix);
    else pineConesA.setMatrixAt(tIdx, dummy.matrix);
    tIdx++;
  }
  pineTrunks.count = tIdx;
  pineConesA.count = tIdx;
  pineConesB.count = bConeIdx;
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineConesA.instanceMatrix.needsUpdate = true;
  pineConesB.instanceMatrix.needsUpdate = true;
  group.add(pineTrunks, pineConesA, pineConesB);

  // --- Overhead Gantries (Autobahn Blue + City Yellow) & Blitzer Speed Traps ---
  const addGantry = (
    s: number,
    route: string,
    dest1: string,
    dest2: string,
    badge: string,
    unrestricted: boolean,
    isSpeedTrap = false,
    bgHex = '#0c4ea2'
  ): THREE.Mesh | null => {
    sampleFrame(s, frame);
    const gantry = new THREE.Group();
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    gantry.position.copy(frame.pos);
    gantry.rotation.y = yaw;

    const legMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 }));
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 8.8, 6));
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-ROAD_HALF_WIDTH - 1.2, 4.4, 0);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(ROAD_HALF_WIDTH + 1.2, 4.4, 0);
    const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 3.2, 0.75, 0.65)), legMat);
    beam.position.set(0, 8.4, 0);

    const signTex = trackTex(makeGantrySignTexture(route, dest1, dest2, badge, unrestricted, maxAnisotropy, bgHex));
    const signGeo = trackGeo(new THREE.PlaneGeometry(12.2, 3.05));
    const signMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: bgHex,
        emissiveMap: signTex,
        emissiveIntensity: 0.28,
        roughness: 0.4,
      })
    );
    const signFace = new THREE.Mesh(signGeo, signMat);
    signFace.position.set(-6.4, 8.35, -0.38);
    signFace.rotation.y = Math.PI;
    const signBack = new THREE.Mesh(signGeo, signMat);
    signBack.position.set(6.4, 8.35, 0.38);
    gantry.add(leftLeg, rightLeg, beam, signFace, signBack);

    let flashMesh: THREE.Mesh | null = null;
    if (isSpeedTrap) {
      const radarBox = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.7, 0.55, 0.5)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 }))
      );
      radarBox.position.set(-6.8, 7.6, -0.55);
      flashMesh = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.28, 8, 8)),
        trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.15 }))
      );
      flashMesh.position.set(-6.8, 7.6, -0.85);
      gantry.add(radarBox, flashMesh);
    }

    group.add(gantry);
    return flashMesh;
  };

  addGantry(totalLength * 0.02, 'A8', 'München Zentrum', 'Freie Fahrt · 2 km', '', true);
  addGantry(totalLength * 0.19, 'CITY', 'München Altstadt', 'Frauenkirche · U-Bahn', '80', false, false, '#0f5132');
  addGantry(totalLength * 0.41, 'B2', 'Isar-Brücke', 'Ostpark & Flussblick', '100', false);
  addGantry(totalLength * 0.53, 'B500', 'Schwarzwald Pass', 'Kurvenreiche Strecke', '120', false);
  addGantry(totalLength * 0.69, 'A8', 'Fachwerkstadt', 'Tankstelle 600m', '100', false);
  addGantry(totalLength * 0.84, 'A8', 'Alpenpass Panorama', 'Viadukt · Freie Fahrt', '', true);

  const speedTraps: SpeedTrapDef[] = [];
  const trapSpecs = [
    { frac: 0.1, limitKmh: 170 },
    { frac: 0.31, limitKmh: 120 },
    { frac: 0.47, limitKmh: 150 },
    { frac: 0.62, limitKmh: 160 },
    { frac: 0.79, limitKmh: 140 },
    { frac: 0.93, limitKmh: 190 },
  ];
  for (const spec of trapSpecs) {
    const ts = totalLength * spec.frac;
    const flash = addGantry(ts, 'BLITZ', `Radar ${spec.limitKmh} km/h`, 'High-Speed Bonus', String(spec.limitKmh), false, true);
    sampleFrame(ts, frame);
    if (flash) {
      speedTraps.push({ s: ts, limitKmh: spec.limitKmh, pos: frame.pos.clone(), flashMesh: flash });
    }
  }

  // --- Fachwerkstadt Village + Church + Tankstelle 24h ---
  const fachwerkTex = trackTex(makeFachwerkTexture(maxAnisotropy));
  const houseWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: fachwerkTex,
      roughness: 0.85,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.04,
    })
  );
  houseWindowMats.push(houseWallMat);
  const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.88 }));
  const houseGeo = trackGeo(new THREE.BoxGeometry(10.5, 8.5, 9.2));
  const roofGeo = trackGeo(new THREE.ConeGeometry(8.1, 4.8, 4));
  roofGeo.rotateY(Math.PI / 4);

  const villageStart = totalLength * 0.69;
  const villageEnd = totalLength * 0.81;
  const vCount = Math.floor((villageEnd - villageStart) / 42) * 2;
  const vWalls = new THREE.InstancedMesh(houseGeo, houseWallMat, vCount + 2);
  const vRoofs = new THREE.InstancedMesh(roofGeo, roofMat, vCount + 2);
  vWalls.frustumCulled = false;
  vRoofs.frustumCulled = false;
  let vIdx = 0;
  for (let s = villageStart; s < villageEnd; s += 42) {
    sampleFrame(s, frame);
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    for (const side of [-1, 1]) {
      if (side > 0 && Math.abs(s - gasStationS) < 96) continue;
      if (vIdx >= vWalls.count) break;
      const dist = 30 + (s % 16);
      const sc = 0.85 + rand() * 0.45;
      const hx = frame.pos.x + frame.right.x * dist * side;
      const hz = frame.pos.z + frame.right.z * dist * side;
      dummy.position.set(hx, frame.pos.y - 0.5 + 4.25 * sc, hz);
      dummy.rotation.set(0, yaw + (rand() - 0.5) * 0.14, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      vWalls.setMatrixAt(vIdx, dummy.matrix);
      dummy.position.set(hx, frame.pos.y - 0.5 + 10.6 * sc, hz);
      dummy.updateMatrix();
      vRoofs.setMatrixAt(vIdx, dummy.matrix);
      vIdx++;
    }
  }
  vWalls.count = vIdx;
  vRoofs.count = vIdx;
  vWalls.instanceMatrix.needsUpdate = true;
  vRoofs.instanceMatrix.needsUpdate = true;
  group.add(vWalls, vRoofs);

  // Tankstelle pull-out station
  sampleFrame(gasStationS, frame);
  const station = new THREE.Group();
  station.position.set(
    frame.pos.x + frame.right.x * (ROAD_HALF_WIDTH + 9.5),
    frame.pos.y,
    frame.pos.z + frame.right.z * (ROAD_HALF_WIDTH + 9.5)
  );
  station.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z);
  const apron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(16, 0.25, 44)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85 }))
  );
  const canopy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.5, 1.1, 24)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }))
  );
  canopy.position.y = 5.4;
  const signTex = trackTex(makeTankstelleSignTexture());
  const fasciaMat = trackMat(
    new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xdc2626, emissiveMap: signTex, emissiveIntensity: 0.35 })
  );
  const fasciaLeft = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(16, 1.5)), fasciaMat);
  fasciaLeft.position.set(-6.3, 5.45, 0);
  fasciaLeft.rotation.y = -Math.PI / 2;
  const fasciaFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(12.5, 1.5)), fasciaMat);
  fasciaFront.position.set(0, 5.45, -12.06);
  fasciaFront.rotation.y = Math.PI;
  station.add(apron, canopy, fasciaLeft, fasciaFront);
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

  // --- Elevated Stone Piers for Isar-Brücke & Alpenpass Viaduct (Instanced) ---
  const piers = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 1.95, 30, 4.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.94 })),
    48
  );
  piers.frustumCulled = false;
  let prIdx = 0;
  for (let s = 0; s < totalLength; s += 68) {
    sampleFrame(s, frame);
    if (frame.pos.y < 3.5 || prIdx >= piers.count) continue;
    dummy.position.set(frame.pos.x, frame.pos.y - 15.2, frame.pos.z);
    dummy.rotation.set(0, Math.atan2(frame.tangent.x, frame.tangent.z), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    piers.setMatrixAt(prIdx++, dummy.matrix);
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
  const turbCount = isLowEnd ? 5 : 9;
  for (let i = 0; i < turbCount; i++) {
    const s = totalLength * (0.84 + i * 0.017);
    sampleFrame(s, frame);
    const side = i % 2 === 0 ? 1 : -1;
    const turb = new THREE.Group();
    turb.position.set(
      frame.pos.x + frame.right.x * (105 + (i % 3) * 40) * side,
      Math.max(-2, frame.pos.y * 0.25),
      frame.pos.z + frame.right.z * (105 + (i % 3) * 40) * side
    );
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
  const mtnCount = isLowEnd ? 22 : 34;
  const rockPeaks = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(1, 1, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x52606d, roughness: 0.96 })),
    mtnCount
  );
  const snowCaps = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(0.42, 0.43, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.85 })),
    mtnCount
  );
  rockPeaks.frustumCulled = false;
  snowCaps.frustumCulled = false;
  for (let i = 0; i < mtnCount; i++) {
    const angle = (i / mtnCount) * Math.PI * 2;
    const dist = 2350 + (i % 4) * 260;
    const h = 290 + rand() * 320;
    const rad = 280 + rand() * 220;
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

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    group,
    curve,
    totalLength,
    sampleFrame,
    regionAtS,
    gasStationS,
    speedTraps,
    turbineRotors,
    streetLampMats,
    houseWindowMats,
    dispose,
  };
}
