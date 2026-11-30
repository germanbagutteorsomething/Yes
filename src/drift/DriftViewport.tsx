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
  type DriftPhase,
  type DriftRacerBlip,
  type DriftTrackId,
} from '../types/drift';
import { driftAudio } from '../utils/driftAudio';
import {
  buildDriftCarRig,
  buildDriftEnvironment,
  createCurbTexture,
  createRoadAsphaltTexture,
  createSkyTexture,
  createTerrainTexture,
  type DriftCarRig,
} from './driftModels';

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
    position: number;
    totalCars: number;
    ghostSamples: DriftGhostSample[];
  }) => void;
}

interface RivalState {
  rig: DriftCarRig;
  color: string;
  t: number;
  lap: number;
  baseSpeed: number;
  laneOffset: number;
  bumpOffset: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  wheelRoll: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
}

const _camDesired = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _dummy = new THREE.Object3D();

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
    const sampled = sampleClosedTrackSpline(track, 300);
    const pts = sampled.points;
    const totalLength = sampled.totalLength || 900;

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
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 480);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(track.fogColor, 0.0021);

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
      new THREE.SphereGeometry(680, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    // Warm Key + Cool Fill Lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
    sun.position.set(130, 175, -90);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -220;
    sun.shadow.camera.right = 220;
    sun.shadow.camera.top = 220;
    sun.shadow.camera.bottom = -220;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    // Textured Terrain Ground Plane
    const terrainTex = createTerrainTexture(track, maxAniso);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({
        map: terrainTex,
        roughness: 0.94,
        metalness: 0.04,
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

      roadPositions.push(p.x - p.nx * hw, 0.02, p.z - p.nz * hw);
      roadPositions.push(p.x + p.nx * hw, 0.02, p.z + p.nz * hw);
      roadNormals.push(0, 1, 0, 0, 1, 0);
      roadUvs.push(0, vCoord, 1, vCoord);

      curbPositions.push(p.x - p.nx * (hw + 1.45), 0.04, p.z - p.nz * (hw + 1.45));
      curbPositions.push(p.x - p.nx * hw, 0.04, p.z - p.nz * hw);
      curbPositions.push(p.x + p.nx * hw, 0.04, p.z + p.nz * hw);
      curbPositions.push(p.x + p.nx * (hw + 1.45), 0.04, p.z + p.nz * (hw + 1.45));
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

    const roadTex = createRoadAsphaltTexture(track.accentHex, maxAniso);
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

    const curbTex = createCurbTexture(maxAniso);
    const curbMesh = new THREE.Mesh(
      curbGeo,
      new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.65 })
    );
    scene.add(curbMesh);

    // Rich Trackside Environment (Guardrails, Gantry + Signal Lights, Grandstands, Biome Scenery, Apex Zones, Nitro Cells)
    const world = buildDriftEnvironment(scene, track, pts, maxAniso, isSoftwareGl);

    // Instanced Tire Smoke Pool
    const SMOKE_COUNT = 110;
    const smokeGeo = new THREE.IcosahedronGeometry(0.45, 0);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.95,
      transparent: true,
      opacity: 0.52,
    });
    const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_COUNT);
    smokeInst.frustumCulled = false;
    scene.add(smokeInst);
    const smokePool: ParticleSlot[] = Array.from({ length: SMOKE_COUNT }, () => ({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 0.55,
      scale: 0,
    }));
    let smokeCursor = 0;

    // Instanced Drift Spark Pool
    const SPARK_COUNT = 64;
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.36);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.92,
    });
    const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
    sparkInst.frustumCulled = false;
    scene.add(sparkInst);
    const sparkPool: ParticleSlot[] = Array.from({ length: SPARK_COUNT }, () => ({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 0.35,
      scale: 0,
    }));
    let sparkCursor = 0;

    // Instanced Persistent Asphalt Skidmarks (Ring Buffer)
    const SKID_COUNT = 240;
    const skidGeo = new THREE.PlaneGeometry(0.4, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x090d14,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const skidInst = new THREE.InstancedMesh(skidGeo, skidMat, SKID_COUNT);
    skidInst.frustumCulled = false;
    scene.add(skidInst);
    for (let i = 0; i < SKID_COUNT; i++) {
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      skidInst.setMatrixAt(i, _dummy.matrix);
    }
    skidInst.instanceMatrix.needsUpdate = true;
    let skidCursor = 0;
    let skidAccum = 0;

    // Hide inactive particle instances initially
    for (let i = 0; i < SMOKE_COUNT; i++) {
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      smokeInst.setMatrixAt(i, _dummy.matrix);
    }
    smokeInst.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < SPARK_COUNT; i++) {
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      sparkInst.setMatrixAt(i, _dummy.matrix);
    }
    sparkInst.instanceMatrix.needsUpdate = true;

    const spawnSmoke = (x: number, z: number, vx: number, vz: number) => {
      const s = smokePool[smokeCursor];
      smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
      s.active = true;
      s.x = x + (Math.random() - 0.5) * 0.35;
      s.y = 0.25;
      s.z = z + (Math.random() - 0.5) * 0.35;
      s.vx = vx * 0.12 + (Math.random() - 0.5) * 2.2;
      s.vy = 1.6 + Math.random() * 1.4;
      s.vz = vz * 0.12 + (Math.random() - 0.5) * 2.2;
      s.age = 0;
      s.life = 0.48 + Math.random() * 0.22;
      s.scale = 0.55 + Math.random() * 0.45;
    };

    const spawnSpark = (x: number, z: number, vx: number, vz: number) => {
      const s = sparkPool[sparkCursor];
      sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
      s.active = true;
      s.x = x;
      s.y = 0.22;
      s.z = z;
      s.vx = -vx * 0.22 + (Math.random() - 0.5) * 7;
      s.vy = 2.4 + Math.random() * 2.8;
      s.vz = -vz * 0.22 + (Math.random() - 0.5) * 7;
      s.age = 0;
      s.life = 0.24 + Math.random() * 0.14;
      s.scale = 0.8 + Math.random() * 0.6;
    };

    // Player, Ghost & 3 AI Rival Supercars
    const playerCar = buildDriftCarRig(livery, false);
    scene.add(playerCar.root);

    const ghostCar = buildDriftCarRig(livery, true);
    ghostCar.root.visible = bestGhostRef.current.length > 1;
    scene.add(ghostCar.root);

    const rivalLiveries = DRIFT_LIVERIES.filter((l) => l.id !== livery.id).slice(0, 3);
    const p0 = pts[0];
    const startYaw = Math.atan2(p0.tx, p0.tz);

    const rivals: RivalState[] = rivalLiveries.map((rl, rIdx) => {
      const rig = buildDriftCarRig(rl, false);
      const startT = 0.008 + rIdx * 0.008;
      const idx = Math.floor(startT * N) % N;
      const pt = pts[idx];
      const laneOffset = rIdx % 2 === 0 ? 3.2 : -3.2;
      const x = pt.x + pt.nx * laneOffset;
      const z = pt.z + pt.nz * laneOffset;
      const yaw = Math.atan2(pt.tx, pt.tz);
      rig.root.position.set(x, 0, z);
      rig.root.rotation.y = yaw;
      scene.add(rig.root);
      return {
        rig,
        color: rl.accentHex,
        t: startT,
        lap: 1,
        baseSpeed: [47.5, 51.5, 55.2][rIdx] ?? 50,
        laneOffset,
        bumpOffset: 0,
        x,
        z,
        yaw,
        speed: 0,
        wheelRoll: 0,
      };
    });

    // Post-processing Composer (disabled on software WebGL)
    let composer: EffectComposer | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(container.clientWidth || 800, container.clientHeight || 480),
        0.34,
        0.52,
        0.86
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Physics & Race State
    const sim = {
      x: p0.x - p0.tx * 7.5 - p0.nx * 2.8,
      z: p0.z - p0.tz * 7.5 - p0.nz * 2.8,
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
      isDrafting: false,
      inApexZone: false,
      activeDriftPts: 0,
      driftDuration: 0,
      driftMultiplier: 1,
      bankedDriftScore: 0,
      lap: 1,
      furthestCheckpoint: 0,
      lastIdx: N - 3,
      position: 4,
      prevPosition: 4,
      countdownRemaining: phaseRef.current === 'running' ? 3.0 : 0,
      lastCountdownSec: phaseRef.current === 'running' ? 4 : 0,
      goFlashTimer: 0,
      currentLapMs: 0,
      bestLapSessionMs: bestLapMsRef.current,
      totalRaceMs: 0,
      finished: false,
      ghostSamples: [] as DriftGhostSample[],
      lastGhostSampleMs: -999,
      hudEmitAccum: 0,
      calloutText: '',
      calloutTone: 'apex' as DriftHudSnapshot['calloutTone'],
      calloutNonce: 0,
      calloutCooldown: 0,
      apexCalloutCooldown: 0,
      draftCalloutCooldown: 0,
      cameraRoll: 0,
    };

    const triggerCallout = (
      text: string,
      tone: DriftHudSnapshot['calloutTone']
    ) => {
      sim.calloutText = text;
      sim.calloutTone = tone;
      sim.calloutNonce += 1;
      sim.calloutCooldown = 1.65;
    };

    playerCar.root.position.set(sim.x, 0, sim.z);
    playerCar.root.rotation.y = sim.yaw;
    camera.position.set(
      sim.x - Math.sin(sim.yaw) * 10.5,
      4.2,
      sim.z - Math.cos(sim.yaw) * 10.5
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

      // Animate spinning Nitro Pickups & Boost Pads regardless of phase
      for (let i = 0; i < world.nitroCellMeshes.length; i++) {
        const cell = world.nitroCellMeshes[i];
        if (cell.cooldown > 0) {
          cell.cooldown = Math.max(0, cell.cooldown - dt);
          cell.group.visible = cell.cooldown <= 0;
        }
        if (cell.group.visible) {
          cell.group.rotation.y += dt * 2.4;
          cell.core.rotation.x += dt * 2.0;
          cell.group.position.y = 1.15 + Math.sin(now * 0.004 + i) * 0.18;
        }
      }
      for (let i = 0; i < world.boostPadPoints.length; i++) {
        world.boostPadPoints[i].mat.emissiveIntensity = 1.15 + Math.sin(now * 0.008 + i) * 0.45;
      }

      if (curPhase === 'ready') {
        const orbitAngle = now * 0.00035;
        _camDesired.set(
          sim.x + Math.sin(orbitAngle) * 9.8,
          3.3,
          sim.z + Math.cos(orbitAngle) * 9.8
        );
        camera.position.lerp(_camDesired, 1 - Math.exp(-4 * dt));
        camera.lookAt(sim.x, 0.95, sim.z);
        driftAudio.updateTelemetry(soundRef.current, false, 0, 0);
      } else if (curPhase === 'running' && !sim.finished) {
        if (sim.countdownRemaining > 0) {
          sim.countdownRemaining = Math.max(0, sim.countdownRemaining - dt);
        }
        const curCountdownSec = Math.ceil(sim.countdownRemaining);
        if (curCountdownSec !== sim.lastCountdownSec) {
          if (curCountdownSec === 3 || curCountdownSec === 2 || curCountdownSec === 1) {
            driftAudio.playCountdown(soundRef.current, false);
          } else if (curCountdownSec === 0 && sim.lastCountdownSec > 0) {
            driftAudio.playCountdown(soundRef.current, true);
            sim.goFlashTimer = 0.9;
          }
          sim.lastCountdownSec = curCountdownSec;
        }
        if (sim.goFlashTimer > 0) {
          sim.goFlashTimer = Math.max(0, sim.goFlashTimer - dt);
        }

        // Update 5 Start Gantry Signal Lights
        for (let i = 0; i < world.signalMats.length; i++) {
          const sm = world.signalMats[i];
          if (curCountdownSec > 0) {
            const litCount = curCountdownSec === 3 ? 2 : curCountdownSec === 2 ? 4 : 5;
            sm.emissive.setHex(0xef4444);
            sm.emissiveIntensity = i < litCount ? 2.4 : 0.15;
          } else if (sim.goFlashTimer > 0) {
            sm.emissive.setHex(0x10b981);
            sm.emissiveIntensity = 2.6;
          } else {
            sm.emissiveIntensity = 0.12;
          }
        }

        const inp = inputRef.current;
        const raceLive = sim.countdownRemaining <= 0;

        if (sim.calloutCooldown > 0) sim.calloutCooldown = Math.max(0, sim.calloutCooldown - dt);
        if (sim.apexCalloutCooldown > 0) sim.apexCalloutCooldown = Math.max(0, sim.apexCalloutCooldown - dt);
        if (sim.draftCalloutCooldown > 0) sim.draftCalloutCooldown = Math.max(0, sim.draftCalloutCooldown - dt);

        const fx = Math.sin(sim.yaw);
        const fz = Math.cos(sim.yaw);
        const rx = fz;
        const rz = -fx;

        const fwdSpeed = sim.vx * fx + sim.vz * fz;
        const latSpeed = sim.vx * rx + sim.vz * rz;
        const totalSpeed = Math.hypot(sim.vx, sim.vz);

        // Continuous Analog + Digital Steering
        const digitalSteer = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
        const steerInput =
          Math.abs(inp.steerAxis) > 0.02
            ? Math.max(-1, Math.min(1, inp.steerAxis))
            : digitalSteer;
        const targetSteer = steerInput * (inp.handbrake ? 0.58 : 0.44);
        sim.steerAngle = THREE.MathUtils.damp(sim.steerAngle, targetSteer, 12, dt);

        const usingNitro = raceLive && inp.nitro && sim.nitro > 2 && totalSpeed > 4;
        if (usingNitro) {
          sim.nitro = Math.max(0, sim.nitro - 27 * dt);
        } else {
          sim.nitro = Math.min(100, sim.nitro + (sim.isDrifting ? 19 : 6.5) * dt);
        }

        if (sim.padBoostTimer > 0) {
          sim.padBoostTimer = Math.max(0, sim.padBoostTimer - dt);
        }

        // Slipstream Drafting Check against AI Rivals
        let draftingNow = false;
        if (raceLive && totalSpeed > 22) {
          for (const rv of rivals) {
            const dx = rv.x - sim.x;
            const dz = rv.z - sim.z;
            const aheadDist = dx * fx + dz * fz;
            const sideDist = Math.abs(dx * rx + dz * rz);
            if (aheadDist > 5.5 && aheadDist < 28 && sideDist < 2.65) {
              draftingNow = true;
              break;
            }
          }
        }
        if (draftingNow && !sim.isDrafting && sim.draftCalloutCooldown <= 0) {
          triggerCallout('SLIPSTREAM DRAFT!', 'draft');
          sim.draftCalloutCooldown = 4.0;
        }
        sim.isDrafting = draftingNow;

        const boostMult =
          usingNitro || sim.padBoostTimer > 0 ? 1.38 : draftingNow ? 1.14 : 1.0;

        if (raceLive) {
          if (inp.throttle) {
            const accel = 45 * boostMult;
            sim.vx += fx * accel * dt;
            sim.vz += fz * accel * dt;
          }
          if (inp.brake) {
            if (fwdSpeed > 2.5) {
              sim.vx -= fx * 50 * dt;
              sim.vz -= fz * 50 * dt;
            } else {
              sim.vx -= fx * 22 * dt;
              sim.vz -= fz * 22 * dt;
            }
          }

          // Smooth speed-sensitive steering
          const speedFactor = Math.min(1, totalSpeed / 11);
          const sign = fwdSpeed >= -0.5 ? 1 : -1;
          const turnRate = (inp.handbrake ? 2.9 : 2.2) * steerInput * speedFactor * sign;
          sim.yaw += turnRate * dt;

          const newFx = Math.sin(sim.yaw);
          const newFz = Math.cos(sim.yaw);
          const newRx = newFz;
          const newRz = -newFx;

          const fComp = sim.vx * newFx + sim.vz * newFz;
          const lComp = sim.vx * newRx + sim.vz * newRz;
          const latGrip = inp.handbrake ? 2.35 : Math.abs(lComp) > 7 ? 3.7 : 7.6;
          const dampedLat = lComp * Math.exp(-latGrip * dt);

          const maxSpd = 67 * boostMult;
          const clampedFwd = Math.max(-22, Math.min(maxSpd, fComp));
          sim.vx = newFx * clampedFwd + newRx * dampedLat;
          sim.vz = newFz * clampedFwd + newRz * dampedLat;

          const drag = Math.exp(-0.4 * dt);
          sim.vx *= drag;
          sim.vz *= drag;
        }

        sim.x += sim.vx * dt;
        sim.z += sim.vz * dt;

        // Track Projection & Guardrail Collision
        const proj = projectOntoTrack(pts, sim.x, sim.z);
        const curT = proj.closestIndex / N;
        const offTrack = proj.dist > hw + 0.6;
        if (proj.dist > hw + 1.95) {
          const dx = sim.x - proj.point.x;
          const dz = sim.z - proj.point.z;
          const len = Math.hypot(dx, dz) || 1;
          const nx = dx / len;
          const nz = dz / len;
          sim.x = proj.point.x + nx * (hw + 1.9);
          sim.z = proj.point.z + nz * (hw + 1.9);
          const vn = sim.vx * nx + sim.vz * nz;
          if (vn > 0) {
            sim.vx -= 1.32 * vn * nx;
            sim.vz -= 1.32 * vn * nz;
            sim.vx *= 0.75;
            sim.vz *= 0.75;
            if (vn > 7) {
              spawnSpark(sim.x, sim.z, sim.vx, sim.vz);
              spawnSpark(sim.x, sim.z, sim.vx, sim.vz);
            }
            if (vn > 11) {
              driftAudio.playCrash(soundRef.current);
              sim.activeDriftPts = 0;
              sim.driftDuration = 0;
              sim.driftMultiplier = 1;
            }
          }
        }

        // Advance AI Rivals & Resolve Car-to-Car Bumper Collisions
        const playerProgress =
          (sim.lap - 1) + (sim.furthestCheckpoint === 0 && curT > 0.85 ? curT - 1 : curT);

        let aheadRivals = 0;
        const rivalBlips: DriftRacerBlip[] = [];

        for (let rIdx = 0; rIdx < rivals.length; rIdx++) {
          const rv = rivals[rIdx];
          if (raceLive) {
            const pIdx = Math.floor(rv.t * N) % N;
            const pA = pts[pIdx];
            const pB = pts[(pIdx + 5) % N];
            const turnSharpness = 1 - (pA.tx * pB.tx + pA.tz * pB.tz);
            const cornerFactor = Math.max(0.72, 1 - turnSharpness * 2.1);

            const rivalProgress = (rv.lap - 1) + rv.t;
            const gap = playerProgress - rivalProgress;
            const rubberBand = THREE.MathUtils.clamp(1 + gap * 0.28, 0.9, 1.12);

            const targetSpd = rv.baseSpeed * cornerFactor * rubberBand;
            rv.speed = THREE.MathUtils.damp(rv.speed, targetSpd, 3.2, dt);
            rv.t += (rv.speed * dt) / totalLength;
            if (rv.t >= 1) {
              rv.t -= 1;
              rv.lap += 1;
            }
            rv.bumpOffset = THREE.MathUtils.damp(rv.bumpOffset, 0, 2.5, dt);

            const fIdx = rv.t * N;
            const i0 = Math.floor(fIdx) % N;
            const i1 = (i0 + 1) % N;
            const alpha = fIdx - Math.floor(fIdx);
            const pt0 = pts[i0];
            const pt1 = pts[i1];

            const px = pt0.x + (pt1.x - pt0.x) * alpha;
            const pz = pt0.z + (pt1.z - pt0.z) * alpha;
            const pnx = pt0.nx + (pt1.nx - pt0.nx) * alpha;
            const pnz = pt0.nz + (pt1.nz - pt0.nz) * alpha;
            const ptx = pt0.tx + (pt1.tx - pt0.tx) * alpha;
            const ptz = pt0.tz + (pt1.tz - pt0.tz) * alpha;

            const weave = Math.sin(now * 0.0008 + rIdx * 2.1) * 1.4;
            const lateral = THREE.MathUtils.clamp(
              rv.laneOffset + weave + rv.bumpOffset,
              -(hw - 2.1),
              hw - 2.1
            );
            rv.x = px + pnx * lateral;
            rv.z = pz + pnz * lateral;

            const targetYaw = Math.atan2(ptx, ptz);
            let yawDiff = targetYaw - rv.yaw;
            while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
            while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
            rv.yaw += yawDiff * Math.min(1, 10 * dt);

            rv.wheelRoll += rv.speed * dt * 2.4;
            for (const w of rv.rig.wheels) w.rotation.x = rv.wheelRoll;
            for (const sp of rv.rig.frontSteerPivots) sp.rotation.y = yawDiff * 1.8;
            rv.rig.bodyPivot.rotation.z = THREE.MathUtils.damp(
              rv.rig.bodyPivot.rotation.z,
              -yawDiff * 0.35,
              8,
              dt
            );
            const flameOn = turnSharpness < 0.03 && rv.speed > 44;
            for (const fl of rv.rig.flames) {
              fl.visible = flameOn;
              if (flameOn) fl.scale.y = 0.75 + Math.random() * 0.35;
            }
          }

          // Car-to-car bumper collision check with player
          const cdx = sim.x - rv.x;
          const cdz = sim.z - rv.z;
          const cdist = Math.hypot(cdx, cdz);
          if (cdist > 0.01 && cdist < 2.7) {
            const nx = cdx / cdist;
            const nz = cdz / cdist;
            const overlap = 2.7 - cdist;
            sim.x += nx * overlap * 0.7;
            sim.z += nz * overlap * 0.7;
            rv.bumpOffset -= (nx * pts[proj.closestIndex].nx + nz * pts[proj.closestIndex].nz) * overlap * 1.6;
            const vn = sim.vx * nx + sim.vz * nz;
            if (vn < 0) {
              sim.vx -= 1.45 * vn * nx;
              sim.vz -= 1.45 * vn * nz;
              if (Math.abs(vn) > 4.5) {
                driftAudio.playCrash(soundRef.current);
                spawnSpark((sim.x + rv.x) * 0.5, (sim.z + rv.z) * 0.5, sim.vx, sim.vz);
              }
            }
          }

          rv.rig.root.position.set(rv.x, 0, rv.z);
          rv.rig.root.rotation.y = rv.yaw;

          const rivalProgress = (rv.lap - 1) + rv.t;
          if (rivalProgress > playerProgress) aheadRivals += 1;
          rivalBlips.push({ x: rv.x, z: rv.z, color: rv.color });
        }

        sim.position = 1 + aheadRivals;
        if (raceLive && sim.position < sim.prevPosition && sim.totalRaceMs > 1800) {
          triggerCallout(`OVERTAKE · P${sim.position}!`, 'pass');
        }
        sim.prevPosition = sim.position;

        // Boost Pads Check
        for (const pad of world.boostPadPoints) {
          if (Math.hypot(sim.x - pad.x, sim.z - pad.z) < 4.5 && sim.padBoostTimer <= 0.1) {
            sim.padBoostTimer = 1.15;
            sim.nitro = Math.min(100, sim.nitro + 20);
            driftAudio.playBoost(soundRef.current);
            triggerCallout('BOOST PAD!', 'nitro');
          }
        }

        // Collectible Nitro Cells Check
        for (const cell of world.nitroCellMeshes) {
          if (cell.cooldown <= 0 && Math.hypot(sim.x - cell.x, sim.z - cell.z) < 3.2) {
            cell.cooldown = 6.0;
            cell.group.visible = false;
            sim.nitro = Math.min(100, sim.nitro + 30);
            sim.bankedDriftScore += 250;
            driftAudio.playPickup(soundRef.current);
            triggerCallout('NITRO CELL +30%', 'nitro');
          }
        }

        // Apex Drift Zones Check (2x Drift Scoring!)
        let insideApex = false;
        for (const az of world.apexZonePoints) {
          const dZone = Math.hypot(sim.x - az.x, sim.z - az.z);
          if (dZone < 13.5) {
            insideApex = true;
            az.mat.emissiveIntensity = 1.7 + Math.sin(now * 0.012) * 0.4;
          } else {
            az.mat.emissiveIntensity = 0.75;
          }
        }
        sim.inApexZone = insideApex;

        // Drift Combo Scoring + Tire Smoke, Sparks & Asphalt Skidmarks
        const slipRatio = totalSpeed > 13 ? Math.abs(latSpeed) / totalSpeed : 0;
        if (raceLive && slipRatio > 0.22 && !offTrack) {
          if (insideApex && sim.apexCalloutCooldown <= 0) {
            triggerCallout('APEX ZONE ×2 DRIFT!', 'apex');
            driftAudio.playApex(soundRef.current);
            sim.apexCalloutCooldown = 2.6;
          }
          sim.isDrifting = true;
          sim.driftDuration += dt;
          sim.driftMultiplier = Math.min(5, 1 + Math.floor(sim.driftDuration / 1.3));
          const zoneBonus = insideApex ? 2 : 1;
          sim.activeDriftPts += Math.round(totalSpeed * slipRatio * 45 * zoneBonus * dt);

          // Rear wheel world positions for tire smoke, sparks & skidmarks
          const rearX = sim.x - fx * 1.42;
          const rearZ = sim.z - fz * 1.42;
          const lx = rearX - rx * 1.02;
          const lz = rearZ - rz * 1.02;
          const rwx = rearX + rx * 1.02;
          const rwz = rearZ + rz * 1.02;

          if (Math.random() < (isSoftwareGl ? 0.45 : 0.9)) {
            spawnSmoke(lx, lz, sim.vx, sim.vz);
            spawnSmoke(rwx, rwz, sim.vx, sim.vz);
          }
          if (sim.driftMultiplier >= 2 && Math.random() < 0.45) {
            spawnSpark(Math.random() > 0.5 ? lx : rwx, Math.random() > 0.5 ? lz : rwz, sim.vx, sim.vz);
          }

          skidAccum += totalSpeed * dt;
          if (skidAccum >= 1.15) {
            skidAccum = 0;
            const slipYaw = Math.atan2(sim.vx, sim.vz);
            for (const [sx, sz] of [
              [lx, lz],
              [rwx, rwz],
            ]) {
              _dummy.position.set(sx, 0.032, sz);
              _dummy.rotation.set(0, slipYaw, 0);
              _dummy.scale.set(1, 1, 1);
              _dummy.updateMatrix();
              skidInst.setMatrixAt(skidCursor, _dummy.matrix);
              skidCursor = (skidCursor + 1) % SKID_COUNT;
            }
            skidInst.instanceMatrix.needsUpdate = true;
          }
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

          if (curT > 0.2 && curT < 0.4 && sim.furthestCheckpoint === 0) sim.furthestCheckpoint = 1;
          if (curT > 0.5 && curT < 0.7 && sim.furthestCheckpoint === 1) sim.furthestCheckpoint = 2;
          if (curT > 0.75 && curT < 0.95 && sim.furthestCheckpoint === 2) sim.furthestCheckpoint = 3;

          if (sim.furthestCheckpoint === 3 && sim.lastIdx > N * 0.85 && proj.closestIndex < N * 0.15) {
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
                position: sim.position,
                totalCars: 1 + rivals.length,
                ghostSamples: sim.ghostSamples,
              });
            } else {
              sim.lap += 1;
              sim.currentLapMs = 0;
              sim.furthestCheckpoint = 0;
              driftAudio.playLap(soundRef.current, false);
              triggerCallout(
                sim.lap === track.laps ? 'FINAL LAP!' : `LAP ${sim.lap}/${track.laps}`,
                'lap'
              );
            }
          }
          sim.lastIdx = proj.closestIndex;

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

        // Update Tire Smoke & Spark Pools
        let smokeDirty = false;
        for (let i = 0; i < SMOKE_COUNT; i++) {
          const s = smokePool[i];
          if (!s.active) continue;
          smokeDirty = true;
          s.age += dt;
          if (s.age >= s.life) {
            s.active = false;
            _dummy.position.set(0, -50, 0);
            _dummy.scale.set(0, 0, 0);
          } else {
            const p = s.age / s.life;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.z += s.vz * dt;
            const sc = s.scale * (0.7 + p * 1.45) * (1 - p * 0.7);
            _dummy.position.set(s.x, s.y, s.z);
            _dummy.rotation.set(s.age * 2, s.age * 1.5, 0);
            _dummy.scale.set(sc, sc, sc);
          }
          _dummy.updateMatrix();
          smokeInst.setMatrixAt(i, _dummy.matrix);
        }
        if (smokeDirty) smokeInst.instanceMatrix.needsUpdate = true;

        let sparkDirty = false;
        for (let i = 0; i < SPARK_COUNT; i++) {
          const s = sparkPool[i];
          if (!s.active) continue;
          sparkDirty = true;
          s.age += dt;
          if (s.age >= s.life) {
            s.active = false;
            _dummy.position.set(0, -50, 0);
            _dummy.scale.set(0, 0, 0);
          } else {
            const p = s.age / s.life;
            s.vy -= 14 * dt;
            s.x += s.vx * dt;
            s.y = Math.max(0.05, s.y + s.vy * dt);
            s.z += s.vz * dt;
            const sc = s.scale * (1 - p);
            _dummy.position.set(s.x, s.y, s.z);
            _dummy.rotation.set(0, Math.atan2(s.vx, s.vz), 0);
            _dummy.scale.set(sc, sc, sc * 1.8);
          }
          _dummy.updateMatrix();
          sparkInst.setMatrixAt(i, _dummy.matrix);
        }
        if (sparkDirty) sparkInst.instanceMatrix.needsUpdate = true;

        // Visual Player Car Articulation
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

        playerCar.brakeMat.emissiveIntensity = inp.brake ? 2.6 : 0.48;
        const showFlame = usingNitro || sim.padBoostTimer > 0;
        for (const fl of playerCar.flames) {
          fl.visible = showFlame;
          if (showFlame) fl.scale.y = 0.85 + Math.random() * 0.5;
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

        // Dynamic Camera Tracking + Speed FOV Scaling
        const camMode = cameraModeRef.current;
        const speedRatio = Math.min(1, totalSpeed / 72);
        const targetFov =
          (camMode === 'hood' ? 68 : 61) +
          speedRatio * 7 +
          (showFlame ? 6 : draftingNow ? 3.5 : 0);
        if (Math.abs(targetFov - camera.fov) > 0.06) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
          camera.updateProjectionMatrix();
        }

        if (camMode === 'hood') {
          _camDesired.set(sim.x + fx * 0.65, 1.55, sim.z + fz * 0.65);
          _lookTarget.set(sim.x + fx * 26, 1.15, sim.z + fz * 26);
          camera.position.lerp(_camDesired, 1 - Math.exp(-22 * dt));
          camera.lookAt(_lookTarget);
        } else if (camMode === 'drift') {
          const velAngle = totalSpeed > 6 ? Math.atan2(sim.vx, sim.vz) : sim.yaw;
          const blendedYaw = sim.yaw * 0.45 + velAngle * 0.55;
          _camDesired.set(
            sim.x - Math.sin(blendedYaw) * 10.6,
            4.15,
            sim.z - Math.cos(blendedYaw) * 10.6
          );
          _lookTarget.set(sim.x + Math.sin(blendedYaw) * 9.5, 1.2, sim.z + Math.cos(blendedYaw) * 9.5);
          camera.position.lerp(_camDesired, 1 - Math.exp(-8 * dt));
          camera.lookAt(_lookTarget);
        } else {
          _camDesired.set(sim.x - fx * 9.6, 3.85, sim.z - fz * 9.6);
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
            isDrafting: sim.isDrafting,
            inApexZone: sim.inApexZone,
            activeDriftPts: sim.activeDriftPts,
            driftMultiplier: sim.driftMultiplier,
            bankedDriftScore: sim.bankedDriftScore,
            lap: sim.lap,
            totalLaps: track.laps,
            lapProgress: curT,
            position: sim.position,
            totalCars: 1 + rivals.length,
            currentLapMs: Math.round(sim.currentLapMs),
            bestLapMs: Math.round(sim.bestLapSessionMs),
            totalRaceMs: Math.round(sim.totalRaceMs),
            countdownSec: curCountdownSec,
            playerX: sim.x,
            playerZ: sim.z,
            ghostX: gx,
            ghostZ: gz,
            rivals: rivalBlips,
            offTrack,
            calloutText: sim.calloutCooldown > 0 ? sim.calloutText : '',
            calloutTone: sim.calloutTone,
            calloutNonce: sim.calloutNonce,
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
      for (const d of world.disposables) {
        d.dispose();
      }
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
      terrainTex.dispose();
      skyTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [liveryId, runNonce, trackId]);

  return <div ref={mountRef} className="w-full h-full" />;
};
