import * as THREE from 'three';
import type { HeistCopClass, HeistVehicleId, HeistWeaponId, PayNSpraySite } from '../types/heist';
import type {
  BlackMarketVanSite,
  CityBuilding,
  EscapeBoatSite,
  ParkTreeSpawn,
  StuntRampSpawn,
} from './cityLayout';
import {
  BLOCK_CENTERS,
  METRO_LOOP_HALF,
  METRO_TRACK_Y,
  STREET_COORDS,
} from './cityLayout';

export const CITY_GROUND_SPAN = 288; // maps [-144, +144]

export function createCityAsphaltTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 2048;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  // Rich dark wet asphalt base
  ctx.fillStyle = '#0e141e';
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#9e9e9e';
  rctx.fillRect(0, 0, size, size);

  // Rain puddle patches (glossy wet reflections on roughnessMap)
  for (let i = 0; i < 180; i++) {
    const px = (Math.sin(i * 73.1 + 1.4) * 0.5 + 0.5) * size;
    const py = (Math.cos(i * 41.9 + 0.7) * 0.5 + 0.5) * size;
    const r = 20 + (i % 8) * 14;

    const grad = ctx.createRadialGradient(px, py, 2, px, py, r);
    grad.addColorStop(0, 'rgba(30, 58, 95, 0.22)');
    grad.addColorStop(0.65, 'rgba(12, 18, 30, 0.35)');
    grad.addColorStop(1, 'rgba(12, 18, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();

    const rGrad = rctx.createRadialGradient(px, py, 2, px, py, r);
    rGrad.addColorStop(0, 'rgba(18, 18, 18, 0.95)');
    rGrad.addColorStop(0.6, 'rgba(55, 55, 55, 0.7)');
    rGrad.addColorStop(1, 'rgba(158, 158, 158, 0)');
    rctx.fillStyle = rGrad;
    rctx.beginPath();
    rctx.arc(px, py, r, 0, Math.PI * 2);
    rctx.fill();
  }

  // Asphalt mineral grain
  for (let i = 0; i < 18000; i++) {
    const x = (Math.sin(i * 19.3) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 47.7) * 0.5 + 0.5) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.24)';
    ctx.fillRect(x, y, 2, 2);
  }

  const half = CITY_GROUND_SPAN / 2; // 144
  const worldToPx = (w: number) => ((w + half) / CITY_GROUND_SPAN) * size;
  const meterToPx = (m: number) => (m / CITY_GROUND_SPAN) * size;

  // Tire wear tracks along major streets
  ctx.fillStyle = 'rgba(7, 10, 16, 0.28)';
  rctx.fillStyle = '#787878';
  for (const sc of STREET_COORDS) {
    const p = worldToPx(sc);
    const trackOff = meterToPx(2.9);
    const trackW = meterToPx(1.35);
    ctx.fillRect(0, p - trackOff - trackW / 2, size, trackW);
    ctx.fillRect(0, p + trackOff - trackW / 2, size, trackW);
    ctx.fillRect(p - trackOff - trackW / 2, 0, trackW, size);
    ctx.fillRect(p + trackOff - trackW / 2, 0, trackW, size);

    rctx.fillRect(0, p - trackOff - trackW / 2, size, trackW);
    rctx.fillRect(0, p + trackOff - trackW / 2, size, trackW);
    rctx.fillRect(p - trackOff - trackW / 2, 0, trackW, size);
    rctx.fillRect(p + trackOff - trackW / 2, 0, trackW, size);
  }

  // District block surfaces (42m x 42m)
  const blockPx = meterToPx(42);
  for (let gx = 0; gx < BLOCK_CENTERS.length; gx++) {
    for (let gz = 0; gz < BLOCK_CENTERS.length; gz++) {
      const bx = BLOCK_CENTERS[gx];
      const bz = BLOCK_CENTERS[gz];
      const cx = worldToPx(bx);
      const cz = worldToPx(bz);
      const left = cx - blockPx / 2;
      const top = cz - blockPx / 2;

      const isPark = (gx === 1 || gx === 2) && gz === 1;
      const isHarbor = gx === 3 && (gz === 1 || gz === 2);
      const isNeon = gz === 3;

      if (isPark) {
        // Lush night-lit emerald park lawn + radial stone paths
        ctx.fillStyle = '#153227';
        ctx.fillRect(left, top, blockPx, blockPx);
        rctx.fillStyle = '#e5e5e5';
        rctx.fillRect(left, top, blockPx, blockPx);

        // Diagonal cross pathways
        ctx.strokeStyle = '#3b4a5e';
        ctx.lineWidth = meterToPx(3.6);
        ctx.beginPath();
        ctx.moveTo(left + 6, top + 6);
        ctx.lineTo(left + blockPx - 6, top + blockPx - 6);
        ctx.moveTo(left + blockPx - 6, top + 6);
        ctx.lineTo(left + 6, top + blockPx - 6);
        ctx.stroke();

        // Central plaza circle
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(cx, cz, meterToPx(7.5), 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 4;
        ctx.strokeRect(left, top, blockPx, blockPx);
      } else if (isHarbor) {
        // Industrial dock concrete + yellow hazard safety stripes
        ctx.fillStyle = '#1e2530';
        ctx.fillRect(left, top, blockPx, blockPx);
        rctx.fillStyle = '#bdbdbd';
        rctx.fillRect(left, top, blockPx, blockPx);

        ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
        ctx.lineWidth = 4;
        ctx.setLineDash([14, 10]);
        ctx.strokeRect(left + 6, top + 6, blockPx - 12, blockPx - 12);
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = isNeon ? '#1f1c2e' : '#222b3a';
        ctx.fillRect(left, top, blockPx, blockPx);
        rctx.fillStyle = '#d4d4d4';
        rctx.fillRect(left, top, blockPx, blockPx);

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.52)';
        ctx.lineWidth = 1.5;
        const step = blockPx / 8;
        for (let g = 1; g < 8; g++) {
          ctx.beginPath();
          ctx.moveTo(left + g * step, top);
          ctx.lineTo(left + g * step, top + blockPx);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(left, top + g * step);
          ctx.lineTo(left + blockPx, top + g * step);
          ctx.stroke();
        }

        ctx.strokeStyle = isNeon ? '#a855f7' : '#52627a';
        ctx.lineWidth = 5;
        ctx.strokeRect(left, top, blockPx, blockPx);
      }
    }
  }

  // Waterfront concrete quay along x = +128..+144
  const quayLeft = worldToPx(126);
  ctx.fillStyle = '#27303f';
  ctx.fillRect(quayLeft, 0, size - quayLeft, size);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 12]);
  ctx.beginPath();
  ctx.moveTo(worldToPx(135), 0);
  ctx.lineTo(worldToPx(135), size);
  ctx.stroke();
  ctx.setLineDash([]);

  // Double yellow road centerlines
  for (const sc of STREET_COORDS) {
    const p = worldToPx(sc);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([22, 16]);

    ctx.beginPath();
    ctx.moveTo(0, p - 3.2);
    ctx.lineTo(size, p - 3.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p + 3.2);
    ctx.lineTo(size, p + 3.2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p - 3.2, 0);
    ctx.lineTo(p - 3.2, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p + 3.2, 0);
    ctx.lineTo(p + 3.2, size);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Intersection zebra crosswalks
  ctx.fillStyle = 'rgba(241, 245, 249, 0.56)';
  for (const sx of STREET_COORDS) {
    for (const sz of STREET_COORDS) {
      const px = worldToPx(sx);
      const pz = worldToPx(sz);
      for (let k = -3; k <= 3; k++) {
        ctx.fillRect(px + k * 9 - 2.5, pz - meterToPx(8.5), 5, 14);
        ctx.fillRect(px + k * 9 - 2.5, pz + meterToPx(7.0), 5, 14);
        ctx.fillRect(px - meterToPx(8.5), pz + k * 9 - 2.5, 14, 5);
        ctx.fillRect(px + meterToPx(7.0), pz + k * 9 - 2.5, 14, 5);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(16, maxAnisotropy);
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = Math.min(16, maxAnisotropy);
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}

export function createBuildingFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#121a28';
  ctx.fillRect(0, 0, 512, 1024);

  const cols = 10;
  const rows = 24;
  const padX = 18;
  const padY = 18;
  const cellW = (512 - padX * 2) / cols;
  const cellH = (1024 - padY * 2) / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = 'rgba(8, 12, 20, 0.88)';
    ctx.fillRect(0, padY + r * cellH - 3, 512, 5);

    const isGroundLobby = r >= rows - 2;
    for (let c = 0; c < cols; c++) {
      const seed = Math.sin((r * 19 + c * 37) * 12.9898) * 43758.5453;
      const frac = seed - Math.floor(seed);

      const wx = padX + c * cellW + 4;
      const wy = padY + r * cellH + 5;
      const ww = cellW - 8;
      const wh = cellH - 10;

      if (isGroundLobby) {
        ctx.fillStyle = frac > 0.32 ? 'rgba(251, 191, 36, 0.86)' : 'rgba(56, 189, 248, 0.65)';
      } else if (frac > 0.34) {
        const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        if (frac > 0.78) {
          grad.addColorStop(0, 'rgba(253, 224, 71, 0.9)');
          grad.addColorStop(1, 'rgba(217, 119, 6, 0.55)');
        } else if (frac > 0.54) {
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.86)');
          grad.addColorStop(1, 'rgba(14, 116, 144, 0.48)');
        } else {
          grad.addColorStop(0, 'rgba(226, 232, 240, 0.62)');
          grad.addColorStop(1, 'rgba(100, 116, 139, 0.32)');
        }
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = 'rgba(9, 14, 26, 0.95)';
      }
      ctx.fillRect(wx, wy, ww, wh);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.fillRect(wx, wy, ww, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createNightSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(360, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x030712) },
      uMid: { value: new THREE.Color(0x0d1a31) },
      uHorizon: { value: new THREE.Color(0x281a3d) },
      uMoonDir: { value: new THREE.Vector3(0.45, 0.6, 0.42).normalize() },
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
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uMoonDir;
      varying vec3 vWorldPos;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
        col = mix(col, uZenith, smoothstep(0.25, 0.85, h));

        float cityGlow = exp(-abs(dir.y) * 9.0) * 0.22;
        col += vec3(0.32, 0.14, 0.38) * cityGlow;

        float moonDot = max(dot(dir, uMoonDir), 0.0);
        col += vec3(0.45, 0.68, 0.95) * pow(moonDot, 16.0) * 0.35;
        col += vec3(0.9, 0.96, 1.0) * smoothstep(0.9978, 0.9992, moonDot) * 1.15;

        vec2 starUv = floor(dir.xz / max(0.18, dir.y + 0.35) * 155.0);
        float st = hash(starUv);
        if (st > 0.994 && h > 0.14) {
          col += vec3(0.75, 0.88, 1.0) * smoothstep(0.14, 0.48, h) * ((st - 0.994) / 0.006);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.frustumCulled = false;
  return dome;
}

function addContactShadow(group: THREE.Group, radiusX: number, radiusZ: number) {
  const geo = new THREE.CircleGeometry(1, 20);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x020408,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  shadow.scale.set(radiusX, radiusZ, 1);
  group.add(shadow);
}

function addHeadlightGroundPools(parent: THREE.Group, zFront: number, width: number, tintHex = 0xfef3c7) {
  const coneGeo = new THREE.ConeGeometry(1.75, 8.2, 16, 1, true);
  coneGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    color: tintHex,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const sx of [-1, 1]) {
    const beam = new THREE.Mesh(coneGeo, poolMat);
    beam.position.set(sx * (width * 0.32), 0.24, zFront + 3.9);
    beam.scale.set(0.85, 0.2, 1);
    parent.add(beam);
  }
}

function createExtrudedCarBody(
  length: number,
  width: number,
  bodyH: number,
  isSuv: boolean
): THREE.BufferGeometry {
  const halfL = length * 0.5;
  const shape = new THREE.Shape();
  if (isSuv) {
    shape.moveTo(-halfL, 0.04);
    shape.lineTo(halfL - 0.12, 0.04);
    shape.lineTo(halfL, 0.24);
    shape.lineTo(halfL - 0.18, bodyH);
    shape.lineTo(halfL * 0.42, bodyH + 0.06);
    shape.lineTo(halfL * 0.18, bodyH + 0.72);
    shape.lineTo(-halfL * 0.78, bodyH + 0.72);
    shape.lineTo(-halfL * 0.94, bodyH + 0.1);
    shape.lineTo(-halfL, 0.16);
    shape.closePath();
  } else {
    shape.moveTo(-halfL, 0.04);
    shape.lineTo(halfL - 0.12, 0.04);
    shape.lineTo(halfL, 0.22);
    shape.lineTo(halfL - 0.16, bodyH * 0.78);
    shape.lineTo(halfL * 0.36, bodyH * 0.98);
    shape.lineTo(halfL * 0.08, bodyH + 0.52);
    shape.lineTo(-halfL * 0.55, bodyH + 0.52);
    shape.lineTo(-halfL * 0.88, bodyH * 0.98);
    shape.lineTo(-halfL, bodyH * 0.82);
    shape.lineTo(-halfL, 0.16);
    shape.closePath();
  }

  const extrudeW = width - 0.12;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeW,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -extrudeW * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export interface PlayerRig {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  weaponBarrel: THREE.Mesh;
  weaponReceiver: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
}

export function buildPlayerRig(): PlayerRig {
  const group = new THREE.Group();
  addContactShadow(group, 0.64, 0.64);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.48,
    metalness: 0.24,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0x9f1239,
    emissiveIntensity: 0.55,
    roughness: 0.32,
    metalness: 0.3,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6b89c,
    roughness: 0.66,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.74,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.52,
    metalness: 0.25,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x52525b,
    roughness: 0.22,
    metalness: 0.9,
  });

  // Sculpted capsule legs + tactical boots
  const legGeo = new THREE.CapsuleGeometry(0.115, 0.44, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.15, 0.34, 0);
  leftLeg.castShadow = true;
  const lBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.18, 10), bootMat);
  lBoot.position.set(0, -0.24, 0.03);
  leftLeg.add(lBoot);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.15, 0.34, 0);
  rightLeg.castShadow = true;
  const rBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.18, 10), bootMat);
  rBoot.position.set(0, -0.24, 0.03);
  rightLeg.add(rBoot);
  group.add(rightLeg);

  // Tapered athletic torso + kevlar chest plate + crimson collar
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.24, 0.66, 12), jacketMat);
  torso.scale.set(1.12, 1, 0.78);
  torso.position.set(0, 0.96, 0);
  torso.castShadow = true;
  group.add(torso);

  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.4, 12), trimMat);
  vest.scale.set(1.12, 1, 0.82);
  vest.position.set(0, 1.02, 0.01);
  group.add(vest);

  // Rounded duffel heist bag with emerald dollar strap
  const bag = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.19, 0.3, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.56, metalness: 0.22 })
  );
  bag.position.set(0, 0.98, -0.27);
  bag.castShadow = true;
  group.add(bag);

  const bagClasp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.06, 8),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.9 })
  );
  bagClasp.rotation.x = Math.PI / 2;
  bagClasp.position.set(0, 1.06, -0.45);
  group.add(bagClasp);

  // Sculpted head + wraparound tactical visor + hood
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  head.position.set(0, 1.51, 0);
  head.castShadow = true;
  group.add(head);

  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.228, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    jacketMat
  );
  hood.position.set(0, 1.52, -0.02);
  hood.rotation.x = -0.2;
  group.add(hood);

  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.215, 0.215, 0.1, 14, 1, false, -0.75, 1.5),
    new THREE.MeshStandardMaterial({
      color: 0x09090b,
      emissive: 0xe11d48,
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.85,
    })
  );
  visor.position.set(0, 1.53, 0.02);
  group.add(visor);

  // Capsule arms
  const armGeo = new THREE.CapsuleGeometry(0.085, 0.36, 6, 8);
  const leftArm = new THREE.Mesh(armGeo, jacketMat);
  leftArm.position.set(-0.36, 1.0, 0.08);
  leftArm.rotation.x = -0.35;
  leftArm.castShadow = true;
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, jacketMat);
  rightArm.position.set(0.34, 1.04, 0.24);
  rightArm.rotation.x = Math.PI * 0.46;
  rightArm.castShadow = true;
  group.add(rightArm);

  // Sculpted weapon receiver + cylindrical fluted barrel
  const weaponReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.34), gunMat);
  weaponReceiver.position.set(0.34, 1.08, 0.46);
  group.add(weaponReceiver);

  const weaponBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.036, 0.46, 10),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.18, metalness: 0.94 })
  );
  weaponBarrel.rotation.x = Math.PI / 2;
  weaponBarrel.position.set(0.34, 1.11, 0.72);
  group.add(weaponBarrel);

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 0.8) })
  );
  muzzleFlash.position.set(0.34, 1.11, 1.04);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  return { group, leftLeg, rightLeg, leftArm, rightArm, weaponBarrel, weaponReceiver, muzzleFlash };
}

export interface CopOfficerRig {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  gunGroup: THREE.Mesh;
  shieldGroup: THREE.Group | null;
  laserLine: THREE.Line | null;
}

export function buildCopOfficerMesh(copClass: HeistCopClass): CopOfficerRig {
  const isSwat = copClass === 'swat';
  const isShield = copClass === 'shield';
  const isSniper = copClass === 'sniper';
  const isJuggernaut = copClass === 'juggernaut';

  const group = new THREE.Group();
  if (isJuggernaut) {
    group.scale.setScalar(1.3);
  }
  addContactShadow(group, isJuggernaut ? 0.85 : isShield ? 0.68 : 0.56, isJuggernaut ? 0.85 : isShield ? 0.68 : 0.56);

  const uniformColor = isJuggernaut
    ? 0x111827
    : isSwat
    ? 0x0f172a
    : isShield
    ? 0x1e293b
    : isSniper
    ? 0x18181b
    : 0x1d4ed8;
  const vestColor = isJuggernaut ? 0x450a0a : isSwat ? 0x334155 : isShield ? 0x0f172a : 0x1e293b;

  const uniformMat = new THREE.MeshStandardMaterial({
    color: uniformColor,
    roughness: isJuggernaut ? 0.42 : 0.62,
    metalness: isJuggernaut ? 0.68 : 0.2,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: vestColor,
    roughness: 0.38,
    metalness: isJuggernaut ? 0.72 : 0.42,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xdeb89a,
    roughness: 0.72,
  });

  const legGeo = new THREE.CapsuleGeometry(0.105, 0.42, 6, 8);
  const leftLeg = new THREE.Mesh(legGeo, vestMat);
  leftLeg.position.set(-0.14, 0.33, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, vestMat);
  rightLeg.position.set(0.14, 0.33, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(isJuggernaut ? 0.38 : isSwat || isShield ? 0.32 : 0.27, 0.24, 0.66, 12),
    uniformMat
  );
  torso.scale.set(isJuggernaut ? 1.24 : 1.12, 1, isJuggernaut ? 0.92 : 0.78);
  torso.position.set(0, 0.96, 0);
  torso.castShadow = true;
  group.add(torso);

  const armor = new THREE.Mesh(
    new THREE.CylinderGeometry(isJuggernaut ? 0.4 : 0.33, 0.29, 0.46, 12),
    vestMat
  );
  armor.scale.set(isJuggernaut ? 1.26 : 1.12, 1, isJuggernaut ? 0.96 : 0.84);
  armor.position.set(0, 1.0, 0);
  group.add(armor);

  // Head + Helmet
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 12, 10), skinMat);
  head.position.set(0, 1.5, 0);
  head.castShadow = true;
  group.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(isJuggernaut ? 0.25 : 0.225, 12, 10, 0, Math.PI * 2, 0, isJuggernaut ? Math.PI * 0.82 : Math.PI * 0.58),
    new THREE.MeshStandardMaterial({
      color: isJuggernaut ? 0x18181b : isSwat || isShield ? 0x020617 : isSniper ? 0x14532d : 0x1e3a8a,
      roughness: 0.28,
      metalness: 0.58,
    })
  );
  helmet.position.set(0, 1.52, 0);
  group.add(helmet);

  if (isJuggernaut) {
    // Crimson glowing visor slit + heavy shoulder pauldrons + ammo backpack
    const jVisor = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.06, 0.12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.25, 0.25) })
    );
    jVisor.position.set(0, 1.52, 0.21);
    group.add(jVisor);

    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.34), vestMat);
      pauldron.position.set(sx * 0.44, 1.24, 0);
      group.add(pauldron);
    }

    const ammoPack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.26), vestMat);
    ammoPack.position.set(0, 1.05, -0.32);
    group.add(ammoPack);
  } else if (isSwat) {
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.08, 12, 1, false, -0.7, 1.4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.7, 2.8) })
    );
    visor.position.set(0, 1.52, 0.02);
    group.add(visor);
  } else if (isSniper) {
    // Dual night-vision green optic goggles
    const nvgMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.4, 0.6) });
    for (const gx of [-0.075, 0.075]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.09, 8), nvgMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(gx, 1.54, 0.2);
      group.add(lens);
    }
  }

  let shieldGroup: THREE.Group | null = null;
  if (isShield) {
    shieldGroup = new THREE.Group();
    const shieldFrame = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.28, 12, 1, false, -0.65, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.8 })
    );
    shieldFrame.position.set(-0.08, 0.94, 0.14);
    shieldGroup.add(shieldFrame);

    const shieldSlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.16, 0.08),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 2.5) })
    );
    shieldSlot.position.set(-0.08, 1.32, 0.66);
    shieldGroup.add(shieldSlot);
    group.add(shieldGroup);
  }

  // Sculpted cylindrical weapon barrel (or Rotary Minigun for Juggernaut)
  const barrelLen = isJuggernaut ? 0.95 : isSniper ? 0.98 : isSwat ? 0.68 : 0.48;
  const gunGroup = new THREE.Mesh(
    new THREE.CylinderGeometry(isJuggernaut ? 0.085 : 0.032, isJuggernaut ? 0.095 : 0.038, barrelLen, 8),
    new THREE.MeshStandardMaterial({
      color: isJuggernaut ? 0x52525b : 0x3f3f46,
      roughness: 0.24,
      metalness: 0.9,
    })
  );
  gunGroup.rotation.x = Math.PI / 2;
  gunGroup.position.set(isJuggernaut ? 0.38 : 0.28, isJuggernaut ? 0.98 : 1.08, 0.38 + barrelLen * 0.3);
  group.add(gunGroup);

  let laserLine: THREE.Line | null = null;
  if (isSniper) {
    const laserPts = [new THREE.Vector3(0.28, 1.1, 0.95), new THREE.Vector3(0.28, 1.1, 46)];
    const laserGeo = new THREE.BufferGeometry().setFromPoints(laserPts);
    const laserMat = new THREE.LineBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
    });
    laserLine = new THREE.Line(laserGeo, laserMat);
    laserLine.visible = false;
    group.add(laserLine);
  }

  return { group, leftLeg, rightLeg, gunGroup, shieldGroup, laserLine };
}

export interface GetawayCarRig {
  group: THREE.Group;
  bodyShell: THREE.Group;
  frontSteerPivots: THREE.Group[];
  wheelSpinGroups: THREE.Group[];
  brakeMat: THREE.MeshBasicMaterial;
  nitroFlames: THREE.Mesh[];
}

export function buildGetawayCarMesh(kind: HeistVehicleId, bodyColorHex: number): GetawayCarRig {
  const group = new THREE.Group();
  const bodyShell = new THREE.Group();
  group.add(bodyShell);

  const isArmored = kind === 'armored';
  const length = isArmored ? 4.35 : kind === 'muscle' ? 4.1 : 3.8;
  const width = isArmored ? 2.15 : 1.9;
  const bodyH = isArmored ? 0.88 : 0.62;

  addContactShadow(group, width * 0.72, length * 0.6);
  addHeadlightGroundPools(bodyShell, length / 2, width);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColorHex,
    roughness: isArmored ? 0.38 : 0.14,
    metalness: isArmored ? 0.58 : 0.82,
    clearcoat: isArmored ? 0.35 : 1.0,
    clearcoatRoughness: 0.08,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091120,
    roughness: 0.06,
    metalness: 0.92,
    clearcoat: 1.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.42, metalness: 0.55 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.18, metalness: 0.94 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.84, metalness: 0.12 });

  const bodyGeo = createExtrudedCarBody(length, width, bodyH, isArmored);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.position.set(0, 0.34, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyShell.add(bodyMesh);

  const greenhouse = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.84, isArmored ? 0.52 : 0.38, isArmored ? length * 0.56 : length * 0.42),
    glassMat
  );
  greenhouse.position.set(0, 0.34 + bodyH + (isArmored ? 0.28 : 0.18), isArmored ? -0.22 : -0.25);
  bodyShell.add(greenhouse);

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.14, length * 0.84), trimMat);
  skirt.position.set(0, 0.36, 0);
  bodyShell.add(skirt);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 0.08, 0.24), trimMat);
  splitter.position.set(0, 0.32, length * 0.49);
  bodyShell.add(splitter);

  if (kind === 'muscle') {
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.09, 0.28), paintMat);
    spoiler.position.set(0, 0.34 + bodyH + 0.18, -length / 2 + 0.24);
    bodyShell.add(spoiler);

    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.78), trimMat);
    scoop.position.set(0, 0.34 + bodyH * 0.95, length * 0.22);
    bodyShell.add(scoop);
  } else if (kind === 'coupe') {
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.4 });
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, length * 0.34), stripeMat);
    hoodStripe.position.set(0, 0.34 + bodyH * 0.91, length * 0.28);
    bodyShell.add(hoodStripe);
  } else if (isArmored) {
    const bumper = new THREE.Mesh(
      new THREE.BoxGeometry(width * 1.05, 0.34, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.86 })
    );
    bumper.position.set(0, 0.48, length / 2 + 0.08);
    bodyShell.add(bumper);
  }

  const exhaustGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.22, 8);
  exhaustGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.11, 0.75, 8);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.4, 2.2, 3.2),
    transparent: true,
    opacity: 0.92,
  });
  const nitroFlames: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
    pipe.position.set(sx * (width * 0.24), 0.32, -length / 2 - 0.06);
    bodyShell.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(sx * (width * 0.24), 0.32, -length / 2 - 0.45);
    flame.visible = false;
    bodyShell.add(flame);
    nitroFlames.push(flame);
  }

  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.9, 1.5) });
  const brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.16, 0.12) });
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headMat);
    hl.position.set(sx * (width * 0.34), 0.34 + bodyH * 0.48, length / 2 + 0.02);
    bodyShell.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.08), brakeMat);
    tl.position.set(sx * (width * 0.32), 0.34 + bodyH * 0.56, -length / 2 - 0.02);
    bodyShell.add(tl);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.3, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.32, 0.4, 0.06);

  const zOff = length * 0.31;
  const xOff = width * 0.47;
  const frontSteerPivots: THREE.Group[] = [];
  const wheelSpinGroups: THREE.Group[] = [];

  for (const wx of [-xOff, xOff]) {
    for (const wz of [-zOff, zOff]) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wx, 0.38, wz);
      group.add(steerPivot);

      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);

      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.castShadow = true;
      spinGroup.add(wheel);

      const rim = new THREE.Mesh(rimGeo, chromeMat);
      spinGroup.add(rim);

      const spoke = new THREE.Mesh(spokeGeo, trimMat);
      spinGroup.add(spoke);

      wheelSpinGroups.push(spinGroup);
      if (wz > 0) frontSteerPivots.push(steerPivot);
    }
  }

  return { group, bodyShell, frontSteerPivots, wheelSpinGroups, brakeMat, nitroFlames };
}

export interface PoliceVehicleRig {
  group: THREE.Group;
  bodyShell: THREE.Group;
  redBeacon: THREE.Mesh;
  blueBeacon: THREE.Mesh;
  wheelSpinGroups: THREE.Group[];
}

export function buildPoliceVehicleMesh(kind: 'cruiser' | 'interceptor' | 'swat'): PoliceVehicleRig {
  const isSwat = kind === 'swat';
  const isInterceptor = kind === 'interceptor';
  const length = isSwat ? 4.6 : 4.1;
  const width = isSwat ? 2.2 : 1.92;
  const bodyH = isSwat ? 0.96 : 0.62;

  const group = new THREE.Group();
  const bodyShell = new THREE.Group();
  group.add(bodyShell);

  addContactShadow(group, width * 0.72, length * 0.6);
  addHeadlightGroundPools(bodyShell, length / 2, width, 0xdbeafe);

  const blackMat = new THREE.MeshPhysicalMaterial({
    color: isSwat ? 0x0f172a : 0x090b10,
    roughness: 0.18,
    metalness: 0.75,
    clearcoat: 0.9,
  });
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: isInterceptor ? 0x1e293b : 0xf1f5f9,
    roughness: 0.2,
    metalness: 0.42,
    clearcoat: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x070d19,
    roughness: 0.06,
    metalness: 0.92,
    clearcoat: 1.0,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.88 });

  const bodyGeo = createExtrudedCarBody(length, width, bodyH, isSwat);
  const body = new THREE.Mesh(bodyGeo, blackMat);
  body.position.set(0, 0.34, 0);
  body.castShadow = true;
  bodyShell.add(body);

  if (!isSwat) {
    const doors = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.03, bodyH * 0.76, length * 0.42),
      whiteMat
    );
    doors.position.set(0, 0.34 + bodyH * 0.45, -0.08);
    bodyShell.add(doors);
  }

  const greenhouse = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.84, isSwat ? 0.56 : 0.38, isSwat ? length * 0.64 : length * 0.44),
    glassMat
  );
  greenhouse.position.set(0, 0.34 + bodyH + (isSwat ? 0.32 : 0.18), isSwat ? -0.24 : -0.2);
  bodyShell.add(greenhouse);

  const roofY = 0.34 + bodyH + (isSwat ? 0.78 : 0.56);

  const pushBar = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.8, 0.36, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.32, metalness: 0.88 })
  );
  pushBar.position.set(0, 0.52, length / 2 + 0.09);
  bodyShell.add(pushBar);

  const redMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.2, 0.2) });
  const blueMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.2, 2.9) });
  const redBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.3), redMat);
  redBeacon.position.set(-0.34, roofY + 0.08, -0.05);
  bodyShell.add(redBeacon);

  const blueBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.3), blueMat);
  blueBeacon.position.set(0.34, roofY + 0.08, -0.05);
  bodyShell.add(blueBeacon);

  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 2.0, 2.2) });
  const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.2, 0.2) });
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headMat);
    hl.position.set(sx * (width * 0.34), 0.34 + bodyH * 0.48, length / 2 + 0.02);
    bodyShell.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.08), tailMat);
    tl.position.set(sx * (width * 0.32), 0.34 + bodyH * 0.52, -length / 2 - 0.02);
    bodyShell.add(tl);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const zOff = length * 0.31;
  const xOff = width * 0.47;
  const wheelSpinGroups: THREE.Group[] = [];
  for (const wx of [-xOff, xOff]) {
    for (const wz of [-zOff, zOff]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.38, wz);
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wg.add(wheel);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      wg.add(rim);
      group.add(wg);
      wheelSpinGroups.push(wg);
    }
  }

  return { group, bodyShell, redBeacon, blueBeacon, wheelSpinGroups };
}

export interface PoliceChopperRig {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  searchBeam: THREE.Mesh;
  groundSpot: THREE.Mesh;
}

export function buildPoliceChopperMesh(): PoliceChopperRig {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.28,
    metalness: 0.78,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x082f49,
    roughness: 0.08,
    metalness: 0.9,
    clearcoat: 1.0,
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 });

  // Sculpted streamlined fuselage
  const cabin = new THREE.Mesh(new THREE.CapsuleGeometry(0.84, 2.2, 8, 14), hullMat);
  cabin.rotation.x = Math.PI / 2;
  cabin.scale.set(0.95, 1.05, 0.85);
  group.add(cabin);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.88, 14, 12), glassMat);
  nose.scale.set(0.88, 0.74, 1.25);
  nose.position.set(0, -0.04, 1.45);
  group.add(nose);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.87, 0.87, 1.8, 14), stripeMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.scale.set(0.96, 1, 0.22);
  stripe.position.set(0, -0.18, 0);
  group.add(stripe);

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 3.8, 10), hullMat);
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, 0.16, -3.1);
  group.add(tail);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.58), hullMat);
  fin.position.set(0, 0.56, -4.8);
  fin.rotation.x = -0.25;
  group.add(fin);

  for (const sx of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.1, 8), stripeMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx * 0.78, -0.96, 0.2);
    group.add(skid);
  }

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 0.94, 0.1);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
  const bladeA = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.05, 0.24), bladeMat);
  const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 7.8), bladeMat);
  mainRotor.add(bladeA, bladeB);
  group.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.18, 0.62, -4.85);
  const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.16), bladeMat);
  tailRotor.add(tBlade);
  group.add(tailRotor);

  const coneGeo = new THREE.ConeGeometry(4.8, 28, 18, 1, true);
  coneGeo.translate(0, -14, 0);
  const searchBeam = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  searchBeam.position.set(0, -0.6, 1.2);
  group.add(searchBeam);

  const groundSpot = new THREE.Mesh(
    new THREE.CircleGeometry(5.2, 24),
    new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  groundSpot.rotation.x = -Math.PI / 2;
  groundSpot.position.y = 0.07;

  return { group, mainRotor, tailRotor, searchBeam, groundSpot };
}

export interface HeistBeaconRig {
  group: THREE.Group;
  ring: THREE.Mesh;
  progressRing: THREE.Mesh;
  crystal: THREE.Mesh;
  beam: THREE.Mesh;
}

export function buildHeistBeaconMesh(): HeistBeaconRig {
  const group = new THREE.Group();

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 3.95, 44),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 1.7, 0.2),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);

  const progressRing = new THREE.Mesh(
    new THREE.CircleGeometry(3.35, 36),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  progressRing.rotation.x = -Math.PI / 2;
  progressRing.position.y = 0.05;
  progressRing.scale.set(0.01, 0.01, 1);
  group.add(progressRing);

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.95, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.9,
      roughness: 0.14,
      metalness: 0.82,
    })
  );
  crystal.position.y = 2.4;
  group.add(crystal);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 2.3, 30, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.y = 15;
  group.add(beam);

  return { group, ring, progressRing, crystal, beam };
}

export function buildPickupMesh(
  kind: 'medkit' | 'armor' | 'weapon' | 'cash' | 'gold'
): THREE.Group {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color:
      kind === 'medkit'
        ? 0xef4444
        : kind === 'armor'
        ? 0x38bdf8
        : kind === 'weapon'
        ? 0xf59e0b
        : kind === 'gold'
        ? 0xfacc15
        : 0x10b981,
    transparent: true,
    opacity: kind === 'gold' ? 0.85 : 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.12, 22), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);

  if (kind === 'medkit') {
    const box = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.36, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
    );
    box.position.y = 0.9;
    group.add(box);
    const crossA = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.4, 0.14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 0.25, 0.25) })
    );
    crossA.position.y = 0.9;
    group.add(crossA);
    const crossB = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.4, 0.45),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 0.25, 0.25) })
    );
    crossB.position.y = 0.9;
    group.add(crossB);
  } else if (kind === 'armor') {
    const vest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.2,
        roughness: 0.2,
        metalness: 0.78,
      })
    );
    vest.position.y = 0.95;
    group.add(vest);
  } else if (kind === 'weapon') {
    const crate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 1.05, 8),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.1,
        roughness: 0.28,
        metalness: 0.7,
      })
    );
    crate.rotation.z = Math.PI / 2;
    crate.position.y = 0.92;
    group.add(crate);
  } else if (kind === 'gold') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.92,
    });
    const barPositions: Array<[number, number, number]> = [
      [-0.22, 0.68, 0.14],
      [0.22, 0.68, 0.14],
      [0, 0.68, -0.2],
      [0, 0.92, 0],
    ];
    for (const [bx, by, bz] of barPositions) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.62), goldMat);
      bar.position.set(bx, by, bz);
      group.add(bar);
    }
  } else {
    const cash = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.75, 12),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 1.1,
        roughness: 0.35,
      })
    );
    cash.rotation.z = Math.PI / 2;
    cash.position.y = 0.85;
    group.add(cash);
  }

  return group;
}

export interface FirstPersonWeaponRig {
  group: THREE.Group;
  gunPivot: THREE.Group;
  barrel: THREE.Mesh;
  body: THREE.Mesh;
  scope: THREE.Mesh;
  accentStrip: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  laserLine: THREE.Line;
}

export function buildFirstPersonWeaponRig(): FirstPersonWeaponRig {
  const group = new THREE.Group();
  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.25, -0.22, -0.44);
  group.add(gunPivot);

  const handMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.24, metalness: 0.86 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.18, metalness: 0.94 });
  const accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.5, 0.25) });

  // Sculpted gloved forearm + curved grip
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 6, 10), handMat);
  arm.rotation.x = Math.PI / 2 + 0.18;
  arm.position.set(0.04, -0.1, 0.17);
  gunPivot.add(arm);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.15, 10), handMat);
  grip.position.set(0, -0.07, 0.06);
  grip.rotation.x = -0.2;
  gunPivot.add(grip);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.088, 0.32), gunMat);
  body.position.set(0, 0.01, -0.04);
  gunPivot.add(body);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.34, 12), barrelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.025, -0.24);
  gunPivot.add(barrel);

  const scope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.022, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.24, metalness: 0.88 })
  );
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.075, -0.03);
  gunPivot.add(scope);

  const opticRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.004, 8, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.2, 1.4) })
  );
  opticRing.position.set(0, 0.075, 0.04);
  gunPivot.add(opticRing);

  const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.18), accentMat);
  accentStrip.position.set(0, 0.056, -0.12);
  gunPivot.add(accentStrip);

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.2, 0.9) })
  );
  muzzleFlash.position.set(0, 0.025, -0.44);
  muzzleFlash.visible = false;
  gunPivot.add(muzzleFlash);

  const laserPts = [new THREE.Vector3(0, 0.01, -0.36), new THREE.Vector3(0, 0.01, -38)];
  const laserLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(laserPts),
    new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.45 })
  );
  laserLine.visible = false;
  gunPivot.add(laserLine);

  return { group, gunPivot, barrel, body, scope, accentStrip, muzzleFlash, laserLine };
}

export function styleFirstPersonWeapon(rig: FirstPersonWeaponRig, weaponId: HeistWeaponId) {
  if (weaponId === 'launcher') {
    rig.barrel.scale.set(2.4, 1.8, 2.4);
    rig.body.scale.set(1.45, 1.45, 1.35);
    rig.scope.scale.set(1.2, 1.2, 1.2);
  } else if (weaponId === 'sniper') {
    rig.barrel.scale.set(0.95, 2.0, 0.95);
    rig.body.scale.set(1.0, 1.0, 1.32);
    rig.scope.scale.set(1.3, 1.8, 1.3);
  } else if (weaponId === 'shotgun') {
    rig.barrel.scale.set(1.45, 1.25, 1.45);
    rig.body.scale.set(1.18, 1.12, 1.12);
    rig.scope.scale.set(0.85, 0.85, 0.85);
  } else if (weaponId === 'rifle') {
    rig.barrel.scale.set(1.05, 1.45, 1.05);
    rig.body.scale.set(1.08, 1.08, 1.15);
    rig.scope.scale.set(1.1, 1.1, 1.1);
  } else if (weaponId === 'smg') {
    rig.barrel.scale.set(1.1, 0.82, 1.1);
    rig.body.scale.set(1.0, 0.95, 0.88);
    rig.scope.scale.set(0.95, 0.9, 0.95);
  } else {
    rig.barrel.scale.set(0.95, 0.72, 0.95);
    rig.body.scale.set(0.86, 0.86, 0.72);
    rig.scope.scale.set(0.7, 0.7, 0.7);
  }
}

export interface FirstPersonCockpitRig {
  group: THREE.Group;
  steeringWheel: THREE.Group;
}

export function buildFirstPersonCockpitRig(): FirstPersonCockpitRig {
  const group = new THREE.Group();

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.72 });

  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.36), dashMat);
  dash.position.set(0, -0.44, -0.68);
  group.add(dash);

  const gauge = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.065, 0.02),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.5, 2.2) })
  );
  gauge.position.set(0, -0.34, -0.52);
  group.add(gauge);

  for (const sx of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.08), trimMat);
    pillar.position.set(sx * 0.68, 0.02, -0.62);
    pillar.rotation.z = sx * 0.14;
    group.add(pillar);
  }

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, -0.33, -0.45);
  steeringWheel.rotation.x = -0.32;
  group.add(steeringWheel);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 8, 18), dashMat);
  steeringWheel.add(rim);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.025), trimMat);
  steeringWheel.add(spoke);

  return { group, steeringWheel };
}

export interface RoadblockRig {
  group: THREE.Group;
  stripMesh: THREE.Mesh;
}

export function buildRoadblockMesh(): RoadblockRig {
  const group = new THREE.Group();

  const barMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 0.35, 0.15) });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.65 });
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });

  for (const sx of [-2.4, 2.4]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 0.16), barMat);
    board.position.set(sx, 0.92, 0);
    group.add(board);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.18), stripeMat);
    stripe.position.set(sx, 0.92, 0);
    group.add(stripe);

    for (const lx of [-0.7, 0.7]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.96, 0.45), legMat);
      leg.position.set(sx + lx, 0.48, 0);
      group.add(leg);
    }
  }

  for (const cx of [-3.6, -1.3, 1.3, 3.6]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.68, 8), coneMat);
    cone.position.set(cx, 0.34, 0.55);
    group.add(cone);
  }

  const stripMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.25,
    emissive: 0xdc2626,
    emissiveIntensity: 0.45,
  });
  const stripMesh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.09, 0.44), stripMat);
  stripMesh.position.set(0, 0.045, 0);
  group.add(stripMesh);

  const spikeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.15,
  });
  for (let i = -8; i <= 8; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 4), spikeMat);
    spike.position.set(i * 0.26, 0.16, 0);
    group.add(spike);
  }

  return { group, stripMesh };
}

export interface ArmoredConvoyRig {
  group: THREE.Group;
  beacon: THREE.Mesh;
  wheelSpinGroups: THREE.Group[];
}

export function buildArmoredConvoyMesh(): ArmoredConvoyRig {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.68,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.24,
    metalness: 0.85,
    emissive: 0xd97706,
    emissiveIntensity: 0.4,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.82 });

  const chassis = new THREE.Mesh(createExtrudedCarBody(5.2, 2.35, 1.05, true), hullMat);
  chassis.position.y = 0.35;
  chassis.castShadow = true;
  group.add(chassis);

  const vaultBox = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.05, 3.2), hullMat);
  vaultBox.position.set(0, 1.75, -0.6);
  vaultBox.castShadow = true;
  group.add(vaultBox);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.22, 4.95), goldMat);
  stripe.position.set(0, 1.15, 0);
  group.add(stripe);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.44, 0.1), glassMat);
  windshield.position.set(0, 1.65, 2.12);
  group.add(windshield);

  const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.18, 0.28),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, 0.2) })
  );
  beacon.position.set(0, 2.26, 1.55);
  group.add(beacon);

  const wheelSpinGroups: THREE.Group[] = [];
  for (const [wx, wz] of [
    [-1.18, 1.65],
    [1.18, 1.65],
    [-1.18, -1.6],
    [1.18, -1.6],
  ]) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.45, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.34, 14), tireMat);
    tire.rotation.z = Math.PI / 2;
    wg.add(tire);
    group.add(wg);
    wheelSpinGroups.push(wg);
  }

  return { group, beacon, wheelSpinGroups };
}

export interface PayNSprayRig {
  group: THREE.Group;
  holoWrench: THREE.Mesh;
}

export function buildPayNSprayBayMesh(site: PayNSpraySite): PayNSprayRig {
  const group = new THREE.Group();
  group.position.set(site.x, 0, site.z);
  group.rotation.y = site.yaw;

  const pad = new THREE.Mesh(
    new THREE.RingGeometry(3.8, 4.4, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.25, 2.0, 1.3),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.05;
  group.add(pad);

  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.72,
  });
  const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.2, 1.35) });

  for (const sx of [-3.7, 3.7]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.2, 10), pillarMat);
    col.position.set(sx, 2.1, 0);
    group.add(col);

    const neon = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 8), neonMat);
    neon.position.set(sx, 2.1, 0.2);
    group.add(neon);
  }

  const arch = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.65, 0.9), pillarMat);
  arch.position.set(0, 4.35, 0);
  group.add(arch);

  const archNeon = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 0.98), neonMat);
  archNeon.position.set(0, 4.35, 0);
  group.add(archNeon);

  const holoWrench = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.72, 0),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.8,
    })
  );
  holoWrench.position.set(0, 5.5, 0);
  group.add(holoWrench);

  return { group, holoWrench };
}

export function buildExplosiveBarrelMesh(): THREE.Group {
  const group = new THREE.Group();
  const drumMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.38,
    metalness: 0.55,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.18, 14), drumMat);
  body.position.y = 0.59;
  body.castShadow = true;
  group.add(body);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.435, 0.435, 0.22, 14), bandMat);
  band.position.y = 0.62;
  group.add(band);

  return group;
}

export interface MetroTrainRig {
  group: THREE.Group;
  cars: THREE.Group[];
  cargoPod: THREE.Mesh;
}

export function buildElevatedMetroTrack(): THREE.Group {
  const group = new THREE.Group();
  const h = METRO_LOOP_HALF;
  const y = METRO_TRACK_Y;

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.72,
    metalness: 0.25,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.24,
    metalness: 0.9,
  });
  const neonRailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.5, 2.5) });

  // Build 4 elevated viaduct spans along x = ±h, z = ±h
  const spanLen = h * 2 + 2.6;
  const spanSpecs: Array<{ x: number; z: number; rotY: number }> = [
    { x: 0, z: -h, rotY: 0 },
    { x: 0, z: h, rotY: 0 },
    { x: -h, z: 0, rotY: Math.PI / 2 },
    { x: h, z: 0, rotY: Math.PI / 2 },
  ];
  for (const s of spanSpecs) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.68, 3.2), concreteMat);
    deck.position.set(s.x, y - 0.35, s.z);
    deck.rotation.y = s.rotY;
    group.add(deck);

    for (const rz of [-0.9, 0.9]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(spanLen - 1.5, 0.14, 0.14), railMat);
      rail.rotation.y = s.rotY;
      const offX = s.rotY === 0 ? 0 : rz;
      const offZ = s.rotY === 0 ? rz : 0;
      rail.position.set(s.x + offX, y + 0.06, s.z + offZ);
      group.add(rail);
    }

    const trim = new THREE.Mesh(new THREE.BoxGeometry(spanLen - 1.0, 0.1, 3.32), neonRailMat);
    trim.position.set(s.x, y - 0.52, s.z);
    trim.rotation.y = s.rotY;
    group.add(trim);
  }

  // Slender piers strictly inside block corners (never in drivable streets)
  const pierCoords = [-h, -17, 17, h];
  for (const px of pierCoords) {
    for (const pz of [-h, h]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, y - 0.4, 12), concreteMat);
      pier.position.set(px, (y - 0.4) * 0.5, pz);
      group.add(pier);
    }
  }
  for (const pz of [-17, 17]) {
    for (const px of [-h, h]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, y - 0.4, 12), concreteMat);
      pier.position.set(px, (y - 0.4) * 0.5, pz);
      group.add(pier);
    }
  }

  return group;
}

export function buildMetroTrainRig(): MetroTrainRig {
  const group = new THREE.Group();
  const cars: THREE.Group[] = [];

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.7,
    clearcoat: 0.85,
  });
  const stripeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.8, 2.8) });
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.8, 2.2) });
  const goldPodMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.0, 0.3) });

  let cargoPod!: THREE.Mesh;

  for (let c = 0; c < 3; c++) {
    const car = new THREE.Group();
    const body = new THREE.Mesh(createExtrudedCarBody(8.8, 2.45, 1.65, true), hullMat);
    body.position.y = 0.25;
    car.add(body);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 8.4), stripeMat);
    stripe.position.y = 1.25;
    car.add(stripe);

    const win = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.56, 7.2), winMat);
    win.position.y = 1.85;
    car.add(win);

    if (c === 1) {
      cargoPod = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.78, 4.4), goldPodMat);
      cargoPod.position.set(0, 1.05, 0);
      cargoPod.visible = false;
      car.add(cargoPod);
    }

    group.add(car);
    cars.push(car);
  }

  return { group, cars, cargoPod };
}

export interface HeistVaultPropRig {
  group: THREE.Group;
  wheel: THREE.Mesh;
  core: THREE.Mesh;
  nodes: Array<{
    group: THREE.Group;
    orb: THREE.Mesh;
    beam: THREE.Mesh;
    localX: number;
    localZ: number;
  }>;
}

export function buildVaultPropRig(kind: 'bank-heist' | 'casino-vault'): HeistVaultPropRig {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: kind === 'casino-vault' ? 0x2e1065 : 0x1e293b,
    roughness: 0.26,
    metalness: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: kind === 'casino-vault' ? 0xe879f9 : 0xfacc15,
    emissive: kind === 'casino-vault' ? 0xa21caf : 0xb45309,
    emissiveIntensity: 0.75,
    roughness: 0.22,
    metalness: 0.88,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.68, 1.85, 8), steelMat);
  plinth.position.y = 0.92;
  group.add(plinth);

  const ringTrim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.08, 8, 24), trimMat);
  ringTrim.rotation.x = Math.PI / 2;
  ringTrim.position.y = 1.82;
  group.add(ringTrim);

  const wheel = new THREE.Mesh(
    kind === 'casino-vault'
      ? new THREE.OctahedronGeometry(0.68, 0)
      : new THREE.TorusGeometry(0.55, 0.09, 8, 16),
    trimMat
  );
  wheel.position.set(0, kind === 'casino-vault' ? 2.55 : 1.15, kind === 'casino-vault' ? 0 : 1.46);
  group.add(wheel);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 10),
    new THREE.MeshBasicMaterial({
      color: kind === 'casino-vault' ? new THREE.Color(2.4, 0.4, 2.2) : new THREE.Color(2.6, 1.8, 0.3),
    })
  );
  core.position.set(0, kind === 'casino-vault' ? 2.55 : 1.15, kind === 'casino-vault' ? 0 : 1.5);
  group.add(core);

  const nodes: HeistVaultPropRig['nodes'] = [];
  const nodeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 0.35, 0.55) });
  const beamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.5, 0.25, 0.4),
    transparent: true,
    opacity: 0.78,
  });

  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const rad = kind === 'casino-vault' ? 3.2 : 2.35;
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad;

    const ng = new THREE.Group();
    ng.position.set(lx, 0, lz);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.55, 8), steelMat);
    post.position.y = 0.77;
    ng.add(post);

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), nodeMat);
    orb.position.y = 1.75;
    ng.add(orb);

    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, rad, 6), beamMat);
    beam.rotation.z = Math.PI / 2;
    beam.rotation.y = -ang;
    beam.position.set(-Math.cos(ang) * (rad * 0.5), 1.55, -Math.sin(ang) * (rad * 0.5));
    ng.add(beam);

    group.add(ng);
    nodes.push({ group: ng, orb, beam, localX: lx, localZ: lz });
  }

  return { group, wheel, core, nodes };
}

export function buildDistrictEnvironmentProps(
  scene: THREE.Scene,
  buildings: CityBuilding[],
  trees: ParkTreeSpawn[]
): THREE.Mesh {
  // 1. Harbor Ocean Water along East Coast (x > 136)
  const waterGeo = new THREE.PlaneGeometry(180, 360);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x082f49,
    roughness: 0.14,
    metalness: 0.65,
    clearcoat: 0.9,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(226, -0.35, 0);
  scene.add(waterMesh);

  // Harbor pier timber pilings & red container cranes
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.65 });
  for (const cz of [-46, 46]) {
    const crane = new THREE.Group();
    crane.position.set(131, 0, cz);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 22, 2.4), craneMat);
    tower.position.y = 11;
    crane.add(tower);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(22, 1.6, 1.8), craneMat);
    boom.position.set(7.5, 20.5, 0);
    crane.add(boom);
    scene.add(crane);
  }

  // 2. Sculpted organic multi-sphere Park Trees
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.78 });
  for (const t of trees) {
    const tg = new THREE.Group();
    tg.position.set(t.x, 0, t.z);
    tg.scale.setScalar(t.scale);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.6, 8), trunkMat);
    trunk.position.y = 1.3;
    tg.add(trunk);
    const canopyA = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 1), leafMat);
    canopyA.position.set(0, 3.5, 0);
    tg.add(canopyA);
    const canopyB = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), leafMat);
    canopyB.position.set(0.65, 2.9, 0.4);
    tg.add(canopyB);
    scene.add(tg);
  }

  // 3. Landmark Architectural Trim on Bank, Casino & Containers
  for (const b of buildings) {
    if (b.style === 'bank') {
      const goldTrim = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.5, 0.5, b.d + 0.5),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.3) })
      );
      goldTrim.position.set(b.x, 4.4, b.z);
      scene.add(goldTrim);
    } else if (b.style === 'casino') {
      const marquee = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.6, 0.55, b.d + 0.6),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.35, 1.8) })
      );
      marquee.position.set(b.x, 4.1, b.z);
      scene.add(marquee);
    } else if (b.style === 'container') {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.14, 0.2, b.d + 0.14),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.8 })
      );
      rib.position.set(b.x, b.h - 0.2, b.z);
      scene.add(rib);
    }
  }

  return waterMesh;
}

export function buildStuntRampMesh(ramp: StuntRampSpawn): THREE.Group {
  const group = new THREE.Group();
  group.position.set(ramp.x, 0, ramp.z);
  group.rotation.y = ramp.yaw;

  const shape = new THREE.Shape();
  const halfL = ramp.length * 0.5;
  shape.moveTo(-halfL, 0);
  shape.lineTo(halfL, 0);
  shape.lineTo(halfL, ramp.height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: ramp.width,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -ramp.width * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.52,
    metalness: 0.55,
  });
  const mesh = new THREE.Mesh(geo, deckMat);
  mesh.receiveShadow = true;
  group.add(mesh);

  const railMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.0, 2.8) });
  const slopeLen = Math.hypot(ramp.length, ramp.height);
  const slopeAngle = Math.atan2(ramp.height, ramp.length);
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, slopeLen), railMat);
    rail.position.set(sx * (ramp.width * 0.48), ramp.height * 0.5 + 0.06, 0);
    rail.rotation.x = -slopeAngle;
    group.add(rail);
  }

  const chevronMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, 0.2) });
  for (const f of [0.22, 0.55, 0.85]) {
    const zPos = -halfL + ramp.length * f;
    const yPos = ramp.height * f + 0.04;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(ramp.width * 0.55, 0.05, 0.35), chevronMat);
    bar.position.set(0, yPos, zPos);
    bar.rotation.x = -slopeAngle;
    group.add(bar);
  }

  return group;
}

export interface EscapeBoatRig {
  group: THREE.Group;
  boatHull: THREE.Group;
  dockRing: THREE.Mesh;
  beaconBeam: THREE.Mesh;
}

export function buildEscapeBoatRig(site: EscapeBoatSite): EscapeBoatRig {
  const group = new THREE.Group();

  const dockMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.82 });
  const dockDeck = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.36, 7.6), dockMat);
  dockDeck.position.set(site.dockX, 0.18, site.dockZ);
  group.add(dockDeck);

  const dockRing = new THREE.Mesh(
    new THREE.RingGeometry(3.1, 3.65, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.2, 2.3, 1.3),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  dockRing.rotation.x = -Math.PI / 2;
  dockRing.position.set(site.dockX - 0.6, 0.38, site.dockZ);
  group.add(dockRing);

  const beaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 1.65, 22, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beaconBeam.position.set(site.dockX - 0.6, 11, site.dockZ);
  beaconBeam.visible = false;
  group.add(beaconBeam);

  const boatHull = new THREE.Group();
  boatHull.position.set(site.boatX, -0.05, site.boatZ);
  boatHull.rotation.y = site.yaw;

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.18,
    metalness: 0.62,
    clearcoat: 0.9,
  });
  const trimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 2.2, 1.4) });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c4a6e,
    roughness: 0.08,
    metalness: 0.9,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 7.2), hullMat);
  base.position.y = 0.45;
  boatHull.add(base);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.42, 2.4, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.scale.set(1.25, 0.75, 1);
  bow.position.set(0, 0.5, 4.5);
  boatHull.add(bow);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.75, 2.4), glassMat);
  cabin.position.set(0, 1.15, 0.4);
  boatHull.add(cabin);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.14, 6.8), trimMat);
  stripe.position.set(0, 0.85, 0);
  boatHull.add(stripe);

  for (const sx of [-0.55, 0.55]) {
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.5), hullMat);
    motor.position.set(sx, 0.55, -3.7);
    boatHull.add(motor);
  }

  group.add(boatHull);
  return { group, boatHull, dockRing, beaconBeam };
}

export interface BlackMarketVanRig {
  group: THREE.Group;
  holoCrate: THREE.Mesh;
  ring: THREE.Mesh;
}

export function buildBlackMarketVanMesh(site: BlackMarketVanSite): BlackMarketVanRig {
  const group = new THREE.Group();
  group.position.set(site.x, 0, site.z);
  group.rotation.y = site.yaw;

  const vanMat = new THREE.MeshPhysicalMaterial({
    color: 0x090d16,
    roughness: 0.28,
    metalness: 0.72,
    clearcoat: 0.6,
  });
  const cyanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 2.1, 2.8) });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.65 });

  const body = new THREE.Mesh(createExtrudedCarBody(4.7, 2.18, 1.15, true), vanMat);
  body.position.y = 0.36;
  group.add(body);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 3.2), vanMat);
  awning.position.set(1.6, 2.05, -0.2);
  awning.rotation.z = -0.22;
  group.add(awning);

  const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 3.3), cyanMat);
  neonStrip.position.set(2.22, 1.92, -0.2);
  group.add(neonStrip);

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 1.5), crateMat);
  crate.position.set(1.45, 0.29, -0.2);
  group.add(crate);

  const holoCrate = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.3, 2.9), wireframe: true })
  );
  holoCrate.position.set(0, 3.1, 0);
  group.add(holoCrate);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 4.9, 32),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);

  return { group, holoCrate, ring };
}

export function buildTrafficCarMesh(colorHex: number, isTaxi: boolean): GetawayCarRig {
  const rig = buildGetawayCarMesh('coupe', isTaxi ? 0xfacc15 : colorHex);
  if (isTaxi) {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.22, 0.34),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.1, 0.45) })
    );
    sign.position.set(0, 1.56, -0.15);
    rig.bodyShell.add(sign);
  }
  return rig;
}

export function buildSmokeCloudMesh(): THREE.Group {
  const group = new THREE.Group();
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.95,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const puffs: Array<[number, number, number, number]> = [
    [0, 1.3, 0, 2.6],
    [2.1, 1.1, 1.4, 2.1],
    [-2.0, 1.2, 1.2, 2.2],
    [1.4, 1.0, -2.0, 2.0],
    [-1.8, 1.3, -1.6, 2.1],
    [0.2, 2.5, 0.3, 1.8],
  ];
  for (const [px, py, pz, r] of puffs) {
    const sph = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), smokeMat);
    sph.position.set(px, py, pz);
    group.add(sph);
  }
  return group;
}

export function buildEmpRingMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.09, 8, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.35, 2.4, 3.4),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = 0.35;
  return mesh;
}

export function buildC4SatchelMesh(): THREE.Group {
  const group = new THREE.Group();
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.22, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 })
  );
  pack.position.y = 0.12;
  group.add(pack);
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.35, 0.2) })
  );
  led.position.set(0, 0.24, 0);
  group.add(led);
  return group;
}
