import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  getDriftTrackById,
  projectOntoTrack,
  sampleClosedTrackSpline,
} from '../data/driftTracks';
import {
  DRIFT_LIVERIES,
  type DriftCameraMode,
  type DriftGhostSample,
  type DriftHudSnapshot,
  type DriftInputState,
  type DriftLiveryId,
  type DriftLiverySpec,
  type DriftPhase,
  type DriftTrackId,
} from '../types/drift';
import { driftAudio } from '../utils/driftAudio';

interface DriftViewportProps {
  trackId: DriftTrackId;
  liveryId: DriftLiveryId;
  phase: DriftPhase;
  cameraMode: DriftCameraMode;
  runNonce: number;
  soundEnabled: boolean;
  bestGhost: DriftGhostSample[];
  bestLapMs: number;
  inputRef: React.MutableRefObject<DriftInputState>;
  onHudUpdate: (hud: DriftHudSnapshot) => void;
  onRaceFinished: (result: {
    totalRaceMs: number;
    bestLapMs: number;
    driftScore: number;
    ghostSamples: DriftGhostSample[];
  }) => void;
}

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _dummy = new THREE.Object3D();

function createRoadAsphaltTexture(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1E242B';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate noise
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 26 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer painted edge lines
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(14, 0, 8, 512);
  ctx.fillRect(490, 0, 8, 512);

  // Subtle inner racing groove + dashed centerline
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.fillRect(120, 0, 90, 512);
  ctx.fillRect(302, 0, 90, 512);

  ctx.fillStyle = accentHex;
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(252, y, 8, 34);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 36);
  return tex;
}

function createCurbTexture(): THREE.CanvasTexture {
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
  tex.repeat.set(1, 55);
  return tex;
}

function createSkyTexture(topHex: string, horizonHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, topHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface DriftCarRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Mesh[];
  frontSteerPivots: THREE.Group[];
  brakeMat: THREE.MeshStandardMaterial;
  flames: THREE.Mesh[];
}

function buildDriftCarRig(livery: DriftLiverySpec, isGhost = false): DriftCarRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const paintMat = isGhost
    ? new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.36,
        roughness: 0.25,
        metalness: 0.4,
      })
    : new THREE.MeshPhysicalMaterial({
        color: livery.bodyHex,
        metalness: 0.68,
        roughness: 0.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      });

  const trimMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: livery.trimHex,
        metalness: 0.55,
        roughness: 0.55,
      });

  const accentMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: livery.accentHex,
        metalness: 0.4,
        roughness: 0.3,
      });

  const glassMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.85,
        roughness: 0.1,
      });

  const tireMat = isGhost
    ? paintMat
    : new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.1 });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.5,
    roughness: 0.3,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: isGhost ? 0.4 : 1.6,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });

  // 1. Primary Chassis Hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.56, 4.65), paintMat);
  hull.position.set(0, 0.56, 0);
  hull.castShadow = !isGhost;
  hull.receiveShadow = !isGhost;
  bodyPivot.add(hull);

  // 2. Front Splitter Lip
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.12, 0.55), trimMat);
  splitter.position.set(0, 0.28, 2.22);
  bodyPivot.add(splitter);

  // 3. Racing Stripe Accent
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 4.45), accentMat);
  stripe.position.set(0, 0.85, 0);
  bodyPivot.add(stripe);

  // 4. Aerodynamic Cabin / Glasshouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.48, 2.05), glassMat);
  cabin.position.set(0, 1.02, -0.15);
  cabin.castShadow = !isGhost;
  bodyPivot.add(cabin);

  // 5. Roof Shell
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.4), paintMat);
  roof.position.set(0, 1.28, -0.22);
  bodyPivot.add(roof);

  // 6 & 7. Rear Carbon GT Wing + Uprights
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.08, 0.44), trimMat);
  wing.position.set(0, 1.28, -2.18);
  bodyPivot.add(wing);

  for (const sx of [-0.65, 0.65]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.24), trimMat);
    strut.position.set(sx, 1.04, -2.14);
    bodyPivot.add(strut);
  }

  // 8. Side Skirts
  for (const sx of [-1.06, 1.06]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 2.7), trimMat);
    skirt.position.set(sx, 0.28, 0);
    bodyPivot.add(skirt);
  }

  // 9. Headlights & Taillights
  for (const sx of [-0.74, 0.74]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.1), headMat);
    hl.position.set(sx, 0.62, 2.33);
    bodyPivot.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.1), brakeMat);
    tl.position.set(sx, 0.66, -2.33);
    bodyPivot.add(tl);
  }

  // 10. Nitro Exhaust Flame Cones
  const flames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });
  for (const sx of [-0.52, 0.52]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.9, 8), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(sx, 0.36, -2.75);
    flame.visible = false;
    bodyPivot.add(flame);
    flames.push(flame);
  }

  // 4 Grounded Wheels + Front Steering Pivots
  const wheels: THREE.Mesh[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);

  const wheelCoords: [number, number, boolean][] = [
    [-1.02, 1.42, true],
    [1.02, 1.42, true],
    [-1.02, -1.42, false],
    [1.02, -1.42, false],
  ];

  for (const [wx, wz, isFront] of wheelCoords) {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, 0.38, wz);
    const wMesh = new THREE.Mesh(wheelGeo, tireMat);
    wMesh.castShadow = !isGhost;
    wPivot.add(wMesh);
    wheels.push(wMesh);
    if (isFront) frontSteerPivots.push(wPivot);
    root.add(wPivot);
  }

  return { root, bodyPivot, wheels, frontSteerPivots, brakeMat, flames };
}

export const DriftViewport: React.FC<DriftViewportProps> = ({
  trackId,
  liveryId,
  phase,
  cameraMode,
  runNonce,
  soundEnabled,
  bestGhost,
  bestLapMs,
  inputRef,
  onHudUpdate,
  onRaceFinished,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const bestGhostRef = useRef(bestGhost);
  bestGhostRef.current = bestGhost;
  const bestLapMsRef = useRef(bestLapMs);
  bestLapMsRef.current = bestLapMs;
  const onHudRef = useRef(onHudUpdate);
  onHudRef.current = onHudUpdate;
  const onFinishRef = useRef(onRaceFinished);
  onFinishRef.current = onRaceFinished;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const track = getDriftTrackById(trackId);
    const livery = DRIFT_LIVERIES.find((l) => l.id === liveryId) ?? DRIFT_LIVERIES[0];
    const sampled = sampleClosedTrackSpline(track, 280);
    const pts = sampled.points;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 480);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(track.fogColor, 0.0024);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || 800) / (container.clientHeight || 480),
      0.2,
      1400
    );

    // Sky Dome
    const skyTex = createSkyTexture(track.skyTop, track.skyHorizon);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(650, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    // Warm Key + Cool Fill Lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(120, 160, -80);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -220;
    sun.shadow.camera.right = 220;
    sun.shadow.camera.top = 220;
    sun.shadow.camera.bottom = -220;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    // Vast Ground Plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({
        color: track.groundColor,
        roughness: 0.92,
        metalness: 0.05,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    scene.add(ground);

    // Closed-Loop Road Ribbon + Rumble Curbs Geometry
    const N = pts.length;
    const hw = track.roadHalfWidth;
    const roadPositions: number[] = [];
    const roadNormals: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const curbPositions: number[] = [];
    const curbNormals: number[] = [];
    const curbUvs: number[] = [];
    const curbIndices: number[] = [];

    for (let i = 0; i <= N; i++) {
      const p = pts[i % N];
      const vCoord = i / N;

      // Road Left & Right vertices (slightly above ground at Y=0.02 to prevent Z-fighting)
      roadPositions.push(p.x - p.nx * hw, 0.02, p.z - p.nz * hw);
      roadPositions.push(p.x + p.nx * hw, 0.02, p.z + p.nz * hw);
      roadNormals.push(0, 1, 0, 0, 1, 0);
      roadUvs.push(0, vCoord, 1, vCoord);

      // Left & Right rumble curbs
      curbPositions.push(p.x - p.nx * (hw + 1.4), 0.04, p.z - p.nz * (hw + 1.4));
      curbPositions.push(p.x - p.nx * hw, 0.04, p.z - p.nz * hw);
      curbPositions.push(p.x + p.nx * hw, 0.04, p.z + p.nz * hw);
      curbPositions.push(p.x + p.nx * (hw + 1.4), 0.04, p.z + p.nz * (hw + 1.4));
      curbNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      curbUvs.push(0, vCoord, 1, vCoord, 0, vCoord, 1, vCoord);

      if (i < N) {
        const b = i * 2;
        roadIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);

        const c = i * 4;
        curbIndices.push(c, c + 1, c + 4, c + 1, c + 5, c + 4);
        curbIndices.push(c + 2, c + 3, c + 6, c + 3, c + 7, c + 6);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);

    const roadTex = createRoadAsphaltTexture(track.accentHex);
    roadTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const roadMesh = new THREE.Mesh(
      roadGeo,
      new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
    curbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(curbNormals, 3));
    curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
    curbGeo.setIndex(curbIndices);

    const curbTex = createCurbTexture();
    const curbMesh = new THREE.Mesh(
      curbGeo,
      new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.65 })
    );
    scene.add(curbMesh);

    // Instanced Guardrail Posts & Neon Apex Light Pylons along Perimeter
    const postCount = Math.floor(N / 4) * 2;
    const postGeo = new THREE.BoxGeometry(0.45, 1.35, 0.45);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.4 });
    const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
    let pIdx = 0;
    for (let i = 0; i < N && pIdx + 1 < postCount; i += 4) {
      const p = pts[i];
      const yaw = Math.atan2(p.tx, p.tz);
      for (const side of [-1, 1]) {
        _dummy.position.set(p.x + p.nx * side * (hw + 2.2), 0.65, p.z + p.nz * side * (hw + 2.2));
        _dummy.rotation.set(0, yaw, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        postInst.setMatrixAt(pIdx++, _dummy.matrix);
      }
    }
    postInst.computeBoundingSphere();
    scene.add(postInst);

    // Light Pylons (Instanced)
    const pylonCount = Math.floor(N / 12);
    const pylonInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.24, 6.2, 8),
      new THREE.MeshStandardMaterial({
        color: track.accentHex,
        emissive: track.accentHex,
        emissiveIntensity: 0.75,
        roughness: 0.3,
      }),
      pylonCount
    );
    let pyIdx = 0;
    for (let i = 0; i < N && pyIdx < pylonCount; i += 12) {
      const p = pts[i];
      _dummy.position.set(p.x - p.nx * (hw + 3.6), 3.1, p.z - p.nz * (hw + 3.6));
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      pylonInst.setMatrixAt(pyIdx++, _dummy.matrix);
    }
    pylonInst.computeBoundingSphere();
    scene.add(pylonInst);

    // Start / Finish Overhead Gantry Arch at pts[0]
    const p0 = pts[0];
    const startYaw = Math.atan2(p0.tx, p0.tz);
    const gantry = new THREE.Group();
    gantry.position.set(p0.x, 0, p0.z);
    gantry.rotation.y = startYaw;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.35 });
    for (const sx of [-hw - 1.5, hw + 1.5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7.5, 0.9), pillarMat);
      leg.position.set(sx, 3.75, 0);
      gantry.add(leg);
    }
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(hw * 2 + 3.8, 1.35, 1.1),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.45,
      })
    );
    header.position.set(0, 7.2, 0);
    gantry.add(header);
    scene.add(gantry);

    // Nitro Boost Pads on Track
    const boostPadPoints = track.boostPads.map((tNorm) => {
      const idx = Math.floor(tNorm * N) % N;
      const bp = pts[idx];
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 0.06, 6.2),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 1.35,
          roughness: 0.2,
        })
      );
      pad.position.set(bp.x, 0.05, bp.z);
      pad.rotation.y = Math.atan2(bp.tx, bp.tz);
      scene.add(pad);
      return { x: bp.x, z: bp.z };
    });

    // Player & Ghost Sports Coupes
    const playerCar = buildDriftCarRig(livery, false);
    scene.add(playerCar.root);

    const ghostCar = buildDriftCarRig(livery, true);
    ghostCar.root.visible = bestGhostRef.current.length > 1;
    scene.add(ghostCar.root);

    // Post-processing Composer (disabled on software WebGL)
    let composer: EffectComposer | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(container.clientWidth || 800, container.clientHeight || 480),
        0.35,
        0.55,
        0.85
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Physics State
    const sim = {
      x: p0.x - p0.tx * 5,
      z: p0.z - p0.tz * 5,
      vx: 0,
      vz: 0,
      yaw: startYaw,
      steerAngle: 0,
      wheelRoll: 0,
      bodyRoll: 0,
      bodyPitch: 0,
      nitro: 100,
      padBoostTimer: 0,
      isDrifting: false,
      activeDriftPts: 0,
      driftDuration: 0,
      driftMultiplier: 1,
      bankedDriftScore: 0,
      lap: 1,
      furthestCheckpoint: 0,
      lastIdx: 0,
      raceStartTime: 0,
      countdownRemaining: phaseRef.current === 'running' ? 2.4 : 0,
      currentLapMs: 0,
      bestLapSessionMs: bestLapMsRef.current,
      totalRaceMs: 0,
      finished: false,
      ghostSamples: [] as DriftGhostSample[],
      lastGhostSampleMs: -999,
      hudEmitAccum: 0,
    };

    playerCar.root.position.set(sim.x, 0, sim.z);
    playerCar.root.rotation.y = sim.yaw;
    camera.position.set(
      sim.x - Math.sin(sim.yaw) * 11,
      4.5,
      sim.z - Math.cos(sim.yaw) * 11
    );
    camera.lookAt(sim.x, 1.1, sim.z);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    const handleResize = () => {
      if (disposed || !container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.002, (now - lastTime) / 1000));
      lastTime = now;

      const curPhase = phaseRef.current;

      if (curPhase === 'ready') {
        // Showcase orbit around coupe on start grid
        const orbitAngle = now * 0.00035;
        _camDesired.set(
          sim.x + Math.sin(orbitAngle) * 9.5,
          3.4,
          sim.z + Math.cos(orbitAngle) * 9.5
        );
        camera.position.lerp(_camDesired, 1 - Math.exp(-4 * dt));
        camera.lookAt(sim.x, 0.9, sim.z);
        driftAudio.updateTelemetry(soundRef.current, false, 0, 0);
      } else if (curPhase === 'running' && !sim.finished) {
        if (sim.countdownRemaining > 0) {
          sim.countdownRemaining = Math.max(0, sim.countdownRemaining - dt);
        }

        const inp = inputRef.current;
        const raceLive = sim.countdownRemaining <= 0;

        const fx = Math.sin(sim.yaw);
        const fz = Math.cos(sim.yaw);
        const rx = fz;
        const rz = -fx;

        const fwdSpeed = sim.vx * fx + sim.vz * fz;
        const latSpeed = sim.vx * rx + sim.vz * rz;
        const totalSpeed = Math.hypot(sim.vx, sim.vz);

        const steerInput = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
        const targetSteer = steerInput * (inp.handbrake ? 0.56 : 0.44);
        sim.steerAngle = THREE.MathUtils.damp(sim.steerAngle, targetSteer, 11, dt);

        const usingNitro = raceLive && inp.nitro && sim.nitro > 2 && totalSpeed > 4;
        if (usingNitro) {
          sim.nitro = Math.max(0, sim.nitro - 28 * dt);
        } else {
          sim.nitro = Math.min(100, sim.nitro + (sim.isDrifting ? 18 : 6) * dt);
        }

        if (sim.padBoostTimer > 0) {
          sim.padBoostTimer = Math.max(0, sim.padBoostTimer - dt);
        }

        const boostMult = usingNitro || sim.padBoostTimer > 0 ? 1.38 : 1.0;

        if (raceLive) {
          if (inp.throttle) {
            const accel = 44 * boostMult;
            sim.vx += fx * accel * dt;
            sim.vz += fz * accel * dt;
          }
          if (inp.brake) {
            if (fwdSpeed > 2.5) {
              sim.vx -= fx * 48 * dt;
              sim.vz -= fz * 48 * dt;
            } else {
              sim.vx -= fx * 22 * dt;
              sim.vz -= fz * 22 * dt;
            }
          }

          // Steering rotation proportional to speed
          const speedFactor = Math.min(1, totalSpeed / 12);
          const sign = fwdSpeed >= -0.5 ? 1 : -1;
          const turnRate = (inp.handbrake ? 2.85 : 2.15) * steerInput * speedFactor * sign;
          sim.yaw += turnRate * dt;

          // Lateral tire grip (looser when handbrake or drifting!)
          const newFx = Math.sin(sim.yaw);
          const newFz = Math.cos(sim.yaw);
          const newRx = newFz;
          const newRz = -newFx;

          const fComp = sim.vx * newFx + sim.vz * newFz;
          const lComp = sim.vx * newRx + sim.vz * newRz;
          const latGrip = inp.handbrake ? 2.4 : Math.abs(lComp) > 7 ? 3.8 : 7.5;
          const dampedLat = lComp * Math.exp(-latGrip * dt);

          const maxSpd = 66 * boostMult;
          const clampedFwd = Math.max(-22, Math.min(maxSpd, fComp));
          sim.vx = newFx * clampedFwd + newRx * dampedLat;
          sim.vz = newFz * clampedFwd + newRz * dampedLat;

          // Rolling drag
          const drag = Math.exp(-0.42 * dt);
          sim.vx *= drag;
          sim.vz *= drag;
        }

        sim.x += sim.vx * dt;
        sim.z += sim.vz * dt;

        // Track Boundary & Boost Pad Checks
        const proj = projectOntoTrack(pts, sim.x, sim.z);
        const offTrack = proj.dist > hw + 0.6;
        if (proj.dist > hw + 2.1) {
          // Elastic push back inside barrier
          const dx = sim.x - proj.point.x;
          const dz = sim.z - proj.point.z;
          const len = Math.hypot(dx, dz) || 1;
          const nx = dx / len;
          const nz = dz / len;
          sim.x = proj.point.x + nx * (hw + 2.0);
          sim.z = proj.point.z + nz * (hw + 2.0);
          const vn = sim.vx * nx + sim.vz * nz;
          if (vn > 0) {
            sim.vx -= 1.35 * vn * nx;
            sim.vz -= 1.35 * vn * nz;
            sim.vx *= 0.72;
            sim.vz *= 0.72;
            if (vn > 10) {
              driftAudio.playCrash(soundRef.current);
              sim.activeDriftPts = 0;
              sim.driftDuration = 0;
              sim.driftMultiplier = 1;
            }
          }
        }

        // Check nitro boost pads
        for (const pad of boostPadPoints) {
          if (Math.hypot(sim.x - pad.x, sim.z - pad.z) < 4.5 && sim.padBoostTimer <= 0.1) {
            sim.padBoostTimer = 1.1;
            sim.nitro = Math.min(100, sim.nitro + 18);
            driftAudio.playBoost(soundRef.current);
          }
        }

        // Drift Combo Scoring
        const slipRatio = totalSpeed > 14 ? Math.abs(latSpeed) / totalSpeed : 0;
        if (raceLive && slipRatio > 0.24 && !offTrack) {
          sim.isDrifting = true;
          sim.driftDuration += dt;
          sim.driftMultiplier = Math.min(5, 1 + Math.floor(sim.driftDuration / 1.4));
          sim.activeDriftPts += Math.round(totalSpeed * slipRatio * 42 * dt);
        } else {
          if (sim.activeDriftPts > 0) {
            sim.bankedDriftScore += sim.activeDriftPts * sim.driftMultiplier;
          }
          sim.isDrifting = false;
          sim.activeDriftPts = 0;
          sim.driftDuration = 0;
          sim.driftMultiplier = 1;
        }

        // Lap & Checkpoint Progress
        if (raceLive) {
          sim.currentLapMs += dt * 1000;
          sim.totalRaceMs += dt * 1000;

          const curT = proj.closestIndex / N;
          if (curT > 0.2 && curT < 0.4 && sim.furthestCheckpoint === 0) sim.furthestCheckpoint = 1;
          if (curT > 0.5 && curT < 0.7 && sim.furthestCheckpoint === 1) sim.furthestCheckpoint = 2;
          if (curT > 0.75 && curT < 0.95 && sim.furthestCheckpoint === 2) sim.furthestCheckpoint = 3;

          if (sim.furthestCheckpoint === 3 && sim.lastIdx > N * 0.85 && proj.closestIndex < N * 0.15) {
            // Completed Lap!
            if (sim.bestLapSessionMs === 0 || sim.currentLapMs < sim.bestLapSessionMs) {
              sim.bestLapSessionMs = sim.currentLapMs;
            }
            if (sim.lap >= track.laps) {
              sim.finished = true;
              const finalDrift = sim.bankedDriftScore + sim.activeDriftPts * sim.driftMultiplier;
              sim.bankedDriftScore = finalDrift;
              sim.activeDriftPts = 0;
              driftAudio.playLap(soundRef.current, true);
              driftAudio.stopLoops();
              onFinishRef.current({
                totalRaceMs: Math.round(sim.totalRaceMs),
                bestLapMs: Math.round(sim.bestLapSessionMs || sim.currentLapMs),
                driftScore: finalDrift,
                ghostSamples: sim.ghostSamples,
              });
            } else {
              sim.lap += 1;
              sim.currentLapMs = 0;
              sim.furthestCheckpoint = 0;
              driftAudio.playLap(soundRef.current, false);
            }
          }
          sim.lastIdx = proj.closestIndex;

          // Record ghost sample every 150ms
          if (sim.totalRaceMs - sim.lastGhostSampleMs >= 150 && sim.ghostSamples.length < 600) {
            sim.lastGhostSampleMs = sim.totalRaceMs;
            sim.ghostSamples.push({
              timeMs: Math.round(sim.totalRaceMs),
              x: Number(sim.x.toFixed(2)),
              z: Number(sim.z.toFixed(2)),
              yaw: Number(sim.yaw.toFixed(3)),
            });
          }
        }

        // Visual Car Articulation (Roll, Pitch, Wheels, Flames)
        playerCar.root.position.set(sim.x, 0, sim.z);
        playerCar.root.rotation.y = sim.yaw;
        sim.bodyRoll = THREE.MathUtils.damp(sim.bodyRoll, -latSpeed * 0.0085, 9, dt);
        sim.bodyPitch = THREE.MathUtils.damp(
          sim.bodyPitch,
          inp.brake ? 0.045 : inp.throttle ? -0.028 : 0,
          9,
          dt
        );
        playerCar.bodyPivot.rotation.z = sim.bodyRoll;
        playerCar.bodyPivot.rotation.x = sim.bodyPitch;

        for (const p of playerCar.frontSteerPivots) p.rotation.y = sim.steerAngle;
        sim.wheelRoll += fwdSpeed * dt * 2.5;
        for (const w of playerCar.wheels) w.rotation.x = sim.wheelRoll;

        playerCar.brakeMat.emissiveIntensity = inp.brake ? 2.6 : 0.45;
        const showFlame = usingNitro || sim.padBoostTimer > 0;
        for (const fl of playerCar.flames) {
          fl.visible = showFlame;
          if (showFlame) fl.scale.y = 0.85 + Math.random() * 0.45;
        }

        // Update Ghost Replay Car
        let gx: number | null = null;
        let gz: number | null = null;
        const gSamples = bestGhostRef.current;
        if (gSamples.length > 1 && raceLive) {
          const idx = gSamples.findIndex((s) => s.timeMs >= sim.totalRaceMs);
          if (idx > 0) {
            const a = gSamples[idx - 1];
            const b = gSamples[idx];
            const span = Math.max(1, b.timeMs - a.timeMs);
            const alpha = Math.max(0, Math.min(1, (sim.totalRaceMs - a.timeMs) / span));
            gx = a.x + (b.x - a.x) * alpha;
            gz = a.z + (b.z - a.z) * alpha;
            const gyaw = a.yaw + (b.yaw - a.yaw) * alpha;
            ghostCar.root.visible = true;
            ghostCar.root.position.set(gx, 0, gz);
            ghostCar.root.rotation.y = gyaw;
          } else if (idx === -1) {
            const last = gSamples[gSamples.length - 1];
            gx = last.x;
            gz = last.z;
            ghostCar.root.position.set(last.x, 0, last.z);
            ghostCar.root.rotation.y = last.yaw;
          }
        }

        // Smooth Exponential Camera Tracking
        const camMode = cameraModeRef.current;
        if (camMode === 'hood') {
          _camDesired.set(sim.x + fx * 0.65, 1.55, sim.z + fz * 0.65);
          _lookTarget.set(sim.x + fx * 26, 1.15, sim.z + fz * 26);
          camera.position.lerp(_camDesired, 1 - Math.exp(-22 * dt));
          camera.lookAt(_lookTarget);
        } else if (camMode === 'drift') {
          const velAngle = totalSpeed > 6 ? Math.atan2(sim.vx, sim.vz) : sim.yaw;
          const blendedYaw = sim.yaw * 0.45 + velAngle * 0.55;
          _camDesired.set(
            sim.x - Math.sin(blendedYaw) * 10.5,
            4.2,
            sim.z - Math.cos(blendedYaw) * 10.5
          );
          _lookTarget.set(sim.x + Math.sin(blendedYaw) * 9, 1.2, sim.z + Math.cos(blendedYaw) * 9);
          camera.position.lerp(_camDesired, 1 - Math.exp(-8 * dt));
          camera.lookAt(_lookTarget);
        } else {
          _camDesired.set(sim.x - fx * 9.5, 3.85, sim.z - fz * 9.5);
          _lookTarget.set(sim.x + fx * 12, 1.15, sim.z + fz * 12);
          camera.position.lerp(_camDesired, 1 - Math.exp(-10 * dt));
          camera.lookAt(_lookTarget);
        }

        // Audio & Throttled React HUD Sync
        const speedKmh = Math.round(totalSpeed * 3.15);
        const gear = Math.min(6, Math.max(1, Math.ceil((speedKmh + 5) / 38)));
        const rpmRatio = Math.min(1, ((speedKmh % 38) / 38) * 0.72 + (inp.throttle ? 0.28 : 0.08));
        driftAudio.updateTelemetry(soundRef.current, raceLive, rpmRatio, sim.isDrifting ? 1 : 0);

        sim.hudEmitAccum += dt;
        if (sim.hudEmitAccum >= 0.05) {
          sim.hudEmitAccum = 0;
          onHudRef.current({
            speedKmh,
            rpmRatio,
            gear,
            nitroPct: Math.round(sim.nitro),
            isDrifting: sim.isDrifting,
            activeDriftPts: sim.activeDriftPts,
            driftMultiplier: sim.driftMultiplier,
            bankedDriftScore: sim.bankedDriftScore,
            lap: sim.lap,
            totalLaps: track.laps,
            lapProgress: proj.closestIndex / N,
            currentLapMs: Math.round(sim.currentLapMs),
            bestLapMs: Math.round(sim.bestLapSessionMs),
            totalRaceMs: Math.round(sim.totalRaceMs),
            countdownSec: Math.ceil(sim.countdownRemaining),
            playerX: sim.x,
            playerZ: sim.z,
            ghostX: gx,
            ghostZ: gz,
            offTrack,
          });
        }
      } else {
        driftAudio.updateTelemetry(soundRef.current, false, 0, 0);
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      driftAudio.stopLoops();
      composer?.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      roadTex.dispose();
      curbTex.dispose();
      skyTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [liveryId, runNonce, trackId]);

  return <div ref={mountRef} className="w-full h-full" />;
};
