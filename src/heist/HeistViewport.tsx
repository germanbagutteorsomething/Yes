import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { getRecommendedPixelRatio, shouldDisableHeavyPostFx } from '../utils/mobilePerf';
import {
  BLACK_MARKET_ITEMS,
  getHeistUpgradeStats,
  HEIST_GADGET_ORDER,
  HEIST_GADGETS,
  HEIST_VEHICLE_SPECS,
  HEIST_WEAPON_ORDER,
  HEIST_WEAPONS,
  type BlackMarketItemId,
  type HeistCameraMode,
  type HeistContractKind,
  type HeistCopClass,
  type HeistGadgetId,
  type HeistGadgetStateSnapshot,
  type HeistHudSnapshot,
  type HeistInputState,
  type HeistPhase,
  type HeistRunSummary,
  type HeistUpgrades,
  type HeistVehicleId,
  type HeistWeaponId,
  type HeistWeaponStateSnapshot,
} from '../types/heist';
import { heistAudio } from '../utils/heistAudio';
import {
  BLOCK_CENTERS,
  CITY_HALF_BOUND,
  generateCityLayout,
  getStreetNavWaypoint,
  METRO_LOOP_HALF,
  METRO_TRACK_Y,
  resolveCircleCityCollision,
  segmentIntersectsAabb,
  STREET_COORDS,
  type CityBuilding,
} from './cityLayout';
import {
  buildArmoredConvoyMesh,
  buildBlackMarketVanMesh,
  buildC4SatchelMesh,
  buildCopOfficerMesh,
  buildDistrictEnvironmentProps,
  buildElevatedMetroTrack,
  buildEmpRingMesh,
  buildEscapeBoatRig,
  buildExplosiveBarrelMesh,
  buildFirstPersonCockpitRig,
  buildFirstPersonWeaponRig,
  buildGetawayCarMesh,
  buildHeistBeaconMesh,
  buildMetroTrainRig,
  buildPayNSprayBayMesh,
  buildPickupMesh,
  buildPlayerRig,
  buildPoliceChopperMesh,
  buildPoliceVehicleMesh,
  buildRoadblockMesh,
  buildSmokeCloudMesh,
  buildStuntRampMesh,
  buildTrafficCarMesh,
  buildVaultPropRig,
  CITY_GROUND_SPAN,
  createBuildingFacadeTexture,
  createCityAsphaltTextures,
  createNightSkyDome,
  styleFirstPersonWeapon,
  type ArmoredConvoyRig,
  type CopOfficerRig,
  type GetawayCarRig,
  type HeistVaultPropRig,
  type PayNSprayRig,
  type PoliceVehicleRig,
  type RoadblockRig,
} from './heistModels';

interface HeistViewportProps {
  phase: HeistPhase;
  cameraMode: HeistCameraMode;
  runNonce: number;
  soundEnabled: boolean;
  upgrades: HeistUpgrades;
  inputRef: React.MutableRefObject<HeistInputState>;
  onHudUpdate: (hud: HeistHudSnapshot) => void;
  onRunEnded: (summary: HeistRunSummary) => void;
  onPauseRequest?: () => void;
  onCameraCycle?: () => void;
}

interface SimCar {
  id: number;
  kind: HeistVehicleId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  angVel: number;
  spinOutTimer: number;
  speed: number;
  steerAngle: number;
  wheelRoll: number;
  bodyPitch: number;
  bodyRoll: number;
  nitro: number;
  boosting: boolean;
  tireDamageSec: number;
  rampCooldownSec: number;
  hp: number;
  maxHp: number;
  rig: GetawayCarRig;
  destroyed: boolean;
}

interface SimTrafficCar {
  id: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  baseSpeed: number;
  wheelRoll: number;
  isTaxi: boolean;
  colorHex: number;
  turnCd: number;
  rig: GetawayCarRig;
}

interface SimSmokeCloud {
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  mesh: THREE.Group;
}

interface SimEmpWave {
  x: number;
  z: number;
  life: number;
  maxLife: number;
  maxRadius: number;
  mesh: THREE.Mesh;
}

interface SimC4Charge {
  active: boolean;
  x: number;
  y: number;
  z: number;
  stuckToConvoy: boolean;
  blinkTimer: number;
  mesh: THREE.Group;
}

interface SimRoadblock {
  id: number;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  triggered: boolean;
  rig: RoadblockRig;
}

interface SimConvoy {
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  waypointIdx: number;
  wheelRoll: number;
  hp: number;
  maxHp: number;
  ramCd: number;
  rig: ArmoredConvoyRig;
}

interface SimVaultProp {
  x: number;
  z: number;
  nodeHp: number[];
  rig: HeistVaultPropRig;
}

interface SimCopFoot {
  id: number;
  copClass: HeistCopClass;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  aimCharge: number; // used by snipers to lock-on with visible red laser
  strafeSign: number;
  flankAngle: number;
  burstLeft: number;
  reloadTimer: number;
  suppressedTimer: number;
  stunTimer: number;
  shieldDisabledTimer: number;
  walkPhase: number;
  rig: CopOfficerRig;
}

interface SimCopVehicle {
  id: number;
  kind: 'cruiser' | 'interceptor' | 'swat';
  tacticalRole: 'pursuit' | 'cutoff' | 'rammer';
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  angVel: number;
  spinOutTimer: number;
  empStunTimer: number;
  pitRewarded: boolean;
  speed: number;
  wheelRoll: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  ramCd: number;
  stuckTimer: number;
  reverseTimer: number;
  dropCd: number;
  rig: PoliceVehicleRig;
}

interface SimBarrel {
  id: string;
  x: number;
  z: number;
  hp: number;
  respawnCd: number;
  mesh: THREE.Group;
}

interface SimBullet {
  active: boolean;
  fromPlayer: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  critMul: number;
  splashRadius: number;
  life: number;
  color: number;
  scaleZ: number;
}

interface SimParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

interface SimPickup {
  id: number;
  kind: 'medkit' | 'armor' | 'weapon' | 'cash' | 'gold';
  weaponGrant?: HeistWeaponId;
  x: number;
  z: number;
  life: number;
  mesh: THREE.Group;
}

const MAX_BULLETS = 180;
const MAX_PARTICLES = 280;
const WEAPON_UNLOCK_ORDER: HeistWeaponId[] = [
  'pistol',
  'smg',
  'shotgun',
  'rifle',
  'sniper',
  'launcher',
];

function disposeObjectTree(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function getWantedFromHeat(heat: number): { stars: number; pct: number } {
  const thresholds = [0, 20, 95, 225, 430, 740];
  let stars = 0;
  for (let s = 1; s <= 5; s++) {
    if (heat >= thresholds[s]) stars = s;
  }
  if (stars >= 5) return { stars: 5, pct: 100 };
  const lo = thresholds[stars];
  const hi = thresholds[stars + 1];
  const pct = Math.max(0, Math.min(100, ((heat - lo) / (hi - lo)) * 100));
  return { stars, pct };
}

function sampleMetroLoopPoint(tNormalized: number): { x: number; z: number; yaw: number } {
  const t = ((tNormalized % 1) + 1) % 1;
  const h = METRO_LOOP_HALF;
  const seg = t * 4;
  if (seg < 1) {
    const f = seg;
    return { x: -h + f * 2 * h, z: -h, yaw: Math.PI / 2 };
  }
  if (seg < 2) {
    const f = seg - 1;
    return { x: h, z: -h + f * 2 * h, yaw: 0 };
  }
  if (seg < 3) {
    const f = seg - 2;
    return { x: h - f * 2 * h, z: h, yaw: -Math.PI / 2 };
  }
  const f = seg - 3;
  return { x: -h, z: h - f * 2 * h, yaw: Math.PI };
}

export const HeistViewport: React.FC<HeistViewportProps> = ({
  phase,
  cameraMode,
  runNonce,
  soundEnabled,
  upgrades,
  inputRef,
  onHudUpdate,
  onRunEnded,
  onPauseRequest,
  onCameraCycle,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<HeistPhase>(phase);
  const camModeRef = useRef<HeistCameraMode>(cameraMode);
  const soundRef = useRef<boolean>(soundEnabled);
  const upgradesRef = useRef<HeistUpgrades>(upgrades);
  const onHudRef = useRef(onHudUpdate);
  const onRunEndedRef = useRef(onRunEnded);
  const onPauseRef = useRef(onPauseRequest);
  const onCamCycleRef = useRef(onCameraCycle);
  const [contextLost, setContextLost] = useState(false);

  phaseRef.current = phase;
  camModeRef.current = cameraMode;
  soundRef.current = soundEnabled;
  upgradesRef.current = upgrades;
  onHudRef.current = onHudUpdate;
  onRunEndedRef.current = onRunEnded;
  onPauseRef.current = onPauseRequest;
  onCamCycleRef.current = onCameraCycle;

  const resetHookRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (runNonce > 0 && resetHookRef.current) {
      resetHookRef.current();
    }
  }, [runNonce]);

  useEffect(() => {
    if (phase !== 'playing' && document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
  }, [phase]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const gl = renderer.getContext();
    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      const rawRenderer = String(gl.getParameter(gl.RENDERER) || '');
      isSoftwareGl = /SwiftShader|llvmpipe|Software|SubZero/i.test(`${unmasked} ${rawRenderer}`);
    } catch {
      isSoftwareGl = false;
    }

    renderer.setPixelRatio(getRecommendedPixelRatio(isSoftwareGl, 2, 1.25));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 560);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    if (!isSoftwareGl) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f1e);
    scene.fog = new THREE.FogExp2(0x161124, 0.0048);

    const skyDome = createNightSkyDome();
    scene.add(skyDome);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || 800) / (container.clientHeight || 560),
      0.12,
      500
    );
    camera.position.set(0, 8, -12);
    scene.add(camera);

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!shouldDisableHeavyPostFx(isSoftwareGl)) {
      const initW = container.clientWidth || 800;
      const initH = container.clientHeight || 560;
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(getRecommendedPixelRatio(isSoftwareGl, 1.75, 1.25));
      composer.setSize(initW, initH);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(160, Math.floor(initW * 0.5)),
          Math.max(120, Math.floor(initH * 0.5))
        ),
        0.28,
        0.28,
        0.92
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    const fpWeaponRig = buildFirstPersonWeaponRig();
    fpWeaponRig.group.visible = false;
    camera.add(fpWeaponRig.group);

    const fpCockpitRig = buildFirstPersonCockpitRig();
    fpCockpitRig.group.visible = false;
    camera.add(fpCockpitRig.group);

    const hemi = new THREE.HemisphereLight(0x818cf8, 0x0f172a, 1.05);
    scene.add(hemi);

    const moonLight = new THREE.DirectionalLight(0xe0f2fe, 2.0);
    moonLight.position.set(36, 62, 28);
    if (!isSoftwareGl) {
      moonLight.castShadow = true;
      moonLight.shadow.mapSize.set(1024, 1024);
      moonLight.shadow.camera.near = 10;
      moonLight.shadow.camera.far = 160;
      const d = 56;
      moonLight.shadow.camera.left = -d;
      moonLight.shadow.camera.right = d;
      moonLight.shadow.camera.top = d;
      moonLight.shadow.camera.bottom = -d;
      moonLight.shadow.bias = -0.0005;
    }
    scene.add(moonLight);
    scene.add(moonLight.target);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 0.65);
    rimLight.position.set(-45, 28, -38);
    scene.add(rimLight);

    const flashLight = new THREE.PointLight(0xfbbf24, 0, 32, 2);
    flashLight.position.set(0, 2, 0);
    scene.add(flashLight);

    const sirenLight = new THREE.PointLight(0xef4444, 0, 30, 2);
    sirenLight.position.set(0, 2.6, 0);
    scene.add(sirenLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const asphaltTextures = createCityAsphaltTextures(maxAniso);
    const facadeTex = createBuildingFacadeTexture(maxAniso);

    const groundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(CITY_GROUND_SPAN, CITY_GROUND_SPAN),
      new THREE.MeshStandardMaterial({
        map: asphaltTextures.map,
        roughnessMap: asphaltTextures.roughnessMap,
        roughness: 0.85,
        metalness: 0.24,
        envMapIntensity: 1.6,
      })
    );
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = !isSoftwareGl;
    scene.add(groundMesh);

    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 760),
      new THREE.MeshStandardMaterial({ color: 0x060b14, roughness: 0.28, metalness: 0.6 })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.4;
    scene.add(outerGround);

    // City perimeter barriers (North, South, West concrete walls + East Harbor Quay guardrail)
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0x0f172a,
      roughness: 0.5,
      metalness: 0.4,
    });
    const borderSize = CITY_HALF_BOUND * 2 + 4;
    const borderN = new THREE.Mesh(new THREE.BoxGeometry(borderSize, 1.4, 2), curbMat);
    borderN.position.set(0, 0.7, -CITY_HALF_BOUND - 1);
    const borderS = borderN.clone();
    borderS.position.set(0, 0.7, CITY_HALF_BOUND + 1);
    const borderW = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, borderSize), curbMat);
    borderW.position.set(-CITY_HALF_BOUND - 1, 0.7, 0);
    const borderE = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.85, borderSize),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.6 })
    );
    borderE.position.set(CITY_HALF_BOUND + 0.8, 0.42, 0);
    scene.add(borderN, borderS, borderW, borderE);

    const layout = generateCityLayout();
    const buildings: CityBuilding[] = layout.buildings;

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();

    // Raised block curbs (excluding park & harbor so turf/concrete shows naturally)
    const sidewalkInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(42, 0.08, 42),
      new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.72, metalness: 0.14 }),
      16
    );
    sidewalkInst.receiveShadow = !isSoftwareGl;
    let swIdx = 0;
    for (let gx = 0; gx < BLOCK_CENTERS.length; gx++) {
      for (let gz = 0; gz < BLOCK_CENTERS.length; gz++) {
        if ((gx === 1 || gx === 2) && gz === 1) continue; // park lawn flush
        if (gx === 3 && (gz === 1 || gz === 2)) continue; // harbor dock flush
        dummy.position.set(BLOCK_CENTERS[gx], 0.04, BLOCK_CENTERS[gz]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sidewalkInst.setMatrixAt(swIdx++, dummy.matrix);
      }
    }
    sidewalkInst.count = swIdx;
    sidewalkInst.instanceMatrix.needsUpdate = true;
    sidewalkInst.computeBoundingSphere();
    scene.add(sidewalkInst);

    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const bMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      emissive: new THREE.Color(0xdbeafe),
      emissiveMap: facadeTex,
      emissiveIntensity: 0.65,
      roughness: 0.42,
      metalness: 0.34,
    });
    const buildingInst = new THREE.InstancedMesh(bGeo, bMat, buildings.length);
    buildingInst.castShadow = !isSoftwareGl;
    buildingInst.receiveShadow = !isSoftwareGl;

    const crownList = buildings.filter((b) => b.hasCrown);
    const crownInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.5, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      Math.max(1, crownList.length)
    );

    const neonSignInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.55, 0.25),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      buildings.length
    );

    const hvacList = buildings.filter((b) => b.h > 19);
    const hvacInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1.8, 1),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.5 }),
      Math.max(1, hvacList.length)
    );

    const spireList = buildings.filter((b) => b.h > 28);
    const spireInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.08, 0.18, 6.5, 6),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.8 }),
      Math.max(1, spireList.length)
    );

    let crownIdx = 0;
    let neonIdx = 0;
    let hvacIdx = 0;
    let spireIdx = 0;

    buildings.forEach((b, i) => {
      dummy.position.set(b.x, b.h / 2, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      buildingInst.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(b.colorHex).multiplyScalar(b.style === 'container' || b.style === 'low-cover' ? 1.05 : 1.35);
      buildingInst.setColorAt(i, tmpColor);

      if (b.style !== 'low-cover' && b.style !== 'container') {
        const faceZ = b.z >= 0 ? -1 : 1;
        dummy.position.set(b.x, 3.2, b.z + faceZ * (b.d * 0.5 + 0.14));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(Math.min(7.5, b.w * 0.62), 1, 1);
        dummy.updateMatrix();
        neonSignInst.setMatrixAt(neonIdx, dummy.matrix);
        tmpColor.setHex(b.accentHex).multiplyScalar(1.85);
        neonSignInst.setColorAt(neonIdx, tmpColor);
        neonIdx += 1;
      }

      if (b.hasCrown) {
        dummy.position.set(b.x, b.h + 0.25, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w * 0.94, 1, b.d * 0.94);
        dummy.updateMatrix();
        crownInst.setMatrixAt(crownIdx, dummy.matrix);
        tmpColor.setHex(b.accentHex).multiplyScalar(1.9);
        crownInst.setColorAt(crownIdx, tmpColor);
        crownIdx += 1;
      }

      if (b.h > 19) {
        dummy.position.set(b.x - b.w * 0.16, b.h + 0.9, b.z + b.d * 0.12);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w * 0.36, 1, b.d * 0.34);
        dummy.updateMatrix();
        hvacInst.setMatrixAt(hvacIdx++, dummy.matrix);
      }

      if (b.h > 28) {
        dummy.position.set(b.x + b.w * 0.18, b.h + 3.25, b.z - b.d * 0.15);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        spireInst.setMatrixAt(spireIdx++, dummy.matrix);
      }
    });
    buildingInst.instanceMatrix.needsUpdate = true;
    if (buildingInst.instanceColor) buildingInst.instanceColor.needsUpdate = true;
    buildingInst.computeBoundingSphere();

    crownInst.count = crownIdx;
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    crownInst.computeBoundingSphere();

    neonSignInst.count = neonIdx;
    neonSignInst.instanceMatrix.needsUpdate = true;
    if (neonSignInst.instanceColor) neonSignInst.instanceColor.needsUpdate = true;
    neonSignInst.computeBoundingSphere();

    hvacInst.count = hvacIdx;
    hvacInst.instanceMatrix.needsUpdate = true;
    hvacInst.computeBoundingSphere();

    spireInst.count = spireIdx;
    spireInst.instanceMatrix.needsUpdate = true;
    spireInst.computeBoundingSphere();

    scene.add(buildingInst, crownInst, neonSignInst, hvacInst, spireInst);

    // Harbor waterfront, Cranes, Sculpted Park Trees, District Landmarks
    buildDistrictEnvironmentProps(scene, buildings, layout.trees);

    // Elevated Metro Rail Viaduct & Moving 3-Car Express Train
    const metroTrack = buildElevatedMetroTrack();
    scene.add(metroTrack);
    const metroTrain = buildMetroTrainRig();
    scene.add(metroTrain.group);

    // 2 Pay-n-Spray Garage Bays
    const payNSprayRigs: PayNSprayRig[] = layout.payNSprays.map((site) => {
      const rig = buildPayNSprayBayMesh(site);
      scene.add(rig.group);
      return rig;
    });

    // 6 Stunt Jump Ramps
    for (const ramp of layout.stuntRamps) {
      scene.add(buildStuntRampMesh(ramp));
    }

    // Harbor Extraction Boat Dock
    const escapeBoatRig = buildEscapeBoatRig(layout.escapeBoat);
    scene.add(escapeBoatRig.group);

    // Black Market Supply Van
    const blackMarketRig = buildBlackMarketVanMesh(layout.blackMarketVan);
    scene.add(blackMarketRig.group);

    // Distant skyline outside city (W, N, S only so Harbor East view opens out over water!)
    const skylineDirs: Array<{ x: number; z: number; w: number; d: number; h: number }> = [];
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2;
      const rad = 165 + ((i * 23) % 34);
      const sx = Math.cos(ang) * rad;
      const sz = Math.sin(ang) * rad;
      if (sx > 125) continue; // open East ocean horizon
      skylineDirs.push({
        x: sx,
        z: sz,
        w: 13 + ((i * 17) % 10),
        d: 13 + ((i * 13) % 10),
        h: 26 + ((i * 29) % 48),
      });
    }
    const skylineInst = new THREE.InstancedMesh(
      bGeo,
      new THREE.MeshStandardMaterial({
        map: facadeTex,
        emissive: new THREE.Color(0x93c5fd),
        emissiveMap: facadeTex,
        emissiveIntensity: 0.42,
        roughness: 0.65,
        metalness: 0.25,
      }),
      Math.max(1, skylineDirs.length)
    );
    skylineDirs.forEach((s, i) => {
      dummy.position.set(s.x, s.h / 2 - 0.3, s.z);
      dummy.rotation.set(0, i * 0.25, 0);
      dummy.scale.set(s.w, s.h, s.d);
      dummy.updateMatrix();
      skylineInst.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(i % 2 === 0 ? 0x131d31 : 0x1b1930);
      skylineInst.setColorAt(i, tmpColor);
    });
    skylineInst.instanceMatrix.needsUpdate = true;
    if (skylineInst.instanceColor) skylineInst.instanceColor.needsUpdate = true;
    skylineInst.computeBoundingSphere();
    scene.add(skylineInst);

    const poleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.09, 0.12, 4.6, 6),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.4 }),
      layout.lamps.length
    );
    const bulbInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.42, 0.14, 0.42),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.75, 1.35) }),
      layout.lamps.length
    );
    layout.lamps.forEach((lamp, i) => {
      dummy.position.set(lamp.x, 2.3, lamp.z);
      dummy.rotation.set(0, lamp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(lamp.x, 4.62, lamp.z);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    bulbInst.computeBoundingSphere();
    scene.add(poleInst, bulbInst);

    // Intersection Traffic Signals
    const sigCoords = [-58, 0, 58];
    const sigCount = sigCoords.length * sigCoords.length;
    const sigPoleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.08, 0.1, 4.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.35 }),
      sigCount
    );
    const sigHeadInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.38, 1.05, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.6 }),
      sigCount
    );
    const sigLensInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.42, 0.24, 0.42),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      sigCount
    );
    let sigIdx = 0;
    for (const sx of sigCoords) {
      for (const sz of sigCoords) {
        dummy.position.set(sx + 8.3, 2.2, sz + 8.3);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sigPoleInst.setMatrixAt(sigIdx, dummy.matrix);
        dummy.position.set(sx + 8.3, 4.1, sz + 8.3);
        dummy.updateMatrix();
        sigHeadInst.setMatrixAt(sigIdx, dummy.matrix);
        dummy.position.set(sx + 8.3, 4.3, sz + 8.3);
        dummy.updateMatrix();
        sigLensInst.setMatrixAt(sigIdx, dummy.matrix);
        tmpColor.setHex(sigIdx % 2 === 0 ? 0x10b981 : 0xf43f5e).multiplyScalar(1.9);
        sigLensInst.setColorAt(sigIdx, tmpColor);
        sigIdx += 1;
      }
    }
    sigPoleInst.instanceMatrix.needsUpdate = true;
    sigHeadInst.instanceMatrix.needsUpdate = true;
    sigLensInst.instanceMatrix.needsUpdate = true;
    if (sigLensInst.instanceColor) sigLensInst.instanceColor.needsUpdate = true;
    sigPoleInst.computeBoundingSphere();
    sigHeadInst.computeBoundingSphere();
    sigLensInst.computeBoundingSphere();
    scene.add(sigPoleInst, sigHeadInst, sigLensInst);

    // Night Rain Streaks
    const RAIN_COUNT = 72;
    const rainInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.025, 0.85, 0.025),
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
      RAIN_COUNT
    );
    rainInst.frustumCulled = false;
    const rainDrops = Array.from({ length: RAIN_COUNT }, (_, i) => ({
      ox: ((i * 37) % 44) - 22,
      oy: ((i * 19) % 18) + 1,
      oz: ((i * 53) % 44) - 22,
      speed: 22 + (i % 5) * 3.5,
    }));
    scene.add(rainInst);

    const chopperRig = buildPoliceChopperMesh();
    chopperRig.group.visible = false;
    chopperRig.groundSpot.visible = false;
    scene.add(chopperRig.group, chopperRig.groundSpot);

    const bulletInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.16, 0.16, 0.95),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      MAX_BULLETS
    );
    bulletInst.frustumCulled = false;
    bulletInst.count = 0;
    scene.add(bulletInst);

    const particleInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      MAX_PARTICLES
    );
    particleInst.frustumCulled = false;
    particleInst.count = 0;
    scene.add(particleInst);

    const playerRig = buildPlayerRig();
    scene.add(playerRig.group);

    const beaconRig = buildHeistBeaconMesh();
    scene.add(beaconRig.group);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    const bullets: SimBullet[] = Array.from({ length: MAX_BULLETS }, () => ({
      active: false,
      fromPlayer: true,
      x: 0,
      y: 1,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      damage: 0,
      critMul: 1.5,
      splashRadius: 0,
      life: 0,
      color: 0xffffff,
      scaleZ: 1,
    }));

    const particles: SimParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 0.3,
      color: 0xffffff,
    }));

    const sim = {
      nextEntityId: 1,
      playerX: 0,
      playerY: 0,
      playerZ: 0,
      walkVx: 0,
      walkVz: 0,
      playerVy: 0,
      grounded: true,
      playerYaw: 0,
      hp: 100,
      maxHp: 100,
      armor: 35,
      maxArmor: 100,
      dashCd: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVz: 0,
      inVehicleId: null as number | null,
      fireCd: 0,
      muzzleTimer: 0,
      fpRecoil: 0,
      spreadBloom: 0,
      isAiming: false,
      hitmarkerNonce: 0,
      hitmarkerCrit: false,
      activeReloadBoostSec: 0,
      walkPhase: 0,
      activeWeapon: 'pistol' as HeistWeaponId,
      weapons: {} as Record<
        HeistWeaponId,
        { unlocked: boolean; mag: number; reserve: number; reloadTimer: number }
      >,
      activeGadget: 'emp' as HeistGadgetId,
      gadgets: {
        emp: { charges: 2, rechargeTimer: 0 },
        smoke: { charges: 2, rechargeTimer: 0 },
        c4: { charges: 2, rechargeTimer: 0 },
      } as Record<HeistGadgetId, { charges: number; rechargeTimer: number }>,
      smokeClouds: [] as SimSmokeCloud[],
      empWaves: [] as SimEmpWave[],
      c4Charge: null as SimC4Charge | null,
      trafficCars: [] as SimTrafficCar[],
      bulletproofTiresSec: 0,
      doubleCashSec: 0,
      juggernautCd: 8,
      cash: 0,
      carryingLoot: 0,
      survivalSec: 0,
      heistsCompleted: 0,
      copsDown: 0,
      heat: 0,
      wantedStars: 0,
      maxWantedStars: 0,
      activeHeistIdx: 0,
      contractCursor: 0,
      contractKind: 'bank-heist' as HeistContractKind,
      heistStage: 'breach' as 'breach' | 'escape',
      heistProgress: 0,
      heistStreak: 0,
      escapeTimerSec: 0,
      escapeTargetIdx: 0,
      alarmTriggered: false,
      drillNeedle: 10,
      drillDir: 1,
      drillJamCd: 0,
      trainCargoHp: 260,
      trainCargoMaxHp: 260,
      payNSprayCooldownSec: 0,
      trainProgress: 0.12,
      trainX: -METRO_LOOP_HALF,
      trainZ: -METRO_LOOP_HALF,
      cargoTrainX: -METRO_LOOP_HALF,
      cargoTrainZ: -METRO_LOOP_HALF,
      chopperHp: 320,
      chopperDownTimer: 0,
      chopperFireCd: 1.5,
      calloutText: '',
      calloutTone: 'loot' as 'loot' | 'heat' | 'weapon' | 'danger',
      calloutNonce: 0,
      damageFlashNonce: 0,
      pitCount: 0,
      nitroBoostSfxCd: 0,
      copSpawnCd: 2.0,
      copCarSpawnCd: 5.0,
      roadblockSpawnCd: 6.0,
      carRespawnCd: 14.0,
      smokeCd: 0,
      cars: [] as SimCar[],
      copsFoot: [] as SimCopFoot[],
      copsVeh: [] as SimCopVehicle[],
      pickups: [] as SimPickup[],
      roadblocks: [] as SimRoadblock[],
      barrels: [] as SimBarrel[],
      convoy: null as SimConvoy | null,
      vaultProp: null as SimVaultProp | null,
      hudPushTimer: 0,
      endedEmitted: false,
      camX: 0,
      camY: 6.5,
      camZ: -11,
      camLookX: 0,
      camLookY: 1.4,
      camLookZ: 0,
      camYaw: 0,
      camPitch: -0.22,
      fpYaw: 0,
      fpPitch: 0,
      camFov: 58,
      shake: 0,
      isDrifting: false,
    };

    const awardCash = (baseAmount: number): number => {
      const gained = Math.round(baseAmount * (sim.doubleCashSec > 0 ? 2 : 1));
      sim.cash += gained;
      return gained;
    };

    const setCallout = (
      text: string,
      tone: 'loot' | 'heat' | 'weapon' | 'danger'
    ) => {
      sim.calloutText = text;
      sim.calloutTone = tone;
      sim.calloutNonce += 1;
    };

    const updateFirstPersonWeaponAppearance = (wid: HeistWeaponId) => {
      const spec = HEIST_WEAPONS[wid];
      (fpWeaponRig.accentStrip.material as THREE.MeshBasicMaterial).color.setHex(spec.tracerColor);
      styleFirstPersonWeapon(fpWeaponRig, wid);
    };

    const spawnParticles = (
      x: number,
      y: number,
      z: number,
      count: number,
      color: number,
      speed = 8,
      size = 0.32
    ) => {
      let spawned = 0;
      for (let i = 0; i < particles.length && spawned < count; i++) {
        const p = particles[i];
        if (!p.active) {
          const ang = Math.random() * Math.PI * 2;
          const spd = (0.35 + Math.random() * 0.85) * speed;
          p.active = true;
          p.x = x;
          p.y = y;
          p.z = z;
          p.vx = Math.cos(ang) * spd;
          p.vy = 2.2 + Math.random() * speed * 0.65;
          p.vz = Math.sin(ang) * spd;
          p.maxLife = 0.32 + Math.random() * 0.35;
          p.life = p.maxLife;
          p.size = size * (0.7 + Math.random() * 0.7);
          p.color = color;
          spawned += 1;
        }
      }
    };

    const spawnBullet = (
      fromPlayer: boolean,
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      damage: number,
      life: number,
      color: number,
      scaleZ = 1,
      critMul = 1.65,
      splashRadius = 0
    ) => {
      for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        if (!b.active) {
          b.active = true;
          b.fromPlayer = fromPlayer;
          b.x = x;
          b.y = y;
          b.z = z;
          b.vx = vx;
          b.vy = vy;
          b.vz = vz;
          b.damage = damage;
          b.critMul = critMul;
          b.splashRadius = splashRadius;
          b.life = life;
          b.color = color;
          b.scaleZ = scaleZ;
          return;
        }
      }
    };

    const spawnPickup = (
      kind: 'medkit' | 'armor' | 'weapon' | 'cash' | 'gold',
      x: number,
      z: number,
      weaponGrant?: HeistWeaponId
    ) => {
      if (sim.pickups.length > 26) {
        const oldest = sim.pickups.shift();
        if (oldest) {
          dynamicGroup.remove(oldest.mesh);
          disposeObjectTree(oldest.mesh);
        }
      }
      const mesh = buildPickupMesh(kind);
      mesh.position.set(x, 0, z);
      dynamicGroup.add(mesh);
      sim.pickups.push({
        id: sim.nextEntityId++,
        kind,
        weaponGrant,
        x,
        z,
        life: 36,
        mesh,
      });
    };

    const spawnGetawayCar = (
      x: number,
      z: number,
      yaw: number,
      kind: HeistVehicleId,
      colorHex: number
    ) => {
      const spec = HEIST_VEHICLE_SPECS[kind];
      const upStats = getHeistUpgradeStats(upgradesRef.current);
      const scaledMaxHp = Math.round(spec.maxHp * upStats.carHpMul);
      const rig = buildGetawayCarMesh(kind, colorHex);
      rig.group.position.set(x, 0, z);
      rig.group.rotation.y = yaw;
      dynamicGroup.add(rig.group);
      const carObj: SimCar = {
        id: sim.nextEntityId++,
        kind,
        x,
        y: 0,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw,
        angVel: 0,
        spinOutTimer: 0,
        speed: 0,
        steerAngle: 0,
        wheelRoll: 0,
        bodyPitch: 0,
        bodyRoll: 0,
        nitro: 100,
        boosting: false,
        tireDamageSec: 0,
        rampCooldownSec: 0,
        hp: scaledMaxHp,
        maxHp: scaledMaxHp,
        rig,
        destroyed: false,
      };
      sim.cars.push(carObj);
      return carObj;
    };

    const TRAFFIC_COLORS = [0x94a3b8, 0x3b82f6, 0x10b981, 0xf97316, 0x6366f1];

    const spawnTrafficCar = (idx: number) => {
      const horizontal = idx % 2 === 0;
      const lane = STREET_COORDS[(idx * 2 + 1) % STREET_COORDS.length];
      const along = -95 + ((idx * 37) % 190);
      const dir = idx % 4 < 2 ? 1 : -1;
      const x = horizontal ? along : lane + (dir > 0 ? 2.8 : -2.8);
      const z = horizontal ? lane + (dir > 0 ? -2.8 : 2.8) : along;
      const yaw = horizontal ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI;
      const isTaxi = idx % 3 === 0;
      const colorHex = TRAFFIC_COLORS[idx % TRAFFIC_COLORS.length];
      const rig = buildTrafficCarMesh(colorHex, isTaxi);
      rig.group.position.set(x, 0, z);
      rig.group.rotation.y = yaw;
      dynamicGroup.add(rig.group);
      const baseSpeed = isTaxi ? 13.5 : 11.2 + (idx % 3) * 1.1;
      sim.trafficCars.push({
        id: sim.nextEntityId++,
        x,
        z,
        yaw,
        speed: baseSpeed,
        baseSpeed,
        wheelRoll: 0,
        isTaxi,
        colorHex,
        turnCd: 2.0,
        rig,
      });
    };

    const pickSpawnStreetPoint = (minDist = 34, maxDist = 72): { x: number; z: number } => {
      for (let attempt = 0; attempt < 26; attempt++) {
        const horizontal = Math.random() > 0.5;
        const lane = STREET_COORDS[Math.floor(Math.random() * STREET_COORDS.length)];
        const along = -116 + Math.random() * 232;
        const sx = horizontal ? along : lane;
        const sz = horizontal ? lane : along;
        const dist = Math.hypot(sx - sim.playerX, sz - sim.playerZ);
        if (dist >= minDist && dist <= maxDist) return { x: sx, z: sz };
      }
      const angle = Math.random() * Math.PI * 2;
      const clampedX = Math.max(-124, Math.min(124, sim.playerX + Math.cos(angle) * 46));
      const clampedZ = Math.max(-124, Math.min(124, sim.playerZ + Math.sin(angle) * 46));
      const res = resolveCircleCityCollision(clampedX, clampedZ, 2.2, buildings);
      return { x: res.x, z: res.z };
    };

    const spawnCopFoot = (x: number, z: number, copClass: HeistCopClass) => {
      const rig = buildCopOfficerMesh(copClass);
      rig.group.position.set(x, 0, z);
      dynamicGroup.add(rig.group);
      const hp =
        copClass === 'juggernaut'
          ? 440
          : copClass === 'shield'
          ? 145
          : copClass === 'swat'
          ? 125
          : copClass === 'sniper'
          ? 75
          : 70;
      const slot = sim.copsFoot.length % 5;
      const flankAngles = [0, -0.62, 0.62, -1.18, 1.18];
      sim.copsFoot.push({
        id: sim.nextEntityId++,
        copClass,
        x,
        z,
        yaw: 0,
        hp,
        maxHp: hp,
        fireCd: 0.55 + Math.random() * 0.6,
        aimCharge: 0,
        strafeSign: slot % 2 === 0 ? 1 : -1,
        flankAngle: flankAngles[slot],
        burstLeft: copClass === 'juggernaut' ? 5 : copClass === 'swat' ? 4 : 3,
        reloadTimer: 0,
        suppressedTimer: 0,
        stunTimer: 0,
        shieldDisabledTimer: 0,
        walkPhase: Math.random() * 6,
        rig,
      });
    };

    const spawnCopVehicle = (kind: 'cruiser' | 'interceptor' | 'swat') => {
      const pt = pickSpawnStreetPoint(40, 78);
      const rig = buildPoliceVehicleMesh(kind);
      const yaw = Math.atan2(sim.playerX - pt.x, sim.playerZ - pt.z);
      rig.group.position.set(pt.x, 0, pt.z);
      rig.group.rotation.y = yaw;
      dynamicGroup.add(rig.group);
      const hp = kind === 'swat' ? 280 : kind === 'interceptor' ? 160 : 135;
      const tacticalRole: SimCopVehicle['tacticalRole'] =
        kind === 'swat'
          ? 'rammer'
          : kind === 'interceptor' || sim.copsVeh.length % 2 === 1
          ? 'cutoff'
          : 'pursuit';
      sim.copsVeh.push({
        id: sim.nextEntityId++,
        kind,
        tacticalRole,
        x: pt.x,
        z: pt.z,
        vx: Math.sin(yaw) * 10,
        vz: Math.cos(yaw) * 10,
        yaw,
        angVel: 0,
        spinOutTimer: 0,
        empStunTimer: 0,
        pitRewarded: false,
        speed: 10,
        wheelRoll: 0,
        hp,
        maxHp: hp,
        fireCd: 1.1,
        ramCd: 0,
        stuckTimer: 0,
        reverseTimer: 0,
        dropCd: 4.0,
        rig,
      });
    };

    const CONTRACT_SITE_ORDER = [0, 4, 2, 1, 3, 5, 7, 6];

    const CONVOY_WAYPOINTS = [
      { x: 58, z: 58 },
      { x: -58, z: 58 },
      { x: -58, z: -58 },
      { x: 58, z: -58 },
    ];

    const getActiveHeistTarget = () => {
      const site = layout.heistSites[sim.activeHeistIdx];
      if (sim.heistStage === 'escape') {
        const dropBay = layout.payNSprays[sim.escapeTargetIdx % layout.payNSprays.length];
        return {
          name: `Deliver Loot -> ${dropBay.name}`,
          district: 'Safe Drop Zone',
          x: dropBay.x,
          z: dropBay.z,
          reward: Math.round(sim.carryingLoot * 0.5) + (sim.escapeTimerSec > 0 ? 750 : 0),
          captureSec: 1.0,
          accentHex: '#34d399',
        };
      }
      if (sim.contractKind === 'armored-convoy' && sim.convoy?.active) {
        return {
          name: 'Hijack Bullion Convoy',
          district: 'Midtown Loop',
          x: sim.convoy.x,
          z: sim.convoy.z,
          reward: site.reward + 800,
          captureSec: 4.0,
          accentHex: '#f59e0b',
        };
      }
      if (sim.contractKind === 'metro-train') {
        return {
          name: 'Metro Express Cargo Hijack',
          district: 'Elevated Rail Loop',
          x: sim.cargoTrainX,
          z: sim.cargoTrainZ,
          reward: site.reward + 650,
          captureSec: 3.6,
          accentHex: '#38bdf8',
        };
      }
      return {
        name: site.name,
        district: site.district,
        x: site.x,
        z: site.z,
        reward: site.reward,
        captureSec: site.captureSec,
        accentHex: site.accentHex,
      };
    };

    const spawnRoadblockAhead = () => {
      const pt = pickSpawnStreetPoint(32, 66);
      let bestH = 0;
      let bestHd = Infinity;
      let bestV = 0;
      let bestVd = Infinity;
      for (const s of STREET_COORDS) {
        const hd = Math.abs(pt.z - s);
        if (hd < bestHd) {
          bestHd = hd;
          bestH = s;
        }
        const vd = Math.abs(pt.x - s);
        if (vd < bestVd) {
          bestVd = vd;
          bestV = s;
        }
      }
      const alongHorizontal = bestHd <= bestVd;
      const rx = alongHorizontal ? pt.x : bestV;
      const rz = alongHorizontal ? bestH : pt.z;
      const yaw = alongHorizontal ? Math.PI / 2 : 0;
      const rig = buildRoadblockMesh();
      rig.group.position.set(rx, 0, rz);
      rig.group.rotation.y = yaw;
      dynamicGroup.add(rig.group);
      sim.roadblocks.push({
        id: sim.nextEntityId++,
        x: rx,
        z: rz,
        yaw,
        hp: 75,
        triggered: false,
        rig,
      });
    };

    const updateBeaconPlacement = () => {
      if (sim.convoy) {
        dynamicGroup.remove(sim.convoy.rig.group);
        disposeObjectTree(sim.convoy.rig.group);
        sim.convoy = null;
      }
      if (sim.vaultProp) {
        dynamicGroup.remove(sim.vaultProp.rig.group);
        disposeObjectTree(sim.vaultProp.rig.group);
        sim.vaultProp = null;
      }
      metroTrain.cargoPod.visible = false;
      sim.alarmTriggered = false;
      sim.drillJamCd = 0;

      if (sim.heistStage === 'breach') {
        const site = layout.heistSites[sim.activeHeistIdx];
        sim.contractKind = site.preferredKind;
        if (sim.contractKind === 'armored-convoy') {
          const rig = buildArmoredConvoyMesh();
          const startPt = CONVOY_WAYPOINTS[0];
          rig.group.position.set(startPt.x, 0, startPt.z);
          dynamicGroup.add(rig.group);
          sim.convoy = {
            active: true,
            x: startPt.x,
            z: startPt.z,
            yaw: -Math.PI / 2,
            waypointIdx: 1,
            wheelRoll: 0,
            hp: 420,
            maxHp: 420,
            ramCd: 0,
            rig,
          };
        } else if (sim.contractKind === 'metro-train') {
          metroTrain.cargoPod.visible = true;
          sim.trainCargoHp = sim.trainCargoMaxHp;
        } else {
          const vRig = buildVaultPropRig(sim.contractKind);
          vRig.group.position.set(site.x, 0, site.z);
          dynamicGroup.add(vRig.group);
          sim.vaultProp = {
            x: site.x,
            z: site.z,
            nodeHp: [40, 40, 40],
            rig: vRig,
          };
        }
      }
      const target = getActiveHeistTarget();
      beaconRig.group.position.set(target.x, 0, target.z);
      const col = new THREE.Color(target.accentHex);
      (beaconRig.ring.material as THREE.MeshBasicMaterial).color.copy(col);
      (beaconRig.beam.material as THREE.MeshBasicMaterial).color.copy(col);
    };

    const computeScore = () =>
      Math.floor(
        sim.cash +
          sim.carryingLoot * 0.5 +
          sim.survivalSec * 15 +
          sim.copsDown * 185 +
          sim.heistsCompleted * 1050 +
          sim.pitCount * 240
      );

    const buildWeaponSnapshot = (): Record<HeistWeaponId, HeistWeaponStateSnapshot> => {
      const out = {} as Record<HeistWeaponId, HeistWeaponStateSnapshot>;
      for (const wid of HEIST_WEAPON_ORDER) {
        const w = sim.weapons[wid];
        const spec = HEIST_WEAPONS[wid];
        out[wid] = {
          unlocked: w.unlocked,
          mag: w.mag,
          reserve: w.reserve,
          reloading: w.reloadTimer > 0,
          reloadPct:
            w.reloadTimer > 0
              ? Math.max(0, Math.min(100, (1 - w.reloadTimer / spec.reloadSec) * 100))
              : 0,
        };
      }
      return out;
    };

    const pushHudSnapshot = () => {
      const activeCar =
        sim.inVehicleId !== null
          ? sim.cars.find((c) => c.id === sim.inVehicleId) ?? null
          : null;

      let nearCarPrompt: string | null = null;
      if (activeCar) {
        nearCarPrompt = `Exit ${HEIST_VEHICLE_SPECS[activeCar.kind].name} [E]`;
      } else {
        let bestDist = 4.4;
        for (const c of sim.cars) {
          if (c.destroyed) continue;
          const d = Math.hypot(c.x - sim.playerX, c.z - sim.playerZ);
          if (d < bestDist) {
            bestDist = d;
            nearCarPrompt = `Drive ${HEIST_VEHICLE_SPECS[c.kind].name} [E]`;
          }
        }
        for (const tc of sim.trafficCars) {
          const d = Math.hypot(tc.x - sim.playerX, tc.z - sim.playerZ);
          if (d < bestDist) {
            bestDist = d;
            nearCarPrompt = `Hijack ${tc.isTaxi ? 'Metro Cab' : 'Traffic Sedan'} [E]`;
          }
        }
      }

      const target = getActiveHeistTarget();
      const dx = target.x - sim.playerX;
      const dz = target.z - sim.playerZ;
      const dist = Math.hypot(dx, dz);
      const wanted = getWantedFromHeat(sim.heat);

      let nearestPnsDist = Infinity;
      for (const pns of layout.payNSprays) {
        const d = Math.hypot(pns.x - sim.playerX, pns.z - sim.playerZ);
        if (d < nearestPnsDist) nearestPnsDist = d;
      }

      const activeW = sim.weapons[sim.activeWeapon];
      const activeSpec = HEIST_WEAPONS[sim.activeWeapon];
      const reloadFrac =
        activeW.reloadTimer > 0 ? 1 - activeW.reloadTimer / activeSpec.reloadSec : 0;
      const activeReloadWindow = activeW.reloadTimer > 0 && reloadFrac >= 0.4 && reloadFrac <= 0.7;

      const effectiveSpread =
        activeSpec.spreadRad * (sim.isAiming ? activeSpec.adsSpreadMul : 1.0) +
        sim.spreadBloom * 0.045;
      const reticleSpreadPx = Math.max(5, Math.min(44, Math.round(effectiveSpread * 210)));

      const bonusLootCount = sim.pickups.reduce((acc, p) => acc + (p.kind === 'gold' ? 1 : 0), 0);
      const targetHpPct =
        sim.heistStage === 'breach'
          ? sim.contractKind === 'armored-convoy' && sim.convoy?.active
            ? Math.max(0, Math.round((sim.convoy.hp / sim.convoy.maxHp) * 100))
            : sim.contractKind === 'metro-train'
            ? Math.max(0, Math.round((sim.trainCargoHp / sim.trainCargoMaxHp) * 100))
            : null
          : null;
      const drillSurgeWindow =
        sim.heistStage === 'breach' &&
        (sim.contractKind === 'bank-heist' || sim.contractKind === 'casino-vault') &&
        sim.drillJamCd <= 0 &&
        sim.drillNeedle >= 34 &&
        sim.drillNeedle <= 68;
      const actionHint =
        sim.heistStage === 'escape'
          ? bonusLootCount > 0
            ? `Grab ${bonusLootCount} Gold Stacks, then Pay-n-Spray (+50%) or Harbor Boat (+75%)!`
            : sim.escapeTimerSec > 0
            ? 'Reach Pay-n-Spray (+50%) or Harbor Boat (+75%) before timer hits 0!'
            : 'Escape via Pay-n-Spray (+50%) or East Harbor Boat (+75%)!'
          : sim.contractKind === 'armored-convoy'
          ? 'Shoot, ram, or C4 [X] the Bullion Convoy until its armor breaks!'
          : sim.contractKind === 'metro-train'
          ? 'Chase the train! Shoot the gold Cargo Car or drive underneath!'
          : sim.contractKind === 'casino-vault'
          ? 'Shoot the 3 red Laser Nodes or press [F] in green zone!'
          : 'Shoot Vault Core or hit [F] Drill Surge in the green zone!';

      const gadgetSnap = {} as Record<HeistGadgetId, HeistGadgetStateSnapshot>;
      for (const gid of HEIST_GADGET_ORDER) {
        const g = sim.gadgets[gid];
        const gSpec = HEIST_GADGETS[gid];
        gadgetSnap[gid] = {
          charges: g.charges,
          maxCharges: gSpec.maxCharges,
          rechargePct:
            g.charges >= gSpec.maxCharges
              ? 100
              : Math.max(0, Math.min(100, Math.round((1 - g.rechargeTimer / gSpec.rechargeSec) * 100))),
        };
      }

      const inSmokeCover = sim.smokeClouds.some(
        (sc) => Math.hypot(sim.playerX - sc.x, sim.playerZ - sc.z) <= sc.radius
      );
      const nearBlackMarket =
        Math.hypot(sim.playerX - layout.blackMarketVan.x, sim.playerZ - layout.blackMarketVan.z) <= 7.6;
      const jugg = sim.copsFoot.find((c) => c.copClass === 'juggernaut') ?? null;

      onHudRef.current({
        score: computeScore(),
        cash: sim.cash,
        carryingLoot: sim.carryingLoot,
        survivalSec: sim.survivalSec,
        heistsCompleted: sim.heistsCompleted,
        copsDown: sim.copsDown,
        wantedStars: wanted.stars,
        heatPct: wanted.pct,
        hp: Math.max(0, Math.round(sim.hp)),
        maxHp: sim.maxHp,
        armor: Math.max(0, Math.round(sim.armor)),
        maxArmor: sim.maxArmor,
        dashReadyPct:
          sim.dashCd <= 0 ? 100 : Math.max(0, Math.round((1 - sim.dashCd / 1.1) * 100)),
        nitroPct: activeCar ? Math.round(activeCar.nitro) : 100,
        vehicleBoostActive: Boolean(activeCar?.boosting),
        tireDamageSec: activeCar ? Math.max(0, activeCar.tireDamageSec) : 0,
        pitCount: sim.pitCount,
        inVehicle: Boolean(activeCar),
        vehicleName: activeCar ? HEIST_VEHICLE_SPECS[activeCar.kind].name : '',
        vehicleHp: activeCar ? Math.max(0, Math.round(activeCar.hp)) : 0,
        vehicleMaxHp: activeCar ? activeCar.maxHp : 100,
        vehicleSpeedKmh: activeCar ? Math.round(Math.abs(activeCar.speed) * 4.2) : 0,
        isDrifting: sim.isDrifting,
        isAirborne: Boolean(activeCar && activeCar.y > 0.35),
        cameraMode: camModeRef.current,
        pointerLocked: Boolean(document.pointerLockElement === renderer.domElement),
        isAiming: sim.isAiming,
        reticleSpreadPx,
        hitmarkerNonce: sim.hitmarkerNonce,
        hitmarkerCrit: sim.hitmarkerCrit,
        activeReloadWindow,
        activeReloadBoostSec: sim.activeReloadBoostSec,
        nearVehiclePrompt: nearCarPrompt,
        payNSprayCooldownSec: Math.max(0, sim.payNSprayCooldownSec),
        nearestPayNSprayMeters: Math.round(nearestPnsDist),
        heistStreak: sim.heistStreak,
        escapeTimerSec: Math.max(0, sim.escapeTimerSec),
        drillSurgeWindow,
        drillNeedlePct: Math.round(sim.drillNeedle),
        activeGadgetId: sim.activeGadget,
        gadgets: gadgetSnap,
        c4Planted: Boolean(sim.c4Charge?.active),
        inSmokeCover,
        nearBlackMarket,
        bulletproofTiresSec: sim.bulletproofTiresSec,
        doubleCashSec: sim.doubleCashSec,
        juggernautActive: Boolean(jugg),
        juggernautHpPct: jugg ? Math.max(0, Math.round((jugg.hp / jugg.maxHp) * 100)) : 0,
        activeWeaponId: sim.activeWeapon,
        weapons: buildWeaponSnapshot(),
        activeHeist: {
          name: target.name,
          district: target.district,
          contractKind: sim.contractKind,
          stage: sim.heistStage,
          phaseLabel:
            sim.heistStage === 'escape'
              ? 'STAGE 2 · PAY-N-SPRAY OR HARBOR BOAT'
              : sim.contractKind === 'armored-convoy'
              ? 'STAGE 1 · HIJACK MOVING CONVOY'
              : sim.contractKind === 'metro-train'
              ? 'STAGE 1 · ROB ELEVATED METRO TRAIN'
              : sim.contractKind === 'casino-vault'
              ? 'STAGE 1 · CRACK LASER DIAMOND VAULT'
              : 'STAGE 1 · BREACH RESERVE BANK VAULT',
          actionHint,
          reward: target.reward,
          progressPct: Math.min(100, Math.round((sim.heistProgress / target.captureSec) * 100)),
          targetHpPct,
          bonusLootCount,
          distanceMeters: Math.round(dist),
          dx,
          dz,
        },
        calloutText: sim.calloutText,
        calloutTone: sim.calloutTone,
        calloutNonce: sim.calloutNonce,
        damageFlashNonce: sim.damageFlashNonce,
        playerX: sim.playerX,
        playerZ: sim.playerZ,
        playerYaw: sim.playerYaw,
        minimapCops: [
          ...sim.copsFoot.map((c) => ({ x: c.x, z: c.z, isVehicle: false, copClass: c.copClass })),
          ...sim.copsVeh.map((v) => ({ x: v.x, z: v.z, isVehicle: true })),
        ],
        minimapCars: sim.cars.filter((c) => !c.destroyed).map((c) => ({ x: c.x, z: c.z })),
        minimapTraffic: sim.trafficCars.map((t) => ({ x: t.x, z: t.z })),
        minimapPickups: sim.pickups.map((p) => ({ x: p.x, z: p.z, kind: p.kind })),
        minimapRoadblocks: sim.roadblocks.map((r) => ({ x: r.x, z: r.z })),
        minimapPayNSprays: layout.payNSprays.map((p) => ({ x: p.x, z: p.z })),
        minimapBoat: { x: layout.escapeBoat.dockX, z: layout.escapeBoat.dockZ },
        minimapBlackMarket: { x: layout.blackMarketVan.x, z: layout.blackMarketVan.z },
        minimapTrain: { x: sim.trainX, z: sim.trainZ },
      });
    };

    const resetWorld = () => {
      for (const c of sim.cars) {
        dynamicGroup.remove(c.rig.group);
        disposeObjectTree(c.rig.group);
      }
      for (const tc of sim.trafficCars) {
        dynamicGroup.remove(tc.rig.group);
        disposeObjectTree(tc.rig.group);
      }
      for (const sc of sim.smokeClouds) {
        dynamicGroup.remove(sc.mesh);
        disposeObjectTree(sc.mesh);
      }
      for (const ew of sim.empWaves) {
        dynamicGroup.remove(ew.mesh);
        disposeObjectTree(ew.mesh);
      }
      if (sim.c4Charge) {
        dynamicGroup.remove(sim.c4Charge.mesh);
        disposeObjectTree(sim.c4Charge.mesh);
        sim.c4Charge = null;
      }
      for (const cop of sim.copsFoot) {
        dynamicGroup.remove(cop.rig.group);
        disposeObjectTree(cop.rig.group);
      }
      for (const cv of sim.copsVeh) {
        dynamicGroup.remove(cv.rig.group);
        disposeObjectTree(cv.rig.group);
      }
      for (const p of sim.pickups) {
        dynamicGroup.remove(p.mesh);
        disposeObjectTree(p.mesh);
      }
      for (const rb of sim.roadblocks) {
        dynamicGroup.remove(rb.rig.group);
        disposeObjectTree(rb.rig.group);
      }
      for (const br of sim.barrels) {
        dynamicGroup.remove(br.mesh);
        disposeObjectTree(br.mesh);
      }
      if (sim.convoy) {
        dynamicGroup.remove(sim.convoy.rig.group);
        disposeObjectTree(sim.convoy.rig.group);
        sim.convoy = null;
      }
      if (sim.vaultProp) {
        dynamicGroup.remove(sim.vaultProp.rig.group);
        disposeObjectTree(sim.vaultProp.rig.group);
        sim.vaultProp = null;
      }
      sim.cars = [];
      sim.trafficCars = [];
      sim.smokeClouds = [];
      sim.empWaves = [];
      sim.copsFoot = [];
      sim.copsVeh = [];
      sim.pickups = [];
      sim.roadblocks = [];
      sim.barrels = [];

      for (const b of bullets) b.active = false;
      for (const pt of particles) pt.active = false;

      const upStats = getHeistUpgradeStats(upgradesRef.current);

      sim.playerX = 0;
      sim.playerY = 0;
      sim.playerZ = 0;
      sim.walkVx = 0;
      sim.walkVz = 0;
      sim.playerVy = 0;
      sim.grounded = true;
      sim.playerYaw = Math.PI;
      sim.camYaw = Math.PI;
      sim.camPitch = -0.22;
      sim.fpYaw = Math.PI;
      sim.fpPitch = 0;
      sim.hp = upStats.maxPlayerHp;
      sim.maxHp = upStats.maxPlayerHp;
      sim.armor = upStats.startArmor;
      sim.maxArmor = upStats.maxPlayerArmor;
      sim.dashCd = 0;
      sim.dashTimer = 0;
      sim.inVehicleId = null;
      sim.fireCd = 0;
      sim.muzzleTimer = 0;
      sim.fpRecoil = 0;
      sim.spreadBloom = 0;
      sim.isAiming = false;
      sim.hitmarkerNonce = 0;
      sim.activeReloadBoostSec = 0;
      sim.activeWeapon = 'pistol';
      updateFirstPersonWeaponAppearance('pistol');
      sim.weapons = {
        pistol: { unlocked: true, mag: HEIST_WEAPONS.pistol.magSize, reserve: -1, reloadTimer: 0 },
        smg: { unlocked: false, mag: HEIST_WEAPONS.smg.magSize, reserve: 102, reloadTimer: 0 },
        shotgun: { unlocked: false, mag: HEIST_WEAPONS.shotgun.magSize, reserve: 24, reloadTimer: 0 },
        rifle: { unlocked: false, mag: HEIST_WEAPONS.rifle.magSize, reserve: 90, reloadTimer: 0 },
        sniper: { unlocked: false, mag: HEIST_WEAPONS.sniper.magSize, reserve: 18, reloadTimer: 0 },
        launcher: { unlocked: false, mag: HEIST_WEAPONS.launcher.magSize, reserve: 6, reloadTimer: 0 },
      };

      sim.activeGadget = 'emp';
      sim.gadgets = {
        emp: { charges: HEIST_GADGETS.emp.maxCharges, rechargeTimer: 0 },
        smoke: { charges: HEIST_GADGETS.smoke.maxCharges, rechargeTimer: 0 },
        c4: { charges: HEIST_GADGETS.c4.maxCharges, rechargeTimer: 0 },
      };
      sim.bulletproofTiresSec = 0;
      sim.doubleCashSec = 0;
      sim.juggernautCd = 10;

      sim.cash = 0;
      sim.carryingLoot = 0;
      sim.survivalSec = 0;
      sim.heistsCompleted = 0;
      sim.copsDown = 0;
      sim.pitCount = 0;
      sim.damageFlashNonce = 0;
      sim.heat = 0;
      sim.wantedStars = 0;
      sim.maxWantedStars = 0;
      sim.contractCursor = 0;
      sim.activeHeistIdx = CONTRACT_SITE_ORDER[0];
      sim.heistStage = 'breach';
      sim.contractKind = 'bank-heist';
      sim.heistProgress = 0;
      sim.heistStreak = 0;
      sim.escapeTimerSec = 0;
      sim.escapeTargetIdx = 0;
      sim.alarmTriggered = false;
      sim.drillNeedle = 12;
      sim.drillDir = 1;
      sim.drillJamCd = 0;
      sim.trainCargoHp = sim.trainCargoMaxHp;
      sim.payNSprayCooldownSec = 0;
      sim.chopperHp = 320;
      sim.chopperDownTimer = 0;
      sim.chopperFireCd = 1.5;
      sim.copSpawnCd = 2.0;
      sim.copCarSpawnCd = 4.5;
      sim.roadblockSpawnCd = 5.0;
      sim.carRespawnCd = 12.0;
      sim.endedEmitted = false;
      sim.shake = 0;
      sim.isDrifting = false;
      sim.camX = 0;
      sim.camY = 6.5;
      sim.camZ = 11;
      chopperRig.group.visible = false;
      chopperRig.groundSpot.visible = false;
      sirenLight.intensity = 0;

      playerRig.group.visible = true;
      playerRig.group.position.set(0, 0, 0);

      // Starter Ride
      const starterKind = upgradesRef.current.starterCar;
      const starterColor =
        starterKind === 'muscle' ? 0xe11d48 : starterKind === 'armored' ? 0x0ea5e9 : 0x10b981;
      spawnGetawayCar(-3.8, -3.8, 0.35, starterKind, starterColor);

      for (const pc of layout.parkedCars) {
        spawnGetawayCar(pc.x, pc.z, pc.yaw, pc.kind, pc.colorHex);
      }

      // Live Cruising City Traffic (8 Taxis & Sedans)
      for (let t = 0; t < 8; t++) {
        spawnTrafficCar(t);
      }

      for (const bd of layout.barrels) {
        const mesh = buildExplosiveBarrelMesh();
        mesh.position.set(bd.x, 0, bd.z);
        dynamicGroup.add(mesh);
        sim.barrels.push({
          id: bd.id,
          x: bd.x,
          z: bd.z,
          hp: 40,
          respawnCd: 0,
          mesh,
        });
      }

      spawnPickup('armor', -8, -8);
      spawnPickup('weapon', 8, -14, 'smg');

      updateBeaconPlacement();
      setCallout('Breach Target · [X] Gadget (EMP/Smoke/C4) · [E] Drive/Hijack', 'loot');
      pushHudSnapshot();
    };

    resetHookRef.current = resetWorld;
    resetWorld();

    // Input Handling
    const keys = new Set<string>();
    let leftMouseDown = false;
    let rightMouseDown = false;
    let middleMouseDown = false;
    let lastClientX: number | null = null;
    let lastClientY: number | null = null;
    let touchLookPointerId: number | null = null;
    let touchLookLastX = 0;
    let touchLookLastY = 0;
    let touchLookCooldown = 0;
    const pointerNdc = new THREE.Vector2(0, 0);
    const raycaster = new THREE.Raycaster();
    const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.15);
    const aimPoint = new THREE.Vector3();
    let pointerActive = false;

    const tryRequestPointerLock = () => {
      if (phaseRef.current !== 'playing') return;
      if (camModeRef.current !== 'first-person') return;
      if (document.pointerLockElement === renderer.domElement) return;
      try {
        const res = renderer.domElement.requestPointerLock?.() as unknown;
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Safe fallback if iframe blocks pointer lock
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        if (phaseRef.current === 'playing') e.preventDefault();
      }
      keys.add(code);

      if (code === 'Escape' || code === 'KeyP') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          onPauseRef.current?.();
        }
        return;
      }

      if (code === 'KeyV' || code === 'KeyC') {
        if (phaseRef.current === 'playing') {
          onCamCycleRef.current?.();
        }
        return;
      }

      if (phaseRef.current !== 'playing') return;

      if (code === 'KeyE') {
        inputRef.current.interactQueued = true;
      } else if (code === 'KeyR') {
        inputRef.current.reloadQueued = true;
      } else if (code === 'KeyF') {
        inputRef.current.surgeQueued = true;
      } else if (code === 'KeyG') {
        inputRef.current.rerollJobQueued = true;
      } else if (code === 'KeyX') {
        inputRef.current.gadgetDeployQueued = true;
      } else if (code === 'KeyB') {
        inputRef.current.gadgetCycleQueued = true;
      } else if (code === 'Digit1') {
        inputRef.current.weaponQueued = 'pistol';
      } else if (code === 'Digit2') {
        inputRef.current.weaponQueued = 'smg';
      } else if (code === 'Digit3') {
        inputRef.current.weaponQueued = 'shotgun';
      } else if (code === 'Digit4') {
        inputRef.current.weaponQueued = 'rifle';
      } else if (code === 'Digit5') {
        inputRef.current.weaponQueued = 'sniper';
      } else if (code === 'Digit6') {
        inputRef.current.weaponQueued = 'launcher';
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const onWheel = (e: WheelEvent) => {
      if (phaseRef.current !== 'playing') return;
      const unlocked = HEIST_WEAPON_ORDER.filter((w) => sim.weapons[w].unlocked);
      if (unlocked.length <= 1) return;
      const curIdx = unlocked.indexOf(sim.activeWeapon);
      const dir = e.deltaY > 0 ? 1 : -1;
      const nextWid = unlocked[(curIdx + dir + unlocked.length) % unlocked.length];
      inputRef.current.weaponQueued = nextWid;
    };

    const updatePointerFromEvent = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      pointerActive = true;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (touchLookPointerId === e.pointerId && phaseRef.current === 'playing') {
          const dx = e.clientX - touchLookLastX;
          const dy = e.clientY - touchLookLastY;
          touchLookLastX = e.clientX;
          touchLookLastY = e.clientY;
          touchLookCooldown = 1.4;
          const sens = camModeRef.current === 'first-person' ? 0.0068 : 0.0062;
          if (camModeRef.current === 'first-person') {
            sim.fpYaw -= dx * sens;
            sim.fpPitch = Math.max(-0.95, Math.min(0.85, sim.fpPitch - dy * sens));
          } else if (camModeRef.current === 'chase') {
            sim.camYaw -= dx * sens;
            sim.camPitch = Math.max(-0.65, Math.min(0.05, sim.camPitch - dy * sens));
          }
        }
        return;
      }

      const locked = document.pointerLockElement === renderer.domElement;

      if (locked) {
        const adsMul = sim.isAiming ? 0.55 : 1.0;
        const sens = (camModeRef.current === 'first-person' ? 0.0024 : 0.0032) * adsMul;
        if (camModeRef.current === 'first-person') {
          sim.fpYaw -= e.movementX * sens;
          sim.fpPitch = Math.max(-0.95, Math.min(0.85, sim.fpPitch - e.movementY * sens));
        } else if (camModeRef.current === 'chase') {
          sim.camYaw -= e.movementX * sens;
          sim.camPitch = Math.max(-0.65, Math.min(0.05, sim.camPitch - e.movementY * sens));
        }
        return;
      }

      updatePointerFromEvent(e.clientX, e.clientY);

      if (lastClientX !== null && lastClientY !== null) {
        const dx = e.clientX - lastClientX;
        const dy = e.clientY - lastClientY;
        if (
          middleMouseDown ||
          (camModeRef.current === 'first-person' && phaseRef.current === 'playing')
        ) {
          const adsMul = sim.isAiming ? 0.55 : 1.0;
          const sens = (camModeRef.current === 'first-person' ? 0.0035 : 0.0045) * adsMul;
          if (camModeRef.current === 'first-person') {
            sim.fpYaw -= dx * sens;
            sim.fpPitch = Math.max(-0.95, Math.min(0.85, sim.fpPitch - dy * sens));
          } else if (camModeRef.current === 'chase') {
            sim.camYaw -= dx * sens;
            sim.camPitch = Math.max(-0.65, Math.min(0.05, sim.camPitch - dy * sens));
          }
        }
      }
      lastClientX = e.clientX;
      lastClientY = e.clientY;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (touchLookPointerId === null && phaseRef.current === 'playing') {
          touchLookPointerId = e.pointerId;
          touchLookLastX = e.clientX;
          touchLookLastY = e.clientY;
          try {
            renderer.domElement.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }
        return;
      }

      lastClientX = e.clientX;
      lastClientY = e.clientY;
      updatePointerFromEvent(e.clientX, e.clientY);

      if (e.button === 0) {
        leftMouseDown = true;
        if (camModeRef.current === 'first-person') {
          tryRequestPointerLock();
        }
      } else if (e.button === 2) {
        rightMouseDown = true;
      } else if (e.button === 1) {
        middleMouseDown = true;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (touchLookPointerId === e.pointerId) touchLookPointerId = null;
        return;
      }
      if (e.button === 0) leftMouseDown = false;
      if (e.button === 2) rightMouseDown = false;
      if (e.button === 1) middleMouseDown = false;
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onWindowBlur = () => {
      keys.clear();
      leftMouseDown = false;
      rightMouseDown = false;
      middleMouseDown = false;
      lastClientX = null;
      lastClientY = null;
      touchLookPointerId = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(320, Math.floor(entry.contentRect.width));
      const h = Math.max(260, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      if (bloomPass) {
        bloomPass.resolution.set(
          Math.max(160, Math.floor(w * 0.5)),
          Math.max(120, Math.floor(h * 0.5))
        );
      }
    });
    ro.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const damagePlayer = (amount: number) => {
      if (sim.dashTimer > 0 || phaseRef.current !== 'playing') return;
      let rem = amount;
      if (sim.armor > 0) {
        const absorbed = Math.min(sim.armor, rem * 0.72);
        sim.armor -= absorbed;
        rem -= absorbed;
      }
      sim.hp = Math.max(0, sim.hp - rem);
      sim.damageFlashNonce += 1;
      sim.shake = Math.min(0.9, sim.shake + 0.25);
      heistAudio.playHit(soundRef.current, false);

      if (sim.hp <= 0 && !sim.endedEmitted) {
        sim.endedEmitted = true;
        heistAudio.playBusted(soundRef.current);
        onRunEndedRef.current({
          score: computeScore(),
          cash: sim.cash,
          survivalSec: sim.survivalSec,
          heistsCompleted: sim.heistsCompleted,
          copsDown: sim.copsDown,
          maxWantedStars: sim.maxWantedStars,
          pitCount: sim.pitCount,
        });
      }
    };

    const addHeat = (amount: number) => {
      const prevStars = sim.wantedStars;
      sim.heat = Math.max(0, sim.heat + amount);
      const next = getWantedFromHeat(sim.heat);
      sim.wantedStars = next.stars;
      if (next.stars > sim.maxWantedStars) sim.maxWantedStars = next.stars;
      if (next.stars > prevStars) {
        heistAudio.playStarUp(soundRef.current);
        const msg =
          next.stars === 1
            ? '1★ WANTED — Patrol Units Dispatched!'
            : next.stars === 2
            ? '2★ WANTED — Cruisers & Shield Units Inbound!'
            : next.stars === 3
            ? '3★ WANTED — Interceptors & Snipers Deployed!'
            : next.stars === 4
            ? '4★ WANTED — SWAT Vans & Police Chopper!'
            : '5★ MAX HEAT — Citywide Lockdown!';
        setCallout(msg, 'heat');
      }
    };

    const registerHitmarker = (crit: boolean) => {
      sim.hitmarkerNonce += 1;
      sim.hitmarkerCrit = crit;
      heistAudio.playHitmarker(soundRef.current, crit);
    };

    const triggerExplosion = (ex: number, ey: number, ez: number, radius: number, maxDmg: number) => {
      heistAudio.playExplosion(soundRef.current);
      spawnParticles(ex, ey + 0.6, ez, 30, 0xf97316, 15, 0.56);
      spawnParticles(ex, ey + 0.9, ez, 18, 0xfacc15, 11, 0.4);
      flashLight.color.setHex(0xf97316);
      flashLight.position.set(ex, ey + 2.4, ez);
      flashLight.intensity = 20;
      sim.shake = Math.min(1.0, sim.shake + 0.45);

      let hitAny = false;
      for (let cIdx = sim.copsFoot.length - 1; cIdx >= 0; cIdx--) {
        const cop = sim.copsFoot[cIdx];
        const d = Math.hypot(cop.x - ex, cop.z - ez);
        if (d < radius) {
          const dmg = maxDmg * (1 - d / (radius * 1.15));
          cop.hp -= dmg;
          hitAny = true;
          if (cop.hp <= 0) {
            sim.copsDown += 1;
            if (cop.copClass === 'juggernaut') {
              const jBounty = awardCash(1200);
              sim.juggernautCd = 34;
              addHeat(45);
              spawnPickup('gold', cop.x, cop.z);
              spawnPickup('armor', cop.x + 1.1, cop.z);
              spawnPickup('weapon', cop.x - 1.1, cop.z, !sim.weapons.launcher.unlocked ? 'launcher' : 'rifle');
              setCallout(`JUGGERNAUT ELIMINATED! +$${jBounty.toLocaleString()}!`, 'loot');
            } else {
              awardCash(cop.copClass === 'swat' || cop.copClass === 'shield' ? 185 : 105);
              addHeat(20);
            }
            dynamicGroup.remove(cop.rig.group);
            disposeObjectTree(cop.rig.group);
            sim.copsFoot.splice(cIdx, 1);
          }
        }
      }
      for (const cv of sim.copsVeh) {
        const d = Math.hypot(cv.x - ex, cv.z - ez);
        if (d < radius + 1.5) {
          cv.hp -= maxDmg * (1 - d / ((radius + 1.5) * 1.15));
          hitAny = true;
        }
      }
      for (const rb of sim.roadblocks) {
        if (rb.hp > 0 && Math.hypot(rb.x - ex, rb.z - ez) < radius + 2.2) {
          rb.hp = 0;
          hitAny = true;
        }
      }
      if (sim.contractKind === 'armored-convoy' && sim.convoy?.active && sim.heistStage === 'breach') {
        const dConv = Math.hypot(sim.convoy.x - ex, sim.convoy.z - ez);
        if (dConv < radius + 2.8) {
          sim.convoy.hp = Math.max(0, sim.convoy.hp - maxDmg * (1 - dConv / ((radius + 2.8) * 1.2)));
          hitAny = true;
        }
      }
      for (const br of sim.barrels) {
        if (br.hp <= 0) continue;
        const d = Math.hypot(br.x - ex, br.z - ez);
        if (d > 0.2 && d < radius * 0.95) {
          br.hp = 0;
          br.respawnCd = 34;
          br.mesh.visible = false;
          triggerExplosion(br.x, 0.5, br.z, 7.2, 185);
        }
      }
      if (hitAny) registerHitmarker(true);
    };

    const deployOrDetonateGadget = () => {
      if (sim.activeGadget === 'c4' && sim.c4Charge?.active) {
        const c4 = sim.c4Charge;
        dynamicGroup.remove(c4.mesh);
        disposeObjectTree(c4.mesh);
        sim.c4Charge = null;
        triggerExplosion(c4.x, c4.y, c4.z, 9.5, 290);
        setCallout('C4 DETONATED!', 'weapon');
        return;
      }

      const gid = sim.activeGadget;
      const gState = sim.gadgets[gid];
      const gSpec = HEIST_GADGETS[gid];
      if (gState.charges <= 0) {
        setCallout(`${gSpec.name} Recharging...`, 'danger');
        return;
      }
      gState.charges -= 1;

      if (gid === 'emp') {
        const ringMesh = buildEmpRingMesh();
        ringMesh.position.set(sim.playerX, 0.35, sim.playerZ);
        dynamicGroup.add(ringMesh);
        sim.empWaves.push({
          x: sim.playerX,
          z: sim.playerZ,
          life: 0,
          maxLife: 0.55,
          maxRadius: 14.5,
          mesh: ringMesh,
        });
        heistAudio.playEmpBlast(soundRef.current);
        let stunnedCount = 0;
        for (const cv of sim.copsVeh) {
          if (Math.hypot(cv.x - sim.playerX, cv.z - sim.playerZ) <= 15.5) {
            cv.empStunTimer = 4.5;
            cv.spinOutTimer = 0.65;
            cv.angVel = (cv.id % 2 === 0 ? 1 : -1) * 2.6;
            stunnedCount += 1;
          }
        }
        for (const cop of sim.copsFoot) {
          if (Math.hypot(cop.x - sim.playerX, cop.z - sim.playerZ) <= 15.5) {
            cop.stunTimer = 2.4;
            cop.shieldDisabledTimer = 6.5;
            cop.aimCharge = 0;
            if (cop.rig.laserLine) cop.rig.laserLine.visible = false;
            cop.hp -= 38;
            stunnedCount += 1;
          }
        }
        for (const rb of sim.roadblocks) {
          if (Math.hypot(rb.x - sim.playerX, rb.z - sim.playerZ) <= 14.5) {
            rb.hp = 0;
          }
        }
        addHeat(14);
        setCallout(
          stunnedCount > 0
            ? `EMP BLAST! ${stunnedCount} Units & Shields Disabled!`
            : 'EMP PULSE DEPLOYED!',
          'weapon'
        );
      } else if (gid === 'smoke') {
        if (sim.smokeClouds.length >= 3) {
          const oldest = sim.smokeClouds.shift();
          if (oldest) {
            dynamicGroup.remove(oldest.mesh);
            disposeObjectTree(oldest.mesh);
          }
        }
        const sx = sim.playerX + Math.sin(sim.playerYaw) * 2.8;
        const sz = sim.playerZ + Math.cos(sim.playerYaw) * 2.8;
        const mesh = buildSmokeCloudMesh();
        mesh.position.set(sx, 0, sz);
        dynamicGroup.add(mesh);
        sim.smokeClouds.push({
          x: sx,
          z: sz,
          radius: 7.5,
          life: 7.5,
          maxLife: 7.5,
          mesh,
        });
        for (const cop of sim.copsFoot) {
          if (cop.copClass === 'sniper') {
            cop.aimCharge = 0;
            if (cop.rig.laserLine) cop.rig.laserLine.visible = false;
          }
        }
        heistAudio.playSmokeDeploy(soundRef.current);
        setCallout('SMOKE SCREEN DEPLOYED! Enemy Lock Broken!', 'weapon');
      } else {
        if (sim.c4Charge) {
          dynamicGroup.remove(sim.c4Charge.mesh);
          disposeObjectTree(sim.c4Charge.mesh);
          sim.c4Charge = null;
        }
        const attachConvoy =
          Boolean(sim.convoy?.active) &&
          Math.hypot(sim.playerX - (sim.convoy?.x ?? 0), sim.playerZ - (sim.convoy?.z ?? 0)) < 6.5;
        const cx = attachConvoy && sim.convoy ? sim.convoy.x : sim.playerX + Math.sin(sim.playerYaw) * 3.0;
        const cy = attachConvoy ? 1.15 : 0.1;
        const cz = attachConvoy && sim.convoy ? sim.convoy.z : sim.playerZ + Math.cos(sim.playerYaw) * 3.0;
        const mesh = buildC4SatchelMesh();
        mesh.position.set(cx, cy, cz);
        dynamicGroup.add(mesh);
        sim.c4Charge = {
          active: true,
          x: cx,
          y: cy,
          z: cz,
          stuckToConvoy: attachConvoy,
          blinkTimer: 0,
          mesh,
        };
        heistAudio.playC4Plant(soundRef.current);
        setCallout(
          attachConvoy
            ? 'C4 STUCK TO CONVOY! Press [X] to Detonate!'
            : 'C4 PLANTED! Press [X] to Detonate!',
          'weapon'
        );
      }
    };

    const buyBlackMarketItem = (itemId: BlackMarketItemId) => {
      if (Math.hypot(sim.playerX - layout.blackMarketVan.x, sim.playerZ - layout.blackMarketVan.z) > 8.2) {
        setCallout('Move closer to Black Market Van!', 'danger');
        return;
      }
      const spec = BLACK_MARKET_ITEMS.find((it) => it.id === itemId);
      if (!spec) return;
      if (sim.cash < spec.cost) {
        setCallout(`Need $${spec.cost.toLocaleString()} for ${spec.label}!`, 'danger');
        return;
      }
      sim.cash -= spec.cost;
      heistAudio.playBlackMarketBuy(soundRef.current);
      spawnParticles(sim.playerX, 1.1, sim.playerZ, 16, 0x22d3ee, 8, 0.3);

      if (itemId === 'armor-pack') {
        sim.hp = sim.maxHp;
        sim.armor = sim.maxArmor;
        setCallout('BLACK MARKET: Full Health + Kevlar Restored!', 'loot');
      } else if (itemId === 'heavy-ammo') {
        let unlockedWeaponName = '';
        for (const wid of WEAPON_UNLOCK_ORDER) {
          if (!sim.weapons[wid].unlocked) {
            sim.weapons[wid].unlocked = true;
            sim.activeWeapon = wid;
            updateFirstPersonWeaponAppearance(wid);
            unlockedWeaponName = HEIST_WEAPONS[wid].name;
            break;
          }
        }
        for (const wid of HEIST_WEAPON_ORDER) {
          const w = sim.weapons[wid];
          const wSpec = HEIST_WEAPONS[wid];
          if (w.unlocked) {
            w.mag = wSpec.magSize;
            w.reserve = wSpec.reserveMax < 0 ? -1 : wSpec.reserveMax;
          }
        }
        setCallout(
          unlockedWeaponName
            ? `BLACK MARKET: ${unlockedWeaponName} Unlocked + Full Ammo!`
            : 'BLACK MARKET: All Arsenal Magazines Maxed!',
          'weapon'
        );
      } else if (itemId === 'gadget-pack') {
        for (const gid of HEIST_GADGET_ORDER) {
          sim.gadgets[gid].charges = HEIST_GADGETS[gid].maxCharges;
          sim.gadgets[gid].rechargeTimer = 0;
        }
        setCallout('BLACK MARKET: EMP, Smoke & C4 Refilled!', 'weapon');
      } else if (itemId === 'bulletproof-tires') {
        sim.bulletproofTiresSec = 45;
        const activeCar = sim.inVehicleId !== null ? sim.cars.find((c) => c.id === sim.inVehicleId) : null;
        if (activeCar) {
          activeCar.hp = activeCar.maxHp;
          activeCar.tireDamageSec = 0;
        }
        setCallout('BLACK MARKET: 45s Run-Flat Tires + Car Repair!', 'weapon');
      } else if (itemId === 'double-cash') {
        sim.doubleCashSec = 45;
        setCallout('BLACK MARKET: 2x Black Cash Active for 45s!', 'loot');
      }
    };

    const startOrActiveReload = (wid: HeistWeaponId) => {
      const w = sim.weapons[wid];
      const spec = HEIST_WEAPONS[wid];
      if (!w.unlocked || w.reserve === 0) return;

      // Active Reload Sweet Spot check!
      if (w.reloadTimer > 0) {
        const frac = 1 - w.reloadTimer / spec.reloadSec;
        if (frac >= 0.4 && frac <= 0.7) {
          w.reloadTimer = 0;
          completeReload(wid);
          sim.activeReloadBoostSec = 4.2;
          heistAudio.playReload(soundRef.current, true);
          setCallout('PERFECT ACTIVE RELOAD! +25% DMG', 'weapon');
        }
        return;
      }

      if (w.mag >= spec.magSize) return;
      w.reloadTimer = spec.reloadSec;
      heistAudio.playReload(soundRef.current, false);
    };

    const completeReload = (wid: HeistWeaponId) => {
      const w = sim.weapons[wid];
      const spec = HEIST_WEAPONS[wid];
      const needed = spec.magSize - w.mag;
      if (needed <= 0) return;
      if (w.reserve < 0) {
        w.mag = spec.magSize;
      } else {
        const take = Math.min(needed, w.reserve);
        w.mag += take;
        w.reserve -= take;
      }
    };

    const awardCompletedHeist = (viaBoat = false) => {
      const speedBonus = sim.escapeTimerSec > 0 ? 750 : 0;
      const cleanGetawayBonus = Math.round(sim.carryingLoot * (viaBoat ? 1.75 : 1.5));
      const totalPayout = awardCash(cleanGetawayBonus + speedBonus);
      sim.carryingLoot = 0;
      sim.heistsCompleted += 1;
      sim.heistStreak += 1;
      sim.escapeTimerSec = 0;
      sim.heistProgress = 0;
      sim.heistStage = 'breach';
      if (viaBoat) {
        sim.heat = Math.max(0, sim.heat - 240);
        sim.wantedStars = getWantedFromHeat(sim.heat).stars;
        heistAudio.playBoatHorn(soundRef.current);
      } else {
        addHeat(45);
        heistAudio.playHeistComplete(soundRef.current);
      }

      let unlockMsg = '';
      if (sim.heistsCompleted < WEAPON_UNLOCK_ORDER.length) {
        const nextWid = WEAPON_UNLOCK_ORDER[sim.heistsCompleted];
        if (nextWid && !sim.weapons[nextWid].unlocked) {
          sim.weapons[nextWid].unlocked = true;
          sim.activeWeapon = nextWid;
          updateFirstPersonWeaponAppearance(nextWid);
          unlockMsg = ` · ${HEIST_WEAPONS[nextWid].name} Unlocked!`;
        }
      }
      if (!unlockMsg) {
        for (const wid of HEIST_WEAPON_ORDER) {
          if (wid === 'pistol') continue;
          const w = sim.weapons[wid];
          if (w.unlocked) {
            const spec = HEIST_WEAPONS[wid];
            w.reserve = Math.min(spec.reserveMax, w.reserve + spec.magSize * 2);
          }
        }
      }

      const speedTag = speedBonus > 0 ? ` (+$${speedBonus} Speed!)` : '';
      const streakTag = sim.heistStreak >= 2 ? ` · ${sim.heistStreak}x Streak` : '';
      const methodTag = viaBoat ? 'HARBOR BOAT EXTRACTION (+75%)' : 'CLEAN GETAWAY';
      setCallout(
        `${methodTag}! +$${totalPayout.toLocaleString()}${speedTag}${streakTag}${unlockMsg}`,
        unlockMsg ? 'weapon' : 'loot'
      );
      spawnPickup(sim.hp < sim.maxHp * 0.75 ? 'medkit' : 'armor', sim.playerX + 2.5, sim.playerZ + 2.5);

      sim.contractCursor = (sim.contractCursor + 1) % CONTRACT_SITE_ORDER.length;
      sim.activeHeistIdx = CONTRACT_SITE_ORDER[sim.contractCursor];
      updateBeaconPlacement();
    };

    const camDirVec = new THREE.Vector3();
    const camRightVec = new THREE.Vector3();
    const shootDirVec = new THREE.Vector3();

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();

    const afterDraw = (cb: FrameRequestCallback) => {
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(cb);
        return;
      }
      const gl2 = gl as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          rafId = requestAnimationFrame(cb);
          return;
        }
        gl2.flush();
        const poll = () => {
          if (disposed) {
            gl2.deleteSync(sync);
            return;
          }
          const st = gl2.clientWaitSync(sync, 0, 0);
          if (st === gl2.TIMEOUT_EXPIRED) {
            setTimeout(poll, 4);
          } else {
            gl2.deleteSync(sync);
            rafId = requestAnimationFrame(cb);
          }
        };
        setTimeout(poll, 0);
      } else {
        rafId = requestAnimationFrame(cb);
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const activePhase = phaseRef.current;
      const mode = camModeRef.current;

      // Animate Elevated Metro Express Train
      sim.trainProgress = (sim.trainProgress + dt * 0.032) % 1;
      for (let c = 0; c < metroTrain.cars.length; c++) {
        const carSample = sampleMetroLoopPoint(sim.trainProgress - c * 0.025);
        metroTrain.cars[c].position.set(carSample.x, METRO_TRACK_Y + 0.12, carSample.z);
        metroTrain.cars[c].rotation.y = carSample.yaw;
        if (c === 0) {
          sim.trainX = carSample.x;
          sim.trainZ = carSample.z;
        } else if (c === 1) {
          sim.cargoTrainX = carSample.x;
          sim.cargoTrainZ = carSample.z;
        }
      }

      if (sim.vaultProp) {
        sim.vaultProp.rig.wheel.rotation.y += dt * 1.4;
        sim.vaultProp.rig.wheel.rotation.z += dt * 0.9;
        for (const n of sim.vaultProp.rig.nodes) {
          n.orb.rotation.y += dt * 2.4;
        }
      }

      // Spin Pay-n-Spray Holo Wrenches, Harbor Boat Bobbing & Black Market Crate
      for (const pnsRig of payNSprayRigs) {
        pnsRig.holoWrench.rotation.y += dt * 1.8;
        pnsRig.holoWrench.position.y = 5.45 + Math.sin(now * 0.0035) * 0.22;
      }
      escapeBoatRig.boatHull.position.y = -0.05 + Math.sin(now * 0.0026) * 0.14;
      escapeBoatRig.beaconBeam.visible = sim.heistStage === 'escape' && sim.carryingLoot > 0;
      blackMarketRig.holoCrate.rotation.y += dt * 1.9;
      blackMarketRig.holoCrate.position.y = 3.1 + Math.sin(now * 0.003) * 0.16;

      beaconRig.crystal.rotation.y += dt * 1.9;
      beaconRig.crystal.position.y = 2.35 + Math.sin(now * 0.004) * 0.35;
      const curTarget = getActiveHeistTarget();
      const progFrac = Math.max(0.01, Math.min(1, sim.heistProgress / curTarget.captureSec));
      beaconRig.progressRing.scale.set(progFrac, progFrac, 1);

      for (const p of sim.pickups) {
        p.mesh.rotation.y += dt * 2.1;
      }

      if (activePhase === 'ready') {
        fpWeaponRig.group.visible = false;
        fpCockpitRig.group.visible = false;
        playerRig.group.visible = true;
        const ang = now * 0.00028;
        camera.fov = 52;
        camera.updateProjectionMatrix();
        camera.position.set(Math.sin(ang) * 34, 23, Math.cos(ang) * 34);
        camera.lookAt(0, 2, 0);
        if (composer) composer.render();
        else renderer.render(scene, camera);
        afterDraw(tick);
        return;
      }

      if (activePhase === 'playing') {
        sim.survivalSec += dt;
        if (sim.wantedStars > 0) addHeat(dt * 2.2);
        if (sim.payNSprayCooldownSec > 0) sim.payNSprayCooldownSec = Math.max(0, sim.payNSprayCooldownSec - dt);
        if (sim.activeReloadBoostSec > 0) sim.activeReloadBoostSec = Math.max(0, sim.activeReloadBoostSec - dt);
        if (sim.chopperDownTimer > 0) sim.chopperDownTimer = Math.max(0, sim.chopperDownTimer - dt);
        if (sim.bulletproofTiresSec > 0) sim.bulletproofTiresSec = Math.max(0, sim.bulletproofTiresSec - dt);
        if (sim.doubleCashSec > 0) sim.doubleCashSec = Math.max(0, sim.doubleCashSec - dt);

        // Passive Gadget Recharging
        for (const gid of HEIST_GADGET_ORDER) {
          const g = sim.gadgets[gid];
          const gSpec = HEIST_GADGETS[gid];
          if (g.charges < gSpec.maxCharges) {
            g.rechargeTimer += dt;
            if (g.rechargeTimer >= gSpec.rechargeSec) {
              g.rechargeTimer = 0;
              g.charges += 1;
            }
          } else {
            g.rechargeTimer = 0;
          }
        }

        const inp = inputRef.current;
        if (touchLookCooldown > 0) touchLookCooldown = Math.max(0, touchLookCooldown - dt);

        if (Math.abs(inp.lookDeltaX) > 0 || Math.abs(inp.lookDeltaY) > 0) {
          touchLookCooldown = 1.4;
          if (mode === 'first-person') {
            sim.fpYaw -= inp.lookDeltaX * 0.0065;
            sim.fpPitch = Math.max(-0.95, Math.min(0.85, sim.fpPitch - inp.lookDeltaY * 0.0055));
          } else if (mode === 'chase') {
            sim.camYaw -= inp.lookDeltaX * 0.0062;
            sim.camPitch = Math.max(-0.65, Math.min(0.05, sim.camPitch - inp.lookDeltaY * 0.005));
          }
          inp.lookDeltaX = 0;
          inp.lookDeltaY = 0;
        }

        const keyTurn = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyZ') ? 1 : 0);
        if (keyTurn !== 0) {
          if (mode === 'first-person') sim.fpYaw += keyTurn * 2.3 * dt;
          else if (mode === 'chase') sim.camYaw += keyTurn * 2.3 * dt;
        }

        if (
          mode === 'first-person' &&
          document.pointerLockElement !== renderer.domElement &&
          pointerActive &&
          Math.abs(pointerNdc.x) > 0.45
        ) {
          const edgeStrength = (Math.abs(pointerNdc.x) - 0.45) / 0.55;
          sim.fpYaw -= Math.sign(pointerNdc.x) * edgeStrength * 2.1 * dt;
        }

        if (inp.weaponQueued) {
          const targetW = inp.weaponQueued;
          inp.weaponQueued = null;
          if (sim.weapons[targetW].unlocked) {
            sim.activeWeapon = targetW;
            updateFirstPersonWeaponAppearance(targetW);
          }
        }
        if (inp.reloadQueued) {
          inp.reloadQueued = false;
          startOrActiveReload(sim.activeWeapon);
        }

        if (inp.gadgetSelectQueued) {
          sim.activeGadget = inp.gadgetSelectQueued;
          inp.gadgetSelectQueued = null;
        }
        if (inp.gadgetCycleQueued) {
          inp.gadgetCycleQueued = false;
          const gIdx = HEIST_GADGET_ORDER.indexOf(sim.activeGadget);
          sim.activeGadget = HEIST_GADGET_ORDER[(gIdx + 1) % HEIST_GADGET_ORDER.length];
        }
        if (inp.gadgetDeployQueued) {
          inp.gadgetDeployQueued = false;
          deployOrDetonateGadget();
        }
        if (inp.blackMarketBuyQueued) {
          const itemId = inp.blackMarketBuyQueued;
          inp.blackMarketBuyQueued = null;
          buyBlackMarketItem(itemId);
        }

        // Update Smoke Clouds, EMP Waves & Stick-C4
        for (let i = sim.smokeClouds.length - 1; i >= 0; i--) {
          const sc = sim.smokeClouds[i];
          sc.life -= dt;
          if (sc.life <= 0) {
            dynamicGroup.remove(sc.mesh);
            disposeObjectTree(sc.mesh);
            sim.smokeClouds.splice(i, 1);
            continue;
          }
          const fade = Math.min(1, sc.life / 1.5);
          sc.mesh.rotation.y += dt * 0.25;
          sc.mesh.scale.setScalar(0.85 + (1 - sc.life / sc.maxLife) * 0.28);
          sc.mesh.traverse((ch) => {
            const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
            if (m && typeof m.opacity === 'number') m.opacity = 0.56 * fade;
          });
        }
        for (let i = sim.empWaves.length - 1; i >= 0; i--) {
          const ew = sim.empWaves[i];
          ew.life += dt;
          const frac = ew.life / ew.maxLife;
          if (frac >= 1) {
            dynamicGroup.remove(ew.mesh);
            disposeObjectTree(ew.mesh);
            sim.empWaves.splice(i, 1);
            continue;
          }
          const rad = 1 + frac * ew.maxRadius;
          ew.mesh.scale.set(rad, rad, 1);
          const mat = ew.mesh.material as THREE.MeshBasicMaterial;
          mat.opacity = 0.9 * (1 - frac);
        }
        if (sim.c4Charge?.active) {
          const c4 = sim.c4Charge;
          if (c4.stuckToConvoy && sim.convoy?.active) {
            c4.x = sim.convoy.x;
            c4.z = sim.convoy.z;
          } else {
            c4.stuckToConvoy = false;
          }
          c4.blinkTimer += dt * 7;
          c4.mesh.position.set(c4.x, c4.y, c4.z);
          c4.mesh.scale.setScalar(1 + Math.sin(c4.blinkTimer) * 0.14);
        }

        // Enter / Exit / Hijack Vehicle [E]
        if (inp.interactQueued) {
          inp.interactQueued = false;
          if (sim.inVehicleId !== null) {
            const car = sim.cars.find((c) => c.id === sim.inVehicleId);
            sim.inVehicleId = null;
            if (car) {
              const sideX = Math.cos(car.yaw) * 2.35;
              const sideZ = -Math.sin(car.yaw) * 2.35;
              const exitCol = resolveCircleCityCollision(car.x + sideX, car.z + sideZ, 0.65, buildings);
              sim.playerX = exitCol.x;
              sim.playerZ = exitCol.z;
              sim.walkVx = car.vx * 0.25;
              sim.walkVz = car.vz * 0.25;
              sim.fpYaw = car.yaw;
              sim.camYaw = car.yaw;
            }
            heistAudio.playCarDoor(soundRef.current);
          } else {
            let bestCar: SimCar | null = null;
            let bestTrafficIdx = -1;
            let bestDist = 4.6;
            for (const c of sim.cars) {
              if (c.destroyed) continue;
              const d = Math.hypot(c.x - sim.playerX, c.z - sim.playerZ);
              if (d < bestDist) {
                bestDist = d;
                bestCar = c;
              }
            }
            for (let tIdx = 0; tIdx < sim.trafficCars.length; tIdx++) {
              const tc = sim.trafficCars[tIdx];
              const d = Math.hypot(tc.x - sim.playerX, tc.z - sim.playerZ);
              if (d < bestDist) {
                bestDist = d;
                bestCar = null;
                bestTrafficIdx = tIdx;
              }
            }
            if (bestTrafficIdx >= 0) {
              const tc = sim.trafficCars[bestTrafficIdx];
              const colHex = tc.isTaxi ? 0xfacc15 : tc.colorHex;
              const tx = tc.x;
              const tz = tc.z;
              const tyaw = tc.yaw;
              const label = tc.isTaxi ? 'Metro Cab' : 'City Sedan';
              dynamicGroup.remove(tc.rig.group);
              disposeObjectTree(tc.rig.group);
              sim.trafficCars.splice(bestTrafficIdx, 1);
              spawnTrafficCar(Math.floor(Math.random() * 8));
              const newCar = spawnGetawayCar(tx, tz, tyaw, 'coupe', colHex);
              sim.inVehicleId = newCar.id;
              sim.playerY = 0;
              sim.playerVy = 0;
              sim.grounded = true;
              sim.fpYaw = newCar.yaw;
              sim.camYaw = newCar.yaw;
              heistAudio.playCarDoor(soundRef.current);
              setCallout(`CARJACKED ${label}!`, 'weapon');
            } else if (bestCar) {
              sim.inVehicleId = bestCar.id;
              sim.playerY = 0;
              sim.playerVy = 0;
              sim.grounded = true;
              sim.fpYaw = bestCar.yaw;
              sim.camYaw = bestCar.yaw;
              heistAudio.playCarDoor(soundRef.current);
            }
          }
        }

        let inputX = inp.moveX;
        let inputY = inp.moveY;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) inputY -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) inputY += 1;
        const inputMag = Math.hypot(inputX, inputY);
        if (inputMag > 1) {
          inputX /= inputMag;
          inputY /= inputMag;
        }
        const spacePressed = keys.has('Space') || inp.handbrake;
        const sprintPressed = keys.has('ShiftLeft') || keys.has('ShiftRight') || inp.sprint;

        if (sim.fireCd > 0) sim.fireCd -= dt;
        if (sim.muzzleTimer > 0) {
          sim.muzzleTimer -= dt;
          if (sim.muzzleTimer <= 0) {
            playerRig.muzzleFlash.visible = false;
            fpWeaponRig.muzzleFlash.visible = false;
          }
        }
        sim.fpRecoil = THREE.MathUtils.damp(sim.fpRecoil, 0, 16, dt);
        sim.spreadBloom = THREE.MathUtils.damp(sim.spreadBloom, 0, 6.5, dt);
        if (flashLight.intensity > 0.02) {
          flashLight.intensity = THREE.MathUtils.damp(flashLight.intensity, 0, 18, dt);
        } else {
          flashLight.intensity = 0;
        }

        for (const wid of HEIST_WEAPON_ORDER) {
          const w = sim.weapons[wid];
          if (w.reloadTimer > 0) {
            w.reloadTimer -= dt;
            if (w.reloadTimer <= 0) {
              w.reloadTimer = 0;
              completeReload(wid);
            }
          }
        }

        const drivingCar =
          sim.inVehicleId !== null
            ? sim.cars.find((c) => c.id === sim.inVehicleId && !c.destroyed) ?? null
            : null;

        sim.isAiming = !drivingCar && (rightMouseDown || inp.aiming);
        sim.isDrifting = false;

        if (drivingCar) {
          const spec = HEIST_VEHICLE_SPECS[drivingCar.kind];
          const upStats = getHeistUpgradeStats(upgradesRef.current);
          if (drivingCar.tireDamageSec > 0) {
            drivingCar.tireDamageSec = Math.max(0, drivingCar.tireDamageSec - dt);
          }
          const tirePenaltySpeed = drivingCar.tireDamageSec > 0 ? 0.52 : 1.0;
          const tirePenaltyGrip = drivingCar.tireDamageSec > 0 ? 0.45 : 1.0;

          const touchThrottle =
            Math.abs(inp.moveY) > 0.12
              ? -Math.sign(inp.moveY) * Math.min(1, Math.abs(inp.moveY) * 1.45)
              : 0;
          const rawThrottle =
            (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
            (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) +
            touchThrottle;
          const throttle = Math.max(-1, Math.min(1, rawThrottle));

          const rawSteer =
            (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
            (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
            (Math.abs(inp.moveX) > 0.12 ? inp.moveX : 0);
          const targetSteer = Math.max(-1, Math.min(1, rawSteer));

          if (sim.nitroBoostSfxCd > 0) sim.nitroBoostSfxCd -= dt;
          const wantBoost = sprintPressed && throttle > 0.15 && drivingCar.nitro > 4;
          if (wantBoost) {
            if (!drivingCar.boosting && sim.nitroBoostSfxCd <= 0) {
              sim.nitroBoostSfxCd = 0.55;
              heistAudio.playNitro(soundRef.current);
            }
            drivingCar.boosting = true;
            drivingCar.nitro = Math.max(0, drivingCar.nitro - 32 * dt);
          } else {
            drivingCar.boosting = false;
            drivingCar.nitro = Math.min(100, drivingCar.nitro + 10 * upStats.nitroRegenMul * dt);
          }

          drivingCar.steerAngle = THREE.MathUtils.damp(drivingCar.steerAngle, targetSteer, 13, dt);
          if (drivingCar.spinOutTimer > 0) drivingCar.spinOutTimer = Math.max(0, drivingCar.spinOutTimer - dt);

          const fwdX = Math.sin(drivingCar.yaw);
          const fwdZ = Math.cos(drivingCar.yaw);
          const rightX = Math.cos(drivingCar.yaw);
          const rightZ = -Math.sin(drivingCar.yaw);

          let vFwd = drivingCar.vx * fwdX + drivingCar.vz * fwdZ;
          let vLat = drivingCar.vx * rightX + drivingCar.vz * rightZ;

          const effectiveAccel = spec.accel * upStats.accelMul;
          const effectiveMaxSpeed = spec.maxSpeed * upStats.speedMul * tirePenaltySpeed;
          const boostAccelMul = drivingCar.boosting ? 1.45 : 1.0;
          const boostMaxSpeed = effectiveMaxSpeed * (drivingCar.boosting ? 1.24 : 1.0);

          if (throttle > 0.05) {
            vFwd += effectiveAccel * boostAccelMul * throttle * dt;
          } else if (throttle < -0.05) {
            const brakeMult = vFwd > 1.5 ? 1.65 : 0.78;
            vFwd += effectiveAccel * brakeMult * throttle * dt;
          } else {
            vFwd *= Math.exp(-1.45 * dt);
          }
          if (spacePressed) vFwd *= Math.exp(-1.85 * dt);

          vFwd = Math.max(-effectiveMaxSpeed * 0.5, Math.min(boostMaxSpeed, vFwd));

          const counterSteerBonus =
            Math.abs(vLat) > 1.5 && Math.sign(drivingCar.steerAngle) === Math.sign(vLat) ? 2.8 : 0;
          const lateralGrip =
            (drivingCar.spinOutTimer > 0
              ? 2.2
              : spacePressed
              ? 2.6 + counterSteerBonus * 0.5
              : 11.2 + counterSteerBonus) * tirePenaltyGrip;
          vLat *= Math.exp(-lateralGrip * dt);

          const absFwd = Math.abs(vFwd);
          const steerAuthority =
            Math.min(1, absFwd / 4.2) * (0.52 + 0.48 * (1 - absFwd / Math.max(1, boostMaxSpeed * 1.45)));
          const reverseSign = vFwd >= -0.25 ? 1 : -1;
          const driftTurnMult = spacePressed ? 1.38 : 1.0;

          const yawRate =
            drivingCar.steerAngle *
            spec.turnRate *
            upStats.turnMul *
            steerAuthority *
            reverseSign *
            driftTurnMult;

          drivingCar.angVel *= Math.exp(-4.2 * dt);
          drivingCar.yaw += (yawRate + drivingCar.angVel) * dt;

          const nFwdX = Math.sin(drivingCar.yaw);
          const nFwdZ = Math.cos(drivingCar.yaw);
          const nRightX = Math.cos(drivingCar.yaw);
          const nRightZ = -Math.sin(drivingCar.yaw);

          drivingCar.vx = nFwdX * vFwd + nRightX * vLat;
          drivingCar.vz = nFwdZ * vFwd + nRightZ * vLat;
          drivingCar.speed = vFwd;

          const lateralSlip = Math.abs(vLat);
          sim.isDrifting =
            (lateralSlip > 3.2 && absFwd > 7.0) ||
            drivingCar.spinOutTimer > 0 ||
            drivingCar.tireDamageSec > 0;

          if (sim.isDrifting) {
            sim.smokeCd -= dt;
            if (sim.smokeCd <= 0) {
              sim.smokeCd = 0.04;
              spawnParticles(
                drivingCar.x - nFwdX * 1.35,
                0.2,
                drivingCar.z - nFwdZ * 1.35,
                2,
                drivingCar.tireDamageSec > 0 ? 0xf97316 : 0xcbd5e1,
                3.4,
                0.38
              );
            }
          }

          const nextX = drivingCar.x + drivingCar.vx * dt;
          const nextZ = drivingCar.z + drivingCar.vz * dt;
          const col = resolveCircleCityCollision(nextX, nextZ, spec.radius, buildings);
          drivingCar.x = col.x;
          drivingCar.z = col.z;

          if (col.hit) {
            const impactDot = drivingCar.vx * col.hitNormalX + drivingCar.vz * col.hitNormalZ;
            if (impactDot < 0) {
              drivingCar.vx -= col.hitNormalX * impactDot * 1.15;
              drivingCar.vz -= col.hitNormalZ * impactDot * 1.15;
              const slamSpeed = Math.abs(impactDot);
              if (slamSpeed > 9.5) {
                drivingCar.hp -= (slamSpeed - 7) * 0.85;
                sim.shake = Math.min(0.75, sim.shake + slamSpeed * 0.018);
                heistAudio.playHit(soundRef.current, true);
                spawnParticles(drivingCar.x, 0.8, drivingCar.z, 7, 0xfacc15, 7, 0.25);
              }
            }
          }

          for (const other of sim.cars) {
            if (other.id === drivingCar.id || other.destroyed) continue;
            const otherSpec = HEIST_VEHICLE_SPECS[other.kind];
            const ox = drivingCar.x - other.x;
            const oz = drivingCar.z - other.z;
            const od = Math.hypot(ox, oz);
            const minD = spec.radius + otherSpec.radius;
            if (od > 0.01 && od < minD) {
              const nx = ox / od;
              const nz = oz / od;
              const overlap = minD - od;
              drivingCar.x += nx * overlap * 0.5;
              drivingCar.z += nz * overlap * 0.5;
              other.x -= nx * overlap * 0.5;
              other.z -= nz * overlap * 0.5;
              other.vx -= nx * Math.max(4, absFwd * 0.45);
              other.vz -= nz * Math.max(4, absFwd * 0.45);
              drivingCar.vx *= 0.78;
              drivingCar.vz *= 0.78;
              other.rig.group.position.set(other.x, 0, other.z);
              spawnParticles((drivingCar.x + other.x) * 0.5, 0.75, (drivingCar.z + other.z) * 0.5, 6, 0xfacc15, 6, 0.22);
            }
          }

          // Ramming Explosive Barrels with Getaway Car
          for (const br of sim.barrels) {
            if (br.hp <= 0) continue;
            if (Math.hypot(br.x - drivingCar.x, br.z - drivingCar.z) < spec.radius + 0.55) {
              br.hp = 0;
              br.respawnCd = 34;
              br.mesh.visible = false;
              drivingCar.hp -= 12;
              triggerExplosion(br.x, 0.5, br.z, 7.2, 185);
            }
          }

          // Stunt Ramp Physics & 3D Airborne Jumps!
          if (drivingCar.rampCooldownSec > 0) {
            drivingCar.rampCooldownSec = Math.max(0, drivingCar.rampCooldownSec - dt);
          }
          let rampFloorY = 0;
          for (const ramp of layout.stuntRamps) {
            const cosR = Math.cos(ramp.yaw);
            const sinR = Math.sin(ramp.yaw);
            const dxR = drivingCar.x - ramp.x;
            const dzR = drivingCar.z - ramp.z;
            const localX = dxR * cosR - dzR * sinR;
            const localZ = dxR * sinR + dzR * cosR;
            const halfW = ramp.width * 0.5 + 0.65;
            const halfL = ramp.length * 0.5 + 0.35;
            if (Math.abs(localX) <= halfW && Math.abs(localZ) <= halfL) {
              const tRamp = Math.max(0, Math.min(1, (localZ + ramp.length * 0.5) / ramp.length));
              rampFloorY = Math.max(rampFloorY, tRamp * ramp.height);
              if (tRamp > 0.72 && drivingCar.rampCooldownSec <= 0 && Math.abs(drivingCar.speed) > 13.5) {
                drivingCar.vy = Math.min(13.5, Math.abs(drivingCar.speed) * 0.42);
                drivingCar.y = Math.max(drivingCar.y, rampFloorY + 0.15);
                drivingCar.rampCooldownSec = 3.6;
                const jumpCash = awardCash(450);
                heistAudio.playStuntJump(soundRef.current);
                spawnParticles(drivingCar.x, drivingCar.y + 0.4, drivingCar.z, 16, 0x38bdf8, 9, 0.32);
                setCallout(`STUNT JUMP! +$${jumpCash.toLocaleString()}!`, 'loot');
              }
            }
          }
          if (drivingCar.y > rampFloorY || drivingCar.vy > 0) {
            drivingCar.vy -= 23 * dt;
            drivingCar.y += drivingCar.vy * dt;
            if (drivingCar.y <= rampFloorY) {
              if (drivingCar.vy < -6.5) {
                sim.shake = Math.min(0.75, sim.shake + 0.22);
                spawnParticles(drivingCar.x, rampFloorY + 0.2, drivingCar.z, 10, 0xfacc15, 7, 0.25);
              }
              drivingCar.y = rampFloorY;
              drivingCar.vy = 0;
            }
          } else {
            drivingCar.y = rampFloorY;
          }

          drivingCar.wheelRoll += (vFwd / 0.38) * dt;
          const airbornePitch = drivingCar.y > 0.35 ? -Math.max(-0.28, Math.min(0.32, drivingCar.vy * 0.032)) : 0;
          const targetPitch =
            airbornePitch ||
            (-throttle * (drivingCar.boosting ? 0.085 : 0.055) + (spacePressed && vFwd > 4 ? 0.065 : 0));
          const targetRoll = -drivingCar.steerAngle * Math.min(1, absFwd / 16) * 0.095;
          drivingCar.bodyPitch = THREE.MathUtils.damp(drivingCar.bodyPitch, targetPitch, 9, dt);
          drivingCar.bodyRoll = THREE.MathUtils.damp(drivingCar.bodyRoll, targetRoll, 9, dt);

          const braking = throttle < -0.05 || spacePressed;
          drivingCar.rig.brakeMat.color.setRGB(braking ? 3.2 : 1.25, braking ? 0.22 : 0.14, braking ? 0.16 : 0.1);
          for (const flame of drivingCar.rig.nitroFlames) {
            flame.visible = drivingCar.boosting;
            if (drivingCar.boosting) flame.scale.set(1, 1, 0.8 + Math.random() * 0.55);
          }

          drivingCar.rig.group.position.set(drivingCar.x, drivingCar.y, drivingCar.z);
          drivingCar.rig.group.rotation.y = drivingCar.yaw;
          drivingCar.rig.bodyShell.rotation.x = drivingCar.bodyPitch;
          drivingCar.rig.bodyShell.rotation.z = drivingCar.bodyRoll;

          for (const pivot of drivingCar.rig.frontSteerPivots) pivot.rotation.y = drivingCar.steerAngle * 0.44;
          for (const wSpin of drivingCar.rig.wheelSpinGroups) wSpin.rotation.x = drivingCar.wheelRoll;
          fpCockpitRig.steeringWheel.rotation.z = drivingCar.steerAngle * 0.95;

          sim.playerX = drivingCar.x;
          sim.playerY = drivingCar.y;
          sim.playerZ = drivingCar.z;

          // Check Pay-n-Spray Garage Bay entry (always delivers Stage 2 loot, repairs on cooldown)
          for (const pns of layout.payNSprays) {
            if (Math.hypot(pns.x - drivingCar.x, pns.z - drivingCar.z) < 4.7) {
              const canService = sim.payNSprayCooldownSec <= 0;
              const isDelivering = sim.heistStage === 'escape' && sim.carryingLoot > 0;
              if (canService || isDelivering) {
                if (canService) {
                  sim.payNSprayCooldownSec = 24;
                  drivingCar.hp = drivingCar.maxHp;
                  drivingCar.tireDamageSec = 0;
                  sim.armor = Math.min(sim.maxArmor, sim.armor + 35);
                  sim.heat = Math.max(0, sim.heat - 180);
                  sim.wantedStars = getWantedFromHeat(sim.heat).stars;
                  heistAudio.playPayNSpray(soundRef.current);
                  spawnParticles(drivingCar.x, 1.3, drivingCar.z, 22, 0x34d399, 9, 0.35);
                }
                if (isDelivering) {
                  awardCompletedHeist(false);
                } else if (canService) {
                  setCallout('PAY-N-SPRAY: Hull Repaired + Heat Dropped!', 'loot');
                }
              }
              break;
            }
          }

          // Check East Harbor Extraction Speedboat Dock (+75% Payout!)
          if (
            sim.heistStage === 'escape' &&
            sim.carryingLoot > 0 &&
            Math.hypot(layout.escapeBoat.dockX - drivingCar.x, layout.escapeBoat.dockZ - drivingCar.z) < 6.0
          ) {
            awardCompletedHeist(true);
          }

          if (drivingCar.hp <= 0) {
            drivingCar.destroyed = true;
            dynamicGroup.remove(drivingCar.rig.group);
            disposeObjectTree(drivingCar.rig.group);
            triggerExplosion(drivingCar.x, 1.0, drivingCar.z, 6.0, 90);
            sim.inVehicleId = null;
            damagePlayer(22);
            setCallout('Getaway Car Wrecked! Bail Out!', 'danger');
          }
        } else {
          // On-Foot Physics
          if (sim.dashCd > 0) sim.dashCd = Math.max(0, sim.dashCd - dt);

          let worldMoveX = inputX;
          let worldMoveZ = inputY;
          if (mode === 'first-person' || mode === 'chase') {
            const refYaw = mode === 'first-person' ? sim.fpYaw : sim.camYaw;
            const fwdX = Math.sin(refYaw);
            const fwdZ = Math.cos(refYaw);
            const rgtX = -Math.cos(refYaw);
            const rgtZ = Math.sin(refYaw);
            const fwdInput = -inputY;
            worldMoveX = fwdX * fwdInput + rgtX * inputX;
            worldMoveZ = fwdZ * fwdInput + rgtZ * inputX;
            const m = Math.hypot(worldMoveX, worldMoveZ);
            if (m > 1) {
              worldMoveX /= m;
              worldMoveZ /= m;
            }
          }

          if (spacePressed && sim.grounded) {
            sim.playerVy = 8.4;
            sim.grounded = false;
            if (sim.dashCd <= 0 && inputMag > 0.1) {
              sim.dashTimer = 0.22;
              sim.dashCd = 1.1;
              sim.dashVx = worldMoveX * 20;
              sim.dashVz = worldMoveZ * 20;
              spawnParticles(sim.playerX, 0.35, sim.playerZ, 7, 0x38bdf8, 5, 0.22);
            }
          }

          const adsSlow = sim.isAiming ? 0.68 : 1.0;
          const topWalkSpeed = (sprintPressed && !sim.isAiming ? 14.4 : 10.4) * adsSlow;
          const accelRate = sim.grounded ? 52 : 24;
          const frictionRate = sim.grounded ? 13 : 2.5;

          if (sim.dashTimer > 0) {
            sim.dashTimer -= dt;
            sim.walkVx = sim.dashVx;
            sim.walkVz = sim.dashVz;
          } else if (inputMag > 0.05) {
            sim.walkVx = THREE.MathUtils.damp(sim.walkVx, worldMoveX * topWalkSpeed, accelRate * 0.22, dt);
            sim.walkVz = THREE.MathUtils.damp(sim.walkVz, worldMoveZ * topWalkSpeed, accelRate * 0.22, dt);
          } else {
            sim.walkVx *= Math.exp(-frictionRate * dt);
            sim.walkVz *= Math.exp(-frictionRate * dt);
          }

          if (!sim.grounded) {
            sim.playerVy -= 24 * dt;
            sim.playerY += sim.playerVy * dt;
            if (sim.playerY <= 0) {
              sim.playerY = 0;
              sim.playerVy = 0;
              sim.grounded = true;
            }
          }

          const col = resolveCircleCityCollision(
            sim.playerX + sim.walkVx * dt,
            sim.playerZ + sim.walkVz * dt,
            0.55,
            buildings
          );
          if (col.hit) {
            const dot = sim.walkVx * col.hitNormalX + sim.walkVz * col.hitNormalZ;
            if (dot < 0) {
              sim.walkVx -= col.hitNormalX * dot;
              sim.walkVz -= col.hitNormalZ * dot;
            }
          }
          sim.playerX = col.x;
          sim.playerZ = col.z;

          const walkSpeed = Math.hypot(sim.walkVx, sim.walkVz);
          if (walkSpeed > 0.6 && sim.grounded) {
            sim.walkPhase += dt * (walkSpeed * 1.25);
            const swing = Math.sin(sim.walkPhase) * 0.5;
            playerRig.leftLeg.rotation.x = swing;
            playerRig.rightLeg.rotation.x = -swing;
            playerRig.leftArm.rotation.x = -swing * 0.7 - 0.35;
          } else {
            playerRig.leftLeg.rotation.x = THREE.MathUtils.lerp(playerRig.leftLeg.rotation.x, 0, 0.25);
            playerRig.rightLeg.rotation.x = THREE.MathUtils.lerp(playerRig.rightLeg.rotation.x, 0, 0.25);
            playerRig.leftArm.rotation.x = THREE.MathUtils.lerp(playerRig.leftArm.rotation.x, -0.35, 0.25);
          }
          playerRig.group.position.set(sim.playerX, sim.playerY, sim.playerZ);
        }

        // Unattended parked getaway cars settle smoothly
        for (const c of sim.cars) {
          if (c.id === sim.inVehicleId || c.destroyed) continue;
          if (c.y > 0) {
            c.vy -= 22 * dt;
            c.y = Math.max(0, c.y + c.vy * dt);
          }
          if (Math.abs(c.vx) > 0.05 || Math.abs(c.vz) > 0.05) {
            c.vx *= Math.exp(-3.5 * dt);
            c.vz *= Math.exp(-3.5 * dt);
            const col = resolveCircleCityCollision(
              c.x + c.vx * dt,
              c.z + c.vz * dt,
              HEIST_VEHICLE_SPECS[c.kind].radius,
              buildings
            );
            c.x = col.x;
            c.z = col.z;
            c.rig.group.position.set(c.x, c.y, c.z);
          }
        }

        // --- Live Cruising City Traffic (Taxis & Sedans) ---
        for (const tc of sim.trafficCars) {
          if (tc.turnCd > 0) tc.turnCd -= dt;
          const fwdX = Math.sin(tc.yaw);
          const fwdZ = Math.cos(tc.yaw);
          let blocked = false;
          const dp = Math.hypot(sim.playerX - tc.x, sim.playerZ - tc.z);
          if (dp < 8.5) {
            const dotP = ((sim.playerX - tc.x) * fwdX + (sim.playerZ - tc.z) * fwdZ) / Math.max(0.5, dp);
            if (dotP > 0.55) blocked = true;
          }
          if (!blocked) {
            for (const cv of sim.copsVeh) {
              const dc = Math.hypot(cv.x - tc.x, cv.z - tc.z);
              if (dc < 8.5 && ((cv.x - tc.x) * fwdX + (cv.z - tc.z) * fwdZ) / Math.max(0.5, dc) > 0.55) {
                blocked = true;
                break;
              }
            }
          }
          if (!blocked) {
            for (const other of sim.trafficCars) {
              if (other.id === tc.id) continue;
              const do2 = Math.hypot(other.x - tc.x, other.z - tc.z);
              if (do2 < 7.2 && ((other.x - tc.x) * fwdX + (other.z - tc.z) * fwdZ) / Math.max(0.5, do2) > 0.65) {
                blocked = true;
                break;
              }
            }
          }
          tc.speed = THREE.MathUtils.lerp(tc.speed, blocked ? 0 : tc.baseSpeed, 1 - Math.exp(-6 * dt));
          tc.x += fwdX * tc.speed * dt;
          tc.z += fwdZ * tc.speed * dt;
          tc.wheelRoll += (tc.speed / 0.38) * dt;

          // Keep traffic on road grid and smoothly turn at intersections or edges
          if (Math.abs(tc.x) > 122 || Math.abs(tc.z) > 122) {
            tc.x = Math.max(-120, Math.min(120, tc.x));
            tc.z = Math.max(-120, Math.min(120, tc.z));
            tc.yaw = normalizeAngle(tc.yaw + Math.PI);
            tc.turnCd = 1.5;
          } else if (tc.turnCd <= 0) {
            let nearIntX = false;
            let nearIntZ = false;
            for (const sc of STREET_COORDS) {
              if (Math.abs(tc.x - sc) < 1.2) nearIntX = true;
              if (Math.abs(tc.z - sc) < 1.2) nearIntZ = true;
            }
            if (nearIntX && nearIntZ && Math.random() < 0.35) {
              tc.yaw = normalizeAngle(tc.yaw + (Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2));
              tc.turnCd = 3.2;
            }
          }
          if (drivingCar && dp < 3.4) {
            const pushX = (tc.x - drivingCar.x) / Math.max(0.4, dp);
            const pushZ = (tc.z - drivingCar.z) / Math.max(0.4, dp);
            tc.x += pushX * (3.4 - dp);
            tc.z += pushZ * (3.4 - dp);
            drivingCar.vx *= 0.85;
            drivingCar.vz *= 0.85;
            tc.speed = 0;
            spawnParticles((tc.x + drivingCar.x) * 0.5, 0.8, (tc.z + drivingCar.z) * 0.5, 5, 0xfacc15, 5, 0.22);
          }
          tc.rig.group.position.set(tc.x, 0, tc.z);
          tc.rig.group.rotation.y = tc.yaw;
          for (const wSpin of tc.rig.wheelSpinGroups) wSpin.rotation.x = tc.wheelRoll;
        }

        // Respawn blown barrels over time
        for (const br of sim.barrels) {
          if (br.hp <= 0) {
            br.respawnCd -= dt;
            if (br.respawnCd <= 0) {
              br.hp = 40;
              br.mesh.visible = true;
            }
          }
        }

        // --- Camera Placement & Aiming ---
        const isFirstPerson = mode === 'first-person';
        playerRig.group.visible = !drivingCar && !isFirstPerson;
        fpWeaponRig.group.visible = isFirstPerson && !drivingCar;
        fpCockpitRig.group.visible = isFirstPerson && Boolean(drivingCar);
        fpWeaponRig.laserLine.visible = isFirstPerson && !drivingCar && sim.isAiming;

        const weaponSpec = HEIST_WEAPONS[sim.activeWeapon];

        if (isFirstPerson) {
          if (
            drivingCar &&
            document.pointerLockElement !== renderer.domElement &&
            touchLookPointerId === null &&
            touchLookCooldown <= 0
          ) {
            sim.fpYaw += normalizeAngle(drivingCar.yaw - sim.fpYaw) * Math.min(1, dt * 3.5);
          }

          const bobY =
            !drivingCar && sim.grounded && Math.hypot(sim.walkVx, sim.walkVz) > 0.8
              ? Math.sin(sim.walkPhase * 2) * (sim.isAiming ? 0.02 : 0.055)
              : 0;

          const eyeHeight = drivingCar ? 1.28 : 1.62 + sim.playerY + bobY;
          const eyeFwdOffset = drivingCar ? 0.15 : 0;
          const sx = (Math.random() - 0.5) * sim.shake * 0.22;
          const sy = (Math.random() - 0.5) * sim.shake * 0.22;

          camera.position.set(
            sim.playerX + Math.sin(sim.fpYaw) * eyeFwdOffset + sx,
            eyeHeight + sy,
            sim.playerZ + Math.cos(sim.fpYaw) * eyeFwdOffset
          );

          const cosP = Math.cos(sim.fpPitch);
          camera.lookAt(
            camera.position.x + Math.sin(sim.fpYaw) * cosP * 10,
            camera.position.y + Math.sin(sim.fpPitch) * 10,
            camera.position.z + Math.cos(sim.fpYaw) * cosP * 10
          );

          const speedRatio = drivingCar
            ? Math.min(1, Math.abs(drivingCar.speed) / 30)
            : sprintPressed && !sim.isAiming && Math.hypot(sim.walkVx, sim.walkVz) > 8
            ? 0.35
            : 0;
          const targetFov = sim.isAiming ? weaponSpec.adsZoomFov : 68 + speedRatio * 12;
          sim.camFov = THREE.MathUtils.damp(sim.camFov, targetFov, 11, dt);
          camera.fov = sim.camFov;
          camera.updateProjectionMatrix();
          sim.playerYaw = sim.fpYaw;

          const wState = sim.weapons[sim.activeWeapon];
          const reloadDip = wState.reloadTimer > 0 ? -0.18 : 0;
          const swayX = Math.cos(sim.walkPhase) * (Math.hypot(sim.walkVx, sim.walkVz) > 1 ? 0.015 : 0.002);
          const swayY = Math.abs(Math.sin(sim.walkPhase)) * (Math.hypot(sim.walkVx, sim.walkVz) > 1 ? 0.015 : 0.002);
          const adsX = sim.isAiming ? 0.03 : 0.25;
          const adsY = sim.isAiming ? -0.15 : -0.22;
          fpWeaponRig.gunPivot.position.set(
            adsX + swayX * (sim.isAiming ? 0.35 : 1),
            adsY - swayY * (sim.isAiming ? 0.35 : 1) + reloadDip,
            -0.44 + sim.fpRecoil * 0.085
          );
          fpWeaponRig.gunPivot.rotation.x = sim.fpRecoil * 0.2 + reloadDip * 2.2;
        } else if (mode === 'chase') {
          if (
            drivingCar &&
            !middleMouseDown &&
            document.pointerLockElement !== renderer.domElement &&
            touchLookPointerId === null &&
            touchLookCooldown <= 0
          ) {
            sim.camYaw += normalizeAngle(drivingCar.yaw - sim.camYaw) * Math.min(1, dt * 4.2);
          }

          const speedBoost = drivingCar ? Math.min(1, Math.abs(drivingCar.speed) / 32) : 0;
          const adsZoomBack = sim.isAiming ? -2.4 : 0;
          const distBack = (drivingCar ? 9.8 + speedBoost * 2.8 : 9.2) + adsZoomBack;
          const heightUp = (drivingCar ? 4.4 + speedBoost * 0.9 : 4.6) + (sim.isAiming ? -0.8 : 0);

          const desiredCamX = sim.playerX - Math.sin(sim.camYaw) * distBack;
          const desiredCamY = sim.playerY + heightUp - sim.camPitch * 5.2;
          const desiredCamZ = sim.playerZ - Math.cos(sim.camYaw) * distBack;

          sim.camX = THREE.MathUtils.damp(sim.camX, desiredCamX, 10, dt);
          sim.camY = THREE.MathUtils.damp(sim.camY, desiredCamY, 9, dt);
          sim.camZ = THREE.MathUtils.damp(sim.camZ, desiredCamZ, 10, dt);

          const desiredLookX = sim.playerX + Math.sin(sim.camYaw) * (sim.isAiming ? 6.2 : 4.2);
          const desiredLookY = sim.playerY + (drivingCar ? 1.3 : 1.55);
          const desiredLookZ = sim.playerZ + Math.cos(sim.camYaw) * (sim.isAiming ? 6.2 : 4.2);
          sim.camLookX = THREE.MathUtils.damp(sim.camLookX, desiredLookX, 12, dt);
          sim.camLookY = THREE.MathUtils.damp(sim.camLookY, desiredLookY, 12, dt);
          sim.camLookZ = THREE.MathUtils.damp(sim.camLookZ, desiredLookZ, 12, dt);

          if (sim.shake > 0) sim.shake = Math.max(0, sim.shake - dt * 2.4);
          camera.position.set(
            sim.camX + (Math.random() - 0.5) * sim.shake * 0.8,
            sim.camY + (Math.random() - 0.5) * sim.shake * 0.5,
            sim.camZ
          );
          camera.lookAt(sim.camLookX, sim.camLookY, sim.camLookZ);

          const sprintFov =
            !drivingCar && sprintPressed && Math.hypot(sim.walkVx, sim.walkVz) > 8 ? 5 : 0;
          const desiredFov = sim.isAiming
            ? Math.max(38, weaponSpec.adsZoomFov)
            : 55 + speedBoost * 12 + sprintFov;
          sim.camFov = THREE.MathUtils.damp(sim.camFov, desiredFov, 9, dt);
          camera.fov = sim.camFov;
          camera.updateProjectionMatrix();

          if (inp.aimActive && (Math.abs(inp.aimX) > 0.1 || Math.abs(inp.aimY) > 0.1)) {
            sim.playerYaw = Math.atan2(inp.aimX, inp.aimY);
          } else if (document.pointerLockElement === renderer.domElement) {
            sim.playerYaw = sim.camYaw;
          } else if (pointerActive && !drivingCar) {
            raycaster.setFromCamera(pointerNdc, camera);
            if (raycaster.ray.intersectPlane(aimPlane, aimPoint)) {
              let aimX = aimPoint.x;
              let aimZ = aimPoint.z;
              // Soft magnetic aim snap onto enemy near cursor ray
              let bestSnapD = 2.6;
              for (const cop of sim.copsFoot) {
                const d = Math.hypot(cop.x - aimPoint.x, cop.z - aimPoint.z);
                if (d < bestSnapD) {
                  bestSnapD = d;
                  aimX = cop.x;
                  aimZ = cop.z;
                }
              }
              const dx = aimX - sim.playerX;
              const dz = aimZ - sim.playerZ;
              if (dx * dx + dz * dz > 0.25) sim.playerYaw = Math.atan2(dx, dz);
            }
          } else if (Math.hypot(sim.walkVx, sim.walkVz) > 0.8) {
            sim.playerYaw = Math.atan2(sim.walkVx, sim.walkVz);
          } else {
            sim.playerYaw = sim.camYaw;
          }
        } else {
          // Tactical Overhead
          const speedZoom = drivingCar ? Math.min(8, Math.abs(drivingCar.speed) * 0.26) : 0;
          const lookAheadX = drivingCar
            ? Math.sin(drivingCar.yaw) * Math.min(6, Math.abs(drivingCar.speed) * 0.18)
            : Math.sin(sim.playerYaw) * 2.0;
          const lookAheadZ = drivingCar
            ? Math.cos(drivingCar.yaw) * Math.min(6, Math.abs(drivingCar.speed) * 0.18)
            : Math.cos(sim.playerYaw) * 2.0;

          const desiredCamX = sim.playerX + lookAheadX * 0.6;
          const desiredCamY = (sim.isAiming ? 19.5 : 23.5) + speedZoom;
          const desiredCamZ = sim.playerZ + 18.5 + speedZoom * 0.75 + lookAheadZ * 0.4;

          sim.camX = THREE.MathUtils.damp(sim.camX, desiredCamX, 6.5, dt);
          sim.camY = THREE.MathUtils.damp(sim.camY, desiredCamY, 5.5, dt);
          sim.camZ = THREE.MathUtils.damp(sim.camZ, desiredCamZ, 6.5, dt);

          if (sim.shake > 0) sim.shake = Math.max(0, sim.shake - dt * 2.4);
          camera.position.set(
            sim.camX + (Math.random() - 0.5) * sim.shake * 1.1,
            sim.camY,
            sim.camZ + (Math.random() - 0.5) * sim.shake * 1.1
          );
          camera.lookAt(sim.playerX + lookAheadX * 0.35, 0.8, sim.playerZ + lookAheadZ * 0.35);
          sim.camFov = THREE.MathUtils.damp(sim.camFov, 48, 8, dt);
          camera.fov = sim.camFov;
          camera.updateProjectionMatrix();

          if (inp.aimActive && (Math.abs(inp.aimX) > 0.1 || Math.abs(inp.aimY) > 0.1)) {
            sim.playerYaw = Math.atan2(inp.aimX, inp.aimY);
          } else if (pointerActive) {
            raycaster.setFromCamera(pointerNdc, camera);
            if (raycaster.ray.intersectPlane(aimPlane, aimPoint)) {
              const dx = aimPoint.x - sim.playerX;
              const dz = aimPoint.z - sim.playerZ;
              if (dx * dx + dz * dz > 0.15) sim.playerYaw = Math.atan2(dx, dz);
            }
          }
        }

        if (sim.shake > 0 && mode === 'first-person') {
          sim.shake = Math.max(0, sim.shake - dt * 2.6);
        }

        playerRig.group.rotation.y = sim.playerYaw;
        moonLight.position.set(sim.playerX + 34, 60, sim.playerZ + 26);
        moonLight.target.position.set(sim.playerX, 0, sim.playerZ);

        // --- Shooting ---
        const wantFire = leftMouseDown || inp.firing;
        if (wantFire && sim.fireCd <= 0) {
          const w = sim.weapons[sim.activeWeapon];
          const spec = HEIST_WEAPONS[sim.activeWeapon];
          if (w.reloadTimer <= 0) {
            if (w.mag > 0) {
              w.mag -= 1;
              sim.fireCd = spec.fireRateSec;
              sim.muzzleTimer = 0.055;
              sim.fpRecoil = 1.0;
              sim.spreadBloom = Math.min(2.6, sim.spreadBloom + spec.recoilKick * 9);
              const dmgMul = sim.activeReloadBoostSec > 0 ? 1.25 : 1.0;
              const adsSpread =
                (spec.spreadRad + sim.spreadBloom * 0.025) *
                (sim.isAiming ? spec.adsSpreadMul : 1.0);

              playerRig.muzzleFlash.visible = !isFirstPerson && !drivingCar;
              fpWeaponRig.muzzleFlash.visible = isFirstPerson && !drivingCar;
              (playerRig.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(spec.tracerColor);
              (fpWeaponRig.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(spec.tracerColor);

              if (isFirstPerson) {
                sim.fpPitch = Math.min(0.85, sim.fpPitch + spec.recoilKick * (sim.isAiming ? 0.45 : 0.75));
                camera.getWorldDirection(camDirVec);
                camRightVec.crossVectors(camDirVec, camera.up).normalize();
                const startX = camera.position.x + camDirVec.x * 0.8 + camRightVec.x * 0.14;
                const startY = camera.position.y + camDirVec.y * 0.8 - 0.06;
                const startZ = camera.position.z + camDirVec.z * 0.8 + camRightVec.z * 0.14;
                flashLight.color.setHex(spec.tracerColor);
                flashLight.position.set(startX, startY + 0.15, startZ);
                flashLight.intensity = 7.0;

                for (let p = 0; p < spec.pellets; p++) {
                  const sYaw = (Math.random() - 0.5) * adsSpread;
                  const sPitch = (Math.random() - 0.5) * adsSpread * 0.7;
                  shootDirVec
                    .copy(camDirVec)
                    .addScaledVector(camRightVec, sYaw)
                    .addScaledVector(camera.up, sPitch)
                    .normalize();
                  spawnBullet(
                    true,
                    startX,
                    startY,
                    startZ,
                    shootDirVec.x * spec.bulletSpeed,
                    shootDirVec.y * spec.bulletSpeed,
                    shootDirVec.z * spec.bulletSpeed,
                    spec.damage * dmgMul,
                    spec.range / spec.bulletSpeed,
                    spec.tracerColor,
                    spec.id === 'sniper' ? 2.4 : spec.id === 'launcher' ? 1.9 : spec.id === 'rifle' ? 1.5 : 1.0,
                    spec.critMul,
                    spec.splashRadius
                  );
                }
              } else {
                const muzzleX = sim.playerX + Math.sin(sim.playerYaw) * 1.15;
                const muzzleZ = sim.playerZ + Math.cos(sim.playerYaw) * 1.15;
                const muzzleY = 1.12 + sim.playerY;
                flashLight.color.setHex(spec.tracerColor);
                flashLight.position.set(muzzleX, muzzleY + 0.4, muzzleZ);
                flashLight.intensity = 7.0;

                // Smart elevation assist in 3P/Overhead when firing toward the elevated Metro Train
                let elevSlope = 0;
                if (sim.contractKind === 'metro-train' && sim.heistStage === 'breach') {
                  const tdx = sim.cargoTrainX - muzzleX;
                  const tdz = sim.cargoTrainZ - muzzleZ;
                  const tdist = Math.hypot(tdx, tdz);
                  if (tdist > 2 && tdist < 42) {
                    const aimDot =
                      (Math.sin(sim.playerYaw) * tdx + Math.cos(sim.playerYaw) * tdz) / tdist;
                    if (aimDot > 0.86) {
                      elevSlope = (METRO_TRACK_Y + 0.75 - muzzleY) / tdist;
                    }
                  }
                }

                for (let p = 0; p < spec.pellets; p++) {
                  const ang = sim.playerYaw + (Math.random() - 0.5) * adsSpread;
                  const dirX = Math.sin(ang);
                  const dirZ = Math.cos(ang);
                  const norm = Math.hypot(dirX, elevSlope, dirZ);
                  spawnBullet(
                    true,
                    muzzleX,
                    muzzleY,
                    muzzleZ,
                    (dirX / norm) * spec.bulletSpeed,
                    (elevSlope / norm) * spec.bulletSpeed,
                    (dirZ / norm) * spec.bulletSpeed,
                    spec.damage * dmgMul,
                    spec.range / spec.bulletSpeed,
                    spec.tracerColor,
                    spec.id === 'sniper' ? 2.4 : spec.id === 'launcher' ? 1.9 : spec.id === 'rifle' ? 1.5 : 1.0,
                    spec.critMul,
                    spec.splashRadius
                  );
                }
              }

              heistAudio.playGunshot(soundRef.current, sim.activeWeapon);
              if (sim.wantedStars === 0) addHeat(22);
              if (w.mag === 0) startOrActiveReload(sim.activeWeapon);
            } else {
              startOrActiveReload(sim.activeWeapon);
            }
          }
        }

        // --- Armored Convoy & Car Ramming ---
        if (sim.convoy?.active) {
          const cvy = sim.convoy;
          if (cvy.ramCd > 0) cvy.ramCd -= dt;
          const wp = CONVOY_WAYPOINTS[cvy.waypointIdx];
          const wdx = wp.x - cvy.x;
          const wdz = wp.z - cvy.z;
          const wd = Math.hypot(wdx, wdz);
          if (wd < 4.5) {
            cvy.waypointIdx = (cvy.waypointIdx + 1) % CONVOY_WAYPOINTS.length;
          } else {
            const spd = cvy.hp < cvy.maxHp * 0.5 ? 14.8 : 12.6;
            cvy.yaw = Math.atan2(wdx, wdz);
            cvy.x += (wdx / wd) * spd * dt;
            cvy.z += (wdz / wd) * spd * dt;
            cvy.wheelRoll += (spd / 0.45) * dt;
          }
          cvy.rig.group.position.set(cvy.x, 0, cvy.z);
          cvy.rig.group.rotation.y = cvy.yaw;
          for (const wg of cvy.rig.wheelSpinGroups) wg.rotation.x = cvy.wheelRoll;
          beaconRig.group.position.set(cvy.x, 0, cvy.z);

          // Ramming the Armored Convoy with your getaway car breaks its armor!
          if (drivingCar && cvy.ramCd <= 0) {
            const cdist = Math.hypot(drivingCar.x - cvy.x, drivingCar.z - cvy.z);
            if (cdist < 4.3) {
              cvy.ramCd = 0.55;
              const ramDmg = Math.max(40, Math.abs(drivingCar.speed) * 4.4 * (drivingCar.boosting ? 1.45 : 1));
              cvy.hp = Math.max(0, cvy.hp - ramDmg);
              registerHitmarker(true);
              heistAudio.playPitImpact(soundRef.current);
              spawnParticles((drivingCar.x + cvy.x) * 0.5, 1.0, (drivingCar.z + cvy.z) * 0.5, 16, 0xfacc15, 11, 0.34);
              const nx = (drivingCar.x - cvy.x) / Math.max(0.4, cdist);
              const nz = (drivingCar.z - cvy.z) / Math.max(0.4, cdist);
              drivingCar.vx = nx * 9.5;
              drivingCar.vz = nz * 9.5;
              drivingCar.hp -= 8;
              sim.shake = Math.min(0.85, sim.shake + 0.32);
            }
          }
        }

        // --- Contract Reroll [G] & Drill Surge [F] ---
        const inpHeist = inputRef.current;
        if (inpHeist.rerollJobQueued) {
          inpHeist.rerollJobQueued = false;
          if (sim.heistStage === 'breach') {
            sim.heistProgress = 0;
            sim.contractCursor = (sim.contractCursor + 1) % CONTRACT_SITE_ORDER.length;
            sim.activeHeistIdx = CONTRACT_SITE_ORDER[sim.contractCursor];
            updateBeaconPlacement();
            const nextT = getActiveHeistTarget();
            setCallout(`NEW CONTRACT: ${nextT.name}`, 'weapon');
          }
        }

        if (sim.heistStage === 'escape' && sim.escapeTimerSec > 0) {
          sim.escapeTimerSec = Math.max(0, sim.escapeTimerSec - dt);
        }

        if (sim.drillJamCd > 0) sim.drillJamCd = Math.max(0, sim.drillJamCd - dt);
        sim.drillNeedle += sim.drillDir * dt * 112;
        if (sim.drillNeedle >= 100) {
          sim.drillNeedle = 100;
          sim.drillDir = -1;
        } else if (sim.drillNeedle <= 0) {
          sim.drillNeedle = 0;
          sim.drillDir = 1;
        }

        // --- Multi-Stage Interactive Heist Capture ---
        const heistTarget = getActiveHeistTarget();
        if (sim.contractKind === 'metro-train' && sim.heistStage === 'breach') {
          beaconRig.group.position.set(sim.cargoTrainX, 0, sim.cargoTrainZ);
        }

        const captureRadius =
          sim.heistStage === 'escape'
            ? 5.2
            : sim.contractKind === 'metro-train'
            ? 17.5
            : sim.contractKind === 'armored-convoy'
            ? 7.2
            : 5.4;
        const distToHeist = Math.hypot(heistTarget.x - sim.playerX, heistTarget.z - sim.playerZ);

        if (inpHeist.surgeQueued) {
          inpHeist.surgeQueued = false;
          if (
            sim.heistStage === 'breach' &&
            (sim.contractKind === 'bank-heist' || sim.contractKind === 'casino-vault')
          ) {
            if (distToHeist > 14) {
              setCallout('Move closer to Vault to Surge Drill!', 'danger');
            } else if (sim.drillJamCd <= 0) {
              if (sim.drillNeedle >= 34 && sim.drillNeedle <= 68) {
                sim.heistProgress += heistTarget.captureSec * 0.36;
                heistAudio.playDrillSurge(soundRef.current, true);
                spawnParticles(heistTarget.x, 1.8, heistTarget.z, 18, 0x34d399, 10, 0.32);
                setCallout('DRILL SURGE! +36% BREACH!', 'loot');
              } else {
                sim.drillJamCd = 0.75;
                sim.heistProgress += heistTarget.captureSec * 0.06;
                heistAudio.playDrillSurge(soundRef.current, false);
                spawnParticles(heistTarget.x, 1.5, heistTarget.z, 8, 0xf97316, 6, 0.22);
              }
            }
          }
        }

        const triggerVaultBreachComplete = (bx: number, bz: number) => {
          sim.heistProgress = 0;
          const streakMul = 1 + Math.min(0.6, sim.heistStreak * 0.15);
          sim.carryingLoot = Math.round(heistTarget.reward * streakMul);
          sim.heistStage = 'escape';
          sim.escapeTimerSec = 35;
          addHeat(55);
          heistAudio.playHeistStage(soundRef.current);
          spawnParticles(bx, 1.6, bz, 30, 0xfacc15, 13, 0.42);
          flashLight.color.setHex(0xfacc15);
          flashLight.position.set(bx, 2.5, bz);
          flashLight.intensity = 16;

          // Burst 5 physical Gold Bullion Stacks onto the street!
          for (let g = 0; g < 5; g++) {
            const ang = (g / 5) * Math.PI * 2 + Math.random() * 0.45;
            const rad = 4.2 + Math.random() * 3.8;
            const gCol = resolveCircleCityCollision(
              bx + Math.cos(ang) * rad,
              bz + Math.sin(ang) * rad,
              0.9,
              buildings
            );
            spawnPickup('gold', gCol.x, gCol.z);
          }

          if (sim.contractKind === 'armored-convoy' || sim.contractKind === 'metro-train') {
            const bonusWeap: HeistWeaponId =
              !sim.weapons.launcher.unlocked
                ? 'launcher'
                : !sim.weapons.sniper.unlocked
                ? 'sniper'
                : 'rifle';
            const wCol = resolveCircleCityCollision(bx + 2.6, bz - 2.6, 0.9, buildings);
            spawnPickup('weapon', wCol.x, wCol.z, bonusWeap);
          }

          // Highlight the farther Pay-n-Spray bay (either bay delivers!)
          const d0 = Math.hypot(layout.payNSprays[0].x - sim.playerX, layout.payNSprays[0].z - sim.playerZ);
          const d1 = Math.hypot(layout.payNSprays[1].x - sim.playerX, layout.payNSprays[1].z - sim.playerZ);
          sim.escapeTargetIdx = d0 >= d1 ? 0 : 1;
          const dropName = layout.payNSprays[sim.escapeTargetIdx].name;
          setCallout(
            `VAULT CRACKED ($${sim.carryingLoot.toLocaleString()})! Grab Gold & Race to ${dropName}!`,
            'loot'
          );

          if (sim.copsFoot.length < 11) {
            const pt1 = pickSpawnStreetPoint(16, 28);
            spawnCopFoot(pt1.x, pt1.z, sim.wantedStars >= 3 ? 'swat' : 'shield');
            const pt2 = pickSpawnStreetPoint(16, 30);
            spawnCopFoot(pt2.x, pt2.z, 'patrol');
          }

          updateBeaconPlacement();
        };

        if (sim.heistStage === 'breach') {
          if (sim.contractKind === 'armored-convoy' && sim.convoy?.active) {
            if (distToHeist <= captureRadius) {
              if (sim.wantedStars === 0) addHeat(24);
              sim.convoy.hp = Math.max(0, sim.convoy.hp - dt * 52);
            }
            sim.heistProgress = (1 - sim.convoy.hp / sim.convoy.maxHp) * heistTarget.captureSec;
            if (sim.convoy.hp <= 0) {
              const cx = sim.convoy.x;
              const cz = sim.convoy.z;
              heistAudio.playExplosion(soundRef.current);
              triggerExplosion(cx, 1.0, cz, 5.5, 95);
              triggerVaultBreachComplete(cx, cz);
            }
          } else if (sim.contractKind === 'metro-train') {
            if (distToHeist <= captureRadius) {
              if (sim.wantedStars === 0) addHeat(24);
              sim.trainCargoHp = Math.max(0, sim.trainCargoHp - dt * 48);
            }
            sim.heistProgress = (1 - sim.trainCargoHp / sim.trainCargoMaxHp) * heistTarget.captureSec;
            if (sim.trainCargoHp <= 0) {
              const dropCol = resolveCircleCityCollision(sim.cargoTrainX, sim.cargoTrainZ, 1.5, buildings);
              heistAudio.playExplosion(soundRef.current);
              spawnParticles(sim.cargoTrainX, METRO_TRACK_Y, sim.cargoTrainZ, 26, 0x38bdf8, 13, 0.45);
              triggerVaultBreachComplete(dropCol.x, dropCol.z);
            }
          } else {
            if (distToHeist <= captureRadius) {
              if (sim.wantedStars === 0) addHeat(24);
              sim.heistProgress += dt;
            } else {
              sim.heistProgress = Math.max(0, sim.heistProgress - dt * 0.35);
            }
            if (!sim.alarmTriggered && sim.heistProgress >= heistTarget.captureSec * 0.35) {
              sim.alarmTriggered = true;
              heistAudio.playVaultAlarm(soundRef.current);
              setCallout('SECURITY ALARM TRIPPED! Guards Inbound!', 'heat');
              if (sim.copsFoot.length < 10) {
                const pt = pickSpawnStreetPoint(15, 26);
                spawnCopFoot(pt.x, pt.z, sim.contractKind === 'casino-vault' ? 'swat' : 'shield');
              }
            }
            if (sim.heistProgress >= heistTarget.captureSec) {
              triggerVaultBreachComplete(heistTarget.x, heistTarget.z);
            }
          }
        } else {
          // Stage 2 Escape (checking Pay-n-Spray bays OR Harbor Extraction Boat Dock on foot or in car)
          const nearBoatDock =
            sim.carryingLoot > 0 &&
            Math.hypot(layout.escapeBoat.dockX - sim.playerX, layout.escapeBoat.dockZ - sim.playerZ) < 6.0;
          if (nearBoatDock) {
            awardCompletedHeist(true);
          } else if (distToHeist <= captureRadius) {
            sim.heistProgress += dt;
            if (sim.heistProgress >= heistTarget.captureSec) {
              awardCompletedHeist(false);
            }
          } else {
            sim.heistProgress = Math.max(0, sim.heistProgress - dt * 0.45);
          }
        }

        // --- Roadblocks & Spike Strips (3★+) ---
        if (sim.wantedStars >= 3) {
          const maxRoadblocks = Math.min(4, sim.wantedStars - 1);
          sim.roadblockSpawnCd -= dt;
          if (sim.roadblockSpawnCd <= 0 && sim.roadblocks.length < maxRoadblocks) {
            spawnRoadblockAhead();
            sim.roadblockSpawnCd = 8.5;
          }
        }
        for (let rIdx = sim.roadblocks.length - 1; rIdx >= 0; rIdx--) {
          const rb = sim.roadblocks[rIdx];
          const rdist = Math.hypot(sim.playerX - rb.x, sim.playerZ - rb.z);
          if (rdist > 135 || rb.hp <= 0) {
            if (rb.hp <= 0) {
              spawnParticles(rb.x, 0.8, rb.z, 12, 0xf97316, 8, 0.3);
              heistAudio.playHit(soundRef.current, true);
            }
            dynamicGroup.remove(rb.rig.group);
            disposeObjectTree(rb.rig.group);
            sim.roadblocks.splice(rIdx, 1);
            continue;
          }
          if (drivingCar && rdist < 4.5 && drivingCar.y < 1.2) {
            const cosY = Math.cos(rb.yaw);
            const sinY = Math.sin(rb.yaw);
            const localX = (drivingCar.x - rb.x) * cosY - (drivingCar.z - rb.z) * sinY;
            const localZ = (drivingCar.x - rb.x) * sinY + (drivingCar.z - rb.z) * cosY;
            if (!rb.triggered && Math.abs(localX) < 2.5 && Math.abs(localZ) < 1.1) {
              rb.triggered = true;
              if (sim.bulletproofTiresSec > 0) {
                rb.hp = 0;
                spawnParticles(drivingCar.x, 0.4, drivingCar.z, 12, 0x22d3ee, 8, 0.28);
                setCallout('RUN-FLAT TIRES SHREDDED SPIKE STRIP!', 'weapon');
              } else {
                drivingCar.tireDamageSec = 3.2;
                drivingCar.spinOutTimer = 0.42;
                drivingCar.angVel += (Math.random() > 0.5 ? 1 : -1) * 2.2;
                heistAudio.playTireBlowout(soundRef.current);
                spawnParticles(drivingCar.x, 0.3, drivingCar.z, 14, 0xf97316, 9, 0.32);
                setCallout('SPIKE STRIP! TIRES BLOWN (3.2s)!', 'danger');
              }
            }
            if (Math.abs(localX) < 3.5 && Math.abs(localZ) < 1.35 && Math.abs(drivingCar.speed) > 9) {
              rb.hp = 0;
              drivingCar.hp -= sim.bulletproofTiresSec > 0 ? 3 : 10;
              sim.shake = Math.min(0.85, sim.shake + 0.25);
            }
          }
        }

        // --- Pickups ---
        for (let i = sim.pickups.length - 1; i >= 0; i--) {
          const pk = sim.pickups[i];
          pk.life -= dt;
          if (pk.life <= 0) {
            dynamicGroup.remove(pk.mesh);
            disposeObjectTree(pk.mesh);
            sim.pickups.splice(i, 1);
            continue;
          }
          const d = Math.hypot(pk.x - sim.playerX, pk.z - sim.playerZ);
          if (d < (drivingCar ? 3.1 : 1.9)) {
            if (pk.kind === 'gold') {
              const goldVal = sim.doubleCashSec > 0 ? 840 : 420;
              if (sim.heistStage === 'escape') {
                sim.carryingLoot += goldVal;
                setCallout(`+$${goldVal} Gold Bar Bagged!`, 'loot');
              } else {
                sim.cash += goldVal;
                setCallout(`+$${goldVal} Gold Bullion!`, 'loot');
              }
              heistAudio.playGoldGrab(soundRef.current);
            } else if (pk.kind === 'medkit') {
              heistAudio.playPickup(soundRef.current);
              sim.hp = Math.min(sim.maxHp, sim.hp + 45);
              if (drivingCar) drivingCar.hp = Math.min(drivingCar.maxHp, drivingCar.hp + 65);
              setCallout('+45 Health Restored', 'loot');
            } else if (pk.kind === 'armor') {
              heistAudio.playPickup(soundRef.current);
              sim.armor = Math.min(sim.maxArmor, sim.armor + 55);
              setCallout('+55 Kevlar Armor', 'weapon');
            } else if (pk.kind === 'cash') {
              heistAudio.playPickup(soundRef.current);
              const gained = awardCash(350);
              setCallout(`+$${gained} Cash Stash`, 'loot');
            } else if (pk.kind === 'weapon') {
              heistAudio.playPickup(soundRef.current);
              const grant = pk.weaponGrant ?? 'smg';
              const w = sim.weapons[grant];
              const spec = HEIST_WEAPONS[grant];
              if (!w.unlocked) {
                w.unlocked = true;
                sim.activeWeapon = grant;
                updateFirstPersonWeaponAppearance(grant);
                setCallout(`${spec.name} Unlocked & Equipped!`, 'weapon');
              } else {
                w.reserve =
                  spec.reserveMax < 0 ? -1 : Math.min(spec.reserveMax, w.reserve + spec.magSize * 2);
                setCallout(`+${spec.name} Ammo`, 'weapon');
              }
            }
            spawnParticles(pk.x, 0.9, pk.z, 10, pk.kind === 'gold' ? 0xfacc15 : 0x38bdf8, 6, 0.25);
            dynamicGroup.remove(pk.mesh);
            disposeObjectTree(pk.mesh);
            sim.pickups.splice(i, 1);
          }
        }

        // --- Police Spawning (Patrol, Shield, Sniper, SWAT & 4★+ Juggernaut Boss!) ---
        if (sim.wantedStars > 0) {
          const maxFootCops = 3 + sim.wantedStars * 3;
          const maxCopCars = sim.wantedStars === 1 ? 1 : sim.wantedStars === 2 ? 2 : sim.wantedStars + 1;

          sim.copSpawnCd -= dt;
          if (sim.copSpawnCd <= 0 && sim.copsFoot.length < maxFootCops) {
            const pt = pickSpawnStreetPoint(26, 56);
            const r = Math.random();
            let copClass: HeistCopClass = 'patrol';
            if (sim.wantedStars >= 4 && r < 0.36) copClass = 'swat';
            else if (sim.wantedStars >= 3 && r < 0.56) copClass = 'sniper';
            else if (sim.wantedStars >= 2 && r < 0.72) copClass = 'shield';
            spawnCopFoot(pt.x, pt.z, copClass);
            sim.copSpawnCd = Math.max(1.25, 4.4 - sim.wantedStars * 0.65);
          }

          if (sim.wantedStars >= 4) {
            const hasJugg = sim.copsFoot.some((c) => c.copClass === 'juggernaut');
            if (!hasJugg) {
              sim.juggernautCd -= dt;
              if (sim.juggernautCd <= 0) {
                sim.juggernautCd = 36;
                const jPt = pickSpawnStreetPoint(28, 46);
                spawnCopFoot(jPt.x, jPt.z, 'juggernaut');
                heistAudio.playJuggernautSiren(soundRef.current);
                setCallout('WARNING: ARMORED JUGGERNAUT DEPLOYED!', 'danger');
              }
            }
          }

          sim.copCarSpawnCd -= dt;
          if (sim.copCarSpawnCd <= 0 && sim.copsVeh.length < maxCopCars) {
            const kind: 'cruiser' | 'interceptor' | 'swat' =
              sim.wantedStars >= 4 && Math.random() < 0.45
                ? 'swat'
                : sim.wantedStars >= 3 && Math.random() < 0.55
                ? 'interceptor'
                : 'cruiser';
            spawnCopVehicle(kind);
            sim.copCarSpawnCd = Math.max(2.6, 7.5 - sim.wantedStars * 0.9);
          }
        }

        sim.carRespawnCd -= dt;
        if (sim.carRespawnCd <= 0) {
          sim.carRespawnCd = 14.0;
          if (sim.cars.length < 7) {
            const pt = pickSpawnStreetPoint(28, 78);
            const kinds: HeistVehicleId[] = ['coupe', 'muscle', 'armored'];
            const colors = [0xb91c1c, 0x0284c7, 0xd97706, 0x059669, 0x7c3aed];
            spawnGetawayCar(
              pt.x,
              pt.z,
              Math.random() * Math.PI * 2,
              kinds[Math.floor(Math.random() * kinds.length)],
              colors[Math.floor(Math.random() * colors.length)]
            );
          }
        }

        const playerVx = drivingCar ? drivingCar.vx : sim.walkVx;
        const playerVz = drivingCar ? drivingCar.vz : sim.walkVz;
        const playerInSmoke = sim.smokeClouds.some(
          (sc) => Math.hypot(sim.playerX - sc.x, sim.playerZ - sc.z) <= sc.radius
        );

        // --- Smarter Tactical Police Foot AI (Squad Flanking, Suppression, Reload/Cover, Lead Prediction, Juggernaut) ---
        for (let i = sim.copsFoot.length - 1; i >= 0; i--) {
          const cop = sim.copsFoot[i];
          const dx = sim.playerX - cop.x;
          const dz = sim.playerZ - cop.z;
          const dist = Math.hypot(dx, dz);

          if (dist > 130) {
            dynamicGroup.remove(cop.rig.group);
            disposeObjectTree(cop.rig.group);
            sim.copsFoot.splice(i, 1);
            continue;
          }

          if (cop.shieldDisabledTimer > 0) cop.shieldDisabledTimer = Math.max(0, cop.shieldDisabledTimer - dt);
          if (cop.rig.shieldGroup) cop.rig.shieldGroup.visible = cop.shieldDisabledTimer <= 0;
          if (cop.suppressedTimer > 0) cop.suppressedTimer = Math.max(0, cop.suppressedTimer - dt);

          // Check EMP Stun
          if (cop.stunTimer > 0) {
            cop.stunTimer = Math.max(0, cop.stunTimer - dt);
            cop.aimCharge = 0;
            if (cop.rig.laserLine) cop.rig.laserLine.visible = false;
            cop.rig.group.rotation.z = Math.sin(now * 0.03) * 0.14;
            if (Math.random() < 0.35) spawnParticles(cop.x, 1.1, cop.z, 1, 0x38bdf8, 3.5, 0.2);
            continue;
          } else {
            cop.rig.group.rotation.z = 0;
          }

          const desiredDist =
            cop.copClass === 'sniper'
              ? 30
              : cop.copClass === 'shield'
              ? 6.5
              : cop.copClass === 'juggernaut'
              ? 13.5
              : cop.copClass === 'swat'
              ? 12
              : 14;

          // Tactical Flanking Goal (circle around player based on squad slot flankAngle)
          const angFromPlayer = Math.atan2(cop.x - sim.playerX, cop.z - sim.playerZ);
          const flankDirAngle = angFromPlayer + cop.flankAngle * (dist < 22 ? 0.65 : 0.3);
          const flankTargetX = sim.playerX + Math.sin(flankDirAngle) * desiredDist;
          const flankTargetZ = sim.playerZ + Math.cos(flankDirAngle) * desiredDist;

          const navPt =
            dist > 18
              ? getStreetNavWaypoint(cop.x, cop.z, flankTargetX, flankTargetZ, buildings)
              : { x: flankTargetX, z: flankTargetZ };
          const ndx = navPt.x - cop.x;
          const ndz = navPt.z - cop.z;
          const ndist = Math.max(0.01, Math.hypot(ndx, ndz));

          const targetYaw = Math.atan2(dx, dz);
          cop.yaw = targetYaw;
          cop.rig.group.rotation.y = cop.yaw;

          const baseScale = cop.copClass === 'juggernaut' ? 1.3 : 1.0;
          const isReloading = cop.reloadTimer > 0;
          if (isReloading) {
            cop.reloadTimer = Math.max(0, cop.reloadTimer - dt);
            if (cop.reloadTimer <= 0) {
              cop.burstLeft = cop.copClass === 'juggernaut' ? 5 : cop.copClass === 'swat' ? 4 : 3;
            }
          }
          const isCrouching = isReloading || cop.suppressedTimer > 0;
          cop.rig.group.scale.y = baseScale * (isCrouching ? 0.82 : 1.0);

          const baseMoveSpeed =
            cop.copClass === 'juggernaut'
              ? 4.4
              : cop.copClass === 'shield'
              ? 5.2
              : cop.copClass === 'sniper'
              ? 5.6
              : cop.copClass === 'swat'
              ? 7.4
              : 6.5;
          const moveSpeed = baseMoveSpeed * (cop.suppressedTimer > 0 ? 0.65 : 1.0);

          let vx = 0;
          let vz = 0;
          if (isReloading && dist < 24) {
            // Sidestep laterally into cover while reloading
            vx = (-dz / Math.max(0.1, dist)) * moveSpeed * 0.85 * cop.strafeSign;
            vz = (dx / Math.max(0.1, dist)) * moveSpeed * 0.85 * cop.strafeSign;
          } else if (dist > desiredDist + 2) {
            vx = (ndx / ndist) * moveSpeed;
            vz = (ndz / ndist) * moveSpeed;
          } else if (dist < Math.max(4.5, desiredDist - 6)) {
            vx = -(dx / Math.max(0.1, dist)) * moveSpeed * 0.65;
            vz = -(dz / Math.max(0.1, dist)) * moveSpeed * 0.65;
          } else if (cop.copClass !== 'sniper') {
            vx = (-dz / Math.max(0.1, dist)) * moveSpeed * 0.62 * cop.strafeSign;
            vz = (dx / Math.max(0.1, dist)) * moveSpeed * 0.62 * cop.strafeSign;
          }

          // Separation from fellow officers so squads don't stack on top of one another
          for (let j = 0; j < sim.copsFoot.length; j++) {
            if (j === i) continue;
            const other = sim.copsFoot[j];
            const sx = cop.x - other.x;
            const sz = cop.z - other.z;
            const sd = Math.hypot(sx, sz);
            if (sd > 0.01 && sd < 1.85) {
              vx += (sx / sd) * 3.8;
              vz += (sz / sd) * 3.8;
            }
          }

          const col = resolveCircleCityCollision(cop.x + vx * dt, cop.z + vz * dt, 0.55, buildings);
          if (col.hit) {
            const altX = cop.x + col.hitNormalZ * cop.strafeSign * moveSpeed * 0.85 * dt;
            const altZ = cop.z + -col.hitNormalX * cop.strafeSign * moveSpeed * 0.85 * dt;
            const col2 = resolveCircleCityCollision(altX, altZ, 0.55, buildings);
            cop.x = col2.x;
            cop.z = col2.z;
          } else {
            cop.x = col.x;
            cop.z = col.z;
          }
          cop.rig.group.position.set(cop.x, 0, cop.z);

          // Animate cop legs
          const mSpd = Math.hypot(vx, vz);
          if (mSpd > 0.4) {
            cop.walkPhase += dt * mSpd * 1.3;
            const sw = Math.sin(cop.walkPhase) * 0.48;
            cop.rig.leftLeg.rotation.x = sw;
            cop.rig.rightLeg.rotation.x = -sw;
          }

          if (drivingCar && drivingCar.y < 1.2 && dist < 2.35 && Math.abs(drivingCar.speed) > 7.5) {
            const ramDmg = HEIST_VEHICLE_SPECS[drivingCar.kind].ramDamage * (Math.abs(drivingCar.speed) / 18);
            cop.hp -= cop.copClass === 'juggernaut' ? ramDmg * 0.45 : ramDmg;
            spawnParticles(cop.x, 0.9, cop.z, 10, 0xef4444, 7, 0.28);
            heistAudio.playHit(soundRef.current, true);
            if (cop.hp <= 0) {
              sim.copsDown += 1;
              if (cop.copClass === 'juggernaut') {
                const jBounty = awardCash(1200);
                sim.juggernautCd = 34;
                addHeat(45);
                spawnPickup('gold', cop.x, cop.z);
                spawnPickup('armor', cop.x + 1.1, cop.z);
                setCallout(`JUGGERNAUT RAMMED DOWN! +$${jBounty.toLocaleString()}!`, 'loot');
              } else {
                addHeat(16);
                if (Math.random() < 0.3) spawnPickup('cash', cop.x, cop.z);
              }
              dynamicGroup.remove(cop.rig.group);
              disposeObjectTree(cop.rig.group);
              sim.copsFoot.splice(i, 1);
              continue;
            }
          }

          const copInSmoke = sim.smokeClouds.some(
            (sc) => Math.hypot(cop.x - sc.x, cop.z - sc.z) <= sc.radius
          );
          const blindedBySmoke = playerInSmoke || copInSmoke;
          const hasLos = !segmentIntersectsAabb(cop.x, cop.z, sim.playerX, sim.playerZ, buildings, true);

          if (cop.copClass === 'sniper') {
            if (hasLos && !blindedBySmoke && dist < 48 && dist > 8) {
              cop.aimCharge += dt * (cop.suppressedTimer > 0 ? 0.5 : 1.0);
              if (cop.rig.laserLine) cop.rig.laserLine.visible = cop.aimCharge > 0.15;
              if (cop.aimCharge >= 1.15) {
                cop.aimCharge = 0;
                if (cop.rig.laserLine) cop.rig.laserLine.visible = false;
                const leadT = Math.min(0.6, dist / 68) * 0.68;
                const leadAng = Math.atan2(
                  sim.playerX + playerVx * leadT - cop.x,
                  sim.playerZ + playerVz * leadT - cop.z
                );
                const shotAng = leadAng + (Math.random() - 0.5) * 0.035;
                spawnBullet(
                  false,
                  cop.x + Math.sin(shotAng) * 0.95,
                  1.15,
                  cop.z + Math.cos(shotAng) * 0.95,
                  Math.sin(shotAng) * 68,
                  0,
                  Math.cos(shotAng) * 68,
                  20,
                  1.0,
                  0xf43f5e,
                  2.0
                );
                heistAudio.playGunshot(soundRef.current, 'sniper');
              }
            } else {
              cop.aimCharge = Math.max(0, cop.aimCharge - dt * 1.5);
              if (cop.rig.laserLine) cop.rig.laserLine.visible = false;
            }
          } else if (!isReloading) {
            cop.fireCd -= dt;
            if (cop.fireCd <= 0 && dist < 30 && hasLos) {
              const spd = cop.copClass === 'juggernaut' ? 37 : cop.copClass === 'swat' ? 35 : 29;
              const leadT = Math.min(0.65, dist / spd) * 0.65;
              const leadAng = Math.atan2(
                sim.playerX + playerVx * leadT - cop.x,
                sim.playerZ + playerVz * leadT - cop.z
              );
              const smokeSpread = blindedBySmoke ? 0.44 : 0;
              const supSpread = cop.suppressedTimer > 0 ? 0.14 : 0;
              const baseSpread =
                cop.copClass === 'juggernaut' ? 0.14 : cop.copClass === 'swat' ? 0.09 : 0.15;
              const shotAng = leadAng + (Math.random() - 0.5) * (baseSpread + smokeSpread + supSpread);
              spawnBullet(
                false,
                cop.x + Math.sin(shotAng) * 0.85,
                cop.copClass === 'juggernaut' ? 1.35 : 1.12,
                cop.z + Math.cos(shotAng) * 0.85,
                Math.sin(shotAng) * spd,
                0,
                Math.cos(shotAng) * spd,
                cop.copClass === 'juggernaut' ? 13 : cop.copClass === 'swat' ? 11 : 7,
                1.1,
                cop.copClass === 'juggernaut' ? 0xf97316 : 0xf43f5e,
                cop.copClass === 'juggernaut' ? 1.4 : 1.0
              );
              cop.burstLeft -= 1;
              if (cop.burstLeft <= 0) {
                cop.reloadTimer = cop.copClass === 'juggernaut' ? 1.35 : 1.65;
              } else {
                const smokeDelay = blindedBySmoke ? 2.0 : 1.0;
                cop.fireCd =
                  (cop.copClass === 'juggernaut'
                    ? 0.14
                    : cop.copClass === 'swat'
                    ? 0.24
                    : Math.max(0.45, 0.85 - sim.wantedStars * 0.08)) * smokeDelay;
              }
            }
          }
        }

        // --- Smarter Street-Graph & Intercept Police Vehicles AI ---
        const flashOnRed = Math.floor(now / 150) % 2 === 0;
        let nearestCopDist = Infinity;
        let nearestCopX = 0;
        let nearestCopZ = 0;

        for (let i = sim.copsVeh.length - 1; i >= 0; i--) {
          const cv = sim.copsVeh[i];
          const redMat = cv.rig.redBeacon.material as THREE.MeshBasicMaterial;
          const blueMat = cv.rig.blueBeacon.material as THREE.MeshBasicMaterial;
          if (flashOnRed) {
            redMat.color.setRGB(3.0, 0.25, 0.25);
            blueMat.color.setRGB(0.05, 0.1, 0.28);
          } else {
            redMat.color.setRGB(0.25, 0.04, 0.04);
            blueMat.color.setRGB(0.25, 1.35, 3.2);
          }

          const dx = sim.playerX - cv.x;
          const dz = sim.playerZ - cv.z;
          const dist = Math.hypot(dx, dz);
          if (dist < nearestCopDist) {
            nearestCopDist = dist;
            nearestCopX = cv.x;
            nearestCopZ = cv.z;
          }

          if (cv.empStunTimer > 0) {
            cv.empStunTimer = Math.max(0, cv.empStunTimer - dt);
            cv.vx *= Math.exp(-5.0 * dt);
            cv.vz *= Math.exp(-5.0 * dt);
            cv.speed = Math.hypot(cv.vx, cv.vz);
            if (Math.random() < 0.45) spawnParticles(cv.x, 1.1, cv.z, 2, 0x38bdf8, 4.5, 0.25);
          } else if (cv.spinOutTimer > 0) {
            cv.spinOutTimer = Math.max(0, cv.spinOutTimer - dt);
            cv.yaw += cv.angVel * dt;
            cv.angVel *= Math.exp(-1.9 * dt);
            cv.vx *= Math.exp(-2.1 * dt);
            cv.vz *= Math.exp(-2.1 * dt);
            cv.speed = Math.hypot(cv.vx, cv.vz);
            if (Math.random() < 0.55) spawnParticles(cv.x, 0.22, cv.z, 1, 0x94a3b8, 2.5, 0.34);
          } else if (cv.reverseTimer > 0) {
            cv.reverseTimer -= dt;
            const revYaw = cv.yaw + 1.4 * dt * (cv.id % 2 === 0 ? 1 : -1);
            cv.yaw = revYaw;
            const cFwdX = Math.sin(cv.yaw);
            const cFwdZ = Math.cos(cv.yaw);
            cv.vx = -cFwdX * 8.5;
            cv.vz = -cFwdZ * 8.5;
            cv.speed = -8.5;
          } else {
            // Cutoff Intercept Prediction + Close-Range PIT Flank + 3-Whisker & Hazard Avoidance
            let aimX = sim.playerX;
            let aimZ = sim.playerZ;
            if (cv.tacticalRole === 'cutoff' && dist > 14) {
              aimX = Math.max(-124, Math.min(124, sim.playerX + playerVx * 1.45));
              aimZ = Math.max(-124, Math.min(124, sim.playerZ + playerVz * 1.45));
            }
            if (drivingCar && dist > 5.5 && dist < 17 && cv.kind !== 'swat') {
              const pFwdX = Math.sin(drivingCar.yaw);
              const pFwdZ = Math.cos(drivingCar.yaw);
              const pRightX = Math.cos(drivingCar.yaw);
              const pRightZ = -Math.sin(drivingCar.yaw);
              const sideSign = cv.id % 2 === 0 ? 1 : -1;
              aimX = drivingCar.x - pFwdX * 1.45 + pRightX * sideSign * 1.35;
              aimZ = drivingCar.z - pFwdZ * 1.45 + pRightZ * sideSign * 1.35;
            } else {
              const nav = getStreetNavWaypoint(cv.x, cv.z, aimX, aimZ, buildings);
              aimX = nav.x;
              aimZ = nav.z;
            }

            let targetYaw = Math.atan2(aimX - cv.x, aimZ - cv.z);

            // 3-Whisker forward building + roadblock + barrel avoidance
            const probeDist = 7.5;
            const checkAheadBlocked = (testYaw: number) => {
              const tx = cv.x + Math.sin(testYaw) * probeDist;
              const tz = cv.z + Math.cos(testYaw) * probeDist;
              if (segmentIntersectsAabb(cv.x, cv.z, tx, tz, buildings)) return true;
              for (const rb of sim.roadblocks) {
                if (rb.hp > 0 && Math.hypot(rb.x - tx, rb.z - tz) < 3.6) return true;
              }
              return false;
            };
            if (checkAheadBlocked(cv.yaw)) {
              const leftYaw = cv.yaw + 0.68;
              const rightYaw = cv.yaw - 0.68;
              const blockedL = checkAheadBlocked(leftYaw);
              const blockedR = checkAheadBlocked(rightYaw);
              if (!blockedL && blockedR) targetYaw = leftYaw;
              else if (!blockedR && blockedL) targetYaw = rightYaw;
              else targetYaw = cv.yaw + (cv.id % 2 === 0 ? 1.0 : -1.0);
            }

            const yawDiff = normalizeAngle(targetYaw - cv.yaw);
            const turnSpeed = cv.kind === 'interceptor' ? 3.1 : cv.kind === 'swat' ? 2.1 : 2.55;
            cv.yaw += Math.max(-turnSpeed * dt, Math.min(turnSpeed * dt, yawDiff));

            const maxSpd =
              cv.kind === 'interceptor'
                ? 25.5 + sim.wantedStars * 1.15
                : cv.kind === 'swat'
                ? 19.5
                : 22.5 + sim.wantedStars * 0.75;

            const desiredSpd = dist > 6 ? maxSpd : 11;
            const cFwdX = Math.sin(cv.yaw);
            const cFwdZ = Math.cos(cv.yaw);
            const cRightX = Math.cos(cv.yaw);
            const cRightZ = -Math.sin(cv.yaw);

            let vFwd = cv.vx * cFwdX + cv.vz * cFwdZ;
            let vLat = cv.vx * cRightX + cv.vz * cRightZ;
            vFwd = THREE.MathUtils.lerp(vFwd, desiredSpd, 1 - Math.exp(-3.6 * dt));
            vLat *= Math.exp(-9.0 * dt);
            cv.vx = cFwdX * vFwd + cRightX * vLat;
            cv.vz = cFwdZ * vFwd + cRightZ * vLat;
            cv.speed = vFwd;

            if (Math.hypot(cv.vx, cv.vz) < 1.6 && dist > 10) {
              cv.stuckTimer += dt;
              if (cv.stuckTimer > 0.75) {
                cv.stuckTimer = 0;
                cv.reverseTimer = 0.65;
              }
            } else {
              cv.stuckTimer = 0;
            }
          }

          // Police vehicle separation so cruisers don't stack together
          for (let j = i - 1; j >= 0; j--) {
            const other = sim.copsVeh[j];
            const ox = cv.x - other.x;
            const oz = cv.z - other.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.01 && od < 4.2) {
              const overlap = (4.2 - od) * 0.5;
              cv.x += (ox / od) * overlap;
              cv.z += (oz / od) * overlap;
              other.x -= (ox / od) * overlap;
              other.z -= (oz / od) * overlap;
            }
          }

          const stepX = cv.x + cv.vx * dt;
          const stepZ = cv.z + cv.vz * dt;
          const col = resolveCircleCityCollision(stepX, stepZ, 2.05, buildings);
          if (col.hit) {
            const impactDot = cv.vx * col.hitNormalX + cv.vz * col.hitNormalZ;
            if (impactDot < 0) {
              cv.vx -= col.hitNormalX * impactDot * 1.2;
              cv.vz -= col.hitNormalZ * impactDot * 1.2;
              const wallSlam = Math.abs(impactDot);
              if (cv.spinOutTimer > 0 && wallSlam > 6.5) {
                cv.hp -= 48 + wallSlam * 3.2;
                spawnParticles(cv.x, 0.9, cv.z, 14, 0xfacc15, 9, 0.3);
                heistAudio.playPitImpact(soundRef.current);
              }
            }
            const awayYaw = Math.atan2(col.hitNormalX, col.hitNormalZ);
            cv.yaw += normalizeAngle(awayYaw - cv.yaw) * 0.32;
          }
          cv.x = col.x;
          cv.z = col.z;
          cv.wheelRoll += (cv.speed / 0.38) * dt;
          cv.rig.group.position.set(cv.x, 0, cv.z);
          cv.rig.group.rotation.y = cv.yaw;
          for (const wSpin of cv.rig.wheelSpinGroups) wSpin.rotation.x = cv.wheelRoll;

          // SWAT Van troop deployment
          if (cv.kind === 'swat' && cv.empStunTimer <= 0) {
            cv.dropCd -= dt;
            if (cv.dropCd <= 0 && dist < 24 && sim.copsFoot.length < 18) {
              cv.dropCd = 11.0;
              const dropCol = resolveCircleCityCollision(cv.x - Math.cos(cv.yaw) * 2.5, cv.z + Math.sin(cv.yaw) * 2.5, 0.6, buildings);
              spawnCopFoot(dropCol.x, dropCol.z, Math.random() < 0.45 ? 'shield' : 'swat');
            }
          }

          if (cv.ramCd > 0) cv.ramCd -= dt;
          const hitRadius = drivingCar ? 3.55 : 2.3;
          const playerOnGroundLevel = !drivingCar || drivingCar.y < 1.25;
          if (playerOnGroundLevel && dist < hitRadius && cv.ramCd <= 0) {
            cv.ramCd = 0.62;
            if (drivingCar) {
              const pSpec = HEIST_VEHICLE_SPECS[drivingCar.kind];
              const boostFactor = drivingCar.boosting ? 1.45 : 1.0;
              const relSpeed = Math.hypot(drivingCar.vx - cv.vx, drivingCar.vz - cv.vz);
              const pushX = (drivingCar.x - cv.x) / Math.max(0.5, dist);
              const pushZ = (drivingCar.z - cv.z) / Math.max(0.5, dist);

              const copFwdX = Math.sin(cv.yaw);
              const copFwdZ = Math.cos(cv.yaw);
              const copRightX = Math.cos(cv.yaw);
              const copRightZ = -Math.sin(cv.yaw);
              const toPlayerX = (drivingCar.x - cv.x) / Math.max(0.4, dist);
              const toPlayerZ = (drivingCar.z - cv.z) / Math.max(0.4, dist);
              const copFwdDot = toPlayerX * copFwdX + toPlayerZ * copFwdZ;
              const copSideDot = toPlayerX * copRightX + toPlayerZ * copRightZ;

              const isPlayerPit =
                Math.abs(drivingCar.speed) > 10.5 &&
                ((copFwdDot < 0.42 && Math.abs(copSideDot) > 0.3) ||
                  (drivingCar.boosting && relSpeed > 13));

              if (isPlayerPit) {
                const spinDir = copSideDot >= 0 ? 1 : -1;
                cv.spinOutTimer = 1.75;
                cv.angVel = spinDir * (6.8 + Math.min(4, Math.abs(drivingCar.speed) * 0.14));
                cv.vx += -pushX * 11 * boostFactor + copRightX * (-spinDir * 8.5);
                cv.vz += -pushZ * 11 * boostFactor + copRightZ * (-spinDir * 8.5);
                cv.hp -= pSpec.ramDamage * 0.72 * boostFactor;
                drivingCar.hp -= 7;
                if (!cv.pitRewarded) {
                  cv.pitRewarded = true;
                  sim.pitCount += 1;
                  const pitCash = awardCash(250);
                  addHeat(18);
                  setCallout(`PIT MANEUVER! +$${pitCash}`, 'loot');
                }
                heistAudio.playPitImpact(soundRef.current);
                spawnParticles((cv.x + drivingCar.x) * 0.5, 0.85, (cv.z + drivingCar.z) * 0.5, 16, 0xfbbf24, 11, 0.34);
              } else {
                drivingCar.hp -= cv.kind === 'swat' ? 19 : 13;
                cv.hp -= Math.max(24, relSpeed * 1.45 * boostFactor);
                cv.vx -= pushX * 7.5 * boostFactor;
                cv.vz -= pushZ * 7.5 * boostFactor;
                drivingCar.vx += pushX * 8.5;
                drivingCar.vz += pushZ * 8.5;
                heistAudio.playHit(soundRef.current, true);
                spawnParticles((cv.x + drivingCar.x) / 2, 0.9, (cv.z + drivingCar.z) / 2, 12, 0xfbbf24, 9, 0.3);
              }
              sim.shake = Math.min(0.85, sim.shake + 0.28);
            } else {
              damagePlayer(cv.kind === 'swat' ? 22 : 15);
              const pushX = (sim.playerX - cv.x) / Math.max(0.5, dist);
              const pushZ = (sim.playerZ - cv.z) / Math.max(0.5, dist);
              const knock = resolveCircleCityCollision(sim.playerX + pushX * 2.5, sim.playerZ + pushZ * 2.5, 0.55, buildings);
              sim.playerX = knock.x;
              sim.playerZ = knock.z;
            }
          }

          cv.fireCd -= dt;
          if (cv.fireCd <= 0 && dist < 30 && dist > 6 && cv.spinOutTimer <= 0 && cv.empStunTimer <= 0 && !playerInSmoke) {
            cv.fireCd = cv.kind === 'swat' ? 0.65 : 1.05;
            if (!segmentIntersectsAabb(cv.x, cv.z, sim.playerX, sim.playerZ, buildings, true)) {
              const leadAng = Math.atan2(
                sim.playerX + playerVx * 0.32 - cv.x,
                sim.playerZ + playerVz * 0.32 - cv.z
              );
              const shotAng = leadAng + (Math.random() - 0.5) * 0.16;
              spawnBullet(
                false,
                cv.x + Math.sin(shotAng) * 2.1,
                1.08,
                cv.z + Math.cos(shotAng) * 2.1,
                Math.sin(shotAng) * 32,
                0,
                Math.cos(shotAng) * 32,
                cv.kind === 'swat' ? 10 : 6,
                1.05,
                0x38bdf8,
                1.0
              );
            }
          }

          if (cv.hp <= 0) {
            sim.copsDown += 2;
            const pitBonus = cv.spinOutTimer > 0 ? 350 : 0;
            const killCash = awardCash(420 + pitBonus);
            addHeat(45);
            if (pitBonus > 0) setCallout(`PIT TAKEDOWN! +$${killCash}`, 'loot');
            heistAudio.playExplosion(soundRef.current);
            spawnParticles(cv.x, 1.1, cv.z, 32, 0xf97316, 15, 0.52);
            spawnParticles(cv.x, 1.3, cv.z, 20, 0xfacc15, 11, 0.38);
            flashLight.color.setHex(0xf97316);
            flashLight.position.set(cv.x, 2.2, cv.z);
            flashLight.intensity = 18;
            if (cv.kind === 'swat') {
              spawnPickup('weapon', cv.x, cv.z, sim.wantedStars >= 4 ? 'launcher' : 'rifle');
            } else {
              spawnPickup(Math.random() < 0.5 ? 'armor' : 'cash', cv.x, cv.z);
            }
            dynamicGroup.remove(cv.rig.group);
            disposeObjectTree(cv.rig.group);
            sim.copsVeh.splice(i, 1);
          }
        }

        if (sim.copsVeh.length > 0 && nearestCopDist < 46) {
          sirenLight.position.set(nearestCopX, 2.8, nearestCopZ);
          sirenLight.color.setHex(flashOnRed ? 0xef4444 : 0x3b82f6);
          sirenLight.intensity = 7.5;
        } else {
          sirenLight.intensity = 0;
        }

        // 4★+ Shootable Police Chopper
        if (sim.wantedStars >= 4 && sim.chopperDownTimer <= 0) {
          chopperRig.group.visible = true;
          chopperRig.groundSpot.visible = true;
          const orbitAng = now * 0.00055;
          const chX = sim.playerX + Math.cos(orbitAng) * 20;
          const chZ = sim.playerZ + Math.sin(orbitAng) * 20;
          chopperRig.group.position.set(chX, 24, chZ);
          chopperRig.group.rotation.y = Math.atan2(sim.playerX - chX, sim.playerZ - chZ);
          chopperRig.mainRotor.rotation.y += dt * 26;
          chopperRig.tailRotor.rotation.x += dt * 32;
          const spotX = sim.playerX + Math.sin(now * 0.0018) * 5.2;
          const spotZ = sim.playerZ + Math.cos(now * 0.0015) * 5.2;
          chopperRig.groundSpot.position.set(spotX, 0.07, spotZ);
          chopperRig.searchBeam.lookAt(spotX, 0, spotZ);

          sim.chopperFireCd -= dt;
          if (sim.chopperFireCd <= 0) {
            sim.chopperFireCd = sim.wantedStars >= 5 ? 0.9 : 1.35;
            const cDist = Math.hypot(sim.playerX - chX, sim.playerZ - chZ);
            if (cDist > 1) {
              const bSpd = 38;
              const inv = 1 / Math.hypot(sim.playerX - chX, -23, sim.playerZ - chZ);
              spawnBullet(
                false,
                chX,
                22.8,
                chZ,
                (sim.playerX - chX) * inv * bSpd,
                -23 * inv * bSpd,
                (sim.playerZ - chZ) * inv * bSpd,
                8,
                1.2,
                0x38bdf8,
                1.2
              );
            }
          }
        } else {
          chopperRig.group.visible = false;
          chopperRig.groundSpot.visible = false;
        }

        // Night Rain Streaks
        for (let r = 0; r < RAIN_COUNT; r++) {
          const drop = rainDrops[r];
          drop.oy -= drop.speed * dt;
          if (drop.oy < 0.2) drop.oy += 18;
          dummy.position.set(camera.position.x + drop.ox, drop.oy, camera.position.z + drop.oz);
          dummy.rotation.set(0.08, 0, 0.05);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          rainInst.setMatrixAt(r, dummy.matrix);
        }
        rainInst.instanceMatrix.needsUpdate = true;

        // --- Bullets Update ---
        let activeBulletCount = 0;
        for (let i = 0; i < bullets.length; i++) {
          const b = bullets[i];
          if (!b.active) continue;
          b.life -= dt;
          if (b.life <= 0) {
            b.active = false;
            continue;
          }

          const nextX = b.x + b.vx * dt;
          const nextY = b.y + b.vy * dt;
          const nextZ = b.z + b.vz * dt;
          if (nextY < 0.05) {
            b.active = false;
            if (b.splashRadius > 0) {
              triggerExplosion(nextX, 0.2, nextZ, b.splashRadius, b.damage);
            } else {
              spawnParticles(nextX, 0.1, nextZ, 4, 0xfde047, 5, 0.18);
            }
            continue;
          }
          if (segmentIntersectsAabb(b.x, b.z, nextX, nextZ, buildings, nextY > 1.35)) {
            b.active = false;
            if (b.splashRadius > 0) {
              triggerExplosion(b.x, b.y, b.z, b.splashRadius, b.damage);
            } else {
              spawnParticles(b.x, b.y, b.z, 4, 0xfde047, 5, 0.18);
            }
            continue;
          }
          b.x = nextX;
          b.y = nextY;
          b.z = nextZ;

          let hitSomething = false;
          if (b.fromPlayer) {
            // 1. Check Explosive Barrels
            for (const br of sim.barrels) {
              if (br.hp <= 0) continue;
              if (Math.hypot(b.x - br.x, b.z - br.z) < 0.72 && b.y >= 0 && b.y <= 1.45) {
                hitSomething = true;
                br.hp -= b.damage;
                spawnParticles(b.x, b.y, b.z, 5, 0xfacc15, 6, 0.2);
                if (br.hp <= 0) {
                  br.respawnCd = 34;
                  br.mesh.visible = false;
                  triggerExplosion(br.x, 0.5, br.z, 7.4, 190);
                }
                break;
              }
            }

            // 2. Check Foot Cops (with Shield Blocking, EMP Shield Disable, Suppression, Juggernaut & Headshot Crits!)
            if (!hitSomething) {
              for (let cIdx = sim.copsFoot.length - 1; cIdx >= 0; cIdx--) {
                const cop = sim.copsFoot[cIdx];
                const copD = Math.hypot(b.x - cop.x, b.z - cop.z);
                if (copD < 2.6 && cop.copClass !== 'juggernaut') {
                  cop.suppressedTimer = 0.85;
                }
                const hitRadCop = cop.copClass === 'juggernaut' ? 1.25 : 0.92;
                const hitMaxY = cop.copClass === 'juggernaut' ? 2.65 : 2.1;
                if (copD < hitRadCop && b.y >= 0 && b.y <= hitMaxY) {
                  hitSomething = true;
                  if (b.splashRadius > 0) {
                    triggerExplosion(b.x, b.y, b.z, b.splashRadius, b.damage);
                    break;
                  }

                  let finalDmg = b.damage;
                  const isHeadshot = b.y >= (cop.copClass === 'juggernaut' ? 1.75 : 1.34);
                  let isCrit = isHeadshot;

                  if (cop.copClass === 'shield' && cop.shieldDisabledTimer <= 0 && !isHeadshot) {
                    const copFwdX = Math.sin(cop.yaw);
                    const copFwdZ = Math.cos(cop.yaw);
                    const toBulletX = b.x - cop.x;
                    const toBulletZ = b.z - cop.z;
                    const len = Math.max(0.01, Math.hypot(toBulletX, toBulletZ));
                    const dot = (toBulletX / len) * copFwdX + (toBulletZ / len) * copFwdZ;
                    if (dot > 0.35) {
                      finalDmg *= 0.25; // Riot shield deflection!
                      isCrit = false;
                      spawnParticles(b.x, b.y, b.z, 6, 0x38bdf8, 8, 0.2);
                    }
                  }

                  if (isCrit) finalDmg *= b.critMul;
                  cop.hp -= finalDmg;
                  registerHitmarker(isCrit);
                  spawnParticles(b.x, b.y, b.z, isCrit ? 9 : 6, isCrit ? 0xfacc15 : 0xef4444, 6.5, 0.22);

                  if (cop.hp <= 0) {
                    sim.copsDown += 1;
                    if (cop.copClass === 'juggernaut') {
                      const jBounty = awardCash(1200);
                      sim.juggernautCd = 34;
                      addHeat(45);
                      spawnPickup('gold', cop.x, cop.z);
                      spawnPickup('armor', cop.x + 1.1, cop.z);
                      spawnPickup(
                        'weapon',
                        cop.x - 1.1,
                        cop.z,
                        !sim.weapons.launcher.unlocked ? 'launcher' : 'rifle'
                      );
                      setCallout(`JUGGERNAUT ELIMINATED! +$${jBounty.toLocaleString()}!`, 'loot');
                    } else {
                      awardCash(cop.copClass === 'swat' || cop.copClass === 'shield' ? 190 : 110);
                      addHeat(cop.copClass === 'swat' ? 26 : 16);
                      if (cop.copClass === 'sniper' && Math.random() < 0.65) {
                        spawnPickup('weapon', cop.x, cop.z, 'sniper');
                      } else if (cop.copClass === 'swat' && Math.random() < 0.45) {
                        spawnPickup(Math.random() < 0.5 ? 'armor' : 'weapon', cop.x, cop.z, 'rifle');
                      } else if (Math.random() < 0.28) {
                        spawnPickup(Math.random() < 0.5 ? 'medkit' : 'cash', cop.x, cop.z);
                      }
                    }
                    dynamicGroup.remove(cop.rig.group);
                    disposeObjectTree(cop.rig.group);
                    sim.copsFoot.splice(cIdx, 1);
                  }
                  break;
                }
              }
            }

            // 3. Check Police Cruisers & Vans
            if (!hitSomething) {
              for (let vIdx = 0; vIdx < sim.copsVeh.length; vIdx++) {
                const cv = sim.copsVeh[vIdx];
                if (Math.hypot(b.x - cv.x, b.z - cv.z) < 2.25 && b.y >= 0 && b.y <= 2.6) {
                  hitSomething = true;
                  if (b.splashRadius > 0) {
                    triggerExplosion(b.x, b.y, b.z, b.splashRadius, b.damage);
                  } else {
                    cv.hp -= b.damage;
                    registerHitmarker(false);
                    spawnParticles(b.x, b.y, b.z, 5, 0xfacc15, 7, 0.22);
                  }
                  break;
                }
              }
            }

            // 4. Check Police Chopper (if airborne!)
            if (!hitSomething && chopperRig.group.visible) {
              const chP = chopperRig.group.position;
              if (Math.hypot(b.x - chP.x, b.z - chP.z) < 3.6 && Math.abs(b.y - chP.y) < 2.6) {
                hitSomething = true;
                if (b.splashRadius > 0) {
                  triggerExplosion(b.x, b.y, b.z, b.splashRadius, b.damage);
                }
                sim.chopperHp -= b.damage;
                registerHitmarker(true);
                spawnParticles(b.x, b.y, b.z, 10, 0xfacc15, 10, 0.32);
                if (sim.chopperHp <= 0) {
                  sim.chopperDownTimer = 28;
                  sim.chopperHp = 320;
                  const chBounty = awardCash(900);
                  sim.copsDown += 3;
                  triggerExplosion(chP.x, chP.y, chP.z, 6, 120);
                  setCallout(`POLICE CHOPPER DOWN! +$${chBounty.toLocaleString()}`, 'loot');
                }
              }
            }

            // 5. Check Interactive Heist Targets (Armored Convoy, Metro Cargo Car, Vault & Laser Nodes!)
            if (!hitSomething && sim.heistStage === 'breach') {
              if (sim.contractKind === 'armored-convoy' && sim.convoy?.active) {
                const cvy = sim.convoy;
                if (Math.hypot(b.x - cvy.x, b.z - cvy.z) < 3.0 && b.y >= 0 && b.y <= 3.0) {
                  hitSomething = true;
                  cvy.hp = Math.max(0, cvy.hp - b.damage);
                  registerHitmarker(b.splashRadius > 0);
                  spawnParticles(b.x, b.y, b.z, 7, 0xfacc15, 8, 0.24);
                  if (sim.wantedStars === 0) addHeat(18);
                }
              } else if (sim.contractKind === 'metro-train') {
                if (
                  Math.hypot(b.x - sim.cargoTrainX, b.z - sim.cargoTrainZ) < 4.5 &&
                  b.y >= 4.2 &&
                  b.y <= 10.2
                ) {
                  hitSomething = true;
                  sim.trainCargoHp = Math.max(0, sim.trainCargoHp - b.damage);
                  registerHitmarker(true);
                  spawnParticles(b.x, b.y, b.z, 9, 0x38bdf8, 9, 0.26);
                  if (sim.wantedStars === 0) addHeat(18);
                }
              } else if (sim.vaultProp) {
                const vp = sim.vaultProp;
                // Check 3 Security Laser Nodes first
                for (let nIdx = 0; nIdx < vp.rig.nodes.length; nIdx++) {
                  if (vp.nodeHp[nIdx] <= 0) continue;
                  const nd = vp.rig.nodes[nIdx];
                  const nx = vp.x + nd.localX;
                  const nz = vp.z + nd.localZ;
                  if (Math.hypot(b.x - nx, b.z - nz) < 1.1 && b.y >= 0.2 && b.y <= 2.4) {
                    hitSomething = true;
                    vp.nodeHp[nIdx] = Math.max(0, vp.nodeHp[nIdx] - b.damage);
                    registerHitmarker(true);
                    spawnParticles(nx, 1.5, nz, 8, 0xe879f9, 8, 0.25);
                    if (vp.nodeHp[nIdx] <= 0) {
                      nd.orb.visible = false;
                      nd.beam.visible = false;
                      sim.heistProgress += getActiveHeistTarget().captureSec * 0.34;
                      heistAudio.playDrillSurge(soundRef.current, true);
                      spawnParticles(nx, 1.5, nz, 18, 0x38bdf8, 10, 0.34);
                      setCallout('SECURITY NODE SHATTERED! +34%', 'weapon');
                    }
                    break;
                  }
                }
                // Check central Vault Core
                if (!hitSomething && Math.hypot(b.x - vp.x, b.z - vp.z) < 1.9 && b.y >= 0.2 && b.y <= 2.8) {
                  hitSomething = true;
                  sim.heistProgress += Math.min(0.95, b.damage * 0.0085);
                  registerHitmarker(false);
                  spawnParticles(b.x, b.y, b.z, 7, 0xfacc15, 7.5, 0.22);
                }
              }
            }
          } else {
            const hitRad = drivingCar ? 2.1 : 0.72;
            if (
              Math.hypot(b.x - sim.playerX, b.z - sim.playerZ) < hitRad &&
              Math.abs(b.y - (sim.playerY + 1.0)) < 1.25
            ) {
              hitSomething = true;
              if (drivingCar) {
                drivingCar.hp -= b.damage * 0.72;
                spawnParticles(b.x, b.y, b.z, 4, 0xfbbf24, 6, 0.2);
              } else {
                damagePlayer(b.damage);
                spawnParticles(b.x, b.y, b.z, 5, 0xef4444, 5, 0.22);
              }
            }
          }

          if (hitSomething) {
            b.active = false;
            continue;
          }

          dummy.position.set(b.x, b.y, b.z);
          dummy.rotation.set(0, Math.atan2(b.vx, b.vz), 0);
          dummy.scale.set(1, 1, b.scaleZ);
          dummy.updateMatrix();
          bulletInst.setMatrixAt(activeBulletCount, dummy.matrix);
          tmpColor.setHex(b.color).multiplyScalar(1.65);
          bulletInst.setColorAt(activeBulletCount, tmpColor);
          activeBulletCount += 1;
        }
        bulletInst.count = activeBulletCount;
        bulletInst.instanceMatrix.needsUpdate = true;
        if (bulletInst.instanceColor) bulletInst.instanceColor.needsUpdate = true;

        // --- Particles Update ---
        let activeParticleCount = 0;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (!p.active) continue;
          p.life -= dt;
          if (p.life <= 0) {
            p.active = false;
            continue;
          }
          p.vy -= 18 * dt;
          p.x += p.vx * dt;
          p.y = Math.max(0.1, p.y + p.vy * dt);
          p.z += p.vz * dt;
          const sc = p.size * (p.life / p.maxLife);
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.life * 4, p.life * 6, 0);
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          particleInst.setMatrixAt(activeParticleCount, dummy.matrix);
          tmpColor.setHex(p.color);
          particleInst.setColorAt(activeParticleCount, tmpColor);
          activeParticleCount += 1;
        }
        particleInst.count = activeParticleCount;
        particleInst.instanceMatrix.needsUpdate = true;
        if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;

        sim.hudPushTimer += dt;
        if (sim.hudPushTimer >= 0.05) {
          sim.hudPushTimer = 0;
          pushHudSnapshot();
        }
      }

      if (composer) composer.render();
      else renderer.render(scene, camera);
      afterDraw(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      disposeObjectTree(scene);
      asphaltTextures.map.dispose();
      asphaltTextures.roughnessMap.dispose();
      facadeTex.dispose();
      envTarget.dispose();
      pmrem.dispose();
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [inputRef]);

  return (
    <div ref={mountRef} className="relative h-full w-full select-none overflow-hidden bg-stone-950">
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/90 text-center p-6">
          <div className="space-y-2">
            <div className="font-display text-lg font-bold text-white">Graphics Context Paused</div>
            <p className="text-xs text-stone-400">Restoring 3D city renderer automatically…</p>
          </div>
        </div>
      )}
    </div>
  );
};
