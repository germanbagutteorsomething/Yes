import * as THREE from 'three';

export const PITCH_LENGTH = 105;
export const PITCH_WIDTH = 68;
export const HALF_L = PITCH_LENGTH / 2; // 52.5
export const HALF_W = PITCH_WIDTH / 2; // 34
export const GOAL_HALF_W = 3.66;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.1;
export const BALL_RADIUS = 0.24;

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
  leftArm: THREE.Group;
  rightArm: THREE.Group;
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
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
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
      const nx = Math.round(128 + (r - 0.5) * 44);
      const ny = Math.round(128 + (Math.cos(x * 0.7 + y * 0.9) * 0.5) * 32);
      data[idx] = Math.max(0, Math.min(255, nx));
      data[idx + 1] = Math.max(0, Math.min(255, ny));
      data[idx + 2] = 242;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 18);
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

  // Outer pitch apron
  ctx.fillStyle = '#134e29';
  ctx.fillRect(0, 0, W, H);

  // Mowed 18 vertical + subtle horizontal cross-cut stadium stripes
  const stripes = 18;
  const stripeW = PITCH_LENGTH / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#176636' : '#1d7a40';
    ctx.fillRect(px(i * stripeW), py(0), stripeW * scX + 1, PITCH_WIDTH * scY);
  }
  for (let j = 0; j < 10; j++) {
    if (j % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
      ctx.fillRect(px(0), py((j / 10) * PITCH_WIDTH), PITCH_LENGTH * scX, (PITCH_WIDTH / 10) * scY);
    }
  }

  // Subtle grass grain
  for (let i = 0; i < 11000; i++) {
    const rx = (i * 7919) % W;
    const ry = (i * 6271) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.036)';
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Box wear around 6-yard goal mouths & center spot
  for (const bx of [5.5, 99.5]) {
    const g = ctx.createRadialGradient(px(bx), py(34), 8, px(bx), py(34), 76);
    g.addColorStop(0, 'rgba(68, 52, 28, 0.2)');
    g.addColorStop(1, 'rgba(68, 52, 28, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px(bx), py(34), 76, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp FIFA chalk markings
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.96)';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
  ctx.lineWidth = 4.2;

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
    ctx.arc(px(sx), py(34), 4.6, 0, Math.PI * 2);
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

  // Dashed Technical Area Boxes along South Touchline
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.strokeRect(px(33.5), py(69), 10 * scX, 2.2 * scY);
  ctx.strokeRect(px(61.5), py(69), 10 * scX, 2.2 * scY);
  // VAR Review Box on touchline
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
      const x = cx + Math.cos(a) * 24;
      const y = cy + Math.sin(a) * 24;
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

function createBackNumberTexture(num: number, bgHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(bgHex);
  ctx.fillStyle = `#${col.getHexString()}`;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 78px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 66);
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
    mode === 'cup-final' ? '#1d4ed8' : mode === 'derby' ? '#991b1b' : '#065f46';
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, 1024, 64);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 4, 1024, 56);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px monospace';
  ctx.textBaseline = 'middle';
  const slogans = [
    'FIFAPRO STADIUM 3D',
    'VAR LASER SYNC',
    'SQUARE8 CHAMPIONSHIP',
    'FAIR PLAY OFFICIAL',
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
 * Builds an articulated 14-part 3D soccer actor (players, keepers, referee, linesmen, managers, physio)
 * with sculpted shoulders, torso taper, squad number plate, ankle tape, two-tone cleats, hair variations & captain armband.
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

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: params.jerseyHex,
    roughness: 0.64,
    metalness: 0.06,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: params.shortsHex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: params.skinHex,
    roughness: 0.58,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: params.hairHex,
    roughness: 0.85,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: params.isReferee ? 0x18181b : params.isKeeper ? 0xfacc15 : 0xf8fafc,
    roughness: 0.36,
    metalness: 0.18,
  });
  const bootSoleMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.65,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: params.isReferee ? 0x18181b : params.jerseyHex,
    roughness: 0.82,
  });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.75,
  });
  disposables.push(jerseyMat, shortsMat, skinMat, hairMat, bootMat, bootSoleMat, sockMat, tapeMat);

  // Soft contact shadow disk on turf
  const shadowGeo = new THREE.PlaneGeometry(1.62, 1.62);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: params.shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.75,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);
  disposables.push(shadowGeo, shadowMat);

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(s);
  root.add(bodyPivot);

  // Articulated Legs: Thigh -> Knee -> Calf/Sock + Ankle Tape + Cleats
  const thighGeo = new THREE.CylinderGeometry(0.148, 0.118, 0.38, 10);
  const shinGeo = new THREE.CylinderGeometry(0.105, 0.082, 0.43, 10);
  const tapeGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.07, 10);
  const bootGeo = new THREE.BoxGeometry(0.18, 0.12, 0.37);
  const soleGeo = new THREE.BoxGeometry(0.185, 0.04, 0.38);
  disposables.push(thighGeo, shinGeo, tapeGeo, bootGeo, soleGeo);

  const buildLeg = (offsetX: number) => {
    const hip = new THREE.Group();
    hip.position.set(offsetX, 0.88, 0);

    const thigh = new THREE.Mesh(thighGeo, shortsMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    hip.add(knee);

    const sockSeg = new THREE.Mesh(shinGeo, sockMat);
    sockSeg.position.y = -0.21;
    sockSeg.castShadow = true;
    knee.add(sockSeg);

    const tape = new THREE.Mesh(tapeGeo, tapeMat);
    tape.position.y = -0.37;
    knee.add(tape);

    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, -0.42, 0.075);
    boot.castShadow = true;
    knee.add(boot);

    const sole = new THREE.Mesh(soleGeo, bootSoleMat);
    sole.position.set(0, -0.48, 0.075);
    knee.add(sole);

    return { hip, knee };
  };

  const legL = buildLeg(-0.16);
  const legR = buildLeg(0.16);
  const leftLeg = legL.hip;
  const rightLeg = legR.hip;
  const leftKnee = legL.knee;
  const rightKnee = legR.knee;
  bodyPivot.add(leftLeg, rightLeg);

  // Pelvis / Shorts Waist
  const waistGeo = new THREE.CylinderGeometry(0.27, 0.285, 0.22, 12);
  const waist = new THREE.Mesh(waistGeo, shortsMat);
  waist.position.y = 0.96;
  waist.castShadow = true;
  bodyPivot.add(waist);
  disposables.push(waistGeo);

  // Sculpted Upper Body Group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.04, 0);
  bodyPivot.add(torsoGroup);

  const torsoGeo = new THREE.CylinderGeometry(0.32, 0.25, 0.64, 12);
  const torso = new THREE.Mesh(torsoGeo, jerseyMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  torsoGroup.add(torso);
  disposables.push(torsoGeo);

  // Broad Sculpted Deltoid Shoulders
  const shoulderCapGeo = new THREE.SphereGeometry(0.125, 10, 8);
  const shL = new THREE.Mesh(shoulderCapGeo, jerseyMat);
  shL.position.set(-0.33, 0.59, 0);
  const shR = new THREE.Mesh(shoulderCapGeo, jerseyMat);
  shR.position.set(0.33, 0.59, 0);
  torsoGroup.add(shL, shR);
  disposables.push(shoulderCapGeo);

  // Back Squad Number Plate
  if (params.squadNumber !== undefined) {
    const numTex = createBackNumberTexture(params.squadNumber, params.jerseyHex);
    const numGeo = new THREE.PlaneGeometry(0.34, 0.34);
    const numMat = new THREE.MeshStandardMaterial({
      map: numTex,
      roughness: 0.68,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const numMesh = new THREE.Mesh(numGeo, numMat);
    numMesh.rotation.y = Math.PI;
    numMesh.position.set(0, 0.39, -0.285);
    torsoGroup.add(numMesh);
    disposables.push(numTex, numGeo, numMat);
  }

  // Collar / Neck Trim
  const collarGeo = new THREE.CylinderGeometry(0.13, 0.21, 0.11, 12);
  const collarMat = new THREE.MeshStandardMaterial({
    color: params.isReferee ? 0x18181b : 0xf8fafc,
    roughness: 0.65,
  });
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.position.y = 0.67;
  torsoGroup.add(collar);
  disposables.push(collarGeo, collarMat);

  // Sculpted Head & Diverse Hair Styles
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.74, 0);
  torsoGroup.add(headGroup);

  const neckGeo = new THREE.CylinderGeometry(0.085, 0.1, 0.12, 8);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = 0.03;
  headGroup.add(neck);

  const headGeo = new THREE.SphereGeometry(0.205, 14, 12);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.17;
  head.scale.set(0.95, 1.06, 1.0);
  head.castShadow = true;
  headGroup.add(head);

  const style = (params.hairStyle ?? 0) % 4;
  const hairGeo =
    style === 1
      ? new THREE.BoxGeometry(0.12, 0.14, 0.32)
      : style === 2
      ? new THREE.SphereGeometry(0.235, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)
      : new THREE.SphereGeometry(0.215, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const hair = new THREE.Mesh(hairGeo, hairMat);
  hair.position.set(0, style === 1 ? 0.35 : 0.2, style === 1 ? -0.02 : 0);
  if (style !== 1) hair.rotation.x = -0.2;
  headGroup.add(hair);
  disposables.push(neckGeo, headGeo, hairGeo);

  // Arms
  const sleeveGeo = new THREE.CylinderGeometry(0.098, 0.085, 0.26, 10);
  const foreArmGeo = new THREE.CylinderGeometry(0.075, 0.062, 0.36, 10);
  const handGeo = new THREE.SphereGeometry(0.082, 10, 8);
  const handMat = params.isKeeper
    ? new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 })
    : skinMat;
  if (params.isKeeper) disposables.push(handMat);
  disposables.push(sleeveGeo, foreArmGeo, handGeo);

  const buildArm = (offsetX: number, addCaptainBand: boolean) => {
    const sh = new THREE.Group();
    sh.position.set(offsetX, 0.58, 0);

    const sleeve = new THREE.Mesh(sleeveGeo, jerseyMat);
    sleeve.position.y = -0.13;
    sleeve.castShadow = true;
    sh.add(sleeve);

    if (addCaptainBand) {
      const bandGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.07, 10);
      const bandMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.2,
        roughness: 0.4,
      });
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.y = -0.2;
      sh.add(band);
      disposables.push(bandGeo, bandMat);
    }

    const fore = new THREE.Mesh(foreArmGeo, skinMat);
    fore.position.y = -0.4;
    fore.castShadow = true;
    sh.add(fore);

    const hand = new THREE.Mesh(handGeo, handMat);
    hand.position.y = -0.6;
    sh.add(hand);

    return sh;
  };

  const leftArm = buildArm(-0.38, Boolean(params.isCaptain));
  const rightArm = buildArm(0.38, false);
  torsoGroup.add(leftArm, rightArm);

  // Physio Medical Cross Bag on Right Hip
  if (params.isPhysio) {
    const bagGeo = new THREE.BoxGeometry(0.24, 0.2, 0.34);
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    const bag = new THREE.Mesh(bagGeo, bagMat);
    bag.position.set(0.08, -0.58, 0.14);
    rightArm.add(bag);
    disposables.push(bagGeo, bagMat);
  }

  // Optional 3D Referee Card in Right Hand
  let cardMesh: THREE.Mesh | undefined;
  let cardMat: THREE.MeshStandardMaterial | undefined;
  if (params.showCardProp) {
    const cGeo = new THREE.BoxGeometry(0.24, 0.34, 0.03);
    cardMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    cardMesh = new THREE.Mesh(cGeo, cardMat);
    cardMesh.position.set(0, -0.72, 0.14);
    cardMesh.visible = false;
    rightArm.add(cardMesh);
    disposables.push(cGeo, cardMat);
  }

  // Optional Checkered Linesman Flag
  let flagArmMesh: THREE.Group | undefined;
  if (params.showFlagProp) {
    flagArmMesh = new THREE.Group();
    const stickGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6);
    const stickMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 });
    const flagTex = createLinesmanFlagTexture();
    const clothGeo = new THREE.PlaneGeometry(0.42, 0.34);
    const clothMat = new THREE.MeshStandardMaterial({
      map: flagTex,
      side: THREE.DoubleSide,
      roughness: 0.7,
    });
    const stick = new THREE.Mesh(stickGeo, stickMat);
    stick.position.set(0, -0.82, 0.25);
    stick.rotation.x = Math.PI * 0.4;
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.set(0.01, -0.96, 0.54);
    cloth.rotation.y = Math.PI / 2;
    flagArmMesh.add(stick, cloth);
    rightArm.add(flagArmMesh);
    disposables.push(stickGeo, stickMat, flagTex, clothGeo, clothMat);
  }

  // Ground rings: Yellow-card indicator ring / Active-incident offender ring
  let yellowRing: THREE.Mesh | undefined;
  let highlightRing: THREE.Mesh | undefined;
  if (!params.isReferee && !params.isPhysio) {
    const yGeo = new THREE.RingGeometry(0.62, 0.78, 24);
    const yMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    yellowRing = new THREE.Mesh(yGeo, yMat);
    yellowRing.rotation.x = -Math.PI / 2;
    yellowRing.position.y = 0.04;
    yellowRing.visible = false;
    root.add(yellowRing);

    const hGeo = new THREE.RingGeometry(0.86, 1.08, 28);
    const hMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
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
    leftArm,
    rightArm,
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
 * Left forearm with SmartWatch Goal-Line HUD + gleaming stainless 3D whistle;
 * Right forearm with switchable Yellow/Red Card OR Silver Vanishing Foam Spray Can.
 */
export function buildFirstPersonRefHandsRig(): FirstPersonRefHandsRig {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.64,
    metalness: 0.06,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.72,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf1c27d,
    roughness: 0.58,
  });
  const whistleMetalMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.94,
    roughness: 0.14,
  });
  const cardMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfacc15,
    emissiveIntensity: 0.3,
    roughness: 0.32,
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
  const watchScreenMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });

  const sleeveGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.26, 10);
  const foreGeo = new THREE.CylinderGeometry(0.042, 0.052, 0.24, 10);
  const handGeo = new THREE.BoxGeometry(0.075, 0.085, 0.095);
  const whistleDrumGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.036, 12);
  const whistleMouthGeo = new THREE.BoxGeometry(0.022, 0.016, 0.046);
  const cardGeo = new THREE.BoxGeometry(0.11, 0.155, 0.009);
  const canGeo = new THREE.CylinderGeometry(0.027, 0.027, 0.145, 12);
  const nozzleGeo = new THREE.CylinderGeometry(0.012, 0.024, 0.035, 10);
  const mistGeo = new THREE.ConeGeometry(0.09, 0.28, 12, 1, true);
  const sprayMistMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const watchBandGeo = new THREE.BoxGeometry(0.062, 0.055, 0.045);
  const watchFaceGeo = new THREE.BoxGeometry(0.046, 0.012, 0.048);
  const ringGeo = new THREE.RingGeometry(0.05, 0.085, 24);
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
    watchScreenMat,
    sleeveGeo,
    foreGeo,
    handGeo,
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

  // Left Arm + SmartWatch + 3D Pea Whistle
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.27, -0.26, -0.34);

  const lSleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
  lSleeve.rotation.x = Math.PI * 0.42;
  lSleeve.position.set(0, -0.05, 0.11);
  const lCuff = new THREE.Mesh(handGeo, cuffMat);
  lCuff.scale.set(0.9, 0.45, 0.55);
  lCuff.position.set(0.015, 0.01, -0.01);
  const lFore = new THREE.Mesh(foreGeo, skinMat);
  lFore.rotation.x = Math.PI * 0.45;
  lFore.position.set(0.02, 0.02, -0.08);
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.set(0.03, 0.05, -0.19);

  // Goal-Line Technology SmartWatch on left wrist
  const watchBand = new THREE.Mesh(watchBandGeo, watchBandMat);
  watchBand.position.set(0.025, 0.042, -0.13);
  const watchFace = new THREE.Mesh(watchFaceGeo, watchScreenMat);
  watchFace.position.set(0.025, 0.071, -0.13);

  const wDrum = new THREE.Mesh(whistleDrumGeo, whistleMetalMat);
  wDrum.rotation.z = Math.PI / 2;
  wDrum.position.set(0.03, 0.085, -0.22);
  const wMouth = new THREE.Mesh(whistleMouthGeo, whistleMetalMat);
  wMouth.position.set(0.03, 0.092, -0.19);

  const whistleRing = new THREE.Mesh(ringGeo, whistleRingMat);
  whistleRing.position.set(0.03, 0.09, -0.26);
  whistleRing.visible = false;

  leftArm.add(lSleeve, lCuff, lFore, lHand, watchBand, watchFace, wDrum, wMouth, whistleRing);
  root.add(leftArm);

  // Right Arm + 3D Sanction Card + Vanishing Spray Can
  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, -0.27, -0.34);

  const rSleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
  rSleeve.rotation.x = Math.PI * 0.42;
  rSleeve.position.set(0, -0.05, 0.11);
  const rCuff = new THREE.Mesh(handGeo, cuffMat);
  rCuff.scale.set(0.9, 0.45, 0.55);
  rCuff.position.set(-0.015, 0.01, -0.01);
  const rFore = new THREE.Mesh(foreGeo, skinMat);
  rFore.rotation.x = Math.PI * 0.45;
  rFore.position.set(-0.02, 0.02, -0.08);
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.set(-0.03, 0.05, -0.19);

  const cardMesh = new THREE.Mesh(cardGeo, cardMat);
  cardMesh.position.set(-0.03, 0.14, -0.22);
  cardMesh.rotation.y = -0.14;
  cardMesh.visible = false;

  // 3D Vanishing Spray Aerosol Can
  const sprayCanGroup = new THREE.Group();
  sprayCanGroup.position.set(-0.03, 0.08, -0.21);
  const canBody = new THREE.Mesh(canGeo, canMat);
  const canNozzle = new THREE.Mesh(nozzleGeo, capMat);
  canNozzle.position.y = 0.088;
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
      const spd = (2.6 + (i % 5) * 0.95) * intensity;
      p.x = wx + (Math.random() - 0.5) * 0.5;
      p.y = 0.08 + Math.random() * 0.14;
      p.z = wz + (Math.random() - 0.5) * 0.5;
      p.vx = -nx * spd * 0.65 - nz * spread + (Math.random() - 0.5) * 1.4;
      p.vy = (2.2 + Math.random() * 2.8) * Math.min(1.4, intensity);
      p.vz = -nz * spd * 0.65 + nx * spread + (Math.random() - 0.5) * 1.4;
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
        const sc = Math.max(0.001, (p.life / p.maxLife) * 1.25);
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
  const geo = new THREE.BoxGeometry(0.028, 0.72, 0.028);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.36,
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
  const netMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.85,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    wireframe: true,
  });
  disposables.push(postMat, netMat);

  const postGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_HEIGHT, 12);
  const barGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_HALF_W * 2, 12);
  const backGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT, 8, 6);
  const fullBackGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_HEIGHT, 14, 6);
  const topNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HALF_W * 2, 6, 14);
  disposables.push(postGeo, barGeo, backGeo, fullBackGeo, topNetGeo);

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

  g.add(pL, pR, bar, backNet, sideNetL, sideNetR, topNet);
  return g;
}

export function buildRefereeStadiumWorld3D(params: {
  mode: string;
  maxAniso: number;
  shadowTex: THREE.CanvasTexture;
}): StadiumWorld3D {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();

  // Championship Turf Field with Procedural Normal Map
  const turfTex = createFullPitchTurfTexture(params.maxAniso);
  const turfNorm = createTurfNormalTexture(params.maxAniso);
  const turfGeo = new THREE.PlaneGeometry(115, 76);
  const turfMat = new THREE.MeshStandardMaterial({
    map: turfTex,
    normalMap: turfNorm,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.88,
    metalness: 0.02,
  });
  const turf = new THREE.Mesh(turfGeo, turfMat);
  turf.rotation.x = -Math.PI / 2;
  turf.receiveShadow = true;
  root.add(turf);
  disposables.push(turfTex, turfNorm, turfGeo, turfMat);

  // Outer Stadium Athletic Track Apron (red/slate running surround + dark stadium floor)
  const trackGeo = new THREE.PlaneGeometry(142, 102);
  const trackMat = new THREE.MeshStandardMaterial({
    color: params.mode === 'derby' ? 0x292524 : 0x1e293b,
    roughness: 0.92,
  });
  const track = new THREE.Mesh(trackGeo, trackMat);
  track.rotation.x = -Math.PI / 2;
  track.position.y = -0.025;
  track.receiveShadow = true;
  root.add(track);

  const outerGeo = new THREE.PlaneGeometry(250, 200);
  const outerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.96 });
  const outer = new THREE.Mesh(outerGeo, outerMat);
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.05;
  root.add(outer);
  disposables.push(trackGeo, trackMat, outerGeo, outerMat);

  // Both 3D Goals
  root.add(buildGoalFrame3D(-HALF_L, disposables));
  root.add(buildGoalFrame3D(HALF_L, disposables));

  // Corner Flags
  const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const flagGeo = new THREE.PlaneGeometry(0.55, 0.38);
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
      cloth.position.set(cx + (cx > 0 ? -0.25 : 0.25), 1.32, cz);
      root.add(pole, cloth);
    }
  }

  // Illuminated LED Advertising Perimeter Boards with Sponsor Graphics
  const ledTex = createLedSponsorTexture(params.mode);
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissive: params.mode === 'cup-final' ? 0x1d4ed8 : params.mode === 'derby' ? 0x991b1b : 0x059669,
    emissiveMap: ledTex,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  const ledLongGeo = new THREE.BoxGeometry(108, 1.15, 0.38);
  const ledEndGeo = new THREE.BoxGeometry(0.38, 1.15, 70);
  disposables.push(ledTex, ledMat, ledLongGeo, ledEndGeo);

  const ledTop = new THREE.Mesh(ledLongGeo, ledMat);
  ledTop.position.set(0, 0.57, -HALF_W - 4.5);
  const ledLeft = new THREE.Mesh(ledEndGeo, ledMat);
  ledLeft.position.set(-HALF_L - 5.2, 0.57, 0);
  const ledRight = new THREE.Mesh(ledEndGeo, ledMat);
  ledRight.position.set(HALF_L + 5.2, 0.57, 0);
  root.add(ledTop, ledLeft, ledRight);

  // Pitchside Touchline VAR Monitor Booth (Center South Touchline)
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

  // Dugouts & Team Benches (South Touchline)
  const benchGeo = new THREE.BoxGeometry(8.2, 2.3, 2.2);
  const benchMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.35,
    metalness: 0.45,
  });
  const glassGeo = new THREE.BoxGeometry(8.2, 0.15, 2.5);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.18,
    transparent: true,
    opacity: 0.42,
  });
  disposables.push(benchGeo, benchMat, glassGeo, glassMat);

  for (const bx of [-14, 14]) {
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(bx, 1.15, HALF_W + 5.0);
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.set(bx, 2.35, HALF_W + 4.8);
    root.add(bench, glass);
  }

  // Touchline Managers + Medical Physio + Two Animated Checkered-Flag Linesmen!
  const homeManager = buildSoccerActorRig({
    jerseyHex: 0x27272a,
    shortsHex: 0x09090b,
    skinHex: 0xf1c27d,
    hairHex: 0x78716c,
    hairStyle: 2,
    shadowTex: params.shadowTex,
    scale: 1.06,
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
    scale: 1.06,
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
    scale: 1.02,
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
    scale: 1.03,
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
    scale: 1.03,
  });
  linesmanSouth.root.position.set(18, 0, HALF_W + 1.15);
  linesmanSouth.root.rotation.y = Math.PI;
  root.add(linesmanSouth.root);
  disposables.push(...linesmanSouth.disposables);

  // Multi-Tier Terraced Stadium Stands + Cantilever Steel Roof Canopies + Giant Jumbotrons
  const standMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });
  const upperTierMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.32,
    metalness: 0.72,
  });
  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.3,
    metalness: 0.8,
  });
  disposables.push(standMat, upperTierMat, roofMat, trussMat);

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
      // Upper balcony tier & roof truss fascia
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

  // Two Giant Corner Jumbotron Video Scoreboards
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

  // 4 Corner Floodlight Towers + Volumetric Light Cones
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
    opacity: 0.042,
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
      opacity: params.mode === 'derby' ? 0.24 : 0.0,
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
