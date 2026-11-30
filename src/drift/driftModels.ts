import * as THREE from 'three';
import type { DriftLiverySpec, DriftTrackDef, DriftTrackPoint } from '../types/drift';

export interface DriftCarRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  brakeMat: THREE.MeshStandardMaterial;
  flames: THREE.Mesh[];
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

export function createRoadAsphaltTexture(accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1B2027';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 30);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Rubbered-in racing grooves
  ctx.fillStyle = 'rgba(10, 14, 22, 0.34)';
  ctx.fillRect(108, 0, 102, 512);
  ctx.fillRect(302, 0, 102, 512);

  // Crisp outer track boundary lines
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(14, 0, 9, 512);
  ctx.fillRect(489, 0, 9, 512);

  // Secondary inner accent pinstripe
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(28, 0, 3, 512);
  ctx.fillRect(481, 0, 3, 512);
  ctx.globalAlpha = 1;

  // Dashed centerline
  ctx.fillStyle = accentHex;
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(252, y, 8, 34);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 38);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCurbTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? '#DC2626' : '#F8FAFC';
    ctx.fillRect(0, y, 64, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 60);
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

  const isCoastal = track.id === 'coastal-twilight';
  const isCanyon = track.id === 'neon-canyon';

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const sz = 2 + Math.random() * 6;
    if (isCoastal) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(16, 185, 129, 0.08)' : 'rgba(56, 189, 248, 0.06)';
    } else if (isCanyon) {
      ctx.fillStyle = Math.random() > 0.45 ? 'rgba(217, 119, 6, 0.09)' : 'rgba(99, 102, 241, 0.07)';
    } else {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(226, 232, 240, 0.08)' : 'rgba(52, 211, 153, 0.06)';
    }
    ctx.fillRect(x, y, sz, sz);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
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
  grad.addColorStop(0.5, topHex);
  grad.addColorStop(0.88, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckeredBannerTexture(accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 512, 128);

  const sq = 16;
  for (let x = 0; x < 512; x += sq) {
    for (let y = 0; y < 32; y += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#F8FAFC' : '#0F172A';
      ctx.fillRect(x, y, sq, sq);
      ctx.fillRect(x, y + 96, sq, sq);
    }
  }

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX DRIFT CIRCUIT', 256, 65);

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

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 128, 18, 64, 128, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an extruded 12+ part GT Supercar rig with beveled aero silhouette,
 * carbon splitters/canards/diffuser, swan-neck wing, 5-spoke metallic wheels,
 * red brake calipers, LED light bars, exhaust tips, and contact shadow.
 */
export function buildDriftCarRig(livery: DriftLiverySpec, isGhost = false): DriftCarRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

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
        metalness: 0.72,
        roughness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });

  const carbonMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: livery.trimHex,
        metalness: 0.38,
        roughness: 0.56,
      });

  const accentMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: livery.accentHex,
        metalness: 0.45,
        roughness: 0.28,
      });

  const glassMat = isGhost
    ? paintMat
    : new THREE.MeshPhysicalMaterial({
        color: 0x090f1c,
        metalness: 0.9,
        roughness: 0.06,
        clearcoat: 1.0,
      });

  const alloyMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        metalness: 0.92,
        roughness: 0.16,
      });

  const caliperMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: 0xef4444,
        metalness: 0.4,
        roughness: 0.3,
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
    emissiveIntensity: isGhost ? 0.4 : 1.7,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });

  // 1. Soft Grounded Contact Shadow Plane
  if (!isGhost) {
    const shadowTex = createContactShadowTexture();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.85, 5.4),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.032, 0);
    root.add(contactShadow);
  }

  // 2. Sculpted Extruded GT Chassis Side Profile (extruded along X, rotated so Z+ is forward)
  const sideProfile = new THREE.Shape();
  sideProfile.moveTo(-2.35, 0.28); // Rear bumper bottom
  sideProfile.lineTo(2.26, 0.26); // Underbody flat floor
  sideProfile.lineTo(2.42, 0.44); // Sharp nose lip
  sideProfile.lineTo(2.28, 0.64); // Front hood leading edge
  sideProfile.lineTo(0.95, 0.82); // Hood slope to cowl
  sideProfile.lineTo(0.32, 1.24); // Fastback windshield rake
  sideProfile.lineTo(-0.78, 1.26); // Roofline
  sideProfile.lineTo(-1.72, 0.94); // Fastback rear glass deck
  sideProfile.lineTo(-2.38, 0.88); // Kammback ducktail edge
  sideProfile.lineTo(-2.42, 0.48); // Rear fascia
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
  bodyGeo.rotateY(-Math.PI / 2); // Extrusion depth is along X; profile X maps to +Z forward!

  const chassisMesh = new THREE.Mesh(bodyGeo, paintMat);
  chassisMesh.castShadow = !isGhost;
  chassisMesh.receiveShadow = !isGhost;
  bodyPivot.add(chassisMesh);

  // 3. Sculpted Widebody Overfender Arches (4 haunches)
  const flareGeo = new THREE.BoxGeometry(0.24, 0.36, 1.06);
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

  // 4. Tinted Wrap-Around Glasshouse Canopy + Louvers
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.62, 0.9);
  canopyShape.lineTo(0.9, 0.82);
  canopyShape.lineTo(0.3, 1.23);
  canopyShape.lineTo(-0.78, 1.25);
  canopyShape.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    steps: 1,
    depth: 1.46,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  canopyGeo.translate(0, 0, -0.73);
  canopyGeo.rotateY(-Math.PI / 2);
  const canopyMesh = new THREE.Mesh(canopyGeo, glassMat);
  canopyMesh.position.set(0, 0.02, 0);
  bodyPivot.add(canopyMesh);

  // Roof Aero Scoop + Carbon Roof Cap
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 1.08), carbonMat);
  roofCap.position.set(0, 1.31, -0.22);
  bodyPivot.add(roofCap);

  // 5. Dual Racing Stripes + Hood Vent
  for (const sx of [-0.2, 0.2]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 1.35), accentMat);
    stripe.position.set(sx, 0.8, 1.56);
    stripe.rotation.x = 0.14;
    bodyPivot.add(stripe);
  }
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.42), carbonMat);
  hoodVent.position.set(0, 0.8, 1.42);
  hoodVent.rotation.x = 0.14;
  bodyPivot.add(hoodVent);

  // 6. Front Carbon Chin Splitter & Side Aero Canards
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.08, 0.65), carbonMat);
  splitter.position.set(0, 0.24, 2.26);
  bodyPivot.add(splitter);

  for (const sx of [-1.08, 1.08]) {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.34), accentMat);
    canard.position.set(sx, 0.36, 2.15);
    canard.rotation.z = sx < 0 ? 0.25 : -0.25;
    bodyPivot.add(canard);

    // Side Skirts + Accent Blade
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 2.15), carbonMat);
    skirt.position.set(sx * 1.02, 0.24, 0);
    bodyPivot.add(skirt);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.65), carbonMat);
    blade.position.set(sx * 0.96, 0.64, -0.42);
    bodyPivot.add(blade);

    // Side Mirrors
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.1), carbonMat);
    mirrorArm.position.set(sx * 0.95, 0.94, 0.68);
    bodyPivot.add(mirrorArm);
    const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), paintMat);
    mirrorPod.position.set(sx * 1.06, 0.97, 0.65);
    bodyPivot.add(mirrorPod);
  }

  // 7. Swan-Neck GT Wing + Endplates
  const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.06, 0.46), carbonMat);
  wingDeck.position.set(0, 1.38, -2.26);
  wingDeck.rotation.x = 0.09;
  wingDeck.castShadow = !isGhost;
  bodyPivot.add(wingDeck);

  for (const sx of [-1.12, 1.12]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.56), accentMat);
    endplate.position.set(sx, 1.36, -2.26);
    bodyPivot.add(endplate);
  }
  for (const sx of [-0.54, 0.54]) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.22), carbonMat);
    upright.position.set(sx, 1.14, -2.18);
    upright.rotation.x = -0.22;
    bodyPivot.add(upright);
  }

  // 8. Rear Diffuser Strakes + Twin Titanium Exhaust Pipes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, 0.3), carbonMat);
  diffuser.position.set(0, 0.26, -2.38);
  bodyPivot.add(diffuser);
  for (const fx of [-0.6, -0.2, 0.2, 0.6]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.34), carbonMat);
    fin.position.set(fx, 0.24, -2.4);
    bodyPivot.add(fin);
  }

  const exhaustGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.28, 12);
  exhaustGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(exhaustGeo, alloyMat);
    pipe.position.set(sx, 0.32, -2.44);
    bodyPivot.add(pipe);
  }

  // 9. LED DRL Headlights & Full-Width LED Tail Bar
  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.12), headMat);
    hl.position.set(sx, 0.58, 2.38);
    hl.rotation.y = sx < 0 ? 0.16 : -0.16;
    bodyPivot.add(hl);
  }
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.09, 0.09), brakeMat);
  tailBar.position.set(0, 0.74, -2.45);
  bodyPivot.add(tailBar);

  // 10. Dual Plasma Nitro Exhaust Cones (Outer Cyan + Inner White Core)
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
    outer.position.set(sx, 0.32, -2.92);
    outer.visible = false;
    bodyPivot.add(outer);
    flames.push(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.65, 8), innerFlameMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(sx, 0.32, -2.74);
    inner.visible = false;
    bodyPivot.add(inner);
    flames.push(inner);
  }

  // 11. Multi-Part Grounded Wheels (Tire + 5-Spoke Alloy Rim + Brake Rotor & Red Caliper)
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];

  const tireGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.32, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimBarrelGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.33, 16);
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.35, 0.48, 0.055);
  const capGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.36, 10);
  capGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14);
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(0.11, 0.17, 0.13);

  const wheelCoords: [number, number, boolean][] = [
    [-1.04, 1.42, true],
    [1.04, 1.42, true],
    [-1.06, -1.42, false],
    [1.06, -1.42, false],
  ];

  for (const [wx, wz, isFront] of wheelCoords) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, 0.41, wz);

    // Non-rotating brake caliper mounted on knuckle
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

    // 5-Spoke Metallic Alloy Pattern
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.rotation.x = (s * Math.PI) / 5;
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

  return { root, bodyPivot, wheels, frontSteerPivots, brakeMat, flames };
}

/**
 * Builds track guardrails, start gantry with live signal lights, grandstands,
 * corner chevrons, biome scenery, apex drift zones, and nitro pickups.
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

  // 1. Continuous Steel Guardrail Ribbons along left/right barriers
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
      // Left ribbon
      railIndices.push(b, b + 1, b + 4, b + 1, b + 5, b + 4);
      // Right ribbon
      railIndices.push(b + 2, b + 6, b + 3, b + 3, b + 6, b + 7);
    }
  }
  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
  railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNormals, 3));
  railGeo.setIndex(railIndices);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.8,
    roughness: 0.28,
    side: THREE.DoubleSide,
  });
  const railMesh = new THREE.Mesh(railGeo, railMat);
  scene.add(railMesh);
  disposables.push(railGeo, railMat);

  // Guardrail Posts (Instanced)
  const postCount = Math.floor(N / 4) * 2;
  const postGeo = new THREE.BoxGeometry(0.32, 1.15, 0.32);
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

  // 2. Sculpted Overhead Race Gantry + 5 LED Start Lights + Twin Grandstands
  const p0 = pts[0];
  const startYaw = Math.atan2(p0.tx, p0.tz);
  const gantry = new THREE.Group();
  gantry.position.set(p0.x, 0, p0.z);
  gantry.rotation.y = startYaw;

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });
  const bannerTex = createCheckeredBannerTexture(track.accentHex, maxAniso);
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

  // Twin Grandstands beside Start Straight
  const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.25 });
  const roofMat = new THREE.MeshStandardMaterial({ color: track.accentHex, roughness: 0.45, metalness: 0.4 });
  disposables.push(standMat, roofMat);
  for (const side of [-1, 1]) {
    const standGroup = new THREE.Group();
    standGroup.position.set(side * (hw + 12), 0, -4);
    standGroup.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;

    for (let tier = 0; tier < 4; tier++) {
      const tGeo = new THREE.BoxGeometry(36, 1.3, 2.2);
      const tMesh = new THREE.Mesh(tGeo, standMat);
      tMesh.position.set(0, 0.65 + tier * 1.3, -tier * 2.0);
      standGroup.add(tMesh);
      disposables.push(tGeo);
    }
    const canopyGeo = new THREE.BoxGeometry(37, 0.35, 9.2);
    const canopy = new THREE.Mesh(canopyGeo, roofMat);
    canopy.position.set(0, 7.6, -3.2);
    canopy.rotation.x = 0.12;
    standGroup.add(canopy);
    disposables.push(canopyGeo);
    gantry.add(standGroup);
  }
  scene.add(gantry);

  // 3. Corner Chevron Signs at Sharp Turns + Trackside Floodlight Pylons
  const chevronTex = createChevronSignTexture(track.accentHex, maxAniso);
  const chevronMat = new THREE.MeshStandardMaterial({
    map: chevronTex,
    emissive: track.accentHex,
    emissiveMap: chevronTex,
    emissiveIntensity: 0.7,
    roughness: 0.4,
  });
  const signGeo = new THREE.BoxGeometry(4.4, 2.1, 0.22);
  disposables.push(chevronTex, chevronMat, signGeo);

  const cornerChevrons: Array<{ x: number; z: number; yaw: number }> = [];
  for (let i = 0; i < N; i += 8) {
    const pPrev = pts[(i - 4 + N) % N];
    const pNext = pts[(i + 4) % N];
    const cross = pPrev.tx * pNext.tz - pPrev.tz * pNext.tx;
    if (Math.abs(cross) > 0.24) {
      const side = cross > 0 ? 1 : -1;
      const p = pts[i];
      cornerChevrons.push({
        x: p.x + p.nx * side * (hw + 4.4),
        z: p.z + p.nz * side * (hw + 4.4),
        yaw: Math.atan2(-p.nx * side, -p.nz * side),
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

  // Trackside Light Towers (Multi-part instanced poles + lamps)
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

  // 4. Biome Scenery Props + Distant Perimeter Mountain Ring
  const foliageCount = 150;
  const rockCount = 70;
  const isCanyon = track.id === 'neon-canyon';
  const isCoastal = track.id === 'coastal-twilight';

  const treeTrunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 4.2, 7);
  const treeCrownGeo = isCoastal
    ? new THREE.DodecahedronGeometry(2.3, 0)
    : new THREE.ConeGeometry(2.2, 6.2, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x452b1a, roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({
    color: isCoastal ? 0x15803d : isCanyon ? 0x365314 : 0x065f46,
    roughness: 0.85,
  });
  const rockGeo = new THREE.DodecahedronGeometry(2.6, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: isCanyon ? 0x7c2d12 : isCoastal ? 0x475569 : 0x64748b,
    roughness: 0.88,
    metalness: 0.06,
  });

  const trunkInst = new THREE.InstancedMesh(treeTrunkGeo, trunkMat, foliageCount);
  const crownInst = new THREE.InstancedMesh(treeCrownGeo, crownMat, foliageCount);
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);

  const minClearSq = (hw + 14) * (hw + 14);
  const isClearOfTrack = (x: number, z: number) => {
    for (let i = 0; i < N; i += 2) {
      const dx = x - pts[i].x;
      const dz = z - pts[i].z;
      if (dx * dx + dz * dz < minClearSq) return false;
    }
    return true;
  };

  let placedTrees = 0;
  let attempts = 0;
  while (placedTrees < foliageCount && attempts < 1400) {
    attempts++;
    const angle = attempts * 1.6180339 * Math.PI * 2;
    const rad = 35 + ((attempts * 73) % 240);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (!isClearOfTrack(x, z)) continue;

    const sc = 0.85 + (attempts % 31) * 0.012;
    _dummy.position.set(x, 2.0 * sc, z);
    _dummy.rotation.set(isCoastal ? 0.08 : 0, angle, 0);
    _dummy.scale.set(sc, sc, sc);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, _dummy.matrix);

    _dummy.position.set(x, (isCoastal ? 4.3 : 5.2) * sc, z);
    _dummy.scale.set(sc * (isCoastal ? 1.25 : 1), sc * (isCoastal ? 0.45 : 1), sc * (isCoastal ? 1.25 : 1));
    _dummy.updateMatrix();
    crownInst.setMatrixAt(placedTrees, _dummy.matrix);

    _tint.setHSL(isCoastal ? 0.36 : 0.42, 0.55, 0.25 + (placedTrees % 7) * 0.025);
    crownInst.setColorAt(placedTrees, _tint);
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  crownInst.count = placedTrees;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  scene.add(trunkInst, crownInst);

  let placedRocks = 0;
  attempts = 0;
  while (placedRocks < rockCount && attempts < 900) {
    attempts++;
    const angle = attempts * 2.39996;
    const rad = 45 + ((attempts * 97) % 270);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (!isClearOfTrack(x, z)) continue;
    const sc = 0.85 + (attempts % 19) * 0.08;
    _dummy.position.set(x, sc * 1.1, z);
    _dummy.rotation.set(attempts * 0.3, attempts * 0.7, 0);
    _dummy.scale.set(sc * (isCanyon ? 1.1 : 1.3), sc * (isCanyon ? 2.2 : 0.9), sc);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, _dummy.matrix);
    _tint.setHSL(isCanyon ? 0.05 : 0.6, isCanyon ? 0.5 : 0.12, 0.22 + (placedRocks % 6) * 0.03);
    rockInst.setColorAt(placedRocks, _tint);
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.computeBoundingSphere();
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  scene.add(rockInst);
  disposables.push(treeTrunkGeo, treeCrownGeo, trunkMat, crownMat, rockGeo, rockMat);

  // Distant Mountain Silhouette Ring (eliminates empty horizon edge)
  const mtnCount = 36;
  const mtnGeo = new THREE.ConeGeometry(42, 68, 5);
  const mtnMat = new THREE.MeshStandardMaterial({
    color: track.groundColor,
    roughness: 0.95,
    metalness: 0.05,
  });
  const mtnInst = new THREE.InstancedMesh(mtnGeo, mtnMat, mtnCount);
  for (let i = 0; i < mtnCount; i++) {
    const a = (i / mtnCount) * Math.PI * 2;
    const r = 340 + (i % 3) * 40;
    const h = 0.75 + (i % 5) * 0.22;
    _dummy.position.set(Math.cos(a) * r, 24 * h, Math.sin(a) * r);
    _dummy.rotation.set(0, a, 0);
    _dummy.scale.set(1.2, h, 1.2);
    _dummy.updateMatrix();
    mtnInst.setMatrixAt(i, _dummy.matrix);
  }
  mtnInst.computeBoundingSphere();
  scene.add(mtnInst);
  disposables.push(mtnGeo, mtnMat);

  // 5. Animated Boost Pads on Asphalt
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

  // 6. Glowing Apex Drift Clipping Zones (x2 Drift Points!)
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

  // 7. Collectible Spinning Nitro Cell Pickups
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
