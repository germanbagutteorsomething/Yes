import * as THREE from 'three';
import type { MetroDashPowerUpKind, MetroDashSkinDef } from '../types/metrodash';

export const LANE_WIDTH = 2.8;
export const TRAIN_HEIGHT = 2.65;
export const TRAIN_WIDTH = 2.25;

export interface TrainPalette {
  body: number;
  stripe: number;
  roof: number;
  trim: number;
}

export const TRAIN_PALETTES: TrainPalette[] = [
  { body: 0xd93832, stripe: 0xfef3c7, roof: 0xd6d3d1, trim: 0x1e293b }, // Express Red
  { body: 0x1d4ed8, stripe: 0xbae6fd, roof: 0xe2e8f0, trim: 0x0f172a }, // Metro Cobalt
  { body: 0x047857, stripe: 0xfde047, roof: 0xe5e7eb, trim: 0x111827 }, // Emerald Line
  { body: 0xea580c, stripe: 0xfef9c3, roof: 0xd4d4d8, trim: 0x18181b }, // Sunset Cargo
];

export interface RunnerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  jetpackGroup: THREE.Group;
  hoverboardGroup: THREE.Group;
  magnetHalo: THREE.Mesh;
  leftShoeGlow: THREE.Mesh;
  rightShoeGlow: THREE.Mesh;
  shadow: THREE.Mesh;
  applySkin: (skin: MetroDashSkinDef) => void;
  hoodieMat: THREE.MeshStandardMaterial;
  capMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  boardMat: THREE.MeshStandardMaterial;
  boardGlowMat: THREE.MeshStandardMaterial;
}

export function createTrackTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Crushed gravel ballast base
  ctx.fillStyle = '#5c5852';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 2 + Math.random() * 3.5;
    const v = 70 + Math.floor(Math.random() * 52);
    ctx.fillStyle = `rgb(${v + 4}, ${v}, ${v - 5})`;
    ctx.fillRect(x, y, s, s);
  }

  // Three track lanes aligned exactly with world TRACK_WIDTH=10.6 and LANE_WIDTH=2.8
  // UV center = 0.5 + (lane * 2.8) / 10.6 -> 121, 256, 391 px
  // Train bogie wheel x = ±0.95 -> offset = 0.95 / 10.6 * 512 = ±46 px
  const centers = [121, 256, 391];
  for (const cx of centers) {
    // Darker recessed track bed groove
    ctx.fillStyle = 'rgba(28, 25, 23, 0.38)';
    ctx.fillRect(cx - 64, 0, 128, 512);

    // Wooden sleepers spaced cleanly along track
    for (let y = 8; y < 512; y += 32) {
      ctx.fillStyle = '#4a3525';
      ctx.fillRect(cx - 58, y, 116, 13);
      ctx.fillStyle = '#6b4e37';
      ctx.fillRect(cx - 56, y + 1, 112, 4);
      // Rail tie plates & bolts
      ctx.fillStyle = '#292524';
      ctx.fillRect(cx - 51, y + 2, 10, 9);
      ctx.fillRect(cx + 41, y + 2, 10, 9);
    }

    // Twin gleaming steel rails matching bogie wheels
    for (const rx of [cx - 46, cx + 46]) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(rx - 5, 0, 10, 512);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(rx - 3, 0, 6, 512);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(rx - 1, 0, 2, 512);
    }
  }

  // Side concrete curb strips along retaining walls
  ctx.fillStyle = '#a8a29e';
  ctx.fillRect(0, 0, 16, 512);
  ctx.fillRect(496, 0, 16, 512);
  ctx.fillStyle = '#d6d3d1';
  ctx.fillRect(14, 0, 4, 512);
  ctx.fillRect(494, 0, 4, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 9);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHazardStripeTexture(
  primary: string,
  secondary: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = secondary;
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 56, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBuildingFacadeTexture(
  baseHex: string,
  litHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  // Horizontal concrete bands
  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 256, 6);
  }

  // Windows grid
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 20 + col * 58;
      const wy = 16 + row * 64;
      const warm = (row * 7 + col * 3) % 5 === 0;
      ctx.fillStyle = warm ? litHex : '#1f2937';
      ctx.fillRect(wx, wy, 36, 40);
      ctx.fillStyle = warm ? 'rgba(255,255,255,0.45)' : 'rgba(148,163,184,0.28)';
      ctx.fillRect(wx + 3, wy + 3, 12, 34);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d6d3d1';
  ctx.fillRect(0, 0, 512, 256);

  // Concrete panel seams
  ctx.fillStyle = '#a8a29e';
  for (let x = 0; x < 512; x += 128) {
    ctx.fillRect(x, 0, 4, 256);
  }
  ctx.fillRect(0, 200, 512, 56);

  // Playful painted street-art accent stripes
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(24, 96, 180, 22);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(140, 122, 165, 18);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(320, 88, 150, 26);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(344, 120, 110, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createShadowBlob(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 58);
  grad.addColorStop(0, 'rgba(0,0,0,0.5)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

export function createRunnerModel(skin: MetroDashSkinDef): RunnerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const hoodieMat = new THREE.MeshStandardMaterial({
    color: skin.hoodieHex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: skin.capHex,
    roughness: 0.6,
    metalness: 0.1,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: skin.pantsHex,
    roughness: 0.85,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: skin.shoeHex,
    roughness: 0.45,
    metalness: 0.15,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf1c29b,
    roughness: 0.68,
    metalness: 0.02,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.6,
    metalness: 0.05,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.45,
  });
  const boardMat = new THREE.MeshStandardMaterial({
    color: skin.boardHex,
    roughness: 0.3,
    metalness: 0.55,
  });
  const boardGlowMat = new THREE.MeshStandardMaterial({
    color: skin.boardGlowHex,
    emissive: skin.boardGlowHex,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.2,
  });

  // Torso (hoodie)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), hoodieMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Backpack
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.22), packMat);
  backpack.position.set(0, 1.2, 0.26);
  backpack.castShadow = true;
  bodyPivot.add(backpack);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  head.position.y = 1.78;
  head.castShadow = true;
  bodyPivot.add(head);

  // Backwards cap
  const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.45), capMat);
  capCrown.position.y = 1.98;
  capCrown.castShadow = true;
  bodyPivot.add(capCrown);
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.22), capMat);
  capBrim.position.set(0, 1.93, 0.28);
  bodyPivot.add(capBrim);

  // Arms
  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.42, 1.46, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.54, 0.22), hoodieMat);
    sleeve.position.y = -0.24;
    sleeve.castShadow = true;
    pivot.add(sleeve);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), skinMat);
    hand.position.y = -0.56;
    pivot.add(hand);
    return pivot;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Legs + Sneakers + Super-Sneaker Glow Rings
  const shoeGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const buildLeg = (side: -1 | 1): { group: THREE.Group; glow: THREE.Mesh } => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.17, 0.82, 0);
    const pant = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, 0.26), pantsMat);
    pant.position.y = -0.29;
    pant.castShadow = true;
    pivot.add(pant);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.42), shoeMat);
    shoe.position.set(0, -0.66, -0.06);
    shoe.castShadow = true;
    pivot.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.06, 0.44), soleMat);
    sole.position.set(0, -0.76, -0.06);
    pivot.add(sole);

    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.48), shoeGlowMat);
    glow.position.set(0, -0.74, -0.06);
    glow.visible = false;
    pivot.add(glow);

    return { group: pivot, glow };
  };
  const lLeg = buildLeg(-1);
  const rLeg = buildLeg(1);
  bodyPivot.add(lLeg.group, rLeg.group);

  // Jetpack Group (visible while Jetpack power-up is active)
  const jetpackGroup = new THREE.Group();
  const canisterMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.22,
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  for (const sx of [-0.18, 0.18]) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 12), canisterMat);
    can.position.set(sx, 1.22, 0.36);
    jetpackGroup.add(can);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 10), packMat);
    nozzle.position.set(sx, 0.9, 0.36);
    nozzle.rotation.x = Math.PI;
    jetpackGroup.add(nozzle);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.65, 10), flameMat);
    flame.position.set(sx, 0.54, 0.36);
    flame.rotation.x = Math.PI;
    jetpackGroup.add(flame);
  }
  jetpackGroup.visible = false;
  bodyPivot.add(jetpackGroup);

  // Hoverboard Group (visible while Hoverboard is active)
  const hoverboardGroup = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.11, 1.9), boardMat);
  deck.position.y = 0.14;
  deck.castShadow = true;
  hoverboardGroup.add(deck);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.11, 12), boardMat);
  nose.position.set(0, 0.14, -0.95);
  hoverboardGroup.add(nose);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.11, 12), boardMat);
  tail.position.set(0, 0.14, 0.95);
  hoverboardGroup.add(tail);
  const neonRail = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.05, 1.75), boardGlowMat);
  neonRail.position.y = 0.13;
  hoverboardGroup.add(neonRail);
  hoverboardGroup.visible = false;
  root.add(hoverboardGroup);

  // Magnet aura ring
  const magnetHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.05, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.72 })
  );
  magnetHalo.rotation.x = Math.PI / 2;
  magnetHalo.position.y = 1.2;
  magnetHalo.visible = false;
  bodyPivot.add(magnetHalo);

  const shadow = createShadowBlob();
  root.add(shadow);

  const applySkin = (nextSkin: MetroDashSkinDef) => {
    hoodieMat.color.set(nextSkin.hoodieHex);
    capMat.color.set(nextSkin.capHex);
    pantsMat.color.set(nextSkin.pantsHex);
    shoeMat.color.set(nextSkin.shoeHex);
    boardMat.color.set(nextSkin.boardHex);
    boardGlowMat.color.set(nextSkin.boardGlowHex);
    boardGlowMat.emissive.set(nextSkin.boardGlowHex);
  };

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg: lLeg.group,
    rightLeg: rLeg.group,
    jetpackGroup,
    hoverboardGroup,
    magnetHalo,
    leftShoeGlow: lLeg.glow,
    rightShoeGlow: rLeg.glow,
    shadow,
    applySkin,
    hoodieMat,
    capMat,
    pantsMat,
    shoeMat,
    boardMat,
    boardGlowMat,
  };
}

export function createInspectorModel(): {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
} {
  const root = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.72, metalness: 0.08 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b896, roughness: 0.7 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.82, 0.44), coatMat);
  torso.position.y = 1.2;
  torso.castShadow = true;
  root.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.1, 0.46), darkMat);
  belt.position.y = 0.88;
  root.add(belt);

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), badgeMat);
  badge.position.set(0.2, 1.38, -0.23);
  root.add(badge);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.46), skinMat);
  head.position.y = 1.84;
  root.add(head);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.52), coatMat);
  cap.position.y = 2.08;
  root.add(cap);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.26), darkMat);
  brim.position.set(0, 2.0, -0.32);
  root.add(brim);

  const makeLimb = (x: number, y: number, w: number, h: number, mat: THREE.Material) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
    m.position.y = -h / 2;
    g.add(m);
    root.add(g);
    return g;
  };
  const leftArm = makeLimb(-0.5, 1.5, 0.22, 0.62, coatMat);
  const rightArm = makeLimb(0.5, 1.5, 0.22, 0.62, coatMat);
  const leftLeg = makeLimb(-0.2, 0.78, 0.26, 0.76, darkMat);
  const rightLeg = makeLimb(0.2, 0.78, 0.26, 0.76, darkMat);

  return { root, leftLeg, rightLeg, leftArm, rightArm };
}

export function createTrainModel(
  palette: TrainPalette,
  length: number,
  hasRamp: boolean,
  isMoving: boolean
): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: palette.body,
    roughness: 0.34,
    metalness: 0.32,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: palette.stripe,
    roughness: 0.55,
    metalness: 0.1,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: palette.roof,
    roughness: 0.48,
    metalness: 0.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: palette.trim,
    roughness: 0.7,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.85,
  });
  const headlightMat = new THREE.MeshBasicMaterial({
    color: isMoving ? 0xfef08a : 0xfffbeb,
  });

  // Main car hull (bottom sits at y = 0.26 on bogie wheels)
  const hullH = TRAIN_HEIGHT - 0.32;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(TRAIN_WIDTH, hullH, length), bodyMat);
  hull.position.y = 0.32 + hullH / 2 - 0.08;
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Side livery stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(TRAIN_WIDTH + 0.04, 0.32, length - 0.15), stripeMat);
  stripe.position.y = 1.05;
  group.add(stripe);

  // Roof cap (flush walkable surface at TRAIN_HEIGHT)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(TRAIN_WIDTH - 0.12, 0.18, length - 0.06), roofMat);
  roof.position.y = TRAIN_HEIGHT - 0.09;
  roof.receiveShadow = true;
  group.add(roof);

  // AC units on roof (small low trim for visual richness)
  const podCount = Math.max(1, Math.floor(length / 5.5));
  for (let i = 0; i < podCount; i++) {
    const pz = -length / 2 + 2.6 + i * 5.2;
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.5), trimMat);
    ac.position.set(0, TRAIN_HEIGHT + 0.04, pz);
    group.add(ac);
  }

  // Front windshield & twin headlights (+Z faces player)
  const frontZ = length / 2;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.78, 0.08), glassMat);
  windshield.position.set(0, 1.76, frontZ + 0.01);
  group.add(windshield);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(TRAIN_WIDTH + 0.08, 0.28, 0.22), trimMat);
  bumper.position.set(0, 0.42, frontZ + 0.06);
  group.add(bumper);

  for (const hx of [-0.66, 0.66]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.08), headlightMat);
    lamp.position.set(hx, 0.92, frontZ + 0.03);
    group.add(lamp);
  }

  // Side windows
  const winCount = Math.max(2, Math.floor((length - 2) / 2.6));
  const winGeo = new THREE.BoxGeometry(TRAIN_WIDTH + 0.05, 0.68, 1.55);
  for (let i = 0; i < winCount; i++) {
    const wz = -length / 2 + 1.8 + i * ((length - 3.6) / Math.max(1, winCount - 1));
    const win = new THREE.Mesh(winGeo, glassMat);
    win.position.set(0, 1.74, wz);
    group.add(win);
  }

  // Bogie chassis & wheels underneath
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wz of [-length / 2 + 1.4, length / 2 - 1.4]) {
    for (const wx of [-0.95, 0.95]) {
      const wheel = new THREE.Mesh(wheelGeo, trimMat);
      wheel.position.set(wx, 0.28, wz);
      group.add(wheel);
    }
  }

  // Optional sloped boarding ramp on front (+Z) so players can sprint onto the roof!
  if (hasRamp) {
    const rampLen = 4.8;
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.55,
      metalness: 0.28,
    });
    const rampTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.6,
      metalness: 0.55,
    });
    const rampShape = new THREE.Shape();
    rampShape.moveTo(0, 0);
    rampShape.lineTo(rampLen, 0);
    rampShape.lineTo(0, TRAIN_HEIGHT - 0.02);
    rampShape.closePath();
    const rampGeo = new THREE.ExtrudeGeometry(rampShape, {
      depth: TRAIN_WIDTH - 0.14,
      bevelEnabled: false,
    });
    // Align ramp so it extends from frontZ (tall) toward +Z (ground, facing player)
    rampGeo.rotateY(-Math.PI / 2);
    rampGeo.translate((TRAIN_WIDTH - 0.14) / 2, 0, frontZ);
    const rampMesh = new THREE.Mesh(rampGeo, rampMat);
    rampMesh.receiveShadow = true;
    rampMesh.castShadow = true;
    group.add(rampMesh);

    // High-contrast curb rails along ramp edges for clear visibility
    const slopeAngle = Math.atan2(TRAIN_HEIGHT - 0.02, rampLen);
    const slopeHyp = Math.hypot(rampLen, TRAIN_HEIGHT - 0.02);
    for (const sx of [-(TRAIN_WIDTH - 0.14) / 2 + 0.08, (TRAIN_WIDTH - 0.14) / 2 - 0.08]) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, slopeHyp),
        rampTrimMat
      );
      curb.position.set(sx, (TRAIN_HEIGHT - 0.02) / 2 + 0.05, frontZ + rampLen / 2);
      curb.rotation.x = slopeAngle;
      group.add(curb);
    }

    // Bright arrow-bar cleats along ramp slope
    for (let k = 1; k <= 3; k++) {
      const f = k / 4;
      const cleat = new THREE.Mesh(
        new THREE.BoxGeometry(TRAIN_WIDTH - 0.45, 0.06, 0.22),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      cleat.position.set(0, (1 - f) * (TRAIN_HEIGHT - 0.02) + 0.03, frontZ + f * rampLen);
      cleat.rotation.x = slopeAngle;
      group.add(cleat);
    }
  }

  return group;
}

export function createBarrierModel(
  kind: 'jump' | 'slide' | 'full',
  stripeTex: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.45,
    metalness: 0.72,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    map: stripeTex,
    roughness: 0.55,
    metalness: 0.1,
  });
  const footMat = new THREE.MeshStandardMaterial({
    color: 0x78716c,
    roughness: 0.9,
  });

  if (kind === 'jump') {
    for (const px of [-0.95, 0.95]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.48), footMat);
      foot.position.set(px, 0.08, 0);
      group.add(foot);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), metalMat);
      leg.position.set(px, 0.56, 0);
      group.add(leg);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.48, 0.16), stripeMat);
    board.position.y = 0.88;
    board.castShadow = true;
    group.add(board);
    return group;
  }

  if (kind === 'slide') {
    for (const px of [-1.1, 1.1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.16), metalMat);
      post.position.set(px, 1.35, 0);
      post.castShadow = true;
      group.add(post);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.48), footMat);
      base.position.set(px, 0.09, 0);
      group.add(base);
    }
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.25, 0.2), stripeMat);
    sign.position.y = 2.02;
    sign.castShadow = true;
    group.add(sign);
    return group;
  }

  // 'full' solid bumper barrier
  for (const px of [-1.05, 1.05]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.2), metalMat);
    post.position.set(px, 1.175, 0);
    post.castShadow = true;
    group.add(post);
  }
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.9, 0.22), stripeMat);
  lower.position.y = 0.55;
  lower.castShadow = true;
  group.add(lower);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.9, 0.22), stripeMat);
  upper.position.y = 1.75;
  upper.castShadow = true;
  group.add(upper);
  return group;
}

export function createPowerUpModel(kind: MetroDashPowerUpKind): THREE.Group {
  const group = new THREE.Group();
  const baseGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.62, 20),
    new THREE.MeshBasicMaterial({
      color:
        kind === 'magnet'
          ? 0xef4444
          : kind === 'jetpack'
            ? 0xf59e0b
            : kind === 'sneakers'
              ? 0x22c55e
              : kind === 'multiplier'
                ? 0x38bdf8
                : 0xa855f7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  group.add(baseGlow);

  if (kind === 'magnet') {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3, metalness: 0.35 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 8, 16, Math.PI), redMat);
    arch.rotation.z = Math.PI;
    group.add(arch);
    for (const sx of [-0.28, 0.28]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 8), tipMat);
      tip.position.set(sx, 0.1, 0);
      group.add(tip);
    }
  } else if (kind === 'jetpack') {
    const body = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.7 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
    for (const sx of [-0.14, 0.14]) {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 10), body);
      can.position.x = sx;
      group.add(can);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.16, 10), trim);
      cap.position.set(sx, -0.34, 0);
      cap.rotation.x = Math.PI;
      group.add(cap);
    }
  } else if (kind === 'sneakers') {
    const mat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.35, metalness: 0.2 });
    const sole = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.56), mat);
    shoe.position.y = 0.04;
    group.add(shoe);
    const bot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.6), sole);
    bot.position.y = -0.1;
    group.add(bot);
  } else if (kind === 'multiplier') {
    const starMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      metalness: 0.7,
      roughness: 0.2,
    });
    const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), starMat);
    group.add(oct);
  } else {
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.4,
      metalness: 0.5,
      roughness: 0.25,
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.8), deckMat);
    deck.rotation.x = 0.35;
    group.add(deck);
  }

  return group;
}

export function createCatenaryGantry(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.5,
    metalness: 0.78,
  });
  const insulatorMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.4,
  });
  for (const sx of [-5.5, 5.5]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 8.2, 0.36), steelMat);
    pillar.position.set(sx, 4.1, 0);
    g.add(pillar);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.35, 0.62), steelMat);
    base.position.set(sx, 0.175, 0);
    g.add(base);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.3, 0.3), steelMat);
  cross.position.set(0, 7.9, 0);
  g.add(cross);
  for (const lx of [-LANE_WIDTH, 0, LANE_WIDTH]) {
    const insulator = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.48, 8), insulatorMat);
    insulator.position.set(lx, 7.52, 0);
    g.add(insulator);
  }
  return g;
}
