import * as THREE from 'three';
import type {
  DriftCurbStyle,
  DriftLiverySpec,
  DriftTrackDef,
  DriftTrackPoint,
} from '../types/drift';

export interface DriftCarRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  steeringWheelPivot: THREE.Group | null;
  shiftLightMats: THREE.MeshStandardMaterial[];
  brakeMat: THREE.MeshStandardMaterial;
  flames: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

export interface DriftWorldRig {
  disposables: Array<{ dispose: () => void }>;
  signalMats: THREE.MeshStandardMaterial[];
  nitroCellMeshes: Array<{
    group: THREE.Group;
    core: THREE.Mesh;
    x: number;
    z: number;
    cooldown: number;
  }>;
  apexZonePoints: Array<{
    x: number;
    z: number;
    tCenter: number;
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
  }>;
  boostPadPoints: Array<{
    x: number;
    z: number;
    mat: THREE.MeshStandardMaterial;
  }>;
}

const _dummy = new THREE.Object3D();
const _tint = new THREE.Color();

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
    ctx.quadraticCurveTo(256, y0 + (Math.random() - 0.5) * 40, 340 + Math.random() * 120, y0 + (Math.random() - 0.5) * 30);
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

  // Crisp FIA outer track boundary lines
  ctx.fillStyle = '#F1F5F9';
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
  ctx.globalAlpha = 0.65;
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(253, y, 6, 30);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 44);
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
      ? ['#059669', '#F8FAFC']
      : style === 'blue-white'
        ? ['#0284C7', '#F8FAFC']
        : style === 'yellow-black'
          ? ['#FACC15', '#18181B']
          : ['#DC2626', '#F8FAFC'];

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? colA : colB;
    ctx.fillRect(0, y, 64, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 68);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createTerrainTexture(track: DriftTrackDef, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = track.groundColor;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const sz = 2 + Math.random() * 6;
    if (track.biome === 'desert') {
      ctx.fillStyle = Math.random() > 0.45 ? 'rgba(217, 119, 6, 0.14)' : 'rgba(124, 45, 18, 0.14)';
    } else if (track.biome === 'arctic') {
      ctx.fillStyle = Math.random() > 0.45 ? 'rgba(248, 250, 252, 0.25)' : 'rgba(148, 163, 184, 0.15)';
    } else if (track.biome === 'city' || track.biome === 'harbor') {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(100, 116, 139, 0.12)' : 'rgba(15, 23, 42, 0.16)';
    } else if (track.biome === 'sakura') {
      ctx.fillStyle = Math.random() > 0.85 ? 'rgba(244, 114, 182, 0.14)' : 'rgba(22, 101, 52, 0.12)';
    } else {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(34, 197, 94, 0.09)' : 'rgba(15, 23, 42, 0.11)';
    }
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
  grad.addColorStop(0.48, topHex);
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
      ctx.fillStyle = (x / sq + y / sq) % 2 === 0 ? '#F8FAFC' : '#0F172A';
      ctx.fillRect(x, y, sq, sq);
      ctx.fillRect(x, y + 100, sq, sq);
    }
  }

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 34px sans-serif';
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
      ctx.fillStyle = (x / sq + y / sq) % 2 === 0 ? '#F8FAFC' : '#0F172A';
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

  for (let y = 16; y < 500; y += 22) {
    for (let x = 14; x < 242; x += 24) {
      const lit = Math.random();
      if (lit > 0.38) {
        ctx.fillStyle = lit > 0.88 ? accentHex : lit > 0.62 ? '#FDE68A' : '#93C5FD';
      } else {
        ctx.fillStyle = '#1E293B';
      }
      ctx.fillRect(x, y, 14, 12);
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

  // Tachometer arc
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 92, 54, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();

  // Telemetry grid readout blocks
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
  grad.addColorStop(0, 'rgba(0,0,0,0.7)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an ultra-detailed GT3 Supercar rig with sculpted exterior aero,
 * hollow intake & radiator core, cross-drilled brake discs + calipers,
 * twin-5-spoke forged wheels, AND a full First-Person Cockpit interior
 * (animated GT steering wheel, digital cluster, 5 live RPM shift LEDs,
 * A-pillars, roll cage, bucket seats, and rearview mirror).
 */
export function buildDriftCarRig(
  livery: DriftLiverySpec,
  isGhost = false,
  includeCockpit = false
): DriftCarRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  const disposables: Array<{ dispose: () => void }> = [];

  const paintMat = isGhost
    ? new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.34,
        roughness: 0.25,
        metalness: 0.4,
      })
    : new THREE.MeshPhysicalMaterial({
        color: livery.bodyHex,
        metalness: 0.74,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      });

  const carbonMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: livery.trimHex,
        metalness: 0.36,
        roughness: 0.54,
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
        metalness: 0.48,
        roughness: 0.24,
      });

  // Semi-transparent glasshouse so cockpit interior is visible from inside & outside
  const glassMat = isGhost
    ? paintMat
    : new THREE.MeshPhysicalMaterial({
        color: 0x0b1324,
        metalness: 0.85,
        roughness: 0.06,
        clearcoat: 1.0,
        transparent: true,
        opacity: includeCockpit ? 0.22 : 0.42,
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
        metalness: 0.45,
        roughness: 0.28,
      });

  const tireMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.88,
        metalness: 0.08,
      });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: isGhost ? 0.4 : 1.8,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });

  // 1. Grounded Contact Shadow
  if (!isGhost) {
    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.45), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.032, 0);
    root.add(contactShadow);
    disposables.push(shadowTex, shadowMat);
  }

  // 2. Sculpted Beveled GT3 Lower Chassis Silhouette (Z+ forward)
  const sideProfile = new THREE.Shape();
  sideProfile.moveTo(-2.36, 0.27);
  sideProfile.lineTo(2.28, 0.25);
  sideProfile.lineTo(2.45, 0.43);
  sideProfile.lineTo(2.3, 0.63);
  sideProfile.lineTo(0.95, 0.81);
  sideProfile.lineTo(0.68, 0.86);
  sideProfile.lineTo(-1.74, 0.92);
  sideProfile.lineTo(-2.38, 0.88);
  sideProfile.lineTo(-2.43, 0.48);
  sideProfile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(sideProfile, {
    steps: 1,
    depth: 1.88,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -0.94);
  bodyGeo.rotateY(-Math.PI / 2);

  const chassisMesh = new THREE.Mesh(bodyGeo, paintMat);
  chassisMesh.castShadow = !isGhost;
  chassisMesh.receiveShadow = !isGhost;
  bodyPivot.add(chassisMesh);

  // 3. Sculpted Widebody Overfender Arches + Rear Brake Cooling Ducts
  const flareGeo = new THREE.BoxGeometry(0.25, 0.36, 1.08);
  const flareCoords: [number, number][] = [
    [-1.02, 1.42],
    [1.02, 1.42],
    [-1.06, -1.42],
    [1.06, -1.42],
  ];
  for (const [fx, fz] of flareCoords) {
    const flare = new THREE.Mesh(flareGeo, paintMat);
    flare.position.set(fx, 0.58, fz);
    flare.castShadow = !isGhost;
    bodyPivot.add(flare);
  }

  // 4. Tinted Wrap-Around Canopy + Sculpted Carbon Roof Cap + Roof Snorkel + Shark Fin
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.62, 0.9);
  canopyShape.lineTo(0.86, 0.82);
  canopyShape.lineTo(0.26, 1.24);
  canopyShape.lineTo(-0.82, 1.26);
  canopyShape.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    steps: 1,
    depth: 1.44,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  canopyGeo.translate(0, 0, -0.72);
  canopyGeo.rotateY(-Math.PI / 2);
  const canopyMesh = new THREE.Mesh(canopyGeo, glassMat);
  canopyMesh.position.set(0, 0.02, 0);
  canopyMesh.renderOrder = 2;
  bodyPivot.add(canopyMesh);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 1.08), carbonMat);
  roofCap.position.set(0, 1.3, -0.26);
  bodyPivot.add(roofCap);

  const roofSnorkel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.58), carbonMat);
  roofSnorkel.position.set(0, 1.36, -0.35);
  bodyPivot.add(roofSnorkel);

  const antennaFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.24), accentMat);
  antennaFin.position.set(0, 1.38, -0.78);
  antennaFin.rotation.x = -0.35;
  bodyPivot.add(antennaFin);

  // 5. Structural A-Pillars & B-Pillars (crucial for First-Person Cockpit framing!)
  for (const sx of [-0.71, 0.71]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.8), carbonMat);
    aPillar.position.set(sx, 1.06, 0.56);
    aPillar.rotation.x = 0.62;
    aPillar.rotation.y = sx < 0 ? 0.08 : -0.08;
    bodyPivot.add(aPillar);

    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 0.16), carbonMat);
    bPillar.position.set(sx, 1.08, -0.72);
    bodyPivot.add(bPillar);

    // Side Mirror Arms & Pods
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.09), carbonMat);
    mirrorArm.position.set(sx * 1.34, 0.94, 0.62);
    bodyPivot.add(mirrorArm);
    const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.16), paintMat);
    mirrorPod.position.set(sx * 1.48, 0.97, 0.6);
    bodyPivot.add(mirrorPod);
  }

  // 6. Dual Racing Stripes + Carbon Hood Louver Vents (clearly visible from 1st-person driver seat!)
  for (const sx of [-0.19, 0.19]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.025, 1.42), accentMat);
    stripe.position.set(sx, 0.78, 1.56);
    stripe.rotation.x = 0.135;
    bodyPivot.add(stripe);
  }
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.48), carbonMat);
  hoodVent.position.set(0, 0.78, 1.45);
  hoodVent.rotation.x = 0.135;
  bodyPivot.add(hoodVent);
  for (const lx of [-0.26, 0, 0.26]) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.07), alcantaraMat);
    louver.position.set(lx, 0.81, 1.45);
    louver.rotation.x = 0.25;
    bodyPivot.add(louver);
  }

  // 7. Front Radiator Grille Mesh + Chin Splitter + Side Canards + Skirts
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 0.08), alcantaraMat);
  grille.position.set(0, 0.4, 2.41);
  bodyPivot.add(grille);

  const intercooler = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 0.06), alloyMat);
  intercooler.position.set(0, 0.4, 2.39);
  bodyPivot.add(intercooler);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.08, 0.68), carbonMat);
  splitter.position.set(0, 0.23, 2.27);
  bodyPivot.add(splitter);

  for (const sx of [-1.08, 1.08]) {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.36), accentMat);
    canard.position.set(sx, 0.35, 2.15);
    canard.rotation.z = sx < 0 ? 0.25 : -0.25;
    bodyPivot.add(canard);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 2.18), carbonMat);
    skirt.position.set(sx * 1.02, 0.24, 0);
    bodyPivot.add(skirt);

    const sideScoop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.68), carbonMat);
    sideScoop.position.set(sx * 0.96, 0.64, -0.42);
    bodyPivot.add(sideScoop);
  }

  // 8. Multi-Element Swan-Neck GT3 Wing
  const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.06, 0.48), carbonMat);
  wingDeck.position.set(0, 1.4, -2.26);
  wingDeck.rotation.x = 0.09;
  wingDeck.castShadow = !isGhost;
  bodyPivot.add(wingDeck);

  const wingFlap = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.04, 0.18), accentMat);
  wingFlap.position.set(0, 1.46, -2.42);
  wingFlap.rotation.x = 0.28;
  bodyPivot.add(wingFlap);

  for (const sx of [-1.14, 1.14]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.62), accentMat);
    endplate.position.set(sx, 1.38, -2.28);
    bodyPivot.add(endplate);
  }
  for (const sx of [-0.54, 0.54]) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.22), carbonMat);
    upright.position.set(sx, 1.15, -2.18);
    upright.rotation.x = -0.22;
    bodyPivot.add(upright);
  }

  // 9. Rear Diffuser Strakes, FIA Rain Light, Tow Hook & Hollow Titanium Exhausts
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.19, 0.32), carbonMat);
  diffuser.position.set(0, 0.26, -2.38);
  bodyPivot.add(diffuser);
  for (const fx of [-0.6, -0.2, 0.2, 0.6]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.35), carbonMat);
    fin.position.set(fx, 0.24, -2.41);
    bodyPivot.add(fin);
  }

  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.06), brakeMat);
  rainLight.position.set(0, 0.34, -2.49);
  bodyPivot.add(rainLight);

  const towHook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 12), caliperMat);
  towHook.position.set(0.66, 0.36, -2.49);
  bodyPivot.add(towHook);

  const exhaustGeo = new THREE.CylinderGeometry(0.095, 0.105, 0.3, 14);
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaustBoreGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.32, 10);
  exhaustBoreGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(exhaustGeo, alloyMat);
    pipe.position.set(sx, 0.32, -2.45);
    bodyPivot.add(pipe);
    const bore = new THREE.Mesh(exhaustBoreGeo, alcantaraMat);
    bore.position.set(sx, 0.32, -2.46);
    bodyPivot.add(bore);
  }

  // 10. LED DRL Headlight Blades & Full-Width LED Tail Bar
  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.12), headMat);
    hl.position.set(sx, 0.58, 2.38);
    hl.rotation.y = sx < 0 ? 0.18 : -0.18;
    bodyPivot.add(hl);
  }
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.085, 0.09), brakeMat);
  tailBar.position.set(0, 0.74, -2.45);
  bodyPivot.add(tailBar);

  // 11. Dual-Layer Plasma Nitro Exhaust Cones
  const flames: THREE.Mesh[] = [];
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.95,
  });
  for (const sx of [-0.46, 0.46]) {
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.05, 10), outerFlameMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(sx, 0.32, -2.94);
    outer.visible = false;
    bodyPivot.add(outer);
    flames.push(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.65, 8), innerFlameMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(sx, 0.32, -2.76);
    inner.visible = false;
    bodyPivot.add(inner);
    flames.push(inner);
  }

  // 12. Full First-Person Cockpit Interior (Dashboard, Steering Wheel, Shift LEDs, Roll Cage, Bucket Seats)
  let steeringWheelPivot: THREE.Group | null = null;
  const shiftLightMats: THREE.MeshStandardMaterial[] = [];

  if (!isGhost) {
    const driverX = 0.32; // Left-hand drive (+X is left when +Z is forward)

    // Alcantara Dashboard Cowl + Instrument Binnacle
    const dashMain = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 0.44), alcantaraMat);
    dashMain.position.set(0, 0.8, 0.56);
    bodyPivot.add(dashMain);

    const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.24), carbonMat);
    binnacle.position.set(driverX, 0.91, 0.46);
    bodyPivot.add(binnacle);

    // Bucket Seat Headrests & Center Console Tunnel
    const consoleTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 1.05), carbonMat);
    consoleTunnel.position.set(0, 0.56, 0.05);
    bodyPivot.add(consoleTunnel);

    for (const sx of [driverX, -driverX]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.14), alcantaraMat);
      seatBack.position.set(sx, 0.72, -0.32);
      seatBack.rotation.x = -0.15;
      bodyPivot.add(seatBack);
    }

    // Interior Tubular Roll Cage Bars & Rearview Mirror
    const mirrorMount = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.04), carbonMat);
    mirrorMount.position.set(0, 1.18, 0.34);
    bodyPivot.add(mirrorMount);

    const hoopBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.32, 8), accentMat);
    hoopBar.rotation.z = Math.PI / 2;
    hoopBar.position.set(0, 1.21, -0.42);
    bodyPivot.add(hoopBar);

    if (includeCockpit) {
      // Digital Dash Display Screen
      const dashTex = createCockpitDashTexture(livery.accentHex);
      const dashScreenMat = new THREE.MeshBasicMaterial({ map: dashTex });
      const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.11), dashScreenMat);
      dashScreen.position.set(driverX, 0.9, 0.335);
      dashScreen.rotation.y = Math.PI; // Face backward (-Z) toward driver eye!
      dashScreen.rotation.x = 0.15;
      bodyPivot.add(dashScreen);
      disposables.push(dashTex, dashScreenMat);

      // 5 Live Shift-Light LEDs above Gauge Cluster
      const ledColors = [0x10b981, 0x10b981, 0xf59e0b, 0xef4444, 0x38bdf8];
      const ledGeo = new THREE.BoxGeometry(0.042, 0.02, 0.02);
      disposables.push(ledGeo);
      for (let i = 0; i < 5; i++) {
        const lmat = new THREE.MeshStandardMaterial({
          color: ledColors[i],
          emissive: ledColors[i],
          emissiveIntensity: 0.15,
          roughness: 0.2,
        });
        shiftLightMats.push(lmat);
        disposables.push(lmat);
        const led = new THREE.Mesh(ledGeo, lmat);
        led.position.set(driverX - 0.11 + i * 0.055, 0.97, 0.345);
        bodyPivot.add(led);
      }

      // Steering Column + Animated GT3 Butterfly Steering Wheel
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.24, 10), carbonMat);
      column.rotation.x = Math.PI / 2 - 0.24;
      column.position.set(driverX, 0.84, 0.34);
      bodyPivot.add(column);

      steeringWheelPivot = new THREE.Group();
      steeringWheelPivot.position.set(driverX, 0.87, 0.24);
      steeringWheelPivot.rotation.x = -0.24;

      const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.021, 8, 22), alcantaraMat);
      steeringWheelPivot.add(wheelRim);

      // Top 12-o'clock centering stripe
      const centerMark = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.048, 0.046), accentMat);
      centerMark.position.set(0, 0.145, 0);
      steeringWheelPivot.add(centerMark);

      // Horizontal Carbon Spokes + Center Hub + Shift Paddles
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.038, 0.024), carbonMat);
      steeringWheelPivot.add(hBar);
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.024), carbonMat);
      vBar.position.set(0, -0.06, 0);
      steeringWheelPivot.add(vBar);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.036, 12), alloyMat);
      hub.rotation.x = Math.PI / 2;
      steeringWheelPivot.add(hub);

      for (const px of [-0.1, 0.1]) {
        const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.095, 0.014), alloyMat);
        paddle.position.set(px, 0.02, 0.03);
        steeringWheelPivot.add(paddle);
      }

      bodyPivot.add(steeringWheelPivot);
    }
  }

  // 13. Multi-Part Grounded Wheels (Tire + Forged Twin-5-Spoke Rim + Drilled Rotor & Red Caliper)
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];

  const tireGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.33, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const rimBarrelGeo = new THREE.CylinderGeometry(0.275, 0.275, 0.34, 18);
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.355, 0.49, 0.036);
  const capGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.365, 10);
  capGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(0.225, 0.225, 0.06, 14);
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(0.11, 0.18, 0.14);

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
      caliper.position.set(wx < 0 ? 0.04 : -0.04, 0.07, -0.12);
      steerPivot.add(caliper);
    }

    const rollGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !isGhost;
    rollGroup.add(tire);

    const rimBarrel = new THREE.Mesh(rimBarrelGeo, carbonMat);
    rollGroup.add(rimBarrel);

    // Forged Twin-Spoke Star Pattern
    for (let s = 0; s < 5; s++) {
      const a = (s * Math.PI) / 5;
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.rotation.x = a;
      rollGroup.add(spoke);
    }

    const lugCap = new THREE.Mesh(capGeo, accentMat);
    rollGroup.add(lugCap);

    if (!isGhost) {
      const rotor = new THREE.Mesh(rotorGeo, alloyMat);
      rotor.position.set(wx < 0 ? 0.05 : -0.05, 0, 0);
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
    wheels,
    frontSteerPivots,
    steeringWheelPivot,
    shiftLightMats,
    brakeMat,
    flames,
    disposables,
  };
}

/**
 * Builds track guardrails, start gantry with live signal lights, pit garage & control tower,
 * grandstands, corner chevrons, tire barriers, biome-specific realistic scenery
 * (ocean water, skyscrapers, red-rock mesas, snow peaks, sakura trees), apex zones, and nitro cells.
 */
export function buildDriftEnvironment(
  scene: THREE.Scene,
  track: DriftTrackDef,
  pts: DriftTrackPoint[],
  maxAniso: number,
  isSoftwareGl: boolean
): DriftWorldRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const N = pts.length;
  const hw = track.roadHalfWidth;

  // 0. Ocean / Bay / Fjord Water Plane (on coastal, harbor, arctic, city tracks)
  if (track.hasWater) {
    const waterColor =
      track.biome === 'arctic'
        ? 0x0f3b4a
        : track.biome === 'city'
          ? 0x081529
          : 0x0a3d52;
    const waterMat = new THREE.MeshStandardMaterial({
      color: waterColor,
      roughness: 0.16,
      metalness: 0.72,
    });
    const waterGeo = new THREE.PlaneGeometry(1800, 1800);
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = -0.75;
    scene.add(waterMesh);
    disposables.push(waterGeo, waterMat);

    // Coastal Concrete Seawall Ring bounding the circuit island
    const wallGeo = new THREE.CylinderGeometry(246, 250, 1.4, 64, 1, true);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.y = -0.35;
    scene.add(wallMesh);
    disposables.push(wallGeo, wallMat);
  }

  // 1. Checkered Start/Finish Line + Staggered Grid Boxes painted flush on asphalt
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
  startLine.position.set(p0.x, 0.032, p0.z);
  startLine.rotation.y = startYaw;
  scene.add(startLine);
  disposables.push(lineTex, lineMat, lineGeo);

  // Starting Grid Boxes
  const gridBoxGeo = new THREE.PlaneGeometry(2.3, 4.4);
  gridBoxGeo.rotateX(-Math.PI / 2);
  const gridBoxMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.48,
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
      0.031,
      p0.z + p0.nz * lat + p0.tz * along
    );
    box.rotation.y = startYaw;
    scene.add(box);
  }

  // 2. Continuous Steel Guardrail Ribbons along left/right barriers
  const railPositions: number[] = [];
  const railNormals: number[] = [];
  const railIndices: number[] = [];
  const railOffset = hw + 2.25;

  for (let i = 0; i <= N; i++) {
    const p = pts[i % N];
    for (const side of [-1, 1]) {
      const rx = p.x + p.nx * side * railOffset;
      const rz = p.z + p.nz * side * railOffset;
      railPositions.push(rx, 0.58, rz);
      railPositions.push(rx, 1.05, rz);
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

  // Guardrail Posts (Instanced)
  const postCount = Math.floor(N / 4) * 2;
  const postGeo = new THREE.BoxGeometry(0.3, 1.15, 0.3);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.4 });
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  let pIdx = 0;
  for (let i = 0; i < N && pIdx + 1 < postCount; i += 4) {
    const p = pts[i];
    const yaw = Math.atan2(p.tx, p.tz);
    for (const side of [-1, 1]) {
      _dummy.position.set(p.x + p.nx * side * (railOffset + 0.16), 0.56, p.z + p.nz * side * (railOffset + 0.16));
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      postInst.setMatrixAt(pIdx++, _dummy.matrix);
    }
  }
  postInst.computeBoundingSphere();
  scene.add(postInst);
  disposables.push(postGeo, postMat);

  // 3. Overhead Start/Finish Gantry + 5 LED Signal Lights + Grandstand + Pit Lane Paddock Complex
  const gantry = new THREE.Group();
  gantry.position.set(p0.x, 0, p0.z);
  gantry.rotation.y = startYaw;

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });
  const bannerTex = createCheckeredBannerTexture(track.name, track.accentHex, maxAniso);
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.4, metalness: 0.15 });
  disposables.push(trussMat, bannerTex, bannerMat);

  for (const sx of [-hw - 1.9, hw + 1.9]) {
    const legGeo = new THREE.BoxGeometry(1.1, 8.6, 1.1);
    const leg = new THREE.Mesh(legGeo, trussMat);
    leg.position.set(sx, 4.3, 0);
    gantry.add(leg);
    disposables.push(legGeo);
  }
  const topBeamGeo = new THREE.BoxGeometry(hw * 2 + 4.8, 1.8, 1.3);
  const topBeam = new THREE.Mesh(topBeamGeo, bannerMat);
  topBeam.position.set(0, 7.8, 0);
  gantry.add(topBeam);
  disposables.push(topBeamGeo);

  // 5 Race Signal Lights Pod
  const signalMats: THREE.MeshStandardMaterial[] = [];
  const podGeo = new THREE.BoxGeometry(5.2, 0.82, 0.55);
  const pod = new THREE.Mesh(podGeo, trussMat);
  pod.position.set(0, 6.4, 0.45);
  gantry.add(pod);
  disposables.push(podGeo);

  const lampGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.2, 12);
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
    lamp.position.set(-1.7 + i * 0.85, 6.4, 0.74);
    gantry.add(lamp);
  }

  // Grandstand on one side + Pit Garage & Race Control Tower on opposite side!
  const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.25 });
  const roofMat = new THREE.MeshStandardMaterial({ color: track.accentHex, roughness: 0.45, metalness: 0.4 });
  const paddockMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.3 });
  const glassBayMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.25,
    metalness: 0.8,
    roughness: 0.15,
  });
  disposables.push(standMat, roofMat, paddockMat, glassBayMat);

  // Tiered Spectator Grandstand (+1 side)
  const standGroup = new THREE.Group();
  standGroup.position.set(hw + 12, 0, -4);
  standGroup.rotation.y = -Math.PI / 2;
  for (let tier = 0; tier < 4; tier++) {
    const tGeo = new THREE.BoxGeometry(38, 1.3, 2.2);
    const tMesh = new THREE.Mesh(tGeo, standMat);
    tMesh.position.set(0, 0.65 + tier * 1.3, -tier * 2.0);
    standGroup.add(tMesh);
    disposables.push(tGeo);
  }
  const canopyGeo = new THREE.BoxGeometry(39, 0.35, 9.2);
  const canopy = new THREE.Mesh(canopyGeo, roofMat);
  canopy.position.set(0, 7.6, -3.2);
  canopy.rotation.x = 0.12;
  standGroup.add(canopy);
  disposables.push(canopyGeo);
  gantry.add(standGroup);

  // Pit Garage Bays + Race Control Tower (-1 side)
  const pitBuildingGeo = new THREE.BoxGeometry(8.5, 5.2, 42);
  const pitBuilding = new THREE.Mesh(pitBuildingGeo, paddockMat);
  pitBuilding.position.set(-(hw + 11.5), 2.6, -4);
  gantry.add(pitBuilding);

  const pitRoofGeo = new THREE.BoxGeometry(9.2, 0.4, 43);
  const pitRoof = new THREE.Mesh(pitRoofGeo, roofMat);
  pitRoof.position.set(-(hw + 11.5), 5.3, -4);
  gantry.add(pitRoof);

  const controlTowerGeo = new THREE.BoxGeometry(6.5, 13.5, 7.5);
  const controlTower = new THREE.Mesh(controlTowerGeo, trussMat);
  controlTower.position.set(-(hw + 12.5), 6.75, 4);
  gantry.add(controlTower);

  const towerGlassGeo = new THREE.BoxGeometry(6.8, 2.6, 7.8);
  const towerGlass = new THREE.Mesh(towerGlassGeo, glassBayMat);
  towerGlass.position.set(-(hw + 12.5), 11.2, 4);
  gantry.add(towerGlass);
  disposables.push(pitBuildingGeo, pitRoofGeo, controlTowerGeo, towerGlassGeo);

  scene.add(gantry);

  // 4. Corner Chevron Signs & FIA Tire Barrier Walls at Sharp Turns
  const chevronTex = createChevronSignTexture(track.accentHex, maxAniso);
  const chevronMat = new THREE.MeshStandardMaterial({
    map: chevronTex,
    emissive: track.accentHex,
    emissiveMap: chevronTex,
    emissiveIntensity: 0.72,
    roughness: 0.4,
  });
  const signGeo = new THREE.BoxGeometry(4.4, 2.1, 0.22);
  disposables.push(chevronTex, chevronMat, signGeo);

  const cornerChevrons: Array<{ x: number; z: number; yaw: number }> = [];
  const tireBarriers: Array<{ x: number; z: number; yaw: number }> = [];
  for (let i = 0; i < N; i += 6) {
    const pPrev = pts[(i - 4 + N) % N];
    const pNext = pts[(i + 4) % N];
    const cross = pPrev.tx * pNext.tz - pPrev.tz * pNext.tx;
    if (Math.abs(cross) > 0.22) {
      const side = cross > 0 ? 1 : -1;
      const p = pts[i];
      cornerChevrons.push({
        x: p.x + p.nx * side * (hw + 4.4),
        z: p.z + p.nz * side * (hw + 4.4),
        yaw: Math.atan2(-p.nx * side, -p.nz * side),
      });
      tireBarriers.push({
        x: p.x + p.nx * side * (hw + 2.95),
        z: p.z + p.nz * side * (hw + 2.95),
        yaw: Math.atan2(p.tx, p.tz),
      });
    }
  }
  if (cornerChevrons.length > 0) {
    const chevronInst = new THREE.InstancedMesh(signGeo, chevronMat, cornerChevrons.length);
    cornerChevrons.forEach((c, idx) => {
      _dummy.position.set(c.x, 2.1, c.z);
      _dummy.rotation.set(0, c.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      chevronInst.setMatrixAt(idx, _dummy.matrix);
    });
    chevronInst.computeBoundingSphere();
    scene.add(chevronInst);
  }
  if (tireBarriers.length > 0) {
    const barrierGeo = new THREE.BoxGeometry(1.1, 1.0, 5.2);
    const barrierMat = new THREE.MeshStandardMaterial({
      color: track.curbStyle === 'yellow-black' ? 0xfacc15 : 0xdc2626,
      roughness: 0.78,
    });
    const barrierInst = new THREE.InstancedMesh(barrierGeo, barrierMat, tireBarriers.length);
    tireBarriers.forEach((b, idx) => {
      _dummy.position.set(b.x, 0.5, b.z);
      _dummy.rotation.set(0, b.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      barrierInst.setMatrixAt(idx, _dummy.matrix);
    });
    barrierInst.computeBoundingSphere();
    scene.add(barrierInst);
    disposables.push(barrierGeo, barrierMat);
  }

  // 5. Trackside Floodlight Pylons
  const pylonCount = Math.floor(N / 12);
  const poleGeo = new THREE.CylinderGeometry(0.14, 0.22, 8.2, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.3 });
  const headGeo = new THREE.BoxGeometry(1.6, 0.42, 0.75);
  const headMat = new THREE.MeshStandardMaterial({
    color: track.accentHex,
    emissive: track.accentHex,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, pylonCount);
  const lampHeadInst = new THREE.InstancedMesh(headGeo, headMat, pylonCount);
  let pyIdx = 0;
  for (let i = 0; i < N && pyIdx < pylonCount; i += 12) {
    const p = pts[i];
    const yaw = Math.atan2(p.nx, p.nz);
    const lx = p.x - p.nx * (hw + 4.2);
    const lz = p.z - p.nz * (hw + 4.2);
    _dummy.position.set(lx, 4.1, lz);
    _dummy.rotation.set(0, yaw, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    poleInst.setMatrixAt(pyIdx, _dummy.matrix);

    _dummy.position.set(lx + p.nx * 0.75, 8.2, lz + p.nz * 0.75);
    _dummy.rotation.set(0.25, yaw, 0);
    _dummy.updateMatrix();
    lampHeadInst.setMatrixAt(pyIdx, _dummy.matrix);
    pyIdx++;
  }
  poleInst.computeBoundingSphere();
  lampHeadInst.computeBoundingSphere();
  scene.add(poleInst, lampHeadInst);
  disposables.push(poleGeo, poleMat, headGeo, headMat);

  // 6. Biome-Specific Realistic Scenery Props + Skyline Towers / Mesas / Snow Mountains
  const minClearSq = (hw + 14.5) * (hw + 14.5);
  const isClearOfTrack = (x: number, z: number) => {
    for (let i = 0; i < N; i += 2) {
      const dx = x - pts[i].x;
      const dz = z - pts[i].z;
      if (dx * dx + dz * dz < minClearSq) return false;
    }
    return true;
  };

  if (track.biome === 'city' || track.biome === 'harbor') {
    // Realistic Illuminated City & Marina Skyline Towers
    const bldgCount = 46;
    const facadeTex = createBuildingFacadeTexture(track.accentHex, maxAniso);
    const bldgGeo = new THREE.BoxGeometry(14, 1, 14);
    const bldgMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      emissive: 0xffffff,
      emissiveMap: facadeTex,
      emissiveIntensity: track.biome === 'city' ? 0.85 : 0.42,
      roughness: 0.45,
      metalness: 0.4,
    });
    const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);
    let placedBldgs = 0;
    let attempts = 0;
    while (placedBldgs < bldgCount && attempts < 1000) {
      attempts++;
      const angle = attempts * 1.6180339 * Math.PI * 2;
      const rad = 52 + ((attempts * 83) % 185);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearOfTrack(x, z)) continue;
      const h = track.biome === 'city' ? 28 + (attempts % 55) : 16 + (attempts % 32);
      const w = 0.85 + (attempts % 5) * 0.16;
      _dummy.position.set(x, h * 0.5, z);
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

  // Biome Trees / Palms / Sakura / Pines
  const foliageCount = track.biome === 'city' ? 50 : track.biome === 'desert' ? 40 : 160;
  const isPalm = track.biome === 'coastal' || track.biome === 'harbor';
  const isSakura = track.biome === 'sakura';
  const isDesert = track.biome === 'desert';

  const treeTrunkGeo = new THREE.CylinderGeometry(0.2, 0.36, 4.4, 7);
  const treeCrownGeo = isPalm
    ? new THREE.DodecahedronGeometry(2.5, 0)
    : isSakura
      ? new THREE.DodecahedronGeometry(2.4, 1)
      : new THREE.ConeGeometry(2.2, 6.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x452b1a, roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({
    color: isSakura
      ? 0xf9a8d4
      : isPalm
        ? 0x15803d
        : isDesert
          ? 0x4d7c0f
          : track.biome === 'arctic'
            ? 0x1e3a3a
            : 0x065f46,
    roughness: 0.85,
  });

  const trunkInst = new THREE.InstancedMesh(treeTrunkGeo, trunkMat, foliageCount);
  const crownInst = new THREE.InstancedMesh(treeCrownGeo, crownMat, foliageCount);

  let placedTrees = 0;
  let attempts = 0;
  while (placedTrees < foliageCount && attempts < 1400) {
    attempts++;
    const angle = attempts * 1.6180339 * Math.PI * 2;
    const rad = 32 + ((attempts * 73) % 195);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (!isClearOfTrack(x, z)) continue;

    const sc = 0.85 + (attempts % 31) * 0.013;
    _dummy.position.set(x, 2.1 * sc, z);
    _dummy.rotation.set(isPalm ? 0.1 : 0, angle, 0);
    _dummy.scale.set(sc, sc, sc);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, _dummy.matrix);

    _dummy.position.set(x, (isPalm ? 4.4 : isSakura ? 4.6 : 5.3) * sc, z);
    _dummy.scale.set(
      sc * (isPalm ? 1.35 : isSakura ? 1.15 : 1),
      sc * (isPalm ? 0.42 : isSakura ? 0.78 : 1),
      sc * (isPalm ? 1.35 : isSakura ? 1.15 : 1)
    );
    _dummy.updateMatrix();
    crownInst.setMatrixAt(placedTrees, _dummy.matrix);

    if (isSakura) {
      _tint.setHSL(0.93 + (placedTrees % 4) * 0.015, 0.78, 0.74 + (placedTrees % 5) * 0.03);
    } else if (track.biome === 'arctic') {
      _tint.setHSL(0.46, 0.25, placedTrees % 3 === 0 ? 0.62 : 0.22);
    } else {
      _tint.setHSL(isPalm ? 0.36 : 0.41, 0.55, 0.24 + (placedTrees % 7) * 0.025);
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
  disposables.push(treeTrunkGeo, treeCrownGeo, trunkMat, crownMat);

  // Biome Rocks / Sandstone Mesas
  const rockCount = isDesert ? 75 : 55;
  const rockGeo = isDesert
    ? new THREE.CylinderGeometry(3.2, 5.2, 7.5, 7)
    : new THREE.DodecahedronGeometry(2.6, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0x9a3412 : track.biome === 'arctic' ? 0x64748b : 0x475569,
    roughness: 0.9,
    metalness: 0.05,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let placedRocks = 0;
  attempts = 0;
  while (placedRocks < rockCount && attempts < 1000) {
    attempts++;
    const angle = attempts * 2.39996;
    const rad = 44 + ((attempts * 97) % 190);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (!isClearOfTrack(x, z)) continue;
    const sc = 0.85 + (attempts % 19) * 0.1;
    _dummy.position.set(x, isDesert ? sc * 3.4 : sc * 1.1, z);
    _dummy.rotation.set(isDesert ? 0 : attempts * 0.3, attempts * 0.7, 0);
    _dummy.scale.set(sc * 1.25, sc * (isDesert ? 1.8 : 0.95), sc);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, _dummy.matrix);
    _tint.setHSL(isDesert ? 0.045 : 0.6, isDesert ? 0.62 : 0.12, 0.24 + (placedRocks % 6) * 0.03);
    rockInst.setColorAt(placedRocks, _tint);
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.computeBoundingSphere();
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  scene.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // Distant Mountain / Mesa / Snow-Peak Silhouette Ring (unless pure ocean horizon on coastal/harbor/city)
  const mtnCount = 34;
  const isSnowPeaks = track.biome === 'alpine' || track.biome === 'arctic' || track.biome === 'sakura';
  const mtnGeo = isDesert
    ? new THREE.CylinderGeometry(24, 46, 54, 6)
    : new THREE.ConeGeometry(44, 76, 6);
  const mtnMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0x7c2d12 : track.groundColor,
    roughness: 0.95,
    metalness: 0.04,
  });
  const mtnInst = new THREE.InstancedMesh(mtnGeo, mtnMat, mtnCount);
  const snowCapGeo = isSnowPeaks ? new THREE.ConeGeometry(18, 30, 6) : null;
  const snowCapMat = isSnowPeaks
    ? new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 })
    : null;
  const snowInst =
    snowCapGeo && snowCapMat ? new THREE.InstancedMesh(snowCapGeo, snowCapMat, mtnCount) : null;

  for (let i = 0; i < mtnCount; i++) {
    const a = (i / mtnCount) * Math.PI * 2;
    const r = (track.hasWater ? 420 : 340) + (i % 3) * 45;
    const h = 0.75 + (i % 5) * 0.24;
    _dummy.position.set(Math.cos(a) * r, 26 * h, Math.sin(a) * r);
    _dummy.rotation.set(0, a, 0);
    _dummy.scale.set(1.25, h, 1.25);
    _dummy.updateMatrix();
    mtnInst.setMatrixAt(i, _dummy.matrix);

    if (snowInst) {
      _dummy.position.set(Math.cos(a) * r, 48 * h, Math.sin(a) * r);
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

  // 7. Animated Boost Pads on Asphalt
  const padGeo = new THREE.BoxGeometry(4.8, 0.06, 6.8);
  disposables.push(padGeo);
  const boostPadPoints = track.boostPads.map((tNorm) => {
    const idx = Math.floor(tNorm * N) % N;
    const bp = pts[idx];
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(bp.x, 0.045, bp.z);
    pad.rotation.y = Math.atan2(bp.tx, bp.tz);
    scene.add(pad);
    disposables.push(padMat);
    return { x: bp.x, z: bp.z, mat: padMat };
  });

  // 8. Glowing Apex Drift Clipping Zones (x2 Drift Points!)
  const apexGeo = new THREE.BoxGeometry(hw * 1.85, 0.05, 16);
  disposables.push(apexGeo);
  const apexZonePoints = track.apexZones.map((tNorm) => {
    const idx = Math.floor(tNorm * N) % N;
    const ap = pts[idx];
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.48,
      roughness: 0.25,
    });
    const mesh = new THREE.Mesh(apexGeo, mat);
    mesh.position.set(ap.x, 0.04, ap.z);
    mesh.rotation.y = Math.atan2(ap.tx, ap.tz);
    scene.add(mesh);
    disposables.push(mat);
    return { x: ap.x, z: ap.z, tCenter: tNorm, mesh, mat };
  });

  // 9. Collectible Spinning Nitro Cell Pickups
  const ringGeo = new THREE.TorusGeometry(0.95, 0.11, 8, 20);
  const coreGeo = new THREE.OctahedronGeometry(0.55, 0);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.2,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: isSoftwareGl ? 1.0 : 1.7,
    roughness: 0.15,
  });
  disposables.push(ringGeo, coreGeo, ringMat, coreMat);

  const nitroCellMeshes = track.nitroCells.map((cell) => {
    const idx = Math.floor(cell.t * N) % N;
    const p = pts[idx];
    const x = p.x + p.nx * cell.offset;
    const z = p.z + p.nz * cell.offset;
    const group = new THREE.Group();
    group.position.set(x, 1.15, z);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(ring, core);
    scene.add(group);
    return { group, core, x, z, cooldown: 0 };
  });

  return {
    disposables,
    signalMats,
    nitroCellMeshes,
    apexZonePoints,
    boostPadPoints,
  };
}
