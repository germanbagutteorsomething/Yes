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

function makeAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base dark German motorway asphalt
  ctx.fillStyle = '#2e3237';
  ctx.fillRect(0, 0, w, h);

  // Fine asphalt grain
  const rand = seededRandom(88421);
  for (let i = 0; i < 24000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = 38 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Slight tire wear tracks on lanes
  const pxPerM = w / (ROAD_HALF_WIDTH * 2);
  const toPx = (m: number) => (m + ROAD_HALF_WIDTH) * pxPerM;

  for (const laneCenter of [...ONCOMING_LANE_X, ...FORWARD_LANE_X]) {
    const cx = toPx(laneCenter);
    const grad = ctx.createLinearGradient(cx - 50, 0, cx + 50, 0);
    grad.addColorStop(0, 'rgba(18,20,22,0)');
    grad.addColorStop(0.28, 'rgba(18,20,22,0.34)');
    grad.addColorStop(0.5, 'rgba(18,20,22,0.06)');
    grad.addColorStop(0.72, 'rgba(18,20,22,0.34)');
    grad.addColorStop(1, 'rgba(18,20,22,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 55, 0, 110, h);
  }

  // Subtle hard-shoulder darker rumble tint
  ctx.fillStyle = 'rgba(20,22,26,0.45)';
  ctx.fillRect(0, 0, toPx(-12.3), h);
  ctx.fillRect(toPx(12.3), 0, w - toPx(12.3), h);

  // Median paved strip under barrier
  ctx.fillStyle = '#52575e';
  ctx.fillRect(toPx(-1.2), 0, (2.4) * pxPerM, h);

  // Solid crisp white outer shoulder lines (Standstreifen)
  ctx.fillStyle = '#e5e7eb';
  const drawSolid = (m: number, widthM: number) => {
    const lw = widthM * pxPerM;
    ctx.fillRect(toPx(m) - lw / 2, 0, lw, h);
  };
  drawSolid(-12.3, 0.24);
  drawSolid(-1.22, 0.22);
  drawSolid(1.22, 0.22);
  drawSolid(12.3, 0.24);

  // Dashed lane dividers (German Autobahn Leitlinie)
  const drawDashed = (m: number, widthM: number) => {
    const lw = widthM * pxPerM;
    const x = toPx(m) - lw / 2;
    for (let y = 32; y < h; y += 256) {
      ctx.fillRect(x, y, lw, 128);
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
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3f5f32';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRandom(55123);
  for (let i = 0; i < 6500; i++) {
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
  tex.repeat.set(90, 90);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeGantrySignTexture(
  route: string,
  dest1: string,
  dest2: string,
  badge: string,
  unrestricted: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Classic German Autobahn blue
  ctx.fillStyle = '#0c4ea2';
  ctx.fillRect(0, 0, w, h);

  // Outer white border
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Route number pill (A8)
  ctx.fillStyle = '#0c4ea2';
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(42, 36, 130, 68, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(route, 107, 72);

  // Destination lines
  ctx.textAlign = 'left';
  ctx.font = 'bold 54px Inter, Arial, sans-serif';
  ctx.fillText(dest1, 206, 78);
  ctx.font = '600 38px Inter, Arial, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(dest2, 206, 148);

  // Lane arrows at bottom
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

  // Right badge: either unrestricted German circle or speed limit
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
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeFachwerkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm cream plaster
  ctx.fillStyle = '#ede3cf';
  ctx.fillRect(0, 0, size, size);

  // Dark oak timber beams
  ctx.strokeStyle = '#3b2416';
  ctx.lineWidth = 14;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  // Diagonal braces
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size / 2, 0);
  ctx.moveTo(size, size / 2);
  ctx.lineTo(size / 2, 0);
  ctx.moveTo(0, size);
  ctx.lineTo(size / 2, size / 2);
  ctx.moveTo(size, size);
  ctx.lineTo(size / 2, size / 2);
  ctx.stroke();

  // Warm cottage windows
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
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeTankstelleSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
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
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildAutobahnWorld(maxAnisotropy: number): AutobahnWorldData {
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

  // Smooth large Germany-inspired closed loop (~4,400m perimeter)
  const controlPoints = [
    new THREE.Vector3(0, 0, -680), // A8 straight start
    new THREE.Vector3(460, 0, -660),
    new THREE.Vector3(760, 6, -420), // Heading into Schwarzwald
    new THREE.Vector3(820, 18, 0),
    new THREE.Vector3(640, 22, 420), // Forest hill crest
    new THREE.Vector3(240, 6, 650), // Descending to Fachwerkstadt
    new THREE.Vector3(-220, 0, 680), // Village & Tankstelle flat
    new THREE.Vector3(-640, 4, 480),
    new THREE.Vector3(-820, 18, 60), // Alpenpass elevated viaduct
    new THREE.Vector3(-760, 16, -380),
    new THREE.Vector3(-460, 2, -640), // Returning to A8 München
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
  const totalLength = curve.getLength();

  const regionAtS = (s: number): AutobahnRegionId => {
    const t = (((s % totalLength) + totalLength) % totalLength) / totalLength;
    if (t < 0.25) return 'a8-munich';
    if (t < 0.5) return 'schwarzwald';
    if (t < 0.75) return 'fachwerkstadt';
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

  // --- Vast Bavarian meadow ground ---
  const grassTex = trackTex(makeGrassTexture(maxAnisotropy));
  const groundGeo = trackGeo(new THREE.PlaneGeometry(5200, 5200));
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
  ground.receiveShadow = true;
  group.add(ground);

  // --- Road ribbon geometry + earthen embankment skirts + median jersey barrier ---
  const segments = 560;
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

  const skirtOuterW = 36;
  const medH = 0.88;
  const medHalf = 0.42;

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const s = frac * totalLength;
    sampleFrame(s, frame);

    const p = frame.pos;
    const r = frame.right;
    const vCoord = s / 22;

    // Road deck left/right
    const lx = p.x - r.x * ROAD_HALF_WIDTH;
    const ly = p.y;
    const lz = p.z - r.z * ROAD_HALF_WIDTH;
    const rx = p.x + r.x * ROAD_HALF_WIDTH;
    const ry = p.y;
    const rz = p.z + r.z * ROAD_HALF_WIDTH;

    roadPos.push(lx, ly, lz, rx, ry, rz);
    roadUv.push(0, vCoord, 1, vCoord);

    // Embankment skirts (4 verts per row: farLeft, nearLeft, nearRight, farRight)
    const groundY = -2.3;
    skirtPos.push(
      p.x - r.x * skirtOuterW, groundY, p.z - r.z * skirtOuterW,
      p.x - r.x * (ROAD_HALF_WIDTH - 0.1), p.y - 0.08, p.z - r.z * (ROAD_HALF_WIDTH - 0.1),
      p.x + r.x * (ROAD_HALF_WIDTH - 0.1), p.y - 0.08, p.z + r.z * (ROAD_HALF_WIDTH - 0.1),
      p.x + r.x * skirtOuterW, groundY, p.z + r.z * skirtOuterW
    );

    // Center jersey concrete barrier (3 verts profile: leftBase, top, rightBase)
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
      // Normal = cross(right, tangent) = +up
      roadIdx.push(a, b, c, b, d, c);

      const s0 = i * 4;
      const s1 = s0 + 4;
      // Left bank
      skirtIdx.push(s0, s0 + 1, s1, s0 + 1, s1 + 1, s1);
      // Under road bed
      skirtIdx.push(s0 + 1, s0 + 2, s1 + 1, s0 + 2, s1 + 2, s1 + 1);
      // Right bank
      skirtIdx.push(s0 + 2, s0 + 3, s1 + 2, s0 + 3, s1 + 3, s1 + 2);

      const m0 = i * 4;
      const m1 = m0 + 4;
      // Left face, top face, right face of median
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

  const asphaltTex = trackTex(makeAsphaltTexture(maxAnisotropy));
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.84,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const skirtGeo = trackGeo(new THREE.BufferGeometry());
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeo.setIndex(skirtIdx);
  skirtGeo.computeVertexNormals();
  const skirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x476138,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);

  const medGeo = trackGeo(new THREE.BufferGeometry());
  medGeo.setAttribute('position', new THREE.Float32BufferAttribute(medPos, 3));
  medGeo.setIndex(medIdx);
  medGeo.computeVertexNormals();
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const medMesh = new THREE.Mesh(medGeo, concreteMat);
  medMesh.castShadow = true;
  medMesh.receiveShadow = true;
  group.add(medMesh);

  // --- Shared Instanced Assets: Guardrail Posts (Leitpfosten), Streetlamps, Pines, Broadleaf Trees ---
  const dummy = new THREE.Object3D();

  // Reflector posts (Leitpfosten) every 35m both sides
  const postStep = 35;
  const postCount = Math.floor(totalLength / postStep) * 2;
  const postGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.92, 0.08));
  const postMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
  const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
  posts.frustumCulled = false;

  const capGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.18, 0.1));
  const capMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.5,
      roughness: 0.3,
    })
  );
  const caps = new THREE.InstancedMesh(capGeo, capMat, postCount);
  caps.frustumCulled = false;

  let pIdx = 0;
  for (let s = 0; s < totalLength - 1; s += postStep) {
    sampleFrame(s, frame);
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

  // Outer guardrail steel beams (segmented instanced bars)
  const railStep = 14;
  const railCount = Math.floor(totalLength / railStep) * 2;
  const railGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.34, railStep + 0.4));
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa1a9b5, roughness: 0.45, metalness: 0.65 })
  );
  const rails = new THREE.InstancedMesh(railGeo, railMat, railCount);
  rails.frustumCulled = false;
  let rIdx = 0;
  for (let s = 0; s < totalLength - 1; s += railStep) {
    sampleFrame(s + railStep * 0.5, frame);
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    for (const side of [-1, 1]) {
      if (rIdx >= railCount) break;
      dummy.position.set(
        frame.pos.x + frame.right.x * (ROAD_HALF_WIDTH + 0.85) * side,
        frame.pos.y + 0.62,
        frame.pos.z + frame.right.z * (ROAD_HALF_WIDTH + 0.85) * side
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

  // --- Streetlamps along median & village ---
  const streetLampMats: THREE.MeshStandardMaterial[] = [];
  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    })
  );
  streetLampMats.push(lampBulbMat);

  const lampStep = 55;
  const maxLamps = Math.floor(totalLength / lampStep);
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 9.2, 6));
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.6, roughness: 0.45 }));
  const armGeo = trackGeo(new THREE.BoxGeometry(3.8, 0.16, 0.18));
  const headGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.14, 0.34));

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, maxLamps);
  const arms = new THREE.InstancedMesh(armGeo, poleMat, maxLamps);
  const heads = new THREE.InstancedMesh(headGeo, lampBulbMat, maxLamps * 2);
  poles.frustumCulled = false;
  arms.frustumCulled = false;
  heads.frustumCulled = false;

  let lIdx = 0;
  let hIdx = 0;
  for (let s = 20; s < totalLength - 20; s += lampStep) {
    sampleFrame(s, frame);
    if (frame.regionId === 'schwarzwald') continue; // keep Black Forest authentically dark/wild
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

  // --- Forests: Black Forest Pines & Broadleaf Trees (InstancedMesh) ---
  const rand = seededRandom(1949);
  const pineTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 6, 6));
  const pineLeafGeo = trackGeo(new THREE.ConeGeometry(3.4, 13.5, 7));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.95 }));
  const pineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3f27, roughness: 0.92 }));
  const pineLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f5a30, roughness: 0.92 }));

  const treeCapacity = 680;
  const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, trunkMat, treeCapacity);
  const pineConesA = new THREE.InstancedMesh(pineLeafGeo, pineMat, treeCapacity);
  const pineConesB = new THREE.InstancedMesh(pineLeafGeo, pineLightMat, treeCapacity);
  pineTrunks.frustumCulled = false;
  pineConesA.frustumCulled = false;
  pineConesB.frustumCulled = false;

  const gasStationS = totalLength * 0.62;
  let tIdx = 0;
  let bIdx = 0;
  for (let i = 0; i < 650 && tIdx < treeCapacity; i++) {
    const s = rand() * totalLength;
    sampleFrame(s, frame);
    const side = rand() > 0.5 ? 1 : -1;
    const isForest = frame.regionId === 'schwarzwald';
    const isVillage = frame.regionId === 'fachwerkstadt';
    const minDist = isVillage && side > 0 && Math.abs(s - gasStationS) < 110 ? 52 : isForest ? 19 : 25;
    const dist = minDist + rand() * (isForest ? 95 : 140);

    const tx = frame.pos.x + frame.right.x * dist * side;
    const tz = frame.pos.z + frame.right.z * dist * side;
    const groundY = Math.max(-2.2, frame.pos.y * 0.2 - 1.8);
    const scale = 0.78 + rand() * 0.88;

    dummy.position.set(tx, groundY + 2.8 * scale, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(tIdx, dummy.matrix);

    dummy.position.set(tx, groundY + 10.6 * scale, tz);
    dummy.updateMatrix();
    if (bIdx < treeCapacity && rand() > 0.48) {
      pineConesB.setMatrixAt(bIdx++, dummy.matrix);
    } else {
      pineConesA.setMatrixAt(tIdx, dummy.matrix);
    }
    tIdx++;
  }
  pineTrunks.count = tIdx;
  pineConesA.count = tIdx;
  pineConesB.count = bIdx;
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineConesA.instanceMatrix.needsUpdate = true;
  pineConesB.instanceMatrix.needsUpdate = true;
  group.add(pineTrunks, pineConesA, pineConesB);

  // --- Overhead Autobahn Blue Gantry Signs ---
  const addGantry = (
    s: number,
    route: string,
    dest1: string,
    dest2: string,
    badge: string,
    unrestricted: boolean,
    isSpeedTrap = false
  ): THREE.Mesh | null => {
    sampleFrame(s, frame);
    const gantry = new THREE.Group();
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    gantry.position.copy(frame.pos);
    gantry.rotation.y = yaw;

    const legMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 }));
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 8.8, 8));
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-ROAD_HALF_WIDTH - 1.2, 4.4, 0);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(ROAD_HALF_WIDTH + 1.2, 4.4, 0);

    const beamGeo = trackGeo(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 3.2, 0.75, 0.65));
    const beam = new THREE.Mesh(beamGeo, legMat);
    beam.position.set(0, 8.4, 0);

    const signTex = trackTex(makeGantrySignTexture(route, dest1, dest2, badge, unrestricted, maxAnisotropy));
    const signGeo = trackGeo(new THREE.PlaneGeometry(12.2, 3.05));
    const signMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: 0x0c4ea2,
        emissiveMap: signTex,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      })
    );
    // In gantry local space (+Z = forward, -Z = back), local -X is the right-hand forward carriageway.
    const signFace = new THREE.Mesh(signGeo, signMat);
    signFace.position.set(-6.4, 8.35, -0.38);
    signFace.rotation.y = Math.PI;

    const signBack = new THREE.Mesh(signGeo, signMat);
    signBack.position.set(6.4, 8.35, 0.38);

    gantry.add(leftLeg, rightLeg, beam, signFace, signBack);

    let flashMesh: THREE.Mesh | null = null;
    if (isSpeedTrap) {
      const boxGeo = trackGeo(new THREE.BoxGeometry(0.7, 0.55, 0.5));
      const boxMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 }));
      const radarBox = new THREE.Mesh(boxGeo, boxMat);
      radarBox.position.set(-6.8, 7.6, -0.55);
      const flashGeo = trackGeo(new THREE.SphereGeometry(0.28, 12, 10));
      const flashMat = trackMat(
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.15 })
      );
      flashMesh = new THREE.Mesh(flashGeo, flashMat);
      flashMesh.position.set(-6.8, 7.6, -0.85);
      gantry.add(radarBox, flashMesh);
    }

    group.add(gantry);
    return flashMesh;
  };

  addGantry(totalLength * 0.04, 'A8', 'München · Salzburg', 'Freie Fahrt', '', true);
  addGantry(totalLength * 0.26, 'B500', 'Schwarzwald Pass', 'Kurvenreiche Strecke', '120', false);
  addGantry(totalLength * 0.52, 'A8', 'Fachwerkstadt', 'Tankstelle 400m', '100', false);
  addGantry(totalLength * 0.77, 'A8', 'Alpenpass Panorama', 'Viadukt · Freie Fahrt', '', true);

  // Speed Traps (Blitzer)
  const speedTraps: SpeedTrapDef[] = [];
  const trapSpecs = [
    { frac: 0.18, limitKmh: 160 },
    { frac: 0.42, limitKmh: 140 },
    { frac: 0.69, limitKmh: 130 },
    { frac: 0.91, limitKmh: 180 },
  ];
  for (const spec of trapSpecs) {
    const ts = totalLength * spec.frac;
    const flash = addGantry(ts, 'BLITZ', `Radar ${spec.limitKmh} km/h`, 'High-Speed Bonus', String(spec.limitKmh), false, true);
    sampleFrame(ts, frame);
    if (flash) {
      speedTraps.push({
        s: ts,
        limitKmh: spec.limitKmh,
        pos: frame.pos.clone(),
        flashMesh: flash,
      });
    }
  }

  // --- Fachwerkstadt Half-Timbered Village + Church Spire ---
  const fachwerkTex = trackTex(makeFachwerkTexture(maxAnisotropy));
  const houseWindowMats: THREE.MeshStandardMaterial[] = [];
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

  const villageStart = totalLength * 0.51;
  const villageEnd = totalLength * 0.72;
  for (let s = villageStart; s < villageEnd; s += 38) {
    sampleFrame(s, frame);
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    for (const side of [-1, 1]) {
      if (side > 0 && Math.abs(s - gasStationS) < 88) continue; // reserve Tankstelle bay
      const dist = 29 + (s % 19);
      const hGroup = new THREE.Group();
      hGroup.position.set(
        frame.pos.x + frame.right.x * dist * side,
        frame.pos.y - 0.5,
        frame.pos.z + frame.right.z * dist * side
      );
      hGroup.rotation.y = yaw + (rand() - 0.5) * 0.16;
      const sc = 0.85 + rand() * 0.5;
      hGroup.scale.set(sc, sc, sc);

      const walls = new THREE.Mesh(houseGeo, houseWallMat);
      walls.position.y = 4.25;
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.y = 10.6;
      hGroup.add(walls, roof);
      group.add(hGroup);
    }
  }

  // Iconic Bavarian Church Spire (Zwiebelturm-inspired tall steeple)
  sampleFrame(totalLength * 0.58, frame);
  const church = new THREE.Group();
  church.position.set(
    frame.pos.x - frame.right.x * 58,
    frame.pos.y - 1,
    frame.pos.z - frame.right.z * 58
  );
  const towerMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10, 32, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf1ece1, roughness: 0.9 }))
  );
  towerMesh.position.y = 16;
  const spireMesh = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(6.4, 22, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 }))
  );
  spireMesh.position.y = 43;
  church.add(towerMesh, spireMesh);
  group.add(church);

  // --- Tankstelle (Fuel Station) beside Fachwerkstadt right shoulder ---
  sampleFrame(gasStationS, frame);
  const station = new THREE.Group();
  const sYaw = Math.atan2(frame.tangent.x, frame.tangent.z);
  station.position.set(
    frame.pos.x + frame.right.x * (ROAD_HALF_WIDTH + 9.5),
    frame.pos.y,
    frame.pos.z + frame.right.z * (ROAD_HALF_WIDTH + 9.5)
  );
  station.rotation.y = sYaw;

  const apron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(16, 0.25, 42)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85 }))
  );
  apron.position.y = 0.05;
  const canopy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.5, 1.1, 24)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }))
  );
  canopy.position.y = 5.4;
  const signTex = trackTex(makeTankstelleSignTexture(maxAnisotropy));
  const fasciaMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0xdc2626,
      emissiveMap: signTex,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    })
  );
  const fasciaLeft = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(16, 1.5)), fasciaMat);
  fasciaLeft.position.set(-6.3, 5.45, 0);
  fasciaLeft.rotation.y = -Math.PI / 2;
  const fasciaFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(12.5, 1.5)), fasciaMat);
  fasciaFront.position.set(0, 5.45, -12.06);
  fasciaFront.rotation.y = Math.PI;
  station.add(apron, canopy, fasciaLeft, fasciaFront);

  const stPoleGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 5.2, 8));
  const stPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.6, roughness: 0.35 }));
  for (const px of [-3.5, 3.5]) {
    for (const pz of [-8, 8]) {
      const p = new THREE.Mesh(stPoleGeo, stPoleMat);
      p.position.set(px, 2.6, pz);
      station.add(p);
    }
  }
  // Glowing fuel pumps
  const pumpMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.3,
      roughness: 0.4,
    })
  );
  const pumpGeo = trackGeo(new THREE.BoxGeometry(0.9, 1.9, 1.3));
  for (const pz of [-5, 5]) {
    const pump = new THREE.Mesh(pumpGeo, pumpMat);
    pump.position.set(0, 1.0, pz);
    station.add(pump);
  }
  group.add(station);

  // --- Alpenpass Stone Viaduct Piers ---
  const pierGeo = trackGeo(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 1.95, 22, 4.5));
  const pierMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.94 }));
  for (let s = totalLength * 0.76; s < totalLength * 0.93; s += 46) {
    sampleFrame(s, frame);
    if (frame.pos.y < 3.5) continue;
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    const pier = new THREE.Mesh(pierGeo, pierMat);
    pier.position.set(frame.pos.x, frame.pos.y - 11.2, frame.pos.z);
    pier.rotation.y = yaw;
    group.add(pier);
  }

  // --- Spinning German Wind Turbines (Alpenpass & Ridge) ---
  const turbineRotors: THREE.Object3D[] = [];
  const turbMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.1 }));
  const mastGeo = trackGeo(new THREE.CylinderGeometry(1.1, 2.2, 68, 10));
  const hubGeo = trackGeo(new THREE.SphereGeometry(2.1, 10, 8));
  const bladeGeo = trackGeo(new THREE.BoxGeometry(1.5, 28, 0.45));

  for (let i = 0; i < 8; i++) {
    const s = totalLength * (0.78 + i * 0.025);
    sampleFrame(s, frame);
    const side = i % 2 === 0 ? 1 : -1;
    const turb = new THREE.Group();
    turb.position.set(
      frame.pos.x + frame.right.x * (95 + (i % 3) * 35) * side,
      Math.max(-2, frame.pos.y * 0.25),
      frame.pos.z + frame.right.z * (95 + (i % 3) * 35) * side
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

  // --- Snow-Capped Bavarian Alps Horizon Ring ---
  const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x52606d, roughness: 0.96 }));
  const snowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.85 }));
  const mtnCount = 34;
  for (let i = 0; i < mtnCount; i++) {
    const angle = (i / mtnCount) * Math.PI * 2;
    const dist = 1280 + (i % 4) * 145;
    const h = 190 + rand() * 210;
    const rad = 180 + rand() * 140;

    const peak = new THREE.Group();
    peak.position.set(Math.cos(angle) * dist, -12, Math.sin(angle) * dist);
    peak.rotation.y = rand() * Math.PI;

    const base = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad, h, 7)), rockMat);
    base.position.y = h / 2;
    const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad * 0.42, h * 0.43, 7)), snowMat);
    cap.position.y = h * 0.79;
    peak.add(base, cap);
    group.add(peak);
  }

  // Subtle Munich skyline towers in distance inside loop north
  const towerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.35 }));
  for (let i = 0; i < 12; i++) {
    const th = 35 + rand() * 75;
    const tw = 16 + rand() * 14;
    const bldg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tw, th, tw)), towerMat);
    bldg.position.set(-180 + i * 32, th / 2 - 2, -320 + (rand() - 0.5) * 90);
    group.add(bldg);
  }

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
