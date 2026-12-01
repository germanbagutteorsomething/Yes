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
  type DriftAiDifficulty,
  type DriftCameraMode,
  type DriftGhostSample,
  type DriftHudSnapshot,
  type DriftInputState,
  type DriftLiveryId,
  type DriftPhase,
  type DriftRacerBlip,
  type DriftStandingEntry,
  type DriftTimeOfDay,
  type DriftTrackId,
  type DriftWeatherMode,
} from '../types/drift';
import { driftAudio } from '../utils/driftAudio';
import {
  buildDriftCarRig,
  buildDriftEnvironment,
  createCurbTexture,
  createRoadAsphaltTexture,
  createSkyTexture,
  type DriftCarRig,
} from './driftModels';

interface DriftViewportProps {
  trackId: DriftTrackId;
  liveryId: DriftLiveryId;
  aiDifficulty: DriftAiDifficulty;
  weather: DriftWeatherMode;
  timeOfDay: DriftTimeOfDay;
  steerSensitivity: number;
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
    standings: DriftStandingEntry[];
    ghostSamples: DriftGhostSample[];
  }) => void;
}

interface AiDriverProfile {
  name: string;
  aggression: number;
  apexSkill: number;
  defense: number;
}

const AI_DRIVER_PROFILES: Record<DriftLiveryId, AiDriverProfile> = {
  'emerald-gt': { name: 'S. Lind', aggression: 0.78, apexSkill: 0.92, defense: 0.9 },
  'solar-flare': { name: 'L. Vance', aggression: 0.94, apexSkill: 0.88, defense: 0.74 },
  'cobalt-carbon': { name: 'K. Sato', aggression: 0.72, apexSkill: 0.98, defense: 0.84 },
  'crimson-spec': { name: 'M. Rossi', aggression: 0.88, apexSkill: 0.86, defense: 0.68 },
};

interface RivalState {
  id: string;
  name: string;
  rig: DriftCarRig;
  color: string;
  t: number;
  lap: number;
  baseSpeed: number;
  aggression: number;
  apexSkill: number;
  defense: number;
  preferredOffset: number;
  currentLane: number;
  passSide: number;
  laneCommitTimer: number;
  bumpOffset: number;
  padBoost: number;
  nitro: number;
  usingNitro: boolean;
  isDrafting: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  wheelRoll: number;
  isBraking: boolean;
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
  aiDifficulty,
  weather,
  timeOfDay,
  steerSensitivity,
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
  const steerSensRef = useRef(steerSensitivity);
  steerSensRef.current = steerSensitivity;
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

    // Resolve atmosphere & lighting from Time of Day + Weather
    let skyTop = track.skyTop;
    let skyHorizon = track.skyHorizon;
    let fogColor = track.fogColor;
    let fogDensity = 0.002;
    let sunColor = track.sunColor;
    let sunPos: [number, number, number] = [...track.sunPos];
    let sunIntensity = 1.75;
    let hemiSky = 0xbae6fd;
    let hemiGround = 0x1e293b;
    let hemiIntensity = 0.78;
    let headlightsOn = false;

    if (timeOfDay === 'day') {
      skyTop = '#1d4ed8';
      skyHorizon = '#bae6fd';
      fogColor = '#93c5fd';
      sunColor = '#fffbeb';
      sunPos = [88, 128, 62];
      sunIntensity = 1.98;
      hemiSky = 0xe0f2fe;
      hemiGround = 0x334155;
      hemiIntensity = 0.88;
    } else if (timeOfDay === 'sunset') {
      skyTop = '#311042';
      skyHorizon = '#fb923c';
      fogColor = '#9a3412';
      sunColor = '#fdba74';
      sunPos = [118, 28, -96];
      sunIntensity = 1.85;
      hemiSky = 0xfdba74;
      hemiGround = 0x1e1b4b;
      hemiIntensity = 0.76;
      headlightsOn = true;
    } else if (timeOfDay === 'night') {
      skyTop = '#020617';
      skyHorizon = '#1e293b';
      fogColor = '#0b1120';
      fogDensity = 0.0028;
      sunColor = '#93c5fd';
      sunPos = [-75, 92, 65];
      sunIntensity = 0.96;
      hemiSky = 0x38bdf8;
      hemiGround = 0x090d16;
      hemiIntensity = 0.62;
      headlightsOn = true;
    }

    const isRain = weather === 'rain';
    const isStorm = weather === 'storm';
    const isWet = Boolean(track.wetRoad) || isRain || isStorm;

    if (weather === 'overcast') {
      skyTop = timeOfDay === 'night' ? '#090d16' : '#475569';
      skyHorizon = timeOfDay === 'night' ? '#1e293b' : '#94a3b8';
      fogColor = timeOfDay === 'night' ? '#0f172a' : '#64748b';
      fogDensity = 0.0033;
      sunIntensity *= 0.66;
      hemiIntensity *= 0.9;
    } else if (isRain) {
      skyTop = timeOfDay === 'night' ? '#020617' : '#334155';
      skyHorizon = timeOfDay === 'night' ? '#1e293b' : '#64748b';
      fogColor = timeOfDay === 'night' ? '#0f172a' : '#475569';
      fogDensity = 0.0039;
      sunIntensity *= 0.58;
      hemiIntensity *= 0.85;
      headlightsOn = true;
    } else if (isStorm) {
      skyTop = '#090d16';
      skyHorizon = '#1e293b';
      fogColor = '#0f172a';
      fogDensity = 0.0046;
      sunIntensity = 0.78;
      hemiSky = 0x64748b;
      hemiGround = 0x090d16;
      hemiIntensity = 0.56;
      headlightsOn = true;
    }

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
    renderer.toneMappingExposure = 0.98;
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
    scene.fog = new THREE.FogExp2(fogColor, fogDensity);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || 800) / (container.clientHeight || 480),
      0.16,
      1500
    );

    // Sky Dome + Solar/Lunar Disc
    const skyTex = createSkyTexture(skyTop, skyHorizon);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(720, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(18, 16, 12),
      new THREE.MeshBasicMaterial({
        color: sunColor,
        fog: false,
        transparent: isRain || isStorm || weather === 'overcast',
        opacity: isStorm ? 0.18 : isRain || weather === 'overcast' ? 0.35 : 1,
      })
    );
    sunDisc.position.set(sunPos[0] * 3.1, sunPos[1] * 1.4, sunPos[2] * 3.1);
    scene.add(sunDisc);

    // Warm/Cool Lighting Rig matched to Biome + Weather + Time of Day
    const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, hemiIntensity);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(sunColor, sunIntensity);
    sun.position.set(sunPos[0], sunPos[1], sunPos[2]);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -230;
    sun.shadow.camera.right = 230;
    sun.shadow.camera.top = 230;
    sun.shadow.camera.bottom = -230;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    // Closed-Loop 3D Road Ribbon + Rumble Curbs Geometry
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

      roadPositions.push(p.x - p.nx * hw, p.y + 0.02, p.z - p.nz * hw);
      roadPositions.push(p.x + p.nx * hw, p.y + 0.02, p.z + p.nz * hw);
      roadNormals.push(0, 1, 0, 0, 1, 0);
      roadUvs.push(0, vCoord, 1, vCoord);

      curbPositions.push(p.x - p.nx * (hw + 1.45), p.y + 0.04, p.z - p.nz * (hw + 1.45));
      curbPositions.push(p.x - p.nx * hw, p.y + 0.04, p.z - p.nz * hw);
      curbPositions.push(p.x + p.nx * hw, p.y + 0.04, p.z + p.nz * hw);
      curbPositions.push(p.x + p.nx * (hw + 1.45), p.y + 0.04, p.z + p.nz * (hw + 1.45));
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

    const roadTex = createRoadAsphaltTexture(track.accentHex, maxAniso, isWet);
    const roadMesh = new THREE.Mesh(
      roadGeo,
      new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: isWet ? 0.28 : 0.72,
        metalness: isWet ? 0.28 : 0.08,
      })
    );
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
    curbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(curbNormals, 3));
    curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
    curbGeo.setIndex(curbIndices);

    const curbTex = createCurbTexture(maxAniso, track.curbStyle);
    const curbMesh = new THREE.Mesh(
      curbGeo,
      new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.65 })
    );
    scene.add(curbMesh);

    // Rich Biome Trackside Environment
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

    // Instanced Persistent Asphalt Skidmarks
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

    // Instanced Weather Rain Streaks (active in Rain or Storm)
    const RAIN_COUNT = isStorm ? 220 : isRain ? 140 : 0;
    let rainInst: THREE.InstancedMesh | null = null;
    const rainDrops: Array<{ ox: number; oy: number; oz: number; speed: number }> = [];
    if (RAIN_COUNT > 0) {
      rainInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.032, 1.15, 0.032),
        new THREE.MeshBasicMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: isStorm ? 0.42 : 0.3,
          depthWrite: false,
        }),
        RAIN_COUNT
      );
      rainInst.frustumCulled = false;
      for (let i = 0; i < RAIN_COUNT; i++) {
        rainDrops.push({
          ox: (Math.random() - 0.5) * 44,
          oy: Math.random() * 20 + 0.5,
          oz: (Math.random() - 0.5) * 44,
          speed: (isStorm ? 34 : 26) + (i % 5) * 3,
        });
      }
      scene.add(rainInst);
    }
    let stormFlashTimer = 0;
    let stormNextFlashIn = 4.5 + Math.random() * 5;

    const spawnSmoke = (x: number, y: number, z: number, vx: number, vz: number) => {
      const s = smokePool[smokeCursor];
      smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
      s.active = true;
      s.x = x + (Math.random() - 0.5) * 0.35;
      s.y = y + 0.25;
      s.z = z + (Math.random() - 0.5) * 0.35;
      s.vx = vx * 0.12 + (Math.random() - 0.5) * 2.2;
      s.vy = 1.6 + Math.random() * 1.4;
      s.vz = vz * 0.12 + (Math.random() - 0.5) * 2.2;
      s.age = 0;
      s.life = 0.48 + Math.random() * 0.22;
      s.scale = 0.55 + Math.random() * 0.45;
    };

    const spawnSpark = (x: number, y: number, z: number, vx: number, vz: number) => {
      const s = sparkPool[sparkCursor];
      sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
      s.active = true;
      s.x = x;
      s.y = y + 0.22;
      s.z = z;
      s.vx = -vx * 0.22 + (Math.random() - 0.5) * 7;
      s.vy = 2.4 + Math.random() * 2.8;
      s.vz = -vz * 0.22 + (Math.random() - 0.5) * 7;
      s.age = 0;
      s.life = 0.24 + Math.random() * 0.14;
      s.scale = 0.8 + Math.random() * 0.6;
    };

    // Player Car (with full Cockpit Interior), Ghost & 3 Smart Tactical AI Rivals
    const playerCar = buildDriftCarRig(livery, false, true);
    playerCar.headMat.emissiveIntensity = headlightsOn ? 2.1 : 0.9;
    for (const beam of playerCar.headlightBeams) beam.visible = headlightsOn;
    scene.add(playerCar.root);

    const ghostCar = buildDriftCarRig(livery, true, false);
    ghostCar.root.visible = bestGhostRef.current.length > 1;
    scene.add(ghostCar.root);

    const rivalLiveries = DRIFT_LIVERIES.filter((l) => l.id !== livery.id).slice(0, 3);
    const p0 = pts[0];
    const startYaw = Math.atan2(p0.tx, p0.tz);

    const diffBaseSpeeds =
      aiDifficulty === 'legend'
        ? [64.2, 61.8, 59.4]
        : aiDifficulty === 'club'
          ? [51.8, 49.4, 47.0]
          : [59.0, 56.2, 53.6];
    const diffCornerMin = aiDifficulty === 'legend' ? 0.68 : aiDifficulty === 'club' ? 0.56 : 0.63;
    const diffRubberMin = aiDifficulty === 'legend' ? 0.96 : aiDifficulty === 'club' ? 0.87 : 0.92;
    const diffRubberMax = aiDifficulty === 'legend' ? 1.15 : aiDifficulty === 'club' ? 1.05 : 1.11;
    const diffNitroThresh = aiDifficulty === 'legend' ? 30 : aiDifficulty === 'club' ? 62 : 44;

    const rivals: RivalState[] = rivalLiveries.map((rl, rIdx) => {
      const rig = buildDriftCarRig(rl, false, false);
      rig.headMat.emissiveIntensity = headlightsOn ? 2.0 : 0.9;
      for (const beam of rig.headlightBeams) beam.visible = headlightsOn;
      const profile = AI_DRIVER_PROFILES[rl.id];
      const startT = 0.006 + rIdx * 0.0065;
      const idx = Math.floor(startT * N) % N;
      const pt = pts[idx];
      const preferredOffset = rIdx % 2 === 0 ? 3.0 : -3.0;
      const x = pt.x + pt.nx * preferredOffset;
      const y = pt.y;
      const z = pt.z + pt.nz * preferredOffset;
      const yaw = Math.atan2(pt.tx, pt.tz);
      rig.root.position.set(x, y, z);
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.y = yaw;
      scene.add(rig.root);
      return {
        id: rl.id,
        name: profile.name,
        rig,
        color: rl.accentHex,
        t: startT,
        lap: 1,
        baseSpeed: diffBaseSpeeds[rIdx] ?? 56,
        aggression: profile.aggression,
        apexSkill: profile.apexSkill,
        defense: profile.defense,
        preferredOffset,
        currentLane: preferredOffset,
        passSide: rIdx % 2 === 0 ? -1 : 1,
        laneCommitTimer: 0,
        bumpOffset: 0,
        padBoost: 0,
        nitro: 75,
        usingNitro: false,
        isDrafting: false,
        x,
        y,
        z,
        yaw,
        pitch: 0,
        speed: 0,
        wheelRoll: 0,
        isBraking: false,
      };
    });

    const standingsBuf: DriftStandingEntry[] = [
      { id: 'player', name: 'You', color: livery.accentHex, position: 4, isPlayer: true, gapSec: 0 },
      ...rivals.map((rv, idx) => ({
        id: rv.id,
        name: rv.name,
        color: rv.color,
        position: idx + 1,
        isPlayer: false,
        gapSec: 0,
        isBoosting: false,
      })),
    ];
    const progEntries: Array<{ idx: number; prog: number }> = [
      { idx: -1, prog: 0 },
      { idx: 0, prog: 0 },
      { idx: 1, prog: 0 },
      { idx: 2, prog: 0 },
    ];

    // Post-processing Composer (disabled on software WebGL)
    let composer: EffectComposer | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(container.clientWidth || 800, container.clientHeight || 480),
        0.12,
        0.28,
        1.08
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
      y: p0.y,
      z: p0.z - p0.tz * 7.5 - p0.nz * 2.8,
      vx: 0,
      vz: 0,
      yaw: startYaw,
      slopePitch: 0,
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
      countdownRemaining: phaseRef.current === 'running' ? 3.05 : 0,
      lastCountdownSec: phaseRef.current === 'running' ? 4 : 0,
      goFlashTimer: 0,
      gridRev: 0.18,
      prevGear: 1,
      wasBoosting: false,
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
    };

    const triggerCallout = (text: string, tone: DriftHudSnapshot['calloutTone']) => {
      sim.calloutText = text;
      sim.calloutTone = tone;
      sim.calloutNonce += 1;
      sim.calloutCooldown = 1.65;
    };

    playerCar.root.position.set(sim.x, sim.y, sim.z);
    playerCar.root.rotation.order = 'YXZ';
    playerCar.root.rotation.y = sim.yaw;
    camera.position.set(
      sim.x - Math.sin(sim.yaw) * 10.5,
      sim.y + 4.2,
      sim.z - Math.cos(sim.yaw) * 10.5
    );
    camera.lookAt(sim.x, sim.y + 1.1, sim.z);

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

      // Animate spinning Nitro Pickups, Boost Pads & Wind Turbines
      for (let i = 0; i < world.nitroCellMeshes.length; i++) {
        const cell = world.nitroCellMeshes[i];
        if (cell.cooldown > 0) {
          cell.cooldown = Math.max(0, cell.cooldown - dt);
          cell.group.visible = cell.cooldown <= 0;
        }
        if (cell.group.visible) {
          cell.group.rotation.y += dt * 2.4;
          cell.core.rotation.x += dt * 2.0;
          cell.core.position.y = Math.sin(now * 0.004 + i) * 0.16;
        }
      }
      for (let i = 0; i < world.boostPadPoints.length; i++) {
        world.boostPadPoints[i].mat.emissiveIntensity = 0.78 + Math.sin(now * 0.008 + i) * 0.22;
      }
      for (let i = 0; i < world.turbines.length; i++) {
        world.turbines[i].rotation.z -= dt * 1.4;
      }

      // Dynamic Rain Streaks & Storm Lightning Flash
      if (rainInst) {
        const tilt = isStorm ? 0.22 : 0.1;
        for (let r = 0; r < RAIN_COUNT; r++) {
          const drop = rainDrops[r];
          drop.oy -= drop.speed * dt;
          drop.ox -= drop.speed * tilt * dt;
          if (drop.oy < 0.2) {
            drop.oy += 20;
            drop.ox = (Math.random() - 0.5) * 44;
          }
          _dummy.position.set(
            camera.position.x + drop.ox,
            Math.max(0.2, camera.position.y - 8 + drop.oy),
            camera.position.z + drop.oz
          );
          _dummy.rotation.set(0.08, 0, tilt);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          rainInst.setMatrixAt(r, _dummy.matrix);
        }
        rainInst.instanceMatrix.needsUpdate = true;
      }

      if (isStorm) {
        stormNextFlashIn -= dt;
        if (stormNextFlashIn <= 0) {
          stormFlashTimer = 0.24;
          stormNextFlashIn = 4.5 + Math.random() * 6.5;
        }
        if (stormFlashTimer > 0) {
          stormFlashTimer = Math.max(0, stormFlashTimer - dt);
          const pulse = Math.sin((stormFlashTimer / 0.24) * Math.PI);
          sun.intensity = sunIntensity + pulse * 2.6;
          hemi.intensity = hemiIntensity + pulse * 0.9;
        } else {
          sun.intensity = sunIntensity;
          hemi.intensity = hemiIntensity;
        }
      }

      if (curPhase === 'ready') {
        playerCar.canopyMesh.visible = true;
        camera.up.set(0, 1, 0);
        const orbitAngle = now * 0.00035;
        _camDesired.set(
          sim.x + Math.sin(orbitAngle) * 9.8,
          sim.y + 3.3,
          sim.z + Math.cos(orbitAngle) * 9.8
        );
        camera.position.lerp(_camDesired, 1 - Math.exp(-4 * dt));
        camera.lookAt(sim.x, sim.y + 0.95, sim.z);
        driftAudio.updateTelemetry(soundRef.current, false, 0, 0);
      } else if (curPhase === 'running' && !sim.finished) {
        if (sim.countdownRemaining > 0) {
          sim.countdownRemaining = Math.max(0, sim.countdownRemaining - dt);
        }
        const curCountdownSec = Math.ceil(sim.countdownRemaining);
        if (curCountdownSec !== sim.lastCountdownSec) {
          if (curCountdownSec === 3 || curCountdownSec === 2 || curCountdownSec === 1) {
            driftAudio.playCountdown(soundRef.current, curCountdownSec);
          } else if (curCountdownSec === 0 && sim.lastCountdownSec > 0) {
            driftAudio.playCountdown(soundRef.current, 'go');
            sim.goFlashTimer = 0.95;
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
            sm.emissiveIntensity = i < litCount ? 1.25 : 0.15;
          } else if (sim.goFlashTimer > 0) {
            sm.emissive.setHex(0x10b981);
            sm.emissiveIntensity = 1.3;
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

        const digitalSteer = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
        const rawSteer =
          Math.abs(inp.steerAxis) > 0.02
            ? Math.max(-1, Math.min(1, inp.steerAxis * steerSensRef.current))
            : digitalSteer * Math.min(1.2, steerSensRef.current);
        const steerInput = Math.max(-1.15, Math.min(1.15, rawSteer));
        const targetSteer = steerInput * (inp.handbrake ? 0.56 : 0.42);
        sim.steerAngle = THREE.MathUtils.damp(sim.steerAngle, targetSteer, 13, dt);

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
        if (draftingNow && raceLive) {
          sim.bankedDriftScore += Math.round(45 * dt);
        }

        const usingNitro = raceLive && inp.nitro && sim.nitro > 2 && totalSpeed > 4;
        if (usingNitro) {
          sim.nitro = Math.max(0, sim.nitro - 25 * dt);
        } else {
          sim.nitro = Math.min(100, sim.nitro + (draftingNow ? 21 : 9) * dt);
        }

        const boostMult =
          usingNitro || sim.padBoostTimer > 0 ? 1.32 : draftingNow ? 1.14 : 1.0;
        const maxSpd = 72 * boostMult;

        if (raceLive) {
          if (inp.throttle) {
            // Progressive GT3 torque curve: smooth, controllable launch tapering gently near Vmax
            const speedFrac = Math.min(1, Math.max(0, fwdSpeed) / maxSpd);
            const accel = 28 * (1.15 - 0.45 * speedFrac) * boostMult;
            sim.vx += fx * accel * dt;
            sim.vz += fz * accel * dt;
          }
          if (inp.brake) {
            if (fwdSpeed > 2.5) {
              sim.vx -= fx * 54 * dt;
              sim.vz -= fz * 54 * dt;
            } else {
              sim.vx -= fx * 20 * dt;
              sim.vz -= fz * 20 * dt;
            }
          }

          const speedFactor = Math.min(1, totalSpeed / 10);
          const sign = fwdSpeed >= -0.5 ? 1 : -1;
          const turnRate = (inp.handbrake ? 2.85 : 2.35) * steerInput * speedFactor * sign;
          sim.yaw += turnRate * dt;

          const newFx = Math.sin(sim.yaw);
          const newFz = Math.cos(sim.yaw);
          const newRx = newFz;
          const newRz = -newFx;

          const fComp = sim.vx * newFx + sim.vz * newFz;
          const lComp = sim.vx * newRx + sim.vz * newRz;
          // High-grip GT circuit cornering by default; hold handbrake for tight-hairpin slide (slight wet slip)
          const wetGripMul = isStorm ? 0.8 : isRain ? 0.86 : 1.0;
          const latGrip = (inp.handbrake ? 3.1 : 10.8) * wetGripMul;
          const dampedLat = lComp * Math.exp(-latGrip * dt);

          const clampedFwd = Math.max(-22, Math.min(maxSpd, fComp));
          sim.vx = newFx * clampedFwd + newRx * dampedLat;
          sim.vz = newFz * clampedFwd + newRz * dampedLat;

          const drag = Math.exp(-0.34 * dt);
          sim.vx *= drag;
          sim.vz *= drag;
        }

        sim.x += sim.vx * dt;
        sim.z += sim.vz * dt;

        // Track Projection, 3D Elevation Follow & Guardrail Collision
        const proj = projectOntoTrack(pts, sim.x, sim.z);
        const curT = proj.closestIndex / N;
        const playerLateralOffset =
          (sim.x - proj.point.x) * proj.point.nx + (sim.z - proj.point.z) * proj.point.nz;
        const offTrack = proj.dist > hw + 0.6;
        const targetGroundY = offTrack
          ? world.sampleTerrainHeight(sim.x, sim.z) + 0.06
          : proj.point.y;
        sim.y = THREE.MathUtils.damp(sim.y, targetGroundY, 16, dt);

        const carFacingSlope =
          (fx * proj.point.tx + fz * proj.point.tz) * proj.point.ty;
        const targetSlopePitch = offTrack
          ? 0
          : -Math.asin(THREE.MathUtils.clamp(carFacingSlope, -0.35, 0.35));
        sim.slopePitch = THREE.MathUtils.damp(sim.slopePitch, targetSlopePitch, 10, dt);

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
              spawnSpark(sim.x, sim.y, sim.z, sim.vx, sim.vz);
              spawnSpark(sim.x, sim.y, sim.z, sim.vx, sim.vz);
            }
            if (vn > 11) {
              driftAudio.playCrash(soundRef.current);
              sim.activeDriftPts = 0;
              sim.driftDuration = 0;
              sim.driftMultiplier = 1;
            }
          }
        }

        // Smart Tactical AI Rivals: Out-In-Out Apexing, Slipstream Hunting, Blocking, Nitro Strategy & Separation
        const playerProgress =
          (sim.lap - 1) + (sim.furthestCheckpoint === 0 && curT > 0.85 ? curT - 1 : curT);

        let aheadRivals = 0;
        const rivalBlips: DriftRacerBlip[] = [];
        let overtakerName = '';

        for (let rIdx = 0; rIdx < rivals.length; rIdx++) {
          const rv = rivals[rIdx];
          if (raceLive) {
            if (rv.padBoost > 0) rv.padBoost = Math.max(0, rv.padBoost - dt);
            if (rv.laneCommitTimer > 0) rv.laneCommitTimer = Math.max(0, rv.laneCommitTimer - dt);

            const pIdx = Math.floor(rv.t * N) % N;
            const pPrev = pts[(pIdx - 5 + N) % N];
            const pNow = pts[pIdx];
            const pNear = pts[(pIdx + 5) % N];
            const pMid = pts[(pIdx + 12) % N];
            const pFar = pts[(pIdx + 20) % N];

            const nearCross = pNow.tx * pNear.tz - pNow.tz * pNear.tx;
            const midCross = pNear.tx * pMid.tz - pNear.tz * pMid.tx;
            const prevCross = pPrev.tx * pNow.tz - pPrev.tz * pNow.tx;
            const nearSharp = 1 - (pNow.tx * pNear.tx + pNow.tz * pNear.tz);
            const midSharp = 1 - (pNear.tx * pMid.tx + pNear.tz * pMid.tz);
            const farSharp = 1 - (pMid.tx * pFar.tx + pMid.tz * pFar.tz);
            const prevSharp = 1 - (pPrev.tx * pNow.tx + pPrev.tz * pNow.tz);

            // 1. Out-In-Out GT3 Racing Line (setup wide -> clip inside apex -> track out on exit)
            let desiredLane = rv.preferredOffset * 0.35;
            if (nearSharp > 0.018) {
              const insideDir = nearCross >= 0 ? 1 : -1;
              desiredLane = insideDir * (hw * 0.62 * rv.apexSkill);
            } else if (midSharp > 0.022) {
              const insideDirMid = midCross >= 0 ? 1 : -1;
              desiredLane = -insideDirMid * (hw * 0.56);
            } else if (prevSharp > 0.022) {
              const insideDirPrev = prevCross >= 0 ? 1 : -1;
              desiredLane = -insideDirPrev * (hw * 0.52);
            }

            // 2. Active Nitro Cell & Boost Pad awareness (steer for cells ahead, collect on contact)
            for (const cell of world.nitroCellMeshes) {
              if (cell.cooldown <= 0) {
                const dxC = cell.x - rv.x;
                const dzC = cell.z - rv.z;
                const distC = Math.hypot(dxC, dzC);
                if (distC < 3.2) {
                  cell.cooldown = 5.0;
                  cell.group.visible = false;
                  rv.nitro = Math.min(100, rv.nitro + 30);
                  break;
                }
                const fwdC = dxC * pNow.tx + dzC * pNow.tz;
                if (fwdC > 2 && fwdC < 26) {
                  const cellProj = (cell.x - pNow.x) * pNow.nx + (cell.z - pNow.z) * pNow.nz;
                  if (Math.abs(cellProj) < hw - 1.5) {
                    desiredLane = THREE.MathUtils.clamp(cellProj, -(hw - 2.0), hw - 2.0);
                    break;
                  }
                }
              }
            }
            for (const pad of world.boostPadPoints) {
              if (Math.hypot(rv.x - pad.x, rv.z - pad.z) < 4.2 && rv.padBoost <= 0.1) {
                rv.padBoost = 1.08;
                rv.nitro = Math.min(100, rv.nitro + 18);
              }
            }

            // 3. Slipstream Drafting, Committed Overtakes & Inside-Line Defensive Blocking
            let draftingNow = false;
            let overtakeBoost = 1.0;

            const evaluateCarInteraction = (otherT: number, otherLane: number, otherSpeed: number, isPlayerCar: boolean) => {
              let dtAhead = otherT - rv.t;
              if (dtAhead > 0.5) dtAhead -= 1;
              if (dtAhead < -0.5) dtAhead += 1;
              const distSigned = dtAhead * totalLength;

              // Car ahead: tuck into slipstream first, then pull out decisively to pass
              if (distSigned > 2.0 && distSigned < 28) {
                const latDiff = Math.abs(otherLane - rv.currentLane);
                if (distSigned > 11.5 && nearSharp < 0.022 && latDiff < 3.4) {
                  // Slipstream tuck directly behind lead car
                  desiredLane = THREE.MathUtils.clamp(otherLane, -(hw - 2.0), hw - 2.0);
                  draftingNow = true;
                  overtakeBoost = Math.max(overtakeBoost, 1.1);
                } else if (distSigned <= 14.5 && (rv.speed > otherSpeed - 2.5 || rv.aggression > 0.78)) {
                  // Pull out to pass on the side with more room
                  if (rv.laneCommitTimer <= 0) {
                    const leftSpace = (hw - 1.8) + otherLane;
                    const rightSpace = (hw - 1.8) - otherLane;
                    rv.passSide = rightSpace >= leftSpace ? 1 : -1;
                    rv.laneCommitTimer = 1.1;
                  }
                  const passTarget = otherLane + rv.passSide * 3.9;
                  desiredLane = THREE.MathUtils.clamp(passTarget, -(hw - 1.85), hw - 1.85);
                  overtakeBoost = Math.max(overtakeBoost, 1.06 + rv.aggression * 0.04);
                }
              }

              // Player closing behind rival: hold defensive inside line if aggressive defender
              if (isPlayerCar && distSigned < -2.2 && distSigned > -18 && totalSpeed > rv.speed - 2) {
                if (midSharp > 0.018) {
                  const insideDirMid = midCross >= 0 ? 1 : -1;
                  desiredLane = THREE.MathUtils.clamp(
                    insideDirMid * (hw * 0.44 * rv.defense),
                    -(hw - 2.1),
                    hw - 2.1
                  );
                } else if (rv.defense > 0.78 && Math.abs(otherLane - rv.currentLane) < 4.5) {
                  // Subtle mirror defense (capped safely inside road)
                  desiredLane = THREE.MathUtils.clamp(otherLane * 0.65, -(hw * 0.55), hw * 0.55);
                }
              }
            };

            evaluateCarInteraction(curT, playerLateralOffset, totalSpeed, true);
            for (let oIdx = 0; oIdx < rivals.length; oIdx++) {
              if (oIdx !== rIdx) {
                evaluateCarInteraction(rivals[oIdx].t, rivals[oIdx].currentLane, rivals[oIdx].speed, false);
              }
            }
            rv.isDrafting = draftingNow;

            // 4. Tactical AI Nitro Tank Management
            if (rv.usingNitro) {
              rv.nitro = Math.max(0, rv.nitro - 26 * dt);
              if (rv.nitro <= 4 || nearSharp > 0.032) {
                rv.usingNitro = false;
              }
            } else {
              rv.nitro = Math.min(100, rv.nitro + (draftingNow ? 16 : 7.5) * dt);
              const clearStraight = nearSharp < 0.015 && midSharp < 0.02;
              const passingSprint = overtakeBoost > 1.05 && rv.nitro >= 26 && nearSharp < 0.025;
              if ((clearStraight && rv.nitro >= diffNitroThresh) || passingSprint) {
                rv.usingNitro = true;
              }
            }

            // Smooth lateral steering into target racing/overtake lane
            desiredLane = THREE.MathUtils.clamp(desiredLane + rv.bumpOffset, -(hw - 1.85), hw - 1.85);
            rv.currentLane = THREE.MathUtils.damp(rv.currentLane, desiredLane, 4.8, dt);
            rv.bumpOffset = THREE.MathUtils.damp(rv.bumpOffset, 0, 3.0, dt);

            // 5. Predictive Multi-Horizon Braking + Fair Pack Pacing + Boosts
            const combinedSharp = Math.max(nearSharp * 1.45, midSharp * 1.15, farSharp * 0.72);
            const cornerFactor = Math.max(diffCornerMin, 1 - combinedSharp * (2.5 - rv.apexSkill * 0.4));

            const rivalProgress = (rv.lap - 1) + rv.t;
            const gap = playerProgress - rivalProgress;
            const rubberBand = THREE.MathUtils.clamp(1 + gap * 0.25, diffRubberMin, diffRubberMax);
            const padMult = rv.padBoost > 0 ? 1.24 : rv.usingNitro ? 1.2 : 1.0;

            const targetSpd = rv.baseSpeed * cornerFactor * rubberBand * overtakeBoost * padMult;
            rv.isBraking = targetSpd < rv.speed - 2.1;
            const accelRate = rv.usingNitro || rv.padBoost > 0 ? 2.4 : 1.55;
            rv.speed = THREE.MathUtils.damp(rv.speed, targetSpd, rv.isBraking ? 4.8 : accelRate, dt);

            rv.t += (rv.speed * dt) / totalLength;
            if (rv.t >= 1) {
              rv.t -= 1;
              rv.lap += 1;
            }

            const fIdx = rv.t * N;
            const i0 = Math.floor(fIdx) % N;
            const i1 = (i0 + 1) % N;
            const alpha = fIdx - Math.floor(fIdx);
            const pt0 = pts[i0];
            const pt1 = pts[i1];

            const px = pt0.x + (pt1.x - pt0.x) * alpha;
            const py = pt0.y + (pt1.y - pt0.y) * alpha;
            const pz = pt0.z + (pt1.z - pt0.z) * alpha;
            const pnx = pt0.nx + (pt1.nx - pt0.nx) * alpha;
            const pnz = pt0.nz + (pt1.nz - pt0.nz) * alpha;
            const ptx = pt0.tx + (pt1.tx - pt0.tx) * alpha;
            const pty = pt0.ty + (pt1.ty - pt0.ty) * alpha;
            const ptz = pt0.tz + (pt1.tz - pt0.tz) * alpha;

            rv.x = px + pnx * rv.currentLane;
            rv.y = py;
            rv.z = pz + pnz * rv.currentLane;
            rv.pitch = THREE.MathUtils.damp(
              rv.pitch,
              -Math.asin(THREE.MathUtils.clamp(pty, -0.35, 0.35)),
              10,
              dt
            );

            // Crisp GT cornering attitude with slight load transfer + smoke on tight hairpins
            const driftSlip = nearSharp > 0.04 ? Math.sign(nearCross) * Math.min(0.12, nearSharp * 1.05) : 0;
            if (nearSharp > 0.048 && rv.speed > 34 && Math.random() < (isSoftwareGl ? 0.15 : 0.35)) {
              spawnSmoke(rv.x, rv.y, rv.z, ptx * rv.speed, ptz * rv.speed);
            }
            const targetYaw = Math.atan2(ptx, ptz) + driftSlip;
            let yawDiff = targetYaw - rv.yaw;
            while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
            while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
            rv.yaw += yawDiff * Math.min(1, 10 * dt);

            rv.wheelRoll += rv.speed * dt * 2.4;
            for (const w of rv.rig.wheels) w.rotation.x = rv.wheelRoll;
            for (const sp of rv.rig.frontSteerPivots) sp.rotation.y = yawDiff * 1.9;
            rv.rig.bodyPivot.rotation.z = THREE.MathUtils.damp(
              rv.rig.bodyPivot.rotation.z,
              -yawDiff * 0.42,
              8,
              dt
            );
            rv.rig.brakeMat.emissiveIntensity = rv.isBraking ? 1.05 : 0.32;
            const flameOn = rv.padBoost > 0 || rv.usingNitro;
            for (const fl of rv.rig.flames) {
              fl.visible = flameOn;
              if (flameOn) fl.scale.y = 0.8 + Math.random() * 0.45;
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
                spawnSpark((sim.x + rv.x) * 0.5, (sim.y + rv.y) * 0.5, (sim.z + rv.z) * 0.5, sim.vx, sim.vz);
              }
            }
          }

          const rivalProgress = (rv.lap - 1) + rv.t;
          if (rivalProgress > playerProgress) {
            aheadRivals += 1;
            if (!overtakerName && rivalProgress - playerProgress < 0.012) {
              overtakerName = rv.name;
            }
          }
          rivalBlips.push({
            x: rv.x,
            z: rv.z,
            color: rv.color,
            name: rv.name,
            isBoosting: rv.usingNitro || rv.padBoost > 0,
          });
        }

        // Rival-vs-Rival bumper separation so AI pack battles cleanly side-by-side
        for (let a = 0; a < rivals.length; a++) {
          for (let b = a + 1; b < rivals.length; b++) {
            const ra = rivals[a];
            const rb = rivals[b];
            const dx = ra.x - rb.x;
            const dz = ra.z - rb.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.01 && d < 2.65) {
              const push = (2.65 - d) * 0.5;
              const ptA = pts[Math.floor(ra.t * N) % N];
              const latSign = (dx * ptA.nx + dz * ptA.nz) >= 0 ? 1 : -1;
              ra.bumpOffset += latSign * push * 0.85;
              rb.bumpOffset -= latSign * push * 0.85;
              ra.x += (dx / d) * push * 0.5;
              ra.z += (dz / d) * push * 0.5;
              rb.x -= (dx / d) * push * 0.5;
              rb.z -= (dz / d) * push * 0.5;
            }
          }
        }

        for (let rIdx = 0; rIdx < rivals.length; rIdx++) {
          const rv = rivals[rIdx];
          rv.rig.root.position.set(rv.x, rv.y, rv.z);
          rv.rig.root.rotation.order = 'YXZ';
          rv.rig.root.rotation.y = rv.yaw;
          rv.rig.root.rotation.x = rv.pitch;
        }

        // Compute live sorted race classification & gaps
        progEntries[0].idx = -1;
        progEntries[0].prog = playerProgress;
        for (let i = 0; i < rivals.length; i++) {
          progEntries[i + 1].idx = i;
          progEntries[i + 1].prog = (rivals[i].lap - 1) + rivals[i].t;
        }
        progEntries.sort((a, b) => b.prog - a.prog);
        const leadProg = progEntries[0].prog;
        for (let s = 0; s < progEntries.length; s++) {
          const entry = progEntries[s];
          const gapMeters = Math.max(0, (leadProg - entry.prog) * totalLength);
          const gapSec = Number((gapMeters / 54).toFixed(1));
          const target = standingsBuf[s];
          if (entry.idx === -1) {
            target.id = 'player';
            target.name = 'You';
            target.color = livery.accentHex;
            target.position = s + 1;
            target.isPlayer = true;
            target.gapSec = gapSec;
            target.isBoosting = usingNitro || sim.padBoostTimer > 0;
          } else {
            const rv = rivals[entry.idx];
            target.id = rv.id;
            target.name = rv.name;
            target.color = rv.color;
            target.position = s + 1;
            target.isPlayer = false;
            target.gapSec = gapSec;
            target.isBoosting = rv.usingNitro || rv.padBoost > 0;
          }
        }

        sim.position = 1 + aheadRivals;
        if (raceLive && sim.totalRaceMs > 1800) {
          if (sim.position < sim.prevPosition) {
            triggerCallout(`OVERTAKE · P${sim.position}!`, 'pass');
          } else if (sim.position > sim.prevPosition && overtakerName) {
            triggerCallout(`PASSED BY ${overtakerName.toUpperCase()}`, 'apex');
          }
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

        // Corner Apex Racing Zones Check (Clean Apex = +10% Nitro & Race Points!)
        let insideApex = false;
        for (const az of world.apexZonePoints) {
          const dZone = Math.hypot(sim.x - az.x, sim.z - az.z);
          if (dZone < 13.5) {
            insideApex = true;
            az.mat.emissiveIntensity = 0.95 + Math.sin(now * 0.012) * 0.15;
          } else {
            az.mat.emissiveIntensity = 0.55;
          }
        }
        sim.inApexZone = insideApex;
        if (raceLive && insideApex && !offTrack && totalSpeed > 18 && sim.apexCalloutCooldown <= 0) {
          sim.nitro = Math.min(100, sim.nitro + 10);
          sim.bankedDriftScore += 150;
          triggerCallout('PERFECT APEX · +10% NITRO', 'apex');
          driftAudio.playApex(soundRef.current);
          sim.apexCalloutCooldown = 2.8;
        }

        // Optional Handbrake Slide Style Bonus + Tire Smoke & Asphalt Skidmarks
        const slipRatio = totalSpeed > 15 ? Math.abs(latSpeed) / totalSpeed : 0;
        if (raceLive && slipRatio > 0.26 && !offTrack) {
          sim.isDrifting = true;
          sim.driftDuration += dt;
          sim.driftMultiplier = Math.min(5, 1 + Math.floor(sim.driftDuration / 1.3));
          const zoneBonus = insideApex ? 2 : 1;
          sim.activeDriftPts += Math.round(totalSpeed * slipRatio * 42 * zoneBonus * dt);

          const rearX = sim.x - fx * 1.42;
          const rearZ = sim.z - fz * 1.42;
          const lx = rearX - rx * 1.02;
          const lz = rearZ - rz * 1.02;
          const rwx = rearX + rx * 1.02;
          const rwz = rearZ + rz * 1.02;

          if (Math.random() < (isSoftwareGl ? 0.45 : 0.85)) {
            spawnSmoke(lx, sim.y, lz, sim.vx, sim.vz);
            spawnSmoke(rwx, sim.y, rwz, sim.vx, sim.vz);
          }
          if (sim.driftMultiplier >= 2 && Math.random() < 0.4) {
            spawnSpark(Math.random() > 0.5 ? lx : rwx, sim.y, Math.random() > 0.5 ? lz : rwz, sim.vx, sim.vz);
          }

          skidAccum += totalSpeed * dt;
          if (skidAccum >= 1.15) {
            skidAccum = 0;
            const slipYaw = Math.atan2(sim.vx, sim.vz);
            for (const [sx, sz] of [
              [lx, lz],
              [rwx, rwz],
            ]) {
              _dummy.position.set(sx, sim.y + 0.032, sz);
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

        // Wet Tire Water Spray behind high-speed wheels in Rain/Storm
        if (raceLive && isWet && !offTrack && totalSpeed > 26 && Math.random() < (isSoftwareGl ? 0.25 : 0.65)) {
          const rearX = sim.x - fx * 1.48;
          const rearZ = sim.z - fz * 1.48;
          spawnSmoke(rearX - rx * 1.0, sim.y, rearZ - rz * 1.0, sim.vx * 0.4, sim.vz * 0.4);
          spawnSmoke(rearX + rx * 1.0, sim.y, rearZ + rz * 1.0, sim.vx * 0.4, sim.vz * 0.4);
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
                standings: standingsBuf.map((s) => ({ ...s })),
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

        // Visual Player Car Articulation + Live Cockpit Steering Wheel & Shift LEDs
        const speedKmh = Math.round(totalSpeed * 3.15);
        const gear = Math.min(6, Math.max(1, Math.ceil((speedKmh + 5) / 38)));
        const liveRpm = Math.min(1, ((speedKmh % 38) / 38) * 0.72 + (inp.throttle ? 0.28 : 0.08));

        if (!raceLive) {
          const targetGridRev = inp.throttle
            ? 0.72 + Math.sin(now * 0.028) * 0.11
            : 0.18 + Math.sin(now * 0.011) * 0.025;
          sim.gridRev = THREE.MathUtils.damp(sim.gridRev, targetGridRev, inp.throttle ? 9 : 6, dt);
        } else {
          if (gear !== sim.prevGear) {
            driftAudio.playGearShift(soundRef.current, gear > sim.prevGear);
            sim.prevGear = gear;
          }
        }
        const rpmRatio = raceLive ? liveRpm : sim.gridRev;

        const curbRumbleY = offTrack && totalSpeed > 8 ? Math.sin(now * 0.08) * 0.025 : 0;
        playerCar.root.position.set(sim.x, sim.y + curbRumbleY, sim.z);
        playerCar.root.rotation.order = 'YXZ';
        playerCar.root.rotation.y = sim.yaw;
        playerCar.root.rotation.x = sim.slopePitch;
        sim.bodyRoll = THREE.MathUtils.damp(sim.bodyRoll, -latSpeed * 0.0085, 9, dt);
        sim.bodyPitch = THREE.MathUtils.damp(
          sim.bodyPitch,
          !raceLive
            ? inp.throttle
              ? -0.008
              : 0
            : inp.brake
              ? 0.04
              : inp.throttle
                ? -0.022
                : 0,
          9,
          dt
        );
        playerCar.bodyPivot.rotation.z = sim.bodyRoll;
        playerCar.bodyPivot.rotation.x = sim.bodyPitch;

        if (playerCar.steeringWheelPivot) {
          playerCar.steeringWheelPivot.rotation.z = -sim.steerAngle * 2.5;
        }
        for (let i = 0; i < playerCar.shiftLightMats.length; i++) {
          const threshold = 0.35 + i * 0.14;
          playerCar.shiftLightMats[i].emissiveIntensity = rpmRatio >= threshold ? 0.85 : 0.1;
        }

        for (const p of playerCar.frontSteerPivots) p.rotation.y = sim.steerAngle;
        sim.wheelRoll += fwdSpeed * dt * 2.5;
        for (const w of playerCar.wheels) w.rotation.x = sim.wheelRoll;

        playerCar.brakeMat.emissiveIntensity = inp.brake ? 1.05 : 0.32;
        const showFlame = usingNitro || sim.padBoostTimer > 0;
        if (usingNitro && !sim.wasBoosting) {
          driftAudio.playBoost(soundRef.current);
        }
        sim.wasBoosting = usingNitro;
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
            const gProj = projectOntoTrack(pts, gx, gz);
            ghostCar.root.visible = true;
            ghostCar.root.position.set(gx, gProj.point.y, gz);
            ghostCar.root.rotation.y = gyaw;
          } else if (idx === -1) {
            const last = gSamples[gSamples.length - 1];
            gx = last.x;
            gz = last.z;
            const gProj = projectOntoTrack(pts, gx, gz);
            ghostCar.root.position.set(last.x, gProj.point.y, last.z);
            ghostCar.root.rotation.y = last.yaw;
          }
        }

        // Dynamic Camera Tracking (Chase, First-Person Cockpit, Wide Action, Hood) + Speed FOV
        const camMode = cameraModeRef.current;
        playerCar.canopyMesh.visible = camMode !== 'cockpit';
        const speedRatio = Math.min(1, totalSpeed / 78);
        const baseFov = camMode === 'cockpit' ? 72 : camMode === 'hood' ? 68 : 61;
        const targetFov =
          baseFov +
          speedRatio * 7 +
          (showFlame ? 6 : draftingNow ? 3.5 : 0);
        if (Math.abs(targetFov - camera.fov) > 0.06) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
          camera.updateProjectionMatrix();
        }

        const totalPitch = sim.slopePitch + sim.bodyPitch;
        if (camMode === 'cockpit') {
          // True First-Person Driver Eye View inside Hollowed GT3 Cockpit
          const driverLocalX = 0.28;
          const driverLocalZ = -0.05;
          const eyeX = sim.x + fx * driverLocalZ + rx * driverLocalX;
          const eyeZ = sim.z + fz * driverLocalZ + rz * driverLocalX;
          const eyeY = sim.y + 1.11 + curbRumbleY * 0.6;

          const lookYaw = sim.yaw + sim.steerAngle * 0.18;
          const lfx = Math.sin(lookYaw);
          const lfz = Math.cos(lookYaw);

          camera.position.set(eyeX, eyeY, eyeZ);
          camera.up.set(
            rx * Math.sin(-sim.bodyRoll * 0.45),
            Math.cos(sim.bodyRoll * 0.45),
            rz * Math.sin(-sim.bodyRoll * 0.45)
          );
          _lookTarget.set(
            eyeX + lfx * 30,
            sim.y + 0.92 - totalPitch * 28.0,
            eyeZ + lfz * 30
          );
          camera.lookAt(_lookTarget);
        } else if (camMode === 'hood') {
          camera.up.set(0, 1, 0);
          _camDesired.set(sim.x + fx * 0.72, sim.y + 1.48 + curbRumbleY, sim.z + fz * 0.72);
          _lookTarget.set(sim.x + fx * 28, sim.y + 1.08 - sim.slopePitch * 26.0, sim.z + fz * 28);
          camera.position.lerp(_camDesired, 1 - Math.exp(-28 * dt));
          camera.lookAt(_lookTarget);
        } else if (camMode === 'drift') {
          camera.up.set(0, 1, 0);
          const velAngle = totalSpeed > 6 ? Math.atan2(sim.vx, sim.vz) : sim.yaw;
          const blendedYaw = sim.yaw * 0.45 + velAngle * 0.55;
          _camDesired.set(
            sim.x - Math.sin(blendedYaw) * 10.6,
            sim.y + 4.15,
            sim.z - Math.cos(blendedYaw) * 10.6
          );
          _lookTarget.set(
            sim.x + Math.sin(blendedYaw) * 9.5,
            sim.y + 1.2,
            sim.z + Math.cos(blendedYaw) * 9.5
          );
          camera.position.lerp(_camDesired, 1 - Math.exp(-8 * dt));
          camera.lookAt(_lookTarget);
        } else {
          camera.up.set(0, 1, 0);
          _camDesired.set(sim.x - fx * 9.6, sim.y + 3.85, sim.z - fz * 9.6);
          _lookTarget.set(sim.x + fx * 12, sim.y + 1.15 - sim.slopePitch * 10.0, sim.z + fz * 12);
          camera.position.lerp(_camDesired, 1 - Math.exp(-10 * dt));
          camera.lookAt(_lookTarget);
        }

        // Audio & Throttled React HUD Sync
        const slipAudio =
          raceLive && !offTrack && totalSpeed > 15
            ? Math.min(1, Math.max(0, (Math.abs(latSpeed) / totalSpeed - 0.18) * 1.9))
            : 0;
        driftAudio.updateTelemetry(soundRef.current, true, rpmRatio, slipAudio, {
          throttle: inp.throttle,
          speedRatio,
          boosting: showFlame,
          offTrack,
          revvingOnly: !raceLive,
        });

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
            countdownGo: sim.goFlashTimer > 0,
            playerX: sim.x,
            playerZ: sim.z,
            ghostX: gx,
            ghostZ: gz,
            rivals: rivalBlips,
            standings: standingsBuf.map((s) => ({ ...s })),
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
      for (const d of world.disposables) d.dispose();
      for (const d of playerCar.disposables) d.dispose();
      for (const d of ghostCar.disposables) d.dispose();
      for (const rv of rivals) {
        for (const d of rv.rig.disposables) d.dispose();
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
      skyTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [aiDifficulty, liveryId, runNonce, timeOfDay, trackId, weather]);

  return <div ref={mountRef} className="w-full h-full" />;
};
