import * as THREE from 'three';
import {
  GRID_HEIGHT,
  GRID_WIDTH,
  LEFT_BRIDGE,
  RIGHT_BRIDGE,
  RIVER_BOTTOM,
  RIVER_TOP,
} from '../data/crownClashCards';
import type {
  CrownClashArenaDef,
  CrownClashCardId,
  CrownClashTeam,
} from '../types/crownclash';

/** Convert logical arena grid (x: 0..18, y: 0..32) to Three.js world (X: -9..+9, Z: -16..+16). */
export function gridToWorldX(gx: number): number {
  return gx - GRID_WIDTH / 2;
}

export function gridToWorldZ(gy: number): number {
  return gy - GRID_HEIGHT / 2;
}

export function worldToGridX(wx: number): number {
  return wx + GRID_WIDTH / 2;
}

export function worldToGridZ(wz: number): number {
  return wz + GRID_HEIGHT / 2;
}

export interface ArenaWorld3D {
  group: THREE.Group;
  riverRipples: THREE.Mesh[];
  banners: THREE.Mesh[];
  torches: Array<{ flame: THREE.Mesh; glow: THREE.Sprite; phase: number }>;
  textures: THREE.Texture[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

export interface TowerRig3D {
  group: THREE.Group;
  intactGroup: THREE.Group;
  rubbleGroup: THREE.Group;
  turretPivot: THREE.Group | null;
  crownMesh: THREE.Object3D | null;
  bannerMesh: THREE.Mesh | null;
  iceShell: THREE.Mesh;
  hpSprite: THREE.Sprite;
  hpCanvas: HTMLCanvasElement;
  hpTexture: THREE.CanvasTexture;
  lastHpText: string;
  bodyMats: THREE.MeshStandardMaterial[];
}

export interface UnitRig3D {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  shadowDisc: THREE.Mesh;
  weaponPivot: THREE.Object3D | null;
  leftWing: THREE.Object3D | null;
  rightWing: THREE.Object3D | null;
  legLeft: THREE.Object3D | null;
  legRight: THREE.Object3D | null;
  stunRing: THREE.Mesh;
  spinHalo: THREE.Mesh | null;
  chargeHalo: THREE.Mesh | null;
  iceShell: THREE.Mesh;
  glowSprite: THREE.Sprite | null;
  hpSprite: THREE.Sprite;
  hpCanvas: HTMLCanvasElement;
  hpTexture: THREE.CanvasTexture;
  lastHpRatio: number;
  bodyMats: THREE.MeshStandardMaterial[];
}

// Cached shared textures for soft contact shadows & additive glow sprites
let cachedShadowTex: THREE.CanvasTexture | null = null;
let cachedGlowTex: THREE.CanvasTexture | null = null;
let cachedBrickBumpTex: THREE.CanvasTexture | null = null;

export function isSharedCrownClashTexture(tex: THREE.Texture | null | undefined): boolean {
  return Boolean(tex && (tex === cachedShadowTex || tex === cachedGlowTex || tex === cachedBrickBumpTex));
}

function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(10, 16, 8, 0.52)');
  g.addColorStop(0.55, 'rgba(10, 16, 8, 0.24)');
  g.addColorStop(1, 'rgba(10, 16, 8, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedShadowTex = tex;
  return tex;
}

export function getGlowSpriteTexture(): THREE.CanvasTexture {
  if (cachedGlowTex) return cachedGlowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.35, 'rgba(255, 240, 200, 0.65)');
  g.addColorStop(0.7, 'rgba(255, 180, 90, 0.18)');
  g.addColorStop(1, 'rgba(255, 140, 40, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlowTex = tex;
  return tex;
}

function getBrickBumpTexture(): THREE.CanvasTexture {
  if (cachedBrickBumpTex) return cachedBrickBumpTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#383838'; // deep mortar
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw / 2);
    for (let col = -1; col <= cols; col++) {
      const shade = 185 + ((r * 17 + col * 31) % 45);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(col * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  cachedBrickBumpTex = tex;
  return tex;
}

function createBrickColorTexture(baseHex: string, mortarHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);

  const base = new THREE.Color(baseHex);
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw / 2);
    for (let col = -1; col <= cols; col++) {
      const mult = 0.88 + (((r * 13 + col * 29 + 100) % 24) / 100);
      const colObj = base.clone().multiplyScalar(mult);
      ctx.fillStyle = `#${colObj.getHexString()}`;
      ctx.fillRect(col * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
      // subtle top highlight
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(col * cw + off + 3, r * rh + 3, cw - 6, 4);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createCheckeredGrassTexture(
  colorA: string,
  colorB: string,
  edge: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const tileW = c.width / 2;
  const tileH = c.height / 2;

  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = colorB;
  ctx.fillRect(tileW, 0, tileW, tileH);
  ctx.fillRect(0, tileH, tileW, tileH);

  // Subtle mowed stripe sheen
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.fillRect(0, 0, tileW, tileH);
  ctx.fillRect(tileW, tileH, tileW, tileH);

  // Rich organic grass blades & clover speckles
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 3800; i++) {
    const x = Math.random() * c.width;
    const y = Math.random() * c.height;
    ctx.fillStyle = i % 3 === 0 ? '#eaffb3' : i % 3 === 1 ? edge : '#1e3a12';
    ctx.fillRect(x, y, 2, 5 + (i % 3));
  }
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * c.width;
    const y = Math.random() * c.height;
    ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(GRID_WIDTH / 2, GRID_HEIGHT / 2);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createStonePathTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const base = new THREE.Color(baseHex);
  ctx.fillStyle = '#5c5346';
  ctx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + off;
      const mult = 0.9 + (((row * 19 + col * 23 + 80) % 20) / 100);
      ctx.fillStyle = `#${base.clone().multiplyScalar(mult).getHexString()}`;
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, 58, 58, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 7, y + 6, 48, 5);
    }
  }
  // Moss speckles inside joints
  ctx.fillStyle = 'rgba(84, 130, 53, 0.35)';
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createWaterTexture(mid: string, deep: string, foam: string, maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, deep);
  grad.addColorStop(0.22, mid);
  grad.addColorStop(0.5, foam);
  grad.addColorStop(0.78, mid);
  grad.addColorStop(1, deep);
  ctx.globalAlpha = 1;
  ctx.fillStyle = deep;
  ctx.fillRect(0, 0, 512, 128);
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = foam;
  ctx.globalAlpha = 0.36;
  ctx.lineWidth = 4;
  for (let i = 0; i < 9; i++) {
    const y = 14 + i * 12.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(128, y - 10, 384, y + 10, 512, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3.5, 1);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createRoofTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 8;
  const rw = 256 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * rw;
      const y = r * rh;
      const grad = ctx.createLinearGradient(x, y, x, y + rh);
      const bright = (r + col) % 2 === 0;
      grad.addColorStop(0, bright ? '#22c55e' : '#1ea84f');
      grad.addColorStop(0.55, bright ? '#16a34a' : '#15803d');
      grad.addColorStop(1, '#0f5c2d');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 1, y + 1, rw - 2, rh - 2);
      // Curved bamboo/ceramic tile highlight ridge
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + rw * 0.25, y + 2, rw * 0.22, rh - 5);
      // Dark overlap shadow at tile bottom
      ctx.fillStyle = 'rgba(6,40,18,0.42)';
      ctx.fillRect(x, y + rh - 3, rw, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1.5);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createWoodPlankTexture(baseHex: string, darkHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const planks = 6;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, 256, ph);
    // Grain streaks
    ctx.fillStyle = darkHex;
    ctx.globalAlpha = 0.16;
    for (let g = 0; g < 6; g++) {
      ctx.fillRect(0, y + 5 + g * 6, 256, 1.5);
    }
    ctx.globalAlpha = 1;
    // Plank gap seam
    ctx.fillStyle = darkHex;
    ctx.fillRect(0, y + ph - 3, 256, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createMarbleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle marble veining
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    let x = i * 34;
    ctx.moveTo(x, 0);
    for (let y = 32; y <= 256; y += 32) {
      x += Math.sin(i * 1.7 + y * 0.04) * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Fine tile seams
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.5)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createSkyDome(zenithHex: number, horizonHex: number, sunHex: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(125, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(zenithHex) },
      bottomColor: { value: new THREE.Color(horizonHex) },
      sunColor: { value: new THREE.Color(sunHex) },
      sunDir: { value: new THREE.Vector3(0.45, 0.55, -0.7).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 1.45 + 0.15, 0.0, 1.0);
        vec3 col = mix(bottomColor, topColor, pow(h, 0.72));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += sunColor * pow(sunAmt, 14.0) * 0.35;
        col += sunColor * pow(sunAmt, 240.0) * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

export function buildArenaWorld3D(
  arena: CrownClashArenaDef,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): ArenaWorld3D {
  const group = new THREE.Group();
  const riverRipples: THREE.Mesh[] = [];
  const banners: THREE.Mesh[] = [];
  const torches: Array<{ flame: THREE.Mesh; glow: THREE.Sprite; phase: number }> = [];
  const textures: THREE.Texture[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const pal = arena.palette;
  const arenaId = arena.id;
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // Gradient Sky Dome matched to arena mood
  const skyPalette: Record<string, [number, number, number]> = {
    courtyard: [0x38bdf8, 0xdbf4ff, 0xfff8d6],
    stonekeep: [0x334155, 0xb8a389, 0xffc978],
    rivercitadel: [0x0284c7, 0x99f6e4, 0xfff7c2],
    royalsummit: [0x1e3a8a, 0xdbeafe, 0xfff4c2],
  };
  const [zen, hor, sunCol] = skyPalette[arenaId] ?? skyPalette.courtyard;
  const skyMesh = createSkyDome(zen, hor, sunCol);
  trackGeo(skyMesh.geometry);
  trackMat(skyMesh.material as THREE.Material);
  group.add(skyMesh);

  // Extended natural valley ground (distinct hue per arena)
  const valleyBaseColor =
    arenaId === 'courtyard'
      ? new THREE.Color('#7ca33c')
      : arenaId === 'stonekeep'
        ? new THREE.Color('#3b4248')
        : arenaId === 'rivercitadel'
          ? new THREE.Color('#1e5232')
          : new THREE.Color('#dbeafe');
  const valleyGeo = trackGeo(new THREE.PlaneGeometry(180, 180));
  const valleyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: valleyBaseColor,
      roughness: arenaId === 'royalsummit' ? 0.78 : 0.96,
      metalness: 0,
    })
  );
  const valley = new THREE.Mesh(valleyGeo, valleyMat);
  valley.rotation.x = -Math.PI / 2;
  valley.position.y = -0.34;
  valley.receiveShadow = !isSoftwareGl;
  group.add(valley);

  // Distant horizon ring: rolling green hills / dark crags / jungle mounds / snow-capped alpine peaks
  const hillColor =
    arenaId === 'courtyard'
      ? new THREE.Color('#6b9536')
      : arenaId === 'stonekeep'
        ? new THREE.Color('#374151')
        : arenaId === 'rivercitadel'
          ? new THREE.Color('#1f613b')
          : new THREE.Color('#64748b');
  const hillGeo = trackGeo(new THREE.ConeGeometry(16, 13, arenaId === 'royalsummit' ? 6 : 7));
  const hillMat = trackMat(new THREE.MeshStandardMaterial({ color: hillColor, roughness: 0.92 }));
  const hills = new THREE.InstancedMesh(hillGeo, hillMat, 18);
  const snowCapGeo = arenaId === 'royalsummit' ? trackGeo(new THREE.ConeGeometry(7.2, 5.8, 6)) : null;
  const snowCapMat = arenaId === 'royalsummit' ? trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.58 })) : null;
  const snowCaps = snowCapGeo && snowCapMat ? new THREE.InstancedMesh(snowCapGeo, snowCapMat, 18) : null;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const distR = arenaId === 'royalsummit' ? 48 + (i % 3) * 10 : 52 + (i % 3) * 11;
    const hScale = arenaId === 'royalsummit' ? 1.25 + (i % 4) * 0.5 : 0.8 + (i % 4) * 0.42;
    const hx = Math.cos(a) * distR;
    const hz = Math.sin(a) * distR;
    dummy.position.set(hx, 4.6 * hScale - 2.2, hz);
    dummy.scale.set(1.1 + (i % 3) * 0.35, hScale, 1.0 + (i % 2) * 0.4);
    dummy.rotation.set(0, a * 2.1, 0);
    dummy.updateMatrix();
    hills.setMatrixAt(i, dummy.matrix);
    if (snowCaps) {
      dummy.position.set(hx, 8.6 * hScale - 2.2, hz);
      dummy.scale.set(1.0 + (i % 3) * 0.3, hScale, 0.95 + (i % 2) * 0.35);
      dummy.updateMatrix();
      snowCaps.setMatrixAt(i, dummy.matrix);
    }
  }
  hills.computeBoundingSphere();
  group.add(hills);
  if (snowCaps) {
    snowCaps.computeBoundingSphere();
    group.add(snowCaps);
  }

  // Checkered courtyard turf / floor
  const grassTex = createCheckeredGrassTexture(pal.grassA, pal.grassB, pal.grassEdge, maxAnisotropy);
  textures.push(grassTex);
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: arenaId === 'royalsummit' ? 0.72 : 0.88,
      metalness: 0.02,
    })
  );

  const halfLen = RIVER_TOP; // 15
  const northGeo = trackGeo(new THREE.BoxGeometry(GRID_WIDTH, 0.34, halfLen));
  const northGround = new THREE.Mesh(northGeo, grassMat);
  northGround.position.set(0, -0.17, gridToWorldZ(halfLen / 2));
  northGround.receiveShadow = !isSoftwareGl;
  group.add(northGround);

  const southLen = GRID_HEIGHT - RIVER_BOTTOM; // 15
  const southGeo = trackGeo(new THREE.BoxGeometry(GRID_WIDTH, 0.34, southLen));
  const southGround = new THREE.Mesh(southGeo, grassMat);
  southGround.position.set(0, -0.17, gridToWorldZ(RIVER_BOTTOM + southLen / 2));
  southGround.receiveShadow = !isSoftwareGl;
  group.add(southGround);

  // Recessed animated river with glossy clearcoat reflection
  const waterTex = createWaterTexture(pal.riverMid, pal.riverDeep, pal.riverFoam, maxAnisotropy);
  textures.push(waterTex);
  const riverWidth = 110;
  const riverDepth = RIVER_BOTTOM - RIVER_TOP + 0.16;
  const waterGeo = trackGeo(new THREE.PlaneGeometry(riverWidth, riverDepth));
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: waterTex,
      color: 0xffffff,
      roughness: arenaId === 'royalsummit' ? 0.09 : 0.14,
      metalness: arenaId === 'royalsummit' ? 0.18 : 0.1,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    })
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -0.2, gridToWorldZ((RIVER_TOP + RIVER_BOTTOM) / 2));
  waterMesh.receiveShadow = !isSoftwareGl;
  group.add(waterMesh);
  riverRipples.push(waterMesh);

  // Bevelled lane paths
  const stoneTex = createStonePathTexture(pal.pathStone, maxAnisotropy);
  textures.push(stoneTex);
  const pathMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTex,
      roughness: arenaId === 'royalsummit' ? 0.42 : 0.8,
      metalness: arenaId === 'royalsummit' ? 0.15 : 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const addPath = (gx1: number, gz1: number, gx2: number, gz2: number) => {
    const w = Math.abs(gx2 - gx1);
    const d = Math.abs(gz2 - gz1);
    const g = trackGeo(new THREE.PlaneGeometry(w, d));
    const m = new THREE.Mesh(g, pathMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(gridToWorldX((gx1 + gx2) / 2), 0.015, gridToWorldZ((gz1 + gz2) / 2));
    m.receiveShadow = !isSoftwareGl;
    group.add(m);
  };

  addPath(LEFT_BRIDGE.cx - 0.95, 2.5, LEFT_BRIDGE.cx + 0.95, RIVER_TOP);
  addPath(RIGHT_BRIDGE.cx - 0.95, 2.5, RIGHT_BRIDGE.cx + 0.95, RIVER_TOP);
  addPath(LEFT_BRIDGE.cx - 0.95, RIVER_BOTTOM, LEFT_BRIDGE.cx + 0.95, 29.5);
  addPath(RIGHT_BRIDGE.cx - 0.95, RIVER_BOTTOM, RIGHT_BRIDGE.cx + 0.95, 29.5);
  addPath(2.9, 2.3, 15.1, 4.2);
  addPath(2.9, 27.8, 15.1, 29.7);

  // Shared core materials
  const brickTex = createBrickColorTexture(pal.wallOuter, '#3f3f46', maxAnisotropy);
  textures.push(brickTex);
  const wallOuterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: brickTex,
      bumpMap: getBrickBumpTexture(),
      bumpScale: 0.08,
      roughness: 0.82,
      metalness: 0.05,
    })
  );
  const wallInnerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: pal.wallInner, roughness: 0.68, metalness: 0.08 })
  );
  const bridgeTopMat = trackMat(
    new THREE.MeshStandardMaterial({ color: pal.bridgeTop, roughness: 0.72, metalness: 0.05 })
  );
  const bridgeTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: pal.bridgeTrim, roughness: 0.78, metalness: 0.1 })
  );
  const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.82 }));
  const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.88 }));
  const paleRockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2bdb4, roughness: 0.9, metalness: 0.02 }));

  const flameGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.45, 6));
  const flameMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfb923c }));
  const glowMatTemplate = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: 0xffaa33,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  trackMat(glowMatTemplate);

  const addTorch = (x: number, y: number, z: number, phase: number, scale = 1.0) => {
    const bowl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24 * scale, 0.14 * scale, 0.24 * scale, 6)), ironMat);
    bowl.position.set(x, y, z);
    group.add(bowl);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(x, y + 0.26 * scale, z);
    flame.scale.setScalar(scale);
    group.add(flame);
    const glow = new THREE.Sprite(glowMatTemplate);
    glow.position.set(x, y + 0.35 * scale, z);
    glow.scale.set(1.85 * scale, 1.85 * scale, 1);
    group.add(glow);
    torches.push({ flame, glow, phase });
  };

  // Stone/curb river embankments (subtle in courtyard/rivercitadel, tall/gilded in stonekeep/royalsummit)
  const curbH = arenaId === 'courtyard' ? 0.26 : arenaId === 'royalsummit' ? 0.46 : 0.38;
  const curbMat = arenaId === 'royalsummit' ? trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.08 })) : wallOuterMat;
  const curbGeo = trackGeo(new THREE.BoxGeometry(GRID_WIDTH + 0.8, curbH, 0.38));
  for (const ry of [RIVER_TOP, RIVER_BOTTOM]) {
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(0, -0.14, gridToWorldZ(ry));
    curb.receiveShadow = !isSoftwareGl;
    group.add(curb);
  }

  // ============================================================================
  // ARENA-SPECIFIC 3D BRIDGES, FLANKING ARCHITECTURE, LANDMARKS & FOLIAGE
  // ============================================================================
  switch (arenaId) {
    case 'courtyard': {
      // ARENA 1 — SUNLIT PAVILION COURTYARD (matches reference screenshot!)
      const roofTileTex = createRoofTileTexture(maxAnisotropy);
      textures.push(roofTileTex);
      const greenRoofMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: roofTileTex,
          roughness: 0.62,
          metalness: 0.05,
        })
      );
      const woodTex = createWoodPlankTexture('#b58555', '#6e4926', maxAnisotropy);
      textures.push(woodTex);
      const cedarMat = trackMat(
        new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.82, metalness: 0.04 })
      );
      const timberDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.86 }));
      const redTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.46, metalness: 0.08 }));
      const blueTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.46, metalness: 0.08 }));
      const bushMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c9a30, roughness: 0.88 }));
      const statueStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f8a83, roughness: 0.86, metalness: 0.04 }));
      const statueDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x66625c, roughness: 0.9 }));

      // Wooden plank bridges with golden post finials (no heavy dark torches)
      for (const br of [LEFT_BRIDGE, RIGHT_BRIDGE]) {
        const bGroup = new THREE.Group();
        const bw = br.xMax - br.xMin;
        const bd = RIVER_BOTTOM - RIVER_TOP + 0.95;
        bGroup.position.set(gridToWorldX(br.cx), 0, gridToWorldZ((RIVER_TOP + RIVER_BOTTOM) / 2));

        const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, 0.28, bd)), cedarMat);
        deck.position.y = -0.08;
        deck.castShadow = !isSoftwareGl;
        deck.receiveShadow = !isSoftwareGl;
        bGroup.add(deck);

        const plankGeo = trackGeo(new THREE.BoxGeometry(bw - 0.14, 0.05, 0.28));
        for (let i = -3; i <= 3; i++) {
          const plank = new THREE.Mesh(plankGeo, bridgeTopMat);
          plank.position.set(0, 0.08, i * 0.39);
          bGroup.add(plank);
        }

        const railGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.38, bd));
        const postGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.72, 0.36));
        const ballGeo = trackGeo(new THREE.SphereGeometry(0.18, 8, 6));
        for (const sx of [-bw / 2 + 0.12, bw / 2 - 0.12]) {
          const rail = new THREE.Mesh(railGeo, bridgeTrimMat);
          rail.position.set(sx, 0.22, 0);
          rail.castShadow = !isSoftwareGl;
          bGroup.add(rail);
          for (const sz of [-bd / 2 + 0.18, bd / 2 - 0.18]) {
            const post = new THREE.Mesh(postGeo, timberDarkMat);
            post.position.set(sx, 0.36, sz);
            post.castShadow = !isSoftwareGl;
            bGroup.add(post);
            const finial = new THREE.Mesh(ballGeo, goldMat);
            finial.position.set(sx, 0.84, sz);
            bGroup.add(finial);
          }
        }
        group.add(bGroup);
      }

      // Pale grey boulder clusters flanking BOTH sides of BOTH bridges (iconic screenshot detail!)
      const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.62, 0));
      const addBoulderCluster = (cx: number, cz: number, s = 1) => {
        const b1 = new THREE.Mesh(boulderGeo, paleRockMat);
        b1.position.set(cx, 0.18 * s, cz);
        b1.scale.set(1.15 * s, 1.05 * s, 0.95 * s);
        b1.rotation.set(0.2, cx * 0.7, 0.15);
        b1.castShadow = !isSoftwareGl;
        group.add(b1);

        const b2 = new THREE.Mesh(boulderGeo, paleRockMat);
        b2.position.set(cx + (cx < 0 ? -0.35 : 0.35) * s, 0.08 * s, cz + 0.32 * s);
        b2.scale.set(0.75 * s, 0.72 * s, 0.7 * s);
        b2.rotation.set(0.5, cz * 0.9, 0.2);
        group.add(b2);
      };
      for (const br of [LEFT_BRIDGE, RIGHT_BRIDGE]) {
        const bcx = gridToWorldX(br.cx);
        const bwHalf = (br.xMax - br.xMin) / 2;
        addBoulderCluster(bcx - bwHalf - 0.62, -1.35, 1.02);
        addBoulderCluster(bcx + bwHalf + 0.62, -1.32, 0.96);
        addBoulderCluster(bcx - bwHalf - 0.6, 1.38, 0.95);
        addBoulderCluster(bcx + bwHalf + 0.62, 1.35, 1.0);
      }
      // Side cliff rocks flanking the river
      addBoulderCluster(-9.65, -0.35, 1.45);
      addBoulderCluster(9.65, 0.25, 1.45);
      addBoulderCluster(-9.9, 1.65, 1.05);
      addBoulderCluster(9.9, -1.75, 1.05);

      // Low mossy stone border curb framing the sunlit meadow courtyard
      const lowWallGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.68, 13.6));
      for (const sx of [-GRID_WIDTH / 2 - 0.42, GRID_WIDTH / 2 + 0.42]) {
        for (const sz of [-8.8, 8.8]) {
          const w = new THREE.Mesh(lowWallGeo, paleRockMat);
          w.position.set(sx, 0.16, sz);
          w.receiveShadow = !isSoftwareGl;
          group.add(w);
        }
      }
      const northCurb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(GRID_WIDTH + 1.4, 0.82, 0.72)), statueDarkMat);
      northCurb.position.set(0, 0.24, -GRID_HEIGHT / 2 - 0.45);
      group.add(northCurb);

      // Low stone corner blocks framing south back edge (matches bottom of screenshot)
      const southPlinthGeo = trackGeo(new THREE.BoxGeometry(2.1, 1.15, 1.8));
      for (const sx of [-3.4, 3.4]) {
        const sp = new THREE.Mesh(southPlinthGeo, paleRockMat);
        sp.position.set(sx, 0.28, GRID_HEIGHT / 2 + 0.8);
        group.add(sp);
      }
      addBoulderCluster(-5.0, GRID_HEIGHT / 2 + 0.6, 1.12);

      // 4 Iconic Wooden Spectator Pavilions with emerald-green tiled sloped roofs!
      // North (enemy) = Red ridge/beam trim · South (player) = Blue ridge/beam trim
      const buildPavilion = (px: number, pz: number, facingLeft: boolean, isEnemy: boolean) => {
        const pg = new THREE.Group();
        pg.position.set(px, 0, pz);
        const trimMat = isEnemy ? redTrimMat : blueTrimMat;
        const dir = facingLeft ? -1 : 1;

        // Raised timber foundation
        const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.85, 8.4)), timberDarkMat);
        base.position.set(0, 0.22, 0);
        base.castShadow = !isSoftwareGl;
        base.receiveShadow = !isSoftwareGl;
        pg.add(base);

        // Recessed warm-wood interior hall
        const core = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 3.4, 7.6)), timberDarkMat);
        core.position.set(-dir * 0.42, 2.25, 0);
        core.castShadow = !isSoftwareGl;
        pg.add(core);

        // Open wooden spectator balcony + railing facing the arena
        const balFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 0.22, 8.0)), cedarMat);
        balFloor.position.set(dir * 1.45, 1.68, 0);
        pg.add(balFloor);
        const balRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.72, 7.9)), cedarMat);
        balRail.position.set(dir * 2.08, 2.15, 0);
        pg.add(balRail);
        const balTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.16, 8.1)), trimMat);
        balTop.position.set(dir * 2.08, 2.52, 0);
        pg.add(balTop);

        // 4 sturdy timber balcony columns
        const colGeo = trackGeo(new THREE.BoxGeometry(0.26, 2.6, 0.26));
        for (const cz of [-3.6, -1.2, 1.2, 3.6]) {
          const col = new THREE.Mesh(colGeo, trimMat);
          col.position.set(dir * 1.98, 2.85, cz);
          col.castShadow = !isSoftwareGl;
          pg.add(col);
        }

        // Gabled emerald-green tiled sloped roof (two crisp slopes + team-colored ridge beam!)
        const slopeGeo = trackGeo(new THREE.BoxGeometry(3.45, 0.22, 9.2));
        const innerSlope = new THREE.Mesh(slopeGeo, greenRoofMat);
        innerSlope.position.set(dir * 1.25, 4.48, 0);
        innerSlope.rotation.z = -dir * 0.56;
        innerSlope.castShadow = !isSoftwareGl;
        pg.add(innerSlope);

        const outerSlope = new THREE.Mesh(slopeGeo, greenRoofMat);
        outerSlope.position.set(-dir * 1.25, 4.48, 0);
        outerSlope.rotation.z = dir * 0.56;
        outerSlope.castShadow = !isSoftwareGl;
        pg.add(outerSlope);

        // Ridge beam & end bargeboard trims (Red North / Blue South)
        const ridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.34, 9.5)), trimMat);
        ridge.position.set(0, 5.42, 0);
        pg.add(ridge);
        for (const ez of [-4.6, 4.6]) {
          const eaveL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.26, 0.28)), trimMat);
          eaveL.position.set(dir * 1.25, 4.5, ez);
          eaveL.rotation.z = -dir * 0.56;
          pg.add(eaveL);
          const eaveR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.26, 0.28)), trimMat);
          eaveR.position.set(-dir * 1.25, 4.5, ez);
          eaveR.rotation.z = dir * 0.56;
          pg.add(eaveR);
          const gable = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.5, 1.95, 4)), trimMat);
          gable.position.set(0, 4.35, ez * 0.85);
          gable.rotation.y = Math.PI / 4;
          gable.scale.set(1.0, 1.0, 0.14);
          pg.add(gable);
        }

        // Lush bushes lining the pavilion base
        const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.75, 0));
        for (let b = -3; b <= 3; b += 1.4) {
          const sh = new THREE.Mesh(shrubGeo, bushMat);
          sh.position.set(dir * 2.25, 0.34, b * 1.15);
          sh.scale.set(0.95, 0.82, 1.12);
          pg.add(sh);
        }
        group.add(pg);
      };

      buildPavilion(-12.75, -8.3, false, true);
      buildPavilion(12.75, -8.3, true, true);
      buildPavilion(-12.75, 8.3, false, false);
      buildPavilion(12.75, 8.3, true, false);

      // Iconic East Wooden Stairway connecting the South & North stands across the river cliff!
      const stairGroup = new THREE.Group();
      stairGroup.position.set(12.4, 0, 0);
      const stairSteps = 12;
      const treadGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.22, 0.52));
      for (let s = 0; s < stairSteps; s++) {
        const z = 3.2 - s * 0.58;
        const y = 0.24 + s * 0.18;
        const tread = new THREE.Mesh(treadGeo, cedarMat);
        tread.position.set(0, y, z);
        tread.castShadow = !isSoftwareGl;
        tread.receiveShadow = !isSoftwareGl;
        stairGroup.add(tread);
      }
      // Stringer side rails
      const stringerGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.45, 7.6));
      for (const sx of [-1.22, 1.22]) {
        const str = new THREE.Mesh(stringerGeo, timberDarkMat);
        str.position.set(sx, 1.32, 0);
        str.rotation.x = 0.3;
        stairGroup.add(str);
      }
      group.add(stairGroup);

      // 2 Giant Carved Grey Stone Guardian Statues behind the north wall (matches screenshot!)
      const buildGuardianStatue = (sx: number) => {
        const sg = new THREE.Group();
        sg.position.set(sx, 0, -17.35);

        const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 1.2, 2.2)), statueDarkMat);
        plinth.position.y = 0.5;
        sg.add(plinth);
        const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 2.3, 1.45)), statueStoneMat);
        torso.position.y = 2.1;
        torso.castShadow = !isSoftwareGl;
        sg.add(torso);
        const chestPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 1.15, 0.42)), paleRockMat);
        chestPlate.position.set(0, 2.45, 0.72);
        sg.add(chestPlate);
        // Broad stone pauldrons & folded heavy arms
        for (const side of [-1, 1]) {
          const shoulder = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.86, 0)), statueStoneMat);
          shoulder.position.set(side * 1.42, 2.82, 0.15);
          sg.add(shoulder);
          const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 1.85, 0.92)), statueStoneMat);
          arm.position.set(side * 1.35, 1.75, 0.42);
          arm.rotation.z = side * 0.25;
          sg.add(arm);
          const fist = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.78, 0.95)), paleRockMat);
          fist.position.set(side * 0.95, 1.12, 0.9);
          sg.add(fist);
        }
        // Carved stone helmet head
        const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 1.25, 1.15)), statueStoneMat);
        head.position.set(0, 3.82, 0.12);
        head.castShadow = !isSoftwareGl;
        sg.add(head);
        const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.34, 0.34, 0.4)), paleRockMat);
        brow.position.set(0, 4.18, 0.62);
        sg.add(brow);
        // Glowing warm-gold accent brazier pedestal between statues
        group.add(sg);
      };
      buildGuardianStatue(-4.5);
      buildGuardianStatue(4.5);

      // Sunlit crown-shape golden trophy plaque between the 2 stone guardians
      const plaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.0, 1.15, 0.38)), goldMat);
      plaque.position.set(0, 1.85, -17.3);
      group.add(plaque);

      // Outer valley green meadow trees beyond the pavilions
      const treeSpots: Array<{ x: number; z: number; s: number }> = [];
      for (let i = 0; i < 36; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (17.2 + ((i * 5.7) % 14));
        const z = -22 + ((i * 8.9) % 44);
        if (Math.abs(z) < 2.8) continue;
        treeSpots.push({ x, z, s: 0.95 + ((i * 11) % 24) * 0.018 });
      }
      const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.3, 1.4, 6));
      const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 }));
      const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(1.15, 0));
      const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
      const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpots.length);
      treeSpots.forEach((t, idx) => {
        dummy.position.set(t.x, 0.4 * t.s, t.z);
        dummy.scale.setScalar(t.s);
        dummy.rotation.set(0, idx * 1.1, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(t.x, 1.7 * t.s, t.z);
        dummy.scale.set(t.s * 1.1, t.s * 1.18, t.s * 1.1);
        dummy.updateMatrix();
        canopies.setMatrixAt(idx, dummy.matrix);
        tint.set(idx % 3 === 0 ? '#4d9b36' : idx % 3 === 1 ? '#3b822d' : '#65a30d');
        canopies.setColorAt(idx, tint);
      });
      trunks.computeBoundingSphere();
      canopies.computeBoundingSphere();
      if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
      group.add(trunks, canopies);
      break;
    }

    case 'stonekeep': {
      // ARENA 2 — DARK FORTIFIED STONE KEEP (castle battlements, watchtowers, portcullis, iron braziers, garrison props!)
      const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x452b18, roughness: 0.86 }));
      const barrelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x784421, roughness: 0.8 }));
      const roofBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.44, metalness: 0.18 }));
      const roofRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.44, metalness: 0.18 }));
      const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.35, metalness: 0.8 }));

      // Heavy iron-bound dark oak bridges + glowing iron bridge braziers
      for (const br of [LEFT_BRIDGE, RIGHT_BRIDGE]) {
        const bGroup = new THREE.Group();
        const bw = br.xMax - br.xMin;
        const bd = RIVER_BOTTOM - RIVER_TOP + 1.08;
        const bcx = gridToWorldX(br.cx);
        const bcz = gridToWorldZ((RIVER_TOP + RIVER_BOTTOM) / 2);
        bGroup.position.set(bcx, 0, bcz);

        const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, 0.36, bd)), darkWoodMat);
        deck.position.y = -0.08;
        deck.castShadow = !isSoftwareGl;
        deck.receiveShadow = !isSoftwareGl;
        bGroup.add(deck);

        const strapGeo = trackGeo(new THREE.BoxGeometry(bw + 0.06, 0.08, 0.22));
        for (let i = -3; i <= 3; i++) {
          const strap = new THREE.Mesh(strapGeo, ironMat);
          strap.position.set(0, 0.08, i * 0.42);
          bGroup.add(strap);
        }

        const railGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.52, bd + 0.1));
        const postGeo = trackGeo(new THREE.BoxGeometry(0.5, 0.94, 0.5));
        for (const sx of [-bw / 2 + 0.12, bw / 2 - 0.12]) {
          const rail = new THREE.Mesh(railGeo, wallOuterMat);
          rail.position.set(sx, 0.26, 0);
          rail.castShadow = !isSoftwareGl;
          bGroup.add(rail);
          for (const sz of [-bd / 2 + 0.18, bd / 2 - 0.18]) {
            const post = new THREE.Mesh(postGeo, ironMat);
            post.position.set(sx, 0.44, sz);
            bGroup.add(post);
          }
        }
        group.add(bGroup);

        addTorch(bcx - bw / 2 + 0.12, 1.02, bcz - bd / 2 + 0.18, bcx * 0.4, 1.08);
        addTorch(bcx + bw / 2 - 0.12, 1.02, bcz + bd / 2 - 0.18, bcx * 0.4 + 1.8, 1.08);
      }

      // Tall crenellated dark-stone castle walls & heavy buttresses
      const sideWallLen = 13.7;
      const sideWallGeo = trackGeo(new THREE.BoxGeometry(1.55, 2.35, sideWallLen));
      const merlonGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.72, 1.05));
      const buttressGeo = trackGeo(new THREE.BoxGeometry(1.85, 2.0, 0.95));

      for (const sx of [-GRID_WIDTH / 2 - 0.95, GRID_WIDTH / 2 + 0.95]) {
        for (const sz of [-8.8, 8.8]) {
          const wall = new THREE.Mesh(sideWallGeo, wallOuterMat);
          wall.position.set(sx, 1.0, sz);
          wall.castShadow = !isSoftwareGl;
          wall.receiveShadow = !isSoftwareGl;
          group.add(wall);

          for (let m = -2; m <= 2; m++) {
            const merlon = new THREE.Mesh(merlonGeo, wallInnerMat);
            merlon.position.set(sx, 2.45, sz + m * 2.55);
            group.add(merlon);
            if (Math.abs(m) === 1) {
              const b = new THREE.Mesh(buttressGeo, wallOuterMat);
              b.position.set(sx + (sx > 0 ? 0.5 : -0.5), 0.7, sz + m * 2.5);
              group.add(b);
            }
          }
        }
      }

      // Thick fortified north wall & heavy stone portcullis arches behind both King Towers
      const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(GRID_WIDTH + 3.4, 2.75, 1.65)), wallOuterMat);
      backWall.position.set(0, 1.2, -GRID_HEIGHT / 2 - 0.95);
      backWall.castShadow = !isSoftwareGl;
      group.add(backWall);

      const buildPortcullis = (pz: number) => {
        const pg = new THREE.Group();
        pg.position.set(0, 0, pz);
        for (const px of [-2.4, 2.4]) {
          const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 4.1, 1.3)), wallOuterMat);
          pillar.position.set(px, 1.9, 0);
          pillar.castShadow = !isSoftwareGl;
          pg.add(pillar);
        }
        const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.2, 1.25, 1.5)), wallOuterMat);
        lintel.position.set(0, 4.0, 0);
        pg.add(lintel);
        const barGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6));
        for (let b = -1.6; b <= 1.6; b += 0.64) {
          const bar = new THREE.Mesh(barGeo, ironMat);
          bar.position.set(b, 1.7, 0);
          pg.add(bar);
        }
        group.add(pg);
      };
      buildPortcullis(-GRID_HEIGHT / 2 - 0.85);
      buildPortcullis(GRID_HEIGHT / 2 + 1.15);

      // 4 Tall Cylindrical Corner Watchtowers + 2 Mid-Flank Mini Turrets w/ fluttering banners
      const towerGeo = trackGeo(new THREE.CylinderGeometry(1.65, 1.92, 4.4, 12));
      const coneGeo = trackGeo(new THREE.ConeGeometry(2.08, 2.65, 12));
      const poleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6));
      const bannerGeo = trackGeo(new THREE.PlaneGeometry(1.72, 0.86, 5, 1));
      const finialGeo = trackGeo(new THREE.SphereGeometry(0.16, 8, 6));

      const watchTowers: Array<{ x: number; z: number; enemy: boolean; scale: number }> = [
        { x: -11.4, z: -14.8, enemy: true, scale: 1.08 },
        { x: 11.4, z: -14.8, enemy: true, scale: 1.08 },
        { x: -11.4, z: 14.8, enemy: false, scale: 1.08 },
        { x: 11.4, z: 14.8, enemy: false, scale: 1.08 },
        { x: -12.1, z: -4.2, enemy: true, scale: 0.78 },
        { x: 12.1, z: -4.2, enemy: true, scale: 0.78 },
        { x: -12.1, z: 4.2, enemy: false, scale: 0.78 },
        { x: 12.1, z: 4.2, enemy: false, scale: 0.78 },
      ];
      watchTowers.forEach((c, idx) => {
        const s = c.scale;
        const bt = new THREE.Mesh(towerGeo, wallOuterMat);
        bt.scale.setScalar(s);
        bt.position.set(c.x, 2.0 * s, c.z);
        bt.castShadow = !isSoftwareGl;
        group.add(bt);

        const cone = new THREE.Mesh(coneGeo, c.enemy ? roofRedMat : roofBlueMat);
        cone.scale.setScalar(s);
        cone.position.set(c.x, 5.2 * s, c.z);
        cone.castShadow = !isSoftwareGl;
        group.add(cone);

        if (idx < 4) {
          const pole = new THREE.Mesh(poleGeo, poleMat);
          pole.position.set(c.x, 7.2 * s, c.z);
          group.add(pole);
          const finial = new THREE.Mesh(finialGeo, goldMat);
          finial.position.set(c.x, 8.4 * s, c.z);
          group.add(finial);
          const bMat = trackMat(new THREE.MeshStandardMaterial({ color: c.enemy ? 0xef4444 : 0x3b82f6, side: THREE.DoubleSide }));
          const flag = new THREE.Mesh(bannerGeo, bMat);
          flag.position.set(c.x + 0.88, 7.8 * s, c.z);
          group.add(flag);
          banners.push(flag);
          addTorch(c.x * 0.88, 3.3, c.z + (c.enemy ? 1.5 : -1.5), idx * 1.7, 1.15);
        }
      });

      // Garrison props: stacked oak barrels & supply crates lining outer flanks
      const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 8));
      const crateGeo = trackGeo(new THREE.BoxGeometry(1.05, 0.92, 1.05));
      for (const side of [-1, 1]) {
        for (const zOff of [-9.4, -7.8, 7.8, 9.4]) {
          const brl = new THREE.Mesh(barrelGeo, barrelMat);
          brl.position.set(side * 12.1, 0.42, zOff);
          group.add(brl);
          const cr = new THREE.Mesh(crateGeo, darkWoodMat);
          cr.position.set(side * 13.3, 0.36, zOff + 0.5);
          cr.rotation.y = side * 0.35;
          group.add(cr);
        }
      }

      // Dark jagged pines flanking the castle keep
      const pineSpots: Array<{ x: number; z: number; s: number }> = [];
      for (let i = 0; i < 40; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (16.5 + ((i * 6.7) % 16));
        const z = -23 + ((i * 9.3) % 46);
        if (Math.abs(z) < 2.6) continue;
        pineSpots.push({ x, z, s: 1.0 + ((i * 11) % 25) * 0.02 });
      }
      const pTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.28, 1.6, 6));
      const pTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.95 }));
      const pConeGeo = trackGeo(new THREE.ConeGeometry(1.25, 3.2, 6));
      const pConeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a2f, roughness: 0.9 }));
      const pTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, pineSpots.length);
      const pCones = new THREE.InstancedMesh(pConeGeo, pConeMat, pineSpots.length);
      pineSpots.forEach((t, idx) => {
        dummy.position.set(t.x, 0.5 * t.s, t.z);
        dummy.scale.setScalar(t.s);
        dummy.updateMatrix();
        pTrunks.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(t.x, 2.5 * t.s, t.z);
        dummy.scale.setScalar(t.s);
        dummy.updateMatrix();
        pCones.setMatrixAt(idx, dummy.matrix);
      });
      pTrunks.computeBoundingSphere();
      pCones.computeBoundingSphere();
      group.add(pTrunks, pCones);
      break;
    }

    case 'rivercitadel': {
      // ARENA 3 — JUNGLE TEMPLE RIVER CITADEL (stepped sandstone ziggurats, bamboo/rope bridges, totems, lotus lily pads, palm canopy!)
      const sandMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd4a96a, roughness: 0.84, metalness: 0.02 }));
      const sandDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9c7242, roughness: 0.9 }));
      const mossMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f7d3a, roughness: 0.9 }));
      const bambooMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2954e, roughness: 0.72 }));
      const ropeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x855a2c, roughness: 0.9 }));

      // Abundant floating lily pads + pink lotus blossoms on the tropical river
      const padGeo = trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 8, 1, false, 0.2, Math.PI * 1.85));
      const padMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.68 }));
      const lotusMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 }));
      const lotusGeo = trackGeo(new THREE.DodecahedronGeometry(0.18, 0));
      [-13.5, -10.8, -8.2, -1.9, -0.4, 0.8, 2.0, 8.1, 10.6, 13.8].forEach((lx, i) => {
        const lz = i % 2 === 0 ? -0.45 : 0.42;
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.set(lx, -0.15, lz);
        pad.rotation.y = i * 1.4;
        group.add(pad);
        if (i % 3 === 0) {
          const lot = new THREE.Mesh(lotusGeo, lotusMat);
          lot.position.set(lx, -0.06, lz);
          group.add(lot);
        }
      });

      // Rope-and-bamboo timber bridges with carved stone corner totems & golden flame braziers
      for (const br of [LEFT_BRIDGE, RIGHT_BRIDGE]) {
        const bGroup = new THREE.Group();
        const bw = br.xMax - br.xMin;
        const bd = RIVER_BOTTOM - RIVER_TOP + 1.02;
        const bcx = gridToWorldX(br.cx);
        const bcz = gridToWorldZ((RIVER_TOP + RIVER_BOTTOM) / 2);
        bGroup.position.set(bcx, 0, bcz);

        const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, 0.24, bd)), bambooMat);
        deck.position.y = -0.08;
        deck.castShadow = !isSoftwareGl;
        bGroup.add(deck);

        // Lashed bamboo slats
        const slatGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, bw - 0.1, 6));
        for (let i = -4; i <= 4; i++) {
          const slat = new THREE.Mesh(slatGeo, i % 2 === 0 ? bambooMat : sandDarkMat);
          slat.rotation.z = Math.PI / 2;
          slat.position.set(0, 0.05, i * 0.31);
          bGroup.add(slat);
        }

        // Rope handrails + carved stone corner totem pillars
        const ropeRailGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, bd, 6));
        const totemGeo = trackGeo(new THREE.BoxGeometry(0.48, 1.15, 0.48));
        for (const sx of [-bw / 2 + 0.14, bw / 2 - 0.14]) {
          const rope = new THREE.Mesh(ropeRailGeo, ropeMat);
          rope.rotation.x = Math.PI / 2;
          rope.position.set(sx, 0.56, 0);
          bGroup.add(rope);
          for (const sz of [-bd / 2 + 0.2, bd / 2 - 0.2]) {
            const totem = new THREE.Mesh(totemGeo, sandDarkMat);
            totem.position.set(sx, 0.54, sz);
            bGroup.add(totem);
          }
        }
        group.add(bGroup);
        addTorch(bcx - bw / 2 + 0.14, 1.16, bcz - bd / 2 + 0.2, bcx * 0.3, 0.95);
        addTorch(bcx + bw / 2 - 0.14, 1.16, bcz + bd / 2 - 0.2, bcx * 0.3 + 1.5, 0.95);
      }

      // Low mossy sandstone borders with jungle vines
      const lowSandGeo = trackGeo(new THREE.BoxGeometry(0.82, 0.85, 13.6));
      for (const sx of [-GRID_WIDTH / 2 - 0.52, GRID_WIDTH / 2 + 0.52]) {
        for (const sz of [-8.8, 8.8]) {
          const w = new THREE.Mesh(lowSandGeo, sandDarkMat);
          w.position.set(sx, 0.25, sz);
          group.add(w);
          const vine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.35, 13.4)), mossMat);
          vine.position.set(sx + (sx > 0 ? -0.3 : 0.3), 0.72, sz);
          group.add(vine);
        }
      }

      // 4 Stepped Sandstone Ziggurat Temples flanking the courtyard!
      const buildZiggurat = (zx: number, zz: number, facingLeft: boolean) => {
        const zg = new THREE.Group();
        zg.position.set(zx, 0, zz);
        const dir = facingLeft ? -1 : 1;

        const t1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 1.25, 7.6)), sandDarkMat);
        t1.position.y = 0.5;
        t1.castShadow = !isSoftwareGl;
        zg.add(t1);
        const t2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 1.2, 5.8)), sandMat);
        t2.position.y = 1.65;
        t2.castShadow = !isSoftwareGl;
        zg.add(t2);
        const t3 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 1.15, 4.0)), sandDarkMat);
        t3.position.y = 2.75;
        zg.add(t3);
        const shrine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 1.25, 2.2)), sandMat);
        shrine.position.y = 3.9;
        zg.add(shrine);
        const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.3, 2.6)), mossMat);
        cap.position.y = 4.62;
        zg.add(cap);

        // Stepped stone staircase facing the arena
        const stair = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 2.6, 1.8)), sandMat);
        stair.position.set(dir * 1.4, 1.1, 0);
        stair.rotation.z = -dir * 0.55;
        zg.add(stair);

        group.add(zg);
        addTorch(zx + dir * 0.9, 3.4, zz, zx + zz, 1.0);
      };
      buildZiggurat(-12.8, -8.3, false);
      buildZiggurat(12.8, -8.3, true);
      buildZiggurat(-12.8, 8.3, false);
      buildZiggurat(12.8, 8.3, true);

      // Ancient Carved Sandstone Obelisks flanking north & south walls
      const obGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.85, 5.2, 4));
      for (const ox of [-5.8, 5.8]) {
        const obN = new THREE.Mesh(obGeo, sandMat);
        obN.position.set(ox, 2.5, -17.3);
        obN.rotation.y = Math.PI / 4;
        group.add(obN);
        const tipN = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.48, 0.9, 4)), goldMat);
        tipN.position.set(ox, 5.45, -17.3);
        tipN.rotation.y = Math.PI / 4;
        group.add(tipN);
      }

      // Lush tropical palm & broadleaf jungle canopy ring
      const palmSpots: Array<{ x: number; z: number; s: number }> = [];
      for (let i = 0; i < 48; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (16.5 + ((i * 5.9) % 15));
        const z = -23 + ((i * 8.3) % 46);
        if (Math.abs(z) < 2.6) continue;
        palmSpots.push({ x, z, s: 0.95 + ((i * 13) % 26) * 0.02 });
      }
      const pTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.28, 3.2, 6));
      const pTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c532d, roughness: 0.9 }));
      const frondGeo = trackGeo(new THREE.ConeGeometry(1.55, 1.35, 6));
      const frondMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }));
      const jTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palmSpots.length);
      const jFronds = new THREE.InstancedMesh(frondGeo, frondMat, palmSpots.length);
      palmSpots.forEach((t, idx) => {
        dummy.position.set(t.x, 1.4 * t.s, t.z);
        dummy.scale.setScalar(t.s);
        dummy.rotation.set(0.08 * (idx % 2 === 0 ? 1 : -1), idx * 1.4, 0);
        dummy.updateMatrix();
        jTrunks.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(t.x, 3.2 * t.s, t.z);
        dummy.scale.set(t.s * 1.35, t.s * 0.9, t.s * 1.35);
        dummy.updateMatrix();
        jFronds.setMatrixAt(idx, dummy.matrix);
        tint.set(idx % 3 === 0 ? '#15803d' : idx % 3 === 1 ? '#22c55e' : '#166534');
        jFronds.setColorAt(idx, tint);
      });
      jTrunks.computeBoundingSphere();
      jFronds.computeBoundingSphere();
      if (jFronds.instanceColor) jFronds.instanceColor.needsUpdate = true;
      group.add(jTrunks, jFronds);
      break;
    }

    case 'royalsummit': {
      // ARENA 4 — GILDED ALPINE ROYAL SUMMIT (white marble colonnades, gold-domed cupolas, crystal ice bridges, royal arches, frost pines!)
      const marbleTex = createMarbleTexture(maxAnisotropy);
      textures.push(marbleTex);
      const marbleMat = trackMat(
        new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.28, metalness: 0.08 })
      );
      const snowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.62, metalness: 0.04 }));
      const iceCrystalMat = trackMat(
        new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, roughness: 0.08, metalness: 0.15, clearcoat: 1.0 })
      );
      const sapphireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.12 }));
      const crimsonMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.12 }));

      // Crystalline ivory-gold marble bridges with golden filigree rails & corner obelisks
      for (const br of [LEFT_BRIDGE, RIGHT_BRIDGE]) {
        const bGroup = new THREE.Group();
        const bw = br.xMax - br.xMin;
        const bd = RIVER_BOTTOM - RIVER_TOP + 1.06;
        const bcx = gridToWorldX(br.cx);
        const bcz = gridToWorldZ((RIVER_TOP + RIVER_BOTTOM) / 2);
        bGroup.position.set(bcx, 0, bcz);

        const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, 0.34, bd)), marbleMat);
        deck.position.y = -0.08;
        deck.castShadow = !isSoftwareGl;
        deck.receiveShadow = !isSoftwareGl;
        bGroup.add(deck);

        const trimGeo = trackGeo(new THREE.BoxGeometry(bw + 0.04, 0.06, 0.18));
        for (let i = -3; i <= 3; i++) {
          const t = new THREE.Mesh(trimGeo, goldMat);
          t.position.set(0, 0.09, i * 0.4);
          bGroup.add(t);
        }

        const railGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.48, bd + 0.1));
        const postGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.96, 6));
        const gemGeo = trackGeo(new THREE.OctahedronGeometry(0.2, 0));
        for (const sx of [-bw / 2 + 0.12, bw / 2 - 0.12]) {
          const rail = new THREE.Mesh(railGeo, goldMat);
          rail.position.set(sx, 0.24, 0);
          bGroup.add(rail);
          for (const sz of [-bd / 2 + 0.18, bd / 2 - 0.18]) {
            const post = new THREE.Mesh(postGeo, marbleMat);
            post.position.set(sx, 0.45, sz);
            bGroup.add(post);
            const gem = new THREE.Mesh(gemGeo, iceCrystalMat);
            gem.position.set(sx, 1.08, sz);
            bGroup.add(gem);
          }
        }
        group.add(bGroup);
      }

      // Gilded white marble courtyard balustrade edging
      const marbleRailGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.9, 13.6));
      for (const sx of [-GRID_WIDTH / 2 - 0.55, GRID_WIDTH / 2 + 0.55]) {
        for (const sz of [-8.8, 8.8]) {
          const w = new THREE.Mesh(marbleRailGeo, marbleMat);
          w.position.set(sx, 0.28, sz);
          group.add(w);
          const goldCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88, 0.16, 13.8)), goldMat);
          goldCap.position.set(sx, 0.78, sz);
          group.add(goldCap);
        }
      }

      // Grand White Marble Palace Colonnades & Gold-Domed Royal Cupolas on both flanks!
      const buildRoyalColonnade = (cx: number, cz: number, facingLeft: boolean, isEnemy: boolean) => {
        const cg = new THREE.Group();
        cg.position.set(cx, 0, cz);
        const dir = facingLeft ? -1 : 1;
        const velvetMat = isEnemy ? crimsonMat : sapphireMat;

        const terrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.95, 8.8)), marbleMat);
        terrace.position.y = 0.35;
        terrace.castShadow = !isSoftwareGl;
        cg.add(terrace);
        const goldStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.36, 0.18, 9.0)), goldMat);
        goldStrip.position.y = 0.85;
        cg.add(goldStrip);

        // Fluted white marble columns supporting upper cornice
        const colGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 3.6, 10));
        for (const kz of [-3.4, -1.15, 1.15, 3.4]) {
          const col = new THREE.Mesh(colGeo, marbleMat);
          col.position.set(dir * 1.35, 2.65, kz);
          col.castShadow = !isSoftwareGl;
          cg.add(col);
        }
        const entablature = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.65, 8.4)), marbleMat);
        entablature.position.set(0, 4.65, 0);
        cg.add(entablature);

        // Gleaming metallic gold cupola dome + tall spire
        const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.95, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2)), goldMat);
        dome.position.set(-dir * 0.25, 4.9, 0);
        dome.castShadow = !isSoftwareGl;
        cg.add(dome);
        const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 1.85, 8)), goldMat);
        spire.position.set(-dir * 0.25, 7.35, 0);
        cg.add(spire);

        // Velvet royal hanging banner
        const bMat = trackMat(new THREE.MeshStandardMaterial({ color: isEnemy ? 0xef4444 : 0x2563eb, side: THREE.DoubleSide }));
        const flag = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.1, 2.6, 2, 4)), bMat);
        flag.position.set(dir * 1.95, 3.15, 0);
        flag.rotation.y = Math.PI / 2;
        cg.add(flag);
        banners.push(flag);

        // Velvet trim carpet band on terrace edge
        const carpet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.08, 7.8)), velvetMat);
        carpet.position.set(dir * 1.0, 0.94, 0);
        cg.add(carpet);

        group.add(cg);
      };
      buildRoyalColonnade(-12.7, -8.4, false, true);
      buildRoyalColonnade(12.7, -8.4, true, true);
      buildRoyalColonnade(-12.7, 8.4, false, false);
      buildRoyalColonnade(12.7, 8.4, true, false);

      // Twin Monumental Golden Royal Archways behind King Towers
      const buildGoldenArch = (az: number) => {
        const ag = new THREE.Group();
        ag.position.set(0, 0, az);
        for (const ax of [-3.4, 3.4]) {
          const p = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.35, 4.8, 1.35)), marbleMat);
          p.position.set(ax, 2.2, 0);
          p.castShadow = !isSoftwareGl;
          ag.add(p);
        }
        const arch = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.4, 0.48, 8, 18, Math.PI)), goldMat);
        arch.position.set(0, 4.4, 0);
        ag.add(arch);
        group.add(ag);
      };
      buildGoldenArch(-17.4);
      buildGoldenArch(17.5);

      // Snowdrifts & glowing frost crystals along the river banks
      const crysGeo = trackGeo(new THREE.ConeGeometry(0.45, 1.85, 5));
      for (const side of [-1, 1]) {
        for (const [ox, oz, s] of [[9.8, -1.2, 1.0], [10.6, 1.3, 0.85], [11.8, -0.5, 1.25]]) {
          const c = new THREE.Mesh(crysGeo, iceCrystalMat);
          c.position.set(side * ox, 0.55 * s, oz);
          c.scale.setScalar(s);
          c.rotation.set(0.15, ox, side * -0.2);
          group.add(c);
        }
        const drift = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.15, 0)), snowMat);
        drift.position.set(side * 10.6, -0.05, side > 0 ? 1.8 : -1.8);
        drift.scale.set(1.6, 0.48, 1.2);
        group.add(drift);
      }

      // Frosted snow-tipped alpine evergreens surrounding the summit
      const alpineSpots: Array<{ x: number; z: number; s: number }> = [];
      for (let i = 0; i < 38; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (16.8 + ((i * 6.3) % 15));
        const z = -22 + ((i * 8.9) % 44);
        if (Math.abs(z) < 2.6) continue;
        alpineSpots.push({ x, z, s: 1.0 + ((i * 11) % 24) * 0.018 });
      }
      const aTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.25, 1.4, 6));
      const aTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 }));
      const aPineGeo = trackGeo(new THREE.ConeGeometry(1.25, 3.0, 6));
      const aPineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86 }));
      const aSnowGeo = trackGeo(new THREE.ConeGeometry(0.86, 1.35, 6));
      const aTrunks = new THREE.InstancedMesh(aTrunkGeo, aTrunkMat, alpineSpots.length);
      const aPines = new THREE.InstancedMesh(aPineGeo, aPineMat, alpineSpots.length);
      const aSnow = new THREE.InstancedMesh(aSnowGeo, snowMat, alpineSpots.length);
      alpineSpots.forEach((t, idx) => {
        dummy.position.set(t.x, 0.4 * t.s, t.z);
        dummy.scale.setScalar(t.s);
        dummy.updateMatrix();
        aTrunks.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(t.x, 2.2 * t.s, t.z);
        dummy.updateMatrix();
        aPines.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(t.x, 3.1 * t.s, t.z);
        dummy.updateMatrix();
        aSnow.setMatrixAt(idx, dummy.matrix);
      });
      aTrunks.computeBoundingSphere();
      aPines.computeBoundingSphere();
      aSnow.computeBoundingSphere();
      group.add(aTrunks, aPines, aSnow);
      break;
    }
  }

  return { group, riverRipples, banners, torches, textures, geometries, materials };
}

function createHpSprite(
  team: CrownClashTeam,
  width: number,
  height: number
): { sprite: THREE.Sprite; canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 40;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(width, height, 1);
  sprite.renderOrder = 20;
  drawHpCanvas(canvas, texture, team, 1, '');
  return { sprite, canvas, texture };
}

export function drawHpCanvas(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  team: CrownClashTeam,
  ratio: number,
  label: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const clamped = Math.max(0, Math.min(1, ratio));

  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(6, 8, w - 12, h - 16, 8);
  ctx.fill();

  const barW = (w - 18) * clamped;
  if (barW > 1) {
    const grad = ctx.createLinearGradient(9, 11, 9, h - 11);
    if (team === 'player') {
      grad.addColorStop(0, '#7dd3fc');
      grad.addColorStop(1, '#0284c7');
    } else {
      grad.addColorStop(0, '#fca5a5');
      grad.addColorStop(1, '#dc2626');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(9, 11, barW, h - 22, 6);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(6, 8, w - 12, h - 16, 8);
  ctx.stroke();

  if (label) {
    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(15,23,42,0.95)';
    ctx.strokeText(label, w / 2, h / 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, w / 2, h / 2 + 1);
  }
  texture.needsUpdate = true;
}

export function buildTowerModel3D(
  team: CrownClashTeam,
  kind: 'king' | 'princess_left' | 'princess_right',
  isSoftwareGl: boolean
): TowerRig3D {
  const group = new THREE.Group();
  const intactGroup = new THREE.Group();
  const rubbleGroup = new THREE.Group();
  rubbleGroup.visible = false;

  const isKing = kind === 'king';
  const s = isKing ? 1.32 : 1.0;
  const teamColor = team === 'player' ? 0x2563eb : 0xdc2626;
  const trimColor = team === 'player' ? 0x60a5fa : 0xf87171;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    bumpMap: getBrickBumpTexture(),
    bumpScale: 0.06,
    roughness: 0.78,
    metalness: 0.05,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.86, metalness: 0.06 });
  const teamMat = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.42, metalness: 0.18 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.9 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.82 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82 });
  const windowMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });

  // Soft baked ground contact shadow
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4 * s, 3.4 * s),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.48 * s, 0.46, 2.48 * s), darkStoneMat);
  plinth.position.y = 0.23;
  plinth.castShadow = !isSoftwareGl;
  plinth.receiveShadow = !isSoftwareGl;
  intactGroup.add(plinth);

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.08 * s, 2.4 * s, 2.08 * s), stoneMat);
  shaft.position.y = 0.46 + 1.2 * s;
  shaft.castShadow = !isSoftwareGl;
  shaft.receiveShadow = !isSoftwareGl;
  intactGroup.add(shaft);

  // Heavy arched front oak door & glowing window slit
  const frontZ = team === 'player' ? -1.05 * s : 1.05 * s;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.68 * s, 0.92 * s, 0.12), woodMat);
  door.position.set(0, 0.92 * s, frontZ);
  intactGroup.add(door);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.28 * s, 0.46 * s, 0.1), windowMat);
  win.position.set(0, 2.15 * s, frontZ);
  intactGroup.add(win);

  const band = new THREE.Mesh(new THREE.BoxGeometry(2.16 * s, 0.56 * s, 2.16 * s), teamMat);
  band.position.y = 0.46 + 1.65 * s;
  intactGroup.add(band);

  // Golden trim belt
  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(2.2 * s, 0.12 * s, 2.2 * s), goldMat);
  goldTrim.position.y = 0.46 + 1.98 * s;
  intactGroup.add(goldTrim);

  const deckY = 0.46 + 2.4 * s;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.42 * s, 0.34 * s, 2.42 * s), darkStoneMat);
  deck.position.y = deckY + 0.17 * s;
  deck.castShadow = !isSoftwareGl;
  intactGroup.add(deck);

  const cornerOff = 0.96 * s;
  const merlonGeo = new THREE.BoxGeometry(0.44 * s, 0.48 * s, 0.44 * s);
  for (const dx of [-cornerOff, cornerOff]) {
    for (const dz of [-cornerOff, cornerOff]) {
      const m = new THREE.Mesh(merlonGeo, stoneMat);
      m.position.set(dx, deckY + 0.52 * s, dz);
      m.castShadow = !isSoftwareGl;
      intactGroup.add(m);
    }
  }

  let turretPivot: THREE.Group | null = null;
  let crownMesh: THREE.Object3D | null = null;
  let bannerMesh: THREE.Mesh | null = null;

  if (isKing) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.75 * s, 0.36 * s, 1.75 * s), teamMat);
    roof.position.y = deckY + 0.42 * s;
    intactGroup.add(roof);

    const crown = new THREE.Group();
    crown.position.y = deckY + 1.0 * s;
    const bandRing = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.54, 0.38, 10), goldMat);
    crown.add(bandRing);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 5), goldMat);
      spike.position.set(Math.cos(a) * 0.54, 0.31, Math.sin(a) * 0.54);
      crown.add(spike);
    }
    intactGroup.add(crown);
    crownMesh = crown;

    turretPivot = new THREE.Group();
    turretPivot.position.y = deckY + 0.48 * s;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.25, 1.32, 10), ironMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.68;
    turretPivot.add(barrel);
    turretPivot.visible = false;
    intactGroup.add(turretPivot);
  } else {
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.7, 0.46, 10), teamMat);
    turretBase.position.y = deckY + 0.54;
    intactGroup.add(turretBase);

    turretPivot = new THREE.Group();
    turretPivot.position.y = deckY + 0.88;
    const archerBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.3, 0.58, 8),
      new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.5 })
    );
    turretPivot.add(archerBody);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.14), ironMat);
    bow.position.set(0, 0.05, 0.44);
    turretPivot.add(bow);
    intactGroup.add(turretPivot);

    bannerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 1.18),
      new THREE.MeshStandardMaterial({ color: teamColor, side: THREE.DoubleSide, roughness: 0.65 })
    );
    bannerMesh.position.set(0, 1.56, team === 'player' ? -1.11 : 1.11);
    intactGroup.add(bannerMesh);
  }

  // Crumbled rubble pile shown once destroyed
  const rubbleBase = new THREE.Mesh(new THREE.CylinderGeometry(1.18 * s, 1.42 * s, 0.24, 8), darkStoneMat);
  rubbleBase.position.y = 0.12;
  rubbleGroup.add(rubbleBase);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const chunk = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.32 * s, 0),
      i % 2 === 0 ? stoneMat : darkStoneMat
    );
    chunk.position.set(Math.cos(a) * 0.56 * s, 0.28, Math.sin(a) * 0.56 * s);
    chunk.rotation.set(i, i * 0.7, 0);
    rubbleGroup.add(chunk);
  }

  // Crystalline ice block overlay for Freeze spell
  const iceShell = new THREE.Mesh(
    new THREE.BoxGeometry(2.58 * s, deckY + 1.1 * s, 2.58 * s),
    new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.44,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      depthWrite: false,
    })
  );
  iceShell.position.y = (deckY + 1.1 * s) / 2;
  iceShell.visible = false;

  group.add(intactGroup);
  group.add(rubbleGroup);
  group.add(iceShell);

  const { sprite: hpSprite, canvas: hpCanvas, texture: hpTexture } = createHpSprite(
    team,
    isKing ? 3.0 : 2.45,
    0.72
  );
  hpSprite.position.y = deckY + (isKing ? 2.25 : 1.92);
  group.add(hpSprite);

  return {
    group,
    intactGroup,
    rubbleGroup,
    turretPivot,
    crownMesh,
    bannerMesh,
    iceShell,
    hpSprite,
    hpCanvas,
    hpTexture,
    lastHpText: '',
    bodyMats: [stoneMat, teamMat],
  };
}

export function buildUnitModel3D(
  cardId: CrownClashCardId,
  team: CrownClashTeam,
  isSoftwareGl: boolean,
  isSubUnit = false
): UnitRig3D {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const teamHex = team === 'player' ? 0x2563eb : 0xdc2626;
  const ringHex = team === 'player' ? 0x60a5fa : 0xf87171;
  const teamMat = new THREE.MeshStandardMaterial({ color: teamHex, roughness: 0.44, metalness: 0.16 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf5cba7, roughness: 0.72 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.88 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82, metalness: 0.05 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.9 });
  const bodyMats: THREE.MeshStandardMaterial[] = [teamMat];

  // Grounded contact shadow disc (even on software GL!)
  const shadowSize =
    cardId === 'golem'
      ? isSubUnit
        ? 1.2
        : 2.35
      : cardId === 'giant' || cardId === 'pekka'
        ? 1.95
        : cardId === 'prince' || cardId === 'hogrider'
          ? 1.55
          : 1.15;
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowSize, shadowSize),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  // Team foot ring
  const footRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.58, 22),
    new THREE.MeshBasicMaterial({
      color: ringHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
  );
  footRing.rotation.x = -Math.PI / 2;
  footRing.position.y = 0.045;
  group.add(footRing);

  let weaponPivot: THREE.Object3D | null = null;
  let leftWing: THREE.Object3D | null = null;
  let rightWing: THREE.Object3D | null = null;
  let legLeft: THREE.Object3D | null = null;
  let legRight: THREE.Object3D | null = null;
  let spinHalo: THREE.Mesh | null = null;
  let chargeHalo: THREE.Mesh | null = null;
  let glowSprite: THREE.Sprite | null = null;
  let hpHeight = 1.95;

  const setShadow = (m: THREE.Mesh) => {
    m.castShadow = !isSoftwareGl;
    return m;
  };
  const makeGlow = (hex: number, scale: number, y: number, z = 0) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: hex,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sp.scale.set(scale, scale, 1);
    sp.position.set(0, y, z);
    return sp;
  };

  switch (cardId) {
    case 'knight': {
      const torso = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.72, 10), steelMat));
      torso.position.y = 0.65;
      bodyGroup.add(torso);
      bodyMats.push(steelMat);
      const cape = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.1), teamMat));
      cape.position.set(0, 0.65, -0.34);
      bodyGroup.add(cape);
      const head = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), steelMat));
      head.position.y = 1.18;
      bodyGroup.add(head);
      const plume = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.38), goldMat);
      plume.position.set(0, 1.48, -0.02);
      bodyGroup.add(plume);
      const shield = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.44), teamMat));
      shield.position.set(-0.4, 0.72, 0.2);
      bodyGroup.add(shield);
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0.4, 0.78, 0.1);
      const blade = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.16), steelMat));
      blade.position.set(0, 0.35, 0.22);
      blade.rotation.x = 0.65;
      weaponPivot.add(blade);
      bodyGroup.add(weaponPivot);
      hpHeight = 2.05;
      break;
    }

    case 'giant': {
      const torso = setShadow(new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.18, 0.8), woodMat));
      torso.position.y = 1.05;
      bodyGroup.add(torso);
      bodyMats.push(woodMat);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 0.84), goldMat);
      belt.position.y = 0.72;
      bodyGroup.add(belt);
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 0.82), teamMat);
      cloth.position.y = 0.5;
      bodyGroup.add(cloth);
      const head = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), skinMat));
      head.position.y = 1.92;
      bodyGroup.add(head);
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.48, 6), new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.9 }));
      beard.rotation.x = Math.PI;
      beard.position.set(0, 1.65, 0.28);
      bodyGroup.add(beard);
      const fGeo = new THREE.SphereGeometry(0.28, 10, 8);
      const lFist = setShadow(new THREE.Mesh(fGeo, skinMat));
      lFist.position.set(-0.74, 0.92, 0.24);
      bodyGroup.add(lFist);
      legLeft = lFist;
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0.74, 1.0, 0.15);
      const rFist = setShadow(new THREE.Mesh(fGeo, skinMat));
      rFist.position.set(0, -0.05, 0.18);
      weaponPivot.add(rFist);
      bodyGroup.add(weaponPivot);
      footRing.scale.set(1.38, 1.38, 1);
      hpHeight = 2.9;
      break;
    }

    case 'valkyrie': {
      const dress = setShadow(new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.85, 10), new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.54 })));
      dress.position.y = 0.5;
      bodyGroup.add(dress);
      const vest = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.45, 8), teamMat));
      vest.position.y = 0.88;
      bodyGroup.add(vest);
      const head = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), skinMat));
      head.position.y = 1.28;
      bodyGroup.add(head);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.78 }));
      hair.position.set(0, 1.32, -0.08);
      bodyGroup.add(hair);
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0, 0.82, 0);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.45, 6), woodMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.36;
      weaponPivot.add(shaft);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.38), goldMat);
      blade.position.z = 0.96;
      weaponPivot.add(blade);
      bodyGroup.add(weaponPivot);
      spinHalo = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.5, 24),
        new THREE.MeshBasicMaterial({ color: 0xfb923c, side: THREE.DoubleSide, transparent: true, opacity: 0.0, depthWrite: false })
      );
      spinHalo.rotation.x = -Math.PI / 2;
      spinHalo.position.y = 0.7;
      bodyGroup.add(spinHalo);
      hpHeight = 2.08;
      break;
    }

    case 'babydragon': {
      const drakeMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.42, metalness: 0.14 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.6 });
      bodyMats.push(drakeMat);
      const torso = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), drakeMat));
      torso.scale.set(0.95, 0.85, 1.2);
      torso.position.y = 1.9;
      bodyGroup.add(torso);
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.56, 6), drakeMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 2.02, 0.62);
      bodyGroup.add(snout);
      const fireJaw = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), bellyMat);
      fireJaw.position.set(0, 1.92, 0.78);
      bodyGroup.add(fireJaw);
      const wingGeo = new THREE.BoxGeometry(0.98, 0.09, 0.68);
      const wingMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.55, side: THREE.DoubleSide });
      leftWing = new THREE.Group();
      leftWing.position.set(-0.35, 2.02, 0);
      const lw = setShadow(new THREE.Mesh(wingGeo, wingMat));
      lw.position.x = -0.45;
      leftWing.add(lw);
      bodyGroup.add(leftWing);
      rightWing = new THREE.Group();
      rightWing.position.set(0.35, 2.02, 0);
      const rw = setShadow(new THREE.Mesh(wingGeo, wingMat));
      rw.position.x = 0.45;
      rightWing.add(rw);
      bodyGroup.add(rightWing);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.4), teamMat);
      crown.position.set(0, 2.34, 0.12);
      bodyGroup.add(crown);
      glowSprite = makeGlow(0xfb923c, 1.0, 1.92, 0.82);
      bodyGroup.add(glowSprite);
      hpHeight = 3.05;
      break;
    }

    case 'hogrider': {
      const boarMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
      const boar = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.54, 1.05), boarMat));
      boar.position.y = 0.46;
      bodyGroup.add(boar);
      const tuskGeo = new THREE.ConeGeometry(0.06, 0.24, 4);
      const tuskMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
      for (const sx of [-0.22, 0.22]) {
        const t = new THREE.Mesh(tuskGeo, tuskMat);
        t.rotation.x = Math.PI / 2.2;
        t.position.set(sx, 0.38, 0.58);
        bodyGroup.add(t);
      }
      const rider = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.62, 8), teamMat));
      rider.position.set(0, 0.96, -0.04);
      bodyGroup.add(rider);
      const head = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.7 })));
      head.position.set(0, 1.42, -0.02);
      bodyGroup.add(head);
      const mohawk = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.34), new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 }));
      mohawk.position.set(0, 1.66, -0.04);
      bodyGroup.add(mohawk);
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0.36, 1.05, 0.15);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 6), woodMat);
      handle.rotation.x = Math.PI / 3;
      weaponPivot.add(handle);
      const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.34), steelMat);
      hammerHead.position.set(0, 0.3, 0.28);
      weaponPivot.add(hammerHead);
      bodyGroup.add(weaponPivot);
      hpHeight = 2.3;
      break;
    }

    case 'archers':
    case 'musketeer': {
      const isMusk = cardId === 'musketeer';
      const coatMat = new THREE.MeshStandardMaterial({ color: isMusk ? 0x7c3aed : 0xec4899, roughness: 0.52 });
      bodyMats.push(coatMat);
      const body = setShadow(new THREE.Mesh(new THREE.ConeGeometry(isMusk ? 0.34 : 0.28, isMusk ? 0.85 : 0.72, 10), coatMat));
      body.position.y = isMusk ? 0.52 : 0.42;
      bodyGroup.add(body);
      const head = setShadow(new THREE.Mesh(new THREE.SphereGeometry(isMusk ? 0.24 : 0.2, 8, 8), skinMat));
      head.position.y = isMusk ? 1.1 : 0.92;
      bodyGroup.add(head);
      if (isMusk) {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 10), new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.6 }));
        brim.position.y = 1.28;
        bodyGroup.add(brim);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.26, 8), new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.6 }));
        top.position.y = 1.42;
        bodyGroup.add(top);
        weaponPivot = new THREE.Group();
        weaponPivot.position.set(0.24, 0.72, 0.12);
        const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.94, 8), steelMat);
        gun.rotation.x = Math.PI / 2;
        gun.position.z = 0.42;
        weaponPivot.add(gun);
        bodyGroup.add(weaponPivot);
      } else {
        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 6), teamMat);
        hood.position.set(0, 1.08, -0.05);
        bodyGroup.add(hood);
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.7 }));
        bow.rotation.y = Math.PI / 2;
        bow.position.set(0.24, 0.68, 0.22);
        bodyGroup.add(bow);
      }
      hpHeight = isMusk ? 2.02 : 1.65;
      break;
    }

    case 'goblins': {
      const gobMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 });
      bodyMats.push(gobMat);
      const body = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.48, 6), teamMat));
      body.position.y = 0.32;
      bodyGroup.add(body);
      const head = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), gobMat));
      head.position.y = 0.72;
      bodyGroup.add(head);
      const earGeo = new THREE.ConeGeometry(0.06, 0.22, 4);
      const lEar = new THREE.Mesh(earGeo, gobMat);
      lEar.rotation.z = Math.PI / 2.2;
      lEar.position.set(-0.24, 0.74, 0);
      bodyGroup.add(lEar);
      const rEar = new THREE.Mesh(earGeo, gobMat);
      rEar.rotation.z = -Math.PI / 2.2;
      rEar.position.set(0.24, 0.74, 0);
      bodyGroup.add(rEar);
      hpHeight = 1.35;
      break;
    }

    case 'skarmy': {
      const boneMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.76 });
      bodyMats.push(boneMat);
      const spine = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.45, 6), boneMat));
      spine.position.y = 0.3;
      bodyGroup.add(spine);
      const skull = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), boneMat));
      skull.position.y = 0.64;
      bodyGroup.add(skull);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.08), steelMat);
      blade.position.set(0.2, 0.48, 0.18);
      blade.rotation.x = 0.7;
      bodyGroup.add(blade);
      hpHeight = 1.25;
      break;
    }

    case 'cannon': {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.94, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.88 }));
      pad.position.y = 0.12;
      pad.receiveShadow = !isSoftwareGl;
      bodyGroup.add(pad);
      const carriage = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.32, 10), woodMat);
      carriage.position.y = 0.36;
      bodyGroup.add(carriage);
      const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 10);
      wheelGeo.rotateZ(Math.PI / 2);
      const wL = new THREE.Mesh(wheelGeo, woodMat);
      wL.position.set(-0.56, 0.36, 0);
      const wR = new THREE.Mesh(wheelGeo, woodMat);
      wR.position.set(0.56, 0.36, 0);
      bodyGroup.add(wL, wR);
      weaponPivot = new THREE.Group();
      weaponPivot.position.y = 0.62;
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.26, metalness: 0.88 });
      const barrel = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.29, 1.38, 12), ironMat));
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = 0.44;
      weaponPivot.add(barrel);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 12), teamMat);
      trim.position.z = 0.88;
      weaponPivot.add(trim);
      bodyGroup.add(weaponPivot);
      footRing.scale.set(1.55, 1.55, 1);
      hpHeight = 1.65;
      break;
    }

    // ============ 7 NEW 3D UNIT/BUILDING RIGS ============

    case 'pekka': {
      const darkPlate = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.28, metalness: 0.86 });
      const indigoTrim = new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.32, metalness: 0.72 });
      const visorGlow = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      bodyMats.push(darkPlate);

      const torso = setShadow(new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.25, 0.78), darkPlate));
      torso.position.y = 1.05;
      bodyGroup.add(torso);
      const paulGeo = new THREE.BoxGeometry(0.46, 0.42, 0.56);
      const pL = setShadow(new THREE.Mesh(paulGeo, indigoTrim));
      pL.position.set(-0.68, 1.48, 0);
      const pR = setShadow(new THREE.Mesh(paulGeo, indigoTrim));
      pR.position.set(0.68, 1.48, 0);
      bodyGroup.add(pL, pR);

      const helm = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 0.72), darkPlate));
      helm.position.y = 1.96;
      bodyGroup.add(helm);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.08), visorGlow);
      visor.position.set(0, 1.96, 0.37);
      bodyGroup.add(visor);
      // Curved samurai horns
      const hornGeo = new THREE.ConeGeometry(0.11, 0.58, 6);
      const hL = new THREE.Mesh(hornGeo, indigoTrim);
      hL.rotation.z = 0.52;
      hL.position.set(-0.46, 2.38, 0.05);
      const hR = new THREE.Mesh(hornGeo, indigoTrim);
      hR.rotation.z = -0.52;
      hR.position.set(0.46, 2.38, 0.05);
      bodyGroup.add(hL, hR);

      const belt = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.2, 0.8), teamMat);
      belt.position.y = 0.68;
      bodyGroup.add(belt);

      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0.72, 1.15, 0.15);
      const sword = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, 0.32), steelMat));
      sword.position.set(0, 0.5, 0.35);
      sword.rotation.x = 0.55;
      weaponPivot.add(sword);
      bodyGroup.add(weaponPivot);

      glowSprite = makeGlow(0x22d3ee, 1.25, 1.96, 0.48);
      bodyGroup.add(glowSprite);
      footRing.scale.set(1.42, 1.42, 1);
      hpHeight = 3.05;
      break;
    }

    case 'wizard': {
      const robeMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.6 });
      bodyMats.push(robeMat);
      const robe = setShadow(new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.92, 10), robeMat));
      robe.position.y = 0.5;
      bodyGroup.add(robe);
      const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.24, 8), teamMat);
      mantle.position.y = 0.86;
      bodyGroup.add(mantle);
      const head = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), skinMat));
      head.position.y = 1.18;
      bodyGroup.add(head);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.44, 8), robeMat);
      hood.position.set(0, 1.42, -0.06);
      hood.rotation.x = -0.25;
      bodyGroup.add(hood);
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0.34, 0.92, 0.24);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      weaponPivot.add(orb);
      bodyGroup.add(weaponPivot);
      glowSprite = makeGlow(0xf97316, 1.05, 0.92, 0.35);
      bodyGroup.add(glowSprite);
      hpHeight = 2.08;
      break;
    }

    case 'minions': {
      const impMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.48, metalness: 0.16 });
      bodyMats.push(impMat);
      const body = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), impMat));
      body.position.y = 1.95;
      bodyGroup.add(body);
      const hornGeo = new THREE.ConeGeometry(0.06, 0.2, 4);
      const hL = new THREE.Mesh(hornGeo, new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      hL.position.set(-0.14, 2.25, 0.05);
      const hR = new THREE.Mesh(hornGeo, new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      hR.position.set(0.14, 2.25, 0.05);
      bodyGroup.add(hL, hR);
      const wingGeo = new THREE.BoxGeometry(0.56, 0.06, 0.38);
      const wingMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.65 });
      leftWing = new THREE.Group();
      leftWing.position.set(-0.22, 2.02, -0.05);
      const lw = setShadow(new THREE.Mesh(wingGeo, wingMat));
      lw.position.x = -0.26;
      leftWing.add(lw);
      bodyGroup.add(leftWing);
      rightWing = new THREE.Group();
      rightWing.position.set(0.22, 2.02, -0.05);
      const rw = setShadow(new THREE.Mesh(wingGeo, wingMat));
      rw.position.x = 0.26;
      rightWing.add(rw);
      bodyGroup.add(rightWing);
      footRing.scale.set(0.75, 0.75, 1);
      hpHeight = 2.65;
      break;
    }

    case 'prince': {
      const horseMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.68 });
      const horse = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.6, 1.32), horseMat));
      horse.position.y = 0.56;
      bodyGroup.add(horse);
      const barding = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.78), teamMat);
      barding.position.set(0, 0.52, -0.02);
      bodyGroup.add(barding);
      const horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.52), horseMat);
      horseHead.position.set(0, 0.96, 0.66);
      horseHead.rotation.x = 0.38;
      bodyGroup.add(horseHead);

      const rider = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.65, 8), goldMat));
      rider.position.set(0, 1.15, -0.08);
      bodyGroup.add(rider);
      const helm = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), goldMat));
      helm.position.set(0, 1.66, -0.08);
      bodyGroup.add(helm);
      const plume = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.38), teamMat);
      plume.position.set(0, 1.98, -0.14);
      bodyGroup.add(plume);

      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0.4, 1.12, 0.25);
      const lance = setShadow(new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.95, 8), goldMat));
      lance.rotation.x = Math.PI / 2;
      lance.position.z = 0.85;
      weaponPivot.add(lance);
      bodyGroup.add(weaponPivot);

      chargeHalo = new THREE.Mesh(
        new THREE.RingGeometry(0.75, 1.12, 24),
        new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.0, depthWrite: false })
      );
      chargeHalo.rotation.x = -Math.PI / 2;
      chargeHalo.position.y = 0.14;
      bodyGroup.add(chargeHalo);
      footRing.scale.set(1.22, 1.22, 1);
      hpHeight = 2.5;
      break;
    }

    case 'witch': {
      const cloakMat = new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.58 });
      bodyMats.push(cloakMat);
      const cloak = setShadow(new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.98, 10), cloakMat));
      cloak.position.y = 0.52;
      bodyGroup.add(cloak);
      const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.28, 8), teamMat);
      cowl.position.y = 0.92;
      bodyGroup.add(cowl);
      const head = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf3e8ff, roughness: 0.65 })));
      head.position.y = 1.22;
      bodyGroup.add(head);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.42, 8), cloakMat);
      hat.position.set(0, 1.5, -0.05);
      bodyGroup.add(hat);
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0.38, 0.9, 0.12);
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.45, 6), woodMat);
      staff.position.y = 0.25;
      weaponPivot.add(staff);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), new THREE.MeshBasicMaterial({ color: 0xe879f9 }));
      gem.position.y = 0.98;
      weaponPivot.add(gem);
      bodyGroup.add(weaponPivot);
      glowSprite = makeGlow(0xe879f9, 1.15, 1.88, 0.12);
      bodyGroup.add(glowSprite);
      hpHeight = 2.25;
      break;
    }

    case 'golem': {
      const sScale = isSubUnit ? 0.52 : 1.0;
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, metalness: 0.08 });
      const gemMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
      bodyMats.push(rockMat);
      const body = setShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 * sScale, 0), rockMat));
      body.position.y = 1.1 * sScale;
      body.scale.set(1.15, 1.0, 0.95);
      bodyGroup.add(body);
      const head = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.75 * sScale, 0.58 * sScale, 0.65 * sScale), rockMat));
      head.position.set(0, 1.72 * sScale, 0.35 * sScale);
      bodyGroup.add(head);
      const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.14 * sScale, 0.1 * sScale, 0.08), gemMat);
      eyeL.position.set(-0.18 * sScale, 1.78 * sScale, 0.69 * sScale);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.18 * sScale;
      bodyGroup.add(eyeL, eyeR);
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.24 * sScale, 0.72 * sScale, 5), gemMat);
      crystal.position.set(0.32 * sScale, 2.05 * sScale, -0.25 * sScale);
      crystal.rotation.z = -0.3;
      bodyGroup.add(crystal);
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0.9 * sScale, 0.9 * sScale, 0.2 * sScale);
      const fist = setShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 * sScale, 0), rockMat));
      weaponPivot.add(fist);
      bodyGroup.add(weaponPivot);
      footRing.scale.set(isSubUnit ? 0.95 : 1.72, isSubUnit ? 0.95 : 1.72, 1);
      hpHeight = isSubUnit ? 1.85 : 3.05;
      break;
    }

    case 'tesla': {
      const baseBox = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.62, 1.18), woodMat);
      baseBox.position.y = 0.31;
      baseBox.castShadow = !isSoftwareGl;
      baseBox.receiveShadow = !isSoftwareGl;
      bodyGroup.add(baseBox);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.16, 1.24), teamMat);
      frame.position.y = 0.64;
      bodyGroup.add(frame);
      const coil = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 1.15, 10), steelMat));
      coil.position.y = 1.25;
      bodyGroup.add(coil);
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 6, 14), new THREE.MeshBasicMaterial({ color: 0x06b6d4 }));
      ringA.rotation.x = Math.PI / 2;
      ringA.position.y = 1.15;
      const ringB = ringA.clone();
      ringB.position.y = 1.48;
      bodyGroup.add(ringA, ringB);
      weaponPivot = new THREE.Group();
      weaponPivot.position.y = 1.98;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
      weaponPivot.add(bulb);
      bodyGroup.add(weaponPivot);
      glowSprite = makeGlow(0x38bdf8, 1.5, 1.98, 0);
      bodyGroup.add(glowSprite);
      footRing.scale.set(1.42, 1.42, 1);
      hpHeight = 2.6;
      break;
    }
  }

  // Electric stun ring (Zap)
  const stunRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.06, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 })
  );
  stunRing.rotation.x = Math.PI / 2;
  stunRing.position.y = 1.15;
  stunRing.visible = false;
  group.add(stunRing);

  // Ice block shell (Freeze spell)
  const iceShell = new THREE.Mesh(
    new THREE.BoxGeometry(shadowSize * 0.85, hpHeight * 0.88, shadowSize * 0.85),
    new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
      clearcoat: 1.0,
      depthWrite: false,
    })
  );
  iceShell.position.y = hpHeight * 0.44;
  iceShell.visible = false;
  group.add(iceShell);

  const { sprite: hpSprite, canvas: hpCanvas, texture: hpTexture } = createHpSprite(
    team,
    cardId === 'golem' && !isSubUnit ? 2.1 : cardId === 'giant' || cardId === 'pekka' ? 1.85 : cardId === 'cannon' || cardId === 'tesla' ? 1.6 : 1.18,
    0.26
  );
  hpSprite.position.y = hpHeight;
  hpSprite.visible = cardId === 'cannon' || cardId === 'tesla';
  group.add(hpSprite);

  return {
    group,
    bodyGroup,
    shadowDisc,
    weaponPivot,
    leftWing,
    rightWing,
    legLeft,
    legRight,
    stunRing,
    spinHalo,
    chargeHalo,
    iceShell,
    glowSprite,
    hpSprite,
    hpCanvas,
    hpTexture,
    lastHpRatio: 1,
    bodyMats,
  };
}
