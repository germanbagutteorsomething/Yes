import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  DriftCarClassId,
  DriftCurbStyle,
  DriftLiverySpec,
  DriftTrackDef,
  DriftTrackPoint,
} from '../types/drift';
import { projectOntoTrack } from '../data/driftTracks';

export interface DriftCarRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  canopyMesh: THREE.Mesh;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  steeringWheelPivot: THREE.Group | null;
  shiftLightMats: THREE.MeshStandardMaterial[];
  brakeMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  headlightBeams: THREE.Mesh[];
  flames: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

export interface DriftWorldRig {
  disposables: Array<{ dispose: () => void }>;
  signalMats: THREE.MeshStandardMaterial[];
  turbines: THREE.Group[];
  sampleTerrainHeight: (x: number, z: number) => number;
  nitroCellMeshes: Array<{
    group: THREE.Group;
    core: THREE.Mesh;
    x: number;
    z: number;
    cooldown: number;
  }>;
  apexZonePoints: Array<{
    x: number;
    y: number;
    z: number;
    tCenter: number;
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
  }>;
  boostPadPoints: Array<{
    x: number;
    y: number;
    z: number;
    mat: THREE.MeshStandardMaterial;
  }>;
}

const _dummy = new THREE.Object3D();
const _tint = new THREE.Color();

function mergeNormalizedParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((g) => {
    const clean = g.index ? g.toNonIndexed() : g.clone();
    if (!clean.attributes.normal) clean.computeVertexNormals();
    // Strip UV if any part lacks it so mergeGeometries never fails attribute matching
    if (clean.attributes.uv) clean.deleteAttribute('uv');
    return clean;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  return merged ?? parts[0].clone();
}

export function createRoadAsphaltTexture(
  accentHex: string,
  maxAniso: number,
  wetRoad = false
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = wetRoad ? '#12161D' : '#1B2027';
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = (wetRoad ? 14 : 22) + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Realistic tar repair seams
  ctx.strokeStyle = 'rgba(8, 10, 15, 0.55)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const y0 = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(40 + Math.random() * 140, y0);
    ctx.quadraticCurveTo(
      256,
      y0 + (Math.random() - 0.5) * 40,
      340 + Math.random() * 120,
      y0 + (Math.random() - 0.5) * 30
    );
    ctx.stroke();
  }

  // Rubbered-in racing grooves (and damp puddles if wet)
  ctx.fillStyle = wetRoad ? 'rgba(6, 10, 18, 0.45)' : 'rgba(10, 14, 22, 0.34)';
  ctx.fillRect(104, 0, 106, 512);
  ctx.fillRect(302, 0, 106, 512);

  if (wetRoad) {
    for (let i = 0; i < 14; i++) {
      const px = 70 + Math.random() * 370;
      const py = Math.random() * 512;
      const rx = 18 + Math.random() * 28;
      const ry = 35 + Math.random() * 55;
      const g = ctx.createRadialGradient(px, py, 2, px, py, ry);
      g.addColorStop(0, 'rgba(148, 163, 184, 0.14)');
      g.addColorStop(1, 'rgba(148, 163, 184, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Softened FIA outer track boundary lines
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(12, 0, 10, 512);
  ctx.fillRect(490, 0, 10, 512);

  // Subtle shoulder accent pinstripe
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.38;
  ctx.fillRect(28, 0, 3, 512);
  ctx.fillRect(481, 0, 3, 512);
  ctx.globalAlpha = 1;

  // Center lane dashes
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.6;
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(253, y, 6, 30);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 46);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCurbTexture(
  maxAniso: number,
  style: DriftCurbStyle = 'red-white'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const [colA, colB] =
    style === 'green-white'
      ? ['#059669', '#D8E0EA']
      : style === 'blue-white'
        ? ['#0284C7', '#D8E0EA']
        : style === 'yellow-black'
          ? ['#FACC15', '#18181B']
          : ['#DC2626', '#D8E0EA'];

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? colA : colB;
    ctx.fillRect(0, y, 64, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 70);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createTerrainTexture(track: DriftTrackDef, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 512, 512);

  // Micro surface detail modulated by per-vertex biome terrain colors
  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const sz = 2 + Math.random() * 5;
    const shade = track.biome === 'arctic' ? 225 + Math.floor(Math.random() * 30) : 205 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, y, sz, sz);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createSkyTexture(topHex: string, horizonHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.46, topHex);
  grad.addColorStop(0.84, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckeredBannerTexture(
  title: string,
  accentHex: string,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 512, 128);

  const sq = 16;
  for (let x = 0; x < 512; x += sq) {
    for (let y = 0; y < 28; y += sq) {
      ctx.fillStyle = (x / sq + y / sq) % 2 === 0 ? '#D8E0EA' : '#0F172A';
      ctx.fillRect(x, y, sq, sq);
      ctx.fillRect(x, y + 100, sq, sq);
    }
  }

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), 256, 65);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createStartGridLineTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);

  const sq = 32;
  for (let x = 0; x < 512; x += sq) {
    for (let y = 0; y < 128; y += sq) {
      ctx.fillStyle = (x / sq + y / sq) % 2 === 0 ? '#CBD5E1' : '#0F172A';
      ctx.fillRect(x, y, sq, sq);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createChevronSignTexture(accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const ox of [44, 114, 184]) {
    ctx.beginPath();
    ctx.moveTo(ox - 18, 28);
    ctx.lineTo(ox + 18, 64);
    ctx.lineTo(ox - 18, 100);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBuildingFacadeTexture(accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0B1120';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 14; y < 502; y += 18) {
    for (let x = 12; x < 244; x += 20) {
      const lit = Math.random();
      if (lit > 0.4) {
        ctx.fillStyle = lit > 0.88 ? accentHex : lit > 0.65 ? '#FDE68A' : '#93C5FD';
      } else {
        ctx.fillStyle = '#1E293B';
      }
      ctx.fillRect(x, y, 13, 10);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCockpitDashTexture(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#050912';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 92, 54, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();

  ctx.fillStyle = '#10B981';
  ctx.fillRect(18, 24, 52, 10);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(186, 24, 52, 10);
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GT3 TELEMETRY', 128, 108);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 128, 18, 64, 128, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a smooth, contoured Coke-bottle sidepod & wheel-arch haunch loft
 * along one flank (side = -1 or +1) with real curved wheel-well arches and zero flat box edges.
 */
function createSculptedFlankLoftGeometry(side: -1 | 1): THREE.BufferGeometry {
  const zStations = [
    2.42, 2.26, 2.04, 1.84, 1.62, 1.42, 1.2, 0.96, 0.72, 0.42, 0.1, -0.25, -0.62,
    -0.96, -1.2, -1.42, -1.64, -1.86, -2.06, -2.26, -2.42,
  ];
  const innerX = side * 0.7;

  const evalStation = (z: number) => {
    const frontBump = Math.exp(-Math.pow((z - 1.42) / 0.5, 2));
    const rearBump = Math.exp(-Math.pow((z + 1.42) / 0.56, 2));
    const waistDip = Math.exp(-Math.pow((z - 0.1) / 0.72, 2));
    const noseTaper = z > 1.8 ? Math.max(0, (z - 1.8) / 0.62) : 0;
    const tailTaper = z < -1.8 ? Math.max(0, (-1.8 - z) / 0.62) : 0;

    const outerW =
      0.99 +
      frontBump * 0.17 +
      rearBump * 0.21 -
      waistDip * 0.08 -
      noseTaper * 0.17 -
      tailTaper * 0.09;
    const topY =
      0.77 +
      rearBump * 0.19 -
      noseTaper * 0.24 -
      waistDip * 0.04 +
      frontBump * 0.04;

    // Arch cutout over front (1.42) & rear (-1.42) wheel hubs so wheels nest cleanly inside!
    const fArch = Math.max(0, 1 - Math.pow((z - 1.42) / 0.48, 2));
    const rArch = Math.max(0, 1 - Math.pow((z + 1.42) / 0.49, 2));
    const botY = 0.24 + Math.max(fArch, rArch) * 0.42 + noseTaper * 0.06 + tailTaper * 0.09;

    return { outerX: side * outerW, topY, botY };
  };

  // Cross-section profile points from inner-bottom -> outer sill -> curved flank -> shoulder -> inner-top
  const profCount = 7;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < zStations.length; s++) {
    const z = zStations[s];
    const { outerX, topY, botY } = evalStation(z);
    const midY = (botY + topY) * 0.5;
    const h = Math.max(0.12, topY - botY);
    const flareX = outerX + side * 0.045;
    const shoulderX = innerX + (outerX - innerX) * 0.72;

    const ring: [number, number][] = [
      [innerX, botY + 0.02],
      [innerX + (outerX - innerX) * 0.85, botY],
      [flareX, botY + h * 0.18],
      [flareX, midY + h * 0.06],
      [outerX, topY - h * 0.14],
      [shoulderX, topY + 0.025],
      [innerX, topY + 0.02],
    ];

    for (const [px, py] of ring) {
      positions.push(px, py, z);
    }

    if (s < zStations.length - 1) {
      const a0 = s * profCount;
      const b0 = (s + 1) * profCount;
      for (let p = 0; p < profCount - 1; p++) {
        if (side > 0) {
          indices.push(a0 + p, a0 + p + 1, b0 + p);
          indices.push(a0 + p + 1, b0 + p + 1, b0 + p);
        } else {
          indices.push(a0 + p, b0 + p, a0 + p + 1);
          indices.push(a0 + p + 1, b0 + p, b0 + p + 1);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Remade Sleek GT3 Supercar Rig:
 * - Curved Bezier central monocoque with hollowed 1st-person cockpit tub
 * - Lofted Coke-bottle sidepods & wheel-arch haunches (zero box bricks!)
 * - Curved cambered airfoil rear wing, teardrop canopy & mirrors, C-shaped LED blades
 * - Lathe-turned curved tires + deep-dish concave 5-Y-spoke rims
 * - Tubular curved roll cage & D-shaped GT3 steering wheel in 1st-person cockpit
 */
export function buildDriftCarRig(
  livery: DriftLiverySpec,
  isGhost = false,
  includeCockpit = false,
  carClass: DriftCarClassId = 'gt3'
): DriftCarRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  if (carClass === 'rally') {
    bodyPivot.position.y = 0.09;
  } else if (carClass === 'hyper') {
    bodyPivot.position.y = -0.035;
  } else if (carClass === 'drift') {
    bodyPivot.position.y = -0.02;
  }
  root.add(bodyPivot);
  const disposables: Array<{ dispose: () => void }> = [];

  const paintMat = isGhost
    ? new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.72,
        transparent: true,
        opacity: 0.34,
        roughness: 0.25,
        metalness: 0.4,
      })
    : new THREE.MeshPhysicalMaterial({
        color: livery.bodyHex,
        metalness: 0.78,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      });

  const carbonMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: livery.trimHex,
        metalness: 0.38,
        roughness: 0.48,
      });

  const alcantaraMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: 0x111318,
        metalness: 0.08,
        roughness: 0.92,
      });

  const accentMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: livery.accentHex,
        metalness: 0.52,
        roughness: 0.22,
      });

  const glassMat = isGhost
    ? paintMat
    : new THREE.MeshPhysicalMaterial({
        color: 0x09111f,
        metalness: 0.85,
        roughness: 0.06,
        clearcoat: 1.0,
        transparent: true,
        opacity: includeCockpit ? 0.24 : 0.42,
        depthWrite: false,
      });

  const alloyMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.94,
        roughness: 0.14,
      });

  const caliperMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: 0xef4444,
        metalness: 0.48,
        roughness: 0.26,
      });

  const tireMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.88,
        metalness: 0.06,
      });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.32,
    roughness: 0.28,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: isGhost ? 0.35 : 0.9,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });

  disposables.push(
    paintMat,
    carbonMat,
    alcantaraMat,
    accentMat,
    glassMat,
    alloyMat,
    caliperMat,
    tireMat,
    brakeMat,
    headMat
  );

  // 1. Grounded Contact Shadow
  if (!isGhost) {
    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 5.5), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.03, 0);
    root.add(contactShadow);
    disposables.push(shadowTex, shadowMat);
  }

  // 2. Smooth Curved Bezier Central Monocoque + Hollowed Cockpit Tub (Z+ forward)
  const monoShape = new THREE.Shape();
  monoShape.moveTo(-2.36, 0.26);
  monoShape.lineTo(2.15, 0.24);
  monoShape.quadraticCurveTo(2.49, 0.27, 2.47, 0.44);
  monoShape.quadraticCurveTo(2.38, 0.62, 1.78, 0.69);
  monoShape.quadraticCurveTo(1.22, 0.77, 0.68, 0.83);
  monoShape.lineTo(0.61, 0.4); // Firewall drop into hollow cockpit tub
  monoShape.lineTo(-0.88, 0.4); // Flat cockpit floor
  monoShape.quadraticCurveTo(-0.98, 0.68, -1.08, 0.9); // Rear bulkhead
  monoShape.quadraticCurveTo(-1.55, 0.96, -2.18, 0.88);
  monoShape.quadraticCurveTo(-2.46, 0.82, -2.44, 0.46);
  monoShape.closePath();

  const monoGeo = new THREE.ExtrudeGeometry(monoShape, {
    steps: 1,
    depth: 1.48,
    curveSegments: 18,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.07,
    bevelSegments: 4,
  });
  monoGeo.translate(0, 0, -0.74);
  monoGeo.rotateY(-Math.PI / 2);

  const chassisMesh = new THREE.Mesh(monoGeo, paintMat);
  chassisMesh.castShadow = !isGhost;
  chassisMesh.receiveShadow = !isGhost;
  bodyPivot.add(chassisMesh);

  // 3. Sculpted Coke-Bottle Lofted Flanks & Curved Wheel-Arch Haunches
  for (const side of [-1, 1] as const) {
    const flankGeo = createSculptedFlankLoftGeometry(side);
    const flankMesh = new THREE.Mesh(flankGeo, paintMat);
    flankMesh.castShadow = !isGhost;
    flankMesh.receiveShadow = !isGhost;
    bodyPivot.add(flankMesh);
    disposables.push(flankGeo);
  }

  // 4. Swept Teardrop Canopy + Curved Carbon Roof Skin + Aero Roof Scoop & Dorsal Fin
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.66, 0.9);
  canopyShape.quadraticCurveTo(-0.98, 1.24, -0.5, 1.28);
  canopyShape.quadraticCurveTo(-0.1, 1.31, 0.25, 1.25);
  canopyShape.quadraticCurveTo(0.62, 1.05, 0.88, 0.81);
  canopyShape.lineTo(-1.66, 0.9);
  canopyShape.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    steps: 1,
    depth: 1.38,
    curveSegments: 20,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.03,
    bevelSegments: 4,
  });
  canopyGeo.translate(0, 0, -0.69);
  canopyGeo.rotateY(-Math.PI / 2);
  const canopyMesh = new THREE.Mesh(canopyGeo, glassMat);
  canopyMesh.position.set(0, 0.01, 0);
  canopyMesh.renderOrder = 2;
  bodyPivot.add(canopyMesh);

  const roofProfile = new THREE.Shape();
  roofProfile.moveTo(-0.82, 1.22);
  roofProfile.quadraticCurveTo(-0.28, 1.34, 0.26, 1.24);
  roofProfile.lineTo(0.24, 1.19);
  roofProfile.quadraticCurveTo(-0.28, 1.28, -0.8, 1.17);
  roofProfile.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofProfile, {
    depth: 1.22,
    curveSegments: 16,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  roofGeo.translate(0, 0, -0.61);
  roofGeo.rotateY(-Math.PI / 2);
  const roofCap = new THREE.Mesh(roofGeo, carbonMat);
  roofCap.position.y = 0.02;
  bodyPivot.add(roofCap);

  // Teardrop Roof Intake Scoop (Lathe + tapered shell)
  const scoopGeo = new THREE.SphereGeometry(0.18, 14, 10);
  scoopGeo.scale(1.0, 0.48, 2.2);
  const roofScoop = new THREE.Mesh(scoopGeo, carbonMat);
  roofScoop.position.set(0, 1.33, -0.34);
  bodyPivot.add(roofScoop);

  // Swept Dorsal Shark Fin
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.56, 1.27);
  finShape.quadraticCurveTo(-0.95, 1.32, -1.24, 1.16);
  finShape.lineTo(-1.12, 1.02);
  finShape.lineTo(-0.56, 1.2);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.026,
    curveSegments: 10,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  finGeo.translate(0, 0, -0.013);
  finGeo.rotateY(-Math.PI / 2);
  bodyPivot.add(new THREE.Mesh(finGeo, accentMat));

  // 5. Curved Tubular A-Pillars & Swept Teardrop Side Mirrors
  for (const sx of [-0.74, 0.74]) {
    const aCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.83, 0.85),
      new THREE.Vector3(sx * 0.96, 1.06, 0.56),
      new THREE.Vector3(sx * 0.9, 1.25, 0.22),
    ]);
    const aPillar = new THREE.Mesh(new THREE.TubeGeometry(aCurve, 12, 0.02, 8, false), carbonMat);
    bodyPivot.add(aPillar);

    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 1.18, 0.84, 0.62),
      new THREE.Vector3(sx * 1.4, 0.94, 0.58),
    ]);
    bodyPivot.add(new THREE.Mesh(new THREE.TubeGeometry(stalkCurve, 8, 0.022, 6, false), carbonMat));

    const mirrorPodGeo = new THREE.SphereGeometry(0.1, 14, 10);
    mirrorPodGeo.scale(1.18, 0.62, 1.48);
    const mirrorPod = new THREE.Mesh(mirrorPodGeo, paintMat);
    mirrorPod.position.set(sx * 1.44, 0.96, 0.57);
    mirrorPod.rotation.y = sx < 0 ? 0.16 : -0.16;
    bodyPivot.add(mirrorPod);
  }

  // 6. Sculpted Racing Stripes & Flush Hood Extraction Louvers
  for (const sx of [-0.18, 0.18]) {
    const stripeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.52, 2.38),
      new THREE.Vector3(sx, 0.72, 1.75),
      new THREE.Vector3(sx, 0.83, 0.95),
    ]);
    const stripeGeo = new THREE.TubeGeometry(stripeCurve, 14, 0.068, 6, false);
    stripeGeo.scale(1, 0.18, 1);
    bodyPivot.add(new THREE.Mesh(stripeGeo, accentMat));
  }

  const hoodVentShape = new THREE.Shape();
  hoodVentShape.moveTo(-0.36, -0.22);
  hoodVentShape.quadraticCurveTo(0, -0.28, 0.36, -0.22);
  hoodVentShape.lineTo(0.28, 0.24);
  hoodVentShape.quadraticCurveTo(0, 0.2, -0.28, 0.24);
  hoodVentShape.closePath();
  const hoodVentGeo = new THREE.ExtrudeGeometry(hoodVentShape, {
    depth: 0.02,
    curveSegments: 10,
    bevelEnabled: false,
  });
  hoodVentGeo.rotateX(Math.PI / 2 - 0.14);
  const hoodVent = new THREE.Mesh(hoodVentGeo, alcantaraMat);
  hoodVent.position.set(0, 0.76, 1.48);
  bodyPivot.add(hoodVent);

  // 7. Curved Front Carbon Splitter, Diveplane Canards & Sculpted Side Skirts
  const splitterShape = new THREE.Shape();
  splitterShape.moveTo(-1.14, -0.24);
  splitterShape.lineTo(1.14, -0.24);
  splitterShape.quadraticCurveTo(1.16, 0.16, 0.82, 0.32);
  splitterShape.quadraticCurveTo(0, 0.44, -0.82, 0.32);
  splitterShape.quadraticCurveTo(-1.16, 0.16, -1.14, -0.24);
  splitterShape.closePath();
  const splitterGeo = new THREE.ExtrudeGeometry(splitterShape, {
    depth: 0.045,
    curveSegments: 16,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  splitterGeo.rotateX(Math.PI / 2);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.24, 2.18);
  bodyPivot.add(splitter);

  const grilleGeo = new THREE.CylinderGeometry(0.12, 0.12, 1.24, 12);
  grilleGeo.rotateZ(Math.PI / 2);
  grilleGeo.scale(1, 0.9, 0.55);
  const grille = new THREE.Mesh(grilleGeo, alcantaraMat);
  grille.position.set(0, 0.37, 2.38);
  bodyPivot.add(grille);

  for (const sx of [-1.06, 1.06]) {
    const canardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.94, 0.34, 2.28),
      new THREE.Vector3(sx * 1.08, 0.38, 2.08),
      new THREE.Vector3(sx * 1.06, 0.46, 1.92),
    ]);
    const canard = new THREE.Mesh(
      new THREE.TubeGeometry(canardCurve, 8, 0.032, 6, false),
      accentMat
    );
    canard.scale.set(1, 0.35, 1);
    bodyPivot.add(canard);

    const skirtCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 1.02, 0.23, 0.94),
      new THREE.Vector3(sx * 0.96, 0.22, 0.0),
      new THREE.Vector3(sx * 1.04, 0.23, -0.94),
    ]);
    const skirt = new THREE.Mesh(
      new THREE.TubeGeometry(skirtCurve, 12, 0.055, 6, false),
      carbonMat
    );
    skirt.scale.set(1, 0.45, 1);
    bodyPivot.add(skirt);
  }

  // 8. Class-Specific Rear Aero (GT3 Wing, Hyper Twin-Deck DRS, Rally Roof Spoiler, Drift Tall Swan Wing)
  const wingZ = carClass === 'rally' ? -1.78 : carClass === 'drift' ? -2.36 : -2.26;
  const wingY = carClass === 'rally' ? 1.32 : carClass === 'drift' ? 1.56 : 1.38;
  const wingSpan = carClass === 'rally' ? 1.56 : carClass === 'drift' ? 2.42 : 2.24;

  const airfoil = new THREE.Shape();
  airfoil.moveTo(0.24, 0.01);
  airfoil.bezierCurveTo(0.08, 0.075, -0.14, 0.045, -0.32, 0.07);
  airfoil.lineTo(-0.32, 0.042);
  airfoil.bezierCurveTo(-0.12, 0.012, 0.08, 0.005, 0.24, 0.01);
  airfoil.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(airfoil, {
    depth: wingSpan,
    curveSegments: 16,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  wingGeo.translate(0, 0, -wingSpan * 0.5);
  wingGeo.rotateY(-Math.PI / 2);
  const wingMesh = new THREE.Mesh(wingGeo, carbonMat);
  wingMesh.position.set(0, wingY, wingZ);
  wingMesh.castShadow = !isGhost;
  bodyPivot.add(wingMesh);

  if (carClass === 'hyper') {
    const upperDeck = new THREE.Mesh(wingGeo, accentMat);
    upperDeck.position.set(0, wingY + 0.16, wingZ - 0.08);
    upperDeck.rotation.x = 0.08;
    upperDeck.scale.set(0.96, 0.8, 0.85);
    bodyPivot.add(upperDeck);

    const drsActuator = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.14), alloyMat);
    drsActuator.position.set(0, wingY + 0.08, wingZ - 0.04);
    bodyPivot.add(drsActuator);
  }

  const endplateShape = new THREE.Shape();
  endplateShape.moveTo(-0.38, -0.14);
  endplateShape.lineTo(0.28, -0.08);
  endplateShape.quadraticCurveTo(0.32, 0.12, 0.14, 0.16);
  endplateShape.lineTo(-0.4, 0.19);
  endplateShape.closePath();
  const endplateGeo = new THREE.ExtrudeGeometry(endplateShape, {
    depth: 0.032,
    curveSegments: 8,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  endplateGeo.translate(0, 0, -0.016);
  endplateGeo.rotateY(-Math.PI / 2);
  const epHalf = wingSpan * 0.51;
  for (const sx of [-epHalf, epHalf]) {
    const ep = new THREE.Mesh(endplateGeo, accentMat);
    ep.position.set(sx, wingY, wingZ - 0.02);
    bodyPivot.add(ep);
  }

  for (const sx of [-0.48, 0.48]) {
    const pylonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.9, wingZ + 0.24),
      new THREE.Vector3(sx, (0.9 + wingY) * 0.56, wingZ + 0.12),
      new THREE.Vector3(sx, wingY + 0.05, wingZ + 0.04),
      new THREE.Vector3(sx, wingY, wingZ - 0.02),
    ]);
    const pylon = new THREE.Mesh(
      new THREE.TubeGeometry(pylonCurve, 14, 0.028, 6, false),
      carbonMat
    );
    pylon.scale.set(0.48, 1, 1);
    bodyPivot.add(pylon);
  }

  // Class-specific front/wheel extras
  if (carClass === 'rally') {
    const fogBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.12), carbonMat);
    fogBar.position.set(0, 0.56, 2.46);
    bodyPivot.add(fogBar);
    const fogPodGeo = new THREE.CylinderGeometry(0.085, 0.095, 0.12, 12);
    fogPodGeo.rotateX(Math.PI / 2);
    const fogLensGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.03, 12);
    fogLensGeo.rotateX(Math.PI / 2);
    for (const fx of [-0.42, -0.15, 0.15, 0.42]) {
      const pod = new THREE.Mesh(fogPodGeo, carbonMat);
      pod.position.set(fx, 0.62, 2.48);
      bodyPivot.add(pod);
      const lens = new THREE.Mesh(fogLensGeo, headMat);
      lens.position.set(fx, 0.62, 2.53);
      bodyPivot.add(lens);
    }
    const flapGeo = new THREE.BoxGeometry(0.36, 0.24, 0.04);
    for (const [fx, fz] of [
      [-1.04, 1.0],
      [1.04, 1.0],
      [-1.06, -1.84],
      [1.06, -1.84],
    ]) {
      const flap = new THREE.Mesh(flapGeo, accentMat);
      flap.position.set(fx, 0.14, fz);
      bodyPivot.add(flap);
    }
    disposables.push(fogPodGeo, fogLensGeo, flapGeo);
  } else if (carClass === 'drift') {
    const towGeo = new THREE.TorusGeometry(0.08, 0.022, 8, 14);
    const towHook = new THREE.Mesh(towGeo, accentMat);
    towHook.rotation.x = Math.PI / 2;
    towHook.position.set(0.45, 0.26, 2.54);
    bodyPivot.add(towHook);
    disposables.push(towGeo);
  }

  // 9. Rear Aero Diffuser Strakes + Lathe-Turned Double-Wall Titanium Exhausts
  const diffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.85, 0.22, -2.38),
    new THREE.Vector3(0, 0.25, -2.42),
    new THREE.Vector3(0.85, 0.22, -2.38),
  ]);
  const diffuser = new THREE.Mesh(
    new THREE.TubeGeometry(diffCurve, 14, 0.06, 6, false),
    carbonMat
  );
  bodyPivot.add(diffuser);
  for (const fx of [-0.58, -0.2, 0.2, 0.58]) {
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(-0.3, -0.04);
    finShape.lineTo(-0.26, 0.16);
    finShape.lineTo(0, 0.18);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.025, bevelEnabled: false });
    finGeo.translate(0, 0, -0.0125);
    finGeo.rotateY(-Math.PI / 2);
    const fin = new THREE.Mesh(finGeo, carbonMat);
    fin.position.set(fx, 0.18, -2.22);
    bodyPivot.add(fin);
  }

  const rainLight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12),
    brakeMat
  );
  rainLight.rotation.x = Math.PI / 2;
  rainLight.position.set(0, 0.34, -2.45);
  bodyPivot.add(rainLight);

  const exhaustProfile = [
    new THREE.Vector2(0.065, -0.14),
    new THREE.Vector2(0.092, -0.14),
    new THREE.Vector2(0.105, 0.12),
    new THREE.Vector2(0.082, 0.14),
    new THREE.Vector2(0.068, 0.04),
  ];
  const exhaustTipGeo = new THREE.LatheGeometry(exhaustProfile, 16);
  exhaustTipGeo.rotateX(-Math.PI / 2);
  const boreGeo = new THREE.CylinderGeometry(0.066, 0.066, 0.12, 12);
  boreGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(exhaustTipGeo, alloyMat);
    pipe.position.set(sx, 0.32, -2.38);
    bodyPivot.add(pipe);
    const bore = new THREE.Mesh(boreGeo, alcantaraMat);
    bore.position.set(sx, 0.32, -2.42);
    bodyPivot.add(bore);
  }

  // 10. Swept C-Shaped LED DRL Headlight Blades, Light Cones & Curved Full-Width Tail Light Bar
  const headlightBeams: THREE.Mesh[] = [];
  const beamMat = isGhost
    ? null
    : new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
  if (beamMat) disposables.push(beamMat);

  for (const side of [-1, 1] as const) {
    const hlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.56, 0.56, 2.41),
      new THREE.Vector3(side * 0.82, 0.59, 2.26),
      new THREE.Vector3(side * 0.94, 0.65, 2.02),
    ]);
    const hl = new THREE.Mesh(new THREE.TubeGeometry(hlCurve, 12, 0.032, 8, false), headMat);
    bodyPivot.add(hl);

    if (beamMat) {
      const coneGeo = new THREE.ConeGeometry(1.7, 13.5, 16, 1, true);
      coneGeo.rotateX(-Math.PI / 2);
      const beam = new THREE.Mesh(coneGeo, beamMat);
      beam.position.set(side * 0.72, 0.36, 9.1);
      beam.scale.set(0.95, 0.24, 1);
      beam.visible = false;
      bodyPivot.add(beam);
      headlightBeams.push(beam);
      disposables.push(coneGeo);
    }
  }

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.96, 0.78, -2.35),
    new THREE.Vector3(-0.5, 0.75, -2.45),
    new THREE.Vector3(0, 0.74, -2.47),
    new THREE.Vector3(0.5, 0.75, -2.45),
    new THREE.Vector3(0.96, 0.78, -2.35),
  ]);
  const tailBar = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 18, 0.034, 8, false), brakeMat);
  bodyPivot.add(tailBar);

  // 11. Dual-Layer Plasma Nitro Exhaust Cones
  const flames: THREE.Mesh[] = [];
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.82,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.94,
  });
  disposables.push(outerFlameMat, innerFlameMat);
  for (const sx of [-0.46, 0.46]) {
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.0, 12), outerFlameMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(sx, 0.32, -2.92);
    outer.visible = false;
    bodyPivot.add(outer);
    flames.push(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.62, 10), innerFlameMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(sx, 0.32, -2.74);
    inner.visible = false;
    bodyPivot.add(inner);
    flames.push(inner);
  }

  // 12. Sleek Contoured Cockpit Interior (Dashboard Arch, Winged Bucket Seats, D-Wheel, Tubular Halo)
  let steeringWheelPivot: THREE.Group | null = null;
  const shiftLightMats: THREE.MeshStandardMaterial[] = [];

  if (!isGhost) {
    const driverX = 0.28;

    // Curved Alcantara Dashboard Cowl (arched profile across the cabin)
    const dashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.74, 0.77, 0.56),
      new THREE.Vector3(-0.32, 0.83, 0.56),
      new THREE.Vector3(0.28, 0.85, 0.55),
      new THREE.Vector3(0.74, 0.77, 0.56),
    ]);
    const dashCowl = new THREE.Mesh(
      new THREE.TubeGeometry(dashCurve, 16, 0.14, 10, false),
      alcantaraMat
    );
    dashCowl.scale.set(1, 0.65, 1.15);
    bodyPivot.add(dashCowl);

    // Sculpted Carbon Gauge Hood Arch over driver telemetry
    const hoodArchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(driverX - 0.18, 0.83, 0.43),
      new THREE.Vector3(driverX, 0.96, 0.43),
      new THREE.Vector3(driverX + 0.18, 0.83, 0.43),
    ]);
    const binnacleHood = new THREE.Mesh(
      new THREE.TubeGeometry(hoodArchCurve, 12, 0.045, 8, false),
      carbonMat
    );
    binnacleHood.scale.set(1, 1, 1.8);
    bodyPivot.add(binnacleHood);

    // Sculpted Center Console Tunnel + Winged Bucket Seats
    const tunnelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.62, 0.48),
      new THREE.Vector3(0, 0.56, 0.0),
      new THREE.Vector3(0, 0.54, -0.68),
    ]);
    const consoleTunnel = new THREE.Mesh(
      new THREE.TubeGeometry(tunnelCurve, 10, 0.11, 8, false),
      carbonMat
    );
    bodyPivot.add(consoleTunnel);

    const seatProfile = new THREE.Shape();
    seatProfile.moveTo(-0.18, 0.42);
    seatProfile.lineTo(0.18, 0.42);
    seatProfile.quadraticCurveTo(0.24, 0.68, 0.21, 0.94);
    seatProfile.quadraticCurveTo(0.14, 1.08, 0, 1.08);
    seatProfile.quadraticCurveTo(-0.14, 1.08, -0.21, 0.94);
    seatProfile.quadraticCurveTo(-0.24, 0.68, -0.18, 0.42);
    seatProfile.closePath();
    const seatGeo = new THREE.ExtrudeGeometry(seatProfile, {
      depth: 0.1,
      curveSegments: 10,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    for (const sx of [driverX, -driverX]) {
      const seat = new THREE.Mesh(seatGeo, alcantaraMat);
      seat.position.set(sx, 0, -0.34);
      seat.rotation.x = -0.14;
      bodyPivot.add(seat);
    }

    // Sleek Elliptical Rearview Mirror + Curved Roll Cage Hoop
    const mirrorGeo = new THREE.SphereGeometry(0.075, 12, 8);
    mirrorGeo.scale(1.15, 0.34, 0.38);
    const mirrorPod = new THREE.Mesh(mirrorGeo, carbonMat);
    mirrorPod.position.set(0, 1.25, 0.34);
    bodyPivot.add(mirrorPod);

    const cageCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.66, 0.72, -0.44),
      new THREE.Vector3(-0.62, 1.2, -0.44),
      new THREE.Vector3(0, 1.24, -0.44),
      new THREE.Vector3(0.62, 1.2, -0.44),
      new THREE.Vector3(0.66, 0.72, -0.44),
    ]);
    bodyPivot.add(new THREE.Mesh(new THREE.TubeGeometry(cageCurve, 18, 0.024, 8, false), accentMat));

    if (includeCockpit) {
      const dashTex = createCockpitDashTexture(livery.accentHex);
      const dashScreenMat = new THREE.MeshBasicMaterial({ map: dashTex });
      const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.09), dashScreenMat);
      dashScreen.position.set(driverX, 0.885, 0.38);
      dashScreen.rotation.y = Math.PI;
      dashScreen.rotation.x = 0.12;
      bodyPivot.add(dashScreen);
      disposables.push(dashTex, dashScreenMat);

      const ledColors = [0x10b981, 0x10b981, 0xf59e0b, 0xef4444, 0x38bdf8];
      const ledGeo = new THREE.SphereGeometry(0.0085, 8, 6);
      disposables.push(ledGeo);
      for (let i = 0; i < 5; i++) {
        const lmat = new THREE.MeshStandardMaterial({
          color: ledColors[i],
          emissive: ledColors[i],
          emissiveIntensity: 0.1,
          roughness: 0.25,
        });
        shiftLightMats.push(lmat);
        disposables.push(lmat);
        const led = new THREE.Mesh(ledGeo, lmat);
        led.position.set(driverX - 0.068 + i * 0.034, 0.942, 0.388);
        bodyPivot.add(led);
      }

      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.2, 10), carbonMat);
      column.rotation.x = Math.PI / 2 - 0.24;
      column.position.set(driverX, 0.85, 0.34);
      bodyPivot.add(column);

      // D-Shaped Ergonomic GT3 Butterfly Steering Wheel
      steeringWheelPivot = new THREE.Group();
      steeringWheelPivot.position.set(driverX, 0.89, 0.24);
      steeringWheelPivot.rotation.x = -0.24;

      const dCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-0.085, -0.075, 0),
          new THREE.Vector3(0, -0.082, 0),
          new THREE.Vector3(0.085, -0.075, 0),
          new THREE.Vector3(0.12, 0.0, 0),
          new THREE.Vector3(0.09, 0.092, 0),
          new THREE.Vector3(0, 0.115, 0),
          new THREE.Vector3(-0.09, 0.092, 0),
          new THREE.Vector3(-0.12, 0.0, 0),
        ],
        true
      );
      steeringWheelPivot.add(
        new THREE.Mesh(new THREE.TubeGeometry(dCurve, 28, 0.0155, 8, true), alcantaraMat)
      );

      const centerRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.017, 0.017, 0.028, 10),
        accentMat
      );
      centerRing.rotation.z = Math.PI / 2;
      centerRing.position.set(0, 0.115, 0);
      steeringWheelPivot.add(centerRing);

      const spokePlateShape = new THREE.Shape();
      spokePlateShape.moveTo(-0.11, 0.015);
      spokePlateShape.lineTo(0.11, 0.015);
      spokePlateShape.lineTo(0.08, -0.032);
      spokePlateShape.lineTo(0.025, -0.08);
      spokePlateShape.lineTo(-0.025, -0.08);
      spokePlateShape.lineTo(-0.08, -0.032);
      spokePlateShape.closePath();
      const plateGeo = new THREE.ExtrudeGeometry(spokePlateShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      });
      plateGeo.translate(0, 0, -0.008);
      steeringWheelPivot.add(new THREE.Mesh(plateGeo, carbonMat));

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.028, 14), alloyMat);
      hub.rotation.x = Math.PI / 2;
      steeringWheelPivot.add(hub);

      for (const px of [-0.082, 0.082]) {
        const paddle = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.048, 4, 8), alloyMat);
        paddle.position.set(px, 0.012, 0.024);
        steeringWheelPivot.add(paddle);
      }

      bodyPivot.add(steeringWheelPivot);
    }
  }

  // 13. Lathe-Turned Contoured Racing Tires + Deep-Dish Concave Y-Spoke Alloy Wheels
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];

  const tireProfile = [
    new THREE.Vector2(0.27, -0.17),
    new THREE.Vector2(0.35, -0.175),
    new THREE.Vector2(0.4, -0.145),
    new THREE.Vector2(0.415, -0.08),
    new THREE.Vector2(0.415, 0.08),
    new THREE.Vector2(0.4, 0.145),
    new THREE.Vector2(0.35, 0.175),
    new THREE.Vector2(0.27, 0.17),
  ];
  const tireGeo = new THREE.LatheGeometry(tireProfile, 26);
  tireGeo.rotateZ(Math.PI / 2);

  const rimLipProfile = [
    new THREE.Vector2(0.18, -0.12),
    new THREE.Vector2(0.275, -0.165),
    new THREE.Vector2(0.285, -0.165),
    new THREE.Vector2(0.285, 0.165),
    new THREE.Vector2(0.275, 0.165),
    new THREE.Vector2(0.16, 0.06),
  ];
  const rimBarrelGeo = new THREE.LatheGeometry(rimLipProfile, 22);
  rimBarrelGeo.rotateZ(Math.PI / 2);

  const spokeGeo = new THREE.CylinderGeometry(0.014, 0.022, 0.25, 6);
  const capGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.16, 12);
  capGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.055, 16);
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperGeo = new THREE.TorusGeometry(0.19, 0.042, 6, 10, 1.05);
  caliperGeo.rotateY(Math.PI / 2);

  const wheelCoords: [number, number, boolean][] = [
    [-1.04, 1.42, true],
    [1.04, 1.42, true],
    [-1.06, -1.42, false],
    [1.06, -1.42, false],
  ];

  for (const [wx, wz, isFront] of wheelCoords) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, 0.41, wz);

    if (!isGhost) {
      const caliper = new THREE.Mesh(caliperGeo, caliperMat);
      caliper.position.set(wx < 0 ? -0.02 : 0.02, 0, 0);
      caliper.rotation.x = -0.5;
      steerPivot.add(caliper);
    }

    const rollGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !isGhost;
    rollGroup.add(tire);

    const rimBarrel = new THREE.Mesh(rimBarrelGeo, carbonMat);
    rollGroup.add(rimBarrel);

    // Concave Twin-5-Spoke Y-Split Alloy Pattern
    for (let s = 0; s < 5; s++) {
      const baseAngle = (s * Math.PI * 2) / 5;
      for (const delta of [-0.14, 0.14]) {
        const a = baseAngle + delta;
        const spoke = new THREE.Mesh(spokeGeo, alloyMat);
        spoke.position.set(
          wx < 0 ? -0.075 : 0.075,
          Math.cos(a) * 0.145,
          Math.sin(a) * 0.145
        );
        spoke.rotation.x = a;
        spoke.rotation.z = wx < 0 ? 0.12 : -0.12;
        rollGroup.add(spoke);
      }
    }

    const lugCap = new THREE.Mesh(capGeo, accentMat);
    lugCap.position.x = wx < 0 ? -0.08 : 0.08;
    rollGroup.add(lugCap);

    if (!isGhost) {
      const rotor = new THREE.Mesh(rotorGeo, alloyMat);
      rotor.position.set(wx < 0 ? 0.04 : -0.04, 0, 0);
      rollGroup.add(rotor);
    }

    steerPivot.add(rollGroup);
    wheels.push(rollGroup);
    if (isFront) frontSteerPivots.push(steerPivot);
    root.add(steerPivot);
  }

  return {
    root,
    bodyPivot,
    canopyMesh,
    wheels,
    frontSteerPivots,
    steeringWheelPivot,
    shiftLightMats,
    brakeMat,
    headMat,
    headlightBeams,
    flames,
    disposables,
  };
}

function buildPalmTreeGeometry(): { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.35, 2.2, 0.15),
    new THREE.Vector3(0.62, 4.4, 0.25),
    new THREE.Vector3(0.7, 6.2, 0.3),
  ]);
  const trunk = new THREE.TubeGeometry(trunkCurve, 10, 0.24, 7, false);

  const fronds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.7, 6.15, 0.3),
      new THREE.Vector3(0.7 + dx * 1.4, 6.75, 0.3 + dz * 1.4),
      new THREE.Vector3(0.7 + dx * 2.9, 6.15, 0.3 + dz * 2.9),
      new THREE.Vector3(0.7 + dx * 3.8, 5.2, 0.3 + dz * 3.8),
    ]);
    const frond = new THREE.TubeGeometry(fCurve, 8, 0.18, 5, false);
    frond.scale(1, 0.35, 1);
    fronds.push(frond);
  }
  const crown = mergeNormalizedParts(fronds);
  for (const f of fronds) f.dispose();
  return { trunk, crown };
}

function buildPineTreeGeometry(): { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  const trunk = new THREE.CylinderGeometry(0.14, 0.34, 4.8, 8);
  trunk.translate(0, 2.4, 0);

  const tiers: THREE.BufferGeometry[] = [];
  const specs = [
    { y: 3.1, rTop: 0.7, rBot: 2.35, h: 2.4 },
    { y: 4.8, rTop: 0.45, rBot: 1.85, h: 2.3 },
    { y: 6.4, rTop: 0.06, rBot: 1.25, h: 2.1 },
  ];
  for (const sp of specs) {
    const c = new THREE.CylinderGeometry(sp.rTop, sp.rBot, sp.h, 9, 2);
    const pos = c.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const jitter = 1 + Math.sin(px * 3.1 + pz * 2.7) * 0.14;
      pos.setX(i, px * jitter);
      pos.setZ(i, pz * jitter);
    }
    c.translate(0, sp.y, 0);
    c.computeVertexNormals();
    tiers.push(c);
  }
  const crown = mergeNormalizedParts(tiers);
  for (const t of tiers) t.dispose();
  return { trunk, crown };
}

function buildBroadleafTreeGeometry(): { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.15, 2.1, -0.1),
    new THREE.Vector3(0.05, 4.2, 0.08),
  ]);
  const trunk = new THREE.TubeGeometry(trunkCurve, 8, 0.25, 7, false);

  const blobs: THREE.BufferGeometry[] = [];
  const offsets: [number, number, number, number][] = [
    [0, 5.1, 0, 2.15],
    [-1.15, 4.5, 0.65, 1.55],
    [1.15, 4.65, -0.55, 1.65],
    [0.15, 5.9, 0.5, 1.45],
  ];
  for (const [ox, oy, oz, r] of offsets) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = 1 + Math.sin(vx * 2.4 + vz * 1.9) * 0.12;
      pos.setXYZ(i, vx * n, vy * 0.85 * n, vz * n);
    }
    g.translate(ox, oy, oz);
    g.computeVertexNormals();
    blobs.push(g);
  }
  const crown = mergeNormalizedParts(blobs);
  for (const b of blobs) b.dispose();
  return { trunk, crown };
}

function buildSculptedRockGeometry(isMesa: boolean): THREE.BufferGeometry {
  if (isMesa) {
    // Multi-tiered eroded desert sandstone butte (irregular stepped strata)
    const g = new THREE.CylinderGeometry(3.1, 6.2, 9.5, 14, 5);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const angle = Math.atan2(z, x);
      const strata = 1 + Math.sin(y * 1.6) * 0.08 + Math.sin(angle * 3.0 + y * 0.5) * 0.22;
      pos.setXYZ(i, x * strata, y, z * strata);
    }
    g.computeVertexNormals();
    return g;
  }
  const g = new THREE.IcosahedronGeometry(2.8, 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 1 + Math.sin(x * 1.7 + y * 2.1) * 0.22 + Math.cos(z * 1.9 - x * 1.1) * 0.16;
    pos.setXYZ(i, x * n, y * 0.78 * n, z * n);
  }
  g.computeVertexNormals();
  return g;
}

function buildSteppedSkyscraperGeometry(): THREE.BufferGeometry {
  const base = new THREE.BoxGeometry(13, 0.55, 13);
  base.translate(0, 0.275, 0);
  const mid = new THREE.BoxGeometry(9.8, 0.3, 9.8);
  mid.translate(0, 0.7, 0);
  const crown = new THREE.BoxGeometry(6.6, 0.15, 6.6);
  crown.translate(0, 0.925, 0);
  const spire = new THREE.CylinderGeometry(0.18, 0.55, 0.22, 8);
  spire.translate(0, 1.06, 0);
  const merged = mergeNormalizedParts([base, mid, crown, spire]);
  base.dispose();
  mid.dispose();
  crown.dispose();
  spire.dispose();
  return merged;
}

function buildYachtMesh(accentHex: string, disposables: Array<{ dispose: () => void }>): THREE.Group {
  const yacht = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.15,
    clearcoat: 0.9,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.85,
    roughness: 0.1,
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.35 });

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-7.5, 0.2);
  hullShape.lineTo(5.5, 0.0);
  hullShape.quadraticCurveTo(9.2, 0.6, 10.2, 2.1);
  hullShape.lineTo(-7.2, 1.8);
  hullShape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 3.4,
    bevelEnabled: true,
    bevelThickness: 0.45,
    bevelSize: 0.25,
    bevelSegments: 3,
  });
  hullGeo.translate(0, 0, -1.7);
  hullGeo.rotateY(-Math.PI / 2);

  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-4.8, 1.8);
  cabinShape.quadraticCurveTo(-2.5, 3.6, 1.2, 3.6);
  cabinShape.quadraticCurveTo(4.0, 2.8, 5.2, 1.8);
  cabinShape.closePath();
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 2.5,
    bevelEnabled: true,
    bevelThickness: 0.25,
    bevelSize: 0.15,
    bevelSegments: 3,
  });
  cabinGeo.translate(0, 0, -1.25);
  cabinGeo.rotateY(-Math.PI / 2);

  const mastGeo = new THREE.CylinderGeometry(0.08, 0.16, 4.2, 8);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  const cabin = new THREE.Mesh(cabinGeo, glassMat);
  const mast = new THREE.Mesh(mastGeo, stripeMat);
  mast.position.set(0, 4.8, -1.2);
  mast.rotation.x = -0.18;

  yacht.add(hull, cabin, mast);
  disposables.push(hullMat, glassMat, stripeMat, hullGeo, cabinGeo, mastGeo);
  return yacht;
}

/**
 * Builds undulating blended terrain, curved 3D road guardrails, curved steel start arch,
 * sculpted grandstands & race control tower, organic trees/mesas/mountains, and biome landmarks.
 */
export function buildDriftEnvironment(
  scene: THREE.Scene,
  track: DriftTrackDef,
  pts: DriftTrackPoint[],
  maxAniso: number,
  isSoftwareGl: boolean
): DriftWorldRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const turbines: THREE.Group[] = [];
  const N = pts.length;
  const hw = track.roadHalfWidth;

  // Deterministic terrain height field outside the track corridor
  const rawTerrainHeight = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    const waveA = Math.sin(x * 0.019 + 0.4) * Math.cos(z * 0.017 - 0.3) * 7.5;
    const waveB = Math.sin((x + z) * 0.038) * 3.2;
    if (track.hasWater) {
      // Coastal/island headland dropping steeply beyond r=235 into the ocean
      const cliffDrop = r > 235 ? -(r - 235) * 0.42 : 0;
      const ridge = track.biome === 'mediterranean' || track.biome === 'arctic' ? 4.5 : 1.5;
      return Math.max(-3.0, waveA * 0.65 + waveB * 0.5 + ridge + cliffDrop);
    }
    const rimRise = r > 220 ? Math.pow((r - 220) / 110, 1.5) * 24 : 0;
    const ampScale =
      track.biome === 'alpine' || track.biome === 'forest'
        ? 1.35
        : track.biome === 'circuit'
          ? 0.45
          : 0.95;
    return waveA * ampScale + waveB * ampScale + rimRise;
  };

  const sampleTerrainHeight = (x: number, z: number): number => {
    const proj = projectOntoTrack(pts, x, z);
    const dist = proj.dist;
    const roadY = proj.point.y - 0.08;
    const innerR = hw + 3.2;
    const blendR = hw + 34.0;
    if (dist <= innerR) return roadY;
    const hRaw = rawTerrainHeight(x, z);
    if (dist >= blendR) return hRaw;
    const s = (dist - innerR) / (blendR - innerR);
    const smooth = s * s * (3 - 2 * s);
    return roadY * (1 - smooth) + hRaw * smooth;
  };

  // 0. Ocean / Fjord / Bay Water Plane (when track has water)
  if (track.hasWater) {
    const waterColor =
      track.biome === 'arctic'
        ? 0x0f3b4a
        : track.biome === 'mediterranean'
          ? 0x0369a1
          : track.biome === 'city'
            ? 0x081529
            : 0x0a3d52;
    const waterMat = new THREE.MeshStandardMaterial({
      color: waterColor,
      roughness: 0.14,
      metalness: 0.76,
    });
    const waterGeo = new THREE.PlaneGeometry(1800, 1800);
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = -1.6;
    scene.add(waterMesh);
    disposables.push(waterGeo, waterMat);
  }

  // 0b. Sculpted Undulating Blended Terrain Mesh with Vertex Color Gradients
  const terrainTex = createTerrainTexture(track, maxAniso);
  const segs = isSoftwareGl ? 68 : 92;
  const terrainSize = track.hasWater ? 540 : 1200;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const baseCol = new THREE.Color(track.groundColor);
  const rockCol = new THREE.Color(
    track.biome === 'desert'
      ? 0x9a3412
      : track.biome === 'arctic'
        ? 0x64748b
        : 0x475569
  );
  const peakCol = new THREE.Color(
    track.biome === 'alpine' || track.biome === 'arctic'
      ? 0xe2e8f0
      : track.biome === 'desert'
        ? 0xc2410c
        : 0x3f6212
  );

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i);
    const vy = sampleTerrainHeight(vx, vz);
    tPos.setY(i, vy);

    const elevFactor = THREE.MathUtils.clamp((vy + 2) / 28, 0, 1);
    const noiseMix = 0.5 + 0.5 * Math.sin(vx * 0.045 + vz * 0.035);
    _tint.copy(baseCol).lerp(rockCol, elevFactor * 0.55 + noiseMix * 0.18);
    if (elevFactor > 0.6) {
      _tint.lerp(peakCol, (elevFactor - 0.6) * 1.4);
    }
    tColors[i * 3] = _tint.r;
    tColors[i * 3 + 1] = _tint.g;
    tColors[i * 3 + 2] = _tint.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);
  disposables.push(terrainTex, terrainGeo, terrainMat);

  // 1. Checkered Start/Finish Line + Staggered Grid Boxes painted flush on asphalt at pts[0]
  const p0 = pts[0];
  const startYaw = Math.atan2(p0.tx, p0.tz);

  const lineTex = createStartGridLineTexture(maxAniso);
  const lineMat = new THREE.MeshStandardMaterial({
    map: lineTex,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const lineGeo = new THREE.PlaneGeometry(hw * 1.92, 3.2);
  lineGeo.rotateX(-Math.PI / 2);
  const startLine = new THREE.Mesh(lineGeo, lineMat);
  startLine.position.set(p0.x, p0.y + 0.032, p0.z);
  startLine.rotation.y = startYaw;
  scene.add(startLine);
  disposables.push(lineTex, lineMat, lineGeo);

  const gridBoxGeo = new THREE.PlaneGeometry(2.3, 4.4);
  gridBoxGeo.rotateX(-Math.PI / 2);
  const gridBoxMat = new THREE.MeshBasicMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  disposables.push(gridBoxGeo, gridBoxMat);
  const gridOffsets: [number, number][] = [
    [-2.8, -7.5],
    [3.0, -3.5],
    [-3.0, 2.5],
    [3.0, 6.5],
  ];
  for (const [lat, along] of gridOffsets) {
    const box = new THREE.Mesh(gridBoxGeo, gridBoxMat);
    box.position.set(
      p0.x + p0.nx * lat + p0.tx * along,
      p0.y + 0.031,
      p0.z + p0.nz * lat + p0.tz * along
    );
    box.rotation.y = startYaw;
    scene.add(box);
  }

  // 2. Continuous Armco Steel Guardrails following 3D track elevation
  const railPositions: number[] = [];
  const railNormals: number[] = [];
  const railIndices: number[] = [];
  const railOffset = hw + 2.25;

  for (let i = 0; i <= N; i++) {
    const p = pts[i % N];
    for (const side of [-1, 1]) {
      const rx = p.x + p.nx * side * railOffset;
      const rz = p.z + p.nz * side * railOffset;
      railPositions.push(rx, p.y + 0.56, rz);
      railPositions.push(rx, p.y + 1.06, rz);
      railNormals.push(-p.nx * side, 0, -p.nz * side);
      railNormals.push(-p.nx * side, 0, -p.nz * side);
    }
    if (i < N) {
      const b = i * 4;
      railIndices.push(b, b + 1, b + 4, b + 1, b + 5, b + 4);
      railIndices.push(b + 2, b + 6, b + 3, b + 3, b + 6, b + 7);
    }
  }
  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
  railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNormals, 3));
  railGeo.setIndex(railIndices);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.82,
    roughness: 0.26,
    side: THREE.DoubleSide,
  });
  scene.add(new THREE.Mesh(railGeo, railMat));
  disposables.push(railGeo, railMat);

  // Cylindrical Guardrail Posts (Instanced)
  const postCount = Math.floor(N / 4) * 2;
  const postGeo = new THREE.CylinderGeometry(0.13, 0.16, 1.15, 8);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.4 });
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  let pIdx = 0;
  for (let i = 0; i < N && pIdx + 1 < postCount; i += 4) {
    const p = pts[i];
    const yaw = Math.atan2(p.tx, p.tz);
    for (const side of [-1, 1]) {
      _dummy.position.set(
        p.x + p.nx * side * (railOffset + 0.16),
        p.y + 0.56,
        p.z + p.nz * side * (railOffset + 0.16)
      );
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      postInst.setMatrixAt(pIdx++, _dummy.matrix);
    }
  }
  postInst.computeBoundingSphere();
  scene.add(postInst);
  disposables.push(postGeo, postMat);

  // 3. Curved Tubular Steel Start/Finish Arch + Curved Canopy Grandstand + Cylindrical Race Control Tower
  const gantry = new THREE.Group();
  gantry.position.set(p0.x, p0.y, p0.z);
  gantry.rotation.y = startYaw;

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 });
  const bannerTex = createCheckeredBannerTexture(track.name, track.accentHex, maxAniso);
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.4, metalness: 0.15 });
  disposables.push(trussMat, bannerTex, bannerMat);

  const archSpan = hw + 2.3;
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-archSpan, 0, 0),
    new THREE.Vector3(-archSpan * 0.94, 6.2, 0),
    new THREE.Vector3(0, 8.6, 0),
    new THREE.Vector3(archSpan * 0.94, 6.2, 0),
    new THREE.Vector3(archSpan, 0, 0),
  ]);
  const archGeo = new THREE.TubeGeometry(archCurve, 28, 0.42, 10, false);
  gantry.add(new THREE.Mesh(archGeo, trussMat));

  const topBeamGeo = new THREE.BoxGeometry(hw * 1.9, 1.55, 0.9);
  const topBeam = new THREE.Mesh(topBeamGeo, bannerMat);
  topBeam.position.set(0, 7.6, 0);
  gantry.add(topBeam);
  disposables.push(archGeo, topBeamGeo);

  // 5 Race Signal Lights Pod (rounded capsule housing)
  const signalMats: THREE.MeshStandardMaterial[] = [];
  const podGeo = new THREE.CapsuleGeometry(0.42, 4.4, 4, 10);
  podGeo.rotateZ(Math.PI / 2);
  const pod = new THREE.Mesh(podGeo, trussMat);
  pod.position.set(0, 6.25, 0.45);
  gantry.add(pod);
  disposables.push(podGeo);

  const lampGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.18, 14);
  lampGeo.rotateX(Math.PI / 2);
  disposables.push(lampGeo);
  for (let i = 0; i < 5; i++) {
    const smat = new THREE.MeshStandardMaterial({
      color: 0x3f0a0a,
      emissive: 0xef4444,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    signalMats.push(smat);
    disposables.push(smat);
    const lamp = new THREE.Mesh(lampGeo, smat);
    lamp.position.set(-1.6 + i * 0.8, 6.25, 0.82);
    gantry.add(lamp);
  }

  // Grandstand with Curved Cantilevered Roof & Cylindrical Control Tower
  const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.22 });
  const roofMat = new THREE.MeshStandardMaterial({ color: track.accentHex, roughness: 0.4, metalness: 0.45 });
  const paddockMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.32 });
  const glassBayMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.24,
    metalness: 0.85,
    roughness: 0.14,
  });
  disposables.push(standMat, roofMat, paddockMat, glassBayMat);

  const standGroup = new THREE.Group();
  standGroup.position.set(hw + 12, 0, -4);
  standGroup.rotation.y = -Math.PI / 2;
  for (let tier = 0; tier < 4; tier++) {
    const tGeo = new THREE.BoxGeometry(38, 1.25, 2.2);
    const tMesh = new THREE.Mesh(tGeo, standMat);
    tMesh.position.set(0, 0.62 + tier * 1.25, -tier * 2.0);
    standGroup.add(tMesh);
    disposables.push(tGeo);
  }
  const canopyArc = new THREE.Shape();
  canopyArc.moveTo(-4.8, 0);
  canopyArc.quadraticCurveTo(0, 1.6, 5.2, 0.3);
  canopyArc.lineTo(5.2, 0.05);
  canopyArc.quadraticCurveTo(0, 1.32, -4.8, -0.22);
  canopyArc.closePath();
  const standCanopyGeo = new THREE.ExtrudeGeometry(canopyArc, {
    depth: 39,
    curveSegments: 12,
    bevelEnabled: false,
  });
  standCanopyGeo.translate(0, 0, -19.5);
  standCanopyGeo.rotateY(Math.PI / 2);
  const standCanopy = new THREE.Mesh(standCanopyGeo, roofMat);
  standCanopy.position.set(0, 6.8, -3.4);
  standGroup.add(standCanopy);
  disposables.push(standCanopyGeo);
  gantry.add(standGroup);

  const pitBuildingGeo = new THREE.BoxGeometry(8.5, 4.8, 42);
  const pitBuilding = new THREE.Mesh(pitBuildingGeo, paddockMat);
  pitBuilding.position.set(-(hw + 11.5), 2.4, -4);
  gantry.add(pitBuilding);

  const pitRoofGeo = new THREE.CylinderGeometry(5.6, 5.8, 43, 12, 1, false, 0, Math.PI);
  pitRoofGeo.rotateX(Math.PI / 2);
  pitRoofGeo.rotateZ(Math.PI / 2);
  pitRoofGeo.scale(1, 0.28, 1);
  const pitRoof = new THREE.Mesh(pitRoofGeo, roofMat);
  pitRoof.position.set(-(hw + 11.5), 4.8, -4);
  gantry.add(pitRoof);

  // Cylindrical Tapered Race Control Tower
  const towerProfile = [
    new THREE.Vector2(3.6, 0),
    new THREE.Vector2(2.6, 8.8),
    new THREE.Vector2(4.4, 10.2),
    new THREE.Vector2(4.4, 12.6),
    new THREE.Vector2(2.9, 13.8),
    new THREE.Vector2(0, 14.2),
  ];
  const controlTowerGeo = new THREE.LatheGeometry(towerProfile, 20);
  const controlTower = new THREE.Mesh(controlTowerGeo, trussMat);
  controlTower.position.set(-(hw + 12.5), 0, 5);
  gantry.add(controlTower);

  const towerGlassGeo = new THREE.CylinderGeometry(4.48, 4.48, 1.9, 20);
  const towerGlass = new THREE.Mesh(towerGlassGeo, glassBayMat);
  towerGlass.position.set(-(hw + 12.5), 11.3, 5);
  gantry.add(towerGlass);
  disposables.push(pitBuildingGeo, pitRoofGeo, controlTowerGeo, towerGlassGeo);

  // Illuminated Pit Lane Service Bay on the paddock inside shoulder (t near 0, lateral <= -(hw - 3.6))
  const pitLaneX = -(hw - 2.0);
  const pitBayMat = new THREE.MeshStandardMaterial({
    color: 0x064e3b,
    emissive: 0x10b981,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  const pitStripeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  const pitBayGeo = new THREE.PlaneGeometry(3.2, 30);
  pitBayGeo.rotateX(-Math.PI / 2);
  const pitBay = new THREE.Mesh(pitBayGeo, pitBayMat);
  pitBay.position.set(pitLaneX, 0.042, -5);
  gantry.add(pitBay);

  const pitLineGeo = new THREE.BoxGeometry(0.18, 0.04, 30);
  const pitLine = new THREE.Mesh(pitLineGeo, pitStripeMat);
  pitLine.position.set(-(hw - 3.65), 0.045, -5);
  gantry.add(pitLine);

  const pitLightGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
  for (const pz of [-15, -5, 5]) {
    const pitPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.6, 8), trussMat);
    pitPost.position.set(-(hw + 0.6), 1.8, pz);
    gantry.add(pitPost);
    const pitArm = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.14), trussMat);
    pitArm.position.set(-(hw - 0.6), 3.55, pz);
    gantry.add(pitArm);
    const pitLamp = new THREE.Mesh(pitLightGeo, pitStripeMat);
    pitLamp.position.set(pitLaneX, 3.42, pz);
    gantry.add(pitLamp);
  }
  disposables.push(pitBayMat, pitStripeMat, pitBayGeo, pitLineGeo, pitLightGeo);

  scene.add(gantry);

  // 4. Corner Chevron Signs & Rounded FIA TecPro Tire Barriers
  const chevronTex = createChevronSignTexture(track.accentHex, maxAniso);
  const chevronMat = new THREE.MeshStandardMaterial({
    map: chevronTex,
    emissive: track.accentHex,
    emissiveMap: chevronTex,
    emissiveIntensity: 0.65,
    roughness: 0.4,
  });
  const signGeo = new THREE.BoxGeometry(4.4, 2.0, 0.22);
  disposables.push(chevronTex, chevronMat, signGeo);

  const cornerChevrons: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  const tireBarriers: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  for (let i = 0; i < N; i += 6) {
    const pPrev = pts[(i - 4 + N) % N];
    const pNext = pts[(i + 4) % N];
    const cross = pPrev.tx * pNext.tz - pPrev.tz * pNext.tx;
    if (Math.abs(cross) > 0.22) {
      const side = cross > 0 ? 1 : -1;
      const p = pts[i];
      cornerChevrons.push({
        x: p.x + p.nx * side * (hw + 4.4),
        y: p.y + 2.1,
        z: p.z + p.nz * side * (hw + 4.4),
        yaw: Math.atan2(-p.nx * side, -p.nz * side),
      });
      tireBarriers.push({
        x: p.x + p.nx * side * (hw + 2.95),
        y: p.y + 0.48,
        z: p.z + p.nz * side * (hw + 2.95),
        yaw: Math.atan2(p.tx, p.tz),
      });
    }
  }
  if (cornerChevrons.length > 0) {
    const chevronInst = new THREE.InstancedMesh(signGeo, chevronMat, cornerChevrons.length);
    cornerChevrons.forEach((c, idx) => {
      _dummy.position.set(c.x, c.y, c.z);
      _dummy.rotation.set(0, c.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      chevronInst.setMatrixAt(idx, _dummy.matrix);
    });
    chevronInst.computeBoundingSphere();
    scene.add(chevronInst);
  }
  if (tireBarriers.length > 0) {
    const barrierGeo = new THREE.CapsuleGeometry(0.52, 4.0, 4, 10);
    barrierGeo.rotateX(Math.PI / 2);
    const barrierMat = new THREE.MeshStandardMaterial({
      color: track.curbStyle === 'yellow-black' ? 0xfacc15 : 0xdc2626,
      roughness: 0.78,
    });
    const barrierInst = new THREE.InstancedMesh(barrierGeo, barrierMat, tireBarriers.length);
    tireBarriers.forEach((b, idx) => {
      _dummy.position.set(b.x, b.y, b.z);
      _dummy.rotation.set(0, b.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      barrierInst.setMatrixAt(idx, _dummy.matrix);
    });
    barrierInst.computeBoundingSphere();
    scene.add(barrierInst);
    disposables.push(barrierGeo, barrierMat);
  }

  // 5. Curved Swan-Neck Trackside Floodlight Pylons
  const pylonCount = Math.floor(N / 12);
  const poleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 5.8, 0),
    new THREE.Vector3(0.45, 7.7, 0),
    new THREE.Vector3(1.2, 8.2, 0),
  ]);
  const poleGeo = new THREE.TubeGeometry(poleCurve, 10, 0.14, 7, false);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.28 });
  const headGeo = new THREE.CapsuleGeometry(0.24, 1.1, 4, 8);
  headGeo.rotateX(Math.PI / 2);
  const headMat = new THREE.MeshStandardMaterial({
    color: track.accentHex,
    emissive: track.accentHex,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, pylonCount);
  const lampHeadInst = new THREE.InstancedMesh(headGeo, headMat, pylonCount);
  let pyIdx = 0;
  for (let i = 0; i < N && pyIdx < pylonCount; i += 12) {
    const p = pts[i];
    const yaw = Math.atan2(p.nx, p.nz);
    const lx = p.x - p.nx * (hw + 4.2);
    const lz = p.z - p.nz * (hw + 4.2);
    _dummy.position.set(lx, p.y, lz);
    _dummy.rotation.set(0, yaw - Math.PI / 2, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    poleInst.setMatrixAt(pyIdx, _dummy.matrix);

    _dummy.position.set(lx + p.nx * 1.2, p.y + 8.15, lz + p.nz * 1.2);
    _dummy.rotation.set(0.22, yaw, 0);
    _dummy.updateMatrix();
    lampHeadInst.setMatrixAt(pyIdx, _dummy.matrix);
    pyIdx++;
  }
  poleInst.computeBoundingSphere();
  lampHeadInst.computeBoundingSphere();
  scene.add(poleInst, lampHeadInst);
  disposables.push(poleGeo, poleMat, headGeo, headMat);

  // 6. Biome-Specific Realistic Landmarks & Organic Scenery
  const minClearSq = (hw + 15.0) * (hw + 15.0);
  const isClearOfTrack = (x: number, z: number) => {
    for (let i = 0; i < N; i += 2) {
      const dx = x - pts[i].x;
      const dz = z - pts[i].z;
      if (dx * dx + dz * dz < minClearSq) return false;
    }
    return true;
  };

  // 6a. Stepped Skyscrapers (City / Harbor) + Cable-Stayed Bridge Pylons (Tokyo)
  if (track.biome === 'city' || track.biome === 'harbor') {
    const bldgCount = 44;
    const facadeTex = createBuildingFacadeTexture(track.accentHex, maxAniso);
    const bldgGeo = buildSteppedSkyscraperGeometry();
    const bldgMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      emissive: 0xffffff,
      emissiveMap: facadeTex,
      emissiveIntensity: track.biome === 'city' ? 0.75 : 0.35,
      roughness: 0.4,
      metalness: 0.45,
    });
    const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);
    let placedBldgs = 0;
    let attempts = 0;
    while (placedBldgs < bldgCount && attempts < 1000) {
      attempts++;
      const angle = attempts * 1.6180339 * Math.PI * 2;
      const rad = 54 + ((attempts * 83) % 175);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearOfTrack(x, z)) continue;
      const h = track.biome === 'city' ? 28 + (attempts % 52) : 14 + (attempts % 26);
      const w = 0.85 + (attempts % 5) * 0.14;
      const gy = sampleTerrainHeight(x, z);
      _dummy.position.set(x, gy - 0.5, z);
      _dummy.rotation.set(0, (attempts % 4) * (Math.PI / 4), 0);
      _dummy.scale.set(w, h, w);
      _dummy.updateMatrix();
      bldgInst.setMatrixAt(placedBldgs, _dummy.matrix);
      placedBldgs++;
    }
    bldgInst.count = placedBldgs;
    bldgInst.computeBoundingSphere();
    scene.add(bldgInst);
    disposables.push(facadeTex, bldgGeo, bldgMat);
  }

  // 6b. Unique Iconic Landmarks per Biome
  if (track.hasWater) {
    // Docked Luxury Superyachts in surrounding harbor/coast water
    for (let yIdx = 0; yIdx < 4; yIdx++) {
      const a = yIdx * 1.57 + 0.55;
      const r = 278 + (yIdx % 2) * 32;
      const yacht = buildYachtMesh(track.accentHex, disposables);
      yacht.position.set(Math.cos(a) * r, -1.5, Math.sin(a) * r);
      yacht.rotation.y = a + Math.PI * 0.5;
      scene.add(yacht);
    }
  }

  if (track.biome === 'coastal' || track.biome === 'mediterranean') {
    // Tapered Coastal Lighthouse on outer headland
    const lhPts = [
      new THREE.Vector2(3.6, 0),
      new THREE.Vector2(2.4, 18),
      new THREE.Vector2(3.0, 19.5),
      new THREE.Vector2(2.1, 20.5),
      new THREE.Vector2(2.1, 23.5),
      new THREE.Vector2(0.1, 25.5),
    ];
    const lhGeo = new THREE.LatheGeometry(lhPts, 18);
    const lhMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
    const lhBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 1.0,
    });
    const lh = new THREE.Mesh(lhGeo, lhMat);
    const lx = -195;
    const lz = -135;
    const ly = sampleTerrainHeight(lx, lz);
    lh.position.set(lx, ly - 0.5, lz);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 2.2, 14), lhBeaconMat);
    beacon.position.set(lx, ly + 21.5, lz);
    scene.add(lh, beacon);
    disposables.push(lhGeo, lhMat, lhBeaconMat);
  }

  if (track.biome === 'desert') {
    // Natural Red-Rock Sandstone Arch spanning outside the circuit
    const archPts = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-40, -2, 0),
      new THREE.Vector3(-24, 24, 4),
      new THREE.Vector3(0, 32, 0),
      new THREE.Vector3(24, 23, -3),
      new THREE.Vector3(42, -2, 0),
    ]);
    const stoneArchGeo = new THREE.TubeGeometry(archPts, 28, 5.2, 10, false);
    const sPos = stoneArchGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const vx = sPos.getX(i);
      const vy = sPos.getY(i);
      const vz = sPos.getZ(i);
      const j = 1 + Math.sin(vx * 0.4 + vy * 0.5) * 0.14;
      sPos.setXYZ(i, vx * j, vy, vz * j);
    }
    stoneArchGeo.computeVertexNormals();
    const stoneArchMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.92 });
    const stoneArch = new THREE.Mesh(stoneArchGeo, stoneArchMat);
    stoneArch.position.set(190, sampleTerrainHeight(190, 45), 45);
    stoneArch.rotation.y = 0.85;
    scene.add(stoneArch);
    disposables.push(stoneArchGeo, stoneArchMat);
  }

  if (track.biome === 'sakura') {
    // Vermilion Torii Gate + Distant Concave Mt. Fuji Silhouette
    const toriiMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const toriiGroup = new THREE.Group();
    const tPos = pts[Math.floor(N * 0.25)];
    const tx = tPos.x + tPos.nx * (hw + 16);
    const tz = tPos.z + tPos.nz * (hw + 16);
    toriiGroup.position.set(tx, sampleTerrainHeight(tx, tz), tz);
    toriiGroup.rotation.y = Math.atan2(tPos.tx, tPos.tz);
    const pilGeo = new THREE.CylinderGeometry(0.5, 0.62, 12, 10);
    for (const px of [-4.6, 4.6]) {
      const p = new THREE.Mesh(pilGeo, toriiMat);
      p.position.set(px, 6, 0);
      toriiGroup.add(p);
    }
    const kasagiCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-7.2, 12.6, 0),
      new THREE.Vector3(0, 11.7, 0),
      new THREE.Vector3(7.2, 12.6, 0),
    ]);
    toriiGroup.add(new THREE.Mesh(new THREE.TubeGeometry(kasagiCurve, 14, 0.55, 8, false), toriiMat));
    const nukiGeo = new THREE.CylinderGeometry(0.32, 0.32, 11.2, 8);
    nukiGeo.rotateZ(Math.PI / 2);
    const nuki = new THREE.Mesh(nukiGeo, toriiMat);
    nuki.position.set(0, 9.6, 0);
    toriiGroup.add(nuki);
    scene.add(toriiGroup);

    const fujiPts = [
      new THREE.Vector2(150, 0),
      new THREE.Vector2(98, 28),
      new THREE.Vector2(54, 64),
      new THREE.Vector2(28, 94),
      new THREE.Vector2(18, 96),
      new THREE.Vector2(0, 90),
    ];
    const fujiGeo = new THREE.LatheGeometry(fujiPts, 32);
    const fujiMat = new THREE.MeshStandardMaterial({ color: 0x3b3556, roughness: 0.9 });
    const fuji = new THREE.Mesh(fujiGeo, fujiMat);
    fuji.position.set(0, -4, 420);
    const fujiSnowGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(54, 64),
        new THREE.Vector2(28, 94.5),
        new THREE.Vector2(18, 96.5),
        new THREE.Vector2(0, 90.5),
      ],
      32
    );
    const fujiSnowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
    const fujiSnow = new THREE.Mesh(fujiSnowGeo, fujiSnowMat);
    fujiSnow.position.copy(fuji.position);
    scene.add(fuji, fujiSnow);
    disposables.push(toriiMat, pilGeo, nukiGeo, fujiGeo, fujiMat, fujiSnowGeo, fujiSnowMat);
  }

  if (track.biome === 'circuit') {
    // Pedestrian Sponsor Overpass Bridge spanning across the back straight
    const bPt = pts[Math.floor(N * 0.55)];
    const bridge = new THREE.Group();
    bridge.position.set(bPt.x, bPt.y, bPt.z);
    bridge.rotation.y = Math.atan2(bPt.tx, bPt.tz);
    const spanCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-(hw + 4), 0, 0),
      new THREE.Vector3(-(hw + 3.2), 6.2, 0),
      new THREE.Vector3(0, 7.6, 0),
      new THREE.Vector3(hw + 3.2, 6.2, 0),
      new THREE.Vector3(hw + 4, 0, 0),
    ]);
    const deckGeo = new THREE.TubeGeometry(spanCurve, 24, 1.35, 8, false);
    deckGeo.scale(1, 0.75, 1.8);
    const deck = new THREE.Mesh(deckGeo, trussMat);
    bridge.add(deck);
    const trimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-(hw + 3.2), 6.4, 2.3),
      new THREE.Vector3(0, 7.8, 2.3),
      new THREE.Vector3(hw + 3.2, 6.4, 2.3),
    ]);
    const trimGeo = new THREE.TubeGeometry(trimCurve, 18, 0.25, 6, false);
    bridge.add(new THREE.Mesh(trimGeo, roofMat));
    scene.add(bridge);
    disposables.push(deckGeo, trimGeo);
  }

  if (track.biome === 'alpine' || track.biome === 'arctic' || track.biome === 'forest') {
    // Wind Turbines with spinning blades on ridge crests
    const mastGeo = new THREE.CylinderGeometry(0.45, 0.95, 28, 12);
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.quadraticCurveTo(0.8, 4.5, 0.35, 12.5);
    bladeShape.lineTo(-0.15, 12.5);
    bladeShape.quadraticCurveTo(-0.4, 4.0, 0, 0);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.14, bevelEnabled: false });
    const turbMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.2 });
    disposables.push(mastGeo, bladeGeo, turbMat);

    const coords: [number, number][] = [
      [-185, -155],
      [195, -145],
      [180, 165],
    ];
    for (const [tx, tz] of coords) {
      if (!isClearOfTrack(tx, tz)) continue;
      const ty = sampleTerrainHeight(tx, tz);
      const mast = new THREE.Mesh(mastGeo, turbMat);
      mast.position.set(tx, ty + 13.5, tz);
      scene.add(mast);

      const rotor = new THREE.Group();
      rotor.position.set(tx, ty + 27.2, tz + 0.9);
      for (let b = 0; b < 3; b++) {
        const bl = new THREE.Mesh(bladeGeo, turbMat);
        bl.rotation.z = (b * Math.PI * 2) / 3;
        rotor.add(bl);
      }
      scene.add(rotor);
      turbines.push(rotor);
    }
  }

  // 6c. Multi-Part Organic Biome Trees (Curved Palms / Layered Pines / Billowing Sakura & Broadleaf)
  const foliageCount = track.biome === 'city' ? 46 : track.biome === 'desert' ? 36 : 165;
  const isPalm = track.biome === 'coastal' || track.biome === 'harbor';
  const isBroadleaf = track.biome === 'sakura' || track.biome === 'mediterranean' || track.biome === 'circuit';

  const treeGeos = isPalm
    ? buildPalmTreeGeometry()
    : isBroadleaf
      ? buildBroadleafTreeGeometry()
      : buildPineTreeGeometry();

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x452b1a, roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({
    color: track.biome === 'sakura' ? 0xf9a8d4 : 0xffffff,
    roughness: 0.84,
  });

  const trunkInst = new THREE.InstancedMesh(treeGeos.trunk, trunkMat, foliageCount);
  const crownInst = new THREE.InstancedMesh(treeGeos.crown, crownMat, foliageCount);

  let placedTrees = 0;
  let attempts = 0;
  while (placedTrees < foliageCount && attempts < 1400) {
    attempts++;
    const angle = attempts * 1.6180339 * Math.PI * 2;
    const rad = 32 + ((attempts * 73) % 192);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (!isClearOfTrack(x, z)) continue;

    const gy = sampleTerrainHeight(x, z);
    if (track.hasWater && gy < -1.1) continue;

    const sc = 0.85 + (attempts % 31) * 0.015;
    _dummy.position.set(x, gy - 0.15, z);
    _dummy.rotation.set(0, angle, 0);
    _dummy.scale.set(sc, sc, sc);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, _dummy.matrix);
    crownInst.setMatrixAt(placedTrees, _dummy.matrix);

    if (track.biome === 'sakura') {
      _tint.setHSL(0.93 + (placedTrees % 4) * 0.015, 0.72, 0.72 + (placedTrees % 5) * 0.03);
    } else if (track.biome === 'arctic') {
      _tint.setHSL(0.47, 0.28, placedTrees % 3 === 0 ? 0.56 : 0.24);
    } else if (track.biome === 'desert') {
      _tint.setHSL(0.24, 0.45, 0.28 + (placedTrees % 5) * 0.03);
    } else if (isPalm) {
      _tint.setHSL(0.35, 0.55, 0.28 + (placedTrees % 6) * 0.025);
    } else {
      _tint.setHSL(0.38, 0.52, 0.22 + (placedTrees % 7) * 0.025);
    }
    crownInst.setColorAt(placedTrees, _tint);
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  crownInst.count = placedTrees;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  scene.add(trunkInst, crownInst);
  disposables.push(treeGeos.trunk, treeGeos.crown, trunkMat, crownMat);

  // 6d. Sculpted Sandstone Buttes & Organic Rock Outcrops
  const isDesert = track.biome === 'desert';
  const rockCount = isDesert ? 70 : 52;
  const rockGeo = buildSculptedRockGeometry(isDesert);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.04,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let placedRocks = 0;
  attempts = 0;
  while (placedRocks < rockCount && attempts < 1000) {
    attempts++;
    const angle = attempts * 2.39996;
    const rad = 46 + ((attempts * 97) % 188);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (!isClearOfTrack(x, z)) continue;
    const gy = sampleTerrainHeight(x, z);
    if (track.hasWater && gy < -1.2) continue;

    const sc = 0.85 + (attempts % 19) * 0.11;
    _dummy.position.set(x, gy + (isDesert ? sc * 3.2 : sc * 0.7), z);
    _dummy.rotation.set(isDesert ? 0 : attempts * 0.25, attempts * 0.7, 0);
    _dummy.scale.set(sc * 1.25, sc * (isDesert ? 1.55 : 0.9), sc);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, _dummy.matrix);
    _tint.setHSL(
      isDesert ? 0.045 : 0.6,
      isDesert ? 0.62 : 0.14,
      0.26 + (placedRocks % 6) * 0.035
    );
    rockInst.setColorAt(placedRocks, _tint);
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.computeBoundingSphere();
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  scene.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // 6e. Distant Organic Mountain & Mesa Horizon Ridge Ring
  const mtnCount = 30;
  const isSnowPeaks =
    track.biome === 'alpine' || track.biome === 'arctic' || track.biome === 'forest';
  const mtnGeo = new THREE.CylinderGeometry(isDesert ? 28 : 8, 52, 74, 16, 4);
  const mPos = mtnGeo.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const mx = mPos.getX(i);
    const my = mPos.getY(i);
    const mz = mPos.getZ(i);
    const jitter = 1 + Math.sin(mx * 0.12 + mz * 0.1) * 0.22 + Math.cos(my * 0.15) * 0.12;
    mPos.setXYZ(i, mx * jitter, my, mz * jitter);
  }
  mtnGeo.computeVertexNormals();

  const mtnMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0x7c2d12 : track.groundColor,
    roughness: 0.94,
    metalness: 0.03,
  });
  const mtnInst = new THREE.InstancedMesh(mtnGeo, mtnMat, mtnCount);
  const snowCapGeo = isSnowPeaks ? new THREE.ConeGeometry(22, 32, 12) : null;
  const snowCapMat = isSnowPeaks
    ? new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82 })
    : null;
  const snowInst =
    snowCapGeo && snowCapMat ? new THREE.InstancedMesh(snowCapGeo, snowCapMat, mtnCount) : null;

  for (let i = 0; i < mtnCount; i++) {
    const a = (i / mtnCount) * Math.PI * 2;
    const r = (track.hasWater ? 440 : 350) + (i % 3) * 45;
    const h = 0.72 + (i % 5) * 0.24;
    _dummy.position.set(Math.cos(a) * r, 24 * h, Math.sin(a) * r);
    _dummy.rotation.set(0, a, 0);
    _dummy.scale.set(1.3, h, 1.3);
    _dummy.updateMatrix();
    mtnInst.setMatrixAt(i, _dummy.matrix);

    if (snowInst) {
      _dummy.position.set(Math.cos(a) * r, 46 * h, Math.sin(a) * r);
      _dummy.scale.set(1.25, h, 1.25);
      _dummy.updateMatrix();
      snowInst.setMatrixAt(i, _dummy.matrix);
    }
  }
  mtnInst.computeBoundingSphere();
  scene.add(mtnInst);
  disposables.push(mtnGeo, mtnMat);
  if (snowInst && snowCapGeo && snowCapMat) {
    snowInst.computeBoundingSphere();
    scene.add(snowInst);
    disposables.push(snowCapGeo, snowCapMat);
  }

  // 7. Animated Boost Pads on Asphalt (aligned to 3D track slope!)
  const padGeo = new THREE.BoxGeometry(4.8, 0.06, 6.8);
  disposables.push(padGeo);
  const boostPadPoints = track.boostPads.map((tNorm) => {
    const idx = Math.floor(tNorm * N) % N;
    const bp = pts[idx];
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(bp.x, bp.y + 0.045, bp.z);
    pad.rotation.order = 'YXZ';
    pad.rotation.y = Math.atan2(bp.tx, bp.tz);
    pad.rotation.x = -Math.asin(THREE.MathUtils.clamp(bp.ty, -0.45, 0.45));
    scene.add(pad);
    disposables.push(padMat);
    return { x: bp.x, y: bp.y, z: bp.z, mat: padMat };
  });

  // 8. Corner Apex Racing Clipping Zones (+10% Nitro & Apex Score)
  const apexGeo = new THREE.BoxGeometry(hw * 1.85, 0.05, 16);
  disposables.push(apexGeo);
  const apexZonePoints = track.apexZones.map((tNorm) => {
    const idx = Math.floor(tNorm * N) % N;
    const ap = pts[idx];
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.52,
      transparent: true,
      opacity: 0.32,
      roughness: 0.3,
    });
    const mesh = new THREE.Mesh(apexGeo, mat);
    mesh.position.set(ap.x, ap.y + 0.04, ap.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = Math.atan2(ap.tx, ap.tz);
    mesh.rotation.x = -Math.asin(THREE.MathUtils.clamp(ap.ty, -0.45, 0.45));
    scene.add(mesh);
    disposables.push(mat);
    return { x: ap.x, y: ap.y, z: ap.z, tCenter: tNorm, mesh, mat };
  });

  // 9. Collectible Spinning Nitro Cell Pickups
  const ringGeo = new THREE.TorusGeometry(0.95, 0.11, 8, 22);
  const coreGeo = new THREE.OctahedronGeometry(0.55, 0);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.88,
    roughness: 0.18,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: isSoftwareGl ? 0.85 : 1.02,
    roughness: 0.18,
  });
  disposables.push(ringGeo, coreGeo, ringMat, coreMat);

  const nitroCellMeshes = track.nitroCells.map((cell) => {
    const idx = Math.floor(cell.t * N) % N;
    const p = pts[idx];
    const x = p.x + p.nx * cell.offset;
    const z = p.z + p.nz * cell.offset;
    const group = new THREE.Group();
    group.position.set(x, p.y + 1.15, z);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(ring, core);
    scene.add(group);
    return { group, core, x, z, cooldown: 0 };
  });

  return {
    disposables,
    signalMats,
    turbines,
    sampleTerrainHeight,
    nitroCellMeshes,
    apexZonePoints,
    boostPadPoints,
  };
}
