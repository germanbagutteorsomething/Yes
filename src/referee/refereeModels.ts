import * as THREE from 'three';

export const PITCH_LENGTH = 105;
export const PITCH_WIDTH = 68;
export const HALF_L = PITCH_LENGTH / 2; // 52.5
export const HALF_W = PITCH_WIDTH / 2; // 34
export const GOAL_HALF_W = 3.66;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.2;
export const BALL_RADIUS = 0.23;

export function pitchToWorldX(mx: number): number {
  return mx - HALF_L;
}

export function pitchToWorldZ(my: number): number {
  return my - HALF_W;
}

export function worldToPitchX(wx: number): number {
  return wx + HALF_L;
}

export function worldToPitchY(wz: number): number {
  return wz + HALF_W;
}

export interface RefActorRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  cardMesh?: THREE.Mesh;
  cardMat?: THREE.MeshStandardMaterial;
  flagArmMesh?: THREE.Group;
  yellowRing?: THREE.Mesh;
  highlightRing?: THREE.Mesh;
  disposables: { dispose: () => void }[];
}

export interface FirstPersonRefHandsRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  cardMesh: THREE.Mesh;
  cardMat: THREE.MeshStandardMaterial;
  sprayCanGroup: THREE.Group;
  sprayMist: THREE.Mesh;
  sprayMistMat: THREE.MeshBasicMaterial;
  watchScreenMat: THREE.MeshStandardMaterial;
  whistleRing: THREE.Mesh;
  whistleRingMat: THREE.MeshBasicMaterial;
  disposables: { dispose: () => void }[];
}

export interface TurfSpraySystem {
  mesh: THREE.InstancedMesh;
  trigger: (wx: number, wz: number, dirX: number, dirZ: number, intensity?: number) => void;
  update: (dt: number) => void;
  reset: () => void;
  disposables: { dispose: () => void }[];
}

export interface VanishingFoamSystem {
  root: THREE.Group;
  placeFreeKickFoam: (
    spotWX: number,
    spotWZ: number,
    wallWX: number,
    wallWZ: number,
    wallAngleY: number
  ) => void;
  update: (dt: number) => void;
  disposables: { dispose: () => void }[];
}

export interface RainWeatherSystem {
  mesh: THREE.InstancedMesh;
  update: (dt: number, centerX: number, centerZ: number, active: boolean) => void;
  disposables: { dispose: () => void }[];
}

export interface StadiumWorld3D {
  root: THREE.Group;
  turfMat: THREE.MeshStandardMaterial;
  crowdMesh: THREE.InstancedMesh;
  crowdBase: { x: number; y: number; z: number; rotY: number; phase: number; scale: number }[];
  homeManager: RefActorRig;
  awayManager: RefActorRig;
  linesmanNorth: RefActorRig;
  linesmanSouth: RefActorRig;
  physioRig: RefActorRig;
  varBoothPos: THREE.Vector3;
  varScreenMat: THREE.MeshStandardMaterial;
  flareMeshes: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[];
  disposables: { dispose: () => void }[];
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
  g.addColorStop(0.5, 'rgba(0, 0, 0, 0.22)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural grass blade micro-normal texture (linear NoColorSpace) for floodlight turf sheen.
 */
export function createTurfNormalTexture(maxAniso: number): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const r = hash - Math.floor(hash);
      const nx = Math.round(128 + (r - 0.5) * 42);
      const ny = Math.round(128 + Math.cos(x * 0.7 + y * 0.9) * 16);
      data[idx] = Math.max(0, Math.min(255, nx));
      data[idx + 1] = Math.max(0, Math.min(255, ny));
      data[idx + 2] = 242;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 22);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createFullPitchTurfTexture(maxAniso: number): THREE.CanvasTexture {
  const W = 2048;
  const H = 1326;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const worldW = 115;
  const worldH = 76;
  const minX = -5;
  const minY = -4;

  const px = (mx: number) => ((mx - minX) / worldW) * W;
  const py = (my: number) => ((my - minY) / worldH) * H;
  const scX = W / worldW;
  const scY = H / worldH;

  // Natural broadcast stadium grass tones (deep rich emerald & mowed olive bands)
  ctx.fillStyle = '#184e2b';
  ctx.fillRect(0, 0, W, H);

  const stripes = 18;
  const stripeW = PITCH_LENGTH / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1b5c33' : '#226f3e';
    ctx.fillRect(px(i * stripeW), py(0), stripeW * scX + 1, PITCH_WIDTH * scY);
  }
  for (let j = 0; j < 10; j++) {
    if (j % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
      ctx.fillRect(px(0), py((j / 10) * PITCH_WIDTH), PITCH_LENGTH * scX, (PITCH_WIDTH / 10) * scY);
    }
  }

  // Organic grass fiber grain
  for (let i = 0; i < 14000; i++) {
    const rx = (i * 7919) % W;
    const ry = (i * 6271) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Authentic turf wear around 6-yard goal mouths & penalty spots
  for (const bx of [5.5, 99.5]) {
    const g = ctx.createRadialGradient(px(bx), py(34), 10, px(bx), py(34), 86);
    g.addColorStop(0, 'rgba(62, 48, 26, 0.24)');
    g.addColorStop(1, 'rgba(62, 48, 26, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px(bx), py(34), 86, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp FIFA chalk pitch lines
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.lineWidth = 4.0;

  ctx.strokeRect(px(0), py(0), PITCH_LENGTH * scX, PITCH_WIDTH * scY);

  ctx.beginPath();
  ctx.moveTo(px(52.5), py(0));
  ctx.lineTo(px(52.5), py(68));
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(px(52.5), py(34), 9.15 * scX, 9.15 * scY, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeRect(px(0), py(13.84), 16.5 * scX, 40.32 * scY);
  ctx.strokeRect(px(0), py(24.84), 5.5 * scX, 18.32 * scY);
  ctx.strokeRect(px(88.5), py(13.84), 16.5 * scX, 40.32 * scY);
  ctx.strokeRect(px(99.5), py(24.84), 5.5 * scX, 18.32 * scY);

  const arcA = Math.acos((16.5 - 11.0) / 9.15);
  ctx.beginPath();
  ctx.arc(px(11), py(34), 9.15 * scX, -arcA, arcA);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px(94), py(34), 9.15 * scX, Math.PI - arcA, Math.PI + arcA);
  ctx.stroke();

  for (const sx of [11, 52.5, 94]) {
    ctx.beginPath();
    ctx.arc(px(sx), py(34), 4.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const cr = 1.1 * scX;
  const drawCorner = (cx: number, cy: number, a0: number, a1: number) => {
    ctx.beginPath();
    ctx.arc(px(cx), py(cy), cr, a0, a1);
    ctx.stroke();
  };
  drawCorner(0, 0, 0, Math.PI * 0.5);
  drawCorner(105, 0, Math.PI * 0.5, Math.PI);
  drawCorner(105, 68, Math.PI, Math.PI * 1.5);
  drawCorner(0, 68, Math.PI * 1.5, Math.PI * 2);

  // Technical Area Boxes & VAR Review Zone along South Touchline
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.strokeRect(px(33.5), py(69), 10 * scX, 2.2 * scY);
  ctx.strokeRect(px(61.5), py(69), 10 * scX, 2.2 * scY);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.strokeRect(px(50.5), py(68.8), 4 * scX, 2.4 * scY);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createFootballTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  // Modern match-ball seam accents & pentagon panels
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  for (let x = 0; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 256);
    ctx.stroke();
  }

  const patches = [
    [64, 64],
    [192, 64],
    [320, 64],
    [448, 64],
    [128, 128],
    [256, 128],
    [384, 128],
    [64, 192],
    [192, 192],
    [320, 192],
    [448, 192],
  ];
  ctx.fillStyle = '#0f172a';
  for (const [cx, cy] of patches) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * 21;
      const y = cy + Math.sin(a) * 21;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGoalNetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
  ctx.lineWidth = 5;
  for (let i = -128; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 4);
  return tex;
}

function createStadiumSkyTexture(mode: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (mode === 'derby') {
    g.addColorStop(0, '#070912');
    g.addColorStop(0.45, '#171528');
    g.addColorStop(0.78, '#2b1c26');
    g.addColorStop(1, '#18141c');
  } else if (mode === 'cup-final') {
    g.addColorStop(0, '#04091a');
    g.addColorStop(0.5, '#0c1b3a');
    g.addColorStop(0.82, '#162d54');
    g.addColorStop(1, '#091122');
  } else {
    g.addColorStop(0, '#060c1a');
    g.addColorStop(0.52, '#0f203b');
    g.addColorStop(0.82, '#1c3557');
    g.addColorStop(1, '#0c1626');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createJerseyKitTexture(params: {
  jerseyHex: number;
  squadNumber?: number;
  isReferee?: boolean;
  isKeeper?: boolean;
}): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(params.jerseyHex);
  const darker = col.clone().multiplyScalar(0.82);

  // Base jersey fill
  ctx.fillStyle = `#${col.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical knit panel stripes for realistic kit depth
  ctx.fillStyle = `#${darker.getHexString()}`;
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 14, 256);
  }

  // Collar & side trim band
  ctx.fillStyle = params.isReferee ? '#18181b' : 'rgba(248,250,252,0.88)';
  ctx.fillRect(0, 0, 256, 12);

  // Chest crest + sponsor bar (front side ~ u = 0.25 and back number ~ u = 0.75 in Lathe UV)
  if (!params.isReferee) {
    ctx.fillStyle = 'rgba(248,250,252,0.92)';
    ctx.fillRect(28, 92, 72, 18);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(params.isKeeper ? 'GK PRO' : 'CLUB FC', 64, 101);
  }

  // Subtle woven fabric grain
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect((i * 47) % 256, (i * 83) % 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBackNumberOverlayTexture(num: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.font = 'bold 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 66, 68);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(num), 64, 65);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHeadFaceTexture(skinHex: number, hairHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const base = new THREE.Color(skinHex);
  const shade = base.clone().multiplyScalar(0.84);
  const hairCol = new THREE.Color(hairHex);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle jaw / cheekbone contour shading on SphereGeometry front (+Z is u = 0.25 => x = 64)
  const g = ctx.createRadialGradient(64, 70, 8, 64, 70, 44);
  g.addColorStop(0, `#${base.getHexString()}`);
  g.addColorStop(1, `#${shade.getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(20, 32, 88, 72);

  // Eyebrows
  ctx.strokeStyle = `#${hairCol.clone().multiplyScalar(0.75).getHexString()}`;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(46, 54);
  ctx.quadraticCurveTo(53, 51, 58, 54);
  ctx.moveTo(70, 54);
  ctx.quadraticCurveTo(75, 51, 82, 54);
  ctx.stroke();

  // Eyes (sclera + iris)
  for (const ex of [53, 75]) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, 61, 4.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(ex, 61, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth / athletic jaw expression
  ctx.strokeStyle = 'rgba(92, 42, 34, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(57, 81);
  ctx.quadraticCurveTo(64, 83.5, 71, 81);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWatchDialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = '#bae6fd';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL', 64, 48);
  ctx.fillText('LINE', 64, 72);
  ctx.fillStyle = '#10b981';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('SYNC OK', 64, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLedSponsorTexture(mode: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const accent =
    mode === 'cup-final' ? '#1e40af' : mode === 'derby' ? '#991b1b' : '#065f46';
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, 1024, 64);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 6, 1024, 52);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px monospace';
  ctx.textBaseline = 'middle';
  const slogans = [
    'PREMIER STADIUM 3D',
    'GOAL-LINE SYNC',
    'VAR OFFICIAL CAM',
    'RESPECT THE REF',
  ];
  for (let i = 0; i < 4; i++) {
    ctx.fillText(slogans[i], 28 + i * 256, 33);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createLinesmanFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillRect(32, 32, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an athletic 16-part 3D soccer actor with sculpted Lathe chest/waist torso,
 * rounded shoulder/knee/elbow joints, tapered limbs, curved back squad number,
 * contoured cleats, facial jaw/ears, and layered hair variations.
 */
export function buildSoccerActorRig(params: {
  jerseyHex: number;
  shortsHex: number;
  skinHex: number;
  hairHex: number;
  squadNumber?: number;
  hairStyle?: number;
  isCaptain?: boolean;
  isReferee?: boolean;
  isKeeper?: boolean;
  isPhysio?: boolean;
  showCardProp?: boolean;
  showFlagProp?: boolean;
  shadowTex: THREE.CanvasTexture;
  scale?: number;
}): RefActorRig {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const s = params.scale ?? 1.0;

  const jerseyTex = createJerseyKitTexture({
    jerseyHex: params.jerseyHex,
    squadNumber: params.squadNumber,
    isReferee: params.isReferee,
    isKeeper: params.isKeeper,
  });
  const jerseyMat = new THREE.MeshStandardMaterial({
    map: jerseyTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: params.jerseyHex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: params.shortsHex,
    roughness: 0.78,
    metalness: 0.03,
  });
  const faceTex = createHeadFaceTexture(params.skinHex, params.hairHex);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.56,
    metalness: 0.02,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: params.skinHex,
    roughness: 0.54,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: params.hairHex,
    roughness: 0.88,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: params.isReferee ? 0x18181b : params.isKeeper ? 0xfacc15 : 0xf1f5f9,
    roughness: 0.34,
    metalness: 0.2,
  });
  const bootAccentMat = new THREE.MeshStandardMaterial({
    color: params.isReferee ? 0x52525b : params.jerseyHex,
    roughness: 0.42,
    metalness: 0.15,
  });
  const bootSoleMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.65,
  });
  const studMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    metalness: 0.82,
    roughness: 0.24,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: params.isReferee ? 0x18181b : params.jerseyHex,
    roughness: 0.82,
  });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.75,
  });
  disposables.push(
    jerseyTex,
    jerseyMat,
    sleeveMat,
    shortsMat,
    faceTex,
    faceMat,
    skinMat,
    hairMat,
    bootMat,
    bootAccentMat,
    bootSoleMat,
    studMat,
    sockMat,
    tapeMat
  );

  // Soft grounded contact shadow disk
  const shadowGeo = new THREE.PlaneGeometry(1.56, 1.56);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: params.shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.74,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.024;
  root.add(shadowMesh);
  disposables.push(shadowGeo, shadowMat);

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(s);
  root.add(bodyPivot);

  // Sculpted Anatomical Legs: Shorts Thigh -> Exposed Lower Quad -> Spherical Knee -> Sculpted Calf/Sock -> Ankle Pivot -> Cleat + Studs
  const shortsLegGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.106, 0.01),
      new THREE.Vector2(0.118, 0.13),
      new THREE.Vector2(0.124, 0.27),
      new THREE.Vector2(0.01, 0.27),
    ],
    14
  );
  const lowerThighGeo = new THREE.CylinderGeometry(0.088, 0.076, 0.14, 12);
  const kneeCapGeo = new THREE.SphereGeometry(0.078, 10, 8);
  const calfGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.05, 0.02),
      new THREE.Vector2(0.058, 0.12),
      new THREE.Vector2(0.086, 0.27),
      new THREE.Vector2(0.078, 0.37),
      new THREE.Vector2(0.068, 0.41),
      new THREE.Vector2(0.01, 0.41),
    ],
    14
  );
  const sockTopGeo = new THREE.CylinderGeometry(0.082, 0.08, 0.05, 12);
  const tapeGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.048, 10);
  const bootBodyGeo = new THREE.CapsuleGeometry(0.065, 0.155, 5, 10);
  const bootCollarGeo = new THREE.CylinderGeometry(0.056, 0.064, 0.045, 10);
  const soleGeo = new THREE.BoxGeometry(0.122, 0.024, 0.3);
  const studGeo = new THREE.CylinderGeometry(0.01, 0.008, 0.018, 6);
  disposables.push(
    shortsLegGeo,
    lowerThighGeo,
    kneeCapGeo,
    calfGeo,
    sockTopGeo,
    tapeGeo,
    bootBodyGeo,
    bootCollarGeo,
    soleGeo,
    studGeo
  );

  const buildLeg = (offsetX: number) => {
    const hip = new THREE.Group();
    hip.position.set(offsetX, 0.87, 0);

    const shortsSeg = new THREE.Mesh(shortsLegGeo, shortsMat);
    shortsSeg.position.y = -0.26;
    shortsSeg.scale.set(1.02, 1.0, 0.96);
    shortsSeg.castShadow = true;
    hip.add(shortsSeg);

    const lowerQuad = new THREE.Mesh(lowerThighGeo, skinMat);
    lowerQuad.position.y = -0.32;
    lowerQuad.castShadow = true;
    hip.add(lowerQuad);

    const knee = new THREE.Group();
    knee.position.set(0, -0.385, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(kneeCapGeo, skinMat);
    knee.add(kneeCap);

    const sockSeg = new THREE.Mesh(calfGeo, sockMat);
    sockSeg.position.y = -0.42;
    sockSeg.castShadow = true;
    knee.add(sockSeg);

    const sockTop = new THREE.Mesh(sockTopGeo, tapeMat);
    sockTop.position.y = -0.045;
    knee.add(sockTop);

    const tape = new THREE.Mesh(tapeGeo, tapeMat);
    tape.position.y = -0.36;
    knee.add(tape);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.415, 0);
    knee.add(ankle);

    const bootCollar = new THREE.Mesh(bootCollarGeo, bootAccentMat);
    bootCollar.position.set(0, -0.01, 0.01);
    ankle.add(bootCollar);

    const boot = new THREE.Mesh(bootBodyGeo, bootMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.032, 0.072);
    boot.scale.set(0.95, 1.02, 0.72);
    boot.castShadow = true;
    ankle.add(boot);

    const sole = new THREE.Mesh(soleGeo, bootSoleMat);
    sole.position.set(0, -0.068, 0.075);
    ankle.add(sole);

    for (const [sx, sz] of [
      [-0.036, -0.03],
      [0.036, -0.03],
      [-0.038, 0.14],
      [0.038, 0.14],
    ]) {
      const stud = new THREE.Mesh(studGeo, studMat);
      stud.position.set(sx, -0.084, sz);
      ankle.add(stud);
    }

    return { hip, knee, ankle };
  };

  const legL = buildLeg(-0.125);
  const legR = buildLeg(0.125);
  const leftLeg = legL.hip;
  const rightLeg = legR.hip;
  const leftKnee = legL.knee;
  const rightKnee = legR.knee;
  const leftAnkle = legL.ankle;
  const rightAnkle = legR.ankle;
  bodyPivot.add(leftLeg, rightLeg);

  // Pelvis / Shorts Waist (flattened front-to-back athletic ratio)
  const waistGeo = new THREE.CylinderGeometry(0.205, 0.228, 0.21, 14);
  const waist = new THREE.Mesh(waistGeo, shortsMat);
  waist.position.y = 0.94;
  waist.scale.set(1.14, 1.0, 0.84);
  waist.castShadow = true;
  bodyPivot.add(waist);
  disposables.push(waistGeo);

  // Sculpted Athletic Torso (LatheGeometry chest-to-waist taper)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.02, 0);
  bodyPivot.add(torsoGroup);

  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.195, 0.02),
    new THREE.Vector2(0.202, 0.16),
    new THREE.Vector2(0.238, 0.36),
    new THREE.Vector2(0.258, 0.51),
    new THREE.Vector2(0.215, 0.61),
    new THREE.Vector2(0.105, 0.65),
    new THREE.Vector2(0.01, 0.65),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 20);
  const torso = new THREE.Mesh(torsoGeo, jerseyMat);
  torso.scale.set(1.18, 1.0, 0.82);
  torso.castShadow = true;
  torsoGroup.add(torso);
  disposables.push(torsoGeo);

  // Curved Back Squad Number (hugging jersey contour with zero floating flat edges)
  if (params.squadNumber !== undefined) {
    const numTex = createBackNumberOverlayTexture(params.squadNumber);
    const numGeo = new THREE.CylinderGeometry(
      0.264,
      0.237,
      0.28,
      10,
      1,
      true,
      Math.PI - 0.58,
      1.16
    );
    const numMat = new THREE.MeshStandardMaterial({
      map: numTex,
      transparent: true,
      roughness: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const numMesh = new THREE.Mesh(numGeo, numMat);
    numMesh.scale.set(1.18, 1.0, 0.835);
    numMesh.position.y = 0.41;
    torsoGroup.add(numMesh);
    disposables.push(numTex, numGeo, numMat);
  }

  // Collar / Neck Trim
  const collarGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 16);
  const collarMat = new THREE.MeshStandardMaterial({
    color: params.isReferee ? 0x18181b : 0xf8fafc,
    roughness: 0.65,
  });
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.645, 0.01);
  torsoGroup.add(collar);
  disposables.push(collarGeo, collarMat);

  // Sculpted Head with Face Features (Eyes/Brows/Mouth), Neck, Ears, Nose & 5 Varied Hairstyles
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.66, 0);
  torsoGroup.add(headGroup);

  const neckGeo = new THREE.CylinderGeometry(0.068, 0.086, 0.125, 10);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const headGeo = new THREE.SphereGeometry(0.145, 18, 14);
  const head = new THREE.Mesh(headGeo, faceMat);
  head.position.y = 0.19;
  head.scale.set(0.92, 1.12, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  const noseGeo = new THREE.ConeGeometry(0.022, 0.052, 6);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.rotation.x = Math.PI * 0.35;
  nose.position.set(0, 0.18, 0.145);
  headGroup.add(nose);

  const earGeo = new THREE.SphereGeometry(0.03, 6, 6);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.132, 0.185, 0);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(0.132, 0.185, 0);
  headGroup.add(earL, earR);

  const style = (params.hairStyle ?? 0) % 5;
  if (style === 4) {
    // Clean buzz cut / subtle hairline cap
    const buzzGeo = new THREE.SphereGeometry(0.148, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.46);
    const buzz = new THREE.Mesh(buzzGeo, hairMat);
    buzz.position.set(0, 0.21, -0.01);
    buzz.scale.set(0.92, 1.1, 0.98);
    buzz.rotation.x = -0.22;
    headGroup.add(buzz);
    disposables.push(buzzGeo);
  } else if (style === 2) {
    // Curly volume crown with sculpted front/back silhouette
    const crownGeo = new THREE.SphereGeometry(0.168, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const puffGeo = new THREE.SphereGeometry(0.075, 10, 8);
    const crown = new THREE.Mesh(crownGeo, hairMat);
    crown.position.set(0, 0.225, -0.01);
    crown.scale.set(0.98, 1.1, 1.04);
    crown.rotation.x = -0.18;
    const puffTop = new THREE.Mesh(puffGeo, hairMat);
    puffTop.position.set(0, 0.34, 0.02);
    puffTop.scale.set(1.25, 0.82, 1.15);
    headGroup.add(crown, puffTop);
    disposables.push(crownGeo, puffGeo);
  } else if (style === 3) {
    // Swept-back medium locks + nape flow
    const sweepGeo = new THREE.SphereGeometry(0.156, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const napeGeo = new THREE.CapsuleGeometry(0.062, 0.08, 4, 8);
    const sweep = new THREE.Mesh(sweepGeo, hairMat);
    sweep.position.set(0, 0.215, -0.015);
    sweep.scale.set(0.95, 1.08, 1.04);
    sweep.rotation.x = -0.26;
    const nape = new THREE.Mesh(napeGeo, hairMat);
    nape.position.set(0, 0.16, -0.125);
    nape.rotation.x = 0.28;
    headGroup.add(sweep, nape);
    disposables.push(sweepGeo, napeGeo);
  } else {
    const hairGeo =
      style === 1
        ? new THREE.CapsuleGeometry(0.062, 0.14, 4, 8)
        : new THREE.SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54);
    const hair = new THREE.Mesh(hairGeo, hairMat);
    if (style === 1) {
      hair.position.set(0, 0.335, -0.015);
      hair.rotation.x = Math.PI / 2;
      const baseGeo = new THREE.SphereGeometry(0.148, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45);
      const baseCap = new THREE.Mesh(baseGeo, hairMat);
      baseCap.position.set(0, 0.21, -0.01);
      baseCap.scale.set(0.92, 1.08, 0.98);
      baseCap.rotation.x = -0.2;
      headGroup.add(baseCap);
      disposables.push(baseGeo);
    } else {
      hair.position.set(0, 0.218, -0.012);
      hair.scale.set(0.94, 1.09, 1.02);
      hair.rotation.x = -0.22;
    }
    headGroup.add(hair);
    disposables.push(hairGeo);
  }
  disposables.push(neckGeo, headGeo, noseGeo, earGeo);

  // Sculpted Arms: Deltoid Cap -> Lathe Bicep Sleeve -> Elbow Sphere -> Tapered Forearm -> Anatomical Palm + Thumb + Fingers
  const shoulderCapGeo = new THREE.SphereGeometry(0.09, 10, 8);
  const sleeveGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.062, 0.01),
      new THREE.Vector2(0.074, 0.14),
      new THREE.Vector2(0.078, 0.24),
      new THREE.Vector2(0.01, 0.24),
    ],
    12
  );
  const elbowCapGeo = new THREE.SphereGeometry(0.056, 8, 8);
  const foreArmGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.04, 0.01),
      new THREE.Vector2(0.046, 0.1),
      new THREE.Vector2(0.058, 0.22),
      new THREE.Vector2(0.054, 0.26),
      new THREE.Vector2(0.01, 0.26),
    ],
    12
  );
  const palmGeo = new THREE.CapsuleGeometry(0.036, 0.05, 4, 8);
  const fingersGeo = new THREE.CapsuleGeometry(0.028, 0.048, 4, 8);
  const thumbGeo = new THREE.CapsuleGeometry(0.014, 0.034, 4, 6);
  const handMat = params.isKeeper
    ? new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 })
    : skinMat;
  if (params.isKeeper) disposables.push(handMat);
  disposables.push(
    shoulderCapGeo,
    sleeveGeo,
    elbowCapGeo,
    foreArmGeo,
    palmGeo,
    fingersGeo,
    thumbGeo
  );

  const buildArm = (offsetX: number, sideSign: -1 | 1, addCaptainBand: boolean) => {
    const sh = new THREE.Group();
    sh.position.set(offsetX, 0.56, 0);

    const shCap = new THREE.Mesh(shoulderCapGeo, sleeveMat);
    sh.add(shCap);

    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.position.y = -0.24;
    sleeve.castShadow = true;
    sh.add(sleeve);

    if (addCaptainBand) {
      const bandGeo = new THREE.CylinderGeometry(0.074, 0.074, 0.058, 10);
      const bandMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.2,
        roughness: 0.4,
      });
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.y = -0.19;
      sh.add(band);
      disposables.push(bandGeo, bandMat);
    }

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.25, 0);
    sh.add(elbow);

    const eCap = new THREE.Mesh(elbowCapGeo, skinMat);
    elbow.add(eCap);

    const fore = new THREE.Mesh(foreArmGeo, skinMat);
    fore.position.y = -0.26;
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new THREE.Group();
    hand.position.set(0, -0.285, 0.005);
    const palm = new THREE.Mesh(palmGeo, handMat);
    palm.scale.set(0.65, 1.0, 1.15);
    const fingers = new THREE.Mesh(fingersGeo, handMat);
    fingers.position.set(0, -0.048, 0.01);
    fingers.rotation.x = 0.22;
    fingers.scale.set(0.58, 1.0, 1.12);
    const thumb = new THREE.Mesh(thumbGeo, handMat);
    thumb.position.set(-sideSign * 0.02, -0.015, 0.036);
    thumb.rotation.x = -0.45;
    hand.add(palm, fingers, thumb);
    elbow.add(hand);

    return { sh, elbow };
  };

  const armL = buildArm(-0.295, -1, Boolean(params.isCaptain));
  const armR = buildArm(0.295, 1, false);
  const leftArm = armL.sh;
  const rightArm = armR.sh;
  const leftElbow = armL.elbow;
  const rightElbow = armR.elbow;
  torsoGroup.add(leftArm, rightArm);

  // Physio Medical Cross Bag on Right Hip
  if (params.isPhysio) {
    const bagGeo = new THREE.BoxGeometry(0.2, 0.16, 0.28);
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    const bag = new THREE.Mesh(bagGeo, bagMat);
    bag.position.set(0.05, -0.26, 0.1);
    rightElbow.add(bag);
    disposables.push(bagGeo, bagMat);
  }

  // Optional 3D Referee Card in Right Hand
  let cardMesh: THREE.Mesh | undefined;
  let cardMat: THREE.MeshStandardMaterial | undefined;
  if (params.showCardProp) {
    const cGeo = new THREE.BoxGeometry(0.16, 0.22, 0.02);
    cardMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    cardMesh = new THREE.Mesh(cGeo, cardMat);
    cardMesh.position.set(0, -0.36, 0.08);
    cardMesh.visible = false;
    rightElbow.add(cardMesh);
    disposables.push(cGeo, cardMat);
  }

  // Optional Checkered Linesman Flag
  let flagArmMesh: THREE.Group | undefined;
  if (params.showFlagProp) {
    flagArmMesh = new THREE.Group();
    const stickGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.66, 6);
    const stickMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.6,
      roughness: 0.3,
    });
    const flagTex = createLinesmanFlagTexture();
    const clothGeo = new THREE.PlaneGeometry(0.4, 0.32);
    const clothMat = new THREE.MeshStandardMaterial({
      map: flagTex,
      side: THREE.DoubleSide,
      roughness: 0.7,
    });
    const stick = new THREE.Mesh(stickGeo, stickMat);
    stick.position.set(0, -0.45, 0.22);
    stick.rotation.x = Math.PI * 0.42;
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.set(0.01, -0.58, 0.49);
    cloth.rotation.y = Math.PI / 2;
    flagArmMesh.add(stick, cloth);
    rightElbow.add(flagArmMesh);
    disposables.push(stickGeo, stickMat, flagTex, clothGeo, clothMat);
  }

  // Ground rings: Yellow-card indicator ring / Active-incident offender ring
  let yellowRing: THREE.Mesh | undefined;
  let highlightRing: THREE.Mesh | undefined;
  if (!params.isReferee && !params.isPhysio) {
    const yGeo = new THREE.RingGeometry(0.54, 0.68, 24);
    const yMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    yellowRing = new THREE.Mesh(yGeo, yMat);
    yellowRing.rotation.x = -Math.PI / 2;
    yellowRing.position.y = 0.04;
    yellowRing.visible = false;
    root.add(yellowRing);

    const hGeo = new THREE.RingGeometry(0.76, 0.95, 28);
    const hMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    highlightRing = new THREE.Mesh(hGeo, hMat);
    highlightRing.rotation.x = -Math.PI / 2;
    highlightRing.position.y = 0.045;
    highlightRing.visible = false;
    root.add(highlightRing);

    disposables.push(yGeo, yMat, hGeo, hMat);
  }

  return {
    root,
    bodyPivot,
    torsoGroup,
    headGroup,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    leftAnkle,
    rightAnkle,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    cardMesh,
    cardMat,
    flagArmMesh,
    yellowRing,
    highlightRing,
    disposables,
  };
}

/**
 * First-Person 3D Referee Viewmodel:
 * Tapered forearms, anatomical thumbs & fingers, SmartWatch HUD dial,
 * stainless pea whistle, yellow/red sanction card, and silver vanishing foam spray can.
 */
export function buildFirstPersonRefHandsRig(): FirstPersonRefHandsRig {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.68,
    metalness: 0.04,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.72,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf1c27d,
    roughness: 0.56,
  });
  const whistleMetalMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.94,
    roughness: 0.14,
  });
  const cardMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfacc15,
    emissiveIntensity: 0.25,
    roughness: 0.34,
  });
  const canMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.2,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.45,
  });
  const watchBandMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.55 });
  const watchDialTex = createWatchDialTexture();
  const watchScreenMat = new THREE.MeshStandardMaterial({
    map: watchDialTex,
    emissive: 0x0284c7,
    emissiveMap: watchDialTex,
    emissiveIntensity: 0.65,
    roughness: 0.22,
  });

  const sleeveGeo = new THREE.CylinderGeometry(0.05, 0.062, 0.26, 12);
  const foreGeo = new THREE.CylinderGeometry(0.036, 0.048, 0.24, 12);
  const palmGeo = new THREE.CapsuleGeometry(0.032, 0.045, 4, 8);
  const fingerGeo = new THREE.CapsuleGeometry(0.011, 0.036, 4, 6);
  const thumbGeo = new THREE.CapsuleGeometry(0.012, 0.03, 4, 6);
  const whistleDrumGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.032, 12);
  const whistleMouthGeo = new THREE.BoxGeometry(0.018, 0.014, 0.04);
  const cardGeo = new THREE.BoxGeometry(0.095, 0.14, 0.006);
  const canGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.14, 12);
  const nozzleGeo = new THREE.CylinderGeometry(0.011, 0.022, 0.032, 10);
  const mistGeo = new THREE.ConeGeometry(0.085, 0.26, 12, 1, true);
  const sprayMistMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const watchBandGeo = new THREE.CylinderGeometry(0.043, 0.043, 0.038, 12);
  const watchFaceGeo = new THREE.BoxGeometry(0.042, 0.01, 0.044);
  const ringGeo = new THREE.RingGeometry(0.045, 0.078, 24);
  const whistleRingMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  disposables.push(
    sleeveMat,
    cuffMat,
    skinMat,
    whistleMetalMat,
    cardMat,
    canMat,
    capMat,
    watchBandMat,
    watchDialTex,
    watchScreenMat,
    sleeveGeo,
    foreGeo,
    palmGeo,
    fingerGeo,
    thumbGeo,
    whistleDrumGeo,
    whistleMouthGeo,
    cardGeo,
    canGeo,
    nozzleGeo,
    mistGeo,
    sprayMistMat,
    watchBandGeo,
    watchFaceGeo,
    ringGeo,
    whistleRingMat
  );

  const buildDetailedHand = (side: -1 | 1) => {
    const h = new THREE.Group();
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.rotation.x = Math.PI * 0.46;
    h.add(palm);

    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.position.set(-side * 0.032, 0.018, -0.02);
    thumb.rotation.z = side * 0.65;
    h.add(thumb);

    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(fingerGeo, skinMat);
      f.position.set(-side * (0.014 - i * 0.014), 0.01, -0.048);
      f.rotation.x = Math.PI * 0.25;
      h.add(f);
    }
    return h;
  };

  // Left Arm + SmartWatch + Whistle (tucked cleanly low-left when resting)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.29, -0.34, -0.32);

  const lSleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
  lSleeve.rotation.x = Math.PI * 0.42;
  lSleeve.position.set(0, -0.05, 0.11);
  const lCuff = new THREE.Mesh(watchBandGeo, cuffMat);
  lCuff.rotation.x = Math.PI * 0.42;
  lCuff.scale.set(1.2, 0.55, 1.2);
  lCuff.position.set(0.01, 0.0, -0.01);
  const lFore = new THREE.Mesh(foreGeo, skinMat);
  lFore.rotation.x = Math.PI * 0.45;
  lFore.position.set(0.02, 0.02, -0.08);
  const lHand = buildDetailedHand(-1);
  lHand.position.set(0.03, 0.048, -0.19);

  const watchBand = new THREE.Mesh(watchBandGeo, watchBandMat);
  watchBand.rotation.x = Math.PI * 0.45;
  watchBand.position.set(0.025, 0.035, -0.13);
  const watchFace = new THREE.Mesh(watchFaceGeo, watchScreenMat);
  watchFace.position.set(0.025, 0.068, -0.13);

  const wDrum = new THREE.Mesh(whistleDrumGeo, whistleMetalMat);
  wDrum.rotation.z = Math.PI / 2;
  wDrum.position.set(0.03, 0.075, -0.22);
  const wMouth = new THREE.Mesh(whistleMouthGeo, whistleMetalMat);
  wMouth.position.set(0.03, 0.082, -0.19);

  const whistleRing = new THREE.Mesh(ringGeo, whistleRingMat);
  whistleRing.position.set(0.03, 0.08, -0.26);
  whistleRing.visible = false;

  leftArm.add(lSleeve, lCuff, lFore, lHand, watchBand, watchFace, wDrum, wMouth, whistleRing);
  root.add(leftArm);

  // Right Arm + Card + Spray Can (tucked cleanly low-right when resting)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.29, -0.34, -0.32);

  const rSleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
  rSleeve.rotation.x = Math.PI * 0.42;
  rSleeve.position.set(0, -0.05, 0.11);
  const rCuff = new THREE.Mesh(watchBandGeo, cuffMat);
  rCuff.rotation.x = Math.PI * 0.42;
  rCuff.scale.set(1.2, 0.55, 1.2);
  rCuff.position.set(-0.01, 0.0, -0.01);
  const rFore = new THREE.Mesh(foreGeo, skinMat);
  rFore.rotation.x = Math.PI * 0.45;
  rFore.position.set(-0.02, 0.02, -0.08);
  const rHand = buildDetailedHand(1);
  rHand.position.set(-0.03, 0.048, -0.19);

  const cardMesh = new THREE.Mesh(cardGeo, cardMat);
  cardMesh.position.set(-0.03, 0.13, -0.22);
  cardMesh.rotation.y = -0.12;
  cardMesh.visible = false;

  const sprayCanGroup = new THREE.Group();
  sprayCanGroup.position.set(-0.03, 0.075, -0.21);
  const canBody = new THREE.Mesh(canGeo, canMat);
  const canNozzle = new THREE.Mesh(nozzleGeo, capMat);
  canNozzle.position.y = 0.085;
  const sprayMist = new THREE.Mesh(mistGeo, sprayMistMat);
  sprayMist.rotation.x = -Math.PI * 0.72;
  sprayMist.position.set(0, 0.04, -0.14);
  sprayMist.visible = false;
  sprayCanGroup.add(canBody, canNozzle, sprayMist);
  sprayCanGroup.visible = false;

  rightArm.add(rSleeve, rCuff, rFore, rHand, cardMesh, sprayCanGroup);
  root.add(rightArm);

  return {
    root,
    leftArm,
    rightArm,
    cardMesh,
    cardMat,
    sprayCanGroup,
    sprayMist,
    sprayMistMat,
    watchScreenMat,
    whistleRing,
    whistleRingMat,
    disposables,
  };
}

/**
 * Instanced 3D Turf & Dirt Splash Particle Pool for slide tackles and dives.
 */
export function buildTurfSprayPool(): TurfSpraySystem {
  const COUNT = 36;
  const geo = new THREE.BoxGeometry(0.11, 0.055, 0.14);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = [0x15803d, 0x22c55e, 0x14532d, 0x713f12, 0x3f2e18];

  const particles = Array.from({ length: COUNT }, (_, i) => {
    color.setHex(palette[i % palette.length]);
    mesh.setColorAt(i, color);
    dummy.position.set(0, -5, 0);
    dummy.scale.setScalar(0.001);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    return {
      x: 0,
      y: -5,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      life: 0,
      maxLife: 1,
    };
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();

  const trigger = (wx: number, wz: number, dirX: number, dirZ: number, intensity = 1) => {
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;
    for (let i = 0; i < COUNT; i++) {
      const p = particles[i];
      const spread = ((i % 9) - 4) * 0.45;
      const spd = (2.4 + (i % 5) * 0.85) * intensity;
      p.x = wx + (Math.random() - 0.5) * 0.45;
      p.y = 0.08 + Math.random() * 0.12;
      p.z = wz + (Math.random() - 0.5) * 0.45;
      p.vx = -nx * spd * 0.65 - nz * spread + (Math.random() - 0.5) * 1.2;
      p.vy = (2.0 + Math.random() * 2.4) * Math.min(1.4, intensity);
      p.vz = -nz * spd * 0.65 + nx * spread + (Math.random() - 0.5) * 1.2;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.maxLife = 0.55 + Math.random() * 0.45;
      p.life = p.maxLife;
    }
  };

  const update = (dt: number) => {
    let anyActive = false;
    for (let i = 0; i < COUNT; i++) {
      const p = particles[i];
      if (p.life > 0) {
        anyActive = true;
        p.life -= dt;
        p.vy -= 11.5 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.03, p.y + p.vy * dt);
        p.z += p.vz * dt;
        p.rx += dt * 7;
        p.ry += dt * 5;
        const sc = Math.max(0.001, (p.life / p.maxLife) * 1.2);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, p.ry, 0);
        dummy.scale.setScalar(sc);
      } else {
        dummy.position.set(0, -5, 0);
        dummy.scale.setScalar(0.001);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    if (anyActive) mesh.instanceMatrix.needsUpdate = true;
  };

  const reset = () => {
    for (let i = 0; i < COUNT; i++) {
      particles[i].life = 0;
      dummy.position.set(0, -5, 0);
      dummy.scale.setScalar(0.001);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    mesh,
    trigger,
    update,
    reset,
    disposables: [geo, mat],
  };
}

/**
 * 3D Vanishing Foam System: White chalk/foam spot circle + 10-yard defensive wall arc.
 */
export function buildVanishingFoamSystem(): VanishingFoamSystem {
  const root = new THREE.Group();
  root.visible = false;
  let ttl = 0;

  const spotGeo = new THREE.RingGeometry(0.45, 0.62, 24);
  const lineGeo = new THREE.BoxGeometry(0.18, 0.025, 4.6);
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  const spotRing = new THREE.Mesh(spotGeo, foamMat);
  spotRing.rotation.x = -Math.PI / 2;
  spotRing.position.y = 0.045;

  const wallLine = new THREE.Mesh(lineGeo, foamMat);
  wallLine.position.y = 0.045;

  root.add(spotRing, wallLine);

  return {
    root,
    placeFreeKickFoam: (spotWX, spotWZ, wallWX, wallWZ, wallAngleY) => {
      spotRing.position.set(spotWX, 0.045, spotWZ);
      wallLine.position.set(wallWX, 0.045, wallWZ);
      wallLine.rotation.y = wallAngleY;
      foamMat.opacity = 0.92;
      ttl = 16;
      root.visible = true;
    },
    update: (dt) => {
      if (ttl > 0) {
        ttl -= dt;
        foamMat.opacity = Math.max(0, Math.min(0.92, (ttl / 5) * 0.92));
        if (ttl <= 0) root.visible = false;
      }
    },
    disposables: [spotGeo, lineGeo, foamMat],
  };
}

/**
 * Stadium Rain Streaks InstancedMesh (340 streaks) for dynamic rain weather.
 */
export function buildRainWeatherSystem(): RainWeatherSystem {
  const COUNT = 340;
  const geo = new THREE.BoxGeometry(0.024, 0.68, 0.024);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.frustumCulled = false;
  mesh.visible = false;

  const dummy = new THREE.Object3D();
  const drops = Array.from({ length: COUNT }, (_, i) => ({
    ox: ((i * 73) % 44) - 22,
    oz: ((i * 97) % 44) - 22,
    y: (i * 0.47) % 16,
    speed: 22 + (i % 7) * 1.8,
  }));

  return {
    mesh,
    update: (dt, cx, cz, active) => {
      mesh.visible = active;
      if (!active) return;
      for (let i = 0; i < COUNT; i++) {
        const d = drops[i];
        d.y -= d.speed * dt;
        if (d.y < 0) d.y += 16;
        dummy.position.set(cx + d.ox, d.y, cz + d.oz);
        dummy.rotation.set(0, 0, 0.12);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    disposables: [geo, mat],
  };
}

function buildGoalFrame3D(xSide: number, disposables: { dispose: () => void }[]): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.55,
  });
  const stanchionMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.35,
    metalness: 0.6,
  });
  const netTex = createGoalNetTexture();
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    color: 0xf8fafc,
    roughness: 0.85,
    transparent: true,
    opacity: 0.78,
    alphaTest: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(postMat, stanchionMat, netTex, netMat);

  const postGeo = new THREE.CylinderGeometry(0.072, 0.072, GOAL_HEIGHT, 12);
  const barGeo = new THREE.CylinderGeometry(0.072, 0.072, GOAL_HALF_W * 2, 12);
  const strutGeo = new THREE.CylinderGeometry(0.032, 0.032, GOAL_DEPTH, 8);
  const rearPostGeo = new THREE.CylinderGeometry(0.032, 0.032, GOAL_HEIGHT, 8);
  const backGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT);
  const fullBackGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_HEIGHT);
  const topNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HALF_W * 2);
  disposables.push(postGeo, barGeo, strutGeo, rearPostGeo, backGeo, fullBackGeo, topNetGeo);

  const dir = xSide > 0 ? 1 : -1;

  const pL = new THREE.Mesh(postGeo, postMat);
  pL.position.set(xSide, GOAL_HEIGHT / 2, -GOAL_HALF_W);
  pL.castShadow = true;

  const pR = new THREE.Mesh(postGeo, postMat);
  pR.position.set(xSide, GOAL_HEIGHT / 2, GOAL_HALF_W);
  pR.castShadow = true;

  const bar = new THREE.Mesh(barGeo, postMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(xSide, GOAL_HEIGHT, 0);
  bar.castShadow = true;

  // Back support stanchions + base rail
  for (const sz of [-GOAL_HALF_W, GOAL_HALF_W]) {
    const topStrut = new THREE.Mesh(strutGeo, stanchionMat);
    topStrut.rotation.z = Math.PI / 2;
    topStrut.position.set(xSide + dir * (GOAL_DEPTH / 2), GOAL_HEIGHT, sz);

    const botStrut = new THREE.Mesh(strutGeo, stanchionMat);
    botStrut.rotation.z = Math.PI / 2;
    botStrut.position.set(xSide + dir * (GOAL_DEPTH / 2), 0.05, sz);

    const rearPost = new THREE.Mesh(rearPostGeo, stanchionMat);
    rearPost.position.set(xSide + dir * GOAL_DEPTH, GOAL_HEIGHT / 2, sz);
    g.add(topStrut, botStrut, rearPost);
  }

  const backBase = new THREE.Mesh(barGeo, stanchionMat);
  backBase.rotation.x = Math.PI / 2;
  backBase.scale.set(0.45, 1, 0.45);
  backBase.position.set(xSide + dir * GOAL_DEPTH, 0.05, 0);

  const backNet = new THREE.Mesh(fullBackGeo, netMat);
  backNet.rotation.y = Math.PI / 2;
  backNet.position.set(xSide + dir * GOAL_DEPTH, GOAL_HEIGHT / 2, 0);

  const sideNetL = new THREE.Mesh(backGeo, netMat);
  sideNetL.position.set(xSide + dir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, -GOAL_HALF_W);

  const sideNetR = new THREE.Mesh(backGeo, netMat);
  sideNetR.position.set(xSide + dir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, GOAL_HALF_W);

  const topNet = new THREE.Mesh(topNetGeo, netMat);
  topNet.rotation.x = Math.PI / 2;
  topNet.position.set(xSide + dir * (GOAL_DEPTH / 2), GOAL_HEIGHT, 0);

  g.add(pL, pR, bar, backBase, backNet, sideNetL, sideNetR, topNet);
  return g;
}

export function buildRefereeStadiumWorld3D(params: {
  mode: string;
  maxAniso: number;
  shadowTex: THREE.CanvasTexture;
}): StadiumWorld3D {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();

  // Atmospheric Night/Twilight Stadium Sky Dome
  const skyTex = createStadiumSkyTexture(params.mode);
  const skyGeo = new THREE.SphereGeometry(240, 24, 14);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyMesh);
  disposables.push(skyTex, skyGeo, skyMat);

  // Championship Turf Field with Procedural Normal Map
  const turfTex = createFullPitchTurfTexture(params.maxAniso);
  const turfNorm = createTurfNormalTexture(params.maxAniso);
  const turfGeo = new THREE.PlaneGeometry(115, 76);
  const turfMat = new THREE.MeshStandardMaterial({
    map: turfTex,
    normalMap: turfNorm,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.86,
    metalness: 0.02,
  });
  const turf = new THREE.Mesh(turfGeo, turfMat);
  turf.rotation.x = -Math.PI / 2;
  turf.receiveShadow = true;
  root.add(turf);
  disposables.push(turfTex, turfNorm, turfGeo, turfMat);

  // Outer Stadium Athletic Track Apron
  const trackGeo = new THREE.PlaneGeometry(142, 102);
  const trackMat = new THREE.MeshStandardMaterial({
    color: params.mode === 'derby' ? 0x262120 : 0x1a2434,
    roughness: 0.92,
  });
  const track = new THREE.Mesh(trackGeo, trackMat);
  track.rotation.x = -Math.PI / 2;
  track.position.y = -0.025;
  track.receiveShadow = true;
  root.add(track);

  const outerGeo = new THREE.PlaneGeometry(250, 200);
  const outerMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.96 });
  const outer = new THREE.Mesh(outerGeo, outerMat);
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.05;
  root.add(outer);
  disposables.push(trackGeo, trackMat, outerGeo, outerMat);

  // Both Realistic 3D Goals
  root.add(buildGoalFrame3D(-HALF_L, disposables));
  root.add(buildGoalFrame3D(HALF_L, disposables));

  // Corner Flags
  const poleGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.5, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const flagGeo = new THREE.PlaneGeometry(0.52, 0.36);
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });
  disposables.push(poleGeo, poleMat, flagGeo, flagMat);
  for (const cx of [-HALF_L, HALF_L]) {
    for (const cz of [-HALF_W, HALF_W]) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(cx, 0.75, cz);
      const cloth = new THREE.Mesh(flagGeo, flagMat);
      cloth.position.set(cx + (cx > 0 ? -0.24 : 0.24), 1.32, cz);
      root.add(pole, cloth);
    }
  }

  // Illuminated LED Advertising Perimeter Boards
  const ledTex = createLedSponsorTexture(params.mode);
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissive: params.mode === 'cup-final' ? 0x1d4ed8 : params.mode === 'derby' ? 0x991b1b : 0x059669,
    emissiveMap: ledTex,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  const ledLongGeo = new THREE.BoxGeometry(108, 1.05, 0.36);
  const ledEndGeo = new THREE.BoxGeometry(0.36, 1.05, 70);
  disposables.push(ledTex, ledMat, ledLongGeo, ledEndGeo);

  const ledTop = new THREE.Mesh(ledLongGeo, ledMat);
  ledTop.position.set(0, 0.52, -HALF_W - 4.5);
  const ledLeft = new THREE.Mesh(ledEndGeo, ledMat);
  ledLeft.position.set(-HALF_L - 5.2, 0.52, 0);
  const ledRight = new THREE.Mesh(ledEndGeo, ledMat);
  ledRight.position.set(HALF_L + 5.2, 0.52, 0);
  root.add(ledTop, ledLeft, ledRight);

  // Pitchside Touchline VAR Monitor Booth
  const varBoothPos = new THREE.Vector3(0, 0, HALF_W + 2.2);
  const boothGroup = new THREE.Group();
  boothGroup.position.copy(varBoothPos);
  const pedGeo = new THREE.BoxGeometry(1.15, 1.45, 0.65);
  const pedMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.65, roughness: 0.28 });
  const scrGeo = new THREE.PlaneGeometry(0.95, 0.58);
  const varScreenMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const hoodGeo = new THREE.BoxGeometry(1.15, 0.14, 0.85);
  const boothPed = new THREE.Mesh(pedGeo, pedMat);
  boothPed.position.y = 0.72;
  const boothScr = new THREE.Mesh(scrGeo, varScreenMat);
  boothScr.position.set(0, 1.18, -0.34);
  boothScr.rotation.y = Math.PI;
  const boothHood = new THREE.Mesh(hoodGeo, pedMat);
  boothHood.position.set(0, 1.48, -0.1);
  boothGroup.add(boothPed, boothScr, boothHood);
  root.add(boothGroup);
  disposables.push(pedGeo, pedMat, scrGeo, varScreenMat, hoodGeo);

  // Dugouts & Team Benches
  const benchGeo = new THREE.BoxGeometry(8.2, 2.2, 2.2);
  const benchMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.35,
    metalness: 0.45,
  });
  const glassGeo = new THREE.BoxGeometry(8.2, 0.14, 2.5);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.18,
    transparent: true,
    opacity: 0.42,
  });
  disposables.push(benchGeo, benchMat, glassGeo, glassMat);

  for (const bx of [-14, 14]) {
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(bx, 1.1, HALF_W + 5.0);
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.set(bx, 2.25, HALF_W + 4.8);
    root.add(bench, glass);
  }

  // Touchline Managers + Physio + Two Checkered-Flag Linesmen
  const homeManager = buildSoccerActorRig({
    jerseyHex: 0x27272a,
    shortsHex: 0x09090b,
    skinHex: 0xf1c27d,
    hairHex: 0x78716c,
    hairStyle: 2,
    shadowTex: params.shadowTex,
    scale: 1.04,
  });
  homeManager.root.position.set(-14, 0, HALF_W + 2.6);
  homeManager.root.rotation.y = Math.PI;
  root.add(homeManager.root);
  disposables.push(...homeManager.disposables);

  const awayManager = buildSoccerActorRig({
    jerseyHex: 0x1e293b,
    shortsHex: 0x0f172a,
    skinHex: 0xe0ac69,
    hairHex: 0x1c1917,
    hairStyle: 1,
    shadowTex: params.shadowTex,
    scale: 1.04,
  });
  awayManager.root.position.set(14, 0, HALF_W + 2.6);
  awayManager.root.rotation.y = Math.PI;
  root.add(awayManager.root);
  disposables.push(...awayManager.disposables);

  const physioRig = buildSoccerActorRig({
    jerseyHex: 0x0d9488,
    shortsHex: 0x0f172a,
    skinHex: 0xe0ac69,
    hairHex: 0x292524,
    isPhysio: true,
    shadowTex: params.shadowTex,
    scale: 1.0,
  });
  physioRig.root.position.set(-7, 0, HALF_W + 3.1);
  physioRig.root.rotation.y = Math.PI;
  root.add(physioRig.root);
  disposables.push(...physioRig.disposables);

  const linesmanNorth = buildSoccerActorRig({
    jerseyHex: 0xfacc15,
    shortsHex: 0x09090b,
    skinHex: 0xf1c27d,
    hairHex: 0x1c1917,
    isReferee: true,
    showFlagProp: true,
    shadowTex: params.shadowTex,
    scale: 1.01,
  });
  linesmanNorth.root.position.set(-18, 0, -HALF_W - 1.15);
  root.add(linesmanNorth.root);
  disposables.push(...linesmanNorth.disposables);

  const linesmanSouth = buildSoccerActorRig({
    jerseyHex: 0xfacc15,
    shortsHex: 0x09090b,
    skinHex: 0xc68642,
    hairHex: 0x09090b,
    isReferee: true,
    showFlagProp: true,
    shadowTex: params.shadowTex,
    scale: 1.01,
  });
  linesmanSouth.root.position.set(18, 0, HALF_W + 1.15);
  linesmanSouth.root.rotation.y = Math.PI;
  root.add(linesmanSouth.root);
  disposables.push(...linesmanSouth.disposables);

  // Multi-Tier Terraced Stadium Bowl + Cantilever Steel Roof Canopies
  const standMat = new THREE.MeshStandardMaterial({ color: 0x232730, roughness: 0.85 });
  const upperTierMat = new THREE.MeshStandardMaterial({ color: 0x181f2c, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.34,
    metalness: 0.72,
  });
  disposables.push(standMat, upperTierMat, roofMat);

  const standConfigs: { x: number; z: number; w: number; d: number; h: number; full: boolean }[] = [
    { x: 0, z: -HALF_W - 14, w: 132, d: 20, h: 12, full: true },
    { x: -HALF_L - 16, z: 0, w: 20, d: 90, h: 11, full: true },
    { x: HALF_L + 16, z: 0, w: 20, d: 90, h: 11, full: true },
    { x: 0, z: HALF_W + 16, w: 132, d: 14, h: 7.5, full: false },
  ];

  for (const sc of standConfigs) {
    const stGeo = new THREE.BoxGeometry(sc.w, sc.h, sc.d);
    const st = new THREE.Mesh(stGeo, standMat);
    st.position.set(sc.x, sc.h / 2, sc.z);
    st.receiveShadow = true;
    root.add(st);
    disposables.push(stGeo);

    if (sc.full) {
      const upGeo = new THREE.BoxGeometry(sc.w * 0.96, 6.5, sc.d * 0.55);
      const up = new THREE.Mesh(upGeo, upperTierMat);
      const offZ = sc.z < 0 ? -5.5 : 0;
      const offX = sc.x < -40 ? -5.5 : sc.x > 40 ? 5.5 : 0;
      up.position.set(sc.x + offX, sc.h + 3.2, sc.z + offZ);
      root.add(up);

      const rfGeo = new THREE.BoxGeometry(sc.w + 4, 1.1, sc.d + 7);
      const rf = new THREE.Mesh(rfGeo, roofMat);
      rf.position.set(sc.x, sc.h + 9.5, sc.z);
      root.add(rf);
      disposables.push(upGeo, rfGeo);
    }
  }

  // Two Corner Jumbotron Video Scoreboards
  const jumboGeo = new THREE.BoxGeometry(15, 6.8, 1.2);
  const jumboScreenGeo = new THREE.PlaneGeometry(13.8, 5.6);
  const jumboScreenMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.72,
    roughness: 0.25,
  });
  disposables.push(jumboGeo, jumboScreenGeo, jumboScreenMat);
  for (const jx of [-HALF_L - 12, HALF_L + 12]) {
    const jFrame = new THREE.Mesh(jumboGeo, roofMat);
    jFrame.position.set(jx, 21.5, -HALF_W - 14);
    jFrame.lookAt(0, 4, 0);
    const jScreen = new THREE.Mesh(jumboScreenGeo, jumboScreenMat);
    jScreen.position.set(0, 0, 0.65);
    jFrame.add(jScreen);
    root.add(jFrame);
  }

  // 4 Corner Floodlight Towers + Soft Atmospheric Light Cones
  const pylonGeo = new THREE.CylinderGeometry(0.65, 1.05, 36, 10);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.68,
    roughness: 0.32,
  });
  const headGeo = new THREE.BoxGeometry(7.2, 3.4, 1.0);
  const headEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: params.mode === 'derby' ? 0xfef3c7 : 0xf8fafc,
    emissiveIntensity: 1.65,
  });
  const beamGeo = new THREE.ConeGeometry(16, 48, 16, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: params.mode === 'derby' ? 0xfef3c7 : 0xe0f2fe,
    transparent: true,
    opacity: 0.036,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(pylonGeo, pylonMat, headGeo, headEmissiveMat, beamGeo, beamMat);

  for (const fx of [-HALF_L - 21, HALF_L + 21]) {
    for (const fz of [-HALF_W - 19, HALF_W + 19]) {
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(fx, 18, fz);
      const bank = new THREE.Mesh(headGeo, headEmissiveMat);
      bank.position.set(fx, 36.2, fz);
      bank.lookAt(0, 0, 0);

      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(fx * 0.68, 18, fz * 0.68);
      beam.lookAt(0, 0, 0);
      beam.rotateX(-Math.PI / 2);
      root.add(pylon, bank, beam);
    }
  }

  // Goal-End Derby Stadium Smoke Flares
  const flareGeo = new THREE.CylinderGeometry(0.45, 1.4, 8.5, 10, 1, true);
  const flareMeshes: StadiumWorld3D['flareMeshes'] = [];
  for (let i = 0; i < 4; i++) {
    const fMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xf43f5e : 0x38bdf8,
      transparent: true,
      opacity: params.mode === 'derby' ? 0.22 : 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fMesh = new THREE.Mesh(flareGeo, fMat);
    fMesh.position.set(i < 2 ? -HALF_L - 10 : HALF_L + 10, 6.5, i % 2 === 0 ? -16 : 16);
    root.add(fMesh);
    flareMeshes.push({ mesh: fMesh, mat: fMat, phase: i * 1.4 });
    disposables.push(fMat);
  }
  disposables.push(flareGeo);

  // Instanced Stadium Crowd (420 spectators around North, West, East stands)
  const crowdBase: { x: number; y: number; z: number; rotY: number; phase: number; scale: number }[] = [];
  for (let i = 0; i < 220; i++) {
    const t = i / 220;
    const x = -58 + t * 116;
    const tier = i % 4;
    crowdBase.push({
      x,
      y: 3.2 + tier * 2.5,
      z: -HALF_W - 6.8 - tier * 3.1,
      rotY: 0,
      phase: i * 0.65,
      scale: 0.88 + ((i * 13) % 9) * 0.03,
    });
  }
  for (let i = 0; i < 100; i++) {
    const t = i / 100;
    const z = -34 + t * 68;
    const tier = i % 3;
    crowdBase.push({
      x: -HALF_L - 8.5 - tier * 3.1,
      y: 3.2 + tier * 2.5,
      z,
      rotY: Math.PI / 2,
      phase: i * 0.9,
      scale: 0.88 + ((i * 17) % 9) * 0.03,
    });
    crowdBase.push({
      x: HALF_L + 8.5 + tier * 3.1,
      y: 3.2 + tier * 2.5,
      z,
      rotY: -Math.PI / 2,
      phase: i * 1.1,
      scale: 0.88 + ((i * 19) % 9) * 0.03,
    });
  }

  const specGeo = new THREE.CapsuleGeometry(0.42, 0.9, 4, 6);
  const specMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
  const crowdMesh = new THREE.InstancedMesh(specGeo, specMat, crowdBase.length);
  crowdMesh.frustumCulled = false;
  const palette = [0xdc2626, 0x0284c7, 0xf8fafc, 0xf59e0b, 0x334155];
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  crowdBase.forEach((c, idx) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(0, c.rotY, 0);
    dummy.scale.setScalar(c.scale);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(idx, dummy.matrix);
    col.setHex(palette[idx % palette.length]);
    crowdMesh.setColorAt(idx, col);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  root.add(crowdMesh);
  disposables.push(specGeo, specMat);

  return {
    root,
    turfMat,
    crowdMesh,
    crowdBase,
    homeManager,
    awayManager,
    linesmanNorth,
    linesmanSouth,
    physioRig,
    varBoothPos,
    varScreenMat,
    flareMeshes,
    disposables,
  };
}
