import * as THREE from 'three';
import type { DiveZone, StrikerBallSpec, StrikerStadiumTheme } from '../types/striker';

export const GOAL_HALF_WIDTH = 3.66; // 7.32m regulation width
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.15;
export const BALL_RADIUS = 0.145; // slightly larger than 0.11m FIFA size for readable 3D visuals

export interface StrikerStadiumWorld {
  root: THREE.Group;
  goalRig: GoalRig;
  crowdMesh: THREE.InstancedMesh;
  crowdBaseTransforms: { x: number; y: number; z: number; rotY: number; phase: number }[];
  flagCloths: THREE.Mesh[];
  disposables: { dispose: () => void }[];
}

export interface GoalNetPatch {
  mesh: THREE.Mesh;
  geo: THREE.PlaneGeometry;
  restPos: Float32Array;
  velocities: Float32Array;
  axis: 'z' | 'y' | 'x';
  sign: number;
}

export interface GoalRig {
  root: THREE.Group;
  patches: GoalNetPatch[];
  leftTarget: THREE.Group;
  rightTarget: THREE.Group;
  leftTargetMat: THREE.MeshStandardMaterial;
  rightTargetMat: THREE.MeshStandardMaterial;
}

export interface GoalkeeperRig {
  root: THREE.Group;
  hipPivot: THREE.Group;
  torsoGroup: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  shadowMesh: THREE.Mesh;
  disposables: { dispose: () => void }[];
}

export interface WallDefenderRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  disposables: { dispose: () => void }[];
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyDomeTexture(theme: StrikerStadiumTheme): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (theme === 'night-floodlights') {
    grad.addColorStop(0, '#040914');
    grad.addColorStop(0.42, '#0c172e');
    grad.addColorStop(0.68, '#172544');
    grad.addColorStop(1, '#1e293b');
  } else if (theme === 'aurora-night') {
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.32, '#042f2e');
    grad.addColorStop(0.56, '#0d9488');
    grad.addColorStop(0.76, '#38bdf8');
    grad.addColorStop(1, '#0f172a');
  } else if (theme === 'midnight-violet') {
    grad.addColorStop(0, '#0f051d');
    grad.addColorStop(0.35, '#2e1065');
    grad.addColorStop(0.62, '#581c87');
    grad.addColorStop(0.82, '#9333ea');
    grad.addColorStop(1, '#180828');
  } else if (theme === 'winter-frost') {
    grad.addColorStop(0, '#030712');
    grad.addColorStop(0.36, '#082f49');
    grad.addColorStop(0.65, '#0284c7');
    grad.addColorStop(0.85, '#bae6fd');
    grad.addColorStop(1, '#0f172a');
  } else if (theme === 'golden-hour') {
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.38, '#581c87');
    grad.addColorStop(0.6, '#c2410c');
    grad.addColorStop(0.78, '#fb923c');
    grad.addColorStop(1, '#fed7aa');
  } else {
    grad.addColorStop(0, '#1d4ed8');
    grad.addColorStop(0.45, '#3b82f6');
    grad.addColorStop(0.75, '#93c5fd');
    grad.addColorStop(1, '#e0f2fe');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates crisp mowed stadium turf + official penalty box markings.
 * Pitch plane covers world X: [-28, +28] (width 56m) and world Z: [-8, +44] (depth 52m).
 * Goal line sits cleanly at Z = 0, penalty spot at Z = 11.0m.
 */
export function createPitchTurfTexture(maxAniso: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const worldMinX = -28;
  const worldMaxX = 28;
  const worldMinZ = -8;
  const worldMaxZ = 44;

  const toPxX = (wx: number) => ((wx - worldMinX) / (worldMaxX - worldMinX)) * W;
  const toPxY = (wz: number) => ((wz - worldMinZ) / (worldMaxZ - worldMinZ)) * H;

  // Alternating mowed stripes across Z
  const stripeWidthM = 4.0;
  for (let z = worldMinZ; z < worldMaxZ; z += stripeWidthM) {
    const idx = Math.floor((z - worldMinZ) / stripeWidthM);
    ctx.fillStyle = idx % 2 === 0 ? '#1b6d34' : '#217b3c';
    const y0 = toPxY(z);
    const y1 = toPxY(z + stripeWidthM);
    ctx.fillRect(0, y0, W, y1 - y0 + 1);
  }

  // Subtle turf grass grain
  for (let i = 0; i < 6500; i++) {
    const rx = (i * 7919) % W;
    const ry = (i * 6271) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Darker worn scuff patches at keeper 6-yard area and penalty spot
  const drawWear = (wx: number, wz: number, rM: number, alpha: number) => {
    const px = toPxX(wx);
    const py = toPxY(wz);
    const pr = (rM / (worldMaxX - worldMinX)) * W;
    const g = ctx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    g.addColorStop(0, `rgba(68, 52, 28, ${alpha})`);
    g.addColorStop(1, 'rgba(68, 52, 28, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  };
  drawWear(0, 0.9, 2.8, 0.2);
  drawWear(0, 11.0, 1.3, 0.18);

  // Crisp chalk markings
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
  ctx.lineWidth = 5;

  // Touchlines / Goal line (Goal line at z = 0, sidelines at x = ±24)
  const gxL = toPxX(-24);
  const gxR = toPxX(24);
  const gz0 = toPxY(0);
  const gzEnd = toPxY(42);
  ctx.beginPath();
  ctx.moveTo(gxL, gzEnd);
  ctx.lineTo(gxL, gz0);
  ctx.lineTo(gxR, gz0);
  ctx.lineTo(gxR, gzEnd);
  ctx.stroke();

  // 18-yard penalty area (40.32m wide -> x: ±20.16, depth 16.5m)
  const bxL = toPxX(-20.16);
  const bxR = toPxX(20.16);
  const bz = toPxY(16.5);
  ctx.beginPath();
  ctx.moveTo(bxL, gz0);
  ctx.lineTo(bxL, bz);
  ctx.lineTo(bxR, bz);
  ctx.lineTo(bxR, gz0);
  ctx.stroke();

  // 6-yard goal area (18.32m wide -> x: ±9.16, depth 5.5m)
  const sxL = toPxX(-9.16);
  const sxR = toPxX(9.16);
  const sz = toPxY(5.5);
  ctx.beginPath();
  ctx.moveTo(sxL, gz0);
  ctx.lineTo(sxL, sz);
  ctx.lineTo(sxR, sz);
  ctx.lineTo(sxR, gz0);
  ctx.stroke();

  // Penalty spot (z = 11.0)
  ctx.beginPath();
  ctx.arc(toPxX(0), toPxY(11.0), 4.8, 0, Math.PI * 2);
  ctx.fill();

  // Penalty D-arc (center at z = 11.0, radius = 9.15m, clipped outside z = 16.5)
  const arcCenterX = toPxX(0);
  const arcCenterY = toPxY(11.0);
  const arcRx = (9.15 / (worldMaxX - worldMinX)) * W;
  const startAngle = Math.acos((16.5 - 11.0) / 9.15);
  ctx.beginPath();
  ctx.arc(arcCenterX, arcCenterY, arcRx, Math.PI * 0.5 - startAngle, Math.PI * 0.5 + startAngle);
  ctx.stroke();

  // Corner arcs
  const cr = (1.1 / (worldMaxX - worldMinX)) * W;
  ctx.beginPath();
  ctx.arc(gxL, gz0, cr, 0, Math.PI * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(gxR, gz0, cr, Math.PI * 0.5, Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createFootballTexture(
  spec: StrikerBallSpec,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = spec.primaryHex;
  ctx.fillRect(0, 0, 512, 256);

  // Draw bold soccer ball panel rows so spin rotation is super readable in flight
  const drawHex = (cx: number, cy: number, r: number, fill: string, stroke: string) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };

  // Equirectangular panel bands
  for (let row = 0; row < 4; row++) {
    const y = 32 + row * 64;
    const cols = 6;
    const offset = (row % 2) * (512 / (cols * 2));
    for (let col = -1; col <= cols; col++) {
      const x = offset + (col * 512) / cols;
      drawHex(x, y, 22, spec.panelHex, spec.seamHex);
      // Accent ring
      ctx.beginPath();
      ctx.arc(x, y, 28, 0, Math.PI * 2);
      ctx.strokeStyle = spec.accentHex;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  // Subtle stitched seam grid
  ctx.strokeStyle = spec.seamHex;
  ctx.lineWidth = 1.5;
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createNetMeshTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.lineWidth = 4.5;

  // Diamond cord grid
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
  tex.anisotropy = maxAniso;
  return tex;
}

export function createAdBoardTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const panels = [
    { bg: '#064e3b', fg: '#ecfdf5', accent: '#34d399', label: 'SQUAREEIGHT CUP' },
    { bg: '#0f172a', fg: '#f8fafc', accent: '#f59e0b', label: 'STRIKER SHOOTOUT 3D' },
    { bg: '#14532d', fg: '#fef3c7', accent: '#fbbf24', label: 'CURVE TO WIN' },
    { bg: '#1e1b4b', fg: '#e0e7ff', accent: '#38bdf8', label: 'APEX PRO SERIES' },
  ];

  const pw = 1024 / panels.length;
  panels.forEach((p, idx) => {
    const x = idx * pw;
    ctx.fillStyle = p.bg;
    ctx.fillRect(x, 0, pw, 128);
    ctx.fillStyle = p.accent;
    ctx.fillRect(x, 0, pw, 8);
    ctx.fillRect(x, 120, pw, 8);
    ctx.fillStyle = p.fg;
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label, x + pw / 2, 64);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function buildGoalRig(maxAniso: number): GoalRig {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    metalness: 0.35,
  });
  const backBarMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.35,
    metalness: 0.45,
  });
  disposables.push(postMat, backBarMat);

  const postR = 0.068;

  // Front posts & crossbar
  const postGeo = new THREE.CylinderGeometry(postR, postR, GOAL_HEIGHT, 16);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, 0);
  leftPost.castShadow = true;

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, 0);
  rightPost.castShadow = true;

  const barGeo = new THREE.CylinderGeometry(postR, postR, GOAL_HALF_WIDTH * 2 + postR * 2, 16);
  barGeo.rotateZ(Math.PI / 2);
  const crossbar = new THREE.Mesh(barGeo, postMat);
  crossbar.position.set(0, GOAL_HEIGHT, 0);
  crossbar.castShadow = true;

  // Back stanchions & ground base frame
  const supportR = 0.038;
  const depthBarGeo = new THREE.CylinderGeometry(supportR, supportR, GOAL_DEPTH, 10);
  depthBarGeo.rotateX(Math.PI / 2);

  const baseBackGeo = new THREE.CylinderGeometry(supportR, supportR, GOAL_HALF_WIDTH * 2, 10);
  baseBackGeo.rotateZ(Math.PI / 2);
  const baseBack = new THREE.Mesh(baseBackGeo, backBarMat);
  baseBack.position.set(0, supportR, -GOAL_DEPTH);

  const baseSideL = new THREE.Mesh(depthBarGeo, backBarMat);
  baseSideL.position.set(-GOAL_HALF_WIDTH, supportR, -GOAL_DEPTH / 2);
  const baseSideR = new THREE.Mesh(depthBarGeo, backBarMat);
  baseSideR.position.set(GOAL_HALF_WIDTH, supportR, -GOAL_DEPTH / 2);

  const topSideL = new THREE.Mesh(depthBarGeo, backBarMat);
  topSideL.position.set(-GOAL_HALF_WIDTH, GOAL_HEIGHT, -GOAL_DEPTH / 2);
  const topSideR = new THREE.Mesh(depthBarGeo, backBarMat);
  topSideR.position.set(GOAL_HALF_WIDTH, GOAL_HEIGHT, -GOAL_DEPTH / 2);

  const backPostGeo = new THREE.CylinderGeometry(supportR, supportR, GOAL_HEIGHT, 10);
  const backPostL = new THREE.Mesh(backPostGeo, backBarMat);
  backPostL.position.set(-GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, -GOAL_DEPTH);
  const backPostR = new THREE.Mesh(backPostGeo, backBarMat);
  backPostR.position.set(GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, -GOAL_DEPTH);

  root.add(
    leftPost,
    rightPost,
    crossbar,
    baseBack,
    baseSideL,
    baseSideR,
    topSideL,
    topSideR,
    backPostL,
    backPostR
  );

  // Deformable Dynamic Net
  const netTex = createNetMeshTexture(maxAniso);
  const makeNetMat = (repX: number, repY: number) => {
    const tex = netTex.clone();
    tex.repeat.set(repX, repY);
    tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.14,
      side: THREE.DoubleSide,
      opacity: 0.78,
      depthWrite: false,
    });
    return mat;
  };

  const patches: GoalNetPatch[] = [];

  const registerPatch = (
    w: number,
    h: number,
    segW: number,
    segH: number,
    repX: number,
    repY: number,
    axis: 'z' | 'y' | 'x',
    sign: number,
    pos: [number, number, number],
    rot: [number, number, number]
  ) => {
    const geo = new THREE.PlaneGeometry(w, h, segW, segH);
    const mat = makeNetMat(repX, repY);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    root.add(mesh);

    const posAttr = geo.attributes.position;
    const restPos = new Float32Array(posAttr.array.length);
    restPos.set(posAttr.array as Float32Array);
    const velocities = new Float32Array(posAttr.count);
    patches.push({ mesh, geo, restPos, velocities, axis, sign });
  };

  // Back net
  registerPatch(
    GOAL_HALF_WIDTH * 2,
    GOAL_HEIGHT,
    22,
    10,
    18,
    7,
    'z',
    -1,
    [0, GOAL_HEIGHT / 2, -GOAL_DEPTH],
    [0, 0, 0]
  );
  // Roof net
  registerPatch(
    GOAL_HALF_WIDTH * 2,
    GOAL_DEPTH,
    18,
    8,
    18,
    5,
    'y',
    1,
    [0, GOAL_HEIGHT, -GOAL_DEPTH / 2],
    [Math.PI / 2, 0, 0]
  );
  // Left & Right side nets
  registerPatch(
    GOAL_DEPTH,
    GOAL_HEIGHT,
    8,
    8,
    6,
    7,
    'x',
    -1,
    [-GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, -GOAL_DEPTH / 2],
    [0, Math.PI / 2, 0]
  );
  registerPatch(
    GOAL_DEPTH,
    GOAL_HEIGHT,
    8,
    8,
    6,
    7,
    'x',
    1,
    [GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, -GOAL_DEPTH / 2],
    [0, -Math.PI / 2, 0]
  );

  // Top-Bin Corner Target Rings (visible in Free-Kick Curve Challenge)
  const buildTargetRing = (x: number, y: number) => {
    const grp = new THREE.Group();
    grp.position.set(x, y, -0.22);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.25,
    });
    const outer = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 10, 28), mat);
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.032, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
    );
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    grp.add(outer, inner, disc);
    grp.visible = false;
    root.add(grp);
    return { grp, mat };
  };

  const tL = buildTargetRing(-GOAL_HALF_WIDTH + 0.78, GOAL_HEIGHT - 0.62);
  const tR = buildTargetRing(GOAL_HALF_WIDTH - 0.78, GOAL_HEIGHT - 0.62);

  return {
    root,
    patches,
    leftTarget: tL.grp,
    rightTarget: tR.grp,
    leftTargetMat: tL.mat,
    rightTargetMat: tR.mat,
  };
}

export function applyNetImpulse(
  goalRig: GoalRig,
  worldX: number,
  worldY: number,
  worldZ: number,
  strength: number
): void {
  for (const patch of goalRig.patches) {
    const pos = patch.geo.attributes.position;
    patch.mesh.updateMatrixWorld();
    const inv = new THREE.Matrix4().copy(patch.mesh.matrixWorld).invert();
    const localHit = new THREE.Vector3(worldX, worldY, worldZ).applyMatrix4(inv);

    for (let i = 0; i < pos.count; i++) {
      const vx = patch.restPos[i * 3];
      const vy = patch.restPos[i * 3 + 1];
      const dist = Math.hypot(vx - localHit.x, vy - localHit.y);
      if (dist < 1.55) {
        const falloff = 1 - dist / 1.55;
        patch.velocities[i] += falloff * falloff * strength * patch.sign;
      }
    }
  }
}

export function stepNetPhysics(goalRig: GoalRig, dt: number): void {
  const kSpring = 42;
  const kDamp = 6.2;
  for (const patch of goalRig.patches) {
    const pos = patch.geo.attributes.position;
    let changed = false;
    for (let i = 0; i < pos.count; i++) {
      const rz = patch.restPos[i * 3 + 2];
      const curZ = pos.getZ(i);
      const disp = curZ - rz;
      const vel = patch.velocities[i];
      if (Math.abs(disp) > 0.0008 || Math.abs(vel) > 0.002) {
        const acc = -kSpring * disp - kDamp * vel;
        const nextVel = vel + acc * dt;
        const nextZ = THREE.MathUtils.clamp(curZ + nextVel * dt, -0.68, 0.68);
        patch.velocities[i] = nextVel;
        pos.setZ(i, nextZ);
        changed = true;
      } else if (curZ !== rz) {
        pos.setZ(i, rz);
        patch.velocities[i] = 0;
        changed = true;
      }
    }
    if (changed) {
      pos.needsUpdate = true;
    }
  }
}

export function buildFootballRig(
  spec: StrikerBallSpec,
  shadowTex: THREE.CanvasTexture,
  maxAniso: number
): {
  root: THREE.Group;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
} {
  const root = new THREE.Group();
  const tex = createFootballTexture(spec, maxAniso);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.36,
    metalness: 0.06,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 28, 22), mat);
  mesh.castShadow = true;
  mesh.position.set(0, BALL_RADIUS, 0);
  root.add(mesh);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;

  return { root, mesh, shadow, texture: tex, material: mat };
}

/**
 * Composite 12-part articulated 3D Goalkeeper with hip/shoulder pivots for realistic diving.
 */
export function buildGoalkeeperRig(shadowTex: THREE.CanvasTexture): GoalkeeperRig {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();

  const kitMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9, // high-contrast goalkeeper cyan/cobalt kit
    roughness: 0.55,
    metalness: 0.05,
  });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.68 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.8 });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xa3e635, // bright lime pro keeper gloves
    roughness: 0.42,
    metalness: 0.05,
    emissive: 0x365314,
    emissiveIntensity: 0.25,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 });
  disposables.push(kitMat, shortsMat, skinMat, hairMat, gloveMat, bootMat, sockMat);

  const hipPivot = new THREE.Group();
  hipPivot.position.set(0, 0.94, 0);
  root.add(hipPivot);

  const torsoGroup = new THREE.Group();
  hipPivot.add(torsoGroup);

  // Pelvis / Shorts waist
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.24), shortsMat);
  pelvis.position.set(0, 0.02, 0);
  pelvis.castShadow = true;
  torsoGroup.add(pelvis);

  // Jersey torso
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.26), kitMat);
  chest.position.set(0, 0.36, 0);
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Head + Hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), skinMat);
  head.position.set(0, 0.77, 0);
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 0.785, -0.01);
  torsoGroup.add(head, hair);

  // Arms + oversized padded gloves
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.29, 0.56, 0);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.3, 10), kitMat);
    upperArm.position.set(0, -0.15, 0);
    upperArm.castShadow = true;

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.28, 10), skinMat);
    forearm.position.set(0, -0.42, 0.04);
    forearm.rotation.x = -0.22;
    forearm.castShadow = true;

    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.085), gloveMat);
    glove.position.set(0, -0.58, 0.08);
    glove.castShadow = true;

    shoulder.add(upperArm, forearm, glove);
    torsoGroup.add(shoulder);
    return shoulder;
  };

  const leftShoulder = makeArm(-1);
  const rightShoulder = makeArm(1);

  // Legs + Boots
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, -0.06, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.42, 10), shortsMat);
    thigh.position.set(0, -0.2, 0);
    thigh.castShadow = true;

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.046, 0.42, 10), sockMat);
    calf.position.set(0, -0.6, 0);
    calf.castShadow = true;

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.22), bootMat);
    boot.position.set(0, -0.83, 0.05);
    boot.castShadow = true;

    hip.add(thigh, calf, boot);
    hipPivot.add(hip);
    return hip;
  };

  const leftHip = makeLeg(-1);
  const rightHip = makeLeg(1);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.72), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.016;
  root.add(shadowMesh);

  return {
    root,
    hipPivot,
    torsoGroup,
    leftShoulder,
    rightShoulder,
    leftHip,
    rightHip,
    shadowMesh,
    disposables,
  };
}

export function poseGoalkeeper(
  rig: GoalkeeperRig,
  mode: 'ready' | DiveZone,
  elapsedSec: number,
  diveProgress01: number,
  dt: number
): void {
  let targetX = 0;
  let targetY = 0.92;
  let targetRoll = 0;
  let targetPitch = 0;
  let lArmZ = -0.85;
  let rArmZ = 0.85;
  let lArmX = 0.55;
  let rArmX = 0.55;
  let lLegZ = 0.16;
  let rLegZ = -0.16;
  let legSpreadX = 0.18;

  if (mode === 'ready') {
    const bounce = Math.sin(elapsedSec * 7.2);
    targetY = 0.87 + Math.abs(bounce) * 0.045;
    targetX = Math.sin(elapsedSec * 2.4) * 0.22;
    targetPitch = 0.16;
    lArmZ = -0.78 + bounce * 0.06;
    rArmZ = 0.78 - bounce * 0.06;
    lArmX = 0.72;
    rArmX = 0.72;
    lLegZ = 0.18;
    rLegZ = -0.18;
  } else {
    const p = Math.min(1, diveProgress01);
    const arcLift = Math.sin(Math.min(1, p * 1.15) * Math.PI);
    const dir = mode === 'top-left' || mode === 'bottom-left' ? -1 : mode === 'center' ? 0 : 1;
    const isHigh = mode === 'top-left' || mode === 'top-right';

    if (mode === 'center') {
      targetX = 0;
      targetY = 0.96 + arcLift * 0.52;
      targetPitch = -0.05;
      lArmZ = -2.45;
      rArmZ = 2.45;
      lArmX = 0.2;
      rArmX = 0.2;
      lLegZ = 0.22;
      rLegZ = -0.22;
    } else {
      const reachX = isHigh ? 2.15 : 2.35;
      targetX = dir * reachX * Math.min(1, p * 1.12);
      targetY = isHigh ? 0.62 + arcLift * 1.08 : 0.42 + arcLift * 0.35;
      // Full sideways horizontal dive rotation!
      targetRoll = -dir * (1.28 * Math.min(1, p * 1.35));
      targetPitch = 0.08;
      // Extend both hands toward target corner!
      if (dir < 0) {
        lArmZ = -2.85;
        rArmZ = -2.55;
      } else {
        lArmZ = 2.55;
        rArmZ = 2.85;
      }
      lArmX = 0.15;
      rArmX = 0.15;
      lLegZ = dir * 0.15;
      rLegZ = -dir * 0.22;
      legSpreadX = 0.04;
    }
  }

  const dampRate = mode === 'ready' ? 11 : 16;
  rig.hipPivot.position.x = THREE.MathUtils.damp(rig.hipPivot.position.x, targetX, dampRate, dt);
  rig.hipPivot.position.y = THREE.MathUtils.damp(rig.hipPivot.position.y, targetY, dampRate, dt);
  rig.hipPivot.rotation.z = THREE.MathUtils.damp(rig.hipPivot.rotation.z, targetRoll, dampRate, dt);
  rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, targetPitch, dampRate, dt);

  rig.leftShoulder.rotation.z = THREE.MathUtils.damp(rig.leftShoulder.rotation.z, lArmZ, dampRate, dt);
  rig.rightShoulder.rotation.z = THREE.MathUtils.damp(rig.rightShoulder.rotation.z, rArmZ, dampRate, dt);
  rig.leftShoulder.rotation.x = THREE.MathUtils.damp(rig.leftShoulder.rotation.x, lArmX, dampRate, dt);
  rig.rightShoulder.rotation.x = THREE.MathUtils.damp(rig.rightShoulder.rotation.x, rArmX, dampRate, dt);

  rig.leftHip.rotation.z = THREE.MathUtils.damp(rig.leftHip.rotation.z, lLegZ, dampRate, dt);
  rig.rightHip.rotation.z = THREE.MathUtils.damp(rig.rightHip.rotation.z, rLegZ, dampRate, dt);
  rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, legSpreadX, dampRate, dt);
  rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, legSpreadX, dampRate, dt);

  rig.shadowMesh.position.x = rig.hipPivot.position.x;
  rig.shadowMesh.scale.x = mode === 'ready' || mode === 'center' ? 1.0 : 1.85;
}

export function buildWallDefenderRig(): WallDefenderRig {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const jerseyMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.56 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.62 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a07e, roughness: 0.66 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.8 });
  disposables.push(jerseyMat, shortsMat, skinMat, hairMat);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.54, 0.24), jerseyMat);
  torso.position.set(0, 1.18, 0);
  torso.castShadow = true;

  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.26, 0.23), shortsMat);
  shorts.position.set(0, 0.82, 0);

  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.72, 8), skinMat);
  legL.position.set(-0.11, 0.36, 0);
  legL.castShadow = true;
  const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.72, 8), skinMat);
  legR.position.set(0.11, 0.36, 0);
  legR.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), skinMat);
  head.position.set(0, 1.62, 0);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairMat
  );
  hair.position.set(0, 1.635, -0.01);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.26, 1.38, 0);
  const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.48, 8), jerseyMat);
  lMesh.position.set(0.08, -0.2, 0.14);
  lMesh.rotation.set(0.55, 0, 0.42);
  leftArm.add(lMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.26, 1.38, 0);
  const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.48, 8), jerseyMat);
  rMesh.position.set(-0.08, -0.2, 0.14);
  rMesh.rotation.set(0.55, 0, -0.42);
  rightArm.add(rMesh);

  bodyPivot.add(torso, shorts, legL, legR, head, hair, leftArm, rightArm);

  return { root, bodyPivot, leftArm, rightArm, disposables };
}

export function buildStrikerStadiumWorld(
  theme: StrikerStadiumTheme,
  maxAniso: number
): StrikerStadiumWorld {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();

  // Sky Dome
  const skyTex = createSkyDomeTexture(theme);
  const skyGeo = new THREE.SphereGeometry(165, 24, 18);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyDome);
  disposables.push(skyTex, skyGeo, skyMat);

  // Outer stadium surround apron (so no void is ever visible)
  const surroundGeo = new THREE.PlaneGeometry(240, 240);
  surroundGeo.rotateX(-Math.PI / 2);
  const isNightStadium =
    theme === 'night-floodlights' ||
    theme === 'aurora-night' ||
    theme === 'midnight-violet' ||
    theme === 'winter-frost';
  const surroundMat = new THREE.MeshStandardMaterial({
    color:
      theme === 'aurora-night'
        ? 0x0a2521
        : theme === 'midnight-violet'
        ? 0x160826
        : theme === 'winter-frost'
        ? 0x0a1c2a
        : isNightStadium
        ? 0x0f2419
        : 0x183924,
    roughness: 0.95,
  });
  const surround = new THREE.Mesh(surroundGeo, surroundMat);
  surround.position.y = -0.03;
  surround.receiveShadow = true;
  root.add(surround);
  disposables.push(surroundGeo, surroundMat);

  // Main Turf Pitch (56m wide x 52m deep)
  const turfTex = createPitchTurfTexture(maxAniso);
  const pitchGeo = new THREE.PlaneGeometry(56, 52);
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: turfTex,
    roughness: 0.88,
    metalness: 0.0,
  });
  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.position.set(0, 0, 18); // spans Z: [-8, +44], X: [-28, +28]
  pitchMesh.receiveShadow = true;
  root.add(pitchMesh);
  disposables.push(turfTex, pitchGeo, pitchMat);

  // Goal & Deformable Net
  const goalRig = buildGoalRig(maxAniso);
  root.add(goalRig.root);

  // Pitchside LED Sponsor Boards behind goal & touchlines
  const adTex = createAdBoardTexture(maxAniso);
  const adMat = new THREE.MeshStandardMaterial({
    map: adTex,
    roughness: 0.35,
    emissive:
      theme === 'aurora-night'
        ? 0x5eead4
        : theme === 'midnight-violet'
        ? 0xa855f7
        : theme === 'winter-frost'
        ? 0x7dd3fc
        : 0xffffff,
    emissiveMap: adTex,
    emissiveIntensity: isNightStadium ? 0.58 : 0.18,
  });
  disposables.push(adTex, adMat);

  const backAdGeo = new THREE.BoxGeometry(50, 1.15, 0.32);
  const backAd = new THREE.Mesh(backAdGeo, adMat);
  backAd.position.set(0, 0.58, -5.2);
  root.add(backAd);

  const sideAdGeo = new THREE.BoxGeometry(0.32, 1.15, 42);
  const sideAdL = new THREE.Mesh(sideAdGeo, adMat);
  sideAdL.position.set(-26.2, 0.58, 15.8);
  const sideAdR = new THREE.Mesh(sideAdGeo, adMat);
  sideAdR.position.set(26.2, 0.58, 15.8);
  root.add(sideAdL, sideAdR);
  disposables.push(backAdGeo, sideAdGeo);

  // Corner Flags
  const flagCloths: THREE.Mesh[] = [];
  const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.5, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 });
  const clothGeo = new THREE.PlaneGeometry(0.45, 0.3);
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  disposables.push(poleGeo, poleMat, clothGeo, clothMat);

  for (const cx of [-24, 24]) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(cx, 0.75, 0);
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.set(cx + (cx < 0 ? 0.22 : -0.22), 1.35, 0);
    root.add(pole, cloth);
    flagCloths.push(cloth);
  }

  // Multi-Tiered Stadium Stands (North Behind Goal + West + East Stands)
  const standMat = new THREE.MeshStandardMaterial({
    color:
      theme === 'aurora-night'
        ? 0x132a2e
        : theme === 'midnight-violet'
        ? 0x1f1435
        : theme === 'winter-frost'
        ? 0x132030
        : isNightStadium
        ? 0x1e293b
        : 0x334155,
    roughness: 0.85,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color:
      theme === 'aurora-night'
        ? 0x081c20
        : theme === 'midnight-violet'
        ? 0x120a22
        : theme === 'winter-frost'
        ? 0x091420
        : isNightStadium
        ? 0x0f172a
        : 0x475569,
    roughness: 0.55,
    metalness: 0.35,
  });
  disposables.push(standMat, roofMat);

  const crowdPositions: { x: number; y: number; z: number; rotY: number; phase: number }[] = [];

  // North Stand (behind goal) - 6 tiered steps
  for (let tier = 0; tier < 6; tier++) {
    const stepGeo = new THREE.BoxGeometry(64, 1.3, 2.2);
    const step = new THREE.Mesh(stepGeo, standMat);
    const y = 1.1 + tier * 1.15;
    const z = -8.4 - tier * 2.15;
    step.position.set(0, y, z);
    root.add(step);
    disposables.push(stepGeo);

    for (let x = -28; x <= 28; x += 2.2) {
      if ((tier + Math.round(x)) % 3 !== 0) {
        crowdPositions.push({
          x: x + (tier % 2) * 0.4,
          y: y + 1.0,
          z,
          rotY: 0,
          phase: (Math.abs(x) * 0.37 + tier * 1.1) % (Math.PI * 2),
        });
      }
    }
  }
  const northRoof = new THREE.Mesh(new THREE.BoxGeometry(66, 0.6, 15), roofMat);
  northRoof.position.set(0, 12.2, -14.5);
  northRoof.rotation.x = 0.14;
  root.add(northRoof);

  // Side Stands (Left & Right)
  for (const side of [-1, 1]) {
    for (let tier = 0; tier < 5; tier++) {
      const sideStep = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.25, 48), standMat);
      const x = side * (29.2 + tier * 2.1);
      const y = 1.1 + tier * 1.15;
      sideStep.position.set(x, y, 16);
      root.add(sideStep);

      for (let z = -4; z <= 36; z += 2.8) {
        if ((tier + Math.round(z)) % 2 === 0) {
          crowdPositions.push({
            x,
            y: y + 0.98,
            z,
            rotY: side < 0 ? Math.PI / 2 : -Math.PI / 2,
            phase: (z * 0.4 + tier) % (Math.PI * 2),
          });
        }
      }
    }
    const sideRoof = new THREE.Mesh(new THREE.BoxGeometry(13, 0.55, 50), roofMat);
    sideRoof.position.set(side * 34.5, 10.6, 16);
    sideRoof.rotation.z = side * -0.15;
    root.add(sideRoof);
  }

  // Instanced Crowd Spectators (colored capsules/boxes)
  const crowdGeo = new THREE.BoxGeometry(0.58, 0.86, 0.44);
  const crowdMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdPositions.length);
  const dummy = new THREE.Object3D();
  const palette = [
    new THREE.Color(0x10b981),
    new THREE.Color(0xf59e0b),
    new THREE.Color(0xef4444),
    new THREE.Color(0x3b82f6),
    new THREE.Color(0xf8fafc),
    new THREE.Color(0xa855f7),
  ];

  crowdPositions.forEach((pos, idx) => {
    dummy.position.set(pos.x, pos.y, pos.z);
    dummy.rotation.set(0, pos.rotY, 0);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(idx, dummy.matrix);
    crowdMesh.setColorAt(idx, palette[idx % palette.length]);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  root.add(crowdMesh);
  disposables.push(crowdGeo, crowdMat);

  // 4 Floodlight Pylons in stadium corners
  const towerGeo = new THREE.CylinderGeometry(0.32, 0.55, 24, 8);
  const headGeo = new THREE.BoxGeometry(4.4, 2.2, 0.7);
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.5 });
  const lampMat = new THREE.MeshStandardMaterial({
    color:
      theme === 'aurora-night'
        ? 0xccfbf1
        : theme === 'midnight-violet'
        ? 0xf3e8ff
        : theme === 'winter-frost'
        ? 0xe0f2fe
        : 0xfefce8,
    emissive:
      theme === 'aurora-night'
        ? 0x2dd4bf
        : theme === 'midnight-violet'
        ? 0xc084fc
        : theme === 'winter-frost'
        ? 0x38bdf8
        : 0xfef08a,
    emissiveIntensity: isNightStadium ? 1.85 : 0.45,
    roughness: 0.2,
  });
  disposables.push(towerGeo, headGeo, towerMat, lampMat);

  const towerCoords: [number, number][] = [
    [-33, -15],
    [33, -15],
    [-33, 39],
    [33, 39],
  ];
  for (const [tx, tz] of towerCoords) {
    const pylon = new THREE.Mesh(towerGeo, towerMat);
    pylon.position.set(tx, 12, tz);
    const bank = new THREE.Mesh(headGeo, lampMat);
    bank.position.set(tx, 24, tz);
    bank.lookAt(0, 0, 8);
    root.add(pylon, bank);
  }

  return {
    root,
    goalRig,
    crowdMesh,
    crowdBaseTransforms: crowdPositions,
    flagCloths,
    disposables,
  };
}
