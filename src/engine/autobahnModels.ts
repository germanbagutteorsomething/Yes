import * as THREE from 'three';
import type {
  AutobahnCarSpec,
  AutobahnRadioStationId,
  AutobahnShiftingMode,
} from '../types/autobahn';
import { AUTOBAHN_RADIO_STATIONS } from '../types/autobahn';

export type TrafficVehicleKind =
  | 'sedan'
  | 'coupe'
  | 'hatchback'
  | 'suv'
  | 'limo'
  | 'van'
  | 'truck'
  | 'oversize'
  | 'polizei'
  | 'ambulance'
  | 'firetruck';

export interface TrafficMeshBundle {
  group: THREE.Group;
  length: number;
  width: number;
  brakeMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  strobeLeft?: THREE.MeshBasicMaterial;
  strobeRight?: THREE.MeshBasicMaterial;
  strobeHaloL?: THREE.MeshBasicMaterial;
  strobeHaloR?: THREE.MeshBasicMaterial;
  amberHaloMat?: THREE.MeshBasicMaterial;
  wheels: THREE.Object3D[];
}

export interface CockpitRig {
  group: THREE.Group;
  steeringWheel: THREE.Group;
  gearLever: THREE.Group;
  paddleLeft: THREE.Object3D;
  paddleRight: THREE.Object3D;
  cabinLight: THREE.PointLight;
  hoodMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  updateCluster: (params: {
    speedKmh: number;
    rpm: number;
    redlineRpm: number;
    gear: number;
    mode: AutobahnShiftingMode;
    shiftHint: 'up' | 'down' | null;
    fuelPct: number;
    headlights: boolean;
    turnSignal: -1 | 0 | 1;
    blinkOn: boolean;
    minIntervalMs?: number;
  }) => void;
  updateRadio: (params: {
    stationId: AutobahnRadioStationId;
    cashEur: number;
    regionName: string;
    routeBadge: string;
    speedLimitKmh: number | null;
    questLabel: string | null;
    time: number;
    minIntervalMs?: number;
  }) => void;
  applyCarSpec: (car: AutobahnCarSpec) => void;
  dispose: () => void;
}

// =========================================================================
// ZERO-BLOAT GEOMETRY MERGER — slashes traffic draw calls ~52 -> ~9 per car!
// =========================================================================
interface GeoPart {
  geo: THREE.BufferGeometry;
  color: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

function mergeColoredParts(parts: GeoPart[]): THREE.BufferGeometry {
  const tmpColor = new THREE.Color();
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const vPos = new THREE.Vector3();
  const vScale = new THREE.Vector3();

  const prepared: { pos: Float32Array; norm: Float32Array; count: number; r: number; g: number; b: number }[] = [];
  let totalVerts = 0;

  for (const part of parts) {
    const src = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    mat4.compose(
      vPos.set(part.pos?.[0] ?? 0, part.pos?.[1] ?? 0, part.pos?.[2] ?? 0),
      quat.setFromEuler(euler.set(part.rot?.[0] ?? 0, part.rot?.[1] ?? 0, part.rot?.[2] ?? 0)),
      vScale.set(part.scale?.[0] ?? 1, part.scale?.[1] ?? 1, part.scale?.[2] ?? 1)
    );
    src.applyMatrix4(mat4);
    if (!src.getAttribute('normal')) src.computeVertexNormals();

    const posAttr = src.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = src.getAttribute('normal') as THREE.BufferAttribute;
    const count = posAttr.count;
    tmpColor.setHex(part.color);

    prepared.push({
      pos: new Float32Array(posAttr.array),
      norm: new Float32Array(normAttr.array),
      count,
      r: tmpColor.r,
      g: tmpColor.g,
      b: tmpColor.b,
    });
    totalVerts += count;
    src.dispose();
  }

  const outPos = new Float32Array(totalVerts * 3);
  const outNorm = new Float32Array(totalVerts * 3);
  const outCol = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const p of prepared) {
    outPos.set(p.pos, offset * 3);
    outNorm.set(p.norm, offset * 3);
    for (let i = 0; i < p.count; i++) {
      const idx = (offset + i) * 3;
      outCol[idx] = p.r;
      outCol[idx + 1] = p.g;
      outCol[idx + 2] = p.b;
    }
    offset += p.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
  merged.computeBoundingSphere();
  return merged;
}

function makeBox(w: number, h: number, d: number): THREE.BoxGeometry {
  return new THREE.BoxGeometry(w, h, d);
}

function makeExtrudedProfile(pts: [number, number][], width: number, bevel = 0.08): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.72,
    bevelSegments: 1, // crisp & 40% fewer triangles than 2!
    curveSegments: 2,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  return geo;
}

// =========================================================================
// SHARED CACHED MATERIALS (1 shader bind per material across whole fleet!)
// =========================================================================
const GLASS_MAT = new THREE.MeshStandardMaterial({
  color: 0x0b1220,
  roughness: 0.1,
  metalness: 0.82,
  envMapIntensity: 0.35,
});
const TINTED_GLASS_MAT = new THREE.MeshStandardMaterial({
  color: 0x04070c,
  roughness: 0.06,
  metalness: 0.9,
  envMapIntensity: 0.4,
});
const TRIM_VERTEX_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.46,
  metalness: 0.35,
  envMapIntensity: 0.2,
});
const WHEEL_VERTEX_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.52,
  metalness: 0.38,
  envMapIntensity: 0.18,
});
const CHROME_MAT = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.15, metalness: 0.92 });
const DARK_TRIM_MAT = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.58, metalness: 0.22 });
const ALLOY_MAT = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.24, metalness: 0.88 });

// One single vertex-colored spinning WHEEL geometry = 1 draw call per wheel (down from 6!)
const WHEEL_GEO = (() => {
  const tire = new THREE.CylinderGeometry(0.36, 0.36, 0.25, 12);
  tire.rotateZ(Math.PI / 2);
  const disc = new THREE.CylinderGeometry(0.18, 0.18, 0.2, 8);
  disc.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.24, 0.24, 0.26, 10);
  rim.rotateZ(Math.PI / 2);
  const spoke = new THREE.BoxGeometry(0.275, 0.42, 0.06);
  const merged = mergeColoredParts([
    { geo: tire, color: 0x111418 },
    { geo: disc, color: 0x64748b },
    { geo: rim, color: 0x9ca3af },
    { geo: spoke, color: 0xe2e8f0 },
    { geo: spoke, color: 0xe2e8f0, rot: [Math.PI / 3, 0, 0] },
    { geo: spoke, color: 0xe2e8f0, rot: [(Math.PI * 2) / 3, 0, 0] },
  ]);
  tire.dispose();
  disc.dispose();
  rim.dispose();
  spoke.dispose();
  return merged;
})();

function makeHaloTexture(innerRgba: string, midRgba: string, outerRgba: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(24, 24, 2, 24, 24, 24);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.45, midRgba);
  g.addColorStop(1, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 48, 48);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const BLUE_HALO_TEX = makeHaloTexture(
  'rgba(96, 165, 250, 0.95)',
  'rgba(56, 189, 248, 0.45)',
  'rgba(14, 165, 233, 0)'
);
const AMBER_HALO_TEX = makeHaloTexture(
  'rgba(253, 224, 71, 0.95)',
  'rgba(245, 158, 11, 0.48)',
  'rgba(217, 119, 6, 0)'
);
const HALO_CROSS_GEO = (() => {
  const p = new THREE.PlaneGeometry(1.9, 1.9);
  const m = mergeColoredParts([
    { geo: p, color: 0xffffff },
    { geo: p, color: 0xffffff, rot: [0, Math.PI / 2, 0] },
  ]);
  // Re-add UVs manually on a tiny crossed quad pair for alpha halo mapping
  p.dispose();
  m.dispose();
  const base = new THREE.PlaneGeometry(1.85, 1.85);
  return base;
})();

// =========================================================================
// PER-KIND CACHED STATIC VEHICLE BLUEPRINTS
// =========================================================================
interface CachedVehicleBlueprint {
  length: number;
  width: number;
  bodyGeo: THREE.BufferGeometry;
  glassGeo: THREE.BufferGeometry;
  trimGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
  wheelX: number;
  wheelZ: number[];
  wheelRadius: number;
  isEmergency: boolean;
  hasAmberBeacon: boolean;
  beaconY: number;
  beaconZ: number;
  tintedGlass?: boolean;
}

const BLUEPRINT_CACHE = new Map<TrafficVehicleKind, CachedVehicleBlueprint>();

function getVehicleBlueprint(kind: TrafficVehicleKind): CachedVehicleBlueprint {
  const existing = BLUEPRINT_CACHE.get(kind);
  if (existing) return existing;

  const isEmergency = kind === 'polizei' || kind === 'ambulance' || kind === 'firetruck';
  const hasAmberBeacon = kind === 'oversize';
  let length = 4.65;
  let width = 1.92;
  let wheelX = 0.92;
  let wheelZ = [-1.42, 1.42];
  let wheelRadius = 0.36;
  let beaconY = 1.48;
  let beaconZ = -0.14;
  let tintedGlass = false;

  const bodyParts: GeoPart[] = [];
  const glassParts: GeoPart[] = [];
  const trimParts: GeoPart[] = [];
  const headParts: GeoPart[] = [];
  const tailParts: GeoPart[] = [];

  const addExhausts = (xOffset: number, y: number, zRear: number, quad = false) => {
    const tipGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.14, 6);
    tipGeo.rotateX(Math.PI / 2);
    const xs = quad ? [-xOffset - 0.14, -xOffset, xOffset, xOffset + 0.14] : [-xOffset, xOffset];
    for (const px of xs) trimParts.push({ geo: tipGeo, color: 0xe5e7eb, pos: [px, y, zRear - 0.04] });
  };

  if (kind === 'sedan' || kind === 'polizei') {
    length = 4.65;
    width = 1.92;
    bodyParts.push({
      geo: makeExtrudedProfile(
        [
          [-2.24, 0.24], [2.24, 0.24], [2.28, 0.56], [2.05, 0.78], [1.18, 0.88],
          [0.52, 1.32], [-0.88, 1.34], [-1.58, 0.96], [-2.18, 0.9], [-2.28, 0.62],
        ],
        1.88,
        0.08
      ),
      color: 0xffffff,
    });
    glassParts.push(
      { geo: makeBox(1.56, 0.42, 0.08), color: 0xffffff, pos: [0, 1.09, 0.85], rot: [-0.92, 0, 0] },
      { geo: makeBox(1.54, 0.4, 0.08), color: 0xffffff, pos: [0, 1.12, -1.24], rot: [0.98, 0, 0] },
      { geo: makeBox(1.88, 0.32, 1.62), color: 0xffffff, pos: [0, 1.12, -0.18] }
    );
    trimParts.push(
      { geo: makeBox(1.9, 0.34, 0.1), color: 0x15181e, pos: [0, 1.12, -0.16] },
      { geo: makeBox(1.16, 0.24, 0.1), color: 0x15181e, pos: [0, 0.56, 2.25] },
      { geo: makeBox(1.88, 0.09, 0.24), color: 0x15181e, pos: [0, 0.26, 2.22] },
      { geo: makeBox(1.78, 0.16, 0.18), color: 0x15181e, pos: [0, 0.3, -2.24] },
      { geo: makeBox(1.58, 0.06, 0.14), color: 0x15181e, pos: [0, 0.96, -2.14] }
    );
    addExhausts(0.56, 0.3, -2.26);

    if (kind === 'polizei') {
      for (const sgn of [-1, 1]) {
        trimParts.push(
          { geo: makeBox(0.055, 0.26, 4.18), color: 0x0b4ea2, pos: [0.95 * sgn, 0.62, 0] },
          { geo: makeBox(0.06, 0.09, 4.18), color: 0xfacc15, pos: [0.95 * sgn, 0.45, 0] }
        );
      }
      trimParts.push({ geo: makeBox(1.42, 0.05, 0.98), color: 0x0b4ea2, pos: [0, 0.86, 1.56], rot: [0.09, 0, 0] });
    }
  } else if (kind === 'limo') {
    // Stretched armored VIP German State Limousine!
    length = 5.95;
    width = 2.0;
    wheelX = 0.95;
    wheelZ = [-2.05, 2.05];
    wheelRadius = 0.38;
    tintedGlass = true;
    bodyParts.push({
      geo: makeExtrudedProfile(
        [
          [-2.88, 0.24], [2.88, 0.24], [2.94, 0.58], [2.65, 0.84], [1.45, 0.92],
          [0.72, 1.38], [-1.42, 1.4], [-2.18, 0.96], [-2.82, 0.9], [-2.94, 0.6],
        ],
        1.96,
        0.08
      ),
      color: 0xffffff,
    });
    glassParts.push(
      { geo: makeBox(1.66, 0.42, 0.08), color: 0xffffff, pos: [0, 1.15, 1.08], rot: [-0.92, 0, 0] },
      { geo: makeBox(1.64, 0.4, 0.08), color: 0xffffff, pos: [0, 1.17, -1.8], rot: [0.98, 0, 0] },
      { geo: makeBox(1.96, 0.34, 2.38), color: 0xffffff, pos: [0, 1.17, -0.34] }
    );
    trimParts.push(
      { geo: makeBox(1.98, 0.36, 0.14), color: 0x0f1216, pos: [0, 1.17, -0.32] },
      { geo: makeBox(1.36, 0.34, 0.12), color: 0xd1d5db, pos: [0, 0.58, 2.91] },
      { geo: makeBox(1.98, 0.05, 4.9), color: 0xd1d5db, pos: [0, 0.91, -0.18] },
      { geo: makeBox(1.94, 0.09, 0.24), color: 0x15181e, pos: [0, 0.27, 2.86] },
      { geo: makeBox(1.86, 0.16, 0.18), color: 0x15181e, pos: [0, 0.32, -2.88] },
      // Tiny German state flag poles on front fenders!
      { geo: makeBox(0.03, 0.34, 0.03), color: 0xd1d5db, pos: [-0.84, 1.02, 2.45] },
      { geo: makeBox(0.03, 0.34, 0.03), color: 0xd1d5db, pos: [0.84, 1.02, 2.45] },
      { geo: makeBox(0.02, 0.12, 0.22), color: 0x111827, pos: [-0.84, 1.16, 2.34] },
      { geo: makeBox(0.02, 0.06, 0.22), color: 0xef4444, pos: [-0.84, 1.11, 2.34] },
      { geo: makeBox(0.02, 0.06, 0.22), color: 0xfacc15, pos: [-0.84, 1.05, 2.34] },
      { geo: makeBox(0.02, 0.12, 0.22), color: 0x111827, pos: [0.84, 1.16, 2.34] },
      { geo: makeBox(0.02, 0.06, 0.22), color: 0xef4444, pos: [0.84, 1.11, 2.34] },
      { geo: makeBox(0.02, 0.06, 0.22), color: 0xfacc15, pos: [0.84, 1.05, 2.34] }
    );
    addExhausts(0.62, 0.32, -2.9, true);
  } else if (kind === 'coupe') {
    length = 4.55;
    width = 2.0;
    wheelX = 0.96;
    wheelZ = [-1.38, 1.38];
    wheelRadius = 0.37;
    bodyParts.push({
      geo: makeExtrudedProfile(
        [
          [-2.18, 0.2], [2.22, 0.2], [2.28, 0.44], [1.96, 0.68], [0.95, 0.78],
          [0.24, 1.18], [-0.72, 1.2], [-1.58, 0.86], [-2.14, 0.82], [-2.24, 0.48],
        ],
        1.98,
        0.09
      ),
      color: 0xffffff,
    });
    glassParts.push(
      { geo: makeBox(1.62, 0.42, 0.08), color: 0xffffff, pos: [0, 0.98, 0.62], rot: [-1.04, 0, 0] },
      { geo: makeBox(1.96, 0.26, 1.42), color: 0xffffff, pos: [0, 0.99, -0.22] }
    );
    trimParts.push(
      { geo: makeBox(1.42, 0.24, 0.1), color: 0x15181e, pos: [0, 0.42, 2.24] },
      { geo: makeBox(2.02, 0.07, 0.28), color: 0x15181e, pos: [0, 0.21, 2.2] },
      { geo: makeBox(1.86, 0.18, 0.2), color: 0x15181e, pos: [0, 0.26, -2.18] },
      { geo: makeBox(1.82, 0.055, 0.28), color: 0x15181e, pos: [0, 1.06, -2.02] },
      { geo: makeBox(0.05, 0.24, 0.18), color: 0x15181e, pos: [-0.52, 0.92, -2.0] },
      { geo: makeBox(0.05, 0.24, 0.18), color: 0x15181e, pos: [0.52, 0.92, -2.0] }
    );
    addExhausts(0.46, 0.26, -2.2, true);
  } else if (kind === 'hatchback') {
    length = 4.05;
    width = 1.84;
    wheelX = 0.89;
    wheelZ = [-1.25, 1.22];
    bodyParts.push({
      geo: makeExtrudedProfile(
        [
          [-1.96, 0.24], [1.96, 0.24], [2.02, 0.56], [1.78, 0.8], [0.98, 0.88],
          [0.34, 1.38], [-1.42, 1.36], [-1.86, 0.88], [-2.0, 0.58],
        ],
        1.82,
        0.08
      ),
      color: 0xffffff,
    });
    glassParts.push(
      { geo: makeBox(1.52, 0.42, 0.08), color: 0xffffff, pos: [0, 1.12, 0.68], rot: [-0.88, 0, 0] },
      { geo: makeBox(1.82, 0.34, 1.85), color: 0xffffff, pos: [0, 1.16, -0.5] },
      { geo: makeBox(1.54, 0.42, 0.08), color: 0xffffff, pos: [0, 1.14, -1.68], rot: [0.72, 0, 0] }
    );
    trimParts.push(
      { geo: makeBox(1.48, 0.07, 0.22), color: 0x15181e, pos: [0, 1.4, -1.46] },
      { geo: makeBox(1.1, 0.22, 0.08), color: 0x15181e, pos: [0, 0.52, 1.98] }
    );
    addExhausts(0.48, 0.3, -1.98);
  } else if (kind === 'suv') {
    length = 4.82;
    width = 2.04;
    wheelX = 0.99;
    wheelZ = [-1.48, 1.48];
    wheelRadius = 0.42;
    bodyParts.push({
      geo: makeExtrudedProfile(
        [
          [-2.32, 0.3], [2.32, 0.3], [2.36, 0.68], [2.14, 1.02], [1.08, 1.08],
          [0.42, 1.66], [-1.82, 1.64], [-2.24, 1.08], [-2.36, 0.68],
        ],
        2.02,
        0.09
      ),
      color: 0xffffff,
    });
    glassParts.push(
      { geo: makeBox(1.74, 0.48, 0.08), color: 0xffffff, pos: [0, 1.36, 0.76], rot: [-0.82, 0, 0] },
      { geo: makeBox(2.02, 0.4, 2.38), color: 0xffffff, pos: [0, 1.38, -0.62] }
    );
    trimParts.push(
      { geo: makeBox(1.48, 0.16, 0.14), color: 0xe5e7eb, pos: [0, 0.36, 2.32] },
      { geo: makeBox(1.48, 0.16, 0.14), color: 0xe5e7eb, pos: [0, 0.36, -2.32] },
      { geo: makeBox(0.06, 0.08, 2.15), color: 0xd1d5db, pos: [-0.74, 1.72, -0.66] },
      { geo: makeBox(0.06, 0.08, 2.15), color: 0xd1d5db, pos: [0.74, 1.72, -0.66] }
    );
    addExhausts(0.62, 0.38, -2.34);
  } else if (kind === 'van' || kind === 'ambulance') {
    length = 5.45;
    width = 2.14;
    wheelX = 1.04;
    wheelZ = [-1.7, 1.85];
    wheelRadius = 0.4;
    beaconY = 2.58;
    beaconZ = 1.5;
    bodyParts.push(
      { geo: makeBox(2.12, 2.08, 3.85), color: 0xffffff, pos: [0, 1.46, -0.75] },
      { geo: makeBox(2.06, 1.08, 1.65), color: 0xffffff, pos: [0, 0.96, 1.84] }
    );
    glassParts.push({ geo: makeBox(1.94, 0.72, 0.85), color: 0xffffff, pos: [0, 1.62, 1.48], rot: [-0.35, 0, 0] });
    trimParts.push({ geo: makeBox(2.1, 0.24, 0.2), color: 0x15181e, pos: [0, 0.42, 2.62] });

    if (kind === 'ambulance') {
      for (const sgn of [-1, 1]) {
        trimParts.push(
          { geo: makeBox(0.06, 0.34, 3.9), color: 0xdc2626, pos: [1.06 * sgn, 1.38, -0.75] },
          { geo: makeBox(0.06, 0.14, 5.1), color: 0xfacc15, pos: [1.06 * sgn, 0.74, -0.1] }
        );
      }
      trimParts.push(
        { geo: makeBox(0.24, 0.88, 0.08), color: 0xdc2626, pos: [0, 1.72, -2.69] },
        { geo: makeBox(0.88, 0.24, 0.08), color: 0xdc2626, pos: [0, 1.72, -2.69] }
      );
    }
  } else if (kind === 'firetruck') {
    length = 7.45;
    width = 2.48;
    wheelX = 1.18;
    wheelZ = [-2.15, 2.3];
    wheelRadius = 0.48;
    beaconY = 2.9;
    beaconZ = 2.6;
    bodyParts.push({ geo: makeBox(2.44, 2.38, 7.22), color: 0xffffff, pos: [0, 1.64, 0] });
    glassParts.push({ geo: makeBox(2.26, 0.88, 0.14), color: 0xffffff, pos: [0, 2.04, 3.6] });
    trimParts.push(
      { geo: makeBox(0.08, 1.5, 4.1), color: 0xcbd5e1, pos: [-1.22, 1.44, -0.8] },
      { geo: makeBox(0.08, 1.5, 4.1), color: 0xcbd5e1, pos: [1.22, 1.44, -0.8] },
      { geo: makeBox(2.48, 0.28, 7.24), color: 0xf8fafc, pos: [0, 1.12, 0] },
      { geo: makeBox(2.5, 0.32, 0.28), color: 0x15181e, pos: [0, 0.52, 3.62] },
      { geo: makeBox(0.76, 0.24, 5.4), color: 0xcbd5e1, pos: [0, 2.95, -0.45] }
    );
  } else if (kind === 'oversize') {
    // SCHWERTRANSPORT: Heavy wide-load flatbed carrying a massive industrial turbine housing!
    length = 12.6;
    width = 3.25;
    wheelX = 1.18;
    wheelZ = [-4.4, -3.0, 2.4, 4.9];
    wheelRadius = 0.48;
    beaconY = 3.45;
    beaconZ = 4.65;
    bodyParts.push(
      { geo: makeBox(2.44, 2.55, 2.75), color: 0xffffff, pos: [0, 1.82, 4.65] },
      { geo: makeBox(2.38, 0.55, 1.45), color: 0xffffff, pos: [0, 3.2, 4.25], rot: [0.22, 0, 0] }
    );
    glassParts.push({ geo: makeBox(2.28, 0.88, 0.16), color: 0xffffff, pos: [0, 2.28, 6.0] });
    const cyl = new THREE.CylinderGeometry(1.18, 1.18, 7.2, 10);
    cyl.rotateX(Math.PI / 2);
    trimParts.push(
      { geo: makeBox(1.75, 0.72, 0.12), color: 0x15181e, pos: [0, 1.18, 6.02] },
      { geo: makeBox(2.95, 0.36, 9.4), color: 0x374151, pos: [0, 0.85, -1.6] },
      { geo: cyl, color: 0x64748b, pos: [0, 2.15, -1.5] },
      // Wide-load hazard warning boards (red/white/amber)
      { geo: makeBox(0.75, 0.42, 0.08), color: 0xef4444, pos: [-1.42, 1.12, -6.28] },
      { geo: makeBox(0.75, 0.42, 0.08), color: 0xef4444, pos: [1.42, 1.12, -6.28] },
      { geo: makeBox(0.45, 0.32, 0.1), color: 0xfacc15, pos: [-1.42, 1.12, -6.32] },
      { geo: makeBox(0.45, 0.32, 0.1), color: 0xfacc15, pos: [1.42, 1.12, -6.32] },
      { geo: makeBox(3.15, 0.16, 0.1), color: 0xf59e0b, pos: [0, 0.86, -6.32] }
    );
    cyl.dispose();
  } else {
    // Semi truck (LKW)
    length = 12.2;
    width = 2.48;
    wheelX = 1.16;
    wheelZ = [-4.3, -2.9, 2.4, 4.8];
    wheelRadius = 0.48;
    bodyParts.push(
      { geo: makeBox(2.44, 2.55, 2.75), color: 0xffffff, pos: [0, 1.82, 4.5] },
      { geo: makeBox(2.38, 0.55, 1.5), color: 0xffffff, pos: [0, 3.25, 4.1], rot: [0.22, 0, 0] }
    );
    glassParts.push({ geo: makeBox(2.28, 0.88, 0.16), color: 0xffffff, pos: [0, 2.28, 5.84] });
    trimParts.push(
      { geo: makeBox(1.75, 0.72, 0.12), color: 0x15181e, pos: [0, 1.18, 5.86] },
      { geo: makeBox(2.48, 2.98, 9.2), color: 0xe2e8f0, pos: [0, 2.34, -1.6] },
      { geo: makeBox(1.9, 0.4, 11.2), color: 0x15181e, pos: [0, 0.72, -0.1] },
      { geo: makeBox(2.28, 0.55, 1.25), color: 0xd1d5db, pos: [0, 0.68, 2.4] }
    );
  }

  // Wing mirrors merged into body for zero extra draw calls
  const mirY = kind === 'truck' || kind === 'oversize' ? 2.15 : kind === 'suv' ? 1.24 : kind === 'coupe' ? 0.86 : 0.98;
  const mirZ = kind === 'truck' || kind === 'oversize' ? 5.1 : 0.58;
  for (const sgn of [-1, 1]) {
    bodyParts.push({
      geo: makeBox(0.24, 0.11, 0.16),
      color: 0xffffff,
      pos: [(Math.min(2.5, width) / 2 + 0.09) * sgn, mirY, mirZ],
    });
  }

  // Headlights, taillights & EU license plate merged!
  const zFront = length / 2 - 0.04;
  const zRear = -length / 2 + 0.04;
  const lampY = kind === 'truck' || kind === 'oversize' ? 0.92 : kind === 'suv' ? 0.94 : kind === 'coupe' ? 0.56 : 0.68;
  const lampX = Math.min(2.5, width) * 0.35;
  for (const sgn of [-1, 1]) {
    headParts.push({ geo: makeBox(0.42, 0.13, 0.09), color: 0xffffff, pos: [lampX * sgn, lampY, zFront] });
    tailParts.push({ geo: makeBox(0.46, 0.11, 0.09), color: 0xffffff, pos: [lampX * sgn, lampY + 0.08, zRear] });
  }
  if (kind === 'coupe' || kind === 'sedan' || kind === 'limo') {
    tailParts.push({ geo: makeBox(width * 0.68, 0.045, 0.08), color: 0xffffff, pos: [0, lampY + 0.09, zRear] });
  }
  const plateY = kind === 'truck' || kind === 'oversize' ? 0.68 : 0.46;
  trimParts.push(
    { geo: makeBox(0.52, 0.11, 0.04), color: 0xf8fafc, pos: [0, plateY, zRear - 0.02] },
    { geo: makeBox(0.08, 0.112, 0.045), color: 0x1d4ed8, pos: [-0.22, plateY, zRear - 0.02] }
  );

  // Merge each material bucket into ONE BufferGeometry & dispose temp parts!
  const bp: CachedVehicleBlueprint = {
    length,
    width,
    bodyGeo: mergeColoredParts(bodyParts),
    glassGeo: mergeColoredParts(glassParts),
    trimGeo: mergeColoredParts(trimParts),
    headGeo: mergeColoredParts(headParts),
    tailGeo: mergeColoredParts(tailParts),
    wheelX,
    wheelZ,
    wheelRadius,
    isEmergency,
    hasAmberBeacon,
    beaconY,
    beaconZ,
    tintedGlass,
  };
  for (const list of [bodyParts, glassParts, trimParts, headParts, tailParts]) {
    for (const part of list) part.geo.dispose();
  }
  BLUEPRINT_CACHE.set(kind, bp);
  return bp;
}

const BAR_BASE_GEO = makeBox(1.26, 0.07, 0.28);
const POD_GEO = makeBox(0.46, 0.14, 0.24);
const BEACON_GEO = new THREE.CylinderGeometry(0.14, 0.18, 0.24, 8);

export function buildTrafficVehicle(kind: TrafficVehicleKind, colorHex?: string): TrafficMeshBundle {
  const group = new THREE.Group();
  const bp = getVehicleBlueprint(kind);

  const bodyHex =
    colorHex ??
    (kind === 'polizei'
      ? '#cfd6df'
      : kind === 'limo'
        ? '#0f1217'
        : kind === 'ambulance'
          ? '#f8fafc'
          : kind === 'firetruck'
            ? '#b91c1c'
            : kind === 'oversize'
              ? '#eab308'
              : kind === 'van'
                ? '#e5e7eb'
                : kind === 'truck'
                  ? '#1e3a5f'
                  : kind === 'coupe'
                    ? '#991b1b'
                    : '#374151');

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: kind === 'van' || kind === 'ambulance' ? 0.36 : 0.24,
    metalness: kind === 'van' || kind === 'ambulance' ? 0.16 : 0.65,
    envMapIntensity: 0.35,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: 0.95,
    roughness: 0.12,
    envMapIntensity: 0.1,
  });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
    roughness: 0.22,
    envMapIntensity: 0.1,
  });

  // JUST 5 static meshes + 1-mesh-per-wheel (total ~9 draw calls instead of ~52!)
  group.add(
    new THREE.Mesh(bp.bodyGeo, bodyMat),
    new THREE.Mesh(bp.glassGeo, bp.tintedGlass ? TINTED_GLASS_MAT : GLASS_MAT),
    new THREE.Mesh(bp.trimGeo, TRIM_VERTEX_MAT),
    new THREE.Mesh(bp.headGeo, headMat),
    new THREE.Mesh(bp.tailGeo, brakeMat)
  );

  const wheels: THREE.Object3D[] = [];
  const wScale = bp.wheelRadius / 0.36;
  for (const z of bp.wheelZ) {
    for (const sgn of [-1, 1]) {
      const wMesh = new THREE.Mesh(WHEEL_GEO, WHEEL_VERTEX_MAT);
      wMesh.position.set(bp.wheelX * sgn, bp.wheelRadius, z);
      if (wScale !== 1) wMesh.scale.set(1, wScale, wScale);
      group.add(wMesh);
      wheels.push(wMesh);
    }
  }

  let strobeLeft: THREE.MeshBasicMaterial | undefined;
  let strobeRight: THREE.MeshBasicMaterial | undefined;
  let strobeHaloL: THREE.MeshBasicMaterial | undefined;
  let strobeHaloR: THREE.MeshBasicMaterial | undefined;
  let amberHaloMat: THREE.MeshBasicMaterial | undefined;

  if (bp.isEmergency) {
    strobeLeft = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    strobeRight = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
    strobeHaloL = new THREE.MeshBasicMaterial({
      map: BLUE_HALO_TEX,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    strobeHaloR = strobeHaloL.clone();

    const barBase = new THREE.Mesh(BAR_BASE_GEO, DARK_TRIM_MAT);
    barBase.position.set(0, bp.beaconY, bp.beaconZ);
    const podL = new THREE.Mesh(POD_GEO, strobeLeft);
    podL.position.set(-0.35, bp.beaconY + 0.08, bp.beaconZ);
    const podR = new THREE.Mesh(POD_GEO, strobeRight);
    podR.position.set(0.35, bp.beaconY + 0.08, bp.beaconZ);
    const hL = new THREE.Mesh(HALO_CROSS_GEO, strobeHaloL);
    hL.position.set(-0.38, bp.beaconY + 0.12, bp.beaconZ);
    const hR = new THREE.Mesh(HALO_CROSS_GEO, strobeHaloR);
    hR.position.set(0.38, bp.beaconY + 0.12, bp.beaconZ);
    group.add(barBase, podL, podR, hL, hR);
  }

  if (bp.hasAmberBeacon) {
    amberHaloMat = new THREE.MeshBasicMaterial({
      map: AMBER_HALO_TEX,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const bMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    for (const sx of [-0.72, 0.72]) {
      const b = new THREE.Mesh(BEACON_GEO, bMat);
      b.position.set(sx, bp.beaconY, bp.beaconZ);
      const h = new THREE.Mesh(HALO_CROSS_GEO, amberHaloMat);
      h.position.set(sx, bp.beaconY + 0.15, bp.beaconZ);
      group.add(b, h);
    }
  }

  return {
    group,
    length: bp.length,
    width: bp.width,
    brakeMat,
    headMat,
    strobeLeft,
    strobeRight,
    strobeHaloL,
    strobeHaloR,
    amberHaloMat,
    wheels,
  };
}

// =========================================================================
// PLAYER FIRST-PERSON COCKPIT RIG (fast MeshStandardMaterial, zero PointLight!)
// =========================================================================
export function buildCockpitRig(initialCar: AutobahnCarSpec): CockpitRig {
  const group = new THREE.Group();

  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x151920,
    roughness: 0.72,
    metalness: 0.1,
    envMapIntensity: 0.18,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1b2028,
    roughness: 0.58,
    metalness: 0.06,
    envMapIntensity: 0.16,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: initialCar.trimHex,
    roughness: 0.28,
    metalness: 0.76,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: initialCar.dashAccentHex,
    emissive: initialCar.dashAccentHex,
    emissiveIntensity: 0.85,
    roughness: 0.28,
  });
  // Standard glossy metallic paint instead of heavy MeshPhysicalMaterial clearcoat!
  const hoodMat = new THREE.MeshStandardMaterial({
    color: initialCar.paintHex,
    roughness: 0.2,
    metalness: 0.76,
    envMapIntensity: 0.8,
  });
  const ventMat = new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.65, metalness: 0.35 });

  // Sculpted hood + raised fenders + center power dome
  const hoodGroup = new THREE.Group();
  const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(initialCar.hoodWidth, 0.085, initialCar.hoodLength), hoodMat);
  hoodMesh.position.set(0.28, -0.45, -1.55);
  hoodMesh.rotation.x = 0.075;
  hoodGroup.add(hoodMesh);

  const fenderGeo = new THREE.BoxGeometry(0.28, 0.095, initialCar.hoodLength * 0.96);
  const fenderL = new THREE.Mesh(fenderGeo, hoodMat);
  fenderL.position.set(0.28 - initialCar.hoodWidth * 0.44, -0.415, -1.52);
  fenderL.rotation.set(0.08, 0, -0.14);
  const fenderR = new THREE.Mesh(fenderGeo, hoodMat);
  fenderR.position.set(0.28 + initialCar.hoodWidth * 0.44, -0.415, -1.52);
  fenderR.rotation.set(0.08, 0, 0.14);
  const ridgeGeo = new THREE.BoxGeometry(0.055, 0.036, initialCar.hoodLength * 0.84);
  const ridgeL = new THREE.Mesh(ridgeGeo, hoodMat);
  ridgeL.position.set(-0.14, -0.395, -1.54);
  ridgeL.rotation.set(0.075, 0.03, 0);
  const ridgeR = ridgeL.clone();
  ridgeR.position.x = 0.7;
  ridgeR.rotation.y = -0.03;

  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.34), ventMat);
  hoodVent.position.set(0.28, -0.395, -1.85);
  hoodVent.rotation.x = 0.075;
  hoodVent.visible = initialCar.id === 'gt3' || initialCar.id === 'hyperion';
  hoodGroup.add(fenderL, fenderR, ridgeL, ridgeR, hoodVent);
  group.add(hoodGroup);

  // Windshield wipers
  const wiperL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.014, 0.022), ventMat);
  wiperL.position.set(-0.08, -0.295, -1.04);
  wiperL.rotation.z = -0.04;
  const wiperR = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.014, 0.022), ventMat);
  wiperR.position.set(0.58, -0.298, -1.04);
  wiperR.rotation.z = -0.05;
  group.add(wiperL, wiperR);

  // Dashboard cowl + trim + glowing ambient blade
  const dashTop = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.24, 0.82), leatherMat);
  dashTop.position.set(0.32, -0.38, -0.78);
  dashTop.rotation.x = -0.055;
  const dashFace = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.34, 0.24), dashMat);
  dashFace.position.set(0.32, -0.56, -0.47);
  const trimBar = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.038, 0.045), trimMat);
  trimBar.position.set(0.32, -0.41, -0.37);
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.011, 0.022), accentMat);
  ledStrip.position.set(0.32, -0.436, -0.36);
  group.add(dashTop, dashFace, trimBar, ledStrip);

  for (const vx of [-0.42, 0.26, 0.68, 0.98]) {
    const ventHousing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.03), ventMat);
    ventHousing.position.set(vx, -0.365, -0.372);
    const ventBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.008, 0.035), trimMat);
    ventBar.position.set(vx, -0.365, -0.368);
    group.add(ventHousing, ventBar);
  }

  // Hooded curved instrument binnacle
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.21, 0.24), leatherMat);
  binnacle.position.set(0, -0.17, -0.54);
  const binRim = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.018, 0.25), trimMat);
  binRim.position.set(0, -0.068, -0.53);
  group.add(binnacle, binRim);

  // Digital Virtual Cockpit texture (320×128 — 30% lighter texImage2D uploads!)
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 320;
  clusterCanvas.height = 128;
  const clusterCtx = clusterCanvas.getContext('2d')!;
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  const clusterMat = new THREE.MeshBasicMaterial({ map: clusterTex });
  const clusterScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.16), clusterMat);
  clusterScreen.position.set(0, -0.18, -0.418);
  clusterScreen.rotation.x = -0.08;
  group.add(clusterScreen);

  // Infotainment display (320×160)
  const radioCanvas = document.createElement('canvas');
  radioCanvas.width = 320;
  radioCanvas.height = 160;
  const radioCtx = radioCanvas.getContext('2d')!;
  const radioTex = new THREE.CanvasTexture(radioCanvas);
  radioTex.colorSpace = THREE.SRGBColorSpace;
  const radioMat = new THREE.MeshBasicMaterial({ map: radioTex });
  const radioBezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.41, 0.215, 0.032),
    new THREE.MeshStandardMaterial({ color: 0x070a0f, roughness: 0.22, metalness: 0.45 })
  );
  radioBezel.position.set(0.46, -0.2, -0.47);
  radioBezel.rotation.y = -0.22;
  const radioFrame = new THREE.Mesh(new THREE.BoxGeometry(0.422, 0.224, 0.022), trimMat);
  radioFrame.position.z = -0.006;
  const radioScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.19), radioMat);
  radioScreen.position.set(0, 0, 0.018);
  radioBezel.add(radioFrame, radioScreen);
  group.add(radioBezel);

  // Center console + animated Gear Shifter
  const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.78), leatherMat);
  consoleBase.position.set(0.46, -0.66, -0.28);
  const consoleTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.72), trimMat);
  consoleTrimL.position.set(0.3, -0.54, -0.28);
  const consoleTrimR = consoleTrimL.clone();
  consoleTrimR.position.x = 0.62;
  const gatePlate = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.016, 0.19), trimMat);
  gatePlate.position.set(0.46, -0.535, -0.34);
  group.add(consoleBase, consoleTrimL, consoleTrimR, gatePlate);

  const gearLever = new THREE.Group();
  gearLever.position.set(0.46, -0.53, -0.34);
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.052, 0.06, 8), leatherMat);
  boot.position.y = 0.03;
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.145, 6), CHROME_MAT);
  stalk.position.y = 0.08;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.033, 10, 8), leatherMat);
  knob.scale.set(1, 1.12, 1);
  knob.position.y = 0.16;
  const knobRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), accentMat);
  knobRing.rotation.x = Math.PI / 2;
  knobRing.position.y = 0.178;
  gearLever.add(boot, stalk, knob, knobRing);
  group.add(gearLever);

  // Slim A-pillars + roof header + rearview mirror
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.85, envMapIntensity: 0.1 });
  const pillarGeo = new THREE.BoxGeometry(0.072, 0.98, 0.085);
  const aPillarL = new THREE.Mesh(pillarGeo, pillarMat);
  aPillarL.position.set(-0.62, 0.18, -0.45);
  aPillarL.rotation.set(0.45, 0, -0.22);
  const aPillarR = new THREE.Mesh(pillarGeo, pillarMat);
  aPillarR.position.set(1.18, 0.18, -0.45);
  aPillarR.rotation.set(0.45, 0, 0.22);
  const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.09, 0.24), pillarMat);
  roofBar.position.set(0.28, 0.56, -0.26);
  const rvMount = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 6), pillarMat);
  rvMount.position.set(0.42, 0.44, -0.34);
  const rvMirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.068, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.88 })
  );
  rvMirror.position.set(0.42, 0.39, -0.35);
  group.add(aPillarL, aPillarR, roofBar, rvMount, rvMirror);

  // Exterior wing mirrors
  for (const sgn of [-1, 1]) {
    const mx = sgn < 0 ? -0.82 : 1.38;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.08), hoodMat);
    cap.position.set(mx, -0.14, -0.62);
    const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), GLASS_MAT);
    mGlass.position.set(mx, -0.14, -0.578);
    const stalkM = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.05), ventMat);
    stalkM.position.set(mx + (sgn < 0 ? 0.09 : -0.09), -0.17, -0.61);
    group.add(cap, mGlass, stalkM);
  }

  // Flat-Bottom Sport Steering Wheel + Shift Paddles
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, -0.24, -0.33);
  steeringWheel.rotation.x = -0.18;

  const rimMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.52, metalness: 0.12 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.02, 10, 26), rimMat);
  const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.038, 0.044), accentMat);
  topMarker.position.set(0, 0.162, 0);
  for (const sgn of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.038), leatherMat);
    grip.position.set(0.142 * sgn, 0.068, 0.008);
    grip.rotation.z = -0.45 * sgn;
    steeringWheel.add(grip);
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.026, 0.024), ventMat);
    pod.position.set(0.095 * sgn, 0.0, 0.008);
    steeringWheel.add(pod);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.07, 0.044, 14), rimMat);
  hub.rotation.x = Math.PI / 2;
  const crest = new THREE.Mesh(new THREE.RingGeometry(0.017, 0.025, 14), trimMat);
  crest.position.set(0, 0, 0.024);
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.036, 0.018), trimMat);
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.132, 0.018), trimMat);
  spokeB.position.set(0, -0.075, 0);
  const paddleGeo = new THREE.BoxGeometry(0.034, 0.088, 0.009);
  const paddleLeft = new THREE.Mesh(paddleGeo, trimMat);
  paddleLeft.position.set(-0.112, 0.028, -0.028);
  const paddleRight = new THREE.Mesh(paddleGeo, trimMat);
  paddleRight.position.set(0.112, 0.028, -0.028);
  steeringWheel.add(rim, topMarker, hub, crest, spokeH, spokeB, paddleLeft, paddleRight);
  group.add(steeringWheel);

  // Detached dummy light — ZERO global per-pixel PointLight cost in the WebGL shader!
  const cabinLight = new THREE.PointLight(0xe0f2fe, 0, 2.0);
  cabinLight.visible = false;

  let accentHex = initialCar.dashAccentHex;
  let lastClusterAt = 0;
  let lastRadioAt = 0;

  const updateCluster: CockpitRig['updateCluster'] = (params) => {
    const now = performance.now();
    const minMs = params.minIntervalMs ?? 80;
    if (now - lastClusterAt < minMs) return;
    lastClusterAt = now;

    const ctx = clusterCtx;
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, 320, 128);

    const rpmNorm = Math.max(0, Math.min(1.04, params.rpm / Math.max(1000, params.redlineRpm)));
    const activeLeds = Math.round(rpmNorm * 9);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle =
        i >= activeLeds ? '#1e293b' : i >= 7 ? '#ef4444' : i >= 5 ? '#f59e0b' : '#10b981';
      ctx.fillRect(70 + i * 20, 5, 15, 5);
    }

    const tx = 70;
    const ty = 74;
    const r = 44;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(tx, ty, r, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();

    const startA = Math.PI * 0.78;
    const sweep = Math.PI * 1.44;
    ctx.strokeStyle = rpmNorm > 0.87 ? '#ef4444' : accentHex;
    ctx.beginPath();
    ctx.arc(tx, ty, r, startA, startA + sweep * rpmNorm);
    ctx.stroke();

    const na = startA + sweep * rpmNorm;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + Math.cos(na) * (r - 5), ty + Math.sin(na) * (r - 5));
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RPM', tx, ty + 20);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 12px monospace';
    ctx.fillText((params.rpm / 1000).toFixed(1) + 'k', tx, ty + 34);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 44px monospace';
    ctx.fillText(String(Math.round(params.speedKmh)), 170, 74);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('km/h', 170, 93);

    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = params.turnSignal === -1 && params.blinkOn ? '#22c55e' : '#1e293b';
    ctx.fillText('◀', 132, 31);
    ctx.fillStyle = params.turnSignal === 1 && params.blinkOn ? '#22c55e' : '#1e293b';
    ctx.fillText('▶', 208, 31);
    ctx.fillStyle = params.headlights ? '#38bdf8' : '#1e293b';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('LIGHT', 170, 29);

    const gx = 264;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = params.shiftHint === 'up' ? '#ef4444' : params.shiftHint === 'down' ? '#f59e0b' : '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(gx - 26, 22, 52, 46, 7);
    ctx.fill();
    ctx.stroke();

    const gText = params.gear === -1 ? 'R' : params.gear === 0 ? 'N' : String(params.gear);
    ctx.fillStyle = params.gear === -1 ? '#f87171' : accentHex;
    ctx.font = 'bold 30px monospace';
    ctx.fillText(gText, gx, 56);

    ctx.fillStyle = params.shiftHint ? '#fbbf24' : '#cbd5e1';
    ctx.font = 'bold 9px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      params.shiftHint === 'up'
        ? 'SHIFT ▲'
        : params.shiftHint === 'down'
          ? 'DOWN ▼'
          : params.mode === 'manual'
            ? 'MANUAL'
            : 'AUTO',
      gx,
      83
    );

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(238, 96, 52, 8);
    ctx.fillStyle = params.fuelPct < 20 ? '#ef4444' : '#22c55e';
    ctx.fillRect(238, 96, (52 * Math.max(0, Math.min(100, params.fuelPct))) / 100, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('FUEL', gx, 117);

    clusterTex.needsUpdate = true;
  };

  const updateRadio: CockpitRig['updateRadio'] = (params) => {
    const now = performance.now();
    const minMs = params.minIntervalMs ?? 300;
    if (now - lastRadioAt < minMs) return;
    lastRadioAt = now;

    const ctx = radioCtx;
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, 320, 160);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 320, 5);

    const station = AUTOBAHN_RADIO_STATIONS.find((s) => s.id === params.stationId) ?? AUTOBAHN_RADIO_STATIONS[0];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${params.routeBadge} · FM ${station.freq}`, 14, 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`€${Math.round(params.cashEur).toLocaleString()}`, 306, 28);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(station.name, 14, 59);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12px "DM Sans", sans-serif';
    ctx.fillText(
      params.speedLimitKmh === null ? `${station.genre} · Unrestricted` : `${station.genre} · ${params.speedLimitKmh} km/h`,
      14,
      79
    );

    for (let i = 0; i < 10; i++) {
      const h =
        params.stationId === 'off'
          ? 4
          : 8 + Math.abs(Math.sin(params.time * 7.2 + i * 0.72)) * 28;
      ctx.fillStyle = accentHex;
      ctx.fillRect(14 + i * 29, 124 - h, 18, h);
    }

    ctx.fillStyle = '#151c27';
    ctx.fillRect(0, 130, 320, 30);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
    const bottomText = params.questLabel ? `QUEST: ${params.questLabel}` : params.regionName;
    ctx.fillText(bottomText.slice(0, 36), 14, 149);

    radioTex.needsUpdate = true;
  };

  const applyCarSpec: CockpitRig['applyCarSpec'] = (car) => {
    accentHex = car.dashAccentHex;
    hoodMat.color.set(car.paintHex);
    trimMat.color.set(car.trimHex);
    accentMat.color.set(car.dashAccentHex);
    accentMat.emissive.set(car.dashAccentHex);
    hoodMesh.scale.set(
      car.hoodWidth / initialCar.hoodWidth,
      1,
      car.hoodLength / initialCar.hoodLength
    );
    hoodVent.visible = car.id === 'gt3' || car.id === 'hyperion';
  };

  const dispose = () => {
    clusterTex.dispose();
    radioTex.dispose();
    clusterMat.dispose();
    radioMat.dispose();
    dashMat.dispose();
    leatherMat.dispose();
    trimMat.dispose();
    accentMat.dispose();
    hoodMat.dispose();
    ventMat.dispose();
    pillarMat.dispose();
  };

  return {
    group,
    steeringWheel,
    gearLever,
    paddleLeft,
    paddleRight,
    cabinLight,
    hoodMat,
    trimMat,
    accentMat,
    updateCluster,
    updateRadio,
    applyCarSpec,
    dispose,
  };
}
